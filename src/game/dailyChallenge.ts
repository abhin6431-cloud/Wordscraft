import {
  DEFAULT_STARTER_PACK_ID,
  normalizeElementId,
  type StarterPackId,
} from './craftEngine';

export type ChallengeMoveKind = 'new' | 'repeat' | 'target';

export interface DailyChallengeTarget {
  name: string;
  emoji: string;
  hint: string;
  parMoves: number;
}

export interface DailyChallengeProgress {
  dateKey: string;
  packId: StarterPackId;
  targetName: string;
  targetEmoji: string;
  hint: string;
  parMoves: number;
  moves: number;
  moveHistory: ChallengeMoveKind[];
  solvedAt: number | null;
}

export const DAILY_CHALLENGE_STORAGE_KEY = 'ai_craft_daily_v1';

export const DAILY_TARGETS_BY_PACK: Record<StarterPackId, DailyChallengeTarget[]> = {
  culinary: [
    {
      name: 'Pizza',
      emoji: '🍕',
      hint: 'Shape Dough + Tomato into Flatbread, then top with Cheese.',
      parMoves: 2,
    },
    {
      name: 'Lasagna',
      emoji: '🍝',
      hint: 'Simmer Tomato + Fire into Sauce, then layer with Cheese.',
      parMoves: 2,
    },
    {
      name: 'Toast',
      emoji: '🥪',
      hint: 'Bake Dough + Fire into Bread, then melt with Cheese.',
      parMoves: 2,
    },
    {
      name: 'Banquet',
      emoji: '🍽️',
      hint: 'Create an Oven (Fire + Fire) and bake a Pizza inside.',
      parMoves: 4,
    },
  ],
  startup: [
    {
      name: 'Unicorn',
      emoji: '🦄',
      hint: 'Combine Code + Coffee into an App, then combine App + Money.',
      parMoves: 2,
    },
    {
      name: 'IPO',
      emoji: '📈',
      hint: 'Pair Idea + Money into a Startup, then raise more Money.',
      parMoves: 2,
    },
    {
      name: 'Platform',
      emoji: '🌐',
      hint: 'Build an App (Code + Coffee) and expand it with a new Idea.',
      parMoves: 2,
    },
  ],
  classic: [
    {
      name: 'Vampire',
      emoji: '🧛',
      hint: 'Grow Life in Swamp, form a Human (Life + Earth), and meet Night (Fire + Smoke).',
      parMoves: 6,
    },
    {
      name: 'Steam',
      emoji: '💨',
      hint: 'Combine Water and Fire.',
      parMoves: 1,
    },
    {
      name: 'Prism',
      emoji: '🌈',
      hint: 'Forge Glass (Lava + Wind) and refract Lightning (Energy + Water).',
      parMoves: 5,
    },
  ],
};

