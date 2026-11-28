// @ts-check
import { CONFIG } from '../config.js';
import { clamp01 } from '../util/math.js';

/** @typedef {import('./tracker.js').WindowStats} WindowStats */

/**
 * Converts what happened during a tactic's observation window into misery ∈ [0,1].
 * @param {WindowStats} w
 * @param {WindowStats} baseline per-second rates from warmup
 * @param {number} expectedMs how long this window "should" take in a normal UI
 * @param {typeof CONFIG} [c]
 */
export function computeMisery(w, baseline, expectedMs, c = CONFIG) {
  let rage = Math.min(w.rageClicks / c.RAGE_DIV, 1);
  // Fast clickers trip rage detection without being upset, so discount them.
  if (baseline && baseline.clicks > c.FAST_CLICKER_RATE) rage /= c.FAST_CLICKER_RAGE_DIV;
  const hesitation = Math.min(w.hesitationMs / c.HESITATION_DIV_MS, 1);
  const backtrack = Math.min(w.backtracks / c.BACKTRACK_DIV, 1);
  const misclick = Math.min(w.misclicks / c.MISCLICK_DIV, 1);
  const extraMs = Math.max(0, w.durationMs - expectedMs);
  const time = 1 - Math.exp(-extraMs / c.TIME_SCALE_MS);
  const reward = clamp01(c.W_RAGE * rage + c.W_HESITATION * hesitation + c.W_BACKTRACK * backtrack + c.W_MISCLICK * misclick + c.W_TIME * time);
  return { reward, parts: { rage, hesitation, backtrack, misclick, time } };
}
