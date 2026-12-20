#!/usr/bin/env node
/**
 * Generate fish-guide illustrations with Google's Gemini image model (Vertex AI),
 * all in one house style, using the smiling celestial pearl danio in
 * scripts/fish-style/reference.webp as the style reference.
 *
 * Run from Cloud Shell (already signed in as you — no API key needed):
 *   gcloud services enable aiplatform.googleapis.com     (once)
 *   node scripts/generate-fish-images.mjs                 (all fish below)
 *   node scripts/generate-fish-images.mjs --batch 2       (one batch: 1 = first 10, 2 = glass + Amano, 3 = next 10, 4 = swordtail + 9 more, 5 = tiger barb + 10 more, 7 = new guide species, 8 = giant African fan shrimp, 9 = spotted blue-eye)
 *   node scripts/generate-fish-images.mjs --only betta    (one fish, by file name)
 *   node scripts/generate-fish-images.mjs --force         (redo ones that already exist)
 *   node scripts/generate-fish-images.mjs --parallel 2    (how many to draw at once; default 1)
 *   node scripts/generate-fish-images.mjs --variants betta (colour variants of an existing picture)
 *   node scripts/generate-fish-images.mjs --no-wiki       (don't fetch Wikipedia reference photos)
 *   node scripts/generate-fish-images.mjs --plants --batch 1   (plant pictures → images/plants/, zipped to plants-new.zip)
 *   node scripts/generate-fish-images.mjs --hardscape          (wood and rock → images/hardscape/, zipped to hardscape-new.zip)
 *   node scripts/generate-fish-images.mjs --model <id> --location <region>
 *
 * For a fish that keeps coming out wrong, put a real photo of it in
 * scripts/fish-refs/<file>.jpg (e.g. corydoras.jpg). It's used for body shape
 * and markings only, and that folder is never committed.
 *
 * Without your own photo, the script fetches the species' main photo from
 * Wikipedia / Wikimedia Commons (free-licence images) into scripts/fish-refs/wiki/
 * and uses that as the anatomy reference. Check them there; delete a bad one
 * and save your own instead. Turn this off with --no-wiki.
 *
 * Images are saved to images/fish/<file>.png. Review them, redo any that look
 * wrong with --only <file> --force, then zip and download:
 *   zip -r fish.zip images/fish && cloudshell download fish.zip
 * scripts/cutout-images.py turns them into the app's transparent WebPs.
 *
 * Or run it from GitHub instead (no Cloud Shell needed): Actions → "Generate images"
 * (it can take a small anatomy photo as base64 for one fish, used for that run only)
 * → Run workflow (.github/workflows/generate-images.yml).
 */
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (name, def) => { const i = process.argv.indexOf('--' + name); return i > -1 ? process.argv[i + 1] : def; };
const PROJECT = arg('project', 'jottieplans');
const LOCATION = arg('location', 'global');
const MODEL = arg('model', 'gemini-2.5-flash-image');
const ONLY = arg('only', null);
const BATCH = arg('batch', null);   // --batch 2 = only that batch
const FORCE = process.argv.includes('--force');
const WIKI = !process.argv.includes('--no-wiki');

// ── The house style ─────────────────────────────────────────────────
const STYLE = `
Create ONE illustration of a single aquarium animal in EXACTLY the same art style as the reference image
(a smiling celestial pearl danio). Match its look as closely as possible — line weight, colouring, eye, smile,
blush and texture — so that the whole set looks like one illustrator drew it.

ART STYLE (copy the reference):
- Cute, friendly storybook / sticker illustration drawn with soft coloured pencils and gouache on paper, with a
  visible fine pencil-grain texture across all the colour. Not a photo, not realistic, not flat vector.
- BOLD, smooth, even outline in warm reddish-brown (not black) around the body and around every fin, like the
  reference — clearly visible at small sizes.
- Simplified, slightly rounded, chubby-but-accurate body shape. Strict side profile facing RIGHT (unless the
  subject notes give a different VIEW), whole animal visible, level, centred, filling about 80% of the image width.
- RICH, saturated, warm colours with soft gradients (like the reference's deep indigo and glowing orange), lighter
  towards the belly; markings painted as clean, simple shapes.
- Fins: opaque-to-semi-translucent with clear, evenly spaced fin-ray lines drawn in a slightly darker tone of the
  fin colour, and the species' fin markings as simple bold shapes.
- THE FACE (most important): a BIG, round, glossy cartoon eye — dark brown/black pupil filling most of the eye,
  a thin warm amber ring, one large white catch-light top-right plus one tiny one below; a small gentle curved
  SMILE (unless the subject notes below say otherwise); a soft round rose-pink cheek blush just behind the eye; the gill line as one soft curve.
- Soft even lighting. No cast shadow, no drop shadow.

BACKGROUND: plain solid pure WHITE (#FFFFFF) only — never black, never dark, never coloured. No checkerboard, no transparency grid, no water, no plants,
no gravel, no bubbles, no border, no frame, no text, no labels, no watermark.

ACCURACY: the species' real body shape, fin shapes, fin count, markings and colours must still be correct and
instantly recognisable to an expert fishkeeper — cute, but true to life. Take ONLY the art style from the
reference; never copy its species, spots or colours.`.trim();

// ── The fish (file name, species, what it must look like) ──────────
const FISH = [
  ['neon-tetra', 'Neon tetra (Paracheirodon innesi)',
    'Small slim torpedo-shaped tetra. A vivid iridescent electric-blue stripe runs from the eye to the adipose fin; below it, bright red covers ONLY the rear half of the lower body, from mid-body to the tail base; silvery-white belly at the front. Clear, nearly colourless fins.'],
  ['betta', 'Betta / Siamese fighting fish (Betta splendens), male veiltail',
    'Male veiltail betta: deep red body with a blue iridescent sheen on the scales, very long flowing drooping tail fin, tall flowing dorsal fin and long flowing anal fin all in rich red with blue edges and fine rays. Upturned mouth, slender body, long thin pelvic fins.'],
  ['guppy', 'Male fancy guppy (Poecilia reticulata)',
    'Small slender male guppy with a large fan/delta tail that is longer than the body, patterned in orange, blue and black; body pale silvery-olive with iridescent blue and orange spots; small colourful dorsal fin.'],
  ['corydoras', 'Bronze corydoras catfish (Corydoras aeneus)',
    'A small, sturdy armoured catfish with an arched back, a tall triangular dorsal fin with a stiff first spine, a flat underside, a rounded head, a small adipose fin and a forked tail. NO SMILE on this fish: instead draw a small, simple rounded mouth right at the tip of the snout (keep the big friendly eye and the cheek blush). BARBELS — draw them like a little MOUSTACHE: two pairs of short, fleshy whiskers that sprout from that MOUTH, at its upper lip and corners, poking FORWARDS out in front of the face (ahead of the snout) and curling gently downwards at their tips. They must visibly start AT THE MOUTH. The chin and throat are smooth and bare — NOTHING hangs down from under the chin or throat, and no whiskers point straight down. Metallic bronze-tan body with a broad iridescent green-teal sheen along the flank, the bony plates shown as neat vertical seams along the side, pinkish-cream belly.'],
  ['cherry-shrimp', 'Red cherry shrimp (Neocaridina davidi)',
    'A small freshwater SHRIMP, not a fish (give it the same big friendly eye and smile style, adapted to a shrimp): bright cherry-red body that is slightly see-through, with a few paler speckles, curved segmented abdomen and fan tail, long thin antennae swept back, small walking legs and swimmerets underneath, small dark eyes on short stalks. Keep the same painted style and outline.'],
  ['zebra-danio', 'Zebra danio (Danio rerio)',
    'Slim, long, torpedo-shaped little fish. Its pattern is ONLY HORIZONTAL stripes running lengthways from the gill to the tail — about five thin, even, parallel lines of deep blue alternating with pale silvery-gold, like a pin-striped zebra lying on its side. There are NO vertical bars or bands at all. The stripes continue straight along into the middle of the tail fin, and the anal fin is striped lengthways too. Small dorsal fin, forked tail.'],
  ['goldfish', 'Fancy goldfish, fantail (Carassius auratus)',
    'Fantail goldfish: short, round, egg-shaped body in rich glowing orange. Its tail is a DOUBLE tail — two separate tail fins side by side, so you clearly see a large split, fanned tail with four rounded flowing lobes spreading out behind it. Tall dorsal fin; paired pelvic fins and a DOUBLE anal fin; all fins orange fading to paler translucent edges.'],
  ['opaline-gourami', 'Opaline gourami (three-spot gourami colour form, Trichogaster trichopterus)',
    'Oval, laterally compressed gourami with a pointed snout. The body is mostly pale SILVERY-WHITE with a soft pearly, opalescent sheen and only a faint icy pale-blue tint — NOT deep or saturated blue. Over it, a few soft irregular slate-blue / charcoal-blue marbled bars and blotches across the flank (darker but small and scattered, more on the back half). The PELVIC FEELERS are TWO VERY THIN, thread-like, WHITE filaments — as thin as a fine thread — starting just behind the gill cover and trailing back and down, LONGER THAN HALF THE BODY. Small pointed dorsal fin; a very long anal fin running from the belly to the tail; dorsal, anal and tail fins translucent pale silver-blue covered in tiny glittering pale-turquoise dots.'],
  ['black-phantom-tetra', 'Black phantom tetra (Hyphessobrycon megalopterus), male',
    'Deep-bodied, diamond-shaped tetra with a smoky silvery-grey body that has a soft lavender-violet sheen. Just behind the gill cover there is ONE bold black SHOULDER PATCH shaped like an upright tear-drop or dash — taller than it is wide, roughly as tall as the eye is wide, clearly visible (not a tiny dot, not a big blotch, not a full stripe). The patch is surrounded by a glowing IRIDESCENT ELECTRIC-BLUE halo / shimmer, brightest on either side of it, fading softly into the grey body. Very tall, sail-like jet-black dorsal fin with fine rays; a large black anal fin; black pelvic fins; small adipose fin; the forked tail is smoky dark grey to black.'],
  ['bristlenose-pleco', 'Bristlenose pleco (Ancistrus sp.)',
    'Armoured suckermouth catfish with a broad, flattened head and a flat belly; a very dark, near-black charcoal body covered in small crisp WHITE spots (not olive, not gold). Soft, fleshy branching BRISTLES grow from the TOP of the snout and around the upper lip, at the front of the face above and beside the smiling mouth — NOT under the chin or throat. The round sucker mouth sits low at the front of the snout, with two short barbels at its corners. Large spiny sail-like dorsal fin; wide spiny pectoral fins; small adipose fin; tail fin with a pale edge.'],
];

