/**
 * Aquarium — Guide
 * ─────────────────
 * Its own page in the Aquarium section (📖 Guide), with divider tabs for
 * Fish and Plants. Open it from the switcher above the tank list, or from a
 * tank's Residents tab (then "Add to tank" and "Fits this tank" use that tank).
 *
 *   Fish   — AQ_SPECIES (aquariumSpecies.js): water preferences, art, colours
 *   Plants — AQ_PLANTS (aquariumPlants.js): care level, light, CO₂, placement, growth
 */

let _aqGuideOpen = false;
let _aqGuideKind = 'fish';          // 'fish' | 'plants'
let _aqGuideTankId = null;          // tank used for "Fits", counts and "Add to tank"
let _aqGuideFromTank = null;        // tank to go back to, when opened from one
let _aqGuideFits = false;
const _aqPlantFilters = new Set();  // 'easy' | 'low' | 'noco2' | 'floating'
const AQ_PLANT_FILTERS = [['easy', 'Easy'], ['low', 'Low light'], ['noco2', 'No CO₂ needed'], ['floating', 'Floating']];

/** The tank the guide (and the species card) is talking about. */
function _aqCtxTank() { return aqTankById(_aqGuideOpen ? _aqGuideTankId : _aqOpenTankId); }

function aqOpenGuide(kind) {
  _aqGuideKind = kind === 'plants' ? 'plants' : 'fish';
  _aqGuideFits = false;
  _aqGuideFromTank = _aqOpenTankId && document.getElementById('aq-tank-view').style.display !== 'none' ? _aqOpenTankId : null;
  _aqGuideTankId = _aqGuideFromTank || (aqTankById(_aqGuideTankId) ? _aqGuideTankId : (AQ_STATE.tanks[0] || {}).id || null);
  _aqGuideOpen = true;
  document.getElementById('aq-list-view').style.display = 'none';
  document.getElementById('aq-tank-view').style.display = 'none';
  document.getElementById('aq-guide-view').style.display = '';
  _aqRenderGuideShell();
  window.scrollTo(0, 0);
}

function aqCloseGuide() {
  _aqGuideOpen = false;
  document.getElementById('aq-guide-view').style.display = 'none';
  if (_aqGuideFromTank && aqTankById(_aqGuideFromTank)) {
    document.getElementById('aq-tank-view').style.display = '';
    aqSetTab('residents');
  } else {
    aqCloseTank();
  }
  window.scrollTo(0, 0);
}

function aqGuideTab(kind) {
  _aqGuideKind = kind;
  _aqRenderGuideShell();
}

function aqGuidePickTank(id) { _aqGuideTankId = id; _aqGuideFits = false; aqRenderGuide(); }

/** Header, divider tabs and search — rebuilt only when the tab changes (keeps typing intact). */
function _aqRenderGuideShell() {
  const el = document.getElementById('aq-guide-view');
  if (!el) return;
  const back = _aqGuideFromTank ? aqTankById(_aqGuideFromTank) : null;
  const tanks = AQ_STATE.tanks;
  el.innerHTML = `
    <div class="note-detail-header">
      <button class="note-back-btn" onclick="aqCloseGuide()" aria-label="Back">‹ ${aqEsc(back ? back.name : 'Tanks')}</button>
      <div class="note-detail-title">📖 Guide</div>
    </div>
    <div class="aq-dividers" role="tablist">
      ${[['fish', '🐟 Fish', AQ_SPECIES.length], ['plants', '🌿 Plants', AQ_PLANTS.length]].map(([k, l, n]) => `
        <button role="tab" aria-selected="${_aqGuideKind === k}" class="aq-divider${_aqGuideKind === k ? ' active' : ''}" onclick="aqGuideTab('${k}')">${l} <span>${n}</span></button>`).join('')}
    </div>
    <div class="aq-guide-page">
      <div class="aq-guide-bar">
        <input type="text" id="aq-guide-q" placeholder="${_aqGuideKind === 'fish' ? 'Search fish, shrimp, snails…' : 'Search plants…'}" oninput="aqRenderGuide()" autocomplete="off">
      </div>
      ${tanks.length > 1 ? `
      <label class="aq-guide-for">For
        <select onchange="aqGuidePickTank(this.value)" aria-label="Which tank">
          ${tanks.map(t => `<option value="${t.id}"${t.id === _aqGuideTankId ? ' selected' : ''}>${aqEsc(aqTankIcon(t))} ${aqEsc(t.name)}</option>`).join('')}
        </select>
      </label>` : ''}
      <div class="aq-chart-pills aq-guide-chips" id="aq-guide-chips"></div>
      <div id="aq-guide-list" class="aq-guide-list"></div>
      <div class="aq-disclaimer">${_aqGuideKind === 'fish'
        ? 'Care info is a general hobby guide. Fish vary, and so does advice — check with your fish shop or a vet for your own fish, especially if they seem unwell.'
        : 'Care info is a general hobby guide. Plants adapt to your tank, and light, CO₂ and fertiliser all change how they grow.'}</div>
    </div>`;
  aqRenderGuide();
}

