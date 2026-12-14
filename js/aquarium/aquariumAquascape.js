// js/aquarium/aquariumAquascape.js
/**
 * 🪴 Aquascape: a full-screen editor for the living tank.
 * The tank sits large at the top, ready to arrange (drag, resize, turn, flip, layer);
 * a drawer underneath has tabs for water & substrate, background, plants, wood, rocks
 * and (optional) equipment. Undo / Redo step back through every change made here.
 *
 * Also here: substrate types (tank.look.substrate — a grain texture over the sand colour)
 * and equipment in the tank (tank.equipment[i].show / .pos / .art — off unless the user adds it).
 */

// ── Substrate types ─────────────────────────────────────────────
// [id, label, tile spec]. Grain is drawn as see-through dots, so it suits any sand colour.
// pct: tile width as % of the tank's width (so the grain scales with the tank).
const AQ_SUBSTRATES = [
  ['sand',        'Sand',        { n: 90, r: [0.35, 0.6], pct: 5,  dark: 0.13, light: 0.35 }],
  ['fine-gravel', 'Fine gravel', { n: 60, r: [0.9, 1.5],  pct: 6,  dark: 0.2,  light: 0.38 }],
  ['gravel',      'Gravel',      { n: 26, r: [2, 3.2],    pct: 8,  dark: 0.24, light: 0.42, shine: true }],
  ['aquasoil',    'Aquasoil',    { n: 70, r: [1, 1.6],    pct: 6,  dark: 0.42, light: 0.16, shine: true, soil: true }],
  ['pebbles',     'Pebbles',     { n: 9,  r: [4.5, 7],    pct: 13, dark: 0.16, light: 0.28, shine: true, edge: true }],
];
const AQ_GRAIN_T = 40;   // tile size in SVG units

function aqSubstrate(tank) {
  const id = tank && tank.look && tank.look.substrate;
  return AQ_SUBSTRATES.find(s => s[0] === id) || AQ_SUBSTRATES[0];
}

const _aqGrainCache = {};
/** The repeating grain tile for a substrate type, as an SVG string (double quotes only). */
function aqGrainTile(id) {
  if (_aqGrainCache[id]) return _aqGrainCache[id];
  const spec = (AQ_SUBSTRATES.find(s => s[0] === id) || AQ_SUBSTRATES[0])[2], T = AQ_GRAIN_T;
  const r = _aqSeeded('grain|' + id), out = [];
  for (let i = 0; i < spec.n; i++) {
    const x = r() * T, y = r() * T, rad = spec.r[0] + r() * (spec.r[1] - spec.r[0]);
    const lightDot = r() < 0.42, ry = rad * (spec.edge ? 0.62 + r() * 0.2 : 0.85 + r() * 0.15);
    const fill = spec.soil && !lightDot ? `rgba(38,24,14,${spec.dark})` : lightDot ? `rgba(255,255,255,${spec.light})` : `rgba(0,0,0,${spec.dark * (0.6 + r() * 0.4)})`;
    // copies across the edges so the tile repeats without seams
    const xs = [x, x < rad ? x + T : x > T - rad ? x - T : null].filter(v => v != null);
    const ys = [y, y < rad ? y + T : y > T - rad ? y - T : null].filter(v => v != null);
    xs.forEach(cx => ys.forEach(cy => {
      out.push(`<ellipse cx="${cx.toFixed(2)}" cy="${cy.toFixed(2)}" rx="${rad.toFixed(2)}" ry="${ry.toFixed(2)}" fill="${fill}"${spec.edge ? ' stroke="rgba(0,0,0,0.16)" stroke-width="0.5"' : ''}/>`);
      if (spec.shine) out.push(`<ellipse cx="${(cx - rad * 0.3).toFixed(2)}" cy="${(cy - ry * 0.35).toFixed(2)}" rx="${(rad * 0.35).toFixed(2)}" ry="${(ry * 0.25).toFixed(2)}" fill="rgba(255,255,255,0.35)"/>`);
    }));
  }
  return (_aqGrainCache[id] = `<svg xmlns="http://www.w3.org/2000/svg" width="${T}" height="${T}" viewBox="0 0 ${T} ${T}">${out.join('')}</svg>`);
}
const aqGrainUri = id => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(aqGrainTile(id));

