/**
 * Aquarium — Fish info, compatibility and stocking
 * ─────────────────────────────────────────────────
 * Per species (a general hobby guide — fish vary):
 *   [adult size cm, minimum tank litres, minimum group, temperament, swims, eats fish up to (cm), flags, note]
 *   temperament  'peaceful' | 'semi' (semi-aggressive) | 'aggressive'
 *   swims        'top' | 'mid' | 'bottom' | 'all'
 *   flags        n = nips fins · l = long fins (a target) · s = eats shrimp · k = eats snails
 *                L = labyrinth fish (bettas, gouramis) · i = shrimp · z = snail · p = eats or uproots plants
 *   note         when it matters (e.g. "one male per tank"), shown on the card and when there's more than one
 *
 * From this: warnings for a tank's fish (who may eat or bully whom, group sizes,
 * tank size, temperatures that don't overlap) and a rough stocking level.
 */

const AQ_FISH_INFO = {
  // Tetras
  'Neon tetra':               [3.5, 54, 6, 'peaceful', 'mid', 0, ''],
  'Cardinal tetra':           [4.5, 60, 6, 'peaceful', 'mid', 0, ''],
  'Black neon tetra':         [4, 54, 6, 'peaceful', 'mid', 0, ''],
  'Ember tetra':              [2, 30, 8, 'peaceful', 'mid', 0, ''],
  'Black phantom tetra':      [4.5, 60, 6, 'peaceful', 'mid', 0, ''],
  'Black skirt tetra':        [6, 80, 6, 'semi', 'mid', 0, 'n'],
  'Serpae tetra':             [4.5, 80, 6, 'semi', 'mid', 0, 'n'],
  'Rummy nose tetra':         [5, 80, 8, 'peaceful', 'mid', 0, ''],
  'Glowlight tetra':          [4, 54, 6, 'peaceful', 'mid', 0, ''],
  'Lemon tetra':              [5, 60, 6, 'peaceful', 'mid', 0, ''],
  'Congo tetra':              [8.5, 150, 6, 'peaceful', 'mid', 0, ''],
  'Bloodfin tetra':           [5.5, 60, 6, 'peaceful', 'mid', 0, ''],
  'Diamond tetra':            [6, 100, 6, 'peaceful', 'mid', 0, ''],
  'X-ray tetra':              [5, 60, 6, 'peaceful', 'mid', 0, ''],
  'Penguin tetra':            [7, 80, 6, 'semi', 'mid', 0, 'n'],
  'Bleeding heart tetra':     [7, 100, 6, 'peaceful', 'mid', 0, ''],
  'Silver tip tetra':         [5, 60, 6, 'semi', 'mid', 0, 'n'],
  'Head and tail light tetra': [5, 60, 6, 'peaceful', 'mid', 0, ''],
  'Green neon tetra':         [2.5, 40, 8, 'peaceful', 'mid', 0, ''],
  'Emperor tetra':            [5, 60, 6, 'peaceful', 'mid', 0, ''],
  'Buenos Aires tetra':       [7, 100, 6, 'semi', 'mid', 0, 'np', 'Can nip fins and nibble soft plants.'],
  // Rasboras, danios, minnows
  'Harlequin rasbora':        [5, 60, 8, 'peaceful', 'mid', 0, ''],
  'Chili rasbora':            [2, 20, 8, 'peaceful', 'mid', 0, ''],
  'Lambchop rasbora':         [4, 54, 8, 'peaceful', 'mid', 0, ''],
  'Celestial pearl danio':    [2.5, 30, 8, 'peaceful', 'mid', 0, ''],
  'Zebra danio':              [5, 60, 6, 'peaceful', 'top', 0, '', 'Very active — can stress slow, long-finned fish.'],
  'Pearl danio':              [6, 80, 6, 'peaceful', 'top', 0, ''],
  'Leopard danio':            [5, 60, 6, 'peaceful', 'top', 0, ''],
  'White cloud mountain minnow': [4, 54, 6, 'peaceful', 'top', 0, ''],
  'Kubotai rasbora':          [2, 30, 8, 'peaceful', 'mid', 0, ''],
  'Scissortail rasbora':      [10, 150, 6, 'peaceful', 'top', 0, ''],
  'Glowlight danio':          [4, 60, 6, 'peaceful', 'mid', 0, ''],
  // Barbs
  'Cherry barb':              [5, 54, 6, 'peaceful', 'mid', 0, ''],
  'Tiger barb':               [7, 100, 6, 'semi', 'mid', 0, 'n', 'Nips less in bigger groups (8 or more).'],
  'Gold barb':                [7, 100, 6, 'peaceful', 'mid', 0, ''],
  'Rosy barb':                [14, 150, 6, 'semi', 'mid', 0, 'nsp'],
  'Odessa barb':              [6, 80, 6, 'peaceful', 'mid', 0, ''],
  'Denison barb':             [15, 250, 6, 'peaceful', 'mid', 0, 's'],
  'Black ruby barb':          [6, 100, 6, 'peaceful', 'mid', 0, ''],
  'Checker barb':             [5, 60, 6, 'peaceful', 'mid', 0, ''],
  // Livebearers
  'Guppy':                    [5, 40, 3, 'peaceful', 'top', 0, 'l', 'Keep more females than males (about 2 to 1).'],
  'Endler':                   [3, 30, 3, 'peaceful', 'top', 0, ''],
  'Molly':                    [10, 100, 3, 'peaceful', 'mid', 0, ''],
  'Platy':                    [6, 60, 3, 'peaceful', 'mid', 0, ''],
  'Swordtail':                [12, 100, 3, 'semi', 'mid', 0, '', 'Males can squabble — keep one male, or several with plenty of females.'],
  // Labyrinth fish
  'Betta':                    [7, 20, 1, 'semi', 'top', 0, 'lLs', 'Only one male per tank — males fight. Avoid fin-nippers and other bettas or gouramis.'],
  'Dwarf gourami':            [9, 54, 1, 'semi', 'top', 0, 'Ls', 'Males fight — keep one male per tank.'],
  'Honey gourami':            [5, 40, 1, 'peaceful', 'top', 0, 'L'],
  'Pearl gourami':            [12, 120, 1, 'peaceful', 'top', 0, 'Ls'],
  'Sparkling gourami':        [4, 30, 3, 'peaceful', 'mid', 0, 'L'],
  'Blue gourami':             [13, 120, 1, 'semi', 'top', 2, 'Ls', 'Males can be territorial.'],
  'Kissing gourami':          [25, 250, 1, 'semi', 'mid', 3, 'Lsp'],
  'Paradise fish':            [9, 80, 1, 'aggressive', 'top', 2, 'Ls', 'Males fight — one male per tank. Happy in cooler water.'],
  // Catfish & loaches
  'Corydoras':                [7, 60, 6, 'peaceful', 'bottom', 0, ''],
  'Sterbai corydoras':        [7, 80, 6, 'peaceful', 'bottom', 0, ''],
  'Pygmy corydoras':          [2.5, 30, 8, 'peaceful', 'bottom', 0, ''],
  'Bristlenose pleco':        [13, 100, 1, 'peaceful', 'bottom', 0, '', 'Needs driftwood to graze on.'],
  'Common pleco':             [45, 500, 1, 'semi', 'bottom', 0, '', 'Grows huge — far too big for most home tanks.'],
  'Otocinclus':               [4, 60, 6, 'peaceful', 'bottom', 0, '', 'Best added to a mature tank with algae to graze.'],
  'Kuhli loach':              [10, 80, 6, 'peaceful', 'bottom', 0, ''],
  'Clown loach':              [30, 400, 5, 'peaceful', 'bottom', 0, 'k', 'Grows big and lives for decades.'],
  'Hillstream loach':         [7, 80, 1, 'peaceful', 'bottom', 0, '', 'Needs cool, fast-flowing, well-oxygenated water.'],
  'Dojo loach':               [25, 200, 3, 'peaceful', 'bottom', 0, 'k'],
  'Siamese algae eater':      [15, 120, 1, 'peaceful', 'all', 0, ''],
  'Glass catfish':            [8, 100, 6, 'peaceful', 'mid', 0, ''],
  'Pictus catfish':           [12, 200, 3, 'semi', 'bottom', 3, 's'],
  'Upside-down catfish':      [10, 100, 4, 'peaceful', 'mid', 0, ''],
  'Clown pleco':              [9, 80, 1, 'peaceful', 'bottom', 0, '', 'Needs wood in the tank to graze on.'],
  'Rubber lip pleco':         [13, 100, 1, 'peaceful', 'bottom', 0, ''],
  'Yoyo loach':               [12, 150, 5, 'semi', 'bottom', 0, 'k', 'Lively and chatty; happier in a group.'],
  'Zebra loach':              [9, 100, 5, 'peaceful', 'bottom', 0, 'k'],
  'Chinese algae eater':      [25, 200, 1, 'semi', 'bottom', 0, '', 'Can get territorial as it grows.'],
  'Rainbow shark':            [15, 200, 1, 'semi', 'bottom', 0, '', 'Territorial: one per tank.'],
  // Cichlids
  'Angelfish':                [15, 150, 1, 'semi', 'mid', 4, 'ls', 'Will eat small fish like neons once grown.'],
  'Discus':                   [18, 250, 5, 'peaceful', 'mid', 0, 's', 'Needs very warm, soft, clean water.'],
  'German blue ram':          [6, 60, 1, 'peaceful', 'bottom', 0, 's'],
  'Bolivian ram':             [8, 80, 1, 'peaceful', 'bottom', 0, 's'],
  'Apistogramma':             [7, 60, 1, 'semi', 'bottom', 0, 's', 'Territorial when breeding.'],
  'Kribensis':                [10, 80, 1, 'semi', 'bottom', 0, 's', 'Very territorial when breeding.'],
  'Convict cichlid':          [15, 150, 1, 'aggressive', 'mid', 4, 'skp'],
  'Firemouth cichlid':        [15, 150, 1, 'semi', 'mid', 3, 's'],
  'Oscar':                    [35, 400, 1, 'aggressive', 'mid', 12, 'skp', 'Eats any fish that fits in its mouth.'],
  'African cichlid':          [12, 200, 6, 'aggressive', 'mid', 4, 'skp', 'Best kept with other African cichlids only.'],
  'Electric blue acara':      [15, 150, 2, 'peaceful', 'mid', 3, 's'],
  // Others
  'Goldfish':                 [20, 150, 2, 'peaceful', 'all', 3, 'sp', 'Coldwater, messy and grows big — keep with other goldfish.'],
  'Hatchetfish':              [6, 80, 6, 'peaceful', 'top', 0, '', 'Jumps — needs a tight-fitting lid.'],
  'Pencilfish':               [4, 54, 6, 'peaceful', 'top', 0, ''],
  'Boesemani rainbowfish':    [10, 200, 6, 'peaceful', 'mid', 0, ''],
  'Dwarf neon rainbowfish':   [6, 80, 6, 'peaceful', 'mid', 0, ''],
  'Rainbowfish':              [12, 200, 6, 'peaceful', 'mid', 0, ''],
  'Pea puffer':               [2.5, 40, 1, 'aggressive', 'all', 0, 'nsk', 'Best in a tank of their own. Needs live or frozen food.'],
  'Killifish':                [5, 40, 1, 'semi', 'top', 0, '', 'Males can squabble.'],
  'Bumblebee goby':           [3.5, 40, 4, 'semi', 'bottom', 0, '', 'Usually kept in slightly salty (brackish) water.'],
  'Threadfin rainbowfish':    [4, 40, 6, 'peaceful', 'top', 0, 'l'],
  'Forktail blue-eye':        [4, 40, 6, 'peaceful', 'top', 0, ''],
  'Spotted blue-eye':         [3, 30, 6, 'peaceful', 'top', 0, '', 'Tiny and shy — best with other small, calm fish and plenty of plants.'],
  'Medaka':                   [4, 40, 6, 'peaceful', 'top', 0, '', 'Happy in cooler, unheated tanks.'],
  // Shrimp & snails
  'Cherry shrimp':            [2.5, 20, 10, 'peaceful', 'bottom', 0, 'i'],
  'Amano shrimp':             [5, 30, 3, 'peaceful', 'bottom', 0, 'i'],
  'Ghost shrimp':             [4, 30, 5, 'peaceful', 'bottom', 0, 'i'],
  'Crystal red shrimp':       [2.5, 30, 10, 'peaceful', 'bottom', 0, 'i'],
  'Nerite snail':             [2.5, 20, 1, 'peaceful', 'bottom', 0, 'z'],
  'Mystery snail':            [5, 40, 1, 'peaceful', 'bottom', 0, 'z'],
  'Ramshorn snail':           [2, 10, 1, 'peaceful', 'bottom', 0, 'z'],
  'Bamboo shrimp':            [8, 60, 1, 'peaceful', 'mid', 0, 'i', 'Filter-feeds from the current, so it needs some flow.'],
  'Giant African fan shrimp': [15, 110, 1, 'peaceful', 'mid', 0, 'i', 'Filter-feeds from the current, so it needs some flow and a perch to hold on to.'],
  'Malaysian trumpet snail':  [2.5, 10, 1, 'peaceful', 'bottom', 0, 'z'],
  'Assassin snail':           [2.5, 20, 1, 'peaceful', 'bottom', 0, 'zk', 'Eats other snails.'],
  'Dwarf orange crayfish':    [4, 40, 1, 'semi', 'bottom', 0, 'sk', 'May catch shrimp, snails and sleeping small fish.'],
};

