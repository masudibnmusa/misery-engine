// @ts-check
import { createRun } from './baseTactic.js';

const TARGETS = '#instructions, #name-label';
const STEP_MS = 500;
const FACTOR = 0.94;
const MIN_RATIO = 0.7;
const MIN_PX = 11; // frustrating, not inaccessible
const LEAVE_MS = 800;
const DURATION_MS = 7000;
const RESTORE_MS = 300;

/** @type {import('./baseTactic.js').Tactic} */
export default {
  id: 'shrinking-text',
  name: 'Shrinking Text',
  principle: 'Readability / Resize Text',
  principleSource: 'WCAG 2.2 SC 1.4.4',
  explanation: "Text must stay legible and under the user's control; shrinking it while being read is hostile to everyone, especially low-vision users.",
  goodDesign: 'Use comfortable, stable text sizes that the user can scale up.',
  hooks: ['reading'],
  motion: true,
  maxUses: 2,
  maxDurationMs: 7000,
  expectedMs: 1500,
  canFire: (ctx) => !!ctx.hovered()?.closest(TARGETS),
  fire(ctx) {
    const run = createRun(ctx);
    const target = /** @type {HTMLElement} */ (ctx.hovered()?.closest(TARGETS));
    if (!target) {
      run.end();
      return { done: run.done, cleanup: run.cleanup };
    }
    const orig = parseFloat(getComputedStyle(target).fontSize) || 16;
    const min = Math.max(orig * MIN_RATIO, MIN_PX);
    run.save(target, 'style');
    target.style.transition = `font-size ${RESTORE_MS}ms ease`;
    const started = ctx.now();
    /** @type {number|null} */ let leftAt = null;
    let size = orig;
    let ending = false;

    const finish = () => {
      if (ending) return;
      ending = true;
      target.style.fontSize = `${orig}px`;
      run.timeout(() => run.end({ note: `Shrank the text ${run.result.hits} times while you read it` }), RESTORE_MS);
    };
    run.listen(document, 'pointermove', (/** @type {PointerEvent} */ e) => {
      const inside = e.target instanceof Node && target.contains(e.target);
      leftAt = inside ? null : (leftAt ?? ctx.now());
    });
    run.interval(() => {
      if (ending) return;
      const now = ctx.now();
      if (now - started >= DURATION_MS || (leftAt !== null && now - leftAt > LEAVE_MS)) return finish();
      const next = Math.max(size * FACTOR, min);
      if (next >= size) return; // already at the floor
      size = next;
      target.style.fontSize = `${size}px`;
      run.result.hits += 1;
      if (run.result.hits === 1) ctx.taunt('shrinking-text');
    }, STEP_MS);
    return { done: run.done, cleanup: run.cleanup };
  },
};