/** The grain layer over the front sand. */
function aqGrainHtml(tank) {
  const [id, , spec] = aqSubstrate(tank);
  return `<div class="aq-scene-grain" style="background-image:url('${aqGrainUri(id)}');background-size:${spec.pct}% auto" aria-hidden="true"></div>`;
}

function aqSetSubstrate(tankId, id) {
  const tank = aqTankById(tankId); if (!tank) return;
  const patch = { 'look.substrate': id };
  // Aquasoil is dark: switch the colour to Soil when it's still on a light default
  const sand = (tank.look || {}).sand;
  if (id === 'aquasoil' && (!sand || sand === 'sand' || sand === 'white')) patch['look.sand'] = 'soil';
  aqUpdateTank(tankId, patch).catch(() => AQ_HOST.toast('⚠️ Could not save'));
}

// ── Equipment in the living tank ────────────────────────────────
// Little glassy drawings (they match the sea-glass look and need no pictures).
// [type, art id, label, default { x, y (from the bottom), h (% of the tank's height) }]
const AQ_GEAR_ART = [
  ['filter', 'intake', 'Filter pipe',   { x: 9,  y: 6,  h: 86 }],
  ['filter', 'sponge', 'Sponge filter', { x: 10, y: 4,  h: 44 }],
  ['heater', 'heater', 'Heater',        { x: 91, y: 16, h: 56 }],
  ['air',    'air',    'Airstone',      { x: 52, y: 4,  h: 82 }],
  ['co2',    'co2',    'CO₂ diffuser',  { x: 80, y: 5,  h: 20 }],
  ['thermo', 'thermo', 'Thermometer',   { x: 86, y: 60, h: 20 }],
];
const AQ_GEAR_SVG = {
  intake: '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="100" viewBox="0 0 24 100"><rect x="8" y="0" width="8" height="80" rx="3" fill="rgba(235,250,248,0.45)" stroke="rgba(60,110,110,0.55)" stroke-width="1"/><rect x="10" y="0" width="2" height="78" fill="rgba(255,255,255,0.6)"/><rect x="5" y="76" width="14" height="22" rx="4" fill="rgba(60,90,95,0.75)"/><g stroke="rgba(220,240,240,0.7)" stroke-width="1.2"><path d="M8 80v15M12 80v15M16 80v15"/></g></svg>',
  sponge: '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="100" viewBox="0 0 40 100"><rect x="17" y="0" width="6" height="50" rx="2" fill="rgba(235,250,248,0.5)" stroke="rgba(60,110,110,0.55)" stroke-width="1"/><rect x="5" y="46" width="30" height="50" rx="8" fill="#3E5A4C"/><rect x="5" y="46" width="30" height="50" rx="8" fill="url(#p)"/><defs><pattern id="p" width="5" height="5" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1" fill="rgba(0,0,0,0.25)"/><circle cx="4.2" cy="4" r="0.6" fill="rgba(255,255,255,0.18)"/></pattern></defs><rect x="8" y="49" width="5" height="44" rx="2.5" fill="rgba(255,255,255,0.14)"/><rect x="3" y="94" width="34" height="5" rx="2" fill="#2C3A34"/></svg>',
  heater: '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="100" viewBox="0 0 20 100"><rect x="4" y="0" width="12" height="10" rx="2" fill="#2F3A40"/><rect x="5" y="9" width="10" height="88" rx="5" fill="rgba(235,250,248,0.4)" stroke="rgba(60,110,110,0.55)" stroke-width="1"/><rect x="8" y="16" width="4" height="74" rx="2" fill="rgba(230,120,60,0.7)"/><path d="M8 20h4M8 26h4M8 32h4M8 38h4M8 44h4M8 50h4M8 56h4M8 62h4M8 68h4M8 74h4M8 80h4" stroke="rgba(255,220,170,0.8)" stroke-width="1"/><rect x="6" y="12" width="1.6" height="80" fill="rgba(255,255,255,0.6)"/><circle cx="2.5" cy="30" r="2.5" fill="rgba(235,250,248,0.6)"/><circle cx="2.5" cy="74" r="2.5" fill="rgba(235,250,248,0.6)"/></svg>',
  air: '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="100" viewBox="0 0 40 100"><style>@keyframes up{from{transform:translateY(0);opacity:.9}to{transform:translateY(-86px);opacity:0}}.b{animation:up 3.2s linear infinite}.b2{animation-delay:-1.1s}.b3{animation-delay:-2.2s}</style><path d="M36 0 C 36 40, 30 70, 26 88" fill="none" stroke="rgba(60,110,110,0.45)" stroke-width="1.2"/><g fill="rgba(255,255,255,0.55)" stroke="rgba(255,255,255,0.85)" stroke-width="0.5"><circle class="b" cx="18" cy="86" r="2.4"/><circle class="b b2" cx="22" cy="86" r="1.8"/><circle class="b b3" cx="15" cy="86" r="1.5"/><circle cx="19" cy="60" r="2"/><circle cx="16" cy="38" r="1.6"/><circle cx="21" cy="18" r="2.2"/></g><rect x="7" y="88" width="24" height="10" rx="5" fill="#8C8F96"/><g fill="rgba(0,0,0,0.18)"><circle cx="12" cy="92" r="0.8"/><circle cx="17" cy="94" r="0.8"/><circle cx="22" cy="91" r="0.8"/><circle cx="26" cy="94" r="0.8"/></g></svg>',
  co2: '<svg xmlns="http://www.w3.org/2000/svg" width="30" height="60" viewBox="0 0 30 60"><rect x="13" y="26" width="4" height="34" rx="2" fill="rgba(235,250,248,0.5)" stroke="rgba(60,110,110,0.5)" stroke-width="0.8"/><ellipse cx="15" cy="18" rx="12" ry="9" fill="rgba(235,250,248,0.45)" stroke="rgba(60,110,110,0.55)" stroke-width="1"/><ellipse cx="15" cy="18" rx="8" ry="2.6" fill="rgba(255,255,255,0.9)"/><g fill="rgba(255,255,255,0.8)"><circle cx="12" cy="7" r="1"/><circle cx="17" cy="4" r="0.8"/><circle cx="14" cy="1.5" r="0.7"/></g></svg>',
  thermo: '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="50" viewBox="0 0 14 50"><rect x="1" y="1" width="12" height="48" rx="3" fill="rgba(250,250,245,0.85)" stroke="rgba(60,110,110,0.5)" stroke-width="0.8"/><rect x="3.5" y="6" width="7" height="6" rx="1" fill="#6BB3D9"/><rect x="3.5" y="14" width="7" height="6" rx="1" fill="#6CCB9A"/><rect x="3.5" y="22" width="7" height="6" rx="1" fill="#F2C96B"/><rect x="3.5" y="30" width="7" height="6" rx="1" fill="#C9C4B8"/><rect x="3.5" y="38" width="7" height="6" rx="1" fill="#C9C4B8"/></svg>',
};
const _aqGearTypes = new Set(AQ_GEAR_ART.map(g => g[0]));
/** Which drawing a piece of equipment uses (filters can be a pipe or a sponge). */
function _aqGearArt(e) {
  const opts = AQ_GEAR_ART.filter(g => g[0] === e.type);
  return opts.find(g => g[1] === e.art) || opts[0] || null;
}

