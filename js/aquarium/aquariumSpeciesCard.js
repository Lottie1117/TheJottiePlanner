/**
 * Aquarium — Species card
 * ────────────────────────
 * The pop-up card for a fish in the guide: facts, water, colours, how it would
 * get on in the tank, and Add to tank.
 */

// ── Fish guide (browse the species guide, tap to add) ────────────

/** Does a species' preferred water overlap the tank's ideal ranges (where set)? */
function _aqSpeciesFits(tank, sp) {
  return AQ_SUGGEST_PARAMS.every(p => {
    const r = aqIdeal(tank, p.id);
    return !r || (sp[p.idx][0] <= r[1] && sp[p.idx][1] >= r[0]);
  });
}

// Temperature pill colour: coolest ranges green → warmest red, from the range's midpoint
const _AQ_MID_TEMPS = AQ_SPECIES.map(sp => (sp[5][0] + sp[5][1]) / 2);
const _AQ_MID_MIN = Math.min(..._AQ_MID_TEMPS), _AQ_MID_MAX = Math.max(..._AQ_MID_TEMPS);
function _aqTempColour(t) {
  const f = Math.max(0, Math.min(1, (t - _AQ_MID_MIN) / (_AQ_MID_MAX - _AQ_MID_MIN)));
  return `hsl(${Math.round(140 - 140 * f)}, 62%, 42%)`;
}
function _aqTempPill(r) {
  // One solid colour per fish, from the middle of its range
  return `<span class="aq-temp-pill" style="background:${_aqTempColour((r[0] + r[1]) / 2)}">${aqTempRangeTxt(r)}</span>`;
}

function _aqInTankCounts(tank) {
  const inTank = {};
  ((tank && tank.fish) || []).forEach(f => { const sp = aqMatchSpecies(f.name); if (sp) inTank[sp[0]] = (inTank[sp[0]] || 0) + (Number(f.qty) || 0); });
  return inTank;
}

/** "In the wild": where they come from, the flow, and what their home water is like. */
function _aqHabitatHtml(sp) {
  const h = aqFishHabitat(sp);
  if (!h) return '';
  const flow = AQ_FLOW[h.flow];
  return `
      <div class="aq-sp-wild">
        <div class="aq-sp-wild-t">🌿 In the wild</div>
        <div class="aq-sp-wild-pills"><span>📍 ${aqEsc(h.from)}</span>${flow ? `<span>${flow[1]} ${flow[0]}</span>` : ''}</div>
        <div class="aq-sp-wild-d">${aqEsc(h.wild)}</div>
        <div class="aq-sp-wild-fact">✨ ${aqEsc(h.fact)}</div>
      </div>`;
}

