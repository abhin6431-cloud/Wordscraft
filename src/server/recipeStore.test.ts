import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  createRecipeStore,
  detectCloudBackend,
  isPoisonedRecipeEntry,
  type StoredRecipeRecord,
} from './recipeStore';

test('detectCloudBackend prioritizes Upstash Redis, then Supabase, then disk fallback', () => {
  assert.equal(detectCloudBackend({}), 'disk');
  assert.equal(
    detectCloudBackend({
      SUPABASE_URL: 'https://proj.supabase.co',
      SUPABASE_SERVICE_ROLE_KEY: 'service-key',
    }),
    'supabase'
  );
  assert.equal(
    detectCloudBackend({
      UPSTASH_REDIS_REST_URL: 'https://redis.upstash.io',
      UPSTASH_REDIS_REST_TOKEN: 'token-123',
      SUPABASE_URL: 'https://proj.supabase.co',
      SUPABASE_SERVICE_ROLE_KEY: 'service-key',
    }),
    'upstash-redis'
  );
});

test('disk recipeStore persists, loads, and deletes records atomically', async () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-craft-store-'));
  try {
    const store = createRecipeStore({ env: {}, dataDir: tempDir });
    assert.equal(store.backend, 'disk');

    const pizza: StoredRecipeRecord = {
      name: 'Pizza',
      emoji: '🍕',
      category: 'Culinary',
      lore: 'Bubbling melted cheese atop wood-fired crust.',
    };
    await store.set('cheese+flatbread', pizza);

    const storeReloaded = createRecipeStore({ env: {}, dataDir: tempDir });
    const loaded = await storeReloaded.loadAll();
    assert.deepEqual(loaded['cheese+flatbread'], pizza);

    await storeReloaded.deleteKeys(['cheese+flatbread']);
    const afterDelete = await createRecipeStore({ env: {}, dataDir: tempDir }).loadAll();
    assert.equal(afterDelete['cheese+flatbread'], undefined);
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test('upstash-redis recipeStore dispatches REST hgetall, hset, and hdel requests', async () => {
  const calls: Array<{ url: string; method: string; body?: string }> = [];
  const sample: StoredRecipeRecord = {
    name: 'Unicorn',
    emoji: '🦄',
    category: 'Milestone',
    lore: 'Breakout product.',
  };

  const mockFetch: typeof fetch = async (input, init) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    calls.push({ url, method, body: typeof init?.body === 'string' ? init.body : undefined });

    if (url.includes('/hgetall/')) {
      return new Response(
        JSON.stringify({ result: ['app+money', JSON.stringify(sample)] }),
        { status: 200 }
      );
    }
    return new Response(JSON.stringify({ result: 1 }), { status: 200 });
  };

  const store = createRecipeStore({
    env: {
      UPSTASH_REDIS_REST_URL: 'https://demo.upstash.io/',
      UPSTASH_REDIS_REST_TOKEN: 'secret-token',
    },
    fetchImpl: mockFetch,
  });
  assert.equal(store.backend, 'upstash-redis');

  const loaded = await store.loadAll();
  assert.deepEqual(loaded['app+money'], sample);

  await store.set('code+coffee', {
    name: 'App',
    emoji: '📱',
    category: 'Product',
    lore: 'Mobile app.',
  });
  await store.deleteKeys(['app+money']);

  assert.equal(calls.length, 3);
  assert.match(calls[0].url, /^https:\/\/demo\.upstash\.io\/hgetall\//);
  assert.match(calls[1].url, /^https:\/\/demo\.upstash\.io\/hset\/.*\/code%2Bcoffee$/);
  assert.match(calls[2].url, /^https:\/\/demo\.upstash\.io\/hdel\/.*\/app%2Bmoney$/);
});

test('supabase recipeStore dispatches PostgREST GET, POST upsert, and DELETE requests', async () => {
  const calls: Array<{ url: string; method: string; body?: string }> = [];
  const sample: StoredRecipeRecord = {
    name: 'Vampire',
    emoji: '🧛',
    category: 'Myth',
    lore: 'Nocturnal legend.',
  };

  const mockFetch: typeof fetch = async (input, init) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    calls.push({ url, method, body: typeof init?.body === 'string' ? init.body : undefined });

    if (method === 'GET') {
      return new Response(
        JSON.stringify([{ pair_key: 'human+night', payload: sample }]),
        { status: 200 }
      );
    }
    return new Response('', { status: 204 });
  };

  const store = createRecipeStore({
    env: {
      SUPABASE_URL: 'https://demo.supabase.co',
      SUPABASE_SERVICE_ROLE_KEY: 'srv-key',
    },
    fetchImpl: mockFetch,
  });
  assert.equal(store.backend, 'supabase');

  const loaded = await store.loadAll();
  assert.deepEqual(loaded['human+night'], sample);

  await store.set('cheese+flatbread', {
    name: 'Pizza',
    emoji: '🍕',
    category: 'Culinary',
    lore: 'Wood-fired pizza.',
  });
  await store.deleteKeys(['human+night']);

  assert.equal(calls.length, 3);
  assert.match(calls[0].url, /\/rest\/v1\/craft_recipes\?select=pair_key,payload/);
  assert.equal(calls[1].method, 'POST');
  assert.match(calls[2].url, /\/rest\/v1\/craft_recipes\?pair_key=eq\.human%2Bnight/);
  assert.equal(calls[2].method, 'DELETE');
});

test('recipeStore automatically purges poisoned Dust and fallback entries from disk cache', async () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-craft-purge-'));
  try {
    const cacheFile = path.join(tempDir, 'recipe-cache.json');
    fs.writeFileSync(
      cacheFile,
      JSON.stringify(
        {
          'dough+tomato': {
            name: 'Flatbread',
            emoji: '🫓',
            category: 'Culinary',
            lore: 'Crisp crust.',
          },
          'cheese+tomato': {
            name: 'Dust',
            emoji: '🌫️',
            category: 'Mineral',
            lore: 'Poisoned fallback.',
          },
          'bread+cheese': {
            name: 'Toast',
            word: 'Dust',
            emoji: '🌫️',
            source: 'fallback',
            category: 'Culinary',
            lore: 'Poisoned fallback.',
          },
          'earth+wind': {
            name: 'Dust',
            emoji: '🌫️',
            category: 'Mineral',
            lore: 'Legitimate Earth+Wind recipe.',
          },
        },
        null,
        2
      ),
      'utf8'
    );

    assert.equal(isPoisonedRecipeEntry('cheese+tomato', { name: 'Dust' }), true);
    assert.equal(isPoisonedRecipeEntry('earth+wind', { name: 'Dust' }), false);

    const store = createRecipeStore({ env: {}, dataDir: tempDir });
    const loaded = await store.loadAll();

    assert.equal(loaded['dough+tomato']?.name, 'Flatbread');
    assert.equal(loaded['earth+wind']?.name, 'Dust');
    assert.equal(loaded['cheese+tomato'], undefined);
    assert.equal(loaded['bread+cheese'], undefined);

    const diskAfterPurge = JSON.parse(fs.readFileSync(cacheFile, 'utf8')) as Record<string, unknown>;
    assert.equal(diskAfterPurge['cheese+tomato'], undefined);
    assert.equal(diskAfterPurge['bread+cheese'], undefined);
    assert.ok(diskAfterPurge['dough+tomato']);

    await store.set('cheese+pasta', {
      name: 'Dust',
      emoji: '🌫️',
      category: 'Mineral',
      lore: 'Blocked fallback',
      source: 'fallback',
    });
    const afterSet = await store.loadAll();
    assert.equal(afterSet['cheese+pasta'], undefined);
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test('recipeStore.get ignores poisoned Dust/fallback entries and returns clean discoveries', async () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-craft-get-'));
  try {
    const cacheFile = path.join(tempDir, 'recipe-cache.json');
    fs.writeFileSync(
      cacheFile,
      JSON.stringify(
        {
          'bread+toast': {
            name: 'Dust',
            emoji: '🌫️',
            category: 'Mineral',
            lore: 'Poisoned',
          },
          'lava+water': {
            name: 'Obsidian',
            emoji: '🪨',
            category: 'Mineral',
            lore: 'Volcanic glass',
            source: 'fallback',
          },
          'pancake+toast': {
            name: 'French Toast',
            emoji: '🍞',
            category: 'Concept',
            lore: 'Forged from synthesis.',
            source: 'gemini',
          },
        },
        null,
        2
      ),
      'utf8'
    );

    const store = createRecipeStore({ env: {}, dataDir: tempDir });
    assert.equal(await store.get('bread+toast'), null);
    assert.equal(await store.get('lava+water'), null);
    const clean = await store.get('pancake+toast');
    assert.equal(clean?.name, 'French Toast');
    assert.equal(clean?.emoji, '🍞');
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});
