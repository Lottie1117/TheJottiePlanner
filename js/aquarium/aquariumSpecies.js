/**
 * Aquarium — Species guide
 * ─────────────────────────
 * Preferred water for common freshwater fish, shrimp and snails, used to
 * suggest a tank's ideal ranges from the fish living in it. Values are a
 * general hobby guide (pH, GH °dH, KH °dH, temperature °C) — individual
 * fish and local water vary, so suggestions are only ever applied by hand.
 *
 * Each entry: [name, [aliases], [phMin, phMax], [ghMin, ghMax], [khMin, khMax], [tempMin, tempMax]]
 */

const AQ_SPECIES = [
  // Tetras
  ['Neon tetra', ['neon'], [6.0, 7.0], [1, 10], [1, 6], [22, 26]],
  ['Cardinal tetra', ['cardinal'], [5.0, 7.0], [1, 6], [0, 4], [24, 29]],
  ['Black neon tetra', ['black neon'], [5.5, 7.5], [2, 12], [1, 6], [23, 27]],
  ['Ember tetra', ['ember'], [5.5, 7.0], [2, 10], [1, 6], [23, 28]],
  ['Black phantom tetra', ['phantom tetra', 'black phantom'], [6.0, 7.5], [2, 15], [1, 8], [22, 28]],
  ['Black skirt tetra', ['black widow tetra', 'black tetra'], [6.0, 7.5], [4, 15], [3, 8], [21, 27]],
  ['Serpae tetra', ['serpae'], [6.0, 7.5], [5, 15], [3, 8], [22, 27]],
  ['Rummy nose tetra', ['rummynose tetra', 'rummy nose', 'rummynose'], [5.5, 7.0], [2, 10], [1, 6], [24, 27]],
  ['Glowlight tetra', ['glowlight'], [6.0, 7.5], [4, 12], [2, 6], [23, 27]],
  ['Lemon tetra', [], [6.0, 7.5], [5, 15], [3, 8], [22, 28]],
  ['Congo tetra', [], [6.0, 7.5], [3, 15], [3, 8], [23, 27]],
  ['Bloodfin tetra', ['bloodfin'], [6.0, 8.0], [5, 20], [3, 10], [18, 26]],
  ['Diamond tetra', [], [6.0, 7.5], [4, 12], [2, 8], [23, 28]],
  ['X-ray tetra', ['xray tetra', 'pristella'], [6.0, 7.5], [5, 15], [3, 8], [22, 27]],
  ['Penguin tetra', ['hockey stick tetra'], [6.0, 7.5], [5, 15], [3, 8], [22, 28]],
  ['Bleeding heart tetra', [], [6.0, 7.5], [4, 12], [2, 6], [23, 28]],
  ['Silver tip tetra', [], [6.0, 7.5], [5, 15], [3, 8], [23, 28]],
  ['Head and tail light tetra', ['beacon tetra'], [6.0, 7.5], [5, 15], [3, 8], [22, 27]],
  ['Green neon tetra', ['green neon'], [5.0, 7.0], [1, 8], [0, 4], [24, 28]],
  ['Emperor tetra', [], [6.0, 7.5], [3, 12], [2, 8], [23, 27]],
  ['Buenos Aires tetra', [], [6.0, 8.0], [5, 20], [3, 10], [18, 28]],

  // Rasboras, danios, minnows
  ['Harlequin rasbora', ['harlequin'], [6.0, 7.5], [2, 12], [1, 6], [22, 27]],
  ['Chili rasbora', ['mosquito rasbora'], [5.0, 7.0], [1, 8], [0, 4], [22, 28]],
  ['Lambchop rasbora', ['espei rasbora'], [6.0, 7.5], [2, 12], [1, 6], [23, 28]],
  ['Celestial pearl danio', ['galaxy rasbora', 'cpd'], [6.5, 7.5], [5, 15], [2, 8], [20, 26]],
  ['Zebra danio', ['zebrafish', 'zebra fish', 'golden zebra danio', 'longfin zebra danio', 'longfin golden zebra danio', 'long fin zebra danio', 'longfin danio', 'gold zebra danio', 'glofish danio'], [6.5, 8.0], [5, 19], [3, 10], [18, 26]],
  ['Pearl danio', [], [6.5, 7.5], [5, 12], [3, 8], [20, 26]],
  ['Leopard danio', [], [6.5, 7.5], [5, 15], [3, 8], [20, 26]],
  ['White cloud mountain minnow', ['white cloud', 'white clouds'], [6.5, 8.0], [5, 19], [3, 10], [14, 22]],
  ['Kubotai rasbora', ['neon green rasbora', 'kubotai'], [6.0, 7.5], [2, 10], [1, 6], [22, 27]],
  ['Scissortail rasbora', ['scissortail', 'scissor tail rasbora'], [6.0, 7.5], [2, 12], [1, 6], [23, 28]],
  ['Glowlight danio', ['choprae danio', 'choprai danio'], [6.5, 7.5], [5, 12], [3, 8], [20, 26]],

  // Barbs
  ['Cherry barb', [], [6.0, 7.5], [4, 15], [3, 8], [22, 27]],
  ['Tiger barb', [], [6.0, 7.5], [5, 19], [3, 8], [21, 27]],
  ['Gold barb', [], [6.0, 8.0], [5, 19], [3, 10], [18, 25]],
  ['Rosy barb', [], [6.5, 8.0], [5, 19], [3, 10], [18, 25]],
  ['Odessa barb', [], [6.5, 7.5], [5, 15], [3, 8], [20, 26]],
  ['Denison barb', ['roseline shark', 'red line torpedo barb'], [6.5, 7.8], [5, 20], [3, 10], [18, 25]],
  ['Black ruby barb', ['purple headed barb'], [6.0, 7.5], [4, 15], [3, 8], [22, 26]],
  ['Checker barb', ['checkerboard barb'], [6.0, 7.0], [4, 12], [2, 6], [22, 26]],

  // Livebearers
  ['Guppy', ['fancy guppy'], [7.0, 8.0], [8, 20], [6, 12], [22, 28]],
  ['Endler', ["endler's livebearer", 'endlers livebearer', 'endlers'], [7.0, 8.5], [10, 25], [8, 15], [22, 28]],
  ['Molly', ['black molly', 'sailfin molly', 'dalmatian molly', 'balloon molly'], [7.5, 8.5], [10, 25], [10, 15], [24, 28]],
  ['Platy', ['platies', 'mickey mouse platy', 'variatus platy'], [7.0, 8.2], [10, 25], [8, 15], [20, 26]],
  ['Swordtail', [], [7.0, 8.2], [10, 25], [8, 15], [22, 28]],

  // Bettas & gouramis
  ['Betta', ['siamese fighting fish', 'fighting fish', 'betta splendens'], [6.0, 7.5], [5, 15], [3, 8], [24, 28]],
  ['Dwarf gourami', ['flame gourami', 'powder blue gourami'], [6.0, 7.5], [4, 15], [3, 8], [24, 28]],
  ['Honey gourami', [], [6.0, 7.5], [4, 15], [3, 8], [23, 28]],
  ['Pearl gourami', [], [6.0, 7.5], [5, 15], [3, 8], [24, 28]],
  ['Sparkling gourami', ['pygmy gourami'], [6.0, 7.5], [4, 12], [2, 8], [24, 28]],
  ['Blue gourami', ['three spot gourami', 'gold gourami', 'opaline gourami'], [6.0, 8.0], [5, 19], [3, 10], [22, 27]],
  ['Kissing gourami', [], [6.5, 8.0], [5, 19], [3, 10], [22, 28]],
  ['Paradise fish', [], [6.0, 8.0], [5, 19], [3, 10], [16, 26]],

  // Catfish, loaches & algae eaters
  ['Corydoras', ['cory', 'corys', 'cories', 'bronze corydoras', 'peppered corydoras', 'panda corydoras', 'albino corydoras', 'julii corydoras'], [6.0, 7.5], [2, 15], [2, 8], [22, 26]],
  ['Sterbai corydoras', ['sterbai cory', 'sterbai'], [6.0, 7.5], [2, 15], [2, 8], [24, 28]],
  ['Pygmy corydoras', ['pygmy cory'], [6.0, 7.5], [2, 12], [2, 6], [22, 26]],
  ['Bristlenose pleco', ['bristlenose', 'bristlenose plec', 'bn pleco', 'ancistrus'], [6.5, 7.5], [2, 20], [3, 10], [22, 27]],
  ['Common pleco', ['pleco', 'plec', 'sailfin pleco'], [6.5, 7.5], [5, 20], [3, 10], [22, 28]],
  ['Otocinclus', ['oto', 'otos', 'otto', 'ottos'], [6.0, 7.5], [2, 15], [2, 8], [21, 26]],
  ['Kuhli loach', ['kuhli', 'coolie loach'], [5.5, 7.0], [2, 10], [1, 5], [24, 28]],
  ['Clown loach', [], [6.0, 7.5], [5, 12], [3, 8], [25, 30]],
  ['Hillstream loach', ['hill stream loach', 'reticulated hillstream loach'], [6.5, 7.5], [5, 15], [3, 8], [18, 24]],
  ['Dojo loach', ['weather loach'], [6.5, 8.0], [5, 18], [3, 10], [10, 25]],
  ['Siamese algae eater', ['sae'], [6.5, 7.5], [5, 15], [3, 8], [24, 26]],
  ['Glass catfish', ['ghost catfish'], [6.5, 7.5], [5, 15], [3, 8], [24, 28]],
  ['Pictus catfish', ['pictus'], [6.5, 7.5], [5, 15], [3, 8], [22, 27]],
  ['Upside-down catfish', ['upside down catfish'], [6.0, 7.5], [4, 15], [3, 8], [22, 27]],
  ['Clown pleco', ['panaqolus'], [6.5, 7.5], [2, 15], [2, 8], [23, 28]],
  ['Rubber lip pleco', ['rubber lip', 'rubberlip pleco', 'bulldog pleco'], [6.5, 8.0], [5, 18], [3, 10], [22, 27]],
  ['Yoyo loach', ['yo-yo loach', 'pakistani loach'], [6.0, 7.5], [5, 12], [3, 8], [24, 28]],
  ['Zebra loach', [], [6.5, 7.5], [5, 12], [3, 8], [23, 27]],
  ['Chinese algae eater', ['golden algae eater', 'cae'], [6.5, 7.5], [5, 15], [3, 8], [22, 28]],
  ['Rainbow shark', ['albino rainbow shark', 'red fin shark'], [6.5, 7.5], [5, 15], [3, 8], [23, 27]],

  // Cichlids
  ['Angelfish', ['angel fish', 'freshwater angelfish'], [6.0, 7.5], [3, 12], [3, 8], [24, 30]],
  ['Discus', [], [5.5, 7.0], [1, 8], [0, 4], [28, 31]],
  ['German blue ram', ['blue ram', 'ram cichlid', 'ram'], [5.0, 7.0], [1, 6], [0, 4], [27, 30]],
  ['Bolivian ram', [], [6.0, 7.5], [2, 12], [2, 6], [23, 27]],
  ['Apistogramma', ['apisto', 'cockatoo cichlid', 'agassizii'], [5.0, 7.0], [1, 10], [0, 4], [24, 28]],
  ['Kribensis', ['krib', 'kribs'], [6.0, 7.5], [5, 15], [3, 8], [24, 27]],
  ['Convict cichlid', ['convict'], [6.5, 8.0], [6, 20], [5, 12], [22, 27]],
  ['Firemouth cichlid', ['firemouth'], [6.5, 8.0], [5, 18], [4, 10], [24, 28]],
  ['Oscar', [], [6.0, 7.5], [5, 15], [3, 10], [22, 27]],
  ['African cichlid', ['mbuna', 'electric yellow', 'yellow lab', 'demasoni', 'peacock cichlid', 'malawi cichlid'], [7.8, 8.6], [10, 20], [10, 18], [24, 28]],
  ['Electric blue acara', ['blue acara', 'eba'], [6.5, 7.5], [5, 15], [3, 8], [23, 28]],

  // Others
  ['Goldfish', ['fancy goldfish', 'common goldfish', 'comet', 'shubunkin', 'oranda', 'ryukin', 'fantail'], [7.0, 8.0], [5, 19], [4, 12], [10, 24]],
  ['Hatchetfish', ['hatchet fish', 'marbled hatchetfish'], [6.0, 7.0], [2, 12], [1, 6], [24, 28]],
  ['Pencilfish', ['pencil fish'], [5.5, 7.0], [2, 10], [1, 5], [24, 28]],
  ['Boesemani rainbowfish', ['boesemani', 'bosemani rainbow'], [7.0, 8.0], [8, 20], [5, 12], [23, 28]],
  ['Dwarf neon rainbowfish', ['neon rainbowfish', 'praecox rainbowfish', 'praecox'], [6.5, 7.5], [5, 15], [3, 8], [24, 28]],
  ['Rainbowfish', ['rainbow fish'], [7.0, 8.0], [8, 20], [5, 12], [23, 28]],
  ['Pea puffer', ['dwarf puffer', 'pea pufferfish'], [6.5, 8.0], [5, 15], [3, 10], [24, 28]],
  ['Killifish', ['killi', 'killies'], [6.0, 7.0], [4, 12], [2, 6], [22, 26]],
  ['Bumblebee goby', ['bumble bee goby'], [7.0, 8.5], [10, 20], [8, 15], [24, 28]],
  ['Threadfin rainbowfish', ['threadfin rainbow', 'iriatherina'], [6.0, 7.5], [4, 12], [2, 8], [24, 29]],
  ['Forktail blue-eye', ['forktail rainbowfish', 'furcatus', 'blue eye'], [7.0, 8.0], [6, 15], [4, 10], [24, 28]],
  ['Spotted blue-eye', ['gertrudae', 'pseudomugil gertrudae', 'gertrude\'s blue-eye', 'spotted blue eye', 'gertrudes blue eye'], [6.0, 7.5], [2, 12], [1, 6], [22, 28]],
  ['Medaka', ['ricefish', 'japanese ricefish'], [7.0, 8.0], [6, 15], [4, 10], [18, 26]],

  // Shrimp & snails
  ['Cherry shrimp', ['red cherry shrimp', 'neocaridina', 'blue dream shrimp', 'blue velvet shrimp', 'yellow shrimp', 'rcs'], [6.5, 8.0], [6, 15], [3, 8], [18, 26]],
  ['Amano shrimp', ['amano'], [6.5, 7.5], [6, 15], [3, 8], [20, 27]],
  ['Ghost shrimp', ['glass shrimp'], [7.0, 8.0], [5, 15], [3, 10], [20, 28]],
  ['Crystal red shrimp', ['crystal shrimp', 'caridina', 'crs', 'bee shrimp'], [5.8, 6.8], [4, 6], [0, 2], [20, 24]],
  ['Nerite snail', ['nerite'], [7.0, 8.5], [6, 20], [4, 12], [22, 28]],
  ['Mystery snail', ['apple snail'], [7.0, 8.0], [8, 18], [5, 12], [20, 28]],
  ['Ramshorn snail', ['ramshorn', 'rams horn snail'], [7.0, 8.0], [6, 18], [4, 12], [18, 27]],
  ['Bamboo shrimp', ['wood shrimp', 'singapore flower shrimp'], [6.5, 7.5], [3, 15], [3, 8], [22, 27]],
  ['Giant African fan shrimp', ['vampire shrimp', 'african fan shrimp', 'gabon shrimp', 'blue rhino shrimp', 'viper shrimp', 'atya gabonensis'], [6.5, 7.8], [6, 20], [3, 10], [23, 28]],
  ['Malaysian trumpet snail', ['trumpet snail', 'mts'], [7.0, 8.0], [6, 18], [4, 12], [20, 28]],
  ['Assassin snail', ['assassin'], [7.0, 8.0], [8, 18], [5, 12], [22, 28]],
  ['Dwarf orange crayfish', ['cpo', 'cpo crayfish', 'mexican dwarf crayfish', 'orange crayfish'], [7.0, 8.0], [6, 18], [4, 12], [20, 26]],
];