/** Equipment the user chose to show, in the same shape as aqScenePlants. */
function aqSceneGear(tank) {
  return (tank.equipment || []).map((e, n) => {
    if (!e || !e.show) return null;
    const g = _aqGearArt(e); if (!g) return null;
    const d = g[3], mine = _aqPlantPos(e, 0);
    const x = Number.isFinite(mine.x) ? mine.x : d.x, y = Number.isFinite(mine.y) ? mine.y : d.y;
    return { name: e.name || g[2], art: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(AQ_GEAR_SVG[g[1]]), where: 'gear', kind: 'equipment',
      entry: n, copy: 0, z: 9 + n * 0.001,
      style: `left:${x.toFixed(1)}%;bottom:${y.toFixed(1)}%;height:${(d.h * mine.s).toFixed(1)}%;--h0:${d.h}` };
  }).filter(Boolean);
}

function aqGearSet(n, patch) {
  const tank = aqTankById(_aqOpenTankId); if (!tank) return;
  const list = (tank.equipment || []).map((e, i) => {
    if (i !== n) return e;
    const next = { ...e, ...patch };
    if (patch.art) delete next.pos;   // a different drawing starts in its own spot
    return next;
  });
  if (patch.show === false) _aqPlantSel = null;
  aqUpdateTank(tank.id, { equipment: list }).catch(() => AQ_HOST.toast('⚠️ Could not save'));
}

