import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export interface StoredRecipeRecord {
  name: string;
  emoji: string;
  meaning?: string;
  category: string;
  lore: string;
  word?: string;
  source?: string;
}

export function isPoisonedRecipeEntry(pairKey: string, value: unknown): boolean {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return true;
  }
  const rec = value as Record<string, unknown>;
  if (rec.source === 'fallback') {
    return true;
  }
  const normalizedName = typeof rec.name === 'string' ? rec.name.trim().toLowerCase() : '';
  const normalizedWord = typeof rec.word === 'string' ? rec.word.trim().toLowerCase() : '';
  const isLegitDustPair = pairKey === 'earth+wind' || pairKey === 'dirt+wind';
  if ((normalizedName === 'dust' || normalizedWord === 'dust') && !isLegitDustPair) {
    return true;
  }
  return false;
}

export type CacheBackendKind = 'upstash-redis' | 'supabase' | 'disk';

export interface RecipeStore {
  readonly backend: CacheBackendKind;
  loadAll(): Promise<Record<string, StoredRecipeRecord>>;
  get(pairKey: string): Promise<StoredRecipeRecord | null>;
  set(pairKey: string, value: StoredRecipeRecord): Promise<void>;
  deleteKeys(pairKeys: string[]): Promise<void>;
}

const CLOUD_TIMEOUT_MS = 5000;
const REDIS_HASH_KEY = 'ai_craft:recipes';
const SUPABASE_TABLE = 'craft_recipes';

