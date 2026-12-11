/**
 * Aquarium — Wishlist and quarantine tanks
 * ─────────────────────────────────────────
 * Wishlist: fish you'd like to add, per tank (tank.wishlist = [{ name, at }]).
 *   ♡ on a guide card adds one; the Residents tab lists them with any clashes
 *   with the fish already in the tank, and an Add button for when they come home.
 *
 * Quarantine: a tank marked as a quarantine / hospital tank (tank.quarantine, tank.qtDays).
 *   Each fish shows "Day 9 of 28"; when it's done, the Tank tab suggests moving them on.
 *   Days count from when they arrived in this tank (f.arrived, else f.since).
 */

const AQ_QT_DEFAULT = 28;
const AQ_QT_CHOICES = [14, 21, 28, 42];

// ── Wishlist ─────────────────────────────────────────────────────
function aqWishlist(tank) { return (tank && tank.wishlist) || []; }
function aqOnWishlist(tank, sp) { return aqWishlist(tank).some(w => aqMatchSpecies(w.name) === sp); }

function aqWishToggle(i, tankId) {
  const sp = AQ_SPECIES[i], tank = aqTankById(tankId); if (!sp || !tank) return;
  const on = aqOnWishlist(tank, sp);
  const list = on ? aqWishlist(tank).filter(w => aqMatchSpecies(w.name) !== sp) : [...aqWishlist(tank), { name: sp[0], at: AQ_HOST.now() }];
  aqUpdateTank(tank.id, { wishlist: list }).then(() => {
    AQ_HOST.toast(on ? `Removed from ${tank.name}'s wishlist` : `♡ ${sp[0]} added to ${tank.name}'s wishlist`);
    if (document.getElementById('aq-species-pop')?.classList.contains('open')) aqShowSpecies(i, _aqSpOpts || {});
    if (typeof aqRenderGuide === 'function' && _aqGuideOpen) aqRenderGuide();
  });
}

/** The ♡ button(s) on a guide card: for the tank in view, or one per tank when browsing. */
function aqWishButtonsHtml(i, ctxTank) {
  const sp = AQ_SPECIES[i];
  const tanks = ctxTank ? [ctxTank] : AQ_STATE.tanks.filter(t => !t.quarantine);
  if (!tanks.length) return '';
  if (tanks.length === 1) {
    const t = tanks[0], on = aqOnWishlist(t, sp);
    return `<button class="aq-btn-ghost aq-wish-btn${on ? ' on' : ''}" onclick="aqWishToggle(${i}, '${t.id}')">${on ? '♥ On wishlist' : '♡ Wishlist'}</button>`;
  }
  return `<div class="aq-wish-tanks"><span>♡ Want one for…</span>${tanks.map(t => `<button class="aq-chart-pill${aqOnWishlist(t, sp) ? ' active' : ''}" onclick="aqWishToggle(${i}, '${t.id}')">${aqOnWishlist(t, sp) ? '♥ ' : ''}${aqEsc(t.name)}</button>`).join('')}</div>`;
}

function aqWishlistCardHtml(tank) {
  const list = aqWishlist(tank);
  if (!list.length) return '';
  const rows = list.map((w, n) => {
    const sp = aqMatchSpecies(w.name), art = sp && aqSpeciesArt(sp);
    const issues = sp ? aqIssuesIfAdded(tank, sp) : [];
    return `
      <div class="aq-wish-row">
        <div class="aq-wish-art"${sp ? ` onclick="aqShowSpecies(${AQ_SPECIES.indexOf(sp)}, { fromTank: true })" role="button"` : ''}>${art ? `<img src="${art}" alt="" loading="lazy">` : '🐟'}</div>
        <div class="aq-wish-main">
          <div class="aq-wish-name">${aqEsc(w.name)}</div>
          ${issues.length ? issues.slice(0, 2).map(t => `<div class="aq-wish-issue">⚠️ ${aqEsc(t)}</div>`).join('') : '<div class="aq-wish-ok">✓ No clashes with your fish</div>'}
        </div>
        <button class="aq-btn-ghost aq-wish-add" onclick="aqWishAdd(${n})">Add</button>
        <button class="aq-remove" onclick="aqWishRemove(${n})" aria-label="Remove ${aqEsc(w.name)}">✕</button>
      </div>`;
  }).join('');
  return `
    <div class="aq-card">
      <div class="aq-card-hdr"><div class="aq-card-title">♡ Wishlist</div><span class="aq-link" onclick="aqOpenGuide('fish')">+ Browse</span></div>
      ${rows}
      <div class="aq-hint">Checked against the fish in ${aqEsc(tank.name)} right now. Tap Add when they come home.</div>
    </div>`;
}

