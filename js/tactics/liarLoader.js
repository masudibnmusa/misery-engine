// @ts-check
import { createRun } from './baseTactic.js';

const STEP_MS = 50;
const FINAL_HOLD_MS = 200;

/**
 * Piecewise timeline. Each segment animates `from`→`to` over `ms`.
 * @param {boolean} twice second regression?
 */
function timeline(twice) {
  return [
    { ms: 2500, from: 0, to: 99, label: null },
    { ms: 1200, from: 99, to: 99, label: '99%!' },
    { ms: 1500, from: 40, to: 90, label: 'Recalculating your commitment…', regress: true },
    ...(twice
      ? [{ ms: 1000, from: 60, to: 100, label: 'Re-verifying your availability…', regress: true }]
      : [{ ms: 800, from: 90, to: 100, label: 'Almost there… for real this time' }]),
  ];
}

/** @type {import('./baseTactic.js').Tactic} */
export default {
  id: 'liar-loader',
  name: 'Liar Loader',
  principle: 'Visibility of System Status',
  principleSource: 'Nielsen Heuristic #1',
  explanation: 'Progress indicators must be honest; a bar that goes backwards destroys trust and makes waiting feel longer.',
  goodDesign: 'Show accurate, monotonic progress — or an indeterminate spinner when the duration is unknown.',
  hooks: ['submit'],
  // Not spatial motion, so it stays eligible under reduced motion (transitions are disabled instead).
  motion: false,
  maxUses: 1,
  maxDurationMs: 9000,
  expectedMs: 800,
  canFire: () => true,
  fire(ctx) {
    const run = createRun(ctx);
    const { progress, progressBar: bar, progressLabel: label } = ctx.el;
    run.save(progress, 'hidden', 'aria-valuenow');
    run.save(bar, 'style');
    run.saveText(label);
    progress.hidden = false;
    if (ctx.reducedMotion) bar.style.transition = 'none';

    const segments = timeline(ctx.random() < 0.5);
    let seg = 0;
    let segStart = ctx.now();
    let taunted = false;
    let holding = false;
    const show = (/** @type {number} */ pct, /** @type {string|null} */ text) => {
      const p = Math.round(pct);
      bar.style.width = `${p}%`;
      progress.setAttribute('aria-valuenow', String(p));
      label.textContent = text ?? `${p < 60 ? 'Booking…' : 'Almost there…'} ${p}%`;
    };
    show(0, null);

    run.interval(() => {
      if (holding) return; // frozen at 100% during the final hold
      const s = segments[seg];
      const k = Math.min(1, (ctx.now() - segStart) / s.ms);
      show(s.from + (s.to - s.from) * k, s.label);
      if (k < 1) return;
      seg += 1;
      segStart = ctx.now();
      const next = segments[seg];
      if (!next) {
        holding = true;
        run.timeout(() => run.end({ skipProgress: true, note: `Went backwards ${run.result.hits}×` }), FINAL_HOLD_MS);
        return;
      }
      if (next.regress) {
        run.result.hits += 1;
        if (!taunted) {
          taunted = true;
          ctx.taunt('liar-loader');
        }
      }
    }, STEP_MS);
    return { done: run.done, cleanup: run.cleanup };
  },
};
