import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CLASSIC_ALCHEMY_LEVELS,
  CULINARY_KITCHEN_LEVELS,
  getLevelById,
  getLevelTier,
  getPackLevels,
  LEVELS_BY_PACK,
  STARTUP_SIMULATOR_LEVELS,
} from '../data/levels';
import { containsBlockedContent } from './craftCompliance';
import {
  calculateLevelStars,
  clearAllLevelProgressStorage,
  createInitialAllLevelProgress,
  createInitialModeLevelProgress,
  doesWordMatchLevelTarget,
  getModeProgressStats,
  isLevelUnlocked,
  LEVEL_PROGRESS_STORAGE_KEY,
  loadAllLevelProgress,
  recordLevelCompletion,
  saveAllLevelProgress,
} from './levelProgress';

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

test('all 3 modes define 100 explicit, distinct, family-safe handcrafted levels (300 total) with progressive difficulty', () => {
  assert.equal(CLASSIC_ALCHEMY_LEVELS.length, 100);
  assert.equal(CULINARY_KITCHEN_LEVELS.length, 100);
  assert.equal(STARTUP_SIMULATOR_LEVELS.length, 100);

  const packs = ['classic', 'culinary', 'startup'] as const;
  let totalLevels = 0;

  for (const packId of packs) {
    const levels = getPackLevels(packId);
    assert.equal(levels.length, 100, `Expected 100 levels for ${packId}`);
    assert.equal(LEVELS_BY_PACK[packId].length, 100);
    totalLevels += levels.length;

    const seenTargets = new Set<string>();
    for (let i = 0; i < 100; i++) {
      const expectedId = i + 1;
      const lvl = levels[i];
      assert.equal(lvl.id, expectedId, `Non-contiguous level id in ${packId}`);
      assert.ok(lvl.targetName.trim().length > 0, `Empty targetName at ${packId} #${expectedId}`);
      assert.ok(lvl.targetEmoji.trim().length > 0, `Empty targetEmoji at ${packId} #${expectedId}`);
      assert.ok(lvl.hint.trim().length >= 8, `Too-short hint at ${packId} #${expectedId}`);
      assert.ok(lvl.parMoves >= 1, `Invalid parMoves at ${packId} #${expectedId}`);
      assert.equal(
        containsBlockedContent(lvl.targetName),
        false,
        `Blocked targetName "${lvl.targetName}" in ${packId} #${expectedId}`
      );

      const normalizedTarget = lvl.targetName.trim().toLowerCase();
      assert.equal(
        seenTargets.has(normalizedTarget),
        false,
        `Duplicate target "${lvl.targetName}" in ${packId} at level ${expectedId}`
      );
      seenTargets.add(normalizedTarget);
    }

    // Verify progressive parMoves across difficulty tiers
    const avgPar = (start: number, end: number) => {
      const slice = levels.slice(start - 1, end);
      return slice.reduce((sum, lvl) => sum + lvl.parMoves, 0) / slice.length;
    };
    const beginnerAvg = avgPar(1, 15);
    const intermediateAvg = avgPar(16, 40);
    const advancedAvg = avgPar(41, 70);
    const masterAvg = avgPar(71, 100);

    assert.ok(beginnerAvg < intermediateAvg, `${packId}: Beginner par should be lower than Intermediate`);
    assert.ok(intermediateAvg < advancedAvg, `${packId}: Intermediate par should be lower than Advanced`);
    assert.ok(advancedAvg < masterAvg, `${packId}: Advanced par should be lower than Master`);
  }

  assert.equal(totalLevels, 300);
  assert.equal(getLevelTier(1), 'Beginner');
  assert.equal(getLevelTier(15), 'Beginner');
  assert.equal(getLevelTier(16), 'Intermediate');
  assert.equal(getLevelTier(40), 'Intermediate');
  assert.equal(getLevelTier(41), 'Advanced');
  assert.equal(getLevelTier(70), 'Advanced');
  assert.equal(getLevelTier(71), 'Master');
  assert.equal(getLevelTier(100), 'Master');
  assert.equal(getLevelById('culinary', 1)?.targetName, 'Flatbread');
  assert.equal(getLevelById('classic', 1)?.targetName, 'Steam');
  assert.equal(getLevelById('startup', 1)?.targetName, 'App');
  assert.equal(getLevelById('classic', 101), null);
});

