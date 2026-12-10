export type TutorialTourId = 'home' | 'word-chain' | 'crafting' | 'levels' | 'active-level';

export interface SpotlightStep {
  id: string;
  targetSelector: string;
  title: string;
  description: string;
  interaction: 'info' | 'action';
  actionHint?: string;
  spotlightPadding?: number;
  allowTargetClick?: boolean;
}

export interface RectBox {
  top: number;
  left: number;
  width: number;
  height: number;
}

export interface ViewportSize {
  width: number;
  height: number;
}

export interface TooltipLayout {
  top: number;
  left: number;
  width: number;
  placement: 'below' | 'above' | 'left' | 'right';
}

export interface ComputedSpotlightLayout {
  spotlight: RectBox;
  tooltip: TooltipLayout;
}

export const TUTORIAL_STORAGE_KEY = 'aicraft_tutorial_seen';

export function getTutorialStorageKey(tourId: TutorialTourId): string {
  return `${TUTORIAL_STORAGE_KEY}:${tourId}`;
}

export function hasSeenTutorial(
  tourId: TutorialTourId,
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
    return target.getItem(getTutorialStorageKey(tourId)) === '1';
  } catch {
    return false;
  }
}

export function markTutorialSeen(
  tourId: TutorialTourId,
  storage?: Storage | null
): void {
  try {
    const target =
      storage !== undefined
        ? storage
        : typeof window !== 'undefined'
          ? window.localStorage
          : null;
    if (!target) return;
    target.setItem(getTutorialStorageKey(tourId), '1');
    if (tourId === 'home') {
      target.setItem(TUTORIAL_STORAGE_KEY, '1');
    }
  } catch {
    // Ignore storage access errors in private browsing / sandboxed iframes
  }
}

export function resetTutorialSeen(
  tourId?: TutorialTourId,
  storage?: Storage | null
): void {
  try {
    const target =
      storage !== undefined
        ? storage
        : typeof window !== 'undefined'
          ? window.localStorage
          : null;
    if (!target) return;
    if (tourId) {
      target.removeItem(getTutorialStorageKey(tourId));
      if (tourId === 'home') {
        target.removeItem(TUTORIAL_STORAGE_KEY);
      }
      return;
    }
    target.removeItem(TUTORIAL_STORAGE_KEY);
    target.removeItem(getTutorialStorageKey('home'));
    target.removeItem(getTutorialStorageKey('word-chain'));
    target.removeItem(getTutorialStorageKey('crafting'));
    target.removeItem(getTutorialStorageKey('levels'));
    target.removeItem(getTutorialStorageKey('active-level'));
  } catch {
    // Ignore storage errors
  }
}

export const HOME_TUTORIAL_STEPS: SpotlightStep[] = [
  {
    id: 'home-brand',
    targetSelector: '[data-tour="home-brand"]',
    title: 'Welcome to AI CRAFT',
    description:
      'Welcome to AI CRAFT! Combine elements or battle the AI in word duels.',
    interaction: 'info',
    spotlightPadding: 10,
  },
  {
    id: 'home-modes',
    targetSelector: '[data-tour="home-modes"]',
    title: 'Choose Your Mode & Levels',
    description:
      'Tap any card here to switch game modes and levels. Each mode has its own challenges and discoveries.',
    interaction: 'info',
    spotlightPadding: 8,
  },
  {
    id: 'home-progress',
    targetSelector: '[data-tour="home-progress"]',
    title: 'Streak & Progress',
    description:
      'Your highest streaks and unlocked levels are saved automatically here.',
    interaction: 'info',
    spotlightPadding: 8,
  },
  {
    id: 'home-start',
    targetSelector: '[data-tour="home-start"]',
    title: 'Ready to Play',
    description: 'Tap Start Crafting or Play Levels now to jump into your first game!',
    interaction: 'action',
    actionHint: 'Tap a highlighted Start button',
    spotlightPadding: 8,
  },
];

