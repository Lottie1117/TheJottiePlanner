/**
 * Aquarium — Plant guide
 * ───────────────────────
 * Common aquarium plants with simple care info. A general hobby guide:
 * plants adapt, and light, CO₂ and fertiliser change how they grow.
 *
 * Each entry: [name, [aliases], { level, light, co2, where, growth, temp: [min, max] °C, ph: [min, max], tip }]
 *   level   'easy' | 'medium' | 'advanced'
 *   light   'low' | 'medium' | 'high'
 *   co2     'no' (not needed) | 'helps' | 'needed'
 *   where   'foreground' | 'midground' | 'background' | 'floating' | 'attach' (tie to wood or rock)
 *   growth  'slow' | 'medium' | 'fast'
 *   colour  ['green' | 'red' | 'other', …]   the colours it's usually seen in, main one first
 *   zones   where in the tank it's used, when that's more than `where` (e.g. tied-on plants)
 *   carpet  true for plants that spread into a low lawn
 *   bulb    true for plants grown from a bulb
 */

const AQ_PLANTS = [
  // Tie to wood or rock
  ['Java fern', ['microsorum pteropus'], { level: 'easy', light: 'low', co2: 'no', where: 'attach', growth: 'slow', temp: [20, 28], ph: [6.0, 7.5], colour: ['green'], zones: ['midground', 'background'],
    tip: 'Tie or glue it to wood or rock. Don\'t bury the rhizome (the thick stem) or it will rot.' }],
  ['Anubias nana', ['anubias barteri nana', 'anubias'], { level: 'easy', light: 'low', co2: 'no', where: 'attach', growth: 'slow', temp: [22, 28], ph: [6.0, 7.5], colour: ['green'], zones: ['foreground', 'midground'],
    tip: 'Almost unkillable. Attach to wood or rock and keep the rhizome above the substrate. Tough leaves most fish leave alone.' }],
  ['Anubias barteri', [], { level: 'easy', light: 'low', co2: 'no', where: 'attach', growth: 'slow', temp: [22, 28], ph: [6.0, 7.5], colour: ['green'], zones: ['midground', 'background'],
    tip: 'A bigger anubias for the middle or back. Slow leaves can collect algae, so give it some shade.' }],
  ['Bucephalandra', ['buce'], { level: 'medium', light: 'low', co2: 'no', where: 'attach', growth: 'slow', temp: [22, 28], ph: [6.0, 7.5], colour: ['other', 'green', 'red'], zones: ['foreground', 'midground'],
    tip: 'Small, shimmery leaves in greens, blues and reds. Attach like anubias and be patient — it grows slowly.' }],
  ['Java moss', ['taxiphyllum barbieri'], { level: 'easy', light: 'low', co2: 'no', where: 'attach', growth: 'medium', temp: [18, 28], ph: [5.5, 8.0], colour: ['green'], zones: ['foreground', 'midground'],
    tip: 'Ties onto anything. A favourite with shrimp and a safe place for baby fish.' }],
  ['Christmas moss', ['vesicularia montagnei'], { level: 'easy', light: 'low', co2: 'no', where: 'attach', growth: 'slow', temp: [20, 28], ph: [5.5, 7.5], colour: ['green'], zones: ['foreground', 'midground'],
    tip: 'Neater than java moss, growing in little layered "branches".' }],
  ['Java fern Windelov', ['windelov', 'lace java fern', 'microsorum windelov'], { level: 'easy', light: 'low', co2: 'no', where: 'attach', growth: 'slow', temp: [20, 28], ph: [6.0, 7.5], colour: ['green'], zones: ['midground', 'background'],
    tip: 'A java fern with frilly, forked leaf tips. Care is the same: tie it on and keep the rhizome uncovered.' }],
  ['Weeping moss', ['vesicularia ferriei'], { level: 'easy', light: 'low', co2: 'no', where: 'attach', growth: 'slow', temp: [20, 28], ph: [6.0, 7.5], colour: ['green'], zones: ['foreground', 'midground'],
    tip: 'Hangs down in soft drooping layers. Lovely on branches; trim it so the inside doesn\'t go brown.' }],
  ['Subwassertang', ['lomariopsis lineata', 'round pellia'], { level: 'easy', light: 'low', co2: 'no', where: 'attach', growth: 'slow', temp: [20, 28], ph: [6.0, 7.5], colour: ['green'], zones: ['foreground', 'midground'],
    tip: 'A tiny fern that grows in soft, lacy clumps. Wedge it between rocks or tie it on.' }],
  ['Hygrophila pinnatifida', ['pinnatifida'], { level: 'medium', light: 'medium', co2: 'helps', where: 'attach', growth: 'medium', temp: [22, 28], ph: [6.0, 7.5], colour: ['red', 'green'], zones: ['midground'],
    tip: 'Can be tied to wood or planted. Stronger light brings out the copper-red leaves.' }],

  // Foreground
  ['Marimo moss ball', ['marimo', 'moss ball', 'aegagropila linnaei'], { level: 'easy', light: 'low', co2: 'no', where: 'foreground', growth: 'slow', temp: [18, 25], ph: [6.5, 8.5], colour: ['green'],
    tip: 'A ball of algae, not moss. Roll it gently now and then so it stays round, and keep it cool.' }],
  ['Cryptocoryne parva', ['crypt parva'], { level: 'medium', light: 'medium', co2: 'helps', where: 'foreground', growth: 'slow', temp: [22, 28], ph: [6.0, 7.5], colour: ['green'], carpet: true,
    tip: 'The smallest crypt — a slow, neat carpet. Push root tabs in nearby.' }],
  ['Dwarf sagittaria', ['sagittaria subulata'], { level: 'easy', light: 'medium', co2: 'no', where: 'foreground', growth: 'medium', temp: [20, 28], ph: [6.5, 7.5], colour: ['green'], carpet: true,
    tip: 'Grassy carpet that spreads by runners without needing CO₂.' }],
  ['Staurogyne repens', ['stauro'], { level: 'medium', light: 'medium', co2: 'helps', where: 'foreground', growth: 'slow', temp: [22, 28], ph: [6.0, 7.5], colour: ['green'], carpet: true,
    tip: 'A bushy low plant. Trim the tops and replant them to thicken the carpet.' }],
  ['Pogostemon helferi', ['downoi'], { level: 'medium', light: 'medium', co2: 'helps', where: 'foreground', growth: 'slow', temp: [22, 28], ph: [6.0, 7.5], colour: ['green'],
    tip: 'Crinkly star-shaped leaves. Can also be tied onto rock.' }],
  ['Dwarf hairgrass', ['eleocharis acicularis', 'hairgrass'], { level: 'medium', light: 'high', co2: 'helps', where: 'foreground', growth: 'medium', temp: [18, 28], ph: [6.0, 7.5], colour: ['green'], carpet: true,
    tip: 'Plant in small tufts a finger apart and it fills in as a lawn.' }],
  ['Monte Carlo', ['micranthemum tweediei'], { level: 'advanced', light: 'high', co2: 'needed', where: 'foreground', growth: 'medium', temp: [20, 28], ph: [6.0, 7.5], colour: ['green'], carpet: true,
    tip: 'A bright green carpet of tiny round leaves. Needs strong light, CO₂ and fertiliser.' }],
  ['Dwarf baby tears', ['hc cuba', 'hemianthus callitrichoides'], { level: 'advanced', light: 'high', co2: 'needed', where: 'foreground', growth: 'medium', temp: [20, 28], ph: [6.0, 7.5], colour: ['green'], carpet: true,
    tip: 'The tiniest carpet plant there is. Needs high light, CO₂ and a nutrient-rich substrate.' }],
  ['Dwarf four leaf clover', ['marsilea hirsuta', 'marsilea', 'water clover'], { level: 'easy', light: 'low', co2: 'no', where: 'foreground', growth: 'slow', temp: [18, 28], ph: [6.0, 7.5], colour: ['green'], carpet: true,
    tip: 'One of the easiest carpets. Slow to start, then spreads by runners.' }],
  ['Pygmy chain sword', ['helanthium tenellum', 'echinodorus tenellus', 'narrow leaf chain sword'], { level: 'easy', light: 'medium', co2: 'helps', where: 'foreground', growth: 'medium', temp: [20, 28], ph: [6.0, 7.5], colour: ['green'], carpet: true,
    tip: 'Grassy carpet that spreads by runners. Root tabs nearby help it fill in.' }],

  // Midground
  ['Cryptocoryne wendtii', ['crypt wendtii', 'crypt', 'cryptocoryne'], { level: 'easy', light: 'low', co2: 'no', where: 'midground', growth: 'slow', temp: [22, 28], ph: [6.0, 8.0], colour: ['green', 'other'],
    tip: 'May "melt" after planting — leave it in, it regrows from the roots. Loves root tabs.' }],
  ['Bacopa caroliniana', ['bacopa', 'lemon bacopa'], { level: 'easy', light: 'medium', co2: 'no', where: 'midground', growth: 'slow', temp: [22, 28], ph: [6.0, 7.5], colour: ['green'],
    tip: 'Thick upright stems that smell of lemon when crushed. Tops turn coppery in strong light.' }],
  ['Alternanthera reineckii', ['alternanthera', 'ar mini'], { level: 'medium', light: 'high', co2: 'helps', where: 'midground', growth: 'medium', temp: [22, 28], ph: [6.0, 7.5], colour: ['red'],
    tip: 'One of the best red plants. Stays greener and leggy in low light.' }],
  ['Pearlweed', ['hemianthus micranthemoides', 'pearl grass'], { level: 'medium', light: 'medium', co2: 'helps', where: 'midground', growth: 'fast', temp: [20, 28], ph: [6.0, 7.5], colour: ['green'],
    tip: 'Tiny bright leaves that can be trimmed into a bush or kept low.' }],
  ['Tiger lotus', ['nymphaea zenkeri', 'red tiger lotus'], { level: 'easy', light: 'medium', co2: 'no', where: 'midground', growth: 'fast', temp: [22, 28], ph: [6.0, 7.5], colour: ['red', 'green'], bulb: true,
    tip: 'Grows from a bulb. Trim off leaves that reach the surface to keep it bushy and low.' }],
  ['Cryptocoryne undulata', ['crypt undulata', 'red crypt'], { level: 'easy', light: 'low', co2: 'no', where: 'midground', growth: 'slow', temp: [22, 28], ph: [6.0, 7.5], colour: ['other', 'green'],
    tip: 'Wavy bronze leaves. Like all crypts it may \'melt\' after moving; leave the roots and it grows back.' }],
  ['Banana plant', ['nymphoides aquatica'], { level: 'easy', light: 'medium', co2: 'no', where: 'midground', growth: 'medium', temp: [20, 28], ph: [6.0, 7.5], colour: ['green'],
    tip: 'Rest the little \'bananas\' on top of the substrate, not buried. It may send leaves to the surface.' }],

  // Background
  ['Amazon sword', ['echinodorus', 'amazon sword plant'], { level: 'easy', light: 'medium', co2: 'no', where: 'background', growth: 'medium', temp: [22, 28], ph: [6.5, 7.5], colour: ['green'],
    tip: 'Grows big. A heavy root feeder — push root tabs into the substrate beside it.' }],
  ['Vallisneria', ['val', 'vallis', 'eelgrass', 'jungle val'], { level: 'easy', light: 'medium', co2: 'no', where: 'background', growth: 'fast', temp: [20, 28], ph: [6.5, 8.0], colour: ['green'],
    tip: 'Long ribbon leaves that spread by runners. Keep the crown above the substrate.' }],
  ['Water wisteria', ['hygrophila difformis', 'wisteria'], { level: 'easy', light: 'medium', co2: 'no', where: 'background', growth: 'fast', temp: [22, 28], ph: [6.5, 7.5], colour: ['green'],
    tip: 'Lacy leaves and quick growth — great for soaking up nitrate. Trim and replant the tops.' }],
  ['Hygrophila polysperma', ['dwarf hygro'], { level: 'easy', light: 'medium', co2: 'no', where: 'background', growth: 'fast', temp: [20, 28], ph: [6.0, 7.5], colour: ['green'],
    tip: 'Fast and forgiving, with pinkish tops in good light.' }],
  ['Ludwigia repens', ['ludwigia'], { level: 'easy', light: 'medium', co2: 'no', where: 'background', growth: 'medium', temp: [22, 28], ph: [6.0, 7.5], colour: ['red', 'green'],
    tip: 'Round leaves with red undersides — redder in stronger light.' }],
  ['Rotala rotundifolia', ['rotala'], { level: 'medium', light: 'high', co2: 'helps', where: 'background', growth: 'fast', temp: [22, 28], ph: [6.0, 7.5], colour: ['red', 'green'],
    tip: 'Fine stems that turn pink to red near the top. Trim often for a bushy look.' }],
  ['Ambulia', ['limnophila sessiliflora'], { level: 'easy', light: 'medium', co2: 'no', where: 'background', growth: 'fast', temp: [22, 28], ph: [6.0, 7.5], colour: ['green'],
    tip: 'Soft, feathery stems — a lot like cabomba but far easier.' }],
  ['Cabomba', ['cabomba caroliniana', 'fanwort'], { level: 'medium', light: 'high', co2: 'helps', where: 'background', growth: 'fast', temp: [22, 27], ph: [6.0, 7.0], colour: ['green'],
    tip: 'Beautiful feathery fans, but it falls apart in low light.' }],
  ['Aponogeton crispus', ['aponogeton', 'aponogeton bulb'], { level: 'easy', light: 'medium', co2: 'no', where: 'background', growth: 'fast', temp: [22, 28], ph: [6.5, 7.5], colour: ['green'], bulb: true,
    tip: 'Grows from a bulb with long wavy leaves. It may rest for a few months, then sprout again.' }],
  ['Hornwort', ['ceratophyllum demersum'], { level: 'easy', light: 'low', co2: 'no', where: 'background', growth: 'fast', temp: [15, 28], ph: [6.0, 7.5], colour: ['green'], zones: ['background', 'floating'],
    tip: 'Plant it or leave it floating. Soaks up nitrate fast; can drop needles when first moved.' }],
  ['Brazilian pennywort', ['hydrocotyle leucocephala', 'pennywort'], { level: 'easy', light: 'medium', co2: 'no', where: 'background', growth: 'fast', temp: [20, 28], ph: [6.0, 7.5], colour: ['green'], zones: ['background', 'floating'],
    tip: 'Round leaves on winding stems. Grows planted or floating.' }],
  ['Temple plant', ['hygrophila corymbosa', 'giant hygro'], { level: 'easy', light: 'medium', co2: 'no', where: 'background', growth: 'fast', temp: [22, 28], ph: [6.0, 7.5], colour: ['green'],
    tip: 'Big, easy stem plant. Trim the tops and replant them to make it bushier.' }],
  ['Moneywort', ['bacopa monnieri', 'water hyssop'], { level: 'easy', light: 'medium', co2: 'no', where: 'background', growth: 'medium', temp: [20, 28], ph: [6.0, 7.5], colour: ['green'],
    tip: 'Upright stems of small round leaves. Grow it in a bunch for a neat column.' }],
  ['Anacharis', ['elodea', 'egeria densa', 'brazilian waterweed'], { level: 'easy', light: 'medium', co2: 'no', where: 'background', growth: 'fast', temp: [16, 26], ph: [6.5, 8.0], colour: ['green'],
    tip: 'Grows planted or floating and soaks up nitrate fast. Happy in cooler and goldfish tanks.' }],
  ['Crinum calamistratum', ['african onion plant', 'crinum'], { level: 'easy', light: 'low', co2: 'no', where: 'background', growth: 'slow', temp: [22, 28], ph: [6.5, 8.0], colour: ['green'], bulb: true,
    tip: 'Very long, crinkled ribbon leaves from a bulb. Plant the bulb with its top above the substrate.' }],
  ['Rotala macrandra', ['giant red rotala'], { level: 'advanced', light: 'high', co2: 'needed', where: 'background', growth: 'medium', temp: [22, 28], ph: [6.0, 7.0], colour: ['red'],
    tip: 'A showpiece red stem plant. Needs strong light, CO₂ and steady fertiliser.' }],

  // Floating
  ['Amazon frogbit', ['frogbit', 'limnobium laevigatum'], { level: 'easy', light: 'medium', co2: 'no', where: 'floating', growth: 'fast', temp: [18, 28], ph: [6.0, 7.5], colour: ['green'],
    tip: 'Round floating leaves with long dangling roots. Bettas love resting under it. Keep the leaves dry on top.' }],
  ['Red root floater', ['phyllanthus fluitans'], { level: 'medium', light: 'high', co2: 'no', where: 'floating', growth: 'fast', temp: [20, 28], ph: [6.5, 7.5], colour: ['red'],
    tip: 'Leaves and roots turn red in strong light. Doesn\'t like splashy water.' }],
  ['Salvinia', ['salvinia minima', 'water spangles'], { level: 'easy', light: 'medium', co2: 'no', where: 'floating', growth: 'fast', temp: [20, 28], ph: [6.0, 7.5], colour: ['green'],
    tip: 'Small fuzzy floating leaves. Scoop some out each week so it doesn\'t block the light.' }],
  ['Water sprite', ['ceratopteris thalictroides', 'water fern'], { level: 'easy', light: 'medium', co2: 'no', where: 'floating', growth: 'fast', temp: [22, 28], ph: [6.0, 7.5], colour: ['green'], zones: ['floating', 'background'],
    tip: 'Grows floating or planted. Baby plants sprout from its leaves.' }],
  ['Duckweed', ['lemna minor'], { level: 'easy', light: 'low', co2: 'no', where: 'floating', growth: 'fast', temp: [15, 30], ph: [6.0, 7.5], colour: ['green'],
    tip: 'Grows extremely fast and is almost impossible to get rid of once it\'s in. Think twice!' }],
  ['Dwarf water lettuce', ['water lettuce', 'pistia stratiotes'], { level: 'easy', light: 'medium', co2: 'no', where: 'floating', growth: 'fast', temp: [20, 28], ph: [6.5, 7.5], colour: ['green'],
    tip: 'Velvety rosettes with long roots. Needs a gap under the lid and still water on top.' }],
  ['Riccia', ['riccia fluitans', 'crystalwort'], { level: 'medium', light: 'medium', co2: 'helps', where: 'floating', growth: 'fast', temp: [20, 28], ph: [6.0, 7.5], colour: ['green'],
    tip: 'Bright green floating mats. Can be tied down with mesh to make a carpet.' }],
];

