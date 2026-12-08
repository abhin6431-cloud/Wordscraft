import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isModelNotFoundError,
  isQuotaOrRateLimitError,
  isTransientUnavailableError,
  ModelQuotaTracker,
  parseRetryDelayMs,
} from './geminiQuota';

test('isQuotaOrRateLimitError detects 429 and RESOURCE_EXHAUSTED payloads', () => {
  const err429 = new Error(
    '{"error":{"code":429,"message":"You exceeded your current quota","status":"RESOURCE_EXHAUSTED"}}'
  );
  assert.equal(isQuotaOrRateLimitError(err429), true);
  assert.equal(isModelNotFoundError(err429), false);
  assert.equal(isQuotaOrRateLimitError(new Error('Network timeout')), false);
});

test('isModelNotFoundError detects 404 and NOT_FOUND payloads', () => {
  const err404 = new Error('{"error":{"code":404,"status":"NOT_FOUND"}}');
  assert.equal(isModelNotFoundError(err404), true);
  assert.equal(isQuotaOrRateLimitError(err404), false);
  assert.equal(isTransientUnavailableError(err404), false);
});

test('isTransientUnavailableError detects 503 UNAVAILABLE high-demand spikes and structured status codes', () => {
  const err503 = new Error(
    '{"error":{"code":503,"message":"This model is currently experiencing high demand.","status":"UNAVAILABLE"}}'
  );
  assert.equal(isTransientUnavailableError(err503), true);
  assert.equal(isQuotaOrRateLimitError(err503), false);
  assert.equal(isModelNotFoundError(err503), false);

  assert.equal(isTransientUnavailableError({ status: 503, message: 'Service Unavailable' }), true);
  assert.equal(isQuotaOrRateLimitError({ status: 429, message: 'Too many requests' }), true);
  assert.equal(isModelNotFoundError({ status: 404, message: 'Missing model' }), true);
  assert.equal(isTransientUnavailableError(new Error('Invalid argument')), false);
});

test('parseRetryDelayMs extracts retryDelay or retry-in strings with sane bounds', () => {
  const rpcErr = new Error('"retryDelay":"50089s"');
  assert.equal(parseRetryDelayMs(rpcErr), 60 * 60 * 1000);

  const shortErr = new Error('Please retry in 45s.');
  assert.equal(parseRetryDelayMs(shortErr), 60 * 1000);

  const midErr = new Error('Please retry in 3m30s.');
  assert.equal(parseRetryDelayMs(midErr), 210 * 1000);

  const unknownErr = new Error('Rate limited');
  assert.equal(parseRetryDelayMs(unknownErr), 5 * 60 * 1000);
});

test('ModelQuotaTracker rotates off rate-limited models and restores after cooldown', () => {
  const tracker = new ModelQuotaTracker();
  const chain = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'] as const;

  assert.deepEqual(tracker.getAvailableModels(chain, 1000), [
    'gemini-4-hydrogen',
    'gemini-3.1-flash-lite',
  ]);

  tracker.markRateLimited('gemini-4-hydrogen', 120_000, 1000);
  assert.deepEqual(tracker.getAvailableModels(chain, 50_000), ['gemini-3.1-flash-lite']);
  assert.equal(tracker.getCooldownRemainingMs('gemini-4-hydrogen', 50_000), 71_000);

  // Cooldown expires after 121_000
  assert.deepEqual(tracker.getAvailableModels(chain, 122_000), [
    'gemini-4-hydrogen',
    'gemini-3.1-flash-lite',
  ]);

  tracker.markUnavailable('gemini-3.1-flash-lite');
  assert.deepEqual(tracker.getAvailableModels(chain, 122_000), ['gemini-4-hydrogen']);
});

test('ModelQuotaTracker cleanly skips 404 unavailable 2.5 models in deduplicated chain', () => {
  const tracker = new ModelQuotaTracker();
  const craftModel = 'gemini-2.5-flash';
  const fallbackModels = [
    'gemini-2.5-flash',
    'gemini-2.5-flash-lite',
    'gemini-4-hydrogen',
    'gemini-3.1-flash-lite',
  ] as const;
  const chain = Array.from(new Set<string>([craftModel, ...fallbackModels]));

  assert.deepEqual(chain, [
    'gemini-2.5-flash',
    'gemini-2.5-flash-lite',
    'gemini-4-hydrogen',
    'gemini-3.1-flash-lite',
  ]);

  tracker.markUnavailable('gemini-2.5-flash');
  tracker.markUnavailable('gemini-2.5-flash-lite');
  assert.deepEqual(tracker.getAvailableModels(chain, 1000), [
    'gemini-4-hydrogen',
    'gemini-3.1-flash-lite',
  ]);
});