const AQ_TEMPER = { peaceful: 'Peaceful', semi: 'Semi-aggressive', aggressive: 'Aggressive' };
const AQ_SWIMS = { top: 'Top', mid: 'Middle', bottom: 'Bottom', all: 'All over' };

/** Info for a species entry: { size, tank, group, temper, swims, prey, flags, note } or null. */
function aqFishInfo(sp) {
  const r = sp && AQ_FISH_INFO[sp[0]];
  return r ? { size: r[0], tank: r[1], group: r[2], temper: r[3], swims: r[4], prey: r[5], flags: r[6], note: r[7] || '' } : null;
}
const _aqHas = (i, f) => !!i && i.flags.includes(f);

/** A tank's fish merged by species: [{ sp, info, qty, names: ['Neon tetra'…] }] (unknown fish left out). */
function _aqStock(tank) {
  const by = new Map();
  ((tank && tank.fish) || []).forEach(f => {
    const sp = aqMatchSpecies(f.name); if (!sp) return;
    const e = by.get(sp[0]) || { sp, info: aqFishInfo(sp), qty: 0 };
    e.qty += Number(f.qty) || 1;
    by.set(sp[0], e);
  });
  return [...by.values()];
}

/** Why `a` and `b` (species entries) might not get on, as short sentences (a's point of view first). */
function aqPairIssues(a, b) {
  const ia = aqFishInfo(a), ib = aqFishInfo(b), out = [];
  if (!ia || !ib || a === b) return out;
  const A = a[0], B = b[0];
  const eat = (x, ix, y, iy) => {
    if (_aqHas(iy, 'i') && _aqHas(ix, 's')) return `${x} may eat ${y}`;
    if (_aqHas(iy, 'z') && _aqHas(ix, 'k')) return `${x} may eat ${y}`;
    if (ix.prey && !_aqHas(iy, 'i') && !_aqHas(iy, 'z') && iy.size <= ix.prey) return `${x} may eat ${y}`;
    return null;
  };
  [eat(A, ia, B, ib), eat(B, ib, A, ia)].forEach(x => x && out.push(x));
  if (_aqHas(ia, 'n') && _aqHas(ib, 'l')) out.push(`${A} is a fin-nipper — ${B}'s long fins are a target`);
  if (_aqHas(ib, 'n') && _aqHas(ia, 'l')) out.push(`${B} is a fin-nipper — ${A}'s long fins are a target`);
  if (ia.temper === 'aggressive' && ib.temper === 'peaceful' && !_aqHas(ib, 'z')) out.push(`${A} can bully peaceful fish like ${B}`);
  if (ib.temper === 'aggressive' && ia.temper === 'peaceful' && !_aqHas(ia, 'z')) out.push(`${B} can bully peaceful fish like ${A}`);
  if (_aqHas(ia, 'L') && _aqHas(ib, 'L') && (A === 'Betta' || B === 'Betta')) out.push(`Bettas often fight with other labyrinth fish like ${A === 'Betta' ? B : A}`);
  if (a[5][1] < b[5][0] || b[5][1] < a[5][0]) out.push(`${A} (${aqTempRangeTxt(a[5])}) and ${B} (${aqTempRangeTxt(b[5])}) need different temperatures`);
  return out;
}