const AQ_SUGGEST_PARAMS = [
  { id: 'ph', idx: 2, label: 'pH', unit: '' },
  { id: 'gh', idx: 3, label: 'GH', unit: '°dH' },
  { id: 'kh', idx: 4, label: 'KH', unit: '°dH' },
  { id: 'temp', idx: 5, label: 'Temp', unit: '°C' },
];

function _aqNorm(s) {
  return String(s || '').toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()
    .split(' ').map(w => w.length > 3 ? w.replace(/(es|s)$/, '') : w).join(' ');
}

// Every name/alias, normalised, longest first so "black neon tetra" beats "neon"
const _AQ_KEYS = AQ_SPECIES.flatMap(sp => [sp[0], ...sp[1]].map(k => ({ key: _aqNorm(k), sp })))
  .sort((a, b) => b.key.length - a.key.length);

/** The guide entry for a fish name the user typed, or null. */
function aqMatchSpecies(name) {
  const n = ' ' + _aqNorm(name) + ' ';
  if (!n.trim()) return null;
  const hit = _AQ_KEYS.find(k => n.includes(' ' + k.key + ' '));
  return hit ? hit.sp : null;
}

/**
 * Suggested pH/GH/KH/temp from a tank's fish: the range every matched
 * species shares. Returns { matched, unknown, ranges: {id: [lo, hi]}, conflicts: [{param, low, high}] }.
 */
