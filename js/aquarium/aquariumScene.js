/**
 * Aquarium — The living tank
 * ───────────────────────────
 * Each tank's Overview opens with an illustrated tank that fills with its fish:
 * up to 3 of each species (with art), swimming gently at their real depth,
 * roughly to scale. Tap one to open its guide card.
 *
 * The tank itself is drawn in CSS for now (glass, water, sand, bubbles) — it
 * can swap to house-style tank illustrations later. Positions are seeded from
 * the tank + species so they don't jump around on every re-render.
 * Movement stops when the phone asks for reduced motion.
 */

// How each illustrated species lives in the tank:
//   zone: 'top' | 'mid' | 'bottom' (bottom = on the sand), w: width as % of the tank's width
//   crawl: moves slowly along the bottom (shrimp); still: barely moves (plecos)
const AQ_FISH_LIFE = {
  'Neon tetra':          { zone: 'mid',    w: 9 },
  'Celestial pearl danio': { zone: 'mid',  w: 8 },
  'Cardinal tetra':      { zone: 'mid',    w: 9 },
  'Ember tetra':         { zone: 'mid',    w: 7 },
  'Glowlight tetra':     { zone: 'mid',    w: 9 },
  'Rummy nose tetra':    { zone: 'mid',    w: 9 },
  'Harlequin rasbora':   { zone: 'mid',    w: 9 },
  'Cherry barb':         { zone: 'mid',    w: 9 },
  'White cloud mountain minnow': { zone: 'top', w: 8 },
  'Platy':               { zone: 'mid',    w: 10 },
  'Molly':               { zone: 'mid',    w: 12 },
  'Swordtail':           { zone: 'mid',    w: 15 },
  'Black neon tetra':    { zone: 'mid',    w: 9 },
  'Black skirt tetra':   { zone: 'mid',    w: 11 },
  'Bloodfin tetra':      { zone: 'mid',    w: 9 },
  'Lemon tetra':         { zone: 'mid',    w: 9 },
  'X-ray tetra':         { zone: 'mid',    w: 9 },
  'Serpae tetra':        { zone: 'mid',    w: 9 },
  'Tiger barb':          { zone: 'mid',    w: 11 },
  'Rosy barb':           { zone: 'mid',    w: 12 },
  'Endler':              { zone: 'top',    w: 7 },
  'Black phantom tetra': { zone: 'mid',    w: 10 },
  'Guppy':               { zone: 'top',    w: 10 },
  'Zebra danio':         { zone: 'top',    w: 10 },
  'Betta':               { zone: 'top',    w: 15 },
  'Blue gourami':        { zone: 'mid',    w: 15 },
  'Goldfish':            { zone: 'mid',    w: 17 },
  'Corydoras':           { zone: 'bottom', w: 11 },
  'Bristlenose pleco':   { zone: 'bottom', w: 16, still: true },
  'Cherry shrimp':       { zone: 'bottom', w: 7,  crawl: true },
  'Amano shrimp':        { zone: 'bottom', w: 11, crawl: true },
  'Clown loach':         { zone: 'bottom', w: 14 },
  'Kuhli loach':         { zone: 'bottom', w: 13 },
  'German blue ram':     { zone: 'mid',    w: 10 },
  'Angelfish':           { zone: 'mid',    w: 12 },
  'Pea puffer':          { zone: 'mid',    w: 6 },
  'Dwarf gourami':       { zone: 'mid',    w: 11 },
  'Honey gourami':       { zone: 'mid',    w: 10 },
  'Chili rasbora':       { zone: 'mid',    w: 6 },
  'Otocinclus':          { zone: 'bottom', w: 8 },
  'Nerite snail':        { zone: 'bottom', w: 7,  crawl: true },
  'Green neon tetra':       { zone: 'mid',    w: 7 },
  'Emperor tetra':          { zone: 'mid',    w: 10 },
  'Buenos Aires tetra':     { zone: 'mid',    w: 12 },
  'Kubotai rasbora':        { zone: 'mid',    w: 6 },
  'Scissortail rasbora':    { zone: 'top',    w: 14 },
  'Glowlight danio':        { zone: 'mid',    w: 9 },
  'Black ruby barb':        { zone: 'mid',    w: 11 },
  'Checker barb':           { zone: 'mid',    w: 10 },
  'Clown pleco':            { zone: 'bottom', w: 13, still: true },
  'Rubber lip pleco':       { zone: 'bottom', w: 15, still: true },
  'Yoyo loach':             { zone: 'bottom', w: 14 },
  'Zebra loach':            { zone: 'bottom', w: 12 },
  'Chinese algae eater':    { zone: 'bottom', w: 15 },
  'Rainbow shark':          { zone: 'bottom', w: 16 },
  'Electric blue acara':    { zone: 'mid',    w: 16 },
  'Bumblebee goby':         { zone: 'bottom', w: 7 },
  'Threadfin rainbowfish':  { zone: 'top',    w: 10 },
  'Forktail blue-eye':      { zone: 'top',    w: 8 },
  'Spotted blue-eye':       { zone: 'top',    w: 7 },
  'Medaka':                 { zone: 'top',    w: 9 },
  'Bamboo shrimp':          { zone: 'bottom', w: 12, crawl: true },
  'Malaysian trumpet snail':{ zone: 'bottom', w: 6,  crawl: true },
  'Assassin snail':         { zone: 'bottom', w: 6,  crawl: true },
  'Dwarf orange crayfish':  { zone: 'bottom', w: 9,  crawl: true },
  'Giant African fan shrimp': { zone: 'bottom', w: 15, crawl: true },
};
// How many of each species swim in the living tank: the number set in Aquascape (fish.show),
// else all of them up to AQ_SCENE_DEFAULT_EACH. Never more than AQ_SCENE_MAX_EACH, to keep it smooth.
// Shrimp (the 'i' flag in AQ_FISH_INFO) also hang out on floating plant roots and on top of rocks (which spot changes day to day)
const _aqCanPerch = sp => { const i = typeof aqFishInfo === 'function' && aqFishInfo(sp); return !!(i && String(i.flags || '').includes('i')); };
const AQ_SCENE_DEFAULT_EACH = 20, AQ_SCENE_MAX_EACH = 50;
function aqSceneShowCount(f) {
  const qty = Math.max(1, Number(f.qty) || 1), cap = Math.min(qty, AQ_SCENE_MAX_EACH);
  return Number.isFinite(Number(f.show)) && f.show !== null && f.show !== '' ? Math.max(0, Math.min(cap, Number(f.show))) : Math.min(cap, AQ_SCENE_DEFAULT_EACH);
}

// Species that sometimes cling to the glass, with their "seen through the glass" picture.
// Which ones are on the glass changes day to day.
const AQ_FISH_GLASS = { 'Bristlenose pleco': 'bristlenose-pleco-glass', 'Otocinclus': 'otocinclus-glass', 'Hillstream loach': 'hillstream-loach-glass' };   // glass picture only shows once the species has its side picture

