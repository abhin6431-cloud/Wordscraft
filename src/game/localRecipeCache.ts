import {
  findCachedRecipe,
  type CraftRecipe,
  type StarterPackId,
} from './craftEngine';
import {
  lookupStaticRecipe,
  normalizeCombinationKey,
} from './starterRecipes';

export const COMBINATION_CACHE_STORAGE_KEY = 'ai_craft_combination_cache_v1';

export interface LocalCombinationResult {
  name: string;
  emoji: string;
  category: string;
  lore: string;
  source: 'seed' | 'cache';
}

interface StoredCombinationEntry {
  name: string;
  emoji: string;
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
  return {
    name: entry.name.trim(),
    emoji: typeof entry.emoji === 'string' && entry.emoji.trim() ? entry.emoji.trim() : '✨',
    category:
      typeof entry.category === 'string' && entry.category.trim()
        ? entry.category.trim()
        : 'Concept',
    lore:
      typeof entry.lore === 'string' && entry.lore.trim()
        ? entry.lore.trim()
        : `Forged from ${first.trim()} and ${second.trim()}.`,
    source: 'cache',
  };
}

export function saveLocalCachedCombination(
  first: string,
  second: string,
  outcome: {
    name: string;
    emoji: string;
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
    map[key] = {
      name: outcome.name.trim(),
      emoji: outcome.emoji?.trim() || '✨',
      category: outcome.category?.trim() || 'Concept',
      lore: outcome.lore?.trim() || `Forged from ${first.trim()} and ${second.trim()}.`,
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
    return {
      name: staticHit.name,
      emoji: staticHit.emoji,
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
    return {
      name: workshopHit.resultName,
      emoji: workshopHit.resultEmoji,
      category: 'Concept',
      lore: workshopHit.lore,
      source: 'cache',
    };
  }

  return null;
}
