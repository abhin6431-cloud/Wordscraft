import 'dotenv/config';
import { GoogleGenAI } from '@google/genai';
import { buildZeroPiiCraftPrompt } from './src/game/craftCompliance.ts';
import { buildGeminiCraftConfig } from './src/server/geminiCraftConfig.ts';
import {
  diagnoseGeminiPayload,
  inspectAndLogGeminiResponse,
  NON_JSON_AND_BLOCK_DIAGNOSTIC_CASES,
} from './src/server/geminiDiagnostic.ts';
import {
  extractErrorMessage,
  isModelNotFoundError,
  isQuotaOrRateLimitError,
} from './src/server/geminiQuota.ts';

interface CliOptions {
  first: string;
  second: string;
  models: string[];
  runSynthetic: boolean;
}

function parseCliArgs(argv: string[]): CliOptions {
  const positional: string[] = [];
  let requestedModel: string | null = null;
  let runSynthetic = true;

  for (const arg of argv) {
    if (arg.startsWith('--model=')) {
      requestedModel = arg.slice('--model='.length).trim();
    } else if (arg === '--live-only') {
      runSynthetic = false;
    } else if (!arg.startsWith('--')) {
      positional.push(arg);
    }
  }

  return {
    first: positional[0] || 'Water',
    second: positional[1] || 'Fire',
    models: requestedModel
      ? [requestedModel]
      : [
          'gemini-2.5-flash',
          'gemini-2.5-flash-lite',
          'gemini-4-hydrogen',
          'gemini-3.1-flash-lite',
        ],
    runSynthetic,
  };
}

function runSyntheticDiagnostics(): void {
  console.log('\n=== 1. Non-JSON Wrapper & Block-Event Diagnostic Matrix ===');
  for (const sample of NON_JSON_AND_BLOCK_DIAGNOSTIC_CASES) {
    const report = diagnoseGeminiPayload('synthetic-probe', sample.response);
    console.log(`\n[${sample.label}]`);
    console.log({
      rawText: report.rawText,
      extractionStrategy: report.extractionStrategy,
      rawJsonKeys: report.rawJsonKeys,
      keyValueTypes: report.keyValueTypes,
      isBlocked: report.isBlocked,
      finishReason: report.finishReason,
      promptBlockReason: report.promptBlockReason,
      hadNonJsonWrapper: report.hadNonJsonWrapper,
      schemaCheck: report.schemaCheck,
      extracted: report.extracted,
      sanitized: { name: report.sanitized.name, emoji: report.sanitized.emoji },
      wouldTriggerDustFallback: report.wouldTriggerDustFallback,
      dustReason: report.dustReason,
    });
  }
}

async function probeLiveModel(
  ai: GoogleGenAI,
  model: string,
  first: string,
  second: string
): Promise<void> {
  const prompt = buildZeroPiiCraftPrompt(first, second);
  console.log(`\n--- Probing model: ${model} | prompt: ${prompt} ---`);

  try {
    const response = await ai.models.generateContent({
      model,
      contents: prompt,
      config: buildGeminiCraftConfig(model),
    });

    const report = inspectAndLogGeminiResponse(model, {
      text: response.text ?? '',
      promptFeedback: response.promptFeedback,
      candidates: response.candidates,
    });

    console.log('[Raw Gemini SDK Metadata]', {
      model: report.model,
      safetyRatings: report.safetyRatings,
      schemaCheck: report.schemaCheck,
      extracted: report.extracted,
      sanitizedOutcome: {
        name: report.sanitized.name,
        emoji: report.sanitized.emoji,
        category: report.sanitized.category,
      },
    });
  } catch (err) {
    const message = extractErrorMessage(err);
    const kind = isModelNotFoundError(err)
      ? '404_MODEL_NOT_FOUND'
      : isQuotaOrRateLimitError(err)
        ? '429_QUOTA_EXHAUSTED'
        : 'SDK_ERROR';

    console.warn(`[Model Probe Error: ${kind}]`, {
      model,
      message,
    });
  }
}

async function main(): Promise<void> {
  const options = parseCliArgs(process.argv.slice(2));

  console.log('=== AI Craft Gemini Response Diagnostic ===');
  console.log({
    pair: `${options.first} + ${options.second}`,
    modelsToProbe: options.models,
    apiKeyConfigured: Boolean(
      process.env.GEMINI_API_KEY?.trim() &&
        process.env.GEMINI_API_KEY.trim() !== 'MY_GEMINI_API_KEY'
    ),
  });

  if (options.runSynthetic) {
    runSyntheticDiagnostics();
  }

  console.log('\n=== 2. Live Gemini API Model Probes ===');
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    console.warn(
      'GEMINI_API_KEY is not set in this shell environment; skipping live API probes. ' +
        'Set GEMINI_API_KEY in .env or pass it inline to probe live responses.'
    );
    return;
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  for (const model of options.models) {
    await probeLiveModel(ai, model, options.first, options.second);
  }
}

void main();
