import { GoogleGenAI } from '@google/genai';
import {
  buildFallbackMeaning,
  buildZeroPiiCraftPrompt,
  containsBlockedContent,
  sanitizeCraftOutcome,
  sanitizeInputWord,
  sanitizeUnicodeEmoji,
  stripMetadataAndExtractWords,
} from '../game/craftCompliance.ts';
import {
  normalizeCombinationKey,
  PACK_STATIC_OVERRIDES,
  resolveStaticRecipeMeaning,
  STATIC_STARTER_RECIPES,
} from '../game/starterRecipes.ts';
import {
  buildGeminiCraftConfig,
  buildGeminiWordChainConfig,
} from './geminiCraftConfig.ts';
import { inspectAndLogGeminiResponse } from './geminiDiagnostic.ts';
import {
  extractErrorMessage,
  isModelNotFoundError,
  isQuotaOrRateLimitError,
  isTransientUnavailableError,
  ModelQuotaTracker,
  parseRetryDelayMs,
} from './geminiQuota.ts';
import {
  createRecipeStore,
  type StoredRecipeRecord,
} from './recipeStore.ts';
import {
  classifyLocalWordInput,
  findClosestSpellingSuggestion,
  getRequiredNextLetter,
  isTrapEndingLetter,
  lookupLocalWordMeaning,
  parseWordChainJson,
  pickFallbackWord,
  validatePlayerWord,
  type WordChainErrorType,
} from '../game/wordChain.ts';

export interface CraftOutcome {
  word: string;
  name: string;
  emoji: string;
  meaning: string;
  category: string;
  lore: string;
  source: 'seed' | 'cache' | 'gemini' | 'fallback';
  isNewDiscovery: boolean;
}

export interface ApiRouteResult {
  status: number;
  body: Record<string, unknown>;
}

type CachedRecipe = Omit<CraftOutcome, 'word' | 'source' | 'isNewDiscovery'>;

type CombineResolution =
  | { kind: 'outcome'; outcome: CraftOutcome }
  | { kind: 'missing_api_key'; message: string }
  | { kind: 'quota_exhausted'; message: string }
  | { kind: 'busy'; message: string };

export const CRAFTING_BUSY_MESSAGE =
  'Crafting busy—please try again in a few seconds.';

export const GEMINI_CRAFT_MODEL = 'gemini-3.5-flash-lite';
export const GEMINI_FALLBACK_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemini-4-hydrogen',
] as const;
export const GEMINI_MODEL_CHAIN = Array.from(
  new Set<string>([GEMINI_CRAFT_MODEL, ...GEMINI_FALLBACK_MODELS])
);

const AI_TIMEOUT_MS = 6500;
const TRANSIENT_RETRY_BASE_MS = 450;
const MAX_TRANSIENT_RETRIES_PER_MODEL = 1;
const MAX_JSON_BODY_BYTES = 64 * 1024;

function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const quotaTracker = new ModelQuotaTracker();
const inFlightCombines = new Map<string, Promise<CombineResolution>>();

export const SEED_RECIPES = STATIC_STARTER_RECIPES;
const PACK_SEED_OVERRIDES = PACK_STATIC_OVERRIDES;

const recipeCache = new Map<string, CachedRecipe>();
const recipeStore = createRecipeStore();
let cacheHydrationPromise: Promise<void> | null = null;

export function ensureCacheHydrated(): Promise<void> {
  if (!cacheHydrationPromise) {
    cacheHydrationPromise = recipeStore
      .loadAll()
      .then((persisted) => {
        for (const [key, val] of Object.entries(persisted)) {
          if (!val) continue;
          const sanitized = sanitizeCraftOutcome(val);
          if (!sanitized.usedFallback) {
            recipeCache.set(key, {
              name: sanitized.name,
              emoji: sanitized.emoji,
              meaning: typeof val.meaning === 'string' && val.meaning.trim() ? val.meaning.trim() : sanitized.meaning,
              category: sanitized.category,
              lore: sanitized.lore,
            });
          }
        }
      })
      .catch(() => {
        // Non-fatal hydration fallback
      });
  }
  return cacheHydrationPromise;
}

function normalizePairKey(a: string, b: string): string {
  return normalizeCombinationKey(a, b);
}

