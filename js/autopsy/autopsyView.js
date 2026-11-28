// @ts-check
import { formatDuration } from './autopsy.js';
import { escapeHtml as e } from '../util/dom.js';

const pct = (/** @type {number} */ x) => `${Math.round(x * 100)}%`;

/** @param {import('./autopsy.js').TacticSummary} t @param {string} label */
const weaponCard = (t, label) => `
  <article class="weapon">
    <p class="weapon-label">${e(label)}</p>
    <h3>${e(t.name)}</h3>
    <p class="weapon-principle">Violated: <strong>${e(t.principle)}</strong> <span class="muted">(${e(t.principleSource)})</span></p>
    <p class="weapon-cost">Cost you: ${e(formatDuration(t.costMs))}, ${t.rageClicks} rage click${t.rageClicks === 1 ? '' : 's'}${t.notes.length ? ` · ${e(t.notes[0])}` : ''}</p>
    <p>${e(t.explanation)}</p>
    <p class="weapon-good"><em>Good design would:</em> ${e(t.goodDesign)}</p>
  </article>`;

/**
 * @param {HTMLElement} root
 * @param {import('./autopsy.js').AutopsyReport} r
 * @param {{ onGood: () => void, onAgain: () => void }} actions
 */
export function renderAutopsy(root, r, { onGood, onAgain }) {
  const body = !r.tactics.length
    ? `<p class="autopsy-empty">You escaped before the engine could learn anything. Smart.</p>`
    : `
      <section class="headline" aria-label="Headline numbers">
        <div><span class="big">${e(formatDuration(r.totalMs))}</span><span>Total time</span></div>
        <div><span class="big">~${e(formatDuration(r.normalMs))}</span><span>Normal app</span></div>
        <div><span class="big">×${r.miseryMultiplier}</span><span>Misery multiplier</span></div>
        <div><span class="big">${r.totalRageClicks}</span><span>Rage clicks</span></div>
        <div><span class="big">${r.totalMisclicks}</span><span>Misclicks</span></div>
      </section>
      <section class="profile-box">
        <h2>Your profile: ${e(r.profile.name)}</h2>
        <p>${e(r.profile.line)}</p>
      </section>
      <section class="weapons">
        ${r.mostEffective ? weaponCard(r.mostEffective, 'Most effective weapon') : ''}
        ${r.runnerUp ? weaponCard(r.runnerUp, 'Runner-up') : ''}
      </section>
      <section>
        <h2>Every tactic we used</h2>
        <table class="autopsy-table">
          <thead><tr><th scope="col">Tactic</th><th scope="col">Fired</th><th scope="col">Mean misery</th><th scope="col">Principle violated</th></tr></thead>
          <tbody>${r.tactics
            .map(
              (t) => `<tr><td>${e(t.name)}</td><td>${t.timesFired}×</td>
                <td><span class="bar" role="img" aria-label="${pct(t.meanReward)}"><span style="width:${pct(t.meanReward)}"></span></span> ${t.meanReward.toFixed(2)}</td>
                <td>${e(t.principle)} <span class="muted">(${e(t.principleSource)})</span></td></tr>`,
            )
            .join('')}</tbody>
        </table>
      </section>`;

  const learned = `
    <section>
      <h2>What the AI learned about you</h2>
      <p class="muted">Posterior mean of each tactic's misery score (Thompson Sampling, Beta posterior). Higher = it learned this works on you.</p>
      <ul class="posterior-chart">${r.posteriors
        .map(
          (p) => `<li><span class="pc-name">${e(p.name)}</span>
            <span class="bar wide" role="img" aria-label="${p.mean.toFixed(2)}"><span style="width:${pct(p.mean)}"></span></span>
            <span class="pc-val">${p.mean.toFixed(2)} <span class="muted">(${p.pulls} pull${p.pulls === 1 ? '' : 's'})</span></span></li>`,
        )
        .join('')}</ul>
    </section>`;

  root.innerHTML = `
    <div class="autopsy-panel">
      <h1 id="autopsy-title" tabindex="-1">🩺 Frustration Autopsy</h1>
      ${body}
      ${r.tactics.length ? learned : ''}
      ${r.endedMerciful ? `<p class="merciful-note">You outlasted the engine. It gave up at ${e(formatDuration(r.mercifulAtMs ?? r.totalMs))}.</p>` : ''}
      <div class="autopsy-actions">
        <button type="button" class="btn btn-primary" data-act="good">See what good design would have done →</button>
        <button type="button" class="btn btn-secondary" data-act="again">Try the evil version again</button>
      </div>
    </div>`;
  root.querySelector('[data-act="good"]')?.addEventListener('click', onGood);
  root.querySelector('[data-act="again"]')?.addEventListener('click', onAgain);
  /** @type {HTMLElement|null} */ (root.querySelector('#autopsy-title'))?.focus();
}
