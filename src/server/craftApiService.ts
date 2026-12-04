import { GoogleGenAI } from '@google/genai';
import {
  buildZeroPiiCraftPrompt,
  containsBlockedContent,
  DEFAULT_FALLBACK_OUTCOME,
  SAFE_DEFAULT_WORD_JSON,
  sanitizeCraftOutcome,
  sanitizeInputWord,
  sanitizeUnicodeEmoji,
  stripMetadataAndExtractWords,
} from '../game/craftCompliance.ts';
import {
  buildGeminiCraftConfig,
  buildGeminiWordChainConfig,
} from './geminiCraftConfig.ts';
import { inspectAndLogGeminiResponse } from './geminiDiagnostic.ts';
import {
  extractErrorMessage,
  isModelNotFoundError,
  isQuotaOrRateLimitError,
  ModelQuotaTracker,
  parseRetryDelayMs,
} from './geminiQuota.ts';
import {
  createRecipeStore,
  type StoredRecipeRecord,
} from './recipeStore.ts';
import {
  getRequiredNextLetter,
  parseWordChainJson,
  pickFallbackWord,
  validatePlayerWord,
} from '../game/wordChain.ts';

export interface CraftOutcome {
  word: string;
  name: string;
  emoji: string;
  category: string;
  lore: string;
  source: 'seed' | 'cache' | 'gemini' | 'fallback';
  isNewDiscovery: boolean;
}

export interface ApiRouteResult {
  status: number;
  body: Record<string, unknown>;
}

type CachedRecipe = Omit<CraftOutcome, 'word' | 'source' | 'isNewDiscovery'>;

type CombineResolution =
  | { kind: 'outcome'; outcome: CraftOutcome }
  | { kind: 'missing_api_key'; message: string }
  | { kind: 'quota_exhausted'; message: string };

export const GEMINI_CRAFT_MODEL = 'gemini-2.5-flash';
export const GEMINI_FALLBACK_MODELS = [
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
  'gemini-4-hydrogen',
  'gemini-3.1-flash-lite',
] as const;
export const GEMINI_MODEL_CHAIN = Array.from(
  new Set<string>([GEMINI_CRAFT_MODEL, ...GEMINI_FALLBACK_MODELS])
);

const AI_TIMEOUT_MS = 10000;
const MAX_JSON_BODY_BYTES = 64 * 1024;

const quotaTracker = new ModelQuotaTracker();
const inFlightCombines = new Map<string, Promise<CombineResolution>>();