export function hasConfiguredGeminiApiKey(): boolean {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  return Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY');
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function formatOutcomeBody(
  outcome: CraftOutcome,
  strictWordOnly: boolean
): Record<string, unknown> {
  if (strictWordOnly) {
    return {
      word: outcome.word,
      emoji: outcome.emoji,
    };
  }
  return { ...outcome };
}

const FIRE_OR_BURN_PATTERN =
  /\b(fire|flame|burn|lava|volcano|ember|coal|charcoal|smoke|wood|tree|forest|plant|paper|campfire|bonfire|furnace|oven|torch|cigar|candle)\b/i;

function isUnjustifiedGenericWord(
  normalizedOutput: string,
  firstLower: string,
  secondLower: string
): boolean {
  if (
    normalizedOutput === 'dust' ||
    normalizedOutput === 'nothing' ||
    normalizedOutput === 'void' ||
    normalizedOutput === 'unknown' ||
    normalizedOutput === 'none' ||
    normalizedOutput === 'error'
  ) {
    return true;
  }
  if (
    normalizedOutput === 'ash' &&
    !FIRE_OR_BURN_PATTERN.test(firstLower) &&
    !FIRE_OR_BURN_PATTERN.test(secondLower)
  ) {
    return true;
  }
  return false;
}

async function resolveWithGeminiModels(
  first: string,
  second: string,
  pairKey: string
): Promise<CombineResolution> {
  const ai = getGeminiClient();
  if (!ai) {
    console.warn('[Gemini Craft] GEMINI_API_KEY not configured on server.');
    return {
      kind: 'missing_api_key',
      message:
        'Server Gemini API key is not configured. Add GEMINI_API_KEY in your deployment Environment Variables and redeploy.',
    };
  }

  const availableModels = quotaTracker.getAvailableModels(GEMINI_MODEL_CHAIN);
  if (availableModels.length === 0) {
    console.warn('[Gemini Craft] All free-tier models are currently in quota cooldown.');
    return {
      kind: 'quota_exhausted',
      message: CRAFTING_BUSY_MESSAGE,
    };
  }

  const prompt = buildZeroPiiCraftPrompt(first, second);
  const firstLower = first.trim().toLowerCase();
  const secondLower = second.trim().toLowerCase();
  let sawQuotaError = false;
  let sawTransientUnavailable = false;
  let lastUnexpectedError: unknown = null;

  for (const modelUsed of availableModels) {
    for (let attempt = 0; attempt <= MAX_TRANSIENT_RETRIES_PER_MODEL; attempt++) {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), AI_TIMEOUT_MS);

      try {
        const response = await ai.models.generateContent({
          model: modelUsed,
          contents: prompt,
          config: buildGeminiCraftConfig(modelUsed, controller.signal),
        });

        const report = inspectAndLogGeminiResponse(
          modelUsed,
          {
            text: response?.text ?? '',
            promptFeedback: response?.promptFeedback,
            candidates: response?.candidates,
          },
          console,
          { first, second }
        );

        const normalizedOutput = report.sanitized.name.trim().toLowerCase();
        const isEcho = normalizedOutput === firstLower || normalizedOutput === secondLower;
        const isGenericFallback = isUnjustifiedGenericWord(
          normalizedOutput,
          firstLower,
          secondLower
        );

        if (
          report.wouldTriggerDustFallback ||
          report.sanitized.usedFallback ||
          isEcho ||
          isGenericFallback
        ) {
          console.info('[Gemini Craft] Model returned unusable/generic payload; trying next model if available.', {
            modelUsed,
            reason: isEcho
              ? 'ECHO_INPUT'
              : isGenericFallback
                ? 'GENERIC_FALLBACK'
                : report.dustReason,
          });
          break;
        }

        const compliant = report.sanitized;
        const outcome: CraftOutcome = {
          name: compliant.name,
          word: compliant.name,
          emoji: compliant.emoji,
          meaning: compliant.meaning || buildFallbackMeaning(first, second),
          category: compliant.category,
          lore: compliant.lore || compliant.meaning || buildFallbackMeaning(first, second),
          source: 'gemini',
          isNewDiscovery: true,
        };

        // ONLY cache real discoveries — NEVER cache generic fallbacks
        const cachedEntry: CachedRecipe = {
          name: outcome.name,
          emoji: outcome.emoji,
          meaning: outcome.meaning,
          category: outcome.category,
          lore: outcome.lore,
        };
        recipeCache.set(pairKey, cachedEntry);
        await recipeStore.set(pairKey, {
          ...cachedEntry,
          word: outcome.name,
          source: 'gemini',
        });

        console.info('[Gemini Craft] Verified discovery:', {
          modelUsed,
          extractionStrategy: report.extractionStrategy,
          name: outcome.name,
          emoji: outcome.emoji,
          meaning: outcome.meaning,
          category: outcome.category,
          source: 'gemini',
        });

        return {
          kind: 'outcome',
          outcome,
        };
      } catch (err) {
        if (isQuotaOrRateLimitError(err)) {
          const retryDelayMs = parseRetryDelayMs(err);
          quotaTracker.markRateLimited(modelUsed, retryDelayMs);
          sawQuotaError = true;
          console.info('[Gemini Craft] Quota limit reached; switching model if available.', {
            modelUsed,
            cooldownMinutes: Math.round(retryDelayMs / 60000),
          });
          break;
        }

        if (isModelNotFoundError(err)) {
          quotaTracker.markUnavailable(modelUsed);
          console.info('[Gemini Craft] Model unavailable (404); switching to next fallback model.', {
            modelUsed,
          });
          break;
        }

        const isTimedOut =
          controller.signal.aborted || (err instanceof Error && err.name === 'AbortError');
        if (isTransientUnavailableError(err) || isTimedOut) {
          sawTransientUnavailable = true;
          if (attempt < MAX_TRANSIENT_RETRIES_PER_MODEL) {
            const backoffMs = TRANSIENT_RETRY_BASE_MS * Math.pow(2, attempt);
            console.info('[Gemini Craft] Temporary high demand; retrying with backoff.', {
              modelUsed,
              attempt: attempt + 1,
              backoffMs,
            });
            await sleepMs(backoffMs);
            continue;
          }
          console.info('[Gemini Craft] Temporary high demand persisted; switching to next model.', {
            modelUsed,
          });
          break;
        }

        lastUnexpectedError = err;
        console.warn('[Gemini Craft] Unexpected model error; trying next fallback model if available.', {
          modelUsed,
          message: extractErrorMessage(err),
        });
        break;
      } finally {
        clearTimeout(timeoutId);
      }
    }
  }

  if (sawQuotaError && !lastUnexpectedError && !sawTransientUnavailable) {
    return {
      kind: 'quota_exhausted',
      message: CRAFTING_BUSY_MESSAGE,
    };
  }

  if (lastUnexpectedError) {
    const reason = extractErrorMessage(lastUnexpectedError);
    console.warn('[Gemini Craft] All models failed for request:', { message: reason });
  } else if (sawTransientUnavailable) {
    console.info('[Gemini Craft] Upstream models temporarily busy (503 high demand).');
  }
  return {
    kind: 'busy',
    message: CRAFTING_BUSY_MESSAGE,
  };
}

