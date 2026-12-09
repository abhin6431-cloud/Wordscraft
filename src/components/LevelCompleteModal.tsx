import { type FC } from 'react';
import { ArrowRight, Layers, RotateCcw, Sparkles, Star, Trophy, X } from 'lucide-react';
import type { GameLevel } from '../data/levels';
import { STARTER_PACKS, type StarterPackId } from '../game/craftEngine';

interface LevelCompleteModalProps {
  packId: StarterPackId;
  level: GameLevel;
  moves: number;
  starsEarned: 1 | 2 | 3;
  isModeMastered: boolean;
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
  onNextLevel,
  onReplayLevel,
  onOpenAllLevels,
  onExitToFreePlay,
}) => {
  const packLabel = STARTER_PACKS[packId]?.label ?? 'Workshop';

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
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#FBBF24]">
              {isModeMastered ? (
                <Trophy className="w-3.5 h-3.5" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              <span>
                Level {level.id} · {packLabel}
              </span>
            </div>
            <h2
              id="level-complete-title"
              className="mt-1 font-display text-2xl font-bold text-[#F4EFE6]"
            >
              {isModeMastered ? 'Mode Mastered!' : 'Level Complete!'}
            </h2>
            {isModeMastered && (
              <p className="mt-1 text-xs text-[#CBD5E1]">
                You completed all 100 levels of {packLabel}.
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

          <div className="mt-3 flex items-center justify-center gap-4 text-xs text-[#94A3B8]">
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
              <strong className="font-mono-tabular text-[#14B8A6]">{level.parMoves}</strong>
            </span>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-col gap-2.5">
          {isModeMastered ? (
            <button
              type="button"
              data-testid="mode-mastered-btn"
              onClick={onExitToFreePlay}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#E07A38] hover:bg-[#EA8A4B] text-[#111620] font-display font-bold text-sm transition-colors cursor-pointer"
            >
              <Trophy className="w-4 h-4" />
              <span>Back to Free Play</span>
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
