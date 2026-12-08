export function extractErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  try {
    return JSON.stringify(error);
  } catch {
    return String(error);
  }
}

function extractErrorStatus(error: unknown): number | null {
  if (error && typeof error === 'object') {
    const rec = error as { status?: unknown; code?: unknown };
    if (typeof rec.status === 'number' && Number.isFinite(rec.status)) {
      return rec.status;
    }
    if (typeof rec.code === 'number' && Number.isFinite(rec.code)) {
      return rec.code;
    }
  }
  return null;
}

export function isQuotaOrRateLimitError(error: unknown): boolean {
  if (extractErrorStatus(error) === 429) return true;
  const msg = extractErrorMessage(error);
  if (!msg) return false;
  return (
    /\b429\b/.test(msg) ||
    /RESOURCE_EXHAUSTED/i.test(msg) ||
    /quota exceeded/i.test(msg) ||
    /rate[- ]?limit/i.test(msg)
  );
}

export function isModelNotFoundError(error: unknown): boolean {
  if (extractErrorStatus(error) === 404) return true;
  const msg = extractErrorMessage(error);
  if (!msg) return false;
  return /\b404\b/.test(msg) || /NOT_FOUND/i.test(msg);
}

export function isTransientUnavailableError(error: unknown): boolean {
  const status = extractErrorStatus(error);
  if (status === 500 || status === 502 || status === 503 || status === 504) {
    return true;
  }
  const msg = extractErrorMessage(error);
  if (!msg) return false;
  return (
    /\b50[0234]\b/.test(msg) ||
    /\bUNAVAILABLE\b/i.test(msg) ||
    /high demand/i.test(msg) ||
    /overloaded/i.test(msg) ||
    /temporarily unavailable/i.test(msg) ||
    /ECONNRESET|ETIMEDOUT|fetch failed/i.test(msg)
  );
}

/**
 * Parses RetryInfo / retryDelay strings (e.g. "50089s", "42.5s", "13h54m49s")
 * into milliseconds, bounded cleanly for in-memory model cooldowns.
 */
export function parseRetryDelayMs(
  error: unknown,
  fallbackMs = 5 * 60 * 1000,
  minMs = 60 * 1000,
  maxMs = 60 * 60 * 1000
): number {
  const msg = extractErrorMessage(error);
  const secondsMatch = msg.match(/"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"/i);
  if (secondsMatch) {
    const parsedMs = Math.round(Number(secondsMatch[1]) * 1000);
    if (Number.isFinite(parsedMs) && parsedMs > 0) {
      return Math.min(Math.max(parsedMs, minMs), maxMs);
    }
  }

  const hmsMatch = msg.match(/retry in\s+(?:(\d+)h)?(?:(\d+)m)?(\d+(?:\.\d+)?)s/i);
  if (hmsMatch) {
    const hours = Number(hmsMatch[1] ?? 0);
    const minutes = Number(hmsMatch[2] ?? 0);
    const seconds = Number(hmsMatch[3] ?? 0);
    const totalMs = Math.round((hours * 3600 + minutes * 60 + seconds) * 1000);
    if (Number.isFinite(totalMs) && totalMs > 0) {
      return Math.min(Math.max(totalMs, minMs), maxMs);
    }
  }

  return fallbackMs;
}

export class ModelQuotaTracker {
  private cooldownUntil = new Map<string, number>();
  private unavailableModels = new Set<string>();

  markRateLimited(model: string, retryDelayMs: number, nowMs = Date.now()): void {
    const safeDelay = Number.isFinite(retryDelayMs) && retryDelayMs > 0 ? retryDelayMs : 60_000;
    this.cooldownUntil.set(model, nowMs + safeDelay);
  }

  markUnavailable(model: string): void {
    this.unavailableModels.add(model);
  }

  isAvailable(model: string, nowMs = Date.now()): boolean {
    if (this.unavailableModels.has(model)) return false;
    const until = this.cooldownUntil.get(model);
    if (until === undefined) return true;
    if (nowMs >= until) {
      this.cooldownUntil.delete(model);
      return true;
    }
    return false;
  }

  getAvailableModels(chain: readonly string[], nowMs = Date.now()): string[] {
    return chain.filter((model) => this.isAvailable(model, nowMs));
  }

  getCooldownRemainingMs(model: string, nowMs = Date.now()): number {
    const until = this.cooldownUntil.get(model);
    if (until === undefined) return 0;
    return Math.max(0, until - nowMs);
  }
}
