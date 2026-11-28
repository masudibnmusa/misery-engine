// @ts-check
import { SLOTS, createBookingModel, nextDays, successText, NAME_MAX } from '../booking/bookingModel.js';
import { TACTICS_BY_ID } from '../tactics/index.js';
import { formatDuration } from '../autopsy/autopsy.js';
import { escapeHtml as e } from '../util/dom.js';

const UNDO_MS = 5000;

/** Small toggleable note mapping an improvement to the principle the evil version broke. @param {string} id */
const why = (id) => {
  const t = TACTICS_BY_ID[id];
  return `<details class="why"><summary>ℹ️ why</summary><p><strong>${e(t.principle)}</strong> (${e(t.principleSource)}) — the evil version's <em>${e(t.name)}</em> broke this. ${e(t.goodDesign)}</p></details>`;
};

/**
 * The same task, designed well. No tracker, no engine, no tactics.
 * @param {HTMLElement} root
 * @param {{ evilMs: number|null, onAgain: () => void }} opts
 */
export function renderGoodVersion(root, { evilMs, onAgain }) {
  const model = createBookingModel();
  /** @type {number|null} */ let t0 = null;
  /** @type {any} */ let undoTimer;
  let nameTouched = false;

  root.innerHTML = `
    <div class="good-wrap">
      <h1 id="good-title" tabindex="-1">The Good Version</h1>
      <p class="muted">Same task, no tricks. Each improvement has a <em>ℹ️ why</em> note.</p>
      <div class="card" id="good-card">
        <p class="good-instructions">Book a 30-minute meeting. Pick a date, pick a time, tell us your name.</p>
        ${why('shrinking-text')}
        <fieldset><legend>Date</legend>
          <div class="date-grid" id="good-dates">${nextDays(7)
            .map(
              (d) =>
                `<button type="button" class="date-btn" data-date="${d.iso}" aria-pressed="false"><span class="date-wd">${d.weekday}</span><span class="date-day">${d.day}</span></button>`,
            )
            .join('')}</div>
        </fieldset>
        <fieldset><legend>Time</legend>
          <div class="slot-grid" id="good-slots">${SLOTS.map((s) => `<button type="button" class="slot-btn" data-slot="${s}" aria-pressed="false">${s}</button>`).join('')}</div>
        </fieldset>
        <label for="good-name" class="field-label">Your name</label>
        <input id="good-name" type="text" maxlength="${NAME_MAX}" autocomplete="name" aria-describedby="good-name-error">
        <p class="field-error" id="good-name-error" aria-live="polite"></p>
        ${why('amnesia-form')}
        <div class="actions">
          <button type="button" class="btn btn-primary btn-large" id="good-confirm" aria-describedby="good-helper" disabled>Confirm booking</button>
        </div>
        <p class="helper" id="good-helper" aria-live="polite"></p>
        ${why('fake-disabled')}
        ${why('drifting-button')}
        ${why('vague-error')}
        <div id="good-success" class="good-success" hidden>
          <p id="good-success-text" aria-live="polite"></p>
          <p><button type="button" class="link-btn" id="good-undo">Undo</button> <span class="muted" id="good-undo-note"></span></p>
          <p class="good-result" id="good-result"></p>
          ${why('confirmation-spiral')}
          ${why('liar-loader')}
          ${why('label-swap')}
        </div>
      </div>
      <p><button type="button" class="btn btn-secondary" id="good-again">Try the evil version again</button></p>
    </div>`;

  const $ = (/** @type {string} */ id) => /** @type {HTMLElement} */ (root.querySelector(`#${id}`));
  const name = /** @type {HTMLInputElement} */ ($('good-name'));
  const confirm = /** @type {HTMLButtonElement} */ ($('good-confirm'));

  function update() {
    const b = model.get();
    const missing = [!b.date && 'a date', !b.slot && 'a time', !b.name.trim() && 'your name'].filter(Boolean);
    confirm.disabled = missing.length > 0;
    $('good-helper').textContent = missing.length ? `Still needed: ${missing.join(', ')}.` : 'Ready when you are.';
    $('good-name-error').textContent = nameTouched && !b.name.trim() ? 'Please enter your name (1–40 characters).' : '';
  }
  /** @param {HTMLElement} grid @param {Element} chosen */
  const select = (grid, chosen) => {
    for (const b of grid.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b === chosen));
    for (const b of grid.querySelectorAll('button')) b.classList.toggle('selected', b === chosen);
  };
  const start = () => (t0 ??= performance.now());

  $('good-card').addEventListener('pointerdown', start);
  $('good-card').addEventListener('keydown', start);
  $('good-dates').addEventListener('click', (ev) => {
    const b = /** @type {HTMLElement|null} */ (/** @type {Element} */ (ev.target).closest('[data-date]'));
    if (!b) return;
    start();
    model.setDate(/** @type {string} */ (b.dataset.date));
    select($('good-dates'), b);
    update();
  });
  $('good-slots').addEventListener('click', (ev) => {
    const b = /** @type {HTMLElement|null} */ (/** @type {Element} */ (ev.target).closest('[data-slot]'));
    if (!b) return;
    start();
    model.setSlot(/** @type {string} */ (b.dataset.slot));
    select($('good-slots'), b);
    update();
  });
  name.addEventListener('input', () => {
    model.setName(name.value);
    update();
  });
  name.addEventListener('blur', () => {
    nameTouched = true;
    update();
  });
  confirm.addEventListener('click', () => {
    if (!model.validate().ok) return update();
    const ms = performance.now() - (t0 ?? performance.now());
    $('good-success-text').textContent = successText(model.get());
    $('good-result').textContent =
      `Done in ${formatDuration(ms)}. ${evilMs === null ? 'You skipped the evil version — sensible.' : `The evil version took you ${formatDuration(evilMs)}.`}`;
    $('good-success').hidden = false;
    confirm.hidden = true;
    const undo = $('good-undo');
    undo.hidden = false;
    $('good-undo-note').textContent = `(available for ${UNDO_MS / 1000} s)`;
    undo.focus();
    clearTimeout(undoTimer);
    undoTimer = setTimeout(() => {
      undo.hidden = true;
      $('good-undo-note').textContent = '';
    }, UNDO_MS);
  });
  $('good-undo').addEventListener('click', () => {
    clearTimeout(undoTimer);
    $('good-success').hidden = true;
    confirm.hidden = false;
    confirm.focus(); // inputs are preserved
  });
  $('good-again').addEventListener('click', () => {
    clearTimeout(undoTimer);
    onAgain();
  });
  update();
  $('good-title').focus();
}