export async function processCombinePayload(
  rawBody: unknown,
  strictWordOnly = false
): Promise<ApiRouteResult> {
  await ensureCacheHydrated();

  // Zero PII: strip all user metadata, IP addresses, headers, and device IDs; read only the two input words
  const extracted = stripMetadataAndExtractWords(rawBody);
  if (!extracted) {
    return {
      status: 400,
      body: { error: 'Both elements must be non-empty strings.' },
    };
  }
  const { first, second } = extracted;

  // Block unsafe or brand input terms immediately before cache or AI calls (never creates Dust)
  if (containsBlockedContent(first) || containsBlockedContent(second)) {
    return {
      status: 422,
      body: {
        error: 'Please try a family-friendly combination.',
        code: 'CONTENT_BLOCKED',
      },
    };
  }

  const pairKey = normalizePairKey(first, second);
  const rawPackId =
    rawBody && typeof rawBody === 'object' && typeof (rawBody as Record<string, unknown>).packId === 'string'
      ? ((rawBody as Record<string, unknown>).packId as string)
      : '';
  const packId =
    rawPackId === 'culinary' || rawPackId === 'startup' || rawPackId === 'classic'
      ? rawPackId
      : '';

  // 1. Authoritative seed recipe lookup (pack-aware overrides first, zero API cost)
  const seeded = (packId ? PACK_SEED_OVERRIDES[packId]?.get(pairKey) : undefined) ?? SEED_RECIPES.get(pairKey);
  if (seeded) {
    const meaning = resolveStaticRecipeMeaning(seeded, first, second);
    return {
      status: 200,
      body: formatOutcomeBody(
        {
          ...seeded,
          meaning,
          word: seeded.name,
          source: 'seed',
          isNewDiscovery: false,
        },
        strictWordOnly
      ),
    };
  }

  // 2. Check Server Cache (Ignore any previously poisoned "Dust" entries)
  const memCached = recipeCache.get(pairKey);
  const cached: StoredRecipeRecord | null =
    memCached && memCached.name !== 'Dust'
      ? { ...memCached, source: 'cache' }
      : await recipeStore.get(pairKey);
  if (cached && cached.name !== 'Dust' && cached.source !== 'fallback') {
    const rawLore = typeof cached.lore === 'string' ? cached.lore.trim() : '';
    const isGenericLore =
      !rawLore || rawLore.toLowerCase().startsWith('forged from elemental synthesis');
    const resolvedMeaning =
      typeof cached.meaning === 'string' && cached.meaning.trim()
        ? cached.meaning.trim()
        : !isGenericLore
          ? rawLore
          : buildFallbackMeaning(first, second);
    recipeCache.set(pairKey, {
      name: cached.name,
      emoji: cached.emoji,
      meaning: resolvedMeaning,
      category: cached.category,
      lore: cached.lore || resolvedMeaning,
    });
    return {
      status: 200,
      body: formatOutcomeBody(
        {
          name: cached.name,
          emoji: cached.emoji,
          meaning: resolvedMeaning,
          category: cached.category,
          lore: cached.lore || resolvedMeaning,
          word: cached.name,
          source: 'cache',
          isNewDiscovery: false,
        },
        strictWordOnly
      ),
    };
  }

  // 3. Deduplicate concurrent identical requests so double-clicks never spend double API quota
  let pending = inFlightCombines.get(pairKey);
  if (!pending) {
    pending = resolveWithGeminiModels(first, second, pairKey).finally(() => {
      inFlightCombines.delete(pairKey);
    });
    inFlightCombines.set(pairKey, pending);
  }

  const resolution = await pending;
  if (resolution.kind === 'missing_api_key') {
    return {
      status: 503,
      body: {
        error: resolution.message,
        code: 'MISSING_API_KEY',
      },
    };
  }
  if (resolution.kind === 'quota_exhausted') {
    return {
      status: 429,
      body: {
        error: resolution.message,
        code: 'QUOTA_EXHAUSTED',
      },
    };
  }
  if (resolution.kind === 'busy') {
    return {
      status: 503,
      body: {
        error: resolution.message,
        code: 'CRAFTING_BUSY',
      },
    };
  }

  return {
    status: 200,
    body: formatOutcomeBody(resolution.outcome, strictWordOnly),
  };
}

interface WordChainBattleResponse {
  // Strict 9-field Word Chain battle schema
  isValid: boolean;
  errorType: WordChainErrorType;
  suggestedSpelling: string | null;
  feedbackMessage: string | null;
  playerWordMeaning: string | null;
  aiReplyWord: string | null;
  aiReplyEmoji: string | null;
  aiReplyMeaning: string | null;
  aiReactionTaunt: string;
  // Backward-compatible metadata fields
  accepted: boolean;
  isValidPlayerWord: boolean;
  reason?: string;
  rejectReason?: string;
  word?: string;
  aiWord?: string;
  emoji?: string;
  reply?: string;
  nextLetter?: string;
  source: 'gemini' | 'fallback';
  exhausted: boolean;
}

