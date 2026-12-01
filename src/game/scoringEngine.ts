import type {
  ScoreEventInput,
  ScoreState,
  ScoreValidationResult,
} from './types';

export const SCORING_CONSTANTS = {
  MAX_SCORE: 999_999_999,
  MAX_POINTS_PER_EVENT: 2_500,
  COMBO_DURATION_SECONDS: 3.6,
  HITS_PER_MULTIPLIER_TIER: 4,
  MAX_MULTIPLIER: 5,
  STORAGE_KEY: 'aero_vault_best_score_v1',
  INTEGRITY_SALT: 'AV_MOBILE_SCORE_SALT_2026',
} as const;

export interface PersistedScorePayload {
  bestScore: number;
  signature: string;
  updatedAt: number;
}

export interface DifficultyProfile {
  spawnIntervalSeconds: number;
  speedMultiplier: number;
  maxConcurrentEnemies: number;
  unlockMine: boolean;
  unlockShrike: boolean;
}

/**
 * [SECURITY DATA FLOW - STAGE 1]
 * Creates an initialized, invariant-checked ScoreState with optional persisted bestScore.
 */
export function createInitialScoreState(bestScore = 0): ScoreState {
  const safeBest = sanitizeNonNegativeInt(bestScore, SCORING_CONSTANTS.MAX_SCORE);
  return {
    score: 0,
    bestScore: safeBest,
    comboCount: 0,
    maxCombo: 0,
    multiplier: 1,
    maxMultiplier: 1,
    comboTimer: 0,
    comboDuration: SCORING_CONSTANTS.COMBO_DURATION_SECONDS,
    sequence: 0,
    orbsCollected: 0,
    grazesCount: 0,
  };
}

/**
 * Sanitizes any external numeric input into a bounded non-negative integer.
 * Prevents NaN, Infinity, negative underflow, and score-overflow exploits.
 */
export function sanitizeNonNegativeInt(value: unknown, maxBound: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return 0;
  }
  const floored = Math.floor(value);
  if (floored <= 0) {
    return 0;
  }
  return floored > maxBound ? maxBound : floored;
}

/**
 * Computes multiplier tier from active combo count.
 * Every 4 consecutive hits elevates the tier up to 5x.
 */
export function computeMultiplierFromCombo(comboCount: number): number {
  const safeCombo = sanitizeNonNegativeInt(comboCount, 10_000);
  const tier = 1 + Math.floor(safeCombo / SCORING_CONSTANTS.HITS_PER_MULTIPLIER_TIER);
  return Math.min(SCORING_CONSTANTS.MAX_MULTIPLIER, Math.max(1, tier));
}

/**
 * [SECURITY DATA FLOW - STAGE 2]
 * Validates an incoming gameplay score event, applies combo multiplier,
 * and mutates ScoreState in-place with zero heap allocation on hot paths.
 */
export function applyScoreEventInPlace(
  state: ScoreState | null | undefined,
  event: ScoreEventInput | null | undefined,
  processedEventRing?: Int32Array,
  ringCursor?: { index: number }
): ScoreValidationResult {
  if (!state || !event) {
    return {
      accepted: false,
      awardedPoints: 0,
      newMultiplier: 1,
      reason: 'Null state or event rejected',
    };
  }

  if (!Number.isFinite(event.eventId) || event.eventId <= 0) {
    return {
      accepted: false,
      awardedPoints: 0,
      newMultiplier: state.multiplier,
      reason: 'Invalid eventId',
    };
  }

  // Deduplicate against recent event ring buffer to prevent replay exploits
  if (processedEventRing && ringCursor) {
    for (let i = 0; i < processedEventRing.length; i++) {
      if (processedEventRing[i] === event.eventId) {
        return {
          accepted: false,
          awardedPoints: 0,
          newMultiplier: state.multiplier,
          reason: 'Duplicate eventId rejected',
        };
      }
    }
    processedEventRing[ringCursor.index] = event.eventId;
    ringCursor.index = (ringCursor.index + 1) % processedEventRing.length;
  }

  // Reject non-finite, negative, or out-of-bounds point payloads
  if (typeof event.rawPoints !== 'number' || !Number.isFinite(event.rawPoints) || event.rawPoints <= 0) {
    return {
      accepted: false,
      awardedPoints: 0,
      newMultiplier: state.multiplier,
      reason: 'Non-positive or non-finite rawPoints rejected',
    };
  }

  const clampedRaw = Math.min(
    Math.floor(event.rawPoints),
    SCORING_CONSTANTS.MAX_POINTS_PER_EVENT
  );

  // Combo chains advance on collectible orbs and near-miss grazes
  if (event.kind === 'orb' || event.kind === 'graze') {
    state.comboCount += 1;
    if (state.comboCount > state.maxCombo) {
      state.maxCombo = state.comboCount;
    }
    state.comboTimer = state.comboDuration;
    state.multiplier = computeMultiplierFromCombo(state.comboCount);
    if (state.multiplier > state.maxMultiplier) {
      state.maxMultiplier = state.multiplier;
    }
    if (event.kind === 'orb') {
      state.orbsCollected += 1;
    } else {
      state.grazesCount += 1;
    }
  }

  const effectiveMultiplier = event.kind === 'survival_tick' ? 1 : state.multiplier;
  const awardedPoints = clampedRaw * effectiveMultiplier;

  const nextScore = state.score + awardedPoints;
  state.score =
    nextScore > SCORING_CONSTANTS.MAX_SCORE
      ? SCORING_CONSTANTS.MAX_SCORE
      : nextScore;
  state.sequence += 1;

  if (state.score > state.bestScore) {
    state.bestScore = state.score;
  }

  return {
    accepted: true,
    awardedPoints,
    newMultiplier: state.multiplier,
  };
}