// Tank look (tank.look = { water, sand }): gradient stops for light and dark mode.
const AQ_SCENE_WATERS = [
  { id: 'clear',       label: 'Clear blue',    light: ['#CFEFF6', '#9ED8E8', '#6DBCD6'], dark: ['#2B5C70', '#1F4A5E', '#163847'] },
  { id: 'tropical',    label: 'Tropical teal', light: ['#C9F2EC', '#8EDDD0', '#4FBFB0'], dark: ['#24635C', '#1B4E48', '#123A35'] },
  { id: 'deep',        label: 'Deep blue',     light: ['#B9D7F5', '#6FA3E0', '#3D6FB8'], dark: ['#23406B', '#1A3157', '#122342'] },
  { id: 'blackwater',  label: 'Blackwater',    light: ['#F3E2C0', '#D9B57E', '#A9804A'], dark: ['#5A4527', '#47361E', '#332614'] },
  { id: 'planted',     label: 'Planted green', light: ['#DDF2D3', '#A9D99A', '#6FB46A'], dark: ['#33553A', '#27452E', '#1C3321'] },
  { id: 'crystal',     label: 'Crystal',       light: ['#F4FBFD', '#E1F3F8', '#C8E7F0'], dark: ['#3A4F57', '#2E4148', '#233238'] },
];
const AQ_SCENE_SANDS = [
  { id: 'sand',   label: 'Golden', light: ['#E6C48A', '#F1D9A8'], dark: ['#9C7F55', '#B8986A'] },
  { id: 'white',  label: 'Light',  light: ['#DDD9CE', '#F6F4EE'], dark: ['#8E8B82', '#A9A69C'] },
  { id: 'black',  label: 'Black',  light: ['#2E2E33', '#4A4A52'], dark: ['#222226', '#3A3A40'] },
  { id: 'soil',   label: 'Soil',   light: ['#4A3426', '#5F4533'], dark: ['#33241B', '#443226'] },
];

// Background poster behind the tank (tank.look.poster), drawn over the water colour.
// One SVG per poster, used in the tank, the look picker and the share picture.
const AQ_SCENE_POSTERS = [
  { id: 'none',    label: 'None' },
  { id: 'black',   label: 'Black' },
  { id: 'blue',    label: 'Blue fade' },
  { id: 'frosted', label: 'Frosted' },
  { id: 'planted', label: 'Planted' },
];
let _aqPosterN = 0;
function aqPosterSvg(id) {
  // Own ids per copy: a hidden copy (e.g. the Fish Room card) earlier in the page would otherwise blank this one
  const uid = 'aqp' + (++_aqPosterN);
  const svg = inner => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100" preserveAspectRatio="none" width="100%" height="100%">${inner}</svg>`;
  const fade = (stops) => `<defs><linearGradient id="${uid}-${id}" x1="0" y1="0" x2="0" y2="1">${stops.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join('')}</linearGradient></defs><rect width="200" height="100" fill="url(#${uid}-${id})"/>`;
  if (id === 'black') return svg(fade([[0, '#0a0f14', 0.86], [1, '#04070a', 0.93]]));
  if (id === 'blue') return svg(fade([[0, '#0b2a5c', 0.85], [0.55, '#1c5aa6', 0.5], [1, '#3b8fd6', 0.12]]));
  if (id === 'frosted') return svg(fade([[0, '#ffffff', 0.58], [1, '#ffffff', 0.34]]));
  if (id === 'planted') {
    // Hazy plant silhouettes, like a photo backdrop seen through the water
    const r = _aqSeeded('poster-planted'), parts = [];
    for (let i = 0; i < 26; i++) {
      const x = r() * 200, h = 35 + r() * 55, bend = (r() - 0.5) * 30;
      parts.push(`<path d="M${x.toFixed(1)} 102 Q${(x + bend * 0.4).toFixed(1)} ${(100 - h * 0.55).toFixed(1)} ${(x + bend).toFixed(1)} ${(100 - h).toFixed(1)}" stroke-width="${(2 + r() * 3).toFixed(1)}"/>`);
    }
    const bushes = Array.from({ length: 9 }, () => `<ellipse cx="${(r() * 200).toFixed(1)}" cy="${(88 + r() * 10).toFixed(1)}" rx="${(10 + r() * 16).toFixed(1)}" ry="${(8 + r() * 12).toFixed(1)}"/>`).join('');
    return svg(`<defs><filter id="${uid}-blur"><feGaussianBlur stdDeviation="1.4"/></filter></defs>
      <rect width="200" height="100" fill="#1d4a2a" fill-opacity="0.16"/>
      <g filter="url(#${uid}-blur)" opacity="0.42"><g fill="none" stroke="#1f5a2c" stroke-linecap="round">${parts.join('')}</g><g fill="#245f31">${bushes}</g></g>`);
  }
  return '';
}

// Dirt that shows: an overdue Clean glass task lets algae creep over the glass, an overdue
// Gravel vacuum leaves specks on the sand. 0 until the task is three-quarters of the way to
// due, full at about twice its schedule (14 / 21 days if it has none). Hidden tasks never dirty.
function aqSceneDirt(tank) {
  if (AQ_HOST.local.get('dirt') === 'off') return { algae: 0, specks: 0 };
  const level = (id, def) => {
    const t = (tank.tasks || {})[id];
    if (!t || t.hidden || !t.lastDone || !t.lastDone.toMillis) return 0;
    const days = (Date.now() - t.lastDone.toMillis()) / 86400000, freq = Number(t.freqDays) || def;
    return Math.max(0, Math.min(1, (days / freq - 0.75) / 1.25));
  };
  return { algae: Math.round(level('glass', 14) * 100) / 100, specks: Math.round(level('gravel', 21) * 100) / 100 };
}
function _aqDirtHtml(tank) {
  const d = aqSceneDirt(tank), r = _aqSeeded(`${tank.id}|dirt`);
  // Algae: a green film plus blotches, thickest in the corners and along the bottom
  const spots = Array.from({ length: 14 }, (_, i) => {
    const corner = i % 3, x = corner === 0 ? r() * 22 : corner === 1 ? 78 + r() * 22 : r() * 100;
    const y = corner === 2 ? 55 + r() * 40 : r() * 100, size = 9 + r() * 16;
    return `radial-gradient(circle at ${x.toFixed(0)}% ${y.toFixed(0)}%, rgba(78,128,40,.55) 0, rgba(78,128,40,.28) ${(size * 0.45).toFixed(0)}%, transparent ${size.toFixed(0)}%)`;
  }).join(',');
  const specks = Array.from({ length: 30 }, () =>
    `<i style="left:${(2 + r() * 96).toFixed(1)}%;bottom:${(4 + r() * 42).toFixed(1)}%;--sz:${(2 + r() * 3).toFixed(1)}px"></i>`).join('');
  return `<div class="aq-scene-algae" style="--a:${d.algae};background:${spots},linear-gradient(180deg, rgba(110,150,60,.10), rgba(90,140,50,.28))"></div>
      <div class="aq-scene-specks" style="--s:${d.specks}">${specks}</div>`;
}
/** A scene kept mid-swim across a re-render: bring its dirt up to date (fading, not jumping). */
function aqKeepScene(oldScene, newScene) {
  if (!oldScene || !newScene || oldScene.dataset.key !== newScene.dataset.key) return;
  aqSyncSceneDirt(oldScene, newScene);
  newScene.replaceWith(oldScene);
}
function aqSyncSceneDirt(oldScene, newScene) {
  ['.aq-scene-algae', '.aq-scene-specks'].forEach(sel => {
    const a = oldScene.querySelector(sel), b = newScene.querySelector(sel);
    if (a && b) a.setAttribute('style', b.getAttribute('style'));
  });
}

/** Mix a #rrggbb colour towards another (t = 0…1). */
function _aqMix(hex, to, t) {
  const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const a = p(hex), b = p(to);
  return '#' + a.map((v, i) => Math.round(v + (b[i] - v) * t).toString(16).padStart(2, '0')).join('');
}
/** 'Other' colours: shades worked out from the one colour picked. */
function _aqCustomWater(c) {
  return { light: [_aqMix(c, '#ffffff', 0.6), _aqMix(c, '#ffffff', 0.3), c],
           dark: [_aqMix(c, '#000000', 0.45), _aqMix(c, '#000000', 0.58), _aqMix(c, '#000000', 0.7)] };
}
function _aqCustomSand(c) {
  return { light: [_aqMix(c, '#000000', 0.15), c], dark: [_aqMix(c, '#000000', 0.5), _aqMix(c, '#000000', 0.38)] };
}
const _aqHex = v => /^#[0-9a-f]{6}$/i.test(v || '') ? v : null;

