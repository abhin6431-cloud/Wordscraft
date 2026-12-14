import {
  normalizeElementId,
  normalizePairKey,
  STARTER_PACKS,
  type BoardToken,
  type CraftElement,
  type StarterPackId,
} from '../game/craftEngine';
import {
  INFINITE_MASTERY_START_LEVEL,
  isMasteryChallengeLevel,
} from '../game/levelProgress';
import {
  getStaticRecipeEntries,
  lookupStaticRecipe,
  resolveStaticRecipeMeaning,
} from '../game/starterRecipes';
import { containsBlockedContent } from '../game/craftCompliance';

export const RECENT_INFINITE_TARGETS_LIMIT = 15;
export const ACTIVE_INFINITE_SESSION_STORAGE_KEY = 'ai_craft_active_infinite_session_v1';

export interface InfiniteSolutionStep {
  firstId: string;
  firstName: string;
  secondId: string;
  secondName: string;
  resultId: string;
  resultName: string;
  resultEmoji: string;
}

export interface InfiniteLevelState {
  version: 1;
  mode: StarterPackId;
  levelNumber: number;
  targetId: string;
  targetWord: string;
  targetEmoji: string;
  targetMeaning: string;
  starterIngredients: CraftElement[];
  decoyIds: string[];
  solutionSteps: InfiniteSolutionStep[];
  parMoves: number;
  isMasteryChallenge: boolean;
  bonusPoints: number;
  hint: string;
  benchElements: CraftElement[];
  benchTokens: BoardToken[];
  moves: number;
  createdAt: number;
}

export interface ModeRecipeNode {
  id: string;
  name: string;
  emoji: string;
  category: string;
  lore: string;
  minDepth: number;
}

export interface ModeRecipeEdge {
  pairKey: string;
  firstId: string;
  secondId: string;
  resultId: string;
  resultName: string;
  resultEmoji: string;
}

export interface ModeRecipeGraph {
  mode: StarterPackId;
  starterIds: Set<string>;
  nodes: Map<string, ModeRecipeNode>;
  /** Reverse lookup map: resultId -> list of acyclic recipes that produce resultId */
  reverseLookup: Map<string, ModeRecipeEdge[]>;
  /** Forward lookup map: pairKey -> resultId for mode-scoped recipes */
  forwardLookup: Map<string, string>;
  maxDepth: number;
}

export interface TierDifficultySpec {
  minSteps: number;
  maxSteps: number;
  minStarters: number;
  maxStarters: number;
  baseDecoys: number;
  extraMasteryDecoys: number;
  totalDecoys: number;
  isMasteryChallenge: boolean;
  bonusPoints: number;
}

export interface ActiveInfiniteSession {
  mode: StarterPackId;
  levelNumber: number;
}

const graphCache = new Map<StarterPackId, ModeRecipeGraph>();

/**
 * Deterministic 32-bit seeded PRNG (Mulberry32) so level generation is reproducible and varied.
 */