export const WORD_CHAIN_TUTORIAL_STEPS: SpotlightStep[] = [
  {
    id: 'wc-current-word',
    targetSelector: '[data-tour="wc-current-word"]',
    title: 'Match the Final Letter',
    description:
      'Look at the underlined last letter. Your word MUST start with this letter, and you cannot repeat words.',
    interaction: 'info',
    spotlightPadding: 6,
  },
  {
    id: 'wc-hp-timer',
    targetSelector: '[data-tour="wc-hp-timer"]',
    title: 'Battle HP & Countdown Timer',
    description:
      'Every valid word damages the AI. Long words and ending on rare letters (Q, Z, X, J, K, V) deal Critical Hits before time runs out!',
    interaction: 'info',
    spotlightPadding: 6,
  },
  {
    id: 'wc-lifelines',
    targetSelector: '[data-tour="wc-lifelines"]',
    title: '3 Tactical Lifelines',
    description:
      'Stuck on a hard letter? Use these 3 one-time powers to reroll the word, freeze time, or play any starting letter.',
    interaction: 'info',
    spotlightPadding: 6,
  },
  {
    id: 'wc-input',
    targetSelector: '[data-tour="wc-input"]',
    title: 'Make Your First Move',
    description:
      'Tap here and type a word starting with the required letter to make your first move!',
    interaction: 'action',
    actionHint: 'Tap the highlighted input box',
    spotlightPadding: 6,
  },
];

export const CRAFTING_TUTORIAL_STEPS: SpotlightStep[] = [
  {
    id: 'craft-elements',
    targetSelector: '[data-tour="craft-elements"]',
    title: 'Combine Elements with AI',
    description:
      'Tap any two items to combine them with AI and discover new creations and higher levels!',
    interaction: 'info',
    spotlightPadding: 4,
  },
  {
    id: 'craft-progress',
    targetSelector: '[data-tour="craft-progress"]',
    title: 'Discovery & Level Tracker',
    description:
      'Every new combination you unlock is saved here along with your highest unlocked level.',
    interaction: 'info',
    spotlightPadding: 6,
  },
  {
    id: 'craft-levels-btn',
    targetSelector: '[data-tour="craft-levels-btn"]',
    title: 'Play 100-Level Challenges',
    description:
      'Tap Levels right here to open the 100-level roadmap and pick Level 1, or tap Got it to keep crafting in Free Play!',
    interaction: 'info',
    allowTargetClick: true,
    spotlightPadding: 6,
  },
];

export const LEVELS_TUTORIAL_STEPS: SpotlightStep[] = [
  {
    id: 'levels-header',
    targetSelector: '[data-tour="levels-header"]',
    title: '100-Level Roadmap',
    description:
      'Each crafting mode has 100 handcrafted challenges. Beat levels in order to unlock the next one and earn up to 3 stars!',
    interaction: 'info',
    spotlightPadding: 6,
  },
  {
    id: 'levels-next-card',
    targetSelector: '[data-tour="levels-next-card"]',
    title: 'Your Level Objective',
    description:
      'This card shows the exact target item you need to craft to beat your current unlocked level.',
    interaction: 'info',
    spotlightPadding: 6,
  },
  {
    id: 'levels-grid',
    targetSelector: '[data-tour="levels-grid"]',
    title: 'Unlocked vs. Locked Levels',
    description:
      'Tap any unlocked numbered tile to play or replay it. Locked levels open automatically once you beat the level before them.',
    interaction: 'info',
    spotlightPadding: 4,
  },
  {
    id: 'levels-play-cta',
    targetSelector: '[data-tour="levels-play-cta"]',
    title: 'Start Your Level Now',
    description:
      'Tap this highlighted Play button to jump straight onto the workbench with your level goal active!',
    interaction: 'action',
    actionHint: 'Tap Play to start the level',
    spotlightPadding: 6,
  },
];

export const ACTIVE_LEVEL_TUTORIAL_STEPS: SpotlightStep[] = [
  {
    id: 'active-level-goal',
    targetSelector: '[data-tour="active-level-goal"]',
    title: 'Craft This Target Item',
    description:
      'You are now in Level Mode! Combine items in the dock until you craft the target word shown here to win the level.',
    interaction: 'info',
    spotlightPadding: 6,
  },
  {
    id: 'active-level-hint',
    targetSelector: '[data-tour="active-level-hint"]',
    title: 'Need a Clue or Free Play?',
    description:
      'Tap Hint anytime if you get stuck on a recipe, or tap Free Play to return to open-ended crafting.',
    interaction: 'info',
    spotlightPadding: 6,
  },
];