// Seen from the front of the tank, clinging to the glass (for the living tank)
const GLASS_VIEW = 'VIEW: NOT a side view. Show the animal from the front of the aquarium, looking straight through the glass at its UNDERSIDE while it clings flat against the glass: head pointing UP at the top of the image, tail hanging DOWN, fins spread out flat and symmetrical left and right. From underneath, the eyes are hidden: draw NO EYES at all (this overrides the big-eye face rule). Keep it cute with a soft rose-pink blush on either side of the mouth.';

// Batch 6: redraws and stragglers. Run: --batch 6
FISH.push(
  ['celestial-pearl-danio', 'Celestial pearl danio (Danio margaritatus)',
    'A TINY, slim, slightly deep-bellied little fish. The body is a dark slate blue-grey covered all over in small round PEARLY gold-cream spots (like a starry night sky). The belly and throat are warm orange-red. The dorsal fin and the anal fin each have two or three thin bold BLACK and bright ORANGE-RED stripes running along them, with clear edges. The pelvic fins are orange-red with a white tip. The tail fin is clear with an orange-red and black band at the top and bottom edges near the base. Small rounded head.', { batch: 6 }],
);

// Batch 2: suckers on glass + Amano shrimp. Run: --batch 2
FISH.push(
  ['hillstream-loach', 'Spotted hillstream loach (Sewellia lineolata)',
    'NOT a catfish or pleco shape. A very flat, low-profile loach, almost like a tiny stingray hugging a rock: seen at a slight angle from above so the wide, flat fin skirt shows. A flat, low-profile loach built to cling to rocks: broad rounded head, flat belly, body widest at the front and tapering to the tail. Colour is BLACK AND WHITE ONLY — no orange, gold or yellow: a deep charcoal-black body covered all over in small round white / pale cream dots, smaller dots on the head. Broad, flat pectoral and pelvic fins spread sideways at belly level, dark with fine pale dots and thin pale edges. Small mouth on the underside. Tail dark with a few pale bands. Seen from the side, lying flat as if resting on a rock.', { batch: 2 }],
  ['hillstream-loach-glass', 'Spotted hillstream loach (Sewellia lineolata), clinging to the aquarium glass',
    GLASS_VIEW + ' Colour is BLACK AND WHITE ONLY — no orange, gold or yellow. The loach is a flat, rounded shape like a small dark pebble with wings: a rounded head at the top with a small, pale, round sucker mouth on its underside; the broad pectoral fins spread out wide to each side and the pelvic fins below them, all flat against the glass, charcoal-black with fine pale fin rays and thin pale edges; a deep charcoal-black belly and body dotted all over with small white dots; a slender dark tail with a few pale bands hanging straight down.', { batch: 2 }],
  ['bristlenose-pleco-glass', 'Bristlenose pleco (Ancistrus sp.), clinging to the aquarium glass',
    GLASS_VIEW + ' DARK colouring: a near-black, very dark charcoal-brown body covered in small crisp WHITE spots (not gold, not orange). Seen from below: a broad, flat head at the top with a big round, pale cream sucker-disc mouth (a cute open "O" shape) and short fleshy bristles around the snout; large spiny pectoral fins spread out left and right, dark with white spots; smaller pelvic fins below them; a slender dark spotted tail hanging straight down.', { batch: 2 }],
  ['amano-shrimp', 'Amano shrimp (Caridina multidentata)',
    'A freshwater SHRIMP, not a fish (give it the same big friendly eye and smile style, adapted to a shrimp). Bigger and sturdier than a cherry shrimp. Mostly clear, slightly grey-green see-through body with rows of small reddish-brown dots and short dashes along each side, and a pale cream stripe along the top of the back. Curved segmented abdomen with a fan tail, long thin antennae swept back, small feeding fans at the front, walking legs and swimmerets underneath, small dark eyes on short stalks.', { batch: 2 }],
);

// Batch 3: simple species — side-on, no unusual features. Run: --batch 3
FISH.push(
  ['cardinal-tetra', 'Cardinal tetra (Paracheirodon axelrodi)',
    'Small slim tetra. The BACK above the blue stripe is very pale, light silvery-blue and almost SEE-THROUGH (glassy, translucent) — NOT dark, NOT brown, NOT red. A vivid iridescent electric-blue stripe runs from the eye to the tail base. BELOW the blue stripe, bright red covers the whole lower half of the body from just behind the gill all the way to the tail. A thin silvery-white belly line at the very bottom. Clear, see-through fins.', { batch: 3 }],
  ['ember-tetra', 'Ember tetra (Hyphessobrycon amandae)',
    'Tiny, slightly deep-bodied tetra, glowing translucent orange-red all over like an ember, a little brighter towards the back. A tall, POINTED triangular dorsal fin (a sharp peak, not rounded). Fins orange with clear edges; small adipose fin; forked tail.', { batch: 3 }],
  ['harlequin-rasbora', 'Harlequin rasbora (Trigonostigma heteromorpha)',
    'Flat-sided, diamond-shaped little fish with a shiny copper-orange body and a soft lavender-pink sheen low on the front half of the flank. THE BLACK PATCH: it starts HALFWAY along the body (directly under the dorsal fin) with a straight vertical front edge, and sits in the MIDDLE of the body height — there is a clear band of ORANGE ABOVE it (along the back) and a band of ORANGE BELOW it (along the belly), so the black never touches the top or bottom outline. From that front edge it tapers back into a thin point that ends on the tail stem just before the tail fin. FINS: the dorsal fin is tall and sharply POINTED (a narrow peak). Every fin is orange at its base and fades into clear / see-through towards its tips. The deeply forked TAIL FIN is mostly CLEAR and see-through, with orange only along its long top edge and long bottom edge.',
    { batch: 3 }],
  ['rummy-nose-tetra', 'Rummy nose tetra (Hemigrammus rhodostomus)',
    'Slim, silvery tetra with a bright cherry-red head and nose. Its tail fin has bold HORIZONTAL stripes: three black bars with white between them. Other fins clear.', { batch: 3 }],
  ['cherry-barb', 'Cherry barb, male (Puntius titteya)',
    'Small torpedo-shaped barb, deep cherry-red all over, darker along the back, with a faint darker line along the side. Red fins. A tiny pair of barbels at the corners of the mouth.', { batch: 3 }],
  ['white-cloud-minnow', 'White cloud mountain minnow (Tanichthys albonubes)',
    'Slim little fish. Stripes from top to bottom: an olive-green back; a thin dark line; a bright iridescent TURQUOISE-BLUE stripe from the eye to the tail base; directly under it a thin RED stripe; then the lower body and belly are GOLDEN YELLOW (the yellow is BELOW the blue, never above it). Fins: the dorsal fin is red with pale yellow-white tips; the tail fin has a red centre with a small black spot at its base and pale see-through outer lobes; anal and pelvic fins pale and see-through.', { batch: 3 }],
  ['platy', 'Red platy (Xiphophorus maculatus)',
    'Short, chunky livebearer with a rounded belly, solid bright red-orange all over, a small rounded dorsal fin and a round fan-shaped tail.', { batch: 3 }],
  ['molly', 'Black molly (Poecilia sphenops)',
    'Livebearer with a sturdy body that narrows to a thick tail base, solid velvety black all over with a faint dark-blue sheen. The TAIL FIN is a big, broad, ROUNDED FAN (spade-shaped, wider at the end, with a smoothly rounded edge — NOT forked and NOT pointed). A medium rounded fan-shaped dorsal fin, small rounded pelvic and anal fins. A small pointed snout with a slightly upturned mouth.', { batch: 3 }],
  ['swordtail', 'Red-and-black swordtail, male (Xiphophorus hellerii, "red wag" colour)',
    'A LONG, SLIM, streamlined livebearer — the body is about four times as long as it is tall (longer and slimmer than a platy). Colouring: the upper and front body is bright orange-red with tiny black speckles; the lower body, the rear of the body and all the fins are black. The DORSAL FIN is a rounded, CURVED fan — its top edge curves in a smooth arc like a sail, not pointed or triangular. The tail fin is black and fan-shaped. The SWORD continues straight back from the very BOTTOM EDGE of the tail fin: the lowest edge of the tail fin and the bottom edge of the sword form ONE continuous straight line, so the sword sits level with the bottom of the tail fin (not starting from the middle of the tail, and not from the belly). It is long, thin and pointed — about two-thirds of the body length — and black.', { batch: 4 }],
  ['glowlight-tetra', 'Glowlight tetra (Hemigrammus erythrozonus)',
    'Slim, translucent silvery-peach tetra with one glowing orange-red line running along the side from the snout, through the eye, to the tail base. A red spot at the front of the dorsal fin; fins clear with white tips.', { batch: 3 }],
);