export const SEED_RECIPES = new Map<string, CachedRecipe>([
  // Classic Alchemy
  ['earth+fire', { name: 'Lava', emoji: '🌋', category: 'Mineral', lore: 'Molten stone forged in deep tectonic heat.' }],
  ['fire+water', { name: 'Steam', emoji: '💨', category: 'Element', lore: 'Vapor rising where flame meets tide.' }],
  ['earth+water', { name: 'Mud', emoji: '🟤', category: 'Nature', lore: 'Rich, wet clay ready for shaping.' }],
  ['fire+wind', { name: 'Smoke', emoji: '🌫️', category: 'Element', lore: 'Drifting embers carried on warm air.' }],
  ['water+wind', { name: 'Rain', emoji: '🌧️', category: 'Nature', lore: 'Sky-borne droplets returning to the earth.' }],
  ['earth+wind', { name: 'Dust', emoji: '🌫️', category: 'Mineral', lore: 'Fine mineral grains swept across plains.' }],
  ['fire+fire', { name: 'Energy', emoji: '⚡', category: 'Energy', lore: 'Concentrated radiance sparking to life.' }],
  ['water+water', { name: 'Ocean', emoji: '🌊', category: 'Nature', lore: 'Vast currents stretching beyond the horizon.' }],
  ['earth+earth', { name: 'Mountain', emoji: '⛰️', category: 'Mineral', lore: 'Ancient stone thrust skyward.' }],
  ['wind+wind', { name: 'Gale', emoji: '🌪️', category: 'Element', lore: 'Whirling currents of untamed atmosphere.' }],
  ['lava+water', { name: 'Obsidian', emoji: '🪨', category: 'Mineral', lore: 'Volcanic glass quenched in dark water.' }],
  ['fire+mud', { name: 'Brick', emoji: '🧱', category: 'Construct', lore: 'Kiln-hardened earth built to endure.' }],
  ['earth+rain', { name: 'Plant', emoji: '🌱', category: 'Nature', lore: 'First green shoots waking in damp soil.' }],
  ['fire+plant', { name: 'Ash', emoji: '⚱️', category: 'Mineral', lore: 'Quiet mineral memory left after flame.' }],
  ['plant+water', { name: 'Lotus', emoji: '🪷', category: 'Nature', lore: 'Still blossoms floating on clear water.' }],
  ['energy+water', { name: 'Lightning', emoji: '🌩️', category: 'Energy', lore: 'Sky-splitting arc of atmospheric charge.' }],
  ['dust+fire', { name: 'Gunpowder', emoji: '💥', category: 'Energy', lore: 'Volatile grains awaiting a single spark.' }],
  ['brick+brick', { name: 'Wall', emoji: '🏰', category: 'Construct', lore: 'Mortar and stone raised into shelter.' }],
  ['energy+wind', { name: 'Storm', emoji: '⛈️', category: 'Nature', lore: 'Thunderclouds gathering force in motion.' }],
  ['lava+wind', { name: 'Glass', emoji: '🔮', category: 'Mineral', lore: 'Cooled silica polished into clarity.' }],
  ['fire+ocean', { name: 'Salt', emoji: '🧂', category: 'Mineral', lore: 'Crystalline residue left by evaporated seas.' }],
  ['mountain+water', { name: 'River', emoji: '🏞️', category: 'Nature', lore: 'Carved stone channels flowing toward the sea.' }],
  ['glass+lightning', { name: 'Prism', emoji: '🌈', category: 'Energy', lore: 'Refracted light split into pure spectrum.' }],
  ['plant+wind', { name: 'Pollen', emoji: '🌼', category: 'Nature', lore: 'Golden seeds drifting to distant meadows.' }],
  ['mud+plant', { name: 'Swamp', emoji: '🐊', category: 'Nature', lore: 'Mossy wetlands teeming with primordial nutrients.' }],
  ['energy+swamp', { name: 'Life', emoji: '🧬', category: 'Nature', lore: 'First self-sustaining spark stirring in warm pools.' }],
  ['earth+life', { name: 'Human', emoji: '🧑', category: 'Life', lore: 'Curious wanderer shaping tools and stories.' }],
  ['fire+smoke', { name: 'Night', emoji: '🌙', category: 'Cosmos', lore: 'Starry hush settling after glowing embers fade.' }],
  ['human+night', { name: 'Vampire', emoji: '🧛', category: 'Myth', lore: 'Velvet-caped nocturnal creature of legend.' }],
  ['earth+steam', { name: 'Geyser', emoji: '⛲', category: 'Nature', lore: 'Pressurized hot spring erupting toward the sky.' }],
  ['mud+wind', { name: 'Clay', emoji: '🏺', category: 'Mineral', lore: 'Smooth earth shaped cleanly on a potter wheel.' }],
  ['clay+fire', { name: 'Pottery', emoji: '🏺', category: 'Construct', lore: 'Kiln-fired vessel glazed for daily use.' }],
  ['plant+plant', { name: 'Forest', emoji: '🌲', category: 'Nature', lore: 'Canopy of ancient trunks sheltering quiet trails.' }],
  ['forest+rain', { name: 'Jungle', emoji: '🌴', category: 'Nature', lore: 'Emerald rainforest alive with mist and canopy.' }],
  ['ocean+wind', { name: 'Wave', emoji: '🌊', category: 'Nature', lore: 'Rolling crest carried across open blue water.' }],
  ['earth+wave', { name: 'Beach', emoji: '🏖️', category: 'Nature', lore: 'Warm shoreline polished by endless surf.' }],
  ['beach+fire', { name: 'Sand', emoji: '⏳', category: 'Mineral', lore: 'Sun-bleached grains sifting softly in the breeze.' }],
  ['fire+sand', { name: 'Glass', emoji: '🔮', category: 'Mineral', lore: 'Crystalline clarity fused from desert grains.' }],
  ['sand+wind', { name: 'Dune', emoji: '🏜️', category: 'Nature', lore: 'Sculpted golden ridge shifting under desert wind.' }],
  ['fire+mountain', { name: 'Volcano', emoji: '🌋', category: 'Nature', lore: 'Towering peak crowned with glowing magma.' }],
  ['volcano+water', { name: 'Island', emoji: '🏝️', category: 'Nature', lore: 'Lush volcanic haven rising from deep waters.' }],
  ['human+island', { name: 'Village', emoji: '🏘️', category: 'Construct', lore: 'Cozy coastal settlement built from timber and stone.' }],
  ['village+village', { name: 'City', emoji: '🏙️', category: 'Construct', lore: 'Bustling skyline humming with lights and streets.' }],
  ['city+night', { name: 'Skyline', emoji: '🌃', category: 'Cosmos', lore: 'Illuminated towers reflecting beneath twilight stars.' }],
  ['life+water', { name: 'Fish', emoji: '🐟', category: 'Nature', lore: 'Silver swimmer gliding effortlessly through currents.' }],
  ['life+wind', { name: 'Bird', emoji: '🐦', category: 'Nature', lore: 'Feathered glider riding high thermals.' }],
  ['bird+fire', { name: 'Phoenix', emoji: '🔥', category: 'Myth', lore: 'Radiant firebird rising anew from golden embers.' }],
  ['night+wind', { name: 'Star', emoji: '⭐', category: 'Cosmos', lore: 'Distant beacon glimmering across dark skies.' }],
  ['star+star', { name: 'Galaxy', emoji: '🌌', category: 'Cosmos', lore: 'Spiral wheel of billions of glowing suns.' }],
  ['energy+galaxy', { name: 'Cosmos', emoji: '🪐', category: 'Cosmos', lore: 'Infinite expanse weaving worlds and nebulae.' }],
  ['rain+star', { name: 'Comet', emoji: '☄️', category: 'Cosmos', lore: 'Icy traveler trailing luminous stardust.' }],
  ['human+star', { name: 'Astronaut', emoji: '🧑‍🚀', category: 'Cosmos', lore: 'Explorer charting orbits beyond the atmosphere.' }],
  ['fire+obsidian', { name: 'Blade', emoji: '🗡️', category: 'Construct', lore: 'Keen volcanic edge honed by heat.' }],
  ['blade+human', { name: 'Knight', emoji: '🛡️', category: 'Myth', lore: 'Armored guardian sworn to honor and quests.' }],

  // Culinary Kitchen Niche
  ['dough+tomato', { name: 'Flatbread', emoji: '🫓', category: 'Culinary', lore: 'Crisp hearth crust brushed with ripe tomato.' }],
  ['cheese+flatbread', { name: 'Pizza', emoji: '🍕', category: 'Culinary', lore: 'Bubbling melted cheese atop wood-fired crust.' }],
  ['dough+fire', { name: 'Bread', emoji: '🍞', category: 'Culinary', lore: 'Golden loaf baked with a crisp, fragrant crust.' }],
  ['fire+tomato', { name: 'Sauce', emoji: '🥫', category: 'Culinary', lore: 'Rich, slow-simmered tomato reduction.' }],
  ['cheese+dough', { name: 'Pastry', emoji: '🥐', category: 'Culinary', lore: 'Flaky, savory layers folded around warm cheese.' }],
  ['cheese+fire', { name: 'Fondue', emoji: '🫕', category: 'Culinary', lore: 'Silky pot of bubbling melted cheese.' }],
  ['cheese+tomato', { name: 'Caprese', emoji: '🥗', category: 'Culinary', lore: 'Fresh garden slices paired with creamy cheese.' }],
  ['cheese+sauce', { name: 'Lasagna', emoji: '🍝', category: 'Culinary', lore: 'Layered baked pasta bubbling with rich tomato sauce.' }],
  ['bread+cheese', { name: 'Toast', emoji: '🥪', category: 'Culinary', lore: 'Crisp toasted bread melted together with warm cheese.' }],
  ['flatbread+sauce', { name: 'Calzone', emoji: '🥟', category: 'Culinary', lore: 'Folded crust stuffed with warm tomato sauce.' }],
  ['cheese+pasta', { name: 'Macaroni', emoji: '🧀', category: 'Culinary', lore: 'Creamy comfort dish bubbling from the oven.' }],
  ['oven+pizza', { name: 'Banquet', emoji: '🍽️', category: 'Culinary', lore: 'Festive table overflowing with artisan courses.' }],
  ['dough+dough', { name: 'Pasta', emoji: '🍝', category: 'Culinary', lore: 'Silky ribbons rolled fresh on the counter.' }],
  ['tomato+tomato', { name: 'Soup', emoji: '🍲', category: 'Culinary', lore: 'Velvety bowl simmered to cozy warmth.' }],
  ['cheese+cheese', { name: 'Platter', emoji: '🧀', category: 'Culinary', lore: 'Tasting board of aged artisan cheeses.' }],
  ['bread+tomato', { name: 'Bruschetta', emoji: '🥖', category: 'Culinary', lore: 'Toasted artisan slices crowned with diced tomato.' }],
  ['bread+fire', { name: 'Crouton', emoji: '🍞', category: 'Culinary', lore: 'Crisp golden cubes toasted for warm soups.' }],
  ['crouton+soup', { name: 'Bisque', emoji: '🥣', category: 'Culinary', lore: 'Creamy heirloom bowl topped with crunchy croutons.' }],
  ['bread+fondue', { name: 'Dip', emoji: '🫕', category: 'Culinary', lore: 'Warm crusty bites swirled through rich melted cheese.' }],
  ['caprese+toast', { name: 'Panini', emoji: '🥪', category: 'Culinary', lore: 'Pressed grilled sandwich bursting with melted freshness.' }],
  ['pasta+sauce', { name: 'Marinara', emoji: '🍝', category: 'Culinary', lore: 'Classic slow-simmered red sauce coating tender noodles.' }],
  ['calzone+cheese', { name: 'Stromboli', emoji: '🥖', category: 'Culinary', lore: 'Rolled golden loaf spiraled with savory cheese.' }],
  ['dough+oven', { name: 'Baguette', emoji: '🥖', category: 'Culinary', lore: 'Long crisp French loaf crackling straight from the hearth.' }],
  ['oven+pastry', { name: 'Croissant', emoji: '🥐', category: 'Culinary', lore: 'Shatteringly flaky crescent folded in warm butter.' }],
  ['bread+oven', { name: 'Bakery', emoji: '🥐', category: 'Construct', lore: 'Warm corner shop perfumed with fresh yeast and crust.' }],
  ['pizza+pizza', { name: 'Buffet', emoji: '🍕', category: 'Culinary', lore: 'Endless slices stacked high for the whole table.' }],
  ['banquet+banquet', { name: 'Feast', emoji: '🍽️', category: 'Culinary', lore: 'Grand celebration table brimming with culinary wonders.' }],
  ['cheese+soup', { name: 'Chowder', emoji: '🍲', category: 'Culinary', lore: 'Hearty velvety pot warmed with sharp aged cheese.' }],
  ['pasta+soup', { name: 'Ramen', emoji: '🍜', category: 'Culinary', lore: 'Steaming broth brimming with springy artisan noodles.' }],
  ['dough+soup', { name: 'Dumpling', emoji: '🥟', category: 'Culinary', lore: 'Tender steamed pockets swimming in savory warmth.' }],
  ['flatbread+fire', { name: 'Pita', emoji: '🫓', category: 'Culinary', lore: 'Blistered pocket bread puffed over open flame.' }],
  ['cheese+pita', { name: 'Quesadilla', emoji: '🌮', category: 'Culinary', lore: 'Crisp folded pocket oozing with golden melted cheese.' }],
  ['lasagna+oven', { name: 'Casserole', emoji: '🥘', category: 'Culinary', lore: 'Bubbling ceramic dish baked to golden perfection.' }],
  ['fire+sauce', { name: 'Salsa', emoji: '🌶️', category: 'Culinary', lore: 'Bright roasted tomato blend with lively hearth warmth.' }],
  ['dough+water', { name: 'Batter', emoji: '🥞', category: 'Culinary', lore: 'Silky whisked mix ready for crisp griddles.' }],
  ['batter+fire', { name: 'Pancake', emoji: '🥞', category: 'Culinary', lore: 'Fluffy golden stack sizzling off the skillet.' }],

  // Startup Simulator Niche
  ['code+coffee', { name: 'App', emoji: '📱', category: 'Product', lore: 'Midnight espresso compiled into a shipping mobile app.' }],
  ['code+idea', { name: 'Prototype', emoji: '🧪', category: 'Product', lore: 'Scrappy working demo built over one intense weekend.' }],
  ['idea+money', { name: 'Startup', emoji: '🚀', category: 'Venture', lore: 'Small team chasing a big market with fresh runway.' }],
  ['coffee+idea', { name: 'Pitch', emoji: '🎤', category: 'Venture', lore: 'Sharp ten-slide story fueled by double espresso.' }],
  ['coffee+money', { name: 'Cafe', emoji: '☕', category: 'Culture', lore: 'Neighborhood hub where founders sketch roadmaps.' }],
  ['code+money', { name: 'SaaS', emoji: '☁️', category: 'Product', lore: 'Recurring cloud software scaling cleanly.' }],
  ['app+money', { name: 'Unicorn', emoji: '🦄', category: 'Milestone', lore: 'Breakout product soaring past a billion-dollar mark.' }],
  ['money+startup', { name: 'IPO', emoji: '📈', category: 'Milestone', lore: 'Opening bell ringing after years of building.' }],
  ['app+idea', { name: 'Platform', emoji: '🌐', category: 'Product', lore: 'Ecosystem of creators building atop shared tools.' }],
  ['code+code', { name: 'Server', emoji: '🖥️', category: 'Infra', lore: 'Reliable backend humming quietly through traffic spikes.' }],
  ['coffee+coffee', { name: 'Sprint', emoji: '⚡', category: 'Culture', lore: 'Focused burst shipping features before Friday.' }],
  ['idea+idea', { name: 'Vision', emoji: '🔭', category: 'Strategy', lore: 'Long-term north star guiding every release.' }],
  ['money+money', { name: 'Fund', emoji: '🏦', category: 'Capital', lore: 'Dedicated capital backing bold new builders.' }],
  ['app+app', { name: 'Suite', emoji: '🧰', category: 'Product', lore: 'Connected family of tools powering whole teams.' }],
  ['code+server', { name: 'Cloud', emoji: '☁️', category: 'Infra', lore: 'Elastic global compute scaling automatically.' }],
  ['app+cloud', { name: 'Mobile', emoji: '📲', category: 'Product', lore: 'Pocket-sized experience synced everywhere.' }],
  ['money+pitch', { name: 'Seed', emoji: '🌱', category: 'Capital', lore: 'First angel round turning a deck into runway.' }],
  ['seed+startup', { name: 'Growth', emoji: '📊', category: 'Venture', lore: 'Hockey-stick curve driven by word of mouth.' }],
  ['growth+money', { name: 'Revenue', emoji: '💰', category: 'Capital', lore: 'Sustainable customer cashflow compounding monthly.' }],
  ['money+revenue', { name: 'Profit', emoji: '💎', category: 'Milestone', lore: 'Healthy margins giving builders total freedom.' }],
  ['ipo+unicorn', { name: 'Giant', emoji: '🏛️', category: 'Milestone', lore: 'Category-defining company shaping an era.' }],
  ['coffee+sprint', { name: 'Hackathon', emoji: '💻', category: 'Culture', lore: 'Forty-eight-hour creative blitz shipping wild ideas.' }],
  ['hackathon+idea', { name: 'Demo', emoji: '🎬', category: 'Product', lore: 'Live stage showcase drawing applause from judges.' }],
  ['code+sprint', { name: 'Release', emoji: '🚢', category: 'Product', lore: 'Tagged build rolling smoothly into production.' }],
  ['fund+idea', { name: 'Incubator', emoji: '🥚', category: 'Venture', lore: 'Founders workshop nurturing early prototypes.' }],
  ['cafe+code', { name: 'Coworking', emoji: '🏢', category: 'Culture', lore: 'Sunny shared loft buzzing with laptops and espresso.' }],
  ['platform+vision', { name: 'Ecosystem', emoji: '🌐', category: 'Strategy', lore: 'Thriving network of builders, plugins, and users.' }],

  // Cross-Pack Bridges & Extra Combos (zero API quota cost)
  ['bakery+money', { name: 'Cafe', emoji: '☕', category: 'Culture', lore: 'Cozy neighborhood spot pairing espresso with pastry.' }],
  ['coffee+pizza', { name: 'Midnight Snack', emoji: '🌙', category: 'Culinary', lore: 'Late-night fuel keeping builders and dreamers going.' }],
  ['coffee+dough', { name: 'Tiramisu', emoji: '🍰', category: 'Culinary', lore: 'Espresso-soaked layers dusted with velvety cocoa.' }],
  ['app+pizza', { name: 'Delivery', emoji: '🛵', category: 'Product', lore: 'Hot wood-fired pie arriving right at your doorstep.' }],
  ['cloud+fire', { name: 'Lightning', emoji: '🌩️', category: 'Energy', lore: 'Crackling spark arcing across stormy skies.' }],
  ['bread+bread', { name: 'Sandwich', emoji: '🥪', category: 'Culinary', lore: 'Stacked artisan slices layered straight from the counter.' }],
  ['cheese+toast', { name: 'Grilled Cheese', emoji: '🧀', category: 'Culinary', lore: 'Golden crisp toast oozing with melted sharpness.' }],
  ['bread+sauce', { name: 'Garlic Bread', emoji: '🥖', category: 'Culinary', lore: 'Warm crusty slices brushed with savory herb sauce.' }],
  ['cheese+pastry', { name: 'Khachapuri', emoji: '🧀', category: 'Culinary', lore: 'Hearth-baked cheese boat bubbling out of the oven.' }],
  ['pasta+tomato', { name: 'Spaghetti', emoji: '🍝', category: 'Culinary', lore: 'Classic long ribbons tossed in bright garden tomato.' }],
  ['pizza+tomato', { name: 'Margherita', emoji: '🍕', category: 'Culinary', lore: 'Traditional wood-fired pie crowned with ripe tomato.' }],
  ['oven+tomato', { name: 'Roast', emoji: '🍅', category: 'Culinary', lore: 'Caramelized garden fruit blistered by stone heat.' }],
  ['cheese+oven', { name: 'Raclette', emoji: '🧀', category: 'Culinary', lore: 'Golden melted wheel scraped warm over crisp plates.' }],
  ['pastry+tomato', { name: 'Tart', emoji: '🥧', category: 'Culinary', lore: 'Savory flaky crust cradling roasted heirloom slices.' }],
  ['sauce+soup', { name: 'Goulash', emoji: '🍲', category: 'Culinary', lore: 'Hearty slow-simmered bowl brimming with rich spices.' }],
  ['bakery+coffee', { name: 'Bistro', emoji: '🥐', category: 'Culinary', lore: 'Morning corner table serving espresso beside warm croissants.' }],
  ['code+unicorn', { name: 'AI', emoji: '✨', category: 'Tech', lore: 'Adaptive software turning bold breakthroughs into magic.' }],
  ['app+startup', { name: 'Launch', emoji: '🚀', category: 'Milestone', lore: 'Countdown hitting zero as new users pour in.' }],
  ['cafe+idea', { name: 'Brainstorm', emoji: '💡', category: 'Culture', lore: 'Napkin sketches and espresso sparking tomorrow’s roadmap.' }],
  ['money+server', { name: 'Data Center', emoji: '🏢', category: 'Infra', lore: 'Racks of humming compute powering global scale.' }],
  ['prototype+sprint', { name: 'MVP', emoji: '🛠️', category: 'Product', lore: 'Lean first version shipped fast to test real demand.' }],
  ['growth+platform', { name: 'Network', emoji: '🌐', category: 'Strategy', lore: 'Self-reinforcing flywheel connecting creators and users.' }],
  ['fire+ice', { name: 'Water', emoji: '💧', category: 'Element', lore: 'Chilled crystal melting smoothly back into cool flow.' }],
  ['ocean+star', { name: 'Tide', emoji: '🌊', category: 'Cosmos', lore: 'Celestial rhythm pulling vast waters across the globe.' }],
  ['forest+wind', { name: 'Breeze', emoji: '🍃', category: 'Nature', lore: 'Cool leafy whisper drifting beneath tall pines.' }],
  ['human+plant', { name: 'Garden', emoji: '🌻', category: 'Nature', lore: 'Carefully tended rows blooming outside the studio.' }],
  ['knight+volcano', { name: 'Dragon', emoji: '🐉', category: 'Myth', lore: 'Winged guardian coiled atop glowing magma peaks.' }],
  ['astronaut+planet', { name: 'Colony', emoji: '🛸', category: 'Cosmos', lore: 'Distant outpost glowing under alien twin moons.' }],
  ['forest+night', { name: 'Owl', emoji: '🦉', category: 'Nature', lore: 'Silent feathered watcher perched under silver branches.' }],
  ['mountain+wind', { name: 'Avalanche', emoji: '🏔️', category: 'Nature', lore: 'Roaring cascade of snow racing down steep granite.' }],
]);