function sanitizeDictionaryMeaning(raw: unknown, fallback: string | null): string | null {
  if (typeof raw !== 'string') return fallback;
  const clean = raw.replace(/\s+/g, ' ').trim();
  if (!clean || containsBlockedContent(clean)) return fallback;
  return clean.slice(0, 140);
}

function sanitizeTaunt(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const clean = raw.replace(/\s+/g, ' ').trim();
  if (!clean || containsBlockedContent(clean)) return fallback;
  return clean.slice(0, 130);
}

function buildFallbackTaunt(
  playerWord: string,
  aiReplyWord: string,
  isReroll = false
): string {
  if (isReroll) {
    return `Fine, I'll swap to "${aiReplyWord}"—let's see you answer that!`;
  }
  const aiEnd = getRequiredNextLetter(aiReplyWord);
  if (isTrapEndingLetter(playerWord)) {
    return `Ouch! Dropping a "${getRequiredNextLetter(playerWord)}" trap? Bold move!`;
  }
  if (playerWord.length >= 8) {
    return `Impressive ${playerWord.length}-letter strike! Can you keep that up?`;
  }
  if (isTrapEndingLetter(aiReplyWord)) {
    return `Good luck wriggling out of "${aiEnd}"!`;
  }
  return `Solid link! Now give me something starting with "${aiEnd}".`;
}

function normalizeErrorType(raw: unknown): WordChainErrorType {
  if (
    raw === 'none' ||
    raw === 'misspelled' ||
    raw === 'wrong_letter' ||
    raw === 'already_used' ||
    raw === 'not_a_word'
  ) {
    return raw;
  }
  return 'not_a_word';
}

async function resolveWordChainReroll(
  rerollStartLetter: string,
  usedWords: string[]
): Promise<WordChainBattleResponse> {
  const ai = getGeminiClient();
  const availableModels = ai ? quotaTracker.getAvailableModels(GEMINI_MODEL_CHAIN) : [];
  const recentUsed = usedWords.slice(-50).join(', ');
  const prompt = `reroll: true. Pick a brand-new, unrepeated, family-friendly English single word starting with "${rerollStartLetter}". Do NOT use any word in this list: ${recentUsed || 'None'}. Return strict JSON with isValid: true, errorType: "none", suggestedSpelling: null, feedbackMessage: null, playerWordMeaning: null, aiReplyWord, aiReplyEmoji, aiReplyMeaning ("part of speech — concise definition"), and a playful 1-sentence aiReactionTaunt.`;

  for (const modelUsed of availableModels) {
    if (!ai) break;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), AI_TIMEOUT_MS);
    try {
      const response = await ai.models.generateContent({
        model: modelUsed,
        contents: prompt,
        config: buildGeminiWordChainConfig(modelUsed, controller.signal),
      });
      const parsed = parseWordChainJson(response?.text ?? '');
      if (!parsed) continue;
      const rawCandidate =
        typeof parsed.aiReplyWord === 'string' && parsed.aiReplyWord.trim()
          ? parsed.aiReplyWord.trim()
          : typeof parsed.aiWord === 'string'
            ? parsed.aiWord.trim()
            : '';
      const check = validatePlayerWord(rawCandidate, rerollStartLetter, usedWords);
      if (check.valid && !containsBlockedContent(check.normalizedWord)) {
        const aiEmoji = sanitizeUnicodeEmoji(
          typeof parsed.aiReplyEmoji === 'string'
            ? parsed.aiReplyEmoji
            : typeof parsed.emoji === 'string'
              ? parsed.emoji
              : ''
        );
        const aiMeaning =
          sanitizeDictionaryMeaning(
            parsed.aiReplyMeaning,
            lookupLocalWordMeaning(check.normalizedWord) ??
              `noun — a fresh word starting with ${rerollStartLetter}`
          ) ?? `noun — a fresh word starting with ${rerollStartLetter}`;
        const taunt = sanitizeTaunt(
          parsed.aiReactionTaunt ?? parsed.reply,
          buildFallbackTaunt('', check.normalizedWord, true)
        );
        return {
          isValid: true,
          errorType: 'none',
          suggestedSpelling: null,
          feedbackMessage: null,
          playerWordMeaning: null,
          aiReplyWord: check.normalizedWord,
          aiReplyEmoji: aiEmoji,
          aiReplyMeaning: aiMeaning,
          aiReactionTaunt: taunt,
          accepted: true,
          isValidPlayerWord: true,
          word: check.normalizedWord,
          aiWord: check.normalizedWord,
          emoji: aiEmoji,
          reply: taunt,
          nextLetter: getRequiredNextLetter(check.normalizedWord),
          source: 'gemini',
          exhausted: false,
        };
      }
    } catch (err) {
      if (isQuotaOrRateLimitError(err)) {
        quotaTracker.markRateLimited(modelUsed, parseRetryDelayMs(err));
        continue;
      }
      if (isModelNotFoundError(err)) {
        quotaTracker.markUnavailable(modelUsed);
        continue;
      }
      continue;
    } finally {
      clearTimeout(timeoutId);
    }
  }

  const fallback = pickFallbackWord(rerollStartLetter, usedWords);
  const taunt = buildFallbackTaunt('', fallback.word, true);
  return {
    isValid: true,
    errorType: 'none',
    suggestedSpelling: null,
    feedbackMessage: null,
    playerWordMeaning: null,
    aiReplyWord: fallback.word,
    aiReplyEmoji: fallback.emoji,
    aiReplyMeaning: fallback.meaning,
    aiReactionTaunt: taunt,
    accepted: true,
    isValidPlayerWord: true,
    word: fallback.word,
    aiWord: fallback.word,
    emoji: fallback.emoji,
    reply: taunt,
    nextLetter: getRequiredNextLetter(fallback.word),
    source: 'fallback',
    exhausted: fallback.exhausted,
  };
}

