import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent as ReactDragEvent,
  type FC,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  AlertCircle,
  BookOpen,
  Calendar,
  Crown,
  Eraser,
  Flag,
  HelpCircle,
  Infinity as InfinityIcon,
  Layers,
  Lightbulb,
  Link2,
  Pause,
  RotateCcw,
  Search,
  Shuffle,
  Sparkles,
  Volume2,
  VolumeX,
  WifiOff,
  X,
} from 'lucide-react';
import { getLevelById, type GameLevel } from '../data/levels';
import { craftAudio } from '../game/craftAudio';
import {
  clampBoardCoordinates,
  clearWorkshopStorage,
  createInitialWorkshopState,
  DEFAULT_STARTER_PACK_ID,
  filterDiscoveredElements,
  findOverlappingToken,
  hideElementInWorkshop,
  isStarterElement,
  loadPackWorkshopState,
  loadWorkshopState,
  normalizeElementId,
  normalizePairKey,
  registerCraftDiscovery,
  restoreHiddenElements,
  saveWorkshopState,
  type BoardToken,
  type CraftElement,
  type StarterPackId,
  type WorkshopState,
} from '../game/craftEngine';
import {
  createDailyChallengeProgress,
  DAILY_CHALLENGE_STORAGE_KEY,
  getTodayDateKey,
  loadDailyChallengeProgress,
  recordChallengeMove,
  saveDailyChallengeProgress,
  type DailyChallengeProgress,
} from '../game/dailyChallenge';
import {
  clearAllLevelProgressStorage,
  createInitialAllLevelProgress,
  doesWordMatchLevelTarget,
  isInfiniteMasteryLevel,
  isLevelUnlocked,
  loadAllLevelProgress,
  recordLevelCompletion,
  saveAllLevelProgress,
  type AllModesLevelProgress,
} from '../game/levelProgress';
import {
  clearActiveInfiniteSession,
  clearAllInfiniteLevelStorage,
  loadActiveInfiniteSession,
  loadOrGenerateInfiniteLevel,
  resetInfiniteLevelBench,
  resolveInfiniteLevelMerge,
  saveActiveInfiniteSession,
  saveInfiniteLevelState,
  type InfiniteLevelState,
} from '../utils/infiniteLevelGenerator';
import {
  COMBINATION_CACHE_STORAGE_KEY,
  resolveLocalCombination,
  saveLocalCachedCombination,
} from '../game/localRecipeCache';
import { fetchWithTimeout, isDeviceOnline } from '../game/networkGuard';
import {
  ACTIVE_LEVEL_TUTORIAL_STEPS,
  CRAFTING_TUTORIAL_STEPS,
  hasSeenTutorial,
  HOME_TUTORIAL_STEPS,
  markTutorialSeen,
} from '../game/spotlightTutorial';
import { loadBestWordChainStreak } from '../game/wordChain';
import { CompendiumModal } from './CompendiumModal';
import { CraftPauseModal } from './CraftPauseModal';
import { CraftTitleOverlay, type TitleSectionId } from './CraftTitleOverlay';
import { DailyChallengeModal } from './DailyChallengeModal';
import { LevelCompleteModal } from './LevelCompleteModal';
import { LevelsModal } from './LevelsModal';
import { PrivacyPolicyModal } from './PrivacyPolicy';
import { ReportElementModal } from './ReportElementModal';
import { SpotlightTutorial } from './SpotlightTutorial';
import { WordChainModal } from './WordChainModal';

type ShellPhase = 'title' | 'playing' | 'paused' | 'word-chain';

const CRAFTING_BUSY_TOAST = 'Crafting busy—please try again in a few seconds.';

interface DiscoveryFeedback {
  emoji: string;
  name: string;
  meaning: string;
  isNew: boolean;
  isFirst: boolean;
  fromLocalCache?: boolean;
}

interface LevelCompletionSummary {
  level: GameLevel;
  moves: number;
  starsEarned: 1 | 2 | 3;
  isModeMastered: boolean;
  justUnlockedInfiniteMastery?: boolean;
  isInfiniteMastery?: boolean;
  isMasteryChallenge?: boolean;
  bonusPointsEarned?: number;
}

interface ReportTarget {
  id: string;
  name: string;
  emoji: string;
}

interface InitialShellBoot {
  phase: ShellPhase;
  workshop: WorkshopState;
  levelProgress: AllModesLevelProgress;
  activeLevelId: number | null;
  activeInfiniteLevel: InfiniteLevelState | null;
}

function buildInitialShellBoot(): InitialShellBoot {
  const initialLevelProgress = loadAllLevelProgress();
  let initialWorkshop = loadWorkshopState();
  let initialPhase: ShellPhase = 'title';
  let initialActiveLevelId: number | null = null;
  let initialInfiniteLevel: InfiniteLevelState | null = null;

  const isWordChainUrl =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('mode') === 'word-chain';
  const isAutostartUrl =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('autostart') === '1';

  if (isWordChainUrl) {
    initialPhase = 'word-chain';
  } else {
    const savedSession = loadActiveInfiniteSession();
    if (
      savedSession &&
      isLevelUnlocked(initialLevelProgress[savedSession.mode], savedSession.levelNumber)
    ) {
      initialWorkshop = loadPackWorkshopState(savedSession.mode);
      initialInfiniteLevel = loadOrGenerateInfiniteLevel(
        savedSession.mode,
        savedSession.levelNumber,
        initialWorkshop.elements.map((el) => el.id)
      );
      initialActiveLevelId = savedSession.levelNumber;
      initialPhase = 'playing';
    } else if (isAutostartUrl) {
      initialPhase = 'playing';
    }
  }

  return {
    phase: initialPhase,
    workshop: initialWorkshop,
    levelProgress: initialLevelProgress,
    activeLevelId: initialActiveLevelId,
    activeInfiniteLevel: initialInfiniteLevel,
  };
}

