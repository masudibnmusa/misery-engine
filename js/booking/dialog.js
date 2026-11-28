// @ts-check

let seq = 0;

/**
 * Accessible modal yes/no dialog: role=dialog, aria-modal, labelled, focus-trapped,
 * Escape = "no", focus returns to the trigger on close.
 * @param {HTMLElement} root
 * @param {import('../tactics/baseTactic.js').DialogOptions} opts
 * @returns {Promise<'yes'|'no'>}
 */
export function openDialog(root, { title, message = '', yesLabel = 'Yes', noLabel = 'No', yesDelayMs = 0, onOpen, signal }) {
  return new Promise((resolve) => {
    const id = `dlg-${++seq}`;
    const trigger = /** @type {HTMLElement|null} */ (document.activeElement);
    const backdrop = document.createElement('div');
    backdrop.className = 'dialog-backdrop';
    backdrop.innerHTML = `
      <div class="dialog" role="dialog" aria-modal="true" aria-labelledby="${id}-t" aria-describedby="${id}-m" tabindex="-1">
        <h2 class="dialog-title" id="${id}-t"></h2>
        <p class="dialog-message" id="${id}-m"></p>
        <div class="dialog-actions">
          <button type="button" class="btn btn-secondary" data-choice="no"></button>
          <button type="button" class="btn btn-primary" data-choice="yes"></button>
        </div>
      </div>`;
    const q = (/** @type {string} */ s) => /** @type {HTMLElement} */ (backdrop.querySelector(s));
    const dialog = q('.dialog');
    const actions = q('.dialog-actions');
    const yes = /** @type {HTMLButtonElement} */ (q('[data-choice="yes"]'));
    const no = /** @type {HTMLButtonElement} */ (q('[data-choice="no"]'));
    q('.dialog-title').textContent = title;
    q('.dialog-message').textContent = message;
    q('.dialog-message').hidden = !message;
    yes.textContent = yesLabel;
    no.textContent = noLabel;
    root.appendChild(backdrop);

    let closed = false;
    /** @type {any} */ let delayTimer;
    /** @param {'yes'|'no'} choice */
    const close = (choice) => {
      if (closed) return;
      closed = true;
      clearTimeout(delayTimer);
      document.removeEventListener('keydown', onKey, true);
      backdrop.removeEventListener('click', onClick);
      signal?.removeEventListener('abort', onAbort);
      backdrop.remove();
      if (trigger && document.contains(trigger)) trigger.focus();
      resolve(choice);
    };
    /** @param {KeyboardEvent} e */
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        close('no');
      } else if (e.key === 'Tab') {
        const items = [no, yes].filter((b) => !b.disabled);
        if (!items.length) return e.preventDefault();
        const i = items.indexOf(/** @type {any} */ (document.activeElement));
        const next = e.shiftKey ? (i <= 0 ? items.length - 1 : i - 1) : (i + 1) % items.length;
        e.preventDefault();
        items[next].focus();
      }
    };
    /** @param {MouseEvent} e */
    const onClick = (e) => {
      const b = /** @type {HTMLButtonElement|null} */ (/** @type {Element} */ (e.target).closest('[data-choice]'));
      if (b && !b.disabled) close(/** @type {'yes'|'no'} */ (b.dataset.choice));
    };
    const onAbort = () => close('no');
    document.addEventListener('keydown', onKey, true);
    backdrop.addEventListener('click', onClick);
    if (signal?.aborted) return close('no');
    signal?.addEventListener('abort', onAbort, { once: true });

    if (yesDelayMs > 0) {
      // Delayed Yes: stops double-click skipping (and is mildly annoying).
      yes.disabled = true;
      yes.classList.add('is-pending');
      dialog.focus();
      delayTimer = setTimeout(() => {
        yes.disabled = false;
        yes.classList.remove('is-pending');
        if (document.activeElement === dialog) yes.focus();
      }, yesDelayMs);
    } else {
      yes.focus();
    }
    onOpen?.({ dialog, yes, no, actions });
  });
}
