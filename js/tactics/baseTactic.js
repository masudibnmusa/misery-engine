// @ts-check

/**
 * @typedef {Object} TacticResult
 * @property {number} hits
 * @property {string} [note]
 * @property {boolean} [blocked]      pipeline tactics: true → return to the form
 * @property {boolean} [skipProgress] liar loader already reached 100%
 */

/**
 * @typedef {Object} DialogOptions
 * @property {string} title
 * @property {string} [message]
 * @property {string} [yesLabel]
 * @property {string} [noLabel]
 * @property {number} [yesDelayMs]
 * @property {(parts: { dialog: HTMLElement, yes: HTMLButtonElement, no: HTMLButtonElement, actions: HTMLElement }) => void} [onOpen]
 * @property {AbortSignal} [signal]
 */

/**
 * @typedef {Object} TacticContext
 * @property {Record<string, HTMLElement>} el
 * @property {ReturnType<typeof import('../booking/bookingModel.js').createBookingModel>} model
 * @property {() => number} now
 * @property {() => number} random
 * @property {(reason: string) => void} reportMisclick
 * @property {(reason: string) => void} reportBacktrack
 * @property {(text: string) => void} toast
 * @property {(tacticId: string) => void} taunt           picks a line (taunts.js) and toasts it
 * @property {(opts: DialogOptions) => Promise<'yes'|'no'>} dialog
 * @property {() => {x:number,y:number}|null} pointer
 * @property {() => string|null} pointerType               'mouse' | 'touch' | 'pen' | null
 * @property {() => Element|null} hovered                  element under the pointer
 * @property {boolean} reducedMotion
 * @property {string} profile
 * @property {AbortSignal} signal
 * @property {string} hook                                 the hook that fired this run
 * @property {(hook: string) => string|null} lastFiredOnHook
 */

/**
 * @typedef {Object} Tactic
 * @property {string} id
 * @property {string} name
 * @property {string} principle
 * @property {string} principleSource
 * @property {string} explanation
 * @property {string} goodDesign
 * @property {string[]} hooks
 * @property {boolean} motion
 * @property {boolean} [stackable]
 * @property {number} maxUses
 * @property {number} maxDurationMs
 * @property {number} expectedMs
 * @property {(ctx: TacticContext) => boolean} canFire
 * @property {(ctx: TacticContext) => { done: Promise<TacticResult>, cleanup: () => void }} fire
 */

/**
 * @param {Element} el @param {string} name @param {string|null} value
 */
export function restoreAttr(el, name, value) {
  if (value === null) el.removeAttribute(name);
  else el.setAttribute(name, value);
}

/**
 * Bookkeeping for one tactic run: every change registers its own undo, so
 * cleanup() restores the DOM exactly (C7), is idempotent, and always resolves `done`.
 * @param {TacticContext} ctx
 * @param {Partial<TacticResult>} [init]
 */
export function createRun(ctx, init = {}) {
  /** @type {TacticResult} */
  const result = { hits: 0, ...init };
  /** @type {Array<() => void>} */
  const undos = [];
  const controller = new AbortController();
  let settled = false;
  let cleaned = false;
  /** @type {(r: TacticResult) => void} */
  let resolve = () => {};
  /** @type {Promise<TacticResult>} */
  const done = new Promise((r) => (resolve = r));

  const run = {
    result,
    done,
    /** aborted on cleanup — pass to ctx.dialog so dialogs close with the run */
    signal: controller.signal,
    isCleaned: () => cleaned,
    /** @param {Partial<TacticResult>} [extra] */
    finish(extra = {}) {
      if (settled) return;
      settled = true;
      Object.assign(result, extra);
      resolve(result);
    },
    cleanup() {
      if (cleaned) return;
      cleaned = true;
      controller.abort();
      while (undos.length) {
        try {
          /** @type {() => void} */ (undos.pop())();
        } catch (err) {
          console.error('[misery] cleanup step failed', err);
        }
      }
      run.finish();
    },
    /** @param {Partial<TacticResult>} [extra] */
    end(extra) {
      run.finish(extra);
      run.cleanup();
    },
    /** @param {() => void} fn */
    undo(fn) {
      undos.push(fn);
    },
    /** Snapshot attributes now; they are restored verbatim on cleanup. @param {Element} el @param {...string} attrs */
    save(el, ...attrs) {
      for (const a of attrs) {
        const v = el.getAttribute(a);
        undos.push(() => restoreAttr(el, a, v));
      }
    },
    /** @param {Element} el */
    saveText(el) {
      const t = el.textContent;
      undos.push(() => {
        el.textContent = t;
      });
    },
    /** @param {EventTarget} target @param {string} type @param {(e: any) => void} fn @param {AddEventListenerOptions|boolean} [opts] */
    listen(target, type, fn, opts) {
      target.addEventListener(type, fn, opts);
      undos.push(() => target.removeEventListener(type, fn, opts));
    },
    /** @param {() => void} fn @param {number} ms */
    timeout(fn, ms) {
      const id = setTimeout(() => !cleaned && fn(), ms);
      undos.push(() => clearTimeout(id));
    },
    /** @param {() => void} fn @param {number} ms */
    interval(fn, ms) {
      const id = setInterval(() => !cleaned && fn(), ms);
      undos.push(() => clearInterval(id));
    },
  };

  if (ctx.signal.aborted) queueMicrotask(run.cleanup);
  else run.listen(ctx.signal, 'abort', run.cleanup, { once: true });
  return run;
}
