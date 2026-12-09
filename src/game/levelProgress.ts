import type { GameLevel } from '../data/levels';
import type { StarterPackId } from './craftEngine';

export const LEVEL_PROGRESS_STORAGE_KEY = 'ai_craft_levels_progress_v1';
export const MAX_LEVEL_ID = 100;

export interface LevelCompletionRecord {
  stars: 1 | 2 | 3;
  bestMoves: number;
  completedAt: number;
}

export interface ModeLevelProgress {
  highestUnlockedLevel: number;
  completedLevels: Record<number, LevelCompletionRecord>;
}

export type AllModesLevelProgress = Record<StarterPackId, ModeLevelProgress>;

export function createInitialModeLevelProgress(): ModeLevelProgress {
  return {
    highestUnlockedLevel: 1,
    completedLevels: {},
  };
}

export function createInitialAllLevelProgress(): AllModesLevelProgress {
  return {
    culinary: createInitialModeLevelProgress(),
    startup: createInitialModeLevelProgress(),
    classic: createInitialModeLevelProgress(),
  };
}

/**
 * Words ending in "s" that are naturally singular and must NEVER have trailing "s" stripped.
 */
const INVARIANT_S_WORDS = new Set([
  'gas',
  'bus',
  'plus',
  'lens',
  'canvas',
  'atlas',
  'chaos',
  'cosmos',
  'oasis',
  'iris',
  'ibis',
  'news',
  'moss',
  'glass',
  'grass',
  'boss',
  'loss',
  'cross',
  'class',
  'mass',
  'brass',
  'pass',
  'press',
  'dress',
  'chess',
  'cress',
  'stress',
  'abyss',
  'swiss',
  'bliss',
  'kiss',
  'miss',
  'hiss',
  'focus',
  'bonus',
  'lotus',
  'cactus',
  'citrus',
  'campus',
  'status',
  'radius',
  'genius',
  'venus',
  'virus',
  'walrus',
  'octopus',
  'pegasus',
  'hummus',
  'couscous',
  'asparagus',
  'tapas',
  'nachos',
  'saas',
  'devops',
  'analytics',
  'docs',
  'series',
  'species',
  'fries',
]);

function normalizeSingleWordForMatch(word: string): string {
  const clean = word.trim().toLowerCase();
  if (!clean) return '';

  // Never alter short words or words ending in "ss", "us", "is", or known invariant singulars
  if (
    clean.length <= 3 ||
    INVARIANT_S_WORDS.has(clean) ||
    clean.endsWith('ss') ||
    clean.endsWith('us') ||
    clean.endsWith('is')
  ) {
    return clean;
  }

  // Handle common English plural forms safely
  if (clean.endsWith('ies') && clean.length >= 4) {
    return `${clean.slice(0, -3)}y`;
  }
  if (
    (clean.endsWith('ches') ||
      clean.endsWith('shes') ||
      clean.endsWith('xes') ||
      clean.endsWith('zes')) &&
    clean.length >= 5
  ) {
    return clean.slice(0, -2);
  }
  if (clean.endsWith('ves') && clean.length >= 5) {
    const stem = clean.slice(0, -3);
    if (stem === 'loa' || stem === 'lea' || stem === 'wol' || stem === 'shea' || stem === 'hal') {
      return `${stem}f`;
    }
  }
  if (clean.endsWith('s') && !clean.endsWith('ss') && !clean.endsWith('us') && !clean.endsWith('is')) {
    return clean.slice(0, -1);
  }
  return clean;
}

export function normalizeWordForLevelMatch(raw: string): string {
  if (!raw || typeof raw !== 'string') return '';
  const cleaned = raw
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '';

  return cleaned
    .split(' ')
    .filter(Boolean)
    .map(normalizeSingleWordForMatch)
    .join(' ');
}

/**
 * Matches crafted word against level target cleanly:
 * lowercases, trims whitespace, ignores punctuation, and handles simple singular/plural
 * without breaking words ending in "ss" or "s" like "Glass" or "Gas".
 */
export function doesWordMatchLevelTarget(craftedName: string, targetName: string): boolean {
  if (!craftedName?.trim() || !targetName?.trim()) return false;

  const exactCrafted = craftedName
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const exactTarget = targetName
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!exactCrafted || !exactTarget) return false;
  if (exactCrafted === exactTarget) return true;

  return normalizeWordForLevelMatch(exactCrafted) === normalizeWordForLevelMatch(exactTarget);
}

export function calculateLevelStars(moves: number, parMoves: number): 1 | 2 | 3 {
  const safeMoves = Math.max(1, Math.floor(moves));
  const safePar = Math.max(1, Math.floor(parMoves));
  if (safeMoves <= safePar) return 3;
  const twoStarLimit = Math.max(safePar + 2, Math.ceil(safePar * 1.5));
  if (safeMoves <= twoStarLimit) return 2;
  return 1;
}

export function isLevelUnlocked(progress: ModeLevelProgress, levelId: number): boolean {
  if (!Number.isInteger(levelId) || levelId < 1 || levelId > MAX_LEVEL_ID) {
    return false;
  }
  return levelId <= progress.highestUnlockedLevel;
}

