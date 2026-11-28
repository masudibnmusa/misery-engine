// @ts-check
import { CONFIG } from '../config.js';
import { clamp01, mean, median } from '../util/math.js';
import { distToRect } from '../util/dom.js';

/**
 * @typedef {Object} RawEvent
 * @property {number} t
 * @property {'move'|'click'|'key'|'scroll'|'focus'|'blur'|'input'} type
 * @property {number} [x]
 * @property {number} [y]
 * @property {string} [targetId]
 * @property {boolean} [onInteractive]
 * @property {number} [precision]
 */

/**
 * @typedef {Object} Signal
 * @property {'rageClick'|'misclick'|'hesitation'|'backtrack'} type
 * @property {number} t
 * @property {number} [duration]
 * @property {string} [reason]
 */

/**
 * @typedef {Object} WindowStats
 * @property {number} durationMs
 * @property {number} clicks
 * @property {number} rageClicks
 * @property {number} misclicks
 * @property {number} hesitationMs
 * @property {number} backtracks
 * @property {number} medianInterClickMs
 * @property {number} meanPrecision
 * @property {number} pointerDistancePx
 * @property {number} scrolls
 */

const INTERACTIVE = 'button, input, select, textarea, a[href], [role="button"]';
const EXCLUDED = '#skip-link, #debug-panel';

/**
 * In-memory behaviour recorder. Nothing here is ever persisted or sent (C4).
 * @param {{ root: HTMLElement, clock: { now: () => number }, config?: typeof CONFIG }} opts
 */