function createSeededRng(seedInput: string): () => number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seedInput.length; i++) {
    h ^= seedInput.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let state = h >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function deterministicShuffle<T>(items: readonly T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

export function getTierDifficultySpec(levelNumber: number): TierDifficultySpec {
  const safeLevel = Math.max(INFINITE_MASTERY_START_LEVEL, Math.floor(levelNumber));
  const isMasteryChallenge = isMasteryChallengeLevel(safeLevel);
  const extraMasteryDecoys = isMasteryChallenge ? 1 : 0;
  const bonusPoints = isMasteryChallenge ? 250 : 100;

  if (safeLevel <= 120) {
    return {
      minSteps: 3,
      maxSteps: 4,
      minStarters: 4,
      maxStarters: 5,
      baseDecoys: 0,
      extraMasteryDecoys,
      totalDecoys: extraMasteryDecoys,
      isMasteryChallenge,
      bonusPoints,
    };
  }

  if (safeLevel <= 150) {
    return {
      minSteps: 4,
      maxSteps: 5,
      minStarters: 5,
      maxStarters: 6,
      baseDecoys: 1,
      extraMasteryDecoys,
      totalDecoys: 1 + extraMasteryDecoys,
      isMasteryChallenge,
      bonusPoints,
    };
  }

  return {
    minSteps: 5,
    maxSteps: 6,
    minStarters: 6,
    maxStarters: 7,
    baseDecoys: 2,
    extraMasteryDecoys,
    totalDecoys: 2 + extraMasteryDecoys,
    isMasteryChallenge,
    bonusPoints,
  };
}

/**
 * Builds and caches a mode-scoped DAG and reverse lookup graph (result -> [ingredientA, ingredientB])
 * from the static recipe dictionary reachable from STARTER_PACKS[mode].elements.
 */
export function buildModeRecipeGraph(mode: StarterPackId): ModeRecipeGraph {
  const cached = graphCache.get(mode);
  if (cached) return cached;

  const pack = STARTER_PACKS[mode];
  const starterIds = new Set<string>();
  const nodes = new Map<string, ModeRecipeNode>();

  for (const el of pack.elements) {
    const id = normalizeElementId(el.id);
    starterIds.add(id);
    nodes.set(id, {
      id,
      name: el.name,
      emoji: el.emoji,
      category: el.category,
      lore: el.lore,
      minDepth: 0,
    });
  }

  const allStatic = getStaticRecipeEntries(mode);
  const forwardLookup = new Map<string, string>();

  // Fixed-point forward closure from mode starters to compute exact topological minDepth per element
  let changed = true;
  let guard = 0;
  while (changed && guard < 40) {
    changed = false;
    guard += 1;

    for (const rec of allStatic) {
      const aNode = nodes.get(rec.firstId);
      const bNode = nodes.get(rec.secondId);
      if (!aNode || !bNode) continue;

      const resultId = normalizeElementId(rec.entry.name);
      if (!resultId) continue;

      forwardLookup.set(rec.pairKey, resultId);

      const candidateDepth = Math.max(aNode.minDepth, bNode.minDepth) + 1;
      const existing = nodes.get(resultId);
      if (!existing) {
        nodes.set(resultId, {
          id: resultId,
          name: rec.entry.name,
          emoji: rec.entry.emoji,
          category: rec.entry.category,
          lore: resolveStaticRecipeMeaning(rec.entry, aNode.name, bNode.name),
          minDepth: candidateDepth,
        });
        changed = true;
      } else if (candidateDepth < existing.minDepth) {
        existing.minDepth = candidateDepth;
        changed = true;
      }
    }
  }

  // Build strict acyclic reverse lookup map: resultId -> edges where both inputs have lower minDepth
  const reverseLookup = new Map<string, ModeRecipeEdge[]>();
  let maxDepth = 0;

  for (const node of nodes.values()) {
    if (node.minDepth > maxDepth) {
      maxDepth = node.minDepth;
    }
  }

  for (const rec of allStatic) {
    const aNode = nodes.get(rec.firstId);
    const bNode = nodes.get(rec.secondId);
    if (!aNode || !bNode) continue;

    const resultId = normalizeElementId(rec.entry.name);
    const resNode = nodes.get(resultId);
    if (!resNode) continue;
    if (resultId === rec.firstId || resultId === rec.secondId) continue;
    if (aNode.minDepth >= resNode.minDepth || bNode.minDepth >= resNode.minDepth) continue;

    const edge: ModeRecipeEdge = {
      pairKey: rec.pairKey,
      firstId: rec.firstId,
      secondId: rec.secondId,
      resultId,
      resultName: resNode.name,
      resultEmoji: resNode.emoji,
    };

    const list = reverseLookup.get(resultId);
    if (list) {
      if (!list.some((existing) => existing.pairKey === edge.pairKey)) {
        list.push(edge);
      }
    } else {
      reverseLookup.set(resultId, [edge]);
    }
  }

  const graph: ModeRecipeGraph = {
    mode,
    starterIds,
    nodes,
    reverseLookup,
    forwardLookup,
    maxDepth,
  };
  graphCache.set(mode, graph);
  return graph;
}

interface BuiltChain {
  targetId: string;
  coreStarterIds: string[];
  expandedOutputs: Set<string>;
  steps: InfiniteSolutionStep[];
}

/**
 * Backward-chains from targetId down through the acyclic reverse recipe graph
 * until reaching the desired step & starter ingredient budget (or deepest available chain).
 */
function buildBackwardChain(
  graph: ModeRecipeGraph,
  targetId: string,
  spec: TierDifficultySpec,
  rng: () => number
): BuiltChain | null {
  const targetEdges = graph.reverseLookup.get(targetId);
  if (!targetEdges || targetEdges.length === 0) return null;

  // Choose an initial edge for the target, preferring two distinct ingredients with deeper subtrees
  const rankedTargetEdges = [...targetEdges].sort((e1, e2) => {
    const scoreEdge = (e: ModeRecipeEdge) => {
      const a = graph.nodes.get(e.firstId);
      const b = graph.nodes.get(e.secondId);
      const distinctBonus = e.firstId !== e.secondId ? 3 : 0;
      const depthSum = (a?.minDepth ?? 0) + (b?.minDepth ?? 0);
      return distinctBonus + depthSum;
    };
    const diff = scoreEdge(e2) - scoreEdge(e1);
    return diff !== 0 ? diff : rng() - 0.5;
  });

  const rootEdge = rankedTargetEdges[0];
  const expandedOutputs = new Set<string>([targetId]);
  const chosenEdges: ModeRecipeEdge[] = [rootEdge];

  const computeCoreStarters = (): string[] => {
    const referenced = new Set<string>();
    for (const edge of chosenEdges) {
      referenced.add(edge.firstId);
      referenced.add(edge.secondId);
    }
    const starters: string[] = [];
    for (const id of referenced) {
      if (!expandedOutputs.has(id)) {
        starters.push(id);
      }
    }
    return starters;
  };

  // Expand leaves backward step-by-step up to spec.maxSteps
  while (chosenEdges.length < spec.maxSteps) {
    const currentStarters = computeCoreStarters();
    const currentStarterSet = new Set(currentStarters);

    interface CandidateExpansion {
      leafId: string;
      edge: ModeRecipeEdge;
      resultingStarterCount: number;
      score: number;
    }

    const candidates: CandidateExpansion[] = [];

    for (const leafId of currentStarters) {
      const incoming = graph.reverseLookup.get(leafId);
      if (!incoming || incoming.length === 0) continue;

      const leafNode = graph.nodes.get(leafId);
      const leafDepth = leafNode?.minDepth ?? 1;

      for (const edge of incoming) {
        // Never reference an already-expanded output (keeps execution strictly forward-solvable)
        if (expandedOutputs.has(edge.firstId) || expandedOutputs.has(edge.secondId)) {
          continue;
        }
        // Never allow targetId back into inputs
        if (edge.firstId === targetId || edge.secondId === targetId) {
          continue;
        }

        const nextStarterSet = new Set(currentStarterSet);
        nextStarterSet.delete(leafId);
        nextStarterSet.add(edge.firstId);
        nextStarterSet.add(edge.secondId);
        const nextCount = nextStarterSet.size;
        const delta = nextCount - currentStarterSet.size;

        let score = 0;
        // Prefer keeping distinct ingredients and reaching target starter window [minStarters, maxStarters]
        if (currentStarterSet.size < spec.minStarters) {
          score += delta > 0 ? 40 : delta === 0 ? 15 : -10;
        } else if (nextCount <= spec.maxStarters) {
          score += delta >= 0 ? 25 : 10;
        } else {
          // Over maxStarters: prefer reusing an existing starter so board stays clean
          score += delta <= 0 ? 30 : -15;
        }

        if (edge.firstId !== edge.secondId) score += 12;
        score += Math.min(leafDepth, 6) * 4;

        // Slight bonus if inputs are also expandable when we still need more steps
        const remainingStepsNeeded = spec.minSteps - (chosenEdges.length + 1);
        if (remainingStepsNeeded > 0) {
          const aExp = (graph.reverseLookup.get(edge.firstId)?.length ?? 0) > 0 ? 1 : 0;
          const bExp = (graph.reverseLookup.get(edge.secondId)?.length ?? 0) > 0 ? 1 : 0;
          score += (aExp + bExp) * 10;
        }

        score += rng() * 3;
        candidates.push({ leafId, edge, resultingStarterCount: nextCount, score });
      }
    }

    if (candidates.length === 0) break;

    candidates.sort((a, b) => b.score - a.score);
    const picked = candidates[0];

    // If we already hit minSteps AND minStarters, stop if expanding would push past maxStarters
    if (
      chosenEdges.length >= spec.minSteps &&
      currentStarters.length >= spec.minStarters &&
      picked.resultingStarterCount > spec.maxStarters
    ) {
      break;
    }

    expandedOutputs.add(picked.leafId);
    chosenEdges.push(picked.edge);
  }

  const coreStarterIds = computeCoreStarters();
  if (coreStarterIds.includes(targetId)) {
    return null;
  }

  // Sort edges into strict topological forward order (ascending minDepth of result)
  const sortedEdges = [...chosenEdges].sort((e1, e2) => {
    const d1 = graph.nodes.get(e1.resultId)?.minDepth ?? 0;
    const d2 = graph.nodes.get(e2.resultId)?.minDepth ?? 0;
    return d1 - d2;
  });

  // Verify forward simulation: every step's inputs must be available from coreStarterIds + prior steps
  const available = new Set<string>(coreStarterIds);
  const steps: InfiniteSolutionStep[] = [];

  for (const edge of sortedEdges) {
    if (!available.has(edge.firstId) || !available.has(edge.secondId)) {
      return null;
    }
    const firstNode = graph.nodes.get(edge.firstId);
    const secondNode = graph.nodes.get(edge.secondId);
    const resNode = graph.nodes.get(edge.resultId);
    if (!firstNode || !secondNode || !resNode) return null;

    // Verify offline static lookup resolves to the exact same result
    const liveHit = lookupStaticRecipe(firstNode.name, secondNode.name, graph.mode);
    if (!liveHit || normalizeElementId(liveHit.name) !== edge.resultId) {
      return null;
    }

    available.add(edge.resultId);
    steps.push({
      firstId: firstNode.id,
      firstName: firstNode.name,
      secondId: secondNode.id,
      secondName: secondNode.name,
      resultId: resNode.id,
      resultName: resNode.name,
      resultEmoji: resNode.emoji,
    });
  }

  if (!available.has(targetId) || steps.length === 0) {
    return null;
  }

  return {
    targetId,
    coreStarterIds,
    expandedOutputs,
    steps,
  };
}

/**
 * Checks whether any direct 1-step merge among `ingredientIds` produces `targetId`.
 */
function hasDirectShortcutToTarget(
  mode: StarterPackId,
  ingredientIds: readonly string[],
  targetId: string
): boolean {
  for (let i = 0; i < ingredientIds.length; i++) {
    for (let j = i; j < ingredientIds.length; j++) {
      const hit = lookupStaticRecipe(ingredientIds[i], ingredientIds[j], mode);
      if (hit && normalizeElementId(hit.name) === targetId) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Picks same-mode decoy ingredients that:
 * - are not in coreStarterIds
 * - are not the targetId
 * - are not any intermediate output of the solution chain (prevents step-skipping shortcuts)
 * - do not create a 1-step merge directly to targetId with any existing starter/decoy
 */
function pickSafeDecoys(
  graph: ModeRecipeGraph,
  chain: BuiltChain,
  decoyCount: number,
  rng: () => number
): string[] {
  if (decoyCount <= 0) return [];

  const forbidden = new Set<string>([
    chain.targetId,
    ...chain.coreStarterIds,
    ...chain.expandedOutputs,
  ]);

  const pool: ModeRecipeNode[] = [];
  for (const node of graph.nodes.values()) {
    if (forbidden.has(node.id)) continue;
    if (containsBlockedContent(node.name)) continue;
    pool.push(node);
  }

  // Prefer lower-to-mid depth plausible mode items as decoys
  const shuffled = deterministicShuffle(pool, rng).sort((a, b) => {
    const aPenalty = Math.abs(a.minDepth - 1.5);
    const bPenalty = Math.abs(b.minDepth - 1.5);
    return aPenalty - bPenalty;
  });

  const selected: string[] = [];
  const combined = [...chain.coreStarterIds];

  for (const candidate of shuffled) {
    if (selected.length >= decoyCount) break;

    let createsShortcut = false;
    for (const existingId of combined) {
      const hit = lookupStaticRecipe(candidate.name, existingId, graph.mode);
      if (hit) {
        const hitId = normalizeElementId(hit.name);
        if (hitId === chain.targetId || chain.expandedOutputs.has(hitId)) {
          createsShortcut = true;
          break;
        }
      }
    }
    if (!createsShortcut) {
      const selfHit = lookupStaticRecipe(candidate.name, candidate.name, graph.mode);
      if (selfHit) {
        const selfHitId = normalizeElementId(selfHit.name);
        if (selfHitId === chain.targetId || chain.expandedOutputs.has(selfHitId)) {
          createsShortcut = true;
        }
      }
    }

    if (!createsShortcut) {
      selected.push(candidate.id);
      combined.push(candidate.id);
    }
  }

  return selected;
}

function nodeToCraftElement(node: ModeRecipeNode, orderIndex: number): CraftElement {
  return {
    id: node.id,
    name: node.name,
    emoji: node.emoji,
    category: node.category,
    lore: node.lore,
    isFirstDiscovery: false,
    discoveredAt: orderIndex + 1,
  };
}

export function createInitialInfiniteBenchTokens(
  starterIngredients: readonly CraftElement[]
): BoardToken[] {
  const first = starterIngredients[0];
  const second = starterIngredients[1];
  const tokens: BoardToken[] = [];
  if (first) {
    tokens.push({
      instanceId: `inf-seed-0-${first.id}`,
      elementId: first.id,
      name: first.name,
      emoji: first.emoji,
      category: first.category,
      x: 130,
      y: 160,
    });
  }
  if (second) {
    tokens.push({
      instanceId: `inf-seed-1-${second.id}`,
      elementId: second.id,
      name: second.name,
      emoji: second.emoji,
      category: second.category,
      x: 285,
      y: 160,
    });
  }
  return tokens;
}

export interface GenerateInfiniteLevelOptions {
  recentTargetIds?: readonly string[];
  now?: number;
}

/**
 * Procedurally generates a guaranteed-solvable offline Infinite Mastery puzzle (Level 101+)
 * via backward-chaining over the mode's static recipe graph.
 */
export function generateInfiniteLevel(
  mode: StarterPackId,
  levelNumber: number,
  globalDiscoveredIds: Iterable<string> = [],
  options?: GenerateInfiniteLevelOptions
): InfiniteLevelState {
  const safeLevel = Math.max(INFINITE_MASTERY_START_LEVEL, Math.floor(levelNumber));
  const spec = getTierDifficultySpec(safeLevel);
  const graph = buildModeRecipeGraph(mode);
  const rng = createSeededRng(`${mode}:infinite:${safeLevel}`);

  const discoveredSet = new Set<string>();
  for (const rawId of globalDiscoveredIds) {
    const clean = normalizeElementId(rawId);
    if (clean) discoveredSet.add(clean);
  }

  const recentList = (options?.recentTargetIds ?? [])
    .map(normalizeElementId)
    .filter(Boolean)
    .slice(-RECENT_INFINITE_TARGETS_LIMIT);
  const recentSet = new Set<string>(recentList);

  // Build candidate backward chains for every non-starter, family-safe reachable node in this mode
  const allCandidates: Array<{ node: ModeRecipeNode; chain: BuiltChain }> = [];
  for (const node of graph.nodes.values()) {
    if (graph.starterIds.has(node.id)) continue;
    if (node.minDepth < 2) continue;
    if (containsBlockedContent(node.name)) continue;

    const chainRng = createSeededRng(`${mode}:chain:${safeLevel}:${node.id}`);
    const chain = buildBackwardChain(graph, node.id, spec, chainRng);
    if (!chain || chain.steps.length < 2) continue;
    if (hasDirectShortcutToTarget(mode, chain.coreStarterIds, node.id)) continue;

    allCandidates.push({ node, chain });
  }

  // Fallback: if somehow no depth >= 2 candidate passed, include depth >= 1
  if (allCandidates.length === 0) {
    for (const node of graph.nodes.values()) {
      if (graph.starterIds.has(node.id)) continue;
      if (containsBlockedContent(node.name)) continue;
      const chainRng = createSeededRng(`${mode}:fallback:${safeLevel}:${node.id}`);
      const chain = buildBackwardChain(graph, node.id, spec, chainRng);
      if (chain) {
        allCandidates.push({ node, chain });
      }
    }
  }

  if (allCandidates.length === 0) {
    throw new Error(`No solvable recipes found for Infinite Mastery in mode "${mode}".`);
  }

  const maxAchievableSteps = allCandidates.reduce(
    (best, c) => Math.max(best, c.chain.steps.length),
    0
  );
  const maxAchievableDepth = allCandidates.reduce(
    (best, c) => Math.max(best, c.node.minDepth),
    0
  );

  // Helper to filter by step/depth quality while guaranteeing deterministic fallback to deepest available
  const selectBestBucket = (
    pool: Array<{ node: ModeRecipeNode; chain: BuiltChain }>,
    preferHighestTier: boolean
  ): Array<{ node: ModeRecipeNode; chain: BuiltChain }> => {
    if (pool.length === 0) return [];

    if (preferHighestTier) {
      const highTierMinDepth = Math.max(2, maxAchievableDepth - 2);
      const highTierMinSteps = Math.min(spec.minSteps, maxAchievableSteps);
      const topTier = pool.filter(
        (c) => c.node.minDepth >= highTierMinDepth && c.chain.steps.length >= highTierMinSteps
      );
      if (topTier.length > 0) return topTier;

      const byDepth = pool.filter((c) => c.node.minDepth >= highTierMinDepth);
      if (byDepth.length > 0) return byDepth;
    }

    // Exact step & starter match
    const exactMatch = pool.filter(
      (c) =>
        c.chain.steps.length >= spec.minSteps &&
        c.chain.steps.length <= spec.maxSteps &&
        c.chain.coreStarterIds.length >= Math.min(spec.minStarters, c.chain.steps.length + 1)
    );
    if (exactMatch.length > 0) return exactMatch;

    // Step count match
    const stepMatch = pool.filter((c) => c.chain.steps.length >= spec.minSteps);
    if (stepMatch.length > 0) return stepMatch;

    // Deterministic fallback: deepest available chain in this pool
    const poolBestSteps = pool.reduce((best, c) => Math.max(best, c.chain.steps.length), 0);
    return pool.filter((c) => c.chain.steps.length === poolBestSteps);
  };

  // Smart Target Selection:
  // 1) First prioritize multi-step targets NOT yet discovered in the player's global history
  // 2) If all targets are discovered (or none undiscovered in highest tier for mastery), fall back
  //    to high-tier targets excluding the last 15 played infinite targets.
  const undiscovered = allCandidates.filter((c) => !discoveredSet.has(c.node.id));
  const undiscoveredFresh = undiscovered.filter((c) => !recentSet.has(c.node.id));

  let chosenPool: Array<{ node: ModeRecipeNode; chain: BuiltChain }> = [];

  if (spec.isMasteryChallenge) {
    // Mastery Challenge: highest-tier targets first, undiscovered preferred, excluding last 15 played
    const highTierMinDepth = Math.max(2, maxAchievableDepth - 2);
    const highTierUndiscoveredFresh = undiscoveredFresh.filter(
      (c) => c.node.minDepth >= highTierMinDepth
    );
    const highTierUndiscovered = undiscovered.filter(
      (c) => c.node.minDepth >= highTierMinDepth
    );
    const highTierNonRecent = allCandidates.filter(
      (c) => c.node.minDepth >= highTierMinDepth && !recentSet.has(c.node.id)
    );
    const allNonRecent = allCandidates.filter((c) => !recentSet.has(c.node.id));

    if (highTierUndiscoveredFresh.length > 0) {
      chosenPool = selectBestBucket(highTierUndiscoveredFresh, true);
    } else if (highTierUndiscovered.length > 0) {
      chosenPool = selectBestBucket(highTierUndiscovered, true);
    } else if (highTierNonRecent.length > 0) {
      chosenPool = selectBestBucket(highTierNonRecent, true);
    } else if (allNonRecent.length > 0) {
      chosenPool = selectBestBucket(allNonRecent, true);
    } else {
      chosenPool = selectBestBucket(allCandidates, true);
    }
  } else {
    // Standard Infinite Mastery: undiscovered multi-step targets first; if all discovered, high-tier excluding last 15
    if (undiscoveredFresh.length > 0) {
      chosenPool = selectBestBucket(undiscoveredFresh, false);
    } else if (undiscovered.length > 0) {
      chosenPool = selectBestBucket(undiscovered, false);
    } else {
      const nonRecent = allCandidates.filter((c) => !recentSet.has(c.node.id));
      if (nonRecent.length > 0) {
        chosenPool = selectBestBucket(nonRecent, true);
      } else {
        // Every single target is in recentList -> pick the least recently played high-tier target
        const highTier = selectBestBucket(allCandidates, true);
        highTier.sort((a, b) => recentList.indexOf(a.node.id) - recentList.indexOf(b.node.id));
        chosenPool = [highTier[0]];
      }
    }
  }

  // Deterministic pick from chosenPool
  const sortedPool = [...chosenPool].sort((a, b) => {
    const stepDiff = b.chain.steps.length - a.chain.steps.length;
    if (stepDiff !== 0) return stepDiff;
    return a.node.id.localeCompare(b.node.id);
  });
  const pickedIndex = Math.floor(rng() * sortedPool.length);
  const picked = sortedPool[pickedIndex] ?? sortedPool[0];

  const decoyIds = pickSafeDecoys(graph, picked.chain, spec.totalDecoys, rng);

  // Assemble starter ingredients (core starters + decoys) in a deterministic shuffled order
  const allStarterIds = deterministicShuffle(
    [...picked.chain.coreStarterIds, ...decoyIds],
    rng
  );
  const starterIngredients: CraftElement[] = allStarterIds
    .map((id, idx) => {
      const node = graph.nodes.get(id);
      return node ? nodeToCraftElement(node, idx) : null;
    })
    .filter((el): el is CraftElement => el !== null);

  const firstStep = picked.chain.steps[0];
  const lastStep = picked.chain.steps[picked.chain.steps.length - 1];
  const hint =
    picked.chain.steps.length === 1
      ? `Combine ${firstStep.firstName} + ${firstStep.secondName} to craft ${picked.node.name}.`
      : `Start by combining ${firstStep.firstName} + ${firstStep.secondName} to make ${firstStep.resultName}, then build up toward ${lastStep.resultName}.`;

  const createdAt = options?.now ?? Date.now();
  const benchElements = starterIngredients.map((el) => ({ ...el }));
  const benchTokens = createInitialInfiniteBenchTokens(benchElements);

  return {
    version: 1,
    mode,
    levelNumber: safeLevel,
    targetId: picked.node.id,
    targetWord: picked.node.name,
    targetEmoji: picked.node.emoji,
    targetMeaning: picked.node.lore,
    starterIngredients,
    decoyIds,
    solutionSteps: picked.chain.steps,
    parMoves: picked.chain.steps.length,
    isMasteryChallenge: spec.isMasteryChallenge,
    bonusPoints: spec.bonusPoints,
    hint,
    benchElements,
    benchTokens,
    moves: 0,
    createdAt,
  };
}

/**
 * Verifies mathematically via forward simulation over the offline static recipe dictionary
 * that a generated InfiniteLevelState is solvable from its starterIngredients without shortcuts.
 */
export function verifyInfiniteLevelSolvable(level: InfiniteLevelState): boolean {
  const starterIds = new Set(level.starterIngredients.map((el) => normalizeElementId(el.id)));
  if (starterIds.has(normalizeElementId(level.targetId))) {
    return false;
  }
  if (
    hasDirectShortcutToTarget(
      level.mode,
      Array.from(starterIds),
      normalizeElementId(level.targetId)
    )
  ) {
    return false;
  }

  const available = new Set<string>(starterIds);
  for (const step of level.solutionSteps) {
    const aId = normalizeElementId(step.firstId);
    const bId = normalizeElementId(step.secondId);
    if (!available.has(aId) || !available.has(bId)) {
      return false;
    }
    const hit = lookupStaticRecipe(step.firstName, step.secondName, level.mode);
    if (!hit || normalizeElementId(hit.name) !== normalizeElementId(step.resultId)) {
      return false;
    }
    available.add(normalizeElementId(step.resultId));
  }

  return available.has(normalizeElementId(level.targetId));
}

/**
 * Resets an Infinite Mastery level's isolated bench back to ONLY its starterIngredients
 * without regenerating a different puzzle.
 */
export function resetInfiniteLevelBench(level: InfiniteLevelState): InfiniteLevelState {
  const benchElements = level.starterIngredients.map((el) => ({ ...el }));
  return {
    ...level,
    benchElements,
    benchTokens: createInitialInfiniteBenchTokens(benchElements),
    moves: 0,
  };
}

/**
 * Offline merge resolver specifically for Infinite Mastery levels.
 * Uses ONLY the mode's static recipe dictionary (zero API calls, zero network requests).
 */
export function resolveInfiniteLevelMerge(
  mode: StarterPackId,
  firstName: string,
  secondName: string
): {
  id: string;
  name: string;
  emoji: string;
  category: string;
  meaning: string;
  pairKey: string;
} | null {
  const hit = lookupStaticRecipe(firstName, secondName, mode);
  if (!hit) return null;
  const meaning = resolveStaticRecipeMeaning(hit, firstName, secondName);
  return {
    id: normalizeElementId(hit.name),
    name: hit.name,
    emoji: hit.emoji,
    category: hit.category,
    meaning,
    pairKey: normalizePairKey(firstName, secondName),
  };
}

// === localStorage Persistence ===

function resolveStorage(storage?: Storage | null): Storage | null {
  if (storage !== undefined) return storage;
  if (typeof window !== 'undefined') {
    try {
      return window.localStorage;
    } catch {
      return null;
    }
  }
  return null;
}

export function getInfiniteLevelStorageKey(mode: StarterPackId, levelNumber: number): string {
  return `${mode}_infinite_level_${Math.floor(levelNumber)}`;
}

export function getRecentInfiniteTargetsStorageKey(mode: StarterPackId): string {
  return `${mode}_infinite_recent_targets_v1`;
}

export function loadRecentInfiniteTargets(
  mode: StarterPackId,
  storage?: Storage | null
): string[] {
  const target = resolveStorage(storage);
  if (!target) return [];
  try {
    const raw = target.getItem(getRecentInfiniteTargetsStorageKey(mode));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
      .map(normalizeElementId)
      .slice(-RECENT_INFINITE_TARGETS_LIMIT);
  } catch {
    return [];
  }
}

export function recordRecentInfiniteTarget(
  mode: StarterPackId,
  targetId: string,
  storage?: Storage | null
): string[] {
  const cleanId = normalizeElementId(targetId);
  const existing = loadRecentInfiniteTargets(mode, storage);
  if (!cleanId) return existing;
  const next = [...existing.filter((id) => id !== cleanId), cleanId].slice(
    -RECENT_INFINITE_TARGETS_LIMIT
  );
  const target = resolveStorage(storage);
  if (target) {
    try {
      target.setItem(getRecentInfiniteTargetsStorageKey(mode), JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }
  return next;
}

function isValidCraftElement(raw: unknown): raw is CraftElement {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  const el = raw as Record<string, unknown>;
  return (
    typeof el.id === 'string' &&
    el.id.trim().length > 0 &&
    typeof el.name === 'string' &&
    el.name.trim().length > 0 &&
    typeof el.emoji === 'string'
  );
}

function isValidBoardToken(raw: unknown): raw is BoardToken {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  const tok = raw as Record<string, unknown>;
  return (
    typeof tok.instanceId === 'string' &&
    typeof tok.elementId === 'string' &&
    typeof tok.name === 'string' &&
    typeof tok.x === 'number' &&
    Number.isFinite(tok.x) &&
    typeof tok.y === 'number' &&
    Number.isFinite(tok.y) &&
    !tok.isSynthesizing
  );
}

export function saveInfiniteLevelState(
  state: InfiniteLevelState,
  storage?: Storage | null
): boolean {
  const target = resolveStorage(storage);
  if (!target) return false;
  try {
    const persistable: InfiniteLevelState = {
      ...state,
      benchTokens: state.benchTokens.filter((t) => t && !t.isSynthesizing),
    };
    target.setItem(
      getInfiniteLevelStorageKey(state.mode, state.levelNumber),
      JSON.stringify(persistable)
    );
    return true;
  } catch {
    return false;
  }
}

export function loadInfiniteLevelState(
  mode: StarterPackId,
  levelNumber: number,
  storage?: Storage | null
): InfiniteLevelState | null {
  const target = resolveStorage(storage);
  if (!target) return null;
  try {
    const raw = target.getItem(getInfiniteLevelStorageKey(mode, levelNumber));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<InfiniteLevelState> | null;
    if (
      !parsed ||
      parsed.version !== 1 ||
      parsed.mode !== mode ||
      parsed.levelNumber !== Math.floor(levelNumber) ||
      typeof parsed.targetWord !== 'string' ||
      !parsed.targetWord.trim() ||
      !Array.isArray(parsed.starterIngredients) ||
      parsed.starterIngredients.length === 0 ||
      !parsed.starterIngredients.every(isValidCraftElement) ||
      !Array.isArray(parsed.solutionSteps) ||
      parsed.solutionSteps.length === 0
    ) {
      return null;
    }

    const benchElements =
      Array.isArray(parsed.benchElements) && parsed.benchElements.every(isValidCraftElement)
        ? parsed.benchElements
        : parsed.starterIngredients.map((el) => ({ ...el }));

    const benchTokens =
      Array.isArray(parsed.benchTokens)
        ? parsed.benchTokens.filter(isValidBoardToken)
        : createInitialInfiniteBenchTokens(benchElements);

    return {
      version: 1,
      mode,
      levelNumber: parsed.levelNumber,
      targetId: parsed.targetId || normalizeElementId(parsed.targetWord),
      targetWord: parsed.targetWord,
      targetEmoji: parsed.targetEmoji || '✨',
      targetMeaning: parsed.targetMeaning || '',
      starterIngredients: parsed.starterIngredients,
      decoyIds: Array.isArray(parsed.decoyIds)
        ? parsed.decoyIds.filter((d): d is string => typeof d === 'string')
        : [],
      solutionSteps: parsed.solutionSteps,
      parMoves:
        typeof parsed.parMoves === 'number' && parsed.parMoves >= 1
          ? Math.floor(parsed.parMoves)
          : parsed.solutionSteps.length,
      isMasteryChallenge: Boolean(parsed.isMasteryChallenge),
      bonusPoints:
        typeof parsed.bonusPoints === 'number' && parsed.bonusPoints >= 0
          ? Math.floor(parsed.bonusPoints)
          : isMasteryChallengeLevel(parsed.levelNumber)
            ? 250
            : 100,
      hint:
        typeof parsed.hint === 'string' && parsed.hint.trim()
          ? parsed.hint
          : `Combine the starter ingredients on the bench to craft ${parsed.targetWord}.`,
      benchElements,
      benchTokens,
      moves:
        typeof parsed.moves === 'number' && Number.isFinite(parsed.moves) && parsed.moves >= 0
          ? Math.floor(parsed.moves)
          : 0,
      createdAt:
        typeof parsed.createdAt === 'number' && Number.isFinite(parsed.createdAt)
          ? parsed.createdAt
          : Date.now(),
    };
  } catch {
    return null;
  }
}

export function loadOrGenerateInfiniteLevel(
  mode: StarterPackId,
  levelNumber: number,
  globalDiscoveredIds: Iterable<string> = [],
  storage?: Storage | null
): InfiniteLevelState {
  const existing = loadInfiniteLevelState(mode, levelNumber, storage);
  if (existing) {
    return existing;
  }

  const recentTargetIds = loadRecentInfiniteTargets(mode, storage);
  const generated = generateInfiniteLevel(mode, levelNumber, globalDiscoveredIds, {
    recentTargetIds,
  });
  saveInfiniteLevelState(generated, storage);
  recordRecentInfiniteTarget(mode, generated.targetId, storage);
  return generated;
}

export function saveActiveInfiniteSession(
  session: ActiveInfiniteSession,
  storage?: Storage | null
): void {
  const target = resolveStorage(storage);
  if (!target) return;
  try {
    target.setItem(ACTIVE_INFINITE_SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage errors
  }
}

export function loadActiveInfiniteSession(
  storage?: Storage | null
): ActiveInfiniteSession | null {
  const target = resolveStorage(storage);
  if (!target) return null;
  try {
    const raw = target.getItem(ACTIVE_INFINITE_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ActiveInfiniteSession> | null;
    if (
      !parsed ||
      (parsed.mode !== 'culinary' && parsed.mode !== 'startup' && parsed.mode !== 'classic') ||
      typeof parsed.levelNumber !== 'number' ||
      !Number.isInteger(parsed.levelNumber) ||
      parsed.levelNumber < INFINITE_MASTERY_START_LEVEL
    ) {
      return null;
    }
    return { mode: parsed.mode, levelNumber: parsed.levelNumber };
  } catch {
    return null;
  }
}

export function clearActiveInfiniteSession(storage?: Storage | null): void {
  const target = resolveStorage(storage);
  if (!target) return;
  try {
    target.removeItem(ACTIVE_INFINITE_SESSION_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

/**
 * Clears all Infinite Mastery saved levels (${mode}_infinite_level_*),
 * recent target ring buffers, and the active infinite session pointer across all 3 modes.
 */
export function clearAllInfiniteLevelStorage(storage?: Storage | null): void {
  const target = resolveStorage(storage);
  if (!target) return;
  try {
    const prefixes = [
      'culinary_infinite_level_',
      'startup_infinite_level_',
      'classic_infinite_level_',
    ];
    const keysToRemove: string[] = [
      ACTIVE_INFINITE_SESSION_STORAGE_KEY,
      getRecentInfiniteTargetsStorageKey('culinary'),
      getRecentInfiniteTargetsStorageKey('startup'),
      getRecentInfiniteTargetsStorageKey('classic'),
    ];
    for (let i = 0; i < target.length; i++) {
      const key = target.key(i);
      if (key && prefixes.some((prefix) => key.startsWith(prefix))) {
        keysToRemove.push(key);
      }
    }
    for (const key of keysToRemove) {
      target.removeItem(key);
    }
  } catch {
    // Ignore storage access restrictions
  }
}
