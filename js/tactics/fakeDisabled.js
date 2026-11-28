// @ts-check
import { createRun } from './baseTactic.js';

const DURATION_MS = 12000;
const MAX_DECOY_CLICKS = 4;
const SHAKE_MS = 400;

/** @type {import('./baseTactic.js').Tactic} */
export default {
  id: 'fake-disabled',
  name: 'Fake Disabled',
  principle: 'Affordances & Signifiers',
  principleSource: 'Norman, The Design of Everyday Things',
  explanation:
    'A control\'s appearance must signal what it does; a "disabled-looking" button that works and a "working-looking" one that doesn\'t break the user\'s mental model.',
  goodDesign: 'Disabled controls look disabled and say why; active controls look clearly clickable.',
  hooks: ['idle-tick', 'confirm-click'],
  motion: false,
  maxUses: 1,
  maxDurationMs: 12000,
  expectedMs: 800,
  canFire: (ctx) => !!ctx.model.get().date && !!ctx.model.get().slot && ctx.el.decoy.hidden,
  fire(ctx) {
    // On confirm-click the pipeline waits for a click on the real (grey) button.
    const run = createRun(ctx, { blocked: ctx.hook === 'confirm-click' });
    const { confirm, decoy } = ctx.el;
    run.save(confirm, 'class', 'aria-disabled');
    run.save(decoy, 'hidden', 'class');
    // Looks disabled, still works: no `disabled` attribute, stays focusable.
    confirm.classList.add('looks-disabled');
    confirm.setAttribute('aria-disabled', 'false');
    decoy.hidden = false;

    run.listen(decoy, 'click', () => {
      run.result.hits += 1;
      ctx.reportMisclick('decoy');
      decoy.classList.remove('shake', 'flash');
      void decoy.offsetWidth; // restart the animation
      decoy.classList.add(ctx.reducedMotion ? 'flash' : 'shake');
      run.timeout(() => decoy.classList.remove('shake', 'flash'), SHAKE_MS);
      if (run.result.hits >= MAX_DECOY_CLICKS) {
        ctx.toast('Hint: the grey one. Obviously.');
        run.end({ note: `You clicked the decoy ${run.result.hits} times` });
      } else if (run.result.hits === 1) ctx.taunt('fake-disabled');
    });
    run.listen(confirm, 'click', () =>
      run.end({ blocked: false, note: run.result.hits ? `You clicked the decoy ${run.result.hits}×` : 'You found the grey button' }),
    );
    run.timeout(() => run.end(), DURATION_MS);
    return { done: run.done, cleanup: run.cleanup };
  },
};
