// @ts-check
import { computeMisery } from './reward.js';

/**
 * @typedef {import('../tactics/baseTactic.js').Tactic} Tactic
 * @typedef {import('../tactics/baseTactic.js').TacticResult} TacticResult
 * @typedef {import('../tactics/baseTactic.js').TacticContext} TacticContext
 */

/**
 * @typedef {Object} FireRecord
 * @property {string} tacticId
 * @property {string} hook
 * @property {number} start
 * @property {number} end         when the observation tail ended
 * @property {number} activeMs    how long the tactic itself ran
 * @property {boolean} explored
 * @property {boolean} forced     fired from the debug panel
 * @property {number} reward
 * @property {Object} rewardParts
 * @property {import('./tracker.js').WindowStats} stats
 * @property {TacticResult} result
 */

const PIPELINE = new Set(['confirm-click', 'name-validate', 'submit']);
const COOLDOWN_HOOKS = new Set(['idle-tick', 'pointer-near-confirm', 'reading']);

/**
 * Decides when to fire, asks the bandit which tactic, runs it, measures, learns.
 * @param {{
 *   tracker: ReturnType<typeof import('./tracker.js').createTracker>,
 *   bandit: ReturnType<typeof import('./bandit.js').createBandit>,
 *   tactics: Tactic[],
 *   ctxFactory: (base: { signal: AbortSignal, hook: string, lastFiredOnHook: (h: string) => string|null }) => TacticContext,
 *   clock: { now: () => number },
 *   config: typeof import('../config.js').CONFIG,
 *   rng: () => number,
 *   motionDisabled?: boolean,
 *   onLog?: (r: FireRecord) => void,
 *   onMerciful?: (reason: string) => void,
 *   onTick?: () => void,
 * }} opts
 */
