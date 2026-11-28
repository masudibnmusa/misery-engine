import { describe, it, expect } from 'vitest';
import { computeMisery } from '../js/engine/reward.js';
import { CONFIG } from '../js/config.js';

const zero = {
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

describe('computeMisery', () => {
  it('zero stats → 0', () => {
    expect(computeMisery(zero, zero, 1000).reward).toBe(0);
  });

  it('extreme stats stay ≤ 1 and every part is in [0,1]', () => {
    const w = { ...zero, durationMs: 1e7, rageClicks: 100, misclicks: 100, hesitationMs: 1e6, backtracks: 100 };
    const { reward, parts } = computeMisery(w, zero, 0);
    expect(reward).toBeLessThanOrEqual(1);
    expect(reward).toBeGreaterThan(0.99);
    for (const v of Object.values(parts)) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
  });

  it('weights sum to 1', () => {
    expect(CONFIG.W_RAGE + CONFIG.W_HESITATION + CONFIG.W_BACKTRACK + CONFIG.W_MISCLICK + CONFIG.W_TIME).toBeCloseTo(1);
  });

  it('discounts rage clicks for fast clickers', () => {
    const w = { ...zero, rageClicks: 2 };
    const normal = computeMisery(w, { ...zero, clicks: 1 }, 0).parts.rage;
    const fast = computeMisery(w, { ...zero, clicks: 4 }, 0).parts.rage;
    expect(fast).toBeCloseTo(normal / 1.5);
  });

  it('time only counts beyond expectedMs', () => {
    expect(computeMisery({ ...zero, durationMs: 800 }, zero, 1000).parts.time).toBe(0);
    expect(computeMisery({ ...zero, durationMs: 7000 }, zero, 1000).parts.time).toBeCloseTo(1 - Math.exp(-1));
  });
});
