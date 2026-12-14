import { useState, type FC } from 'react';
import { Crown, HelpCircle, Infinity as InfinityIcon, Layers, Lock, Play, RotateCcw, Star, X } from 'lucide-react';
import { getLevelTier, getPackLevels, type GameLevel } from '../data/levels';
import { STARTER_PACKS, type StarterPackId } from '../game/craftEngine';
import {
  getModeProgressStats,
  INFINITE_MASTERY_START_LEVEL,
  isInfiniteMasteryLevel,
  isInfiniteMasteryUnlocked,
  isLevelUnlocked,
  isMasteryChallengeLevel,
  type ModeLevelProgress,
} from '../game/levelProgress';
import {
  hasSeenTutorial,
  LEVELS_TUTORIAL_STEPS,
  markTutorialSeen,
} from '../game/spotlightTutorial';
import { SpotlightTutorial } from './SpotlightTutorial';

interface LevelsModalProps {
  packId: StarterPackId;
  progress: ModeLevelProgress;
  activeLevelId: number | null;
  onSelectLevel: (levelId: number) => void;
  onRequestResetProgress?: () => void;
  onOpenPrivacy?: () => void;
  onExitToFreePlay: () => void;
  onClose: () => void;
}

export const LevelsModal: FC<LevelsModalProps> = ({
  packId,
  progress,
  activeLevelId,
  onSelectLevel,
  onRequestResetProgress,
  onOpenPrivacy,
  onExitToFreePlay,
  onClose,
}) => {
  const [tutorialOpen, setTutorialOpen] = useState<boolean>(() => !hasSeenTutorial('levels'));

  const levels = getPackLevels(packId);
  const packLabel = STARTER_PACKS[packId]?.label ?? 'Workshop';
  const stats = getModeProgressStats(progress);
  const infiniteUnlocked = isInfiniteMasteryUnlocked(progress);
  const highlightedId = activeLevelId ?? progress.highestUnlockedLevel;
  const focusClassicLevel: GameLevel | undefined = isInfiniteMasteryLevel(highlightedId)
    ? undefined
    : levels.find((lvl) => lvl.id === highlightedId) ?? levels[0];
  const focusIsInfinite = infiniteUnlocked && isInfiniteMasteryLevel(highlightedId);
  const focusIsMasteryChallenge = focusIsInfinite && isMasteryChallengeLevel(highlightedId);

  const unlockedInfiniteLevelIds: number[] = [];
  if (infiniteUnlocked) {
    const highest = Math.max(INFINITE_MASTERY_START_LEVEL, progress.highestUnlockedLevel);
    const startWindow = Math.max(INFINITE_MASTERY_START_LEVEL, highest - 14);
    for (let id = startWindow; id <= highest; id++) {
      unlockedInfiniteLevelIds.push(id);
    }
  }

  const handleCloseTutorial = () => {
    markTutorialSeen('levels');
    setTutorialOpen(false);
  };

  const handleStartLevel = (levelId: number) => {
    if (tutorialOpen) {
      markTutorialSeen('levels');
      setTutorialOpen(false);
    }
    onSelectLevel(levelId);
  };

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="levels-modal-title"
        data-testid="levels-modal"
        className="fixed inset-0 z-30 flex items-center justify-center p-3 sm:p-4 bg-[#0B0F17]/75"
      >
        <div className="w-full max-w-md rounded-xl bg-[#181F2C] border border-[#F4EFE6]/15 p-4 sm:p-5 shadow-[0_24px_60px_rgba(0,0,0,0.65)] flex flex-col max-h-[92dvh] gap-4">
          {/* Modal Header */}
          <div className="flex items-start justify-between gap-3 shrink-0">
            <div data-tour="levels-header" className="min-w-0">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#FBBF24]">
                <Layers className="w-3.5 h-3.5" />
                <span>
                  {infiniteUnlocked ? '100 + ∞ Infinite Mastery' : '100 Levels'} · {packLabel}
                </span>
              </div>
              <h2
                id="levels-modal-title"
                className="mt-1 font-display text-xl font-bold text-[#F4EFE6]"
              >
                Level Select
              </h2>
              <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#94A3B8]">
                <span data-testid="levels-completed-summary">
                  <strong className="font-mono-tabular text-[#F4EFE6]">
                    {stats.classicCompletedCount}
                  </strong>
                  /100 Completed
                </span>
                <span aria-hidden="true" className="opacity-40">
                  ·
                </span>
                <span className="inline-flex items-center gap-1">
                  <Star className="w-3.5 h-3.5 text-[#FBBF24] fill-[#FBBF24]" />
                  <strong className="font-mono-tabular text-[#FBBF24]">
                    {stats.classicStars}
                  </strong>
                  /300
                </span>
                {infiniteUnlocked && (
                  <>
                    <span aria-hidden="true" className="opacity-40">
                      ·
                    </span>
                    <span
                      data-testid="levels-infinite-summary"
                      className="inline-flex items-center gap-1 text-[#99F6E4]"
                    >
                      <InfinityIcon className="w-3.5 h-3.5 text-[#14B8A6]" />
                      <strong className="font-mono-tabular">{stats.infiniteCompletedCount}</strong>
                      <span>cleared</span>
                      {stats.masteryPoints > 0 && (
                        <span className="font-mono-tabular text-[#FBBF24]">
                          ({stats.masteryPoints} pts)
                        </span>
                      )}
                    </span>
                  </>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                data-testid="levels-help-btn"
                onClick={() => setTutorialOpen(true)}
                aria-label="How to Play Levels"
                title="How to Play Levels"
                className="w-9 h-9 rounded-lg inline-flex items-center justify-center bg-[#111620] hover:bg-[#232C3D] border border-[#14B8A6]/35 text-[#99F6E4] hover:text-[#F4EFE6] transition-colors cursor-pointer"
              >
                <HelpCircle className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close levels modal"
                className="w-9 h-9 rounded-lg inline-flex items-center justify-center bg-[#111620] hover:bg-[#232C3D] border border-[#F4EFE6]/10 text-[#94A3B8] hover:text-[#F4EFE6] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Step 1: Active / Next Unlocked Summary Card */}
          {(focusClassicLevel || focusIsInfinite) && (
            <div className="space-y-1.5 shrink-0">
              <div className="text-[11px] font-semibold text-[#94A3B8] tracking-wide">
                1. Next Level Goal
              </div>
              <div
                data-tour="levels-next-card"
                className={`rounded-xl bg-[#111620] border px-3.5 py-3 flex items-center justify-between gap-2.5 ${
                  focusIsInfinite ? 'border-[#14B8A6]/45' : 'border-[#FBBF24]/30'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] uppercase tracking-wider text-[#94A3B8]">
                    <span>
                      {activeLevelId !== null
                        ? `Playing Level ${highlightedId}`
                        : `Unlocked · Level ${highlightedId}`}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className={focusIsInfinite ? 'text-[#14B8A6] font-semibold' : ''}>
                      {focusIsMasteryChallenge
                        ? 'Mastery Challenge'
                        : focusIsInfinite
                          ? 'Infinite Mastery'
                          : getLevelTier(focusClassicLevel!.id)}
                    </span>
                  </div>
                  <div className="mt-0.5 text-sm font-semibold text-[#F4EFE6] truncate">
                    {focusIsInfinite
                      ? 'Offline Isolated-Bench Puzzle'
                      : `Craft ${focusClassicLevel!.targetEmoji} ${focusClassicLevel!.targetName}`}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {activeLevelId !== null && (
                    <button
                      type="button"
                      onClick={onExitToFreePlay}
                      className="px-2.5 py-1.5 rounded-lg bg-[#232C3D] hover:bg-[#2C374C] text-xs font-semibold text-[#E7DFD3] whitespace-nowrap transition-colors cursor-pointer"
                    >
                      Free Play
                    </button>
                  )}
                  <button
                    type="button"
                    data-tour="levels-play-cta"
                    data-testid="levels-play-current-btn"
                    onClick={() => handleStartLevel(highlightedId)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg font-display font-bold text-xs whitespace-nowrap transition-colors cursor-pointer ${
                      focusIsInfinite
                        ? 'bg-[#14B8A6] hover:bg-[#2DD4BF] text-[#081214] shadow-[0_4px_14px_rgba(20,184,166,0.28)]'
                        : 'bg-[#E07A38] hover:bg-[#EA8A4B] text-[#111620] shadow-[0_4px_14px_rgba(224,122,56,0.28)]'
                    }`}
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>
                      {activeLevelId === highlightedId
                        ? `Resume Lvl ${highlightedId}`
                        : `Play Lvl ${highlightedId}`}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Infinite Mastery Strip (Levels 101+, shown once Level 100 is cleared) */}
          {infiniteUnlocked && (
            <div
              data-testid="infinite-mastery-section"
              className="rounded-xl bg-[#111A22] border border-[#14B8A6]/35 p-3 space-y-2 shrink-0"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#99F6E4]">
                  <InfinityIcon className="w-4 h-4 text-[#14B8A6]" />
                  <span>Infinite Mastery (101+)</span>
                </div>
                <span className="text-[11px] text-[#94A3B8]">
                  Every 5th = <span className="text-[#FBBF24] font-semibold">Mastery Challenge</span>
                </span>
              </div>

              <div className="grid grid-cols-5 gap-1.5 max-h-[120px] overflow-y-auto pr-0.5">
                {unlockedInfiniteLevelIds.map((lvlId) => {
                  const rec = progress.completedLevels[lvlId];
                  const isChallenge = isMasteryChallengeLevel(lvlId);
                  const isSelected = lvlId === highlightedId;
                  return (
                    <button
                      key={lvlId}
                      type="button"
                      data-testid={`level-tile-${lvlId}`}
                      data-locked="false"
                      data-infinite="true"
                      data-mastery-challenge={isChallenge ? 'true' : 'false'}
                      onClick={() => handleStartLevel(lvlId)}
                      className={`min-h-[46px] rounded-lg border flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[#173A3B] border-[#14B8A6] text-[#F4EFE6] shadow-[0_0_0_1px_rgba(20,184,166,0.4)]'
                          : isChallenge
                            ? 'bg-[#262013] hover:bg-[#312918] border-[#FBBF24]/55 text-[#FDE68A]'
                            : rec
                              ? 'bg-[#132927] hover:bg-[#193532] border-[#14B8A6]/40 text-[#F4EFE6]'
                              : 'bg-[#182231] hover:bg-[#223044] border-[#14B8A6]/25 text-[#F4EFE6]'
                      }`}
                    >
                      <span className="font-mono-tabular text-xs font-bold leading-none inline-flex items-center gap-0.5">
                        {isChallenge && <Crown className="w-2.5 h-2.5 text-[#FBBF24]" />}
                        <span>{lvlId}</span>
                      </span>
                      {rec ? (
                        <span className="inline-flex items-center gap-0.5" aria-hidden="true">
                          {[1, 2, 3].map((s) => (
                            <Star
                              key={s}
                              className={`w-2 h-2 ${
                                s <= rec.stars ? 'text-[#FBBF24] fill-[#FBBF24]' : 'text-[#475569]'
                              }`}
                            />
                          ))}
                        </span>
                      ) : (
                        <span className="text-[10px] text-[#99F6E4] leading-none">∞</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Step 2: Scrollable 5-Column Numbered Grid (1 to 100) */}
          <div className="flex-1 min-h-0 flex flex-col gap-1.5">
            <div className="text-[11px] font-semibold text-[#94A3B8] tracking-wide shrink-0">
              2. Pick an Unlocked Level (1–100)
            </div>
            <div
              data-tour="levels-grid"
              data-testid="levels-grid"
              className="grid grid-cols-5 gap-2 overflow-y-auto pr-1 py-0.5 min-h-0 flex-1"
            >
              {levels.map((level) => {
                const unlocked = isLevelUnlocked(progress, level.id);
                const record = progress.completedLevels[level.id];
                const isHighlighted = level.id === highlightedId;

                if (!unlocked) {
                  return (
                    <button
                      key={level.id}
                      type="button"
                      disabled
                      data-testid={`level-tile-${level.id}`}
                      data-locked="true"
                      aria-label={`Level ${level.id} locked`}
                      className="min-h-[54px] rounded-lg bg-[#111620] border border-[#F4EFE6]/8 flex flex-col items-center justify-center gap-1 opacity-45 cursor-not-allowed text-[#64748B]"
                    >
                      <span className="font-mono-tabular text-xs font-semibold leading-none">
                        {level.id}
                      </span>
                      <Lock className="w-3 h-3" aria-hidden="true" />
                    </button>
                  );
                }

                return (
                  <button
                    key={level.id}
                    type="button"
                    data-testid={`level-tile-${level.id}`}
                    data-locked="false"
                    data-completed={record ? 'true' : 'false'}
                    aria-label={
                      record
                        ? `Level ${level.id}: ${level.targetName}, completed with ${record.stars} stars`
                        : `Level ${level.id}: Craft ${level.targetName}`
                    }
                    title={`Level ${level.id}: ${level.targetName} (Par ${level.parMoves})`}
                    onClick={() => handleStartLevel(level.id)}
                    className={`min-h-[54px] rounded-lg border flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                      isHighlighted
                        ? 'bg-[#232C3D] border-[#FBBF24] text-[#F4EFE6] shadow-[0_0_0_1px_rgba(251,191,36,0.35)]'
                        : record
                          ? 'bg-[#132927] hover:bg-[#193532] border-[#14B8A6]/40 text-[#F4EFE6]'
                          : 'bg-[#1D2535] hover:bg-[#263146] border-[#F4EFE6]/20 text-[#F4EFE6]'
                    }`}
                  >
                    <span className="font-mono-tabular text-sm font-bold leading-none">
                      {level.id}
                    </span>
                    {record ? (
                      <span className="inline-flex items-center gap-0.5" aria-hidden="true">
                        {[1, 2, 3].map((starIndex) => (
                          <Star
                            key={starIndex}
                            className={`w-2.5 h-2.5 ${
                              starIndex <= record.stars
                                ? 'text-[#FBBF24] fill-[#FBBF24]'
                                : 'text-[#475569]'
                            }`}
                          />
                        ))}
                      </span>
                    ) : (
                      <span className="text-xs leading-none" aria-hidden="true">
                        {level.targetEmoji}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Footer */}
          <div className="pt-3 border-t border-[#F4EFE6]/10 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#94A3B8] shrink-0">
            <span className="min-w-0 flex-1">
              {infiniteUnlocked
                ? 'Infinite Mastery unlocked — endless offline puzzles await!'
                : 'Beat Level 100 to unlock Infinite Mastery (101+).'}
            </span>
            <div className="flex flex-wrap items-center justify-end gap-2 shrink-0">
              {onOpenPrivacy && (
                <button
                  type="button"
                  data-testid="levels-privacy-btn"
                  onClick={onOpenPrivacy}
                  className="px-2 py-1.5 rounded-lg text-[11px] font-medium text-[#64748B] hover:text-[#14B8A6] underline underline-offset-2 transition-colors cursor-pointer whitespace-nowrap"
                >
                  Privacy Policy
                </button>
              )}
              {onRequestResetProgress && (
                <button
                  type="button"
                  data-testid="reset-progress-btn"
                  onClick={onRequestResetProgress}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-transparent hover:bg-[#2A171B] border border-transparent hover:border-[#EF4444]/35 text-[11px] font-medium text-[#64748B] hover:text-[#FCA5A5] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset Progress</span>
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-1.5 rounded-lg bg-[#111620] hover:bg-[#232C3D] border border-[#F4EFE6]/15 text-xs font-semibold text-[#E7DFD3] transition-colors cursor-pointer shrink-0"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      </div>

      <SpotlightTutorial
        isOpen={tutorialOpen}
        steps={LEVELS_TUTORIAL_STEPS}
        onComplete={handleCloseTutorial}
        onSkip={handleCloseTutorial}
      />
    </>
  );
};
