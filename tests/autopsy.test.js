import { describe, it, expect } from 'vitest';
import { buildAutopsy, formatDuration } from '../js/autopsy/autopsy.js';

const stats = (o = {}) => ({
  durationMs: 5000,
  clicks: 0,
  rageClicks: 0,
  misclicks: 0,
  hesitationMs: 0,
  backtracks: 0,
  medianInterClickMs: NaN,
  meanPrecision: NaN,
  pointerDistancePx: 0,
  scrolls: 0,
  ...o,
});
const rec = (tacticId, reward, o = {}) => ({
  tacticId,
  hook: 'confirm-click',
  start: 0,
  end: 5000,
  activeMs: 3000,
  explored: false,
  forced: false,
  reward,
  rewardParts: {},
  stats: stats(o),
  result: { hits: 1, note: 'n' },
});
const base = {
  trackerLog: { signals: [{ type: 'rageClick' }, { type: 'misclick' }, { type: 'misclick' }] },
  banditSnapshot: {},
  profile: 'sniper',
  normalMs: 10000,
  endedMerciful: false,
};

describe('buildAutopsy', () => {
  it('sorts by totalReward and picks most effective + runner-up', () => {
    const r = buildAutopsy({
      ...base,
      totalMs: 45000,
      sessionLog: [rec('label-swap', 0.3), rec('liar-loader', 0.9, { rageClicks: 2 }), rec('label-swap', 0.4), rec('vague-error', 0.1)],
    });
    expect(r.tactics.map((t) => t.id)).toEqual(['liar-loader', 'label-swap', 'vague-error']);
    expect(r.mostEffective.id).toBe('liar-loader');
    expect(r.runnerUp.id).toBe('label-swap');
    expect(r.tactics[1].timesFired).toBe(2);
    expect(r.tactics[1].meanReward).toBeCloseTo(0.35);
    expect(r.mostEffective.rageClicks).toBe(2);
    expect(r.mostEffective.costMs).toBe(3000 - 800);
    expect(r.miseryMultiplier).toBe(4.5);
    expect(r.totalMisclicks).toBe(2);
    expect(r.profile.name).toBe('The Sniper');
    expect(r.principlesViolated).toHaveLength(3);
    expect(r.posteriors).toHaveLength(8);
  });

  it('handles an empty session', () => {
    const r = buildAutopsy({ ...base, totalMs: 4000, sessionLog: [] });
    expect(r.tactics).toEqual([]);
    expect(r.mostEffective).toBeNull();
    expect(r.runnerUp).toBeNull();
    expect(r.miseryMultiplier).toBe(0.4);
  });

  it('formats durations', () => {
    expect(formatDuration(6200)).toBe('6.2 s');
    expect(formatDuration(167000)).toBe('2 m 47 s');
  });
});
