import { useEffect, useRef, useState, type FC, type FormEvent, type ReactNode } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Flag,
  Flame,
  FlaskConical,
  HelpCircle,
  Home,
  Link2,
  RotateCcw,
  Send,
  Shield,
  Skull,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  WifiOff,
  X,
  Zap,
} from 'lucide-react';
import { adMobService } from '../game/adMobService';
import { craftAudio } from '../game/craftAudio';
import { fetchWithTimeout, isDeviceOnline } from '../game/networkGuard';
import {
  hasSeenTutorial,
  markTutorialSeen,
  WORD_CHAIN_TUTORIAL_STEPS,
} from '../game/spotlightTutorial';
import { SpotlightTutorial } from './SpotlightTutorial';
import {
  appendWordChainTurn,
  BASE_TURN_SECONDS,
  calculateAiCounterDamage,
  calculatePlayerDamage,
  classifyLocalWordInput,
  createInitialWordChainState,
  FEVER_FAST_WINDOW_MS,
  FEVER_REQUIRED_FAST_TURNS,
  findClosestSpellingSuggestion,
  flagAiWordTurn,
  getDisplayedChainWords,
  getMistakeHpPenalty,
  getRequiredNextLetter,
  getTurnDurationSeconds,
  isExactWordInChain,
  loadBestWordChainStreak,
  lookupLocalWordMeaning,
  MAX_BATTLE_HP,
  pickFallbackWord,
  replaceLatestAiTurnWord,
  resetChainAfterTimeout,
  saveBestWordChainStreak,
  TIMEOUT_HP_PENALTY,
  validatePlayerWord,
  type WordChainErrorType,
  type WordChainState,
} from '../game/wordChain';

interface WordChainApiResponse {
  // Strict 9-field schema
  isValid?: boolean;
  errorType?: WordChainErrorType;
  suggestedSpelling?: string | null;
  feedbackMessage?: string | null;
  playerWordMeaning?: string | null;
  aiReplyWord?: string | null;
  aiReplyEmoji?: string | null;
  aiReplyMeaning?: string | null;
  aiReactionTaunt?: string;
  // Backward-compatible legacy fields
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

interface FloatingBadge {
  id: number;
  text: string;
  isCrit?: boolean;
  isFever?: boolean;
}

interface ErrorBannerState {
  message: string;
  hpPenalty: number;
  suggestedSpelling: string | null;
}

interface LifelinesUsedState {
  reroll: boolean;
  freeze: boolean;
  wildcard: boolean;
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

const INITIAL_TAUNTS = [
  "Think fast—let's see how long your chain lasts!",
  'Ready to duel? Drop your best vocabulary!',
  'Watch the clock and aim for trap letters!',
];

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
  const floatIdRef = useRef<number>(1);
  const abortRef = useRef<AbortController | null>(null);
  const focusTimerRef = useRef<number | null>(null);
  const floatTimersRef = useRef<number[]>([]);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listEndRef = useRef<HTMLDivElement | null>(null);
  const turnStartedAtRef = useRef<number>(Date.now());
  const timeoutHandledRef = useRef<boolean>(false);
  const isSubmittingRef = useRef<boolean>(false);

  const nextId = (prefix: string) => `${prefix}-${msgIdRef.current++}`;

  // Core chain state
  const [chain, setChain] = useState<WordChainState>(() =>
    createInitialWordChainState(undefined, Date.now(), 'starter-0')
  );
  const [bestStreak, setBestStreak] = useState<number>(() => loadBestWordChainStreak());
  const [matchBestStreak, setMatchBestStreak] = useState<number>(0);
  const [longestWord, setLongestWord] = useState<string>('');
  const [wordsLearned, setWordsLearned] = useState<number>(1);

  // 1v1 Battle state
  const [playerHp, setPlayerHp] = useState<number>(MAX_BATTLE_HP);
  const [aiHp, setAiHp] = useState<number>(MAX_BATTLE_HP);
  const [matchResult, setMatchResult] = useState<'victory' | 'defeat' | null>(null);
  const [aiTaunt, setAiTaunt] = useState<string>(() => INITIAL_TAUNTS[0]);
  const [fastTurnStreak, setFastTurnStreak] = useState<number>(0);

  // Escalating turn timer (paused during API calls)
  const [turnDurationMs, setTurnDurationMs] = useState<number>(BASE_TURN_SECONDS * 1000);
  const [timeLeftMs, setTimeLeftMs] = useState<number>(BASE_TURN_SECONDS * 1000);

  // Lifelines (1 use each per match)
  const [lifelinesUsed, setLifelinesUsed] = useState<LifelinesUsedState>({
    reroll: false,
    freeze: false,
    wildcard: false,
  });
  const [wildcardActive, setWildcardActive] = useState<boolean>(false);

  // Input & feedback state
  const [inputValue, setInputValue] = useState<string>('');
  const [errorBanner, setErrorBanner] = useState<ErrorBannerState | null>(null);
  const [shakeKey, setShakeKey] = useState<number>(0);
  const [isThinking, setIsThinking] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [aiDamagePopup, setAiDamagePopup] = useState<FloatingBadge | null>(null);
  const [playerDamagePopup, setPlayerDamagePopup] = useState<FloatingBadge | null>(null);
  const [tutorialOpen, setTutorialOpen] = useState<boolean>(() => !hasSeenTutorial('word-chain'));

  // Mobile keyboard & visualViewport tracking
  const [viewportMetrics, setViewportMetrics] = useState<{
    height: number | null;
    offsetTop: number;
    isKeyboardOpen: boolean;
    isCompactHeight: boolean;
  }>(() => {
    if (typeof window === 'undefined') {
      return { height: null, offsetTop: 0, isKeyboardOpen: false, isCompactHeight: false };
    }
    const h = window.visualViewport ? Math.round(window.visualViewport.height) : window.innerHeight;
    return {
      height: window.visualViewport ? h : null,
      offsetTop: 0,
      isKeyboardOpen: false,
      isCompactHeight: h <= 560,
    };
  });

  const feverActive = fastTurnStreak >= FEVER_REQUIRED_FAST_TURNS;

  const scheduleFloatClear = (
    setter: (updater: (prev: FloatingBadge | null) => FloatingBadge | null) => void,
    badgeId: number
  ) => {
    const timer = window.setTimeout(() => {
      setter((prev) => (prev?.id === badgeId ? null : prev));
    }, 1150);
    floatTimersRef.current.push(timer);
  };

  const triggerAiDamagePopup = (damage: number, isCrit: boolean, isFever: boolean) => {
    const id = floatIdRef.current++;
    setAiDamagePopup({
      id,
      text: `-${damage} DMG`,
      isCrit,
      isFever,
    });
    scheduleFloatClear(setAiDamagePopup, id);
  };

  const triggerPlayerDamagePopup = (damage: number) => {
    const id = floatIdRef.current++;
    setPlayerDamagePopup({
      id,
      text: `-${damage} HP`,
    });
    scheduleFloatClear(setPlayerDamagePopup, id);
  };

  const triggerInputShake = () => {
    setShakeKey((prev) => prev + 1);
  };

  // Track window.visualViewport + window resize for dynamic mobile keyboard resizing (iOS & Android)
  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return;
    const vv = window.visualViewport;

