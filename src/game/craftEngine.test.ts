import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampBoardCoordinates,
  clearWorkshopStorage,
  createInitialWorkshopState,
  filterDiscoveredElements,
  findCachedRecipe,
  findOverlappingToken,
  hideElementInWorkshop,
  isStarterElement,
  loadPackWorkshopState,
  loadWorkshopState,
  normalizePairKey,
  registerCraftDiscovery,
  restoreHiddenElements,
  saveWorkshopState,
  WORKSHOP_STORAGE_KEY,
} from './craftEngine';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(k: string) {
      return store.get(k) ?? null;
    },
    key(i: number) {
      return Array.from(store.keys())[i] ?? null;
    },
    removeItem(k: string) {
      store.delete(k);
    },
    setItem(k: string, v: string) {
      store.set(k, v);
    },
  };
}

test('normalizePairKey is symmetric regardless of ingredient order', () => {
  assert.equal(normalizePairKey('Fire', 'Water'), normalizePairKey('water', 'FIRE'));
  assert.equal(normalizePairKey('  Wind ', 'Earth'), 'earth+wind');
});

test('registerCraftDiscovery adds new elements and deduplicates recipes', () => {
  const initial = createInitialWorkshopState();
  const firstRun = registerCraftDiscovery(
    initial.elements,
    initial.recipes,
    'Water',
    'Fire',
    {
      name: 'Steam',
      emoji: '💨',
      category: 'Element',
      lore: 'Vapor rising where flame meets tide.',
      source: 'seed',
    },
    100
  );

  assert.equal(firstRun.isNewElement, true);
  assert.equal(firstRun.elements.length, 5);
  assert.equal(firstRun.recipes.length, 1);

  // Re-crafting Fire + Water should not duplicate Steam or the recipe
  const repeatRun = registerCraftDiscovery(
    firstRun.elements,
    firstRun.recipes,
    'Fire',
    'Water',
    {
      name: 'Steam',
      emoji: '💨',
      category: 'Element',
      lore: 'Vapor rising where flame meets tide.',
      source: 'cache',
    },
    200
  );

  assert.equal(repeatRun.isNewElement, false);
  assert.equal(repeatRun.elements.length, 5);
  assert.equal(repeatRun.recipes.length, 1);
});

test('findCachedRecipe resolves previously discovered pairs regardless of order or case', () => {
  const initial = createInitialWorkshopState();
  const crafted = registerCraftDiscovery(
    initial.elements,
    initial.recipes,
    'Water',
    'Fire',
    {
      name: 'Steam',
      emoji: '💨',
      category: 'Element',
      lore: 'Vapor rising where flame meets tide.',
      source: 'seed',
    },
    100
  );

  const hit = findCachedRecipe(crafted.recipes, 'FIRE', ' water ');
  assert.equal(hit?.resultName, 'Steam');
  assert.equal(findCachedRecipe(crafted.recipes, 'Earth', 'Wind'), null);
  assert.equal(findCachedRecipe(null, 'Fire', 'Water'), null);
});

test('findOverlappingToken and clampBoardCoordinates handle null or NaN targets safely', () => {
  const tokens = [
    { instanceId: 'a', elementId: 'water', name: 'Water', emoji: '💧', category: 'Element', x: 100, y: 100 },
    { instanceId: 'b', elementId: 'fire', name: 'Fire', emoji: '🔥', category: 'Element', x: 145, y: 115 },
    { instanceId: 'c', elementId: 'earth', name: 'Earth', emoji: '🪨', category: 'Element', x: 360, y: 300 },
  ];

  const match = findOverlappingToken(tokens, 'a', 135, 110, 76);
  assert.equal(match?.instanceId, 'b');

  const noMatch = findOverlappingToken(tokens, 'a', 260, 260, 76);
  assert.equal(noMatch, null);

  assert.equal(findOverlappingToken(null, 'a', 100, 100), null);
  assert.equal(findOverlappingToken(tokens, 'a', Number.NaN, 100), null);

  assert.equal(clampBoardCoordinates(100, 100, 0, 500), null);
  assert.equal(clampBoardCoordinates(Number.NaN, 100, 800, 600), null);
  assert.deepEqual(clampBoardCoordinates(-40, 9999, 800, 600, 54, 32), { x: 54, y: 568 });
});

test('filterDiscoveredElements filters by query and first-discovery mode', () => {
  const initial = createInitialWorkshopState();
  const next = registerCraftDiscovery(
    initial.elements,
    initial.recipes,
    'Steam',
    'Obsidian',
    {
      name: 'Forge Heart',
      emoji: '💠',
      category: 'Myth',
      lore: 'Crystalline spark cooled in volcanic stone.',
      source: 'gemini',
    },
    500
  );

  assert.equal(filterDiscoveredElements(next.elements, '', 'firsts').length, 1);
  assert.equal(filterDiscoveredElements(next.elements, 'forge', 'all').length, 1);
  assert.equal(filterDiscoveredElements(next.elements, 'water', 'firsts').length, 0);
});

