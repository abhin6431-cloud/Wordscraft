export type WordValidationResult =
  | { valid: true; normalizedWord: string }
  | { valid: false; error: string };

export type WordChainErrorType =
  | 'none'
  | 'misspelled'
  | 'wrong_letter'
  | 'already_used'
  | 'not_a_word';

export interface WordBankEntry {
  word: string;
  emoji: string;
  meaning?: string;
}

export interface ParsedWordChainPayload {
  // Strict new schema fields
  isValid?: boolean;
  errorType?: WordChainErrorType;
  suggestedSpelling?: string | null;
  feedbackMessage?: string | null;
  playerWordMeaning?: string | null;
  aiReplyWord?: string | null;
  aiReplyEmoji?: string | null;
  aiReplyMeaning?: string | null;
  aiReactionTaunt?: string;
  // Backward-compatible legacy fields
  isValidPlayerWord?: boolean;
  rejectReason?: string;
  aiWord?: string;
  emoji?: string;
  reply?: string;
}

export interface WordChainTurn {
  id: string;
  word: string;
  emoji: string;
  meaning?: string;
  reply?: string;
  damage?: number;
  isCrit?: boolean;
  isFever?: boolean;
  actor: 'starter' | 'player' | 'ai';
  source: 'starter' | 'player' | 'gemini' | 'fallback';
  flagged?: boolean;
  hidden?: boolean;
  createdAt: number;
}

export interface WordChainState {
  turns: WordChainTurn[];
  requiredLetter: string;
  playerScore: number;
  exhaustedCount: number;
  retiredWords?: string[];
}

export const WORD_CHAIN_BEST_KEY = 'ai-craft:word-chain-best:v1';
export const MAX_BATTLE_HP = 100;
export const TRAP_LETTERS = new Set(['Q', 'Z', 'X', 'J', 'K', 'V']);
export const TRAP_CRIT_BONUS_DMG = 10;
export const PLAYER_DMG_PER_LETTER = 2;
export const AI_DMG_PER_LETTER = 1;
export const MISSPELLED_HP_PENALTY = 5;
export const INVALID_WORD_HP_PENALTY = 10;
export const TIMEOUT_HP_PENALTY = 20;
export const FEVER_REQUIRED_FAST_TURNS = 3;
export const FEVER_FAST_WINDOW_MS = 4000;
export const BASE_TURN_SECONDS = 15;
export const MIN_TURN_SECONDS = 5;
export const TURN_SHRINK_STEP_SECONDS = 0.5;
export const TURN_SHRINK_INTERVAL_TURNS = 5;