// ── Plants ───────────────────────────────────────────────────────
// Tough-leaved plants that plant-eating fish usually leave alone
const AQ_TOUGH_PLANTS = ['Java fern', 'Anubias nana', 'Anubias barteri', 'Bucephalandra'];

/** The tank's temperature or pH: its ideal range, else the last reading, else null. */
function _aqTankRange(tank, id) {
  const r = aqIdeal(tank, id);
  if (r) return { r, from: 'ideal' };
  const v = tank && tank.lastParams && tank.lastParams[id];
  return v != null && v !== '' && !isNaN(Number(v)) ? { r: [Number(v), Number(v)], from: 'reading' } : null;
}

/** Why a plant (AQ_PLANTS entry) might struggle in a tank: [{ key, level, text }]. */
function aqPlantIssues(tank, plant) {
  const out = [], [name, , info] = plant;
  if (!tank || !info) return out;
  [['temp', 'temp'], ['ph', 'ph']].forEach(([id, field]) => {
    const t = _aqTankRange(tank, id), want = info[field];
    if (!t || !want) return;
    if (t.r[1] < want[0] || t.r[0] > want[1]) {
      const one = v => id === 'temp' ? `${aqTempNum(v)}${aqTempUnit()}` : `pH ${v}`;
      const range = r => id === 'temp' ? aqTempRangeTxt(r) : `pH ${r[0]}–${r[1]}`;
      const tankTxt = t.r[0] === t.r[1] ? one(t.r[0]) : range(t.r);
      out.push({ key: `pl:${id}:${name}`, level: 'warn', text: `${name} prefers ${range(want)} — this tank ${t.from === 'ideal' ? 'is set to' : 'last read'} ${tankTxt}` });
    }
  });
  if (!AQ_TOUGH_PLANTS.includes(name)) {
    _aqStock(tank).filter(f => _aqHas(f.info, 'p')).forEach(f =>
      out.push({ key: `pl:eat:${name}:${f.sp[0]}`, level: 'warn', text: `${f.sp[0]} may eat or uproot ${name}${info.where === 'attach' ? '' : ' — tough plants like anubias and java fern fare better'}` }));
  }
  // Light: against the strongest light in the tank's equipment (only when one has a strength set)
  const rank = { low: 0, medium: 1, high: 2 };
  const lights = (tank.equipment || []).filter(e => e.type === 'light' && e.strength);
  if (lights.length) {
    const best = lights.reduce((m, e) => Math.max(m, rank[e.strength] ?? 1), 0);
    const gap = rank[info.light] - best;
    if (gap > 0) out.push({ key: `pl:light:${name}`, level: gap > 1 ? 'warn' : 'info',
      text: `${name} likes ${info.light} light — your light is set to ${['low', 'medium', 'high'][best]}` });
  }
  if (info.co2 === 'needed' && !(tank.equipment || []).some(e => e.type === 'co2')) {
    out.push({ key: `pl:co2:${name}`, level: 'info', text: `${name} usually needs CO₂ — there's no CO₂ in this tank's equipment` });
  }
  return out;
}

