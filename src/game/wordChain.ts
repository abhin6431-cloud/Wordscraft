export type WordValidationResult =
  | { valid: true; normalizedWord: string }
  | { valid: false; error: string };

export interface WordBankEntry {
  word: string;
  emoji: string;
}

export interface ParsedWordChainPayload {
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
  reply?: string;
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

export const FALLBACK_WORD_BANK: Record<string, WordBankEntry[]> = {
  A: [
    { word: 'Anchor', emoji: '⚓' },
    { word: 'Acorn', emoji: '🌰' },
    { word: 'Aurora', emoji: '🌌' },
    { word: 'Almond', emoji: '🥜' },
    { word: 'Atlas', emoji: '🗺️' },
    { word: 'Avocado', emoji: '🥑' },
  ],
  B: [
    { word: 'Beacon', emoji: '🚨' },
    { word: 'Breeze', emoji: '🍃' },
    { word: 'Bamboo', emoji: '🎋' },
    { word: 'Bridge', emoji: '🌉' },
    { word: 'Bakery', emoji: '🥐' },
    { word: 'Blossom', emoji: '🌸' },
  ],
  C: [
    { word: 'Compass', emoji: '🧭' },
    { word: 'Canyon', emoji: '🏜️' },
    { word: 'Comet', emoji: '☄️' },
    { word: 'Coral', emoji: '🪸' },
    { word: 'Candle', emoji: '🕯️' },
    { word: 'Castle', emoji: '🏰' },
  ],
  D: [
    { word: 'Dolphin', emoji: '🐬' },
    { word: 'Dragon', emoji: '🐉' },
    { word: 'Desert', emoji: '🏜️' },
    { word: 'Diamond', emoji: '💎' },
    { word: 'Drum', emoji: '🥁' },
    { word: 'Dewdrop', emoji: '💧' },
  ],
  E: [
    { word: 'Eclipse', emoji: '🌑' },
    { word: 'Emerald', emoji: '💚' },
    { word: 'Eagle', emoji: '🦅' },
    { word: 'Engine', emoji: '🚂' },
    { word: 'Estuary', emoji: '🌊' },
    { word: 'Ember', emoji: '🔥' },
  ],
  F: [
    { word: 'Forest', emoji: '🌲' },
    { word: 'Feather', emoji: '🪶' },
    { word: 'Falcon', emoji: '🦅' },
    { word: 'Fossil', emoji: '🦴' },
    { word: 'Fountain', emoji: '⛲' },
    { word: 'Firefly', emoji: '✨' },
  ],
  G: [
    { word: 'Glacier', emoji: '🧊' },
    { word: 'Garden', emoji: '🌻' },
    { word: 'Galaxy', emoji: '🌌' },
    { word: 'Geyser', emoji: '⛲' },
    { word: 'Guitar', emoji: '🎸' },
    { word: 'Garnet', emoji: '💎' },
  ],
  H: [
    { word: 'Harbor', emoji: '⚓' },
    { word: 'Horizon', emoji: '🌅' },
    { word: 'Honey', emoji: '🍯' },
    { word: 'Hearth', emoji: '🔥' },
    { word: 'Hammock', emoji: '🏝️' },
    { word: 'Heron', emoji: '🦢' },
  ],
  I: [
    { word: 'Island', emoji: '🏝️' },
    { word: 'Igloo', emoji: '🧊' },
    { word: 'Ivory', emoji: '🤍' },
    { word: 'Indigo', emoji: '🔵' },
    { word: 'Icicle', emoji: '❄️' },
    { word: 'Impulse', emoji: '⚡' },
  ],
  J: [
    { word: 'Jungle', emoji: '🌴' },
    { word: 'Jasper', emoji: '🪨' },
    { word: 'Journey', emoji: '🧭' },
    { word: 'Jewel', emoji: '💎' },
    { word: 'Jasmine', emoji: '🌼' },
    { word: 'Javelin', emoji: '🎯' },
  ],
  K: [
    { word: 'Kettle', emoji: '🫖' },
    { word: 'Keystone', emoji: '🪨' },
    { word: 'Kestrel', emoji: '🦅' },
    { word: 'Kingdom', emoji: '👑' },
    { word: 'Kayak', emoji: '🛶' },
    { word: 'Kite', emoji: '🪁' },
  ],
  L: [
    { word: 'Lantern', emoji: '🏮' },
    { word: 'Lagoon', emoji: '🌊' },
    { word: 'Lotus', emoji: '🪷' },
    { word: 'Lava', emoji: '🌋' },
    { word: 'Lemon', emoji: '🍋' },
    { word: 'Loom', emoji: '🧵' },
  ],
  M: [
    { word: 'Meadow', emoji: '🌿' },
    { word: 'Meteor', emoji: '☄️' },
    { word: 'Mosaic', emoji: '🎨' },
    { word: 'Mango', emoji: '🥭' },
    { word: 'Marble', emoji: '🪨' },
    { word: 'Mountain', emoji: '⛰️' },
  ],
  N: [
    { word: 'Nebula', emoji: '🌌' },
    { word: 'Nectar', emoji: '🍯' },
    { word: 'Needle', emoji: '🪡' },
    { word: 'Nutmeg', emoji: '🌰' },
    { word: 'Nautilus', emoji: '🐚' },
    { word: 'Narwhal', emoji: '🐳' },
  ],
  O: [
    { word: 'Orchard', emoji: '🍎' },
    { word: 'Ocean', emoji: '🌊' },
    { word: 'Opal', emoji: '🔮' },
    { word: 'Origami', emoji: '🦢' },
    { word: 'Oasis', emoji: '🌴' },
    { word: 'Otter', emoji: '🦦' },
  ],
  P: [
    { word: 'Prism', emoji: '🌈' },
    { word: 'Pebble', emoji: '🪨' },
    { word: 'Phoenix', emoji: '🔥' },
    { word: 'Pastry', emoji: '🥐' },
    { word: 'Planet', emoji: '🪐' },
    { word: 'Papaya', emoji: '🍈' },
  ],
  Q: [
    { word: 'Quartz', emoji: '💎' },
    { word: 'Quiver', emoji: '🏹' },
    { word: 'Quarry', emoji: '⛏️' },
    { word: 'Quilt', emoji: '🛏️' },
    { word: 'Quince', emoji: '🍐' },
    { word: 'Quasar', emoji: '✨' },
  ],
  R: [
    { word: 'River', emoji: '🏞️' },
    { word: 'Ribbon', emoji: '🎀' },
    { word: 'Redwood', emoji: '🌲' },
    { word: 'Riddle', emoji: '🧩' },
    { word: 'Rocket', emoji: '🚀' },
    { word: 'Ruby', emoji: '💎' },
  ],
  S: [
    { word: 'Summit', emoji: '🏔️' },
    { word: 'Saffron', emoji: '🌼' },
    { word: 'Seashell', emoji: '🐚' },
    { word: 'Sparrow', emoji: '🐦' },
    { word: 'Starlight', emoji: '⭐' },
    { word: 'Sundial', emoji: '☀️' },
  ],
  T: [
    { word: 'Tundra', emoji: '❄️' },
    { word: 'Timber', emoji: '🪵' },
    { word: 'Telescope', emoji: '🔭' },
    { word: 'Tempest', emoji: '⛈️' },
    { word: 'Tulip', emoji: '🌷' },
    { word: 'Turtle', emoji: '🐢' },
  ],
  U: [
    { word: 'Umbrella', emoji: '☂️' },
    { word: 'Unicorn', emoji: '🦄' },
    { word: 'Upland', emoji: '⛰️' },
    { word: 'Ukulele', emoji: '🎸' },
    { word: 'Uranus', emoji: '🪐' },
    { word: 'Urchin', emoji: '🌊' },
  ],
  V: [
    { word: 'Volcano', emoji: '🌋' },
    { word: 'Valley', emoji: '🏞️' },
    { word: 'Velvet', emoji: '🧵' },
    { word: 'Voyage', emoji: '⛵' },
    { word: 'Violin', emoji: '🎻' },
    { word: 'Vineyard', emoji: '🍇' },
  ],
  W: [
    { word: 'Willow', emoji: '🌿' },
    { word: 'Waterfall', emoji: '💧' },
    { word: 'Walnut', emoji: '🌰' },
    { word: 'Whale', emoji: '🐋' },
    { word: 'Windmill', emoji: '🌬️' },
    { word: 'Waffle', emoji: '🧇' },
  ],
  X: [
    { word: 'Xylophone', emoji: '🎶' },
    { word: 'Xenon', emoji: '💡' },
    { word: 'Xylem', emoji: '🌱' },
    { word: 'Xebec', emoji: '⛵' },
    { word: 'Xerox', emoji: '📄' },
    { word: 'Xanthic', emoji: '💛' },
  ],
  Y: [
    { word: 'Yacht', emoji: '🛥️' },
    { word: 'Yarrow', emoji: '🌼' },
    { word: 'Yonder', emoji: '🌄' },
    { word: 'Yellow', emoji: '💛' },
    { word: 'Yogurt', emoji: '🥣' },
    { word: 'Yucca', emoji: '🌵' },
  ],
  Z: [
    { word: 'Zephyr', emoji: '🌬️' },
    { word: 'Zenith', emoji: '⭐' },
    { word: 'Zebra', emoji: '🦓' },
    { word: 'Zinnia', emoji: '🌺' },
    { word: 'Zircon', emoji: '💎' },
    { word: 'Zeppelin', emoji: '🎈' },
  ],
};

export const STARTER_CHAIN_WORDS: WordBankEntry[] = [
  { word: 'Ember', emoji: '🔥' },
  { word: 'Ocean', emoji: '🌊' },
  { word: 'Forest', emoji: '🌲' },
  { word: 'Lantern', emoji: '🏮' },
  { word: 'Prism', emoji: '🌈' },
  { word: 'Comet', emoji: '☄️' },
  { word: 'Harbor', emoji: '⚓' },
  { word: 'Meadow', emoji: '🌿' },
];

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

