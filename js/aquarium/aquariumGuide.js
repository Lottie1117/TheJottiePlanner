/**
 * Aquarium — Guide
 * ─────────────────
 * Its own page in the Aquarium section (📖 Guide), with divider tabs for
 * Fish and Plants. Open it from the switcher above the tank list (browse only),
 * or from a tank's ＋ buttons (then it's set to add to that tank).
 *
 *   Fish   — AQ_SPECIES (aquariumSpecies.js): water preferences, art, colours
 *   Plants — AQ_PLANTS (aquariumPlants.js): care level, light, CO₂, placement, growth
 */

let _aqGuideOpen = false;
let _aqGuideKind = 'fish';          // 'fish' | 'plants'
let _aqGuideTankId = null;          // the tank being added to (opened from a tank), else null
let _aqGuideFromTank = null;        // tank to go back to, when opened from one
let _aqGuideGroup = 'all';          // fish group filter
let _aqGuideReturnTab = 'residents'; // tank tab to go back to
const _aqPlantFilters = {};         // { colour|zone|growth|level|light|co2|method|tank: Set }
let _aqPlantFiltersOpen = false;
const AQ_PLANT_GROUP_BY = [['az', 'A–Z'], ['zone', 'Location'], ['colour', 'Colour'], ['growth', 'Growth'], ['level', 'Care level'], ['light', 'Light']];

// Fish groups, by the first species of each section in AQ_SPECIES
const AQ_FISH_GROUPS = [
  ['tetras', 'Tetras', 'Neon tetra'], ['rasboras', 'Rasboras & danios', 'Harlequin rasbora'], ['barbs', 'Barbs', 'Cherry barb'],
  ['livebearers', 'Livebearers', 'Guppy'], ['labyrinth', 'Bettas & gouramis', 'Betta'], ['bottom', 'Catfish & loaches', 'Corydoras'],
  ['cichlids', 'Cichlids', 'Angelfish'], ['others', 'Others', 'Goldfish'], ['inverts', 'Shrimp & snails', 'Cherry shrimp'],
];
function _aqFishGroup(sp) {
  const i = AQ_SPECIES.indexOf(sp);
  let g = AQ_FISH_GROUPS[0][0];
  AQ_FISH_GROUPS.forEach(([id, , first]) => { const at = AQ_SPECIES.findIndex(x => x[0] === first); if (at >= 0 && i >= at) g = id; });
  return g;
}

/** The tank the guide (and the species card) is talking about. */
function _aqCtxTank() { return aqTankById(_aqGuideOpen ? _aqGuideTankId : _aqOpenTankId); }

/** Open the guide. From a tank (its ＋ buttons), it's set to add to that tank; from the tank list it's just for browsing. */
function aqOpenGuide(kind) {
  _aqGuideKind = kind === 'plants' ? 'plants' : 'fish';
  _aqGuideFromTank = _aqOpenTankId && document.getElementById('aq-tank-view').style.display !== 'none' ? _aqOpenTankId : null;
  _aqGuideTankId = _aqGuideFromTank;
  if (_aqGuideFromTank) _aqGuideReturnTab = _aqTab;
  _aqGuideGroup = 'all';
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
    aqSetTab(_aqGuideReturnTab || 'residents');
  } else {
    aqCloseTank();
  }
  window.scrollTo(0, 0);
}

function aqGuideTab(kind) {
  _aqGuideKind = kind;
  _aqRenderGuideShell();
}

function aqGuideGroup(g) { _aqGuideGroup = g; aqRenderGuide(); }

