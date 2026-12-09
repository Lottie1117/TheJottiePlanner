/**
 * Aquarium — Hardscape
 * ─────────────────────
 * Natural wood and rock for the living tank, picked in 🎨 Tank look and placed with
 * Arrange tank (the same drag and resize as plants).
 *
 * Catalogue entry: [slug, name, kind 'wood' | 'rock', [min, max] height as % of the tank]
 * Saved on the tank as hardscape: [{ name: slug, pos: [{ x, y, s }], flip }] — one entry per piece.
 * Pictures live at images/hardscape/<slug>.webp; only pieces with a picture are offered.
 */

const AQ_HARDSCAPE = [
  ['spider-wood',         'Spider wood',         'wood', [44, 54]],
  ['manzanita',           'Manzanita',           'wood', [46, 56]],
  ['redmoor-root',        'Redmoor root',        'wood', [38, 46]],
  ['mopani-wood',         'Mopani wood',         'wood', [24, 30]],
  ['malaysian-driftwood', 'Malaysian driftwood', 'wood', [26, 32]],
  ['cholla-wood',         'Cholla wood',         'wood', [11, 14]],
  ['seiryu-stone',        'Seiryu stone',        'rock', [24, 30]],
  ['dragon-stone',        'Dragon stone',        'rock', [22, 28]],
  ['pagoda-stone',        'Pagoda stone',        'rock', [20, 26]],
  ['lava-rock',           'Lava rock',           'rock', [14, 18]],
  ['slate',               'Slate',               'rock', [13, 17]],
  ['river-pebbles',       'River pebbles',       'rock', [8, 10]],
];
const AQ_HARDSCAPE_ART = new Set(['dragon-stone', 'manzanita', 'mopani-wood', 'redmoor-root', 'seiryu-stone', 'spider-wood', 'malaysian-driftwood', 'cholla-wood', 'pagoda-stone', 'lava-rock', 'slate', 'river-pebbles']);
const AQ_SCENE_MAX_HARDSCAPE = 8;

const aqHardscapeItem = slug => AQ_HARDSCAPE.find(h => h[0] === slug) || null;
const aqHardscapeArt = slug => AQ_HARDSCAPE_ART.has(slug) ? `images/hardscape/${slug}.webp` : null;

/** The picker in 🎨 Tank look: tap a piece to add it to the tank. */
function aqHardscapePickerHtml(tank) {
  const items = AQ_HARDSCAPE.filter(h => AQ_HARDSCAPE_ART.has(h[0]));
  if (!items.length) return '';
  const have = {};
  (tank.hardscape || []).forEach(h => { have[h.name] = (have[h.name] || 0) + 1; });
  const full = (tank.hardscape || []).length >= AQ_SCENE_MAX_HARDSCAPE;
  const group = (kind, label) => {
    const list = items.filter(h => h[2] === kind);
    return list.length ? `
      <div class="aq-hs-group">${label}</div>
      <div class="aq-hs-grid">${list.map(([slug, name]) => `
        <button class="aq-hs-tile${have[slug] ? ' aq-hs-have' : ''}" onclick="aqAddHardscape('${tank.id}','${slug}')"${full ? ' disabled' : ''} aria-label="Add ${aqEsc(name)}">
          <img src="${aqHardscapeArt(slug)}" alt="" draggable="false">
          <em>${aqEsc(name)}</em>${have[slug] ? `<b>${have[slug]}</b>` : ''}
        </button>`).join('')}
      </div>` : '';
  };
  return `
    <div class="aq-form-label">Hardscape</div>
    <div class="aq-hint aq-hs-hint">${full ? `That's the most a tank can show (${AQ_SCENE_MAX_HARDSCAPE}). Remove a piece in Arrange tank to add another.` : 'Tap to add a piece, then arrange it in the tank.'}</div>
    ${group('wood', 'Wood')}${group('rock', 'Rocks')}`;
}

function aqAddHardscape(tankId, slug) {
  const tank = aqTankById(tankId), item = aqHardscapeItem(slug);
  if (!tank || !item) return;
  const list = tank.hardscape || [];
  if (list.length >= AQ_SCENE_MAX_HARDSCAPE) return;
  aqUpdateTank(tankId, { hardscape: [...list, { name: slug }] })
    .then(() => AQ_HOST.toast(`${item[1]} added`, { label: 'Arrange', onClick: () => { AQ_HOST.closeSheet(); aqArrangePlants(true); } }))
    .catch(() => AQ_HOST.toast('⚠️ Could not save'));
}

/** Arrange tank: ✕ on the selected piece. */
function aqRemoveHardscape(n) {
  const tank = aqTankById(_aqOpenTankId); if (!tank) return;
  const prev = tank.hardscape || [], item = prev[n] && aqHardscapeItem(prev[n].name);
  _aqPlantSel = null;
  aqUpdateTank(tank.id, { hardscape: prev.filter((_, i) => i !== n) })
    .then(() => AQ_HOST.toast(`${item ? item[1] : 'Piece'} removed`, { label: 'Undo', onClick: () => aqUpdateTank(tank.id, { hardscape: prev }) }))
    .catch(() => AQ_HOST.toast('⚠️ Could not save'));
}

/** Arrange tank: ⇋ mirrors the selected piece. */
function aqFlipHardscape(n) {
  const tank = aqTankById(_aqOpenTankId); if (!tank) return;
  const hardscape = (tank.hardscape || []).map((h, i) => i === n ? { ...h, flip: !h.flip } : h);
  aqUpdateTank(tank.id, { hardscape }).catch(() => AQ_HOST.toast('⚠️ Could not save'));
}

Object.assign(window, { aqHardscapePickerHtml, aqAddHardscape, aqRemoveHardscape, aqFlipHardscape });
