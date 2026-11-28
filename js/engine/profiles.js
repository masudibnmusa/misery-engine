// @ts-check
import { CONFIG } from '../config.js';

/** @typedef {'speedrunner'|'sniper'|'overthinker'|'wanderer'|'average'} ProfileId */

/** @type {Record<ProfileId, { name: string, line: string }>} */
export const PROFILES = {
  speedrunner: { name: 'The Speedrunner', line: 'You click fast, so we made you confirm everything.' },
  overthinker: { name: 'The Overthinker', line: 'You pause to think, so we gave you more to think about.' },
  sniper: { name: 'The Sniper', line: 'You aim precisely, so we made the targets move.' },
  wanderer: { name: 'The Wanderer', line: 'Your cursor roams freely, so we let it get lost.' },
  average: { name: 'The Average Human', line: "You're perfectly normal. We hate that." },
};

/**
 * First matching rule wins (§15). NaN comparisons are false, so missing data falls through.
 * @param {import('./tracker.js').WindowStats} s stats over the whole session so far
 * @param {typeof CONFIG} [c]
 * @returns {ProfileId}
 */
export function classifyProfile(s, c = CONFIG) {
  const secs = s.durationMs / 1000;
  if (s.medianInterClickMs < c.SPEEDRUN_MEDIAN_MS && s.clicks >= c.SPEEDRUN_MIN_CLICKS) return 'speedrunner';
  if (s.durationMs > 0 && s.hesitationMs / s.durationMs > c.OVERTHINK_RATIO) return 'overthinker';
  if (s.meanPrecision < c.SNIPER_PRECISION) return 'sniper';
  if ((secs > 0 && s.pointerDistancePx / secs > c.WANDER_PX_PER_S) || s.scrolls > c.WANDER_SCROLLS) return 'wanderer';
  return 'average';
}
