import { useEffect, useMemo, useRef, useState, type FC } from 'react';
import {
  Calendar,
  Check,
  Copy,
  HelpCircle,
  PlayCircle,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import { adMobService } from '../game/adMobService';
import {
  buildShareableScoreText,
  type DailyChallengeProgress,
} from '../game/dailyChallenge';
import { STARTER_PACKS } from '../game/craftEngine';

const DAILY_HINT_SESSION_KEY = 'ai-craft:daily-hint-unlocked:v1';

function isHintUnlockedInSession(key: string): boolean {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return false;
    const raw = window.sessionStorage.getItem(DAILY_HINT_SESSION_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.includes(key);
  } catch {
    return false;
  }
}

function markHintUnlockedInSession(key: string): void {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return;
    const raw = window.sessionStorage.getItem(DAILY_HINT_SESSION_KEY);
    const list: string[] = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(list)) {
      window.sessionStorage.setItem(DAILY_HINT_SESSION_KEY, JSON.stringify([key]));
      return;
    }
    if (!list.includes(key)) {
      window.sessionStorage.setItem(
        DAILY_HINT_SESSION_KEY,
        JSON.stringify([...list.slice(-14), key])
      );
    }
  } catch {
    // Ignore storage errors
  }
}

interface DailyChallengeModalProps {
  progress: DailyChallengeProgress;
  isOnline?: boolean;
  onResetChallenge: () => void;
  onClose: () => void;
}