/** CSS variables for a tank's chosen water and substrate. */
function _aqLookVars(tank) {
  const look = (tank && tank.look) || {};
  const w = look.water === 'custom' && _aqHex(look.waterColor) ? _aqCustomWater(look.waterColor)
    : AQ_SCENE_WATERS.find(x => x.id === look.water) || AQ_SCENE_WATERS[0];
  const s = look.sand === 'custom' && _aqHex(look.sandColor) ? _aqCustomSand(look.sandColor)
    : AQ_SCENE_SANDS.find(x => x.id === look.sand) || AQ_SCENE_SANDS[0];
  return `--w1:${w.light[0]};--w2:${w.light[1]};--w3:${w.light[2]};--w1d:${w.dark[0]};--w2d:${w.dark[1]};--w3d:${w.dark[2]};` +
         `--s1:${s.light[0]};--s2:${s.light[1]};--s1d:${s.dark[0]};--s2d:${s.dark[1]};`;
}

/** Tank look pop-up (✎ on the living tank): water colour and substrate, with a little live preview. */
function aqOpenLookSheet() {
  _aqOpenSheet('aquarium-look', 'Tank look');
  aqRenderLookSheet();
}
function aqRenderLookSheet() {
  const el = document.getElementById('aq-look-sheet');
  const tank = aqTankById(_aqOpenTankId);
  if (el && tank) el.innerHTML = aqLookCardHtml(tank, { inSheet: true });
}

function aqLookCardHtml(tank, opts) {
  const inSheet = !!(opts && opts.inSheet), scape = !!(opts && opts.scape);   // scape: inside 🪴 Aquascape (just the swatches)
  const look = tank.look || {};
  const sw = (list, key, cur, grad, custom) => list.map(o => `
      <button class="aq-swatch${(cur || list[0].id) === o.id || (cur === 'custom' && !_aqHex(custom) && o === list[0]) ? ' active' : ''}" onclick="aqSetLook('${tank.id}','${key}','${o.id}')" aria-label="${o.label}" title="${o.label}">
        <span style="background:${grad(o)}"></span><em>${o.label}</em></button>`).join('') + `
      <label class="aq-swatch aq-swatch-other${cur === 'custom' && _aqHex(custom) ? ' active' : ''}" title="Pick any colour">
        <span style="background:${_aqHex(custom) && cur === 'custom' ? grad(key === 'water' ? { light: _aqCustomWater(custom).light } : { light: _aqCustomSand(custom).light }) : 'conic-gradient(#f44, #fb4, #ef4, #4e6, #4cf, #66f, #d4f, #f44)'}"></span><em>Other</em>
        <input type="color" value="${_aqHex(custom) || (key === 'water' ? '#6dbcd6' : '#e6c48a')}" aria-label="Pick a ${key === 'water' ? 'water' : 'substrate'} colour"
          onchange="aqSetLookColour('${tank.id}','${key}',this.value)">
      </label>`;
  return `
    <div class="${inSheet ? 'aq-look-sheet' : 'aq-card'}">
      ${inSheet ? '' : '<div class="aq-card-title">Tank look</div>'}
      ${scape ? '' : `<div class="aq-look-preview">${aqSceneHtml(tank, { compact: true })}</div>`}
      <div class="aq-form-label">Water</div>
      <div class="aq-swatches aq-swatches-4">${sw(AQ_SCENE_WATERS, 'water', look.water, o => `linear-gradient(180deg, ${o.light.join(', ')})`, look.waterColor)}</div>
      <div class="aq-form-label">Substrate</div>
      <div class="aq-swatches aq-swatches-5">${sw(AQ_SCENE_SANDS, 'sand', look.sand, o => `linear-gradient(180deg, ${o.light[1]} 0 45%, ${o.light[0]} 45%)`, look.sandColor)}</div>
      ${scape ? '' : `<div class="aq-form-label">Background</div>
      <div class="aq-swatches aq-swatches-5">${AQ_SCENE_POSTERS.map(o => `
        <button class="aq-swatch${(look.poster || 'none') === o.id ? ' active' : ''}" onclick="aqSetLook('${tank.id}','poster','${o.id}')" aria-label="${o.label} background" title="${o.label}">
          <span class="aq-swatch-poster" style="${_aqLookVars(tank)}">${aqPosterSvg(o.id)}</span><em>${o.label}</em></button>`).join('')}
      </div>`}
      ${scape ? '' : `<button class="aq-btn-ghost aq-wide-btn" onclick="AQ_HOST.closeSheet(); aqOpenAquascape()">Open Aquascape</button>`}
      ${inSheet && !scape ? aqHardscapePickerHtml(tank) : ''}
      ${inSheet && !scape && (aqScenePlants(tank).length || aqSceneHardscape(tank).length) ? '<button class="aq-btn-ghost aq-wide-btn aq-move-plants" onclick="AQ_HOST.closeSheet(); aqArrangePlants(true)">Arrange tank</button>' : ''}
      ${inSheet && !scape ? '<button class="aq-btn-primary" onclick="AQ_HOST.closeSheet()">Done</button>' : ''}
    </div>`;
}

function aqSetLook(tankId, key, id) {
  aqUpdateTank(tankId, { [`look.${key}`]: id });
}

/** 'Other': save the picked colour for water or substrate. */
function aqSetLookColour(tankId, key, colour) {
  if (!_aqHex(colour)) return;
  aqUpdateTank(tankId, { [`look.${key}`]: 'custom', [`look.${key === 'water' ? 'waterColor' : 'sandColor'}`]: colour.toLowerCase() });
}

/** Small seeded random (stable per tank + species + index). */
function _aqSeeded(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; };
}

/** Tank shape from its dimensions: width ÷ height of the front glass, kept between a cube and a long tank. */
function _aqSceneAspect(tank) {
  const l = Number(tank.lengthCm), h = Number(tank.heightCm);
  return l > 0 && h > 0 ? Math.max(1, Math.min(2.4, l / h)) : 1.8;
}

/** Places a shrimp can sit: floating plants' dangling roots and the tops of rocks (not steeply turned ones). */
function _aqScenePerches(tank) {
  const ar = _aqSceneAspect(tank), num = (st, k) => { const m = st.match(new RegExp('(?:^|;)' + k + ':(-?[\\d.]+)')); return m ? Number(m[1]) : NaN; };
  const out = [];
  aqScenePlants(tank).filter(p => p.where === 'floating').forEach(p => {
    const x = num(p.style, 'left'), top = num(p.style, 'top'), h = num(p.style, 'height');
    if ([x, top, h].every(Number.isFinite)) out.push({ kind: 'root', x, spread: h * 0.5 / ar, top: top + h * 0.45, drop: h * 0.35 });
  });
  aqSceneHardscape(tank).forEach(p => {
    const item = aqHardscapeItem(((tank.hardscape || [])[p.entry] || {}).name);
    if (!item || item[2] !== 'rock') return;
    const x = num(p.style, 'left'), y = num(p.style, 'bottom'), h = num(p.style, 'height'), rot = parseFloat((p.style.match(/--rot:(-?[\d.]+)/) || [])[1]) || 0;
    if ([x, y, h].every(Number.isFinite) && Math.abs(rot) < 25 && y + h * 0.78 < 90) out.push({ kind: 'rock', x, spread: h * 0.35 / ar, bottom: y + h * 0.78 });
  });
  return out;
}

