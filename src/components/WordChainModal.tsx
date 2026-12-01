import { useEffect, useRef, useState, type FC, type FormEvent, type ReactNode } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Flag,
  FlaskConical,
  Home,
  Link2,
  PlayCircle,
  RotateCcw,
  Send,
  Volume2,
  VolumeX,
  WifiOff,
  X,
} from 'lucide-react';
import { adMobService } from '../game/adMobService';
import { craftAudio } from '../game/craftAudio';
import { fetchWithTimeout, isDeviceOnline } from '../game/networkGuard';
import {
  appendWordChainTurn,
  createInitialWordChainState,
  flagAiWordTurn,
  getRequiredNextLetter,
  getUsedWordsFromState,
  loadBestWordChainStreak,
  pickFallbackWord,
  rollbackOptimisticPlayerTurn,
  saveBestWordChainStreak,
  skipWordChainLetter,
  validatePlayerWord,
  type WordChainState,
} from '../game/wordChain';

interface WordChainApiResponse {
  accepted?: boolean;
  reason?: string;
  isValidPlayerWord?: boolean;
  rejectReason?: string;
  word?: string;
  aiWord?: string;
  emoji?: string;
  reply?: string;
  source?: 'gemini' | 'fallback';
  exhausted?: boolean;
}

interface WordChainModalProps {
  isOpen?: boolean;
  mode?: 'modal' | 'section';
  isOnline: boolean;
  muted?: boolean;
  footerBanner?: ReactNode;
  onToggleMute?: () => void;
  onSwitchToAlchemy?: () => void;
  onClose: () => void;
}

