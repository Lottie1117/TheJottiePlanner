#!/usr/bin/env node
/**
 * Generate fish-guide illustrations with Google's Gemini image model (Vertex AI),
 * all in one house style, using the two ChatGPT illustrations in
 * scripts/fish-style/ as style references.
 *
 * Run from Cloud Shell (already signed in as you — no API key needed):
 *   gcloud services enable aiplatform.googleapis.com     (once)
 *   node scripts/generate-fish-images.mjs                 (all fish below)
 *   node scripts/generate-fish-images.mjs --only betta    (one fish, by file name)
 *   node scripts/generate-fish-images.mjs --force         (redo ones that already exist)
 *   node scripts/generate-fish-images.mjs --model <id> --location <region>
 *
 * Images are saved to images/fish/<file>.png. Review them, redo any that look
 * wrong with --only <file> --force, then zip and download:
 *   zip -r fish.zip images/fish && cloudshell download fish.zip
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
const FORCE = process.argv.includes('--force');

// ── The house style ─────────────────────────────────────────────────
const STYLE = `
Create ONE illustration of a single aquarium animal, matching the art style of the reference images exactly.

ART STYLE (match the references closely):
- Hand-painted digital illustration that looks like premium watercolour and coloured pencil — a charming, slightly
  cute field-guide sticker, not a photo and not flat vector art.
- Strict side profile, facing RIGHT, the whole animal visible, horizontal and level, centred, filling about 80% of
  the image width with an even margin all round.
- A thin hand-inked outline in warm dark brown (not black) around the body and around every fin, slightly varying
  in weight like a fine pen.
- Body painted with smooth, saturated but natural colour gradients; fine scale texture drawn as small overlapping
  arcs; a gentle iridescent sheen where the species is iridescent; a few small soft white highlight strokes along
  the back and belly.
- Fins semi-translucent: colour fading towards near-clear edges, with fine thin fin rays radiating from the base,
  and the species' fin markings painted on top.
- A large, glossy, friendly eye — slightly oversized: dark pupil, warm amber/orange iris ring, a crisp white
  catch-light, thin dark outline.
- Small closed mouth, the gill cover suggested with one soft curved line, a faint rose-pink blush behind the eye.
- Soft even lighting, no cast shadow, no drop shadow.

BACKGROUND: plain solid pure white (#FFFFFF) only. No checkerboard pattern, no transparency grid, no water,
no plants, no gravel, no bubbles, no border, no frame, no text, no labels, no watermark.

ACCURACY: the species' real body shape, fin shapes, fin count, markings and colours must be correct, as an expert
fishkeeper would recognise it instantly. Only the art style is taken from the references — never copy the
references' species, markings or colours.`.trim();

// ── The fish (file name, species, what it must look like) ──────────
const FISH = [
  ['neon-tetra', 'Neon tetra (Paracheirodon innesi)',
    'Small slim torpedo-shaped tetra. A vivid iridescent electric-blue stripe runs from the eye to the adipose fin; below it, bright red covers ONLY the rear half of the lower body, from mid-body to the tail base; silvery-white belly at the front. Clear, nearly colourless fins.'],
  ['betta', 'Betta / Siamese fighting fish (Betta splendens), male veiltail',
    'Male veiltail betta: deep red body with a blue iridescent sheen on the scales, very long flowing drooping tail fin, tall flowing dorsal fin and long flowing anal fin all in rich red with blue edges and fine rays. Upturned mouth, slender body, long thin pelvic fins.'],
  ['guppy', 'Male fancy guppy (Poecilia reticulata)',
    'Small slender male guppy with a large fan/delta tail that is longer than the body, patterned in orange, blue and black; body pale silvery-olive with iridescent blue and orange spots; small colourful dorsal fin.'],
  ['corydoras', 'Bronze corydoras catfish (Corydoras aeneus)',
    'Small armoured catfish, rounded head with a downturned mouth and two pairs of short whisker-like barbels; metallic bronze-green flank with an iridescent green-blue patch, two rows of bony plates along the side, pinkish-tan belly, small adipose fin, forked tail, sturdy pectoral spines.'],
  ['cherry-shrimp', 'Red cherry shrimp (Neocaridina davidi)',
    'A small freshwater SHRIMP, not a fish: solid bright cherry-red semi-translucent body, curved segmented abdomen and fan tail, long thin antennae swept back, small walking legs and swimmerets underneath, small dark eyes on short stalks. Keep the same painted style and outline.'],
  ['zebra-danio', 'Zebra danio (Danio rerio)',
    'Slim, elongated small fish with five even horizontal stripes of deep blue-black alternating with silvery-gold, running from the gill to the tail and continuing into the tail fin; the anal fin is also striped; two pairs of tiny barbels.'],
  ['goldfish', 'Fancy goldfish, fantail (Carassius auratus)',
    'Fantail goldfish: short rounded egg-shaped body in rich orange with metallic sheen, a large split double tail with flowing lobes, tall dorsal fin, paired pelvic and anal fins, all orange with paler translucent edges.'],
  ['opaline-gourami', 'Opaline gourami (three-spot gourami colour form, Trichogaster trichopterus)',
    'Oval, laterally compressed gourami. Silvery powder-blue body marbled with darker steel-blue/indigo irregular blotches; long thread-like pelvic "feeler" fins trailing under the body; small pointed dorsal; very long anal fin running from belly to tail; anal and tail fins with tiny pale spots.'],
  ['black-phantom-tetra', 'Black phantom tetra (Hyphessobrycon megalopterus), male',
    'Deep-bodied diamond-shaped tetra with a translucent silvery-grey body, a vertical black shoulder patch outlined in silver behind the gill; tall sail-like jet-black dorsal fin, black-tinted anal fin and black pelvic fins; tail fin clear grey.'],
  ['bristlenose-pleco', 'Bristlenose pleco (Ancistrus sp.)',
    'Armoured suckermouth catfish with a broad flattened head and a flat belly; dark olive-brown body covered in small pale cream spots; fleshy branching bristles on the snout; underslung round sucker mouth; large spiny sail-like dorsal fin; wide spiny pectoral fins; small adipose fin; tail fin with a pale edge.'],
];

// ── Run ─────────────────────────────────────────────────────────────
const token = execSync('gcloud auth print-access-token', { encoding: 'utf8' }).trim();
const host = LOCATION === 'global' ? 'aiplatform.googleapis.com' : `${LOCATION}-aiplatform.googleapis.com`;
const url = `https://${host}/v1/projects/${PROJECT}/locations/${LOCATION}/publishers/google/models/${MODEL}:generateContent`;
const refs = ['reference-single.webp', 'reference-sheet.webp'].map(f => ({
  inlineData: { mimeType: 'image/webp', data: fs.readFileSync(path.join(ROOT, 'scripts/fish-style', f)).toString('base64') },
}));
const outDir = path.join(ROOT, 'images/fish');
fs.mkdirSync(outDir, { recursive: true });

const list = FISH.filter(([file]) => !ONLY || file === ONLY);
if (!list.length) { console.error(`No fish called "${ONLY}". Options: ${FISH.map(f => f[0]).join(', ')}`); process.exit(1); }

for (const [file, species, look] of list) {
  const out = path.join(outDir, file + '.png');
  if (fs.existsSync(out) && !FORCE) { console.log(`⏭  ${file} (exists — use --force to redo)`); continue; }
  process.stdout.write(`🎨 ${file} … `);
  const body = {
    contents: [{ role: 'user', parts: [
      { text: 'Style reference images (art style only):' }, ...refs,
      { text: `${STYLE}\n\nSUBJECT: ${species}.\nWHAT IT MUST LOOK LIKE: ${look}` },
    ] }],
    generationConfig: { responseModalities: ['TEXT', 'IMAGE'], temperature: 0.6 },
  };
  try {
    const res = await fetch(url, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error ? json.error.message : res.statusText);
    const img = (json.candidates?.[0]?.content?.parts || []).find(p => p.inlineData);
    if (!img) throw new Error('no image returned' + (json.candidates?.[0]?.finishReason ? ` (${json.candidates[0].finishReason})` : ''));
    fs.writeFileSync(out, Buffer.from(img.inlineData.data, 'base64'));
    console.log('✓ saved images/fish/' + file + '.png');
  } catch (e) {
    console.log('✗ ' + e.message);
  }
}
console.log('\nDone. Review them, redo any with --only <name> --force, then:\n  zip -r fish.zip images/fish && cloudshell download fish.zip');