// ── The editor ──────────────────────────────────────────────────
const AQ_SCAPE_TABS = [
  ['water', '🌊', 'Water & sand'], ['back', '🖼️', 'Background'], ['fish', '🐟', 'Fish'], ['plants', '🌿', 'Plants'],
  ['wood', '🪵', 'Wood'], ['rock', '🪨', 'Rocks'], ['gear', '⚙️', 'Equipment'],
];
let _aqScape = null;   // { tankId, tab, undo: [], redo: [], last, expect }

/** Same JSON whatever order the keys come back in. */
function _aqStable(v) {
  if (Array.isArray(v)) return '[' + v.map(_aqStable).join(',') + ']';
  if (v && typeof v === 'object') return '{' + Object.keys(v).sort().filter(k => v[k] !== undefined).map(k => JSON.stringify(k) + ':' + _aqStable(v[k])).join(',') + '}';
  return JSON.stringify(v === undefined ? null : v);
}
/** Has this tank been designed yet? (anything set in Aquascape or Tank look) → "Edit Aquascape", else "Design Aquascape". */
function aqHasAquascape(t) {
  return !!t && (Object.keys(t.look || {}).length > 0 || (t.hardscape || []).length > 0
    || (t.plants || []).some(p => p.pos || p.flip) || (t.equipment || []).some(e => e.show || e.pos));
}
const _aqScapeState = t => ({ look: t.look || {}, plants: t.plants || [], hardscape: t.hardscape || [], equipment: t.equipment || [] });

function aqOpenAquascape(tab) {
  const tank = aqTankById(_aqOpenTankId); if (!tank) return;
  aqStopArranging();
  const last = _aqStable(_aqScapeState(tank));
  _aqScape = { tankId: tank.id, tab: tab || 'water', undo: [], redo: [], last, expect: null };
  let el = document.getElementById('aq-scape');
  if (!el) { el = document.createElement('div'); el.id = 'aq-scape'; el.className = 'aq-scape'; document.body.appendChild(el); }
  el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Aquascape');
  document.documentElement.classList.add('aq-scape-on');
  _aqPlantSel = null;
  aqRenderAquascape(true);
}

function aqCloseAquascape() {
  _aqScape = null; _aqPlantSel = null;
  document.getElementById('aq-scape')?.remove();
  document.documentElement.classList.remove('aq-scape-on');
  aqRenderTank();
}

/** Re-draws the editor (also called after every save). */
function aqRenderAquascape(full) {
  const el = document.getElementById('aq-scape'), s = _aqScape;
  if (!el || !s) return;
  const tank = aqTankById(s.tankId); if (!tank) return aqCloseAquascape();
  // Undo history: any change to the tank's look, plants, hardscape or shown equipment
  const cur = _aqStable(_aqScapeState(tank));
  if (cur !== s.last) {
    if (cur === s.expect) s.expect = null;
    else { s.undo.push(s.last); if (s.undo.length > 60) s.undo.shift(); s.redo = []; }
    s.last = cur;
  }
  if (_aqPlantDrag) return;   // don't pull the piece out from under a finger
  const ar = _aqSceneAspect(tank);
  if (full || !el.firstElementChild) {
    el.innerHTML = `
      <div class="aq-scape-hdr">
        <div class="aq-scape-title">Aquascape<span>${aqEsc(tank.name || 'Your tank')}</span></div>
        <button class="aq-scape-ur" id="aq-scape-undo" onclick="aqScapeUndo(-1)" aria-label="Undo">↶</button>
        <button class="aq-scape-ur" id="aq-scape-redo" onclick="aqScapeUndo(1)" aria-label="Redo">↷</button>
        <button class="aq-scape-done" onclick="aqCloseAquascape()">Done</button>
      </div>
      <div class="aq-scape-stage" id="aq-scape-stage" style="--scar:${ar.toFixed(2)}"></div>
      <div class="aq-scape-hint">Drag to move · tap a piece to resize, turn, flip or layer it · tap open water to put it down</div>
      ${_aqSizeCtlHtml()}
      <div class="aq-scape-tabs" role="tablist" id="aq-scape-tabs"></div>
      <div class="aq-scape-drawer" id="aq-scape-drawer"></div>`;
  }
  document.getElementById('aq-scape-stage').innerHTML = aqSceneHtml(tank, { scape: true });
  _aqSizeSync();
  document.getElementById('aq-scape-undo').disabled = !s.undo.length;
  document.getElementById('aq-scape-redo').disabled = !s.redo.length;
  document.getElementById('aq-scape-tabs').innerHTML = AQ_SCAPE_TABS.map(([id, icon, label]) => `
    <button role="tab" class="aq-scape-tab${s.tab === id ? ' active' : ''}" aria-selected="${s.tab === id}" onclick="aqScapeTab('${id}')"><span>${icon}</span>${label}</button>`).join('');
  const drawer = document.getElementById('aq-scape-drawer'), top = drawer.scrollTop;
  drawer.innerHTML = _aqScapeDrawerHtml(tank, s.tab);
  drawer.scrollTop = top;
}

