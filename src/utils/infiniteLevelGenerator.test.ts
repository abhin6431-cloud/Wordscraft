import test from 'node:test';
import assert from 'node:assert/strict';
import type { StarterPackId } from '../game/craftEngine';
import {
  buildModeRecipeGraph,
  clearActiveInfiniteSession,
  clearAllInfiniteLevelStorage,
  generateInfiniteLevel,
  getInfiniteLevelStorageKey,
  getTierDifficultySpec,
  loadActiveInfiniteSession,
  loadInfiniteLevelState,
  loadOrGenerateInfiniteLevel,
  loadRecentInfiniteTargets,
  RECENT_INFINITE_TARGETS_LIMIT,
  recordRecentInfiniteTarget,
  resetInfiniteLevelBench,
  resolveInfiniteLevelMerge,
  saveActiveInfiniteSession,
  saveInfiniteLevelState,
  verifyInfiniteLevelSolvable,
} from './infiniteLevelGenerator';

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

const ALL_MODES: StarterPackId[] = ['culinary', 'startup', 'classic'];

test('buildModeRecipeGraph builds mode-scoped acyclic reverse lookup graphs reaching depth >= 5 for all 3 modes', () => {
  for (const mode of ALL_MODES) {
    const graph = buildModeRecipeGraph(mode);
    assert.equal(graph.mode, mode);
    assert.equal(graph.starterIds.size, 4, `${mode} should have 4 base starters`);
    assert.ok(graph.nodes.size >= 45, `${mode} should have rich reachable nodes (got ${graph.nodes.size})`);
    assert.ok(graph.reverseLookup.size >= 40, `${mode} should have reverse lookup entries`);
    assert.ok(graph.maxDepth >= 5, `${mode} should reach depth >= 5 (got ${graph.maxDepth})`);

    // Every reverse edge must strictly decrease minDepth (acyclic DAG guarantee)
    for (const [resultId, edges] of graph.reverseLookup.entries()) {
      const resNode = graph.nodes.get(resultId);
      assert.ok(resNode, `Missing node ${resultId}`);
      for (const edge of edges) {
        const aNode = graph.nodes.get(edge.firstId);
        const bNode = graph.nodes.get(edge.secondId);
        assert.ok(aNode && bNode, `Missing inputs for ${edge.pairKey}`);
        assert.ok(
          aNode.minDepth < resNode.minDepth && bNode.minDepth < resNode.minDepth,
          `${mode}: edge ${edge.pairKey} -> ${resultId} must strictly increase depth`
        );
      }
    }
  }
});

test('getTierDifficultySpec enforces tier scaling and Mastery Challenge +1 decoy on every 5th level', () => {
  const l101 = getTierDifficultySpec(101);
  assert.equal(l101.minSteps, 3);
  assert.equal(l101.maxSteps, 4);
  assert.equal(l101.baseDecoys, 0);
  assert.equal(l101.totalDecoys, 0);
  assert.equal(l101.isMasteryChallenge, false);

  const l105 = getTierDifficultySpec(105);
  assert.equal(l105.isMasteryChallenge, true);
  assert.equal(l105.baseDecoys, 0);
  assert.equal(l105.extraMasteryDecoys, 1);
  assert.equal(l105.totalDecoys, 1);
  assert.equal(l105.bonusPoints, 250);

  const l121 = getTierDifficultySpec(121);
  assert.equal(l121.minSteps, 4);
  assert.equal(l121.maxSteps, 5);
  assert.equal(l121.baseDecoys, 1);
  assert.equal(l121.totalDecoys, 1);
  assert.equal(l121.isMasteryChallenge, false);

  const l125 = getTierDifficultySpec(125);
  assert.equal(l125.isMasteryChallenge, true);
  assert.equal(l125.totalDecoys, 2);

  const l151 = getTierDifficultySpec(151);
  assert.equal(l151.minSteps, 5);
  assert.equal(l151.maxSteps, 6);
  assert.equal(l151.baseDecoys, 2);
  assert.equal(l151.totalDecoys, 2);
  assert.equal(l151.isMasteryChallenge, false);

  const l155 = getTierDifficultySpec(155);
  assert.equal(l155.isMasteryChallenge, true);
  assert.equal(l155.totalDecoys, 3);
});