async function resolveWordChainTurn(
  playerWord: string,
  playerRequiredLetter: string,
  aiRequiredLetter: string,
  usedWords: string[],
  wildcardActive: boolean
): Promise<WordChainBattleResponse> {
  const ai = getGeminiClient();
  const availableModels = ai ? quotaTracker.getAvailableModels(GEMINI_MODEL_CHAIN) : [];
  const exactActiveUsedSet = new Set(
    usedWords.map((w) => w.trim().toLowerCase()).filter(Boolean)
  );
  const normalizedPlayerLower = playerWord.trim().toLowerCase();
  const recentUsed = usedWords.slice(-45).join(', ');
  const prompt = wildcardActive
    ? `Player submitted word: "${playerWord}". Wildcard lifeline is ACTIVE: ANY starting letter A-Z is valid for the player's word (do NOT return errorType "wrong_letter"). The player's word is NOT in the active chain (do NOT return errorType "already_used"). Required starting letter for your AI reply word: "${aiRequiredLetter}". Active chain words (do not repeat in your aiReplyWord): ${recentUsed || 'None'}. Validate that "${playerWord}" is a real, correctly spelled English word, include concise "part of speech — definition" meanings for both valid words, and return strict JSON.`
    : `Player submitted word: "${playerWord}". Required starting letter for player's word: "${playerRequiredLetter}" (already verified to match). The player's word is NOT in the active chain (do NOT return errorType "already_used"). Required starting letter for your AI reply word: "${aiRequiredLetter}". Active chain words (do not repeat in your aiReplyWord): ${recentUsed || 'None'}. Validate that "${playerWord}" is a real, correctly spelled English word (detect spelling mistakes with suggestedSpelling if misspelled), include concise "part of speech — definition" meanings for both valid words, and return strict JSON.`;

  for (const modelUsed of availableModels) {
    if (!ai) break;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), AI_TIMEOUT_MS);

    try {
      const response = await ai.models.generateContent({
        model: modelUsed,
        contents: prompt,
        config: buildGeminiWordChainConfig(modelUsed, controller.signal),
      });

      const parsed = parseWordChainJson(response?.text ?? '');
      if (!parsed) {
        continue;
      }

      const explicitValid =
        typeof parsed.isValid === 'boolean'
          ? parsed.isValid
          : typeof parsed.isValidPlayerWord === 'boolean'
            ? parsed.isValidPlayerWord
            : null;
      if (explicitValid === null) {
        continue;
      }

      if (explicitValid === false) {
        const errorType = normalizeErrorType(parsed.errorType);
        const rawFeedbackLower = String(
          parsed.feedbackMessage ?? parsed.rejectReason ?? ''
        ).toLowerCase();
        // Never allow Gemini to hallucinate "already_used" when exact-match active chain check proves the word is fresh
        if (
          (errorType === 'already_used' || rawFeedbackLower.includes('already used')) &&
          !exactActiveUsedSet.has(normalizedPlayerLower)
        ) {
          continue;
        }
        // Never allow Gemini to hallucinate "wrong_letter" when starting letter matches or Wildcard is active
        if (
          errorType === 'wrong_letter' &&
          (wildcardActive ||
            normalizedPlayerLower.startsWith(playerRequiredLetter.trim().toLowerCase()))
        ) {
          continue;
        }
        const suggested =
          typeof parsed.suggestedSpelling === 'string' && parsed.suggestedSpelling.trim()
            ? parsed.suggestedSpelling.trim().toUpperCase().slice(0, 32)
            : null;
        const defaultFeedback =
          errorType === 'misspelled' && suggested
            ? `Spelling mistake! Did you mean ${suggested}?`
            : errorType === 'wrong_letter'
              ? `Must start with '${playerRequiredLetter}'`
              : errorType === 'already_used'
                ? 'Already used in this chain!'
                : 'Not a recognized English word';
        const feedbackMessage =
          typeof parsed.feedbackMessage === 'string' && parsed.feedbackMessage.trim()
            ? parsed.feedbackMessage.trim().slice(0, 140)
            : typeof parsed.rejectReason === 'string' && parsed.rejectReason.trim()
              ? parsed.rejectReason.trim().slice(0, 140)
              : defaultFeedback;
        const taunt = sanitizeTaunt(
          parsed.aiReactionTaunt,
          errorType === 'misspelled'
            ? 'Careful with that keyboard—check your spelling!'
            : 'Nice try, but that word will not fly!'
        );
        return {
          isValid: false,
          errorType: errorType === 'none' ? 'not_a_word' : errorType,
          suggestedSpelling: errorType === 'misspelled' ? suggested : null,
          feedbackMessage,
          playerWordMeaning: null,
          aiReplyWord: null,
          aiReplyEmoji: null,
          aiReplyMeaning: null,
          aiReactionTaunt: taunt,
          accepted: false,
          isValidPlayerWord: false,
          reason: feedbackMessage,
          rejectReason: feedbackMessage,
          reply: taunt,
          source: 'gemini',
          exhausted: false,
        };
      }

      const rawAiWord =
        typeof parsed.aiReplyWord === 'string' && parsed.aiReplyWord.trim()
          ? parsed.aiReplyWord.trim()
          : typeof parsed.aiWord === 'string'
            ? parsed.aiWord.trim()
            : '';
      const check = validatePlayerWord(rawAiWord, aiRequiredLetter, usedWords);

      const playerMeaning =
        sanitizeDictionaryMeaning(
          parsed.playerWordMeaning,
          lookupLocalWordMeaning(playerWord) ?? 'noun — an English vocabulary word played in the chain'
        ) ?? 'noun — an English vocabulary word played in the chain';

      if (check.valid && !containsBlockedContent(check.normalizedWord)) {
        const safeEmoji = sanitizeUnicodeEmoji(
          typeof parsed.aiReplyEmoji === 'string'
            ? parsed.aiReplyEmoji
            : typeof parsed.emoji === 'string'
              ? parsed.emoji
              : ''
        );
        const aiMeaning =
          sanitizeDictionaryMeaning(
            parsed.aiReplyMeaning,
            lookupLocalWordMeaning(check.normalizedWord) ??
              `noun — a word linking from "${aiRequiredLetter}"`
          ) ?? `noun — a word linking from "${aiRequiredLetter}"`;
        const taunt = sanitizeTaunt(
          parsed.aiReactionTaunt ?? parsed.reply,
          buildFallbackTaunt(playerWord, check.normalizedWord)
        );

        return {
          isValid: true,
          errorType: 'none',
          suggestedSpelling: null,
          feedbackMessage: null,
          playerWordMeaning: playerMeaning,
          aiReplyWord: check.normalizedWord,
          aiReplyEmoji: safeEmoji,
          aiReplyMeaning: aiMeaning,
          aiReactionTaunt: taunt,
          accepted: true,
          isValidPlayerWord: true,
          word: check.normalizedWord,
          aiWord: check.normalizedWord,
          emoji: safeEmoji,
          reply: taunt,
          nextLetter: getRequiredNextLetter(check.normalizedWord),
          source: 'gemini',
          exhausted: false,
        };
      }

      // Gemini validated player's word, but its AI reply violated constraints -> use clean bank fallback while keeping playerMeaning!
      const fallbackPick = pickFallbackWord(aiRequiredLetter, usedWords);
      const fallbackTaunt = sanitizeTaunt(
        parsed.aiReactionTaunt,
        buildFallbackTaunt(playerWord, fallbackPick.word)
      );
      return {
        isValid: true,
        errorType: 'none',
        suggestedSpelling: null,
        feedbackMessage: null,
        playerWordMeaning: playerMeaning,
        aiReplyWord: fallbackPick.word,
        aiReplyEmoji: fallbackPick.emoji,
        aiReplyMeaning: fallbackPick.meaning,
        aiReactionTaunt: fallbackTaunt,
        accepted: true,
        isValidPlayerWord: true,
        word: fallbackPick.word,
        aiWord: fallbackPick.word,
        emoji: fallbackPick.emoji,
        reply: fallbackTaunt,
        nextLetter: getRequiredNextLetter(fallbackPick.word),
        source: 'fallback',
        exhausted: fallbackPick.exhausted,
      };
    } catch (err) {
      if (isQuotaOrRateLimitError(err)) {
        quotaTracker.markRateLimited(modelUsed, parseRetryDelayMs(err));
        continue;
      }
      if (isModelNotFoundError(err)) {
        quotaTracker.markUnavailable(modelUsed);
        continue;
      }
      if (controller.signal.aborted || (err instanceof Error && err.name === 'AbortError')) {
        continue;
      }
      continue;
    } finally {
      clearTimeout(timeoutId);
    }
  }

  // Fallback path when Gemini is unavailable (e.g. offline/dev without key):
  // Check local spelling suggestion for likely typos first
  const localSuggestion = findClosestSpellingSuggestion(
    playerWord,
    wildcardActive ? null : playerRequiredLetter
  );
  if (localSuggestion && !lookupLocalWordMeaning(playerWord)) {
    // Only flag as typo offline if input lacks vowels or has strong typo signature (e.g. ELPHANT)
    const missingVowel = !/[aeiouy]/i.test(playerWord);
    const obviousDoubleOrDrop =
      Math.abs(localSuggestion.length - playerWord.length) === 1 &&
      playerWord.length >= 6 &&
      localSuggestion.toLowerCase().startsWith(playerWord.slice(0, 2).toLowerCase());
    if (missingVowel || obviousDoubleOrDrop) {
      const feedbackMessage = `Spelling mistake! Did you mean ${localSuggestion}?`;
      const taunt = 'Whoa, watch that spelling—you almost had it!';
      return {
        isValid: false,
        errorType: 'misspelled',
        suggestedSpelling: localSuggestion,
        feedbackMessage,
        playerWordMeaning: null,
        aiReplyWord: null,
        aiReplyEmoji: null,
        aiReplyMeaning: null,
        aiReactionTaunt: taunt,
        accepted: false,
        isValidPlayerWord: false,
        reason: feedbackMessage,
        rejectReason: feedbackMessage,
        reply: taunt,
        source: 'fallback',
        exhausted: false,
      };
    }
  }

  if (!/[aeiouy]/i.test(playerWord)) {
    const feedbackMessage = 'Not a recognized English word';
    const taunt = 'Even a dictionary is scratching its head at that one!';
    return {
      isValid: false,
      errorType: 'not_a_word',
      suggestedSpelling: null,
      feedbackMessage,
      playerWordMeaning: null,
      aiReplyWord: null,
      aiReplyEmoji: null,
      aiReplyMeaning: null,
      aiReactionTaunt: taunt,
      accepted: false,
      isValidPlayerWord: false,
      reason: feedbackMessage,
      rejectReason: feedbackMessage,
      reply: taunt,
      source: 'fallback',
      exhausted: false,
    };
  }

  const fallback = pickFallbackWord(aiRequiredLetter, usedWords);
  const playerMeaning =
    lookupLocalWordMeaning(playerWord) ??
    `noun — a ${playerWord.length}-letter English word played in the chain`;
  const taunt = buildFallbackTaunt(playerWord, fallback.word);

  return {
    isValid: true,
    errorType: 'none',
    suggestedSpelling: null,
    feedbackMessage: null,
    playerWordMeaning: playerMeaning,
    aiReplyWord: fallback.word,
    aiReplyEmoji: fallback.emoji,
    aiReplyMeaning: fallback.meaning,
    aiReactionTaunt: taunt,
    accepted: true,
    isValidPlayerWord: true,
    word: fallback.word,
    aiWord: fallback.word,
    emoji: fallback.emoji,
    reply: taunt,
    nextLetter: getRequiredNextLetter(fallback.word),
    source: 'fallback',
    exhausted: fallback.exhausted,
  };
}

