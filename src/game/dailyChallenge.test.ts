import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildShareableScoreText,
  createDailyChallengeProgress,
  DAILY_CHALLENGE_STORAGE_KEY,
  getDailyChallengeForDate,
  loadDailyChallengeProgress,
  recordChallengeMove,
  saveDailyChallengeProgress,
} from './dailyChallenge';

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

test('getDailyChallengeForDate is deterministic per pack and date', () => {
  const firstCall = getDailyChallengeForDate('culinary', '2026-11-14');
  const secondCall = getDailyChallengeForDate('culinary', '2026-11-14');
  assert.deepEqual(firstCall, secondCall);

  const startupTarget = getDailyChallengeForDate('startup', '2026-11-14');
  const classicTarget = getDailyChallengeForDate('classic', '2026-11-14');
  assert.ok(startupTarget.name.length > 0);
  assert.ok(classicTarget.name.length > 0);
});

test('recordChallengeMove tracks new, repeat, target moves and freezes once solved', () => {
  const initial = createDailyChallengeProgress('culinary', '2026-11-14', {
    name: 'Pizza',
    emoji: '🍕',
    hint: 'Flatbread + Cheese',
    parMoves: 2,
  });

  const step1 = recordChallengeMove(initial, 'Flatbread', true, 100);
  assert.equal(step1.justSolved, false);
  assert.equal(step1.progress.moves, 1);
  assert.deepEqual(step1.progress.moveHistory, ['new']);

  const step2 = recordChallengeMove(step1.progress, 'Flatbread', false, 150);
  assert.equal(step2.justSolved, false);
  assert.equal(step2.progress.moves, 2);
  assert.deepEqual(step2.progress.moveHistory, ['new', 'repeat']);

  const step3 = recordChallengeMove(step2.progress, 'pizza', true, 200);
  assert.equal(step3.justSolved, true);
  assert.equal(step3.progress.moves, 3);
  assert.equal(step3.progress.solvedAt, 200);
  assert.deepEqual(step3.progress.moveHistory, ['new', 'repeat', 'target']);

  // Further crafts after solving do not increment moves
  const step4 = recordChallengeMove(step3.progress, 'Soup', true, 300);
  assert.equal(step4.justSolved, false);
  assert.equal(step4.progress.moves, 3);
});

test('buildShareableScoreText formats 5-wide emoji rows cleanly', () => {
  const base = createDailyChallengeProgress('classic', '2026-11-14', {
    name: 'Vampire',
    emoji: '🧛',
    hint: 'Human + Night',
    parMoves: 6,
  });

  const populated = {
    ...base,
    moves: 6,
    moveHistory: ['new', 'repeat', 'new', 'new', 'repeat', 'target'] as const,
    solvedAt: 999,
  };

  const text = buildShareableScoreText({
    ...populated,
    moveHistory: [...populated.moveHistory],
  });

  assert.match(text, /AI Craft Daily \(2026-11-14\)/);
  assert.match(text, /Target: 🧛 Vampire/);
  assert.match(text, /Solved in 6 moves/);
  assert.match(text, /🟩🟨🟩🟩🟨\n🎯/);
});

test('daily challenge storage resets on pack switch or date rollover', () => {
  const storage = createMemoryStorage();
  const initial = createDailyChallengeProgress('culinary', '2026-11-14');
  const progressed = recordChallengeMove(initial, 'Flatbread', true, 123).progress;
  saveDailyChallengeProgress(progressed, storage);

  const reloadedSame = loadDailyChallengeProgress('culinary', '2026-11-14', storage);
  assert.equal(reloadedSame.moves, 1);

  const rolledDate = loadDailyChallengeProgress('culinary', '2026-11-15', storage);
  assert.equal(rolledDate.moves, 0);

  const switchedPack = loadDailyChallengeProgress('startup', '2026-11-14', storage);
  assert.equal(switchedPack.moves, 0);
  assert.equal(switchedPack.packId, 'startup');

  storage.setItem(DAILY_CHALLENGE_STORAGE_KEY, '{bad-json');
  assert.equal(loadDailyChallengeProgress('culinary', '2026-11-14', storage).moves, 0);
});