/** The tank's plants matched to the guide: [AQ_PLANTS entry]. */
function _aqTankPlants(tank) {
  const seen = new Set();
  return ((tank && tank.plants) || []).map(p => aqMatchPlant(p.name)).filter(p => p && !seen.has(p[0]) && seen.add(p[0]));
}

/**
 * Everything worth flagging about a tank's fish:
 *   [{ level: 'bad'|'warn'|'info', text, species: [names] }]
 */
function aqCompatIssues(tank) {
  const stock = _aqStock(tank), out = [];
  const vol = aqTankSizeLitres(tank);
  for (let i = 0; i < stock.length; i++) {
    for (let j = i + 1; j < stock.length; j++) {
      aqPairIssues(stock[i].sp, stock[j].sp).forEach(text =>
        out.push({ key: 'p:' + text, level: /eat|temperatures/.test(text) ? 'bad' : 'warn', text, species: [stock[i].sp[0], stock[j].sp[0]] }));
    }
  }
  stock.forEach(({ sp, info, qty }) => {
    if (!info) return;
    if (info.group > 1 && qty < info.group) out.push({ key: 'g:' + sp[0], level: 'warn', text: `${sp[0]}: happiest in a group of ${info.group} or more — you have ${qty}`, species: [sp[0]] });
    if (vol && vol < info.tank) out.push({ key: 't:' + sp[0], level: vol < info.tank * 0.6 ? 'bad' : 'warn', text: `${sp[0]}: needs at least ${aqMinTankTxt(info.tank)} — this tank is ${aqVolTxt(Math.round(vol))}`, species: [sp[0]] });
    if (qty > 1 && /one male|only one/i.test(info.note)) out.push({ key: 'n:' + sp[0], level: 'info', text: `${sp[0]}: ${info.note.split(' — ')[0]}`, species: [sp[0]] });
  });
  // Plants: one "may eat or uproot" line per fish, naming the plants
  const eaten = {};
  _aqTankPlants(tank).forEach(pl => aqPlantIssues(tank, pl).forEach(x => {
    const m = x.key.match(/^pl:eat:(.*):(.*)$/);
    if (m) (eaten[m[2]] = eaten[m[2]] || []).push(m[1]); else out.push(x);
  }));
  const list = n => n.length > 1 ? n.slice(0, -1).join(', ') + ' and ' + n[n.length - 1] : n[0];
  Object.entries(eaten).forEach(([fish, plants]) => out.push({ key: `pl:eat:${fish}`, level: 'warn',
    text: `${fish} may eat or uproot your ${list(plants)} — tough plants like anubias and java fern fare better` }));
  const rank = { bad: 0, warn: 1, info: 2 };
  return out.sort((a, b) => rank[a.level] - rank[b.level]);
}