const AQ_PLANT_LEVEL = { easy: 'Easy', medium: 'Medium', advanced: 'Advanced' };
const AQ_PLANT_LIGHT = { low: 'Low light', medium: 'Medium light', high: 'High light' };
const AQ_PLANT_CO2 = { no: 'Not needed', helps: 'Helps', needed: 'Needed' };
const AQ_PLANT_WHERE = { foreground: 'Foreground', midground: 'Midground', background: 'Background', floating: 'Floating', attach: 'Tie to wood or rock' };
const AQ_PLANT_GROWTH = { slow: 'Slow', medium: 'Medium', fast: 'Fast' };
const AQ_PLANT_COLOUR = { green: 'Green', red: 'Red', other: 'Other colours' };
const AQ_PLANT_ZONE = { foreground: 'Foreground', carpet: 'Carpeting', midground: 'Midground', background: 'Background', floating: 'Floating' };
const AQ_PLANT_METHOD = { rooted: 'Planted in substrate', attach: 'Tie to wood or rock', bulb: 'Grows from a bulb', floating: 'Floats' };

/** Colours it's usually seen in. */
function aqPlantColours(info) { return (info && info.colour) || ['green']; }
/** Where in the tank it's used: foreground / carpeting / midground / background / floating. */
function aqPlantZones(info) {
  const z = [...((info.zones || [info.where]).filter(x => x !== 'attach'))];
  if (info.carpet) z.splice(z.indexOf('foreground') + 1, 0, 'carpet');
  return z.length ? z : ['midground'];
}
/** How it's planted. */
function aqPlantMethod(info) { return info.where === 'attach' ? 'attach' : info.where === 'floating' ? 'floating' : info.bulb ? 'bulb' : 'rooted'; }