/** The swimmers for a tank: [{ sp, art, life, style }] */
function aqSceneFish(tank) {
  const out = [];
  const scale = Math.sqrt(1.8 / _aqSceneAspect(tank));   // narrower tanks → each fish takes more of the width
  let perches = null;   // worked out once, only when a shrimp needs them
  const perchSpots = () => perches || (perches = _aqScenePerches(tank));
  (tank.fish || []).forEach(f => {
    const sp = aqMatchSpecies(f.name), art = sp && aqSpeciesArt(sp, f.variant), life = sp && AQ_FISH_LIFE[sp[0]];
    if (!art || !life) return;
    const n = aqSceneShowCount(f);
    // Named fish swim first, so a tap shows their name
    const names = (Number(f.qty) || 1) === 1 && f.nick ? [f.nick] : (f.names || []);
    for (let i = 0; i < n; i++) {
      const r = _aqSeeded(`${tank.id}|${sp[0]}|${i}`);
      const glass = AQ_FISH_GLASS[sp[0]];
      if (glass && _aqSeeded(`${tank.id}|${sp[0]}|${i}|${AQ_HOST.todayKey()}`)() < 0.5) {
        // On the glass: a slow glide up/down/across with pauses, no flipping
        const w = life.w * scale * 0.55 * (0.9 + r() * 0.2), dur = 38 + r() * 24;
        out.push({ sp, art: `images/fish/${glass}.webp`, life, glass: true, name: names[i] || null, style:
          `left:${(6 + r() * 70).toFixed(1)}%;top:${(6 + r() * 40).toFixed(1)}%;width:${w.toFixed(1)}%;` +
          `--gx:${((r() < 0.5 ? -1 : 1) * (40 + r() * 120)).toFixed(0)}%;--gy:${((r() < 0.5 ? -1 : 1) * (20 + r() * 60)).toFixed(0)}%;` +
          `--dur:${dur.toFixed(1)}s;--delay:-${(r() * dur).toFixed(1)}s` });
        continue;
      }
      const w = life.w * scale * (0.9 + r() * 0.2);
      if (_aqCanPerch(sp) && perchSpots().length) {
        // About half of them sit on a root or a rock today; the rest pick about the sand as usual
        const day = _aqSeeded(`${tank.id}|${sp[0]}|${i}|perch|${AQ_HOST.todayKey()}`);
        if (day() < 0.5) {
          const spot = perchSpots()[Math.floor(day() * perchSpots().length)];
          const x = spot.x + (day() - 0.5) * spot.spread - w / 2, dur = 6 + day() * 6;
          out.push({ sp, art, life, name: names[i] || null, perch: spot.kind, style:
            `left:${Math.max(1, Math.min(97 - w, x)).toFixed(1)}%;${spot.kind === 'root' ? `top:${(spot.top + day() * spot.drop).toFixed(1)}%` : `bottom:${spot.bottom.toFixed(1)}%`};width:${w.toFixed(1)}%;` +
            `--tilt:${spot.kind === 'root' ? (day() < 0.5 ? -70 : 70) : (day() - 0.5) * 16}deg;--px:${((day() - 0.5) * 6).toFixed(1)}px;--py:${(spot.kind === 'root' ? 4 + day() * 4 : -1 - day() * 2).toFixed(1)}px;` +
            `--dur:${dur.toFixed(1)}s;--delay:-${(day() * dur).toFixed(1)}s;z-index:3` });
          continue;
        }
      }
      const range = life.crawl ? 4 + r() * 6 : life.still ? 2 + r() * 4 : life.zone === 'bottom' ? 8 + r() * 12 : 14 + r() * 24;
      const left = 3 + r() * Math.max(1, 94 - w - range);
      const pos = life.zone === 'bottom' ? `bottom:${(7 + r() * 6).toFixed(1)}%`
        : `top:${(life.zone === 'top' ? 6 + r() * 16 : 24 + r() * 28).toFixed(1)}%`;
      const dur = life.crawl ? 26 + r() * 14 : life.still ? 30 + r() * 20 : life.zone === 'bottom' ? 18 + r() * 10 : 11 + r() * 12;
      out.push({ sp, art, life, name: names[i] || null, style:
        `left:${left.toFixed(1)}%;${pos};width:${w.toFixed(1)}%;--dx:${(range / w * 100).toFixed(0)}%;` +
        `--dur:${dur.toFixed(1)}s;--delay:-${(r() * dur).toFixed(1)}s;--bob:${(life.zone === 'bottom' ? 0 : 3 + r() * 5).toFixed(1)}%;--bobdur:${(2.5 + r() * 2).toFixed(1)}s;z-index:${life.zone === 'bottom' ? 3 : 2}` });
    }
  });
  return out;
}

// ── Plants in the tank ──────────────────────────────────────────
// Each plant with a picture grows from the sand (its base tucked behind the front
// sand, so it suits any sand colour). Tall background plants go towards the sides,
// floating plants hang from the surface. Heights are % of the tank's height.
const AQ_PLANT_SIZE = { background: [58, 72], midground: [36, 46], foreground: [17, 23], attach: [24, 32], floating: [34, 40] };
const AQ_PLANT_SIZE_ART = { 'java-moss': [14, 18], 'christmas-moss': [14, 18], 'dwarf-baby-tears': [12, 15], 'marimo-moss-ball': [11, 14], 'duckweed': [24, 28], 'salvinia': [22, 26] };   // pictures wider than tall
const AQ_SCENE_MAX_PLANTS = 60, AQ_SCENE_PLANT_EACH = 15;   // one picture per plant you have, up to these
// Pictures drawn differently from where the guide says the plant lives (water sprite can float, but its picture is planted)
const AQ_PLANT_SCENE_WHERE = { 'water-sprite': 'midground' };

/** [{ name, art, where, style }] for the plants in a tank that have pictures. */
function aqScenePlants(tank) {
  const out = [];
  let side = 0;
  (tank.plants || []).forEach((p, n) => {
    const m = aqMatchPlant(p.name), art = m && aqPlantArt(m); if (!art) return;
    const slug = art.replace(/^.*\/|\.webp$/g, ''), where = AQ_PLANT_SCENE_WHERE[slug] || m[2].where || 'midground';
    const copies = Math.min(AQ_SCENE_PLANT_EACH, Math.max(1, Number(p.qty) || 1));
    for (let i = 0; i < copies; i++) {
      const r = _aqSeeded(`${tank.id}|plant|${m[0]}|${n}|${i}`);
      const [lo, hi] = AQ_PLANT_SIZE_ART[slug] || AQ_PLANT_SIZE[where] || AQ_PLANT_SIZE.midground;
      const h = lo + r() * (hi - lo);
      // centre of the plant, as % across the tank
      let x = where === 'background' ? (side++ % 2 ? 78 + r() * 16 : 6 + r() * 16)
        : where === 'midground' ? 18 + r() * 64
        : where === 'floating' ? 10 + r() * 58      // clear of the buttons in the top-right corner
        : 8 + r() * 84;
      const base = where === 'background' ? 10 : where === 'midground' ? 8.5 : 6.5;   // further back → higher up the sand
      let y = where === 'floating' ? 1.5 : base + r() * 1.5;
      // Moved or resized by hand (aqPlantDragStart): { x, y, s } per copy shown
      const mine = _aqPlantPos(p, i), scaled = h * (mine.s || 1);
      if (Number.isFinite(mine.x)) x = mine.x;
      if (Number.isFinite(mine.y)) y = mine.y;
      if (where !== 'floating') y = Math.max(y, aqSandFloor(x, scaled));
      out.push({ name: m[0], art, where, entry: n, copy: i, flip: mine.f, myZ: mine.z, style:
        `left:${x.toFixed(1)}%;${where === 'floating' ? 'top' : 'bottom'}:${y.toFixed(1)}%;height:${scaled.toFixed(1)}%;--h0:${h.toFixed(1)};--rot:${mine.r}deg;--sway:${(where === 'floating' ? 0.6 : 1 + r() * 1.5).toFixed(2)}deg;--swaydur:${(5 + r() * 4).toFixed(1)}s;--swaydelay:-${(r() * 8).toFixed(1)}s` });
    }
  });
  // Back to front, so nearer plants overlap the ones behind them
  const depth = { background: 0, floating: 1, midground: 2, attach: 3, foreground: 4 };
  return out.slice(0, AQ_SCENE_MAX_PLANTS).map(({ myZ, ...p }) => ({ ...p, kind: 'plants', z: Number.isFinite(myZ) ? myZ : depth[p.where] + p.entry * 0.001 + p.copy * 0.0001 })).sort((a, b) => a.z - b.z);
}

