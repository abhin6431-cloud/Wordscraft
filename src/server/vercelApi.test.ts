import test from 'node:test';
import assert from 'node:assert/strict';
import combineHandler from '../../api/combine';
import craftHandler from '../../api/craft';
import proxyCombineHandler from '../../api/proxy/combine';
import wordChainHandler from '../../api/word-chain';
import reportHandler from '../../api/report';
import healthHandler from '../../api/health';
import {
  CRAFTING_BUSY_MESSAGE,
  GEMINI_CRAFT_MODEL,
  type VercelLikeRequest,
  type VercelLikeResponse,
} from './craftApiService';

interface MockResponseResult {
  statusCode: number;
  headers: Record<string, string | number | readonly string[]>;
  body: Record<string, unknown>;
}

function createMockRes(): { res: VercelLikeResponse; getResult: () => MockResponseResult } {
  let statusCode = 200;
  const headers: Record<string, string | number | readonly string[]> = {};
  let jsonBody: Record<string, unknown> = {};
  let headersSent = false;

  const res: VercelLikeResponse = {
    get statusCode() {
      return statusCode;
    },
    set statusCode(code: number) {
      statusCode = code;
    },
    get headersSent() {
      return headersSent;
    },
    setHeader(name: string, value: string | number | readonly string[]) {
      headers[name.toLowerCase()] = value;
      return res;
    },
    status(code: number) {
      statusCode = code;
      return res;
    },
    json(payload: unknown) {
      headersSent = true;
      jsonBody = (payload ?? {}) as Record<string, unknown>;
      return res;
    },
    end(chunk?: string) {
      headersSent = true;
      if (chunk) {
        jsonBody = JSON.parse(chunk) as Record<string, unknown>;
      }
      return res;
    },
  };

  return {
    res,
    getResult: () => ({ statusCode, headers, body: jsonBody }),
  };
}

test('GET /api/health returns 200 with service metadata and no secret leakage', async () => {
  const { res, getResult } = createMockRes();
  await healthHandler({ method: 'GET' }, res);
  const result = getResult();

  assert.equal(result.statusCode, 200);
  assert.equal(result.body.ok, true);
  assert.equal(typeof result.body.hasApiKey, 'boolean');
  assert.equal(result.body.model, 'gemini-3.5-flash-lite');
  assert.equal(GEMINI_CRAFT_MODEL, 'gemini-3.5-flash-lite');
  assert.equal(CRAFTING_BUSY_MESSAGE, 'Crafting busy—please try again in a few seconds.');
  assert.equal(typeof result.body.seedRecipes, 'number');
  assert.ok((result.body.seedRecipes as number) >= 250);
  assert.equal('apiKey' in result.body, false);
});

test('POST /api/combine resolves seeded recipe with 200 and expected fields', async () => {
  const { res, getResult } = createMockRes();
  await combineHandler(
    {
      method: 'POST',
      body: { item1: 'Dough', item2: 'Tomato', packId: 'culinary' },
    },
    res
  );
  const result = getResult();

  assert.equal(result.statusCode, 200);
  assert.equal(result.body.name, 'Flatbread');
  assert.equal(result.body.word, 'Flatbread');
  assert.equal(result.body.source, 'seed');
  assert.equal(result.body.isNewDiscovery, false);
});

test('POST /api/combine applies culinary pack override for Fire + Fire -> Oven', async () => {
  const { res, getResult } = createMockRes();
  await combineHandler(
    {
      method: 'POST',
      body: { item1: 'Fire', item2: 'Fire', packId: 'culinary' },
    },
    res
  );
  const result = getResult();

  assert.equal(result.statusCode, 200);
  assert.equal(result.body.name, 'Oven');
  assert.equal(result.body.source, 'seed');
});

test('POST /api/craft handles raw JSON string body as well as object body', async () => {
  const { res, getResult } = createMockRes();
  await craftHandler(
    {
      method: 'POST',
      body: JSON.stringify({ item1: 'Water', item2: 'Fire' }),
    },
    res
  );
  const result = getResult();

  assert.equal(result.statusCode, 200);
  assert.equal(result.body.name, 'Steam');
});