export function createEngine({
  tracker,
  bandit,
  tactics,
  ctxFactory,
  clock,
  config: c,
  rng,
  motionDisabled = false,
  onLog = () => {},
  onMerciful = () => {},
  onTick = () => {},
}) {
  let live = false;
  let merciful = false;
  let stopped = false;
  let busy = false;
  /** @type {{ tactic: Tactic, run: { done: Promise<TacticResult>, cleanup: () => void }, hook: string } | null} */
  let active = null;
  let lastFireEnd = -Infinity;
  /** @type {string|null} */ let forced = null;
  /** @type {number|null} */ let attackStart = null;
  /** @type {Record<string, number>} */
  const uses = Object.fromEntries(tactics.map((t) => [t.id, 0]));
  /** @type {Record<string, string|null>} */
  const lastByHook = {};
  /** @type {FireRecord[]} */ const log = [];
  /** @type {Array<() => void>} */ const runCleanups = [];
  /** @type {Set<() => void>} */ const tails = new Set();
  const controller = new AbortController();
  /** @type {any} */ let tickTimer;
  /** @type {any} */ let hatchTimer;

  const usesLeft = (/** @type {Tactic} */ t) => t.maxUses - uses[t.id];

  function tick() {
    if (!live) return;
    const rage = tracker.getLog().signals.filter((s) => s.type === 'rageClick').length;
    if (rage >= c.RAGE_LIMIT) return enterMerciful('rage');
    onTick();
    hook('idle-tick');
  }

  /**
   * @param {string} name
   * @returns {Promise<TacticResult|null>} the fired tactic's result, or null if nothing fired
   */
  function hook(name) {
    if (!live) return Promise.resolve(null);
    const pipeline = PIPELINE.has(name);
    if (!pipeline && busy) return Promise.resolve(null);
    if (active) {
      // The confirm pipeline outranks ambient tactics: end them so the pipeline can proceed.
      if (pipeline && !PIPELINE.has(active.hook)) active.run.cleanup();
      else if (!active.tactic.stackable) return Promise.resolve(null);
    }
    const ctx = ctxFactory({ signal: controller.signal, hook: name, lastFiredOnHook: (h) => lastByHook[h] ?? null });
    const eligible = tactics.filter((t) => t.hooks.includes(name) && usesLeft(t) > 0 && !(motionDisabled && t.motion) && safeCanFire(t, ctx));
    const pick = choose(name, pipeline, eligible);
    if (pipeline) lastByHook[name] = pick?.tactic.id ?? null;
    if (!pick) return Promise.resolve(null);
    return runTactic(pick.tactic, name, pick, ctx);
  }

  /**
   * @param {string} name @param {boolean} pipeline @param {Tactic[]} eligible
   * @returns {{ tactic: Tactic, explored: boolean, forced: boolean } | null}
   */
  function choose(name, pipeline, eligible) {
    const f = forced ? eligible.find((t) => t.id === forced) : undefined;
    if (f) {
      forced = null;
      return { tactic: f, explored: false, forced: true };
    }
    if (COOLDOWN_HOOKS.has(name) && clock.now() - lastFireEnd < c.COOLDOWN_MS) return null;
    if (!eligible.length) return null;
    if (rng() >= (pipeline ? c.PIPELINE_FIRE_PROB : c.HOOK_FIRE_PROB)) return null; // keeps it unpredictable
    const sel = bandit.select(eligible.map((t) => t.id));
    const tactic = sel && eligible.find((t) => t.id === sel.armId);
    return tactic ? { tactic, explored: !!sel?.explored, forced: false } : null;
  }

  /** @param {Tactic} t @param {TacticContext} ctx */
  function safeCanFire(t, ctx) {
    try {
      return t.canFire(ctx);
    } catch (err) {
      console.error(`[misery] canFire failed for ${t.id}`, err);
      return false;
    }
  }

  /**
   * @param {Tactic} tactic @param {string} hookName
   * @param {{ explored: boolean, forced: boolean }} choice @param {TacticContext} ctx
   */
  async function runTactic(tactic, hookName, choice, ctx) {
    uses[tactic.id] += 1;
    const start = clock.now();
    let run;
    try {
      run = tactic.fire(ctx);
    } catch (err) {
      console.error(`[misery] fire failed for ${tactic.id}`, err);
      return null;
    }
    const me = { tactic, run, hook: hookName };
    active = me;
    runCleanups.push(run.cleanup);
    /** @type {any} */ let timer;
    const timeout = new Promise((resolve) => {
      timer = setTimeout(() => {
        run.cleanup(); // hard cap (§12.2 rule 9)
        resolve({ hits: 0, note: 'Timed out' });
      }, tactic.maxDurationMs + c.TIMEOUT_GRACE_MS);
    });
    /** @type {TacticResult} */
    let result;
    try {
      result = (await Promise.race([run.done, timeout])) ?? { hits: 0 };
    } catch (err) {
      console.error(`[misery] ${tactic.id} rejected`, err);
      result = { hits: 0 };
    }
    clearTimeout(timer);
    const doneAt = clock.now();
    if (active === me) active = null;
    lastFireEnd = doneAt;

    // Keep observing in the background; the pipeline does not wait for this.
    const finalize = () => {
      tails.delete(flush);
      try {
        const end = clock.now();
        const stats = tracker.statsBetween(start, end);
        // The tail is observation, not tactic time: only time beyond expectedMs while it ran counts.
        const { reward, parts } = computeMisery(stats, tracker.baseline(), tactic.expectedMs + (end - doneAt), c);
        bandit.update(tactic.id, reward);
        /** @type {FireRecord} */
        const rec = {
          tacticId: tactic.id,
          hook: hookName,
          start,
          end,
          activeMs: doneAt - start,
          explored: choice.explored,
          forced: choice.forced,
          reward,
          rewardParts: parts,
          stats,
          result,
        };
        log.push(rec);
        onLog(rec);
      } catch (err) {
        console.error('[misery] failed to record fire', err);
      }
    };
    const tailTimer = setTimeout(finalize, c.OBSERVE_TAIL_MS);
    const flush = () => {
      clearTimeout(tailTimer);
      finalize();
    };
    tails.add(flush);
    return result;
  }

  function cleanupAll() {
    clearInterval(tickTimer);
    clearTimeout(hatchTimer);
    controller.abort();
    for (const fn of runCleanups) fn();
    active = null;
  }

  /** @param {string} reason */
  function enterMerciful(reason) {
    if (!live) return;
    live = false;
    merciful = true;
    cleanupAll();
    onMerciful(reason);
  }

  return {
    startAttack() {
      if (live || stopped || merciful) return;
      live = true;
      attackStart = clock.now();
      tickTimer = setInterval(tick, c.TICK_MS);
      hatchTimer = setTimeout(() => enterMerciful('timeout'), c.ESCAPE_HATCH_MS);
    },
    hook,
    enterMerciful,
    /** Ends everything (completion or skip). Pending observation tails are recorded now. */
    stop() {
      live = false;
      stopped = true;
      cleanupAll();
      for (const flush of [...tails]) flush();
    },
    getSessionLog: () => log.slice(),
    /** @param {boolean} b while true, ambient hooks are ignored so they don't interrupt the confirm pipeline */
    setPipelineBusy(b) {
      busy = b;
    },
    /** Debug: arm a tactic so it fires on the next hook it supports, bypassing gates (not caps). */
    forceFire(/** @type {string} */ id) {
      forced = id;
    },
    status() {
      return {
        live,
        merciful,
        attackStart,
        escapeAt: attackStart === null ? null : attackStart + c.ESCAPE_HATCH_MS,
        active: active?.tactic.id ?? null,
        forced,
        usesLeft: Object.fromEntries(tactics.map((t) => [t.id, usesLeft(t)])),
      };
    },
  };
}