test('hideElementInWorkshop moderates non-starter elements cleanly and persists', () => {
  const storage = createMemoryStorage();
  const initial = createInitialWorkshopState();
  const crafted = registerCraftDiscovery(
    initial.elements,
    initial.recipes,
    'Water',
    'Fire',
    {
      name: 'Steam',
      emoji: '💨',
      category: 'Element',
      lore: 'Vapor rising where flame meets tide.',
      source: 'seed',
    },
    100
  );

  const stateWithToken = {
    ...initial,
    elements: crafted.elements,
    recipes: crafted.recipes,
    boardTokens: [
      ...initial.boardTokens,
      { instanceId: 't-steam', elementId: 'steam', name: 'Steam', emoji: '💨', category: 'Element', x: 240, y: 200 },
    ],
  };

  assert.equal(isStarterElement('water'), true);
  assert.equal(isStarterElement('steam'), false);

  // Starter elements stay protected; discovered elements hide cleanly
  const afterStarterAttempt = hideElementInWorkshop(stateWithToken, 'water');
  assert.equal(afterStarterAttempt.hiddenElementIds?.length ?? 0, 0);

  const hiddenState = hideElementInWorkshop(stateWithToken, 'steam');
  assert.deepEqual(hiddenState.hiddenElementIds, ['steam']);
  assert.equal(hiddenState.boardTokens.some((t) => t.elementId === 'steam'), false);
  assert.equal(
    filterDiscoveredElements(hiddenState.elements, '', 'all', hiddenState.hiddenElementIds).some(
      (e) => e.id === 'steam'
    ),
    false
  );

  saveWorkshopState(hiddenState, storage);
  const reloaded = loadWorkshopState(storage);
  assert.deepEqual(reloaded.hiddenElementIds, ['steam']);

  const restored = restoreHiddenElements(reloaded);
  assert.deepEqual(restored.hiddenElementIds, []);
});

test('workshop state persistence recovers safely from corrupted storage', () => {
  const storage = createMemoryStorage();
  const initial = createInitialWorkshopState();
  saveWorkshopState(initial, storage);
  assert.equal(loadWorkshopState(storage).elements.length, 4);

  storage.setItem(WORKSHOP_STORAGE_KEY, '{broken');
  assert.equal(loadWorkshopState(storage).elements.length, 4);
});

test('starter niche packs default to Culinary and preserve Startup and Classic packs cleanly', () => {
  const storage = createMemoryStorage();
  const culinary = createInitialWorkshopState();
  assert.equal(culinary.packId, 'culinary');
  assert.deepEqual(
    culinary.elements.map((e) => e.name),
    ['Dough', 'Tomato', 'Cheese', 'Fire']
  );

  const startup = createInitialWorkshopState('startup');
  assert.equal(startup.packId, 'startup');
  assert.deepEqual(
    startup.elements.map((e) => e.name),
    ['Code', 'Coffee', 'Idea', 'Money']
  );
  assert.equal(isStarterElement('dough'), true);
  assert.equal(isStarterElement('code'), true);
  assert.equal(isStarterElement('water'), true);

  // Legacy classic save without packId infers 'classic'
  const classic = createInitialWorkshopState('classic');
  const legacyClassic = { ...classic };
  delete legacyClassic.packId;
  saveWorkshopState(legacyClassic, storage);
  assert.equal(loadWorkshopState(storage).packId, 'classic');
});

test('fallback Dust outcomes are never cached and stale fallback recipes are purged on load', () => {
  const storage = createMemoryStorage();
  const initial = createInitialWorkshopState('culinary');

  const afterFallback = registerCraftDiscovery(
    initial.elements,
    initial.recipes,
    'Dough',
    'Ice',
    {
      name: 'Dust',
      emoji: '🌫️',
      category: 'Mineral',
      lore: 'Fallback.',
      source: 'fallback',
    },
    100
  );

  // Should never poison local recipe cache with fallback Dust
  assert.equal(afterFallback.recipes.length, 0);
  assert.equal(findCachedRecipe(afterFallback.recipes, 'Dough', 'Ice'), null);

  // Even if legacy storage already had a fallback recipe, loadWorkshopState purges it
  saveWorkshopState(
    {
      ...initial,
      recipes: [
        {
          pairKey: 'dough+ice',
          first: 'Dough',
          second: 'Ice',
          resultName: 'Dust',
          resultEmoji: '🌫️',
          lore: 'Fallback.',
          source: 'fallback',
          createdAt: 50,
        },
      ],
    },
    storage
  );

  const healed = loadWorkshopState(storage);
  assert.equal(healed.recipes.length, 0);
  assert.equal(findCachedRecipe(healed.recipes, 'Dough', 'Ice'), null);
});

