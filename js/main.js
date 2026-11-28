// @ts-check
import { CONFIG } from './config.js';
import { createStateMachine } from './state.js';
import { createClock } from './util/clock.js';
import { mulberry32 } from './util/random.js';
import { createBookingModel, successText } from './booking/bookingModel.js';
import { collectElements, createBookingView } from './booking/bookingView.js';
import { openDialog } from './booking/dialog.js';
import { createTracker } from './engine/tracker.js';
import { createBandit } from './engine/bandit.js';
import { createEngine } from './engine/engine.js';
import { createPointerHooks } from './engine/pointerHooks.js';
import { classifyProfile } from './engine/profiles.js';
import { TACTICS } from './tactics/index.js';
import { createTaunter } from './taunts/taunts.js';
import { SCRIPTED } from './taunts/scripted.js';
import { buildAutopsy } from './autopsy/autopsy.js';
import { renderAutopsy } from './autopsy/autopsyView.js';
import { renderGoodVersion } from './good/goodVersion.js';

const params = new URLSearchParams(location.search);
const DEBUG = params.get('debug') === '1';
const SEED = params.has('seed') ? Number(params.get('seed')) || 0 : Date.now();
const BOOKING_STATES = ['WARMUP', 'ATTACK', 'MERCIFUL'];

const el = collectElements();
const screens = {
  intro: /** @type {HTMLElement} */ (document.getElementById('intro')),
  booking: /** @type {HTMLElement} */ (document.getElementById('booking-screen')),
  autopsy: /** @type {HTMLElement} */ (document.getElementById('autopsy')),
  good: /** @type {HTMLElement} */ (document.getElementById('good')),
};
const mercyToggle = /** @type {HTMLInputElement} */ (document.getElementById('mercy-toggle'));
const reducedMotion = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const state = createStateMachine();
const model = createBookingModel();
const view = createBookingView({ el, model, onConfirm: runConfirmPipeline, onNameTyped: () => session?.engine.hook('name-typed') });

/** Last pointer info, shared with tactics through ctx. */
const pointer = { x: /** @type {number|null} */ (null), y: 0, type: /** @type {string|null} */ (null), target: /** @type {Element|null} */ (null) };

/** @type {any} */ let session = null;
/** @type {number|null} */ let evilMs = null;
let busy = false;
/** @type {any} */ let toastTimer;

/** @param {string} text */
function toast(text) {
  el.toast.textContent = text;
  el.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.toast.classList.remove('show'), CONFIG.TOAST_MS);
}

function startSession() {
  const clock = createClock();
  const rng = mulberry32(SEED);
  const mercy = reducedMotion || mercyToggle.checked;
  const tracker = createTracker({ root: el.card, clock, config: CONFIG });
  const bandit = createBandit({ armIds: TACTICS.map((t) => t.id), rng, priorAlpha: CONFIG.PRIOR_ALPHA, priorBeta: CONFIG.PRIOR_BETA, epsilon: CONFIG.EPSILON });
  const taunter = createTaunter({ config: CONFIG, toast, rng });
  const s = {
    clock,
    rng,
    tracker,
    bandit,
    mercy,
    profile: 'average',
    endedMerciful: false,
    mercifulAtMs: null,
    totalMs: 0,
    warmupTimer: 0,
    engine: /** @type {any} */ (null),
    pointerHooks: /** @type {any} */ (null),
  };
  const refreshProfile = () => (s.profile = classifyProfile(tracker.statsBetween(0, clock.now())));
  s.engine = createEngine({
    tracker,
    bandit,
    tactics: TACTICS,
    clock,
    config: CONFIG,
    rng,
    motionDisabled: mercy,
    ctxFactory: ({ signal, hook, lastFiredOnHook }) => ({
      el,
      model,
      now: clock.now,
      random: rng,
      reportMisclick: tracker.reportMisclick,
      reportBacktrack: tracker.reportBacktrack,
      toast,
      taunt: (id) => taunter.say(id, s.profile),
      dialog: (opts) => openDialog(el.dialogRoot, opts),
      pointer: () => (pointer.x === null ? null : { x: pointer.x, y: pointer.y }),
      pointerType: () => pointer.type,
      hovered: () => pointer.target,
      reducedMotion: mercy,
      profile: s.profile,
      signal,
      hook,
      lastFiredOnHook,
    }),
    onLog: refreshProfile,
    onMerciful: () => {
      s.endedMerciful = true;
      const st = s.engine.status();
      s.mercifulAtMs = clock.now() - (st.attackStart ?? 0);
      state.set('MERCIFUL');
      toast(SCRIPTED.escape[0]);
    },
    onTick: () => s.pointerHooks.check(),
  });
  s.pointerHooks = createPointerHooks({ el, engine: s.engine, clock, config: CONFIG });
  session = s;
  model.reset();
  view.reset();
  document.body.classList.toggle('mercy', mercy);
  el.mercyIndicator.hidden = !mercy;
  tracker.start();
  state.set('WARMUP');
  s.warmupTimer = setTimeout(beginAttack, CONFIG.WARMUP_MS);
  if (DEBUG) Object.assign(window, { __misery: { engine: s.engine, bandit, tracker, state, session: s } });
}