const PACK_SEED_OVERRIDES: Partial<Record<string, Map<string, CachedRecipe>>> = {
  culinary: new Map<string, CachedRecipe>([
    [
      'fire+fire',
      {
        name: 'Oven',
        emoji: '🔥',
        category: 'Kitchen',
        lore: 'Stone hearth radiating steady culinary heat.',
      },
    ],
  ]),
};

const recipeCache = new Map<string, CachedRecipe>();
const recipeStore = createRecipeStore();
let cacheHydrationPromise: Promise<void> | null = null;

export function ensureCacheHydrated(): Promise<void> {
  if (!cacheHydrationPromise) {
    cacheHydrationPromise = recipeStore
      .loadAll()
      .then((persisted) => {
        for (const [key, val] of Object.entries(persisted)) {
          if (!val) continue;
          const sanitized = sanitizeCraftOutcome(val);
          if (!sanitized.usedFallback) {
            recipeCache.set(key, {
              name: sanitized.name,
              emoji: sanitized.emoji,
              category: sanitized.category,
              lore: sanitized.lore,
            });
          }
        }
      })
      .catch(() => {
        // Non-fatal hydration fallback
      });
  }
  return cacheHydrationPromise;
}

function normalizePairKey(a: string, b: string): string {
  const cleanA = a.trim().toLowerCase();
  const cleanB = b.trim().toLowerCase();
  return cleanA <= cleanB ? `${cleanA}+${cleanB}` : `${cleanB}+${cleanA}`;
}