export const FALLBACK_WORD_BANK: Record<string, WordBankEntry[]> = {
  A: [
    { word: 'Anchor', emoji: '⚓', meaning: 'noun — a heavy metal hook that keeps a ship steady' },
    { word: 'Acorn', emoji: '🌰', meaning: 'noun — the smooth oval nut of an oak tree' },
    { word: 'Aurora', emoji: '🌌', meaning: 'noun — ribbons of glowing light across polar night skies' },
    { word: 'Almond', emoji: '🥜', meaning: 'noun — a sweet, crisp oval nut grown in warm climates' },
    { word: 'Atlas', emoji: '🗺️', meaning: 'noun — a bound collection of geographic maps' },
    { word: 'Avocado', emoji: '🥑', meaning: 'noun — a creamy green fruit with a large central pit' },
  ],
  B: [
    { word: 'Beacon', emoji: '🚨', meaning: 'noun — a guiding light set high to warn or direct travelers' },
    { word: 'Breeze', emoji: '🍃', meaning: 'noun — a gentle, refreshing movement of air' },
    { word: 'Bamboo', emoji: '🎋', meaning: 'noun — a tall, fast-growing hollow woody grass' },
    { word: 'Bridge', emoji: '🌉', meaning: 'noun — a structure spanning a river, road, or valley' },
    { word: 'Bakery', emoji: '🥐', meaning: 'noun — a shop where fresh bread and pastries are baked' },
    { word: 'Blossom', emoji: '🌸', meaning: 'noun — a delicate flower opening on a tree or shrub' },
  ],
  C: [
    { word: 'Compass', emoji: '🧭', meaning: 'noun — a magnetic instrument that points toward north' },
    { word: 'Canyon', emoji: '🏜️', meaning: 'noun — a deep gorge carved through rock by water' },
    { word: 'Comet', emoji: '☄️', meaning: 'noun — an icy celestial body trailing a bright tail of dust' },
    { word: 'Coral', emoji: '🪸', meaning: 'noun — a colorful reef structure built by tiny sea creatures' },
    { word: 'Candle', emoji: '🕯️', meaning: 'noun — a wax cylinder with a wick burned for warm light' },
    { word: 'Castle', emoji: '🏰', meaning: 'noun — a fortified stone stronghold with high walls and towers' },
  ],
  D: [
    { word: 'Dolphin', emoji: '🐬', meaning: 'noun — an intelligent, playful marine mammal' },
    { word: 'Dragon', emoji: '🐉', meaning: 'noun — a mythical winged reptile that breathes fire' },
    { word: 'Desert', emoji: '🏜️', meaning: 'noun — a vast, dry landscape with very little rainfall' },
    { word: 'Diamond', emoji: '💎', meaning: 'noun — a brilliant, ultra-hard precious crystal of carbon' },
    { word: 'Drum', emoji: '🥁', meaning: 'noun — a hollow percussion instrument struck for rhythm' },
    { word: 'Dewdrop', emoji: '💧', meaning: 'noun — a tiny bead of morning moisture resting on a leaf' },
  ],
  E: [
    { word: 'Eclipse', emoji: '🌑', meaning: 'noun — the darkening of one celestial body by another' },
    { word: 'Emerald', emoji: '💚', meaning: 'noun — a vivid green precious gemstone' },
    { word: 'Eagle', emoji: '🦅', meaning: 'noun — a powerful bird of prey with sharp vision' },
    { word: 'Engine', emoji: '🚂', meaning: 'noun — a machine that converts energy into motion' },
    { word: 'Estuary', emoji: '🌊', meaning: 'noun — the tidal mouth where a river meets the sea' },
    { word: 'Ember', emoji: '🔥', meaning: 'noun — a small glowing piece of coal in a dying fire' },
  ],
  F: [
    { word: 'Forest', emoji: '🌲', meaning: 'noun — a large area densely covered with tall trees' },
    { word: 'Feather', emoji: '🪶', meaning: 'noun — a light, intricate plume forming a bird’s wing' },
    { word: 'Falcon', emoji: '🦅', meaning: 'noun — a swift hunting bird built for high-speed dives' },
    { word: 'Fossil', emoji: '🦴', meaning: 'noun — preserved remains of ancient life turned to stone' },
    { word: 'Fountain', emoji: '⛲', meaning: 'noun — an architectural jet spraying arcs of water' },
    { word: 'Firefly', emoji: '✨', meaning: 'noun — a nocturnal beetle that flashes warm bioluminescent light' },
  ],
  G: [
    { word: 'Glacier', emoji: '🧊', meaning: 'noun — a slow-moving river of dense ancient ice' },
    { word: 'Garden', emoji: '🌻', meaning: 'noun — a tended plot of ground for flowers or herbs' },
    { word: 'Galaxy', emoji: '🌌', meaning: 'noun — a colossal system of billions of stars held by gravity' },
    { word: 'Geyser', emoji: '⛲', meaning: 'noun — a hot spring that erupts with tall plumes of steam' },
    { word: 'Guitar', emoji: '🎸', meaning: 'noun — a six-stringed musical instrument played by strumming' },
    { word: 'Garnet', emoji: '💎', meaning: 'noun — a deep crimson gemstone prized in jewelry' },
  ],
  H: [
    { word: 'Harbor', emoji: '⚓', meaning: 'noun — a sheltered stretch of coast where ships dock safely' },
    { word: 'Horizon', emoji: '🌅', meaning: 'noun — the distant line where earth and sky appear to meet' },
    { word: 'Honey', emoji: '🍯', meaning: 'noun — a sweet golden nectar crafted by bees' },
    { word: 'Hearth', emoji: '🔥', meaning: 'noun — the warm stone floor of a cozy fireplace' },
    { word: 'Hammock', emoji: '🏝️', meaning: 'noun — a suspended sling of woven fabric for resting' },
    { word: 'Heron', emoji: '🦢', meaning: 'noun — a graceful long-legged wading bird of wetlands' },
  ],
  I: [
    { word: 'Island', emoji: '🏝️', meaning: 'noun — a body of land completely surrounded by water' },
    { word: 'Igloo', emoji: '🧊', meaning: 'noun — a dome-shaped winter shelter built from snow blocks' },
    { word: 'Ivory', emoji: '🤍', meaning: 'noun — a smooth, creamy-white shade or natural material' },
    { word: 'Indigo', emoji: '🔵', meaning: 'noun — a rich, deep shade between blue and violet' },
    { word: 'Icicle', emoji: '❄️', meaning: 'noun — a tapering spike of ice formed by freezing drips' },
    { word: 'Impulse', emoji: '⚡', meaning: 'noun — a sudden burst of energy or spontaneous urge' },
  ],
  J: [
    { word: 'Jungle', emoji: '🌴', meaning: 'noun — a dense tropical forest teeming with lush foliage' },
    { word: 'Jasper', emoji: '🪨', meaning: 'noun — an opaque, banded variety of polished quartz' },
    { word: 'Journey', emoji: '🧭', meaning: 'noun — a long adventure or passage from one place to another' },
    { word: 'Jewel', emoji: '💎', meaning: 'noun — a cut and polished precious stone' },
    { word: 'Jasmine', emoji: '🌼', meaning: 'noun — a climbing shrub famous for fragrant white blossoms' },
    { word: 'Javelin', emoji: '🎯', meaning: 'noun — a lightweight athletic spear thrown for distance' },
  ],
  K: [
    { word: 'Kettle', emoji: '🫖', meaning: 'noun — a spouted vessel used for boiling water' },
    { word: 'Keystone', emoji: '🪨', meaning: 'noun — the central wedge stone locking a masonry arch together' },
    { word: 'Kestrel', emoji: '🦅', meaning: 'noun — a nimble small falcon that hovers into the wind' },
    { word: 'Kingdom', emoji: '👑', meaning: 'noun — a realm ruled by a sovereign crown' },
    { word: 'Kayak', emoji: '🛶', meaning: 'noun — a sleek narrow boat propelled with a double paddle' },
    { word: 'Kite', emoji: '🪁', meaning: 'noun — a light framed wing flown high on a string' },
  ],
  L: [
    { word: 'Lantern', emoji: '🏮', meaning: 'noun — a portable lamp enclosed in glass or paper' },
    { word: 'Lagoon', emoji: '🌊', meaning: 'noun — a calm shallow body of coastal water behind a reef' },
    { word: 'Lotus', emoji: '🪷', meaning: 'noun — a serene aquatic flower blooming above still water' },
    { word: 'Lava', emoji: '🌋', meaning: 'noun — molten rock erupting from beneath the earth’s crust' },
    { word: 'Lemon', emoji: '🍋', meaning: 'noun — a bright yellow citrus fruit with zesty tart juice' },
    { word: 'Loom', emoji: '🧵', meaning: 'noun — a wooden frame used to weave yarn into fabric' },
  ],
  M: [
    { word: 'Meadow', emoji: '🌿', meaning: 'noun — an open sunlit field of grass and wildflowers' },
    { word: 'Meteor', emoji: '☄️', meaning: 'noun — a streak of light as space rock burns in the sky' },
    { word: 'Mosaic', emoji: '🎨', meaning: 'noun — artwork arranged from tiny colorful tiles or glass' },
    { word: 'Mango', emoji: '🥭', meaning: 'noun — a juicy tropical stone fruit with golden flesh' },
    { word: 'Marble', emoji: '🪨', meaning: 'noun — a smooth, veined stone prized by sculptors' },
    { word: 'Mountain', emoji: '⛰️', meaning: 'noun — a towering natural peak rising sharply above land' },
  ],
  N: [
    { word: 'Nebula', emoji: '🌌', meaning: 'noun — a vast luminous cloud of cosmic gas and stardust' },
    { word: 'Nectar', emoji: '🍯', meaning: 'noun — a sweet liquid produced inside blooming flowers' },
    { word: 'Needle', emoji: '🪡', meaning: 'noun — a slender metal pin used for stitching thread' },
    { word: 'Nutmeg', emoji: '🌰', meaning: 'noun — a warm aromatic spice grated from a tropical seed' },
    { word: 'Nautilus', emoji: '🐚', meaning: 'noun — an ocean creature housed in a chambered spiral shell' },
    { word: 'Narwhal', emoji: '🐳', meaning: 'noun — an Arctic whale known for its long spiral tusk' },
  ],
  O: [
    { word: 'Orchard', emoji: '🍎', meaning: 'noun — a grove of cultivated trees grown for fruit' },
    { word: 'Ocean', emoji: '🌊', meaning: 'noun — an immense expanse of salt water covering earth' },
    { word: 'Opal', emoji: '🔮', meaning: 'noun — an iridescent gem that flashes shifting rainbow hues' },
    { word: 'Origami', emoji: '🦢', meaning: 'noun — the art of folding paper into intricate shapes' },
    { word: 'Oasis', emoji: '🌴', meaning: 'noun — a fertile spring of water nestled inside a desert' },
    { word: 'Otter', emoji: '🦦', meaning: 'noun — an agile river mammal with sleek waterproof fur' },
  ],
  P: [
    { word: 'Prism', emoji: '🌈', meaning: 'noun — a transparent glass block that splits light into colors' },
    { word: 'Pebble', emoji: '🪨', meaning: 'noun — a small stone worn smooth by flowing water' },
    { word: 'Phoenix', emoji: '🔥', meaning: 'noun — a legendary radiant bird reborn from its own ashes' },
    { word: 'Pastry', emoji: '🥐', meaning: 'noun — a flaky baked treat made from rich layered dough' },
    { word: 'Planet', emoji: '🪐', meaning: 'noun — a large celestial world orbiting around a star' },
    { word: 'Papaya', emoji: '🍈', meaning: 'noun — a sweet tropical melon-like fruit with orange flesh' },
  ],
  Q: [
    { word: 'Quartz', emoji: '💎', meaning: 'noun — a sparkling crystalline mineral found across earth' },
    { word: 'Quiver', emoji: '🏹', meaning: 'noun — a slender case carried to hold arrows' },
    { word: 'Quarry', emoji: '⛏️', meaning: 'noun — an open pit where stone or slate is excavated' },
    { word: 'Quilt', emoji: '🛏️', meaning: 'noun — a warm stitched blanket crafted from fabric patches' },
    { word: 'Quince', emoji: '🍐', meaning: 'noun — a fragrant golden fruit related to pears and apples' },
    { word: 'Quasar', emoji: '✨', meaning: 'noun — an intensely bright, distant galactic core' },
  ],
  R: [
    { word: 'River', emoji: '🏞️', meaning: 'noun — a wide natural stream of fresh water flowing seaward' },
    { word: 'Ribbon', emoji: '🎀', meaning: 'noun — a narrow woven strip of silk or satin for tying' },
    { word: 'Redwood', emoji: '🌲', meaning: 'noun — a giant coastal evergreen towering into the mist' },
    { word: 'Riddle', emoji: '🧩', meaning: 'noun — a clever word puzzle demanding a sharp answer' },
    { word: 'Rocket', emoji: '🚀', meaning: 'noun — a thrust-powered craft built to launch into space' },
    { word: 'Ruby', emoji: '💎', meaning: 'noun — a vivid red precious gemstone of rare brilliance' },
  ],
  S: [
    { word: 'Summit', emoji: '🏔️', meaning: 'noun — the highest crowning peak of a mountain' },
    { word: 'Saffron', emoji: '🌼', meaning: 'noun — a fragrant golden spice harvested from crocus threads' },
    { word: 'Seashell', emoji: '🐚', meaning: 'noun — the protective calcified shell of a marine mollusk' },
    { word: 'Sparrow', emoji: '🐦', meaning: 'noun — a cheerful small songbird with brown streaked wings' },
    { word: 'Starlight', emoji: '⭐', meaning: 'noun — faint shimmering light reaching earth from distant stars' },
    { word: 'Sundial', emoji: '☀️', meaning: 'noun — a classic timepiece that tells hours by shadow' },
  ],
  T: [
    { word: 'Tundra', emoji: '❄️', meaning: 'noun — a vast treeless Arctic plain of frozen subsoil' },
    { word: 'Timber', emoji: '🪵', meaning: 'noun — sturdy cut wood prepared for building structures' },
    { word: 'Telescope', emoji: '🔭', meaning: 'noun — an optical instrument for viewing distant stars' },
    { word: 'Tempest', emoji: '⛈️', meaning: 'noun — a dramatic, fierce storm of wind and rain' },
    { word: 'Tulip', emoji: '🌷', meaning: 'noun — a cup-shaped spring flower blooming in vivid colors' },
    { word: 'Turtle', emoji: '🐢', meaning: 'noun — a calm reptile protected by a sturdy dome shell' },
  ],
  U: [
    { word: 'Umbrella', emoji: '☂️', meaning: 'noun — a folding fabric canopy held up against rain' },
    { word: 'Unicorn', emoji: '🦄', meaning: 'noun — a mythical white horse bearing a spiral horn' },
    { word: 'Upland', emoji: '⛰️', meaning: 'noun — high rolling hills rising above coastal plains' },
    { word: 'Ukulele', emoji: '🎸', meaning: 'noun — a small four-stringed guitar with a cheerful tone' },
    { word: 'Uranus', emoji: '🪐', meaning: 'noun — a pale cyan ice-giant planet spinning on its side' },
    { word: 'Urchin', emoji: '🌊', meaning: 'noun — a round spiny creature resting on rocky seafloors' },
  ],
  V: [
    { word: 'Volcano', emoji: '🌋', meaning: 'noun — a mountain vent through which molten lava rises' },
    { word: 'Valley', emoji: '🏞️', meaning: 'noun — a low green basin nestled between mountain ridges' },
    { word: 'Velvet', emoji: '🧵', meaning: 'noun — a luxuriously soft woven fabric with a plush sheen' },
    { word: 'Voyage', emoji: '⛵', meaning: 'noun — an adventurous long journey across sea or space' },
    { word: 'Violin', emoji: '🎻', meaning: 'noun — a resonant four-stringed wooden instrument played with a bow' },
    { word: 'Vineyard', emoji: '🍇', meaning: 'noun — sunlit terraced rows of grapevines' },
  ],
  W: [
    { word: 'Willow', emoji: '🌿', meaning: 'noun — a graceful waterside tree with drooping branches' },
    { word: 'Waterfall', emoji: '💧', meaning: 'noun — a cascading curtain of river water plunging over rock' },
    { word: 'Walnut', emoji: '🌰', meaning: 'noun — a richly flavored wrinkled nut inside a hard shell' },
    { word: 'Whale', emoji: '🐋', meaning: 'noun — a majestic giant marine mammal of the deep sea' },
    { word: 'Windmill', emoji: '🌬️', meaning: 'noun — a tall tower whose turning sails harness wind power' },
    { word: 'Waffle', emoji: '🧇', meaning: 'noun — a crisp golden batter cake baked in a grid iron' },
  ],
  X: [
    { word: 'Xylophone', emoji: '🎶', meaning: 'noun — a bright percussion instrument of tuned wooden bars' },
    { word: 'Xenon', emoji: '💡', meaning: 'noun — a heavy noble gas that glows blue inside bright lamps' },
    { word: 'Xylem', emoji: '🌱', meaning: 'noun — woody plant tissue that carries water up to leaves' },
    { word: 'Xebec', emoji: '⛵', meaning: 'noun — a nimble three-masted Mediterranean sailing vessel' },
    { word: 'Xerox', emoji: '📄', meaning: 'noun — a crisp dry-ink photographic copy of a document' },
    { word: 'Xanthic', emoji: '💛', meaning: 'adjective — having a vivid warm yellowish hue' },
  ],
  Y: [
    { word: 'Yacht', emoji: '🛥️', meaning: 'noun — a sleek pleasure boat built for cruising or racing' },
    { word: 'Yarrow', emoji: '🌼', meaning: 'noun — a hardy feathery herb crowned with flat flower clusters' },
    { word: 'Yonder', emoji: '🌄', meaning: 'adverb — over there in the scenic distance' },
    { word: 'Yellow', emoji: '💛', meaning: 'noun — the bright warm color of sunlight and sunflowers' },
    { word: 'Yogurt', emoji: '🥣', meaning: 'noun — a smooth, tangy cultured dairy food' },
    { word: 'Yucca', emoji: '🌵', meaning: 'noun — a sword-leafed desert plant with creamy blossoms' },
  ],
  Z: [
    { word: 'Zephyr', emoji: '🌬️', meaning: 'noun — a soft, mild breeze blowing from the west' },
    { word: 'Zenith', emoji: '⭐', meaning: 'noun — the highest point directly overhead in the sky' },
    { word: 'Zebra', emoji: '🦓', meaning: 'noun — a swift African plains mammal with bold stripes' },
    { word: 'Zinnia', emoji: '🌺', meaning: 'noun — a cheerful garden flower with vivid layered petals' },
    { word: 'Zircon', emoji: '💎', meaning: 'noun — a naturally sparkling mineral gemstone of ancient rock' },
    { word: 'Zeppelin', emoji: '🎈', meaning: 'noun — a large rigid airship drifting smoothly overhead' },
  ],
};