// Batch 4: the swordtail redo + 9 more simple species. Run: --batch 4
FISH.push(
  ['black-neon-tetra', 'Black neon tetra (Hyphessobrycon herbertaxelrodi)',
    'Small slim tetra: a thin bright pale-green/white iridescent line along the upper side, with a broad black band directly below it from the gill to the tail; olive-grey back, pale belly; the top half of the eye is red. Clear fins.', { batch: 4 }],
  ['lemon-tetra', 'Lemon tetra (Hyphessobrycon pulchripinnis)',
    'Deep-bodied, diamond-shaped tetra with a translucent yellow-olive body and a soft golden shimmer, slightly greenish along the back. A bright RED ring around the top of the eye. The DORSAL fin is pointed and mostly black with a bright yellow front edge and tip. The long ANAL fin (along the belly towards the tail) has a bright LEMON-YELLOW front edge and a thick BLACK band along its outer edge. The forked tail fin is clear and see-through with a faint pale-blue tint. Small clear pelvic fins.', { batch: 4 }],
  ['bloodfin-tetra', 'Bloodfin tetra (Aphyocharax anisitsi)',
    'Slim, silvery tetra with a faint blue-green sheen. ALL its fins (tail, dorsal, anal, pelvic) are bright blood-red, the red strongest near the body.', { batch: 4 }],
  ['x-ray-tetra', 'Pristella tetra (also called X-ray tetra, Pristella maxillaris)',
    'Small, slim, glassy tetra: a translucent silvery body with a soft golden shimmer on the back and a little rainbow sparkle behind the gill. The DORSAL, ANAL and PELVIC fins all share the same bold pattern: yellow at the base, then a solid BLACK band, then clear WHITE tips. The forked TAIL fin is bright ORANGE-RED in the middle, fading to white at the tips. Pectoral fins clear.', { batch: 4 }],
  ['black-skirt-tetra', 'Black skirt tetra (Gymnocorymbus ternetzi)',
    'Deep-bodied, flat-sided tetra, silvery-grey at the front fading to black at the back, with two vertical dark bars behind the gill. A large black "skirt" — the big flowing anal fin — and a black dorsal fin. Clear tail fin.', { batch: 4 }],
  ['serpae-tetra', 'Serpae tetra (Hyphessobrycon eques)',
    'Deep-bodied, diamond-shaped tetra with a warm ORANGE-RED body (slightly pinkish-orange, not deep red). Just behind the gill there is ONE upright black SHOULDER SMUDGE shaped like a tall bean or comma, about the height of the eye, in the upper-middle of the body. The DORSAL fin is pointed, BLACK with a WHITE tip. The long ANAL fin is bright red with a BLACK outer edge and a white tip. The pelvic fins are red with white tips. The forked TAIL fin is red-orange at the base fading to pale, white-ish tips.', { batch: 4 }],
  ['tiger-barb', 'Tiger barb (Puntigrus tetrazona)',
    'Deep, diamond-shaped golden-yellow barb. It has exactly FOUR black vertical bands and NO MORE — a fifth band is WRONG. Read the body from the snout to the tail: red snout → BLACK band 1 through the EYE → yellow → BLACK band 2 just behind the gill cover → wide yellow gap → BLACK band 3 at the centre of the body, under the dorsal fin → wide yellow gap → BLACK band 4 on the thin tail stem → the tail fin. Leave WIDE yellow gaps between the bands (wider than the bands themselves). The dorsal fin is black with a red edge; the pelvic fins and tail edges are red.', { batch: 5 }],
  ['rosy-barb', 'Rosy barb, male (Pethia conchonius)',
    'Torpedo-shaped barb with a bright rosy pink-red body, silvery-gold back, a black spot near the tail base, and dark-tipped dorsal and pelvic fins.', { batch: 4 }],
  ['endler', "Endler's livebearer, male (Poecilia wingei)",
    'A tiny, slim livebearer like a small guppy: a patchwork of bright orange, neon green, black and blue patches on the body, a black "sword" edge on the lower part of the tail fin and an orange tail.', { batch: 4 }],
  // ── Batch 5 (tiger barb redo + 10 popular fish) ──
  ['otocinclus-glass', 'Otocinclus (Otocinclus vittatus), clinging to the aquarium glass',
    GLASS_VIEW + ' A small, slim, narrow sucker-mouth catfish (much slimmer than a pleco). Seen from below: a narrow rounded head at the top with a small round, pale sucker mouth; small pectoral and pelvic fins spread flat left and right; a pale cream belly with a dark-brown stripe visible along each side edge of the body; a slim tail with a small dark spot, hanging straight down.', { batch: 5 }],
  ['dwarf-gourami', 'Dwarf gourami, male (Trichogaster lalius)',
    'Small, oval, flat-sided gourami with a pointed snout. The body has slanted vertical stripes of bright ORANGE-RED alternating with electric TURQUOISE-BLUE, running from the back down to the belly. The throat and chest are turquoise-blue. Long dorsal and anal fins edged with red dots and a thin red rim. The two PELVIC FEELERS are like WHISKERS: two single, VERY THIN, thread-like orange lines, the SAME THIN WIDTH from start to tip (no fin shape, no widening), starting under the chest and trailing back and down, about half the body length. Small clear pectoral fins. Rounded tail with red speckles.', { batch: 5 }],
  ['honey-gourami', 'Honey gourami, male (Trichogaster chuna)',
    'Small, oval, flat-sided gourami with a soft GRADIENT colour: warm honey-ORANGE along the back and upper body fading smoothly into creamy WHITE on the lower body and belly. NO dark, black or navy areas anywhere. The dorsal fin is golden-yellow; the long anal fin is orange fading to a pale edge. The two PELVIC FEELERS are like WHISKERS: two single, VERY THIN, thread-like orange lines, the SAME THIN WIDTH from start to tip (no fin shape, no widening), starting under the chest and trailing back and down. Small clear pectoral fins. Pale golden rounded tail.', { batch: 5 }],
  ['otocinclus', 'Otocinclus (Otocinclus vittatus)',
    'A tiny, slim sucker-mouth catfish — like a miniature pleco but sleek and narrow — RESTING FLAT ON THE GROUND, seen from the side. Its belly lies flat on the bottom and its pectoral and pelvic fins are spread out sideways and pressed FLAT against the ground at belly level (like little wings laid flat), NOT hanging down below the body. Sandy-beige back with fine darker mottling, a pale cream belly, and ONE bold dark-brown stripe running straight along the side from the snout through the eye to the tail, ending in a small dark spot on the tail base. Small round sucker mouth on the underside of the snout. Small upright dorsal fin, clear fins with faint brown dots.', { batch: 5 }],
  ['kuhli-loach', 'Kuhli loach (Pangio kuhlii)',
    'A long, thin, EEL-LIKE little loach — about eight times as long as it is tall, with a gently wavy body. Pinky-ORANGE / salmon body with 12–15 dark brown-black SADDLE bands wrapping over the back and down the sides (not meeting underneath; the belly stays pale pink). Tiny fins set far back, a small rounded tail, and tiny barbels around the mouth.', { batch: 5 }],
  ['clown-loach', 'Clown loach (Chromobotia macracanthus)',
    'A torpedo-shaped loach with a slightly arched back and a pointed snout with small barbels. Bright ORANGE-YELLOW body with EXACTLY THREE thick, triangular BLACK bands: one through the eye, one in the middle of the body running up into the dorsal fin, and one just in front of the tail. The pelvic, anal and tail fins are bright RED-ORANGE; the forked tail has a dark band.', { batch: 5 }],
  ['angelfish', 'Freshwater angelfish, silver (Pterophyllum scalare)',
    'A very tall, flat, disc-shaped cichlid — the body is round and as tall as it is long, with an extremely TALL triangular dorsal fin sweeping up and back and an equally long anal fin sweeping down and back, making the whole fish taller than it is long, like an arrowhead or a sail. Two very long thin pelvic fin streamers trail down from the chest. Silvery-white body with FOUR bold vertical black bars (one through the eye). Fan-shaped tail with long trailing tips.', { batch: 5 }],
  ['german-blue-ram', 'German blue ram, male (Mikrogeophagus ramirezi)',
    'A small, deep-bodied, oval dwarf cichlid. Golden-yellow face with a black vertical bar through a RED eye; the body is pale gold covered in glittering ELECTRIC-BLUE spots and sparkles, with a soft orange-pink belly and one black spot in the middle of the side. The dorsal fin has its first few spines BLACK and tall, then a long fin speckled with blue and edged red. Blue-spangled tail and fins.', { batch: 5 }],
  ['pea-puffer', 'Pea puffer / dwarf pufferfish (Carinotetraodon travancoricus)',
    'A TINY, round, chubby little pufferfish like a pea with fins — a plump, rounded body, big eyes, a small beak-like mouth. Bright yellow-green body covered in irregular dark green-brown blotches on the back and sides, with a pale cream-yellow belly. Tiny clear fins: a small dorsal and anal fin set far back near the small fan tail, little whirring pectoral fins.', { batch: 5 }],
  ['chili-rasbora', 'Chili rasbora (Boraras brigittae)',
    'A tiny, SLIM, slender nano fish — long and thin, about four times as long as it is tall, with a big eye with a gold ring. Body bright RED-ORANGE all over with faint scale lines. Along the middle of the side, from just behind the gill to the middle of the body, a short IRIDESCENT stripe of glittering BLUE-GREEN with a thin dark edge, continuing back as a thin dark line to the tail base. The DORSAL fin is small, sharply POINTED and set at the middle of the back: red-orange with a BLACK front edge. The ANAL fin is pointed, red with a black front edge. Pelvic fins small, red with dark tips. The tail fin is DEEPLY FORKED with long, sharply POINTED lobes: mostly clear, with a red-orange patch on the outer part of each lobe. All fins slightly see-through at the edges.', { batch: 5 }],
  ['nerite-snail', 'Zebra nerite snail (Vittina natalensis)',
    'An aquarium snail, seen from the side, resting on the ground: almost all you see is the SHELL — a rounded, smooth, low dome (like a half-sphere, with only a tiny spiral at the top back) striped with bold golden-yellow and black ZIGZAG / tiger stripes. The snail is TUCKED INSIDE its shell: NO head, NO eyes, NO face, NO tentacles visible. Only the flat, pale grey-cream FOOT shows as a thin strip along the bottom edge under the shell, pressed flat against the ground. Keep it cute through the soft drawing style and rounded shell.', { batch: 5 }],
);

