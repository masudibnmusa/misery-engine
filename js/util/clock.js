// @ts-check

/**
 * Session clock: ms since creation. Injected everywhere so tests can fake time.
 * @returns {{ now: () => number }}
 */
export function createClock() {
  const start = performance.now();
  return { now: () => performance.now() - start };
}