export async function processWordChainPayload(rawBody: unknown): Promise<ApiRouteResult> {
  const body = (rawBody && typeof rawBody === 'object' ? rawBody : {}) as Record<string, unknown>;

  const rawUsed = Array.isArray(body.usedWords)
    ? body.usedWords
        .filter((w: unknown): w is string => typeof w === 'string' && w.trim().length > 0)
        .slice(-120)
    : [];

  // Handle Reroll lifeline request
  if (body.reroll === true) {
    const rawRerollLetter =
      typeof body.rerollStartLetter === 'string'
        ? body.rerollStartLetter.trim().toUpperCase()
        : typeof body.requiredLetter === 'string'
          ? body.requiredLetter.trim().toUpperCase()
          : '';
    const safeLetter = /^[A-Z]$/.test(rawRerollLetter) ? rawRerollLetter : 'A';
    const rerollReply = await resolveWordChainReroll(safeLetter, rawUsed);
    return {
      status: 200,
      body: rerollReply as unknown as Record<string, unknown>,
    };
  }

  const wildcardActive = body.wildcardActive === true;
  const rawRequired =
    typeof body.requiredLetter === 'string' ? body.requiredLetter.trim().toUpperCase() : '';
  if (!wildcardActive && !/^[A-Z]$/.test(rawRequired)) {
    const feedbackMessage = 'Missing or invalid starting letter. Please restart the chain.';
    return {
      status: 200,
      body: {
        isValid: false,
        errorType: 'wrong_letter',
        suggestedSpelling: null,
        feedbackMessage,
        playerWordMeaning: null,
        aiReplyWord: null,
        aiReplyEmoji: null,
        aiReplyMeaning: null,
        aiReactionTaunt: 'Something got scrambled—start a fresh chain!',
        accepted: false,
        isValidPlayerWord: false,
        reason: feedbackMessage,
        rejectReason: feedbackMessage,
        source: 'fallback',
        exhausted: false,
      },
    };
  }

  const rawPlayerWord = typeof body.playerWord === 'string' ? body.playerWord.trim() : '';
  const precheck = classifyLocalWordInput(rawPlayerWord, rawRequired, rawUsed, wildcardActive);
  if (!precheck.ok) {
    const taunt =
      precheck.errorType === 'wrong_letter'
        ? `Eyes on the target—you needed "${rawRequired}"!`
        : precheck.errorType === 'already_used'
          ? 'Recycling old words? Try something fresh!'
          : 'Not quite a word—give it another shot!';
    return {
      status: 200,
      body: {
        isValid: false,
        errorType: precheck.errorType,
        suggestedSpelling: null,
        feedbackMessage: precheck.feedbackMessage,
        playerWordMeaning: null,
        aiReplyWord: null,
        aiReplyEmoji: null,
        aiReplyMeaning: null,
        aiReactionTaunt: taunt,
        accepted: false,
        isValidPlayerWord: false,
        reason: precheck.feedbackMessage,
        rejectReason: precheck.feedbackMessage,
        reply: taunt,
        source: 'fallback',
        exhausted: false,
      },
    };
  }

  if (containsBlockedContent(precheck.normalizedWord)) {
    const feedbackMessage = 'Please keep words family-friendly and generic.';
    return {
      status: 200,
      body: {
        isValid: false,
        errorType: 'not_a_word',
        suggestedSpelling: null,
        feedbackMessage,
        playerWordMeaning: null,
        aiReplyWord: null,
        aiReplyEmoji: null,
        aiReplyMeaning: null,
        aiReactionTaunt: 'Keep it clean and family-friendly in this arena!',
        accepted: false,
        isValidPlayerWord: false,
        reason: feedbackMessage,
        rejectReason: feedbackMessage,
        source: 'fallback',
        exhausted: false,
      },
    };
  }

  const aiRequiredLetter = getRequiredNextLetter(precheck.normalizedWord);
  const usedWithPlayer = Array.from(new Set([...rawUsed, precheck.normalizedWord]));
  const reply = await resolveWordChainTurn(
    precheck.normalizedWord,
    rawRequired || precheck.normalizedWord.charAt(0).toUpperCase(),
    aiRequiredLetter,
    usedWithPlayer,
    wildcardActive
  );
  return {
    status: 200,
    body: reply as unknown as Record<string, unknown>,
  };
}