// Batch 7: new guide species (no pictures yet). Run: --batch 7
FISH.push(
  ['green-neon-tetra', 'Green neon tetra (Paracheirodon simulans)',
    'A tiny, slim tetra like a neon tetra but smaller. A glowing iridescent BLUE-GREEN stripe runs the WHOLE length of the body from the eye right to the tail base. Below it only a short, faint red patch on the lower rear belly (much less red than a neon). Pale silvery belly, clear fins.', { batch: 7 }],
  ['emperor-tetra', 'Emperor tetra (Nematobrycon palmeri)',
    'A slim, slightly deep-bodied tetra. A broad BLACK stripe runs along the middle of the side from the snout to the tail. Above it the body is olive-gold with a violet-blue sheen; below it pale purple-silver. Bright turquoise-green eye. The tail has a short pointed middle ray, like a little trident, and black-edged lobes. Yellow-edged dorsal and anal fins with dark edges.', { batch: 7 }],
  ['buenos-aires-tetra', 'Buenos Aires tetra (Psalidodon anisitsi)',
    'A sturdy, medium-sized silvery tetra. Red-orange fins (tail, anal, pelvic and dorsal). A black DIAMOND / arrow-shaped mark at the tail base that runs into the middle of the tail, with a thin silver-blue line along the side ending in it. Red top on the eye.', { batch: 7 }],
  ['kubotai-rasbora', 'Kubotai rasbora / neon green rasbora (Microdevario kubotai)',
    'A tiny, slim, torpedo-shaped nano fish. The whole body glows a bright iridescent NEON LIME-GREEN, a little see-through, with a faint darker line along the side. Clear fins, small forked tail.', { batch: 7 }],
  ['scissortail-rasbora', 'Scissortail rasbora (Rasbora trilineata)',
    'A long, slim, silvery, translucent rasbora with a thin dark line along the lower side. The deeply FORKED tail has a BLACK band and a WHITE tip on each lobe, like the blades of open scissors. Clear fins.', { batch: 7 }],
  ['glowlight-danio', 'Glowlight danio (Danio choprae)',
    'A small slim danio. Olive-gold back, then the side is GLOWING ORANGE with short dark blue-black vertical bars at the front half and thin horizontal blue-black lines towards the tail. Orange fins with dark edges.', { batch: 7 }],
  ['black-ruby-barb', 'Black ruby barb, male (Pethia nigrofasciata)',
    'A deep-bodied, oval barb. The HEAD and front are deep RUBY RED; the body is dusky grey-gold with THREE broad dark black vertical bands. Dorsal fin black. Small barbels. Clear tail.', { batch: 7 }],
  ['checker-barb', 'Checker barb (Oliotius oligolepis)',
    'A small, slim barb with large scales, each one edged dark so the side looks like a CHECKERBOARD of dark and silver-gold squares. A dark spot near the tail base. Male fins are orange-red with black edges.', { batch: 7 }],
  ['clown-pleco', 'Clown pleco (Panaqolus maccus)',
    'A small, chunky pleco with a sucker mouth and bony armour, RESTING FLAT ON THE GROUND seen from the side. Black-brown body with many thin wavy GOLD-ORANGE bands across the body and fins. Big sail-like dorsal fin, fan tail with bands.', { batch: 7 }],
  ['rubber-lip-pleco', 'Rubber lip pleco (Chaetostoma)',
    'A stocky, flat, wide-headed sucker-mouth catfish RESTING FLAT ON THE GROUND seen from the side. Grey-brown body covered in small dark spots, a big round rubbery mouth disc under the head. Dorsal fin and tail with dark spotted rays and a thin pale edge on the tail.', { batch: 7 }],
  ['yoyo-loach', 'Yoyo loach (Botia almorhae)',
    'A torpedo-shaped loach with a pointed snout and small barbels. Silvery-grey body with dark BLACK markings that form a lacy chain pattern (looking like the letters Y-O-Y-O along the side). Tail fin spotted with dark dots.', { batch: 7 }],
  ['zebra-loach', 'Zebra loach (Botia striata)',
    'A small torpedo-shaped loach with a pointed snout and small barbels. Olive-green-gold body with many THIN, wavy, pale-yellow and dark green-brown vertical stripes, like a zebra. Striped tail.', { batch: 7 }],
  ['chinese-algae-eater', 'Chinese algae eater, golden form (Gyrinocheilus aymonieri)',
    'A long, slim torpedo-shaped fish with a SUCKER MOUTH under the snout. Pale GOLDEN-yellow body with a soft shimmer. Clear-yellowish fins, forked tail.', { batch: 7 }],
  ['rainbow-shark', 'Rainbow shark (Epalzeorhynchos frenatum)',
    'A slim, shark-shaped minnow with a pointed snout, tall pointed dorsal fin and deeply forked tail. Dark slate-grey to black body. ALL the fins are bright RED-ORANGE.', { batch: 7 }],
  ['electric-blue-acara', 'Electric blue acara (Andinoacara pulcher, blue form)',
    'A deep-bodied, oval cichlid. The whole body is a bright ELECTRIC BLUE with glittering scales, an ORANGE edge to the top of the dorsal fin, and blue-spangled tail and fins.', { batch: 7 }],
  ['bumblebee-goby', 'Bumblebee goby (Brachygobius)',
    'A tiny, stubby goby with a rounded head and a cylindrical body, sitting on the ground propped on its fins. Bright YELLOW with FOUR bold BLACK vertical bands, like a bumblebee. Two small dorsal fins, round tail.', { batch: 7 }],
  ['threadfin-rainbowfish', 'Threadfin rainbowfish, male (Iriatherina werneri)',
    'A tiny, slim silvery fish with a soft gold-blue shimmer. The male has VERY long, flowing thread-like fin rays trailing from the dorsal and anal fins, black and red-edged, and a red-edged lyre-shaped tail.', { batch: 7 }],
  ['spotted-blue-eye', 'Spotted blue-eye, male (Pseudomugil gertrudae)',
    'A tiny, slender fish (body about four times as long as tall) with a translucent silvery-gold body, a small upturned mouth and a large glowing ELECTRIC-BLUE eye ring. NO spots on the body: only a fine net of short dark vertical scale lines along the flank and one thin dark line along the middle of the side. FINS — draw every one of these, they are what make this fish recognisable: (1) THE PECTORAL FINS: a pair of small clear fins set HIGH on the body just behind the gill cover, POINTING STRAIGHT UP above the line of the back like two little antennae or feelers, each with a bright ORANGE tip. (2) The FIRST DORSAL FIN: a narrow, pointed, spotted fin in the middle of the back, ending in a long white hair-thin filament. (3) The SECOND DORSAL FIN: separate from the first, with a gap between them; a BIG, ROUND, paddle-shaped fin. (4) The ANAL FIN: a BIG, ROUND, paddle-shaped fin directly below the second dorsal, mirroring it. (5) The PELVIC FINS: under the chest, narrow, trailing long thin bright ORANGE streamers downwards. (6) The TAIL FIN: shallowly forked with rounded tips. The two dorsal fins, the anal fin and the tail are translucent pale yellow-green covered evenly in crisp round black-brown spots. The only orange on the fish is the tips of the pectoral fins and the pelvic streamers.', { batch: 9 }],
  ['forktail-blue-eye', 'Forktail blue-eye (Pseudomugil furcatus)',
    'A small slim fish with a BRIGHT BLUE EYE ring. Pale yellow-olive body. Bright YELLOW fins with black edges, and a deeply forked tail with yellow and black stripes on each lobe.', { batch: 7 }],
  ['medaka', 'Medaka / Japanese ricefish (Oryzias latipes)',
    'A small, slim fish with a flat back and an upturned mouth. Pale, soft orange-cream body (the common golden form), slightly see-through, with big eyes. Small dorsal fin set far back, long anal fin, square-ish tail.', { batch: 7 }],
  ['bamboo-shrimp', 'Bamboo shrimp (Atyopsis moluccensis)',
    'A freshwater SHRIMP, not a fish (same big friendly eye and smile style, adapted to a shrimp). Chunky body, brown-red with a pale stripe down the back. Instead of claws it has FOUR feathery FANS held out in front.', { batch: 7 }],
  ['giant-african-fan-shrimp', 'Giant African fan shrimp / vampire shrimp (Atya gabonensis)',
    'A big, chunky freshwater SHRIMP, not a fish (same big friendly eye and smile style, adapted to a shrimp). Thick, heavy, armoured-looking body, much stockier than other shrimp, with a curved segmented abdomen and a fan tail. Soft powder-blue to blue-grey colour with a slightly rough, speckled texture and a pale cream stripe along the top of the back. Instead of claws it has FOUR feathery FANS held out in front. Its walking legs are noticeably THICK and sturdy, the front pair especially chunky. Short antennae swept back.', { batch: 8 }],
  ['malaysian-trumpet-snail', 'Malaysian trumpet snail (Melanoides tuberculata)',
    'A small snail seen from the side with a LONG, pointed, cone-shaped spiral shell (like a little trumpet or ice-cream cone), cream-brown with reddish-brown flecks. A small grey head with two short feelers peeks out at the wide end.', { batch: 7 }],
  ['assassin-snail', 'Assassin snail (Anentome helena)',
    'A small snail seen from the side with a pointed cone-shaped spiral shell banded in bold YELLOW and dark BROWN stripes spiralling round. A pale grey body and a little snout peek out at the wide end.', { batch: 7 }],
  ['dwarf-orange-crayfish', 'Dwarf orange crayfish / CPO (Cambarellus patzcuarensis)',
    'A tiny freshwater CRAYFISH, not a fish (same big friendly eyes and smile style, adapted). Bright ORANGE all over, with two small rounded claws held in front, little legs and a fan tail.', { batch: 7 }],
);