async function aqWishAdd(n) {
  const tank = aqTankById(_aqOpenTankId), w = aqWishlist(tank)[n]; if (!w) return;
  const sp = aqMatchSpecies(w.name);
  const added = sp ? await aqGuideAdd(AQ_SPECIES.indexOf(sp), tank.id) : false;
  if (added) aqUpdateTank(tank.id, { wishlist: aqWishlist(aqTankById(tank.id)).filter(x => x.name !== w.name) });
}

function aqWishRemove(n) {
  const tank = aqTankById(_aqOpenTankId), prev = aqWishlist(tank); if (!prev[n]) return;
  aqUpdateTank(tank.id, { wishlist: prev.filter((_, j) => j !== n) })
    .then(() => AQ_HOST.toast('Removed from wishlist', { label: 'Undo', onClick: () => aqUpdateTank(tank.id, { wishlist: prev }) }));
}

// ── Quarantine ───────────────────────────────────────────────────
function aqQtDays(tank) { return Number(tank.qtDays) || AQ_QT_DEFAULT; }

/** { day, of, done } for a fish in a quarantine tank, or null. */
function aqQtStatus(tank, f) {
  if (!tank || !tank.quarantine) return null;
  const from = f.arrived || f.since; if (!from || !from.toDate) return null;
  const d = from.toDate(), start = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const now = new Date(), today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const day = Math.round((today - start) / 86400000) + 1, of = aqQtDays(tank);
  return { day, of, done: day > of };
}

function aqQtBadgeHtml(tank, f) {
  const s = aqQtStatus(tank, f); if (!s) return '';
  return `<div class="aq-qt-badge${s.done ? ' done' : ''}">${s.done ? '✓ Quarantine done' : `Day ${s.day} of ${s.of}`}</div>`;
}

/** Tank tab: fish that have finished quarantine, with a way to move them on. */
function aqQtNudgeHtml(tank) {
  if (!tank.quarantine) return '';
  const done = (tank.fish || []).map((f, i) => ({ f, i, s: aqQtStatus(tank, f) })).filter(x => x.s && x.s.done);
  if (!done.length) return '';
  const others = AQ_STATE.tanks.some(t => t.id !== tank.id);
  return done.map(({ f, i }) => `
    <div class="aq-nudge aq-qt-nudge" onclick="aqSetTab('residents'); aqOpenFishSheet(${i})${others ? '; setTimeout(aqFishMoveStart, 50)' : ''}" role="button">
      <span class="aq-nudge-icon">${aqIcon('cross')}</span>
      <span class="aq-nudge-text"><b>${aqEsc(f.nick || f.name)}</b> ${(Number(f.qty) || 1) > 1 && !f.nick ? 'have' : 'has'} finished ${aqQtDays(tank)} days of quarantine${others ? ' — ready to move?' : '.'}</span>
      <span class="aq-nudge-btn">${others ? 'Move' : 'View'}</span>
    </div>`).join('');
}

function aqQuarantineSettingHtml(tank) {
  return `
    <label class="aq-setting">
      <span><b>Quarantine tank</b><span class="aq-setting-hint">Counts the days for new or poorly fish, then suggests moving them on</span></span>
      <input type="checkbox" ${tank.quarantine ? 'checked' : ''} onchange="aqUpdateTank('${tank.id}', { quarantine: this.checked })">
    </label>
    ${tank.quarantine ? `
    <label class="aq-setting">
      <span><b>Quarantine for</b></span>
      <select onchange="aqUpdateTank('${tank.id}', { qtDays: Number(this.value) })" aria-label="Quarantine length">
        ${AQ_QT_CHOICES.map(d => `<option value="${d}"${aqQtDays(tank) === d ? ' selected' : ''}>${d} days</option>`).join('')}
      </select>
    </label>` : ''}`;
}

Object.assign(window, {
  aqWishlist, aqOnWishlist, aqWishToggle, aqWishButtonsHtml, aqWishlistCardHtml, aqWishAdd, aqWishRemove,
  aqQtDays, aqQtStatus, aqQtBadgeHtml, aqQtNudgeHtml, aqQuarantineSettingHtml,
});
