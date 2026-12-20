/**
 * Aquarium — Natural habitats
 * ────────────────────────────
 * Where each species in the guide lives in the wild, and one fun fact about it.
 * Shown as "In the wild" on the guide card; the facts also go on collectable cards.
 *
 * AQ_FISH_HABITAT[name] = [where from, flow, what the water's like, fun fact]
 *   flow: 'still' | 'gentle' | 'moderate' | 'fast'
 */

const AQ_FLOW = {
  still:    ['Still water', '🪷'],
  gentle:   ['Gentle flow', '🌊'],
  moderate: ['Steady flow', '🌊🌊'],
  fast:     ['Fast flow', '🌊🌊🌊'],
};

const AQ_FISH_HABITAT = {
  // Tetras
  'Neon tetra': ['Upper Amazon, South America', 'gentle', 'Shallow, shaded forest streams with tea-coloured water, a soft bed of fallen leaves and tangles of tree roots.', 'Their blue stripe can dim at night while they rest, then brighten up again in the morning.'],
  'Cardinal tetra': ['Rio Negro and Orinoco, South America', 'gentle', 'Dark blackwater streams and flooded forest, under overhanging plants, over sand and leaf litter.', 'Their red runs the whole length of the body — a neon tetra\'s only goes halfway.'],
  'Black neon tetra': ['Paraguay basin, Brazil', 'gentle', 'Slow, shaded streams and small rivers with plenty of plants along the banks.', 'The bright line above their eye glows like a little headlamp.'],
  'Ember tetra': ['Araguaia river, Brazil', 'gentle', 'Quiet, heavily planted backwaters with soft sandy beds and leaf litter.', 'One of the smallest tetras, at around 2 cm fully grown.'],
  'Black phantom tetra': ['Guaporé river, Brazil and Bolivia', 'gentle', 'Slow-moving rivers and pools with lots of plants and woody cover.', 'Males show off to each other with fins spread wide, but it\'s all pose and no harm.'],
  'Black skirt tetra': ['Paraguay and Guaporé basins, South America', 'gentle', 'Slow streams and pools at the edges of rivers, shaded by overhanging plants.', 'Their dark "skirt" fades to grey as they get older.'],
  'Serpae tetra': ['Amazon and Paraguay basins, South America', 'gentle', 'Still and slow waters around submerged roots, branches and plants.', 'Named after the serpa, the colour of the setting sun.'],
  'Rummy nose tetra': ['Lower Amazon, South America', 'moderate', 'Clear and blackwater rivers over sand, schooling tightly in mid-water.', 'Their red noses are a handy sign of how they feel — a bright nose is a happy one.'],
  'Glowlight tetra': ['Essequibo river, Guyana', 'gentle', 'Shaded forest creeks with dark, soft water and plenty of leaf litter.', 'Their stripe looks like it\'s lit from inside, like a glowing filament.'],
  'Lemon tetra': ['Tapajós river, Brazil', 'gentle', 'Slow tributaries thick with plants, in dappled light.', 'The yellow gets deeper and richer as they settle into a home.'],
  'Congo tetra': ['Congo basin, Central Africa', 'moderate', 'Murky, slow rivers with a sandy or muddy bed and plants along the banks.', 'One of the few tetras from Africa, with long, wispy fins on the males.'],
  'Bloodfin tetra': ['Paraná basin, South America', 'moderate', 'Rivers and streams across a wide range of temperatures, in open water.', 'Hardy little fish that can handle cooler water than most tetras.'],
  'Diamond tetra': ['Lake Valencia, Venezuela', 'gentle', 'A large, plant-rich lake and the streams that feed it.', 'Their scales sparkle like tiny cut gems as they grow up.'],
  'X-ray tetra': ['Amazon and Orinoco coasts, South America', 'gentle', 'Coastal rivers and swamps, often where fresh water meets a little salt.', 'You can see right through their body — hence the name.'],
  'Penguin tetra': ['Amazon basin, South America', 'gentle', 'Quiet streams with plants and fallen branches.', 'They swim at a slight head-up tilt, like a penguin waddling.'],
  'Bleeding heart tetra': ['Upper Amazon, Peru and Colombia', 'gentle', 'Shaded streams with leaf litter and soft, dark water.', 'The red spot on their side looks just like a little heart.'],
  'Silver tip tetra': ['São Francisco river, Brazil', 'moderate', 'Small streams with clear water and plants along the edges.', 'Each fin is tipped with white, like it\'s been dipped in paint.'],
  'Head and tail light tetra': ['Amazon basin, South America', 'gentle', 'Slow-moving streams and pools near riverbanks, under plant cover.', 'The gold spots at the head and tail flash like car lights.'],
  'Green neon tetra': ['Upper Orinoco and Rio Negro, South America', 'gentle', 'Soft, tea-coloured blackwater streams under a forest canopy.', 'Even smaller than the neon tetra, with the blue stripe running all the way to the tail.'],
  'Emperor tetra': ['Atrato River, Colombia', 'gentle', 'Slow, plant-lined rivers and creeks.', 'Males grow a little point in the middle of their tail, like a trident.'],
  'Buenos Aires tetra': ['Argentina, Paraguay and southern Brazil', 'gentle', 'Rivers, ponds and lakes, across a wide range of temperatures.', 'Named after the city: it comes from the Río de la Plata area.'],

  // Rasboras, danios, minnows
  'Harlequin rasbora': ['Malaysia, Sumatra and Thailand', 'gentle', 'Peat swamp streams with very soft, tea-dark water, shaded by forest.', 'They lay their eggs on the underside of broad leaves.'],
  'Chili rasbora': ['Borneo', 'still', 'Tiny blackwater pools in peat swamp forest, full of leaves and twigs.', 'Fully grown at around 2 cm — one of the smallest fish in the hobby.'],
  'Lambchop rasbora': ['Thailand and Cambodia', 'gentle', 'Slow, shaded streams and ponds with lots of plants.', 'The dark mark on their side is shaped like a little lamb chop.'],
  'Celestial pearl danio': ['Shan Plateau, Myanmar', 'still', 'Shallow, spring-fed ponds packed with grassy plants, in full sun.', 'Only described by scientists in 2007, after being found in a tiny area of ponds.'],
  'Zebra danio': ['India and Bangladesh', 'moderate', 'Shallow streams, rice paddies and ditches with clear water.', 'Always on the go — they\'ll happily race up and down the tank all day.'],
  'Pearl danio': ['Myanmar, Thailand and Sumatra', 'moderate', 'Clear hill streams with gravel beds.', 'Their shimmering colour changes depending on the angle of the light.'],
  'Leopard danio': ['South Asia (an aquarium-bred form)', 'moderate', 'Its zebra danio relatives live in shallow streams and paddy fields.', 'It\'s a spotted colour form of the zebra danio.'],
  'White cloud mountain minnow': ['Baiyun mountains, southern China', 'moderate', 'Cool, clear mountain streams over rocky and gravel beds.', 'Named after the White Cloud Mountain where they were first found.'],
  'Kubotai rasbora': ['Thailand and Myanmar', 'moderate', 'Clear forest streams with a gentle current.', 'Its green shine glows brightest under soft light.'],
  'Scissortail rasbora': ['Thailand, Malaysia and Indonesia', 'moderate', 'Open water in rivers and streams.', 'It flicks its black-and-white tail tips like scissors snipping.'],
  'Glowlight danio': ['Myanmar', 'moderate', 'Clear, cool hill streams with stones and plants.', 'The orange glow on their sides gets stronger as they settle in.'],

  // Barbs
  'Cherry barb': ['Sri Lanka', 'gentle', 'Shaded, slow rainforest streams with soft, muddy beds and plenty of plants.', 'Males turn a deep cherry red when they\'re showing off.'],
  'Tiger barb': ['Sumatra and Borneo', 'moderate', 'Clear or tea-coloured forest streams over sand and rocks, with plants.', 'They\'re famously cheeky — a big group keeps their energy pointed at each other.'],
  'Gold barb': ['Southern China and Vietnam', 'gentle', 'Ponds, streams and rice paddies in cooler subtropical areas.', 'The gold colour came from fish keepers; wild ones are a greener shade.'],
  'Rosy barb': ['Northern India and Bangladesh', 'gentle', 'Lakes and fast hill streams to slow lowland rivers — they\'re very adaptable.', 'Males blush pink-red when they\'re ready to breed.'],
  'Odessa barb': ['Myanmar', 'gentle', 'Lowland rivers and lakes with plants along the shore.', 'Named after Odessa, where they were first sold — not where they live.'],
  'Denison barb': ['Western Ghats, India', 'fast', 'Fast, clear, well-oxygenated hill rivers over pebbles and rocks.', 'Also called the roseline shark for its sleek shape and red stripe.'],
  'Black ruby barb': ['Sri Lanka', 'gentle', 'Shaded rainforest streams with soft, leafy bottoms.', 'Males turn a deep ruby red on the head when showing off.'],
  'Checker barb': ['Sumatra, Indonesia', 'gentle', 'Slow, plant-filled streams and pools.', 'Its scales make a checkerboard pattern along its sides.'],

  // Livebearers
  'Guppy': ['Northern South America and Trinidad', 'gentle', 'Shallow streams, ditches and ponds, often in sunny, plant-filled edges.', 'Guppies give birth to tiny, fully-formed babies rather than eggs.'],
  'Endler': ['Laguna de Patos, Venezuela', 'still', 'Warm, shallow lagoons and canals with lots of algae and plants.', 'Close cousins of guppies, often called "Endler\'s livebearers".'],
  'Molly': ['Southern USA to Central America', 'gentle', 'Coastal streams, marshes and lagoons — some even live in brackish water.', 'Mollies spend a lot of time grazing algae off every surface.'],
  'Platy': ['Mexico and Central America', 'gentle', 'Warm, slow streams, ditches and springs with lots of plants.', 'Platies can have a new batch of babies about every month.'],
  'Swordtail': ['Mexico and Central America', 'moderate', 'Streams and rivers with plenty of plants, often with a gentle current.', 'Only the males grow the long "sword" on their tail.'],

  // Bettas & gouramis
  'Betta': ['Thailand, Cambodia and Laos', 'still', 'Shallow rice paddies, marshes and slow ditches full of plants.', 'Bettas breathe air from the surface using a special organ called the labyrinth.'],
  'Dwarf gourami': ['India, Bangladesh and Pakistan', 'still', 'Slow, heavily planted streams, lakes and rice paddies.', 'Males build bubble nests at the surface, sometimes using bits of plant.'],
  'Honey gourami': ['India and Bangladesh', 'still', 'Weedy ponds, ditches and lakes with soft, warm water.', 'Males glow honey-gold with a dark throat when they\'re in the mood to breed.'],
  'Pearl gourami': ['Thailand, Malaysia and Indonesia', 'still', 'Lowland swamps and peat bogs with acidic water and dense plants.', 'Their bodies are covered in pearly dots, like a lace pattern.'],
  'Sparkling gourami': ['Southeast Asia', 'still', 'Shallow ditches, paddies and ponds with lots of floating plants.', 'They make little croaking sounds you can sometimes hear outside the tank.'],
  'Blue gourami': ['Southeast Asia', 'still', 'Marshes, swamps, canals and ponds with plenty of plants.', 'Also called the three spot gourami — the eye counts as the third spot.'],
  'Kissing gourami': ['Thailand to Indonesia', 'still', 'Slow, weedy lowland waters and swamps.', 'The "kissing" is actually a way of testing each other\'s strength.'],
  'Paradise fish': ['Eastern China, Korea and Vietnam', 'still', 'Rice paddies, ditches and slow backwaters, including cooler water.', 'One of the very first tropical fish kept in home aquariums in Europe.'],

  // Catfish, loaches & algae eaters
  'Corydoras': ['South America', 'gentle', 'Shallow streams and riverbanks with soft sand and leaf litter.', 'Corys sometimes wink — they roll their eyes down to look at the ground.'],
  'Sterbai corydoras': ['Guaporé river, Brazil and Bolivia', 'gentle', 'Warm, shallow streams over soft sand.', 'They\'re happy in warmer water than most corys.'],
  'Pygmy corydoras': ['Madeira river, Brazil', 'gentle', 'Shallow, plant-filled streams, often hovering in mid-water in groups.', 'Unlike most corys, they like to swim in mid-water rather than on the bottom.'],
  'Bristlenose pleco': ['Amazon basin, South America', 'moderate', 'Fast, clear streams with rocks, sunken wood and plenty of hiding spots.', 'The bushy "bristles" on adult males\' noses grow as they mature.'],
  'Common pleco': ['South America', 'moderate', 'Rivers and streams with wood and rocks to rasp algae from.', 'They can grow over 40 cm — a real gentle giant.'],
  'Otocinclus': ['South America', 'gentle', 'Shallow, plant-lined streams, grazing in groups on leaves and wood.', 'They can gulp air and use their gut to take in extra oxygen.'],
  'Kuhli loach': ['Malaysia, Sumatra and Borneo', 'gentle', 'Slow forest streams with soft sand and thick leaf litter to burrow in.', 'They love to squeeze into the tiniest gaps — and sometimes into filter intakes!'],
  'Clown loach': ['Borneo and Sumatra', 'moderate', 'Large rivers that flood each year, among rocks, roots and wood.', 'Clown loaches sometimes nap lying on their sides, which looks alarming but is normal.'],
  'Hillstream loach': ['Southern China and Southeast Asia', 'fast', 'Fast, rocky mountain streams with cool, oxygen-rich water.', 'Their flat bodies work like suction cups to cling on in strong currents.'],
  'Dojo loach': ['East Asia', 'still', 'Muddy ponds, rice paddies and slow streams.', 'Also called the weather loach — they get more active when the air pressure drops.'],
  'Siamese algae eater': ['Thailand and Malaysia', 'moderate', 'Fast-flowing streams and flooded forest with rocks and wood.', 'They often rest on leaves and rocks, propped up on their fins.'],
  'Glass catfish': ['Thailand', 'moderate', 'Large, murky rivers, schooling in open water.', 'Their body is so clear you can see their bones.'],
  'Pictus catfish': ['Amazon and Orinoco, South America', 'moderate', 'Rivers with sandy beds, active at night.', 'Their long whiskers can stretch past their tail.'],
  'Upside-down catfish': ['Congo basin, Central Africa', 'gentle', 'Forested rivers, hanging around under logs and overhanging branches.', 'They really do swim upside down — even their colours are reversed to match.'],
  'Clown pleco': ['Venezuela and Colombia', 'moderate', 'Rivers with lots of sunken wood and tangled roots.', 'It really does eat wood, scraping off tiny bits as part of its diet.'],
  'Rubber lip pleco': ['Colombia and Venezuela', 'moderate', 'Rocky, flowing rivers.', 'Its wide lips work like a suction cup on rocks.'],
  'Yoyo loach': ['India, Nepal and Pakistan', 'moderate', 'Rivers and streams with sandy and pebbly bottoms.', 'Young ones have markings that spell out Y-O-Y-O.'],
  'Zebra loach': ['Western Ghats, India', 'moderate', 'Clear, flowing streams with rocks and pebbles.', 'Named for its bold stripes, and no two look quite the same.'],
  'Chinese algae eater': ['Southeast Asia', 'fast', 'Fast rivers and streams, clinging to rocks.', 'Despite the name, it doesn\'t come from China.'],
  'Rainbow shark': ['Mekong basin, Southeast Asia', 'moderate', 'Rivers with sandy bottoms, rocks and wood.', 'Not a real shark: it\'s a kind of minnow with a shark-like shape.'],

  // Cichlids
  'Angelfish': ['Amazon basin, South America', 'gentle', 'Slow, plant-filled waters among tall reeds and sunken branches.', 'Their tall, flat shape helps them slip between upright reeds.'],
  'Discus': ['Amazon basin, South America', 'gentle', 'Warm, soft blackwater around fallen trees and flooded forest.', 'Discus parents feed their babies a special slime from their own skin.'],
  'German blue ram': ['Orinoco basin, Venezuela and Colombia', 'gentle', 'Warm, shallow savanna pools and streams with sand and leaf litter.', 'They sift through sand mouthful by mouthful, looking for snacks.'],
  'Bolivian ram': ['Bolivia and Brazil', 'gentle', 'Slow, shallow rivers and pools with a sandy bed.', 'Slightly bigger and a bit hardier than their German blue cousins.'],
  'Apistogramma': ['South America', 'gentle', 'Shallow forest streams with leaf litter, sticks and small caves.', 'Their name means "uneven line", after the broken stripe on many species.'],
  'Kribensis': ['Nigeria and Cameroon, West Africa', 'gentle', 'Slow coastal rivers, often with a little salt in the water and lots of plants.', 'Parents guard their babies together, herding them around like a little cloud.'],
  'Convict cichlid': ['Central America', 'moderate', 'Rocky streams and rivers with wood and caves.', 'The black stripes look a bit like an old-fashioned prison uniform.'],
  'Firemouth cichlid': ['Mexico and Guatemala', 'gentle', 'Slow rivers and sinkholes with soft beds and lots of plants.', 'They flare out their bright red throats to look bigger.'],
  'Oscar': ['Amazon basin, South America', 'gentle', 'Slow rivers and flooded forest with roots and branches.', 'Known as "water puppies" for recognising their people.'],
  'African cichlid': ['Lake Malawi, East Africa', 'gentle', 'Rocky shores of a huge, clear lake with hard, alkaline water.', 'Many mbuna mums carry their eggs and babies in their mouths.'],
  'Electric blue acara': ['Bred in aquariums, from the blue acara of South America', 'gentle', 'Its wild relatives live in calm, plant-filled rivers.', 'This bright blue colour form was developed by fishkeepers.'],

  // Others
  'Goldfish': ['East Asia (bred from wild carp)', 'still', 'Their wild ancestors live in ponds, lakes and slow rivers, often cool and muddy.', 'Goldfish were first kept for their colour over a thousand years ago in China.'],
  'Hatchetfish': ['South America', 'still', 'Just under the surface of slow, shaded streams and pools.', 'They can leap clean out of the water to escape danger — a lid is a must.'],
  'Pencilfish': ['Amazon basin, South America', 'gentle', 'Slow, shaded streams with lots of plants and leaf litter.', 'Their night-time colours look completely different to their daytime ones.'],
  'Boesemani rainbowfish': ['Ajamaru Lakes, West Papua', 'gentle', 'Clear, plant-filled lakes and the streams around them.', 'Half blue and half orange — and the colours get stronger with age.'],
  'Dwarf neon rainbowfish': ['Western New Guinea', 'moderate', 'Clear, plant-filled streams and swamps.', 'Males flash their red fins at each other in a little dance.'],
  'Rainbowfish': ['Australia and New Guinea', 'moderate', 'Clear rivers, streams and lakes with plenty of plants.', 'Their colours often look their best in the morning light.'],
  'Pea puffer': ['Western Ghats, India', 'gentle', 'Slow, heavily planted rivers and backwaters.', 'Fully grown at around 3 cm — about the size of a pea.'],
  'Killifish': ['Africa and the Americas', 'still', 'Temporary pools and puddles that can dry up for part of the year.', 'Some killifish eggs can wait in dried-out mud until the rain comes back.'],
  'Bumblebee goby': ['Southeast Asia', 'gentle', 'Brackish coastal water, mangroves and river mouths.', 'They perch on rocks and hop about rather than swim.'],
  'Threadfin rainbowfish': ['New Guinea and northern Australia', 'still', 'Swampy, weedy pools and lily-filled lagoons.', 'Males have long, flowing threads trailing from their fins.'],
  'Spotted blue-eye': ['Northern Australia and New Guinea', 'still', 'Swamps, lily-filled lagoons and slow, plant-choked streams, often tinted by tannins.', 'Males flick open their big spotted fins to show off to females and rivals.'],
  'Forktail blue-eye': ['Papua New Guinea', 'gentle', 'Clear streams with plenty of plants.', 'Named for its bright blue eyes and forked yellow tail.'],
  'Medaka': ['Japan, China and Korea', 'still', 'Rice paddies, ponds and slow ditches.', 'Medaka have been to space: they bred aboard a space shuttle in 1994.'],
  'Cherry shrimp': ['Taiwan', 'gentle', 'Plant-filled streams and ponds, grazing on algae and biofilm.', 'The bright red colour was bred by fish keepers — wild ones are brownish.'],
  'Amano shrimp': ['Japan and Taiwan', 'moderate', 'Rivers and streams; their larvae drift out to sea and swim back as adults.', 'Named after Takashi Amano, who made them famous for eating algae.'],
  'Ghost shrimp': ['Southern USA', 'gentle', 'Lakes, ponds and slow rivers.', 'Almost completely see-through — you can watch their food go down.'],
  'Crystal red shrimp': ['Southern China (bred in Japan)', 'gentle', 'Their wild bee-shrimp relatives live in cool, clean streams with leaf litter.', 'Bred from bee shrimp by a Japanese keeper in the 1990s.'],
  'Nerite snail': ['Coasts of Africa, Asia and the Pacific', 'moderate', 'Rocky streams and river mouths where fresh water meets the sea.', 'They lay little white eggs that only hatch in salty water.'],
  'Mystery snail': ['South America', 'still', 'Ponds, swamps and slow rivers.', 'They have a breathing tube like a snorkel they can stretch up to the surface.'],
  'Ramshorn snail': ['Worldwide', 'still', 'Ponds, lakes and slow, weedy waters.', 'Their shell is coiled flat, like a ram\'s horn.'],
  'Bamboo shrimp': ['Southeast Asia', 'moderate', 'Flowing streams, holding on in the current.', 'It catches food with feathery fans instead of claws.'],
  'Giant African fan shrimp': ['West Africa and north-eastern South America', 'fast', 'Fast, rocky rivers, clinging to stones and wood in the current.', 'It can change colour after a moult, from cream or brown to a soft powder blue.'],
  'Malaysian trumpet snail': ['Africa and southern Asia', 'gentle', 'Soft-bottomed streams and ponds.', 'It spends the day burrowing, which stirs and airs the sand.'],
  'Assassin snail': ['Southeast Asia', 'gentle', 'Sandy riverbeds where it burrows.', 'It hunts other snails using a long snout.'],
  'Dwarf orange crayfish': ['Mexico', 'gentle', 'Lakes and slow streams with plants and hiding spots.', 'It sheds its whole shell to grow, then hides while the new one hardens.'],
};

/** The habitat entry for a species row: { from, flow, wild, fact } or null. */
function aqFishHabitat(sp) {
  const h = sp && AQ_FISH_HABITAT[sp[0]];
  return h ? { from: h[0], flow: h[1], wild: h[2], fact: h[3] } : null;
}

window.AQ_FISH_HABITAT = AQ_FISH_HABITAT;
window.AQ_FLOW = AQ_FLOW;
window.aqFishHabitat = aqFishHabitat;
