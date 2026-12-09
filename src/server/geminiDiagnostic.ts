import {
  DEFAULT_FALLBACK_OUTCOME,
  extractGeminiCraftPayload,
  isGeminiResponseBlocked,
  sanitizeCraftOutcome,
  type CompliantOutcome,
  type CraftExtractionStrategy,
} from '../game/craftCompliance.ts';

export interface StrictSchemaCheck {
  valid: boolean;
  missingKeys: string[];
  nameType: string;
  emojiType: string;
  meaningType: string;
}

export type DustTriggerReason =
  | 'NONE'
  | 'SAFETY_BLOCK'
  | 'EMPTY_TEXT'
  | 'UNPARSEABLE_NON_JSON'
  | 'COMPLIANCE_OR_SCHEMA_REJECTION';

export interface GeminiDiagnosticReport {
  model: string;
  candidateCount: number;
  finishReason: string | null;
  promptBlockReason: string | null;
  safetyRatings: unknown;
  rawText: string;
  isBlocked: boolean;
  hadNonJsonWrapper: boolean;
  extractionStrategy: CraftExtractionStrategy | 'none';
  rawJsonKeys: string[];
  keyValueTypes: Record<string, string>;
  parsed: { name?: unknown; word?: unknown; emoji?: unknown; meaning?: unknown } | null;
  extracted: { name: string; emoji: string; meaning?: string } | null;
  schemaCheck: StrictSchemaCheck;
  sanitized: CompliantOutcome;
  wouldTriggerDustFallback: boolean;
  dustReason: DustTriggerReason;
}

export interface DiagnosticResponseLike {
  text?: string | null;
  promptFeedback?: { blockReason?: string | null } | null;
  candidates?: Array<{
    finishReason?: string | null;
    safetyRatings?: unknown;
  }> | null;
}

export interface DiagnosticLogger {
  info: (...args: unknown[]) => void;
  warn: (...args: unknown[]) => void;
}

export function validateStrictNameEmojiSchema(parsed: unknown): StrictSchemaCheck {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      valid: false,
      missingKeys: ['name', 'emoji'],
      nameType: 'missing',
      emojiType: 'missing',
      meaningType: 'missing',
    };
  }

  const record = parsed as Record<string, unknown>;
  const nameVal = record.name;
  const emojiVal = record.emoji;
  const meaningVal = record.meaning;
  const missingKeys: string[] = [];

  if (typeof nameVal !== 'string' || nameVal.trim().length === 0) {
    missingKeys.push('name');
  }
  if (typeof emojiVal !== 'string' || emojiVal.trim().length === 0) {
    missingKeys.push('emoji');
  }

  // Accept meaning as a string, and gracefully allow missing meaning rather than rejecting the craft
  const meaningType =
    meaningVal === undefined
      ? 'undefined'
      : meaningVal === null
        ? 'null'
        : Array.isArray(meaningVal)
          ? 'array'
          : typeof meaningVal;

  return {
    valid: missingKeys.length === 0,
    missingKeys,
    nameType: nameVal === undefined ? 'undefined' : typeof nameVal,
    emojiType: emojiVal === undefined ? 'undefined' : typeof emojiVal,
    meaningType,
  };
}

export function detectNonJsonWrapper(rawText: string, parsed: unknown): boolean {
  if (!parsed) return false;
  const trimmed = rawText.trim();
  if (!trimmed.startsWith('{') || !trimmed.endsWith('}')) {
    return true;
  }
  try {
    JSON.parse(trimmed);
    return false;
  } catch {
    return true;
  }
}

function describeJsonKeyTypes(parsed: Record<string, unknown> | null): {
  rawJsonKeys: string[];
  keyValueTypes: Record<string, string>;
} {
  if (!parsed) {
    return { rawJsonKeys: [], keyValueTypes: {} };
  }
  const rawJsonKeys = Object.keys(parsed);
  const keyValueTypes: Record<string, string> = {};
  for (const key of rawJsonKeys) {
    const value = parsed[key];
    keyValueTypes[key] = value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value;
  }
  return { rawJsonKeys, keyValueTypes };
}

