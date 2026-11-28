// @ts-check
import { sampleBeta } from '../util/random.js';

/**
 * Thompson Sampling over Beta-Bernoulli arms with fractional rewards, plus ε-greedy exploration.
 * @param {{ armIds: string[], rng: () => number, priorAlpha?: number, priorBeta?: number, epsilon?: number }} opts
 */
export function createBandit({ armIds, rng, priorAlpha = 1, priorBeta = 1, epsilon = 0.1 }) {
  /** @type {Record<string, { alpha: number, beta: number, pulls: number, totalReward: number, lastSample: number|null }>} */
  let arms = {};
  const reset = () => {
    arms = Object.fromEntries(armIds.map((id) => [id, { alpha: priorAlpha, beta: priorBeta, pulls: 0, totalReward: 0, lastSample: null }]));
  };
  reset();

  return {
    /**
     * @param {string[]} eligibleIds
     * @returns {{ armId: string, samples: Record<string, number>, explored: boolean } | null}
     */
    select(eligibleIds) {
      const ids = eligibleIds.filter((id) => arms[id]);
      if (!ids.length) return null;
      /** @type {Record<string, number>} */
      const samples = {};
      let best = ids[0];
      for (const id of ids) {
        samples[id] = sampleBeta(arms[id].alpha, arms[id].beta, rng);
        arms[id].lastSample = samples[id];
        if (samples[id] > samples[best]) best = id;
      }
      if (rng() < epsilon) {
        return { armId: ids[Math.floor(rng() * ids.length)], samples, explored: true };
      }
      return { armId: best, samples, explored: false };
    },
    /** @param {string} armId @param {number} reward in [0,1] */
    update(armId, reward) {
      const a = arms[armId];
      if (!a) return;
      const r = Math.min(1, Math.max(0, reward));
      a.alpha += r;
      a.beta += 1 - r;
      a.pulls += 1;
      a.totalReward += r;
    },
    snapshot() {
      /** @type {Record<string, { alpha: number, beta: number, mean: number, pulls: number, totalReward: number, lastSample: number|null }>} */
      const out = {};
      for (const [id, a] of Object.entries(arms)) out[id] = { ...a, mean: a.alpha / (a.alpha + a.beta) };
      return out;
    },
    reset,
  };
}