export function hasConfiguredGeminiApiKey(): boolean {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  return Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY');
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function formatOutcomeBody(
  outcome: CraftOutcome,
  strictWordOnly: boolean
): Record<string, unknown> {
  if (strictWordOnly) {
    return {
      word: outcome.word,
      emoji: outcome.emoji,
    };
  }
  return { ...outcome };
}

function makeFallbackOutcome(): CraftOutcome {
  return {
    word: SAFE_DEFAULT_WORD_JSON.word,
    name: DEFAULT_FALLBACK_OUTCOME.name,
    emoji: SAFE_DEFAULT_WORD_JSON.emoji,
    category: DEFAULT_FALLBACK_OUTCOME.category,
    lore: DEFAULT_FALLBACK_OUTCOME.lore,
    source: 'fallback',
    isNewDiscovery: false,
  };
}

async function resolveWithGeminiModels(
  first: string,
  second: string,
  pairKey: string
): Promise<CombineResolution> {
  const ai = getGeminiClient();
  if (!ai) {
    console.warn('[Gemini Craft] GEMINI_API_KEY not configured on server.');
    return {
      kind: 'missing_api_key',
      message:
        'Server Gemini API key is not configured. Add GEMINI_API_KEY in your deployment Environment Variables and redeploy.',
    };
  }

  const availableModels = quotaTracker.getAvailableModels(GEMINI_MODEL_CHAIN);
  if (availableModels.length === 0) {
    console.warn('[Gemini Craft] All free-tier models are currently in quota cooldown.');
    return {
      kind: 'quota_exhausted',
      message:
        'Daily free-tier Gemini API quota reached. Try seeded or discovered recipes, or attach a billing-enabled GEMINI_API_KEY.',
    };
  }

  const prompt = buildZeroPiiCraftPrompt(first, second);
  const firstLower = first.trim().toLowerCase();
  const secondLower = second.trim().toLowerCase();
  let lastQuotaMessage: string | null = null;
  let lastUnexpectedError: unknown = null;

  for (const modelUsed of availableModels) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), AI_TIMEOUT_MS);

    try {
      const response = await ai.models.generateContent({
        model: modelUsed,
        contents: prompt,
        config: buildGeminiCraftConfig(modelUsed, controller.signal),
      });

      const report = inspectAndLogGeminiResponse(modelUsed, {
        text: response?.text ?? '',
        promptFeedback: response?.promptFeedback,
        candidates: response?.candidates,
      });

      const normalizedOutput = report.sanitized.name.trim().toLowerCase();
      const isEcho = normalizedOutput === firstLower || normalizedOutput === secondLower;

      if (report.wouldTriggerDustFallback || report.sanitized.usedFallback || isEcho) {
        console.warn('[Gemini Craft] Model returned unusable/echo payload; trying next fallback model if available.', {
          modelUsed,
          dustReason: isEcho ? 'ECHO_INPUT' : report.dustReason,
        });
        continue;
      }

      const compliant = report.sanitized;
      const outcome: CraftOutcome = {
        name: compliant.name,
        word: compliant.name,
        emoji: compliant.emoji,
        category: compliant.category,
        lore: compliant.lore,
        source: 'gemini',
        isNewDiscovery: true,
      };

      // ONLY cache real discoveries — NEVER cache fallback "Dust"
      if (outcome.source !== 'fallback' && outcome.name !== 'Dust') {
        const cachedEntry: CachedRecipe = {
          name: outcome.name,
          emoji: outcome.emoji,
          category: outcome.category,
          lore: outcome.lore,
        };
        recipeCache.set(pairKey, cachedEntry);
        await recipeStore.set(pairKey, {
          ...cachedEntry,
          word: outcome.name,
          source: 'gemini',
        });
      }

      console.info('[Gemini Craft] Verified discovery:', {
        modelUsed,
        extractionStrategy: report.extractionStrategy,
        name: outcome.name,
        emoji: outcome.emoji,
        category: outcome.category,
        source: 'gemini',
      });

      return {
        kind: 'outcome',
        outcome,
      };
    } catch (err) {
      if (isQuotaOrRateLimitError(err)) {
        const retryDelayMs = parseRetryDelayMs(err);
        quotaTracker.markRateLimited(modelUsed, retryDelayMs);
        lastQuotaMessage =
          'Daily free-tier Gemini API quota reached. Try seeded or discovered recipes, or attach a billing-enabled GEMINI_API_KEY.';
        console.warn('[Gemini Craft] Free-tier quota reached; switching model if available.', {
          modelUsed,
          cooldownMinutes: Math.round(retryDelayMs / 60000),
        });
        continue;
      }

      if (isModelNotFoundError(err)) {
        quotaTracker.markUnavailable(modelUsed);
        console.warn('[Gemini Craft] Model unavailable (404); switching to next fallback model.', {
          modelUsed,
        });
        continue;
      }

      if (controller.signal.aborted || (err instanceof Error && err.name === 'AbortError')) {
        lastUnexpectedError = err;
        console.warn('[Gemini Craft] Model request timed out; switching to next fallback model.', {
          modelUsed,
        });
        continue;
      }

      lastUnexpectedError = err;
      console.warn('[Gemini Craft] Model error; trying next fallback model if available.', {
        modelUsed,
        message: extractErrorMessage(err),
      });
      continue;
    } finally {
      clearTimeout(timeoutId);
    }
  }

  if (lastQuotaMessage && !lastUnexpectedError) {
    return {
      kind: 'quota_exhausted',
      message: lastQuotaMessage,
    };
  }

  if (lastUnexpectedError) {
    const reason = extractErrorMessage(lastUnexpectedError);
    console.error('CRAFTING API ERROR:', { message: reason });
  }
  return { kind: 'outcome', outcome: makeFallbackOutcome() };
}

