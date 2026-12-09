/**
 * Aquarium — Hardscape
 * ─────────────────────
 * Natural wood and rock for the living tank, picked in 🎨 Tank look and placed with
 * Arrange tank (the same drag and resize as plants).
 *
 * Catalogue entry: [slug, name, kind 'wood' | 'rock', [min, max] height as % of the tank, shape]
 * Shapes: 'mopani-wood' is the classic piece, 'mopani-wood--arch' etc. are more shapes of the same kind.
 * Saved on the tank as hardscape: [{ name: slug, pos: [{ x, y, s, r }], flip, z }] — one entry per piece
 * (z: its layer, set with ⬆ Front / ⬇ Back; plants sit at 0 background … 4 foreground).
 * Pictures live at images/hardscape/<slug>.webp; only pieces with a picture are offered.
 */

const AQ_HARDSCAPE = [
  // Wood
  ['spider-wood',                 'Spider wood',         'wood', [44, 54], 'Tangle'],
  ['spider-wood--branch',         'Spider wood',         'wood', [36, 46], 'One branch'],
  ['spider-wood--low',            'Spider wood',         'wood', [18, 24], 'Low spread'],
  ['spider-wood--twigs',          'Spider wood',         'wood', [12, 16], 'Twigs'],
  ['manzanita',                   'Manzanita',           'wood', [46, 56], 'Tree'],
  ['manzanita--arch',             'Manzanita',           'wood', [24, 32], 'Arch'],
  ['manzanita--branch',           'Manzanita',           'wood', [36, 46], 'One branch'],
  ['manzanita--stump',            'Manzanita',           'wood', [14, 18], 'Stump'],
  ['redmoor-root',                'Redmoor root',        'wood', [38, 46], 'Wild root'],
  ['redmoor-root--branch',        'Redmoor root',        'wood', [34, 44], 'Long arm'],
  ['redmoor-root--low',           'Redmoor root',        'wood', [16, 22], 'Low root'],
  ['mopani-wood',                 'Mopani wood',         'wood', [24, 30], 'Chunk'],
  ['mopani-wood--arch',           'Mopani wood',         'wood', [24, 30], 'Arch'],
  ['mopani-wood--tall',           'Mopani wood',         'wood', [34, 42], 'Upright'],
  ['mopani-wood--small',          'Mopani wood',         'wood', [12, 16], 'Small'],
  ['malaysian-driftwood',         'Malaysian driftwood', 'wood', [26, 32], 'Log'],
  ['malaysian-driftwood--tall',   'Malaysian driftwood', 'wood', [36, 44], 'Upright'],
  ['malaysian-driftwood--branch', 'Malaysian driftwood', 'wood', [16, 22], 'Long branch'],
  ['cholla-wood',                 'Cholla wood',         'wood', [11, 14], 'Log'],
  ['cholla-wood--short',          'Cholla wood',         'wood', [9, 11],  'Stubby'],
  ['cholla-wood--upright',        'Cholla wood',         'wood', [18, 24], 'Upright'],
  // Rock
  ['seiryu-stone',                'Seiryu stone',        'rock', [24, 30], 'Peak'],
  ['seiryu-stone--tall',          'Seiryu stone',        'rock', [34, 42], 'Tall peak'],
  ['seiryu-stone--slab',          'Seiryu stone',        'rock', [12, 16], 'Low slab'],
  ['seiryu-stone--small',         'Seiryu stone',        'rock', [7, 9],   'Chips'],
  ['dragon-stone',                'Dragon stone',        'rock', [22, 28], 'Chunk'],
  ['dragon-stone--tall',          'Dragon stone',        'rock', [32, 40], 'Tall'],
  ['dragon-stone--small',         'Dragon stone',        'rock', [10, 13], 'Small'],
  ['pagoda-stone',                'Pagoda stone',        'rock', [20, 26], 'Tower'],
  ['pagoda-stone--low',           'Pagoda stone',        'rock', [10, 13], 'Low ledge'],
  ['lava-rock',                   'Lava rock',           'rock', [14, 18], 'Lump'],
  ['lava-rock--small',            'Lava rock',           'rock', [8, 10],  'Small'],
  ['slate',                       'Slate',               'rock', [13, 17], 'Stack'],
  ['slate--upright',              'Slate',               'rock', [22, 28], 'Standing'],
  ['river-pebbles',               'River pebbles',       'rock', [8, 10],  'Group'],
  ['river-pebbles--single',       'River pebbles',       'rock', [5, 6],   'One pebble'],
  ['lava-pebbles',                'Lava pebbles',        'rock', [9, 11],  'Group'],
  ['lava-pebbles--single',        'Lava pebbles',        'rock', [5, 6],   'One pebble'],
  ['speckled-pebbles',            'Speckled pebbles',    'rock', [8, 10],  'Group'],
  ['speckled-pebbles--single',    'Speckled pebbles',    'rock', [5, 6],   'One pebble'],
];
const AQ_HARDSCAPE_ART = new Set(AQ_HARDSCAPE.map(h => h[0]));   // every piece has a picture (add a slug here only once its picture exists)
const AQ_SCENE_MAX_HARDSCAPE = 16;