test('POST /api/proxy/combine returns strict { word, emoji } payload', async () => {
  const { res, getResult } = createMockRes();
  await proxyCombineHandler(
    {
      method: 'POST',
      body: { item1: 'Earth', item2: 'Fire' },
    },
    res
  );
  const result = getResult();

  assert.equal(result.statusCode, 200);
  assert.deepEqual(Object.keys(result.body).sort(), ['emoji', 'word']);
  assert.equal(result.body.word, 'Lava');
});

test('POST /api/combine rejects non-POST methods with 405 and Allow header', async () => {
  const { res, getResult } = createMockRes();
  await combineHandler({ method: 'GET' }, res);
  const result = getResult();

  assert.equal(result.statusCode, 405);
  assert.equal(result.headers.allow, 'POST');
});

test('POST /api/combine rejects invalid inputs with 400', async () => {
  const { res, getResult } = createMockRes();
  await combineHandler({ method: 'POST', body: { item1: '', item2: 'Fire' } }, res);
  const result = getResult();

  assert.equal(result.statusCode, 400);
  assert.equal(typeof result.body.error, 'string');
});

test('POST /api/combine rejects malformed JSON string with 400', async () => {
  const { res, getResult } = createMockRes();
  await combineHandler({ method: 'POST', body: '{bad json' }, res);
  const result = getResult();

  assert.equal(result.statusCode, 400);
  assert.equal(result.body.error, 'Invalid JSON payload.');
});

test('POST /api/combine rejects oversized payloads with 413', async () => {
  const { res, getResult } = createMockRes();
  const oversized = JSON.stringify({ item1: 'Fire', item2: 'a'.repeat(70 * 1024) });
  await combineHandler({ method: 'POST', body: oversized }, res);
  const result = getResult();

  assert.equal(result.statusCode, 413);
});

test('POST /api/combine rejects blocked terms with 422 and never creates Dust', async () => {
  const { res, getResult } = createMockRes();
  await combineHandler(
    {
      method: 'POST',
      body: { item1: "McDonald's", item2: 'Fire' },
    },
    res
  );
  const result = getResult();

  assert.equal(result.statusCode, 422);
  assert.equal(result.body.code, 'CONTENT_BLOCKED');
  assert.equal('name' in result.body, false);
  assert.notEqual(result.body.name, 'Dust');
});

test('POST /api/combine returns 503 with GEMINI_API_KEY guidance when key is unset for unseeded pair', async () => {
  const prevKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  try {
    const { res, getResult } = createMockRes();
    await combineHandler(
      {
        method: 'POST',
        body: { item1: 'Quartz', item2: 'Telescope' },
      },
      res
    );
    const result = getResult();

    assert.equal(result.statusCode, 503);
    assert.equal(result.body.code, 'MISSING_API_KEY');
    assert.match(String(result.body.error), /GEMINI_API_KEY/);
  } finally {
    if (prevKey !== undefined) {
      process.env.GEMINI_API_KEY = prevKey;
    }
  }
});

