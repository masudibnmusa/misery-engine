// @ts-check

/** @typedef {'INTRO'|'WARMUP'|'ATTACK'|'MERCIFUL'|'AUTOPSY'|'GOOD'} AppState */

/** @type {Record<AppState, AppState[]>} */
const ALLOWED = {
  INTRO: ['WARMUP'],
  WARMUP: ['ATTACK', 'GOOD'],
  ATTACK: ['AUTOPSY', 'MERCIFUL', 'GOOD'],
  MERCIFUL: ['AUTOPSY', 'GOOD'],
  AUTOPSY: ['GOOD', 'INTRO'],
  GOOD: ['INTRO'],
};

/**
 * @param {AppState} [initial]
 */
export function createStateMachine(initial = 'INTRO') {
  /** @type {AppState} */
  let current = initial;
  /** @type {Array<(next: AppState, prev: AppState) => void>} */
  const listeners = [];
  return {
    get: () => current,
    /** @param {AppState} next */
    set(next) {
      if (!ALLOWED[current].includes(next)) throw new Error(`Invalid transition ${current} → ${next}`);
      const prev = current;
      current = next;
      for (const fn of listeners) fn(next, prev);
    },
    /** @param {(next: AppState, prev: AppState) => void} fn */
    onChange(fn) {
      listeners.push(fn);
    },
  };
}