// Colour variants: the same picture recoloured, so they line up when flipping between them.
// Saved as images/fish/<base>--<variant>.png. Run: --variants betta
// { reshape: true } also lets the fins change shape (e.g. longfin).
const VARIANTS = {
  betta: [
    ['blue', 'BLUE with red fins: the body and the big flowing tail, dorsal and anal fins are a rich royal blue with lighter blue highlights on the scales; the HEAD/FACE is darker — a dusky grey-blue; the long pelvic fins hanging underneath are bright RED.'],
    ['black', 'BLACK: a deep velvety black body and fins (black orchid / melano), with a faint dark-blue sheen on the scales and slightly lighter fin edges so the shape still reads.'],
    ['white', 'WHITE / PLATINUM: a pearly white body and fins with a soft silvery-opal shimmer and faintly see-through fin edges.'],
    ['yellow', 'YELLOW / PINEAPPLE: a soft lemon-yellow body and fins, with fine darker yellow-ochre edges on the scales (pineapple pattern) and pale yellow fin edges.'],
    ['koi', 'KOI: a white body and fins with bold, irregular patches of orange-red and black (like a koi carp), the patches different sizes and scattered over body and fins.'],
    ['mustard', 'MUSTARD GAS: the body is a deep blue-green (teal), and the big fins are bright mustard yellow-orange with a thin blue band where they join the body.'],
    ['pink', 'PASTEL PINK: a soft pastel candy-pink body and fins, lighter towards the fin edges, with a gentle pearly shimmer.'],
  ],
  'zebra-danio': [
    ['golden', 'GOLDEN: the same horizontal stripes, but the dark stripes are a soft golden-orange and the light stripes pale cream-gold, so the whole fish looks warm gold all over.'],
    ['longfin', 'LONGFIN: the same blue and silver-gold stripes, but ALL the fins are much LONGER and flowing: the tail is a long, soft, trailing veil about as long as the body, and the dorsal, anal and pelvic fins are long and drape backwards, striped like the body.', { reshape: true }],
    ['longfin-golden', 'LONGFIN GOLDEN: the stripes in soft golden-orange and pale cream-gold, so the whole fish looks warm gold, AND all the fins are much LONGER and flowing: the tail is a long, soft, trailing veil about as long as the body, and the dorsal, anal and pelvic fins are long and drape backwards.', { reshape: true }],
  ],
  'opaline-gourami': [
    ['blue', 'BLUE / THREE SPOT: a soft powder-blue to steel-blue body with faint darker wavy bars, and TWO round dark spots on the side (one in the middle of the body, one at the tail base). Blue fins with tiny pale spots.'],
    ['gold', 'GOLD: a warm golden-yellow body with faint darker gold-brown marbled bars and blotches, and pale golden fins with tiny cream spots.'],
    ['platinum', 'PLATINUM: a clean pearly silvery-WHITE body and fins with a soft opal shimmer, no dark markings at all.'],
    ['lavender', 'LAVENDER: a soft lilac-lavender body with a pinkish-purple sheen and faint darker purple marbling, pale lilac fins.'],
  ],
};
// ── Plants: --plants (optionally --batch N / --only <file>) → images/plants/ ──
const PLANT_STYLE = `
Create ONE illustration of a single aquarium PLANT in EXACTLY the same art style as the reference image (a fish),
so it looks like the same illustrator drew it — but it is a plant, so it has NO face, NO eyes, NO smile and NO blush.

ART STYLE (copy the reference):
- Cute, friendly storybook / sticker illustration drawn with soft coloured pencils and gouache on paper, with a
  visible fine pencil-grain texture across all the colour. Not a photo, not realistic, not flat vector.
- BOLD, smooth, even outline in warm reddish-brown (not black) around every leaf and stem, clearly visible at small sizes.
- Simplified, slightly rounded, tidy shapes — a healthy, full specimen of the real plant, true to its leaf shape and colour.
- RICH, saturated, fresh greens (and reds where the plant has them) with soft gradients and gentle leaf veins drawn
  in a slightly darker tone.
- Seen from the SIDE, as it would look growing in an aquarium, whole plant visible, centred, filling about 80% of the image height.
- Soft even lighting. No cast shadow, no drop shadow.

BACKGROUND: plain solid pure WHITE (#FFFFFF) only. No water, no fish, no tank, no pot, no gravel bed except what the
notes below ask for, no border, no frame, no text, no labels, no watermark.
`;
const PLANT_BASE = 'Rooted plant, shown on its own: the stems / leaves gather at the base and end there, at the very bottom of the image, with just a few short pale roots. Draw NO sand, gravel, soil, mound, rock or pot under it — nothing below the plant at all (the app puts it in the user\'s own substrate).';
const PLANT_ATTACH = 'It is attached to a small piece of brown driftwood (a short, chunky, rounded twig lying flat along the bottom of the image) — the plant grows out of the wood, NOT out of sand.';
const PLANT_FLOAT = 'Floating plant, seen from the side: the leaves sit flat in a row along the very TOP of the image (as if resting on the water surface), with fine, dangling roots hanging straight down below them. No sand, no wood.';
const PLANTS = [
  // Batch 1 — the 10 most common
  ['java-fern', 'Java fern (Microsorum pteropus)',
    PLANT_ATTACH + ' Several long, tough, lance-shaped dark-green leaves (like long pointed tongues, slightly wavy edges, a clear central vein) rising from a thick, creeping horizontal brown RHIZOME that lies along the wood with small dark roots gripping it.', { batch: 1 }],
  ['anubias-nana', 'Anubias barteri var. nana',
    PLANT_ATTACH + ' A compact, low cluster of about eight thick, glossy, rounded-oval DARK green leaves on short stiff stems, all growing from a chunky green horizontal rhizome lying on the wood.', { batch: 1 }],
  ['java-moss', 'Java moss (Taxiphyllum barbieri)',
    PLANT_ATTACH + ' A soft, fluffy, irregular cushion of tiny, fine, branching bright-green moss strands draped over and around the wood, wispy at the edges.', { batch: 1 }],
  ['amazon-sword', 'Amazon sword plant (Echinodorus)',
    PLANT_BASE + ' A big, full rosette of many long, bright-green, lance / sword-shaped leaves on stems, fanning upwards and outwards from one central crown, with clear curved leaf veins.', { batch: 1 }],
  ['cryptocoryne-wendtii', 'Cryptocoryne wendtii',
    PLANT_BASE + ' A low, bushy rosette of medium-length leaves with gently WAVY / crinkled edges, olive-green on top shading to bronze-brown, with a hint of reddish-brown underneath.', { batch: 1 }],
  ['vallisneria', 'Vallisneria (eelgrass)',
    PLANT_BASE + ' Several very long, narrow, flat, ribbon-like bright-green leaves rising straight up from one crown, gently curving and swaying at the tips, plus one small baby plant on a runner beside it.', { batch: 1 }],
  ['amazon-frogbit', 'Amazon frogbit (Limnobium laevigatum)',
    PLANT_FLOAT + ' Five or six round, glossy, lily-pad-like bright-green leaves (each like a small coin), with long, fine, feathery white-and-pale-green roots dangling down below.', { batch: 1 }],
  ['hornwort', 'Hornwort (Ceratophyllum demersum)',
    PLANT_BASE + ' Two or three tall, upright, slightly bending stems densely covered in whorls of short, stiff, needle-like dark-green leaves, like soft bottle-brushes or fluffy fox tails.', { batch: 1 }],
  ['marimo-moss-ball', 'Marimo moss ball (Aegagropila linnaei)',
    'A perfectly round, soft, velvety ball of dense deep-green filaments (like a fuzzy green tennis ball) sitting on a tiny low mound of golden sand at the bottom of the image. Lighter green highlights on top, darker green underneath.', { batch: 1 }],
  ['water-wisteria', 'Water wisteria (Hygrophila difformis)',
    PLANT_BASE + ' Two or three upright stems with bright, light-green, deeply cut, lacy / fern-like leaves (each leaf split into many finger-like lobes) arranged in pairs up the stems.', { batch: 1 }],

  // Batch 2 — easy favourites
  ['anubias-barteri', 'Anubias barteri',
    PLANT_ATTACH + ' A tall, open cluster of about six large, broad, heart-to-arrow-shaped, thick glossy DARK green leaves on long sturdy stems, all growing from a chunky green rhizome lying on the wood.', { batch: 2 }],
  ['bucephalandra', 'Bucephalandra',
    PLANT_ATTACH + ' A small, compact cluster of narrow, wavy-edged leaves in deep blue-green shading to dark burgundy-red, with tiny shimmering silvery-blue speckles, growing from a little creeping rhizome on the wood.', { batch: 2 }],
  ['christmas-moss', 'Christmas moss (Vesicularia montagnei)',
    PLANT_ATTACH + ' A neat cushion of bright-green moss growing in flat, layered, triangular fronds that droop at the tips like tiny Christmas-tree branches, draped over the wood.', { batch: 2 }],
  ['dwarf-sagittaria', 'Dwarf sagittaria (Sagittaria subulata)',
    PLANT_BASE + ' A small clump of short, narrow, grass-like bright-green leaves with rounded tips, plus one baby plant on a thin runner beside it.', { batch: 2 }],
  ['bacopa-caroliniana', 'Bacopa caroliniana',
    PLANT_BASE + ' Three thick, upright stems with pairs of small, round-oval, fleshy light-green leaves set opposite each other all the way up; the top leaves blush a soft coppery bronze.', { batch: 2 }],
  ['tiger-lotus', 'Red tiger lotus (Nymphaea zenkeri)',
    PLANT_BASE + ' A low cluster of large, round-to-heart-shaped leaves on thin stalks, deep burgundy-red with darker maroon blotches and speckles (tiger markings), growing from a small round brown bulb at the base.', { batch: 2 }],
  ['ludwigia-repens', 'Ludwigia repens',
    PLANT_BASE + ' Three upright stems with pairs of small, round-oval glossy leaves, olive-green on top with RED undersides, turning rosy red towards the top of each stem.', { batch: 2 }],
  ['hygrophila-polysperma', 'Hygrophila polysperma (dwarf hygro)',
    PLANT_BASE + ' Three upright, slightly leaning stems with pairs of narrow, oval, light-green leaves set opposite each other; the newest leaves at the very top are tinged soft pink.', { batch: 2 }],
  ['red-root-floater', 'Red root floater (Phyllanthus fluitans)',
    PLANT_FLOAT + ' Several small, round, slightly cupped leaves in pairs, green blushing to bright RED, with short fine RED roots hanging below.', { batch: 2 }],
  ['water-sprite', 'Water sprite (Ceratopteris thalictroides)',
    PLANT_BASE + ' A bushy, airy fern rosette of bright light-green fronds, each deeply cut into many fine, lacy, antler-like lobes, spreading upward and outward.', { batch: 2 }],

  // Batch 3 — carpets and centrepieces
  ['cryptocoryne-parva', 'Cryptocoryne parva',
    PLANT_BASE + ' A small, low clump of narrow, upright, spoon-tipped, plain bright-green leaves on short stems, all from one crown.', { batch: 3 }],
  ['staurogyne-repens', 'Staurogyne repens',
    PLANT_BASE + ' A short, bushy little clump of several low stems packed with small, oval, slightly pointed bright-green leaves with clear veins, growing slightly sideways.', { batch: 3 }],
  ['pogostemon-helferi', 'Pogostemon helferi (Downoi)',
    PLANT_BASE + ' A small, low, star-shaped rosette of narrow light-green leaves with very CRINKLY, ruffled, wavy edges, curling outwards.', { batch: 3 }],
  ['dwarf-hairgrass', 'Dwarf hairgrass (Eleocharis acicularis)',
    PLANT_BASE + ' A dense little tuft of many very thin, needle-fine, upright bright-green grass blades, slightly fanning out at the top like a tiny lawn clump.', { batch: 3 }],
  ['monte-carlo', 'Monte Carlo (Micranthemum tweediei)',
    PLANT_BASE + ' A small, low, mounded patch of creeping stems covered in many tiny, round, coin-shaped bright-green leaves, wider than it is tall.', { batch: 3 }],
  ['dwarf-baby-tears', 'Dwarf baby tears (Hemianthus callitrichoides)',
    PLANT_BASE + ' A small, very low, cushion-like patch of countless minuscule round bright-green leaves on fine creeping stems, wider than it is tall, like a soft green carpet piece.', { batch: 3 }],
  ['alternanthera-reineckii', 'Alternanthera reineckii',
    PLANT_BASE + ' Three upright stems with pairs of narrow, lance-shaped leaves in rich pink-red on top and deep wine-red underneath.', { batch: 3 }],
  ['pearlweed', 'Pearlweed (Hemianthus micranthemoides)',
    PLANT_BASE + ' A bushy little shrub of many thin branching stems covered in tiny, narrow, bright lime-green leaves in groups of three.', { batch: 3 }],
  ['rotala-rotundifolia', 'Rotala rotundifolia',
    PLANT_BASE + ' Four thin, upright stems with small, rounded leaves in pairs, green at the bottom fading to soft pink and then rosy red at the tips.', { batch: 3 }],
  ['ambulia', 'Ambulia (Limnophila sessiliflora)',
    PLANT_BASE + ' Three upright stems with soft, feathery whorls of finely divided, bright light-green needle-like leaves, like fluffy green pom-pom tiers up the stem.', { batch: 4 }],

  // Batch 4 — the rest
  ['cabomba', 'Cabomba (Cabomba caroliniana)',
    PLANT_BASE + ' Three upright stems with delicate, fan-shaped, finely divided bright-green leaves in pairs, each fan like a tiny open hand of thin fingers.', { batch: 4 }],
  ['aponogeton-crispus', 'Aponogeton crispus',
    PLANT_BASE + ' A rosette of long, narrow, light-green leaves with very wavy, crinkled, ruffled edges, rising and gently swaying, growing from a small round brown bulb at the base.', { batch: 4 }],
  ['brazilian-pennywort', 'Brazilian pennywort (Hydrocotyle leucocephala)',
    PLANT_BASE + ' One or two long, gently zig-zagging stems with round, scalloped-edged, lily-pad-like bright-green leaves on short stalks along them.', { batch: 4 }],
  ['salvinia', 'Salvinia (floating fern)',
    PLANT_FLOAT + ' A row of small, oval, folded-in-pairs leaves covered in fine velvety hairs, fresh light green, with short brownish feathery roots hanging below.', { batch: 4 }],
  ['duckweed', 'Duckweed (Lemna minor)',
    PLANT_FLOAT + ' A scattered little group of very small, flat, oval bright-green leaves (each like a tiny lentil, some in clusters of two or three), each with a single short thin white root hanging straight down.', { batch: 4 }],

  // Batch 5 — new guide plants
  ['java-fern-windelov', 'Java fern Windelov (Microsorum pteropus "Windelov")',
    PLANT_ATTACH + ' Several narrow, dark-green java fern leaves whose TIPS split into many small frilly forks, like lace, growing from a thick creeping brown rhizome on the wood.', { batch: 5 }],
  ['weeping-moss', 'Weeping moss (Vesicularia ferriei)',
    PLANT_ATTACH + ' Soft, bright-green moss growing in drooping, layered fronds that hang DOWN over the wood like a little weeping willow.', { batch: 5 }],
  ['subwassertang', 'Subwassertang (Lomariopsis lineata)',
    PLANT_ATTACH + ' A soft, round clump of small, flat, lacy, branching light-green fronds (like tiny seaweed) nestled on the wood.', { batch: 5 }],
  ['hygrophila-pinnatifida', 'Hygrophila pinnatifida',
    PLANT_ATTACH + ' A few stems with deeply cut, oak-like leaves, olive-green above with COPPER-RED undersides and tips.', { batch: 5 }],
  ['dwarf-four-leaf-clover', 'Dwarf four leaf clover (Marsilea hirsuta)',
    PLANT_BASE + ' A low patch of short stems, each topped with a small bright-green leaf split into FOUR rounded leaflets like a clover.', { batch: 5 }],
  ['pygmy-chain-sword', 'Pygmy chain sword (Helanthium tenellum)',
    PLANT_BASE + ' A low, grassy tuft of narrow, short, bright-green blade leaves with a couple of small baby plants on runners at the sides.', { batch: 5 }],
  ['cryptocoryne-undulata', 'Cryptocoryne undulata',
    PLANT_BASE + ' A rosette of long, narrow, WAVY-edged leaves in bronze-brown and olive green, rising from a central crown.', { batch: 5 }],
  ['banana-plant', 'Banana plant (Nymphoides aquatica)',
    PLANT_BASE + ' A small bunch of chubby green finger-shaped TUBERS (like a tiny bunch of bananas) sitting at the bottom, with a few long stalks rising up to round, heart-shaped green leaves.', { batch: 5 }],
  ['temple-plant', 'Temple plant (Hygrophila corymbosa)',
    PLANT_BASE + ' Two or three tall, sturdy upright stems with big, oval, pointed light-green leaves in pairs.', { batch: 5 }],
  ['moneywort', 'Moneywort (Bacopa monnieri)',
    PLANT_BASE + ' Three upright stems densely covered with small, thick, round-oval bright-green leaves in pairs.', { batch: 5 }],
  ['anacharis', 'Anacharis (Egeria densa)',
    PLANT_BASE + ' Three long, upright stems densely covered all the way up in small, narrow, bright-green leaves in whorls, like soft green bottle brushes.', { batch: 5 }],
  ['crinum-calamistratum', 'Crinum calamistratum (African onion plant)',
    PLANT_BASE + ' A round brown BULB at the bottom with many very long, thin, ribbon-like, tightly CRINKLED dark-green leaves rising and curling upwards.', { batch: 5 }],
  ['rotala-macrandra', 'Rotala macrandra',
    PLANT_BASE + ' Three upright stems with soft, oval, slightly wavy leaves in pairs, glowing bright PINK-RED, a little lighter on top.', { batch: 5 }],
  ['dwarf-water-lettuce', 'Dwarf water lettuce (Pistia stratiotes)',
    PLANT_FLOAT + ' Two or three small velvety pale-green ROSETTES of thick, ridged, spoon-shaped leaves (like little floating lettuces), with long, fluffy white roots hanging below.', { batch: 5 }],
  ['riccia', 'Riccia (Riccia fluitans)',
    PLANT_FLOAT + ' A small, flat, floating mat of tiny, forked, bright lime-green thread-like branches, with no long roots.', { batch: 5 }],
];

