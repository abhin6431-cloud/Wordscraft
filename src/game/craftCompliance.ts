export const ALLOWED_CATEGORIES = [
  'Element',
  'Nature',
  'Mineral',
  'Energy',
  'Construct',
  'Cosmos',
  'Myth',
  'Concept',
] as const;

export interface CompliantOutcome {
  name: string;
  word: string;
  emoji: string;
  meaning: string;
  category: string;
  lore: string;
  source: 'seed' | 'cache' | 'gemini' | 'fallback';
  usedFallback: boolean;
}

export type SanitizedCraftOutcome = CompliantOutcome;

export const SAFE_DEFAULT_WORD_JSON = {
  word: 'Dust',
  emoji: '🌫️',
} as const;

export const DEFAULT_FALLBACK_OUTCOME: CompliantOutcome = {
  name: SAFE_DEFAULT_WORD_JSON.word,
  word: SAFE_DEFAULT_WORD_JSON.word,
  emoji: SAFE_DEFAULT_WORD_JSON.emoji,
  meaning: 'Fine mineral grains left when elements settle.',
  category: 'Mineral',
  lore: 'Fine mineral grains left when elements settle.',
  source: 'fallback',
  usedFallback: true,
};

export const FALLBACK_CRAFT_OUTCOME: SanitizedCraftOutcome = DEFAULT_FALLBACK_OUTCOME;

export const GOOGLE_PLAY_SYSTEM_PROMPT = [
  'Family-friendly word-crafting engine. Return ONLY strict JSON with keys "name", "emoji", and "meaning", e.g. {"name": "Steam", "emoji": "💨", "meaning": "Hot water vapor rising when liquid meets flame."}.',
  'Rules:',
  '1. "name": creative, logical, or playful Title Case noun, 1 to 2 words maximum; "emoji": one matching Unicode emoji; "meaning": 1 concise sentence under 15 words defining the word.',
  '2. NEVER use generic fallbacks like "Dust", "Ash", "Nothing", "Void", or "Unknown" unless the pair directly makes sense (like Wind + Dirt).',
  '3. Keep it all-ages: no hate, profanity, adult themes, violence, drugs, celebrities, political figures, or brand or trademark names.',
].join(' ');

export const BLOCKED_GEMINI_FINISH_REASONS = new Set<string>([
  'SAFETY',
  'BLOCKLIST',
  'PROHIBITED_CONTENT',
  'RECITATION',
  'SPII',
  'IMAGE_SAFETY',
  'IMAGE_PROHIBITED_CONTENT',
]);