export const STARTER_CHAIN_WORDS: WordBankEntry[] = [
  { word: 'Ember', emoji: '🔥', meaning: 'noun — a small glowing piece of coal in a dying fire' },
  { word: 'Ocean', emoji: '🌊', meaning: 'noun — an immense expanse of salt water covering earth' },
  { word: 'Forest', emoji: '🌲', meaning: 'noun — a large area densely covered with tall trees' },
  { word: 'Lantern', emoji: '🏮', meaning: 'noun — a portable lamp enclosed in glass or paper' },
  { word: 'Prism', emoji: '🌈', meaning: 'noun — a transparent glass block that splits light into colors' },
  { word: 'Comet', emoji: '☄️', meaning: 'noun — an icy celestial body trailing a bright tail of dust' },
  { word: 'Harbor', emoji: '⚓', meaning: 'noun — a sheltered stretch of coast where ships dock safely' },
  { word: 'Meadow', emoji: '🌿', meaning: 'noun — an open sunlit field of grass and wildflowers' },
];

const LOCAL_MEANING_INDEX = new Map<string, string>();
for (const entry of STARTER_CHAIN_WORDS) {
  if (entry.meaning) {
    LOCAL_MEANING_INDEX.set(entry.word.toLowerCase(), entry.meaning);
  }
}
for (const entries of Object.values(FALLBACK_WORD_BANK)) {
  for (const entry of entries) {
    if (entry.meaning) {
      LOCAL_MEANING_INDEX.set(entry.word.toLowerCase(), entry.meaning);
    }
  }
}