/** Header, divider tabs and search — rebuilt only when the tab changes (keeps typing intact). */
function _aqRenderGuideShell() {
  const el = document.getElementById('aq-guide-view');
  if (!el) return;
  const back = _aqGuideFromTank ? aqTankById(_aqGuideFromTank) : null;
  const tank = _aqCtxTank();
  const what = _aqGuideKind === 'fish' ? 'fish' : 'plant';
  el.innerHTML = `
    <div class="aq-detail-header">
      <button class="aq-back-btn" onclick="aqCloseGuide()" aria-label="Back">‹ ${aqEsc(back ? back.name : 'Fish Room')}</button>
      <div class="aq-detail-title">Guide</div>
    </div>
    <div class="aq-dividers" role="tablist">
      ${[['fish', 'Fish', AQ_SPECIES.length], ['plants', 'Plants', AQ_PLANTS.length]].map(([k, l, n]) => `
        <button role="tab" aria-selected="${_aqGuideKind === k}" class="aq-divider${_aqGuideKind === k ? ' active' : ''}" onclick="aqGuideTab('${k}')">${l} <span>${n}</span></button>`).join('')}
    </div>
    <div class="aq-guide-page">
      ${tank ? `<div class="aq-guide-tip">Tap a ${what} to learn more and add it to <b>${aqEsc(tank.name)}</b>. Not listed? Type its name to add it anyway.</div>` : ''}
      <div class="aq-guide-bar">
        <input type="text" id="aq-guide-q" placeholder="${_aqGuideKind === 'fish' ? 'Search fish, shrimp, snails…' : 'Search plants…'}" oninput="aqRenderGuide()" autocomplete="off">
        <span id="aq-guide-viewbtn"></span>
      </div>
      <div class="aq-chart-pills aq-guide-chips" id="aq-guide-chips"></div>
      <div id="aq-guide-list" class="aq-guide-list"></div>
      <div class="aq-disclaimer">${_aqGuideKind === 'fish'
        ? 'Care info is a general hobby guide. Fish vary, and so does advice — check with your fish shop or a vet for your own fish, especially if they seem unwell.'
        : 'Care info is a general hobby guide. Plants adapt to your tank, and light, CO₂ and fertiliser all change how they grow.'}</div>
    </div>`;
  aqRenderGuide();
}

function aqTogglePlantFilter(group, v) {
  const set = _aqPlantFilters[group] || (_aqPlantFilters[group] = new Set());
  if (set.has(v)) set.delete(v); else set.add(v);
  aqRenderGuide();
}
function aqClearPlantFilters() { Object.keys(_aqPlantFilters).forEach(k => delete _aqPlantFilters[k]); aqRenderGuide(); }
function aqPlantFiltersOpen() { _aqPlantFiltersOpen = !_aqPlantFiltersOpen; aqRenderGuide(); }
function aqSetPlantGroupBy(by) { AQ_HOST.local.set('plantGroup', by); aqRenderGuide(); }
function _aqPlantGroupByNow() { const g = AQ_HOST.local.get('plantGroup'); return AQ_PLANT_GROUP_BY.some(x => x[0] === g) ? g : 'az'; }

/** "Not listed? Add it anyway" row, when adding to a tank and the search has no exact match. */
function _aqAddAnywayHtml(kind, tank, q, raw, names) {
  if (!tank || !q || names.some(n => n.toLowerCase() === q)) return '';
  return `
      <div class="aq-guide-row aq-guide-custom" onclick="aqGuideAddCustom('${kind}')">
        <div class="aq-guide-art">＋</div>
        <div class="aq-guide-main"><div class="aq-guide-name">Add “${aqEsc(raw)}” to ${aqEsc(tank.name)}</div>
          <div class="aq-guide-meta">Not in the guide — it won't get care tips or a picture</div></div>
      </div>`;
}

/** List or tiles, remembered for each guide on this device (☰ / ▦ next to the search). */
function _aqGuideGridNow() { return aqView('guide-' + _aqGuideKind) === 'grid'; }

