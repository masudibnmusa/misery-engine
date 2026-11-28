// @ts-check
import { createRun } from './baseTactic.js';
import { clamp } from '../util/math.js';
import { distToRect } from '../util/dom.js';

const FLEE_RADIUS = 110;
const MAX_STEP = 40;
const NEAR_MISS_PX = 25;
const REARM_PX = 60;
const MAX_NEAR_MISSES = 5;
const DURATION_MS = 6000;
const RETURN_MS = 400;
const CAUGHT_PAUSE_MS = 300;
const CARD_MARGIN = 8;

/** @type {import('./baseTactic.js').Tactic} */
export default {
  id: 'drifting-button',
  name: 'Drifting Button',
  principle: "Fitts's Law",
  principleSource: 'Fitts (1954)',
  explanation: 'Important targets should be large and easy to reach; moving them makes acquisition time explode.',
  goodDesign: "Keep primary actions large, stationary, and close to where the user's attention already is.",
  hooks: ['pointer-near-confirm'],
  motion: true,
  maxUses: 3,
  maxDurationMs: 6000,
  expectedMs: 800,
  canFire(ctx) {
    const { model, el } = ctx;
    const type = ctx.pointerType();
    // Hover-based dodging is meaningless (and unfair) on touch.
    if (!type || type === 'touch') return false;
    const b = model.get();
    return !!b.date && !!b.slot && !el.confirm.hidden && !el.confirm.style.transform;
  },
  fire(ctx) {
    const run = createRun(ctx);
    const btn = ctx.el.confirm;
    const card = ctx.el.card;
    run.save(btn, 'style');
    btn.style.transition = 'transform 120ms ease-out';
    let ox = 0;
    let oy = 0;
    let armed = true;
    let stopped = false;
    let taunted = false;

    const settle = () => {
      if (stopped) return;
      stopped = true;
      run.result.note = `Dodged your cursor ${run.result.hits} time${run.result.hits === 1 ? '' : 's'}`;
      btn.style.transition = `transform ${RETURN_MS}ms ease-out`;
      btn.style.transform = 'translate(0px, 0px)';
      run.timeout(() => run.end(), RETURN_MS);
    };

    run.listen(document, 'pointermove', (/** @type {PointerEvent} */ e) => {
      if (stopped) return;
      const r = btn.getBoundingClientRect();
      const dx = r.left + r.width / 2 - e.clientX;
      const dy = r.top + r.height / 2 - e.clientY;
      const d = Math.hypot(dx, dy) || 1;
      const edge = distToRect(e.clientX, e.clientY, r);
      if (edge > REARM_PX) armed = true;
      if (d >= FLEE_RADIUS) return;
      const step = Math.min(MAX_STEP, FLEE_RADIUS - d);
      // Clamp against the untransformed position so the button never leaves the card.
      const baseLeft = r.left - ox;
      const baseTop = r.top - oy;
      const c = card.getBoundingClientRect();
      ox = clamp(ox + (dx / d) * step, c.left + CARD_MARGIN - baseLeft, c.right - CARD_MARGIN - (baseLeft + r.width));
      oy = clamp(oy + (dy / d) * step, c.top + CARD_MARGIN - baseTop, c.bottom - CARD_MARGIN - (baseTop + r.height));
      btn.style.transform = `translate(${ox}px, ${oy}px)`;
      if (edge < NEAR_MISS_PX && armed) {
        armed = false;
        run.result.hits += 1;
        if (!taunted) {
          taunted = true;
          ctx.taunt('drifting-button');
        }
        if (run.result.hits >= MAX_NEAR_MISSES) settle();
      }
    });
    // Caught it: freeze so the click lands, then drift home.
    run.listen(btn, 'pointerdown', () => {
      if (stopped) return;
      stopped = true;
      run.timeout(() => {
        stopped = false;
        settle();
      }, CAUGHT_PAUSE_MS);
    });
    run.listen(btn, 'keydown', (/** @type {KeyboardEvent} */ e) => {
      if (e.key === 'Enter' || e.key === ' ') settle();
    });
    run.timeout(settle, DURATION_MS);
    return { done: run.done, cleanup: run.cleanup };
  },
};