test('doesWordMatchLevelTarget normalizes case, punctuation, and safe plurals without breaking words ending in ss or s', () => {
  assert.equal(doesWordMatchLevelTarget('steam', 'Steam'), true);
  assert.equal(doesWordMatchLevelTarget('  Flatbread! ', 'Flatbread'), true);
  assert.equal(doesWordMatchLevelTarget('Flatbreads', 'Flatbread'), true);
  assert.equal(doesWordMatchLevelTarget('Cities', 'City'), true);
  assert.equal(doesWordMatchLevelTarget('Sandwiches', 'Sandwich'), true);
  assert.equal(doesWordMatchLevelTarget('Pizzas', 'Pizza'), true);
  assert.equal(doesWordMatchLevelTarget('Glass', 'Glass'), true);
  assert.equal(doesWordMatchLevelTarget('Gas', 'Gas'), true);
  assert.equal(doesWordMatchLevelTarget('Grass', 'Grass'), true);
  assert.equal(doesWordMatchLevelTarget('Lotus', 'Lotus'), true);
  assert.equal(doesWordMatchLevelTarget('SaaS', 'SaaS'), true);

  // Must NOT mistakenly strip trailing "s" from invariant singular words
  assert.equal(doesWordMatchLevelTarget('Glas', 'Glass'), false);
  assert.equal(doesWordMatchLevelTarget('Ga', 'Gas'), false);
  assert.equal(doesWordMatchLevelTarget('Gras', 'Grass'), false);
  assert.equal(doesWordMatchLevelTarget('Water', 'Steam'), false);
});

test('strict sequential unlocking starts at Level 1, unlocks only N+1, never regresses on replay, and caps at 100', () => {
  let progress = createInitialModeLevelProgress();
  assert.equal(progress.highestUnlockedLevel, 1);
  assert.equal(isLevelUnlocked(progress, 1), true);
  assert.equal(isLevelUnlocked(progress, 2), false);
  assert.equal(isLevelUnlocked(progress, 100), false);
  assert.equal(isLevelUnlocked(progress, 101), false);

  const lvl1 = getLevelById('classic', 1)!;
  const lvl2 = getLevelById('classic', 2)!;
  const lvl100 = getLevelById('classic', 100)!;

  // Complete Level 1 in 4 moves (par 1 -> 1 star) -> unlocks ONLY Level 2
  const r1 = recordLevelCompletion(progress, lvl1, 4, 1000);
  progress = r1.next;
  assert.equal(r1.starsEarned, 1);
  assert.equal(r1.unlockedNextLevel, 2);
  assert.equal(progress.highestUnlockedLevel, 2);
  assert.equal(isLevelUnlocked(progress, 2), true);
  assert.equal(isLevelUnlocked(progress, 3), false);

  // Complete Level 2 in 1 move -> unlocks Level 3
  const r2 = recordLevelCompletion(progress, lvl2, 1, 2000);
  progress = r2.next;
  assert.equal(r2.starsEarned, 3);
  assert.equal(progress.highestUnlockedLevel, 3);

  // Replaying Level 1 with better moves upgrades stars & bestMoves WITHOUT lowering highestUnlockedLevel
  const r1Better = recordLevelCompletion(progress, lvl1, 1, 3000);
  progress = r1Better.next;
  assert.equal(progress.highestUnlockedLevel, 3);
  assert.equal(progress.completedLevels[1].stars, 3);
  assert.equal(progress.completedLevels[1].bestMoves, 1);

  // Replaying Level 1 with worse moves NEVER downgrades saved stars or bestMoves
  const r1Worse = recordLevelCompletion(progress, lvl1, 9, 4000);
  progress = r1Worse.next;
  assert.equal(progress.highestUnlockedLevel, 3);
  assert.equal(progress.completedLevels[1].stars, 3);
  assert.equal(progress.completedLevels[1].bestMoves, 1);

  // Completing Level 100 unlocks Infinite Mastery (Level 101)
  const nearEnd = { highestUnlockedLevel: 100, completedLevels: progress.completedLevels };
  const r100 = recordLevelCompletion(nearEnd, lvl100, lvl100.parMoves, 5000);
  assert.equal(r100.next.highestUnlockedLevel, 101);
  assert.equal(r100.unlockedNextLevel, 101);
  assert.equal(r100.justUnlockedInfiniteMastery, true);
  assert.equal(r100.starsEarned, 3);
  assert.equal(isLevelUnlocked(r100.next, 101), true);
  assert.equal(isLevelUnlocked(r100.next, 102), false);

  // Completing Level 101 unlocks Level 102 and awards Infinite Mastery points
  const r101 = recordLevelCompletion(
    r100.next,
    { id: 101, parMoves: 4, isMasteryChallenge: false, bonusPoints: 100 },
    4,
    6000
  );
  assert.equal(r101.next.highestUnlockedLevel, 102);
  assert.equal(r101.unlockedNextLevel, 102);
  assert.equal(r101.justUnlockedInfiniteMastery, false);
  assert.equal(r101.starsEarned, 3);
  assert.equal(r101.bonusPointsEarned, 250); // 3*50 + 100 par bonus
  assert.equal(r101.next.masteryPoints, 250);

  // Mastery Challenge (every 5th level, e.g. Level 105) awards higher par bonus
  const r105 = recordLevelCompletion(
    { ...r101.next, highestUnlockedLevel: 105 },
    { id: 105, parMoves: 4, isMasteryChallenge: true, bonusPoints: 250 },
    4,
    7000
  );
  assert.equal(r105.next.highestUnlockedLevel, 106);
  assert.equal(r105.bonusPointsEarned, 400); // 3*50 + 250 mastery par bonus
  assert.equal(r105.next.masteryPoints, 650);

  const stats = getModeProgressStats(r105.next);
  assert.equal(stats.classicCompletedCount, 3);
  assert.equal(stats.infiniteCompletedCount, 2);
  assert.equal(stats.completedCount, 5);
  assert.equal(stats.classicStars, 9);
  assert.equal(stats.infiniteStars, 6);
  assert.equal(stats.totalStars, 15);
  assert.equal(stats.masteryPoints, 650);
  assert.equal(calculateLevelStars(1, 1), 3);
  assert.equal(calculateLevelStars(3, 1), 2);
  assert.equal(calculateLevelStars(5, 1), 1);
});

