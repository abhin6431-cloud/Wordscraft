import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HarmBlockThreshold,
  HarmCategory,
  ThinkingLevel,
  type Schema,
} from '@google/genai';
import {
  buildGeminiCraftConfig,
  buildGeminiWordChainConfig,
  GEMINI_CRAFT_TEMPERATURE,
  WORD_CHAIN_TEMPERATURE,
} from './geminiCraftConfig';

test('buildGeminiCraftConfig uses BLOCK_ONLY_HIGH for Harassment and Dangerous Content while keeping strict Hate/Explicit thresholds', () => {
  const config = buildGeminiCraftConfig('gemini-2.5-flash');
  const byCategory = new Map(
    (config.safetySettings ?? []).map((entry) => [entry.category, entry.threshold])
  );

  assert.equal(
    byCategory.get(HarmCategory.HARM_CATEGORY_HATE_SPEECH),
    HarmBlockThreshold.BLOCK_LOW_AND_ABOVE
  );
  assert.equal(
    byCategory.get(HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT),
    HarmBlockThreshold.BLOCK_LOW_AND_ABOVE
  );
  assert.equal(
    byCategory.get(HarmCategory.HARM_CATEGORY_HARASSMENT),
    HarmBlockThreshold.BLOCK_ONLY_HIGH
  );
  assert.equal(
    byCategory.get(HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT),
    HarmBlockThreshold.BLOCK_ONLY_HIGH
  );
});

test('buildGeminiCraftConfig includes temperature 0.65 for standard models and LOW thinking for gemini-4-hydrogen without deprecated sampling params', () => {
  const controller = new AbortController();

  const standardConfig = buildGeminiCraftConfig('gemini-2.5-flash', controller.signal);
  const schema = standardConfig.responseSchema as Schema;
  assert.equal(standardConfig.temperature, GEMINI_CRAFT_TEMPERATURE);
  assert.equal(standardConfig.abortSignal, controller.signal);
  assert.equal(standardConfig.responseMimeType, 'application/json');
  assert.deepEqual(schema.required, ['name', 'emoji', 'meaning']);
  assert.equal(
    schema.properties?.name?.description,
    '1 to 2 words in Title Case representing the combined concept. Never return Dust.'
  );
  assert.equal(
    schema.properties?.emoji?.description,
    'A single Unicode emoji matching the concept.'
  );
  assert.ok(schema.properties?.meaning?.description?.includes('15 words'));

  const hydrogenConfig = buildGeminiCraftConfig('gemini-4-hydrogen', controller.signal);
  assert.equal(hydrogenConfig.temperature, undefined);
  assert.equal(hydrogenConfig.thinkingConfig?.thinkingLevel, ThinkingLevel.LOW);
  assert.equal(hydrogenConfig.abortSignal, controller.signal);
});

test('buildGeminiWordChainConfig defines strict 9-field Word Chain JSON schema and model-aware options', () => {
  const config = buildGeminiWordChainConfig('gemini-2.5-flash');
  const schema = config.responseSchema as Schema;
  assert.equal(config.responseMimeType, 'application/json');
  assert.equal(config.temperature, WORD_CHAIN_TEMPERATURE);
  assert.equal(config.temperature, 0.7);
  assert.deepEqual(schema.required, [
    'isValid',
    'errorType',
    'suggestedSpelling',
    'feedbackMessage',
    'playerWordMeaning',
    'aiReplyWord',
    'aiReplyEmoji',
    'aiReplyMeaning',
    'aiReactionTaunt',
  ]);
  assert.ok(schema.properties?.isValid);
  assert.ok(schema.properties?.errorType);
  assert.ok(schema.properties?.suggestedSpelling);
  assert.ok(schema.properties?.feedbackMessage);
  assert.ok(schema.properties?.playerWordMeaning);
  assert.ok(schema.properties?.aiReplyWord);
  assert.ok(schema.properties?.aiReplyEmoji);
  assert.ok(schema.properties?.aiReplyMeaning);
  assert.ok(schema.properties?.aiReactionTaunt);

  const hydrogenConfig = buildGeminiWordChainConfig('gemini-4-hydrogen');
  assert.equal(hydrogenConfig.temperature, undefined);
  assert.equal(hydrogenConfig.thinkingConfig?.thinkingLevel, ThinkingLevel.LOW);
});
