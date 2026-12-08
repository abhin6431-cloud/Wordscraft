export interface CraftElement {
  id: string;
  name: string;
  emoji: string;
  category: string;
  lore: string;
  isFirstDiscovery: boolean;
  discoveredAt: number;
}

export interface CraftRecipe {
  pairKey: string;
  first: string;
  second: string;
  resultName: string;
  resultEmoji: string;
  lore: string;
  source: 'seed' | 'cache' | 'gemini' | 'fallback';
  createdAt: number;
}

export interface BoardToken {
  instanceId: string;
  elementId: string;
  name: string;
  emoji: string;
  category: string;
  x: number;
  y: number;
  isSynthesizing?: boolean;
  justCreated?: boolean;
  isFirstDiscovery?: boolean;
}

export type StarterPackId = 'culinary' | 'startup' | 'classic';

export interface StarterPackDefinition {
  id: StarterPackId;
  label: string;
  subtitle: string;
  description: string;
  elements: CraftElement[];
}

export interface WorkshopState {
  packId?: StarterPackId;
  elements: CraftElement[];
  recipes: CraftRecipe[];
  boardTokens: BoardToken[];
  hiddenElementIds?: string[];
}

export const WORKSHOP_STORAGE_KEY = 'ai_craft_workshop_v1';
export const DEFAULT_STARTER_PACK_ID: StarterPackId = 'culinary';

export const STARTER_PACKS: Record<StarterPackId, StarterPackDefinition> = {
  culinary: {
    id: 'culinary',
    label: 'Culinary Kitchen',
    subtitle: 'ARTISAN CULINARY WORKSHOP',
    description:
      'Begin with Dough, Tomato, Cheese, and Fire. Combine ingredients on the counter to invent dishes, sauces, and kitchen wonders.',
    elements: [
      {
        id: 'dough',
        name: 'Dough',
        emoji: '🫓',
        category: 'Culinary',
        lore: 'Hand-kneaded flour and water ready for the oven.',
        isFirstDiscovery: false,
        discoveredAt: 1,
      },
      {
        id: 'tomato',
        name: 'Tomato',
        emoji: '🍅',
        category: 'Produce',
        lore: 'Sun-ripened garden fruit bursting with savory brightness.',
        isFirstDiscovery: false,
        discoveredAt: 2,
      },
      {
        id: 'cheese',
        name: 'Cheese',
        emoji: '🧀',
        category: 'Dairy',
        lore: 'Aged wheel of creamy, meltable richness.',
        isFirstDiscovery: false,
        discoveredAt: 3,
      },
      {
        id: 'fire',
        name: 'Fire',
        emoji: '🔥',
        category: 'Heat',
        lore: 'Wood-fired hearth flame that roasts, simmers, and caramelizes.',
        isFirstDiscovery: false,
        discoveredAt: 4,
      },
    ],
  },
  startup: {
    id: 'startup',
    label: 'Startup Simulator',
    subtitle: 'GARAGE VENTURE STUDIO',
    description:
      'Begin with Code, Coffee, Idea, and Money. Mix late-night fuel and ambition to ship products, pitches, and unicorns.',
    elements: [
      {
        id: 'code',
        name: 'Code',
        emoji: '💻',
        category: 'Tech',
        lore: 'Clean lines of logic turning coffee into working software.',
        isFirstDiscovery: false,
        discoveredAt: 1,
      },
      {
        id: 'coffee',
        name: 'Coffee',
        emoji: '☕',
        category: 'Fuel',
        lore: 'Dark-roast espresso keeping midnight sprints alive.',
        isFirstDiscovery: false,
        discoveredAt: 2,
      },
      {
        id: 'idea',
        name: 'Idea',
        emoji: '💡',
        category: 'Spark',
        lore: 'Whiteboard sketch bold enough to reshape an industry.',
        isFirstDiscovery: false,
        discoveredAt: 3,
      },
      {
        id: 'money',
        name: 'Money',
        emoji: '💵',
        category: 'Capital',
        lore: 'Seed runway fueling prototypes, launches, and scale.',
        isFirstDiscovery: false,
        discoveredAt: 4,
      },
    ],
  },
  classic: {
    id: 'classic',
    label: 'Classic Alchemy',
    subtitle: 'ELEMENTAL ALCHEMY WORKSHOP',
    description:
      'Begin with Water, Fire, Earth, and Wind. Combine primal elements on the workbench to synthesize materials, tools, and worlds.',
    elements: [
      {
        id: 'water',
        name: 'Water',
        emoji: '💧',
        category: 'Element',
        lore: 'Fluid origin of rivers, tides, and living cells.',
        isFirstDiscovery: false,
        discoveredAt: 1,
      },
      {
        id: 'fire',
        name: 'Fire',
        emoji: '🔥',
        category: 'Element',
        lore: 'Radiant heat that transforms matter and light.',
        isFirstDiscovery: false,
        discoveredAt: 2,
      },
      {
        id: 'earth',
        name: 'Earth',
        emoji: '🪨',
        category: 'Element',
        lore: 'Solid stone and soil anchoring every foundation.',
        isFirstDiscovery: false,
        discoveredAt: 3,
      },
      {
        id: 'wind',
        name: 'Wind',
        emoji: '🌬️',
        category: 'Element',
        lore: 'Restless currents carrying clouds and sparks.',
        isFirstDiscovery: false,
        discoveredAt: 4,
      },
    ],
  },
};