export async function processCombinePayload(
  rawBody: unknown,
  strictWordOnly = false
): Promise<ApiRouteResult> {
  await ensureCacheHydrated();

  // Zero PII: strip all user metadata, IP addresses, headers, and device IDs; read only the two input words
  const extracted = stripMetadataAndExtractWords(rawBody);
  if (!extracted) {
    return {
      status: 400,
      body: { error: 'Both elements must be non-empty strings.' },
    };
  }
  const { first, second } = extracted;

  // Block unsafe or brand input terms immediately before cache or AI calls
  if (containsBlockedContent(first) || containsBlockedContent(second)) {
    return {
      status: 200,
      body: formatOutcomeBody(makeFallbackOutcome(), strictWordOnly),
    };
  }

  const pairKey = normalizePairKey(first, second);
  const rawPackId =
    rawBody && typeof rawBody === 'object' && typeof (rawBody as Record<string, unknown>).packId === 'string'
      ? ((rawBody as Record<string, unknown>).packId as string)
      : '';
  const packId =
    rawPackId === 'culinary' || rawPackId === 'startup' || rawPackId === 'classic'
      ? rawPackId
      : '';

  // 1. Authoritative seed recipe lookup (pack-aware overrides first, zero API cost)
  const seeded = (packId ? PACK_SEED_OVERRIDES[packId]?.get(pairKey) : undefined) ?? SEED_RECIPES.get(pairKey);
  if (seeded) {
    return {
      status: 200,
      body: formatOutcomeBody(
        {
          ...seeded,
          word: seeded.name,
          source: 'seed',
          isNewDiscovery: false,
        },
        strictWordOnly
      ),
    };
  }

  // 2. Check Server Cache (Ignore any previously poisoned "Dust" entries)
  const memCached = recipeCache.get(pairKey);
  const cached: StoredRecipeRecord | null =
    memCached && memCached.name !== 'Dust'
      ? { ...memCached, source: 'cache' }
      : await recipeStore.get(pairKey);
  if (cached && cached.name !== 'Dust' && cached.source !== 'fallback') {
    recipeCache.set(pairKey, {
      name: cached.name,
      emoji: cached.emoji,
      category: cached.category,
      lore: cached.lore,
    });
    return {
      status: 200,
      body: formatOutcomeBody(
        {
          name: cached.name,
          emoji: cached.emoji,
          category: cached.category,
          lore: cached.lore,
          word: cached.name,
          source: 'cache',
          isNewDiscovery: false,
        },
        strictWordOnly
      ),
    };
  }

  // 3. Deduplicate concurrent identical requests so double-clicks never spend double API quota
  let pending = inFlightCombines.get(pairKey);
  if (!pending) {
    pending = resolveWithGeminiModels(first, second, pairKey).finally(() => {
      inFlightCombines.delete(pairKey);
    });
    inFlightCombines.set(pairKey, pending);
  }

  const resolution = await pending;
  if (resolution.kind === 'missing_api_key') {
    return {
      status: 503,
      body: {
        error: resolution.message,
        code: 'MISSING_API_KEY',
      },
    };
  }
  if (resolution.kind === 'quota_exhausted') {
    return {
      status: 429,
      body: {
        error: resolution.message,
        code: 'QUOTA_EXHAUSTED',
      },
    };
  }

  return {
    status: 200,
    body: formatOutcomeBody(resolution.outcome, strictWordOnly),
  };
}