function aqRenderGuide() {
  const el = document.getElementById('aq-guide-list');
  if (!el || !_aqGuideOpen) return;
  const vb = document.getElementById('aq-guide-viewbtn');
  if (vb) vb.innerHTML = aqViewBtnHtml('guide-' + _aqGuideKind);
  const raw = (document.getElementById('aq-guide-q').value || '').trim(), q = raw.toLowerCase();
  const chips = document.getElementById('aq-guide-chips');
  const tank = _aqCtxTank();
  if (_aqGuideKind === 'plants') { _aqRenderPlantList(el, chips, tank, q, raw); return; }

  const inTank = _aqInTankCounts(tank);
  const list = AQ_SPECIES.slice().sort((a, b) => a[0].localeCompare(b[0])).filter(sp =>
    (!q || [sp[0], ...sp[1]].some(n => n.toLowerCase().includes(q))) &&
    (q || _aqGuideGroup === 'all' || _aqFishGroup(sp) === _aqGuideGroup));   // a search looks through every group
  chips.innerHTML = [['all', 'All'], ...AQ_FISH_GROUPS].map(([id, l]) =>
    `<button type="button" class="aq-chart-pill${!q && _aqGuideGroup === id ? ' active' : ''}" onclick="aqGuideGroup('${id}')">${l}</button>`).join('');
  chips.classList.add('aq-guide-groups');
  const grid = _aqGuideGridNow();
  const tileHtml = sp => `
      <div class="aq-fish-tile aq-guide-tile" role="button" tabindex="0" onclick="aqShowSpecies(${AQ_SPECIES.indexOf(sp)})">
        ${inTank[sp[0]] ? `<span class="aq-fish-tile-count">${inTank[sp[0]]}</span>` : ''}
        <div class="aq-fish-tile-art">${aqSpeciesArt(sp) ? `<img src="${aqSpeciesArt(sp)}" alt="" loading="lazy">` : '<span class="aq-fish-tile-none">🐟</span>'}</div>
        <div class="aq-fish-tile-name">${aqEsc(sp[0])}</div>
        ${_aqTempPill(sp[5])}
      </div>`;
  el.innerHTML = (list.length ? (grid ? `<div class="aq-fish-tiles aq-guide-grid">${list.map(tileHtml).join('')}</div>` : list.map(sp => `
      <div class="aq-guide-row" onclick="aqShowSpecies(${AQ_SPECIES.indexOf(sp)})">
        <div class="aq-guide-art">${aqSpeciesArt(sp) ? `<img src="${aqSpeciesArt(sp)}" alt="" loading="lazy">` : ''}</div>
        <div class="aq-guide-main">
          <div class="aq-guide-name">${aqEsc(sp[0])}${inTank[sp[0]] ? ` <span class="aq-count-badge">${inTank[sp[0]]}</span>` : ''}</div>
          ${aqFishInfo(sp) ? `<div class="aq-guide-meta">${aqSizeTxt(aqFishInfo(sp).size)} · ${aqFishInfo(sp).group > 1 ? `groups of ${aqFishInfo(sp).group}+` : 'alone or pairs'} · ${aqMinTankTxt(aqFishInfo(sp).tank)}+</div>` : ''}
        </div>
        ${_aqTempPill(sp[5])}
      </div>`).join(''))
    : (tank && q ? '' : '<div class="aq-empty-line" style="padding:14px 2px">No matches</div>'))
    + _aqAddAnywayHtml('fish', tank, q, raw, AQ_SPECIES.flatMap(sp => [sp[0], ...sp[1]]));
}

