// @ts-check
import { createRun } from './baseTactic.js';

const MESSAGES = [
  'Something is wrong. You know what you did.',
  'Error: Name is too name-like.',
  'Invalid input. Please input validly.',
  "This name has been flagged as 'a name'.",
];
const EDIT_WINDOW_MS = 10000;

/** @type {import('./baseTactic.js').Tactic} */
export default {
  id: 'vague-error',
  name: 'Vague Error',
  principle: 'Help Users Recognize, Diagnose & Recover from Errors',
  principleSource: 'Nielsen Heuristic #9',
  explanation: 'Error messages must say what went wrong and how to fix it; vague blame leaves users guessing.',
  goodDesign: 'State the problem in plain language, point to the exact field, and suggest a fix.',
  hooks: ['name-validate'],
  motion: false,
  maxUses: 2,
  maxDurationMs: 30000,
  expectedMs: 500,
  // Never reject twice in a row: the attempt after a vague error must get through.
  canFire: (ctx) => ctx.model.validate().ok && ctx.lastFiredOnHook('name-validate') !== 'vague-error',
  fire(ctx) {
    const run = createRun(ctx, { hits: 1 });
    const { nameError, card, confirm, nameInput } = ctx.el;
    run.saveText(nameError);
    run.save(card, 'class');
    nameError.textContent = MESSAGES[Math.floor(ctx.random() * MESSAGES.length)];
    card.classList.add('card-error'); // blame the whole card, not the field
    ctx.taunt('vague-error');

    // The error lingers after the pipeline returns; it clears on the next Confirm.
    const started = ctx.now();
    let edited = false;
    run.listen(nameInput, 'input', () => {
      if (edited || ctx.now() - started > EDIT_WINDOW_MS) return;
      edited = true;
      ctx.reportBacktrack('vague-error-edit');
      run.result.hits += 1;
      run.result.note = 'You edited a perfectly valid name';
    });
    run.listen(confirm, 'click', () => run.cleanup(), { capture: true });
    run.finish({ blocked: true, note: 'Rejected a valid name' });
    return { done: run.done, cleanup: run.cleanup };
  },
};