async function resolveWordChainTurn(
  playerWord: string,
  requiredLetter: string,
  usedWords: string[]
): Promise<{
  accepted: boolean;
  reason?: string;
  isValidPlayerWord: boolean;
  rejectReason?: string;
  word?: string;
  aiWord?: string;
  emoji?: string;
  reply?: string;
  nextLetter?: string;
  source: 'gemini' | 'fallback';
  exhausted: boolean;
}> {
  const ai = getGeminiClient();
  const availableModels = ai ? quotaTracker.getAvailableModels(GEMINI_MODEL_CHAIN) : [];
  const recentUsed = usedWords.slice(-40).join(', ');
  const prompt = `Player submitted word: "${playerWord}". Required starting letter for your reply word: "${requiredLetter}". Already used words (do not repeat): ${recentUsed || 'None'}. Validate the player's word and return JSON.`;

  for (const modelUsed of availableModels) {
    if (!ai) break;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), AI_TIMEOUT_MS);

    try {
      const response = await ai.models.generateContent({
        model: modelUsed,
        contents: prompt,
        config: buildGeminiWordChainConfig(modelUsed, controller.signal),
      });

      const parsed = parseWordChainJson(response?.text ?? '');
      if (!parsed) {
        continue;
      }

      if (parsed.isValidPlayerWord === false) {
        const rejectReason =
          typeof parsed.rejectReason === 'string' && parsed.rejectReason.trim()
            ? parsed.rejectReason.trim().slice(0, 140)
            : `"${playerWord}" does not look like a standard English word. Try another!`;
        return {
          accepted: false,
          reason: rejectReason,
          isValidPlayerWord: false,
          rejectReason,
          source: 'gemini',
          exhausted: false,
        };
      }

      const candidateName = typeof parsed.aiWord === 'string' ? parsed.aiWord.trim() : '';
      const check = validatePlayerWord(candidateName, requiredLetter, usedWords);

      if (check.valid && !containsBlockedContent(check.normalizedWord)) {
        const safeEmoji = sanitizeUnicodeEmoji(
          typeof parsed.emoji === 'string' ? parsed.emoji : ''
        );
        const safeReply =
          typeof parsed.reply === 'string' &&
          parsed.reply.trim() &&
          !containsBlockedContent(parsed.reply)
            ? parsed.reply.trim().slice(0, 120)
            : undefined;

        return {
          accepted: true,
          isValidPlayerWord: true,
          word: check.normalizedWord,
          aiWord: check.normalizedWord,
          emoji: safeEmoji,
          ...(safeReply ? { reply: safeReply } : {}),
          nextLetter: getRequiredNextLetter(check.normalizedWord),
          source: 'gemini',
          exhausted: false,
        };
      }
    } catch (err) {
      if (isQuotaOrRateLimitError(err)) {
        quotaTracker.markRateLimited(modelUsed, parseRetryDelayMs(err));
        continue;
      }
      if (isModelNotFoundError(err)) {
        quotaTracker.markUnavailable(modelUsed);
        continue;
      }
      if (controller.signal.aborted || (err instanceof Error && err.name === 'AbortError')) {
        continue;
      }
      continue;
    } finally {
      clearTimeout(timeoutId);
    }
  }

  const fallback = pickFallbackWord(requiredLetter, usedWords);
  return {
    accepted: true,
    isValidPlayerWord: true,
    word: fallback.word,
    aiWord: fallback.word,
    emoji: fallback.emoji,
    reply: `Linking off "${requiredLetter}" with ${fallback.word}!`,
    nextLetter: getRequiredNextLetter(fallback.word),
    source: 'fallback',
    exhausted: fallback.exhausted,
  };
}