// ── Hardscape: --hardscape (optionally --only <file>) → images/hardscape/ ──
const HARDSCAPE_STYLE = `
Create ONE illustration of a single piece of natural aquarium HARDSCAPE (wood or stone) in EXACTLY the same art style
as the reference image (a fish), so it looks like the same illustrator drew it — but it is wood or stone, so it has
NO face, NO eyes, NO smile and NO blush.

ART STYLE (copy the reference):
- Cute, friendly storybook / sticker illustration drawn with soft coloured pencils and gouache on paper, with a
  visible fine pencil-grain texture across all the colour. Not a photo, not realistic, not flat vector.
- BOLD, smooth, even outline in warm dark reddish-brown (not black) around the whole shape and its main parts.
- Simplified, slightly rounded, tidy shapes, true to the real material's shape, colour and texture (grain, cracks, pits).
- Natural, earthy colours with soft gradients and gentle shading; a soft highlight on the upper edges.
- Seen from the SIDE, resting on the ground as it would sit in an aquarium, the whole piece visible and centred.
  Its flat underside sits along the very bottom of the image.
- Soft even lighting. No cast shadow, no drop shadow.

ONLY the wood or stone: NO plants, NO moss, NO leaves, NO algae, NO fish, NO shells, NO ornaments.
BACKGROUND: plain solid pure WHITE (#FFFFFF) only. No water, no tank, no sand, no gravel, no ground line, no border,
no frame, no text, no labels, no watermark.
`;
const HARDSCAPE = [
  ['spider-wood', 'Spider wood (azalea root)',
    'A tall, airy tangle of many thin, twisting, branching light tan-to-honey-brown roots rising up and spreading out from a small base, like a little leafless tree with spidery branches. Smooth, pale, slightly glossy wood.'],
  ['manzanita', 'Manzanita branch',
    'A tall, elegant branch like a small bare tree: a sturdy trunk splitting into a few graceful, gently curving branches that fork into thinner twigs. Smooth, warm reddish-brown wood with paler orange-tan patches where the bark has worn away.'],
  ['redmoor-root', 'Redmoor root',
    'A tall, wild, gnarled root with long, thin, twisting reddish-brown arms reaching up and out in different directions, rising from a knobbly base. Warm red-brown wood with darker streaks.'],
  ['mopani-wood', 'Mopani wood',
    'A chunky, solid, gnarled piece of hardwood, a little wider than it is tall, with smooth rounded knobs, hollows and a couple of stubby branches. Clearly TWO-TONE: rich dark chocolate-brown wood with large smooth patches of pale honey-tan.'],
  ['malaysian-driftwood', 'Malaysian driftwood',
    'A heavy, dense, dark piece of driftwood, wider than it is tall, with a rough, ridged, deeply grooved surface and a couple of short, broken-off stubby branches pointing up. Very dark brown, almost black-brown, with lighter brown ridges.'],
  ['cholla-wood', 'Cholla wood',
    'A short, hollow cactus-skeleton log lying on its side, about three times as long as it is tall: light tan-beige wood with a woven, lattice-like surface full of many small oval HOLES, and an open hollow end showing the tube inside.'],
  ['seiryu-stone', 'Seiryu stone',
    'A tall, jagged, craggy mountain-like rock with sharp ridges and layered edges, a little taller than it is wide. Blue-grey to dark grey stone with fine bright WHITE VEINS running through it.'],
  ['dragon-stone', 'Dragon stone (Ohko stone)',
    'A chunky, irregular rock with a pitted, holey surface like a sponge or clay: many small round holes and deep crevices. Earthy clay-brown to tan-ochre stone with darker brown inside the holes.'],
  ['pagoda-stone', 'Pagoda stone',
    'A rock made of many thin, horizontal stacked LAYERS like a little stepped tower or pagoda, slightly taller than it is wide, with crisp layered ledges. Warm grey-brown stone with lighter tan bands between the layers.'],
  ['lava-rock', 'Lava rock',
    'A lumpy, rounded, VERY porous rock covered all over in tiny pits and bubbles, a little wider than it is tall. Deep rusty red-brown to charcoal-black, with dull reddish highlights.'],
  ['slate', 'Slate',
    'A low, flat stack of three or four thin, flat slate slabs with straight, slightly chipped edges, layered slightly offset from each other, much wider than it is tall. Smooth dark blue-grey to charcoal stone with subtle lighter grey edges.'],
  ['river-pebbles', 'River pebbles',
    'A small, low group of six or seven smooth, rounded river pebbles of different sizes nestled together, much wider than it is tall. Soft natural colours: pale grey, warm beige, light brown and one darker grey, each with a soft highlight.'],
  // ── More shapes of each kind, so a tank can be built up to match the real one ──
  ['spider-wood--branch', 'Spider wood (azalea root), one branch',
    'ONE long, thin, twisting spider-wood branch rising from the ground at a gentle angle, with a few short side twigs near the top — much taller than it is wide. Smooth, pale, light tan-to-honey-brown wood.'],
  ['spider-wood--low', 'Spider wood (azalea root), low spreading root',
    'A LOW, WIDE spider-wood root lying along the ground, about three times as wide as it is tall, with many thin, twisting roots reaching out sideways and a little upwards. Smooth, pale, light tan-to-honey-brown wood.'],
  ['spider-wood--twigs', 'Spider wood (azalea root), small twigs',
    'A small cluster of three or four short, thin, twisting spider-wood twigs leaning together from one point on the ground. Smooth, pale, light tan-to-honey-brown wood.'],
  ['manzanita--arch', 'Manzanita branch, arch',
    'ONE manzanita branch curving up and over in a graceful ARCH, with BOTH ends resting on the ground and open space underneath, about twice as wide as it is tall, with a couple of short twigs on top. Smooth, warm reddish-brown wood with paler orange-tan patches.'],
  ['manzanita--branch', 'Manzanita branch, single branch',
    'ONE manzanita branch rising from the ground and leaning to one side, forking into two or three thinner twigs near the top. Much taller than it is wide. Smooth, warm reddish-brown wood with paler orange-tan patches.'],
  ['manzanita--stump', 'Manzanita branch, small stump',
    'A short, chunky manzanita stump with two or three stubby cut-off branches, a little wider than it is tall. Smooth, warm reddish-brown wood with paler orange-tan patches.'],
  ['redmoor-root--branch', 'Redmoor root, long arm',
    'ONE long, thin, twisting redmoor root arm reaching up and out from a small knobbly base, with a couple of small side shoots. Much taller than it is wide. Warm red-brown wood with darker streaks.'],
  ['redmoor-root--low', 'Redmoor root, low root',
    'A LOW, sprawling redmoor root lying along the ground, about three times as wide as it is tall, with gnarled, twisting arms creeping sideways. Warm red-brown wood with darker streaks.'],
  ['mopani-wood--arch', 'Mopani wood, arch',
    'A solid mopani wood ARCH like a little bridge or tunnel: a chunky, gnarled piece of hardwood that curves up and over, with BOTH ends resting on the ground and a rounded open gap underneath big enough for a fish to swim through. About twice as wide as it is tall. Clearly TWO-TONE: rich dark chocolate-brown wood with large smooth patches of pale honey-tan.'],
  ['mopani-wood--tall', 'Mopani wood, upright piece',
    'A tall, UPRIGHT piece of mopani wood standing on end, about twice as tall as it is wide, gnarled with smooth knobs and hollows and one stubby branch. Clearly TWO-TONE: rich dark chocolate-brown wood with large smooth patches of pale honey-tan.'],
  ['mopani-wood--small', 'Mopani wood, small piece',
    'A small, rounded, knobbly piece of mopani wood, a little wider than it is tall. Clearly TWO-TONE: rich dark chocolate-brown wood with smooth patches of pale honey-tan.'],
  ['malaysian-driftwood--tall', 'Malaysian driftwood, upright piece',
    'A tall, UPRIGHT piece of heavy Malaysian driftwood standing on end, about twice as tall as it is wide, with a rough, ridged, deeply grooved surface and a short broken-off branch. Very dark brown, almost black-brown, with lighter brown ridges.'],
  ['malaysian-driftwood--branch', 'Malaysian driftwood, long branch',
    'A LONG, LOW Malaysian driftwood branch lying along the ground, about four times as wide as it is tall, gently curving, with one short branch rising at one end. Rough, ridged, grooved surface. Very dark brown, almost black-brown, with lighter brown ridges.'],
  ['cholla-wood--short', 'Cholla wood, short piece',
    'A SHORT, stubby hollow cholla wood tube lying on its side, only a little longer than it is tall: light tan-beige woven lattice-like wood full of small oval HOLES, with an open hollow end.'],
  ['cholla-wood--upright', 'Cholla wood, standing upright',
    'A hollow cholla wood tube STANDING UPRIGHT on one end, about three times as tall as it is wide: light tan-beige woven lattice-like wood full of small oval HOLES, the open hollow top end showing the tube inside.'],
  ['seiryu-stone--tall', 'Seiryu stone, tall peak',
    'A TALL, narrow, jagged seiryu stone peak like a mountain spire, about twice as tall as it is wide, with sharp ridges and layered edges. Blue-grey to dark grey stone with fine bright WHITE VEINS.'],
  ['seiryu-stone--slab', 'Seiryu stone, low slab',
    'A LOW, wide, flat-topped seiryu stone with craggy layered edges, about three times as wide as it is tall. Blue-grey to dark grey stone with fine bright WHITE VEINS.'],
  ['seiryu-stone--small', 'Seiryu stone, small chips',
    'A small group of THREE little jagged seiryu stone chips of different sizes resting together, much wider than it is tall. Blue-grey to dark grey stone with fine bright WHITE VEINS.'],
  ['dragon-stone--tall', 'Dragon stone (Ohko stone), tall piece',
    'A TALL, upright dragon stone, about twice as tall as it is wide, with a pitted, holey, sponge-like surface, deep crevices and a craggy top. Earthy clay-brown to tan-ochre stone with darker brown inside the holes.'],
  ['dragon-stone--small', 'Dragon stone (Ohko stone), small piece',
    'A small, rounded dragon stone, a little wider than it is tall, with a pitted, holey surface. Earthy clay-brown to tan-ochre stone with darker brown inside the holes.'],
  ['pagoda-stone--low', 'Pagoda stone, low ledge',
    'A LOW, wide pagoda stone of only three thin stacked horizontal LAYERS forming a little stepped ledge, about three times as wide as it is tall. Warm grey-brown stone with lighter tan bands between the layers.'],
  ['lava-rock--small', 'Lava rock, small piece',
    'A small, lumpy lava rock, a little wider than it is tall, VERY porous, covered in tiny pits and bubbles. Deep rusty red-brown to charcoal-black.'],
  ['slate--upright', 'Slate, standing slab',
    'ONE thin, flat slate slab STANDING UPRIGHT on its edge, taller than it is wide, with a slightly uneven, chipped top edge. Smooth dark blue-grey to charcoal stone with subtle lighter grey edges.'],
  ['river-pebbles--single', 'River pebbles, one pebble',
    'ONE smooth, rounded oval river pebble lying on the ground, wider than it is tall. Warm pale grey-beige with a soft highlight.'],
  ['lava-pebbles', 'Lava pebbles (tumbled lava stone)',
    'A small, low pile of five or six smooth, TUMBLED, rounded oval lava pebbles of slightly different sizes nestled together, one resting on top, much wider than it is tall. Each pebble is MID CHARCOAL-GREY and covered all over in fine POROUS texture: many tiny dark pits and bubbles with tiny pale grey-white speckles, like pumice. Soft, rounded, egg-like shapes (not jagged).'],
  ['lava-pebbles--single', 'Lava pebbles (tumbled lava stone), one pebble',
    'ONE smooth, tumbled, rounded oval lava pebble lying on the ground, wider than it is tall. MID CHARCOAL-GREY, covered all over in fine POROUS texture: many tiny dark pits and bubbles with tiny pale grey-white speckles, like pumice.'],
  ['speckled-pebbles', 'Speckled white pebbles (Dalmatian stone)',
    'A small, low pile of five or six smooth, tumbled, rounded oval pebbles of slightly different sizes nestled together, one resting on top, much wider than it is tall. Each pebble is creamy OFF-WHITE covered in small scattered DARK charcoal-black and grey SPECKLES and spots, like a Dalmatian. Smooth, softly polished surface with a gentle highlight.'],
  ['speckled-pebbles--single', 'Speckled white pebbles (Dalmatian stone), one pebble',
    'ONE smooth, tumbled, rounded oval pebble lying on the ground, wider than it is tall. Creamy OFF-WHITE covered in small scattered DARK charcoal-black and grey SPECKLES and spots, like a Dalmatian. Smooth, softly polished surface with a gentle highlight.'],
];
const PLANT_MODE = process.argv.includes('--plants');
const HARDSCAPE_MODE = process.argv.includes('--hardscape');
if (PLANT_MODE) { FISH.length = 0; FISH.push(...PLANTS); }
if (HARDSCAPE_MODE) { FISH.length = 0; FISH.push(...HARDSCAPE.map(h => [...h, { batch: 1 }])); }