export const WordChainModal: FC<WordChainModalProps> = ({
  isOpen = true,
  mode = 'modal',
  isOnline,
  muted = false,
  footerBanner,
  onToggleMute,
  onSwitchToAlchemy,
  onClose,
}) => {
  const sessionIdRef = useRef<number>(1);
  const msgIdRef = useRef<number>(1);
  const abortRef = useRef<AbortController | null>(null);
  const focusTimerRef = useRef<number | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listEndRef = useRef<HTMLDivElement | null>(null);

  const nextId = (prefix: string) => `${prefix}-${msgIdRef.current++}`;

  const [chain, setChain] = useState<WordChainState>(() =>
    createInitialWordChainState(undefined, Date.now(), 'starter-0')
  );
  const [bestStreak, setBestStreak] = useState<number>(() => loadBestWordChainStreak());
  const [inputValue, setInputValue] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [isThinking, setIsThinking] = useState(false);
  const [isSkippingAd, setIsSkippingAd] = useState(false);

  // Abort in-flight requests and clear pending focus timers if modal unmounts
  useEffect(() => {
    return () => {
      sessionIdRef.current += 1;
      abortRef.current?.abort();
      abortRef.current = null;
      if (focusTimerRef.current !== null) {
        window.clearTimeout(focusTimerRef.current);
        focusTimerRef.current = null;
      }
    };
  }, []);

  // Stop Escape from bubbling to CraftGameShell's Pause shortcut
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (adMobService.getActiveTestAd()) return;
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    inputRef.current?.focus();
  }, [isOpen]);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [chain.turns.length, isThinking]);

  const handleRestart = () => {
    sessionIdRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;

    setChain(createInitialWordChainState(undefined, Date.now(), nextId('starter')));
    setInputValue('');
    setValidationError(null);
    setIsThinking(false);
    craftAudio.playPlace();
    inputRef.current?.focus();
  };

  const handleFlagAiWord = (turnId: string, flaggedWord?: string) => {
    setChain((prev) => flagAiWordTurn(prev, turnId).state);

    if (flaggedWord && isDeviceOnline()) {
      fetchWithTimeout('/api/report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ elementName: flaggedWord, reason: 'word_chain_ugc_flag' }),
        timeoutMs: 4000,
      }).catch(() => {});
    }
  };

  const handleSkipLetterWithAd = async () => {
    if (isThinking || isSkippingAd) return;
    if (!isOnline) {
      setValidationError('Connect to the internet to watch a rewarded ad and skip this letter.');
      craftAudio.playError();
      return;
    }

    const activeSession = sessionIdRef.current;
    setValidationError(null);
    setIsSkippingAd(true);
    try {
      const result = await adMobService.showRewardedAd(
        'word_chain_skip_letter',
        'Skip to a New Letter'
      );
      if (sessionIdRef.current !== activeSession) return;

      if (result.rewarded) {
        setChain((prev) => skipWordChainLetter(prev, nextId('skip')));
        setInputValue('');
        craftAudio.playDiscovery(true, false);
        inputRef.current?.focus();
      } else if (result.reason === 'offline') {
        setValidationError('Connect to the internet to watch a rewarded ad and skip this letter.');
      } else {
        setValidationError('Finish the rewarded ad to skip to a new letter.');
      }
    } finally {
      if (sessionIdRef.current === activeSession) {
        setIsSkippingAd(false);
      }
    }
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isThinking) return;

    const usedWords = getUsedWordsFromState(chain);
    const validation = validatePlayerWord(inputValue, chain.requiredLetter, usedWords);

    if (!validation.valid) {
      setValidationError(validation.error);
      craftAudio.playError();
      inputRef.current?.focus();
      return;
    }

    setValidationError(null);
    const activeSession = sessionIdRef.current;
    const previousChain = chain;
    const requiredLetter = previousChain.requiredLetter;
    const playerWord = validation.normalizedWord;
    const playerMsgId = nextId('player');
    const afterPlayer = appendWordChainTurn(previousChain, {
      id: playerMsgId,
      word: playerWord,
      emoji: '🔤',
      actor: 'player',
      source: 'player',
    });

    setChain(afterPlayer);
    setInputValue('');
    craftAudio.playPlace();

    const aiRequiredLetter = getRequiredNextLetter(playerWord);
    const nextUsedWords = getUsedWordsFromState(afterPlayer);

    const applyAiTurn = (
      aiWord: string,
      emoji: string,
      source: 'gemini' | 'fallback',
      reply?: string,
      exhausted = false
    ) => {
      if (sessionIdRef.current !== activeSession) return;

      setBestStreak((prevBest) => {
        if (afterPlayer.playerScore > prevBest) {
          saveBestWordChainStreak(afterPlayer.playerScore);
          return afterPlayer.playerScore;
        }
        return prevBest;
      });

      setChain((prev) => {
        const nextChain = appendWordChainTurn(prev, {
          id: nextId('ai'),
          word: aiWord,
          emoji,
          reply,
          actor: 'ai',
          source,
          exhausted,
        });
        const existingRetired = nextChain.retiredWords ?? [];
        const trackedWords = [...existingRetired];
        for (const w of [playerWord, aiWord]) {
          if (
            !nextChain.turns.some((t) => t.word.toLowerCase() === w.toLowerCase()) &&
            !trackedWords.some((existing) => existing.toLowerCase() === w.toLowerCase())
          ) {
            trackedWords.push(w);
          }
        }
        return trackedWords.length === existingRetired.length
          ? nextChain
          : { ...nextChain, retiredWords: trackedWords };
      });
      craftAudio.playDiscovery(true, source === 'gemini');
    };

    if (!isOnline) {
      const localPick = pickFallbackWord(aiRequiredLetter, nextUsedWords);
      applyAiTurn(localPick.word, localPick.emoji, 'fallback', undefined, localPick.exhausted);
      inputRef.current?.focus();
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsThinking(true);
    try {
      const res = await fetchWithTimeout('/api/word-chain', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ playerWord, requiredLetter, usedWords }),
        timeoutMs: 12000,
        signal: controller.signal,
      });

      if (sessionIdRef.current !== activeSession || controller.signal.aborted) {
        return;
      }
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }

      const data = (await res.json()) as WordChainApiResponse;
      if (sessionIdRef.current !== activeSession || controller.signal.aborted) {
        return;
      }

      if (data.accepted === false || data.isValidPlayerWord === false) {
        setChain((prev) => rollbackOptimisticPlayerTurn(prev, playerMsgId));
        setInputValue(playerWord);
        setValidationError(
          data.reason?.trim() ||
            data.rejectReason?.trim() ||
            `"${playerWord}" was not recognized as a valid English word. Try another!`
        );
        craftAudio.playError();
        return;
      }

      const rawAiWord =
        typeof data.aiWord === 'string' && data.aiWord.trim()
          ? data.aiWord.trim()
          : typeof data.word === 'string'
            ? data.word.trim()
            : '';
      const candidateCheck = validatePlayerWord(rawAiWord, aiRequiredLetter, nextUsedWords);

      if (candidateCheck.valid) {
        applyAiTurn(
          candidateCheck.normalizedWord,
          typeof data.emoji === 'string' && data.emoji.trim() ? data.emoji.trim() : '✨',
          data.source === 'gemini' ? 'gemini' : 'fallback',
          typeof data.reply === 'string' ? data.reply : undefined,
          Boolean(data.exhausted)
        );
      } else {
        const localPick = pickFallbackWord(aiRequiredLetter, nextUsedWords);
        applyAiTurn(localPick.word, localPick.emoji, 'fallback', undefined, localPick.exhausted);
      }
    } catch {
      if (sessionIdRef.current !== activeSession || controller.signal.aborted) {
        return;
      }
      const localPick = pickFallbackWord(aiRequiredLetter, nextUsedWords);
      applyAiTurn(localPick.word, localPick.emoji, 'fallback', undefined, localPick.exhausted);
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      if (sessionIdRef.current === activeSession) {
        setIsThinking(false);
        if (focusTimerRef.current !== null) {
          window.clearTimeout(focusTimerRef.current);
        }
        focusTimerRef.current = window.setTimeout(() => {
          focusTimerRef.current = null;
          inputRef.current?.focus();
        }, 20);
      }
    }
  };

  if (!isOpen) return null;

  const lastTurn = chain.turns[chain.turns.length - 1];
  const isSection = mode === 'section';

  const boardContent = (
    <div
      className={
        isSection
          ? 'w-full max-w-2xl flex-1 min-h-0 rounded-xl bg-[#181F2C] border border-[#F4EFE6]/15 p-5 sm:p-6 shadow-[0_24px_60px_rgba(0,0,0,0.45)] flex flex-col'
          : 'w-full max-w-xl rounded-xl bg-[#181F2C] border border-[#F4EFE6]/15 p-5 sm:p-6 shadow-[0_24px_60px_rgba(0,0,0,0.65)] flex flex-col max-h-[86vh]'
      }
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3 mb-4 shrink-0">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#14B8A6]">
            <Link2 className="w-3.5 h-3.5" />
            <span>Word Chain</span>
            <span aria-hidden="true" className="opacity-45">·</span>
            <span className="font-mono-tabular text-[#CBD5E1]">
              Streak {chain.playerScore}
            </span>
            <span aria-hidden="true" className="opacity-45">·</span>
            <span className="font-mono-tabular text-[#FBBF24]">
              Best {bestStreak}
            </span>
          </div>
          <h2
            id="word-chain-title"
            className="mt-1 font-display text-xl font-bold text-[#F4EFE6]"
          >
            Link each word by its final letter
          </h2>
        </div>

        {!isSection && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Word Chain"
            className="w-9 h-9 rounded-lg inline-flex items-center justify-center bg-[#111620] hover:bg-[#232C3D] text-[#94A3B8] hover:text-[#F4EFE6] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Active Target Prompt */}
      <div className="rounded-lg bg-[#111620] border border-[#F4EFE6]/10 px-4 py-3 mb-4 flex items-center justify-between gap-3 shrink-0">
        <div className="min-w-0">
          <div className="text-xs text-[#94A3B8]">Current word</div>
          <div className="mt-0.5 flex items-center gap-2 text-base font-semibold text-[#F4EFE6]">
            <span aria-hidden="true">{lastTurn.emoji}</span>
            <span data-testid="word-chain-latest">
              {lastTurn.word.slice(0, -1)}
              <span className="text-[#FBBF24] underline decoration-[#FBBF24]/60 underline-offset-4">
                {lastTurn.word.slice(-1)}
              </span>
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 text-right shrink-0">
          <ArrowRight className="w-4 h-4 text-[#94A3B8]" aria-hidden="true" />
          <div>
            <div className="text-xs text-[#94A3B8]">Start with</div>
            <div
              data-testid="word-chain-required-letter"
              className="font-mono-tabular text-2xl font-bold leading-none text-[#14B8A6]"
            >
              {chain.requiredLetter}
            </div>
          </div>
        </div>
      </div>

      {/* Chain History */}
      <div
        data-testid="word-chain-history"
        className="flex-1 min-h-[160px] overflow-y-auto rounded-lg bg-[#0F141E] border border-[#F4EFE6]/10 p-3 space-y-2 mb-4"
      >
        {chain.turns.map((turn, idx) => {
          const isPlayer = turn.actor === 'player';
          const isAi = turn.actor === 'ai';
          return (
            <div
              key={turn.id}
              data-testid={`word-chain-turn-${idx}`}
              className={`flex items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm border ${
                isPlayer
                  ? 'bg-[#12332D]/70 border-[#14B8A6]/30 text-[#F4EFE6]'
                  : 'bg-[#181F2C] border-[#F4EFE6]/10 text-[#E7DFD3]'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="font-mono-tabular text-xs text-[#94A3B8] w-5 shrink-0">
                  {idx + 1}.
                </span>
                {turn.hidden ? (
                  <div className="min-w-0">
                    <p className="text-xs italic text-[#94A3B8]">
                      {turn.reply || 'Word hidden by player.'}
                    </p>
                  </div>
                ) : (
                  <>
                    <span aria-hidden="true" className="text-base leading-none shrink-0">
                      {turn.emoji}
                    </span>
                    <div className="min-w-0">
                      <div className="font-medium truncate">
                        <span className="text-[#14B8A6] font-semibold">
                          {turn.word.slice(0, 1)}
                        </span>
                        {turn.word.slice(1, -1)}
                        <span className="text-[#FBBF24] font-semibold">
                          {turn.word.slice(-1)}
                        </span>
                      </div>
                      {turn.reply && (
                        <p className="text-xs text-[#94A3B8] leading-snug mt-0.5">{turn.reply}</p>
                      )}
                    </div>
                  </>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {isAi && !turn.flagged && (
                  <button
                    type="button"
                    disabled={isThinking}
                    data-testid={`word-chain-flag-${idx}`}
                    onClick={() => handleFlagAiWord(turn.id, turn.word)}
                    aria-label={`Hide and report ${turn.word}`}
                    title="Hide or report word"
                    className="w-7 h-7 rounded-md inline-flex items-center justify-center bg-[#111620] hover:bg-[#2A171B] border border-[#F4EFE6]/10 hover:border-[#EF4444]/40 text-[#94A3B8] hover:text-[#FCA5A5] transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <Flag className="w-3.5 h-3.5" />
                  </button>
                )}
                <span className="text-xs text-[#94A3B8] whitespace-nowrap">
                  {turn.actor === 'starter'
                    ? 'Starter'
                    : turn.actor === 'player'
                      ? 'You'
                      : 'Opponent'}
                </span>
              </div>
            </div>
          );
        })}

        {isThinking && (
          <div className="flex items-center justify-between rounded-lg px-3 py-2 text-xs text-[#94A3B8] bg-[#181F2C]/70 border border-[#F4EFE6]/10">
            <span>
              Opponent is finding a word starting with &ldquo;{chain.requiredLetter}&rdquo;...
            </span>
          </div>
        )}
        <div ref={listEndRef} />
      </div>

      {/* Input Form */}
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-2.5 shrink-0">
        <div>
          <label
            htmlFor="word-chain-input"
            className="block text-xs font-medium text-[#CBD5E1] mb-1.5"
          >
            Enter a single English word starting with &ldquo;{chain.requiredLetter}&rdquo;
          </label>
          <div className="flex items-center gap-2">
            <input
              ref={inputRef}
              id="word-chain-input"
              data-testid="word-chain-input"
              type="text"
              autoComplete="off"
              spellCheck={false}
              disabled={isThinking}
              value={inputValue}
              onChange={(e) => {
                setInputValue(e.target.value);
                if (validationError) setValidationError(null);
              }}
              placeholder={`Word starting with ${chain.requiredLetter}...`}
              className="flex-1 min-h-[44px] rounded-lg bg-[#111620] border border-[#F4EFE6]/15 px-3.5 text-sm text-[#F4EFE6] placeholder:text-[#64748B] focus:outline-none focus:border-[#14B8A6] disabled:opacity-60"
            />
            <button
              type="submit"
              data-testid="word-chain-submit"
              disabled={isThinking}
              className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-lg bg-[#14B8A6] hover:bg-[#0D9488] text-[#081214] text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <Send className="w-4 h-4" />
              <span>Submit</span>
            </button>
          </div>
        </div>

        {validationError && (
          <div
            role="alert"
            data-testid="word-chain-error"
            className="flex items-center gap-2 rounded-lg bg-[#2A171B] border border-[#EF4444]/40 px-3 py-2 text-xs text-[#FECACA]"
          >
            <AlertCircle className="w-4 h-4 text-[#F87171] shrink-0" />
            <span>{validationError}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-[#94A3B8]">
          <span>
            {chain.turns.length} {chain.turns.length === 1 ? 'word' : 'words'} in session
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              data-testid="word-chain-skip-ad"
              disabled={isThinking || isSkippingAd}
              onClick={() => void handleSkipLetterWithAd()}
              aria-label="Watch rewarded ad to skip current letter"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#111620] hover:bg-[#12332D] border border-[#14B8A6]/40 text-xs font-semibold text-[#99F6E4] transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              <PlayCircle className="w-3.5 h-3.5 text-[#14B8A6]" />
              <span>{isSkippingAd ? 'Opening Ad...' : 'Skip Letter'}</span>
            </button>
            <button
              type="button"
              data-testid="word-chain-restart"
              onClick={handleRestart}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#111620] hover:bg-[#232C3D] border border-[#F4EFE6]/15 text-xs font-semibold text-[#E7DFD3] transition-colors whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>New Chain</span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );

  if (isSection) {
    return (
      <main
        data-testid="word-chain-section"
        className="w-screen h-screen overflow-hidden bg-[#111620] text-[#F4EFE6] flex flex-col"
      >
        <header className="shrink-0 flex items-center justify-between gap-2 sm:gap-3 px-3 sm:px-4 py-2.5 bg-[#141923] border-b border-[#F4EFE6]/10">
          <div className="flex items-center gap-2 min-w-0 shrink-0">
            <span className="font-display font-bold text-base sm:text-lg tracking-tight text-[#F4EFE6] whitespace-nowrap shrink-0">
              AI Craft
            </span>
            <span aria-hidden="true" className="hidden sm:inline opacity-35">·</span>
            <span className="hidden sm:inline-flex items-center gap-1.5 text-sm font-semibold text-[#14B8A6] whitespace-nowrap">
              <Link2 className="w-3.5 h-3.5" />
              <span>Word Chain</span>
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {!isOnline && (
              <span
                data-testid="word-chain-offline-badge"
                className="inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-lg bg-[#2A171B] border border-[#EF4444]/40 text-xs font-semibold text-[#FECACA] whitespace-nowrap shrink-0"
              >
                <WifiOff className="w-3.5 h-3.5 text-[#F87171]" />
                <span className="hidden sm:inline">Offline · Local Bank</span>
                <span className="sm:hidden">Offline</span>
              </span>
            )}

            {onSwitchToAlchemy && (
              <button
                type="button"
                data-testid="switch-to-alchemy-btn"
                onClick={onSwitchToAlchemy}
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-lg bg-[#181F2C] hover:bg-[#232C3D] border border-[#E07A38]/40 text-xs font-semibold text-[#F4EFE6] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FlaskConical className="w-3.5 h-3.5 text-[#E07A38] shrink-0" />
                <span>
                  <span className="hidden sm:inline">Classic </span>Alchemy
                </span>
              </button>
            )}

            {onToggleMute && (
              <button
                type="button"
                onClick={onToggleMute}
                aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-[#181F2C] hover:bg-[#232C3D] border border-[#F4EFE6]/15 text-[#F4EFE6] transition-colors cursor-pointer"
              >
                {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
            )}

            <button
              type="button"
              data-testid="word-chain-back-title"
              onClick={onClose}
              aria-label="Return to Title Screen"
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-lg bg-[#181F2C] hover:bg-[#232C3D] border border-[#F4EFE6]/15 text-xs font-semibold text-[#E7DFD3] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Home className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Title Screen</span>
            </button>
          </div>
        </header>

        <section className="flex-1 min-h-0 flex items-stretch justify-center p-3 sm:p-5">
          {boardContent}
        </section>
        {footerBanner}
      </main>
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="word-chain-title"
      className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#0B0F17]/75"
    >
      {boardContent}
    </div>
  );
};