const aqHardscapeItem = slug => AQ_HARDSCAPE.find(h => h[0] === slug) || null;
const aqHardscapeArt = slug => AQ_HARDSCAPE_ART.has(slug) ? `images/hardscape/${slug}.webp` : null;
/** The kind a piece belongs to: 'mopani-wood--arch' → 'mopani-wood'. */
const aqHardscapeType = slug => String(slug).split('--')[0];
/** The shapes of one kind that have a picture, the classic shape first. */
const aqHardscapeShapes = type => AQ_HARDSCAPE.filter(h => aqHardscapeType(h[0]) === type && AQ_HARDSCAPE_ART.has(h[0]));
/** 'Mopani wood · Arch' (just the name when it's the kind's only shape). */
const aqHardscapeLabel = item => item ? (aqHardscapeShapes(aqHardscapeType(item[0])).length > 1 ? `${item[1]} · ${item[4]}` : item[1]) : 'Piece';

let _aqHsOpen = null;   // the kind whose shapes are showing in the picker

/** The picker in 🎨 Tank look: tap a kind (wood or rock), then the shape to add it to the tank. */
function aqHardscapePickerHtml(tank, opts) {
  const only = opts && opts.only;   // 'wood' | 'rock': just that group (🪴 Aquascape tabs)
  const kinds = AQ_HARDSCAPE.filter(h => !h[0].includes('--') && aqHardscapeShapes(h[0]).length);
  if (!kinds.length) return '';
  const have = {}, haveKind = {};   // per shape, and per kind
  (tank.hardscape || []).forEach(h => { const t = aqHardscapeType(h.name); haveKind[t] = (haveKind[t] || 0) + 1; have[h.name] = (have[h.name] || 0) + 1; });
  const full = (tank.hardscape || []).length >= AQ_SCENE_MAX_HARDSCAPE;
  const shapesHtml = type => {
    const shapes = aqHardscapeShapes(type);
    return `
      <div class="aq-hs-shapes">
        <div class="aq-hs-shapes-title">${aqEsc(shapes[0][1])} — pick a shape</div>
        <div class="aq-hs-grid aq-hs-grid-shapes">${shapes.map(([slug, , , , shape]) => `
          <button class="aq-hs-tile${have[slug] ? ' aq-hs-have' : ''}" onclick="aqAddHardscape('${tank.id}','${slug}')"${full ? ' disabled' : ''} aria-label="Add ${aqEsc(shapes[0][1])}, ${aqEsc(shape)}">
            <img src="${aqHardscapeArt(slug)}" alt="" draggable="false">
            <em>${aqEsc(shape)}</em>${have[slug] ? `<b>${have[slug]}</b>` : ''}
          </button>`).join('')}
        </div>
      </div>`;
  };
  const group = (kind, label) => {
    if (only && only !== kind) return '';
    const list = kinds.filter(h => h[2] === kind);
    if (!list.length) return '';
    const open = list.some(h => h[0] === _aqHsOpen) ? _aqHsOpen : null;
    return `
      ${label ? `<div class="aq-hs-group">${label}</div>` : ''}
      <div class="aq-hs-grid">${list.map(([slug, name]) => {
        const n = aqHardscapeShapes(slug).length;
        return `
        <button class="aq-hs-tile${haveKind[slug] ? ' aq-hs-have' : ''}${open === slug ? ' aq-hs-open' : ''}" onclick="aqHardscapeKind('${tank.id}','${slug}')"${full && n === 1 ? ' disabled' : ''}
          aria-label="${n > 1 ? `${aqEsc(name)}: ${n} shapes` : `Add ${aqEsc(name)}`}"${n > 1 ? ` aria-expanded="${open === slug}"` : ''}>
          <img src="${aqHardscapeArt(slug)}" alt="" draggable="false">
          <em>${aqEsc(name)}</em>${n > 1 ? `<i class="aq-hs-count">${n} shapes</i>` : ''}${haveKind[slug] ? `<b>${haveKind[slug]}</b>` : ''}
        </button>`; }).join('')}
      </div>
      ${open ? shapesHtml(open) : ''}`;
  };
  return `
    ${only ? '' : '<div class="aq-form-label">Hardscape</div>'}
    <div class="aq-hint aq-hs-hint">${full ? `That's the most a tank can show (${AQ_SCENE_MAX_HARDSCAPE}). Remove a piece to add another.` : only ? `Tap a ${only === 'wood' ? 'wood' : 'rock'} to see its shapes and add the ones that match your tank. Then tap a piece in the tank to move, resize, turn, flip or layer it.` : 'Tap a wood or rock to see its shapes, add the ones that match your tank, then arrange them — move, resize, turn, flip and layer each piece.'}</div>
    ${group('wood', only ? '' : 'Wood')}${group('rock', only ? '' : 'Rocks')}`;
}

/** Tap a kind: show its shapes (or add it straight away when it only has one). */
function aqHardscapeKind(tankId, type) {
  if (aqHardscapeShapes(type).length <= 1) return aqAddHardscape(tankId, type);
  _aqHsOpen = _aqHsOpen === type ? null : type;
  if (typeof aqRenderLookSheet === 'function') aqRenderLookSheet();
  if (typeof aqRenderAquascape === 'function') aqRenderAquascape();
}

function aqAddHardscape(tankId, slug) {
  const tank = aqTankById(tankId), item = aqHardscapeItem(slug);
  if (!tank || !item) return;
  const list = tank.hardscape || [];
  if (list.length >= AQ_SCENE_MAX_HARDSCAPE) return;
  aqUpdateTank(tankId, { hardscape: [...list, { name: slug }] })
    .then(() => AQ_HOST.toast(`${aqHardscapeLabel(item)} added`, document.getElementById('aq-scape') ? undefined : { label: 'Arrange', onClick: () => { AQ_HOST.closeSheet(); aqOpenAquascape(item[2] === 'wood' ? 'wood' : 'rock'); } }))
    .catch(() => AQ_HOST.toast('⚠️ Could not save'));
}

/** Arrange tank: ✕ on the selected piece. */
function aqRemoveHardscape(n) {
  const tank = aqTankById(_aqOpenTankId); if (!tank) return;
  const prev = tank.hardscape || [], item = prev[n] && aqHardscapeItem(prev[n].name);
  _aqPlantSel = null;
  aqUpdateTank(tank.id, { hardscape: prev.filter((_, i) => i !== n) })
    .then(() => AQ_HOST.toast(`${aqHardscapeLabel(item)} removed`, { label: 'Undo', onClick: () => aqUpdateTank(tank.id, { hardscape: prev }) }))
    .catch(() => AQ_HOST.toast('⚠️ Could not save'));
}

/** Arrange tank: ⇋ mirrors the selected piece (or one plant). */
function aqFlipHardscape(n, kind, copy) {
  if (kind === 'plants') {
    const t = aqTankById(_aqOpenTankId), p = t && (t.plants || [])[n];
    return p && aqSetCopy('plants', n, copy || 0, { f: !_aqPlantPos(p, copy || 0).f });
  }
  const tank = aqTankById(_aqOpenTankId); if (!tank) return;
  const hardscape = (tank.hardscape || []).map((h, i) => i === n ? { ...h, flip: !h.flip } : h);
  aqUpdateTank(tank.id, { hardscape }).catch(() => AQ_HOST.toast('⚠️ Could not save'));
}

/**
 * Arrange tank: ⬆ Front / ⬇ Back moves the selected piece one step in front of (or behind) the
 * nearest thing it overlaps — a plant layer or another piece. Saved as hardscape[n].z.
 */
function aqLayerHardscape(n, dir, kind, copy) {
  const tank = aqTankById(_aqOpenTankId); if (!tank) return;
  kind = kind || 'hardscape'; copy = copy || 0;
  const scene = document.querySelector('.aq-scene-arrange');
  const me = scene && scene.querySelector(`.aq-plant[data-kind="${kind}"][data-entry="${n}"][data-copy="${copy}"]`);
  if (!me) return;
  const box = me.getBoundingClientRect(), myZ = parseFloat(me.dataset.z);
  const hits = el => { const r = el.getBoundingClientRect(); return r.left < box.right && r.right > box.left && r.top < box.bottom && r.bottom > box.top; };
  const zs = [...new Set([...scene.querySelectorAll('.aq-plant[data-z]')].filter(el => el !== me && hits(el)).map(el => parseFloat(el.dataset.z)))]
    .filter(Number.isFinite).sort((a, b) => a - b);
  const z = aqNextLayer(myZ, zs, dir);
  if (z === null) { AQ_HOST.toast(dir > 0 ? 'Already at the front' : 'Already at the back'); return; }
  if (kind === 'plants') return aqSetCopy('plants', n, copy, { z });
  const hardscape = (tank.hardscape || []).map((h, i) => i === n ? { ...h, z } : h);
  aqUpdateTank(tank.id, { hardscape }).catch(() => AQ_HOST.toast('⚠️ Could not save'));
}

/** One step past the next layer in that direction: halfway between it and the one after. null when there's none. */
function aqNextLayer(myZ, zs, dir) {
  const ahead = dir > 0 ? zs.filter(z => z > myZ) : zs.filter(z => z < myZ).reverse();
  if (!ahead.length) return null;
  const past = ahead[1] !== undefined ? ahead[1] : ahead[0] + dir;
  return Math.round((ahead[0] + past) / 2 * 1000) / 1000;
}

Object.assign(window, { aqHardscapePickerHtml, aqHardscapeKind, aqAddHardscape, aqRemoveHardscape, aqFlipHardscape, aqLayerHardscape });