export function getTodayDateKey(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getDailyChallengeForDate(
  packId: StarterPackId = DEFAULT_STARTER_PACK_ID,
  dateKey: string = getTodayDateKey()
): DailyChallengeTarget {
  const pool = DAILY_TARGETS_BY_PACK[packId] ?? DAILY_TARGETS_BY_PACK[DEFAULT_STARTER_PACK_ID];
  const parsed = dateKey.split('-').map((part) => Number.parseInt(part, 10));
  const dayNumber =
    parsed.length === 3 && parsed.every((n) => Number.isFinite(n))
      ? parsed[0] * 372 + parsed[1] * 31 + parsed[2]
      : 0;
  // Use deterministic rotation offset so index 0 ("Pizza" / "Unicorn" / "Vampire") aligns cleanly
  const index = Math.abs(dayNumber) % pool.length;
  return pool[index];
}

export function createDailyChallengeProgress(
  packId: StarterPackId = DEFAULT_STARTER_PACK_ID,
  dateKey: string = getTodayDateKey(),
  targetOverride?: DailyChallengeTarget
): DailyChallengeProgress {
  const target = targetOverride ?? getDailyChallengeForDate(packId, dateKey);
  return {
    dateKey,
    packId,
    targetName: target.name,
    targetEmoji: target.emoji,
    hint: target.hint,
    parMoves: target.parMoves,
    moves: 0,
    moveHistory: [],
    solvedAt: null,
  };
}

export function recordChallengeMove(
  progress: DailyChallengeProgress,
  craftedName: string,
  isNewElement: boolean,
  timestampMs: number = Date.now()
): { progress: DailyChallengeProgress; justSolved: boolean } {
  if (progress.solvedAt !== null) {
    return { progress, justSolved: false };
  }

  const matched =
    normalizeElementId(craftedName) === normalizeElementId(progress.targetName);
  const step: ChallengeMoveKind = matched
    ? 'target'
    : isNewElement
      ? 'new'
      : 'repeat';

  return {
    progress: {
      ...progress,
      moves: progress.moves + 1,
      moveHistory: [...progress.moveHistory, step],
      solvedAt: matched ? timestampMs : null,
    },
    justSolved: matched,
  };
}

export function buildShareableScoreText(progress: DailyChallengeProgress): string {
  const glyphForMove = (kind: ChallengeMoveKind): string =>
    kind === 'target' ? '🎯' : kind === 'new' ? '🟩' : '🟨';

  const glyphs = progress.moveHistory.map(glyphForMove);
  const rows: string[] = [];
  for (let i = 0; i < glyphs.length; i += 5) {
    rows.push(glyphs.slice(i, i + 5).join(''));
  }

  const statusLine =
    progress.solvedAt !== null
      ? `Solved in ${progress.moves} ${progress.moves === 1 ? 'move' : 'moves'}`
      : `${progress.moves} ${progress.moves === 1 ? 'move' : 'moves'} in progress`;

  return [
    `AI Craft Daily (${progress.dateKey})`,
    `Target: ${progress.targetEmoji} ${progress.targetName}`,
    statusLine,
    rows.length > 0 ? '' : undefined,
    ...rows,
  ]
    .filter((line): line is string => line !== undefined)
    .join('\n');
}

export function loadDailyChallengeProgress(
  packId: StarterPackId,
  dateKey: string = getTodayDateKey(),
  storage?: Storage | null
): DailyChallengeProgress {
  try {
    const target =
      storage !== undefined
        ? storage
        : typeof window !== 'undefined'
          ? window.localStorage
          : null;
    if (!target) {
      return createDailyChallengeProgress(packId, dateKey);
    }
    const raw = target.getItem(DAILY_CHALLENGE_STORAGE_KEY);
    if (!raw) {
      return createDailyChallengeProgress(packId, dateKey);
    }
    const parsed = JSON.parse(raw) as Partial<DailyChallengeProgress> | null;
    if (
      !parsed ||
      parsed.dateKey !== dateKey ||
      parsed.packId !== packId ||
      typeof parsed.targetName !== 'string' ||
      !Array.isArray(parsed.moveHistory)
    ) {
      return createDailyChallengeProgress(packId, dateKey);
    }
    return {
      dateKey: parsed.dateKey,
      packId,
      targetName: parsed.targetName,
      targetEmoji: typeof parsed.targetEmoji === 'string' ? parsed.targetEmoji : '🎯',
      hint: typeof parsed.hint === 'string' ? parsed.hint : '',
      parMoves: typeof parsed.parMoves === 'number' ? parsed.parMoves : 3,
      moves: typeof parsed.moves === 'number' ? parsed.moves : parsed.moveHistory.length,
      moveHistory: parsed.moveHistory.filter(
        (m): m is ChallengeMoveKind => m === 'new' || m === 'repeat' || m === 'target'
      ),
      solvedAt: typeof parsed.solvedAt === 'number' ? parsed.solvedAt : null,
    };
  } catch {
    return createDailyChallengeProgress(packId, dateKey);
  }
}

export function saveDailyChallengeProgress(
  progress: DailyChallengeProgress,
  storage?: Storage | null
): boolean {
  try {
    const target =
      storage !== undefined
        ? storage
        : typeof window !== 'undefined'
          ? window.localStorage
          : null;
    if (!target) return false;
    target.setItem(DAILY_CHALLENGE_STORAGE_KEY, JSON.stringify(progress));
    return true;
  } catch {
    return false;
  }
}