export const STARTER_ELEMENTS: CraftElement[] = STARTER_PACKS[DEFAULT_STARTER_PACK_ID].elements;

export const STARTER_ELEMENT_IDS = new Set(
  Object.values(STARTER_PACKS).flatMap((pack) => pack.elements.map((el) => el.id))
);

export function isValidStarterPackId(value: unknown): value is StarterPackId {
  return value === 'culinary' || value === 'startup' || value === 'classic';
}

export function normalizeElementId(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function isStarterElement(elementIdOrName: string): boolean {
  if (!elementIdOrName || typeof elementIdOrName !== 'string') return false;
  return STARTER_ELEMENT_IDS.has(normalizeElementId(elementIdOrName));
}

export function normalizePairKey(a: string, b: string): string {
  const cleanA = normalizeElementId(a);
  const cleanB = normalizeElementId(b);
  return cleanA <= cleanB ? `${cleanA}+${cleanB}` : `${cleanB}+${cleanA}`;
}

export function createInitialWorkshopState(
  packId: StarterPackId = DEFAULT_STARTER_PACK_ID
): WorkshopState {
  const pack = STARTER_PACKS[packId] ?? STARTER_PACKS[DEFAULT_STARTER_PACK_ID];
  const firstEl = pack.elements[0];
  const secondEl = pack.elements[1];
  return {
    packId: pack.id,
    elements: pack.elements.map((el) => ({ ...el })),
    recipes: [],
    boardTokens: [
      {
        instanceId: `seed-${firstEl.id}`,
        elementId: firstEl.id,
        name: firstEl.name,
        emoji: firstEl.emoji,
        category: firstEl.category,
        x: 115,
        y: 150,
      },
      {
        instanceId: `seed-${secondEl.id}`,
        elementId: secondEl.id,
        name: secondEl.name,
        emoji: secondEl.emoji,
        category: secondEl.category,
        x: 260,
        y: 150,
      },
    ],
    hiddenElementIds: [],
  };
}

export function isPoisonedLocalRecipe(
  recipe: Partial<CraftRecipe> | null | undefined
): boolean {
  if (!recipe || typeof recipe !== 'object') return true;
  if (recipe.source === 'fallback') return true;
  const resultLower =
    typeof recipe.resultName === 'string' ? recipe.resultName.trim().toLowerCase() : '';
  const isLegitDustPair = recipe.pairKey === 'earth+wind' || recipe.pairKey === 'dirt+wind';
  return resultLower === 'dust' && !isLegitDustPair;
}

export function findCachedRecipe(
  recipes: CraftRecipe[] | null | undefined,
  firstName: string,
  secondName: string
): CraftRecipe | null {
  if (!Array.isArray(recipes) || !firstName?.trim() || !secondName?.trim()) {
    return null;
  }
  const pairKey = normalizePairKey(firstName, secondName);
  return (
    recipes.find((recipe) => recipe?.pairKey === pairKey && !isPoisonedLocalRecipe(recipe)) ?? null
  );
}

export function clampBoardCoordinates(
  x: unknown,
  y: unknown,
  boardWidth: unknown,
  boardHeight: unknown,
  padX = 54,
  padY = 32
): { x: number; y: number } | null {
  if (
    typeof x !== 'number' ||
    typeof y !== 'number' ||
    typeof boardWidth !== 'number' ||
    typeof boardHeight !== 'number' ||
    !Number.isFinite(x) ||
    !Number.isFinite(y) ||
    !Number.isFinite(boardWidth) ||
    !Number.isFinite(boardHeight) ||
    boardWidth <= 0 ||
    boardHeight <= 0
  ) {
    return null;
  }

  const maxW = Math.max(padX, boardWidth - padX);
  const maxH = Math.max(padY, boardHeight - padY);
  return {
    x: Math.min(Math.max(padX, Math.round(x)), maxW),
    y: Math.min(Math.max(padY, Math.round(y)), maxH),
  };
}

export function registerCraftDiscovery(
  elements: CraftElement[],
  recipes: CraftRecipe[],
  firstName: string,
  secondName: string,
  outcome: {
    name: string;
    emoji: string;
    category: string;
    lore: string;
    source: 'seed' | 'cache' | 'gemini' | 'fallback';
    isNewDiscovery?: boolean;
  },
  timestampMs: number = Date.now()
): {
  elements: CraftElement[];
  recipes: CraftRecipe[];
  element: CraftElement;
  isNewElement: boolean;
} {
  const elementId = normalizeElementId(outcome.name);
  const existing = elements.find((item) => item.id === elementId);

  let nextElements = elements;
  let resolvedElement: CraftElement;
  let isNewElement = false;

  if (existing) {
    resolvedElement = existing;
  } else {
    isNewElement = true;
    resolvedElement = {
      id: elementId,
      name: outcome.name.trim(),
      emoji: outcome.emoji.trim() || '✨',
      category: outcome.category.trim() || 'Concept',
      lore: outcome.lore.trim(),
      isFirstDiscovery: Boolean(outcome.isNewDiscovery ?? outcome.source === 'gemini'),
      discoveredAt: timestampMs,
    };
    nextElements = [...elements, resolvedElement];
  }

  const pairKey = normalizePairKey(firstName, secondName);
  const hasRecipe = recipes.some(
    (r) => r.pairKey === pairKey && !isPoisonedLocalRecipe(r)
  );
  const isLegitDustPair = pairKey === 'earth+wind' || pairKey === 'dirt+wind';
  const isBlockedFallback =
    outcome.source === 'fallback' ||
    (outcome.name.trim().toLowerCase() === 'dust' && !isLegitDustPair);
  const nextRecipes =
    isBlockedFallback || hasRecipe
      ? recipes
      : [
          {
            pairKey,
            first: firstName.trim(),
            second: secondName.trim(),
            resultName: resolvedElement.name,
            resultEmoji: resolvedElement.emoji,
            lore: resolvedElement.lore,
            source: outcome.source,
            createdAt: timestampMs,
          },
          ...recipes.filter((r) => r.pairKey !== pairKey),
        ];

  return {
    elements: nextElements,
    recipes: nextRecipes,
    element: resolvedElement,
    isNewElement,
  };
}

export function findOverlappingToken(
  tokens: BoardToken[] | null | undefined,
  draggedInstanceId: string,
  x: number,
  y: number,
  thresholdPx = 76
): BoardToken | null {
  if (!Array.isArray(tokens) || !Number.isFinite(x) || !Number.isFinite(y)) {
    return null;
  }
  let best: BoardToken | null = null;
  let bestDist = thresholdPx;
  for (const token of tokens) {
    if (
      !token ||
      token.instanceId === draggedInstanceId ||
      token.isSynthesizing ||
      !Number.isFinite(token.x) ||
      !Number.isFinite(token.y)
    ) {
      continue;
    }
    const dist = Math.hypot(token.x - x, token.y - y);
    if (dist < bestDist) {
      bestDist = dist;
      best = token;
    }
  }
  return best;
}

export function filterDiscoveredElements(
  elements: CraftElement[],
  query: string,
  filterMode: 'all' | 'firsts' | 'recent',
  hiddenElementIds: string[] = []
): CraftElement[] {
  const hiddenSet = new Set(
    Array.isArray(hiddenElementIds) ? hiddenElementIds.map(normalizeElementId) : []
  );
  const q = query.trim().toLowerCase();
  let list = elements.filter((el) => !hiddenSet.has(el.id));

  if (filterMode === 'firsts') {
    list = list.filter((el) => el.isFirstDiscovery);
  } else if (filterMode === 'recent') {
    list = [...list].sort((a, b) => b.discoveredAt - a.discoveredAt);
  }

  if (!q) {
    return list;
  }

  return list.filter(
    (el) =>
      el.name.toLowerCase().includes(q) ||
      el.category.toLowerCase().includes(q)
  );
}

export function hideElementInWorkshop(
  state: WorkshopState,
  elementIdOrName: string
): WorkshopState {
  const normalizedId = normalizeElementId(elementIdOrName);
  if (!normalizedId || isStarterElement(normalizedId)) {
    return state;
  }
  const existingHidden = Array.isArray(state.hiddenElementIds)
    ? state.hiddenElementIds
    : [];
  const nextHidden = existingHidden.includes(normalizedId)
    ? existingHidden
    : [...existingHidden, normalizedId];

  return {
    ...state,
    hiddenElementIds: nextHidden,
    boardTokens: state.boardTokens.filter(
      (token) =>
        normalizeElementId(token.elementId) !== normalizedId &&
        normalizeElementId(token.name) !== normalizedId
    ),
  };
}

export function restoreHiddenElements(state: WorkshopState): WorkshopState {
  return {
    ...state,
    hiddenElementIds: [],
  };
}

export function getPackWorkshopStorageKey(packId: StarterPackId): string {
  return `${WORKSHOP_STORAGE_KEY}:${packId}`;
}

function parseSavedWorkshopRaw(
  raw: string | null,
  expectedPackId?: StarterPackId
): WorkshopState | null {
  if (!raw) return null;
  const parsed = JSON.parse(raw) as Partial<WorkshopState> | null;
  if (
    !parsed ||
    !Array.isArray(parsed.elements) ||
    parsed.elements.length < STARTER_ELEMENTS.length
  ) {
    return null;
  }

  const hasClassicIds =
    parsed.elements.some((el) => el?.id === 'water') &&
    parsed.elements.some((el) => el?.id === 'wind') &&
    !parsed.elements.some((el) => el?.id === 'dough');
  const resolvedPackId: StarterPackId = isValidStarterPackId(parsed.packId)
    ? parsed.packId
    : hasClassicIds
      ? 'classic'
      : expectedPackId ?? DEFAULT_STARTER_PACK_ID;

  if (expectedPackId && resolvedPackId !== expectedPackId) {
    return null;
  }

  const cleanRecipes = Array.isArray(parsed.recipes)
    ? parsed.recipes.filter((r) => !isPoisonedLocalRecipe(r))
    : [];
  const hasLegitEarthWindDust = cleanRecipes.some(
    (r) =>
      (r.pairKey === 'earth+wind' || r.pairKey === 'dirt+wind') &&
      r.resultName.trim().toLowerCase() === 'dust'
  );
  const cleanElements = hasLegitEarthWindDust
    ? parsed.elements
    : parsed.elements.filter((el) => el?.id !== 'dust');
  const cleanBoardTokens = Array.isArray(parsed.boardTokens)
    ? parsed.boardTokens.filter(
        (tok) =>
          tok &&
          !tok.isSynthesizing &&
          tok.elementId !== 'synthesizing' &&
          (hasLegitEarthWindDust || tok.elementId !== 'dust')
      )
    : [];

  return {
    packId: resolvedPackId,
    elements: cleanElements,
    recipes: cleanRecipes,
    boardTokens: cleanBoardTokens,
    hiddenElementIds: Array.isArray(parsed.hiddenElementIds)
      ? parsed.hiddenElementIds.filter((id): id is string => typeof id === 'string')
      : [],
  };
}

export function loadWorkshopState(storage?: Storage | null): WorkshopState {
  try {
    const target =
      storage !== undefined
        ? storage
        : typeof window !== 'undefined'
          ? window.localStorage
          : null;
    if (!target) {
      return createInitialWorkshopState();
    }
    const parsed = parseSavedWorkshopRaw(target.getItem(WORKSHOP_STORAGE_KEY));
    return parsed ?? createInitialWorkshopState();
  } catch {
    return createInitialWorkshopState();
  }
}

export function loadPackWorkshopState(
  packId: StarterPackId,
  storage?: Storage | null
): WorkshopState {
  try {
    const target =
      storage !== undefined
        ? storage
        : typeof window !== 'undefined'
          ? window.localStorage
          : null;
    if (!target) {
      return createInitialWorkshopState(packId);
    }
    const perPack = parseSavedWorkshopRaw(
      target.getItem(getPackWorkshopStorageKey(packId)),
      packId
    );
    if (perPack) return perPack;

    const active = parseSavedWorkshopRaw(target.getItem(WORKSHOP_STORAGE_KEY), packId);
    if (active) return active;

    return createInitialWorkshopState(packId);
  } catch {
    return createInitialWorkshopState(packId);
  }
}

export function saveWorkshopState(
  state: WorkshopState,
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
    const persistable: WorkshopState = {
      ...state,
      boardTokens: Array.isArray(state.boardTokens)
        ? state.boardTokens.filter((tok) => tok && !tok.isSynthesizing && tok.elementId !== 'synthesizing')
        : [],
    };
    const serialized = JSON.stringify(persistable);
    target.setItem(WORKSHOP_STORAGE_KEY, serialized);
    if (isValidStarterPackId(persistable.packId)) {
      target.setItem(getPackWorkshopStorageKey(persistable.packId), serialized);
    }
    return true;
  } catch {
    return false;
  }
}

export function clearWorkshopStorage(storage?: Storage | null): void {
  try {
    const target =
      storage !== undefined
        ? storage
        : typeof window !== 'undefined'
          ? window.localStorage
          : null;
    if (!target) return;
    target.removeItem(WORKSHOP_STORAGE_KEY);
    for (const packId of Object.keys(STARTER_PACKS) as StarterPackId[]) {
      target.removeItem(getPackWorkshopStorageKey(packId));
    }
  } catch {
    // Ignore storage access restriction
  }
}