export async function processWordChainPayload(rawBody: unknown): Promise<ApiRouteResult> {
  const body = (rawBody && typeof rawBody === 'object' ? rawBody : {}) as Record<string, unknown>;

  const rawRequired =
    typeof body.requiredLetter === 'string' ? body.requiredLetter.trim().toUpperCase() : '';
  if (!/^[A-Z]$/.test(rawRequired)) {
    return {
      status: 200,
      body: {
        accepted: false,
        isValidPlayerWord: false,
        reason: 'Missing or invalid starting letter. Please restart the chain.',
        rejectReason: 'Missing or invalid starting letter. Please restart the chain.',
      },
    };
  }

  const rawPlayerWord = typeof body.playerWord === 'string' ? body.playerWord.trim() : '';
  const rawUsed = Array.isArray(body.usedWords)
    ? body.usedWords
        .filter((w: unknown): w is string => typeof w === 'string' && w.trim().length > 0)
        .slice(-120)
    : [];

  const validation = validatePlayerWord(rawPlayerWord, rawRequired, rawUsed);
  if (!validation.valid) {
    return {
      status: 200,
      body: {
        accepted: false,
        isValidPlayerWord: false,
        reason: validation.error,
        rejectReason: validation.error,
      },
    };
  }

  if (containsBlockedContent(validation.normalizedWord)) {
    const reason = 'Please keep words family-friendly and generic.';
    return {
      status: 200,
      body: {
        accepted: false,
        isValidPlayerWord: false,
        reason,
        rejectReason: reason,
        source: 'fallback',
        exhausted: false,
      },
    };
  }

  const aiRequiredLetter = getRequiredNextLetter(validation.normalizedWord);
  const usedWithPlayer = Array.from(new Set([...rawUsed, validation.normalizedWord]));
  const reply = await resolveWordChainTurn(
    validation.normalizedWord,
    aiRequiredLetter,
    usedWithPlayer
  );
  return {
    status: 200,
    body: reply as Record<string, unknown>,
  };
}