export const DailyChallengeModal: FC<DailyChallengeModalProps> = ({
  progress,
  isOnline = true,
  onResetChallenge,
  onClose,
}) => {
  const hintKey = `${progress.dateKey}:${progress.packId}`;
  const [hintUnlocked, setHintUnlocked] = useState<boolean>(() =>
    isHintUnlockedInSession(hintKey)
  );
  const [showHint, setShowHint] = useState<boolean>(() =>
    isHintUnlockedInSession(hintKey)
  );
  const [isLoadingAd, setIsLoadingAd] = useState(false);
  const [adNotice, setAdNotice] = useState<string | null>(null);
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'select'>('idle');
  const copyTimerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    const unlocked = isHintUnlockedInSession(hintKey);
    setHintUnlocked(unlocked);
    setShowHint(unlocked);
    setAdNotice(null);
    return () => {
      mountedRef.current = false;
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, [hintKey]);

  const shareText = useMemo(() => buildShareableScoreText(progress), [progress]);
  const packLabel = STARTER_PACKS[progress.packId]?.label ?? 'Workshop';
  const isSolved = progress.solvedAt !== null;

  const scheduleCopyReset = () => {
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      copyTimerRef.current = null;
      setCopyState('idle');
    }, 2200);
  };

  const handleCopyScore = async () => {
    let ok = false;
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareText);
        ok = true;
      }
    } catch {
      ok = false;
    }

    if (!ok) {
      const el = document.getElementById('daily-share-preview') as HTMLTextAreaElement | null;
      if (el) {
        el.focus();
        el.select();
        try {
          ok = document.execCommand('copy');
        } catch {
          ok = false;
        }
      }
    }

    setCopyState(ok ? 'copied' : 'select');
    scheduleCopyReset();
  };

  const handleUnlockHintWithAd = async () => {
    if (hintUnlocked) {
      setShowHint((prev) => !prev);
      return;
    }
    if (isLoadingAd) return;

    if (!isOnline) {
      setAdNotice('Reconnect to the internet to watch a rewarded ad for today’s hint.');
      return;
    }

    setAdNotice(null);
    setIsLoadingAd(true);
    try {
      const result = await adMobService.showRewardedAd(
        'daily_challenge_hint',
        'Unlock Daily Challenge Hint'
      );
      if (!mountedRef.current) return;

      if (result.rewarded) {
        markHintUnlockedInSession(hintKey);
        setHintUnlocked(true);
        setShowHint(true);
      } else if (result.reason === 'offline') {
        setAdNotice('Reconnect to the internet to watch a rewarded ad for today’s hint.');
      } else {
        setAdNotice('Watch the full ad to unlock today’s hint.');
      }
    } finally {
      if (mountedRef.current) {
        setIsLoadingAd(false);
      }
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="daily-challenge-title"
      className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#0B0F17]/75"
    >
      <div className="w-full max-w-md rounded-xl bg-[#181F2C] border border-[#F4EFE6]/15 p-5 sm:p-6 shadow-[0_24px_60px_rgba(0,0,0,0.65)]">
        <div className="flex items-start justify-between gap-3 mb-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#FBBF24]">
              <Calendar className="w-3.5 h-3.5" />
              <span>Daily Challenge · {progress.dateKey}</span>
            </div>
            <h2
              id="daily-challenge-title"
              className="mt-1 font-display text-xl font-bold text-[#F4EFE6]"
            >
              Craft {progress.targetEmoji} {progress.targetName}
            </h2>
            <p className="text-xs text-[#94A3B8] mt-0.5">{packLabel}</p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close daily challenge"
            className="w-9 h-9 rounded-lg inline-flex items-center justify-center bg-[#111620] hover:bg-[#232C3D] text-[#94A3B8] hover:text-[#F4EFE6] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2.5 mb-4">
          <div className="rounded-lg bg-[#111620] border border-[#F4EFE6]/10 p-3">
            <div className="text-[11px] text-[#94A3B8]">Moves</div>
            <div
              data-testid="daily-moves-count"
              className="mt-1 font-mono-tabular text-xl font-bold text-[#F4EFE6]"
            >
              {progress.moves}
            </div>
          </div>
          <div className="rounded-lg bg-[#111620] border border-[#F4EFE6]/10 p-3">
            <div className="text-[11px] text-[#94A3B8]">Target Par</div>
            <div className="mt-1 font-mono-tabular text-xl font-bold text-[#14B8A6]">
              {progress.parMoves}
            </div>
          </div>
          <div className="rounded-lg bg-[#111620] border border-[#F4EFE6]/10 p-3">
            <div className="text-[11px] text-[#94A3B8]">Status</div>
            <div className="mt-1 text-sm font-bold text-[#FBBF24]">
              {isSolved ? 'Solved' : 'Active'}
            </div>
          </div>
        </div>

        {/* Shareable Score Grid Preview */}
        <div className="rounded-lg bg-[#111620] border border-[#F4EFE6]/10 p-3.5 mb-4">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-xs font-semibold text-[#CBD5E1]">Score Grid</span>
            <span className="text-[11px] text-[#94A3B8]">
              🟩 New · 🟨 Repeat · 🎯 Goal
            </span>
          </div>

          <textarea
            id="daily-share-preview"
            data-testid="daily-share-preview"
            readOnly
            rows={Math.min(7, Math.max(4, shareText.split('\n').length))}
            value={shareText}
            aria-label="Shareable daily score grid"
            className="w-full resize-none rounded-md bg-[#0B0F17] border border-[#F4EFE6]/10 px-3 py-2 font-mono text-xs text-[#F4EFE6] leading-relaxed focus:outline-none"
          />
        </div>

        {/* Rewarded Ad Hint Section */}
        {progress.hint && (
          <div className="mb-4">
            <button
              type="button"
              data-testid="daily-watch-ad-hint"
              disabled={isLoadingAd}
              onClick={() => void handleUnlockHintWithAd()}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#14B8A6] hover:text-[#2DD4BF] transition-colors cursor-pointer disabled:opacity-60"
            >
              {hintUnlocked ? (
                <HelpCircle className="w-3.5 h-3.5" />
              ) : (
                <PlayCircle className="w-3.5 h-3.5" />
              )}
              <span>
                {hintUnlocked
                  ? showHint
                    ? 'Hide Chef/Alchemist Hint'
                    : 'Show Unlocked Hint'
                  : isLoadingAd
                    ? 'Opening Rewarded Ad...'
                    : 'Watch Ad for Hint'}
              </span>
            </button>
            {adNotice && (
              <p
                role="status"
                data-testid="daily-ad-notice"
                className="mt-2 rounded-lg bg-[#2A171B] border border-[#EF4444]/35 px-3 py-2 text-xs text-[#FECACA]"
              >
                {adNotice}
              </p>
            )}
            {hintUnlocked && showHint && (
              <p
                data-testid="daily-hint-content"
                className="mt-2 rounded-lg bg-[#111620] border border-[#14B8A6]/30 px-3 py-2 text-xs text-[#E7DFD3] leading-relaxed"
              >
                {progress.hint}
              </p>
            )}
          </div>
        )}

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            data-testid="copy-score-grid-btn"
            onClick={() => void handleCopyScore()}
            className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#E07A38] hover:bg-[#EA8A4B] text-[#111620] font-display font-bold text-sm transition-colors cursor-pointer"
          >
            {copyState === 'copied' ? (
              <>
                <Check className="w-4 h-4" />
                <span>Copied Score Grid!</span>
              </>
            ) : copyState === 'select' ? (
              <>
                <Copy className="w-4 h-4" />
                <span>Selected — Press Ctrl/Cmd+C</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4" />
                <span>Copy Score Grid</span>
              </>
            )}
          </button>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                onResetChallenge();
              }}
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#232C3D] hover:bg-[#2C374C] text-[#F4EFE6] text-xs font-semibold transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Moves</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#111620] hover:bg-[#1E2634] border border-[#F4EFE6]/15 text-[#E7DFD3] text-xs font-semibold transition-colors cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#FBBF24]" />
              <span>Back to Crafting</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
