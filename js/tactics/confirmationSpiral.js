// @ts-check
import { createRun } from './baseTactic.js';

const QUESTIONS = [
  'Are you sure you want to book this meeting?',
  'Really sure? Meetings are a big commitment.',
  'Sure-sure? Like, *sure* sure?',
  "Final answer? We'll pretend we didn't ask the last three times.",
];
const YES_DELAY_MS = 300;

/** @type {import('./baseTactic.js').Tactic} */
export default {
  id: 'confirmation-spiral',
  name: 'Confirmation Spiral',
  principle: 'Flexibility & Efficiency of Use',
  principleSource: 'Nielsen Heuristic #7',
  explanation: 'Redundant confirmations waste time and train users to click through without reading.',
  goodDesign: 'Confirm only destructive or irreversible actions, once, and offer undo instead.',
  hooks: ['confirm-click'],
  motion: false,
  maxUses: 2,
  maxDurationMs: 20000,
  expectedMs: 1000,
  canFire: () => true,
  fire(ctx) {
    const run = createRun(ctx, { blocked: true });
    // Fast clickers get the full spiral: their speed is exactly what this punishes.
    const length = ctx.profile === 'speedrunner' ? 4 : 2 + Math.floor(ctx.random() * 3);

    (async () => {
      for (let i = 0; i < length; i++) {
        const choice = await ctx.dialog({ title: QUESTIONS[i], yesDelayMs: YES_DELAY_MS, signal: run.signal });
        if (run.isCleaned()) return;
        run.result.hits += 1;
        if (i === 1) ctx.taunt('confirmation-spiral');
        if (choice === 'no') {
          ctx.reportBacktrack('spiral-no');
          return run.end({ blocked: true, note: `Gave up after ${i + 1} confirmation${i ? 's' : ''}` });
        }
      }
      run.end({ blocked: false, note: `Made you confirm ${length} times` });
    })();
    return { done: run.done, cleanup: run.cleanup };
  },
};
