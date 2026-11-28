// @ts-check
import { createRun, restoreAttr } from './baseTactic.js';

const FADE_MS = 600;
const RETYPE_WINDOW_MS = 15000;

/** @type {import('./baseTactic.js').Tactic} */
export default {
  id: 'amnesia-form',
  name: 'Amnesia Form',
  principle: 'Error Prevention & User Control',
  principleSource: 'Nielsen Heuristics #5 and #3',
  explanation: 'Systems must never discard user input without consent; lost work is one of the most frustrating failures.',
  goodDesign: 'Preserve input across focus changes and offer undo for anything destructive.',
  hooks: ['name-typed'],
  motion: false,
  maxUses: 1,
  maxDurationMs: 3000,
  expectedMs: 2000,
  // Never clear under the user's fingers.
  canFire: (ctx) => /** @type {HTMLInputElement} */ (ctx.el.nameInput).value.trim().length >= 2 && document.activeElement !== ctx.el.nameInput,
  fire(ctx) {
    const run = createRun(ctx);
    const input = /** @type {HTMLInputElement} */ (ctx.el.nameInput);
    const origStyle = input.getAttribute('style');
    run.save(input, 'style');
    input.style.transition = `color ${FADE_MS}ms ease`;
    input.style.color = 'transparent';

    run.timeout(() => {
      // Only the name is ever cleared — never date or slot (keeps it fair).
      input.value = '';
      ctx.model.clearName();
      restoreAttr(input, 'style', origStyle);
      run.result.hits = 1;
      ctx.toast("We tidied up your name field. You're welcome.");
      run.finish({ note: 'Erased your name' });
      const clearedAt = ctx.now();
      run.listen(input, 'input', () => {
        if (input.value.trim().length < 2) return;
        if (ctx.now() - clearedAt <= RETYPE_WINDOW_MS) ctx.reportBacktrack('amnesia-retype');
        run.cleanup();
      });
      run.timeout(run.cleanup, RETYPE_WINDOW_MS);
    }, FADE_MS);
    return { done: run.done, cleanup: run.cleanup };
  },
};