const COMMON_SPELLING_REFERENCE_WORDS: readonly string[] = [
  ...Array.from(LOCAL_MEANING_INDEX.keys()),
  'apple',
  'banana',
  'butterfly',
  'calendar',
  'camera',
  'chocolate',
  'cinnamon',
  'computer',
  'elephant',
  'envelope',
  'flamingo',
  'giraffe',
  'horizon',
  'island',
  'jellyfish',
  'kangaroo',
  'keyboard',
  'lightning',
  'magnet',
  'mirror',
  'mountain',
  'notebook',
  'octopus',
  'orange',
  'panther',
  'penguin',
  'phoenix',
  'planet',
  'pyramid',
  'quantum',
  'rainbow',
  'rhythm',
  'satellite',
  'shadow',
  'silver',
  'squirrel',
  'strawberry',
  'sunrise',
  'thunder',
  'tomato',
  'tornado',
  'treasure',
  'umbrella',
  'universe',
  'vortex',
  'whisper',
  'wizard',
  'wonder',
  'zenith',
];

export function lookupLocalWordMeaning(word: string): string | null {
  const key = word.trim().toLowerCase();
  if (!key) return null;
  return LOCAL_MEANING_INDEX.get(key) ?? null;
}

export function normalizeSingleWord(raw: string): string {
  const cleaned = raw.trim();
  if (!cleaned) return '';
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1).toLowerCase();
}