/** Popup with a species' pH / GH / KH (and temp), whether it fits, and Add to tank. */
let _aqSpOpts = null;
function aqShowSpecies(i, opts) {
  _aqSpOpts = opts || null;
  const fromTank = !!(opts && opts.fromTank);   // opened from a fish already in the tank: no "Add to tank"
  const sp = AQ_SPECIES[i];
  if (!sp) return;
  const tank = _aqCtxTank();
  const have = _aqInTankCounts(tank)[sp[0]] || 0;
  const rows = [
    ['pH', sp[2], ''], ['GH', sp[3], ' °dH'], ['KH', sp[4], ' °dH'],
  ].map(([label, r, unit]) => {
    const ideal = tank && aqIdeal(tank, label.toLowerCase());
    const mark = ideal ? (r[0] <= ideal[1] && r[1] >= ideal[0] ? '<span class="aq-sp-ok">✓</span>' : '<span class="aq-sp-no" title="Outside this tank\'s range">✕</span>') : '';
    return `<div class="aq-sp-row"><span class="aq-sp-lbl">${label}</span><b>${r[0]}–${r[1]}${unit}</b>${mark}</div>`;
  }).join('');
  const hasRanges = tank && AQ_SUGGEST_PARAMS.some(p => aqIdeal(tank, p.id));
  const fits = hasRanges ? (_aqSpeciesFits(tank, sp)
    ? '<div class="aq-sp-fit ok">✓ Suits this tank\'s ideal ranges</div>'
    : '<div class="aq-sp-fit no">✕ Outside this tank\'s ideal ranges</div>') : '';
  // Size, group, tank, temperament — and how it would get on with this tank's fish
  const info = aqFishInfo(sp);
  const facts = info ? `
      <div class="aq-sp-facts">
        <div><b>${aqSizeTxt(info.size)}</b><span>adult size</span></div>
        <div><b>${info.group > 1 ? info.group + '+' : '1+'}</b><span>${info.group > 1 ? 'in a group' : 'alone or pairs'}</span></div>
        <div><b>${aqMinTankTxt(info.tank)}</b><span>min. tank</span></div>
        <div><b class="aq-temper-${info.temper}">${AQ_TEMPER[info.temper]}</b><span>temperament</span></div>
        <div><b>${AQ_SWIMS[info.swims]}</b><span>swims</span></div>
      </div>
      ${info.note ? `<div class="aq-sp-tip">💡 ${aqEsc(info.note)}</div>` : ''}` : '';
  const clash = tank && !fromTank ? aqIssuesIfAdded(tank, sp) : tank ? aqIssuesIfAdded({ ...tank, fish: (tank.fish || []).filter(f => aqMatchSpecies(f.name) !== sp) }, sp) : [];
  const clashHtml = clash.length ? `<div class="aq-sp-clash"><div class="aq-sp-clash-t">With your fish in ${aqEsc(tank.name)}</div>${clash.map(t => `<div>⚠️ ${aqEsc(t)}</div>`).join('')}</div>` : '';

  let pop = document.getElementById('aq-species-pop');
  if (!pop) {
    pop = document.createElement('div');
    pop.id = 'aq-species-pop';
    pop.onclick = e => { if (e.target === pop) aqCloseSpecies(); };
    document.body.appendChild(pop);
  }
  pop.innerHTML = `
    <div class="aq-sp-card" role="dialog" aria-modal="true" aria-label="${aqEsc(sp[0])}">
      <button class="aq-sp-x" onclick="aqCloseSpecies()" aria-label="Close">✕</button>
      <div class="aq-sp-scroll">
      ${aqSpeciesArt(sp) ? `<img class="aq-sp-art" id="aq-sp-art" src="${aqSpeciesArt(sp)}" alt="${aqEsc(sp[0])} illustration">` : ''}
      ${aqSpeciesVariants(sp).length ? `<div class="aq-sp-variants">${aqSpeciesVariants(sp).map(([id, label]) => `
        <button onclick="document.getElementById('aq-sp-art').src='${aqSpeciesArt(sp, id)}'; this.parentNode.querySelectorAll('button').forEach(b => b.classList.remove('active')); this.classList.add('active')" class="${id === aqSpeciesVariants(sp)[0][0] ? 'active' : ''}">
          <img src="${aqSpeciesArt(sp, id)}" alt="" loading="lazy"><span>${aqEsc(label)}</span></button>`).join('')}</div>` : ''}
      <div class="aq-sp-head">
        <div class="aq-sp-name">${aqEsc(sp[0])}</div>
        ${_aqTempPill(sp[5])}
      </div>
      ${sp[1].length ? `<div class="aq-sp-aka">Also called: ${sp[1].slice(0, 4).map(aqEsc).join(', ')}</div>` : ''}
      ${facts}
      ${_aqHabitatHtml(sp)}
      <div class="aq-sp-rows">${rows}</div>
      ${fits}
      ${clashHtml}
      ${have ? `<div class="aq-sp-have">🐟 ${have} in ${aqEsc(tank.name)}</div>` : ''}
      ${fromTank ? '' : aqWishButtonsHtml(i, tank)}
      <div class="aq-sp-note">A general guide — check your own fish's needs with your fish shop.</div>
      <div class="aq-sp-actions">
        <button class="aq-btn-ghost" onclick="aqCloseSpecies()">Close</button>
        ${fromTank || !tank ? '' : `<button class="aq-btn-primary" onclick="aqCloseSpecies(); aqGuideAdd(${i})">Add to ${aqEsc(tank.name)}</button>`}
      </div>
      </div>
    </div>`;
  pop.classList.add('open');
  pop.querySelector('.aq-sp-scroll').scrollTop = 0;
}

function aqCloseSpecies() {
  const pop = document.getElementById('aq-species-pop');
  if (pop) pop.classList.remove('open');
}

async function aqGuideAdd(i, tankId) {
  const sp = AQ_SPECIES[i];
  const tank = tankId ? aqTankById(tankId) : _aqCtxTank();
  if (!sp || !tank) return false;
  const input = document.getElementById('app-dialog-input');
  if (input) input.inputMode = 'numeric';
  const val = await AQ_HOST.prompt(`How many ${sp[0]}?`, { title: `Add ${sp[0]}`, defaultValue: '1', confirmLabel: 'Add' });
  if (input) input.inputMode = '';
  if (val === null) return false;
  const qty = Math.max(1, parseInt(val, 10) || 1);
  const list = [...(tank.fish || [])];
  const j = list.findIndex(f => !f.variant && (aqMatchSpecies(f.name) === sp || String(f.name).trim().toLowerCase() === sp[0].toLowerCase()));
  if (j >= 0) list[j] = { ...list[j], qty: (Number(list[j].qty) || 1) + qty };
  else list.push({ name: sp[0], qty, since: AQ_HOST.now() });
  await aqSetLivestock(tank.id, 'fish', list);
  const clash = aqIssuesIfAdded({ ...tank, fish: (tank.fish || []).filter(f => aqMatchSpecies(f.name) !== sp) }, sp);
  AQ_HOST.toast(clash.length ? `🐟 ${qty} ${sp[0]} added — ⚠️ ${clash[0]}` : `🐟 ${qty} ${sp[0]} added to ${tank.name}`);
  if (_aqGuideOpen) aqRenderGuide();
  if (typeof aqOfferSettle === 'function') aqOfferSettle(tank.id, j >= 0 ? list[j].name : sp[0], qty);
  return true;
}

Object.assign(window, {
  aqGuideAdd, aqShowSpecies, aqCloseSpecies,
});
