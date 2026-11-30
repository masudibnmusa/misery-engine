// @vitest-environment jsdom
// End-to-end smoke test of the real app (main.js) in jsdom, keyboard-style clicks only.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';

const html = readFileSync(resolve(__dirname, '../index.html'), 'utf8');
const bodyHtml = html.slice(html.indexOf('<body>') + 6, html.indexOf('</body>'));
const $ = (sel) => document.querySelector(sel);
const visible = (id) => !document.getElementById(id).hidden;

async function boot(search = '') {
  vi.resetModules();
  window.history.replaceState({}, '', `/${search}`);
  document.head.innerHTML = '';
  document.body.innerHTML = bodyHtml;
  await import('../js/main.js');
  await vi.advanceTimersByTimeAsync(0);
}

function fillForm() {
  if (!$('.date-btn.selected')) $('.date-btn').click();
  if (!$('.slot-btn.selected')) $('.slot-btn').click();
  const name = $('#name-input');
  if (!name.value) {
    name.value = 'Grace';
    name.dispatchEvent(new Event('input', { bubbles: true }));
  }
}

/** Plays through every tactic like a patient keyboard user: Yes to dialogs, grey button over decoy. */
async function completeBooking() {
  for (let i = 0; i < 400 && !visible('autopsy'); i++) {
    const yes = $('[data-choice="yes"]');
    if (yes) {
      if (!yes.disabled) yes.click();
    } else if ($('#progress').hidden && $('#success-msg').hidden) {
      fillForm();
      $('#confirm-btn').click(); // also the real button while Fake Disabled is showing
    }
    await vi.advanceTimersByTimeAsync(400);
  }
}

let fetchSpy;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date', 'performance'] });
  fetchSpy = vi.fn(() => Promise.reject(new Error('no network')));
  globalThis.fetch = fetchSpy;
});
afterEach(() => vi.useRealTimers());

describe('app', () => {
  it('starts on the intro and completes a full booking by keyboard; autopsy and good version render', async () => {
    await boot('?debug=1&seed=99'); // seeded so tactics reliably fire
    expect(visible('intro')).toBe(true);
    expect(visible('booking-screen')).toBe(false);
    $('#start-btn').click();
    expect(visible('booking-screen')).toBe(true);
    expect(visible('skip-link')).toBe(true);
    fillForm();
    await vi.advanceTimersByTimeAsync(7000); // warmup → attack
    await completeBooking();

    expect(visible('autopsy')).toBe(true);
    expect($('#autopsy').textContent).toContain('Frustration Autopsy');
    expect($('#autopsy').textContent).toMatch(/Most effective weapon|escaped before the engine/);
    expect(visible('skip-link')).toBe(false);

    // Privacy: only { tacticId, profile } is sent, at most once per tactic; nothing stored.
    expect(fetchSpy).toHaveBeenCalled();
    const sent = fetchSpy.mock.calls.map(([url, init]) => {
      expect(url).toBe('/api/taunt');
      return JSON.parse(init.body);
    });
    for (const body of sent) expect(Object.keys(body).sort()).toEqual(['profile', 'tacticId']);
    expect(new Set(sent.map((b) => b.tacticId)).size).toBe(sent.length);
    expect(document.cookie).toBe('');

    $('[data-act="good"]').click();
    expect(visible('good')).toBe(true);
    const confirm = $('#good-confirm');
    expect(confirm.disabled).toBe(true);
    expect($('#good-helper').textContent).toContain('a date');
    $('#good-dates .date-btn').click();
    $('#good-slots .slot-btn').click();
    $('#good-name').value = 'Grace';
    $('#good-name').dispatchEvent(new Event('input', { bubbles: true }));
    expect(confirm.disabled).toBe(false);
    confirm.click();
    expect($('#good-result').textContent).toMatch(/Done in .* The evil version took you/);
    expect($('#good-undo').hidden).toBe(false);
    await vi.advanceTimersByTimeAsync(5000);
    expect($('#good-undo').hidden).toBe(true);

    $('#good-again').click();
    expect(visible('intro')).toBe(true);
  });

  it('skip link works on the first click during ATTACK', async () => {
    await boot();
    $('#start-btn').click();
    await vi.advanceTimersByTimeAsync(8000);
    $('#skip-link').click();
    expect(visible('good')).toBe(true);
    expect($('#good-result').textContent).toBe('');
    expect(visible('booking-screen')).toBe(false);
  });

  it('debug escape hatch: "Fine. You win." and the booking then completes with no further tactics', async () => {
    await boot('?debug=1&seed=1234');
    await vi.waitFor(() => expect($('#debug-panel')).not.toBeNull()); // panel is a dynamic import
    $('#start-btn').click();
    fillForm();
    $('#debug-panel [data-act="escape"]').click();
    expect($('#toast').textContent).toBe('Fine. You win.');
    expect(window.__misery.state.get()).toBe('MERCIFUL');
    $('#confirm-btn').click();
    await vi.advanceTimersByTimeAsync(3000);
    expect($('[data-choice="yes"]')).toBeNull();
    expect(visible('autopsy')).toBe(true);
    expect($('#autopsy').textContent).toContain('escaped before the engine');
  });

  it('the engine learns: fire records and bandit pulls accumulate in a session', async () => {
    await boot('?debug=1&seed=99');
    await vi.advanceTimersByTimeAsync(10);
    $('#start-btn').click();
    fillForm();
    await vi.advanceTimersByTimeAsync(7000);
    const { engine, bandit } = window.__misery;
    await completeBooking();
    const log = engine.getSessionLog();
    expect(log.length).toBeGreaterThan(0);
    const pulls = Object.values(bandit.snapshot()).reduce((a, s) => a + s.pulls, 0);
    expect(pulls).toBe(log.length);
  });

  it('shipped code never touches storage, and only taunts.js can make requests (C4)', () => {
    const dir = resolve(__dirname, '../js');
    const files = readdirSync(dir, { recursive: true }).filter((f) => String(f).endsWith('.js'));
    for (const f of files) {
      const src = readFileSync(resolve(dir, String(f)), 'utf8');
      expect(src, String(f)).not.toMatch(/localStorage|sessionStorage|indexedDB|document\.cookie|XMLHttpRequest|sendBeacon|WebSocket/);
      if (!String(f).endsWith('taunts.js')) expect(src, String(f)).not.toMatch(/\bfetch\(/);
    }
  });
});