function clamp(value: number, min: number, max: number): number {
  if (max < min) return min;
  return Math.min(max, Math.max(min, value));
}

/**
 * Pure geometry solver for the spotlight cutout rectangle and mobile-safe floating tooltip.
 * Guarantees the tooltip card stays at least `edgeMargin` (16px) away from left/right screen edges.
 */
export function computeSpotlightLayout(
  targetRect: RectBox,
  viewport: ViewportSize,
  tooltipHeight = 168,
  spotlightPadding = 8,
  edgeMargin = 16
): ComputedSpotlightLayout {
  const safeVw = Math.max(240, viewport.width);
  const safeVh = Math.max(240, viewport.height);
  const pad = Math.max(0, spotlightPadding);
  const cutoutInset = 4;

  const rawLeft = targetRect.left - pad;
  const rawTop = targetRect.top - pad;
  const rawRight = targetRect.left + targetRect.width + pad;
  const rawBottom = targetRect.top + targetRect.height + pad;

  const clampedLeft = clamp(rawLeft, cutoutInset, safeVw - cutoutInset);
  const clampedTop = clamp(rawTop, cutoutInset, safeVh - cutoutInset);
  const clampedRight = clamp(rawRight, clampedLeft + 24, safeVw - cutoutInset);
  const clampedBottom = clamp(rawBottom, clampedTop + 24, safeVh - cutoutInset);

  const spotlight: RectBox = {
    top: Math.round(clampedTop),
    left: Math.round(clampedLeft),
    width: Math.round(clampedRight - clampedLeft),
    height: Math.round(clampedBottom - clampedTop),
  };

  const tooltipWidth = Math.round(Math.min(340, Math.max(200, safeVw - edgeMargin * 2)));
  const spotlightCenterX = spotlight.left + spotlight.width / 2;
  let tooltipLeft = Math.round(
    clamp(
      spotlightCenterX - tooltipWidth / 2,
      edgeMargin,
      safeVw - edgeMargin - tooltipWidth
    )
  );

  const gap = 14;
  const spaceBelow = safeVh - (spotlight.top + spotlight.height) - edgeMargin;
  const spaceAbove = spotlight.top - edgeMargin;
  const spaceLeft = spotlight.left - edgeMargin;
  const spaceRight = safeVw - (spotlight.left + spotlight.width) - edgeMargin;

  let placement: 'below' | 'above' | 'left' | 'right';
  let tooltipTop: number;

  if (spaceBelow >= tooltipHeight + gap) {
    placement = 'below';
    tooltipTop = spotlight.top + spotlight.height + gap;
  } else if (spaceAbove >= tooltipHeight + gap) {
    placement = 'above';
    tooltipTop = spotlight.top - tooltipHeight - gap;
  } else if (spaceLeft >= tooltipWidth + gap) {
    placement = 'left';
    tooltipLeft = Math.round(
      clamp(spotlight.left - tooltipWidth - gap, edgeMargin, safeVw - edgeMargin - tooltipWidth)
    );
    tooltipTop = clamp(
      spotlight.top + 24,
      edgeMargin,
      safeVh - edgeMargin - tooltipHeight
    );
  } else if (spaceRight >= tooltipWidth + gap) {
    placement = 'right';
    tooltipLeft = Math.round(
      clamp(
        spotlight.left + spotlight.width + gap,
        edgeMargin,
        safeVw - edgeMargin - tooltipWidth
      )
    );
    tooltipTop = clamp(
      spotlight.top + 24,
      edgeMargin,
      safeVh - edgeMargin - tooltipHeight
    );
  } else if (spaceBelow >= spaceAbove) {
    placement = 'below';
    tooltipTop = clamp(
      spotlight.top + spotlight.height + gap,
      edgeMargin,
      safeVh - edgeMargin - tooltipHeight
    );
  } else {
    placement = 'above';
    tooltipTop = clamp(
      spotlight.top - tooltipHeight - gap,
      edgeMargin,
      safeVh - edgeMargin - tooltipHeight
    );
  }

  return {
    spotlight,
    tooltip: {
      top: Math.round(tooltipTop),
      left: tooltipLeft,
      width: tooltipWidth,
      placement,
    },
  };
}
