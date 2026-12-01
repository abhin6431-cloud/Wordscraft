import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyScoreEventInPlace,
  breakComboInPlace,
  computeDifficultyProfile,
  computeMultiplierFromCombo,
  createInitialScoreState,
  loadVerifiedBestScore,
  saveVerifiedBestScore,
  SCORING_CONSTANTS,
  tickComboTimerInPlace,
} from './scoringEngine';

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
      return map.has(key) ? map.get(key)! : null;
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

test('rejects null, negative, NaN, and duplicate score events safely', () => {
  const state = createInitialScoreState();
  const ring = new Int32Array(8);
  const cursor = { index: 0 };

  assert.equal(applyScoreEventInPlace(null, { eventId: 1, kind: 'orb', rawPoints: 100 }).accepted, false);
  assert.equal(applyScoreEventInPlace(state, null).accepted, false);
  assert.equal(applyScoreEventInPlace(state, { eventId: 1, kind: 'orb', rawPoints: -50 }).accepted, false);
  assert.equal(applyScoreEventInPlace(state, { eventId: 2, kind: 'orb', rawPoints: Number.NaN }).accepted, false);

  const first = applyScoreEventInPlace(state, { eventId: 101, kind: 'orb', rawPoints: 100 }, ring, cursor);
  assert.equal(first.accepted, true);
  assert.equal(first.awardedPoints, 100);

  const duplicate = applyScoreEventInPlace(state, { eventId: 101, kind: 'orb', rawPoints: 100 }, ring, cursor);
  assert.equal(duplicate.accepted, false);
  assert.equal(state.score, 100);
});

test('clamps extreme rawPoints payloads and advances combo multipliers cleanly', () => {
  const state = createInitialScoreState();

  // Clamps rawPoints to MAX_POINTS_PER_EVENT (2500)
  const clamped = applyScoreEventInPlace(state, { eventId: 1, kind: 'orb', rawPoints: 999999 });
  assert.equal(clamped.accepted, true);
  assert.equal(clamped.awardedPoints, SCORING_CONSTANTS.MAX_POINTS_PER_EVENT);

  // Reach combo tier 2x at 4 hits
  for (let id = 2; id <= 4; id++) {
    applyScoreEventInPlace(state, { eventId: id, kind: 'graze', rawPoints: 75 });
  }
  assert.equal(state.comboCount, 4);
  assert.equal(state.multiplier, 2);
  assert.equal(computeMultiplierFromCombo(16), 5);
  assert.equal(computeMultiplierFromCombo(999), 5);
});

test('combo timer decays and resets multiplier without crashing on bad dt', () => {
  const state = createInitialScoreState();
  applyScoreEventInPlace(state, { eventId: 1, kind: 'orb', rawPoints: 100 });
  applyScoreEventInPlace(state, { eventId: 2, kind: 'orb', rawPoints: 100 });
  applyScoreEventInPlace(state, { eventId: 3, kind: 'orb', rawPoints: 100 });
  applyScoreEventInPlace(state, { eventId: 4, kind: 'orb', rawPoints: 100 });
  assert.equal(state.multiplier, 2);

  assert.equal(tickComboTimerInPlace(state, Number.NaN), false);
  assert.equal(tickComboTimerInPlace(state, 1.5), false);
  assert.equal(state.comboCount, 4);

  assert.equal(tickComboTimerInPlace(state, 3.0), true);
  assert.equal(state.comboCount, 0);
  assert.equal(state.multiplier, 1);

  applyScoreEventInPlace(state, { eventId: 5, kind: 'orb', rawPoints: 100 });
  breakComboInPlace(state);
  assert.equal(state.comboCount, 0);
});

test('signed best-score persistence detects tampering and handles corrupted JSON', () => {
  const storage = createMemoryStorage();
  assert.equal(loadVerifiedBestScore(storage), 0);

  assert.equal(saveVerifiedBestScore(4250, storage, 1700000000000), true);
  assert.equal(loadVerifiedBestScore(storage), 4250);

  // Simulate player tampering with bestScore inside storage JSON
  const raw = JSON.parse(storage.getItem(SCORING_CONSTANTS.STORAGE_KEY)!);
  raw.bestScore = 999999;
  storage.setItem(SCORING_CONSTANTS.STORAGE_KEY, JSON.stringify(raw));
  assert.equal(loadVerifiedBestScore(storage), 0);

  // Corrupted JSON never throws
  storage.setItem(SCORING_CONSTANTS.STORAGE_KEY, '{corrupt');
  assert.equal(loadVerifiedBestScore(storage), 0);
});

test('difficulty profile scales smoothly across survival time', () => {
  const early = computeDifficultyProfile(2);
  const mid = computeDifficultyProfile(18);
  const late = computeDifficultyProfile(90);

  assert.equal(early.unlockMine, false);
  assert.equal(early.unlockShrike, false);
  assert.equal(mid.unlockMine, true);
  assert.equal(mid.unlockShrike, true);
  assert.ok(late.speedMultiplier > early.speedMultiplier);
  assert.ok(late.spawnIntervalSeconds < early.spawnIntervalSeconds);
});