function aqSuggestRanges(tank) {
  const fish = ((tank && tank.fish) || []).filter(f => f.name && (Number(f.qty) || 0) > 0);
  const matched = [], unknown = [];
  fish.forEach(f => {
    const sp = aqMatchSpecies(f.name);
    if (sp) matched.push({ name: f.name, qty: f.qty, sp }); else unknown.push(f.name);
  });
  const ranges = {}, conflicts = [];
  if (matched.length) {
    AQ_SUGGEST_PARAMS.forEach(p => {
      const lo = Math.max(...matched.map(m => m.sp[p.idx][0]));
      const hi = Math.min(...matched.map(m => m.sp[p.idx][1]));
      if (lo <= hi) { ranges[p.id] = [lo, hi]; return; }
      // No overlap: name the fish wanting the lowest maximum vs the highest minimum
      const low = matched.reduce((a, b) => b.sp[p.idx][1] < a.sp[p.idx][1] ? b : a);
      const high = matched.reduce((a, b) => b.sp[p.idx][0] > a.sp[p.idx][0] ? b : a);
      conflicts.push({ param: p, low, high });
    });
  }
  return { matched, unknown, ranges, conflicts };
}

// Illustrations in images/fish/ (house style, transparent background), by guide name.
const AQ_FISH_ART = {
  'Neon tetra': 'neon-tetra', 'Black phantom tetra': 'black-phantom-tetra', 'Betta': 'betta', 'Guppy': 'guppy',
  'Corydoras': 'corydoras', 'Zebra danio': 'zebra-danio', 'Goldfish': 'goldfish', 'Bristlenose pleco': 'bristlenose-pleco',
  'Blue gourami': 'opaline-gourami', 'Cherry shrimp': 'cherry-shrimp', 'Celestial pearl danio': 'celestial-pearl-danio',
  'Amano shrimp': 'amano-shrimp', 'Hillstream loach': 'hillstream-loach',
  'Cardinal tetra': 'cardinal-tetra', 'Ember tetra': 'ember-tetra', 'Harlequin rasbora': 'harlequin-rasbora',
  'Rummy nose tetra': 'rummy-nose-tetra', 'Cherry barb': 'cherry-barb', 'White cloud mountain minnow': 'white-cloud-minnow',
  'Platy': 'platy', 'Molly': 'molly', 'Glowlight tetra': 'glowlight-tetra', 'Swordtail': 'swordtail',
  'Black neon tetra': 'black-neon-tetra', 'Black skirt tetra': 'black-skirt-tetra', 'Bloodfin tetra': 'bloodfin-tetra',
  'Lemon tetra': 'lemon-tetra', 'Serpae tetra': 'serpae-tetra', 'Tiger barb': 'tiger-barb', 'Rosy barb': 'rosy-barb', 'Endler': 'endler', 'X-ray tetra': 'x-ray-tetra',
  'Clown loach': 'clown-loach', 'German blue ram': 'german-blue-ram', 'Kuhli loach': 'kuhli-loach',
  'Angelfish': 'angelfish', 'Pea puffer': 'pea-puffer', 'Dwarf gourami': 'dwarf-gourami', 'Honey gourami': 'honey-gourami',
  'Otocinclus': 'otocinclus', 'Chili rasbora': 'chili-rasbora', 'Nerite snail': 'nerite-snail',
  'Green neon tetra': 'green-neon-tetra', 'Emperor tetra': 'emperor-tetra', 'Buenos Aires tetra': 'buenos-aires-tetra', 'Kubotai rasbora': 'kubotai-rasbora', 'Scissortail rasbora': 'scissortail-rasbora', 'Glowlight danio': 'glowlight-danio', 'Black ruby barb': 'black-ruby-barb', 'Checker barb': 'checker-barb', 'Clown pleco': 'clown-pleco', 'Rubber lip pleco': 'rubber-lip-pleco', 'Yoyo loach': 'yoyo-loach', 'Zebra loach': 'zebra-loach', 'Chinese algae eater': 'chinese-algae-eater', 'Rainbow shark': 'rainbow-shark', 'Electric blue acara': 'electric-blue-acara', 'Bumblebee goby': 'bumblebee-goby', 'Threadfin rainbowfish': 'threadfin-rainbowfish', 'Forktail blue-eye': 'forktail-blue-eye', 'Spotted blue-eye': 'spotted-blue-eye', 'Medaka': 'medaka', 'Bamboo shrimp': 'bamboo-shrimp', 'Giant African fan shrimp': 'giant-african-fan-shrimp', 'Malaysian trumpet snail': 'malaysian-trumpet-snail', 'Assassin snail': 'assassin-snail', 'Dwarf orange crayfish': 'dwarf-orange-crayfish',

};