export function getRequiredNextLetter(word: string): string {
  const lettersOnly = word.replace(/[^a-zA-Z]/g, '');
  if (!lettersOnly) return 'A';
  return lettersOnly.charAt(lettersOnly.length - 1).toUpperCase();
}

export function isTrapEndingLetter(word: string): boolean {
  const clean = word.replace(/[^a-zA-Z]/g, '');
  if (!clean) return false;
  return TRAP_LETTERS.has(clean.charAt(clean.length - 1).toUpperCase());
}

export interface PlayerDamageBreakdown {
  baseDamage: number;
  critBonus: number;
  isCrit: boolean;
  feverMultiplier: number;
  totalDamage: number;
  endingLetter: string;
}

export function calculatePlayerDamage(
  word: string,
  feverActive: boolean
): PlayerDamageBreakdown {
  const lettersOnly = word.replace(/[^a-zA-Z]/g, '');
  const length = lettersOnly.length;
  const endingLetter = lettersOnly ? lettersOnly.charAt(length - 1).toUpperCase() : '';
  const baseDamage = length * PLAYER_DMG_PER_LETTER;
  const isCrit = TRAP_LETTERS.has(endingLetter);
  const critBonus = isCrit ? TRAP_CRIT_BONUS_DMG : 0;
  const feverMultiplier = feverActive ? 2 : 1;
  const totalDamage = (baseDamage + critBonus) * feverMultiplier;
  return {
    baseDamage,
    critBonus,
    isCrit,
    feverMultiplier,
    totalDamage,
    endingLetter,
  };
}

export function calculateAiCounterDamage(word: string): number {
  const lettersOnly = word.replace(/[^a-zA-Z]/g, '');
  return lettersOnly.length * AI_DMG_PER_LETTER;
}

export function getTurnDurationSeconds(completedPlayerTurns: number): number {
  const steps = Math.floor(Math.max(0, completedPlayerTurns) / TURN_SHRINK_INTERVAL_TURNS);
  return Math.max(MIN_TURN_SECONDS, BASE_TURN_SECONDS - steps * TURN_SHRINK_STEP_SECONDS);
}

export function getMistakeHpPenalty(errorType: WordChainErrorType): number {
  if (errorType === 'misspelled') return MISSPELLED_HP_PENALTY;
  if (errorType === 'none') return 0;
  return INVALID_WORD_HP_PENALTY;
}

function levenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[] = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[n];
}

export function findClosestSpellingSuggestion(
  rawInput: string,
  requiredLetter: string | null
): string | null {
  const clean = rawInput.trim().toLowerCase();
  if (!/^[a-z]{3,24}$/.test(clean)) return null;
  const req = requiredLetter ? requiredLetter.trim().toLowerCase() : null;

  let bestWord: string | null = null;
  let bestDist = Infinity;

  for (const candidate of COMMON_SPELLING_REFERENCE_WORDS) {
    if (req && candidate[0] !== req) continue;
    if (candidate === clean) return null;
    if (Math.abs(candidate.length - clean.length) > 2) continue;
    const dist = levenshteinDistance(clean, candidate);
    const maxAllowed = clean.length >= 6 ? 2 : 1;
    if (dist > 0 && dist <= maxAllowed && dist < bestDist) {
      bestDist = dist;
      bestWord = candidate;
    }
  }

  return bestWord ? bestWord.toUpperCase() : null;
}

export function isExactWordInChain(
  rawWord: string,
  activeChainWords: readonly string[]
): boolean {
  const normalizedTarget = rawWord.trim().toLowerCase();
  if (!normalizedTarget) return false;
  const exactActiveSet = new Set(
    activeChainWords.map((w) => w.trim().toLowerCase()).filter(Boolean)
  );
  return exactActiveSet.has(normalizedTarget);
}