function aqToggleGuideFits() { _aqGuideFits = !_aqGuideFits; aqRenderGuide(); }
function aqTogglePlantFilter(f) { if (_aqPlantFilters.has(f)) _aqPlantFilters.delete(f); else _aqPlantFilters.add(f); aqRenderGuide(); }

function aqRenderGuide() {
  const el = document.getElementById('aq-guide-list');
  if (!el || !_aqGuideOpen) return;
  const q = (document.getElementById('aq-guide-q').value || '').trim().toLowerCase();
  const chips = document.getElementById('aq-guide-chips');
  const tank = _aqCtxTank();
  if (_aqGuideKind === 'plants') { _aqRenderPlantList(el, chips, tank, q); return; }

  const hasRanges = tank && AQ_SUGGEST_PARAMS.some(p => aqIdeal(tank, p.id));
  const fitsOn = _aqGuideFits && hasRanges;
  const inTank = _aqInTankCounts(tank);
  // "Suits <tank>": its water (where ranges are set), its size, and gets on with the fish already there
  const suits = sp => (!hasRanges || _aqSpeciesFits(tank, sp)) && !aqIssuesIfAdded(tank, sp).length;
  const fitsOn2 = _aqGuideFits && tank;
  const list = AQ_SPECIES.slice().sort((a, b) => a[0].localeCompare(b[0])).filter(sp =>
    (!q || [sp[0], ...sp[1]].some(n => n.toLowerCase().includes(q))) &&
    (!fitsOn2 || suits(sp)));
  chips.innerHTML = tank ? `<button type="button" class="aq-chart-pill${fitsOn2 ? ' active' : ''}" onclick="aqToggleGuideFits()" title="Its water, size and tankmates all suit ${aqEsc(tank.name)}">
      ${fitsOn2 ? `Suits ${aqEsc(tank.name)} · ${list.length}` : `Suits ${aqEsc(tank.name)}`}</button>` : '';
  el.innerHTML = list.length ? list.map(sp => `
      <div class="aq-guide-row" onclick="aqShowSpecies(${AQ_SPECIES.indexOf(sp)})">
        <div class="aq-guide-art">${aqSpeciesArt(sp) ? `<img src="${aqSpeciesArt(sp)}" alt="" loading="lazy">` : ''}</div>
        <div class="aq-guide-main">
          <div class="aq-guide-name">${aqEsc(sp[0])}${inTank[sp[0]] ? ` <span class="aq-count-badge">${inTank[sp[0]]}</span>` : ''}</div>
          ${aqFishInfo(sp) ? `<div class="aq-guide-meta">${aqFishInfo(sp).size} cm · ${aqFishInfo(sp).group > 1 ? `groups of ${aqFishInfo(sp).group}+` : 'alone or pairs'} · ${aqFishInfo(sp).tank} L+</div>` : ''}
        </div>
        ${_aqTempPill(sp[5])}
      </div>`).join('')
    : `<div class="dash-empty" style="padding:14px 2px">${fitsOn2 ? 'Nothing in the guide suits this tank yet' : 'No matches'}</div>`;
}

// ── Plants ───────────────────────────────────────────────────────
function _aqPlantCounts(tank) {
  const have = {};
  ((tank && tank.plants) || []).forEach(p => { const m = aqMatchPlant(p.name); if (m) have[m[0]] = (have[m[0]] || 0) + (Number(p.qty) || 1); });
  return have;
}

function _aqLevelPill(level) {
  return `<span class="aq-level aq-level-${level}">${AQ_PLANT_LEVEL[level]}</span>`;
}

function _aqRenderPlantList(el, chips, tank, q) {
  const have = _aqPlantCounts(tank);
  const f = _aqPlantFilters;
  const list = AQ_PLANTS.slice().sort((a, b) => a[0].localeCompare(b[0])).filter(([name, aka, i]) =>
    (!q || [name, ...aka].some(n => n.toLowerCase().includes(q))) &&
    (!f.has('easy') || i.level === 'easy') && (!f.has('low') || i.light === 'low') &&
    (!f.has('noco2') || i.co2 === 'no') && (!f.has('floating') || i.where === 'floating') &&
    (!f.has('suits') || !tank || !aqPlantIssues(tank, [name, aka, i]).length));
  chips.innerHTML = (tank ? `<button type="button" class="aq-chart-pill${f.has('suits') ? ' active' : ''}" onclick="aqTogglePlantFilter('suits')" title="Temperature, pH, CO₂ and fish all suit ${aqEsc(tank.name)}">Suits ${aqEsc(tank.name)}${f.has('suits') ? ' · ' + list.length : ''}</button>` : '')
    + AQ_PLANT_FILTERS.map(([id, l]) => `<button type="button" class="aq-chart-pill${f.has(id) ? ' active' : ''}" onclick="aqTogglePlantFilter('${id}')">${l}</button>`).join('');
  el.innerHTML = list.length ? list.map(p => `
      <div class="aq-guide-row" onclick="aqShowPlant(${AQ_PLANTS.indexOf(p)})">
        <div class="aq-guide-art aq-plant-art">🌿</div>
        <div class="aq-guide-main">
          <div class="aq-guide-name">${aqEsc(p[0])}${have[p[0]] ? ` <span class="aq-count-badge">${have[p[0]]}</span>` : ''}</div>
          <div class="aq-guide-meta">${AQ_PLANT_WHERE[p[2].where]} · ${AQ_PLANT_LIGHT[p[2].light]}</div>
        </div>
        ${_aqLevelPill(p[2].level)}
      </div>`).join('')
    : '<div class="dash-empty" style="padding:14px 2px">No matches</div>';
}