/**
 * Rough stocking level from adult sizes: bigger fish count for more than their length.
 * { pct, label, level } or null when there's no volume or no known fish. A guide only.
 */
function aqStocking(tank) {
  const vol = aqTankSizeLitres(tank), stock = _aqStock(tank);
  if (!vol || !stock.length) return null;
  const load = stock.reduce((s, { info, qty }) => {
    if (!info) return s;
    const w = _aqHas(info, 'i') || _aqHas(info, 'z') ? info.size * 0.3 : info.size * Math.max(1, info.size / 5);
    return s + w * qty;
  }, 0);
  const pct = Math.round(load / (vol * 1.3) * 100);
  const [label, level] = pct < 60 ? ['Lightly stocked', 'ok'] : pct <= 90 ? ['Well stocked', 'ok'] : pct <= 110 ? ['Fully stocked', 'warn'] : ['Overstocked', 'bad'];
  return { pct, label, level };
}

/** Issues a species would bring to a tank (for the guide card): pair issues with what's there, plus size and group. */
function aqIssuesIfAdded(tank, sp) {
  const info = aqFishInfo(sp), vol = aqTankSizeLitres(tank), out = [];
  if (!tank) return out;
  _aqStock(tank).forEach(s => { if (s.sp !== sp) out.push(...aqPairIssues(sp, s.sp)); });
  if (info && vol && vol < info.tank) out.push(`Needs at least ${aqMinTankTxt(info.tank)} — ${tank.name} is ${aqVolTxt(Math.round(vol))}`);
  return out;
}