test('generateInfiniteLevel generates mathematically solvable offline puzzles across all tiers and modes without shortcuts', () => {
  const sampleLevels = [101, 102, 105, 110, 120, 121, 125, 135, 150, 151, 155, 175, 200];

  for (const mode of ALL_MODES) {
    for (const lvlNum of sampleLevels) {
      const level = generateInfiniteLevel(mode, lvlNum, []);
      assert.equal(level.mode, mode);
      assert.equal(level.levelNumber, lvlNum);
      assert.equal(level.isMasteryChallenge, lvlNum % 5 === 0);
      assert.equal(level.parMoves, level.solutionSteps.length);
      assert.ok(level.solutionSteps.length >= 3, `${mode} Lvl ${lvlNum} must require >= 3 steps`);
      assert.ok(level.hint.trim().length > 10, `${mode} Lvl ${lvlNum} must have a helpful hint`);

      // Isolated bench must contain ONLY the starterIngredients
      assert.equal(
        level.benchElements.length,
        level.starterIngredients.length,
        `${mode} Lvl ${lvlNum} benchElements must start strictly equal to starterIngredients`
      );
      assert.equal(
        level.starterIngredients.some((el) => el.id === level.targetId),
        false,
        `${mode} Lvl ${lvlNum}: targetWord must NEVER be in starterIngredients`
      );

      // Decoy count matches tier + mastery spec
      const spec = getTierDifficultySpec(lvlNum);
      assert.equal(
        level.decoyIds.length,
        spec.totalDecoys,
        `${mode} Lvl ${lvlNum} expected ${spec.totalDecoys} decoys, got ${level.decoyIds.length}`
      );

      // Forward simulation proves 100% offline solvability and zero 1-step shortcuts
      assert.equal(
        verifyInfiniteLevelSolvable(level),
        true,
        `${mode} Lvl ${lvlNum} (${level.targetWord}) failed offline solvability verification`
      );
    }
  }
});

test('smart target selection prioritizes undiscovered targets first, then excludes last 15 played when all are discovered', () => {
  for (const mode of ALL_MODES) {
    const graph = buildModeRecipeGraph(mode);
    const allNodeIds = Array.from(graph.nodes.keys());

    // Leave only 1 deep target undiscovered -> generator MUST pick that undiscovered target
    const deepestNode = Array.from(graph.nodes.values())
      .filter((n) => !graph.starterIds.has(n.id) && n.minDepth >= 4)
      .sort((a, b) => b.minDepth - a.minDepth)[0];
    assert.ok(deepestNode, `${mode} should have a deep node`);

    const discoveredExceptOne = allNodeIds.filter((id) => id !== deepestNode.id);
    const targeted = generateInfiniteLevel(mode, 101, discoveredExceptOne);
    assert.equal(
      targeted.targetId,
      deepestNode.id,
      `${mode}: should select the remaining undiscovered multi-step target`
    );

    // When ALL targets are discovered, exclude the last 15 played infinite targets
    const recent15: string[] = [];
    const storage = createMemoryStorage();
    for (let i = 0; i < RECENT_INFINITE_TARGETS_LIMIT; i++) {
      const lvl = generateInfiniteLevel(mode, 101 + i, allNodeIds, {
        recentTargetIds: recent15,
      });
      assert.equal(
        recent15.includes(lvl.targetId),
        false,
        `${mode}: level ${101 + i} repeated target ${lvl.targetId} within last 15 played`
      );
      recent15.push(lvl.targetId);
      recordRecentInfiniteTarget(mode, lvl.targetId, storage);
    }

    const storedRecent = loadRecentInfiniteTargets(mode, storage);
    assert.equal(storedRecent.length, RECENT_INFINITE_TARGETS_LIMIT);

    // Next level must still avoid all 15 recent targets
    const level116 = generateInfiniteLevel(mode, 116, allNodeIds, {
      recentTargetIds: storedRecent,
    });
    assert.equal(
      storedRecent.includes(level116.targetId),
      false,
      `${mode}: level 116 must exclude the last 15 played targets`
    );
  }
});