function aqScapeTab(id) {
  if (!_aqScape) return;
  _aqScape.tab = id; _aqHsOpen = null;
  aqRenderAquascape();
  const d = document.getElementById('aq-scape-drawer'); if (d) d.scrollTop = 0;
}

/** -1: undo, 1: redo. */
function aqScapeUndo(dir) {
  const s = _aqScape; if (!s) return;
  const from = dir < 0 ? s.undo : s.redo, to = dir < 0 ? s.redo : s.undo;
  if (!from.length) return;
  const target = from.pop();
  to.push(s.last);
  s.expect = target;
  const tank = aqTankById(s.tankId), data = JSON.parse(target);
  _aqPlantSel = null;
  aqUpdateTank(s.tankId, { ...data, ...(typeof aqMarimoTaskPatch === 'function' && tank ? aqMarimoTaskPatch(tank, data.plants) : {}) })
    .catch(() => AQ_HOST.toast('⚠️ Could not save'));
}

function _aqScapeDrawerHtml(tank, tab) {
  const look = tank.look || {};
  if (tab === 'water') {
    const sub = aqSubstrate(tank)[0];
    // reuse the look card's swatches, without its preview and title
    const card = aqLookCardHtml(tank, { inSheet: true, scape: true });
    return `${card}
      <div class="aq-form-label">Substrate type</div>
      <div class="aq-scape-subs">${AQ_SUBSTRATES.map(([id, label, spec]) => `
        <button class="aq-scape-sub${sub === id ? ' active' : ''}" onclick="aqSetSubstrate('${tank.id}','${id}')" aria-pressed="${sub === id}">
          <span style="${_aqLookVars(tank)}"><i style="background-image:url('${aqGrainUri(id)}');background-size:${Math.min(60, spec.pct * 4)}% auto"></i></span><em>${label}</em></button>`).join('')}
      </div>
      <div class="aq-hint">Carpeting plants like dwarf baby tears live in Plants.</div>`;
  }
  if (tab === 'back') {
    return `<div class="aq-swatches aq-swatches-5 aq-scape-posters">${AQ_SCENE_POSTERS.map(o => `
      <button class="aq-swatch${(look.poster || 'none') === o.id ? ' active' : ''}" onclick="aqSetLook('${tank.id}','poster','${o.id}')" aria-label="${o.label} background" title="${o.label}">
        <span class="aq-swatch-poster" style="${_aqLookVars(tank)}">${aqPosterSvg(o.id)}</span><em>${o.label}</em></button>`).join('')}
    </div>`;
  }
  if (tab === 'fish') {
    const rows = (tank.fish || []).map((f, n) => ({ f, n, sp: aqMatchSpecies(f.name) }))
      .filter(({ sp, f }) => sp && aqSpeciesArt(sp, f.variant) && typeof AQ_FISH_LIFE !== 'undefined' && AQ_FISH_LIFE[sp[0]])
      .map(({ f, n, sp }) => {
        const qty = Math.max(1, Number(f.qty) || 1), max = Math.min(qty, AQ_SCENE_MAX_EACH), shown = aqSceneShowCount(f);
        const v = aqSpeciesVariants(sp).length ? aqVariantLabel(sp, f.variant) : '';
        const name = (qty === 1 && f.nick) || sp[0];
        return `
        <div class="aq-scape-gear aq-scape-fish">
          <img src="${aqSpeciesArt(sp, f.variant)}" alt="">
          <div class="aq-scape-gear-main"><b>${aqEsc(name)}</b><span class="aq-setting-hint">${v ? aqEsc(v) + ' · ' : ''}${qty} in your tank</span></div>
          <div class="aq-stepper" role="group" aria-label="How many ${aqEsc(name)} swim in the living tank">
            <button onclick="aqScapeFishStep(${n}, -1, this)" ${shown <= 0 ? 'disabled' : ''} aria-label="Show fewer">−</button>
            <span aria-live="polite">${shown}</span>
            <button onclick="aqScapeFishStep(${n}, 1, this)" ${shown >= max ? 'disabled' : ''} aria-label="Show more">+</button>
          </div>
        </div>`;
      }).join('');
    return `<div class="aq-hint">How many of each swim in your living tank. This only changes the picture, not your Residents.</div>
      ${rows || '<div class="aq-hint">No fish with a picture in this tank yet.</div>'}`;
  }
  if (tab === 'plants') {
    const have = {};
    (tank.plants || []).forEach(p => { const m = aqMatchPlant(p.name); if (m) have[m[0]] = (have[m[0]] || 0) + (Number(p.qty) || 1); });
    const withArt = AQ_PLANTS.filter(p => aqPlantArt(p));
    const tile = p => `
      <button class="aq-hs-tile${have[p[0]] ? ' aq-hs-have' : ''}" onclick="aqScapeAddPlant('${aqEsc(p[0]).replace(/'/g, '&#39;')}')" aria-label="${have[p[0]] ? `Add another ${aqEsc(p[0])} (${have[p[0]]} in your tank)` : `Add ${aqEsc(p[0])}`}">
        <img src="${aqPlantArt(p)}" alt="" draggable="false" loading="lazy"><em>${aqEsc(p[0])}</em>${have[p[0]] ? `<b>${have[p[0]]}</b>` : ''}</button>`;
    const groups = [['carpet', 'Carpeting'], ['foreground', 'Foreground'], ['midground', 'Midground'], ['background', 'Background'], ['floating', 'Floating']];
    const zone = p => p[2].where === 'floating' ? 'floating' : (p[2].zones || []).includes('carpet') ? 'carpet' : p[2].where === 'attach' ? ((p[2].zones || [])[0] || 'midground') : p[2].where || 'midground';
    return `<div class="aq-hint">Tap a plant to add it, and tap again to add another. They join your Residents. To take one out, tap it in the tank and choose Remove.</div>
      ${groups.map(([id, label]) => { const list = withArt.filter(p => zone(p) === id); return list.length ? `
        <div class="aq-hs-group">${label}</div><div class="aq-hs-grid">${list.map(tile).join('')}</div>` : ''; }).join('')}`;
  }
  if (tab === 'wood' || tab === 'rock') return aqHardscapePickerHtml(tank, { only: tab }) || '<div class="aq-hint">Nothing here yet.</div>';
  if (tab === 'gear') {
    const list = (tank.equipment || []).map((e, n) => ({ e, n })).filter(({ e }) => _aqGearTypes.has(e.type));
    const rows = list.map(({ e, n }) => {
      const g = _aqGearArt(e), styles = AQ_GEAR_ART.filter(x => x[0] === e.type);
      return `
        <div class="aq-scape-gear">
          <img src="data:image/svg+xml;charset=utf-8,${encodeURIComponent(AQ_GEAR_SVG[g[1]])}" alt="">
          <div class="aq-scape-gear-main"><b>${aqEsc(e.name || g[2])}</b>
            ${styles.length > 1 ? `<span class="aq-scape-gear-styles">${styles.map(x => `<button class="aq-chart-pill${x[1] === g[1] ? ' active' : ''}" onclick="aqGearSet(${n}, { art: '${x[1]}' })">${x[2]}</button>`).join('')}</span>` : `<span class="aq-setting-hint">${g[2]}</span>`}
          </div>
          <label class="aq-scape-switch"><input type="checkbox" ${e.show ? 'checked' : ''} onchange="aqGearSet(${n}, { show: this.checked })" aria-label="Show ${aqEsc(e.name || g[2])} in the tank"><span></span></label>
        </div>`;
    }).join('');
    return `<div class="aq-hint">Totally optional — switch on the bits you'd like to see in your living tank.</div>
      ${rows || '<div class="aq-hint">No filter, heater, airstone, CO₂ or thermometer saved for this tank yet.</div>'}
      <button class="aq-btn-ghost aq-wide-btn" onclick="aqOpenEquipSheet(null)">＋ Add equipment</button>`;
  }
  return '';
}