export const CraftGameShell: FC = () => {
  const initialBootRef = useRef<InitialShellBoot | null>(null);
  if (initialBootRef.current === null) {
    initialBootRef.current = buildInitialShellBoot();
  }
  const initialBoot = initialBootRef.current;

  const [phase, setPhase] = useState<ShellPhase>(initialBoot.phase);

  const [workshop, setWorkshop] = useState<WorkshopState>(initialBoot.workshop);
  const workshopRef = useRef<WorkshopState>(workshop);
  workshopRef.current = workshop;

  const activePackId: StarterPackId = workshop.packId ?? DEFAULT_STARTER_PACK_ID;
  const [titleSection, setTitleSection] = useState<TitleSectionId>(() =>
    workshop.packId ?? DEFAULT_STARTER_PACK_ID
  );
  const [wordChainBestStreak, setWordChainBestStreak] = useState<number>(() =>
    loadBestWordChainStreak()
  );

  const [dailyProgress, setDailyProgress] = useState<DailyChallengeProgress>(() =>
    loadDailyChallengeProgress(workshop.packId ?? DEFAULT_STARTER_PACK_ID)
  );
  const prevSolvedAtRef = useRef<number | null>(dailyProgress.solvedAt);

  const [levelProgress, setLevelProgress] = useState<AllModesLevelProgress>(
    initialBoot.levelProgress
  );
  const levelProgressRef = useRef<AllModesLevelProgress>(levelProgress);
  levelProgressRef.current = levelProgress;

  const [levelsModalOpen, setLevelsModalOpen] = useState(false);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [privacyModalOpen, setPrivacyModalOpen] = useState(false);
  const [activeLevelId, setActiveLevelId] = useState<number | null>(initialBoot.activeLevelId);
  const [activeInfiniteLevel, setActiveInfiniteLevel] = useState<InfiniteLevelState | null>(
    initialBoot.activeInfiniteLevel
  );
  const activeInfiniteLevelRef = useRef<InfiniteLevelState | null>(activeInfiniteLevel);
  activeInfiniteLevelRef.current = activeInfiniteLevel;

  const [levelMoves, setLevelMoves] = useState(initialBoot.activeInfiniteLevel?.moves ?? 0);
  const levelMovesRef = useRef(initialBoot.activeInfiniteLevel?.moves ?? 0);
  const [levelHintVisible, setLevelHintVisible] = useState(false);
  const [levelCompletionSummary, setLevelCompletionSummary] =
    useState<LevelCompletionSummary | null>(null);
  const levelCompletionSummaryRef = useRef<LevelCompletionSummary | null>(null);
  levelCompletionSummaryRef.current = levelCompletionSummary;

  const activeLevel = useMemo<GameLevel | null>(() => {
    if (activeInfiniteLevel) {
      return {
        id: activeInfiniteLevel.levelNumber,
        targetName: activeInfiniteLevel.targetWord,
        targetEmoji: activeInfiniteLevel.targetEmoji,
        hint: activeInfiniteLevel.hint,
        parMoves: activeInfiniteLevel.parMoves,
      };
    }
    return activeLevelId !== null ? getLevelById(activePackId, activeLevelId) : null;
  }, [activeInfiniteLevel, activeLevelId, activePackId]);
  const activeLevelRef = useRef<GameLevel | null>(activeLevel);
  activeLevelRef.current = activeLevel;

  const currentModeLevelProgress = levelProgress[activePackId];

  const updateActiveInfiniteLevel = useCallback(
    (updater: (prev: InfiniteLevelState) => InfiniteLevelState) => {
      setActiveInfiniteLevel((prev) => {
        if (!prev) return prev;
        const next = updater(prev);
        activeInfiniteLevelRef.current = next;
        saveInfiniteLevelState(next);
        return next;
      });
    },
    []
  );

  const [selectedTokenId, setSelectedTokenId] = useState<string | null>(null);
  const [selectedDockElement, setSelectedDockElement] = useState<CraftElement | null>(null);
  const [hoverTargetId, setHoverTargetId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'firsts' | 'recent'>('all');
  const [muted, setMuted] = useState(false);
  const [compendiumOpen, setCompendiumOpen] = useState(false);
  const [dailyModalOpen, setDailyModalOpen] = useState(false);
  const [wordChainOpen, setWordChainOpen] = useState(false);
  const [reportTarget, setReportTarget] = useState<ReportTarget | null>(null);
  const [homeTutorialOpen, setHomeTutorialOpen] = useState<boolean>(
    () => phase === 'title' && !hasSeenTutorial('home')
  );
  const [craftingTutorialOpen, setCraftingTutorialOpen] = useState<boolean>(
    () => phase === 'playing' && activeLevelId === null && !hasSeenTutorial('crafting')
  );
  const [activeLevelTutorialOpen, setActiveLevelTutorialOpen] = useState<boolean>(false);

  useEffect(() => {
    if (phase === 'title') {
      setCraftingTutorialOpen(false);
      setActiveLevelTutorialOpen(false);
      if (!hasSeenTutorial('home')) {
        setHomeTutorialOpen(true);
      }
    } else if (phase === 'playing') {
      setHomeTutorialOpen(false);
      if (activeLevelId !== null) {
        setCraftingTutorialOpen(false);
        if (!hasSeenTutorial('active-level')) {
          setActiveLevelTutorialOpen(true);
        }
      } else {
        setActiveLevelTutorialOpen(false);
        if (!hasSeenTutorial('crafting')) {
          setCraftingTutorialOpen(true);
        }
      }
    } else {
      setHomeTutorialOpen(false);
      setCraftingTutorialOpen(false);
      setActiveLevelTutorialOpen(false);
    }
  }, [phase, activeLevelId]);

  const handleCloseHomeTutorial = useCallback(() => {
    markTutorialSeen('home');
    setHomeTutorialOpen(false);
  }, []);

  const handleCloseCraftingTutorial = useCallback(() => {
    markTutorialSeen('crafting');
    setCraftingTutorialOpen(false);
  }, []);

  const handleCloseActiveLevelTutorial = useCallback(() => {
    markTutorialSeen('active-level');
    setActiveLevelTutorialOpen(false);
  }, []);
  const [feedback, setFeedback] = useState<DiscoveryFeedback | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(() => isDeviceOnline());

  const boardRef = useRef<HTMLDivElement | null>(null);
  const nextInstanceCounter = useRef(1);
  const workshopSessionRef = useRef(1);
  const activeCombineControllersRef = useRef<Set<AbortController>>(new Set());
  const dragRef = useRef<{
    instanceId: string;
    startX: number;
    startY: number;
    tokenStartX: number;
    tokenStartY: number;
    moved: boolean;
  } | null>(null);

  const abortInFlightCombines = useCallback(() => {
    workshopSessionRef.current += 1;
    for (const controller of activeCombineControllersRef.current) {
      controller.abort();
    }
    activeCombineControllersRef.current.clear();
  }, []);

  useEffect(() => {
    return () => {
      abortInFlightCombines();
    };
  }, [abortInFlightCombines]);

  useEffect(() => {
    document.body.dataset.state = phase;
    if (phase === 'title') {
      setWordChainBestStreak(loadBestWordChainStreak());
    }
  }, [phase]);

  useEffect(() => {
    saveWorkshopState(workshop);
  }, [workshop]);

  useEffect(() => {
    saveDailyChallengeProgress(dailyProgress);
  }, [dailyProgress]);

  useEffect(() => {
    saveAllLevelProgress(levelProgress);
  }, [levelProgress]);

  useEffect(() => {
    const todayKey = getTodayDateKey();
    if (dailyProgress.packId !== activePackId || dailyProgress.dateKey !== todayKey) {
      const reloaded = loadDailyChallengeProgress(activePackId, todayKey);
      prevSolvedAtRef.current = reloaded.solvedAt;
      setDailyProgress(reloaded);
    }
  }, [activePackId, dailyProgress.dateKey, dailyProgress.packId]);

  useEffect(() => {
    const wasUnsolved = prevSolvedAtRef.current === null;
    const isNowSolved = dailyProgress.solvedAt !== null;
    prevSolvedAtRef.current = dailyProgress.solvedAt;
    if (wasUnsolved && isNowSolved && activeLevelRef.current === null) {
      const timer = window.setTimeout(() => setDailyModalOpen(true), 280);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [dailyProgress.solvedAt]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    if (!errorBanner) return undefined;
    const timer = window.setTimeout(() => {
      setErrorBanner(null);
    }, 4500);
    return () => window.clearTimeout(timer);
  }, [errorBanner]);

  const hiddenElementIds = useMemo(
    () => workshop.hiddenElementIds ?? [],
    [workshop.hiddenElementIds]
  );

  const hiddenSet = useMemo(
    () => new Set(hiddenElementIds.map(normalizeElementId)),
    [hiddenElementIds]
  );

  const visibleElements = useMemo(
    () => workshop.elements.filter((el) => !hiddenSet.has(el.id)),
    [hiddenSet, workshop.elements]
  );

  const visibleRecipes = useMemo(
    () =>
      workshop.recipes.filter(
        (recipe) => !hiddenSet.has(normalizeElementId(recipe.resultName))
      ),
    [hiddenSet, workshop.recipes]
  );

  const firstDiscoveryCount = useMemo(
    () => visibleElements.filter((el) => el.isFirstDiscovery).length,
    [visibleElements]
  );

  const activeBoardTokens = activeInfiniteLevel
    ? activeInfiniteLevel.benchTokens
    : workshop.boardTokens;

  const dockSourceElements = activeInfiniteLevel
    ? activeInfiniteLevel.benchElements
    : workshop.elements;

  const dockHiddenIds = activeInfiniteLevel ? [] : hiddenElementIds;

  const filteredElements = useMemo(
    () => filterDiscoveredElements(dockSourceElements, searchQuery, filterMode, dockHiddenIds),
    [dockSourceElements, searchQuery, filterMode, dockHiddenIds]
  );

  const createInstanceId = useCallback(() => {
    nextInstanceCounter.current += 1;
    return `tok-${Date.now()}-${nextInstanceCounter.current}`;
  }, []);

  const findNonOverlappingSpot = useCallback(
    (existingTokens: BoardToken[], preferredX?: number, preferredY?: number) => {
      const boardEl = boardRef.current;
      const rect = boardEl ? boardEl.getBoundingClientRect() : null;
      const boardW = rect && Number.isFinite(rect.width) && rect.width > 0 ? rect.width : 640;
      const boardH = rect && Number.isFinite(rect.height) && rect.height > 0 ? rect.height : 440;

      if (
        typeof preferredX === 'number' &&
        typeof preferredY === 'number' &&
        Number.isFinite(preferredX) &&
        Number.isFinite(preferredY)
      ) {
        const clamped = clampBoardCoordinates(preferredX, preferredY, boardW, boardH, 76, 46);
        if (clamped) return clamped;
      }

      const baseX = boardW * 0.44;
      const baseY = boardH * 0.44;
      let foundX = baseX;
      let foundY = baseY;

      for (let step = 0; step < 24; step++) {
        const angle = step * 1.15;
        const radiusX = step === 0 ? 0 : 78 + step * 16;
        const radiusY = step === 0 ? 0 : 50 + step * 11;
        const candX = Math.min(
          Math.max(84, Math.round(baseX + Math.cos(angle) * radiusX)),
          Math.max(100, boardW - 96)
        );
        const candY = Math.min(
          Math.max(52, Math.round(baseY + Math.sin(angle) * radiusY)),
          Math.max(90, boardH - 72)
        );
        const overlaps = existingTokens.some(
          (t) => Math.abs(t.x - candX) < 134 && Math.abs(t.y - candY) < 58
        );
        if (!overlaps) {
          foundX = candX;
          foundY = candY;
          break;
        }
      }

      return { x: foundX, y: foundY };
    },
    []
  );

  const recordActiveLevelCraft = useCallback(
    (craftedName: string, packId: StarterPackId) => {
      const currentLevel = activeLevelRef.current;
      if (!currentLevel || activeInfiniteLevelRef.current !== null || levelCompletionSummaryRef.current !== null) {
        return;
      }

      const nextMoves = levelMovesRef.current + 1;
      levelMovesRef.current = nextMoves;
      setLevelMoves(nextMoves);

      if (doesWordMatchLevelTarget(craftedName, currentLevel.targetName)) {
        const modeProgress = levelProgressRef.current[packId];
        const completion = recordLevelCompletion(modeProgress, currentLevel, nextMoves);
        setLevelProgress((prev) => ({
          ...prev,
          [packId]: completion.next,
        }));
        craftAudio.playDiscovery(true, true);
        setLevelCompletionSummary({
          level: currentLevel,
          moves: nextMoves,
          starsEarned: completion.starsEarned,
          isModeMastered: currentLevel.id === 100,
          justUnlockedInfiniteMastery: completion.justUnlockedInfiniteMastery,
          isInfiniteMastery: false,
          isMasteryChallenge: false,
          bonusPointsEarned: 0,
        });
      }
    },
    []
  );

  const handleStartLevel = useCallback(
    (levelId: number, forceFreshBench = false) => {
      const modeProgress = levelProgressRef.current[activePackId];
      if (!isLevelUnlocked(modeProgress, levelId)) return;

      dragRef.current = null;
      setSelectedTokenId(null);
      setSelectedDockElement(null);
      setHoverTargetId(null);
      setLevelHintVisible(false);
      setLevelCompletionSummary(null);
      setLevelsModalOpen(false);
      setDailyModalOpen(false);
      setErrorBanner(null);

      if (isInfiniteMasteryLevel(levelId)) {
        const globalDiscoveredIds = workshopRef.current.elements.map((el) => el.id);
        let nextInfinite = loadOrGenerateInfiniteLevel(
          activePackId,
          levelId,
          globalDiscoveredIds
        );
        if (forceFreshBench) {
          nextInfinite = resetInfiniteLevelBench(nextInfinite);
          saveInfiniteLevelState(nextInfinite);
        }
        activeInfiniteLevelRef.current = nextInfinite;
        setActiveInfiniteLevel(nextInfinite);
        setActiveLevelId(levelId);
        levelMovesRef.current = nextInfinite.moves;
        setLevelMoves(nextInfinite.moves);
        saveActiveInfiniteSession({ mode: activePackId, levelNumber: levelId });
        return;
      }

      activeInfiniteLevelRef.current = null;
      setActiveInfiniteLevel(null);
      clearActiveInfiniteSession();
      levelMovesRef.current = 0;
      setActiveLevelId(levelId);
      setLevelMoves(0);
    },
    [activePackId]
  );

  const handleResetInfiniteBench = useCallback(() => {
    const current = activeInfiniteLevelRef.current;
    if (!current) return;
    dragRef.current = null;
    setSelectedTokenId(null);
    setSelectedDockElement(null);
    setHoverTargetId(null);
    setErrorBanner(null);
    const reset = resetInfiniteLevelBench(current);
    activeInfiniteLevelRef.current = reset;
    setActiveInfiniteLevel(reset);
    saveInfiniteLevelState(reset);
    levelMovesRef.current = 0;
    setLevelMoves(0);
  }, []);

  const handleExitLevel = useCallback(() => {
    activeInfiniteLevelRef.current = null;
    setActiveInfiniteLevel(null);
    clearActiveInfiniteSession();
    levelMovesRef.current = 0;
    setActiveLevelId(null);
    setLevelMoves(0);
    setLevelHintVisible(false);
    setLevelCompletionSummary(null);
    setLevelsModalOpen(false);
  }, []);

  const synthesizePair = useCallback(
    async (
      firstName: string,
      secondName: string,
      options?: {
        removeTokenIds?: string[];
        restoreTokens?: BoardToken[];
        spawnX?: number;
        spawnY?: number;
      }
    ) => {
      if (!firstName?.trim() || !secondName?.trim()) return;

      const synthId = createInstanceId();
      const removeSet = new Set(options?.removeTokenIds ?? []);

      setSelectedTokenId(null);
      setSelectedDockElement(null);
      setHoverTargetId(null);
      setErrorBanner(null);

      // 0. Infinite Mastery (Levels 101+): 100% client-side offline resolution on isolated temporary bench (ZERO network requests)
      const currentInfinite = activeInfiniteLevelRef.current;
      if (currentInfinite) {
        const merged = resolveInfiniteLevelMerge(currentInfinite.mode, firstName, secondName);
        if (!merged) {
          craftAudio.playError();
          setErrorBanner(
            `No recipe for ${firstName} + ${secondName} in this puzzle—try another combination.`
          );
          return;
        }

        const globalSnapshot = workshopRef.current;
        const wasKnownGlobally = globalSnapshot.elements.some((el) => el.id === merged.id);
        const nextMoves = currentInfinite.moves + 1;
        levelMovesRef.current = nextMoves;
        setLevelMoves(nextMoves);

        const nowMs = Date.now();
        updateActiveInfiniteLevel((prev) => {
          const alreadyOnBench = prev.benchElements.some((el) => el.id === merged.id);
          const nextBenchElements = alreadyOnBench
            ? prev.benchElements
            : [
                ...prev.benchElements,
                {
                  id: merged.id,
                  name: merged.name,
                  emoji: merged.emoji,
                  category: merged.category,
                  lore: merged.meaning,
                  isFirstDiscovery: false,
                  discoveredAt: nowMs,
                },
              ];
          const remaining = prev.benchTokens.filter((t) => !removeSet.has(t.instanceId));
          const spot = findNonOverlappingSpot(remaining, options?.spawnX, options?.spawnY);
          return {
            ...prev,
            moves: prev.moves + 1,
            benchElements: nextBenchElements,
            benchTokens: [
              ...remaining,
              {
                instanceId: synthId,
                elementId: merged.id,
                name: merged.name,
                emoji: merged.emoji,
                category: merged.category,
                x: spot.x,
                y: spot.y,
                isSynthesizing: false,
                justCreated: true,
                isFirstDiscovery: false,
              },
            ],
          };
        });

        // Also add newly crafted words to the player's global Codex/Discovery collection without altering global boardTokens
        setWorkshop((prev) => {
          const registered = registerCraftDiscovery(
            prev.elements,
            prev.recipes,
            firstName,
            secondName,
            {
              name: merged.name,
              emoji: merged.emoji,
              category: merged.category,
              lore: merged.meaning,
              source: 'seed',
              isNewDiscovery: false,
            },
            nowMs
          );
          return {
            ...prev,
            elements: registered.elements,
            recipes: registered.recipes,
          };
        });

        setFeedback({
          emoji: merged.emoji,
          name: merged.name,
          meaning: merged.meaning,
          isNew: !wasKnownGlobally,
          isFirst: false,
          fromLocalCache: false,
        });

        // Level can ONLY complete when an active merge during this level produces targetWord (no instant-win bug)
        if (
          doesWordMatchLevelTarget(merged.name, currentInfinite.targetWord) &&
          levelCompletionSummaryRef.current === null
        ) {
          const modeProgress = levelProgressRef.current[currentInfinite.mode];
          const completion = recordLevelCompletion(
            modeProgress,
            {
              id: currentInfinite.levelNumber,
              parMoves: currentInfinite.parMoves,
              isMasteryChallenge: currentInfinite.isMasteryChallenge,
              bonusPoints: currentInfinite.bonusPoints,
            },
            nextMoves
          );
          setLevelProgress((prev) => ({
            ...prev,
            [currentInfinite.mode]: completion.next,
          }));
          craftAudio.playDiscovery(true, true);
          setLevelCompletionSummary({
            level: {
              id: currentInfinite.levelNumber,
              targetName: currentInfinite.targetWord,
              targetEmoji: currentInfinite.targetEmoji,
              hint: currentInfinite.hint,
              parMoves: currentInfinite.parMoves,
            },
            moves: nextMoves,
            starsEarned: completion.starsEarned,
            isModeMastered: false,
            justUnlockedInfiniteMastery: false,
            isInfiniteMastery: true,
            isMasteryChallenge: currentInfinite.isMasteryChallenge,
            bonusPointsEarned: completion.bonusPointsEarned,
          });
        } else {
          craftAudio.playDiscovery(!wasKnownGlobally, false);
        }
        return;
      }

      // 1. Check static 250+ starter dictionary first, then localStorage discovered cache BEFORE any API call
      const currentSnapshot = workshopRef.current;
      const currentPackId: StarterPackId =
        currentSnapshot.packId ?? DEFAULT_STARTER_PACK_ID;
      const localHit = resolveLocalCombination(
        firstName,
        secondName,
        currentPackId,
        currentSnapshot.recipes
      );
      if (localHit) {
        const outcomeId = normalizeElementId(localHit.name);
        const hiddenIds = new Set(
          (currentSnapshot.hiddenElementIds ?? []).map(normalizeElementId)
        );
        const resultHidden = hiddenIds.has(outcomeId);
        if (resultHidden) {
          setErrorBanner('That element is hidden in your workshop.');
          return;
        }

        const existingElement = currentSnapshot.elements.find(
          (el) => el.id === outcomeId
        );
        const wasAlreadyKnown = Boolean(existingElement);
        const displayName = existingElement?.name ?? localHit.name;
        const displayEmoji = existingElement?.emoji ?? localHit.emoji;
        const displayMeaning = localHit.meaning;

        craftAudio.playDiscovery(!wasAlreadyKnown, false);
        setFeedback({
          emoji: displayEmoji,
          name: displayName,
          meaning: displayMeaning,
          isNew: !wasAlreadyKnown,
          isFirst: false,
          fromLocalCache: wasAlreadyKnown,
        });

        setWorkshop((prev) => {
          const registered = registerCraftDiscovery(
            prev.elements,
            prev.recipes,
            firstName,
            secondName,
            {
              name: localHit.name,
              emoji: localHit.emoji,
              category: localHit.category,
              lore: displayMeaning,
              source: localHit.source,
              isNewDiscovery: false,
            }
          );
          const remaining = prev.boardTokens.filter((t) => !removeSet.has(t.instanceId));
          const spot = findNonOverlappingSpot(remaining, options?.spawnX, options?.spawnY);
          return {
            ...prev,
            elements: registered.elements,
            recipes: registered.recipes,
            boardTokens: [
              ...remaining,
              {
                instanceId: synthId,
                elementId: registered.element.id,
                name: registered.element.name,
                emoji: registered.element.emoji,
                category: registered.element.category,
                x: spot.x,
                y: spot.y,
                isSynthesizing: false,
                justCreated: true,
                isFirstDiscovery: Boolean(registered.element.isFirstDiscovery),
              },
            ],
          };
        });

        setDailyProgress((prev) =>
          recordChallengeMove(prev, localHit.name, !wasAlreadyKnown).progress
        );
        recordActiveLevelCraft(displayName, currentPackId);
        return;
      }

      // 2. Fail fast before calling network if the device is offline (prevents ANR / hung spinners)
      if (!isDeviceOnline()) {
        setIsOnline(false);
        craftAudio.playError();
        setErrorBanner(
          'You are currently offline. Starter and previously discovered recipes remain playable, or reconnect to discover new elements.'
        );
        return;
      }

      // 3. Otherwise show pulsing synthesis badge and request /api/combine with AbortController timeout
      const activeSession = workshopSessionRef.current;
      const controller = new AbortController();
      activeCombineControllersRef.current.add(controller);

      setWorkshop((prev) => {
        const remaining = prev.boardTokens.filter((t) => !removeSet.has(t.instanceId));
        const spot = findNonOverlappingSpot(remaining, options?.spawnX, options?.spawnY);

        return {
          ...prev,
          boardTokens: [
            ...remaining,
            {
              instanceId: synthId,
              elementId: 'synthesizing',
              name: `${firstName} + ${secondName}...`,
              emoji: '⏳',
              category: 'Alchemy',
              x: spot.x,
              y: spot.y,
              isSynthesizing: true,
            },
          ],
        };
      });

      try {
        const res = await fetchWithTimeout('/api/combine', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            item1: firstName,
            item2: secondName,
            packId: currentPackId,
          }),
          timeoutMs: 18000,
          signal: controller.signal,
        });

        if (workshopSessionRef.current !== activeSession || controller.signal.aborted) {
          return;
        }

        const payload = (await res.json().catch(() => ({}))) as {
          name?: string;
          emoji?: string;
          meaning?: string;
          category?: string;
          lore?: string;
          source?: 'seed' | 'cache' | 'gemini' | 'fallback';
          isNewDiscovery?: boolean;
          error?: string;
          code?: string;
        };

        if (workshopSessionRef.current !== activeSession || controller.signal.aborted) {
          return;
        }

        if (!res.ok || !payload.name || payload.source === 'fallback') {
          if (res.status === 422 && payload.error) {
            throw new Error(payload.error);
          }
          if (payload.code === 'MISSING_API_KEY' && payload.error) {
            throw new Error(payload.error);
          }
          throw new Error(CRAFTING_BUSY_TOAST);
        }

        const resolvedMeaning =
          payload.meaning?.trim() ||
          `Crafted from ${firstName.trim()} + ${secondName.trim()}.`;

        const outcome = {
          name: payload.name,
          emoji: payload.emoji || '✨',
          meaning: resolvedMeaning,
          category: payload.category || 'Concept',
          lore: payload.lore || resolvedMeaning,
          source: payload.source || 'gemini',
          isNewDiscovery: Boolean(payload.isNewDiscovery),
        };

        // Immediately cache every successful API result in localStorage so repeats never call Gemini again
        saveLocalCachedCombination(firstName, secondName, outcome);

        const outcomeId = normalizeElementId(outcome.name);
        const latestSnapshot = workshopRef.current;
        const wasAlreadyKnown = latestSnapshot.elements.some((el) => el.id === outcomeId);
        const isOutcomeHidden = (latestSnapshot.hiddenElementIds ?? []).some(
          (id) => normalizeElementId(id) === outcomeId
        );
        const existingElement = latestSnapshot.elements.find((el) => el.id === outcomeId);
        const displayName = existingElement?.name ?? outcome.name.trim();
        const displayEmoji = existingElement?.emoji ?? outcome.emoji;
        const displayMeaning = resolvedMeaning;
        const isFirstCelebration =
          outcome.isNewDiscovery || Boolean(existingElement?.isFirstDiscovery);

        setWorkshop((prev) => {
          const registered = registerCraftDiscovery(
            prev.elements,
            prev.recipes,
            firstName,
            secondName,
            outcome
          );

          const prevHidden = new Set((prev.hiddenElementIds ?? []).map(normalizeElementId));
          const isHidden = prevHidden.has(registered.element.id);

          return {
            ...prev,
            elements: registered.elements,
            recipes: registered.recipes,
            boardTokens: isHidden
              ? prev.boardTokens.filter((t) => t.instanceId !== synthId)
              : prev.boardTokens.map((t) =>
                  t.instanceId === synthId
                    ? {
                        instanceId: synthId,
                        elementId: registered.element.id,
                        name: registered.element.name,
                        emoji: registered.element.emoji,
                        category: registered.element.category,
                        x: t.x,
                        y: t.y,
                        isSynthesizing: false,
                        justCreated: true,
                        isFirstDiscovery: outcome.isNewDiscovery,
                      }
                    : t
                ),
          };
        });

        craftAudio.playDiscovery(
          !isOutcomeHidden && !wasAlreadyKnown,
          !isOutcomeHidden && isFirstCelebration
        );

        if (isOutcomeHidden) {
          setErrorBanner('That element is hidden in your workshop.');
        } else {
          setFeedback({
            emoji: displayEmoji,
            name: displayName,
            meaning: displayMeaning,
            isNew: !wasAlreadyKnown,
            isFirst: outcome.isNewDiscovery,
          });
          setDailyProgress((prev) =>
            recordChallengeMove(prev, outcome.name, !wasAlreadyKnown).progress
          );
          recordActiveLevelCraft(displayName, currentPackId);
        }
      } catch (err) {
        if (workshopSessionRef.current !== activeSession || controller.signal.aborted) {
          return;
        }
        craftAudio.playError();
        const rawMessage = err instanceof Error ? err.message : '';
        const toastMessage =
          rawMessage.includes('family-friendly') || rawMessage.includes('GEMINI_API_KEY')
            ? rawMessage
            : CRAFTING_BUSY_TOAST;
        setErrorBanner(toastMessage);
        setWorkshop((prev) => {
          const hadSynth = prev.boardTokens.some((t) => t.instanceId === synthId);
          return {
            ...prev,
            boardTokens: [
              ...prev.boardTokens.filter((t) => t.instanceId !== synthId),
              ...(hadSynth ? (options?.restoreTokens ?? []) : []),
            ],
          };
        });
      } finally {
        activeCombineControllersRef.current.delete(controller);
      }
    },
    [createInstanceId, findNonOverlappingSpot, recordActiveLevelCraft, updateActiveInfiniteLevel]
  );

  const combineTokens = useCallback(
    async (firstToken: BoardToken | null | undefined, secondToken: BoardToken | null | undefined) => {
      if (!firstToken || !secondToken) return;
      if (firstToken.isSynthesizing || secondToken.isSynthesizing) return;
      const midX = Math.round((firstToken.x + secondToken.x) * 0.5);
      const midY = Math.round((firstToken.y + secondToken.y) * 0.5);
      await synthesizePair(firstToken.name, secondToken.name, {
        removeTokenIds: [firstToken.instanceId, secondToken.instanceId],
        restoreTokens: [
          { ...firstToken, x: Math.max(56, midX - 60), y: midY },
          { ...secondToken, x: midX + 60, y: midY },
        ],
        spawnX: midX,
        spawnY: midY,
      });
    },
    [synthesizePair]
  );

  const spawnElementOnBoard = useCallback(
    (element: CraftElement | null | undefined, customX?: number, customY?: number) => {
      if (!element) return;
      craftAudio.playPlace();
      if (activeInfiniteLevelRef.current) {
        updateActiveInfiniteLevel((prev) => {
          const spot = findNonOverlappingSpot(prev.benchTokens, customX, customY);
          const newToken: BoardToken = {
            instanceId: createInstanceId(),
            elementId: element.id,
            name: element.name,
            emoji: element.emoji,
            category: element.category,
            x: spot.x,
            y: spot.y,
            isFirstDiscovery: false,
          };
          return {
            ...prev,
            benchTokens: [...prev.benchTokens, newToken],
          };
        });
        return;
      }
      setWorkshop((prev) => {
        const spot = findNonOverlappingSpot(prev.boardTokens, customX, customY);
        const newToken: BoardToken = {
          instanceId: createInstanceId(),
          elementId: element.id,
          name: element.name,
          emoji: element.emoji,
          category: element.category,
          x: spot.x,
          y: spot.y,
          isFirstDiscovery: element.isFirstDiscovery,
        };
        return {
          ...prev,
          boardTokens: [...prev.boardTokens, newToken],
        };
      });
    },
    [createInstanceId, findNonOverlappingSpot, updateActiveInfiniteLevel]
  );

  const handleDockElementClick = useCallback(
    (el: CraftElement) => {
      if (!el?.id) return;
      // 1. If a workbench token is selected, combine it with this dock element
      if (selectedTokenId) {
        const currentTokens = activeInfiniteLevelRef.current
          ? activeInfiniteLevelRef.current.benchTokens
          : workshopRef.current.boardTokens;
        const boardToken = currentTokens.find((t) => t?.instanceId === selectedTokenId);
        if (boardToken && !boardToken.isSynthesizing) {
          void synthesizePair(boardToken.name, el.name, {
            removeTokenIds: [boardToken.instanceId],
            restoreTokens: [boardToken],
            spawnX: boardToken.x,
            spawnY: boardToken.y,
          });
          return;
        }
      }

      // 2. If another (or same!) dock item was already selected, combine them immediately
      if (selectedDockElement) {
        void synthesizePair(selectedDockElement.name, el.name);
        return;
      }

      // 3. Otherwise select this dock item so clicking a second item combines (or clicking workbench places it)
      craftAudio.playPlace();
      setSelectedTokenId(null);
      setSelectedDockElement(el);
    },
    [selectedDockElement, selectedTokenId, synthesizePair]
  );

  const handleOpenReport = useCallback((idOrName: string, name: string, emoji: string) => {
    const id = normalizeElementId(idOrName);
    if (!id || isStarterElement(id)) return;
    setReportTarget({ id, name, emoji });
  }, []);

  const handleConfirmReportHide = useCallback(
    (_reason: string) => {
      const target = reportTarget;
      if (!target) return;

      setWorkshop((prev) => hideElementInWorkshop(prev, target.id));
      setSelectedDockElement((prev) =>
        prev && normalizeElementId(prev.id) === target.id ? null : prev
      );
      setSelectedTokenId(null);
      setHoverTargetId(null);
      setFeedback((prev) =>
        prev && normalizeElementId(prev.name) === target.id ? null : prev
      );
      setReportTarget(null);

      // Zero-PII moderation notice to backend quarantine cache (non-blocking, skips offline)
      if (isDeviceOnline()) {
        void fetchWithTimeout('/api/report', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ elementName: target.name }),
          timeoutMs: 5000,
        }).catch(() => {
          // Local hiding already succeeded
        });
      }
    },
    [reportTarget]
  );

  const handleRestoreHidden = useCallback(() => {
    setWorkshop((prev) => restoreHiddenElements(prev));
  }, []);

  const handleRandomMix = useCallback(() => {
    const currentInfinite = activeInfiniteLevelRef.current;
    if (currentInfinite) {
      const benchPool = currentInfinite.benchElements;
      if (benchPool.length === 0) return;
      const onBenchIds = new Set(benchPool.map((el) => el.id));
      const newResultPairs: Array<[CraftElement, CraftElement]> = [];
      const anyValidPairs: Array<[CraftElement, CraftElement]> = [];

      for (let i = 0; i < benchPool.length; i++) {
        for (let j = i; j < benchPool.length; j++) {
          const a = benchPool[i];
          const b = benchPool[j];
          const hit = resolveInfiniteLevelMerge(currentInfinite.mode, a.name, b.name);
          if (hit) {
            anyValidPairs.push([a, b]);
            if (!onBenchIds.has(hit.id)) {
              newResultPairs.push([a, b]);
            }
          }
        }
      }

      const pickPool =
        newResultPairs.length > 0 ? newResultPairs : anyValidPairs;
      if (pickPool.length > 0) {
        const [first, second] = pickPool[Math.floor(Math.random() * pickPool.length)];
        void synthesizePair(first.name, second.name);
        return;
      }

      const first = benchPool[Math.floor(Math.random() * benchPool.length)];
      const second = benchPool[Math.floor(Math.random() * benchPool.length)];
      void synthesizePair(first.name, second.name);
      return;
    }

    const pool = visibleElements.filter((el) => el.id !== 'dust');
    const sourcePool = pool.length > 0 ? pool : visibleElements;
    if (sourcePool.length === 0) return;

    const knownKeys = new Set(workshopRef.current.recipes.map((r) => r.pairKey));
    const uncraftedPairs: Array<[CraftElement, CraftElement]> = [];

    for (let i = 0; i < sourcePool.length; i++) {
      for (let j = i; j < sourcePool.length; j++) {
        const a = sourcePool[i];
        const b = sourcePool[j];
        if (!knownKeys.has(normalizePairKey(a.name, b.name))) {
          uncraftedPairs.push([a, b]);
        }
      }
    }

    if (uncraftedPairs.length > 0) {
      const [first, second] =
        uncraftedPairs[Math.floor(Math.random() * uncraftedPairs.length)];
      void synthesizePair(first.name, second.name);
      return;
    }

    const first = sourcePool[Math.floor(Math.random() * sourcePool.length)];
    const second = sourcePool[Math.floor(Math.random() * sourcePool.length)];
    void synthesizePair(first.name, second.name);
  }, [synthesizePair, visibleElements]);

  const removeBoardToken = useCallback(
    (instanceId: string) => {
      if (!instanceId) return;
      if (activeInfiniteLevelRef.current) {
        updateActiveInfiniteLevel((prev) => ({
          ...prev,
          benchTokens: prev.benchTokens.filter((t) => t.instanceId !== instanceId),
        }));
      } else {
        setWorkshop((prev) => ({
          ...prev,
          boardTokens: prev.boardTokens.filter((t) => t.instanceId !== instanceId),
        }));
      }
      setSelectedTokenId((prev) => (prev === instanceId ? null : prev));
    },
    [updateActiveInfiniteLevel]
  );

  const duplicateBoardToken = useCallback(
    (token: BoardToken | null | undefined) => {
      if (!token || token.isSynthesizing) return;
      craftAudio.playPlace();
      if (activeInfiniteLevelRef.current) {
        updateActiveInfiniteLevel((prev) => {
          const spot = findNonOverlappingSpot(prev.benchTokens, token.x + 28, token.y + 24);
          const copy: BoardToken = {
            ...token,
            instanceId: createInstanceId(),
            x: spot.x,
            y: spot.y,
            justCreated: false,
          };
          return {
            ...prev,
            benchTokens: [...prev.benchTokens, copy],
          };
        });
        return;
      }
      setWorkshop((prev) => {
        const spot = findNonOverlappingSpot(prev.boardTokens, token.x + 28, token.y + 24);
        const copy: BoardToken = {
          ...token,
          instanceId: createInstanceId(),
          x: spot.x,
          y: spot.y,
          justCreated: false,
        };
        return {
          ...prev,
          boardTokens: [...prev.boardTokens, copy],
        };
      });
    },
    [createInstanceId, findNonOverlappingSpot, updateActiveInfiniteLevel]
  );

  const handleClearBoard = useCallback(() => {
    dragRef.current = null;
    setSelectedTokenId(null);
    setSelectedDockElement(null);
    setHoverTargetId(null);
    if (activeInfiniteLevelRef.current) {
      updateActiveInfiniteLevel((prev) => ({ ...prev, benchTokens: [] }));
      return;
    }
    setWorkshop((prev) => ({ ...prev, boardTokens: [] }));
  }, [updateActiveInfiniteLevel]);

  const handleResetDailyChallenge = useCallback(() => {
    const freshDaily = createDailyChallengeProgress(activePackId, getTodayDateKey());
    prevSolvedAtRef.current = null;
    setDailyProgress(freshDaily);
  }, [activePackId]);

  const handleSwitchPack = useCallback(
    (nextPackId: StarterPackId) => {
      const currentPackId = workshopRef.current.packId ?? DEFAULT_STARTER_PACK_ID;
      if (nextPackId === currentPackId) {
        return;
      }
      abortInFlightCombines();
      dragRef.current = null;
      saveWorkshopState(workshopRef.current);
      const nextWorkshop = loadPackWorkshopState(nextPackId);
      const nextDaily = loadDailyChallengeProgress(nextPackId, getTodayDateKey());
      prevSolvedAtRef.current = nextDaily.solvedAt;
      setWorkshop(nextWorkshop);
      setDailyProgress(nextDaily);
      setSelectedTokenId(null);
      setSelectedDockElement(null);
      setHoverTargetId(null);
      setFeedback(null);
      setErrorBanner(null);
      setReportTarget(null);
      setDailyModalOpen(false);
      activeInfiniteLevelRef.current = null;
      setActiveInfiniteLevel(null);
      clearActiveInfiniteSession();
      levelMovesRef.current = 0;
      setActiveLevelId(null);
      setLevelMoves(0);
      setLevelHintVisible(false);
      setLevelCompletionSummary(null);
      setLevelsModalOpen(false);
    },
    [abortInFlightCombines]
  );

  const handleConfirmResetAllProgress = useCallback(() => {
    abortInFlightCombines();
    dragRef.current = null;
    clearWorkshopStorage();
    clearAllLevelProgressStorage();
    clearAllInfiniteLevelStorage();
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.removeItem(DAILY_CHALLENGE_STORAGE_KEY);
        window.localStorage.removeItem(COMBINATION_CACHE_STORAGE_KEY);
      }
    } catch {
      // Ignore storage access restriction
    }
    const freshWorkshop = createInitialWorkshopState(activePackId);
    const freshLevelProgress = createInitialAllLevelProgress();
    const freshDaily = createDailyChallengeProgress(activePackId, getTodayDateKey());
    prevSolvedAtRef.current = null;
    setWorkshop(freshWorkshop);
    setLevelProgress(freshLevelProgress);
    setDailyProgress(freshDaily);
    setSelectedTokenId(null);
    setSelectedDockElement(null);
    setHoverTargetId(null);
    setFeedback(null);
    setErrorBanner(null);
    setReportTarget(null);
    activeInfiniteLevelRef.current = null;
    setActiveInfiniteLevel(null);
    levelMovesRef.current = 0;
    setActiveLevelId(1);
    setLevelMoves(0);
    setLevelHintVisible(false);
    setLevelCompletionSummary(null);
    setLevelsModalOpen(false);
    setDailyModalOpen(false);
    setCompendiumOpen(false);
    setResetConfirmOpen(false);
    setPhase('playing');
  }, [abortInFlightCombines, activePackId]);

  const handleToggleMute = useCallback(() => {
    setMuted(craftAudio.toggleMuted());
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (privacyModalOpen) {
        if (e.code === 'Escape') {
          e.preventDefault();
          setPrivacyModalOpen(false);
        }
        return;
      }

      if (resetConfirmOpen) {
        if (e.code === 'Escape') {
          e.preventDefault();
          setResetConfirmOpen(false);
        }
        return;
      }

      if (reportTarget) {
        if (e.code === 'Escape') {
          e.preventDefault();
          setReportTarget(null);
        }
        return;
      }

      if (levelCompletionSummary) {
        if (e.code === 'Escape') {
          e.preventDefault();
          handleExitLevel();
        }
        return;
      }

      if (levelsModalOpen) {
        if (e.code === 'Escape') {
          e.preventDefault();
          setLevelsModalOpen(false);
        }
        return;
      }

      if (dailyModalOpen) {
        if (e.code === 'Escape') {
          e.preventDefault();
          setDailyModalOpen(false);
        }
        return;
      }

      if (compendiumOpen) {
        if (e.code === 'Escape') {
          e.preventDefault();
          setCompendiumOpen(false);
        }
        return;
      }

      const target = e.target as HTMLElement | null;
      if (
        phase === 'word-chain' ||
        wordChainOpen ||
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.isContentEditable
      ) {
        return;
      }

      if (e.code === 'KeyM' && !e.repeat) {
        handleToggleMute();
        return;
      }

      if (phase === 'title') {
        const isInteractiveFocus = Boolean(
          target?.closest('button, a, [role="button"], select, summary')
        );
        if (!isInteractiveFocus && (e.code === 'Enter' || e.code === 'Space') && !e.repeat) {
          e.preventDefault();
          setPhase(titleSection === 'word-chain' ? 'word-chain' : 'playing');
        }
        return;
      }

      if (phase === 'playing' && (e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) {
        e.preventDefault();
        if (selectedDockElement || selectedTokenId) {
          setSelectedDockElement(null);
          setSelectedTokenId(null);
        } else {
          setPhase('paused');
        }
        return;
      }

      if (phase === 'paused' && (e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) {
        e.preventDefault();
        setPhase('playing');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    compendiumOpen,
    dailyModalOpen,
    handleExitLevel,
    handleToggleMute,
    levelCompletionSummary,
    levelsModalOpen,
    phase,
    privacyModalOpen,
    reportTarget,
    resetConfirmOpen,
    selectedDockElement,
    selectedTokenId,
    titleSection,
    wordChainOpen,
  ]);

  // Token Pointer Drag + Tap-to-Combine Handlers (strict null/bounds checks for fast swipes)
  const handleTokenPointerDown = (
    e: ReactPointerEvent<HTMLButtonElement>,
    token: BoardToken | null | undefined
  ) => {
    if (!e || !token || token.isSynthesizing || e.button === 2) return;
    if (!Number.isFinite(e.clientX) || !Number.isFinite(e.clientY)) return;
    e.stopPropagation();

    const target = e.currentTarget;
    if (target && typeof target.setPointerCapture === 'function' && typeof e.pointerId === 'number') {
      try {
        target.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer already detached during rapid swipe
      }
    }

    dragRef.current = {
      instanceId: token.instanceId,
      startX: e.clientX,
      startY: e.clientY,
      tokenStartX: Number.isFinite(token.x) ? token.x : 180,
      tokenStartY: Number.isFinite(token.y) ? token.y : 190,
      moved: false,
    };
  };

  const handleTokenPointerMove = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag || !e) return;
    if (!Number.isFinite(e.clientX) || !Number.isFinite(e.clientY)) return;

    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!Number.isFinite(dx) || !Number.isFinite(dy)) return;

    if (!drag.moved && Math.hypot(dx, dy) > 6) {
      drag.moved = true;
      setSelectedTokenId(null);
      setSelectedDockElement(null);
    }
    if (!drag.moved) return;

    const boardEl = boardRef.current;
    if (!boardEl) return;
    const rect = boardEl.getBoundingClientRect();
    const clamped = clampBoardCoordinates(
      drag.tokenStartX + dx,
      drag.tokenStartY + dy,
      rect?.width,
      rect?.height,
      72,
      36
    );
    if (!clamped) return;

    const currentTokens = activeInfiniteLevelRef.current
      ? activeInfiniteLevelRef.current.benchTokens
      : workshopRef.current?.boardTokens;
    if (Array.isArray(currentTokens)) {
      const overlap = findOverlappingToken(currentTokens, drag.instanceId, clamped.x, clamped.y);
      setHoverTargetId(overlap ? overlap.instanceId : null);
    }

    if (activeInfiniteLevelRef.current) {
      updateActiveInfiniteLevel((prev) => ({
        ...prev,
        benchTokens: prev.benchTokens.map((t) =>
          t.instanceId === drag.instanceId ? { ...t, x: clamped.x, y: clamped.y } : t
        ),
      }));
    } else {
      setWorkshop((prev) => {
        if (!prev || !Array.isArray(prev.boardTokens)) return prev;
        return {
          ...prev,
          boardTokens: prev.boardTokens.map((t) =>
            t.instanceId === drag.instanceId ? { ...t, x: clamped.x, y: clamped.y } : t
          ),
        };
      });
    }
  };

  const handleTokenPointerUp = (
    e: ReactPointerEvent<HTMLButtonElement>,
    token: BoardToken | null | undefined
  ) => {
    const drag = dragRef.current;
    dragRef.current = null;

    const targetEl = e?.currentTarget ?? null;
    if (
      targetEl &&
      typeof targetEl.hasPointerCapture === 'function' &&
      typeof targetEl.releasePointerCapture === 'function' &&
      typeof e?.pointerId === 'number'
    ) {
      try {
        if (targetEl.hasPointerCapture(e.pointerId)) {
          targetEl.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore lost pointer capture on fast swipe
      }
    }

    if (!drag || !token) {
      setHoverTargetId(null);
      return;
    }

    const latestTokens = activeInfiniteLevelRef.current
      ? activeInfiniteLevelRef.current.benchTokens
      : workshopRef.current?.boardTokens;
    if (!Array.isArray(latestTokens)) {
      setHoverTargetId(null);
      return;
    }

    if (drag.moved) {
      const currentDragged = latestTokens.find((t) => t?.instanceId === token.instanceId);
      if (currentDragged && !currentDragged.isSynthesizing) {
        const dropTarget = findOverlappingToken(
          latestTokens,
          currentDragged.instanceId,
          currentDragged.x,
          currentDragged.y
        );
        if (dropTarget && !dropTarget.isSynthesizing) {
          void combineTokens(currentDragged, dropTarget);
        }
      }
      setHoverTargetId(null);
      return;
    }

    // If a dock element was selected, combine dock element + clicked board token
    if (selectedDockElement) {
      void synthesizePair(selectedDockElement.name, token.name, {
        removeTokenIds: [token.instanceId],
        restoreTokens: [token],
        spawnX: token.x,
        spawnY: token.y,
      });
      return;
    }

    // Tap/click two board tokens -> combine
    if (selectedTokenId && selectedTokenId !== token.instanceId) {
      const first = latestTokens.find((t) => t?.instanceId === selectedTokenId);
      if (first && !first.isSynthesizing) {
        void combineTokens(first, token);
        return;
      }
    }
    setSelectedTokenId((prev) => (prev === token.instanceId ? null : token.instanceId));
  };

  const handleTokenPointerCancel = () => {
    dragRef.current = null;
    setHoverTargetId(null);
  };

  // HTML5 Drag from Sidebar Dock onto Workbench (with strict null-checks on drag targets)
  const handleDockDragStart = (
    e: ReactDragEvent<HTMLButtonElement>,
    el: CraftElement | null | undefined
  ) => {
    if (!e?.dataTransfer || !el?.id) return;
    e.dataTransfer.setData('application/ai-craft-element', el.id);
    e.dataTransfer.effectAllowed = 'copy';
  };

  const handleWorkbenchDrop = (e: ReactDragEvent<HTMLElement>) => {
    if (!e) return;
    e.preventDefault();

    const dataTransfer = e.dataTransfer;
    if (!dataTransfer) return;

    const elementId = dataTransfer.getData('application/ai-craft-element');
    if (!elementId) return;

    const currentInfinite = activeInfiniteLevelRef.current;
    const currentSnapshot = workshopRef.current;
    const element = currentInfinite
      ? currentInfinite.benchElements.find((el) => el?.id === elementId) ?? null
      : currentSnapshot?.elements.find((el) => el?.id === elementId) ?? null;
    if (!element || (!currentInfinite && hiddenSet.has(element.id))) return;

    const boardEl = boardRef.current;
    if (!boardEl) return;
    const rect = boardEl.getBoundingClientRect();
    if (!rect || !Number.isFinite(rect.width) || !Number.isFinite(rect.height) || rect.width <= 0 || rect.height <= 0) {
      return;
    }

    const clamped = clampBoardCoordinates(
      e.clientX - rect.left,
      e.clientY - rect.top,
      rect.width,
      rect.height,
      72,
      36
    );
    if (!clamped) return;

    const targetTokens = currentInfinite
      ? currentInfinite.benchTokens
      : currentSnapshot.boardTokens;
    const overlap = findOverlappingToken(
      targetTokens,
      '__dock_drop__',
      clamped.x,
      clamped.y,
      76
    );
    if (overlap && !overlap.isSynthesizing) {
      void synthesizePair(overlap.name, element.name, {
        removeTokenIds: [overlap.instanceId],
        restoreTokens: [overlap],
        spawnX: overlap.x,
        spawnY: overlap.y,
      });
      return;
    }

    spawnElementOnBoard(element, clamped.x, clamped.y);
  };

  if (phase === 'title') {
    return (
      <>
        <CraftTitleOverlay
          selectedSection={titleSection}
          packId={activePackId}
          discoveredCount={visibleElements.length}
          highestUnlockedLevel={currentModeLevelProgress.highestUnlockedLevel}
          wordChainBestStreak={wordChainBestStreak}
          muted={muted}
          onSelectPack={(nextPackId) => {
            setTitleSection(nextPackId);
            handleSwitchPack(nextPackId);
          }}
          onSelectWordChain={() => setTitleSection('word-chain')}
          onStart={() => {
            if (homeTutorialOpen) {
              markTutorialSeen('home');
              setHomeTutorialOpen(false);
            }
            setPhase(titleSection === 'word-chain' ? 'word-chain' : 'playing');
          }}
          onOpenLevels={() => {
            if (homeTutorialOpen) {
              markTutorialSeen('home');
              setHomeTutorialOpen(false);
            }
            setPhase('playing');
            setLevelsModalOpen(true);
          }}
          onToggleMute={handleToggleMute}
          onOpenTutorial={() => setHomeTutorialOpen(true)}
          onOpenPrivacy={() => setPrivacyModalOpen(true)}
        />
        {privacyModalOpen && (
          <PrivacyPolicyModal onClose={() => setPrivacyModalOpen(false)} />
        )}
        <SpotlightTutorial
          isOpen={homeTutorialOpen && !privacyModalOpen}
          steps={HOME_TUTORIAL_STEPS}
          onComplete={handleCloseHomeTutorial}
          onSkip={handleCloseHomeTutorial}
        />
      </>
    );
  }

  if (phase === 'word-chain') {
    return (
      <WordChainModal
        mode="section"
        isOnline={isOnline}
        muted={muted}
        onToggleMute={handleToggleMute}
        onSwitchToAlchemy={() => {
          setTitleSection('classic');
          handleSwitchPack('classic');
          setPhase('playing');
        }}
        onClose={() => {
          setWordChainBestStreak(loadBestWordChainStreak());
          setPhase('title');
        }}
      />
    );
  }

  return (
    <main className="w-screen h-[100dvh] overflow-hidden bg-[#111620] text-[#F4EFE6] flex flex-col">
      {/* Compact Game Shell Top Bar */}
      <header className="shrink-0 bg-[#141923] border-b border-[#F4EFE6]/10">
        <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-x-2 gap-y-1.5 sm:gap-3 px-2.5 sm:px-4 py-2 sm:py-2.5">
          <div className="flex items-center justify-between sm:justify-start gap-2 sm:gap-4 w-full sm:w-auto shrink-0">
            <div className="flex items-center gap-2 sm:gap-4 min-w-0">
              <span className="font-display font-bold text-base sm:text-lg tracking-tight text-[#F4EFE6] whitespace-nowrap shrink-0">
                AI Craft
              </span>

              <div
                data-tour="craft-progress"
                className="flex items-center gap-1.5 sm:gap-2.5 text-xs sm:text-sm text-[#CBD5E1] whitespace-nowrap rounded-lg px-2 py-1 bg-[#181F2C]/80 border border-[#F4EFE6]/10"
              >
                <span aria-label={`Discovered elements: ${visibleElements.length}`}>
                  <span className="hidden sm:inline">Discovered </span>
                  <span className="sm:hidden" aria-hidden="true">✨</span>
                  <strong data-testid="discovered-count" className="font-mono-tabular text-[#FBBF24]">
                    {visibleElements.length}
                  </strong>
                </span>
                <span aria-hidden="true" className="opacity-35">·</span>
                <span
                  aria-label={
                    (activeLevel ? activeLevel.id : currentModeLevelProgress.highestUnlockedLevel) > 100
                      ? `Infinite Mastery Level ${
                          activeLevel ? activeLevel.id : currentModeLevelProgress.highestUnlockedLevel
                        }`
                      : `Level ${
                          activeLevel ? activeLevel.id : currentModeLevelProgress.highestUnlockedLevel
                        } of 100`
                  }
                >
                  <span className="text-[#94A3B8]">Lvl </span>
                  <strong data-testid="header-level-count" className="font-mono-tabular text-[#14B8A6]">
                    {activeLevel ? activeLevel.id : currentModeLevelProgress.highestUnlockedLevel}
                  </strong>
                  <span className="hidden sm:inline text-[#64748B]">
                    {(activeLevel ? activeLevel.id : currentModeLevelProgress.highestUnlockedLevel) > 100
                      ? ' · ∞'
                      : '/100'}
                  </span>
                </span>
                <span aria-hidden="true" className="hidden md:inline opacity-35">·</span>
                <span className="hidden md:inline">
                  AI Firsts{' '}
                  <strong className="font-mono-tabular text-[#14B8A6]">
                    {firstDiscoveryCount}
                  </strong>
                </span>
              </div>
            </div>

            {/* Mobile-only right utility trio (?, Mute, Pause) so row 1 never overflows */}
            <div className="flex sm:hidden items-center gap-1.5 shrink-0">
              <button
                type="button"
                data-testid="craft-help-btn-mobile"
                onClick={() => setCraftingTutorialOpen(true)}
                aria-label="How to Play"
                title="How to Play"
                className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-[#181F2C] hover:bg-[#232C3D] border border-[#14B8A6]/35 text-[#99F6E4] hover:text-[#F4EFE6] transition-colors cursor-pointer"
              >
                <HelpCircle className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleToggleMute}
                aria-label={muted ? 'Unmute audio (M)' : 'Mute audio (M)'}
                className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-[#181F2C] hover:bg-[#232C3D] border border-[#F4EFE6]/15 text-[#F4EFE6] transition-colors cursor-pointer"
              >
                {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() => setPhase('paused')}
                aria-label="Pause workshop (P or Escape)"
                className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-[#181F2C] hover:bg-[#232C3D] border border-[#F4EFE6]/15 text-[#F4EFE6] transition-colors cursor-pointer"
              >
                <Pause className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-1.5 sm:gap-2 w-full sm:w-auto shrink-0">
            {!isOnline && (
              <span
                data-testid="offline-badge"
                className="inline-flex items-center gap-1 px-1.5 sm:px-2.5 py-1.5 rounded-lg bg-[#2A171B] border border-[#EF4444]/40 text-xs font-semibold text-[#FECACA] whitespace-nowrap shrink-0"
              >
                <WifiOff className="w-3.5 h-3.5 text-[#F87171]" />
                <span className="hidden sm:inline">Offline · Cache Only</span>
              </span>
            )}

            <button
              type="button"
              data-tour="craft-levels-btn"
              data-testid="levels-btn"
              onClick={() => setLevelsModalOpen(true)}
              aria-label={
                activeLevel
                  ? `Levels: Playing Level ${activeLevel.id} (${activeLevel.targetName})`
                  : `Open Levels (Level ${currentModeLevelProgress.highestUnlockedLevel} unlocked)`
              }
              className={`inline-flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeLevel
                  ? 'bg-[#232C3D] hover:bg-[#2C374C] border-[#FBBF24]/60 text-[#F4EFE6]'
                  : 'bg-[#181F2C] hover:bg-[#232C3D] border-[#FBBF24]/45 text-[#F4EFE6]'
              }`}
            >
              <Layers className="w-3.5 h-3.5 text-[#FBBF24]" />
              <span>{activeLevel ? `Lvl ${activeLevel.id}` : 'Levels'}</span>
            </button>

            <button
              type="button"
              data-testid="daily-challenge-btn"
              onClick={() => setDailyModalOpen(true)}
              aria-label={`Daily challenge: Craft ${dailyProgress.targetName}, ${dailyProgress.moves} moves`}
              className={`inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-1.5 sm:py-2 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                dailyProgress.solvedAt !== null
                  ? 'bg-[#12332D] hover:bg-[#164139] border-[#14B8A6]/50 text-[#99F6E4]'
                  : 'bg-[#181F2C] hover:bg-[#232C3D] border-[#E07A38]/45 text-[#F4EFE6]'
              }`}
            >
              <Calendar className="w-3.5 h-3.5 text-[#E07A38] hidden sm:inline" />
              <span aria-hidden="true">{dailyProgress.targetEmoji}</span>
              <span className="hidden sm:inline">{dailyProgress.targetName}</span>
              <span className="font-mono-tabular text-[#FBBF24]">
                {dailyProgress.solvedAt !== null ? '✓' : `·${dailyProgress.moves}`}
              </span>
            </button>

            <button
              type="button"
              data-testid="word-chain-btn"
              onClick={() => setWordChainOpen(true)}
              aria-label="Open Word Chain mode"
              className="inline-flex items-center justify-center gap-1.5 px-2 sm:px-3 py-1.5 sm:py-2 rounded-lg bg-[#181F2C] hover:bg-[#232C3D] border border-[#14B8A6]/40 text-xs font-semibold text-[#F4EFE6] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Link2 className="w-3.5 h-3.5 text-[#14B8A6]" />
              <span className="hidden md:inline">Word Chain</span>
            </button>

            <button
              type="button"
              onClick={() => setCompendiumOpen(true)}
              aria-label={`Recipes (${visibleRecipes.length})`}
              className="inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-1.5 sm:py-2 rounded-lg bg-[#181F2C] hover:bg-[#232C3D] border border-[#F4EFE6]/15 text-xs font-semibold text-[#F4EFE6] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5 text-[#FBBF24]" />
              <span className="hidden md:inline">Recipes</span>
              <span className="font-mono-tabular">({visibleRecipes.length})</span>
            </button>

            <button
              type="button"
              onClick={handleClearBoard}
              aria-label="Clear workbench"
              title="Clear Table"
              className="inline-flex items-center justify-center gap-1.5 px-2 sm:px-3 py-1.5 sm:py-2 rounded-lg bg-[#181F2C] hover:bg-[#232C3D] border border-[#F4EFE6]/15 text-xs font-semibold text-[#E7DFD3] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Eraser className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Clear</span>
            </button>

            <button
              type="button"
              data-testid="craft-help-btn"
              onClick={() => setCraftingTutorialOpen(true)}
              aria-label="How to Play"
              title="How to Play"
              className="hidden sm:inline-flex items-center justify-center w-9 h-9 rounded-lg bg-[#181F2C] hover:bg-[#232C3D] border border-[#14B8A6]/35 text-[#99F6E4] hover:text-[#F4EFE6] transition-colors cursor-pointer"
            >
              <HelpCircle className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={handleToggleMute}
              aria-label={muted ? 'Unmute audio (M)' : 'Mute audio (M)'}
              className="hidden sm:inline-flex items-center justify-center w-9 h-9 rounded-lg bg-[#181F2C] hover:bg-[#232C3D] border border-[#F4EFE6]/15 text-[#F4EFE6] transition-colors cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => setPhase('paused')}
              aria-label="Pause workshop (P or Escape)"
              className="hidden sm:inline-flex items-center justify-center w-9 h-9 rounded-lg bg-[#181F2C] hover:bg-[#232C3D] border border-[#F4EFE6]/15 text-[#F4EFE6] transition-colors cursor-pointer"
            >
              <Pause className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Active Level Objective HUD Strip */}
        {activeLevel && (
          <div
            data-testid="active-level-bar"
            className={`border-t px-2.5 sm:px-4 py-1.5 flex flex-col gap-1.5 ${
              activeInfiniteLevel
                ? 'border-[#14B8A6]/25 bg-[#121F27]/95'
                : 'border-[#F4EFE6]/10 bg-[#181F2C]/90'
            }`}
          >
            <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 text-xs">
              <div data-tour="active-level-goal" className="flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0">
                <span className="px-1.5 py-0.5 rounded bg-[#FBBF24]/15 border border-[#FBBF24]/40 font-mono-tabular font-bold text-[11px] text-[#FBBF24] shrink-0">
                  Lvl {activeLevel.id}
                </span>

                {activeInfiniteLevel && (
                  <span
                    data-testid="infinite-mastery-badge"
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#12332D] border border-[#14B8A6]/50 text-[11px] font-semibold text-[#99F6E4] shrink-0"
                  >
                    <InfinityIcon className="w-3 h-3 text-[#14B8A6]" />
                    <span>Infinite Mastery</span>
                  </span>
                )}

                {activeInfiniteLevel?.isMasteryChallenge && (
                  <span
                    data-testid="mastery-challenge-badge"
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#2A2210] border border-[#FBBF24]/55 text-[11px] font-semibold text-[#FBBF24] shrink-0"
                  >
                    <Crown className="w-3 h-3" />
                    <span>Mastery Challenge</span>
                  </span>
                )}

                <span className="font-semibold text-[#F4EFE6] truncate">
                  <span className="text-[#94A3B8] font-normal hidden sm:inline">Craft </span>
                  <span aria-hidden="true">{activeLevel.targetEmoji}</span>{' '}
                  <span data-testid="active-level-target">{activeLevel.targetName}</span>
                </span>
                <span
                  data-testid="active-level-moves"
                  className="text-[#CBD5E1] font-mono-tabular whitespace-nowrap shrink-0"
                >
                  Moves <strong className="text-[#14B8A6]">{levelMoves}</strong>
                  {!activeInfiniteLevel && (
                    <span className="hidden sm:inline text-[#64748B]">/{activeLevel.parMoves}</span>
                  )}
                </span>
                {activeInfiniteLevel && (
                  <span
                    data-testid="active-level-par"
                    className="text-[#FBBF24] font-mono-tabular whitespace-nowrap shrink-0"
                  >
                    Par: {activeLevel.parMoves} {activeLevel.parMoves === 1 ? 'merge' : 'merges'}
                  </span>
                )}
              </div>

              <div data-tour="active-level-hint" className="flex items-center gap-1.5 shrink-0">
                {activeInfiniteLevel && (
                  <button
                    type="button"
                    data-testid="reset-infinite-bench-btn"
                    onClick={handleResetInfiniteBench}
                    title="Reset isolated bench to starter ingredients"
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#111620] hover:bg-[#232C3D] border border-[#14B8A6]/35 text-[11px] font-semibold text-[#99F6E4] hover:text-[#F4EFE6] transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset Bench</span>
                  </button>
                )}

                <button
                  type="button"
                  data-testid="active-level-help-btn"
                  onClick={() => setActiveLevelTutorialOpen(true)}
                  aria-label="How Level Mode Works"
                  title="How Level Mode Works"
                  className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-[#111620] hover:bg-[#232C3D] border border-[#14B8A6]/35 text-[#99F6E4] hover:text-[#F4EFE6] transition-colors cursor-pointer"
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  data-testid="level-hint-btn"
                  aria-expanded={levelHintVisible}
                  onClick={() => setLevelHintVisible((prev) => !prev)}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-semibold transition-colors cursor-pointer ${
                    levelHintVisible
                      ? 'bg-[#12332D] border-[#14B8A6]/50 text-[#99F6E4]'
                      : 'bg-[#111620] hover:bg-[#232C3D] border-[#F4EFE6]/15 text-[#E7DFD3]'
                  }`}
                >
                  <Lightbulb className="w-3 h-3 text-[#FBBF24]" />
                  <span>Hint</span>
                </button>

                <button
                  type="button"
                  data-testid="exit-level-btn"
                  onClick={handleExitLevel}
                  aria-label="Exit level and return to Free Play"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#111620] hover:bg-[#232C3D] border border-[#F4EFE6]/15 text-[11px] font-semibold text-[#CBD5E1] hover:text-[#F4EFE6] transition-colors cursor-pointer"
                >
                  <span>Free Play</span>
                </button>
              </div>
            </div>

            {levelHintVisible && (
              <div
                data-testid="level-hint-box"
                className="flex items-center justify-between gap-2 rounded-md bg-[#111620] border border-[#14B8A6]/30 px-2.5 py-1.5 text-xs text-[#E7DFD3]"
              >
                <p className="min-w-0 leading-snug">
                  <strong className="text-[#14B8A6] mr-1">Hint:</strong>
                  {activeLevel.hint}
                </p>
                <button
                  type="button"
                  aria-label="Hide hint"
                  onClick={() => setLevelHintVisible(false)}
                  className="text-[#94A3B8] hover:text-[#F4EFE6] p-0.5 cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        )}
      </header>

      {/* Main 2-Zone Workspace: Workbench (left/top) + Element Dock (right/bottom) */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row">
        {/* Alchemy Workbench Column + Bottom Word Meaning Bar */}
        <section className="flex-1 min-h-[220px] flex flex-col overflow-hidden bg-[#111620]">
          <div
            ref={boardRef}
            data-testid="alchemy-workbench"
            onDragOver={(e) => {
              if (!e) return;
              e.preventDefault();
              if (e.dataTransfer) {
                e.dataTransfer.dropEffect = 'copy';
              }
            }}
            onDrop={handleWorkbenchDrop}
            onClick={(e) => {
              if (selectedDockElement) {
                const boardEl = boardRef.current;
                const rect = boardEl ? boardEl.getBoundingClientRect() : null;
                const clickX = rect && Number.isFinite(e.clientX) ? e.clientX - rect.left : undefined;
                const clickY = rect && Number.isFinite(e.clientY) ? e.clientY - rect.top : undefined;
                spawnElementOnBoard(selectedDockElement, clickX, clickY);
                setSelectedDockElement(null);
              } else {
                setSelectedTokenId(null);
              }
            }}
            className="relative flex-1 min-h-0 overflow-hidden bg-[#111620]"
            style={{
              backgroundImage:
                'radial-gradient(rgba(244, 239, 230, 0.1) 1px, transparent 1px)',
              backgroundSize: '26px 26px',
            }}
          >
          {/* Quiet Instruction Guide when empty */}
          {activeBoardTokens.length === 0 && !selectedDockElement && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none p-6">
              <p className="text-sm text-[#94A3B8] text-center max-w-xs">
                Click two items in the sidebar, or drag elements onto the workbench to combine.
              </p>
            </div>
          )}

          {/* Selected Dock Element Helper Prompt */}
          {selectedDockElement && (
            <div className="absolute top-3 left-3 right-3 sm:left-4 sm:right-auto pointer-events-auto inline-flex items-center gap-2.5 px-3.5 py-2 rounded-lg bg-[#181F2C]/95 border border-[#14B8A6]/45 text-xs text-[#E7DFD3] shadow-lg">
              <span>
                Selected{' '}
                <strong className="text-[#F4EFE6]">
                  {selectedDockElement.emoji} {selectedDockElement.name}
                </strong>{' '}
                — click a second element to combine, or click empty space to place
              </span>
              <button
                type="button"
                aria-label="Cancel selection"
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedDockElement(null);
                }}
                className="text-[#94A3B8] hover:text-[#F4EFE6] p-0.5 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Active Board Tokens */}
          {activeBoardTokens.map((token) => {
            if (!token || (!activeInfiniteLevel && hiddenSet.has(normalizeElementId(token.elementId)))) {
              return null;
            }
            const isSelected = selectedTokenId === token.instanceId;
            const isDropTarget = hoverTargetId === token.instanceId;

            return (
              <div
                key={token.instanceId}
                data-testid={`board-token-${token.elementId}`}
                style={{
                  transform: `translate3d(${token.x}px, ${token.y}px, 0) translate(-50%, -50%)`,
                }}
                className={`absolute top-0 left-0 select-none touch-none inline-flex items-center min-h-[44px] rounded-lg border transition-colors ${
                  token.isSynthesizing
                    ? 'bg-[#1E2634] border-[#FBBF24] text-[#FBBF24] animate-pulse'
                    : isDropTarget
                      ? 'bg-[#232C3D] border-[#FBBF24] shadow-[0_0_0_2px_rgba(251,191,36,0.45)] text-[#F4EFE6]'
                      : isSelected
                        ? 'bg-[#232C3D] border-[#14B8A6] shadow-[0_0_0_2px_rgba(20,184,166,0.35)] text-[#F4EFE6]'
                        : token.isFirstDiscovery
                          ? 'bg-[#181F2C] hover:bg-[#1E2634] border-[#FBBF24]/80 shadow-[0_0_16px_rgba(251,191,36,0.22)] text-[#F4EFE6]'
                          : 'bg-[#181F2C] hover:bg-[#1E2634] border-[#F4EFE6]/18 text-[#F4EFE6] shadow-[0_6px_16px_rgba(0,0,0,0.4)]'
                }`}
              >
                <button
                  type="button"
                  aria-label={`Select or combine ${token.name}`}
                  aria-pressed={isSelected}
                  onPointerDown={(e) => handleTokenPointerDown(e, token)}
                  onPointerMove={handleTokenPointerMove}
                  onPointerUp={(e) => handleTokenPointerUp(e, token)}
                  onPointerCancel={handleTokenPointerCancel}
                  onClick={(e) => e.stopPropagation()}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    duplicateBoardToken(token);
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    removeBoardToken(token.instanceId);
                  }}
                  className="inline-flex items-center gap-2 min-h-[44px] pl-3.5 pr-2 py-2 text-left cursor-grab active:cursor-grabbing focus-visible:outline-2 focus-visible:outline-[#14B8A6] rounded-l-lg"
                >
                  <span className="text-lg leading-none" aria-hidden="true">
                    {token.emoji}
                  </span>
                  <span className="text-sm font-semibold whitespace-nowrap">{token.name}</span>
                </button>
                {!token.isSynthesizing && (
                  <button
                    type="button"
                    aria-label={`Remove ${token.name} from table`}
                    onClick={(e) => {
                      e.stopPropagation();
                      removeBoardToken(token.instanceId);
                    }}
                    className="mr-1.5 text-[#94A3B8] hover:text-[#FCA5A5] p-1.5 rounded cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })}

            {/* Honest Error Notice */}
            {errorBanner && (
              <div
                role="alert"
                className="absolute bottom-3 left-3 right-3 sm:left-4 sm:right-auto sm:max-w-lg pointer-events-auto flex items-start justify-between gap-3 px-4 py-3 rounded-lg bg-[#2A171B] border border-[#EF4444]/40 text-[#FECACA] shadow-lg"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <AlertCircle className="w-4 h-4 text-[#F87171] shrink-0 mt-0.5" />
                  <p className="text-xs leading-relaxed">{errorBanner}</p>
                </div>
                <button
                  type="button"
                  aria-label="Dismiss error"
                  onClick={(e) => {
                    e.stopPropagation();
                    setErrorBanner(null);
                  }}
                  className="text-[#FCA5A5] hover:text-white p-0.5 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>

          {/* Compact Bottom Word Meaning Bar (max 2 lines, sits directly above Discoveries dock on mobile) */}
          {feedback && (
            <div
              data-testid="word-meaning-bar"
              className="shrink-0 border-t border-[#F4EFE6]/12 bg-[#161D29] px-3 sm:px-4 py-2 flex items-center justify-between gap-2.5"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="text-lg leading-none shrink-0" aria-hidden="true">
                  {feedback.emoji}
                </span>
                <p className="text-xs leading-snug text-[#CBD5E1] line-clamp-2 min-w-0">
                  <strong className="font-display font-bold text-[#F4EFE6] mr-1.5">
                    {feedback.name}
                  </strong>
                  {feedback.isFirst ? (
                    <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#FBBF24] mr-1.5 align-baseline">
                      <Sparkles className="w-3 h-3 inline" />
                      First
                    </span>
                  ) : feedback.isNew ? (
                    <span className="text-[11px] font-semibold text-[#14B8A6] mr-1.5">
                      New
                    </span>
                  ) : null}
                  <span data-testid="word-meaning-text">{feedback.meaning}</span>
                </p>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {!isStarterElement(feedback.name) && (
                  <button
                    type="button"
                    aria-label={`Report or hide ${feedback.name}`}
                    title="Report/Hide Element"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleOpenReport(feedback.name, feedback.name, feedback.emoji);
                    }}
                    className="text-[#94A3B8] hover:text-[#FCA5A5] p-1 rounded cursor-pointer"
                  >
                    <Flag className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  data-testid="dismiss-meaning-btn"
                  aria-label="Close word meaning"
                  onClick={(e) => {
                    e.stopPropagation();
                    setFeedback(null);
                  }}
                  className="text-[#94A3B8] hover:text-[#F4EFE6] p-1 rounded cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Right / Bottom Discovered Element Dock */}
        <aside className="shrink-0 w-full lg:w-[360px] h-[44dvh] lg:h-full bg-[#141923] border-t lg:border-t-0 lg:border-l border-[#F4EFE6]/10 flex flex-col min-h-0">
          <div className="p-4 border-b border-[#F4EFE6]/10 space-y-3">
            <div className="flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <label htmlFor="element-search" className="sr-only">
                  Search discovered elements
                </label>
                <input
                  id="element-search"
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search discoveries..."
                  className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#111620] border border-[#F4EFE6]/15 text-sm text-[#F4EFE6] placeholder-[#64748B] focus:outline-none focus:border-[#E07A38]"
                />
              </div>

              <button
                type="button"
                data-testid="random-mix-btn"
                onClick={handleRandomMix}
                title="Combine two uncrafted elements"
                className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-2 rounded-lg bg-[#181F2C] hover:bg-[#232C3D] border border-[#14B8A6]/40 text-xs font-semibold text-[#99F6E4] whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                <Shuffle className="w-3.5 h-3.5 text-[#14B8A6]" />
                <span>Mix 2</span>
              </button>
            </div>

            <div className="flex items-center gap-1 p-1 rounded-lg bg-[#111620]">
              {(['all', 'firsts', 'recent'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setFilterMode(mode)}
                  className={`flex-1 py-1.5 px-2.5 rounded-md text-xs font-semibold capitalize transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    filterMode === mode
                      ? 'bg-[#232C3D] text-[#F4EFE6]'
                      : 'text-[#94A3B8] hover:text-[#F4EFE6]'
                  }`}
                >
                  {mode === 'all' ? 'All' : mode === 'firsts' ? 'AI Firsts' : 'Recent'}
                </button>
              ))}
            </div>

            {activeInfiniteLevel && (
              <div
                data-testid="isolated-bench-indicator"
                className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#112529] border border-[#14B8A6]/35 text-[11px] text-[#99F6E4]"
              >
                <span className="font-semibold">
                  Isolated Level Bench · {activeInfiniteLevel.benchElements.length} items
                </span>
                <span className="text-[#94A3B8] font-mono-tabular">Offline</span>
              </div>
            )}
          </div>

          <div data-tour="craft-elements" className="flex-1 overflow-y-auto p-4">
            {filteredElements.length === 0 ? (
              <div className="py-8 text-center text-xs text-[#94A3B8]">
                No matching elements found.
              </div>
            ) : (
              <div className="flex flex-wrap gap-2.5 content-start">
                {filteredElements.map((el) => {
                  const isDockSelected = selectedDockElement?.id === el.id;
                  const canReport = !activeInfiniteLevel && !isStarterElement(el.id);

                  return (
                    <div
                      key={el.id}
                      className={`inline-flex items-stretch min-h-[44px] rounded-lg border transition-colors ${
                        isDockSelected
                          ? 'bg-[#0F4C5C] border-[#14B8A6] text-[#F4EFE6]'
                          : 'bg-[#181F2C] border-[#F4EFE6]/15 text-[#F4EFE6]'
                      }`}
                    >
                      <button
                        type="button"
                        draggable
                        data-testid={`dock-element-${el.id}`}
                        aria-pressed={isDockSelected}
                        onDragStart={(e) => handleDockDragStart(e, el)}
                        onClick={() => handleDockElementClick(el)}
                        className={`inline-flex items-center gap-2 min-h-[44px] pl-3 ${
                          canReport ? 'pr-2 rounded-l-lg' : 'pr-3 rounded-lg'
                        } text-sm font-medium transition-colors cursor-pointer ${
                          isDockSelected ? 'hover:bg-[#135D70]' : 'hover:bg-[#232C3D]'
                        }`}
                      >
                        <span className="text-base leading-none" aria-hidden="true">
                          {el.emoji}
                        </span>
                        <span className="whitespace-nowrap">{el.name}</span>
                      </button>

                      {canReport && (
                        <button
                          type="button"
                          data-testid={`report-hide-${el.id}`}
                          aria-label={`Report or hide ${el.name}`}
                          title="Report/Hide Element"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenReport(el.id, el.name, el.emoji);
                          }}
                          className="inline-flex items-center justify-center px-2 min-h-[44px] border-l border-[#F4EFE6]/10 rounded-r-lg text-[#94A3B8] hover:text-[#FCA5A5] hover:bg-[#2A171B] transition-colors cursor-pointer"
                        >
                          <Flag className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </aside>
      </div>

      {compendiumOpen && (
        <CompendiumModal
          recipes={workshop.recipes}
          hiddenElementIds={hiddenElementIds}
          onReportElement={(name, emoji) => handleOpenReport(name, name, emoji)}
          onClose={() => setCompendiumOpen(false)}
        />
      )}

      {levelsModalOpen && (
        <LevelsModal
          packId={activePackId}
          progress={currentModeLevelProgress}
          activeLevelId={activeLevelId}
          onSelectLevel={handleStartLevel}
          onExitToFreePlay={handleExitLevel}
          onRequestResetProgress={() => setResetConfirmOpen(true)}
          onOpenPrivacy={() => setPrivacyModalOpen(true)}
          onClose={() => setLevelsModalOpen(false)}
        />
      )}

      {levelCompletionSummary && (
        <LevelCompleteModal
          packId={activePackId}
          level={levelCompletionSummary.level}
          moves={levelCompletionSummary.moves}
          starsEarned={levelCompletionSummary.starsEarned}
          isModeMastered={levelCompletionSummary.isModeMastered}
          justUnlockedInfiniteMastery={levelCompletionSummary.justUnlockedInfiniteMastery}
          isInfiniteMastery={levelCompletionSummary.isInfiniteMastery}
          isMasteryChallenge={levelCompletionSummary.isMasteryChallenge}
          bonusPointsEarned={levelCompletionSummary.bonusPointsEarned}
          onNextLevel={() => handleStartLevel(levelCompletionSummary.level.id + 1)}
          onReplayLevel={() => handleStartLevel(levelCompletionSummary.level.id, true)}
          onOpenAllLevels={() => {
            setLevelCompletionSummary(null);
            setLevelsModalOpen(true);
          }}
          onExitToFreePlay={handleExitLevel}
        />
      )}

      {dailyModalOpen && (
        <DailyChallengeModal
          progress={dailyProgress}
          onResetChallenge={handleResetDailyChallenge}
          onClose={() => setDailyModalOpen(false)}
        />
      )}

      {wordChainOpen && (
        <WordChainModal
          isOnline={isOnline}
          muted={muted}
          onToggleMute={handleToggleMute}
          onClose={() => {
            setWordChainBestStreak(loadBestWordChainStreak());
            setWordChainOpen(false);
          }}
        />
      )}

      {reportTarget && (
        <ReportElementModal
          elementName={reportTarget.name}
          elementEmoji={reportTarget.emoji}
          onConfirm={handleConfirmReportHide}
          onCancel={() => setReportTarget(null)}
        />
      )}

      {phase === 'paused' && (
        <CraftPauseModal
          packId={activePackId}
          discoveredCount={visibleElements.length}
          recipeCount={visibleRecipes.length}
          firstCount={firstDiscoveryCount}
          hiddenCount={hiddenElementIds.length}
          onResume={() => setPhase('playing')}
          onClearBoard={handleClearBoard}
          onRestoreHidden={handleRestoreHidden}
          onSwitchPack={(nextPackId) => {
            setTitleSection(nextPackId);
            handleSwitchPack(nextPackId);
          }}
          onOpenWordChain={() => {
            setTitleSection('word-chain');
            setPhase('word-chain');
          }}
          onOpenPrivacy={() => setPrivacyModalOpen(true)}
          onResetWorkshop={() => setResetConfirmOpen(true)}
          onReturnTitle={() => {
            setTitleSection(activePackId);
            setPhase('title');
          }}
        />
      )}

      {privacyModalOpen && (
        <PrivacyPolicyModal onClose={() => setPrivacyModalOpen(false)} />
      )}

      {resetConfirmOpen && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="reset-progress-title"
          aria-describedby="reset-progress-desc"
          data-testid="reset-progress-confirm-modal"
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
        >
          <div className="w-full max-w-md rounded-2xl bg-[#181F2C] border border-[#F4EFE6]/15 shadow-2xl overflow-hidden">
            <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-3 border-b border-[#F4EFE6]/10">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-[#EF4444]/15 border border-[#EF4444]/35 text-[#F87171] shrink-0">
                  <RotateCcw className="w-4 h-4" />
                </span>
                <h2
                  id="reset-progress-title"
                  className="font-display text-lg font-bold text-[#F4EFE6]"
                >
                  Reset Progress?
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close reset confirmation"
                onClick={() => setResetConfirmOpen(false)}
                className="p-1.5 rounded-lg text-[#94A3B8] hover:text-[#F4EFE6] hover:bg-[#232C3D] transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-5 py-4">
              <p
                id="reset-progress-desc"
                className="text-sm leading-relaxed text-[#CBD5E1]"
              >
                Are you sure you want to reset all progress? This will reset all modes back to
                Level 1 and clear your discovered items.
              </p>
            </div>

            <div className="px-5 py-4 bg-[#141923] border-t border-[#F4EFE6]/10 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5">
              <button
                type="button"
                data-testid="reset-progress-cancel-btn"
                onClick={() => setResetConfirmOpen(false)}
                className="px-4 py-2.5 rounded-xl bg-[#181F2C] hover:bg-[#232C3D] border border-[#F4EFE6]/15 text-sm font-semibold text-[#E7DFD3] transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="reset-progress-confirm-btn"
                onClick={handleConfirmResetAllProgress}
                className="px-4 py-2.5 rounded-xl bg-[#DC2626] hover:bg-[#EF4444] text-sm font-semibold text-white shadow-sm transition-colors cursor-pointer"
              >
                Reset Everything
              </button>
            </div>
          </div>
        </div>
      )}

      <SpotlightTutorial
        isOpen={
          craftingTutorialOpen &&
          !activeLevelTutorialOpen &&
          phase === 'playing' &&
          !levelsModalOpen &&
          !compendiumOpen &&
          !dailyModalOpen &&
          !wordChainOpen &&
          !levelCompletionSummary &&
          !reportTarget &&
          !resetConfirmOpen &&
          !privacyModalOpen
        }
        steps={CRAFTING_TUTORIAL_STEPS}
        onComplete={handleCloseCraftingTutorial}
        onSkip={handleCloseCraftingTutorial}
      />

      <SpotlightTutorial
        isOpen={
          activeLevelTutorialOpen &&
          activeLevel !== null &&
          phase === 'playing' &&
          !levelsModalOpen &&
          !compendiumOpen &&
          !dailyModalOpen &&
          !wordChainOpen &&
          !levelCompletionSummary &&
          !reportTarget &&
          !resetConfirmOpen &&
          !privacyModalOpen
        }
        steps={ACTIVE_LEVEL_TUTORIAL_STEPS}
        onComplete={handleCloseActiveLevelTutorial}
        onSkip={handleCloseActiveLevelTutorial}
      />
    </main>
  );
};