// ── Hardscape in the tank ───────────────────────────────────────
// Wood and rock sit on the sand: wood in front of the tall background plants,
// rocks a step further forward, in front of midground stems.
function aqSceneHardscape(tank) {
  const list = (tank.hardscape || []).slice(0, AQ_SCENE_MAX_HARDSCAPE);
  return list.map((p, n) => {
    const item = aqHardscapeItem(p.name), art = item && aqHardscapeArt(item[0]); if (!art) return null;
    const r = _aqSeeded(`${tank.id}|hardscape|${item[0]}|${n}`), wood = item[2] === 'wood';
    const [lo, hi] = item[3], h = lo + r() * (hi - lo);
    // Until moved by hand, pieces share out the width so they don't stack behind each other
    let x = 12 + (n + 0.5) / list.length * 76 + (r() - 0.5) * 8, y = (wood ? 7 : 5.5) + r() * 2;
    const mine = _aqPlantPos(p, 0);
    if (Number.isFinite(mine.x)) x = mine.x;
    // Placed by hand: anywhere, as long as some of it stays in the tank (see _aqPlantDragMove)
    y = Number.isFinite(mine.y) ? Math.max(mine.y, -h * mine.s * AQ_HS_KEEP) : Math.max(y, aqSandFloor(x, h * mine.s));
    const z = Number.isFinite(p.z) ? p.z : (wood ? 1.5 : 2.5) + n * 0.001;   // later pieces in front, until layered by hand
    return { name: aqHardscapeLabel(item), art, where: 'hardscape', kind: 'hardscape', entry: n, copy: 0, flip: !!p.flip, z,
      style: `left:${x.toFixed(1)}%;bottom:${y.toFixed(1)}%;height:${(h * mine.s).toFixed(1)}%;--h0:${h.toFixed(1)};--rot:${mine.r}deg` };
  }).filter(Boolean);
}

// ── Moving and resizing plants and hardscape ────────────────────
// From 🎨 Tank look → Arrange tank: drag a plant or piece of hardscape anywhere (rooted plants from the sand to
// about two-thirds up; floating ones near the surface), or drag its ⤡ corner to resize.
// Each plant entry keeps pos: [{ x: % across, y: % from the bottom (top for floating), s: size }]
// — one per copy shown.
// Hardscape keeps the same pos shape (always one copy).
let _aqArranging = null, _aqPlantDrag = null, _aqPlantSel = null;   // _aqPlantSel: 'kind:entry:copy' showing its resize corner
const AQ_PLANT_Y = { rooted: [0, 65], floating: [0, 35] }, AQ_PLANT_S = [0.1, 10];   // size range: from a tiny piece to far bigger than the tank
const AQ_HS_KEEP = 0.8;   // wood and rock can go down or out to the sides until only a fifth of the piece is still in view

function _aqPlantPos(p, i) {
  const o = (Array.isArray(p.pos) && p.pos[i]) || {};
  const oldX = Array.isArray(p.x) ? Number(p.x[i]) : NaN;   // the first version only saved x
  return { x: Number.isFinite(Number(o.x)) && o.x !== null ? Number(o.x) : oldX, y: o.y == null ? NaN : Number(o.y), s: Number(o.s) || 1, r: Number(o.r) || 0,
    z: o.z == null ? NaN : Number(o.z), f: !!o.f };
}

// Height of the front sand (% of the tank, from the bottom) across the tank: samples of the scene's sand curve
const _AQ_SAND_TOP = (() => {
  const segs = [[[0, 10], [15, 7], [28, 13], [42, 10]], [[42, 10], [56, 7], [66, 6], [80, 11]], [[80, 11], [94, 16], [95, 12], [100, 9]]];
  const pts = [];
  segs.forEach(([a, b, c, d]) => { for (let t = 0; t <= 1; t += 0.02) {
    const m = 1 - t, f = (i) => m * m * m * a[i] + 3 * m * m * t * b[i] + 3 * m * t * t * c[i] + t * t * t * d[i];
    pts.push([f(0), 20 - f(1)]); } });
  return pts.sort((p, q) => p[0] - q[0]);
})();
function aqSandTop(x) {
  const pts = _AQ_SAND_TOP; let i = pts.findIndex(p => p[0] >= x);
  if (i <= 0) return pts[Math.max(0, i)][1];
  const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
  return y0 + (y1 - y0) * ((x - x0) / Math.max(0.001, x1 - x0));
}
/** Lowest a rooted piece can sit at x: its base tucked into the sand, never buried. */
function aqSandFloor(x, h) {
  return Math.max(0, Math.round((aqSandTop(x) - Math.min(5, h * 0.3)) * 10) / 10);
}