test('level progress saves and loads independently per mode in localStorage and auto-upgrades cleared Level 100 saves', () => {
  const storage = createMemoryStorage();
  const initial = createInitialAllLevelProgress();
  const classicLvl1 = getLevelById('classic', 1)!;
  const culinaryLvl1 = getLevelById('culinary', 1)!;

  initial.classic = recordLevelCompletion(initial.classic, classicLvl1, 1, 1234).next;
  initial.culinary = recordLevelCompletion(initial.culinary, culinaryLvl1, 3, 5678).next;

  assert.equal(saveAllLevelProgress(initial, storage), true);
  assert.ok(storage.getItem(LEVEL_PROGRESS_STORAGE_KEY));

  const loaded = loadAllLevelProgress(storage);
  assert.equal(loaded.classic.highestUnlockedLevel, 2);
  assert.equal(loaded.classic.completedLevels[1].stars, 3);
  assert.equal(loaded.culinary.highestUnlockedLevel, 2);
  assert.equal(loaded.culinary.completedLevels[1].stars, 2);
  assert.equal(loaded.startup.highestUnlockedLevel, 1);
  assert.deepEqual(loaded.startup.completedLevels, {});

  // Legacy save where Level 100 was completed with highestUnlockedLevel capped at 100 should auto-unlock 101
  storage.setItem(
    LEVEL_PROGRESS_STORAGE_KEY,
    JSON.stringify({
      culinary: {
        highestUnlockedLevel: 100,
        completedLevels: { 100: { stars: 3, bestMoves: 10, completedAt: 999 } },
      },
      startup: { highestUnlockedLevel: 1, completedLevels: {} },
      classic: { highestUnlockedLevel: 1, completedLevels: {} },
    })
  );
  const upgraded = loadAllLevelProgress(storage);
  assert.equal(upgraded.culinary.highestUnlockedLevel, 101);

  // Clearing storage resets all 3 modes cleanly back to Level 1 with zero completions
  clearAllLevelProgressStorage(storage);
  assert.equal(storage.getItem(LEVEL_PROGRESS_STORAGE_KEY), null);
  const afterClear = loadAllLevelProgress(storage);
  assert.equal(afterClear.culinary.highestUnlockedLevel, 1);
  assert.equal(afterClear.startup.highestUnlockedLevel, 1);
  assert.equal(afterClear.classic.highestUnlockedLevel, 1);
  assert.deepEqual(afterClear.culinary.completedLevels, {});
  assert.deepEqual(afterClear.startup.completedLevels, {});
  assert.deepEqual(afterClear.classic.completedLevels, {});
});