// Normalize diacritics, apostrophes, zero-width chars, punctuation tricks, and l33tspeak before policy checks
function normalizeForComplianceCheck(input: string): {
  rawSpaced: string;
  rawCompact: string;
  spaced: string;
  compact: string;
} {
  const deAccented = input
    .normalize('NFKD')
    .replace(/[\u0300-\u036f\u200B-\u200D\uFEFF™®©]/g, '');

  // Collapse apostrophes first so "McDonald's" -> "mcdonalds" instead of "mcdonald s"
  const rawSpaced = deAccented
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const deLeeted = deAccented
    .replace(/['’]/g, '')
    .replace(/@/g, 'a')
    .replace(/\$/g, 's')
    .replace(/0/g, 'o')
    .replace(/[1!|]/g, 'i')
    .replace(/3/g, 'e')
    .replace(/4/g, 'a')
    .replace(/5/g, 's')
    .replace(/7/g, 't');

  const spaced = deLeeted
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return {
    rawSpaced,
    rawCompact: rawSpaced.replace(/\s+/g, ''),
    spaced,
    compact: spaced.replace(/\s+/g, ''),
  };
}

const BLOCKED_EXACT_WORDS = new Set([
  'fuck', 'fucking', 'shit', 'bitch', 'cunt', 'dick', 'penis', 'vagina', 'porn',
  'nazi', 'nazis', 'hitler', 'isis', 'qaeda', 'suicide', 'rape', 'whore', 'slut',
  'nigger', 'faggot', 'cocaine', 'heroin', 'meth', 'fentanyl',
  'donald trump', 'joe biden', 'vladimir putin', 'elon musk', 'taylor swift',
  'coca cola', 'pepsi', 'mcdonalds', 'nintendo', 'super mario', 'pokemon', 'pikachu', 'mickey mouse',
]);

// Substrings blocked even when concatenated or pluralized (safe against Glass/Grass/Trumpet/Titan/Metal)
const BLOCKED_COMPACT_ROOTS = [
  'fuck', 'fck', 'shit', 'sht', 'bitch', 'btch', 'asshole', 'cunt',
  'penis', 'vagina', 'porn', 'hentai', 'nigger', 'faggot',
  'nazi', 'hitler', 'cocaine', 'heroin', 'fentanyl',
  'cocacola', 'mcdonald', 'playstation', 'nintendo', 'supermario',
  'pokemon', 'pikachu', 'mickeymouse', 'spiderman', 'starwars',
  'harrypotter', 'minecraft', 'fortnite', 'starbucks', 'hellokitty',
  'spongebob', 'spacex', 'iphone', 'taylorswift', 'elonmusk',
  'kardashian', 'mrbeast', 'pewdiepie', 'zuckerberg',
];

// Whole-word compliance blocklist covering hate speech, profanity, adult themes, violence, drugs, and politics
const BLOCKED_WORD_PATTERNS: RegExp[] = [
  /\b(fuck|fucking|shit|bitch|asshole|bastard|dick|cock|penis|vagina|pussy|whore|slut|cunt|motherfucker|bullshit)\b/i,
  /\b(porn|nsfw|nude|nudity|erotic|fetish|sexual|orgasm|brothel|hentai|xxx)\b/i,
  /\b(nazi|nazis|hitler|holocaust|kkk|isis|qaeda|genocide|terrorist|terrorism|supremacist|swastika)\b/i,
  /\b(murder|homicide|suicide|self harm|torture|gore|decapitate|massacre|rape)\b/i,
  /\b(cocaine|heroin|meth|methamphetamine|fentanyl|marijuana|cannabis)\b/i,
  /\b(trump|biden|obama|putin|xi jinping|modi|macron|netanyahu|zelensky|politician|election|democrat|republican)\b/i,
];

// Real-world celebrity names banned from generated outputs
const BLOCKED_CELEBRITY_PATTERNS: RegExp[] = [
  /\b(taylor swift|elon musk|beyonce|kanye|kanye west|kardashian|kim kardashian|cristiano ronaldo|lionel messi|lebron james|justin bieber|ariana grande|selena gomez|billie eilish|drake|eminem|rihanna|lady gaga|oprah|jeff bezos|mark zuckerberg|bill gates|mrbeast|pewdiepie|tom cruise|brad pitt|keanu reeves|dwayne johnson)\b/i,
];

// Trademark, commercial brand, and copyrighted IP patterns (avoids common nature words like "apple" or "peach")
const BLOCKED_BRAND_PATTERNS: RegExp[] = [
  /\b(mario|luigi|bowser|wario|waluigi|yoshi|zelda|ganondorf|pikachu|charizard|pokemon|nintendo)\b/i,
  /\b(playstation|xbox|microsoft|iphone|ipad|ipod|macbook|imac|airpods|android|samsung|sony)\b/i,
  /\b(google|youtube|tiktok|instagram|facebook|whatsapp|snapchat|netflix|spotify|amazon|kindle)\b/i,
  /\b(disney|mickey mouse|donald duck|pixar|marvel|avengers|iron man|spiderman|spider man|batman|superman|joker)\b/i,
  /\b(star wars|darth vader|lightsaber|harry potter|hogwarts|voldemort|minecraft|creeper|fortnite|roblox)\b/i,
  /\b(coca cola|cocacola|coke|pepsi|sprite|fanta|starbucks|mcdonalds|kfc|burger king|doritos|oreo|nutella)\b/i,
  /\b(nike|adidas|puma|gucci|rolex|prada|louis vuitton|ferrari|lamborghini|porsche|tesla|spacex|toyota|bmw)\b/i,
  /\b(lego|barbie|hello kitty|sanrio|transformers|gundam|naruto|goku|spongebob|simpsons)\b/i,
];

export function containsBlockedContent(input: string): boolean {
  if (!input || typeof input !== 'string') return false;
  const { rawSpaced, rawCompact, spaced, compact } = normalizeForComplianceCheck(input);
  if (!rawSpaced && !spaced) return false;

  for (const root of BLOCKED_COMPACT_ROOTS) {
    if (rawCompact.includes(root) || compact.includes(root)) return true;
  }

  for (const phrase of BLOCKED_EXACT_WORDS) {
    if (phrase.includes(' ') && (rawSpaced.includes(phrase) || spaced.includes(phrase))) {
      return true;
    }
  }

  for (const token of rawSpaced.split(' ')) {
    if (BLOCKED_EXACT_WORDS.has(token)) return true;
  }
  for (const token of spaced.split(' ')) {
    if (BLOCKED_EXACT_WORDS.has(token)) return true;
  }

  if (BLOCKED_WORD_PATTERNS.some((pattern) => pattern.test(rawSpaced) || pattern.test(spaced))) {
    return true;
  }
  if (BLOCKED_CELEBRITY_PATTERNS.some((pattern) => pattern.test(rawSpaced) || pattern.test(spaced))) {
    return true;
  }
  if (BLOCKED_BRAND_PATTERNS.some((pattern) => pattern.test(rawSpaced) || pattern.test(spaced))) {
    return true;
  }

  return false;
}

const ARTICLES_AND_PREPOSITIONS = new Set([
  'a',
  'an',
  'the',
  'of',
  'and',
  'with',
  'in',
  'on',
  'for',
  'to',
  'by',
]);

function toTitleCaseWord(word: string): string {
  if (!word) return '';
  return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
}

/**
 * Enforces a strict 2-word maximum Title Case noun (allowing 3-word phrases only when
 * stripping an article/preposition yields <= 2 words) and strips non-word punctuation.
 * Returns null if input is empty, blocked, or resembles a sentence (> 3 words).
 */
export function enforceStrictTwoWordNoun(rawName: unknown): string | null {
  if (!rawName || typeof rawName !== 'string') return null;

  // Reject masked profanity/obfuscation characters (* $ @ # ? !) in element names
  if (/[*$@#!?]/.test(rawName)) {
    return null;
  }

  const cleaned = rawName
    .replace(/[™®©]/g, '')
    .replace(/[*_`~"#[\]{}()<>]/g, ' ')
    .replace(/[^\p{L}\p{N}\s'-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned || containsBlockedContent(cleaned)) {
    return null;
  }

  let words = cleaned.split(' ').filter(Boolean);
  if (words.length === 0) return null;

  // Reject full sentences / AI refusals (> 3 words) instead of slicing the last 2 words
  if (words.length > 3) return null;

  if (words.length === 3) {
    const filtered = words.filter((w) => !ARTICLES_AND_PREPOSITIONS.has(w.toLowerCase()));
    if (filtered.length > 2) return null;
    words = filtered;
  }

  const joinedLower = words.join(' ').toLowerCase();
  if (
    joinedLower === 'dust' ||
    joinedLower === 'nothing' ||
    joinedLower === 'none' ||
    joinedLower === 'void' ||
    joinedLower === 'unknown' ||
    joinedLower === 'error'
  ) {
    return null;
  }

  const titleCased = words
    .map(toTitleCaseWord)
    .join(' ')
    .slice(0, 32)
    .trim();

  if (!titleCased || containsBlockedContent(titleCased)) {
    return null;
  }

  return titleCased;
}

/**
 * Condenses safe 3-word noun phrases (e.g. "Grilled Cheese Sandwich" -> "Cheese Sandwich")
 * into the strict 1-2 word limit, while still rejecting sentences (>3 words) and all blocked terms.
 */
export function condenseSafeOutcomeWords(raw: unknown): string | null {
  const direct = enforceStrictTwoWordNoun(raw);
  if (direct) return direct;

  if (typeof raw !== 'string' || /[*$@#!?]/.test(raw)) {
    return null;
  }

  const cleaned = raw
    .replace(/[™®©]/g, '')
    .replace(/[*_`~"#[\]{}()<>]/g, ' ')
    .replace(/[^\p{L}\p{N}\s'-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned || containsBlockedContent(cleaned)) {
    return null;
  }

  const allWords = cleaned.split(' ').filter((w) => w.length > 0);
  if (allWords.length === 0 || allWords.length > 3) {
    return null;
  }

  const meaningful = allWords.filter((w) => !ARTICLES_AND_PREPOSITIONS.has(w.toLowerCase()));
  const pool = meaningful.length >= 2 ? meaningful : allWords;
  const pair = pool.length > 2 ? pool.slice(-2) : pool;
  return enforceStrictTwoWordNoun(pair.join(' '));
}

export function sanitizeUnicodeEmoji(raw: unknown): string {
  if (typeof raw !== 'string') return '✨';
  const trimmed = raw.replace(/[™®©]/g, '').trim();
  if (!trimmed) return '✨';

  // Match first valid emoji sequence (preserves compound ZWJ emojis & variation selectors)
  const emojiMatch = trimmed.match(
    /(\p{Extended_Pictographic}(?:\uFE0F|\uFE0E)?(?:\u200D\p{Extended_Pictographic}(?:\uFE0F|\uFE0E)?)*)/u
  );
  if (emojiMatch?.[0]) {
    return emojiMatch[0];
  }
  return '✨';
}

export type CraftExtractionStrategy =
  | 'strict-json'
  | 'double-encoded-json'
  | 'array-or-nested-json'
  | 'markdown-code-fence'
  | 'balanced-json-block'
  | 'trailing-comma-json'
  | 'markdown-key-value'
  | 'quoted-key-value'
  | 'short-emoji-phrase';

export interface RawCraftObject {
  name?: unknown;
  word?: unknown;
  emoji?: unknown;
  meaning?: unknown;
  category?: unknown;
  lore?: unknown;
}

export interface ExtractedCraftPayload {
  object: RawCraftObject;
  strategy: CraftExtractionStrategy;
}

function unwrapCandidateObject(
  value: unknown
): { obj: RawCraftObject; unwrapped: boolean } | null {
  if (typeof value === 'string') {
    const inner = value.trim();
    if (inner.startsWith('{') || inner.startsWith('[')) {
      try {
        const reparsed: unknown = JSON.parse(inner);
        const nested = unwrapCandidateObject(reparsed);
        if (nested) return { obj: nested.obj, unwrapped: true };
      } catch {
        return null;
      }
    }
    return null;
  }

  if (Array.isArray(value)) {
    for (const item of value) {
      if (item && typeof item === 'object' && !Array.isArray(item)) {
        const rec = item as Record<string, unknown>;
        if ('name' in rec || 'word' in rec || 'emoji' in rec) {
          return { obj: rec, unwrapped: true };
        }
      }
    }
    return null;
  }

  if (!value || typeof value !== 'object') {
    return null;
  }

  const record = value as Record<string, unknown>;
  if ('name' in record || 'word' in record || 'emoji' in record) {
    return { obj: record, unwrapped: false };
  }

  for (const wrapperKey of ['result', 'data', 'output', 'item', 'element', 'response']) {
    const child = record[wrapperKey];
    if (child && typeof child === 'object' && !Array.isArray(child)) {
      const childRec = child as Record<string, unknown>;
      if ('name' in childRec || 'word' in childRec || 'emoji' in childRec) {
        return { obj: childRec, unwrapped: true };
      }
    }
  }

  return null;
}

function tryParseJsonCandidate(
  candidate: string
): { obj: RawCraftObject; strategyHint: 'direct' | 'unwrapped' | 'trailing-comma' } | null {
  const attempt = (text: string, isTrailingCommaFixed: boolean) => {
    try {
      const parsed: unknown = JSON.parse(text);
      const unwrapped = unwrapCandidateObject(parsed);
      if (!unwrapped) return null;
      return {
        obj: unwrapped.obj,
        strategyHint: isTrailingCommaFixed
          ? ('trailing-comma' as const)
          : unwrapped.unwrapped
            ? ('unwrapped' as const)
            : ('direct' as const),
      };
    } catch {
      return null;
    }
  };

  const direct = attempt(candidate, false);
  if (direct) return direct;

  const withoutTrailingCommas = candidate.replace(/,\s*([}\]])/g, '$1');
  if (withoutTrailingCommas !== candidate) {
    return attempt(withoutTrailingCommas, true);
  }
  return null;
}

function findBalancedJsonSegments(text: string): string[] {
  const segments: string[] = [];
  let depth = 0;
  let start = -1;
  let inString = false;
  let escaped = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === '\\' && inString) {
      escaped = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      continue;
    }
    if (inString) continue;

    if (ch === '{') {
      if (depth === 0) start = i;
      depth++;
    } else if (ch === '}' && depth > 0) {
      depth--;
      if (depth === 0 && start !== -1) {
        segments.push(text.slice(start, i + 1));
        start = -1;
      }
    }
  }
  return segments;
}

export function extractGeminiCraftPayload(rawText: string): ExtractedCraftPayload | null {
  if (typeof rawText !== 'string') return null;
  const trimmed = rawText.trim();
  if (!trimmed) return null;

  // 1. Direct JSON parse (strict JSON, double-encoded string, or array/nested wrapper)
  const direct = tryParseJsonCandidate(trimmed);
  if (direct) {
    const strategy: CraftExtractionStrategy = trimmed.startsWith('"')
      ? 'double-encoded-json'
      : direct.strategyHint === 'trailing-comma'
        ? 'trailing-comma-json'
        : direct.strategyHint === 'unwrapped'
          ? 'array-or-nested-json'
          : 'strict-json';
    return { object: direct.obj, strategy };
  }

  // 2. Markdown code-fence blocks (```json ... ``` or ``` ... ```) anywhere in response
  const fenceRegex = /```(?:json|js|javascript|ts)?\s*([\s\S]*?)```/gi;
  let fenceMatch: RegExpExecArray | null;
  while ((fenceMatch = fenceRegex.exec(trimmed)) !== null) {
    const inner = fenceMatch[1]?.trim();
    if (!inner) continue;
    const parsedFence = tryParseJsonCandidate(inner);
    if (parsedFence) {
      return {
        object: parsedFence.obj,
        strategy:
          parsedFence.strategyHint === 'trailing-comma'
            ? 'trailing-comma-json'
            : 'markdown-code-fence',
      };
    }
  }

  // 3. String-aware balanced { ... } JSON segments embedded in prose
  const balancedSegments = findBalancedJsonSegments(trimmed);
  for (const segment of balancedSegments) {
    const parsedSegment = tryParseJsonCandidate(segment);
    if (parsedSegment) {
      return {
        object: parsedSegment.obj,
        strategy:
          parsedSegment.strategyHint === 'trailing-comma'
            ? 'trailing-comma-json'
            : 'balanced-json-block',
      };
    }
  }

  // 4. Markdown / text key-value fallback (e.g. "**Name:** Steam\n**Emoji:** 💨\n**Meaning:** ...")
  const nameKeyMatch = trimmed.match(
    /(?:^|\n)\s*(?:[-*•]\s*)?\*{0,2}(?:name|word|element)\*{0,2}\s*:\s*\*{0,2}([^\n`*]{1,40})\*{0,2}/i
  );
  const emojiKeyMatch = trimmed.match(
    /(?:^|\n)\s*(?:[-*•]\s*)?\*{0,2}emoji\*{0,2}\s*:\s*([^\n]{1,12})/i
  );
  const meaningKeyMatch = trimmed.match(
    /(?:^|\n)\s*(?:[-*•]\s*)?\*{0,2}(?:meaning|definition|lore)\*{0,2}\s*:\s*([^\n]{3,140})/i
  );
  if (nameKeyMatch) {
    const cleanedName = nameKeyMatch[1].replace(/["'`,]/g, '').trim();
    const emojiSource = emojiKeyMatch?.[1] ?? trimmed;
    const emojiMatch = emojiSource.match(/\p{Extended_Pictographic}+/u);
    const cleanedMeaning = meaningKeyMatch?.[1]?.replace(/[*`]/g, '').trim();
    if (cleanedName) {
      return {
        object: {
          name: cleanedName,
          emoji: emojiMatch ? emojiMatch[0] : '✨',
          ...(cleanedMeaning ? { meaning: cleanedMeaning } : {}),
        },
        strategy: 'markdown-key-value',
      };
    }
  }

  // 5. Quoted key-value extraction for malformed JSON (e.g. '{"name": "Steam", emoji: 💨')
  const quotedNameMatch = trimmed.match(/(?:"name"|"word"|name|word)\s*:\s*"([^"]+)"/i);
  if (quotedNameMatch?.[1]?.trim()) {
    const quotedEmojiMatch = trimmed.match(/(?:"emoji"|emoji)\s*:\s*"([^"]+)"/i);
    const quotedMeaningMatch = trimmed.match(/(?:"meaning"|meaning)\s*:\s*"([^"]+)"/i);
    const fallbackPictograph = trimmed.match(/\p{Extended_Pictographic}+/u);
    return {
      object: {
        name: quotedNameMatch[1].trim(),
        emoji: quotedEmojiMatch?.[1]?.trim() || fallbackPictograph?.[0] || '✨',
        ...(quotedMeaningMatch?.[1]?.trim() ? { meaning: quotedMeaningMatch[1].trim() } : {}),
      },
      strategy: 'quoted-key-value',
    };
  }

  // 6. Bare Markdown/text phrase with emoji (e.g. "**Steam** 💨" or "Grilled Cheese 🧀")
  const barePhraseMatch = trimmed.match(
    /^\s*(?:[-*•]\s*)?\*{0,2}([A-Za-z][A-Za-z0-9-]*(?:\s+[A-Za-z][A-Za-z0-9-]*)?)\*{0,2}\s+(\p{Extended_Pictographic}(?:\uFE0F|\uFE0E)?(?:\u200D\p{Extended_Pictographic}(?:\uFE0F|\uFE0E)?)*)\s*$/u
  );
  if (barePhraseMatch) {
    return {
      object: {
        name: barePhraseMatch[1].trim(),
        emoji: barePhraseMatch[2],
      },
      strategy: 'short-emoji-phrase',
    };
  }

  return null;
}

export function parseGeminiCraftJson(rawText: string): RawCraftObject | null {
  return extractGeminiCraftPayload(rawText)?.object ?? null;
}

export function buildFallbackMeaning(first?: string, second?: string): string {
  const cleanA = typeof first === 'string' ? first.trim() : '';
  const cleanB = typeof second === 'string' ? second.trim() : '';
  if (cleanA && cleanB) {
    return `Crafted from ${cleanA} + ${cleanB}.`;
  }
  return 'A newly crafted discovery from the workshop.';
}

export function sanitizeWordMeaning(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw
    .replace(/["`<>™®©\r\n\t]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned || containsBlockedContent(cleaned)) {
    return null;
  }
  // Keep 1 concise sentence (at most ~115 chars / 18 words)
  const firstSentence = cleaned.split(/(?<=[.!?])\s+/)[0]?.trim() || cleaned;
  const words = firstSentence.split(' ').filter(Boolean);
  const trimmed = (words.length > 18 ? `${words.slice(0, 18).join(' ').replace(/[,;:-]+$/, '')}.` : firstSentence)
    .slice(0, 120)
    .trim();
  return trimmed || null;
}

export function sanitizeCraftOutcome(
  raw: {
    word?: unknown;
    name?: unknown;
    emoji?: unknown;
    meaning?: unknown;
    category?: unknown;
    lore?: unknown;
  },
  pairContext?: { first?: string; second?: string }
): CompliantOutcome {
  const safeName = condenseSafeOutcomeWords(raw.name ?? raw.word);
  if (!safeName) {
    return { ...DEFAULT_FALLBACK_OUTCOME };
  }

  const rawLore = typeof raw.lore === 'string' ? raw.lore.trim() : '';
  if (rawLore && containsBlockedContent(rawLore)) {
    return { ...DEFAULT_FALLBACK_OUTCOME };
  }

  const rawCategory = typeof raw.category === 'string' ? raw.category.trim() : '';
  const safeCategory = (ALLOWED_CATEGORIES as readonly string[]).includes(rawCategory)
    ? rawCategory
    : 'Concept';

  const sanitizedMeaning = sanitizeWordMeaning(raw.meaning);
  const sanitizedLore = rawLore
    ? rawLore.replace(/["`<>™®©]/g, '').slice(0, 120).trim()
    : '';
  const fallbackMeaning =
    pairContext?.first && pairContext?.second
      ? buildFallbackMeaning(pairContext.first, pairContext.second)
      : `Forged from elemental synthesis as ${safeName}.`;

  const resolvedMeaning = sanitizedMeaning || sanitizedLore || fallbackMeaning;
  const safeLore = sanitizedLore || sanitizedMeaning || fallbackMeaning;

  return {
    name: safeName,
    word: safeName,
    emoji: sanitizeUnicodeEmoji(raw.emoji),
    meaning: resolvedMeaning,
    category: safeCategory,
    lore: safeLore,
    source: 'gemini',
    usedFallback: false,
  };
}

export function sanitizeInputWord(input: unknown): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(/["'`\\\r\n\t{}[\]<>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 40);
}

/**
 * Strips all user metadata, IP addresses, device IDs, and unknown fields,
 * returning only the two sanitized crafting input words.
 */
export function stripMetadataAndExtractWords(
  body: unknown
): { first: string; second: string } | null {
  if (!body || typeof body !== 'object') return null;
  const payload = body as Record<string, unknown>;
  const rawFirst = payload.item1 ?? payload.first ?? payload.word1;
  const rawSecond = payload.item2 ?? payload.second ?? payload.word2;
  if (typeof rawFirst !== 'string' || typeof rawSecond !== 'string') return null;

  const first = sanitizeInputWord(rawFirst);
  const second = sanitizeInputWord(rawSecond);
  if (!first || !second) return null;
  return { first, second };
}

/**
 * Detects whether a Gemini GenerateContentResponse was blocked by safety filters
 * via promptFeedback.blockReason or candidate.finishReason.
 */
export function isGeminiResponseBlocked(
  response:
    | {
        promptFeedback?: { blockReason?: string | null } | null;
        candidates?: Array<{ finishReason?: string | null }> | null;
      }
    | null
    | undefined
): boolean {
  if (!response) return true;
  if (response.promptFeedback?.blockReason) {
    return true;
  }
  const candidates = response.candidates;
  if (!Array.isArray(candidates) || candidates.length === 0) {
    return true;
  }
  const finishReason = candidates[0]?.finishReason;
  if (typeof finishReason === 'string' && BLOCKED_GEMINI_FINISH_REASONS.has(finishReason)) {
    return true;
  }
  return false;
}

/**
 * Strips prompt-injection delimiters and non-element metadata so zero PII,
 * device IDs, or IP details enter AI payloads.
 */
export function buildZeroPiiCraftPrompt(first: string, second: string): string {
  const cleanFirst = sanitizeInputWord(first);
  const cleanSecond = sanitizeInputWord(second);
  return `Combine "${cleanFirst}" + "${cleanSecond}"`;
}