function aqArrangePlants(on) {
  _aqArranging = on ? _aqOpenTankId : null;
  _aqPlantSel = null;
  aqRenderTank();
  if (on) document.querySelector('#aq-tank-body .aq-scene')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

/** Nothing picked: no outline, no corners or buttons. */
// ── Size slider for the picked piece (works however big or small it gets, even when its corners are out of view) ──
const _aqSizeCtlHtml = () => `<div class="aq-size-ctl" hidden><span>Size</span><input type="range" min="${Math.log10(AQ_PLANT_S[0])}" max="${Math.log10(AQ_PLANT_S[1])}" step="0.01" aria-label="Size of the picked piece" oninput="aqSizeSlide(this.value)" onchange="aqSizeCommit()"><b></b></div>`;
function _aqSelEl() { return document.querySelector('.aq-scene-arrange .aq-plant-sel'); }
const _aqH0 = el => parseFloat(el.style.getPropertyValue('--h0')) || parseFloat(el.style.height) || 30;
/** Show the size slider while a piece is picked (and match it to that piece), hide it otherwise. */
function _aqSizeSync() {
  const el = _aqSelEl();
  document.querySelectorAll('.aq-size-ctl').forEach(c => {
    c.hidden = !el;
    const hint = c.previousElementSibling; if (hint && hint.matches('.aq-scape-hint, .aq-arrange-tip')) hint.hidden = !!el;
    if (!el) return;
    const sc = (parseFloat(el.style.height) || _aqH0(el)) / _aqH0(el);
    const v = Math.log10(sc).toFixed(2);
    c.querySelector('input').value = v;
    c.querySelector('b').textContent = Math.round(Math.pow(10, Number(v)) * 100) + '%';
  });
}
function aqSizeSlide(v) {
  const el = _aqSelEl(); if (!el) return;
  el.style.height = (_aqH0(el) * Math.pow(10, Number(v))).toFixed(1) + '%';
  _aqMarkTiny(el); _aqSizeSync();
}
function aqSizeCommit() {
  const el = _aqSelEl(); if (!el) return;
  const kind = ['hardscape', 'equipment'].includes(el.dataset.kind) ? el.dataset.kind : 'plants';
  aqSetCopy(kind, Number(el.dataset.entry), Number(el.dataset.copy), { s: Math.round(parseFloat(el.style.height) / _aqH0(el) * 100) / 100 });
}

function aqPlantDeselect() {
  _aqPlantSel = null;
  document.querySelectorAll('.aq-scene-arrange .aq-plant-sel').forEach(x => x.classList.remove('aq-plant-sel'));
  _aqSizeSync();
}
/** Tap on the open water in arrange mode (not on a piece): nothing picked. */
function aqSceneArrangeTap(e) { if (!e.target.closest('.aq-plant')) aqPlantDeselect(); }

// Each picture's see-through parts, so a tap on the clear area round a piece goes to whatever is behind it
const _aqAlphaCache = new Map();
function _aqAlphaMap(img) {
  const key = img.currentSrc || img.src;
  if (_aqAlphaCache.has(key)) return _aqAlphaCache.get(key);
  let out = null;
  try {
    const k = Math.min(1, 256 / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * k)), h = Math.max(1, Math.round(img.naturalHeight * k));
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0, w, h);
    out = { w, h, data: ctx.getImageData(0, 0, w, h).data };
  } catch (err) { out = null; }
  _aqAlphaCache.set(key, out);
  return out;
}
/** Is there something solid (allowing a finger's width) under this point of a piece? */
function _aqSolidAt(el, x, y) {
  const img = el.querySelector('img');
  if (!img || !img.complete || !img.naturalWidth) return true;
  const a = _aqAlphaMap(img); if (!a) return true;
  const r = img.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  const w = img.offsetWidth, h = img.offsetHeight; if (!w || !h) return true;
  const rot = -(parseFloat(el.style.getPropertyValue('--rot')) || 0) * Math.PI / 180, cos = Math.cos(rot), sin = Math.sin(rot);
  const flip = el.classList.contains('aq-hs-flip');
  for (let oy = -8; oy <= 8; oy += 4) for (let ox = -8; ox <= 8; ox += 4) {
    let dx = x + ox - cx, dy = y + oy - cy;
    [dx, dy] = [dx * cos - dy * sin, dx * sin + dy * cos];
    if (flip) dx = -dx;
    const u = Math.floor((dx / w + 0.5) * a.w), v = Math.floor((dy / h + 0.5) * a.h);
    if (u < 0 || v < 0 || u >= a.w || v >= a.h) continue;
    if (a.data[(v * a.w + u) * 4 + 3] > 40) return true;
  }
  return false;
}

/** A small piece gets its handles pushed further out, so resize and rotate don't overlap. */
function _aqMarkTiny(el) { if (el) el.classList.toggle('aq-plant-tiny', Math.min(el.offsetWidth, el.offsetHeight) < 64); }

function aqPlantDragStart(e, el, lookedThrough) {
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  if (e.target.closest('.aq-hs-btn')) return;   // ✕ / ⇋ on a piece of hardscape
  // A tap on the see-through part of a picture: the piece behind it, or nothing at all
  if (!lookedThrough && e.target.tagName === 'IMG' && !_aqSolidAt(el, e.clientX, e.clientY)) {
    e.preventDefault(); e.stopPropagation();
    const behind = [...new Set(document.elementsFromPoint(e.clientX, e.clientY).map(x => x.closest && x.closest('.aq-scene-arrange .aq-plant')))]
      .filter(x => x && x !== el).find(x => _aqSolidAt(x, e.clientX, e.clientY));
    if (behind) aqPlantDragStart(e, behind, true); else aqPlantDeselect();
    return;
  }
  e.preventDefault(); e.stopPropagation();
  const scene = el.closest('.aq-scene'), sr = scene.getBoundingClientRect(), floating = el.dataset.where === 'floating';
  _aqPlantDrag = {
    el, sr, floating, resize: !!e.target.closest('.aq-plant-resize'), rotate: !!e.target.closest('.aq-hs-rotate'), moved: false,
    rot: parseFloat(el.style.getPropertyValue('--rot')) || 0,
    startX: e.clientX, startY: e.clientY,
    left: parseFloat(el.style.left) || 50, y: parseFloat(floating ? el.style.top : el.style.bottom) || 0,
    h: parseFloat(el.style.height) || 30,
    pivot: el.dataset.kind === 'plants'
      ? [sr.left + scene.clientLeft + el.offsetLeft, sr.top + scene.clientTop + el.offsetTop + (floating ? 0 : el.offsetHeight)]
      : (b => [b.left + b.width / 2, b.top + b.height / 2])(el.getBoundingClientRect()), h0: parseFloat(el.style.getPropertyValue('--h0')) || parseFloat(el.style.height) || 30,
  };
  el.classList.add('aq-plant-lifted');
  _aqPlantSel = el.dataset.kind + ':' + el.dataset.entry + ':' + el.dataset.copy;
  scene.querySelectorAll('.aq-plant-sel').forEach(x => x !== el && x.classList.remove('aq-plant-sel'));
  el.classList.add('aq-plant-sel'); _aqMarkTiny(el); _aqSizeSync();
  document.addEventListener('pointermove', _aqPlantDragMove, { passive: false });
  document.addEventListener('pointerup', _aqPlantDragEnd);
  document.addEventListener('pointercancel', _aqPlantDragEnd);
}

function _aqPlantDragMove(e) {
  const d = _aqPlantDrag; if (!d) return;
  e.preventDefault();
  const dx = e.clientX - d.startX, dy = e.clientY - d.startY;
  if (Math.hypot(dx, dy) > 3) d.moved = true;
  const clamp = (v, [lo, hi]) => Math.max(lo, Math.min(hi, v));
  if (d.rotate) {
    // Turn round the piece's centre (a plant's base), following the finger; snaps level near 0°
    const [cx, cy] = d.pivot;
    const deg = a => Math.atan2(a[1] - cy, a[0] - cx) * 180 / Math.PI;
    let r = d.rot + deg([e.clientX, e.clientY]) - deg([d.startX, d.startY]);
    r = ((r + 540) % 360) - 180;
    if (Math.abs(r) < 4) r = 0;
    d.el.style.setProperty('--rot', Math.round(r) + 'deg');
    return;
  }
  if (d.resize) {
    // Rooted plants grow up from their base, floating ones down from the surface: pull the corner away to grow
    const grow = (dx + (d.floating ? dy : -dy)) / 2 / d.sr.height * 100;
    // Grows by a proportion rather than a fixed step, so tiny pieces resize gently and big ones quickly
    const h = clamp(d.h * Math.exp(grow * 0.025), [d.h0 * AQ_PLANT_S[0], d.h0 * AQ_PLANT_S[1]]);
    d.el.style.height = h.toFixed(1) + '%'; _aqMarkTiny(d.el); _aqSizeSync();
    return;
  }
  const hs = d.el.dataset.kind === 'hardscape';
  const halfW = d.el.offsetWidth / d.sr.width * 50;
  const xr = hs ? [halfW * (1 - 2 * AQ_HS_KEEP), 100 - halfW * (1 - 2 * AQ_HS_KEEP)] : [3, 97];
  const left = clamp(d.left + dx / d.sr.width * 100, xr), range = d.floating ? AQ_PLANT_Y.floating : d.el.dataset.where === 'gear' ? [0, 80] : AQ_PLANT_Y.rooted;
  d.el.style.left = left.toFixed(1) + '%';
  const h = parseFloat(d.el.style.height) || d.h;
  const y = clamp(d.y + (d.floating ? dy : -dy) / d.sr.height * 100, d.floating ? range : hs ? [-h * AQ_HS_KEEP, range[1]] : [aqSandFloor(left, d.h), range[1]]);
  d.el.style[d.floating ? 'top' : 'bottom'] = y.toFixed(1) + '%';
}

