import { type FC } from 'react';
import { ArrowRight, Crown, Infinity as InfinityIcon, Layers, RotateCcw, Sparkles, Star, Trophy, X } from 'lucide-react';
import type { GameLevel } from '../data/levels';
import { STARTER_PACKS, type StarterPackId } from '../game/craftEngine';

interface LevelCompleteModalProps {
  packId: StarterPackId;
  level: GameLevel;
  moves: number;
  starsEarned: 1 | 2 | 3;
  isModeMastered: boolean;
  justUnlockedInfiniteMastery?: boolean;
  isInfiniteMastery?: boolean;
  isMasteryChallenge?: boolean;
  bonusPointsEarned?: number;
  onNextLevel: () => void;
  onReplayLevel: () => void;
  onOpenAllLevels: () => void;
  onExitToFreePlay: () => void;
}

export const LevelCompleteModal: FC<LevelCompleteModalProps> = ({
  packId,
  level,
  moves,
  starsEarned,
  isModeMastered,
  justUnlockedInfiniteMastery = false,
  isInfiniteMastery = false,
  isMasteryChallenge = false,
  bonusPointsEarned = 0,
  onNextLevel,
  onReplayLevel,
  onOpenAllLevels,
  onExitToFreePlay,
}) => {
  const packLabel = STARTER_PACKS[packId]?.label ?? 'Workshop';
  const showInfiniteUnlock = isModeMastered || justUnlockedInfiniteMastery;
  const hitPar = moves <= level.parMoves;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="level-complete-title"
      data-testid="level-complete-modal"
      className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#0B0F17]/75"
    >
      <div className="w-full max-w-sm rounded-xl bg-[#181F2C] border border-[#F4EFE6]/15 p-5 sm:p-6 shadow-[0_24px_60px_rgba(0,0,0,0.65)]">
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#FBBF24]">
              {showInfiniteUnlock ? (
                <Trophy className="w-3.5 h-3.5 shrink-0" />
              ) : isMasteryChallenge ? (
                <Crown className="w-3.5 h-3.5 shrink-0 text-[#FBBF24]" />
              ) : isInfiniteMastery ? (
                <InfinityIcon className="w-3.5 h-3.5 shrink-0 text-[#14B8A6]" />
              ) : (
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>
                Level {level.id} · {packLabel}
              </span>
            </div>

            {isInfiniteMastery && (
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                <span
                  data-testid="level-complete-infinite-badge"
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#12332D] border border-[#14B8A6]/45 text-[11px] font-semibold text-[#99F6E4]"
                >
                  <InfinityIcon className="w-3 h-3" />
                  <span>Infinite Mastery</span>
                </span>
                {isMasteryChallenge && (
                  <span
                    data-testid="level-complete-mastery-badge"
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#2A2210] border border-[#FBBF24]/50 text-[11px] font-semibold text-[#FBBF24]"
                  >
                    <Crown className="w-3 h-3" />
                    <span>Mastery Challenge</span>
                  </span>
                )}
              </div>
            )}

            <h2
              id="level-complete-title"
              className="mt-1.5 font-display text-2xl font-bold text-[#F4EFE6]"
            >
              {showInfiniteUnlock
                ? 'Infinite Mastery Unlocked!'
                : isMasteryChallenge
                  ? 'Challenge Mastered!'
                  : 'Level Complete!'}
            </h2>

            {showInfiniteUnlock && (
              <p
                data-testid="infinite-mastery-unlocked-banner"
                className="mt-1.5 text-xs text-[#CBD5E1] leading-relaxed"
              >
                You conquered all 100 handcrafted levels of {packLabel}. Endless offline procedural
                puzzles with isolated benches and Mastery Challenges are now open!
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={onExitToFreePlay}
            aria-label="Close level complete modal"
            className="w-9 h-9 rounded-lg inline-flex items-center justify-center bg-[#111620] hover:bg-[#232C3D] text-[#94A3B8] hover:text-[#F4EFE6] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Crafted Target & Stars */}
        <div className="rounded-lg bg-[#111620] border border-[#F4EFE6]/10 p-4 text-center mb-4">
          <div className="text-3xl leading-none" aria-hidden="true">
            {level.targetEmoji}
          </div>
          <div className="mt-2 font-display text-lg font-bold text-[#F4EFE6]">
            {level.targetName}
          </div>

          <div
            data-testid="level-complete-stars"
            aria-label={`${starsEarned} out of 3 stars earned`}
            className="mt-3 inline-flex items-center justify-center gap-1.5"
          >
            {[1, 2, 3].map((starIndex) => (
              <Star
                key={starIndex}
                className={`w-6 h-6 ${
                  starIndex <= starsEarned
                    ? 'text-[#FBBF24] fill-[#FBBF24]'
                    : 'text-[#334155]'
                }`}
              />
            ))}
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs text-[#94A3B8]">
            <span>
              Moves:{' '}
              <strong data-testid="level-complete-moves" className="font-mono-tabular text-[#F4EFE6]">
                {moves}
              </strong>
            </span>
            <span aria-hidden="true" className="opacity-40">
              ·
            </span>
            <span>
              Par:{' '}
              <strong className="font-mono-tabular text-[#14B8A6]">
                {level.parMoves} {level.parMoves === 1 ? 'merge' : 'merges'}
              </strong>
            </span>
            {isInfiniteMastery && bonusPointsEarned > 0 && (
              <>
                <span aria-hidden="true" className="opacity-40">
                  ·
                </span>
                <span data-testid="level-complete-bonus-points" className="font-mono-tabular font-semibold text-[#FBBF24]">
                  +{bonusPointsEarned} pts{hitPar ? ' (Par Bonus!)' : ''}
                </span>
              </>
            )}
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-col gap-2.5">
          {showInfiniteUnlock ? (
            <button
              type="button"
              data-testid="enter-infinite-mastery-btn"
              onClick={onNextLevel}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#14B8A6] hover:bg-[#2DD4BF] text-[#081214] font-display font-bold text-sm transition-colors cursor-pointer shadow-[0_6px_20px_rgba(20,184,166,0.3)]"
            >
              <InfinityIcon className="w-4 h-4" />
              <span>Enter Level 101 · Infinite Mastery</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              data-testid="next-level-btn"
              onClick={onNextLevel}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#E07A38] hover:bg-[#EA8A4B] text-[#111620] font-display font-bold text-sm transition-colors cursor-pointer"
            >
              <span>Next Level (Lvl {level.id + 1})</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              data-testid="replay-level-btn"
              onClick={onReplayLevel}
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#232C3D] hover:bg-[#2C374C] text-[#F4EFE6] text-xs font-semibold transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Replay</span>
            </button>

            <button
              type="button"
              data-testid="all-levels-btn"
              onClick={onOpenAllLevels}
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#111620] hover:bg-[#1E2634] border border-[#F4EFE6]/15 text-[#E7DFD3] text-xs font-semibold transition-colors cursor-pointer"
            >
              <Layers className="w-3.5 h-3.5 text-[#FBBF24]" />
              <span>All Levels</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