/** How many of fish entry n swim in the living tank (just the picture). Taps count up at once and save together. */
let _aqFishShowPending = {}, _aqFishShowTimer = null;
function aqScapeFishStep(n, delta, btn) {
  const tank = aqTankById(_aqOpenTankId), f = tank && (tank.fish || [])[n]; if (!f) return;
  const max = Math.min(Math.max(1, Number(f.qty) || 1), AQ_SCENE_MAX_EACH);
  const now = Math.max(0, Math.min(max, (n in _aqFishShowPending ? _aqFishShowPending[n] : aqSceneShowCount(f)) + delta));
  _aqFishShowPending[n] = now;
  const box = btn && btn.closest('.aq-stepper');
  if (box) { box.querySelector('span').textContent = now; box.children[0].disabled = now <= 0; box.children[2].disabled = now >= max; }
  clearTimeout(_aqFishShowTimer);
  _aqFishShowTimer = setTimeout(() => {
    const t = aqTankById(_aqOpenTankId), pend = _aqFishShowPending; _aqFishShowPending = {};
    if (!t) return;
    aqSetLivestock(t.id, 'fish', (t.fish || []).map((x, i) => i in pend ? { ...x, show: pend[i] } : x)).catch(() => AQ_HOST.toast('⚠️ Could not save'));
  }, 450);
}

