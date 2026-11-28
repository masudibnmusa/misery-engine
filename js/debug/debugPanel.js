// @ts-check
import { escapeHtml as e } from '../util/dom.js';

const REFRESH_MS = 250;

/**
 * Live posterior visualisation (?debug=1). Excluded from tracking by its id.
 * @param {{
 *   getSession: () => any,
 *   state: { get: () => string },
 *   tactics: import('../tactics/baseTactic.js').Tactic[],
 *   actions: { forceFire: (id: string) => void, triggerEscape: () => void, resetBandit: () => void },
 * }} opts
 */
export function createDebugPanel({ getSession, state, tactics, actions }) {
  const panel = document.createElement('aside');
  panel.id = 'debug-panel';
  panel.setAttribute('aria-label', 'Debug panel');
  panel.innerHTML = `
    <div class="dbg-head"><strong>Misery Engine · debug</strong><button type="button" data-act="toggle" aria-expanded="true">–</button></div>
    <div class="dbg-body">
      <div class="dbg-status"></div>
      <table class="dbg-arms"><thead><tr><th>Tactic</th><th>left</th><th>α</th><th>β</th><th>mean</th><th>θ</th></tr></thead><tbody></tbody></table>
      <div class="dbg-controls">
        <label>Force fire ▾ <select>${tactics.map((t) => `<option value="${t.id}">${e(t.name)} (${t.hooks.join(', ')})</option>`).join('')}</select></label>
        <button type="button" data-act="force">Arm</button>
        <button type="button" data-act="escape">Trigger escape hatch</button>
        <button type="button" data-act="reset">Reset bandit</button>
      </div>
      <ol class="dbg-log" reversed></ol>
    </div>`;
  document.body.append(panel);
  const q = (/** @type {string} */ s) => /** @type {HTMLElement} */ (panel.querySelector(s));

  panel.addEventListener('click', (ev) => {
    const act = /** @type {HTMLElement} */ (ev.target).closest('[data-act]')?.getAttribute('data-act');
    if (act === 'toggle') {
      const body = q('.dbg-body');
      body.hidden = !body.hidden;
      q('[data-act="toggle"]').textContent = body.hidden ? '+' : '–';
      q('[data-act="toggle"]').setAttribute('aria-expanded', String(!body.hidden));
    } else if (act === 'force') actions.forceFire(/** @type {HTMLSelectElement} */ (q('select')).value);
    else if (act === 'escape') actions.triggerEscape();
    else if (act === 'reset') actions.resetBandit();
  });

  const s1 = (/** @type {number} */ ms) => `${(ms / 1000).toFixed(1)}s`;
  function update() {
    const s = getSession();
    if (!s) {
      q('.dbg-status').textContent = `state ${state.get()} · no session`;
      return;
    }
    const now = s.clock.now();
    const st = s.engine.status();
    const snap = s.bandit.snapshot();
    const hatch = st.escapeAt === null ? '—' : st.live ? s1(Math.max(0, st.escapeAt - now)) : 'off';
    q('.dbg-status').innerHTML =
      `state <b>${e(state.get())}</b> · profile <b>${e(s.profile)}</b> · t ${s1(now)} · hatch ${hatch}<br>active <b>${e(st.active ?? '—')}</b>${st.forced ? ` · armed <b>${e(st.forced)}</b>` : ''}${s.mercy ? ' · mercy' : ''}`;
    q('.dbg-arms tbody').innerHTML = tactics
      .map((t) => {
        const a = snap[t.id];
        return `<tr><td>${e(t.name)}</td><td>${st.usesLeft[t.id]}</td><td>${a.alpha.toFixed(2)}</td><td>${a.beta.toFixed(2)}</td>
          <td><span class="dbg-bar"><span style="width:${Math.round(a.mean * 100)}%"></span></span>${a.mean.toFixed(2)}</td>
          <td>${a.lastSample === null ? '—' : a.lastSample.toFixed(2)}</td></tr>`;
      })
      .join('');
    q('.dbg-log').innerHTML = s.engine
      .getSessionLog()
      .slice(-10)
      .reverse()
      .map(
        (/** @type {any} */ r) =>
          `<li><b>${e(r.tacticId)}</b> @${e(r.hook)}${r.explored ? ' (ε)' : ''}${r.forced ? ' (forced)' : ''} → <b>${r.reward.toFixed(2)}</b>
          <span class="dbg-parts">${Object.entries(r.rewardParts)
            .map(([k, v]) => `${k} ${/** @type {number} */ (v).toFixed(2)}`)
            .join(' · ')}</span></li>`,
      )
      .join('');
  }
  update();
  setInterval(update, REFRESH_MS);
}