function _aqPlantDragEnd() {
  const d = _aqPlantDrag; _aqPlantDrag = null;
  document.removeEventListener('pointermove', _aqPlantDragMove);
  document.removeEventListener('pointerup', _aqPlantDragEnd);
  document.removeEventListener('pointercancel', _aqPlantDragEnd);
  if (!d) return;
  d.el.classList.remove('aq-plant-lifted');
  if (!d.moved) return;
  const tank = aqTankById(_aqOpenTankId); if (!tank) return;
  const kind = ['hardscape', 'equipment'].includes(d.el.dataset.kind) ? d.el.dataset.kind : 'plants';
  const n = Number(d.el.dataset.entry), copy = Number(d.el.dataset.copy), r1 = v => Math.round(v * 10) / 10;
  const now = {
    x: r1(parseFloat(d.el.style.left)),
    y: r1(parseFloat(d.floating ? d.el.style.top : d.el.style.bottom)),
    s: Math.round(parseFloat(d.el.style.height) / d.h0 * 100) / 100,
  };
  const rot = parseFloat(d.el.style.getPropertyValue('--rot')) || 0;
  const list = (tank[kind] || []).map((p, i) => {
    if (i !== n) return p;
    const count = Math.max(copy + 1, Array.isArray(p.pos) ? p.pos.length : 0, Array.isArray(p.x) ? p.x.length : 0);
    const pos = Array.from({ length: count }, (_, j) => _aqCopyPos(p, j, j === copy ? { ...now, r: rot } : null));
    const { x, ...rest } = p;
    return { ...rest, pos };
  });
  aqUpdateTank(tank.id, { [kind]: list }).catch(() => AQ_HOST.toast('⚠️ Could not save'));
}

/** One copy's saved spot (x, y, s, r, z, f), with patch merged in; the old x-only format is carried over. */
function _aqCopyPos(p, j, patch) {
  const o = _aqPlantPos(p, j), keep = {};
  if (Number.isFinite(o.x)) keep.x = o.x;
  if (Number.isFinite(o.y)) keep.y = o.y;
  if (o.s !== 1) keep.s = o.s;
  if (o.r) keep.r = o.r;
  if (Number.isFinite(o.z)) keep.z = o.z;
  if (o.f) keep.f = true;
  const out = { ...keep, ...(patch || {}) };
  Object.keys(out).forEach(k => { if (out[k] === null || (k === 'r' && !out[k]) || (k === 'f' && !out[k])) delete out[k]; });
  return out;
}
/** Change one copy of a plant (or a piece) in place: plants[n].pos[copy] gets patch. */
function aqSetCopy(kind, n, copy, patch) {
  const tank = aqTankById(_aqOpenTankId); if (!tank) return Promise.resolve();
  const list = (tank[kind] || []).map((p, i) => {
    if (i !== n) return p;
    const count = Math.max(copy + 1, Array.isArray(p.pos) ? p.pos.length : 0, Array.isArray(p.x) ? p.x.length : 0);
    const { x, ...rest } = p;
    return { ...rest, pos: Array.from({ length: count }, (_, j) => _aqCopyPos(p, j, j === copy ? patch : null)) };
  });
  return aqUpdateTank(tank.id, { [kind]: list }).catch(() => AQ_HOST.toast('⚠️ Could not save'));
}

function aqStopArranging() { _aqArranging = null; }

/** Back to the app's own layout (pieces of hardscape stay in the tank). */
function aqPlantsReset() {
  const tank = aqTankById(_aqOpenTankId); if (!tank) return;
  const prev = { plants: tank.plants || [], hardscape: tank.hardscape || [] };
  const strip = list => list.map(p => { const { x, pos, ...rest } = p; return rest; });
  aqUpdateTank(tank.id, { plants: strip(prev.plants), hardscape: strip(prev.hardscape) })
    .then(() => AQ_HOST.toast('Everything back in its place', { label: 'Undo', onClick: () => aqUpdateTank(tank.id, prev) }));
}

