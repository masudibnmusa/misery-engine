import { describe, it, expect } from 'vitest';
import { mulberry32, sampleBeta } from '../js/util/random.js';
import { createBandit } from '../js/engine/bandit.js';

const ARMS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

describe('sampleBeta', () => {
  it.each([
    [1, 1],
    [2, 5],
    [0.5, 0.5],
    [10, 3],
  ])('mean of Beta(%f, %f) ≈ a/(a+b)', (a, b) => {
    const rng = mulberry32(42);
    let sum = 0;
    for (let i = 0; i < 10000; i++) sum += sampleBeta(a, b, rng);
    expect(Math.abs(sum / 10000 - a / (a + b))).toBeLessThan(0.02);
  });
});

describe('bandit', () => {
  it('select([]) returns null', () => {
    expect(createBandit({ armIds: ARMS, rng: mulberry32(1) }).select([])).toBeNull();
  });

  it('learns the always-rewarding arm', () => {
    const bandit = createBandit({ armIds: ARMS, rng: mulberry32(7) });
    for (let i = 0; i < 50; i++) {
      const { armId } = bandit.select(ARMS);
      bandit.update(armId, armId === 'c' ? 1 : 0);
    }
    let picks = 0;
    for (let i = 0; i < 1000; i++) if (bandit.select(ARMS).armId === 'c') picks++;
    expect(picks / 1000).toBeGreaterThanOrEqual(0.8);
  });

  it('explores at ≈ ε rate', () => {
    const bandit = createBandit({ armIds: ARMS, rng: mulberry32(3), epsilon: 0.1 });
    let explored = 0;
    for (let i = 0; i < 10000; i++) if (bandit.select(ARMS).explored) explored++;
    expect(Math.abs(explored / 10000 - 0.1)).toBeLessThan(0.015);
  });

  it('is deterministic for a given seed', () => {
    const run = () => {
      const b = createBandit({ armIds: ARMS, rng: mulberry32(1234) });
      return Array.from({ length: 30 }, () => {
        const { armId } = b.select(ARMS);
        b.update(armId, 0.5);
        return armId;
      });
    };
    expect(run()).toEqual(run());
  });

  it('updates with fractional rewards and reports posterior means', () => {
    const b = createBandit({ armIds: ['x'], rng: mulberry32(1) });
    b.update('x', 0.25);
    const s = b.snapshot().x;
    expect(s.alpha).toBeCloseTo(1.25);
    expect(s.beta).toBeCloseTo(1.75);
    expect(s.mean).toBeCloseTo(1.25 / 3);
    expect(s.pulls).toBe(1);
    b.reset();
    expect(b.snapshot().x.alpha).toBe(1);
  });
});
