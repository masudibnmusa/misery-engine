// @ts-check
import { TACTICS } from '../tactics/index.js';
import { PROFILES } from '../engine/profiles.js';

/**
 * @typedef {Object} TacticSummary
 * @property {string} id
 * @property {string} name
 * @property {string} principle
 * @property {string} principleSource
 * @property {string} explanation
 * @property {string} goodDesign
 * @property {number} timesFired
 * @property {number} totalReward
 * @property {number} meanReward
 * @property {number} costMs
 * @property {number} rageClicks
 * @property {number} misclicks
 * @property {number} hits
 * @property {string[]} notes
 */

/**
 * @typedef {Object} AutopsyReport
 * @property {number} totalMs
 * @property {number} normalMs
 * @property {number} miseryMultiplier
 * @property {{ id: string, name: string, line: string }} profile
 * @property {TacticSummary[]} tactics
 * @property {TacticSummary|null} mostEffective
 * @property {TacticSummary|null} runnerUp
 * @property {number} totalRageClicks
 * @property {number} totalMisclicks
 * @property {number} totalBacktracks
 * @property {boolean} endedMerciful
 * @property {number|null} mercifulAtMs  when the engine gave up (ms since start)
 * @property {string[]} principlesViolated
 * @property {{ id: string, name: string, mean: number, pulls: number }[]} posteriors  all tactics, for the "what the AI learned" chart
 */

/**
 * Pure: builds the Frustration Autopsy from the session log.
 * @param {{
 *   sessionLog: import('../engine/engine.js').FireRecord[],
 *   trackerLog: { signals: { type: string }[] },
 *   banditSnapshot: Record<string, { mean: number, pulls: number }>,
 *   profile: string,
 *   totalMs: number,
 *   normalMs?: number,
 *   endedMerciful: boolean,
 *   mercifulAtMs?: number|null,
 *   tactics?: import('../tactics/baseTactic.js').Tactic[],
 * }} input
 * @returns {AutopsyReport}
 */
export function buildAutopsy({
  sessionLog,
  trackerLog,
  banditSnapshot,
  profile,
  totalMs,
  normalMs = 10000,
  endedMerciful,
  mercifulAtMs = null,
  tactics = TACTICS,
}) {
  const meta = Object.fromEntries(tactics.map((t) => [t.id, t]));
  /** @type {Map<string, TacticSummary>} */
  const byId = new Map();
  for (const r of sessionLog) {
    const t = meta[r.tacticId];
    if (!t) continue;
    let s = byId.get(t.id);
    if (!s) {
      s = {
        id: t.id,
        name: t.name,
        principle: t.principle,
        principleSource: t.principleSource,
        explanation: t.explanation,
        goodDesign: t.goodDesign,
        timesFired: 0,
        totalReward: 0,
        meanReward: 0,
        costMs: 0,
        rageClicks: 0,
        misclicks: 0,
        hits: 0,
        notes: [],
      };
      byId.set(t.id, s);
    }
    s.timesFired += 1;
    s.totalReward += r.reward;
    s.costMs += Math.max(0, (r.activeMs ?? r.stats.durationMs) - t.expectedMs);
    s.rageClicks += r.stats.rageClicks;
    s.misclicks += r.stats.misclicks;
    s.hits += r.result?.hits ?? 0;
    if (r.result?.note) s.notes.push(r.result.note);
  }
  const summaries = [...byId.values()].map((s) => ({ ...s, meanReward: s.totalReward / s.timesFired })).sort((a, b) => b.totalReward - a.totalReward);
  const count = (/** @type {string} */ type) => trackerLog.signals.filter((s) => s.type === type).length;
  const p = PROFILES[/** @type {keyof typeof PROFILES} */ (profile)] ?? PROFILES.average;
  return {
    totalMs,
    normalMs,
    miseryMultiplier: Math.round((totalMs / normalMs) * 10) / 10,
    profile: { id: profile in PROFILES ? profile : 'average', ...p },
    tactics: summaries,
    mostEffective: summaries[0] ?? null,
    runnerUp: summaries[1] ?? null,
    totalRageClicks: count('rageClick'),
    totalMisclicks: count('misclick'),
    totalBacktracks: count('backtrack'),
    endedMerciful,
    mercifulAtMs,
    principlesViolated: [...new Set(summaries.map((s) => s.principle))],
    posteriors: tactics.map((t) => ({ id: t.id, name: t.name, mean: banditSnapshot[t.id]?.mean ?? 0.5, pulls: banditSnapshot[t.id]?.pulls ?? 0 })),
  };
}

/** 6200 → '6.2 s', 167000 → '2 m 47 s' @param {number} ms */
export function formatDuration(ms) {
  const s = ms / 1000;
  if (s < 60) return `${s.toFixed(1)} s`;
  return `${Math.floor(s / 60)} m ${Math.round(s % 60)} s`;
}