/** The scene (top of a tank's Overview; { compact: true } for the dashboard card). */
function aqSceneHtml(tank, opts) {
  // tv: Fish TV (full screen, no buttons) — otherwise like the full tank
  const tv = !!(opts && opts.tv), compact = !!(opts && opts.compact) || tv, scape = !!(opts && opts.scape);   // scape: inside 🪴 Aquascape
  const look = tank.look || {};
  const fish = aqSceneFish(tank);
  // plants and hardscape, back to front
  const plants = [...aqScenePlants(tank), ...aqSceneHardscape(tank), ...(typeof aqSceneGear === 'function' ? aqSceneGear(tank) : [])].sort((a, b) => a.z - b.z);
  const arranging = scape || (!compact && _aqArranging === tank.id && plants.length > 0);
  const murky = aqWaterHealth(tank).state === 'bad';
  const hidden = (tank.fish || []).filter(f => { const sp = aqMatchSpecies(f.name); return !(sp && aqSpeciesArt(sp)); }).length;
  const tap = f => compact ? '' : ` onclick="aqSceneTap(this, ${AQ_SPECIES.indexOf(f.sp)})" role="button"`;
  const swimmers = fish.map(f => f.glass ? `
      <div class="aq-swimmer aq-glass" style="${f.style}"${tap(f)} data-name="${aqEsc(f.name || '')}" aria-label="${aqEsc(f.name ? f.name + ', ' + f.sp[0] : f.sp[0])} on the glass">
        <img class="aq-glass-img" src="${f.art}" alt="" draggable="false"></div>` : `
      <div class="aq-swimmer${f.life.zone === 'bottom' ? ' aq-swimmer-bottom' : ''}${f.perch ? ' aq-perch' : ''}" style="${f.style}"${tap(f)}
           data-name="${aqEsc(f.name || '')}" aria-label="${aqEsc(f.name ? f.name + ', ' + f.sp[0] : f.sp[0])}${f.perch === 'root' ? ' on the roots' : f.perch === 'rock' ? ' on a rock' : ''}">
        <div class="aq-swimmer-bob"><img class="aq-swimmer-img" src="${f.art}" alt="" draggable="false"></div>
      </div>`).join('');
  return `
    <div class="aq-scene${murky ? ' aq-scene-murky' : ''}${compact && !tv ? ' aq-scene-compact' : ''}${tv ? ' aq-scene-tv' : ''}${arranging ? ' aq-scene-arrange' : ''}" data-key="${aqEsc(_aqSeeded(String(arranging) + fish.map(f => f.style + (f.name || '') + f.art).join('|') + plants.map(p => p.style + p.art + (p.flip ? 'f' : '')).join('|') + murky + _aqSceneAspect(tank) + JSON.stringify(tank.look || {}))().toString(36))}" style="${_aqLookVars(tank)}${tv ? `aspect-ratio:${_aqSceneAspect(tank).toFixed(2)};--tvar:${_aqSceneAspect(tank).toFixed(2)}` : compact ? `--ar:${_aqSceneAspect(tank).toFixed(2)}` : `aspect-ratio:${_aqSceneAspect(tank).toFixed(2)}`}" aria-label="${aqEsc(tank.name || 'Tank')} with its fish"${arranging ? ' onpointerdown="aqSceneArrangeTap(event)"' : ''}>
      ${look.poster && look.poster !== 'none' ? `<div class="aq-scene-poster">${aqPosterSvg(look.poster)}</div>` : ''}
      <div class="aq-scene-rays"></div>
      ${compact || scape || (!fish.length && !plants.length) ? '' : '<button class="aq-scene-edit aq-scene-tvbtn" onclick="event.stopPropagation(); aqFishTv(true)" title="Fish TV: watch your tank full screen" aria-label="Fish TV: watch your tank full screen"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="6" width="18" height="13" rx="2"/><path d="M8 2l4 4 4-4"/></svg></button>'}
      ${compact || scape || (!fish.length && !plants.length) ? '' : '<button class="aq-scene-edit aq-scene-share" onclick="event.stopPropagation(); aqShareTank()" title="Share a picture of your tank" aria-label="Share a picture of your tank"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V3M7 8l5-5 5 5"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/></svg></button>'}
      <div class="aq-scene-bubbles"><i></i><i></i><i></i><i></i><i></i></div>
      <svg class="aq-scene-sand aq-scene-sand-back" viewBox="0 0 100 20" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 6 C 12 2, 22 9, 35 5 S 58 1, 70 6 S 90 9, 100 4 L100 20 L0 20 Z" class="aq-sand-back"/>
      </svg>
      ${plants.map(p => `<div class="aq-plant aq-plant-${p.where}${p.kind === 'equipment' ? ' aq-plant-gear' : ''}${p.flip ? ' aq-hs-flip' : ''}${arranging && _aqPlantSel === `${p.kind}:${p.entry}:${p.copy}` ? ' aq-plant-sel' : ''}" style="${p.style}" aria-label="${aqEsc(p.name)}"${arranging ? ` data-kind="${p.kind}" data-entry="${p.entry}" data-copy="${p.copy}" data-where="${p.where}" data-z="${p.z}" onpointerdown="aqPlantDragStart(event, this)"` : ''}><img src="${p.art}" alt="" draggable="false">${arranging ? `<span class="aq-plant-resize" aria-label="Resize">${p.where === 'floating' ? '⤡' : '⤢'}</span>` : ''}${arranging && p.kind !== 'equipment' ? `<span class="aq-hs-rotate" aria-label="Rotate">↻</span><span class="aq-hs-tools${parseFloat(p.style.slice(5)) < 22 ? ' aq-hs-tools-l' : parseFloat(p.style.slice(5)) > 78 ? ' aq-hs-tools-r' : ''}"><button class="aq-hs-btn" onclick="aqLayerHardscape(${p.entry}, 1, '${p.kind}', ${p.copy})" aria-label="Bring ${aqEsc(p.name)} to the front">⬆ Front</button><button class="aq-hs-btn" onclick="aqLayerHardscape(${p.entry}, -1, '${p.kind}', ${p.copy})" aria-label="Send ${aqEsc(p.name)} back">⬇ Back</button><button class="aq-hs-btn aq-hs-flipbtn" onclick="aqFlipHardscape(${p.entry}, '${p.kind}', ${p.copy})" aria-label="Flip ${aqEsc(p.name)}">⇋ Flip</button>${p.kind === 'hardscape' ? `<button class="aq-hs-btn aq-hs-remove" onclick="aqRemoveHardscape(${p.entry})" aria-label="Remove ${aqEsc(p.name)}">Remove</button>` : `<button class="aq-hs-btn aq-hs-remove" onclick="aqRemovePlantCopy(${p.entry}, ${p.copy})" aria-label="Remove this ${aqEsc(p.name)}">Remove</button>`}</span>` : ''}${arranging && p.kind === 'equipment' ? `<span class="aq-hs-tools${parseFloat(p.style.slice(5)) < 22 ? ' aq-hs-tools-l' : parseFloat(p.style.slice(5)) > 78 ? ' aq-hs-tools-r' : ''}"><button class="aq-hs-btn aq-hs-remove" onclick="aqGearSet(${p.entry}, { show: false })" aria-label="Hide ${aqEsc(p.name)}">Hide</button></span>` : ''}</div>`).join('')}
      ${swimmers}
      <svg class="aq-scene-sand" viewBox="0 0 100 20" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 10 C 15 7, 28 13, 42 10 S 66 6, 80 11 S 95 12, 100 9 L100 20 L0 20 Z" class="aq-sand-front"/>
      </svg>
      ${typeof aqGrainHtml === 'function' ? aqGrainHtml(tank) : ''}
      ${_aqDirtHtml(tank)}
      ${!fish.length && !tv && !scape ? `<div class="aq-scene-empty">${compact ? '' : (tank.fish || []).length ? 'Your fish don\'t have pictures yet — more are on the way 🎨'
        : `<div>Add fish and they'll swim in here<button class="aq-scene-add" onclick="event.stopPropagation(); aqOpenGuide('fish')" aria-label="Add fish">＋</button></div>`}</div>` : ''}
      ${murky ? '<div class="aq-scene-murk"></div>' : ''}
    </div>
    ${arranging && !scape ? `<div class="aq-arrange-bar"><span class="aq-arrange-tip">Drag to move · tap one, then pull a corner to resize or turn it</span>${_aqSizeCtlHtml()}<button onclick="aqPlantsReset()">Reset</button><button class="aq-arrange-done" onclick="aqArrangePlants(false)">Done</button></div>` : ''}
    ${!compact && !scape && fish.length && hidden ? `<div class="aq-scene-note">${hidden === 1 ? '1 species without a picture yet isn\'t' : `${hidden} species without pictures yet aren't`} shown</div>` : ''}
    ${!compact && !scape && !arranging ? `<button class="aq-scape-open" onclick="aqOpenAquascape()">${aqHasAquascape(tank) ? 'Edit Aquascape' : 'Design Aquascape'}</button>` : ''}`;
}

/** Tap a swimmer: a bubble with its name (or its species if it has no name). */
function aqSceneTap(el, spIdx) {
  // A named fish shows its name; any other fish shows its species
  const name = el.dataset.name || (AQ_SPECIES[spIdx] || [])[0];
  if (!name) return;
  const scene = el.closest('.aq-scene');
  const old = scene.querySelector('.aq-name-bubble'); if (old) old.remove();
  const r = el.getBoundingClientRect(), s = scene.getBoundingClientRect();
  const b = document.createElement('div');
  b.className = 'aq-name-bubble'; b.textContent = name;
  b.style.left = `${((r.left + r.width / 2 - s.left) / s.width * 100).toFixed(1)}%`;
  b.style.top = `${((r.top - s.top) / s.height * 100).toFixed(1)}%`;
  scene.appendChild(b);
  setTimeout(() => b.remove(), 1800);
}

window.aqSceneHtml = aqSceneHtml;
window.aqLookCardHtml = aqLookCardHtml;
window.aqSetLook = aqSetLook;
window.aqSetLookColour = aqSetLookColour;
window.aqOpenLookSheet = aqOpenLookSheet;
window.aqRenderLookSheet = aqRenderLookSheet;
aqOnUpdate(() => aqRenderLookSheet());
window.aqSceneAspect = _aqSceneAspect;
window.aqSceneTap = aqSceneTap;
window.aqSceneFish = aqSceneFish;
window.aqScenePlants = aqScenePlants;
Object.assign(window, { aqPosterSvg, aqSceneDirt, aqKeepScene, aqSyncSceneDirt, AQ_SCENE_POSTERS });
window.aqSceneHardscape = aqSceneHardscape;
Object.assign(window, { aqPlantDeselect, aqSceneArrangeTap, aqSandTop, aqSandFloor, aqSetCopy, aqStopArranging, aqArrangePlants, aqPlantDragStart, aqPlantsReset });