function beginAttack() {
  const s = session;
  if (!s || state.get() !== 'WARMUP') return;
  clearTimeout(s.warmupTimer);
  s.tracker.markWarmupEnd();
  s.profile = classifyProfile(s.tracker.statsBetween(0, s.clock.now()));
  state.set('ATTACK');
  s.engine.startAttack();
}

function endSession() {
  if (!session) return;
  clearTimeout(session.warmupTimer);
  session.engine.stop();
  session.tracker.stop();
}

/** Confirm does not submit directly: tactics hook into each step (§8.4). */
async function runConfirmPipeline() {
  const s = session;
  if (!s || busy || !BOOKING_STATES.includes(state.get())) return;
  const alive = () => session === s && (state.get() === 'ATTACK' || state.get() === 'MERCIFUL');
  busy = true;
  s.engine.setPipelineBusy(true);
  try {
    view.clearError();
    if (state.get() === 'WARMUP') beginAttack(); // that click counts as the first confirm-click
    const r1 = await s.engine.hook('confirm-click');
    if (!alive() || r1?.blocked) return;
    const v = model.validate();
    if (!v.ok) return view.showError(v);
    const r2 = await s.engine.hook('name-validate');
    if (!alive() || r2?.blocked) return;
    const r3 = await s.engine.hook('submit');
    if (!alive()) return;
    if (!r3?.skipProgress) await view.runProgress(CONFIG.NORMAL_PROGRESS_MS);
    if (!alive()) return;
    s.totalMs = s.clock.now();
    endSession();
    view.showSuccess(successText(model.get()));
    setTimeout(() => alive() && showAutopsy(s), CONFIG.SUCCESS_HOLD_MS);
  } finally {
    busy = false;
    s.engine.setPipelineBusy(false);
  }
}

/** @param {any} s */
function showAutopsy(s) {
  evilMs = s.totalMs;
  const report = buildAutopsy({
    sessionLog: s.engine.getSessionLog(),
    trackerLog: s.tracker.getLog(),
    banditSnapshot: s.bandit.snapshot(),
    profile: classifyProfile(s.tracker.statsBetween(0, s.totalMs)),
    totalMs: s.totalMs,
    normalMs: CONFIG.NORMAL_TASK_MS,
    endedMerciful: s.endedMerciful,
    mercifulAtMs: s.mercifulAtMs,
  });
  state.set('AUTOPSY');
  renderAutopsy(screens.autopsy, report, { onGood: () => state.set('GOOD'), onAgain: () => state.set('INTRO') });
}

state.onChange((next) => {
  screens.intro.hidden = next !== 'INTRO';
  screens.booking.hidden = !BOOKING_STATES.includes(next) && next !== 'AUTOPSY';
  screens.autopsy.hidden = next !== 'AUTOPSY';
  screens.good.hidden = next !== 'GOOD';
  el.skipLink.hidden = !BOOKING_STATES.includes(next);
  if (next === 'INTRO') {
    endSession();
    session = null;
    document.body.classList.remove('mercy');
    /** @type {HTMLElement} */ (screens.intro.querySelector('h1'))?.focus();
  }
  if (next === 'GOOD') {
    endSession();
    renderGoodVersion(screens.good, { evilMs, onAgain: () => state.set('INTRO') });
  }
  if (next === 'WARMUP') /** @type {HTMLElement} */ (el.instructions).focus();
});

document.getElementById('start-btn')?.addEventListener('click', () => {
  evilMs = null;
  startSession();
});
// C3: works on first click in every booking state; no tactic touches it.
el.skipLink.addEventListener('click', (ev) => {
  ev.preventDefault();
  if (!BOOKING_STATES.includes(state.get())) return;
  evilMs = null;
  state.set('GOOD');
});
document.addEventListener(
  'pointermove',
  (e) => {
    pointer.x = e.clientX;
    pointer.y = e.clientY;
    pointer.type = e.pointerType || 'mouse';
    pointer.target = /** @type {Element} */ (e.target);
    session?.pointerHooks.onMove(e.clientX, e.clientY, e.target);
  },
  { passive: true },
);
document.addEventListener('pointerdown', (e) => (pointer.type = e.pointerType || 'mouse'), { passive: true });

if (reducedMotion) {
  // Under reduced motion, Mercy Mode is forced on.
  mercyToggle.checked = true;
  mercyToggle.disabled = true;
}

if (DEBUG) {
  const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: 'css/debug.css' });
  document.head.append(link);
  import('./debug/debugPanel.js').then(({ createDebugPanel }) =>
    createDebugPanel({
      getSession: () => session,
      state,
      tactics: TACTICS,
      actions: {
        forceFire: (id) => {
          if (state.get() === 'WARMUP') beginAttack();
          session?.engine.forceFire(id);
        },
        triggerEscape: () => {
          if (state.get() === 'WARMUP') beginAttack();
          session?.engine.enterMerciful('debug');
        },
        resetBandit: () => session?.bandit.reset(),
      },
    }),
  );
}