export function validatePlayerWord(
  rawInput: string,
  requiredLetter: string,
  usedWords: string[]
): WordValidationResult {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { valid: false, error: 'Type a word to continue the chain.' };
  }
  if (/\s/.test(trimmed)) {
    return { valid: false, error: 'Enter a single word only (no spaces).' };
  }
  if (!/^[a-zA-Z]{2,24}$/.test(trimmed)) {
    return { valid: false, error: 'Use 2 to 24 English letters only.' };
  }
  if (!/[aeiouy]/i.test(trimmed)) {
    return { valid: false, error: 'Enter a real English word.' };
  }

  const normalizedWord = normalizeSingleWord(trimmed);
  const expected = requiredLetter.trim().toUpperCase();
  if (!/^[A-Z]$/.test(expected)) {
    return { valid: false, error: 'Invalid starting letter state. Please restart.' };
  }

  if (normalizedWord.charAt(0).toUpperCase() !== expected) {
    return {
      valid: false,
      error: `Your word must start with the letter "${expected}".`,
    };
  }

  if (isExactWordInChain(normalizedWord, usedWords)) {
    return {
      valid: false,
      error: `"${normalizedWord}" was already used in this session. Try a fresh word!`,
    };
  }

  return { valid: true, normalizedWord };
}

export type BattlePrecheckResult =
  | { ok: true; normalizedWord: string }
  | {
      ok: false;
      errorType: Exclude<WordChainErrorType, 'none'>;
      feedbackMessage: string;
      hpPenalty: number;
    };

/**
 * Fast local battle validation before sending to Gemini:
 * Checks empty/non-alpha format, starting letter (unless wildcardActive), and duplicate usage.
 * Intentionally lets alphabetic words (even possible typos like "ELPHANT" or "ELPHNT")
 * reach Gemini so the AI can classify spelling mistakes accurately.
 */
export function classifyLocalWordInput(
  rawInput: string,
  requiredLetter: string,
  usedWords: string[],
  wildcardActive = false
): BattlePrecheckResult {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      ok: false,
      errorType: 'not_a_word',
      feedbackMessage: 'Type a word to continue the chain.',
      hpPenalty: 0,
    };
  }
  if (/\s/.test(trimmed)) {
    return {
      ok: false,
      errorType: 'not_a_word',
      feedbackMessage: 'Enter a single word only (no spaces).',
      hpPenalty: INVALID_WORD_HP_PENALTY,
    };
  }
  if (!/^[a-zA-Z]{2,24}$/.test(trimmed)) {
    return {
      ok: false,
      errorType: 'not_a_word',
      feedbackMessage: 'Not a recognized English word',
      hpPenalty: INVALID_WORD_HP_PENALTY,
    };
  }

  const normalizedWord = normalizeSingleWord(trimmed);
  const expected = requiredLetter.trim().toUpperCase();
  if (!wildcardActive && /^[A-Z]$/.test(expected)) {
    if (normalizedWord.charAt(0).toUpperCase() !== expected) {
      return {
        ok: false,
        errorType: 'wrong_letter',
        feedbackMessage: `Must start with '${expected}'`,
        hpPenalty: INVALID_WORD_HP_PENALTY,
      };
    }
  }

  if (isExactWordInChain(normalizedWord, usedWords)) {
    return {
      ok: false,
      errorType: 'already_used',
      feedbackMessage: 'Already used in this chain!',
      hpPenalty: INVALID_WORD_HP_PENALTY,
    };
  }

  return { ok: true, normalizedWord };
}

export function pickFallbackWord(
  startingLetter: string,
  usedWords: string[]
): { word: string; emoji: string; meaning: string; exhausted: boolean } {
  const letter = startingLetter.toUpperCase();
  const bucket = FALLBACK_WORD_BANK[letter] ?? FALLBACK_WORD_BANK.A;
  const usedSet = new Set(usedWords.map((w) => w.toLowerCase()));

  const unused = bucket.filter((entry) => !usedSet.has(entry.word.toLowerCase()));
  if (unused.length > 0) {
    const pick = unused[Math.floor(Math.random() * unused.length)];
    return {
      word: pick.word,
      emoji: pick.emoji,
      meaning: pick.meaning ?? `noun — a classic word starting with ${letter}`,
      exhausted: false,
    };
  }

  const recycled = bucket[Math.floor(Math.random() * bucket.length)];
  return {
    word: recycled.word,
    emoji: recycled.emoji,
    meaning: recycled.meaning ?? `noun — a classic word starting with ${letter}`,
    exhausted: true,
  };
}

export function parseWordChainJson(rawText: string): ParsedWordChainPayload | null {
  if (!rawText || typeof rawText !== 'string') return null;
  const stripped = rawText
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    return JSON.parse(stripped);
  } catch {
    const match = stripped.match(/\{[\s\S]*\}/);
    if (!match) return null;
    try {
      return JSON.parse(match[0]);
    } catch {
      return null;
    }
  }
}

export function createInitialWordChainState(
  starterOverride?: WordBankEntry,
  nowMs = Date.now(),
  turnId?: string
): WordChainState {
  const starter =
    starterOverride ??
    STARTER_CHAIN_WORDS[Math.floor(Math.random() * STARTER_CHAIN_WORDS.length)];
  const word = normalizeSingleWord(starter.word) || 'Ember';
  const meaning =
    starter.meaning?.trim() ||
    lookupLocalWordMeaning(word) ||
    'noun — a classic starting word for the chain';

  return {
    turns: [
      {
        id: turnId ?? `starter-${nowMs}`,
        word,
        emoji: starter.emoji || '✨',
        meaning,
        actor: 'starter',
        source: 'starter',
        createdAt: nowMs,
      },
    ],
    requiredLetter: getRequiredNextLetter(word),
    playerScore: 0,
    exhaustedCount: 0,
    retiredWords: [],
  };
}