/** Every filter you can pick, by group (multi-select within a group = any of them; across groups = all). */
const AQ_PLANT_FILTER_GROUPS = [
  ['colour', 'Colour', AQ_PLANT_COLOUR, i => aqPlantColours(i)],
  ['zone', 'Location', AQ_PLANT_ZONE, i => aqPlantZones(i)],
  ['growth', 'Growth', AQ_PLANT_GROWTH, i => [i.growth]],
  ['level', 'Care level', AQ_PLANT_LEVEL, i => [i.level]],
  ['light', 'Light', AQ_PLANT_LIGHT, i => [i.light]],
  ['co2', 'CO₂', { no: 'Not needed', helps: 'Helps', needed: 'Needed' }, i => [i.co2]],
  ['method', 'Planting', AQ_PLANT_METHOD, i => [aqPlantMethod(i)]],
];

/** Does a plant pass the chosen filters? `filters` = { group: Set(values) }. */
function aqPlantMatches(info, filters) {
  return AQ_PLANT_FILTER_GROUPS.every(([g, , , get]) => {
    const want = filters && filters[g];
    return !want || !want.size || get(info).some(v => want.has(v));
  });
}

/** Plants split into labelled groups by one of the filter groups (a plant can sit in several), in the group's order. */
function aqPlantGroupBy(plants, by) {
  const g = AQ_PLANT_FILTER_GROUPS.find(x => x[0] === by);
  if (!g) return [[null, plants]];
  const [, , labels, get] = g;
  return Object.keys(labels).map(k => [labels[k], plants.filter(p => get(p[2]).includes(k))]).filter(([, l]) => l.length);
}

