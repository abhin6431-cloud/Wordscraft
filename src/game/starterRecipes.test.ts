import test from 'node:test';
import assert from 'node:assert/strict';
import {
  lookupStaticRecipe,
  normalizeCombinationKey,
  STATIC_STARTER_RECIPES,
} from './starterRecipes';
import {
  COMBINATION_CACHE_STORAGE_KEY,
  lookupLocalCachedCombination,
  resolveLocalCombination,
  saveLocalCachedCombination,
} from './localRecipeCache';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
  };
}

test('STATIC_STARTER_RECIPES includes 250+ unique starter combinations with valid fields', () => {
  assert.ok(
    STATIC_STARTER_RECIPES.size >= 250,
    `Expected at least 250 static starter recipes, found ${STATIC_STARTER_RECIPES.size}`
  );

  for (const [key, entry] of STATIC_STARTER_RECIPES.entries()) {
    assert.ok(key.includes('+'), `Expected normalized key with "+": ${key}`);
    assert.ok(entry.name.trim().length > 0, `Missing name for ${key}`);
    assert.ok(entry.emoji.trim().length > 0, `Missing emoji for ${key}`);
    assert.ok(entry.category.trim().length > 0, `Missing category for ${key}`);
    assert.ok(entry.lore.trim().length > 0, `Missing lore for ${key}`);
  }
});

test('normalizeCombinationKey trims, lowercases, and sorts alphabetically regardless of input order', () => {
  assert.equal(normalizeCombinationKey('  Water ', 'Fire'), 'fire+water');
  assert.equal(normalizeCombinationKey('fire', 'WATER'), 'fire+water');
  assert.equal(normalizeCombinationKey('  Wind ', '  Dirt  '), 'dirt+wind');
  assert.equal(normalizeCombinationKey('Ice   Cream', ' Waffle'), 'ice cream+waffle');
});

test('lookupStaticRecipe resolves common pairs in any order and honors culinary overrides', () => {
  assert.equal(lookupStaticRecipe('Water', 'Fire')?.name, 'Steam');
  assert.equal(lookupStaticRecipe('  fire ', ' water ')?.name, 'Steam');
  assert.equal(lookupStaticRecipe('Earth', 'Water')?.name, 'Mud');
  assert.equal(lookupStaticRecipe('Wind', 'Earth')?.name, 'Dust');
  assert.equal(lookupStaticRecipe('Wind', 'Dirt')?.name, 'Dust');
  assert.equal(lookupStaticRecipe('Dough', 'Tomato', 'culinary')?.name, 'Flatbread');
  assert.equal(lookupStaticRecipe('Fire', 'Fire', 'classic')?.name, 'Energy');
  assert.equal(lookupStaticRecipe('Fire', 'Fire', 'culinary')?.name, 'Oven');
});

test('resolveLocalCombination checks static dictionary first, then localStorage, and persists API results order-independently', () => {
  const storage = createMemoryStorage();

  // Save a custom discovered combination into localStorage
  const saved = saveLocalCachedCombination(
    '  Telescope ',
    'Quartz',
    {
      name: 'Crystal Lens',
      emoji: '🔭',
      category: 'Construct',
      lore: 'Sparkling lens carved from mountain quartz.',
      source: 'gemini',
    },
    storage
  );
  assert.equal(saved, true);
  assert.ok(storage.getItem(COMBINATION_CACHE_STORAGE_KEY));

  // Order-independent lookup from localStorage
  const fromStorage = lookupLocalCachedCombination('quartz', 'TELESCOPE', storage);
  assert.equal(fromStorage?.name, 'Crystal Lens');
  assert.equal(fromStorage?.source, 'cache');

  const resolvedCustom = resolveLocalCombination('quartz', 'telescope', 'classic', [], storage);
  assert.equal(resolvedCustom?.name, 'Crystal Lens');
  assert.equal(resolvedCustom?.source, 'cache');

  // Static dictionary takes priority over stale localStorage for starter pairs
  storage.setItem(
    COMBINATION_CACHE_STORAGE_KEY,
    JSON.stringify({
      'fire+water': { name: 'WrongOverride', emoji: '❓', category: 'Concept', lore: 'Old' },
    })
  );
  const resolvedStatic = resolveLocalCombination('Water', 'Fire', 'classic', [], storage);
  assert.equal(resolvedStatic?.name, 'Steam');
  assert.equal(resolvedStatic?.source, 'seed');
});

test('localRecipeCache refuses to save or return poisoned Dust, Void, Unknown, or fallback entries', () => {
  const storage = createMemoryStorage();

  assert.equal(
    saveLocalCachedCombination(
      'Quartz',
      'Comet',
      { name: 'Dust', emoji: '🌫️', source: 'gemini' },
      storage
    ),
    false
  );
  assert.equal(
    saveLocalCachedCombination(
      'Quartz',
      'Comet',
      { name: 'Void', emoji: '🕳️', source: 'gemini' },
      storage
    ),
    false
  );
  assert.equal(
    saveLocalCachedCombination(
      'Quartz',
      'Comet',
      { name: 'Crystal', emoji: '💎', source: 'fallback' },
      storage
    ),
    false
  );

  // Even if poisoned entries already existed in localStorage, lookupLocalCachedCombination ignores them
  storage.setItem(
    COMBINATION_CACHE_STORAGE_KEY,
    JSON.stringify({
      'comet+quartz': { name: 'Dust', emoji: '🌫️', category: 'Mineral', lore: 'Bad' },
      'galaxy+soup': { name: 'Unknown', emoji: '❓', category: 'Concept', lore: 'Bad' },
    })
  );
  assert.equal(lookupLocalCachedCombination('Comet', 'Quartz', storage), null);
  assert.equal(lookupLocalCachedCombination('Galaxy', 'Soup', storage), null);
});

test('localRecipeCache stores word meanings and falls back gracefully for legacy entries without meaning', () => {
  const storage = createMemoryStorage();

  // Static dictionary entry includes concise meaning
  const steam = resolveLocalCombination('Water', 'Fire', 'classic', [], storage);
  assert.ok(steam?.meaning && steam.meaning.length > 0);

  // Newly cached Gemini result preserves meaning
  saveLocalCachedCombination(
    'Lantern',
    'Star',
    {
      name: 'Beacon',
      emoji: '🏮',
      meaning: 'A guiding light visible across great distances.',
      source: 'gemini',
    },
    storage
  );
  const beacon = lookupLocalCachedCombination('Star', 'Lantern', storage);
  assert.equal(beacon?.meaning, 'A guiding light visible across great distances.');

  // Legacy cached entry without meaning or with generic auto-lore falls back cleanly
  storage.setItem(
    COMBINATION_CACHE_STORAGE_KEY,
    JSON.stringify({
      'comet+telescope': {
        name: 'Stargazer',
        emoji: '🔭',
        category: 'Concept',
        lore: 'Forged from Telescope and Comet.',
      },
    })
  );
  const legacy = lookupLocalCachedCombination('Telescope', 'Comet', storage);
  assert.equal(legacy?.name, 'Stargazer');
  assert.equal(legacy?.meaning, 'Crafted from Telescope + Comet.');
});