// ── Residents tab: stocking card ─────────────────────────────────
// Any flag (and the stocking meter) can be hidden per tank — the app suggests, it doesn't rule.
//   tank.hiddenFlags = ['stocking', 'p:<text>', 'g:<species>', 't:<species>', 'n:<species>']
let _aqShowHidden = false;

let _aqStockingOpen = false;
function aqToggleStocking() { _aqStockingOpen = !_aqStockingOpen; aqRenderTank(); }

function aqStockingCardHtml(tank) {
  const hidden = new Set(tank.hiddenFlags || []);
  const st = aqStocking(tank), all = aqCompatIssues(tank);
  if (!st && !all.length) return '';
  const icon = { bad: '⛔', warn: '⚠️', info: 'ℹ️' };
  const shown = all.filter(x => !hidden.has(x.key)), tucked = all.filter(x => hidden.has(x.key));
  const meterHidden = st && hidden.has('stocking');
  const nHidden = tucked.length + (meterHidden ? 1 : 0);
  const hideBtn = key => `<button class="aq-flag-hide" onclick="aqHideFlag('${encodeURIComponent(key)}')" aria-label="Hide this" title="Hide this">✕</button>`;
  const meter = st => `
      <div class="aq-stock-meter aq-stock-${st.level}">
        <div class="aq-stock-bar"><span style="width:${Math.min(100, st.pct)}%"></span></div>
        <div class="aq-stock-lbl"><b>${st.label}</b> · about ${st.pct}%</div>
      </div>`;
  if (!_aqStockingOpen) {
    const n = shown.length;
    return `
    <button class="aq-card aq-stocking-line" onclick="aqToggleStocking()" aria-expanded="false">
      <span class="aq-stocking-line-i">⚖️</span>
      <span class="aq-stocking-line-t"><b>${st && !meterHidden ? aqEsc(st.label) : 'Stocking & compatibility'}</b>${n ? ` · ${n} note${n === 1 ? '' : 's'}` : ' · nothing flagged'}</span>
      <span class="aq-health-go">›</span>
    </button>`;
  }
  return `
    <div class="aq-card aq-stocking">
      <div class="aq-card-hdr"><div class="aq-card-title">Stocking & compatibility</div><span class="aq-link" onclick="aqToggleStocking()">Fold away</span></div>
      ${st && !meterHidden ? `<div class="aq-flag-row">${meter(st)}${hideBtn('stocking')}</div>` : ''}
      ${shown.length ? shown.map(x => `<div class="aq-flag-row aq-compat aq-compat-${x.level}"><span>${icon[x.level]} ${aqEsc(x.text)}</span>${hideBtn(x.key)}</div>`).join('')
        : `<div class="aq-compat aq-compat-ok">✓ ${tucked.length ? 'Nothing else flagged' : 'No problems spotted with your fish or plants'}</div>`}
      ${nHidden ? `
      <button class="aq-link-btn aq-flag-toggle" onclick="aqToggleHiddenFlags()">${_aqShowHidden ? 'Hide' : 'Show'} ${nHidden} hidden ${_aqShowHidden ? '▴' : '▾'}</button>
      ${_aqShowHidden ? `<div class="aq-flag-hidden">
        ${meterHidden ? `<div class="aq-flag-row aq-compat"><span>Stocking level: ${st.label.toLowerCase()} (about ${st.pct}%)</span><button class="aq-flag-unhide" onclick="aqUnhideFlag('stocking')">Unhide</button></div>` : ''}
        ${tucked.map(x => `<div class="aq-flag-row aq-compat"><span>${icon[x.level]} ${aqEsc(x.text)}</span><button class="aq-flag-unhide" onclick="aqUnhideFlag('${encodeURIComponent(x.key)}')">Unhide</button></div>`).join('')}
      </div>` : ''}` : ''}
      <div class="aq-sp-note">A rough guide from adult sizes and typical behaviour — every fish and tank is different. Hide anything that doesn't apply to yours.</div>
    </div>`;
}

function aqHideFlag(key) {
  const tank = aqTankById(_aqOpenTankId); if (!tank) return;
  key = decodeURIComponent(key);
  const prev = tank.hiddenFlags || [];
  aqUpdateTank(tank.id, { hiddenFlags: [...new Set([...prev, key])] })
    .then(() => AQ_HOST.toast('Hidden — tap "Show hidden" below to bring it back', { label: 'Undo', onClick: () => aqUpdateTank(tank.id, { hiddenFlags: prev }) }));
}

function aqUnhideFlag(key) {
  const tank = aqTankById(_aqOpenTankId); if (!tank) return;
  key = decodeURIComponent(key);
  aqUpdateTank(tank.id, { hiddenFlags: (tank.hiddenFlags || []).filter(k => k !== key) });
}

function aqToggleHiddenFlags() { _aqShowHidden = !_aqShowHidden; aqRenderTank(); }

Object.assign(window, {
  AQ_FISH_INFO, AQ_TEMPER, AQ_SWIMS, aqFishInfo, aqPairIssues, aqCompatIssues, aqStocking, aqIssuesIfAdded, aqStockingCardHtml, aqPlantIssues, aqHideFlag, aqUnhideFlag, aqToggleHiddenFlags,
});