test('loadWorkshopState purges poisoned Dust recipes saved under cache/gemini sources while keeping earth+wind Dust', () => {
  const storage = createMemoryStorage();
  const initial = createInitialWorkshopState('classic');

  saveWorkshopState(
    {
      ...initial,
      elements: [
        ...initial.elements,
        {
          id: 'dust',
          name: 'Dust',
          emoji: '🌫️',
          category: 'Mineral',
          lore: 'Poisoned dust.',
          isFirstDiscovery: false,
          discoveredAt: 10,
        },
      ],
      boardTokens: [
        ...initial.boardTokens,
        {
          instanceId: 'tok-dust',
          elementId: 'dust',
          name: 'Dust',
          emoji: '🌫️',
          category: 'Mineral',
          x: 200,
          y: 200,
        },
      ],
      recipes: [
        {
          pairKey: 'cheese+tomato',
          first: 'Cheese',
          second: 'Tomato',
          resultName: 'Dust',
          resultEmoji: '🌫️',
          lore: 'Poisoned cached dust.',
          source: 'cache',
          createdAt: 10,
        },
      ],
    },
    storage
  );

  const healed = loadWorkshopState(storage);
  assert.equal(healed.recipes.length, 0);
  assert.equal(findCachedRecipe(healed.recipes, 'Cheese', 'Tomato'), null);
  assert.equal(healed.elements.some((el) => el.id === 'dust'), false);
  assert.equal(healed.boardTokens.some((tok) => tok.elementId === 'dust'), false);

  // Legitimate earth+wind Dust should remain intact
  saveWorkshopState(
    {
      ...initial,
      recipes: [
        {
          pairKey: 'earth+wind',
          first: 'Earth',
          second: 'Wind',
          resultName: 'Dust',
          resultEmoji: '🌫️',
          lore: 'Fine mineral grains.',
          source: 'seed',
          createdAt: 20,
        },
      ],
    },
    storage
  );
  const legit = loadWorkshopState(storage);
  assert.equal(legit.recipes.length, 1);
  assert.equal(findCachedRecipe(legit.recipes, 'Earth', 'Wind')?.resultName, 'Dust');
});

test('saveWorkshopState and loadWorkshopState strip transient synthesizing tokens so reloads never leave stuck tokens', () => {
  const storage = createMemoryStorage();
  const initial = createInitialWorkshopState('classic');
  const stateWithSynth = {
    ...initial,
    boardTokens: [
      ...initial.boardTokens,
      {
        instanceId: 'tok-synth',
        elementId: 'synthesizing',
        name: 'Water + Fire...',
        emoji: '⏳',
        category: 'Alchemy',
        x: 200,
        y: 200,
        isSynthesizing: true,
      },
    ],
  };

  saveWorkshopState(stateWithSynth, storage);
  const loaded = loadWorkshopState(storage);
  assert.equal(loaded.boardTokens.some((t) => t.isSynthesizing || t.elementId === 'synthesizing'), false);
  assert.equal(loaded.boardTokens.length, 2);

  // Even if raw storage already had a stuck synthesizing token from an older version, loadWorkshopState cleans it
  storage.setItem(WORKSHOP_STORAGE_KEY, JSON.stringify(stateWithSynth));
  const healed = loadWorkshopState(storage);
  assert.equal(healed.boardTokens.some((t) => t.isSynthesizing || t.elementId === 'synthesizing'), false);
});

test('per-pack workshop persistence preserves discoveries across pack switches and selective clear preserves Word Chain storage', () => {
  const storage = createMemoryStorage();
  storage.setItem('ai-craft:word-chain-best:v1', '7');

  const classic = createInitialWorkshopState('classic');
  const classicCrafted = registerCraftDiscovery(
    classic.elements,
    classic.recipes,
    'Fire',
    'Fire',
    {
      name: 'Energy',
      emoji: '⚡',
      category: 'Energy',
      lore: 'Concentrated radiance.',
      source: 'seed',
    },
    100
  );
  saveWorkshopState(
    { ...classic, elements: classicCrafted.elements, recipes: classicCrafted.recipes },
    storage
  );

  // Switch to Culinary and discover Oven
  const culinary = loadPackWorkshopState('culinary', storage);
  assert.equal(culinary.packId, 'culinary');
  assert.equal(culinary.elements.length, 4);
  const culinaryCrafted = registerCraftDiscovery(
    culinary.elements,
    culinary.recipes,
    'Fire',
    'Fire',
    {
      name: 'Oven',
      emoji: '🔥',
      category: 'Kitchen',
      lore: 'Stone hearth.',
      source: 'seed',
    },
    200
  );
  saveWorkshopState(
    { ...culinary, elements: culinaryCrafted.elements, recipes: culinaryCrafted.recipes },
    storage
  );

  // Switching back to Classic restores Energy without wiping it
  const restoredClassic = loadPackWorkshopState('classic', storage);
  assert.equal(restoredClassic.packId, 'classic');
  assert.equal(restoredClassic.elements.some((el) => el.id === 'energy'), true);
  assert.equal(restoredClassic.elements.some((el) => el.id === 'oven'), false);

  // Selective clear removes workshop packs but preserves Word Chain best streak
  clearWorkshopStorage(storage);
  assert.equal(storage.getItem('ai-craft:word-chain-best:v1'), '7');
  assert.equal(loadPackWorkshopState('classic', storage).elements.length, 4);
});


