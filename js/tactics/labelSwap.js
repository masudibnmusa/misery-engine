// @ts-check
import { createRun } from './baseTactic.js';
import { distToRect } from '../util/dom.js';

const FIRST_SWAP_MS = 500;
const MAX_SWAPS = 2;
const APPROACH_PX = 40;

/** @type {import('./baseTactic.js').Tactic} */
export default {
  id: 'label-swap',
  name: 'Label Swap',
  principle: 'Consistency & Standards',
  principleSource: 'Nielsen Heuristic #4',
  explanation: 'Users rely on controls staying where they were; swapping them turns habit into error.',
  goodDesign: 'Keep button order, colour, and wording consistent across every dialog.',
  hooks: ['confirm-click'],
  motion: false,
  maxUses: 2,
  maxDurationMs: 15000,
  expectedMs: 1500,
  canFire: () => true,
  fire(ctx) {
    // Until the user says Yes, the safe outcome is "back to the form".
    const run = createRun(ctx, { blocked: true });
    let swaps = 0;
    let approaches = 0;
    let wasNear = false;

    ctx
      .dialog({
        title: 'Confirm your booking?',
        message: 'You can still change the date, time, or name.',
        signal: run.signal,
        onOpen({ actions }) {
          const swap = () => {
            if (swaps >= MAX_SWAPS) return;
            swaps += 1;
            // Positions and colours flip; labels stay truthful ("Yes" always means yes).
            actions.classList.toggle('swapped');
          };
          run.timeout(() => swaps === 0 && swap(), FIRST_SWAP_MS);
          run.listen(document, 'pointermove', (/** @type {PointerEvent} */ e) => {
            const near = distToRect(e.clientX, e.clientY, actions.getBoundingClientRect()) < APPROACH_PX;
            if (near && !wasNear) {
              approaches += 1;
              // The first approach triggers the first swap; later re-approaches flip it again.
              if ((approaches === 1 && swaps === 0) || approaches >= 2) swap();
            }
            wasNear = near;
          });
        },
      })
      .then((choice) => {
        if (run.isCleaned()) return;
        if (choice === 'yes') return run.end({ blocked: false, note: swaps ? `Swapped the buttons ${swaps}×` : undefined });
        ctx.reportMisclick('label-swap');
        ctx.reportBacktrack('label-swap-no');
        run.result.hits += 1;
        ctx.taunt('label-swap');
        run.end({ blocked: true, note: 'You picked "No" after the swap' });
      });
    return { done: run.done, cleanup: run.cleanup };
  },
};