function aqScapeAddPlant(name) {
  const tank = aqTankById(_aqOpenTankId); if (!tank) return;
  const before = tank.plants || [];
  const n = before.findIndex(p => { const m = aqMatchPlant(p.name); return m && m[0] === name; });
  // Already there: one more of it (shown as another copy in the tank); else a new entry
  const list = n >= 0 ? before.map((p, i) => i === n ? { ...p, qty: (Number(p.qty) || 1) + 1 } : p) : [...before, { name, qty: 1 }];
  const qty = n >= 0 ? list[n].qty : 1;
  aqSetLivestock(tank.id, 'plants', list)
    .then(() => AQ_HOST.toast(n >= 0 ? `Another ${name} added · ${qty} in your tank` : `${name} added`, { label: 'Undo', onClick: () => aqSetLivestock(tank.id, 'plants', before) }))
    .catch(() => AQ_HOST.toast('⚠️ Could not save'));
}

/** Take one copy of a plant out of the tank (one fewer in Residents too). */
function aqRemovePlantCopy(n, copy) {
  const tank = aqTankById(_aqOpenTankId); if (!tank) return;
  const before = tank.plants || [], p = before[n]; if (!p) return;
  const qty = Math.max(1, Number(p.qty) || 1), name = (aqMatchPlant(p.name) || [p.name])[0];
  let list;
  if (qty <= 1) list = before.filter((_, i) => i !== n);
  else {
    const pos = Array.from({ length: Math.max(qty, Array.isArray(p.pos) ? p.pos.length : 0) }, (_, j) => _aqCopyPos(p, j, null));
    pos.splice(copy, 1);
    const { x, ...rest } = p;
    list = before.map((e, i) => i === n ? { ...rest, qty: qty - 1, pos } : e);
  }
  if (typeof aqPlantDeselect === 'function') aqPlantDeselect();
  _aqPlantSel = null;
  aqSetLivestock(tank.id, 'plants', list)
    .then(() => AQ_HOST.toast(qty <= 1 ? `${name} removed` : `One ${name} removed · ${qty - 1} left`, { label: 'Undo', onClick: () => aqSetLivestock(tank.id, 'plants', before) }))
    .catch(() => AQ_HOST.toast('⚠️ Could not save'));
}

aqOnUpdate(() => aqRenderAquascape());
Object.assign(window, { aqHasAquascape,
  AQ_SUBSTRATES, aqSubstrate, aqGrainTile, aqGrainUri, aqGrainHtml, aqSetSubstrate, AQ_GEAR_ART, AQ_GEAR_SVG, aqSceneGear, aqGearSet,
  aqOpenAquascape, aqCloseAquascape, aqRenderAquascape, aqScapeTab, aqScapeUndo, aqScapeAddPlant, aqRemovePlantCopy, aqScapeFishStep,
});