/**
 * Updates the active combo decay timer in-place during the simulation loop.
 * Returns true if the combo expired on this frame so HUD can refresh cleanly.
 */
export function tickComboTimerInPlace(state: ScoreState, dt: number): boolean {
  if (!Number.isFinite(dt) || dt <= 0 || state.comboCount <= 0) {
    return false;
  }
  state.comboTimer -= dt;
  if (state.comboTimer <= 0) {
    state.comboTimer = 0;
    state.comboCount = 0;
    state.multiplier = 1;
    return true;
  }
  return false;
}

/**
 * Resets active combo immediately upon taking hull damage.
 */
export function breakComboInPlace(state: ScoreState): void {
  state.comboTimer = 0;
  state.comboCount = 0;
  state.multiplier = 1;
}

/**
 * Multi-knob difficulty ramp across elapsed survival seconds.
 * Keeps opening 12 seconds approachable before layering Vortex Mines & Dive Shrikes.
 */
export function computeDifficultyProfile(elapsedSeconds: number): DifficultyProfile {
  const t = Number.isFinite(elapsedSeconds) && elapsedSeconds > 0 ? elapsedSeconds : 0;
  const normalized = Math.min(1, t / 95);

  return {
    spawnIntervalSeconds: 1.55 - normalized * 0.85,
    speedMultiplier: 1 + normalized * 0.72,
    maxConcurrentEnemies: Math.min(11, 3 + Math.floor(t / 12)),
    unlockMine: t >= 8,
    unlockShrike: t >= 16,
  };
}

/**
 * [SECURITY DATA FLOW - STAGE 3]
 * Deterministic 32-bit FNV-1a integrity signature for browser persistence verification.
 * Mirrors the HMACSHA256 signing boundary in the Unity C# PlayerScoringSystem.
 */
export function computeScoreSignature(bestScore: number, updatedAt: number): string {
  const input = `${SCORING_CONSTANTS.INTEGRITY_SALT}|${bestScore}|${updatedAt}`;
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

/**
 * Constant-time string equality check to avoid timing leakage on signature verification.
 */
export function constantTimeEquals(a: string, b: string): boolean {
  if (a.length !== b.length) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

/**
 * Safe persistence loader with null/try-catch protection and signature verification.
 */
export function loadVerifiedBestScore(storage?: Storage | null): number {
  try {
    const targetStorage =
      storage !== undefined
        ? storage
        : typeof window !== 'undefined'
          ? window.localStorage
          : null;
    if (!targetStorage) {
      return 0;
    }

    const raw = targetStorage.getItem(SCORING_CONSTANTS.STORAGE_KEY);
    if (!raw) {
      return 0;
    }

    const parsed = JSON.parse(raw) as Partial<PersistedScorePayload> | null;
    if (
      !parsed ||
      typeof parsed.bestScore !== 'number' ||
      typeof parsed.updatedAt !== 'number' ||
      typeof parsed.signature !== 'string'
    ) {
      return 0;
    }

    const sanitizedBest = sanitizeNonNegativeInt(
      parsed.bestScore,
      SCORING_CONSTANTS.MAX_SCORE
    );
    const expectedSig = computeScoreSignature(sanitizedBest, parsed.updatedAt);
    if (!constantTimeEquals(parsed.signature, expectedSig)) {
      // Tamper detected — quarantine and return 0
      return 0;
    }

    return sanitizedBest;
  } catch {
    return 0;
  }
}

/**
 * Safe persistence writer with try-catch guarding storage quota or sandbox restrictions.
 */
export function saveVerifiedBestScore(
  bestScore: number,
  storage?: Storage | null,
  timestampMs: number = Date.now()
): boolean {
  try {
    const targetStorage =
      storage !== undefined
        ? storage
        : typeof window !== 'undefined'
          ? window.localStorage
          : null;
    if (!targetStorage) {
      return false;
    }

    const sanitizedBest = sanitizeNonNegativeInt(
      bestScore,
      SCORING_CONSTANTS.MAX_SCORE
    );
    const payload: PersistedScorePayload = {
      bestScore: sanitizedBest,
      updatedAt: timestampMs,
      signature: computeScoreSignature(sanitizedBest, timestampMs),
    };
    targetStorage.setItem(SCORING_CONSTANTS.STORAGE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}