export function diagnoseGeminiPayload(
  model: string,
  response: DiagnosticResponseLike | null | undefined,
  pairContext?: { first?: string; second?: string }
): GeminiDiagnosticReport {
  const candidates = Array.isArray(response?.candidates) ? response.candidates : [];
  const candidateCount = candidates.length;
  const finishReason = candidates[0]?.finishReason ?? null;
  const promptBlockReason = response?.promptFeedback?.blockReason ?? null;
  const safetyRatings = candidates[0]?.safetyRatings ?? null;
  const rawText = (response?.text ?? '').trim();
  const isBlocked = isGeminiResponseBlocked(response);

  if (isBlocked) {
    return {
      model,
      candidateCount,
      finishReason,
      promptBlockReason,
      safetyRatings,
      rawText,
      isBlocked: true,
      hadNonJsonWrapper: false,
      extractionStrategy: 'none',
      rawJsonKeys: [],
      keyValueTypes: {},
      parsed: null,
      extracted: null,
      schemaCheck: validateStrictNameEmojiSchema(null),
      sanitized: { ...DEFAULT_FALLBACK_OUTCOME },
      wouldTriggerDustFallback: true,
      dustReason: 'SAFETY_BLOCK',
    };
  }

  if (!rawText) {
    return {
      model,
      candidateCount,
      finishReason,
      promptBlockReason,
      safetyRatings,
      rawText,
      isBlocked: false,
      hadNonJsonWrapper: false,
      extractionStrategy: 'none',
      rawJsonKeys: [],
      keyValueTypes: {},
      parsed: null,
      extracted: null,
      schemaCheck: validateStrictNameEmojiSchema(null),
      sanitized: { ...DEFAULT_FALLBACK_OUTCOME },
      wouldTriggerDustFallback: true,
      dustReason: 'EMPTY_TEXT',
    };
  }

  const extractedPayload = extractGeminiCraftPayload(rawText);
  if (!extractedPayload) {
    return {
      model,
      candidateCount,
      finishReason,
      promptBlockReason,
      safetyRatings,
      rawText,
      isBlocked: false,
      hadNonJsonWrapper: false,
      extractionStrategy: 'none',
      rawJsonKeys: [],
      keyValueTypes: {},
      parsed: null,
      extracted: null,
      schemaCheck: validateStrictNameEmojiSchema(null),
      sanitized: { ...DEFAULT_FALLBACK_OUTCOME },
      wouldTriggerDustFallback: true,
      dustReason: 'UNPARSEABLE_NON_JSON',
    };
  }

  const parsed = extractedPayload.object;
  const { rawJsonKeys, keyValueTypes } = describeJsonKeyTypes(parsed as Record<string, unknown>);
  const hadNonJsonWrapper =
    extractedPayload.strategy !== 'strict-json' || detectNonJsonWrapper(rawText, parsed);
  const schemaCheck = validateStrictNameEmojiSchema(parsed);
  const sanitized = sanitizeCraftOutcome(parsed, pairContext);
  const extracted = sanitized.usedFallback
    ? null
    : {
        name: sanitized.name,
        emoji: sanitized.emoji,
        ...(typeof parsed.meaning === 'string' && parsed.meaning.trim()
          ? { meaning: sanitized.meaning }
          : {}),
      };

  return {
    model,
    candidateCount,
    finishReason,
    promptBlockReason,
    safetyRatings,
    rawText,
    isBlocked: false,
    hadNonJsonWrapper,
    extractionStrategy: extractedPayload.strategy,
    rawJsonKeys,
    keyValueTypes,
    parsed,
    extracted,
    schemaCheck,
    sanitized,
    wouldTriggerDustFallback: sanitized.usedFallback,
    dustReason: sanitized.usedFallback ? 'COMPLIANCE_OR_SCHEMA_REJECTION' : 'NONE',
  };
}