  const lowerUsed = new Set(usedWords.map((w) => w.toLowerCase()));
  if (lowerUsed.has(normalizedWord.toLowerCase())) {
    return {
      valid: false,
      error: `"${normalizedWord}" was already used in this session. Try a fresh word!`,
    };
  }

  return { valid: true, normalizedWord };
}

export function pickFallbackWord(
  startingLetter: string,
  usedWords: string[]
): { word: string; emoji: string; exhausted: boolean } {
  const letter = startingLetter.toUpperCase();
  const bucket = FALLBACK_WORD_BANK[letter] ?? FALLBACK_WORD_BANK.A;
  const usedSet = new Set(usedWords.map((w) => w.toLowerCase()));

  const unused = bucket.filter((entry) => !usedSet.has(entry.word.toLowerCase()));
  if (unused.length > 0) {
    const pick = unused[Math.floor(Math.random() * unused.length)];
    return { ...pick, exhausted: false };
  }

  const recycled = bucket[Math.floor(Math.random() * bucket.length)];
  return { ...recycled, exhausted: true };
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

  return {
    turns: [
      {
        id: turnId ?? `starter-${nowMs}`,
        word,
        emoji: starter.emoji || '✨',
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
    reply?: string;
    actor: 'player' | 'ai';
    source: 'player' | 'gemini' | 'fallback';
    exhausted?: boolean;
  },
  nowMs = Date.now()
): WordChainState {
  const normalizedWord = normalizeSingleWord(turn.word);
  const cleanedReply = typeof turn.reply === 'string' && turn.reply.trim() ? turn.reply.trim() : undefined;
  const nextTurn: WordChainTurn = {
    id: turn.id ?? `${turn.actor}-${nowMs}-${state.turns.length + 1}`,
    word: normalizedWord,
    emoji: turn.emoji.trim() || '✨',
    ...(cleanedReply ? { reply: cleanedReply } : {}),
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

export function rollbackOptimisticPlayerTurn(
  state: WordChainState,
  turnId: string
): WordChainState {
  const exists = state.turns.some((t) => t.id === turnId && t.actor === 'player');
  if (!exists) return state;

  const remainingTurns = state.turns.filter((t) => t.id !== turnId);
  const lastActiveTurn = [...remainingTurns].reverse().find((t) => !t.hidden && t.word.trim().length > 0);
  const nextRequired = lastActiveTurn ? getRequiredNextLetter(lastActiveTurn.word) : state.requiredLetter;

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

  // Prefer an unused starter or bank word whose last letter differs from the current requiredLetter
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
    reply: `Letter skipped via Rewarded Ad. Continue with "${nextLetter}".`,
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
