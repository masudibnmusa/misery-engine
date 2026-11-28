// @ts-check
import { SCRIPTED, PROFILE_TAUNTS } from './scripted.js';

const MAX_LLM_CHARS = 100;
const PROFILE_TAUNT_CHANCE = 0.2;

/**
 * Picks a taunt: an LLM line when enabled and quick, otherwise a scripted one.
 * Only `{ tacticId, profile }` is ever sent — no behaviour, no name, no stats (C4).
 * @param {{
 *   config: { USE_LLM_TAUNTS: boolean, LLM_TIMEOUT_MS: number },
 *   toast: (text: string) => void,
 *   rng: () => number,
 *   fetchFn?: typeof fetch,
 *   protocol?: string,
 * }} opts
 */
export function createTaunter({ config, toast, rng, fetchFn = globalThis.fetch?.bind(globalThis), protocol = globalThis.location?.protocol }) {
  const tried = new Set(); // at most one LLM call per tactic per session
  const llmEnabled = config.USE_LLM_TAUNTS === true && protocol !== 'file:' && typeof fetchFn === 'function';

  /** @param {string} tacticId @param {string} profile */
  function scripted(tacticId, profile) {
    const pool = rng() < PROFILE_TAUNT_CHANCE && PROFILE_TAUNTS[profile] ? PROFILE_TAUNTS[profile] : (SCRIPTED[tacticId] ?? PROFILE_TAUNTS.average);
    return pool[Math.floor(rng() * pool.length)];
  }

  /** @param {string} tacticId @param {string} profile @returns {Promise<string|null>} */
  async function fromLLM(tacticId, profile) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), config.LLM_TIMEOUT_MS);
    try {
      const res = await fetchFn('/api/taunt', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ tacticId, profile }),
        signal: ctrl.signal,
      });
      if (!res.ok) return null;
      const data = await res.json();
      const line = typeof data?.line === 'string' ? data.line.trim() : '';
      return line && line.length <= MAX_LLM_CHARS ? line : null;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    /** @param {string} tacticId @param {string} profile @returns {Promise<string>} */
    async pick(tacticId, profile) {
      if (llmEnabled && !tried.has(tacticId)) {
        tried.add(tacticId);
        const line = await fromLLM(tacticId, profile);
        if (line) return line;
      }
      return scripted(tacticId, profile);
    },
    /** @param {string} tacticId @param {string} profile */
    say(tacticId, profile) {
      this.pick(tacticId, profile).then(toast);
    },
  };
}