test('persistence saves under ${mode}_infinite_level_${levelNumber}, resumes cleanly, and resets isolated bench', () => {
  const storage = createMemoryStorage();

  const created = loadOrGenerateInfiniteLevel('culinary', 101, [], storage);
  const expectedKey = getInfiniteLevelStorageKey('culinary', 101);
  assert.equal(expectedKey, 'culinary_infinite_level_101');
  assert.ok(storage.getItem(expectedKey), 'Expected localStorage entry at exact key');

  // Simulate an offline merge step on the isolated bench and persist progress
  const step0 = created.solutionSteps[0];
  const merged = resolveInfiniteLevelMerge('culinary', step0.firstName, step0.secondName);
  assert.ok(merged, 'First solution step must resolve offline');
  assert.equal(merged.id, step0.resultId);

  const progressed = {
    ...created,
    moves: 1,
    benchElements: [
      ...created.benchElements,
      {
        id: merged.id,
        name: merged.name,
        emoji: merged.emoji,
        category: merged.category,
        lore: merged.meaning,
        isFirstDiscovery: false,
        discoveredAt: 999,
      },
    ],
  };
  assert.equal(saveInfiniteLevelState(progressed, storage), true);

  // Reloading should return the exact saved in-progress state (not regenerate)
  const resumed = loadInfiniteLevelState('culinary', 101, storage);
  assert.ok(resumed);
  assert.equal(resumed.targetId, created.targetId);
  assert.equal(resumed.moves, 1);
  assert.equal(resumed.benchElements.length, created.starterIngredients.length + 1);

  const resumedViaOrGen = loadOrGenerateInfiniteLevel('culinary', 101, ['pizza'], storage);
  assert.equal(resumedViaOrGen.moves, 1);
  assert.equal(resumedViaOrGen.targetId, created.targetId);

  // Resetting bench restores ONLY starterIngredients and moves=0 while keeping the same puzzle
  const reset = resetInfiniteLevelBench(resumed);
  assert.equal(reset.moves, 0);
  assert.equal(reset.targetId, created.targetId);
  assert.equal(reset.benchElements.length, created.starterIngredients.length);

  // Active session pointer save/load/clear
  saveActiveInfiniteSession({ mode: 'culinary', levelNumber: 101 }, storage);
  assert.deepEqual(loadActiveInfiniteSession(storage), { mode: 'culinary', levelNumber: 101 });
  clearActiveInfiniteSession(storage);
  assert.equal(loadActiveInfiniteSession(storage), null);
});

test('clearAllInfiniteLevelStorage clears all mode infinite levels, recent targets, and active session without touching unrelated keys', () => {
  const storage = createMemoryStorage();
  storage.setItem('unrelated_setting', 'keep-me');

  loadOrGenerateInfiniteLevel('culinary', 101, [], storage);
  loadOrGenerateInfiniteLevel('startup', 105, [], storage);
  loadOrGenerateInfiniteLevel('classic', 122, [], storage);
  recordRecentInfiniteTarget('culinary', 'pizza', storage);
  recordRecentInfiniteTarget('startup', 'unicorn', storage);
  recordRecentInfiniteTarget('classic', 'phoenix', storage);
  saveActiveInfiniteSession({ mode: 'startup', levelNumber: 105 }, storage);

  clearAllInfiniteLevelStorage(storage);

  assert.equal(loadInfiniteLevelState('culinary', 101, storage), null);
  assert.equal(loadInfiniteLevelState('startup', 105, storage), null);
  assert.equal(loadInfiniteLevelState('classic', 122, storage), null);
  assert.deepEqual(loadRecentInfiniteTargets('culinary', storage), []);
  assert.deepEqual(loadRecentInfiniteTargets('startup', storage), []);
  assert.deepEqual(loadRecentInfiniteTargets('classic', storage), []);
  assert.equal(loadActiveInfiniteSession(storage), null);
  assert.equal(storage.getItem('unrelated_setting'), 'keep-me');
});
