import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ACTIVE_LEVEL_TUTORIAL_STEPS,
  computeSpotlightLayout,
  CRAFTING_TUTORIAL_STEPS,
  getTutorialStorageKey,
  hasSeenTutorial,
  HOME_TUTORIAL_STEPS,
  LEVELS_TUTORIAL_STEPS,
  markTutorialSeen,
  resetTutorialSeen,
  TUTORIAL_STORAGE_KEY,
  WORD_CHAIN_TUTORIAL_STEPS,
} from './spotlightTutorial';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? (map.get(key) ?? null) : null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
  };
}

test('tutorial step definitions match required counts and action gates across all tours', () => {
  assert.equal(HOME_TUTORIAL_STEPS.length, 4);
  assert.equal(HOME_TUTORIAL_STEPS[0].interaction, 'info');
  assert.equal(HOME_TUTORIAL_STEPS[1].interaction, 'info');
  assert.equal(HOME_TUTORIAL_STEPS[2].interaction, 'info');
  assert.equal(HOME_TUTORIAL_STEPS[3].interaction, 'action');

  assert.equal(WORD_CHAIN_TUTORIAL_STEPS.length, 4);
  assert.equal(WORD_CHAIN_TUTORIAL_STEPS[0].interaction, 'info');
  assert.equal(WORD_CHAIN_TUTORIAL_STEPS[1].interaction, 'info');
  assert.equal(WORD_CHAIN_TUTORIAL_STEPS[2].interaction, 'info');
  assert.equal(WORD_CHAIN_TUTORIAL_STEPS[3].interaction, 'action');

  assert.equal(CRAFTING_TUTORIAL_STEPS.length, 3);
  assert.equal(CRAFTING_TUTORIAL_STEPS[0].interaction, 'info');
  assert.equal(CRAFTING_TUTORIAL_STEPS[1].interaction, 'info');
  assert.equal(CRAFTING_TUTORIAL_STEPS[2].interaction, 'info');

  assert.equal(LEVELS_TUTORIAL_STEPS.length, 4);
  assert.equal(LEVELS_TUTORIAL_STEPS[0].interaction, 'info');
  assert.equal(LEVELS_TUTORIAL_STEPS[1].interaction, 'info');
  assert.equal(LEVELS_TUTORIAL_STEPS[2].interaction, 'info');
  assert.equal(LEVELS_TUTORIAL_STEPS[3].interaction, 'action');

  assert.equal(ACTIVE_LEVEL_TUTORIAL_STEPS.length, 2);
  assert.equal(ACTIVE_LEVEL_TUTORIAL_STEPS[0].interaction, 'info');
  assert.equal(ACTIVE_LEVEL_TUTORIAL_STEPS[1].interaction, 'info');
});

test('tutorial localStorage persistence tracks and resets each tour independently', () => {
  const storage = createMemoryStorage();

  assert.equal(hasSeenTutorial('home', storage), false);
  assert.equal(hasSeenTutorial('word-chain', storage), false);
  assert.equal(hasSeenTutorial('crafting', storage), false);
  assert.equal(hasSeenTutorial('levels', storage), false);
  assert.equal(hasSeenTutorial('active-level', storage), false);

  markTutorialSeen('home', storage);
  assert.equal(hasSeenTutorial('home', storage), true);
  assert.equal(storage.getItem(TUTORIAL_STORAGE_KEY), '1');
  assert.equal(storage.getItem(getTutorialStorageKey('home')), '1');
  assert.equal(hasSeenTutorial('word-chain', storage), false);
  assert.equal(hasSeenTutorial('levels', storage), false);

  markTutorialSeen('word-chain', storage);
  markTutorialSeen('crafting', storage);
  markTutorialSeen('levels', storage);
  markTutorialSeen('active-level', storage);
  assert.equal(hasSeenTutorial('word-chain', storage), true);
  assert.equal(hasSeenTutorial('crafting', storage), true);
  assert.equal(hasSeenTutorial('levels', storage), true);
  assert.equal(hasSeenTutorial('active-level', storage), true);

  resetTutorialSeen('levels', storage);
  assert.equal(hasSeenTutorial('levels', storage), false);
  assert.equal(hasSeenTutorial('home', storage), true);

  resetTutorialSeen(undefined, storage);
  assert.equal(hasSeenTutorial('home', storage), false);
  assert.equal(hasSeenTutorial('crafting', storage), false);
  assert.equal(hasSeenTutorial('levels', storage), false);
  assert.equal(hasSeenTutorial('active-level', storage), false);
});

test('computeSpotlightLayout clamps mobile tooltip at least 16px from screen edges and flips above bottom targets', () => {
  // Mobile 390x844, target near left edge at top
  const topLeft = computeSpotlightLayout(
    { top: 40, left: 10, width: 120, height: 48 },
    { width: 390, height: 844 },
    170,
    8,
    16
  );
  assert.equal(topLeft.tooltip.placement, 'below');
  assert.ok(topLeft.tooltip.left >= 16, 'tooltip left edge >= 16px');
  assert.ok(
    topLeft.tooltip.left + topLeft.tooltip.width <= 390 - 16,
    'tooltip right edge <= viewport - 16px'
  );

  // Mobile 390x844, target near right edge at bottom (like input bar or CTA)
  const bottomRight = computeSpotlightLayout(
    { top: 760, left: 260, width: 118, height: 44 },
    { width: 390, height: 844 },
    170,
    6,
    16
  );
  assert.equal(bottomRight.tooltip.placement, 'above');
  assert.ok(bottomRight.tooltip.left >= 16, 'tooltip left edge >= 16px');
  assert.ok(
    bottomRight.tooltip.left + bottomRight.tooltip.width <= 390 - 16,
    'tooltip right edge <= viewport - 16px'
  );
  assert.ok(
    bottomRight.tooltip.top + 170 <= bottomRight.spotlight.top,
    'tooltip sits cleanly above bottom spotlight'
  );
});

test('computeSpotlightLayout places tooltip to the left of a tall desktop right sidebar without overlap', () => {
  const sidebar = computeSpotlightLayout(
    { top: 170, left: 1080, width: 360, height: 685 },
    { width: 1440, height: 900 },
    176,
    4,
    16
  );

  assert.equal(sidebar.tooltip.placement, 'left');
  assert.ok(
    sidebar.tooltip.left + sidebar.tooltip.width <= sidebar.spotlight.left - 10,
    'tooltip right edge stays cleanly to the left of the glowing sidebar cutout'
  );
  assert.ok(sidebar.tooltip.top >= 16, 'tooltip top stays within viewport');
});
