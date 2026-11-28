// @ts-check

/**
 * @typedef {Object} Booking
 * @property {string|null} date  'YYYY-MM-DD'
 * @property {string|null} slot  'HH:MM'
 * @property {string} name
 */

export const NAME_MAX = 40;
/** 8 one-hour slots; the last 30-minute meeting ends at 16:30. */
export const SLOTS = ['09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00'];

/** @param {Date} d local-date ISO (not toISOString, which is UTC) */
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/**
 * The next `n` days starting today.
 * @param {number} n @param {Date} [from]
 */
export function nextDays(n, from = new Date()) {
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(from.getFullYear(), from.getMonth(), from.getDate() + i);
    return {
      iso: iso(d),
      weekday: d.toLocaleDateString('en-GB', { weekday: 'short' }),
      day: d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }),
    };
  });
}

/** 'YYYY-MM-DD' → 'Monday, 30 Nov' @param {string} isoDate */
export function formatDate(isoDate) {
  const [y, m, d] = isoDate.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  const weekday = date.toLocaleDateString('en-GB', { weekday: 'long' });
  const month = date.toLocaleDateString('en-GB', { month: 'short' });
  return `${weekday}, ${String(d).padStart(2, '0')} ${month}`;
}

/** @param {Booking} b */
export const successText = (b) => `✅ Booked: ${formatDate(/** @type {string} */ (b.date))} at ${b.slot} for ${b.name.trim()}.`;

export function createBookingModel() {
  /** @type {Booking} */
  let b = { date: null, slot: null, name: '' };
  return {
    /** @returns {Booking} */
    get: () => ({ ...b }),
    /** @param {string} d */
    setDate(d) {
      b.date = d;
    },
    /** @param {string} s */
    setSlot(s) {
      b.slot = s;
    },
    /** @param {string} n */
    setName(n) {
      b.name = n;
    },
    clearName() {
      b.name = '';
    },
    reset() {
      b = { date: null, slot: null, name: '' };
    },
    /** @returns {{ ok: true } | { ok: false, field: 'date'|'slot'|'name', message: string }} */
    validate() {
      if (!b.date) return { ok: false, field: 'date', message: 'Please choose a date.' };
      if (!b.slot) return { ok: false, field: 'slot', message: 'Please choose a time.' };
      const name = b.name.trim();
      if (!name) return { ok: false, field: 'name', message: 'Please enter your name.' };
      if (name.length > NAME_MAX) return { ok: false, field: 'name', message: `Please keep your name under ${NAME_MAX} characters.` };
      return { ok: true };
    },
  };
}
