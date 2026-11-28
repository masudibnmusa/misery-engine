import { describe, it, expect } from 'vitest';
import { classifyProfile } from '../js/engine/profiles.js';

const base = {
  durationMs: 20000,
  clicks: 3,
  rageClicks: 0,
  misclicks: 0,
  hesitationMs: 0,
  backtracks: 0,
  medianInterClickMs: 1000,
  meanPrecision: NaN,
  pointerDistancePx: 1000,
  scrolls: 0,
};

describe('classifyProfile', () => {
  it('speedrunner', () => expect(classifyProfile({ ...base, medianInterClickMs: 300, clicks: 6 })).toBe('speedrunner'));
  it('needs ≥ 4 clicks to be a speedrunner', () => expect(classifyProfile({ ...base, medianInterClickMs: 300, clicks: 3 })).toBe('average'));
  it('overthinker', () => expect(classifyProfile({ ...base, hesitationMs: 6000 })).toBe('overthinker'));
  it('sniper', () => expect(classifyProfile({ ...base, meanPrecision: 0.1 })).toBe('sniper'));
  it('wanderer by distance', () => expect(classifyProfile({ ...base, pointerDistancePx: 20000 * 1 })).toBe('wanderer'));
  it('wanderer by scrolling', () => expect(classifyProfile({ ...base, scrolls: 11 })).toBe('wanderer'));
  it('falls back to average', () => expect(classifyProfile(base)).toBe('average'));
  it('first match wins', () => expect(classifyProfile({ ...base, medianInterClickMs: 200, clicks: 8, hesitationMs: 15000 })).toBe('speedrunner'));
});
