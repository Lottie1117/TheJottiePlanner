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
};
const AQ_SCENE_MAX_EACH = 3;

// Species that sometimes cling to the glass, with their "seen through the glass" picture.
// Which ones are on the glass changes day to day.
const AQ_FISH_GLASS = { 'Bristlenose pleco': 'bristlenose-pleco-glass' };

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
  { id: 'sand',   label: 'Golden sand',  light: ['#E6C48A', '#F1D9A8'], dark: ['#9C7F55', '#B8986A'] },
  { id: 'white',  label: 'White sand',   light: ['#DDD9CE', '#F6F4EE'], dark: ['#8E8B82', '#A9A69C'] },
  { id: 'black',  label: 'Black gravel', light: ['#2E2E33', '#4A4A52'], dark: ['#222226', '#3A3A40'] },
  { id: 'brown',  label: 'Brown gravel', light: ['#8C6A4A', '#A9825C'], dark: ['#6B5038', '#806247'] },
  { id: 'soil',   label: 'Aqua soil',    light: ['#3B2A20', '#5A4030'], dark: ['#2C1F18', '#443024'] },
  { id: 'pink',   label: 'Pink sand',    light: ['#E9B8B5', '#F5D3CF'], dark: ['#9C7270', '#B08886'] },
];

/** CSS variables for a tank's chosen water and substrate. */
function _aqLookVars(tank) {
  const look = (tank && tank.look) || {};
  const w = AQ_SCENE_WATERS.find(x => x.id === look.water) || AQ_SCENE_WATERS[0];
  const s = AQ_SCENE_SANDS.find(x => x.id === look.sand) || AQ_SCENE_SANDS[0];
  return `--w1:${w.light[0]};--w2:${w.light[1]};--w3:${w.light[2]};--w1d:${w.dark[0]};--w2d:${w.dark[1]};--w3d:${w.dark[2]};` +
         `--s1:${s.light[0]};--s2:${s.light[1]};--s1d:${s.dark[0]};--s2d:${s.dark[1]};`;
}

/** Details tab: pick the water colour and substrate, with a little live preview. */
function aqLookCardHtml(tank) {
  const look = tank.look || {};
  const sw = (list, key, cur, grad) => list.map(o => `
      <button class="aq-swatch${(cur || list[0].id) === o.id ? ' active' : ''}" onclick="aqSetLook('${tank.id}','${key}','${o.id}')" aria-label="${o.label}" title="${o.label}">
        <span style="background:${grad(o)}"></span><em>${o.label}</em></button>`).join('');
  return `
    <div class="add-card">
      <div class="add-card-title">🎨 Tank look</div>
      <div class="aq-look-preview">${aqSceneHtml(tank, { compact: true })}</div>
      <div class="aq-form-label">Water</div>
      <div class="aq-swatches">${sw(AQ_SCENE_WATERS, 'water', look.water, o => `linear-gradient(180deg, ${o.light.join(', ')})`)}</div>
      <div class="aq-form-label">Substrate</div>
      <div class="aq-swatches">${sw(AQ_SCENE_SANDS, 'sand', look.sand, o => `linear-gradient(180deg, ${o.light[1]} 0 45%, ${o.light[0]} 45%)`)}</div>
    </div>`;
}

function aqSetLook(tankId, key, id) {
  aqUpdateTank(tankId, { [`look.${key}`]: id });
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

/** The swimmers for a tank: [{ sp, art, life, style }] */
function aqSceneFish(tank) {
  const out = [];
  const scale = Math.sqrt(1.8 / _aqSceneAspect(tank));   // narrower tanks → each fish takes more of the width
  (tank.fish || []).forEach(f => {
    const sp = aqMatchSpecies(f.name), art = sp && aqSpeciesArt(sp), life = sp && AQ_FISH_LIFE[sp[0]];
    if (!art || !life) return;
    const n = Math.min(AQ_SCENE_MAX_EACH, Math.max(1, Number(f.qty) || 1));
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

/** The scene (top of a tank's Overview; { compact: true } for the dashboard card). */
function aqSceneHtml(tank, opts) {
  const compact = !!(opts && opts.compact);
  const fish = aqSceneFish(tank);
  const murky = aqWaterHealth(tank).state === 'bad';
  const hidden = (tank.fish || []).filter(f => { const sp = aqMatchSpecies(f.name); return !(sp && aqSpeciesArt(sp)); }).length;
  const tap = f => compact ? '' : ` onclick="aqSceneTap(this, ${AQ_SPECIES.indexOf(f.sp)})" role="button"`;
  const swimmers = fish.map(f => f.glass ? `
      <div class="aq-swimmer aq-glass" style="${f.style}"${tap(f)} data-name="${aqEsc(f.name || '')}" aria-label="${aqEsc(f.name ? f.name + ', ' + f.sp[0] : f.sp[0])} on the glass">
        <img class="aq-glass-img" src="${f.art}" alt="" draggable="false"></div>` : `
      <div class="aq-swimmer${f.life.zone === 'bottom' ? ' aq-swimmer-bottom' : ''}" style="${f.style}"${tap(f)}
           data-name="${aqEsc(f.name || '')}" aria-label="${aqEsc(f.name ? f.name + ', ' + f.sp[0] : f.sp[0])}">
        <div class="aq-swimmer-bob"><img class="aq-swimmer-img" src="${f.art}" alt="" draggable="false"></div>
      </div>`).join('');
  return `
    <div class="aq-scene${murky ? ' aq-scene-murky' : ''}${compact ? ' aq-scene-compact' : ''}" data-key="${aqEsc(_aqSeeded(fish.map(f => f.style + (f.name || '')).join('|') + murky + _aqSceneAspect(tank) + JSON.stringify(tank.look || {}))().toString(36))}" style="${_aqLookVars(tank)}${compact ? `--ar:${_aqSceneAspect(tank).toFixed(2)}` : `aspect-ratio:${_aqSceneAspect(tank).toFixed(2)}`}" aria-label="${aqEsc(tank.name || 'Tank')} with its fish">
      <div class="aq-scene-rays"></div>
      <div class="aq-scene-bubbles"><i></i><i></i><i></i><i></i><i></i></div>
      ${swimmers}
      <svg class="aq-scene-sand" viewBox="0 0 100 20" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 6 C 12 2, 22 9, 35 5 S 58 1, 70 6 S 90 9, 100 4 L100 20 L0 20 Z" class="aq-sand-back"/>
        <path d="M0 10 C 15 7, 28 13, 42 10 S 66 6, 80 11 S 95 12, 100 9 L100 20 L0 20 Z" class="aq-sand-front"/>
      </svg>
      ${!fish.length ? `<div class="aq-scene-empty">${compact ? '' : (tank.fish || []).length ? 'Your fish don\'t have pictures yet — more are on the way 🎨' : 'Add fish and they\'ll swim in here 🐟'}</div>` : ''}
      ${murky ? '<div class="aq-scene-murk"></div>' : ''}
    </div>
    ${!compact && fish.length && hidden ? `<div class="aq-scene-note">${hidden === 1 ? '1 species without a picture yet isn\'t' : `${hidden} species without pictures yet aren't`} shown</div>` : ''}`;
}

/** Tap a swimmer: a named fish shows its name in a bubble; any other fish opens its guide card. */
function aqSceneTap(el, spIdx) {
  const name = el.dataset.name;
  if (!name) { aqShowSpecies(spIdx, { fromTank: true }); return; }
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
window.aqSceneAspect = _aqSceneAspect;
window.aqSceneTap = aqSceneTap;
window.aqSceneFish = aqSceneFish;