/**
 * Returns ONLY the exact visible words currently displayed in the active match chain.
 * Never includes retired/rerolled/hidden words or previous-game history.
 */
export function getDisplayedChainWords(state: WordChainState): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const turn of state.turns) {
    if (turn.hidden) continue;
    const trimmed = turn.word.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(trimmed);
    }
  }

  return result;
}

export function getUsedWordsFromState(state: WordChainState): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const turn of state.turns) {
    const trimmed = turn.word.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(trimmed);
    }
  }

  for (const retired of state.retiredWords ?? []) {
    const trimmed = retired.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(trimmed);
    }
  }

  return result;
}

export function appendWordChainTurn(
  state: WordChainState,
  turn: {
    id?: string;
    word: string;
    emoji: string;
    meaning?: string;
    reply?: string;
    damage?: number;
    isCrit?: boolean;
    isFever?: boolean;
    actor: 'player' | 'ai';
    source: 'player' | 'gemini' | 'fallback';
    exhausted?: boolean;
  },
  nowMs = Date.now()
): WordChainState {
  const normalizedWord = normalizeSingleWord(turn.word);
  const cleanedReply =
    typeof turn.reply === 'string' && turn.reply.trim() ? turn.reply.trim() : undefined;
  const cleanedMeaning =
    typeof turn.meaning === 'string' && turn.meaning.trim()
      ? turn.meaning.trim()
      : lookupLocalWordMeaning(normalizedWord) ?? undefined;

  const nextTurn: WordChainTurn = {
    id: turn.id ?? `${turn.actor}-${nowMs}-${state.turns.length + 1}`,
    word: normalizedWord,
    emoji: turn.emoji.trim() || '✨',
    ...(cleanedMeaning ? { meaning: cleanedMeaning } : {}),
    ...(cleanedReply ? { reply: cleanedReply } : {}),
    ...(typeof turn.damage === 'number' ? { damage: turn.damage } : {}),
    ...(turn.isCrit ? { isCrit: true } : {}),
    ...(turn.isFever ? { isFever: true } : {}),
    actor: turn.actor,
    source: turn.source,
    createdAt: nowMs,
  };

  return {
    turns: [...state.turns, nextTurn],
    requiredLetter: getRequiredNextLetter(normalizedWord),
    playerScore: state.playerScore + (turn.actor === 'player' ? 1 : 0),
    exhaustedCount: state.exhaustedCount + (turn.exhausted ? 1 : 0),
    retiredWords: state.retiredWords ?? [],
  };
}

export function updateTurnMeaning(
  state: WordChainState,
  turnId: string,
  meaning: string,
  extras?: { damage?: number; isCrit?: boolean; isFever?: boolean }
): WordChainState {
  const cleanMeaning = meaning.trim();
  return {
    ...state,
    turns: state.turns.map((turn) =>
      turn.id === turnId
        ? {
            ...turn,
            ...(cleanMeaning ? { meaning: cleanMeaning } : {}),
            ...(extras?.damage !== undefined ? { damage: extras.damage } : {}),
            ...(extras?.isCrit !== undefined ? { isCrit: extras.isCrit } : {}),
            ...(extras?.isFever !== undefined ? { isFever: extras.isFever } : {}),
          }
        : turn
    ),
  };
}

export function replaceLatestAiTurnWord(
  state: WordChainState,
  replacement: {
    word: string;
    emoji: string;
    meaning: string;
    source: 'gemini' | 'fallback';
    exhausted?: boolean;
  }
): WordChainState {
  const lastTurn = state.turns[state.turns.length - 1];
  if (!lastTurn) return state;

  const oldWord = lastTurn.word.trim();
  const normalizedNew = normalizeSingleWord(replacement.word);
  const nextLetter = getRequiredNextLetter(normalizedNew);

  // If rerolling the initial starter word (only 1 turn in chain), fully reset retiredWords
  // so the match re-initializes cleanly with only the new starting word.
  const isStarterOnly = state.turns.length <= 1;
  const existingRetired = state.retiredWords ?? [];
  const nextRetired = isStarterOnly
    ? []
    : oldWord && !existingRetired.some((w) => w.toLowerCase() === oldWord.toLowerCase())
      ? [...existingRetired, oldWord]
      : existingRetired;

  return {
    ...state,
    requiredLetter: nextLetter,
    exhaustedCount: state.exhaustedCount + (replacement.exhausted ? 1 : 0),
    retiredWords: nextRetired,
    turns: state.turns.map((turn, idx) =>
      idx === state.turns.length - 1
        ? {
            ...turn,
            word: normalizedNew,
            emoji: replacement.emoji || '✨',
            meaning: replacement.meaning,
            source: replacement.source,
          }
        : turn
    ),
  };
}

export function rollbackOptimisticPlayerTurn(
  state: WordChainState,
  turnId: string
): WordChainState {
  const exists = state.turns.some((t) => t.id === turnId && t.actor === 'player');
  if (!exists) return state;

  const remainingTurns = state.turns.filter((t) => t.id !== turnId);
  const lastActiveTurn = [...remainingTurns]
    .reverse()
    .find((t) => !t.hidden && t.word.trim().length > 0);
  const nextRequired = lastActiveTurn
    ? getRequiredNextLetter(lastActiveTurn.word)
    : state.requiredLetter;

  return {
    ...state,
    turns: remainingTurns,
    requiredLetter: nextRequired,
    playerScore: Math.max(0, state.playerScore - 1),
  };
}

export interface FlagAiWordResult {
  state: WordChainState;
  flaggedWord?: string;
  isLatestAiTurn: boolean;
}

