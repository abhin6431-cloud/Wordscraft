import test from 'node:test';
import assert from 'node:assert/strict';
import {
  fetchWithTimeout,
  isDeviceOnline,
  NetworkGuardError,
} from './networkGuard';

test('isDeviceOnline accurately reads navigator state with safe fallback', () => {
  assert.equal(isDeviceOnline({ onLine: false }), false);
  assert.equal(isDeviceOnline({ onLine: true }), true);
  assert.equal(isDeviceOnline(null), true);
});

test('fetchWithTimeout fails fast with OFFLINE without invoking fetch when offline', async () => {
  let called = false;
  const mockFetch = (async () => {
    called = true;
    return new Response('{}', { status: 200 });
  }) as typeof fetch;

  await assert.rejects(
    () => fetchWithTimeout('/api/combine', { method: 'POST' }, mockFetch, { onLine: false }),
    (err: unknown) => err instanceof NetworkGuardError && err.code === 'OFFLINE'
  );
  assert.equal(called, false);
});

test('fetchWithTimeout aborts stalled requests and throws TIMEOUT instead of hanging', async () => {
  const hangingFetch = ((_url: string, init?: RequestInit) =>
    new Promise((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => {
        const abortErr = new Error('Aborted');
        abortErr.name = 'AbortError';
        reject(abortErr);
      });
    })) as typeof fetch;

  await assert.rejects(
    () =>
      fetchWithTimeout('/api/combine', { method: 'POST', timeoutMs: 25 }, hangingFetch, {
        onLine: true,
      }),
    (err: unknown) => err instanceof NetworkGuardError && err.code === 'TIMEOUT'
  );
});