/** The guide entry for a plant name typed in a tank (name or alias, any case), or null. */
function aqMatchPlant(name) {
  const n = String(name || '').trim().toLowerCase();
  if (!n) return null;
  return AQ_PLANTS.find(p => p[0].toLowerCase() === n || p[1].includes(n))
    || AQ_PLANTS.find(p => n.includes(p[0].toLowerCase()) || p[1].some(a => a.length > 3 && n.includes(a)))
    || null;
}

// Plants that have a picture in images/plants/ (file = the name in lower case with dashes)
const AQ_PLANT_ART = new Set(['alternanthera-reineckii', 'amazon-frogbit', 'amazon-sword', 'ambulia', 'anubias-barteri', 'anubias-nana', 'aponogeton-crispus', 'bacopa-caroliniana', 'brazilian-pennywort', 'bucephalandra', 'cabomba', 'christmas-moss', 'cryptocoryne-parva', 'cryptocoryne-wendtii', 'duckweed', 'dwarf-baby-tears', 'dwarf-hairgrass', 'dwarf-sagittaria', 'hornwort', 'hygrophila-polysperma', 'java-fern', 'java-moss', 'ludwigia-repens', 'marimo-moss-ball', 'monte-carlo', 'pearlweed', 'pogostemon-helferi', 'red-root-floater', 'rotala-rotundifolia', 'salvinia', 'staurogyne-repens', 'tiger-lotus', 'vallisneria', 'water-sprite', 'water-wisteria', 'java-fern-windelov', 'weeping-moss', 'subwassertang', 'hygrophila-pinnatifida', 'dwarf-four-leaf-clover', 'pygmy-chain-sword', 'cryptocoryne-undulata', 'banana-plant', 'temple-plant', 'moneywort', 'anacharis', 'crinum-calamistratum', 'rotala-macrandra', 'dwarf-water-lettuce', 'riccia']);
const _aqPlantSlug = name => String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** The plant's picture (a guide entry or a typed name), or null. */
function aqPlantArt(pOrName) {
  const p = typeof pOrName === 'string' ? aqMatchPlant(pOrName) : pOrName;
  const slug = p && _aqPlantSlug(p[0]);
  return slug && AQ_PLANT_ART.has(slug) ? `images/plants/${slug}.webp` : null;
}

Object.assign(window, { AQ_PLANTS, AQ_PLANT_LEVEL, AQ_PLANT_LIGHT, AQ_PLANT_CO2, AQ_PLANT_WHERE, AQ_PLANT_GROWTH, AQ_PLANT_COLOUR, AQ_PLANT_ZONE, AQ_PLANT_METHOD, AQ_PLANT_FILTER_GROUPS,
  aqPlantColours, aqPlantZones, aqPlantMethod, aqPlantMatches, aqPlantGroupBy, AQ_PLANT_ART, aqMatchPlant, aqPlantArt });
