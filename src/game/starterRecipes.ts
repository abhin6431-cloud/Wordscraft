export interface StaticRecipeEntry {
  name: string;
  emoji: string;
  category: string;
  lore: string;
  meaning?: string;
}

export function resolveStaticRecipeMeaning(
  entry: StaticRecipeEntry,
  first?: string,
  second?: string
): string {
  const explicit = entry.meaning?.trim();
  if (explicit) return explicit;
  const lore = entry.lore?.trim();
  if (lore) return lore;
  if (first?.trim() && second?.trim()) {
    return `Crafted from ${first.trim()} + ${second.trim()}.`;
  }
  return `A newly crafted ${entry.name} discovery.`;
}

export function normalizeCombinationKey(a: string, b: string): string {
  const cleanA = a.trim().toLowerCase().replace(/\s+/g, ' ');
  const cleanB = b.trim().toLowerCase().replace(/\s+/g, ' ');
  return cleanA <= cleanB ? `${cleanA}+${cleanB}` : `${cleanB}+${cleanA}`;
}

const RAW_STATIC_RECIPES: ReadonlyArray<readonly [string, string, StaticRecipeEntry]> = [
  // === Classic Alchemy Core & Elements ===
  ['earth', 'fire', { name: 'Lava', emoji: '🌋', category: 'Mineral', lore: 'Molten stone forged in deep tectonic heat.' }],
  ['fire', 'water', { name: 'Steam', emoji: '💨', category: 'Element', lore: 'Vapor rising where flame meets tide.' }],
  ['earth', 'water', { name: 'Mud', emoji: '🟤', category: 'Nature', lore: 'Rich, wet clay ready for shaping.' }],
  ['fire', 'wind', { name: 'Smoke', emoji: '🌫️', category: 'Element', lore: 'Drifting embers carried on warm air.' }],
  ['water', 'wind', { name: 'Rain', emoji: '🌧️', category: 'Nature', lore: 'Sky-borne droplets returning to the earth.' }],
  ['earth', 'wind', { name: 'Dust', emoji: '🌫️', category: 'Mineral', lore: 'Fine mineral grains swept across plains.' }],
  ['dirt', 'wind', { name: 'Dust', emoji: '🌫️', category: 'Mineral', lore: 'Dry earth lifted into a swirling haze.' }],
  ['fire', 'fire', { name: 'Energy', emoji: '⚡', category: 'Energy', lore: 'Concentrated radiance sparking to life.' }],
  ['water', 'water', { name: 'Ocean', emoji: '🌊', category: 'Nature', lore: 'Vast currents stretching beyond the horizon.' }],
  ['earth', 'earth', { name: 'Mountain', emoji: '⛰️', category: 'Mineral', lore: 'Ancient stone thrust skyward.' }],
  ['wind', 'wind', { name: 'Gale', emoji: '🌪️', category: 'Element', lore: 'Whirling currents of untamed atmosphere.' }],
  ['lava', 'water', { name: 'Obsidian', emoji: '🪨', category: 'Mineral', lore: 'Volcanic glass quenched in dark water.' }],
  ['fire', 'mud', { name: 'Brick', emoji: '🧱', category: 'Construct', lore: 'Kiln-hardened earth built to endure.' }],
  ['earth', 'rain', { name: 'Plant', emoji: '🌱', category: 'Nature', lore: 'First green shoots waking in damp soil.' }],
  ['fire', 'plant', { name: 'Ash', emoji: '⚱️', category: 'Mineral', lore: 'Quiet mineral memory left after flame.' }],
  ['fire', 'wood', { name: 'Charcoal', emoji: '🪵', category: 'Mineral', lore: 'Slow-burned timber glowing with steady heat.' }],
  ['plant', 'water', { name: 'Lotus', emoji: '🪷', category: 'Nature', lore: 'Still blossoms floating on clear water.' }],
  ['energy', 'water', { name: 'Lightning', emoji: '🌩️', category: 'Energy', lore: 'Sky-splitting arc of atmospheric charge.' }],
  ['dust', 'fire', { name: 'Gunpowder', emoji: '💥', category: 'Energy', lore: 'Volatile grains awaiting a single spark.' }],
  ['brick', 'brick', { name: 'Wall', emoji: '🏰', category: 'Construct', lore: 'Mortar and stone raised into shelter.' }],
  ['energy', 'wind', { name: 'Storm', emoji: '⛈️', category: 'Nature', lore: 'Thunderclouds gathering force in motion.' }],
  ['lava', 'wind', { name: 'Glass', emoji: '🔮', category: 'Mineral', lore: 'Cooled silica polished into clarity.' }],
  ['fire', 'ocean', { name: 'Salt', emoji: '🧂', category: 'Mineral', lore: 'Crystalline residue left by evaporated seas.' }],
  ['mountain', 'water', { name: 'River', emoji: '🏞️', category: 'Nature', lore: 'Carved stone channels flowing toward the sea.' }],
  ['glass', 'lightning', { name: 'Prism', emoji: '🌈', category: 'Energy', lore: 'Refracted light split into pure spectrum.' }],
  ['plant', 'wind', { name: 'Pollen', emoji: '🌼', category: 'Nature', lore: 'Golden seeds drifting to distant meadows.' }],
  ['mud', 'plant', { name: 'Swamp', emoji: '🐊', category: 'Nature', lore: 'Mossy wetlands teeming with primordial nutrients.' }],
  ['energy', 'swamp', { name: 'Life', emoji: '🧬', category: 'Nature', lore: 'First self-sustaining spark stirring in warm pools.' }],
  ['earth', 'life', { name: 'Human', emoji: '🧑', category: 'Life', lore: 'Curious wanderer shaping tools and stories.' }],
  ['fire', 'smoke', { name: 'Night', emoji: '🌙', category: 'Cosmos', lore: 'Starry hush settling after glowing embers fade.' }],
  ['human', 'night', { name: 'Vampire', emoji: '🧛', category: 'Myth', lore: 'Velvet-caped nocturnal creature of legend.' }],
  ['earth', 'steam', { name: 'Geyser', emoji: '⛲', category: 'Nature', lore: 'Pressurized hot spring erupting toward the sky.' }],
  ['mud', 'wind', { name: 'Clay', emoji: '🏺', category: 'Mineral', lore: 'Smooth earth shaped cleanly on a potter wheel.' }],
  ['clay', 'fire', { name: 'Pottery', emoji: '🏺', category: 'Construct', lore: 'Kiln-fired vessel glazed for daily use.' }],
  ['plant', 'plant', { name: 'Forest', emoji: '🌲', category: 'Nature', lore: 'Canopy of ancient trunks sheltering quiet trails.' }],
  ['forest', 'rain', { name: 'Jungle', emoji: '🌴', category: 'Nature', lore: 'Emerald rainforest alive with mist and canopy.' }],
  ['ocean', 'wind', { name: 'Wave', emoji: '🌊', category: 'Nature', lore: 'Rolling crest carried across open blue water.' }],
  ['earth', 'wave', { name: 'Beach', emoji: '🏖️', category: 'Nature', lore: 'Warm shoreline polished by endless surf.' }],
  ['beach', 'fire', { name: 'Sand', emoji: '⏳', category: 'Mineral', lore: 'Sun-bleached grains sifting softly in the breeze.' }],
  ['fire', 'sand', { name: 'Glass', emoji: '🔮', category: 'Mineral', lore: 'Crystalline clarity fused from desert grains.' }],
  ['sand', 'wind', { name: 'Dune', emoji: '🏜️', category: 'Nature', lore: 'Sculpted golden ridge shifting under desert wind.' }],
  ['fire', 'mountain', { name: 'Volcano', emoji: '🌋', category: 'Nature', lore: 'Towering peak crowned with glowing magma.' }],
  ['volcano', 'water', { name: 'Island', emoji: '🏝️', category: 'Nature', lore: 'Lush volcanic haven rising from deep waters.' }],
  ['human', 'island', { name: 'Village', emoji: '🏘️', category: 'Construct', lore: 'Cozy coastal settlement built from timber and stone.' }],
  ['village', 'village', { name: 'City', emoji: '🏙️', category: 'Construct', lore: 'Bustling skyline humming with lights and streets.' }],
  ['city', 'night', { name: 'Skyline', emoji: '🌃', category: 'Cosmos', lore: 'Illuminated towers reflecting beneath twilight stars.' }],
  ['life', 'water', { name: 'Fish', emoji: '🐟', category: 'Nature', lore: 'Silver swimmer gliding effortlessly through currents.' }],
  ['life', 'wind', { name: 'Bird', emoji: '🐦', category: 'Nature', lore: 'Feathered glider riding high thermals.' }],
  ['bird', 'fire', { name: 'Phoenix', emoji: '🔥', category: 'Myth', lore: 'Radiant firebird rising anew from golden embers.' }],
  ['night', 'wind', { name: 'Star', emoji: '⭐', category: 'Cosmos', lore: 'Distant beacon glimmering across dark skies.' }],
  ['star', 'star', { name: 'Galaxy', emoji: '🌌', category: 'Cosmos', lore: 'Spiral wheel of billions of glowing suns.' }],
  ['energy', 'galaxy', { name: 'Cosmos', emoji: '🪐', category: 'Cosmos', lore: 'Infinite expanse weaving worlds and nebulae.' }],
  ['cosmos', 'life', { name: 'Universe', emoji: '🌌', category: 'Cosmos', lore: 'The boundless cosmos alive with galaxies, light, and time.' }],
  ['rain', 'star', { name: 'Comet', emoji: '☄️', category: 'Cosmos', lore: 'Icy traveler trailing luminous stardust.' }],
  ['human', 'star', { name: 'Astronaut', emoji: '🧑‍🚀', category: 'Cosmos', lore: 'Explorer charting orbits beyond the atmosphere.' }],
  ['fire', 'obsidian', { name: 'Blade', emoji: '🗡️', category: 'Construct', lore: 'Keen volcanic edge honed by heat.' }],
  ['blade', 'human', { name: 'Knight', emoji: '🛡️', category: 'Myth', lore: 'Armored guardian sworn to honor and quests.' }],

  // === Expanded Weather, Sky & Nature ===
  ['steam', 'wind', { name: 'Cloud', emoji: '☁️', category: 'Nature', lore: 'Drifting fleece of condensed sky vapor.' }],
  ['cloud', 'water', { name: 'Rain', emoji: '🌧️', category: 'Nature', lore: 'Silver showers spilling from heavy skies.' }],
  ['cloud', 'energy', { name: 'Thunder', emoji: '⛈️', category: 'Energy', lore: 'Deep atmospheric roll shaking the horizon.' }],
  ['cloud', 'cold', { name: 'Snow', emoji: '❄️', category: 'Nature', lore: 'Crystalline flakes drifting in hushed winter air.' }],
  ['water', 'cold', { name: 'Ice', emoji: '🧊', category: 'Element', lore: 'Frozen clarity locked in crisp geometric lattices.' }],
  ['ice', 'wind', { name: 'Blizzard', emoji: '🌨️', category: 'Nature', lore: 'Howling whiteout racing across frozen ridges.' }],
  ['ice', 'mountain', { name: 'Glacier', emoji: '🏔️', category: 'Nature', lore: 'Slow river of ancient compressed ice.' }],
  ['rain', 'sun', { name: 'Rainbow', emoji: '🌈', category: 'Nature', lore: 'Prismatic arch spanning cleared storm clouds.' }],
  ['fire', 'star', { name: 'Sun', emoji: '☀️', category: 'Cosmos', lore: 'Blazing hearth anchoring every planetary orbit.' }],
  ['sun', 'water', { name: 'Mist', emoji: '🌫️', category: 'Nature', lore: 'Soft morning veil rising off warm lakes.' }],
  ['earth', 'sun', { name: 'Desert', emoji: '🏜️', category: 'Nature', lore: 'Sun-baked expanse of shifting golden dunes.' }],
  ['plant', 'sun', { name: 'Flower', emoji: '🌸', category: 'Nature', lore: 'Bright petals opening to catch morning rays.' }],
  ['flower', 'wind', { name: 'Perfume', emoji: '🌺', category: 'Concept', lore: 'Sweet botanical breeze lingering in the air.' }],
  ['flower', 'water', { name: 'Nectar', emoji: '🍯', category: 'Nature', lore: 'Golden sweetness gathered at the heart of blooms.' }],
  ['flower', 'life', { name: 'Bee', emoji: '🐝', category: 'Nature', lore: 'Busy pollinator dancing between sunny meadows.' }],
  ['bee', 'flower', { name: 'Honey', emoji: '🍯', category: 'Culinary', lore: 'Amber syrup spun gently inside wax combs.' }],
  ['forest', 'life', { name: 'Deer', emoji: '🦌', category: 'Nature', lore: 'Graceful woodland wanderer stepping through ferns.' }],
  ['ocean', 'life', { name: 'Whale', emoji: '🐋', category: 'Nature', lore: 'Gentle ocean giant singing across deep trenches.' }],
  ['sand', 'life', { name: 'Camel', emoji: '🐪', category: 'Nature', lore: 'Patient desert traveler striding over tall dunes.' }],
  ['ice', 'life', { name: 'Penguin', emoji: '🐧', category: 'Nature', lore: 'Tuxedoed swimmer gliding across Antarctic ice.' }],
  ['mud', 'life', { name: 'Frog', emoji: '🐸', category: 'Nature', lore: 'Pond-side leaper serenading summer twilight.' }],
  ['plant', 'earth', { name: 'Tree', emoji: '🌳', category: 'Nature', lore: 'Deep-rooted sentinel branching into leafy shade.' }],
  ['tree', 'blade', { name: 'Wood', emoji: '🪵', category: 'Construct', lore: 'Warm grained timber ready for joinery.' }],
  ['tree', 'tree', { name: 'Orchard', emoji: '🍎', category: 'Nature', lore: 'Sunlit rows heavy with ripening fruit.' }],
  ['tree', 'sun', { name: 'Fruit', emoji: '🍑', category: 'Nature', lore: 'Sweet sun-warmed harvest plucked from the bough.' }],
  ['tree', 'rain', { name: 'Moss', emoji: '🌿', category: 'Nature', lore: 'Velvet green carpet hugging shaded bark.' }],
  ['river', 'earth', { name: 'Canyon', emoji: '🏜️', category: 'Nature', lore: 'Layered red cliffs carved by millennia of water.' }],
  ['river', 'river', { name: 'Delta', emoji: '🏞️', category: 'Nature', lore: 'Braided fertile waterways fanning toward the sea.' }],
  ['mountain', 'mountain', { name: 'Range', emoji: '⛰️', category: 'Nature', lore: 'Endless jagged peaks marching across the sky.' }],
  ['island', 'island', { name: 'Archipelago', emoji: '🏝️', category: 'Nature', lore: 'Necklace of emerald isles ringed by turquoise reefs.' }],
  ['ocean', 'ocean', { name: 'Abyss', emoji: '🌊', category: 'Nature', lore: 'Midnight trench humming with bioluminescent life.' }],
  ['wave', 'wind', { name: 'Tsunami', emoji: '🌊', category: 'Nature', lore: 'Towering wall of surging ocean momentum.' }],
  ['storm', 'water', { name: 'Hurricane', emoji: '🌀', category: 'Nature', lore: 'Spinning cyclone churning clouds over warm seas.' }],
  ['gale', 'sand', { name: 'Sandstorm', emoji: '🌪️', category: 'Nature', lore: 'Amber curtain sweeping swiftly across the dunes.' }],
  ['gale', 'earth', { name: 'Tornado', emoji: '🌪️', category: 'Nature', lore: 'Twisting funnel touching down over open plains.' }],
  ['earth', 'lava', { name: 'Stone', emoji: '🪨', category: 'Mineral', lore: 'Dense bedrock cooled into timeless strength.' }],
  ['stone', 'water', { name: 'Pebble', emoji: '🪨', category: 'Mineral', lore: 'River-tumbled gem polished smooth by currents.' }],
  ['stone', 'wind', { name: 'Sand', emoji: '⏳', category: 'Mineral', lore: 'Weathered mineral grains sculpted by patient gusts.' }],
  ['stone', 'fire', { name: 'Metal', emoji: '⚙️', category: 'Mineral', lore: 'Smelted ore shining with forged resilience.' }],
  ['metal', 'fire', { name: 'Steel', emoji: '🔩', category: 'Mineral', lore: 'Tempered alloy honed for bridges and tools.' }],
  ['metal', 'water', { name: 'Rust', emoji: '🧱', category: 'Mineral', lore: 'Warm ochre patina blooming on weathered iron.' }],
  ['metal', 'energy', { name: 'Magnet', emoji: '🧲', category: 'Energy', lore: 'Invisible pull aligning iron across empty space.' }],
  ['metal', 'lightning', { name: 'Wire', emoji: '🔌', category: 'Construct', lore: 'Conductive filament carrying sparks cleanly.' }],
  ['metal', 'stone', { name: 'Tool', emoji: '🛠️', category: 'Construct', lore: 'Balanced instrument crafted for making and mending.' }],
  ['metal', 'wood', { name: 'Hammer', emoji: '🔨', category: 'Construct', lore: 'Weighted mallet driving rivets and beams home.' }],
  ['metal', 'wind', { name: 'Bell', emoji: '🔔', category: 'Construct', lore: 'Resonant bronze chime ringing across quiet valleys.' }],
  ['stone', 'stone', { name: 'Boulder', emoji: '🪨', category: 'Mineral', lore: 'Massive granite monolith resting on hillside turf.' }],
  ['earth', 'metal', { name: 'Ore', emoji: '⛏️', category: 'Mineral', lore: 'Glinting mineral vein buried beneath bedrock.' }],
  ['fire', 'ore', { name: 'Gold', emoji: '🪙', category: 'Mineral', lore: 'Lustrous precious metal gleaming from the crucible.' }],
  ['gold', 'sun', { name: 'Crown', emoji: '👑', category: 'Construct', lore: 'Ceremonial diadem gleaming in warm light.' }],
  ['earth', 'pressure', { name: 'Diamond', emoji: '💎', category: 'Mineral', lore: 'Brilliantly faceted crystal forged deep underground.' }],
  ['coal', 'pressure', { name: 'Diamond', emoji: '💎', category: 'Mineral', lore: 'Pure carbon crystallized into unbreakable sparkle.' }],
  ['plant', 'stone', { name: 'Coal', emoji: '🪨', category: 'Mineral', lore: 'Ancient compressed flora rich with stored warmth.' }],
  ['coal', 'fire', { name: 'Furnace', emoji: '🔥', category: 'Construct', lore: 'Roaring hearth smelting ore into gleaming bars.' }],

  // === Civilization, Craft, Science & Everyday Objects ===
  ['wood', 'water', { name: 'Boat', emoji: '⛵', category: 'Construct', lore: 'Buoyant hull gliding smoothly over calm coves.' }],
  ['boat', 'wind', { name: 'Sailboat', emoji: '⛵', category: 'Construct', lore: 'Billowing canvas catching brisk coastal gusts.' }],
  ['boat', 'metal', { name: 'Ship', emoji: '🚢', category: 'Construct', lore: 'Oceangoing vessel charting routes between continents.' }],
  ['boat', 'steam', { name: 'Steamboat', emoji: '🚢', category: 'Construct', lore: 'Paddlewheel cruiser puffing clouds along the river.' }],
  ['wood', 'wood', { name: 'Cabin', emoji: '🏡', category: 'Construct', lore: 'Snug timber lodge tucked among whispering pines.' }],
  ['brick', 'wood', { name: 'House', emoji: '🏠', category: 'Construct', lore: 'Welcoming shelter with warm hearth and rafters.' }],
  ['house', 'house', { name: 'Town', emoji: '🏘️', category: 'Construct', lore: 'Friendly crossroads bustling with shops and lanes.' }],
  ['wall', 'wall', { name: 'Castle', emoji: '🏰', category: 'Construct', lore: 'Turreted fortress keeping watch above the valley.' }],
  ['house', 'book', { name: 'Library', emoji: '📚', category: 'Construct', lore: 'Quiet hall lined with sunlit shelves of stories.' }],
  ['wood', 'steam', { name: 'Paper', emoji: '📄', category: 'Construct', lore: 'Pressed fiber sheets awaiting ink and sketches.' }],
  ['paper', 'paper', { name: 'Book', emoji: '📖', category: 'Construct', lore: 'Bound pages preserving imagination across centuries.' }],
  ['paper', 'wind', { name: 'Kite', emoji: '🪁', category: 'Construct', lore: 'Painted diamond dancing brightly on high breezes.' }],
  ['paper', 'fire', { name: 'Lantern', emoji: '🏮', category: 'Construct', lore: 'Warm glowing shade floating into dusk skies.' }],
  ['glass', 'sand', { name: 'Hourglass', emoji: '⏳', category: 'Construct', lore: 'Measured stream of golden grains marking time.' }],
  ['glass', 'fire', { name: 'Lamp', emoji: '💡', category: 'Construct', lore: 'Steady beacon illuminating late-night study.' }],
  ['glass', 'star', { name: 'Telescope', emoji: '🔭', category: 'Construct', lore: 'Polished lens bringing distant nebulae close.' }],
  ['glass', 'water', { name: 'Aquarium', emoji: '🐠', category: 'Construct', lore: 'Clear miniature reef teeming with darting fins.' }],
  ['glass', 'glass', { name: 'Mirror', emoji: '🪞', category: 'Construct', lore: 'Silvered pane reflecting light with crisp fidelity.' }],
  ['glass', 'sun', { name: 'Lens', emoji: '🔍', category: 'Construct', lore: 'Curved crystal focusing beams to a pinpoint.' }],
  ['lens', 'life', { name: 'Microscope', emoji: '🔬', category: 'Construct', lore: 'Precision optics revealing hidden cellular worlds.' }],
  ['metal', 'steam', { name: 'Engine', emoji: '🚂', category: 'Construct', lore: 'Rhythmic pistons turning vapor into motion.' }],
  ['engine', 'metal', { name: 'Train', emoji: '🚆', category: 'Construct', lore: 'Steel express humming along gleaming twin rails.' }],
  ['engine', 'wind', { name: 'Airplane', emoji: '✈️', category: 'Construct', lore: 'Swept wings soaring smoothly above cloud decks.' }],
  ['engine', 'star', { name: 'Rocket', emoji: '🚀', category: 'Cosmos', lore: 'Thundering booster climbing cleanly into orbit.' }],
  ['wheel', 'wood', { name: 'Cart', emoji: '🛒', category: 'Construct', lore: 'Rolling timber frame lightening heavy loads.' }],
  ['wheel', 'engine', { name: 'Car', emoji: '🚗', category: 'Construct', lore: 'Sleek roadster cruising scenic coastal highways.' }],
  ['wood', 'stone', { name: 'Wheel', emoji: '🛞', category: 'Construct', lore: 'Simple circle that set human travel in motion.' }],
  ['wheel', 'wind', { name: 'Windmill', emoji: '🌬️', category: 'Construct', lore: 'Turning sails harvesting gentle hillside breezes.' }],
  ['wheel', 'water', { name: 'Watermill', emoji: '⚙️', category: 'Construct', lore: 'Timber paddles spinning steadily in mountain creeks.' }],
  ['human', 'fire', { name: 'Chef', emoji: '👨‍🍳', category: 'Culinary', lore: 'Creative artisan balancing flame, aroma, and spice.' }],
  ['human', 'plant', { name: 'Garden', emoji: '🌻', category: 'Nature', lore: 'Carefully tended rows blooming outside the studio.' }],
  ['human', 'water', { name: 'Swimmer', emoji: '🏊', category: 'Life', lore: 'Smooth strokes slicing through cool turquoise lanes.' }],
  ['human', 'wind', { name: 'Music', emoji: '🎵', category: 'Concept', lore: 'Breath and rhythm woven into uplifting melody.' }],
  ['human', 'stone', { name: 'Statue', emoji: '🗿', category: 'Construct', lore: 'Chiseled monument capturing grace in marble.' }],
  ['human', 'book', { name: 'Scholar', emoji: '🎓', category: 'Life', lore: 'Curious thinker connecting timeless ideas.' }],
  ['human', 'metal', { name: 'Robot', emoji: '🤖', category: 'Tech', lore: 'Articulated helper humming with tidy circuits.' }],
  ['human', 'bird', { name: 'Pilot', emoji: '🧑‍✈️', category: 'Life', lore: 'Steady navigator charting sunlit cloud corridors.' }],
  ['human', 'ocean', { name: 'Sailor', emoji: '⛵', category: 'Life', lore: 'Compass-guided voyager reading wind and swell.' }],
  ['human', 'earth', { name: 'Farmer', emoji: '🧑‍🌾', category: 'Life', lore: 'Patient steward nurturing soil into bright harvests.' }],
  ['human', 'lightning', { name: 'Wizard', emoji: '🧙', category: 'Myth', lore: 'Star-cloaked sage channeling crackling sparks.' }],
  ['human', 'moon', { name: 'Werewolf', emoji: '🐺', category: 'Myth', lore: 'Silver-furred legend howling beneath full moonlight.' }],
  ['human', 'music', { name: 'Bard', emoji: '🎸', category: 'Myth', lore: 'Traveling storyteller strumming lively ballads.' }],
  ['human', 'cloud', { name: 'Dream', emoji: '💭', category: 'Concept', lore: 'Weightless midnight tapestry of wild imagination.' }],
  ['human', 'human', { name: 'Family', emoji: '👨‍👩‍👧‍👦', category: 'Life', lore: 'Warm circle sharing meals, stories, and laughter.' }],
  ['night', 'star', { name: 'Moon', emoji: '🌕', category: 'Cosmos', lore: 'Silver orb guiding tides and midnight trails.' }],
  ['moon', 'sun', { name: 'Eclipse', emoji: '🌑', category: 'Cosmos', lore: 'Rare celestial alignment crowned in golden corona.' }],
  ['moon', 'ocean', { name: 'Tide', emoji: '🌊', category: 'Cosmos', lore: 'Rhythmic pulse lifting and lowering coastal waters.' }],
  ['ocean', 'star', { name: 'Tide', emoji: '🌊', category: 'Cosmos', lore: 'Celestial rhythm pulling vast waters across the globe.' }],
  ['earth', 'star', { name: 'Planet', emoji: '🌍', category: 'Cosmos', lore: 'Spinning world cradled in gentle starlight.' }],
  ['planet', 'planet', { name: 'Solar System', emoji: '🪐', category: 'Cosmos', lore: 'Harmonic family of worlds circling one bright sun.' }],
  ['astronaut', 'planet', { name: 'Colony', emoji: '🛸', category: 'Cosmos', lore: 'Distant outpost glowing under alien twin moons.' }],
  ['astronaut', 'moon', { name: 'Moonwalk', emoji: '🧑‍🚀', category: 'Cosmos', lore: 'Buoyant footprints pressed across silver craters.' }],
  ['star', 'wind', { name: 'Aurora', emoji: '🌌', category: 'Cosmos', lore: 'Emerald ribbons shimmering across polar night skies.' }],
  ['light', 'rain', { name: 'Rainbow', emoji: '🌈', category: 'Nature', lore: 'Luminous spectrum arching softly over wet meadows.' }],
  ['energy', 'glass', { name: 'Light', emoji: '💡', category: 'Energy', lore: 'Pure radiance brightening every corner.' }],
  ['energy', 'earth', { name: 'Earthquake', emoji: '🌋', category: 'Nature', lore: 'Deep tectonic tremor shifting ancient plates.' }],
  ['energy', 'metal', { name: 'Electricity', emoji: '⚡', category: 'Energy', lore: 'Flowing current lighting cities from dusk to dawn.' }],
  ['electricity', 'glass', { name: 'Lightbulb', emoji: '💡', category: 'Construct', lore: 'Glowing filament turning current into cozy light.' }],
  ['electricity', 'sand', { name: 'Microchip', emoji: '💾', category: 'Tech', lore: 'Etched silicon wafer thinking at lightning speed.' }],
  ['microchip', 'metal', { name: 'Computer', emoji: '💻', category: 'Tech', lore: 'Precision logic machine powering modern creativity.' }],
  ['computer', 'computer', { name: 'Internet', emoji: '🌐', category: 'Tech', lore: 'Global tapestry linking ideas in milliseconds.' }],
  ['fire', 'ice', { name: 'Water', emoji: '💧', category: 'Element', lore: 'Chilled crystal melting smoothly back into cool flow.' }],
  ['forest', 'wind', { name: 'Breeze', emoji: '🍃', category: 'Nature', lore: 'Cool leafy whisper drifting beneath tall pines.' }],
  ['forest', 'night', { name: 'Owl', emoji: '🦉', category: 'Nature', lore: 'Silent feathered watcher perched under silver branches.' }],
  ['mountain', 'wind', { name: 'Avalanche', emoji: '🏔️', category: 'Nature', lore: 'Roaring cascade of snow racing down steep granite.' }],
  ['knight', 'volcano', { name: 'Dragon', emoji: '🐉', category: 'Myth', lore: 'Winged guardian coiled atop glowing magma peaks.' }],
  ['fire', 'lizard', { name: 'Dragon', emoji: '🐉', category: 'Myth', lore: 'Mythic scaled flyer breathing amber sparks.' }],
  ['horse', 'rainbow', { name: 'Unicorn', emoji: '🦄', category: 'Myth', lore: 'Iridescent steed galloping across pastel clouds.' }],
  ['horse', 'bird', { name: 'Pegasus', emoji: '🪽', category: 'Myth', lore: 'Winged stallion soaring effortlessly through silver clouds.' }],
  ['fish', 'human', { name: 'Mermaid', emoji: '🧜', category: 'Myth', lore: 'Pearl-crowned swimmer weaving songs beneath the waves.' }],
  ['stone', 'magic', { name: 'Golem', emoji: '🗿', category: 'Myth', lore: 'Runic clay protector lumbering loyally to life.' }],
  ['wizard', 'fire', { name: 'Magic', emoji: '✨', category: 'Myth', lore: 'Playful spark bending imagination into reality.' }],
  ['castle', 'cloud', { name: 'Sky Castle', emoji: '🏰', category: 'Myth', lore: 'Floating citadel moored to sunlit cumulus peaks.' }],
  ['music', 'fire', { name: 'Jazz', emoji: '🎷', category: 'Concept', lore: 'Warm brass improvisation glowing late into the evening.' }],
  ['music', 'water', { name: 'Waltz', emoji: '🎶', category: 'Concept', lore: 'Fluid three-beat melody swirling gracefully.' }],
  ['clock', 'sand', { name: 'Time', emoji: '⏰', category: 'Concept', lore: 'Steady current carrying moments into memory.' }],
  ['metal', 'time', { name: 'Clock', emoji: '🕰️', category: 'Construct', lore: 'Ticking gears measuring sunlit hours precisely.' }],

  // === Culinary Kitchen Niche (Expanded) ===
  ['dough', 'tomato', { name: 'Flatbread', emoji: '🫓', category: 'Culinary', lore: 'Crisp hearth crust brushed with ripe tomato.' }],
  ['cheese', 'flatbread', { name: 'Pizza', emoji: '🍕', category: 'Culinary', lore: 'Bubbling melted cheese atop wood-fired crust.' }],
  ['dough', 'fire', { name: 'Bread', emoji: '🍞', category: 'Culinary', lore: 'Golden loaf baked with a crisp, fragrant crust.' }],
  ['fire', 'tomato', { name: 'Sauce', emoji: '🥫', category: 'Culinary', lore: 'Rich, slow-simmered tomato reduction.' }],
  ['cheese', 'dough', { name: 'Pastry', emoji: '🥐', category: 'Culinary', lore: 'Flaky, savory layers folded around warm cheese.' }],
  ['cheese', 'fire', { name: 'Fondue', emoji: '🫕', category: 'Culinary', lore: 'Silky pot of bubbling melted cheese.' }],
  ['cheese', 'tomato', { name: 'Caprese', emoji: '🥗', category: 'Culinary', lore: 'Fresh garden slices paired with creamy cheese.' }],
  ['cheese', 'sauce', { name: 'Lasagna', emoji: '🍝', category: 'Culinary', lore: 'Layered baked pasta bubbling with rich tomato sauce.' }],
  ['bread', 'cheese', { name: 'Toast', emoji: '🥪', category: 'Culinary', lore: 'Crisp toasted bread melted together with warm cheese.' }],
  ['flatbread', 'sauce', { name: 'Calzone', emoji: '🥟', category: 'Culinary', lore: 'Folded crust stuffed with warm tomato sauce.' }],
  ['cheese', 'pasta', { name: 'Macaroni', emoji: '🧀', category: 'Culinary', lore: 'Creamy comfort dish bubbling from the oven.' }],
  ['oven', 'pizza', { name: 'Banquet', emoji: '🍽️', category: 'Culinary', lore: 'Festive table overflowing with artisan courses.' }],
  ['dough', 'dough', { name: 'Pasta', emoji: '🍝', category: 'Culinary', lore: 'Silky ribbons rolled fresh on the counter.' }],
  ['tomato', 'tomato', { name: 'Soup', emoji: '🍲', category: 'Culinary', lore: 'Velvety bowl simmered to cozy warmth.' }],
  ['cheese', 'cheese', { name: 'Platter', emoji: '🧀', category: 'Culinary', lore: 'Tasting board of aged artisan cheeses.' }],
  ['bread', 'tomato', { name: 'Bruschetta', emoji: '🥖', category: 'Culinary', lore: 'Toasted artisan slices crowned with diced tomato.' }],
  ['bread', 'fire', { name: 'Crouton', emoji: '🍞', category: 'Culinary', lore: 'Crisp golden cubes toasted for warm soups.' }],
  ['crouton', 'soup', { name: 'Bisque', emoji: '🥣', category: 'Culinary', lore: 'Creamy heirloom bowl topped with crunchy croutons.' }],
  ['bread', 'fondue', { name: 'Dip', emoji: '🫕', category: 'Culinary', lore: 'Warm crusty bites swirled through rich melted cheese.' }],
  ['caprese', 'toast', { name: 'Panini', emoji: '🥪', category: 'Culinary', lore: 'Pressed grilled sandwich bursting with melted freshness.' }],
  ['pasta', 'sauce', { name: 'Marinara', emoji: '🍝', category: 'Culinary', lore: 'Classic slow-simmered red sauce coating tender noodles.' }],
  ['calzone', 'cheese', { name: 'Stromboli', emoji: '🥖', category: 'Culinary', lore: 'Rolled golden loaf spiraled with savory cheese.' }],
  ['dough', 'oven', { name: 'Baguette', emoji: '🥖', category: 'Culinary', lore: 'Long crisp French loaf crackling straight from the hearth.' }],
  ['oven', 'pastry', { name: 'Croissant', emoji: '🥐', category: 'Culinary', lore: 'Shatteringly flaky crescent folded in warm butter.' }],
  ['bread', 'oven', { name: 'Bakery', emoji: '🥐', category: 'Construct', lore: 'Warm corner shop perfumed with fresh yeast and crust.' }],
  ['pizza', 'pizza', { name: 'Buffet', emoji: '🍕', category: 'Culinary', lore: 'Endless slices stacked high for the whole table.' }],
  ['banquet', 'banquet', { name: 'Feast', emoji: '🍽️', category: 'Culinary', lore: 'Grand celebration table brimming with culinary wonders.' }],
  ['cheese', 'soup', { name: 'Chowder', emoji: '🍲', category: 'Culinary', lore: 'Hearty velvety pot warmed with sharp aged cheese.' }],
  ['pasta', 'soup', { name: 'Ramen', emoji: '🍜', category: 'Culinary', lore: 'Steaming broth brimming with springy artisan noodles.' }],
  ['dough', 'soup', { name: 'Dumpling', emoji: '🥟', category: 'Culinary', lore: 'Tender steamed pockets swimming in savory warmth.' }],
  ['flatbread', 'fire', { name: 'Pita', emoji: '🫓', category: 'Culinary', lore: 'Blistered pocket bread puffed over open flame.' }],
  ['cheese', 'pita', { name: 'Quesadilla', emoji: '🌮', category: 'Culinary', lore: 'Crisp folded pocket oozing with golden melted cheese.' }],
  ['lasagna', 'oven', { name: 'Casserole', emoji: '🥘', category: 'Culinary', lore: 'Bubbling ceramic dish baked to golden perfection.' }],
  ['fire', 'sauce', { name: 'Salsa', emoji: '🌶️', category: 'Culinary', lore: 'Bright roasted tomato blend with lively hearth warmth.' }],
  ['dough', 'water', { name: 'Batter', emoji: '🥞', category: 'Culinary', lore: 'Silky whisked mix ready for crisp griddles.' }],
  ['batter', 'fire', { name: 'Pancake', emoji: '🥞', category: 'Culinary', lore: 'Fluffy golden stack sizzling off the skillet.' }],
  ['bread', 'bread', { name: 'Sandwich', emoji: '🥪', category: 'Culinary', lore: 'Stacked artisan slices layered straight from the counter.' }],
  ['cheese', 'toast', { name: 'Grilled Cheese', emoji: '🧀', category: 'Culinary', lore: 'Golden crisp toast oozing with melted sharpness.' }],
  ['bread', 'sauce', { name: 'Garlic Bread', emoji: '🥖', category: 'Culinary', lore: 'Warm crusty slices brushed with savory herb sauce.' }],
  ['cheese', 'pastry', { name: 'Khachapuri', emoji: '🧀', category: 'Culinary', lore: 'Hearth-baked cheese boat bubbling out of the oven.' }],
  ['pasta', 'tomato', { name: 'Spaghetti', emoji: '🍝', category: 'Culinary', lore: 'Classic long ribbons tossed in bright garden tomato.' }],
  ['pizza', 'tomato', { name: 'Margherita', emoji: '🍕', category: 'Culinary', lore: 'Traditional wood-fired pie crowned with ripe tomato.' }],
  ['oven', 'tomato', { name: 'Roast', emoji: '🍅', category: 'Culinary', lore: 'Caramelized garden fruit blistered by stone heat.' }],
  ['cheese', 'oven', { name: 'Raclette', emoji: '🧀', category: 'Culinary', lore: 'Golden melted wheel scraped warm over crisp plates.' }],
  ['pastry', 'tomato', { name: 'Tart', emoji: '🥧', category: 'Culinary', lore: 'Savory flaky crust cradling roasted heirloom slices.' }],
  ['sauce', 'soup', { name: 'Goulash', emoji: '🍲', category: 'Culinary', lore: 'Hearty slow-simmered bowl brimming with rich spices.' }],
  ['dough', 'honey', { name: 'Donut', emoji: '🍩', category: 'Culinary', lore: 'Golden glazed ring light as bakery steam.' }],
  ['dough', 'fruit', { name: 'Pie', emoji: '🥧', category: 'Culinary', lore: 'Lattice-topped crust bubbling with warm orchard filling.' }],
  ['batter', 'oven', { name: 'Cake', emoji: '🎂', category: 'Culinary', lore: 'Tender frosted sponge baked for joyful celebrations.' }],
  ['batter', 'honey', { name: 'Waffle', emoji: '🧇', category: 'Culinary', lore: 'Crisp pocketed grid drenched in amber sweetness.' }],
  ['bread', 'honey', { name: 'Brioche', emoji: '🍞', category: 'Culinary', lore: 'Pillowy golden loaf enriched with subtle sweetness.' }],
  ['cheese', 'cake', { name: 'Cheesecake', emoji: '🍰', category: 'Culinary', lore: 'Velvety chilled slice nestled on crisp crumb crust.' }],
  ['cheese', 'salad', { name: 'Greek Salad', emoji: '🥗', category: 'Culinary', lore: 'Crisp Mediterranean bowl tossed with tangy crumbles.' }],
  ['plant', 'tomato', { name: 'Salad', emoji: '🥗', category: 'Culinary', lore: 'Crunchy garden greens brightened with ripe slices.' }],
  ['fire', 'soup', { name: 'Stew', emoji: '🍲', category: 'Culinary', lore: 'Rich slow-simmered kettle warming chilly evenings.' }],
  ['dough', 'salt', { name: 'Pretzel', emoji: '🥨', category: 'Culinary', lore: 'Twisted mahogany knot dusted with flaky crystals.' }],
  ['cheese', 'macaroni', { name: 'Gratin', emoji: '🧀', category: 'Culinary', lore: 'Golden broiled crust sealing bubbling creamy layers.' }],
  ['pasta', 'fire', { name: 'Baked Ziti', emoji: '🍝', category: 'Culinary', lore: 'Crisp-edged tubes bubbling straight from the hearth.' }],
  ['bread', 'soup', { name: 'Bread Bowl', emoji: '🥣', category: 'Culinary', lore: 'Hollowed sourdough loaf brimming with steaming soup.' }],
  ['flatbread', 'tomato', { name: 'Focaccia', emoji: '🫓', category: 'Culinary', lore: 'Dimpled olive-oil crust studded with roasted tomatoes.' }],
  ['pastry', 'fruit', { name: 'Strudel', emoji: '🥐', category: 'Culinary', lore: 'Paper-thin flaky roll spiraled with spiced fruit.' }],
  ['pasta', 'dough', { name: 'Ravioli', emoji: '🥟', category: 'Culinary', lore: 'Tender pasta pillows tucked with creamy filling.' }],
  ['pizza', 'cheese', { name: 'Deep Dish', emoji: '🍕', category: 'Culinary', lore: 'Tall buttery crust brimming with molten layers.' }],
  ['toast', 'tomato', { name: 'BLT', emoji: '🥪', category: 'Culinary', lore: 'Crisp cafe classic stacked fresh on toasted slices.' }],
  ['fire', 'fruit', { name: 'Jam', emoji: '🍓', category: 'Culinary', lore: 'Jewel-bright orchard preserve simmered to spoonable gloss.' }],
  ['bread', 'jam', { name: 'Breakfast', emoji: '🥐', category: 'Culinary', lore: 'Sunny morning plate paired with warm crusty slices.' }],
  ['ice', 'fruit', { name: 'Sorbet', emoji: '🍨', category: 'Culinary', lore: 'Bright frozen scoop bursting with chilled orchard flavor.' }],
  ['ice', 'milk', { name: 'Ice Cream', emoji: '🍦', category: 'Culinary', lore: 'Silky churned scoop swirled high in a waffle cone.' }],
  ['leaf', 'water', { name: 'Tea', emoji: '🍵', category: 'Culinary', lore: 'Fragrant steeped leaves warming calm afternoons.' }],
  ['soup', 'water', { name: 'Broth', emoji: '🥣', category: 'Culinary', lore: 'Steaming savory base ready for noodles and herbs.' }],
  ['coffee', 'milk', { name: 'Latte', emoji: '☕', category: 'Culinary', lore: 'Velvety steamed foam poured over rich espresso.' }],
  ['coffee', 'ice', { name: 'Iced Coffee', emoji: '🧋', category: 'Culinary', lore: 'Chilled dark roast clinking briskly over clear cubes.' }],
  // High-tier Culinary Kitchen chains for Infinite Mastery
  ['bakery', 'croissant', { name: 'Patisserie', emoji: '🥐', category: 'Culinary', lore: 'Sunlit Parisian pastry counter glittering with flaky creations.' }],
  ['bakery', 'pizza', { name: 'Pizzeria', emoji: '🍕', category: 'Culinary', lore: 'Wood-fired neighborhood parlor buzzing with blistered pies.' }],
  ['marinara', 'spaghetti', { name: 'Bolognese', emoji: '🍝', category: 'Culinary', lore: 'Rich slow-simmered Italian pasta steeped in savory depth.' }],
  ['bisque', 'garlic bread', { name: 'Bistro Course', emoji: '🥣', category: 'Culinary', lore: 'Velvety soup paired with crisp oven-warmed slices.' }],
  ['casserole', 'gratin', { name: 'Baked Feast', emoji: '🥘', category: 'Culinary', lore: 'Golden bubbling trays drawn piping hot from the stone hearth.' }],
  ['panini', 'bruschetta', { name: 'Trattoria', emoji: '🥪', category: 'Culinary', lore: 'Bustling rustic kitchen serving toasted Italian classics.' }],
  ['ramen', 'dumpling', { name: 'Noodle House', emoji: '🍜', category: 'Culinary', lore: 'Steaming counter ladling fragrant broth and tender pockets.' }],
  ['quesadilla', 'salsa', { name: 'Fiesta', emoji: '🌮', category: 'Culinary', lore: 'Lively spread of crispy pockets and bright roasted dip.' }],
  ['margherita', 'focaccia', { name: 'Osteria', emoji: '🍕', category: 'Culinary', lore: 'Warm family dining room famed for wood-fired crusts.' }],
  ['fondue', 'raclette', { name: 'Chalet', emoji: '🫕', category: 'Culinary', lore: 'Cozy alpine hearth glowing with bubbling golden cheese.' }],
  ['croissant', 'baguette', { name: 'Boulangerie', emoji: '🥖', category: 'Culinary', lore: 'Artisan French bread studio scented with warm butter.' }],
  ['stromboli', 'calzone', { name: 'Hearth Trio', emoji: '🥟', category: 'Culinary', lore: 'Crisp folded crusts stuffed with rich molten fillings.' }],
  ['chowder', 'bread bowl', { name: 'Harbor Kitchen', emoji: '🥣', category: 'Culinary', lore: 'Coastal stove serving hearty bowls carved from fresh loaves.' }],
  ['pizzeria', 'trattoria', { name: 'Little Italy', emoji: '🍝', category: 'Culinary', lore: 'Lantern-lit avenue famed for wood-fired ovens and pasta.' }],
  ['patisserie', 'boulangerie', { name: 'Grand Bakery', emoji: '🥐', category: 'Culinary', lore: 'Flagship pastry house crafting towering loaves and tarts.' }],
  ['osteria', 'bolognese', { name: 'Chef Table', emoji: '🍽️', category: 'Culinary', lore: 'Intimate kitchen-side seating watching masters plate live.' }],
  ['banquet', 'bistro course', { name: 'Tasting Menu', emoji: '🍽️', category: 'Culinary', lore: 'Curated multi-course journey crafted course by course.' }],
  ['buffet', 'fiesta', { name: 'Food Festival', emoji: '🎪', category: 'Culinary', lore: 'Open-air celebration packed with sizzling street stalls.' }],
  ['chalet', 'baked feast', { name: 'Alpine Banquet', emoji: '🏔️', category: 'Culinary', lore: 'Candlelit mountain table brimming with molten winter fare.' }],
  ['noodle house', 'harbor kitchen', { name: 'Night Market', emoji: '🏮', category: 'Culinary', lore: 'Glowing twilight rows steaming with broth and crisp crusts.' }],
  ['tasting menu', 'chef table', { name: 'Michelin Star', emoji: '⭐', category: 'Culinary', lore: 'Pinnacle culinary distinction earned through flawless craft.' }],
  ['feast', 'food festival', { name: 'Gala', emoji: '🥂', category: 'Culinary', lore: 'Grand evening showcase celebrating legendary dishes.' }],
  ['grand bakery', 'little italy', { name: 'Gastronomy', emoji: '👨‍🍳', category: 'Culinary', lore: 'Timeless art elevating humble dough and heat into wonder.' }],
  ['night market', 'alpine banquet', { name: 'World Kitchen', emoji: '🌍', category: 'Culinary', lore: 'Global culinary crossroads uniting regional hearth traditions.' }],
  ['michelin star', 'gastronomy', { name: 'Culinary Empire', emoji: '👑', category: 'Culinary', lore: 'Renowned constellation of kitchens inspiring chefs worldwide.' }],
  ['gala', 'world kitchen', { name: 'Grand Banquet', emoji: '🏆', category: 'Culinary', lore: 'Once-in-a-century feast uniting master artisans from everywhere.' }],
  ['culinary empire', 'grand banquet', { name: 'Perfect Feast', emoji: '👑', category: 'Culinary', lore: 'Masterpiece banquet uniting world gastronomy and legendary craft.' }],

  // === Startup Simulator Niche (Expanded) ===
  ['code', 'coffee', { name: 'App', emoji: '📱', category: 'Product', lore: 'Midnight espresso compiled into a shipping mobile app.' }],
  ['code', 'idea', { name: 'Prototype', emoji: '🧪', category: 'Product', lore: 'Scrappy working demo built over one intense weekend.' }],
  ['idea', 'money', { name: 'Startup', emoji: '🚀', category: 'Venture', lore: 'Small team chasing a big market with fresh runway.' }],
  ['coffee', 'idea', { name: 'Pitch', emoji: '🎤', category: 'Venture', lore: 'Sharp ten-slide story fueled by double espresso.' }],
  ['coffee', 'money', { name: 'Cafe', emoji: '☕', category: 'Culture', lore: 'Neighborhood hub where founders sketch roadmaps.' }],
  ['code', 'money', { name: 'SaaS', emoji: '☁️', category: 'Product', lore: 'Recurring cloud software scaling cleanly.' }],
  ['app', 'money', { name: 'Unicorn', emoji: '🦄', category: 'Milestone', lore: 'Breakout product soaring past a billion-dollar mark.' }],
  ['money', 'startup', { name: 'IPO', emoji: '📈', category: 'Milestone', lore: 'Opening bell ringing after years of building.' }],
  ['app', 'idea', { name: 'Platform', emoji: '🌐', category: 'Product', lore: 'Ecosystem of creators building atop shared tools.' }],
  ['code', 'code', { name: 'Server', emoji: '🖥️', category: 'Infra', lore: 'Reliable backend humming quietly through traffic spikes.' }],
  ['coffee', 'coffee', { name: 'Sprint', emoji: '⚡', category: 'Culture', lore: 'Focused burst shipping features before Friday.' }],
  ['idea', 'idea', { name: 'Vision', emoji: '🔭', category: 'Strategy', lore: 'Long-term north star guiding every release.' }],
  ['money', 'money', { name: 'Fund', emoji: '🏦', category: 'Capital', lore: 'Dedicated capital backing bold new builders.' }],
  ['app', 'app', { name: 'Suite', emoji: '🧰', category: 'Product', lore: 'Connected family of tools powering whole teams.' }],
  ['code', 'server', { name: 'Cloud', emoji: '☁️', category: 'Infra', lore: 'Elastic global compute scaling automatically.' }],
  ['app', 'cloud', { name: 'Mobile', emoji: '📲', category: 'Product', lore: 'Pocket-sized experience synced everywhere.' }],
  ['money', 'pitch', { name: 'Seed', emoji: '🌱', category: 'Capital', lore: 'First angel round turning a deck into runway.' }],
  ['seed', 'startup', { name: 'Growth', emoji: '📊', category: 'Venture', lore: 'Hockey-stick curve driven by word of mouth.' }],
  ['growth', 'money', { name: 'Revenue', emoji: '💰', category: 'Capital', lore: 'Sustainable customer cashflow compounding monthly.' }],
  ['money', 'revenue', { name: 'Profit', emoji: '💎', category: 'Milestone', lore: 'Healthy margins giving builders total freedom.' }],
  ['ipo', 'unicorn', { name: 'Giant', emoji: '🏛️', category: 'Milestone', lore: 'Category-defining company shaping an era.' }],
  ['coffee', 'sprint', { name: 'Hackathon', emoji: '💻', category: 'Culture', lore: 'Forty-eight-hour creative blitz shipping wild ideas.' }],
  ['hackathon', 'idea', { name: 'Demo', emoji: '🎬', category: 'Product', lore: 'Live stage showcase drawing applause from judges.' }],
  ['code', 'sprint', { name: 'Release', emoji: '🚢', category: 'Product', lore: 'Tagged build rolling smoothly into production.' }],
  ['fund', 'idea', { name: 'Incubator', emoji: '🥚', category: 'Venture', lore: 'Founders workshop nurturing early prototypes.' }],
  ['cafe', 'code', { name: 'Coworking', emoji: '🏢', category: 'Culture', lore: 'Sunny shared loft buzzing with laptops and espresso.' }],
  ['platform', 'vision', { name: 'Ecosystem', emoji: '🌐', category: 'Strategy', lore: 'Thriving network of builders, plugins, and users.' }],
  ['code', 'unicorn', { name: 'AI', emoji: '✨', category: 'Tech', lore: 'Adaptive software turning bold breakthroughs into magic.' }],
  ['app', 'startup', { name: 'Launch', emoji: '🚀', category: 'Milestone', lore: 'Countdown hitting zero as new users pour in.' }],
  ['cafe', 'idea', { name: 'Brainstorm', emoji: '💡', category: 'Culture', lore: 'Napkin sketches and espresso sparking tomorrow’s roadmap.' }],
  ['money', 'server', { name: 'Data Center', emoji: '🏢', category: 'Infra', lore: 'Racks of humming compute powering global scale.' }],
  ['prototype', 'sprint', { name: 'MVP', emoji: '🛠️', category: 'Product', lore: 'Lean first version shipped fast to test real demand.' }],
  ['growth', 'platform', { name: 'Network', emoji: '🌐', category: 'Strategy', lore: 'Self-reinforcing flywheel connecting creators and users.' }],
  ['code', 'platform', { name: 'API', emoji: '🔌', category: 'Infra', lore: 'Clean contract letting apps talk in milliseconds.' }],
  ['api', 'cloud', { name: 'Serverless', emoji: '⚡', category: 'Infra', lore: 'Instant functions scaling smoothly on demand.' }],
  ['code', 'vision', { name: 'Roadmap', emoji: '🗺️', category: 'Strategy', lore: 'Clear milestone chart guiding quarterly launches.' }],
  ['pitch', 'vision', { name: 'Keynote', emoji: '🎙️', category: 'Culture', lore: 'Spotlight talk unveiling the next big release.' }],
  ['demo', 'launch', { name: 'Viral', emoji: '🔥', category: 'Venture', lore: 'Word-of-mouth wave filling every feed overnight.' }],
  ['money', 'saas', { name: 'Subscription', emoji: '🔄', category: 'Capital', lore: 'Predictable monthly billing fueling steady craft.' }],
  ['code', 'human', { name: 'Engineer', emoji: '👩‍💻', category: 'Life', lore: 'Curious builder turning caffeine into clean systems.' }],
  ['idea', 'human', { name: 'Founder', emoji: '🧑‍💼', category: 'Life', lore: 'Relentless optimist sketching the future from scratch.' }],
  ['founder', 'founder', { name: 'Team', emoji: '🤝', category: 'Culture', lore: 'Aligned crew shipping faster together.' }],
  ['code', 'bug', { name: 'Patch', emoji: '🩹', category: 'Product', lore: 'Crisp midnight hotfix restoring smooth green builds.' }],
  ['coffee', 'server', { name: 'Uptime', emoji: '🟢', category: 'Infra', lore: 'Four nines of serene, uninterrupted availability.' }],
  ['app', 'design', { name: 'Interface', emoji: '🎨', category: 'Product', lore: 'Tactile layout that feels effortless on first tap.' }],
  ['idea', 'art', { name: 'Design', emoji: '🎨', category: 'Concept', lore: 'Intentional craft uniting clarity with delight.' }],
  ['startup', 'growth', { name: 'Scaleup', emoji: '📈', category: 'Venture', lore: 'Fast-growing company expanding across new regions.' }],
  ['mvp', 'money', { name: 'Product', emoji: '📦', category: 'Product', lore: 'Polished tool customers happily pay for.' }],
  ['product', 'launch', { name: 'Brand', emoji: '✨', category: 'Strategy', lore: 'Memorable identity earned through consistent trust.' }],
  ['cloud', 'ai', { name: 'Copilot', emoji: '🤖', category: 'Tech', lore: 'Helpful digital partner accelerating daily workflows.' }],
  ['code', 'ai', { name: 'Agent', emoji: '🧠', category: 'Tech', lore: 'Autonomous assistant orchestrating multi-step tasks.' }],
  ['fund', 'startup', { name: 'Series A', emoji: '💼', category: 'Capital', lore: 'Institutional milestone unlocking rapid expansion.' }],
  ['revenue', 'growth', { name: 'Flywheel', emoji: '⚙️', category: 'Strategy', lore: 'Compounding momentum turning every user into an advocate.' }],
  ['sprint', 'release', { name: 'Ship', emoji: '🚀', category: 'Culture', lore: 'Clean deployment crossing the finish line on time.' }],
  // High-tier Startup Simulator chains for Infinite Mastery
  ['scaleup', 'series a', { name: 'Series B', emoji: '📈', category: 'Capital', lore: 'Expansion round accelerating hiring and global distribution.' }],
  ['agent', 'copilot', { name: 'Autopilot', emoji: '🤖', category: 'Tech', lore: 'Self-driving AI workspace shipping tasks end-to-end.' }],
  ['serverless', 'data center', { name: 'Edge Cloud', emoji: '⚡', category: 'Infra', lore: 'Low-latency global compute running milliseconds from every user.' }],
  ['brand', 'viral', { name: 'Cult Brand', emoji: '🔥', category: 'Strategy', lore: 'Beloved product with passionate advocates everywhere.' }],
  ['ship', 'uptime', { name: 'DevOps', emoji: '🛠️', category: 'Infra', lore: 'Automated release pipeline keeping production rock solid.' }],
  ['keynote', 'launch', { name: 'Hypergrowth', emoji: '🚀', category: 'Milestone', lore: 'Explosive adoption curve bending every chart upward.' }],
  ['roadmap', 'ecosystem', { name: 'Open Standard', emoji: '📜', category: 'Strategy', lore: 'Shared protocol adopted across the entire industry.' }],
  ['incubator', 'network', { name: 'Venture Hub', emoji: '🏛️', category: 'Venture', lore: 'Thriving founder district spinning out breakout teams.' }],
  ['flywheel', 'profit', { name: 'Decacorn', emoji: '🦄', category: 'Milestone', lore: 'Ten-billion-dollar powerhouse compounding effortlessly.' }],
  ['giant', 'ecosystem', { name: 'Tech Titan', emoji: '🏛️', category: 'Milestone', lore: 'Generational platform shaping how billions work and play.' }],
  ['autopilot', 'edge cloud', { name: 'Supercloud', emoji: '🌌', category: 'Tech', lore: 'Autonomous planetary compute fabric scaling instantaneously.' }],
  ['cult brand', 'hypergrowth', { name: 'Category King', emoji: '👑', category: 'Milestone', lore: 'Undisputed leader defining an entire market segment.' }],
  ['devops', 'open standard', { name: 'Next Internet', emoji: '🌐', category: 'Infra', lore: 'Resilient open architecture powering tomorrow’s web.' }],
  ['decacorn', 'venture hub', { name: 'Venture Empire', emoji: '💎', category: 'Milestone', lore: 'Flagship dynasty backing generations of legendary builders.' }],
  ['tech titan', 'supercloud', { name: 'Trillion Titan', emoji: '🚀', category: 'Milestone', lore: 'Historic summit of scale, innovation, and enduring impact.' }],

  // === Cross-Pack Bridges & Fun Everyday Combos ===
  ['bakery', 'money', { name: 'Cafe', emoji: '☕', category: 'Culture', lore: 'Cozy neighborhood spot pairing espresso with pastry.' }],
  ['coffee', 'pizza', { name: 'Midnight Snack', emoji: '🌙', category: 'Culinary', lore: 'Late-night fuel keeping builders and dreamers going.' }],
  ['coffee', 'dough', { name: 'Tiramisu', emoji: '🍰', category: 'Culinary', lore: 'Espresso-soaked layers dusted with velvety cocoa.' }],
  ['app', 'pizza', { name: 'Delivery', emoji: '🛵', category: 'Product', lore: 'Hot wood-fired pie arriving right at your doorstep.' }],
  ['cloud', 'fire', { name: 'Lightning', emoji: '🌩️', category: 'Energy', lore: 'Crackling spark arcing across stormy skies.' }],
  ['bakery', 'coffee', { name: 'Bistro', emoji: '🥐', category: 'Culinary', lore: 'Morning corner table serving espresso beside warm croissants.' }],
  ['coffee', 'computer', { name: 'Coder', emoji: '👩‍💻', category: 'Life', lore: 'Focused maker turning warm coffee into clean apps.' }],
  ['water', 'coffee', { name: 'Espresso', emoji: '☕', category: 'Culinary', lore: 'Velvety dark shot topped with hazelnut crema.' }],
  ['flour', 'water', { name: 'Dough', emoji: '🫓', category: 'Culinary', lore: 'Supple kneaded base ready for the stone oven.' }],
  ['earth', 'tomato', { name: 'Garden', emoji: '🍅', category: 'Nature', lore: 'Sun-warmed backyard plot bursting with red vines.' }],
  ['sun', 'tomato', { name: 'Sun-Dried', emoji: '🍅', category: 'Culinary', lore: 'Intensely sweet heirloom slices cured under summer rays.' }],
  ['cloud', 'smoke', { name: 'Smog', emoji: '🌫️', category: 'Element', lore: 'Thick city haze drifting over busy skylines.' }],
  ['cheese', 'wind', { name: 'Aroma', emoji: '🧀', category: 'Concept', lore: 'Savory aged fragrance drifting across the kitchen.' }],
  ['bread', 'water', { name: 'Sourdough', emoji: '🍞', category: 'Culinary', lore: 'Wild-fermented boule with crackling golden crust.' }],
  ['fire', 'money', { name: 'Burn Rate', emoji: '🔥', category: 'Venture', lore: 'Monthly runway pace watched closely by founders.' }],
  ['water', 'money', { name: 'Liquidity', emoji: '💧', category: 'Capital', lore: 'Freely flowing capital ready for quick moves.' }],
  ['earth', 'money', { name: 'Real Estate', emoji: '🏠', category: 'Capital', lore: 'Prime parcels rooted in lasting neighborhood value.' }],
  ['cloud', 'money', { name: 'Fintech', emoji: '💳', category: 'Tech', lore: 'Modern digital banking moving smoothly in the cloud.' }],
  ['star', 'money', { name: 'Jackpot', emoji: '🌟', category: 'Milestone', lore: 'Dazzling stroke of fortune brightening the board.' }],
  ['robot', 'pizza', { name: 'Drone Delivery', emoji: '🛸', category: 'Tech', lore: 'Autonomous quadcopter dropping warm boxes on balconies.' }],
  ['dragon', 'pizza', { name: 'Wood-Fired', emoji: '🍕', category: 'Culinary', lore: 'Blistered crust crisped in three seconds flat.' }],
  ['astronaut', 'coffee', { name: 'Zero-G Mug', emoji: '☕', category: 'Cosmos', lore: 'Capillary-cup espresso sipped in quiet Earth orbit.' }],
  ['wizard', 'code', { name: 'Algorithm', emoji: '✨', category: 'Tech', lore: 'Clever spellbook written in crisp logical steps.' }],
  ['book', 'code', { name: 'Docs', emoji: '📘', category: 'Product', lore: 'Clear well-indexed guide every developer treasures.' }],
  ['music', 'code', { name: 'Synth', emoji: '🎹', category: 'Tech', lore: 'Warm electronic chords sculpted from pure waveforms.' }],
  ['fire', 'music', { name: 'Anthem', emoji: '🎸', category: 'Concept', lore: 'Crowd-rousing chorus echoing across stadium lights.' }],
  ['ocean', 'music', { name: 'Shanty', emoji: '⚓', category: 'Concept', lore: 'Rhythmic chorus keeping sails hoisted in unison.' }],
  ['star', 'music', { name: 'Lullaby', emoji: '🌙', category: 'Concept', lore: 'Gentle twilight hum beneath calm constellations.' }],
  ['plant', 'music', { name: 'Flute', emoji: '🪈', category: 'Construct', lore: 'Hollow bamboo singing airy melodies in the breeze.' }],
  ['snow', 'human', { name: 'Snowman', emoji: '⛄', category: 'Construct', lore: 'Cheerful winter friend bundled in a knit scarf.' }],
  ['sand', 'water', { name: 'Sandcastle', emoji: '🏰', category: 'Construct', lore: 'Turreted shoreline fortress sculpted before high tide.' }],
  ['mud', 'sun', { name: 'Adobe', emoji: '🧱', category: 'Construct', lore: 'Sun-cured desert brick keeping interiors cool.' }],
  ['rain', 'forest', { name: 'Canopy', emoji: '🌳', category: 'Nature', lore: 'Emerald ceiling catching sunlit mist high above.' }],
  ['sun', 'ocean', { name: 'Lagoon', emoji: '🏝️', category: 'Nature', lore: 'Sheltered turquoise cove glowing over white coral.' }],
  ['fire', 'pottery', { name: 'Ceramic', emoji: '🏺', category: 'Construct', lore: 'Glazed stoneware shining from the kiln.' }],
  ['glass', 'paint', { name: 'Stained Glass', emoji: '🪟', category: 'Construct', lore: 'Jewel-toned panes casting rainbow light across floors.' }],
  ['flower', 'paper', { name: 'Origami', emoji: '🦢', category: 'Construct', lore: 'Delicate folded crane poised gracefully on the desk.' }],
  ['star', 'paper', { name: 'Star Chart', emoji: '🗺️', category: 'Cosmos', lore: 'Ink constellations guiding midnight navigators.' }],
  ['earth', 'book', { name: 'Atlas', emoji: '🗺️', category: 'Construct', lore: 'Illustrated volume mapping mountains, seas, and borders.' }],
  ['bird', 'letter', { name: 'Pigeon Post', emoji: '🕊️', category: 'Concept', lore: 'Swift feathered courier gliding across rooftops.' }],
  ['cloud', 'cotton', { name: 'Pillow', emoji: '🛏️', category: 'Construct', lore: 'Plush restful cushion inviting peaceful dreams.' }],
  ['lamp', 'ocean', { name: 'Lighthouse', emoji: '🚨', category: 'Construct', lore: 'Coastal beacon sweeping warm light across midnight waves.' }],
  ['water', 'soap', { name: 'Bubble', emoji: '🫧', category: 'Element', lore: 'Iridescent sphere floating lightly on a breeze.' }],
  ['steam', 'glass', { name: 'Dew', emoji: '💧', category: 'Nature', lore: 'Morning droplets beading softly along cool edges.' }],
  ['lightning', 'sand', { name: 'Fulgurite', emoji: '⚡', category: 'Mineral', lore: 'Hollow glass branch fused instantly by a sky bolt.' }],
  ['lightning', 'tree', { name: 'Bonfire', emoji: '🔥', category: 'Energy', lore: 'Crackling evening blaze gathering friends in warmth.' }],
  ['ocean', 'volcano', { name: 'Atoll', emoji: '🏝️', category: 'Nature', lore: 'Ring-shaped coral sanctuary circling calm blue water.' }],
  ['river', 'mountain', { name: 'Waterfall', emoji: '🌊', category: 'Nature', lore: 'Silver cascade plunging through sunlit canyon mist.' }],
  ['fish', 'bird', { name: 'Flying Fish', emoji: '🐟', category: 'Nature', lore: 'Glinting glider skimming swiftly over sunlit swells.' }],
  ['plant', 'night', { name: 'Moonflower', emoji: '🌼', category: 'Nature', lore: 'Fragrant ivory blossom opening only beneath starlight.' }],
  ['stone', 'plant', { name: 'Fossil', emoji: '🦕', category: 'Mineral', lore: 'Ancient botanical imprint preserved inside layered shale.' }],
  ['sun', 'wind', { name: 'Summer', emoji: '☀️', category: 'Nature', lore: 'Long golden afternoons scented with warm meadows.' }],
  ['snow', 'wind', { name: 'Winter', emoji: '❄️', category: 'Nature', lore: 'Crisp frost-etched season of quiet white mornings.' }],
  ['rain', 'flower', { name: 'Spring', emoji: '🌷', category: 'Nature', lore: 'Fresh green awakening painted in soft petals.' }],
  ['leaf', 'wind', { name: 'Autumn', emoji: '🍂', category: 'Nature', lore: 'Amber foliage swirling briskly down cobbled lanes.' }],
  ['tree', 'wind', { name: 'Leaf', emoji: '🍃', category: 'Nature', lore: 'Green blade fluttering gently down from high boughs.' }],
];