    const updateViewport = () => {
      const height = vv ? Math.round(vv.height) : window.innerHeight;
      const offsetTop = vv ? Math.max(0, Math.round(vv.offsetTop)) : 0;
      const heightDelta = vv ? window.innerHeight - vv.height : 0;
      const isKeyboardOpen = heightDelta > 120;
      const isCompactHeight = isKeyboardOpen || height <= 560;
      setViewportMetrics({ height, offsetTop, isKeyboardOpen, isCompactHeight });
    };

    updateViewport();
    vv?.addEventListener('resize', updateViewport);
    vv?.addEventListener('scroll', updateViewport);
    window.addEventListener('resize', updateViewport);
    return () => {
      vv?.removeEventListener('resize', updateViewport);
      vv?.removeEventListener('scroll', updateViewport);
      window.removeEventListener('resize', updateViewport);
    };
  }, [isOpen]);

  // Cleanup timers and in-flight requests on unmount
  useEffect(() => {
    return () => {
      sessionIdRef.current += 1;
      abortRef.current?.abort();
      abortRef.current = null;
      if (focusTimerRef.current !== null) {
        window.clearTimeout(focusTimerRef.current);
        focusTimerRef.current = null;
      }
      for (const timer of floatTimersRef.current) {
        window.clearTimeout(timer);
      }
      floatTimersRef.current = [];
    };
  }, []);

  // Escape key closes modal cleanly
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
    const shouldShowTour = !hasSeenTutorial('word-chain');
    setTutorialOpen(shouldShowTour);
    turnStartedAtRef.current = Date.now();
    if (!shouldShowTour) {
      inputRef.current?.focus();
    }
  }, [isOpen]);

  // Auto-scroll chain history to the newest word
  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [chain.turns.length, isThinking]);

  // Escalating turn countdown timer (pauses immediately when isThinking, matchResult, or tutorialOpen)
  useEffect(() => {
    if (!isOpen || isThinking || matchResult !== null || tutorialOpen) return;

    timeoutHandledRef.current = false;
    let lastTick = performance.now();

    const intervalId = window.setInterval(() => {
      const now = performance.now();
      const delta = now - lastTick;
      lastTick = now;

      setTimeLeftMs((prev) => {
        const next = Math.max(0, prev - delta);
        return next;
      });
    }, 100);

    return () => window.clearInterval(intervalId);
  }, [isOpen, isThinking, matchResult, tutorialOpen]);

  // Handle turn timeout cleanly when timer hits 0
  useEffect(() => {
    if (!isOpen || isThinking || matchResult !== null || tutorialOpen) return;
    if (timeLeftMs > 0) {
      timeoutHandledRef.current = false;
      return;
    }
    if (timeoutHandledRef.current) return;

    timeoutHandledRef.current = true;
    craftAudio.playWordError();
    triggerInputShake();
    triggerPlayerDamagePopup(TIMEOUT_HP_PENALTY);
    setFastTurnStreak(0);
    setWildcardActive(false);

    const nextPlayerHp = Math.max(0, playerHp - TIMEOUT_HP_PENALTY);
    setPlayerHp(nextPlayerHp);

    if (nextPlayerHp <= 0) {
      setMatchResult('defeat');
      setAiTaunt('Out of time! Better luck on the rematch.');
      setErrorBanner({
        message: "Time's up! You ran out of HP.",
        hpPenalty: TIMEOUT_HP_PENALTY,
        suggestedSpelling: null,
      });
      craftAudio.playMatchEnd(false);
      return;
    }

    setChain((prev) => resetChainAfterTimeout(prev, nextId('timeout')));
    setWordsLearned((prev) => prev + 1);
    setInputValue('');
    setAiTaunt('Too slow! Fresh letter—try to keep up!');
    setErrorBanner({
      message: "Time's up! Chain reset with a fresh letter.",
      hpPenalty: TIMEOUT_HP_PENALTY,
      suggestedSpelling: null,
    });

    const resetDuration = BASE_TURN_SECONDS * 1000;
    setTurnDurationMs(resetDuration);
    setTimeLeftMs(resetDuration);
    turnStartedAtRef.current = Date.now();
    inputRef.current?.focus();
  }, [isOpen, isThinking, matchResult, tutorialOpen, timeLeftMs, playerHp]);

  const handleCloseTutorial = () => {
    markTutorialSeen('word-chain');
    setTutorialOpen(false);
    turnStartedAtRef.current = Date.now();
  };

  const handleRestart = () => {
    sessionIdRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    timeoutHandledRef.current = false;
    isSubmittingRef.current = false;

    const fresh = createInitialWordChainState(undefined, Date.now(), nextId('starter'));
    setChain(fresh);
    setPlayerHp(MAX_BATTLE_HP);
    setAiHp(MAX_BATTLE_HP);
    setMatchResult(null);
    setMatchBestStreak(0);
    setLongestWord('');
    setWordsLearned(1);
    setFastTurnStreak(0);
    setLifelinesUsed({ reroll: false, freeze: false, wildcard: false });
    setWildcardActive(false);
    setInputValue('');
    setErrorBanner(null);
    setIsThinking(false);
    setIsSubmitting(false);
    setAiDamagePopup(null);
    setPlayerDamagePopup(null);
    setAiTaunt(INITIAL_TAUNTS[Math.floor(Math.random() * INITIAL_TAUNTS.length)]);

    const baseMs = BASE_TURN_SECONDS * 1000;
    setTurnDurationMs(baseMs);
    setTimeLeftMs(baseMs);
    turnStartedAtRef.current = Date.now();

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

  const applyPlayerMistakePenalty = (
    errorType: Exclude<WordChainErrorType, 'none'>,
    message: string,
    suggestedSpelling: string | null,
    taunt?: string
  ) => {
    const penalty = getMistakeHpPenalty(errorType);
    craftAudio.playWordError();
    triggerInputShake();
    setFastTurnStreak(0);
    setErrorBanner({
      message,
      hpPenalty: penalty,
      suggestedSpelling,
    });
    if (taunt) {
      setAiTaunt(taunt);
    }

    if (penalty > 0) {
      triggerPlayerDamagePopup(penalty);
      const nextHp = Math.max(0, playerHp - penalty);
      setPlayerHp(nextHp);
      if (nextHp <= 0) {
        setMatchResult('defeat');
        craftAudio.playMatchEnd(false);
      }
    }
  };

  // Lifeline 1: Reroll AI's current word
  const handleRerollLifeline = async () => {
    if (lifelinesUsed.reroll || isSubmittingRef.current || isThinking || matchResult !== null) {
      return;
    }

    isSubmittingRef.current = true;
    setIsSubmitting(true);

    const activeSession = sessionIdRef.current;
    const currentLast = chain.turns[chain.turns.length - 1];
    const startLetter = currentLast?.word?.charAt(0).toUpperCase() || 'A';
    // Derive strictly from displayed chain so reroll never carries stale history
    const displayedWords = getDisplayedChainWords(chain);

    craftAudio.playLifeline();
    setLifelinesUsed((prev) => ({ ...prev, reroll: true }));
    setErrorBanner(null);

    const applyRerollResult = (
      word: string,
      emoji: string,
      meaning: string,
      source: 'gemini' | 'fallback',
      taunt: string,
      exhausted = false
    ) => {
      if (sessionIdRef.current !== activeSession) return;
      setChain((prev) =>
        replaceLatestAiTurnWord(prev, {
          word,
          emoji,
          meaning,
          source,
          exhausted,
        })
      );
      setWordsLearned((prev) => prev + 1);
      setAiTaunt(taunt);
      const freshDuration = getTurnDurationSeconds(chain.playerScore) * 1000;
      setTurnDurationMs(freshDuration);
      setTimeLeftMs(freshDuration);
      turnStartedAtRef.current = Date.now();
    };

    if (!isOnline) {
      try {
        const pick = pickFallbackWord(startLetter, displayedWords);
        applyRerollResult(
          pick.word,
          pick.emoji,
          pick.meaning,
          'fallback',
          `Reroll? Alright, try tackling "${pick.word}" instead!`,
          pick.exhausted
        );
        inputRef.current?.focus();
      } finally {
        isSubmittingRef.current = false;
        setIsSubmitting(false);
      }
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
        body: JSON.stringify({
          reroll: true,
          rerollStartLetter: startLetter,
          usedWords: displayedWords,
        }),
        timeoutMs: 10000,
        signal: controller.signal,
      });

      if (sessionIdRef.current !== activeSession || controller.signal.aborted) return;
      if (!res.ok) throw new Error(`HTTP ${res.status}`);

      const data = (await res.json()) as WordChainApiResponse;
      if (sessionIdRef.current !== activeSession || controller.signal.aborted) return;

      const rawWord =
        (typeof data.aiReplyWord === 'string' && data.aiReplyWord.trim()) ||
        (typeof data.aiWord === 'string' && data.aiWord.trim()) ||
        '';
      if (rawWord && /^[a-zA-Z]{2,24}$/.test(rawWord)) {
        applyRerollResult(
          rawWord,
          data.aiReplyEmoji?.trim() || data.emoji?.trim() || '🔄',
          data.aiReplyMeaning?.trim() ||
            lookupLocalWordMeaning(rawWord) ||
            `noun — a fresh word starting with "${startLetter}"`,
          data.source === 'gemini' ? 'gemini' : 'fallback',
          data.aiReactionTaunt?.trim() || `Fair enough—let's switch to "${rawWord}"!`,
          Boolean(data.exhausted)
        );
      } else {
        const pick = pickFallbackWord(startLetter, displayedWords);
        applyRerollResult(
          pick.word,
          pick.emoji,
          pick.meaning,
          'fallback',
          `Reroll accepted—here's "${pick.word}"!`,
          pick.exhausted
        );
      }
    } catch {
      if (sessionIdRef.current !== activeSession || controller.signal.aborted) return;
      const pick = pickFallbackWord(startLetter, displayedWords);
      applyRerollResult(
        pick.word,
        pick.emoji,
        pick.meaning,
        'fallback',
        `Reroll accepted—here's "${pick.word}"!`,
        pick.exhausted
      );
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      if (sessionIdRef.current === activeSession) {
        isSubmittingRef.current = false;
        setIsSubmitting(false);
        setIsThinking(false);
        focusTimerRef.current = window.setTimeout(() => {
          focusTimerRef.current = null;
          inputRef.current?.focus();
        }, 20);
      }
    }
  };

  // Lifeline 2: Freeze / +5s to turn timer
  const handleFreezeLifeline = () => {
    if (lifelinesUsed.freeze || isThinking || matchResult !== null) return;
    craftAudio.playLifeline();
    setLifelinesUsed((prev) => ({ ...prev, freeze: true }));
    setTimeLeftMs((prev) => {
      const boosted = prev + 5000;
      setTurnDurationMs((dur) => Math.max(dur, boosted));
      return boosted;
    });
    setAiTaunt('Buying extra time? Smart play—make it count!');
    inputRef.current?.focus();
  };

  // Lifeline 3: Wildcard (start next word with ANY letter)
  const handleWildcardLifeline = () => {
    if (lifelinesUsed.wildcard || isThinking || matchResult !== null) return;
    const nextActive = !wildcardActive;
    setWildcardActive(nextActive);
    if (nextActive) {
      craftAudio.playLifeline();
      setAiTaunt('Wildcard active! Any starting letter goes this turn.');
      setErrorBanner(null);
    }
    inputRef.current?.focus();
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isSubmittingRef.current || isThinking || matchResult !== null) return;

    // Acquire synchronous lock immediately to prevent double-Enter / double-click race conditions
    isSubmittingRef.current = true;
    setIsSubmitting(true);

    // Derive duplicate-check list strictly from the exact visible chain rendered in the UI
    const displayedChainWords = getDisplayedChainWords(chain);
    const requiredLetter = chain.requiredLetter;
    const usingWildcard = wildcardActive && !lifelinesUsed.wildcard;
    const precheck = classifyLocalWordInput(
      inputValue,
      requiredLetter,
      displayedChainWords,
      usingWildcard
    );

    if (!precheck.ok) {
      if (precheck.hpPenalty === 0) {
        setErrorBanner({
          message: precheck.feedbackMessage,
          hpPenalty: 0,
          suggestedSpelling: null,
        });
        isSubmittingRef.current = false;
        setIsSubmitting(false);
        inputRef.current?.focus();
        return;
      }

      const localTaunt =
        precheck.errorType === 'wrong_letter'
          ? `Eyes on the board—you needed "${requiredLetter}"!`
          : precheck.errorType === 'already_used'
            ? 'No recycling old words in this arena!'
            : 'That does not look like a valid word!';

      applyPlayerMistakePenalty(precheck.errorType, precheck.feedbackMessage, null, localTaunt);
      isSubmittingRef.current = false;
      setIsSubmitting(false);
      inputRef.current?.focus();
      return;
    }

    const activeSession = sessionIdRef.current;
    const playerWord = precheck.normalizedWord;
    const typingElapsedMs = Math.max(0, Date.now() - turnStartedAtRef.current);
    const aiRequiredLetter = getRequiredNextLetter(playerWord);
    const nextUsedWords = [...displayedChainWords, playerWord];

    setErrorBanner(null);

    const resolveValidTurn = (
      playerMeaning: string,
      aiWord: string,
      aiEmoji: string,
      aiMeaning: string,
      taunt: string,
      source: 'gemini' | 'fallback',
      exhausted = false
    ) => {
      if (sessionIdRef.current !== activeSession) return;

      // Consume Wildcard lifeline once a valid word is accepted
      if (usingWildcard) {
        setLifelinesUsed((prev) => ({ ...prev, wildcard: true }));
        setWildcardActive(false);
      }

      // Fever check: 3 consecutive valid words submitted under 4 seconds each
      const isFastMove = typingElapsedMs <= FEVER_FAST_WINDOW_MS;
      const nextFastStreak = isFastMove ? fastTurnStreak + 1 : 0;
      const isFeverHit = feverActive || nextFastStreak >= FEVER_REQUIRED_FAST_TURNS;
      setFastTurnStreak(nextFastStreak);

      // Compute player damage
      const dmg = calculatePlayerDamage(playerWord, isFeverHit);
      const nextAiHp = Math.max(0, aiHp - dmg.totalDamage);
      const nextPlayerScore = chain.playerScore + 1;

      // Audio + Haptics
      if (dmg.isCrit) {
        craftAudio.playCriticalHit();
      } else {
        craftAudio.playWordValid();
      }

      // Stats & Best Streak persistence
      setMatchBestStreak((prev) => Math.max(prev, nextPlayerScore));
      setLongestWord((prev) => (playerWord.length > prev.length ? playerWord : prev));
      setBestStreak((prevBest) => {
        if (nextPlayerScore > prevBest) {
          saveBestWordChainStreak(nextPlayerScore);
          return nextPlayerScore;
        }
        return prevBest;
      });

      setInputValue('');
      triggerAiDamagePopup(dmg.totalDamage, dmg.isCrit, isFeverHit);
      setAiHp(nextAiHp);

      // Append player turn first
      if (nextAiHp <= 0) {
        setChain((prev) =>
          appendWordChainTurn(prev, {
            id: nextId('player'),
            word: playerWord,
            emoji: dmg.isCrit ? '💥' : isFeverHit ? '🔥' : '⚔️',
            meaning: playerMeaning,
            damage: dmg.totalDamage,
            isCrit: dmg.isCrit,
            isFever: isFeverHit,
            actor: 'player',
            source: 'player',
          })
        );
        setWordsLearned((prev) => prev + 1);
        setAiTaunt(
          dmg.isCrit
            ? `Critical "${dmg.endingLetter}" finisher! You completely crushed me!`
            : 'Direct hit! You win this duel!'
        );
        setMatchResult('victory');
        craftAudio.playMatchEnd(true);
        return;
      }

      // AI survives -> append player turn + AI counter-reply turn
      const aiCounterDmg = calculateAiCounterDamage(aiWord);
      const nextPlayerHp = Math.max(0, playerHp - aiCounterDmg);

      setChain((prev) => {
        const afterPlayer = appendWordChainTurn(prev, {
          id: nextId('player'),
          word: playerWord,
          emoji: dmg.isCrit ? '💥' : isFeverHit ? '🔥' : '🔤',
          meaning: playerMeaning,
          damage: dmg.totalDamage,
          isCrit: dmg.isCrit,
          isFever: isFeverHit,
          actor: 'player',
          source: 'player',
        });
        return appendWordChainTurn(afterPlayer, {
          id: nextId('ai'),
          word: aiWord,
          emoji: aiEmoji,
          meaning: aiMeaning,
          damage: aiCounterDmg,
          actor: 'ai',
          source,
          exhausted,
        });
      });

      setWordsLearned((prev) => prev + 2);
      setAiTaunt(taunt);
      setPlayerHp(nextPlayerHp);
      triggerPlayerDamagePopup(aiCounterDmg);

      if (nextPlayerHp <= 0) {
        setMatchResult('defeat');
        craftAudio.playMatchEnd(false);
        return;
      }

      // Escalating turn timer for next turn
      const nextTurnMs = getTurnDurationSeconds(nextPlayerScore) * 1000;
      setTurnDurationMs(nextTurnMs);
      setTimeLeftMs(nextTurnMs);
      turnStartedAtRef.current = Date.now();
    };

    // Offline fallback path
    if (!isOnline) {
      try {
        const suggestion = findClosestSpellingSuggestion(
          playerWord,
          usingWildcard ? null : requiredLetter
        );
        if (suggestion && !lookupLocalWordMeaning(playerWord)) {
          const missingVowel = !/[aeiouy]/i.test(playerWord);
          const likelyTypo =
            Math.abs(suggestion.length - playerWord.length) === 1 &&
            playerWord.length >= 6 &&
            suggestion.toLowerCase().startsWith(playerWord.slice(0, 2).toLowerCase());
          if (missingVowel || likelyTypo) {
            applyPlayerMistakePenalty(
              'misspelled',
              `Spelling mistake! Did you mean ${suggestion}?`,
              suggestion,
              'Almost! Fix that spelling before the clock runs out.'
            );
            inputRef.current?.focus();
            return;
          }
        }
        if (!/[aeiouy]/i.test(playerWord)) {
          applyPlayerMistakePenalty(
            'not_a_word',
            'Not a recognized English word',
            null,
            'Even my offline dictionary does not know that one!'
          );
          inputRef.current?.focus();
          return;
        }

        const localPick = pickFallbackWord(aiRequiredLetter, nextUsedWords);
        const localPlayerMeaning =
          lookupLocalWordMeaning(playerWord) ??
          `noun — a ${playerWord.length}-letter English word played in the chain`;
        resolveValidTurn(
          localPlayerMeaning,
          localPick.word,
          localPick.emoji,
          localPick.meaning,
          `Solid link! Now handle "${localPick.word}".`,
          'fallback',
          localPick.exhausted
        );
        inputRef.current?.focus();
      } finally {
        isSubmittingRef.current = false;
        setIsSubmitting(false);
      }
      return;
    }

    // Online Gemini validation + battle turn
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setIsThinking(true);

    try {
      const res = await fetchWithTimeout('/api/word-chain', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          playerWord,
          requiredLetter,
          usedWords: displayedChainWords,
          wildcardActive: usingWildcard,
        }),
        timeoutMs: 12000,
        signal: controller.signal,
      });

      if (sessionIdRef.current !== activeSession || controller.signal.aborted) return;
      if (!res.ok) throw new Error(`HTTP ${res.status}`);

      const data = (await res.json()) as WordChainApiResponse;
      if (sessionIdRef.current !== activeSession || controller.signal.aborted) return;

      const isInvalid =
        data.isValid === false || data.accepted === false || data.isValidPlayerWord === false;
      if (isInvalid) {
        const errorType: Exclude<WordChainErrorType, 'none'> =
          data.errorType && data.errorType !== 'none' ? data.errorType : 'not_a_word';
        const suggested =
          typeof data.suggestedSpelling === 'string' && data.suggestedSpelling.trim()
            ? data.suggestedSpelling.trim().toUpperCase()
            : null;
        const message =
          data.feedbackMessage?.trim() ||
          data.reason?.trim() ||
          data.rejectReason?.trim() ||
          (errorType === 'misspelled' && suggested
            ? `Spelling mistake! Did you mean ${suggested}?`
            : 'Not a recognized English word');

        // Belt-and-suspenders sync guard: never show "Already used in this chain!" unless
        // the exact normalized word is visibly present in the current displayed chain.
        const isFalseDuplicateRejection =
          (errorType === 'already_used' || /already used/i.test(message)) &&
          !isExactWordInChain(playerWord, displayedChainWords);

        if (!isFalseDuplicateRejection) {
          const taunt =
            data.aiReactionTaunt?.trim() ||
            data.reply?.trim() ||
            (errorType === 'misspelled'
              ? 'Slip of the fingers? Fix that spelling quick!'
              : 'Nice try—give me a real English word!');

          applyPlayerMistakePenalty(errorType, message, suggested, taunt);
          return;
        }
      }

      const rawAiWord =
        (typeof data.aiReplyWord === 'string' && data.aiReplyWord.trim()) ||
        (typeof data.aiWord === 'string' && data.aiWord.trim()) ||
        (typeof data.word === 'string' && data.word.trim()) ||
        '';
      const playerMeaning =
        data.playerWordMeaning?.trim() ||
        lookupLocalWordMeaning(playerWord) ||
        `noun — an English vocabulary word played in the chain`;
      const candidateCheck = validatePlayerWord(rawAiWord, aiRequiredLetter, nextUsedWords);

      if (candidateCheck.valid) {
        const aiWord = candidateCheck.normalizedWord;
        const aiEmoji =
          (typeof data.aiReplyEmoji === 'string' && data.aiReplyEmoji.trim()) ||
          (typeof data.emoji === 'string' && data.emoji.trim()) ||
          '✨';
        const aiMeaning =
          data.aiReplyMeaning?.trim() ||
          lookupLocalWordMeaning(aiWord) ||
          `noun — a word linking from "${aiRequiredLetter}"`;
        const taunt =
          data.aiReactionTaunt?.trim() ||
          data.reply?.trim() ||
          `Your move—start with "${getRequiredNextLetter(aiWord)}"!`;

        resolveValidTurn(
          playerMeaning,
          aiWord,
          aiEmoji,
          aiMeaning,
          taunt,
          data.source === 'gemini' ? 'gemini' : 'fallback',
          Boolean(data.exhausted)
        );
      } else {
        const localPick = pickFallbackWord(aiRequiredLetter, nextUsedWords);
        resolveValidTurn(
          playerMeaning,
          localPick.word,
          localPick.emoji,
          localPick.meaning,
          data.aiReactionTaunt?.trim() || `Here's my counter: "${localPick.word}"!`,
          'fallback',
          localPick.exhausted
        );
      }
    } catch {
      if (sessionIdRef.current !== activeSession || controller.signal.aborted) return;
      const localPick = pickFallbackWord(aiRequiredLetter, nextUsedWords);
      const localPlayerMeaning =
        lookupLocalWordMeaning(playerWord) ??
        `noun — a ${playerWord.length}-letter English word played in the chain`;
      resolveValidTurn(
        localPlayerMeaning,
        localPick.word,
        localPick.emoji,
        localPick.meaning,
        `Connection hiccup—my backup word is "${localPick.word}"!`,
        'fallback',
        localPick.exhausted
      );
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      if (sessionIdRef.current === activeSession) {
        isSubmittingRef.current = false;
        setIsSubmitting(false);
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
  const timePct = Math.max(0, Math.min(100, (timeLeftMs / Math.max(1, turnDurationMs)) * 100));
  const secondsDisplay = (timeLeftMs / 1000).toFixed(1);
  const timerUrgent = timeLeftMs <= 3000;
  const timerWarn = timeLeftMs <= 5500 && !timerUrgent;
  const playerHpPct = Math.max(0, Math.min(100, (playerHp / MAX_BATTLE_HP) * 100));
  const aiHpPct = Math.max(0, Math.min(100, (aiHp / MAX_BATTLE_HP) * 100));

  const isCompact = viewportMetrics.isCompactHeight;

  const dynamicViewportStyle =
    viewportMetrics.height !== null
      ? {
          height: `${viewportMetrics.height}px`,
          top: `${viewportMetrics.offsetTop}px`,
        }
      : undefined;

  const boardContent = (
    <div
      className={
        isSection
          ? `w-full max-w-2xl flex-1 min-h-0 rounded-xl bg-[#181F2C] border border-[#F4EFE6]/15 ${
              isCompact ? 'p-2' : 'p-3 sm:p-5'
            } shadow-[0_24px_60px_rgba(0,0,0,0.45)] flex flex-col overflow-hidden relative`
          : `w-full max-w-xl h-full sm:h-auto sm:max-h-[90dvh] rounded-xl bg-[#181F2C] border border-[#F4EFE6]/15 ${
              isCompact ? 'p-2' : 'p-3 sm:p-5'
            } shadow-[0_24px_60px_rgba(0,0,0,0.65)] flex flex-col overflow-hidden relative`
      }
    >
      {/* TOP ZONE (Fixed, Compact): Header + HP Bars + Timer + AI Taunt + Current Word Card */}
      <div className={`shrink-0 ${isCompact ? 'space-y-1.5 mb-1.5' : 'space-y-2 mb-2'}`}>
        {/* Compact Header */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center flex-wrap gap-x-1.5 gap-y-0.5 text-xs font-semibold min-w-0">
            <span className="inline-flex items-center gap-1 text-[#14B8A6]">
              <Link2 className="w-3.5 h-3.5 shrink-0" />
              <span id="word-chain-title">Word Chain</span>
            </span>
            <span aria-hidden="true" className="opacity-40">
              •
            </span>
            <span data-testid="word-chain-streak" className="font-mono-tabular text-[#CBD5E1]">
              Streak {chain.playerScore}
            </span>
            <span aria-hidden="true" className="opacity-40">
              •
            </span>
            <span data-testid="word-chain-best" className="font-mono-tabular text-[#FBBF24]">
              Best {bestStreak}
            </span>
            {feverActive && (
              <span
                data-testid="word-chain-fever-badge"
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/50 text-[10px] font-bold text-emerald-300 uppercase tracking-wide"
              >
                <Flame className="w-3 h-3 text-amber-400" />
                FEVER 2x
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              data-testid="word-chain-restart"
              onClick={handleRestart}
              aria-label="Start new duel"
              title="New Duel"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#111620] hover:bg-[#232C3D] border border-[#F4EFE6]/15 text-[11px] font-semibold text-[#E7DFD3] transition-colors whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span className="hidden sm:inline">New Duel</span>
            </button>
            {!isSection && (
              <button
                type="button"
                data-testid="wc-help-btn"
                onClick={() => setTutorialOpen(true)}
                aria-label="How to Play"
                title="How to Play"
                className="w-7 h-7 rounded-lg inline-flex items-center justify-center bg-[#111620] hover:bg-[#232C3D] border border-[#14B8A6]/35 text-[#99F6E4] hover:text-[#F4EFE6] transition-colors cursor-pointer"
              >
                <HelpCircle className="w-3.5 h-3.5" />
              </button>
            )}
            {!isSection && onToggleMute && (
              <button
                type="button"
                onClick={onToggleMute}
                aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                className="w-7 h-7 rounded-lg inline-flex items-center justify-center bg-[#111620] hover:bg-[#232C3D] border border-[#F4EFE6]/15 text-[#CBD5E1] hover:text-[#F4EFE6] transition-colors cursor-pointer"
              >
                {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              </button>
            )}
            {!isSection && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close Word Chain"
                className="w-7 h-7 rounded-lg inline-flex items-center justify-center bg-[#111620] hover:bg-[#232C3D] text-[#94A3B8] hover:text-[#F4EFE6] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Compact 1v1 Tug-of-War HP Bars + Turn Timer */}
        <div data-tour="wc-hp-timer" className="space-y-1.5">
        <div className="grid grid-cols-2 gap-2">
          {/* Player HP */}
          <div className="relative rounded-lg bg-[#111620] border border-[#F4EFE6]/10 px-2.5 py-1.5">
            <div className="flex items-center justify-between text-[11px] font-semibold mb-1">
              <span className="inline-flex items-center gap-1 text-[#99F6E4]">
                <Shield className="w-3 h-3 text-[#14B8A6]" />
                <span>You</span>
              </span>
              <span
                data-testid="word-chain-player-hp"
                className={`font-mono-tabular ${
                  playerHp <= 25 ? 'text-[#F87171]' : 'text-[#F4EFE6]'
                }`}
              >
                {playerHp}/{MAX_BATTLE_HP} HP
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-[#1E293B] overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  playerHp <= 25
                    ? 'bg-[#EF4444]'
                    : playerHp <= 50
                      ? 'bg-[#F59E0B]'
                      : 'bg-[#14B8A6]'
                }`}
                style={{ width: `${playerHpPct}%` }}
              />
            </div>
            {playerDamagePopup && (
              <div
                key={playerDamagePopup.id}
                data-testid="word-chain-player-dmg"
                className="animate-wc-dmg-float pointer-events-none absolute -top-2 right-2 px-1.5 py-0.5 rounded bg-[#7F1D1D]/95 border border-[#FCA5A5]/60 text-[10px] font-bold text-[#FECACA] shadow-md"
              >
                {playerDamagePopup.text}
              </div>
            )}
          </div>

          {/* AI HP */}
          <div className="relative rounded-lg bg-[#111620] border border-[#F4EFE6]/10 px-2.5 py-1.5">
            <div className="flex items-center justify-between text-[11px] font-semibold mb-1">
              <span className="inline-flex items-center gap-1 text-[#FDBA74]">
                <Skull className="w-3 h-3 text-[#FB923C]" />
                <span>AI Rival</span>
              </span>
              <span
                data-testid="word-chain-ai-hp"
                className={`font-mono-tabular ${aiHp <= 25 ? 'text-[#34D399]' : 'text-[#F4EFE6]'}`}
              >
                {aiHp}/{MAX_BATTLE_HP} HP
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-[#1E293B] overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#F97316] to-[#EF4444] transition-all duration-300"
                style={{ width: `${aiHpPct}%` }}
              />
            </div>
            {aiDamagePopup && (
              <div
                key={aiDamagePopup.id}
                data-testid="word-chain-ai-dmg"
                className={`animate-wc-dmg-float pointer-events-none absolute -top-3 right-2 inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-extrabold shadow-lg whitespace-nowrap ${
                  aiDamagePopup.isCrit
                    ? 'bg-gradient-to-r from-amber-500 to-emerald-500 text-[#081214] border border-amber-200/80'
                    : 'bg-[#065F46]/95 border border-[#34D399]/60 text-[#A7F3D0]'
                }`}
              >
                {aiDamagePopup.isCrit && (
                  <span data-testid="word-chain-crit-badge">CRITICAL HIT!</span>
                )}
                <span>{aiDamagePopup.text}</span>
              </div>
            )}
          </div>
        </div>

        {/* Slim Escalating Turn Timer */}
        <div className="flex items-center gap-2">
          <div className="flex-1 h-1.5 rounded-full bg-[#111620] overflow-hidden border border-[#F4EFE6]/10">
            <div
              data-testid="word-chain-timer-bar"
              className={`h-full rounded-full transition-all duration-100 ${
                isThinking
                  ? 'bg-[#38BDF8]'
                  : timerUrgent
                    ? 'bg-[#EF4444]'
                    : timerWarn
                      ? 'bg-[#F59E0B]'
                      : 'bg-[#14B8A6]'
              }`}
              style={{ width: `${timePct}%` }}
            />
          </div>
          <span
            data-testid="word-chain-timer-text"
            className={`font-mono-tabular text-[11px] font-semibold w-12 text-right shrink-0 ${
              isThinking
                ? 'text-[#38BDF8]'
                : timerUrgent
                  ? 'text-[#F87171]'
                  : timerWarn
                    ? 'text-[#FBBF24]'
                    : 'text-[#94A3B8]'
            }`}
          >
            {isThinking || tutorialOpen ? 'Paused' : `${secondsDisplay}s`}
          </span>
        </div>
        </div>

        {/* Compact 1-line AI Reactive Taunt Speech Bubble */}
        <div
          data-testid="word-chain-taunt"
          className={`flex items-center gap-2 rounded-lg bg-[#121A28] border border-[#14B8A6]/20 ${
            isCompact ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1.5 text-xs'
          } text-[#CBD5E1]`}
        >
          <span aria-hidden="true" className="text-xs sm:text-sm leading-none shrink-0">
            🤖
          </span>
          <p className="truncate leading-snug">{aiTaunt}</p>
        </div>

        {/* Current Word Card (with Dictionary Meaning + Fever Glow) */}
        <div
          data-tour="wc-current-word"
          data-testid="word-chain-current-card"
          className={`rounded-lg bg-[#111620] ${
            isCompact ? 'px-2.5 py-1.5' : 'px-3 py-2.5'
          } flex items-center justify-between gap-2.5 transition-all duration-300 border ${
            feverActive
              ? 'border-emerald-400 shadow-[0_0_20px_rgba(16,185,129,0.35)]'
              : 'border-[#F4EFE6]/12'
          }`}
        >
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 text-[11px] text-[#94A3B8]">
              <span>Current word</span>
              {fastTurnStreak > 0 && !feverActive && (
                <span className="text-[10px] font-semibold text-amber-300">
                  ⚡ Speed {fastTurnStreak}/{FEVER_REQUIRED_FAST_TURNS}
                </span>
              )}
              {feverActive && (
                <span className="text-[10px] font-bold text-emerald-300">
                  🔥 FEVER MODE · 2x DMG
                </span>
              )}
            </div>
            <div className="mt-0.5 flex items-center gap-1.5 text-base sm:text-lg font-bold text-[#F4EFE6]">
              <span aria-hidden="true" className="shrink-0">
                {lastTurn.emoji}
              </span>
              <span data-testid="word-chain-latest" className="truncate">
                {lastTurn.word.slice(0, -1)}
                <span className="text-[#FBBF24] underline decoration-[#FBBF24]/60 underline-offset-4">
                  {lastTurn.word.slice(-1)}
                </span>
              </span>
            </div>
            {lastTurn.meaning && (
              <p
                data-testid="word-chain-current-meaning"
                className="mt-0.5 text-[11px] text-[#94A3B8] truncate"
                title={lastTurn.meaning}
              >
                {lastTurn.meaning}
              </p>
            )}
          </div>

          <div className="flex items-center gap-1.5 text-right shrink-0 pl-1">
            <ArrowRight className="w-3.5 h-3.5 text-[#94A3B8]" aria-hidden="true" />
            <div>
              <div className="text-[10px] text-[#94A3B8] leading-tight">Start with</div>
              <div
                data-testid="word-chain-required-letter"
                className={`font-mono-tabular text-xl sm:text-2xl font-bold leading-none mt-0.5 ${
                  wildcardActive ? 'text-[#FBBF24]' : 'text-[#14B8A6]'
                }`}
              >
                {wildcardActive ? 'ANY' : chain.requiredLetter}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* MIDDLE ZONE (flex-1 min-h-0 overflow-y-auto): Scrollable Chain History */}
      <div
        data-testid="word-chain-history"
        className="flex-1 min-h-0 overflow-y-auto rounded-lg bg-[#0F141E] border border-[#F4EFE6]/10 p-2 sm:p-2.5 space-y-1.5 mb-2"
      >
        {chain.turns.map((turn, idx) => {
          const isPlayer = turn.actor === 'player';
          const isAi = turn.actor === 'ai';
          return (
            <div
              key={turn.id}
              data-testid={`word-chain-turn-${idx}`}
              className={`flex items-start justify-between gap-2 rounded-lg px-2.5 py-1.5 text-sm border ${
                isPlayer
                  ? 'bg-[#12332D]/70 border-[#14B8A6]/30 text-[#F4EFE6]'
                  : 'bg-[#181F2C] border-[#F4EFE6]/10 text-[#E7DFD3]'
              }`}
            >
              <div className="flex items-start gap-2 min-w-0 flex-1">
                <span className="font-mono-tabular text-[11px] text-[#94A3B8] w-4 pt-0.5 shrink-0">
                  {idx + 1}.
                </span>
                {turn.hidden ? (
                  <p className="text-xs italic text-[#94A3B8] pt-0.5">
                    {turn.reply || 'Word hidden by player.'}
                  </p>
                ) : (
                  <>
                    <span aria-hidden="true" className="text-base leading-none pt-0.5 shrink-0">
                      {turn.emoji}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center flex-wrap gap-1.5 leading-tight">
                        <span className="font-semibold">
                          <span className="text-[#14B8A6]">{turn.word.slice(0, 1)}</span>
                          {turn.word.slice(1, -1)}
                          <span className="text-[#FBBF24]">{turn.word.slice(-1)}</span>
                        </span>
                        {typeof turn.damage === 'number' && turn.damage > 0 && (
                          <span
                            className={`text-[10px] font-mono-tabular font-bold px-1.5 py-0.5 rounded ${
                              isPlayer
                                ? turn.isCrit
                                  ? 'bg-amber-400/20 text-amber-300 border border-amber-400/40'
                                  : 'bg-emerald-500/15 text-emerald-300'
                                : 'bg-rose-500/15 text-rose-300'
                            }`}
                          >
                            -{turn.damage}
                            {turn.isCrit ? ' CRIT' : ''}
                            {turn.isFever ? ' 2x' : ''}
                          </span>
                        )}
                      </div>
                      {turn.meaning && (
                        <p
                          data-testid={`word-chain-meaning-${idx}`}
                          className="text-[11px] text-[#94A3B8] leading-snug mt-0.5 truncate"
                          title={turn.meaning}
                        >
                          {turn.meaning}
                        </p>
                      )}
                    </div>
                  </>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0 pt-0.5">
                {isAi && !turn.flagged && (
                  <button
                    type="button"
                    disabled={isThinking}
                    data-testid={`word-chain-flag-${idx}`}
                    onClick={() => handleFlagAiWord(turn.id, turn.word)}
                    aria-label={`Hide and report ${turn.word}`}
                    title="Hide or report word"
                    className="w-6 h-6 rounded-md inline-flex items-center justify-center bg-[#111620] hover:bg-[#2A171B] border border-[#F4EFE6]/10 hover:border-[#EF4444]/40 text-[#94A3B8] hover:text-[#FCA5A5] transition-colors cursor-pointer disabled:opacity-40"
                  >
                    <Flag className="w-3 h-3" />
                  </button>
                )}
                <span className="text-[10px] text-[#94A3B8] whitespace-nowrap">
                  {turn.actor === 'starter' ? 'Start' : turn.actor === 'player' ? 'You' : 'AI'}
                </span>
              </div>
            </div>
          );
        })}

        {isThinking && (
          <div className="flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs text-[#38BDF8] bg-[#181F2C]/80 border border-[#38BDF8]/25">
            <Sparkles className="w-3.5 h-3.5 animate-pulse shrink-0" />
            <span>AI Rival is evaluating your move...</span>
          </div>
        )}
        <div ref={listEndRef} />
      </div>

      {/* BOTTOM ZONE (Pinned directly above mobile keyboard): Error Feedback + 3 Lifelines + Input */}
      <form onSubmit={(e) => void handleSubmit(e)} className="shrink-0 space-y-1.5">
        {errorBanner && (
          <div
            role="alert"
            data-testid="word-chain-error"
            className="flex items-center justify-between gap-2 rounded-lg bg-[#2A171B] border border-[#EF4444]/45 px-2.5 py-1.5 text-xs text-[#FECACA]"
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <AlertCircle className="w-3.5 h-3.5 text-[#F87171] shrink-0" />
              <span className="truncate">{errorBanner.message}</span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {errorBanner.suggestedSpelling && (
                <button
                  type="button"
                  data-testid="word-chain-apply-suggestion"
                  onClick={() => {
                    setInputValue(errorBanner.suggestedSpelling ?? '');
                    setErrorBanner(null);
                    inputRef.current?.focus();
                  }}
                  className="px-2 py-0.5 rounded bg-[#14B8A6] text-[#081214] font-bold text-[11px] hover:bg-[#0D9488] transition-colors cursor-pointer whitespace-nowrap"
                >
                  Use {errorBanner.suggestedSpelling}
                </button>
              )}
              {errorBanner.hpPenalty > 0 && (
                <span className="font-mono-tabular font-bold text-[11px] text-[#FCA5A5] whitespace-nowrap">
                  -{errorBanner.hpPenalty} HP
                </span>
              )}
            </div>
          </div>
        )}

        {/* 3 Compact Tactical Lifeline Pills */}
        <div data-tour="wc-lifelines" className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            data-testid="lifeline-reroll"
            disabled={lifelinesUsed.reroll || isThinking || matchResult !== null}
            onClick={() => void handleRerollLifeline()}
            className="inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-full bg-[#111620] hover:bg-[#1E293B] border border-[#14B8A6]/35 text-[11px] font-semibold text-[#99F6E4] transition-colors whitespace-nowrap cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <span aria-hidden="true">🔄</span>
            <span>Reroll</span>
          </button>

          <button
            type="button"
            data-testid="lifeline-freeze"
            disabled={lifelinesUsed.freeze || isThinking || matchResult !== null}
            onClick={handleFreezeLifeline}
            className="inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-full bg-[#111620] hover:bg-[#1E293B] border border-[#38BDF8]/35 text-[11px] font-semibold text-[#BAE6FD] transition-colors whitespace-nowrap cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <span aria-hidden="true">❄️</span>
            <span>+5s</span>
          </button>

          <button
            type="button"
            data-testid="lifeline-wildcard"
            disabled={lifelinesUsed.wildcard || isThinking || matchResult !== null}
            onClick={handleWildcardLifeline}
            className={`inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-full border text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
              wildcardActive
                ? 'bg-[#FBBF24]/20 border-[#FBBF24] text-[#FDE68A]'
                : 'bg-[#111620] hover:bg-[#1E293B] border-[#FBBF24]/35 text-[#FDE68A]'
            }`}
          >
            <span aria-hidden="true">⚡</span>
            <span>{wildcardActive ? 'Any Letter' : 'Wildcard'}</span>
          </button>
        </div>

        {/* Input Row + Submit */}
        <div
          key={shakeKey}
          className={`flex items-center gap-2 ${shakeKey > 0 && errorBanner ? 'animate-wc-shake' : ''}`}
        >
          <input
            ref={inputRef}
            id="word-chain-input"
            data-tour="wc-input"
            data-testid="word-chain-input"
            type="text"
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="send"
            disabled={isThinking || isSubmitting || matchResult !== null}
            value={inputValue}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (isSubmittingRef.current || isThinking || matchResult !== null)) {
                e.preventDefault();
              }
            }}
            onChange={(e) => {
              setInputValue(e.target.value);
              if (errorBanner) setErrorBanner(null);
            }}
            placeholder={
              wildcardActive
                ? 'Wildcard active — type any English word...'
                : `Word starting with ${chain.requiredLetter}...`
            }
            className={`flex-1 min-w-0 min-h-[42px] rounded-lg bg-[#111620] border px-3 text-sm text-[#F4EFE6] placeholder:text-[#64748B] focus:outline-none disabled:opacity-60 transition-colors ${
              errorBanner
                ? 'border-[#EF4444] focus:border-[#EF4444]'
                : wildcardActive
                  ? 'border-[#FBBF24] focus:border-[#FBBF24]'
                  : 'border-[#F4EFE6]/15 focus:border-[#14B8A6]'
            }`}
          />
          <button
            type="submit"
            data-testid="word-chain-submit"
            disabled={isThinking || isSubmitting || matchResult !== null}
            className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-4 rounded-lg bg-[#14B8A6] hover:bg-[#0D9488] text-[#081214] text-sm font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            <Send className="w-4 h-4" />
            <span>Submit</span>
          </button>
        </div>
      </form>

      {/* Victory / Defeat Overlay Modal */}
      {matchResult && (
        <div
          role="dialog"
          aria-modal="true"
          data-testid="word-chain-result-modal"
          className="absolute inset-0 z-20 flex items-center justify-center p-4 bg-[#0B0F17]/88 backdrop-blur-sm rounded-xl"
        >
          <div className="w-full max-w-sm rounded-xl bg-[#181F2C] border border-[#F4EFE6]/20 p-5 text-center shadow-[0_24px_60px_rgba(0,0,0,0.7)]">
            <div
              className={`mx-auto w-12 h-12 rounded-full flex items-center justify-center mb-3 ${
                matchResult === 'victory'
                  ? 'bg-emerald-500/20 border border-emerald-400/50 text-emerald-300'
                  : 'bg-rose-500/20 border border-rose-400/50 text-rose-300'
              }`}
            >
              {matchResult === 'victory' ? (
                <Trophy className="w-6 h-6" />
              ) : (
                <Zap className="w-6 h-6" />
              )}
            </div>

            <h3 className="font-display text-2xl font-bold text-[#F4EFE6]">
              {matchResult === 'victory' ? 'Victory!' : 'Defeat'}
            </h3>
            <p className="mt-1 text-xs text-[#94A3B8]">
              {matchResult === 'victory'
                ? 'You knocked out the AI Rival in Word Chain!'
                : 'Your HP dropped to 0. Ready for a rematch?'}
            </p>

            <div className="mt-4 grid grid-cols-3 gap-2">
              <div className="rounded-lg bg-[#111620] border border-[#F4EFE6]/10 p-2.5">
                <div className="text-[10px] text-[#94A3B8] uppercase">Best Streak</div>
                <div
                  data-testid="word-chain-stat-streak"
                  className="mt-0.5 font-mono-tabular text-base font-bold text-[#FBBF24]"
                >
                  {Math.max(bestStreak, matchBestStreak)}
                </div>
              </div>
              <div className="rounded-lg bg-[#111620] border border-[#F4EFE6]/10 p-2.5">
                <div className="text-[10px] text-[#94A3B8] uppercase">Longest</div>
                <div
                  data-testid="word-chain-stat-longest"
                  className="mt-0.5 text-xs font-bold text-[#14B8A6] truncate"
                  title={longestWord || '—'}
                >
                  {longestWord || '—'}
                </div>
              </div>
              <div className="rounded-lg bg-[#111620] border border-[#F4EFE6]/10 p-2.5">
                <div className="text-[10px] text-[#94A3B8] uppercase">Learned</div>
                <div
                  data-testid="word-chain-stat-learned"
                  className="mt-0.5 font-mono-tabular text-base font-bold text-[#F4EFE6]"
                >
                  {wordsLearned}
                </div>
              </div>
            </div>

            <button
              type="button"
              data-testid="word-chain-play-again"
              onClick={handleRestart}
              className="mt-5 w-full inline-flex items-center justify-center gap-2 min-h-[44px] rounded-lg bg-[#14B8A6] hover:bg-[#0D9488] text-[#081214] text-sm font-bold transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Play Again</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );

  if (isSection) {
    return (
      <main
        data-testid="word-chain-section"
        style={dynamicViewportStyle}
        className={`${
          viewportMetrics.height !== null ? 'fixed inset-x-0' : 'h-[100dvh]'
        } w-full overflow-hidden bg-[#111620] text-[#F4EFE6] flex flex-col`}
      >
        <header
          className={`shrink-0 flex items-center justify-between gap-2 sm:gap-3 px-3 sm:px-4 ${
            isCompact ? 'py-1.5' : 'py-2'
          } bg-[#141923] border-b border-[#F4EFE6]/10`}
        >
          <div className="flex items-center gap-2 min-w-0 shrink-0">
            <span className="font-display font-bold text-base sm:text-lg tracking-tight text-[#F4EFE6] whitespace-nowrap shrink-0">
              AI Craft
            </span>
            <span aria-hidden="true" className="hidden sm:inline opacity-35">
              ·
            </span>
            <span className="hidden sm:inline-flex items-center gap-1.5 text-sm font-semibold text-[#14B8A6] whitespace-nowrap">
              <Link2 className="w-3.5 h-3.5" />
              <span>Word Chain</span>
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {!isOnline && (
              <span
                data-testid="word-chain-offline-badge"
                className="inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1 rounded-lg bg-[#2A171B] border border-[#EF4444]/40 text-xs font-semibold text-[#FECACA] whitespace-nowrap shrink-0"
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
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg bg-[#181F2C] hover:bg-[#232C3D] border border-[#E07A38]/40 text-xs font-semibold text-[#F4EFE6] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FlaskConical className="w-3.5 h-3.5 text-[#E07A38] shrink-0" />
                <span>
                  <span className="hidden sm:inline">Classic </span>Alchemy
                </span>
              </button>
            )}

            <button
              type="button"
              data-testid="wc-help-btn"
              onClick={() => setTutorialOpen(true)}
              aria-label="How to Play"
              title="How to Play"
              className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-[#181F2C] hover:bg-[#232C3D] border border-[#14B8A6]/35 text-[#99F6E4] hover:text-[#F4EFE6] transition-colors cursor-pointer"
            >
              <HelpCircle className="w-4 h-4" />
            </button>

            {onToggleMute && (
              <button
                type="button"
                onClick={onToggleMute}
                aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-[#181F2C] hover:bg-[#232C3D] border border-[#F4EFE6]/15 text-[#F4EFE6] transition-colors cursor-pointer"
              >
                {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
            )}

            <button
              type="button"
              data-testid="word-chain-back-title"
              onClick={onClose}
              aria-label="Return to Title Screen"
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg bg-[#181F2C] hover:bg-[#232C3D] border border-[#F4EFE6]/15 text-xs font-semibold text-[#E7DFD3] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Home className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Title Screen</span>
            </button>
          </div>
        </header>

        <section
          className={`flex-1 min-h-0 flex items-stretch justify-center ${
            isCompact ? 'p-1.5' : 'p-2 sm:p-4'
          } overflow-hidden`}
        >
          {boardContent}
        </section>

        {!isCompact && footerBanner}
        <SpotlightTutorial
          isOpen={tutorialOpen && matchResult === null}
          steps={WORD_CHAIN_TUTORIAL_STEPS}
          onComplete={handleCloseTutorial}
          onSkip={handleCloseTutorial}
        />
      </main>
    );
  }

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="word-chain-title"
        style={dynamicViewportStyle}
        className="fixed inset-x-0 top-0 h-[100dvh] z-30 flex items-center justify-center p-2 sm:p-4 bg-[#0B0F17]/80 overflow-hidden"
      >
        {boardContent}
      </div>
      <SpotlightTutorial
        isOpen={tutorialOpen && matchResult === null}
        steps={WORD_CHAIN_TUTORIAL_STEPS}
        onComplete={handleCloseTutorial}
        onSkip={handleCloseTutorial}
      />
    </>
  );
};
