// @ts-check

/**
 * @param {string} sel
 * @param {ParentNode} [root]
 * @returns {HTMLElement}
 */
export function qs(sel, root = document) {
  const el = root.querySelector(sel);
  if (!el) throw new Error(`Missing element: ${sel}`);
  return /** @type {HTMLElement} */ (el);
}

/**
 * Distance from a point to the nearest edge of a rect (0 when inside).
 * @param {number} x
 * @param {number} y
 * @param {{left:number,top:number,right:number,bottom:number}} r
 */
export function distToRect(x, y, r) {
  const dx = Math.max(r.left - x, 0, x - r.right);
  const dy = Math.max(r.top - y, 0, y - r.bottom);
  return Math.hypot(dx, dy);
}

/** @param {string} s */
export function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}