/** Add something that isn't in the guide, by the name typed in the search box. */
async function aqGuideAddCustom(kind) {
  const tank = _aqCtxTank(), name = (document.getElementById('aq-guide-q').value || '').trim();
  if (!tank || !name) return;
  const input = document.getElementById('app-dialog-input');
  if (input) input.inputMode = 'numeric';
  const val = await AQ_HOST.prompt(`How many ${name}?`, { title: `Add ${name}`, defaultValue: '1', confirmLabel: 'Add' });
  if (input) input.inputMode = '';
  if (val === null) return;
  const qty = Math.max(1, parseInt(val, 10) || 1);
  const key = kind === 'fish' ? 'fish' : 'plants';
  const list = [...(tank[key] || [])];
  const j = list.findIndex(x => String(x.name).trim().toLowerCase() === name.toLowerCase() && !x.variant);
  if (j >= 0) list[j] = { ...list[j], qty: (Number(list[j].qty) || 1) + qty };
  else list.push(kind === 'fish' ? { name, qty, since: AQ_HOST.now() } : { name, qty });
  await aqSetLivestock(tank.id, key, list);
  AQ_HOST.toast(`${kind === 'fish' ? '🐟' : '🌿'} ${qty} ${name} added to ${tank.name}`);
  document.getElementById('aq-guide-q').value = '';
  aqRenderGuide();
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

/** Filters that only make sense with a tank: what's in it, and plants with no clashes with its own settings. */
function _aqPlantTankFilters(tank) {
  return tank ? { have: `In ${tank.name}`, suits: `No clashes with ${tank.name}` } : null;
}

function _aqRenderPlantList(el, chips, tank, q, raw) {
  const have = _aqPlantCounts(tank);
  const f = _aqPlantFilters, tf = _aqPlantTankFilters(tank), tset = f.tank || new Set();
  const list = AQ_PLANTS.slice().sort((a, b) => a[0].localeCompare(b[0])).filter(p =>
    (!q || [p[0], ...p[1]].some(n => n.toLowerCase().includes(q))) && aqPlantMatches(p[2], f)
    && (!tf || !tset.has('have') || have[p[0]]) && (!tf || !tset.has('suits') || !aqPlantIssues(tank, p).length));
  const active = [...AQ_PLANT_FILTER_GROUPS.flatMap(([g, , labels]) => [...(f[g] || [])].map(v => [g, v, labels[v]])),
    ...(tf ? [...tset].map(v => ['tank', v, tf[v]]) : [])];
  const by = _aqPlantGroupByNow();
  const pill = (g, v, l) => `<button type="button" class="aq-chart-pill${(f[g] || new Set()).has(v) ? ' active' : ''}" onclick="aqTogglePlantFilter('${g}', '${v}')">${g === 'colour' ? `<i class="aq-pl-dot aq-pl-${v}"></i>` : ''}${aqEsc(l)}</button>`;
  chips.classList.remove('aq-guide-groups');
  chips.innerHTML = `
    <div class="aq-pl-bar">
      <button type="button" class="aq-pl-filter-btn${_aqPlantFiltersOpen ? ' open' : ''}${active.length ? ' on' : ''}" onclick="aqPlantFiltersOpen()" aria-expanded="${_aqPlantFiltersOpen}">${aqIcon('settings')} Filters${active.length ? ` <b>${active.length}</b>` : ''}</button>
      <div class="aq-pl-groupby" role="radiogroup" aria-label="Group by">
        <span>Group</span>
        ${AQ_PLANT_GROUP_BY.map(([id, l]) => `<button type="button" role="radio" aria-checked="${by === id}" class="aq-chart-pill${by === id ? ' active' : ''}" onclick="aqSetPlantGroupBy('${id}')">${l}</button>`).join('')}
      </div>
    </div>
    ${_aqPlantFiltersOpen ? `
    <div class="aq-pl-panel">
      ${AQ_PLANT_FILTER_GROUPS.map(([g, label, labels]) => `
        <div class="aq-pl-sect"><div class="aq-pl-sect-t">${label}</div><div class="aq-pl-pills">${Object.entries(labels).map(([v, l]) => pill(g, v, l)).join('')}</div></div>`).join('')}
      ${tf ? `<div class="aq-pl-sect"><div class="aq-pl-sect-t">Your tank</div><div class="aq-pl-pills">${Object.entries(tf).map(([v, l]) => pill('tank', v, l)).join('')}</div></div>` : ''}
      <div class="aq-pl-panel-foot">
        ${active.length ? '<span class="aq-link" onclick="aqClearPlantFilters()">Clear all</span>' : '<span></span>'}
        <button type="button" class="aq-btn-primary aq-pl-done" onclick="aqPlantFiltersOpen()">Show ${list.length} plant${list.length === 1 ? '' : 's'}</button>
      </div>
    </div>`
    : active.length ? `<div class="aq-pl-active">${active.map(([g, v, l]) => `<button type="button" class="aq-chart-pill active" onclick="aqTogglePlantFilter('${g}', '${v}')" aria-label="Remove ${aqEsc(l)}">${aqEsc(l)} ✕</button>`).join('')}<span class="aq-link" onclick="aqClearPlantFilters()">Clear</span></div>` : ''}`;
  if (_aqPlantFiltersOpen) { el.innerHTML = ''; return; }
  const grid = _aqGuideGridNow();
  const tileHtml = p => `
      <div class="aq-fish-tile aq-plant-tile aq-guide-tile" role="button" tabindex="0" onclick="aqShowPlant(${AQ_PLANTS.indexOf(p)})">
        ${have[p[0]] ? `<span class="aq-fish-tile-count">${have[p[0]]}</span>` : ''}
        <div class="aq-fish-tile-art">${aqPlantArt(p) ? `<img src="${aqPlantArt(p)}" alt="" loading="lazy">` : '<span class="aq-fish-tile-none">🌿</span>'}</div>
        <div class="aq-fish-tile-name">${aqEsc(p[0])}</div>
        ${_aqLevelPill(p[2].level)}
      </div>`;
  const row = p => grid ? tileHtml(p) : `
      <div class="aq-guide-row" onclick="aqShowPlant(${AQ_PLANTS.indexOf(p)})">
        <div class="aq-guide-art aq-plant-art">${aqPlantArt(p) ? `<img src="${aqPlantArt(p)}" alt="" loading="lazy">` : aqIcon('leaf')}</div>
        <div class="aq-guide-main">
          <div class="aq-guide-name">${aqEsc(p[0])}${have[p[0]] ? ` <span class="aq-count-badge">${have[p[0]]}</span>` : ''}</div>
          <div class="aq-guide-meta">${aqPlantColours(p[2]).map(c => `<i class="aq-pl-dot aq-pl-${c}" title="${AQ_PLANT_COLOUR[c]}"></i>`).join('')}${aqPlantZones(p[2]).map(z => AQ_PLANT_ZONE[z]).join(', ')} · ${AQ_PLANT_GROWTH[p[2].growth]} growth · ${AQ_PLANT_LIGHT[p[2].light]}</div>
        </div>
        ${_aqLevelPill(p[2].level)}
      </div>`;
  const groups = by === 'az' || q ? [[null, list]] : aqPlantGroupBy(list, by);
  el.innerHTML = `${list.length ? `<div class="aq-pl-count">${list.length} of ${AQ_PLANTS.length} plants</div>` : ''}`
    + (list.length ? groups.map(([label, items]) => `${label ? `<div class="aq-pl-group">${aqEsc(label)} <span>${items.length}</span></div>` : ''}${grid ? `<div class="aq-fish-tiles aq-guide-grid">${items.map(row).join('')}</div>` : items.map(row).join('')}`).join('')
      : (tank && q ? '' : `<div class="aq-empty-line" style="padding:14px 2px">No plants match${active.length ? ' — <span class="aq-link" onclick="aqClearPlantFilters()">clear filters</span>' : ''}</div>`))
    + _aqAddAnywayHtml('plants', tank, q, raw, AQ_PLANTS.flatMap(p => [p[0], ...p[1]]));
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
      <button class="aq-sp-x" onclick="aqCloseSpecies()" aria-label="Close">✕</button>
      <div class="aq-sp-scroll">
      ${aqPlantArt(p) ? `<img class="aq-sp-art aq-sp-plant-art" src="${aqPlantArt(p)}" alt="${aqEsc(name)} illustration">` : '<div class="aq-sp-plant">🌿</div>'}
      <div class="aq-sp-head">
        <div class="aq-sp-name">${aqEsc(name)}</div>
        ${_aqLevelPill(info.level)}
      </div>
      ${aka.length ? `<div class="aq-sp-aka">Also called: ${aka.slice(0, 3).map(aqEsc).join(', ')}</div>` : ''}
      <div class="aq-sp-rows">
        ${row('Location', aqPlantZones(info).map(z => AQ_PLANT_ZONE[z]).join(', '))}
        ${row('Planting', AQ_PLANT_METHOD[aqPlantMethod(info)])}
        ${row('Colour', aqPlantColours(info).map(c => `<i class="aq-pl-dot aq-pl-${c}"></i>${c === 'other' ? 'Other' : AQ_PLANT_COLOUR[c]}`).join(' '))}
        ${row('Light', AQ_PLANT_LIGHT[info.light])}
        ${row('CO₂', AQ_PLANT_CO2[info.co2])}
        ${row('Growth', AQ_PLANT_GROWTH[info.growth])}
        ${row('Temp', `${aqTempRangeTxt(info.temp)}${mark(info.temp, tempIdeal)}`)}
        ${row('pH', `${info.ph[0]}–${info.ph[1]}${mark(info.ph, phIdeal)}`)}
      </div>
      <div class="aq-sp-tip">${aqEsc(info.tip)}</div>
      ${(() => { const c = tank ? aqPlantIssues(tank, p) : []; return c.length ? `<div class="aq-sp-clash"><div class="aq-sp-clash-t">In ${aqEsc(tank.name)}</div>${c.map(x => `<div>⚠️ ${aqEsc(x.text)}</div>`).join('')}</div>` : ''; })()}
      <div class="aq-sp-note">A general guide — plants vary from tank to tank.</div>
      ${have ? `<div class="aq-sp-have">${have} in ${aqEsc(tank.name)}</div>` : ''}
      <div class="aq-sp-actions">
        <button class="aq-btn-ghost" onclick="aqCloseSpecies()">Close</button>
        ${fromTank || !tank ? '' : `<button class="aq-btn-primary" onclick="aqCloseSpecies(); aqGuideAddPlant(${i})">Add to ${aqEsc(tank.name)}</button>`}
      </div>
      </div>
    </div>`;
  pop.classList.add('open');
  pop.querySelector('.aq-sp-scroll').scrollTop = 0;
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
  AQ_HOST.toast(`${qty} ${p[0]} added to ${tank.name}`);
  aqRenderGuide();
}

Object.assign(window, {
  aqOpenGuide, aqCloseGuide, aqGuideTab, aqGuideGroup, aqTogglePlantFilter, aqClearPlantFilters, aqPlantFiltersOpen, aqSetPlantGroupBy, aqRenderGuide, aqGuideAddCustom,
  aqShowPlant, aqGuideAddPlant, _aqCtxTank,
});