async function cloudFetch(
  url: string,
  init: RequestInit,
  fetchImpl: typeof fetch
): Promise<globalThis.Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CLOUD_TIMEOUT_MS);
  try {
    return await fetchImpl(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export function detectCloudBackend(
  env: Record<string, string | undefined> = process.env
): CacheBackendKind {
  if (env.UPSTASH_REDIS_REST_URL?.trim() && env.UPSTASH_REDIS_REST_TOKEN?.trim()) {
    return 'upstash-redis';
  }
  if (env.SUPABASE_URL?.trim() && env.SUPABASE_SERVICE_ROLE_KEY?.trim()) {
    return 'supabase';
  }
  return 'disk';
}

export function createRecipeStore(options?: {
  env?: Record<string, string | undefined>;
  fetchImpl?: typeof fetch;
  dataDir?: string;
}): RecipeStore {
  const env = options?.env ?? process.env;
  const fetchImpl = options?.fetchImpl ?? fetch;
  const isServerless = Boolean(env.VERCEL || env.AWS_LAMBDA_FUNCTION_NAME);
  const dataDir =
    options?.dataDir ??
    (isServerless ? path.join(os.tmpdir(), 'ai-craft-cache') : path.join(process.cwd(), 'data'));
  const cacheFile = path.join(dataDir, 'recipe-cache.json');
  const tempFile = path.join(dataDir, 'recipe-cache.tmp.json');

  const backend = detectCloudBackend(env);
  const upstashUrl = env.UPSTASH_REDIS_REST_URL?.trim().replace(/\/+$/, '') ?? '';
  const upstashToken = env.UPSTASH_REDIS_REST_TOKEN?.trim() ?? '';
  const supabaseUrl = env.SUPABASE_URL?.trim().replace(/\/+$/, '') ?? '';
  const supabaseKey = env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? '';

  const memoryMirror = new Map<string, StoredRecipeRecord>();

  const readDisk = (): Record<string, StoredRecipeRecord> => {
    try {
      if (!fs.existsSync(cacheFile)) return {};
      const raw = fs.readFileSync(cacheFile, 'utf8');
      if (!raw.trim()) return {};
      const parsed = JSON.parse(raw) as Record<string, StoredRecipeRecord>;
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  };

  const writeDisk = (): void => {
    try {
      fs.mkdirSync(dataDir, { recursive: true });
      const serialized = JSON.stringify(Object.fromEntries(memoryMirror), null, 2);
      fs.writeFileSync(tempFile, serialized, 'utf8');
      fs.renameSync(tempFile, cacheFile);
    } catch {
      // Non-fatal persistence fallback
    }
  };

  return {
    backend,

    async loadAll(): Promise<Record<string, StoredRecipeRecord>> {
      const sanitizeAndPurge = async (
        rawEntries: Record<string, StoredRecipeRecord>,
        remoteDelete: (keys: string[]) => Promise<void>
      ): Promise<Record<string, StoredRecipeRecord>> => {
        const clean: Record<string, StoredRecipeRecord> = {};
        const poisonedKeys: string[] = [];

        for (const [k, v] of Object.entries(rawEntries)) {
          if (isPoisonedRecipeEntry(k, v)) {
            poisonedKeys.push(k);
          } else {
            clean[k] = v;
            memoryMirror.set(k, v);
          }
        }

        if (poisonedKeys.length > 0) {
          console.warn(
            `[RecipeStore] Purged ${poisonedKeys.length} poisoned Dust/fallback entries from ${backend} cache.`
          );
          await remoteDelete(poisonedKeys);
        }
        return clean;
      };

      const deleteRemoteOrDisk = async (keys: string[]): Promise<void> => {
        if (keys.length === 0) return;
        for (const k of keys) {
          memoryMirror.delete(k);
        }
        if (backend === 'upstash-redis') {
          try {
            await cloudFetch(
              `${upstashUrl}/hdel/${encodeURIComponent(REDIS_HASH_KEY)}/${keys
                .map((k) => encodeURIComponent(k))
                .join('/')}`,
              {
                method: 'POST',
                headers: { Authorization: `Bearer ${upstashToken}` },
              },
              fetchImpl
            );
            return;
          } catch {
            // Fall through cleanly
          }
        }
        if (backend === 'supabase') {
          try {
            for (const k of keys) {
              await cloudFetch(
                `${supabaseUrl}/rest/v1/${SUPABASE_TABLE}?pair_key=eq.${encodeURIComponent(k)}`,
                {
                  method: 'DELETE',
                  headers: {
                    apikey: supabaseKey,
                    Authorization: `Bearer ${supabaseKey}`,
                  },
                },
                fetchImpl
              );
            }
            return;
          } catch {
            // Fall through cleanly
          }
        }
        writeDisk();
      };

      if (backend === 'upstash-redis') {
        try {
          const res = await cloudFetch(
            `${upstashUrl}/hgetall/${encodeURIComponent(REDIS_HASH_KEY)}`,
            {
              method: 'GET',
              headers: { Authorization: `Bearer ${upstashToken}` },
            },
            fetchImpl
          );
          if (res.ok) {
            const payload = (await res.json()) as { result?: unknown };
            const out: Record<string, StoredRecipeRecord> = {};
            const arr = Array.isArray(payload.result) ? payload.result : [];
            for (let i = 0; i + 1 < arr.length; i += 2) {
              const k = String(arr[i]);
              try {
                const parsed = JSON.parse(String(arr[i + 1])) as StoredRecipeRecord;
                if (parsed && typeof parsed.name === 'string') {
                  out[k] = parsed;
                }
              } catch {
                // Skip malformed entry
              }
            }
            return sanitizeAndPurge(out, deleteRemoteOrDisk);
          }
        } catch {
          // Fall back cleanly to disk cache on transient cloud outage
        }
      }

      if (backend === 'supabase') {
        try {
          const res = await cloudFetch(
            `${supabaseUrl}/rest/v1/${SUPABASE_TABLE}?select=pair_key,payload`,
            {
              method: 'GET',
              headers: {
                apikey: supabaseKey,
                Authorization: `Bearer ${supabaseKey}`,
              },
            },
            fetchImpl
          );
          if (res.ok) {
            const rows = (await res.json()) as Array<{
              pair_key?: string;
              payload?: StoredRecipeRecord;
            }>;
            const out: Record<string, StoredRecipeRecord> = {};
            if (Array.isArray(rows)) {
              for (const row of rows) {
                if (row?.pair_key && row?.payload && typeof row.payload.name === 'string') {
                  out[row.pair_key] = row.payload;
                }
              }
            }
            return sanitizeAndPurge(out, deleteRemoteOrDisk);
          }
        } catch {
          // Fall back cleanly to disk cache on transient cloud outage
        }
      }

      const diskData = readDisk();
      return sanitizeAndPurge(diskData, deleteRemoteOrDisk);
    },

    async get(pairKey: string): Promise<StoredRecipeRecord | null> {
      const mirrored = memoryMirror.get(pairKey);
      if (mirrored) {
        if (
          isPoisonedRecipeEntry(pairKey, mirrored) ||
          mirrored.name === 'Dust' ||
          mirrored.source === 'fallback'
        ) {
          memoryMirror.delete(pairKey);
          return null;
        }
        return mirrored;
      }

      if (backend === 'upstash-redis') {
        try {
          const res = await cloudFetch(
            `${upstashUrl}/hget/${encodeURIComponent(REDIS_HASH_KEY)}/${encodeURIComponent(pairKey)}`,
            {
              method: 'GET',
              headers: { Authorization: `Bearer ${upstashToken}` },
            },
            fetchImpl
          );
          if (res.ok) {
            const payload = (await res.json()) as { result?: unknown };
            if (typeof payload.result === 'string' && payload.result.trim()) {
              const parsed = JSON.parse(payload.result) as StoredRecipeRecord;
              if (
                !isPoisonedRecipeEntry(pairKey, parsed) &&
                parsed.name !== 'Dust' &&
                parsed.source !== 'fallback'
              ) {
                memoryMirror.set(pairKey, parsed);
                return parsed;
              }
            }
          }
        } catch {
          // Fall back cleanly to disk lookup
        }
      }

      if (backend === 'supabase') {
        try {
          const res = await cloudFetch(
            `${supabaseUrl}/rest/v1/${SUPABASE_TABLE}?pair_key=eq.${encodeURIComponent(pairKey)}&select=payload`,
            {
              method: 'GET',
              headers: {
                apikey: supabaseKey,
                Authorization: `Bearer ${supabaseKey}`,
              },
            },
            fetchImpl
          );
          if (res.ok) {
            const rows = (await res.json()) as Array<{ payload?: StoredRecipeRecord }>;
            const rowPayload = Array.isArray(rows) ? rows[0]?.payload : undefined;
            if (
              rowPayload &&
              !isPoisonedRecipeEntry(pairKey, rowPayload) &&
              rowPayload.name !== 'Dust' &&
              rowPayload.source !== 'fallback'
            ) {
              memoryMirror.set(pairKey, rowPayload);
              return rowPayload;
            }
          }
        } catch {
          // Fall back cleanly to disk lookup
        }
      }

      const diskData = readDisk();
      const diskEntry = diskData[pairKey];
      if (
        !diskEntry ||
        isPoisonedRecipeEntry(pairKey, diskEntry) ||
        diskEntry.name === 'Dust' ||
        diskEntry.source === 'fallback'
      ) {
        return null;
      }
      memoryMirror.set(pairKey, diskEntry);
      return diskEntry;
    },

    async set(pairKey: string, value: StoredRecipeRecord): Promise<void> {
      if (isPoisonedRecipeEntry(pairKey, value)) {
        return;
      }
      memoryMirror.set(pairKey, value);

      if (backend === 'upstash-redis') {
        try {
          await cloudFetch(
            `${upstashUrl}/hset/${encodeURIComponent(REDIS_HASH_KEY)}/${encodeURIComponent(pairKey)}`,
            {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${upstashToken}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify(JSON.stringify(value)),
            },
            fetchImpl
          );
          return;
        } catch {
          // Non-fatal fallback to disk mirror
        }
      }

      if (backend === 'supabase') {
        try {
          await cloudFetch(
            `${supabaseUrl}/rest/v1/${SUPABASE_TABLE}`,
            {
              method: 'POST',
              headers: {
                apikey: supabaseKey,
                Authorization: `Bearer ${supabaseKey}`,
                'Content-Type': 'application/json',
                Prefer: 'resolution=merge-duplicates',
              },
              body: JSON.stringify({
                pair_key: pairKey,
                payload: value,
              }),
            },
            fetchImpl
          );
          return;
        } catch {
          // Non-fatal fallback to disk mirror
        }
      }

      writeDisk();
    },

    async deleteKeys(pairKeys: string[]): Promise<void> {
      if (pairKeys.length === 0) return;
      for (const k of pairKeys) {
        memoryMirror.delete(k);
      }

      if (backend === 'upstash-redis') {
        try {
          await cloudFetch(
            `${upstashUrl}/hdel/${encodeURIComponent(REDIS_HASH_KEY)}/${pairKeys
              .map((k) => encodeURIComponent(k))
              .join('/')}`,
            {
              method: 'POST',
              headers: { Authorization: `Bearer ${upstashToken}` },
            },
            fetchImpl
          );
          return;
        } catch {
          // Fallback
        }
      }

      if (backend === 'supabase') {
        try {
          for (const k of pairKeys) {
            await cloudFetch(
              `${supabaseUrl}/rest/v1/${SUPABASE_TABLE}?pair_key=eq.${encodeURIComponent(k)}`,
              {
                method: 'DELETE',
                headers: {
                  apikey: supabaseKey,
                  Authorization: `Bearer ${supabaseKey}`,
                },
              },
              fetchImpl
            );
          }
          return;
        } catch {
          // Fallback
        }
      }

      writeDisk();
    },
  };
}