/**
 * Strictly sequential unlock progression:
 * - Completing Level N unlocks ONLY Level N + 1
 * - Clamped via Math.min(100, Math.max(highestUnlockedLevel, level.id + 1))
 *   so replaying an earlier level NEVER lowers highestUnlockedLevel and Level 100 never overflows to 101.
 * - Preserves higher saved stars and lower bestMoves on replays.
 */
export function recordLevelCompletion(
  current: ModeLevelProgress,
  level: GameLevel,
  moves: number,
  completedAt: number = Date.now()
): {
  next: ModeLevelProgress;
  starsEarned: 1 | 2 | 3;
  unlockedNextLevel: number | null;
  isNewBest: boolean;
} {
  const safeMoves = Math.max(1, Math.floor(moves));
  const starsEarned = calculateLevelStars(safeMoves, level.parMoves);
  const nextHighest = Math.min(
    MAX_LEVEL_ID,
    Math.max(current.highestUnlockedLevel, level.id + 1)
  );
  const unlockedNextLevel =
    nextHighest > current.highestUnlockedLevel ? nextHighest : null;

  const existing = current.completedLevels[level.id];
  const mergedStars: 1 | 2 | 3 = existing
    ? (Math.max(existing.stars, starsEarned) as 1 | 2 | 3)
    : starsEarned;
  const mergedBestMoves = existing
    ? Math.min(existing.bestMoves, safeMoves)
    : safeMoves;
  const isNewBest =
    !existing || starsEarned > existing.stars || safeMoves < existing.bestMoves;

  return {
    next: {
      highestUnlockedLevel: nextHighest,
      completedLevels: {
        ...current.completedLevels,
        [level.id]: {
          stars: mergedStars,
          bestMoves: mergedBestMoves,
          completedAt: isNewBest ? completedAt : existing.completedAt,
        },
      },
    },
    starsEarned,
    unlockedNextLevel,
    isNewBest,
  };
}

export function getModeProgressStats(progress: ModeLevelProgress): {
  completedCount: number;
  totalStars: number;
} {
  const records = Object.values(progress.completedLevels);
  let totalStars = 0;
  for (const rec of records) {
    totalStars += rec.stars;
  }
  return {
    completedCount: records.length,
    totalStars,
  };
}

function sanitizeModeProgress(raw: unknown): ModeLevelProgress {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return createInitialModeLevelProgress();
  }
  const obj = raw as Record<string, unknown>;
  const rawHighest =
    typeof obj.highestUnlockedLevel === 'number' && Number.isFinite(obj.highestUnlockedLevel)
      ? Math.floor(obj.highestUnlockedLevel)
      : 1;
  const highestUnlockedLevel = Math.min(MAX_LEVEL_ID, Math.max(1, rawHighest));

  const completedLevels: Record<number, LevelCompletionRecord> = {};
  if (obj.completedLevels && typeof obj.completedLevels === 'object' && !Array.isArray(obj.completedLevels)) {
    for (const [k, v] of Object.entries(obj.completedLevels as Record<string, unknown>)) {
      const id = Number(k);
      if (!Number.isInteger(id) || id < 1 || id > MAX_LEVEL_ID) continue;
      if (!v || typeof v !== 'object' || Array.isArray(v)) continue;
      const rec = v as Record<string, unknown>;
      const rawStars = typeof rec.stars === 'number' ? Math.floor(rec.stars) : 1;
      const stars: 1 | 2 | 3 = rawStars >= 3 ? 3 : rawStars === 2 ? 2 : 1;
      const bestMoves =
        typeof rec.bestMoves === 'number' && Number.isFinite(rec.bestMoves) && rec.bestMoves >= 1
          ? Math.floor(rec.bestMoves)
          : 1;
      const completedAt =
        typeof rec.completedAt === 'number' && Number.isFinite(rec.completedAt)
          ? rec.completedAt
          : Date.now();
      completedLevels[id] = { stars, bestMoves, completedAt };
    }
  }

  return {
    highestUnlockedLevel,
    completedLevels,
  };
}

function resolveStorage(storage?: Storage | null): Storage | null {
  if (storage !== undefined) return storage;
  if (typeof window !== 'undefined') {
    try {
      return window.localStorage;
    } catch {
      return null;
    }
  }
  return null;
}

export function loadAllLevelProgress(storage?: Storage | null): AllModesLevelProgress {
  const fallback = createInitialAllLevelProgress();
  const target = resolveStorage(storage);
  if (!target) return fallback;
  try {
    const raw = target.getItem(LEVEL_PROGRESS_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return fallback;
    }
    return {
      culinary: sanitizeModeProgress(parsed.culinary),
      startup: sanitizeModeProgress(parsed.startup),
      classic: sanitizeModeProgress(parsed.classic),
    };
  } catch {
    return fallback;
  }
}

export function saveAllLevelProgress(
  progress: AllModesLevelProgress,
  storage?: Storage | null
): boolean {
  const target = resolveStorage(storage);
  if (!target) return false;
  try {
    target.setItem(LEVEL_PROGRESS_STORAGE_KEY, JSON.stringify(progress));
    return true;
  } catch {
    return false;
  }
}