export function createTracker({ root, clock, config = CONFIG }) {
  const c = config;
  const doc = root.ownerDocument;
  /** @type {RawEvent[]} */ let raw = [];
  /** @type {Signal[]} */ let signals = [];
  let lastMoveT = -Infinity;
  let lastScrollT = -Infinity;
  /** @type {RawEvent[]} */ let burst = [];
  let burstEmitted = false;
  /** @type {{t:number,x:number,y:number}|null} */ let pause = null;
  /** @type {string|null} */ let lastDate = null;
  /** @type {string|null} */ let lastSlot = null;
  let lastNameLen = 0;
  /** @type {number|null} */ let warmupEnd = null;
  let listening = false;

  /** @param {EventTarget|null} t @returns {Element|null} */
  const asEl = (t) => (t && /** @type {any} */ (t).nodeType === 1 ? /** @type {Element} */ (t) : null);
  /** @param {Event} e */
  const excluded = (e) => !!asEl(e.target)?.closest(EXCLUDED);
  /** @param {Event} e */
  const idOf = (e) => asEl(e.target)?.closest('[id]')?.id;

  /** @param {RawEvent} ev */
  function push(ev) {
    raw.push(ev);
    if (raw.length > c.MAX_RAW_EVENTS) {
      const i = raw.findIndex((r) => r.type === 'move');
      raw.splice(i >= 0 ? i : 0, 1);
    }
  }
  /** @param {Signal['type']} type @param {Partial<Signal>} [extra] */
  const signal = (type, extra = {}) => signals.push({ type, t: clock.now(), ...extra });

  /** A pause ends: record it as hesitation only if it lasted long enough. */
  function endPause(t) {
    if (pause && t - pause.t >= c.HESITATION_MS) {
      signals.push({ type: 'hesitation', t: pause.t, duration: t - pause.t });
    }
  }

  /** @param {number} x @param {number} y */
  function nearInteractive(x, y) {
    for (const el of root.querySelectorAll(INTERACTIVE)) {
      const r = el.getBoundingClientRect();
      if (r.width && r.height && distToRect(x, y, r) <= c.MISCLICK_NEAR_PX) return true;
    }
    return false;
  }

  /** @param {RawEvent} ev */
  function detectRage(ev) {
    const first = burst[0];
    const far =
      first &&
      Math.hypot(/** @type {number} */ (ev.x) - /** @type {number} */ (first.x), /** @type {number} */ (ev.y) - /** @type {number} */ (first.y)) >
        c.RAGE_CLICK_RADIUS_PX;
    if (!first || ev.t - first.t > c.RAGE_CLICK_MS || far) {
      burst = [ev];
      burstEmitted = false;
      return;
    }
    burst.push(ev);
    if (burst.length >= c.RAGE_CLICK_COUNT && !burstEmitted) {
      burstEmitted = true;
      signal('rageClick');
    }
  }

  /** @type {Record<string, (e: any) => void>} */
  const handlers = {
    pointermove(/** @type {PointerEvent} */ e) {
      if (excluded(e)) return;
      const t = clock.now();
      if (t - lastMoveT < c.MOVE_THROTTLE_MS) return;
      lastMoveT = t;
      const x = e.clientX;
      const y = e.clientY;
      push({ t, type: 'move', x, y });
      if (!pause) pause = { t, x, y };
      else if (Math.hypot(x - pause.x, y - pause.y) >= c.HESITATION_MOVE_PX) {
        endPause(t);
        pause = { t, x, y };
      }
    },
    click(/** @type {MouseEvent} */ e) {
      if (excluded(e)) return;
      const t = clock.now();
      const target = asEl(e.target);
      const keyboard = e.detail === 0; // synthetic click from Enter/Space: no coordinates
      const interactive = !!target?.closest(INTERACTIVE);
      /** @type {RawEvent} */
      const ev = { t, type: 'click', targetId: idOf(e), onInteractive: interactive };
      if (!keyboard) {
        ev.x = e.clientX;
        ev.y = e.clientY;
        const ctl = target?.closest('button, input');
        const r = ctl?.getBoundingClientRect();
        if (r && r.width && r.height) {
          const dx = Math.abs(e.clientX - (r.left + r.width / 2)) / (r.width / 2);
          const dy = Math.abs(e.clientY - (r.top + r.height / 2)) / (r.height / 2);
          ev.precision = clamp01(Math.max(dx, dy));
        }
      }
      push(ev);
      if (!keyboard) {
        detectRage(ev);
        if (!interactive && target && root.contains(target) && nearInteractive(e.clientX, e.clientY)) {
          signal('misclick', { reason: 'near-miss' });
        }
        endPause(t);
        pause = { t, x: e.clientX, y: e.clientY };
      }
      const date = /** @type {HTMLElement|null} */ (target?.closest('[data-date]') ?? null);
      if (date && root.contains(date)) {
        if (lastDate && date.dataset.date !== lastDate) signal('backtrack', { reason: 'date-change' });
        lastDate = date.dataset.date ?? null;
      }
      const slot = /** @type {HTMLElement|null} */ (target?.closest('[data-slot]') ?? null);
      if (slot && root.contains(slot)) {
        if (lastSlot && slot.dataset.slot !== lastSlot) signal('backtrack', { reason: 'slot-change' });
        lastSlot = slot.dataset.slot ?? null;
      }
    },
    keydown(/** @type {KeyboardEvent} */ e) {
      if (excluded(e)) return;
      push({ t: clock.now(), type: 'key', targetId: idOf(e) });
      if (pause) pause.t = clock.now(); // typing is not hesitating
    },
    input(/** @type {InputEvent} */ e) {
      if (excluded(e)) return;
      const t = clock.now();
      push({ t, type: 'input', targetId: idOf(e) });
      const target = /** @type {HTMLInputElement} */ (e.target);
      if (target.id === 'name-input') {
        if (lastNameLen - target.value.length > c.NAME_DELETE_BACKTRACK_CHARS) signal('backtrack', { reason: 'name-delete' });
        lastNameLen = target.value.length;
      }
      if (pause) pause.t = t;
    },
    scroll(e) {
      if (excluded(e)) return;
      const t = clock.now();
      if (t - lastScrollT < c.SCROLL_THROTTLE_MS) return;
      lastScrollT = t;
      push({ t, type: 'scroll' });
    },
    focusin(/** @type {FocusEvent} */ e) {
      if (excluded(e)) return;
      push({ t: clock.now(), type: 'focus', targetId: idOf(e) });
      const target = /** @type {HTMLInputElement} */ (e.target);
      if (target.id === 'name-input') lastNameLen = target.value.length; // value may have been changed programmatically
    },
    focusout(e) {
      if (excluded(e)) return;
      push({ t: clock.now(), type: 'blur', targetId: idOf(e) });
    },
  };

  /**
   * @param {number} t0
   * @param {number} t1
   * @returns {WindowStats}
   */
  function statsBetween(t0, t1) {
    const inWin = (/** @type {{t:number}} */ e) => e.t >= t0 && e.t <= t1;
    const events = raw.filter(inWin);
    const sigs = signals.filter(inWin);
    const clicks = events.filter((e) => e.type === 'click');
    const moves = events.filter((e) => e.type === 'move');
    const overlap = (/** @type {number} */ a, /** @type {number} */ b) => Math.max(0, Math.min(b, t1) - Math.max(a, t0));
    let hesitationMs = 0;
    for (const s of signals) if (s.type === 'hesitation') hesitationMs += overlap(s.t, s.t + (s.duration ?? 0));
    const now = clock.now();
    if (pause && now - pause.t >= c.HESITATION_MS) hesitationMs += overlap(pause.t, now); // ongoing pause
    const gaps = clicks.slice(1).map((e, i) => e.t - clicks[i].t);
    let dist = 0;
    for (let i = 1; i < moves.length; i++) {
      dist += Math.hypot(
        /** @type {number} */ (moves[i].x) - /** @type {number} */ (moves[i - 1].x),
        /** @type {number} */ (moves[i].y) - /** @type {number} */ (moves[i - 1].y),
      );
    }
    const count = (/** @type {Signal['type']} */ type) => sigs.filter((s) => s.type === type).length;
    return {
      durationMs: Math.max(0, t1 - t0),
      clicks: clicks.length,
      rageClicks: count('rageClick'),
      misclicks: count('misclick'),
      hesitationMs,
      backtracks: count('backtrack'),
      medianInterClickMs: median(gaps),
      meanPrecision: mean(clicks.flatMap((e) => (e.precision === undefined ? [] : [e.precision]))),
      pointerDistancePx: dist,
      scrolls: events.filter((e) => e.type === 'scroll').length,
    };
  }

  return {
    start() {
      if (listening) return;
      listening = true;
      for (const [type, fn] of Object.entries(handlers)) doc.addEventListener(type, fn, { capture: true, passive: true });
    },
    stop() {
      if (!listening) return;
      listening = false;
      for (const [type, fn] of Object.entries(handlers)) doc.removeEventListener(type, fn, { capture: true });
    },
    reset() {
      raw = [];
      signals = [];
      burst = [];
      pause = null;
      lastDate = lastSlot = warmupEnd = null;
      lastMoveT = lastScrollT = -Infinity;
      lastNameLen = 0;
    },
    statsBetween,
    /** Marks the end of WARMUP; baseline() is computed over [0, this]. */
    markWarmupEnd() {
      warmupEnd = clock.now();
    },
    /** @returns {WindowStats} warmup stats as per-second rates */
    baseline() {
      const end = warmupEnd ?? clock.now();
      const s = statsBetween(0, end);
      const secs = Math.max(end / 1000, 0.001);
      return {
        ...s,
        clicks: s.clicks / secs,
        rageClicks: s.rageClicks / secs,
        misclicks: s.misclicks / secs,
        hesitationMs: s.hesitationMs / secs,
        backtracks: s.backtracks / secs,
        pointerDistancePx: s.pointerDistancePx / secs,
        scrolls: s.scrolls / secs,
      };
    },
    /** @param {string} reason */
    reportMisclick: (reason) => signal('misclick', { reason }),
    /** @param {string} reason */
    reportBacktrack: (reason) => signal('backtrack', { reason }),
    getLog: () => ({ raw, signals }),
  };
}