export async function processReportPayload(rawBody: unknown): Promise<ApiRouteResult> {
  await ensureCacheHydrated();

  const body = (rawBody && typeof rawBody === 'object' ? rawBody : {}) as Record<string, unknown>;
  const elementName = sanitizeInputWord(body.elementName);
  if (!elementName) {
    return {
      status: 400,
      body: { error: 'Element name is required.' },
    };
  }

  const normalizedTarget = elementName.toLowerCase();
  const quarantinedKeys: string[] = [];
  for (const [key, entry] of recipeCache.entries()) {
    if (entry.name.trim().toLowerCase() === normalizedTarget) {
      recipeCache.delete(key);
      quarantinedKeys.push(key);
    }
  }
  const quarantined = quarantinedKeys.length > 0;
  if (quarantined) {
    await recipeStore.deleteKeys(quarantinedKeys);
  }

  return {
    status: 200,
    body: { ok: true, hidden: true, quarantined },
  };
}

export async function getHealthPayload(): Promise<ApiRouteResult> {
  await ensureCacheHydrated();
  return {
    status: 200,
    body: {
      ok: true,
      hasApiKey: hasConfiguredGeminiApiKey(),
      model: GEMINI_CRAFT_MODEL,
      fallbackModels: GEMINI_FALLBACK_MODELS,
      activeModels: quotaTracker.getAvailableModels(GEMINI_MODEL_CHAIN),
      cacheBackend: recipeStore.backend,
      seedRecipes: SEED_RECIPES.size,
      cachedRecipes: recipeCache.size,
    },
  };
}

