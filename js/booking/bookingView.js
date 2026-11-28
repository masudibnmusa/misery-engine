// @ts-check
import { SLOTS, nextDays } from './bookingModel.js';

/** Maps every §8.1 id to a camelCase key. */
export const ELEMENT_IDS = {
  card: 'booking-card',
  instructions: 'instructions',
  dateGrid: 'date-grid',
  slotGrid: 'slot-grid',
  nameInput: 'name-input',
  nameLabel: 'name-label',
  nameError: 'name-error',
  confirm: 'confirm-btn',
  decoy: 'decoy-btn',
  progress: 'progress',
  progressBar: 'progress-bar',
  progressLabel: 'progress-label',
  success: 'success-msg',
  dialogRoot: 'dialog-root',
  toast: 'toast',
  skipLink: 'skip-link',
  mercyIndicator: 'mercy-indicator',
};

/** @returns {Record<keyof typeof ELEMENT_IDS, HTMLElement>} */
export function collectElements(doc = document) {
  /** @type {any} */
  const el = {};
  for (const [key, id] of Object.entries(ELEMENT_IDS)) {
    el[key] = doc.getElementById(id);
    if (!el[key]) throw new Error(`Missing #${id}`);
  }
  return el;
}

/**
 * @param {{
 *   el: ReturnType<typeof collectElements>,
 *   model: ReturnType<typeof import('./bookingModel.js').createBookingModel>,
 *   onConfirm: () => void,
 *   onNameTyped: () => void,
 * }} opts
 */
export function createBookingView({ el, model, onConfirm, onNameTyped }) {
  const input = /** @type {HTMLInputElement} */ (el.nameInput);

  /** @param {HTMLElement} grid @param {HTMLElement|null} chosen */
  const markSelected = (grid, chosen) => {
    for (const b of grid.querySelectorAll('button')) {
      b.classList.toggle('selected', b === chosen);
      b.setAttribute('aria-pressed', String(b === chosen));
    }
  };
  /** @param {boolean} disabled */
  const setSlotsDisabled = (disabled) => {
    for (const b of el.slotGrid.querySelectorAll('button')) /** @type {HTMLButtonElement} */ (b).disabled = disabled;
  };

  function render() {
    el.dateGrid.innerHTML = nextDays(7)
      .map(
        (d) =>
          `<button type="button" class="date-btn" data-date="${d.iso}" aria-pressed="false"><span class="date-wd">${d.weekday}</span><span class="date-day">${d.day}</span></button>`,
      )
      .join('');
    el.slotGrid.innerHTML = SLOTS.map((s) => `<button type="button" class="slot-btn" data-slot="${s}" aria-pressed="false" disabled>${s}</button>`).join('');
  }

  el.dateGrid.addEventListener('click', (e) => {
    const b = /** @type {HTMLElement|null} */ (/** @type {Element} */ (e.target).closest('.date-btn'));
    if (!b) return;
    model.setDate(/** @type {string} */ (b.dataset.date));
    markSelected(el.dateGrid, b);
    setSlotsDisabled(false);
  });
  el.slotGrid.addEventListener('click', (e) => {
    const b = /** @type {HTMLButtonElement|null} */ (/** @type {Element} */ (e.target).closest('.slot-btn'));
    if (!b || b.disabled) return;
    model.setSlot(/** @type {string} */ (b.dataset.slot));
    markSelected(el.slotGrid, b);
  });
  input.addEventListener('input', () => model.setName(input.value));
  const nameTyped = () => {
    if (input.value.trim().length >= 2 && document.activeElement !== input) onNameTyped();
  };
  input.addEventListener('blur', nameTyped);
  window.addEventListener('scroll', nameTyped, { passive: true });
  el.confirm.addEventListener('click', () => onConfirm());

  return {
    reset() {
      render();
      input.value = '';
      el.nameError.textContent = '';
      el.success.textContent = '';
      el.success.hidden = true;
      el.progress.hidden = true;
      el.card.classList.remove('is-booked');
      /** @type {HTMLButtonElement} */ (el.confirm).disabled = false;
    },
    /** @param {{ field: 'date'|'slot'|'name', message: string }} v */
    showError(v) {
      el.nameError.textContent = v.message;
      const target =
        v.field === 'name' ? input : /** @type {HTMLElement|null} */ ((v.field === 'date' ? el.dateGrid : el.slotGrid).querySelector('button:not([disabled])'));
      target?.focus();
    },
    clearError() {
      el.nameError.textContent = '';
    },
    /** Honest progress: 0 → 100% over `ms`. @param {number} ms */
    runProgress(ms) {
      el.progress.hidden = false;
      el.progressLabel.textContent = 'Booking…';
      const start = performance.now();
      return new Promise((resolve) => {
        const id = setInterval(() => {
          const pct = Math.min(100, Math.round(((performance.now() - start) / ms) * 100));
          el.progressBar.style.width = `${pct}%`;
          el.progress.setAttribute('aria-valuenow', String(pct));
          if (pct < 100) return;
          clearInterval(id);
          el.progress.hidden = true;
          el.progressBar.style.width = '0%';
          resolve(undefined);
        }, 40);
      });
    },
    /** @param {string} text */
    showSuccess(text) {
      el.success.textContent = text;
      el.success.hidden = false;
      el.card.classList.add('is-booked');
      /** @type {HTMLButtonElement} */ (el.confirm).disabled = true;
    },
  };
}