const VARIANT_OF = arg('variants', null);
if (VARIANT_OF) {
  FISH.length = 0;
  (VARIANTS[VARIANT_OF] || []).forEach(([id, colours, o]) => FISH.push([`${VARIANT_OF}--${id}`, VARIANT_OF, colours, { base: VARIANT_OF, ...o }]));
  if (!FISH.length) { console.error(`No variants for "${VARIANT_OF}". Options: ${Object.keys(VARIANTS).join(', ')}`); process.exit(1); }
}

// ── Run ─────────────────────────────────────────────────────────────
// Google sign-in tokens only last an hour, and a slow run can take longer: fetch a fresh one every 30 min
let token = null, tokenAt = 0;
function getToken(force) {
  if (force || !token || Date.now() - tokenAt > 30 * 60000) {
    token = execSync('gcloud auth print-access-token', { encoding: 'utf8' }).trim();
    tokenAt = Date.now();
  }
  return token;
}
getToken();
const host = LOCATION === 'global' ? 'aiplatform.googleapis.com' : `${LOCATION}-aiplatform.googleapis.com`;
const url = `https://${host}/v1/projects/${PROJECT}/locations/${LOCATION}/publishers/google/models/${MODEL}:generateContent`;
const refs = ['reference.webp'].map(f => ({
  inlineData: { mimeType: 'image/webp', data: fs.readFileSync(path.join(ROOT, 'scripts/fish-style', f)).toString('base64') },
}));
const outDir = path.join(ROOT, HARDSCAPE_MODE ? 'images/hardscape' : PLANT_MODE ? 'images/plants' : 'images/fish');
fs.mkdirSync(outDir, { recursive: true });

const only = ONLY ? ONLY.split(',').map(x => x.trim()) : null;   // --only a,b,c
const list = FISH.filter(([file, , , opts]) => (!only || only.includes(file)) && (!BATCH || String((opts || {}).batch || 1) === BATCH));
if (!list.length) { console.error(`No fish called "${ONLY}". Options: ${FISH.map(f => f[0]).join(', ')}`); process.exit(1); }