export interface VercelLikeRequest {
  method?: string;
  body?: unknown;
  [Symbol.asyncIterator]?: () => AsyncIterator<Buffer | string>;
}

export interface VercelLikeResponse {
  status?: (code: number) => VercelLikeResponse;
  json?: (payload: unknown) => unknown;
  setHeader?: (name: string, value: string | number | readonly string[]) => unknown;
  end?: (chunk?: string) => unknown;
  statusCode?: number;
  headersSent?: boolean;
}

function sendJson(res: VercelLikeResponse, status: number, payload: Record<string, unknown>): void {
  if (res.headersSent) return;
  if (typeof res.status === 'function' && typeof res.json === 'function') {
    const target = res.status(status);
    if (typeof target?.json === 'function') {
      target.json(payload);
      return;
    }
    res.json(payload);
    return;
  }
  res.statusCode = status;
  res.setHeader?.('Content-Type', 'application/json; charset=utf-8');
  res.end?.(JSON.stringify(payload));
}

class BodyParseError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function readJsonBody(req: VercelLikeRequest): Promise<unknown> {
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'string') {
      if (Buffer.byteLength(req.body, 'utf8') > MAX_JSON_BODY_BYTES) {
        throw new BodyParseError(413, 'Request payload too large.');
      }
      if (!req.body.trim()) return {};
      try {
        return JSON.parse(req.body);
      } catch {
        throw new BodyParseError(400, 'Invalid JSON payload.');
      }
    }
    if (Buffer.isBuffer(req.body)) {
      if (req.body.byteLength > MAX_JSON_BODY_BYTES) {
        throw new BodyParseError(413, 'Request payload too large.');
      }
      const str = req.body.toString('utf8');
      if (!str.trim()) return {};
      try {
        return JSON.parse(str);
      } catch {
        throw new BodyParseError(400, 'Invalid JSON payload.');
      }
    }
    return req.body;
  }

  if (typeof req[Symbol.asyncIterator] !== 'function') {
    return {};
  }

  const chunks: Buffer[] = [];
  let totalBytes = 0;
  for await (const chunk of req as AsyncIterable<Buffer | string>) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, 'utf8');
    totalBytes += buf.byteLength;
    if (totalBytes > MAX_JSON_BODY_BYTES) {
      throw new BodyParseError(413, 'Request payload too large.');
    }
    chunks.push(buf);
  }

  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    throw new BodyParseError(400, 'Invalid JSON payload.');
  }
}

export async function handleVercelJsonRoute(
  req: VercelLikeRequest,
  res: VercelLikeResponse,
  options: {
    allowedMethod: 'GET' | 'POST';
    handler: (body: unknown) => Promise<ApiRouteResult>;
  }
): Promise<void> {
  const method = (req.method ?? 'GET').toUpperCase();
  if (method !== options.allowedMethod) {
    res.setHeader?.('Allow', options.allowedMethod);
    sendJson(res, 405, { error: `Method ${method} not allowed.` });
    return;
  }

  try {
    const body = options.allowedMethod === 'POST' ? await readJsonBody(req) : undefined;
    const result = await options.handler(body);
    sendJson(res, result.status, result.body);
  } catch (err) {
    if (err instanceof BodyParseError) {
      sendJson(res, err.status, { error: err.message });
      return;
    }
    console.error('[API Route Error]', extractErrorMessage(err));
    sendJson(res, 500, { error: 'Internal server error.' });
  }
}