test('POST /api/word-chain returns strict 9-field battle schema with meanings, taunts, wildcard, reroll, and mistake detection', async () => {
  const prevKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  try {
    // 1. Valid turn
    const okRes = createMockRes();
    await wordChainHandler(
      {
        method: 'POST',
        body: { playerWord: 'Apple', requiredLetter: 'A', usedWords: ['Aloha'] },
      },
      okRes.res
    );
    const result = okRes.getResult();
    assert.equal(result.statusCode, 200);
    assert.equal(result.body.isValid, true);
    assert.equal(result.body.errorType, 'none');
    assert.equal(result.body.suggestedSpelling, null);
    assert.equal(result.body.feedbackMessage, null);
    assert.equal(typeof result.body.playerWordMeaning, 'string');
    assert.equal(typeof result.body.aiReplyWord, 'string');
    assert.equal((result.body.aiReplyWord as string)[0]?.toUpperCase(), 'E');
    assert.equal(typeof result.body.aiReplyEmoji, 'string');
    assert.equal(typeof result.body.aiReplyMeaning, 'string');
    assert.equal(typeof result.body.aiReactionTaunt, 'string');
    assert.equal(result.body.accepted, true);
    assert.equal(result.body.isValidPlayerWord, true);

    // 2. Wildcard bypasses starting letter check
    const wildRes = createMockRes();
    await wordChainHandler(
      {
        method: 'POST',
        body: { playerWord: 'Vortex', requiredLetter: 'M', usedWords: [], wildcardActive: true },
      },
      wildRes.res
    );
    const wild = wildRes.getResult();
    assert.equal(wild.statusCode, 200);
    assert.equal(wild.body.isValid, true);
    assert.equal((wild.body.aiReplyWord as string)[0]?.toUpperCase(), 'X');

    // 3. Misspelled detection
    const typoRes = createMockRes();
    await wordChainHandler(
      {
        method: 'POST',
        body: { playerWord: 'ELPHANT', requiredLetter: 'E', usedWords: [] },
      },
      typoRes.res
    );
    const typo = typoRes.getResult();
    assert.equal(typo.statusCode, 200);
    assert.equal(typo.body.isValid, false);
    assert.equal(typo.body.errorType, 'misspelled');
    assert.equal(typo.body.suggestedSpelling, 'ELEPHANT');
    assert.match(String(typo.body.feedbackMessage), /ELEPHANT/);

    // 4. Wrong starting letter
    const wrongRes = createMockRes();
    await wordChainHandler(
      {
        method: 'POST',
        body: { playerWord: 'Tiger', requiredLetter: 'M', usedWords: [] },
      },
      wrongRes.res
    );
    const wrong = wrongRes.getResult();
    assert.equal(wrong.statusCode, 200);
    assert.equal(wrong.body.isValid, false);
    assert.equal(wrong.body.errorType, 'wrong_letter');
    assert.equal(wrong.body.feedbackMessage, "Must start with 'M'");

    // 5. Reroll lifeline
    const rerollRes = createMockRes();
    await wordChainHandler(
      {
        method: 'POST',
        body: { reroll: true, rerollStartLetter: 'P', usedWords: ['Prism'] },
      },
      rerollRes.res
    );
    const reroll = rerollRes.getResult();
    assert.equal(reroll.statusCode, 200);
    assert.equal(reroll.body.isValid, true);
    assert.equal((reroll.body.aiReplyWord as string)[0]?.toUpperCase(), 'P');
    assert.notEqual(String(reroll.body.aiReplyWord).toLowerCase(), 'prism');
    assert.equal(typeof reroll.body.aiReplyMeaning, 'string');
  } finally {
    if (prevKey !== undefined) {
      process.env.GEMINI_API_KEY = prevKey;
    }
  }
});

test('POST /api/report validates elementName and acknowledges report', async () => {
  const bad = createMockRes();
  await reportHandler({ method: 'POST', body: { elementName: '' } }, bad.res);
  assert.equal(bad.getResult().statusCode, 400);

  const ok = createMockRes();
  await reportHandler({ method: 'POST', body: { elementName: 'Steam' } }, ok.res);
  assert.equal(ok.getResult().statusCode, 200);
  assert.equal(ok.getResult().body.ok, true);
  assert.equal(ok.getResult().body.hidden, true);
});

test('POST /api/combine parses streamed request bodies when req.body is undefined', async () => {
  const payload = JSON.stringify({ item1: 'Earth', item2: 'Water' });
  const streamReq: VercelLikeRequest = {
    method: 'POST',
    async *[Symbol.asyncIterator]() {
      yield Buffer.from(payload, 'utf8');
    },
  };
  const { res, getResult } = createMockRes();
  await combineHandler(streamReq, res);
  const result = getResult();

  assert.equal(result.statusCode, 200);
  assert.equal(result.body.name, 'Mud');
});