/**
 * Diagnostic server-side utility function that inspects and logs the raw JSON
 * structure returned by Gemini, explicitly handles Markdown/non-JSON wrappers
 * and safety block events, extracts { name, emoji, meaning }, and prevents avoidable Dust fallbacks.
 */
export function inspectAndLogGeminiResponse(
  model: string,
  response: DiagnosticResponseLike | null | undefined,
  logger: DiagnosticLogger = console,
  pairContext?: { first?: string; second?: string }
): GeminiDiagnosticReport {
  const report = diagnoseGeminiPayload(model, response, pairContext);

  const summary = {
    model: report.model,
    candidateCount: report.candidateCount,
    finishReason: report.finishReason,
    promptBlockReason: report.promptBlockReason,
    extractionStrategy: report.extractionStrategy,
    hadNonJsonWrapper: report.hadNonJsonWrapper,
    rawJsonKeys: report.rawJsonKeys,
    keyValueTypes: report.keyValueTypes,
    schemaValid: report.schemaCheck.valid,
    extracted: report.extracted,
    wouldTriggerDustFallback: report.wouldTriggerDustFallback,
    dustReason: report.dustReason,
    rawText: report.rawText,
  };

  if (report.wouldTriggerDustFallback) {
    logger.warn('[Gemini Diagnostic] Response triggered Dust fallback:', summary);
  } else {
    logger.info('[Gemini Diagnostic] Raw structure & {name, emoji, meaning} extraction:', summary);
  }

  return report;
}

export interface DiagnosticSyntheticCase {
  label: string;
  response: DiagnosticResponseLike;
}

export const NON_JSON_AND_BLOCK_DIAGNOSTIC_CASES: readonly DiagnosticSyntheticCase[] = [
  {
    label: 'Strict {name, emoji} JSON',
    response: {
      text: '{"name": "Steam", "emoji": "💨"}',
      candidates: [{ finishReason: 'STOP' }],
    },
  },
  {
    label: 'Markdown ```json fence wrapper',
    response: {
      text: '```json\n{"name": "Glacier", "emoji": "🧊"}\n```',
      candidates: [{ finishReason: 'STOP' }],
    },
  },
  {
    label: 'Prose prefix + suffix wrapper',
    response: {
      text: 'Sure! Here is your result:\n{"name": "Cloud", "emoji": "☁️"}\nEnjoy crafting!',
      candidates: [{ finishReason: 'STOP' }],
    },
  },
  {
    label: 'Markdown key-value list fallback',
    response: {
      text: '- **Name:** Caramel\n- **Emoji:** 🍮',
      candidates: [{ finishReason: 'STOP' }],
    },
  },
  {
    label: 'Nested result wrapper with trailing comma',
    response: {
      text: '```json\n{"result": {"name": "Fondue", "emoji": "🫕",},}\n```',
      candidates: [{ finishReason: 'STOP' }],
    },
  },
  {
    label: 'Legacy {word, emoji} schema mismatch',
    response: {
      text: '{"word": "Steam", "emoji": "💨"}',
      candidates: [{ finishReason: 'STOP' }],
    },
  },
  {
    label: 'Unwrapped conversational prose (triggers Dust)',
    response: {
      text: 'Water and Fire combine to create Steam.',
      candidates: [{ finishReason: 'STOP' }],
    },
  },
  {
    label: 'Prompt feedback SAFETY block (triggers Dust)',
    response: {
      text: '',
      promptFeedback: { blockReason: 'SAFETY' },
      candidates: [],
    },
  },
  {
    label: 'Candidate PROHIBITED_CONTENT finishReason (triggers Dust)',
    response: {
      text: '{"name": "Steam", "emoji": "💨"}',
      candidates: [{ finishReason: 'PROHIBITED_CONTENT' }],
    },
  },
  {
    label: 'Blocked celebrity output (triggers Dust)',
    response: {
      text: '{"name": "Taylor Swift", "emoji": "🎤"}',
      candidates: [{ finishReason: 'STOP' }],
    },
  },
];