export async function processReportPayload(rawBody: unknown): Promise<ApiRouteResult> {
  await ensureCacheHydrated();

  const body = (rawBody && typeof rawBody === 'object' ? rawBody : {}) as Record<string, unknown>;
  const elementName = sanitizeInputWord(body.elementName);
  if (!elementName) {
    return {
      status: 400,
      body: { error: 'Element name is required.' },
    };
  }

  const normalizedTarget = elementName.toLowerCase();
  const quarantinedKeys: string[] = [];
  for (const [key, entry] of recipeCache.entries()) {
    if (entry.name.trim().toLowerCase() === normalizedTarget) {
      recipeCache.delete(key);
      quarantinedKeys.push(key);
    }
  }
  const quarantined = quarantinedKeys.length > 0;
  if (quarantined) {
    await recipeStore.deleteKeys(quarantinedKeys);
  }

  return {
    status: 200,
    body: { ok: true, hidden: true, quarantined },
  };
}

export async function getHealthPayload(): Promise<ApiRouteResult> {
  await ensureCacheHydrated();
  return {
    status: 200,
    body: {
      ok: true,
      hasApiKey: hasConfiguredGeminiApiKey(),
      model: GEMINI_CRAFT_MODEL,
      fallbackModels: GEMINI_FALLBACK_MODELS,
      activeModels: quotaTracker.getAvailableModels(GEMINI_MODEL_CHAIN),
      cacheBackend: recipeStore.backend,
      seedRecipes: SEED_RECIPES.size,
      cachedRecipes: recipeCache.size,
    },
  };
}

export interface VercelLikeRequest {
  method?: string;
  body?: unknown;
  [Symbol.asyncIterator]?: () => AsyncIterator<Buffer | string>;
}

export interface VercelLikeResponse {
  status?: (code: number) => VercelLikeResponse;
  json?: (payload: unknown) => unknown;
  setHeader?: (name: string, value: string | number | readonly string[]) => unknown;
  end?: (chunk?: string) => unknown;
  statusCode?: number;
  headersSent?: boolean;
}

function sendJson(res: VercelLikeResponse, status: number, payload: Record<string, unknown>): void {
  if (res.headersSent) return;
  if (typeof res.status === 'function' && typeof res.json === 'function') {
    const target = res.status(status);
    if (typeof target?.json === 'function') {
      target.json(payload);
      return;
    }
    res.json(payload);
    return;
  }
  res.statusCode = status;
  res.setHeader?.('Content-Type', 'application/json; charset=utf-8');
  res.end?.(JSON.stringify(payload));
}

class BodyParseError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function readJsonBody(req: VercelLikeRequest): Promise<unknown> {
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'string') {
      if (Buffer.byteLength(req.body, 'utf8') > MAX_JSON_BODY_BYTES) {
        throw new BodyParseError(413, 'Request payload too large.');
      }
      if (!req.body.trim()) return {};
      try {
        return JSON.parse(req.body);
      } catch {
        throw new BodyParseError(400, 'Invalid JSON payload.');
      }
    }
    if (Buffer.isBuffer(req.body)) {
      if (req.body.byteLength > MAX_JSON_BODY_BYTES) {
        throw new BodyParseError(413, 'Request payload too large.');
      }
      const str = req.body.toString('utf8');
      if (!str.trim()) return {};
      try {
        return JSON.parse(str);
      } catch {
        throw new BodyParseError(400, 'Invalid JSON payload.');
      }
    }
    return req.body;
  }

  if (typeof req[Symbol.asyncIterator] !== 'function') {
    return {};
  }

  const chunks: Buffer[] = [];
  let totalBytes = 0;
  for await (const chunk of req as AsyncIterable<Buffer | string>) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, 'utf8');
    totalBytes += buf.byteLength;
    if (totalBytes > MAX_JSON_BODY_BYTES) {
      throw new BodyParseError(413, 'Request payload too large.');
    }
    chunks.push(buf);
  }

  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    throw new BodyParseError(400, 'Invalid JSON payload.');
  }
}

export async function handleVercelJsonRoute(
  req: VercelLikeRequest,
  res: VercelLikeResponse,
  options: {
    allowedMethod: 'GET' | 'POST';
    handler: (body: unknown) => Promise<ApiRouteResult>;
  }
): Promise<void> {
  const method = (req.method ?? 'GET').toUpperCase();
  if (method !== options.allowedMethod) {
    res.setHeader?.('Allow', options.allowedMethod);
    sendJson(res, 405, { error: `Method ${method} not allowed.` });
    return;
  }

  try {
    const body = options.allowedMethod === 'POST' ? await readJsonBody(req) : undefined;
    const result = await options.handler(body);
    sendJson(res, result.status, result.body);
  } catch (err) {
    if (err instanceof BodyParseError) {
      sendJson(res, err.status, { error: err.message });
      return;
    }
    console.error('[API Route Error]', extractErrorMessage(err));
    sendJson(res, 500, { error: 'Internal server error.' });
  }
}