// Colour variants (same drawing, recoloured): [id, label]. The first is the default picture;
// the others are images/fish/<file>--<id>.webp. Only list ones whose pictures exist.
const AQ_FISH_VARIANTS = {
  'Blue gourami': [['opaline', 'Opaline'], ['blue', 'Blue'], ['gold', 'Gold'], ['platinum', 'Platinum'], ['lavender', 'Lavender']],
  'Zebra danio': [['standard', 'Standard'], ['golden', 'Golden'], ['longfin', 'Longfin'], ['longfin-golden', 'Longfin golden']],
  'Betta': [['red', 'Red'], ['blue', 'Blue'], ['black', 'Black'], ['white', 'White'], ['yellow', 'Yellow'], ['koi', 'Koi'], ['mustard', 'Mustard gas'], ['pink', 'Pastel pink']],
};

/** A species' colour variants ([[id, label], …]), or [] when it has just the one picture. */
function aqSpeciesVariants(spOrName) {
  const sp = typeof spOrName === 'string' ? aqMatchSpecies(spOrName) : spOrName;
  const v = sp && AQ_FISH_VARIANTS[sp[0]];
  return v && v.length > 1 ? v : [];
}
function aqVariantLabel(spOrName, variant) {
  const v = aqSpeciesVariants(spOrName);
  return (v.find(x => x[0] === variant) || v[0] || [])[1] || '';
}

/** Image path for a guide entry (or a fish name the user typed), in a colour variant if given; or null. */
function aqSpeciesArt(spOrName, variant) {
  const sp = typeof spOrName === 'string' ? aqMatchSpecies(spOrName) : spOrName;
  const file = sp && AQ_FISH_ART[sp[0]];
  if (!file) return null;
  const v = aqSpeciesVariants(sp);
  return variant && v.some(x => x[0] === variant) && variant !== v[0][0]
    ? `images/fish/${file}--${variant}.webp` : `images/fish/${file}.webp`;
}

window.AQ_SPECIES = AQ_SPECIES;
window.aqSpeciesArt = aqSpeciesArt;
window.aqSpeciesVariants = aqSpeciesVariants;
window.aqVariantLabel = aqVariantLabel;
window.AQ_FISH_VARIANTS = AQ_FISH_VARIANTS;
window.AQ_SUGGEST_PARAMS = AQ_SUGGEST_PARAMS;
window.aqMatchSpecies = aqMatchSpecies;
window.aqSuggestRanges = aqSuggestRanges;
