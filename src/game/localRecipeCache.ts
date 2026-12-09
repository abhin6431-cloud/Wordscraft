import {
  findCachedRecipe,
  type CraftRecipe,
  type StarterPackId,
} from './craftEngine';
import {
  lookupStaticRecipe,
  normalizeCombinationKey,
  resolveStaticRecipeMeaning,
} from './starterRecipes';

export const COMBINATION_CACHE_STORAGE_KEY = 'ai_craft_combination_cache_v1';

export interface LocalCombinationResult {
  name: string;
  emoji: string;
  meaning: string;
  category: string;
  lore: string;
  source: 'seed' | 'cache';
}

interface StoredCombinationEntry {
  name: string;
  emoji: string;
  meaning?: string;
  category: string;
  lore: string;
  savedAt?: number;
}

const LEGIT_DUST_KEYS = new Set(['earth+wind', 'dirt+wind']);

function isPoisonedCachedCombination(pairKey: string, entry: unknown): boolean {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
    return true;
  }
  const rec = entry as Record<string, unknown>;
  if (rec.source === 'fallback') return true;
  const name = typeof rec.name === 'string' ? rec.name.trim().toLowerCase() : '';
  if (!name) return true;
  if (name === 'dust' && !LEGIT_DUST_KEYS.has(pairKey)) return true;
  if (name === 'nothing' || name === 'void' || name === 'unknown' || name === 'error') {
    return true;
  }
  return false;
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

function readCombinationCacheMap(
  storage?: Storage | null
): Record<string, StoredCombinationEntry> {
  const target = resolveStorage(storage);
  if (!target) return {};
  try {
    const raw = target.getItem(COMBINATION_CACHE_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    return parsed as Record<string, StoredCombinationEntry>;
  } catch {
    return {};
  }
}

function isGenericAutoLore(text: string): boolean {
  const lower = text.trim().toLowerCase();
  return (
    !lower ||
    lower.startsWith('forged from elemental synthesis') ||
    lower.startsWith('forged from ')
  );
}

function resolveCachedMeaning(
  rawMeaning: unknown,
  rawLore: unknown,
  first: string,
  second: string
): string {
  if (typeof rawMeaning === 'string' && rawMeaning.trim()) {
    return rawMeaning.trim();
  }
  if (typeof rawLore === 'string' && rawLore.trim() && !isGenericAutoLore(rawLore)) {
    return rawLore.trim();
  }
  return `Crafted from ${first.trim()} + ${second.trim()}.`;
}

export function lookupLocalCachedCombination(
  first: string,
  second: string,
  storage?: Storage | null
): LocalCombinationResult | null {
  if (!first?.trim() || !second?.trim()) return null;
  const key = normalizeCombinationKey(first, second);
  const map = readCombinationCacheMap(storage);
  const entry = map[key];
  if (!entry || isPoisonedCachedCombination(key, entry)) {
    return null;
  }
  const meaning = resolveCachedMeaning(entry.meaning, entry.lore, first, second);
  return {
    name: entry.name.trim(),
    emoji: typeof entry.emoji === 'string' && entry.emoji.trim() ? entry.emoji.trim() : '✨',
    meaning,
    category:
      typeof entry.category === 'string' && entry.category.trim()
        ? entry.category.trim()
        : 'Concept',
    lore:
      typeof entry.lore === 'string' && entry.lore.trim()
        ? entry.lore.trim()
        : meaning,
    source: 'cache',
  };
}

export function saveLocalCachedCombination(
  first: string,
  second: string,
  outcome: {
    name: string;
    emoji: string;
    meaning?: string;
    category?: string;
    lore?: string;
    source?: string;
  },
  storage?: Storage | null
): boolean {
  if (!first?.trim() || !second?.trim()) return false;
  const key = normalizeCombinationKey(first, second);
  if (isPoisonedCachedCombination(key, outcome)) {
    return false;
  }

  const target = resolveStorage(storage);
  if (!target) return false;

  try {
    const map = readCombinationCacheMap(storage);
    const resolvedMeaning = resolveCachedMeaning(outcome.meaning, outcome.lore, first, second);
    map[key] = {
      name: outcome.name.trim(),
      emoji: outcome.emoji?.trim() || '✨',
      meaning: resolvedMeaning,
      category: outcome.category?.trim() || 'Concept',
      lore: outcome.lore?.trim() || resolvedMeaning,
      savedAt: Date.now(),
    };
    target.setItem(COMBINATION_CACHE_STORAGE_KEY, JSON.stringify(map));
    return true;
  } catch {
    return false;
  }
}

/**
 * Checks the static 250+ dictionary FIRST, then localStorage discovered combinations
 * (and workshop recipe history) BEFORE any Gemini API call is made.
 */
export function resolveLocalCombination(
  first: string,
  second: string,
  packId?: StarterPackId,
  workshopRecipes?: CraftRecipe[] | null,
  storage?: Storage | null
): LocalCombinationResult | null {
  // 1. Static starter dictionary (order-independent, lowercase, trimmed)
  const staticHit = lookupStaticRecipe(first, second, packId);
  if (staticHit) {
    const meaning = resolveStaticRecipeMeaning(staticHit, first, second);
    return {
      name: staticHit.name,
      emoji: staticHit.emoji,
      meaning,
      category: staticHit.category,
      lore: staticHit.lore,
      source: 'seed',
    };
  }

  // 2. Dedicated localStorage combination cache
  const storageHit = lookupLocalCachedCombination(first, second, storage);
  if (storageHit) {
    return storageHit;
  }

  // 3. Existing per-workshop saved recipes fallback
  const workshopHit = findCachedRecipe(workshopRecipes, first, second);
  if (workshopHit) {
    const meaning = resolveCachedMeaning(
      (workshopHit as CraftRecipe & { meaning?: string }).meaning,
      workshopHit.lore,
      first,
      second
    );
    return {
      name: workshopHit.resultName,
      emoji: workshopHit.resultEmoji,
      meaning,
      category: 'Concept',
      lore: workshopHit.lore || meaning,
      source: 'cache',
    };
  }

  return null;
}
