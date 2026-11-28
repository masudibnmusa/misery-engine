// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import { createTracker } from '../js/engine/tracker.js';

let t = 0;
const clock = { now: () => t };
let root;
let tracker;

/** @param {Element} target @param {number} x @param {number} y */
const click = (target, x, y) => target.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: x, clientY: y, detail: 1 }));
const move = (x, y) => document.body.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: x, clientY: y }));
const signals = (type) => tracker.getLog().signals.filter((s) => s.type === type);

beforeEach(() => {
  t = 0;
  document.body.innerHTML = `<div id="booking-card"><p id="blank">text</p>
    <button data-date="2026-01-01" id="d1"></button><button data-date="2026-01-02" id="d2"></button></div>
    <a id="skip-link" href="#">skip</a>`;
  root = document.getElementById('booking-card');
  tracker?.stop();
  tracker = createTracker({ root, clock });
  tracker.start();
});

describe('tracker', () => {
  it('detects one rage click for 3 clicks in 600 ms within 30 px', () => {
    const p = document.getElementById('blank');
    click(p, 100, 100);
    t = 300;
    click(p, 110, 110);
    t = 600;
    click(p, 120, 100);
    t = 650;
    click(p, 115, 105); // same burst: not emitted twice
    expect(signals('rageClick')).toHaveLength(1);
  });

  it('spread-out clicks are not rage clicks', () => {
    const p = document.getElementById('blank');
    for (let i = 0; i < 5; i++) {
      t = i * 800;
      click(p, 100, 100);
    }
    expect(signals('rageClick')).toHaveLength(0);
    t = 5000;
    click(p, 100, 100);
    t = 5100;
    click(p, 300, 300);
    t = 5200;
    click(p, 500, 100);
    expect(signals('rageClick')).toHaveLength(0);
  });

  it('detects hesitation when the pointer stays still, with its duration', () => {
    move(100, 100);
    t = 500;
    move(103, 101);
    t = 2100;
    move(300, 300); // pause of 2100 ms ends
    const h = signals('hesitation');
    expect(h).toHaveLength(1);
    expect(h[0].duration).toBe(2100);
    t = 2500;
    move(600, 600); // short pause: no signal
    expect(signals('hesitation')).toHaveLength(1);
  });

  it('counts a backtrack when re-selecting a different date', () => {
    click(document.getElementById('d1'), 1, 1);
    t = 2000;
    click(document.getElementById('d1'), 1, 1);
    expect(signals('backtrack')).toHaveLength(0);
    t = 4000;
    click(document.getElementById('d2'), 1, 1);
    expect(signals('backtrack')).toHaveLength(1);
  });

  it('statsBetween filters by time', () => {
    const p = document.getElementById('blank');
    t = 100;
    click(p, 10, 10);
    t = 2000;
    click(p, 10, 10);
    t = 3000;
    click(p, 10, 10);
    expect(tracker.statsBetween(0, 1000).clicks).toBe(1);
    expect(tracker.statsBetween(1500, 3000).clicks).toBe(2);
    expect(tracker.statsBetween(1500, 3000).medianInterClickMs).toBe(1000);
    tracker.reportMisclick('x');
    expect(tracker.statsBetween(2999, 3001).misclicks).toBe(1);
  });

  it('excludes the skip link', () => {
    click(document.getElementById('skip-link'), 5, 5);
    expect(tracker.getLog().raw).toHaveLength(0);
  });

  it('stop() removes all listeners', () => {
    tracker.stop();
    click(document.getElementById('blank'), 1, 1);
    move(1, 1);
    document.body.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'a' }));
    expect(tracker.getLog().raw).toHaveLength(0);
  });

  it('baseline() returns per-second rates over warmup', () => {
    const p = document.getElementById('blank');
    for (let i = 0; i < 4; i++) {
      t = i * 1000;
      click(p, i * 100, 0);
    }
    t = 2000;
    tracker.markWarmupEnd();
    t = 9000;
    expect(tracker.baseline().clicks).toBeCloseTo(3 / 2);
  });
});
