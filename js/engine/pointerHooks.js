// @ts-check

/**
 * Turns pointer position into the `pointer-near-confirm` and `reading` hooks,
 * keeping that DOM geometry out of the (DOM-free) engine.
 * @param {{ el: Record<string, HTMLElement>, engine: { hook: (n: string) => Promise<any> }, clock: { now: () => number }, config: typeof import('../config.js').CONFIG }} opts
 */
export function createPointerHooks({ el, engine, clock, config: c }) {
  let lastNear = -Infinity;
  /** @type {Element|null} */ let hover = null;
  let hoverStart = 0;
  let lastReadingTry = -Infinity;

  function check() {
    const now = clock.now();
    if (hover && now - hoverStart > c.READING_HOVER_MS && now - lastReadingTry > c.READING_RETRY_MS) {
      lastReadingTry = now;
      engine.hook('reading');
    }
  }

  return {
    /** @param {number} x @param {number} y @param {EventTarget|null} target */
    onMove(x, y, target) {
      const now = clock.now();
      const r = el.confirm.getBoundingClientRect();
      const d = Math.hypot(x - (r.left + r.width / 2), y - (r.top + r.height / 2));
      if (r.width && d < c.NEAR_CONFIRM_PX && now - lastNear > c.NEAR_CONFIRM_REPEAT_MS) {
        lastNear = now;
        engine.hook('pointer-near-confirm');
      }
      const h = target instanceof Element ? target.closest('#instructions, #name-label') : null;
      if (h !== hover) {
        hover = h;
        hoverStart = now;
      }
      check();
    },
    /** Called on each engine tick, so a perfectly still pointer still counts as reading. */
    check,
  };
}