const made = [];   // images created in this run
// The zip is refreshed after every new picture, so stopping part-way (Ctrl+C) still leaves one to download
const zipPath = path.join(ROOT, HARDSCAPE_MODE ? 'hardscape-new.zip' : PLANT_MODE ? 'plants-new.zip' : 'fish-new.zip');
fs.rmSync(zipPath, { force: true });
function zipMade() {
  fs.rmSync(zipPath, { force: true });
  execSync(`zip -j -q ${JSON.stringify(zipPath)} ${made.map(f => JSON.stringify(f)).join(' ')}`);
}
// Drawn at the same time. One at a time by default: when Google is busy, asking for
// several at once just makes them all wait (or all fail).
const PARALLEL = Math.max(1, Math.min(4, parseInt(arg('parallel', '1'), 10) || 1));

// ── Reference photos from Wikipedia / Wikimedia Commons ────────────
// The species' main photo on Wikipedia (by scientific name, then common name),
// saved to scripts/fish-refs/wiki/<file>.jpg so it's fetched once and can be checked.
const WIKI_DIR = path.join(ROOT, 'scripts/fish-refs/wiki');
const WIKI_UA = 'FishIllustrationScript/1.0 (aquarium app illustration references)';

function speciesNames(species) {
  const inParens = (species.match(/\(([^)]*)\)\s*$/) || [])[1] || '';
  const sci = (inParens.match(/[A-Z][a-z]+ [a-z]{3,}/g) || []).pop() || null;   // e.g. "Puntigrus tetrazona"
  const common = species.replace(/\s*\(.*$/, '').replace(/,.*$/, '').replace(/\s*\/.*$/, '').trim();
  return [sci, common].filter(Boolean);
}

async function wikiPhoto(file, species, log) {
  for (const ext of ['jpg', 'png']) {
    const cached = path.join(WIKI_DIR, `${file}.${ext}`);
    if (fs.existsSync(cached)) { log('using Wikipedia photo (saved)'); return cached; }
  }
  for (const title of speciesNames(species)) {
    try {
      const api = 'https://en.wikipedia.org/w/api.php?' + new URLSearchParams({
        action: 'query', format: 'json', redirects: '1', prop: 'pageimages', piprop: 'thumbnail|name', pithumbsize: '1024', titles: title,
      });
      const res = await fetch(api, { headers: { 'User-Agent': WIKI_UA } });
      if (!res.ok) continue;
      const page = Object.values((await res.json()).query?.pages || {})[0];
      const src = page?.thumbnail?.source;
      if (!src || !/\.(jpe?g|png)$/i.test(src) || /map|range|distribution/i.test(page.pageimage || '')) continue;
      const img = await fetch(src, { headers: { 'User-Agent': WIKI_UA } });
      if (!img.ok) continue;
      fs.mkdirSync(WIKI_DIR, { recursive: true });
      const out = path.join(WIKI_DIR, `${file}.${/\.png$/i.test(src) ? 'png' : 'jpg'}`);
      fs.writeFileSync(out, Buffer.from(await img.arrayBuffer()));
      log(`using Wikipedia photo: ${page.title} (${page.pageimage})`);
      return out;
    } catch (e) { /* offline or blocked — carry on without */ }
  }
  log('no Wikipedia photo found — description only');
  return null;
}

async function draw([file, species, look, opts]) {
  const out = path.join(outDir, file + '.png');
  // Already drawn: a PNG from an earlier run, or the finished WebP that's in the app
  if ((fs.existsSync(out) || fs.existsSync(path.join(outDir, file + '.webp'))) && !FORCE) { console.log(`⏭  ${file} (exists — use --force to redo)`); return; }
  const log = m => console.log(`${file}: ${m}`);
  log('🎨 drawing…');
  // Real photo for anatomy: yours in scripts/fish-refs/<file>.jpg|jpeg|png|webp, else one from Wikipedia (kept out of git)
  const photoExt = ['jpg', 'jpeg', 'png', 'webp'].find(e => fs.existsSync(path.join(ROOT, 'scripts/fish-refs', `${file}.${e}`)));
  let photoPath = photoExt ? path.join(ROOT, 'scripts/fish-refs', `${file}.${photoExt}`) : null;
  if (photoPath) log('using your photo');
  else if (WIKI && !HARDSCAPE_MODE && !(opts && opts.base) && !file.endsWith('-glass')) {
    photoPath = await wikiPhoto(file, species, log);
  }
  const ext = photoPath ? path.extname(photoPath).slice(1).toLowerCase() : null;
  const photo = photoPath ? [
    { text: 'ANATOMY REFERENCE PHOTO of the real species — copy its exact body shape and proportions, head shape, eye position, mouth and barbel position, fin shapes and markings from this photo. Do NOT copy the photo\'s realism, lighting or background: draw it in the style of the style reference above. If the written description below disagrees with the photo, follow the written description.' },
    { inlineData: { mimeType: ext === 'jpg' ? 'image/jpeg' : `image/${ext}`, data: fs.readFileSync(photoPath).toString('base64') } },
  ] : [];
  // Variant: recolour the existing picture of this fish (keeps the exact same drawing)
  // The PNG from an earlier run, or else the finished WebP in the app (e.g. when run from GitHub Actions)
  const basePath = opts && opts.base ? ['png', 'webp'].map(e => path.join(outDir, `${opts.base}.${e}`)).find(p => fs.existsSync(p)) || null : null;
  if (opts && opts.base && !basePath) { log(`✗ needs images/fish/${opts.base}.png first`); return; }
  const body = basePath ? {
    contents: [{ role: 'user', parts: [
      { text: 'Here is an existing illustration of a fish:' },
      { inlineData: { mimeType: basePath.endsWith('.webp') ? 'image/webp' : 'image/png', data: fs.readFileSync(basePath).toString('base64') } },
      { text: `Redraw EXACTLY this same illustration — the same pose, body shape, ${opts.reshape ? '' : 'every fin shape and position, '}the same face, big eye, smile and cheek blush, the same outline, coloured-pencil texture and white background — ${opts.reshape ? 'changing the colours and FIN SHAPES as described here (keep the body, head and pose the same): ' : 'changing ONLY the colours of the body and fins to this colour variety: '}${look}\nKeep the eye, blush and outline as they are. Plain pure white background. Reply with the finished image only.` },
    ] }],
    generationConfig: { responseModalities: ['TEXT', 'IMAGE'], temperature: 0.4 },
  } : {
    contents: [{ role: 'user', parts: [
      { text: 'Style reference image (copy this art style exactly):' }, ...refs, ...photo,
      { text: HARDSCAPE_MODE
          ? `IMPORTANT: the style reference above is a fish — copy only its ART STYLE. Draw a piece of aquarium hardscape, not a fish: ${species}.\n\n${HARDSCAPE_STYLE}\n\nSUBJECT (draw THIS): ${species}.\nWHAT IT MUST LOOK LIKE: ${look}\n\nReply with the finished image only.`
          : PLANT_MODE
          ? `IMPORTANT: the style reference above is a fish — copy only its ART STYLE. Draw a PLANT, not a fish: ${species}.\n\n${PLANT_STYLE}\n\nSUBJECT (draw THIS plant): ${species}.\nWHAT IT MUST LOOK LIKE: ${look}\n\nReply with the finished image only.`
          : `IMPORTANT: the style reference above is a celestial pearl danio. Do NOT draw a celestial pearl danio and do NOT reuse its body, spots or colours. Draw a completely DIFFERENT animal: ${species}.\n\n${STYLE}\n\nSUBJECT (draw THIS animal): ${species}.\nWHAT IT MUST LOOK LIKE: ${look}\n\nReply with the finished image only.` },
    ] }],
    generationConfig: { responseModalities: ['TEXT', 'IMAGE'], temperature: 0.6 },
  };
  try {
    let res, json;
    // When Google is busy it either says so (429) or is just slow. Slow requests usually do
    // finish, so give each one up to 6 minutes; on "busy", wait longer each time before asking again.
    const TRIES = 6, WAITS = [30, 60, 120, 180, 240];
    for (let attempt = 1; ; attempt++) {
      try {
        res = await fetch(url, { method: 'POST', headers: { Authorization: `Bearer ${getToken()}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(360000) });
        json = await res.json();
      } catch (e) {
        if (e.name !== 'TimeoutError' && e.name !== 'AbortError') throw e;
        if (attempt >= 2) throw new Error('no answer from Google after 2 tries of 6 min — try again later');
        log('no answer after 6 min, asking again…');
        continue;
      }
      if (res.status === 401 && attempt < TRIES) { log('signing in again…'); getToken(true); continue; }   // token ran out
      const gotImage = res.ok && (json.candidates?.[0]?.content?.parts || []).some(p => p.inlineData);
      if (gotImage || attempt === TRIES || (res.status !== 429 && res.status !== 503 && !res.ok)) break;
      if (res.ok) { log('no picture, asking again…'); continue; }   // replied with text only
      const wait = WAITS[attempt - 1] + Math.round(Math.random() * 15);
      log(`Google is busy, waiting ${wait}s (try ${attempt} of ${TRIES})…`);
      await new Promise(r => setTimeout(r, wait * 1000));
    }
    if (res.status === 429) throw new Error('Google is too busy right now — run the same command again later (finished ones are skipped)');
    if (!res.ok) throw new Error(json.error ? json.error.message : res.statusText);
    const img = (json.candidates?.[0]?.content?.parts || []).find(p => p.inlineData);
    if (!img) throw new Error('no image returned' + (json.candidates?.[0]?.finishReason ? ` (${json.candidates[0].finishReason})` : ''));
    fs.writeFileSync(out, Buffer.from(img.inlineData.data, 'base64'));
    made.push(out);
    zipMade();
    log('✓ saved');
  } catch (e) {
    log('✗ ' + e.message);
  }
  await new Promise(r => setTimeout(r, 4000));   // gentle pace between fish
}

// A small pool: PARALLEL fish at a time
const queue = [...list];
await Promise.all(Array.from({ length: PARALLEL }, async () => { while (queue.length) await draw(queue.shift()); }));
if (made.length) {
  console.log(`\n📦 ${made.length} new image${made.length === 1 ? '' : 's'} zipped. Download them with:\n  cloudshell download ${path.basename(zipPath)}`);
} else {
  console.log('\nNothing new was made, so there\'s nothing to download.');
}
console.log('\nTo redo one: node scripts/generate-fish-images.mjs --only <name> --force');
