import test from 'node:test';
import assert from 'node:assert/strict';
import {
  diagnoseGeminiPayload,
  inspectAndLogGeminiResponse,
  NON_JSON_AND_BLOCK_DIAGNOSTIC_CASES,
  validateStrictNameEmojiSchema,
} from './geminiDiagnostic';

test('validateStrictNameEmojiSchema enforces non-empty {name: string, emoji: string}', () => {
  assert.deepEqual(validateStrictNameEmojiSchema({ name: 'Steam', emoji: '💨' }), {
    valid: true,
    missingKeys: [],
    nameType: 'string',
    emojiType: 'string',
  });

  const legacyWord = validateStrictNameEmojiSchema({ word: 'Steam', emoji: '💨' });
  assert.equal(legacyWord.valid, false);
  assert.deepEqual(legacyWord.missingKeys, ['name']);
  assert.equal(legacyWord.nameType, 'undefined');
});

test('diagnoseGeminiPayload recovers markdown and prose-wrapped JSON while classifying Dust triggers', () => {
  const fenced = diagnoseGeminiPayload('gemini-2.5-flash', {
    text: '```json\n{"name": "Glacier", "emoji": "🧊"}\n```',
    candidates: [{ finishReason: 'STOP' }],
  });
  assert.equal(fenced.hadNonJsonWrapper, true);
  assert.equal(fenced.extractionStrategy, 'markdown-code-fence');
  assert.deepEqual(fenced.rawJsonKeys, ['name', 'emoji']);
  assert.equal(fenced.schemaCheck.valid, true);
  assert.equal(fenced.wouldTriggerDustFallback, false);
  assert.deepEqual(fenced.extracted, { name: 'Glacier', emoji: '🧊' });
  assert.equal(fenced.dustReason, 'NONE');

  const markdownKv = diagnoseGeminiPayload('gemini-2.5-flash', {
    text: '- **Name:** Caramel\n- **Emoji:** 🍮',
    candidates: [{ finishReason: 'STOP' }],
  });
  assert.equal(markdownKv.extractionStrategy, 'markdown-key-value');
  assert.equal(markdownKv.wouldTriggerDustFallback, false);
  assert.deepEqual(markdownKv.extracted, { name: 'Caramel', emoji: '🍮' });

  const nestedTrailing = diagnoseGeminiPayload('gemini-2.5-flash', {
    text: 'Here is the craft: {"result": {"name": "Fondue", "emoji": "🫕",},} Done!',
    candidates: [{ finishReason: 'STOP' }],
  });
  assert.equal(nestedTrailing.wouldTriggerDustFallback, false);
  assert.deepEqual(nestedTrailing.extracted, { name: 'Fondue', emoji: '🫕' });

  const proseOnly = diagnoseGeminiPayload('gemini-2.5-flash', {
    text: 'Water and Fire combine to create Steam.',
    candidates: [{ finishReason: 'STOP' }],
  });
  assert.equal(proseOnly.wouldTriggerDustFallback, true);
  assert.equal(proseOnly.dustReason, 'UNPARSEABLE_NON_JSON');

  const safetyBlocked = diagnoseGeminiPayload('gemini-2.5-flash', {
    text: '',
    promptFeedback: { blockReason: 'SAFETY' },
    candidates: [],
  });
  assert.equal(safetyBlocked.isBlocked, true);
  assert.equal(safetyBlocked.wouldTriggerDustFallback, true);
  assert.equal(safetyBlocked.dustReason, 'SAFETY_BLOCK');

  const prohibitedCandidate = diagnoseGeminiPayload('gemini-2.5-flash', {
    text: '{"name": "Steam", "emoji": "💨"}',
    candidates: [{ finishReason: 'PROHIBITED_CONTENT' }],
  });
  assert.equal(prohibitedCandidate.isBlocked, true);
  assert.equal(prohibitedCandidate.wouldTriggerDustFallback, true);
  assert.equal(prohibitedCandidate.dustReason, 'SAFETY_BLOCK');

  assert.equal(NON_JSON_AND_BLOCK_DIAGNOSTIC_CASES.length, 10);
});

test('inspectAndLogGeminiResponse logs structured diagnostics via info on extraction and warn on Dust fallback', () => {
  const infoCalls: unknown[][] = [];
  const warnCalls: unknown[][] = [];
  const logger = {
    info: (...args: unknown[]) => infoCalls.push(args),
    warn: (...args: unknown[]) => warnCalls.push(args),
  };

  const okReport = inspectAndLogGeminiResponse(
    'gemini-2.5-flash',
    {
      text: '```json\n{"name": "Amber", "emoji": "🟠"}\n```',
      candidates: [{ finishReason: 'STOP' }],
    },
    logger
  );
  assert.equal(okReport.wouldTriggerDustFallback, false);
  assert.deepEqual(okReport.extracted, { name: 'Amber', emoji: '🟠' });
  assert.equal(infoCalls.length, 1);
  assert.equal(warnCalls.length, 0);

  const fallbackReport = inspectAndLogGeminiResponse(
    'gemini-2.5-flash',
    {
      text: 'Sorry, cannot generate that.',
      candidates: [{ finishReason: 'SAFETY' }],
    },
    logger
  );
  assert.equal(fallbackReport.wouldTriggerDustFallback, true);
  assert.equal(warnCalls.length, 1);
});
