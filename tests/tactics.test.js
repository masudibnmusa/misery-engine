// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { TACTICS } from '../js/tactics/index.js';
import { collectElements } from '../js/booking/bookingView.js';
import { createBookingModel } from '../js/booking/bookingModel.js';
import { openDialog } from '../js/booking/dialog.js';
import { mulberry32 } from '../js/util/random.js';

const html = readFileSync(resolve(__dirname, '../index.html'), 'utf8');
const bodyHtml = html.slice(html.indexOf('<body>') + 6, html.indexOf('</body>'));
const FIELDS = ['id', 'name', 'principle', 'principleSource', 'explanation', 'goodDesign'];

/** @param {AbortSignal} signal @param {string} hook */
function makeCtx(signal, hook = 'confirm-click') {
  const el = collectElements();
  const model = createBookingModel();
  model.setDate('2026-12-01');
  model.setSlot('10:00');
  model.setName('Ada');
  /** @type {HTMLInputElement} */ (el.nameInput).value = 'Ada';
  return {
    el,
    model,
    now: () => Date.now(),
    random: mulberry32(1),
    reportMisclick: vi.fn(),
    reportBacktrack: vi.fn(),
    toast: vi.fn(),
    taunt: vi.fn(),
    dialog: (opts) => openDialog(el.dialogRoot, opts),
    pointer: () => ({ x: 0, y: 0 }),
    pointerType: () => 'mouse',
    hovered: () => el.instructions,
    reducedMotion: false,
    profile: 'average',
    signal,
    hook,
    lastFiredOnHook: () => null,
  };
}

const snapshot = () => document.body.innerHTML;

beforeEach(() => {
  vi.useFakeTimers();
  document.body.innerHTML = bodyHtml;
  // Give the grids real buttons, like the app does.
  document.getElementById('date-grid').innerHTML = '<button type="button" class="date-btn" data-date="2026-12-01">1</button>';
  document.getElementById('slot-grid').innerHTML = '<button type="button" class="slot-btn" data-slot="10:00">10:00</button>';
});
afterEach(() => vi.useRealTimers());

describe.each(TACTICS.map((t) => [t.id, t]))('%s', (_id, tactic) => {
  it('has all required metadata', () => {
    for (const f of FIELDS) expect(typeof tactic[f] === 'string' && tactic[f].length > 0, f).toBe(true);
    expect(Array.isArray(tactic.hooks) && tactic.hooks.length > 0).toBe(true);
    expect(typeof tactic.motion).toBe('boolean');
    for (const f of ['maxUses', 'maxDurationMs', 'expectedMs']) expect(tactic[f]).toBeGreaterThan(0);
    expect(typeof tactic.canFire).toBe('function');
    expect(typeof tactic.fire).toBe('function');
  });

  it('canFire is true in a prepared form', () => {
    const ctx = makeCtx(new AbortController().signal, tactic.hooks[0]);
    expect(tactic.canFire(ctx)).toBe(true);
  });

  it('fire() then cleanup() restores the DOM exactly, and cleanup twice is safe', async () => {
    const ctx = makeCtx(new AbortController().signal, tactic.hooks[0]);
    const before = snapshot();
    const skipBefore = ctx.el.skipLink.outerHTML;
    const run = tactic.fire(ctx);
    await vi.advanceTimersByTimeAsync(700); // mid-run: dialogs open, fades done, loaders moving
    expect(ctx.el.skipLink.outerHTML).toBe(skipBefore);
    run.cleanup();
    run.cleanup();
    await vi.advanceTimersByTimeAsync(20000);
    const result = await run.done;
    expect(typeof result.hits).toBe('number');
    expect(snapshot()).toBe(before);
    expect(ctx.el.skipLink.outerHTML).toBe(skipBefore);
  });

  it('aborting ctx.signal cleans up and resolves done', async () => {
    const ac = new AbortController();
    const ctx = makeCtx(ac.signal, tactic.hooks[0]);
    const before = snapshot();
    const run = tactic.fire(ctx);
    await vi.advanceTimersByTimeAsync(100);
    ac.abort();
    await vi.advanceTimersByTimeAsync(1000);
    await run.done;
    expect(snapshot()).toBe(before);
  });

  it('ends on its own within maxDurationMs + grace', async () => {
    const ctx = makeCtx(new AbortController().signal, tactic.hooks[0]);
    const run = tactic.fire(ctx);
    let settled = false;
    run.done.then(() => (settled = true));
    await vi.advanceTimersByTimeAsync(tactic.maxDurationMs + 1000);
    // Dialog tactics wait for the user by design; the engine's timeout covers them.
    if (!['label-swap', 'confirmation-spiral'].includes(tactic.id)) expect(settled).toBe(true);
    run.cleanup();
  });
});