/** Plant card: care info, tip, and Add to tank. */
function aqShowPlant(i, opts) {
  const p = AQ_PLANTS[i]; if (!p) return;
  const fromTank = !!(opts && opts.fromTank);
  const [name, aka, info] = p;
  const tank = _aqCtxTank();
  const have = _aqPlantCounts(tank)[name] || 0;
  const row = (label, value) => `<div class="aq-sp-row"><span class="aq-sp-lbl">${label}</span><b>${value}</b></div>`;
  const tempIdeal = tank && aqIdeal(tank, 'temp'), phIdeal = tank && aqIdeal(tank, 'ph');
  const mark = (r, ideal) => ideal ? (r[0] <= ideal[1] && r[1] >= ideal[0] ? ' <span class="aq-sp-ok">✓</span>' : ' <span class="aq-sp-no" title="Outside this tank\'s range">✕</span>') : '';
  let pop = document.getElementById('aq-species-pop');
  if (!pop) {
    pop = document.createElement('div');
    pop.id = 'aq-species-pop';
    pop.onclick = e => { if (e.target === pop) aqCloseSpecies(); };
    document.body.appendChild(pop);
  }
  pop.innerHTML = `
    <div class="aq-sp-card" role="dialog" aria-modal="true" aria-label="${aqEsc(name)}">
      <div class="aq-sp-plant">🌿</div>
      <div class="aq-sp-head">
        <div class="aq-sp-name">${aqEsc(name)}</div>
        ${_aqLevelPill(info.level)}
      </div>
      ${aka.length ? `<div class="aq-sp-aka">Also called: ${aka.slice(0, 3).map(aqEsc).join(', ')}</div>` : ''}
      <div class="aq-sp-rows">
        ${row('Where', AQ_PLANT_WHERE[info.where])}
        ${row('Light', AQ_PLANT_LIGHT[info.light])}
        ${row('CO₂', AQ_PLANT_CO2[info.co2])}
        ${row('Growth', AQ_PLANT_GROWTH[info.growth])}
        ${row('Temp', `${info.temp[0]}–${info.temp[1]}°C${mark(info.temp, tempIdeal)}`)}
        ${row('pH', `${info.ph[0]}–${info.ph[1]}${mark(info.ph, phIdeal)}`)}
      </div>
      <div class="aq-sp-tip">💡 ${aqEsc(info.tip)}</div>
      ${(() => { const c = tank ? aqPlantIssues(tank, p) : []; return c.length ? `<div class="aq-sp-clash"><div class="aq-sp-clash-t">In ${aqEsc(tank.name)}</div>${c.map(x => `<div>⚠️ ${aqEsc(x.text)}</div>`).join('')}</div>` : ''; })()}
      <div class="aq-sp-note">A general guide — plants vary from tank to tank.</div>
      ${have ? `<div class="aq-sp-have">🌿 ${have} in ${aqEsc(tank.name)}</div>` : ''}
      <div class="aq-sp-actions">
        <button class="aq-btn-ghost" onclick="aqCloseSpecies()">Close</button>
        ${fromTank || !tank ? '' : `<button class="btn-primary" onclick="aqCloseSpecies(); aqGuideAddPlant(${i})">Add to ${aqEsc(tank.name)}</button>`}
      </div>
    </div>`;
  pop.classList.add('open');
}

async function aqGuideAddPlant(i) {
  const p = AQ_PLANTS[i], tank = _aqCtxTank();
  if (!p || !tank) return;
  const input = document.getElementById('app-dialog-input');
  if (input) input.inputMode = 'numeric';
  const val = await AQ_HOST.prompt(`How many ${p[0]}?`, { title: `Add ${p[0]}`, defaultValue: '1', confirmLabel: 'Add' });
  if (input) input.inputMode = '';
  if (val === null) return;
  const qty = Math.max(1, parseInt(val, 10) || 1);
  const list = [...(tank.plants || [])];
  const j = list.findIndex(x => aqMatchPlant(x.name) === p);
  if (j >= 0) list[j] = { ...list[j], qty: (Number(list[j].qty) || 1) + qty };
  else list.push({ name: p[0], qty });
  await aqSetLivestock(tank.id, 'plants', list);
  AQ_HOST.toast(`🌿 ${qty} ${p[0]} added to ${tank.name}`);
  aqRenderGuide();
}

Object.assign(window, {
  aqOpenGuide, aqCloseGuide, aqGuideTab, aqGuidePickTank, aqToggleGuideFits, aqTogglePlantFilter, aqRenderGuide,
  aqShowPlant, aqGuideAddPlant, _aqCtxTank,
});