// Build deduplicated Map keyed by sorted normalized "a+b" (e.g. "fire+water")
export const STATIC_STARTER_RECIPES: ReadonlyMap<string, StaticRecipeEntry> = (() => {
  const map = new Map<string, StaticRecipeEntry>();
  for (const [a, b, entry] of RAW_STATIC_RECIPES) {
    const key = normalizeCombinationKey(a, b);
    if (!map.has(key)) {
      map.set(key, entry);
    }
  }
  return map;
})();

export const PACK_STATIC_OVERRIDES: Readonly<
  Partial<Record<string, ReadonlyMap<string, StaticRecipeEntry>>>
> = {
  culinary: new Map<string, StaticRecipeEntry>([
    [
      normalizeCombinationKey('fire', 'fire'),
      {
        name: 'Oven',
        emoji: '🔥',
        category: 'Kitchen',
        lore: 'Stone hearth radiating steady culinary heat.',
      },
    ],
  ]),
};

export function lookupStaticRecipe(
  first: string,
  second: string,
  packId?: string
): StaticRecipeEntry | null {
  if (!first?.trim() || !second?.trim()) return null;
  const key = normalizeCombinationKey(first, second);
  if (packId) {
    const packHit = PACK_STATIC_OVERRIDES[packId]?.get(key);
    if (packHit) return packHit;
  }
  return STATIC_STARTER_RECIPES.get(key) ?? null;
}

export interface StaticRecipeRecord {
  pairKey: string;
  firstId: string;
  secondId: string;
  entry: StaticRecipeEntry;
}

/**
 * Returns all static recipes active for a given mode, with pack-specific overrides applied.
 */
export function getStaticRecipeEntries(packId?: string): StaticRecipeRecord[] {
  const merged = new Map<string, StaticRecipeEntry>(STATIC_STARTER_RECIPES);
  if (packId) {
    const overrides = PACK_STATIC_OVERRIDES[packId];
    if (overrides) {
      for (const [key, entry] of overrides.entries()) {
        merged.set(key, entry);
      }
    }
  }
  const records: StaticRecipeRecord[] = [];
  for (const [pairKey, entry] of merged.entries()) {
    const sepIndex = pairKey.indexOf('+');
    if (sepIndex <= 0) continue;
    const firstId = pairKey.slice(0, sepIndex);
    const secondId = pairKey.slice(sepIndex + 1);
    if (!firstId || !secondId) continue;
    records.push({ pairKey, firstId, secondId, entry });
  }
  return records;
}