describe('tactic behaviour', () => {
  const byId = Object.fromEntries(TACTICS.map((t) => [t.id, t]));

  it('label swap: "No" reports a misclick + backtrack and returns to the form', async () => {
    const ctx = makeCtx(new AbortController().signal);
    const run = byId['label-swap'].fire(ctx);
    await vi.advanceTimersByTimeAsync(600);
    expect(document.querySelector('.dialog-actions.swapped')).not.toBeNull();
    document.querySelector('[data-choice="no"]').click();
    const r = await run.done;
    expect(r.blocked).toBe(true);
    expect(ctx.reportMisclick).toHaveBeenCalledWith('label-swap');
    expect(ctx.reportBacktrack).toHaveBeenCalledWith('label-swap-no');
  });

  it('label swap: "Yes" lets the pipeline continue; Escape counts as No', async () => {
    let ctx = makeCtx(new AbortController().signal);
    let run = byId['label-swap'].fire(ctx);
    document.querySelector('[data-choice="yes"]').click();
    expect((await run.done).blocked).toBe(false);
    ctx = makeCtx(new AbortController().signal);
    run = byId['label-swap'].fire(ctx);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect((await run.done).blocked).toBe(true);
  });

  it('confirmation spiral: speedrunners get 4 dialogs, Yes after a delay', async () => {
    const ctx = { ...makeCtx(new AbortController().signal), profile: 'speedrunner' };
    const run = byId['confirmation-spiral'].fire(ctx);
    for (let i = 0; i < 4; i++) {
      const yes = document.querySelector('[data-choice="yes"]');
      expect(yes.disabled).toBe(true);
      await vi.advanceTimersByTimeAsync(350);
      yes.click();
      await vi.advanceTimersByTimeAsync(0);
    }
    const r = await run.done;
    expect(r.hits).toBe(4);
    expect(r.blocked).toBe(false);
  });

  it('liar loader regresses and finishes within 9 s', async () => {
    const ctx = makeCtx(new AbortController().signal, 'submit');
    const run = byId['liar-loader'].fire(ctx);
    await vi.advanceTimersByTimeAsync(9000);
    const r = await run.done;
    expect(r.hits).toBeGreaterThanOrEqual(1);
    expect(r.skipProgress).toBe(true);
    expect(ctx.el.progress.hidden).toBe(true);
  });

  it('vague error cannot fire twice in a row', () => {
    const ctx = { ...makeCtx(new AbortController().signal, 'name-validate'), lastFiredOnHook: () => 'vague-error' };
    expect(byId['vague-error'].canFire(ctx)).toBe(false);
  });

  it('amnesia clears only the name and never while focused', async () => {
    const ctx = makeCtx(new AbortController().signal, 'name-typed');
    ctx.el.nameInput.focus();
    expect(byId['amnesia-form'].canFire(ctx)).toBe(false);
    ctx.el.nameInput.blur();
    const run = byId['amnesia-form'].fire(ctx);
    await vi.advanceTimersByTimeAsync(700);
    await run.done;
    expect(ctx.el.nameInput.value).toBe('');
    expect(ctx.model.get()).toMatchObject({ name: '', date: '2026-12-01', slot: '10:00' });
    run.cleanup();
  });

  it('fake disabled: the real grey button still works and is not disabled', async () => {
    const ctx = makeCtx(new AbortController().signal, 'confirm-click');
    const run = byId['fake-disabled'].fire(ctx);
    expect(ctx.el.confirm.hasAttribute('disabled')).toBe(false);
    ctx.el.decoy.click();
    expect(ctx.reportMisclick).toHaveBeenCalledWith('decoy');
    ctx.el.confirm.click();
    const r = await run.done;
    expect(r.blocked).toBe(false);
    expect(r.hits).toBe(1);
  });

  it('drifting button is ineligible on touch', () => {
    const ctx = { ...makeCtx(new AbortController().signal, 'pointer-near-confirm'), pointerType: () => 'touch' };
    expect(byId['drifting-button'].canFire(ctx)).toBe(false);
  });
});