export function flagAiWordTurn(state: WordChainState, turnId: string): FlagAiWordResult {
  const target = state.turns.find((turn) => turn.id === turnId && turn.actor === 'ai');
  if (!target || target.flagged) {
    return { state, flaggedWord: undefined, isLatestAiTurn: false };
  }

  const flaggedWord = target.word.trim() || undefined;
  const existingRetired = state.retiredWords ?? [];
  const nextRetired =
    flaggedWord && !existingRetired.some((w) => w.toLowerCase() === flaggedWord.toLowerCase())
      ? [...existingRetired, flaggedWord]
      : existingRetired;

  const lastTurn = state.turns[state.turns.length - 1];
  const isLatestAiTurn = lastTurn?.actor === 'ai' && lastTurn.id === turnId;

  if (isLatestAiTurn) {
    const startChar = flaggedWord ? flaggedWord.charAt(0).toUpperCase() : state.requiredLetter;
    const usedWords = getUsedWordsFromState(state);
    const replacement = pickFallbackWord(startChar, usedWords);
    const nextLetter = getRequiredNextLetter(replacement.word);

    return {
      flaggedWord,
      isLatestAiTurn: true,
      state: {
        ...state,
        requiredLetter: nextLetter,
        exhaustedCount: state.exhaustedCount + (replacement.exhausted ? 1 : 0),
        retiredWords: nextRetired,
        turns: state.turns.map((turn) =>
          turn.id === turnId
            ? {
                ...turn,
                flagged: true,
                hidden: false,
                word: replacement.word,
                emoji: replacement.emoji,
                meaning: replacement.meaning,
                source: 'fallback',
                reply: `Word hidden and replaced with ${replacement.emoji} ${replacement.word.toUpperCase()}. Continue with "${nextLetter}".`,
              }
            : turn
        ),
      },
    };
  }

  return {
    flaggedWord,
    isLatestAiTurn: false,
    state: {
      ...state,
      retiredWords: nextRetired,
      turns: state.turns.map((turn) =>
        turn.id === turnId
          ? {
              ...turn,
              flagged: true,
              hidden: true,
              word: '',
              emoji: '',
              meaning: undefined,
              reply: 'Word hidden by player.',
            }
          : turn
      ),
    },
  };
}

export function skipWordChainLetter(
  state: WordChainState,
  turnId?: string,
  nowMs = Date.now()
): WordChainState {
  const usedSet = new Set(getUsedWordsFromState(state).map((w) => w.toLowerCase()));
  const currentLetter = state.requiredLetter.toUpperCase();

  const starterCandidates = STARTER_CHAIN_WORDS.filter(
    (entry) =>
      !usedSet.has(entry.word.toLowerCase()) &&
      getRequiredNextLetter(entry.word) !== currentLetter
  );

  let chosen: WordBankEntry | null =
    starterCandidates.length > 0
      ? starterCandidates[Math.floor(Math.random() * starterCandidates.length)]
      : null;

  if (!chosen) {
    const allUnusedDifferent: WordBankEntry[] = [];
    for (const entries of Object.values(FALLBACK_WORD_BANK)) {
      for (const entry of entries) {
        if (
          !usedSet.has(entry.word.toLowerCase()) &&
          getRequiredNextLetter(entry.word) !== currentLetter
        ) {
          allUnusedDifferent.push(entry);
        }
      }
    }
    if (allUnusedDifferent.length > 0) {
      chosen =
        allUnusedDifferent[Math.floor(Math.random() * allUnusedDifferent.length)];
    }
  }

  if (!chosen) {
    chosen =
      STARTER_CHAIN_WORDS.find(
        (entry) => getRequiredNextLetter(entry.word) !== currentLetter
      ) ?? STARTER_CHAIN_WORDS[0];
  }

  const nextLetter = getRequiredNextLetter(chosen.word);
  const nextTurn: WordChainTurn = {
    id: turnId ?? `skip-${nowMs}-${state.turns.length + 1}`,
    word: normalizeSingleWord(chosen.word),
    emoji: chosen.emoji || '✨',
    meaning: chosen.meaning ?? lookupLocalWordMeaning(chosen.word) ?? undefined,
    reply: `Fresh starting letter! Continue with "${nextLetter}".`,
    actor: 'starter',
    source: 'starter',
    createdAt: nowMs,
  };

  return {
    ...state,
    turns: [...state.turns, nextTurn],
    requiredLetter: nextLetter,
  };
}

export function resetChainAfterTimeout(
  state: WordChainState,
  turnId?: string,
  nowMs = Date.now()
): WordChainState {
  const currentLetter = state.requiredLetter.toUpperCase();
  const candidates = STARTER_CHAIN_WORDS.filter(
    (entry) => getRequiredNextLetter(entry.word) !== currentLetter
  );
  const starter =
    candidates[Math.floor(Math.random() * candidates.length)] ?? STARTER_CHAIN_WORDS[0];

  return createInitialWordChainState(starter, nowMs, turnId ?? `timeout-${nowMs}`);
}

export function loadBestWordChainStreak(storage?: Storage | null): number {
  try {
    const target =
      storage !== undefined
        ? storage
        : typeof window !== 'undefined'
          ? window.localStorage
          : null;
    if (!target) return 0;
    const raw = Number(target.getItem(WORD_CHAIN_BEST_KEY));
    return Number.isFinite(raw) && raw >= 0 ? Math.floor(raw) : 0;
  } catch {
    return 0;
  }
}

export function saveBestWordChainStreak(streak: number, storage?: Storage | null): void {
  try {
    const target =
      storage !== undefined
        ? storage
        : typeof window !== 'undefined'
          ? window.localStorage
          : null;
    if (!target || !Number.isFinite(streak) || streak < 0) return;
    target.setItem(WORD_CHAIN_BEST_KEY, String(Math.floor(streak)));
  } catch {
    // Ignore storage access restriction
  }
}
