import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createEngine } from '../js/engine/engine.js';
import { createBandit } from '../js/engine/bandit.js';
import { mulberry32 } from '../js/util/random.js';
import { CONFIG } from '../js/config.js';

const zeroStats = {
  durationMs: 0,
  clicks: 0,
  rageClicks: 0,
  misclicks: 0,
  hesitationMs: 0,
  backtracks: 0,
  medianInterClickMs: NaN,
  meanPrecision: NaN,
  pointerDistancePx: 0,
  scrolls: 0,
};

function fakeTactic(id, hooks, { motion = false, maxUses = 5, blocked = false } = {}) {
  return {
    id,
    name: id,
    principle: 'p',
    principleSource: 's',
    explanation: 'e',
    goodDesign: 'g',
    hooks,
    motion,
    maxUses,
    maxDurationMs: 1000,
    expectedMs: 100,
    canFire: () => true,
    fire: vi.fn(() => {
      let resolve;
      const done = new Promise((r) => (resolve = r));
      setTimeout(() => resolve({ hits: 1, blocked }), 200);
      return { done, cleanup: () => resolve({ hits: 0 }) };
    }),
  };
}

function setup(tactics, opts = {}) {
  let t = 0;
  const clock = { now: () => t };
  const signals = [];
  const tracker = {
    statsBetween: (a, b) => ({ ...zeroStats, durationMs: b - a, misclicks: 3 }),
    baseline: () => zeroStats,
    getLog: () => ({ raw: [], signals }),
  };
  const rng = mulberry32(5);
  const bandit = createBandit({ armIds: tactics.map((x) => x.id), rng });
  const onLog = vi.fn();
  const onMerciful = vi.fn();
  const engine = createEngine({
    tracker,
    bandit,
    tactics,
    clock,
    rng,
    onLog,
    onMerciful,
    config: { ...CONFIG, PIPELINE_FIRE_PROB: 1, HOOK_FIRE_PROB: 1 },
    ctxFactory: (base) => base,
    ...opts,
  });
  return { engine, bandit, onLog, onMerciful, signals, advance: (ms) => (t += ms) };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('engine', () => {
  it('ignores hooks before ATTACK', async () => {
    const tac = fakeTactic('a', ['confirm-click']);
    const { engine } = setup([tac]);
    expect(await engine.hook('confirm-click')).toBeNull();
    expect(tac.fire).not.toHaveBeenCalled();
  });

  it('fires a pipeline tactic, resolves with its result, then records reward after the tail', async () => {
    const tac = fakeTactic('a', ['confirm-click'], { blocked: true });
    const { engine, bandit, onLog } = setup([tac]);
    engine.startAttack();
    const p = engine.hook('confirm-click');
    await vi.advanceTimersByTimeAsync(200);
    expect((await p).blocked).toBe(true);
    expect(onLog).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(CONFIG.OBSERVE_TAIL_MS);
    expect(onLog).toHaveBeenCalledOnce();
    expect(engine.getSessionLog()[0].reward).toBeGreaterThan(0);
    expect(bandit.snapshot().a.pulls).toBe(1);
  });

  it('respects maxUses', async () => {
    const tac = fakeTactic('a', ['confirm-click'], { maxUses: 2 });
    const { engine } = setup([tac]);
    engine.startAttack();
    for (let i = 0; i < 4; i++) {
      const p = engine.hook('confirm-click');
      await vi.advanceTimersByTimeAsync(300);
      await p;
    }
    expect(tac.fire).toHaveBeenCalledTimes(2);
  });

  it('skips motion tactics when motion is disabled', async () => {
    const tac = fakeTactic('m', ['confirm-click'], { motion: true });
    const { engine } = setup([tac], { motionDisabled: true });
    engine.startAttack();
    expect(await engine.hook('confirm-click')).toBeNull();
  });

  it('escape hatch: merciful at ESCAPE_HATCH_MS, then no more firing', async () => {
    const tac = fakeTactic('a', ['confirm-click']);
    const { engine, onMerciful } = setup([tac]);
    engine.startAttack();
    await vi.advanceTimersByTimeAsync(CONFIG.ESCAPE_HATCH_MS);
    expect(onMerciful).toHaveBeenCalledWith('timeout');
    expect(await engine.hook('confirm-click')).toBeNull();
  });

  it('escape hatch also triggers on RAGE_LIMIT rage clicks', async () => {
    const { engine, onMerciful, signals } = setup([fakeTactic('a', ['confirm-click'])]);
    engine.startAttack();
    for (let i = 0; i < CONFIG.RAGE_LIMIT; i++) signals.push({ type: 'rageClick', t: 0 });
    await vi.advanceTimersByTimeAsync(CONFIG.TICK_MS);
    expect(onMerciful).toHaveBeenCalledWith('rage');
  });

  it('stop() flushes pending observation tails', async () => {
    const { engine, onLog } = setup([fakeTactic('a', ['confirm-click'])]);
    engine.startAttack();
    const p = engine.hook('confirm-click');
    await vi.advanceTimersByTimeAsync(200);
    await p;
    engine.stop();
    expect(onLog).toHaveBeenCalledOnce();
  });

  it('forceFire arms a tactic for its next hook', async () => {
    const a = fakeTactic('a', ['confirm-click']);
    const b = fakeTactic('b', ['confirm-click']);
    const { engine } = setup([a, b]);
    engine.startAttack();
    engine.forceFire('b');
    const p = engine.hook('confirm-click');
    await vi.advanceTimersByTimeAsync(300);
    await p;
    expect(b.fire).toHaveBeenCalledOnce();
    expect(a.fire).not.toHaveBeenCalled();
  });
});
