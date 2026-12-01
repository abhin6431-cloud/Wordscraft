export class NetworkGuardError extends Error {
  readonly code: 'OFFLINE' | 'TIMEOUT' | 'NETWORK';

  constructor(code: 'OFFLINE' | 'TIMEOUT' | 'NETWORK', message: string) {
    super(message);
    this.name = 'NetworkGuardError';
    this.code = code;
  }
}

export function isDeviceOnline(nav?: { onLine?: boolean } | null): boolean {
  const target =
    nav !== undefined
      ? nav
      : typeof navigator !== 'undefined'
        ? navigator
        : null;
  if (!target || typeof target.onLine !== 'boolean') {
    return true;
  }
  return target.onLine;
}

export interface FetchWithTimeoutOptions extends RequestInit {
  timeoutMs?: number;
}

export async function fetchWithTimeout(
  input: string,
  options: FetchWithTimeoutOptions = {},
  fetchImpl: typeof fetch = fetch,
  nav?: { onLine?: boolean } | null
): Promise<globalThis.Response> {
  if (!isDeviceOnline(nav)) {
    throw new NetworkGuardError(
      'OFFLINE',
      'You are currently offline. Previously discovered recipes remain playable, or reconnect to discover new elements.'
    );
  }

  const { timeoutMs = 9000, signal: externalSignal, ...fetchInit } = options;
  const controller = new AbortController();
  let timedOut = false;

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    return await fetchImpl(input, {
      ...fetchInit,
      signal: controller.signal,
    });
  } catch (err) {
    if (err instanceof NetworkGuardError) {
      throw err;
    }
    if (timedOut || (err instanceof Error && err.name === 'AbortError')) {
      throw new NetworkGuardError(
        'TIMEOUT',
        'Synthesis request timed out. Check your internet connection and try again.'
      );
    }
    throw new NetworkGuardError(
      'NETWORK',
      'Unable to reach the crafting server. Check your internet connection.'
    );
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}
