import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildZeroPiiCraftPrompt,
  condenseSafeOutcomeWords,
  containsBlockedContent,
  DEFAULT_FALLBACK_OUTCOME,
  enforceStrictTwoWordNoun,
  extractGeminiCraftPayload,
  GOOGLE_PLAY_SYSTEM_PROMPT,
  isGeminiResponseBlocked,
  parseGeminiCraftJson,
  SAFE_DEFAULT_WORD_JSON,
  sanitizeCraftOutcome,
  sanitizeUnicodeEmoji,
  stripMetadataAndExtractWords,
} from './craftCompliance';

test('system prompt enforces strict {name, emoji, meaning} JSON and bans celebrities, politicians, and brands', () => {
  assert.match(
    GOOGLE_PLAY_SYSTEM_PROMPT,
    /\{"name": "Steam", "emoji": "💨", "meaning": "[^"]+"\}/
  );
  assert.match(GOOGLE_PLAY_SYSTEM_PROMPT, /"name", "emoji", and "meaning"/i);
  assert.match(GOOGLE_PLAY_SYSTEM_PROMPT, /celebrities/i);
  assert.match(GOOGLE_PLAY_SYSTEM_PROMPT, /political figures/i);
  assert.match(GOOGLE_PLAY_SYSTEM_PROMPT, /brand or trademark/i);
  assert.match(GOOGLE_PLAY_SYSTEM_PROMPT, /1 to 2 words maximum/i);
  assert.match(GOOGLE_PLAY_SYSTEM_PROMPT, /"Dust", "Ash", "Nothing", "Void", or "Unknown"/);
  assert.match(GOOGLE_PLAY_SYSTEM_PROMPT, /Wind \+ Dirt/i);
});

test('enforceStrictTwoWordNoun allows 1-2 words and rejects sentences, brands, celebrities, or obfuscation', () => {
  assert.equal(enforceStrictTwoWordNoun('steam engine'), 'Steam Engine');
  assert.equal(enforceStrictTwoWordNoun('  volcano '), 'Volcano');
  assert.equal(enforceStrictTwoWordNoun('Apple'), 'Apple');
  assert.equal(enforceStrictTwoWordNoun('This is a full sentence'), null);
  assert.equal(enforceStrictTwoWordNoun('Cyberpunk Neon City'), null);
  assert.equal(enforceStrictTwoWordNoun('Super Mario'), null);
  assert.equal(enforceStrictTwoWordNoun('Coca-Cola'), null);
  assert.equal(enforceStrictTwoWordNoun('Taylor Swift'), null);
  assert.equal(enforceStrictTwoWordNoun('Elon Musk'), null);
  assert.equal(enforceStrictTwoWordNoun('f*ck'), null);
  assert.equal(enforceStrictTwoWordNoun(''), null);
});

test('containsBlockedContent catches unsafe terms, leetspeak, celebrities, and brands without false-positives', () => {
  assert.equal(containsBlockedContent('Water'), false);
  assert.equal(containsBlockedContent('Obsidian'), false);
  assert.equal(containsBlockedContent('Steam Engine'), false);
  assert.equal(containsBlockedContent('Apple Pie'), false);
  assert.equal(containsBlockedContent('Trump Tower'), true);
  assert.equal(containsBlockedContent('Explicit Porn'), true);
  assert.equal(containsBlockedContent('Murder Weapon'), true);
  assert.equal(containsBlockedContent('M@r1o'), true);
  assert.equal(containsBlockedContent('Coca-Cola'), true);
  assert.equal(containsBlockedContent('iPhone'), true);
  assert.equal(containsBlockedContent('P0k3m0n'), true);
  assert.equal(containsBlockedContent('Beyonce'), true);
});

test('sanitizeUnicodeEmoji rejects non-emoji text and trademark symbols', () => {
  assert.equal(sanitizeUnicodeEmoji('💨'), '💨');
  assert.equal(sanitizeUnicodeEmoji('™'), '✨');
  assert.equal(sanitizeUnicodeEmoji('ABC'), '✨');
});

test('sanitizeCraftOutcome handles {word, emoji} JSON and falls back to Dust 🌫️', () => {
  const valid = sanitizeCraftOutcome({
    word: 'steam',
    emoji: '💨',
  });
  assert.equal(valid.usedFallback, false);
  assert.equal(valid.name, 'Steam');
  assert.equal(valid.emoji, '💨');

  const blockedCelebrity = sanitizeCraftOutcome({
    word: 'Taylor Swift',
    emoji: '🎤',
  });
  assert.equal(blockedCelebrity.usedFallback, true);
  assert.equal(blockedCelebrity.name, SAFE_DEFAULT_WORD_JSON.word);
  assert.equal(blockedCelebrity.emoji, SAFE_DEFAULT_WORD_JSON.emoji);

  const brandName = sanitizeCraftOutcome({
    word: 'Coca-Cola',
    emoji: '🥤',
  });
  assert.equal(brandName.usedFallback, true);
  assert.equal(brandName.name, DEFAULT_FALLBACK_OUTCOME.name);
  assert.equal(brandName.emoji, '🌫️');
});

test('stripMetadataAndExtractWords discards IP, device IDs, and user metadata', () => {
  const extracted = stripMetadataAndExtractWords({
    word1: '  Water"\n ',
    word2: 'Fire{}',
    ip: '203.0.113.9',
    deviceId: 'android-imei-12345',
    userId: 'player-99',
    email: 'user@example.com',
  });
  assert.deepEqual(extracted, { first: 'Water', second: 'Fire' });

  const prompt = buildZeroPiiCraftPrompt(extracted!.first, extracted!.second);
  assert.equal(prompt, 'Combine "Water" + "Fire"');
  assert.equal(prompt.includes('203.0.113'), false);
  assert.equal(prompt.includes('imei'), false);
  assert.equal(prompt.includes('player-99'), false);
});

test('isGeminiResponseBlocked catches safety finishReason and promptFeedback blocks', () => {
  assert.equal(
    isGeminiResponseBlocked({
      candidates: [{ finishReason: 'STOP' }],
    }),
    false
  );
  assert.equal(
    isGeminiResponseBlocked({
      candidates: [{ finishReason: 'SAFETY' }],
    }),
    true
  );
  assert.equal(
    isGeminiResponseBlocked({
      candidates: [{ finishReason: 'PROHIBITED_CONTENT' }],
    }),
    true
  );
  assert.equal(
    isGeminiResponseBlocked({
      promptFeedback: { blockReason: 'SAFETY' },
      candidates: [],
    }),
    true
  );
});

test('condenseSafeOutcomeWords preserves safe 3-4 word concepts while blocking brands and sentences', () => {
  assert.equal(condenseSafeOutcomeWords('Grilled Cheese Sandwich'), 'Cheese Sandwich');
  assert.equal(condenseSafeOutcomeWords('Cup of Coffee'), 'Cup Coffee');
  assert.equal(condenseSafeOutcomeWords('Super Mario Bros'), null);
  assert.equal(condenseSafeOutcomeWords('Taylor Swift Concert'), null);
  assert.equal(condenseSafeOutcomeWords('This is a long explanatory sentence from AI'), null);

  const safeMulti = sanitizeCraftOutcome({ name: 'Wood Fired Pizza', emoji: '🍕' });
  assert.equal(safeMulti.usedFallback, false);
  assert.equal(safeMulti.name, 'Fired Pizza');
});

test('sanitizeCraftOutcome prioritizes {name, emoji} and preserves legacy {word, emoji}', () => {
  const fromName = sanitizeCraftOutcome({ name: 'obsidian shard', emoji: '🪨' });
  assert.equal(fromName.usedFallback, false);
  assert.equal(fromName.name, 'Obsidian Shard');
  assert.equal(fromName.emoji, '🪨');

  const preferredName = sanitizeCraftOutcome({ name: 'Steam', word: 'Old', emoji: '💨' });
  assert.equal(preferredName.usedFallback, false);
  assert.equal(preferredName.name, 'Steam');
});

test('parseGeminiCraftJson extracts strict and fenced JSON objects safely', () => {
  assert.deepEqual(parseGeminiCraftJson('{"name": "Steam", "emoji": "💨"}'), {
    name: 'Steam',
    emoji: '💨',
  });
  assert.deepEqual(
    parseGeminiCraftJson('```json\n{"name": "Glacier", "emoji": "🧊"}\n```'),
    { name: 'Glacier', emoji: '🧊' }
  );
  assert.deepEqual(
    parseGeminiCraftJson('Here is the result: {"name": "Amber", "emoji": "🟠"}'),
    { name: 'Amber', emoji: '🟠' }
  );
  assert.equal(parseGeminiCraftJson(''), null);
  assert.equal(parseGeminiCraftJson('not json at all'), null);
  assert.equal(parseGeminiCraftJson('["Steam"]'), null);
});

test('extractGeminiCraftPayload handles Markdown, nested wrappers, trailing commas, and bare emoji phrases', () => {
  const doubleEncoded = extractGeminiCraftPayload('"{\\"name\\": \\"Spark\\", \\"emoji\\": \\"✨\\"}"');
  assert.equal(doubleEncoded?.strategy, 'double-encoded-json');
  assert.deepEqual(doubleEncoded?.object, { name: 'Spark', emoji: '✨' });

  const arrayWrapped = extractGeminiCraftPayload('[{"name": "Nebula", "emoji": "🌌"}]');
  assert.equal(arrayWrapped?.strategy, 'array-or-nested-json');
  assert.deepEqual(arrayWrapped?.object, { name: 'Nebula', emoji: '🌌' });

  const proseWithExtraBraces = extractGeminiCraftPayload(
    'Note {unrelated}: {"name": "Basalt", "emoji": "🪨"} {end}'
  );
  assert.equal(proseWithExtraBraces?.strategy, 'balanced-json-block');
  assert.deepEqual(proseWithExtraBraces?.object, { name: 'Basalt', emoji: '🪨' });

  const shortPhrase = extractGeminiCraftPayload('**Grilled Cheese** 🧀');
  assert.equal(shortPhrase?.strategy, 'short-emoji-phrase');
  assert.deepEqual(shortPhrase?.object, { name: 'Grilled Cheese', emoji: '🧀' });

  const malformedQuoted = extractGeminiCraftPayload('{"name": "Obsidian", emoji: 🪨');
  assert.equal(malformedQuoted?.strategy, 'quoted-key-value');
  assert.deepEqual(malformedQuoted?.object, { name: 'Obsidian', emoji: '🪨' });

  assert.equal(extractGeminiCraftPayload('Water and Fire combine to create Steam.'), null);
});

test('whole-word blocklist never false-positives on Glass/Grass/Titan/Trumpet/Metal, preserves ZWJ emojis, and rejects AI Dust/Nothing', () => {
  for (const safeWord of ['Glass', 'Grass', 'Titan', 'Trumpet', 'Metal']) {
    assert.equal(containsBlockedContent(safeWord), false);
    assert.equal(enforceStrictTwoWordNoun(safeWord), safeWord);
  }

  for (const emptyPlaceholder of ['Dust', 'Nothing', 'None', 'Void', 'Unknown', 'Error']) {
    assert.equal(enforceStrictTwoWordNoun(emptyPlaceholder), null);
    assert.equal(sanitizeCraftOutcome({ name: emptyPlaceholder, emoji: '🌫️' }).usedFallback, true);
  }

  assert.equal(sanitizeUnicodeEmoji('☁️'), '☁️');
  assert.equal(sanitizeUnicodeEmoji('🧑‍🚀'), '🧑‍🚀');
});

test('containsBlockedContent collapses apostrophes, enforceStrictTwoWordNoun allows 3-word prepositions, and stripMetadataAndExtractWords strips brackets/backslashes', () => {
  assert.equal(containsBlockedContent("McDonald's"), true);
  assert.equal(containsBlockedContent('McDonald’s'), true);
  assert.equal(containsBlockedContent('ISIS'), true);
  assert.equal(containsBlockedContent('Nazis'), true);
  assert.equal(containsBlockedContent('Glass'), false);
  assert.equal(containsBlockedContent('Grass'), false);
  assert.equal(containsBlockedContent('Trumpet'), false);
  assert.equal(containsBlockedContent('Titan'), false);

  assert.equal(enforceStrictTwoWordNoun('Cup of Coffee'), 'Cup Coffee');
  assert.equal(enforceStrictTwoWordNoun('Cyberpunk Neon City'), null);
  assert.equal(enforceStrictTwoWordNoun('One two three four'), null);

  const extracted = stripMetadataAndExtractWords({
    item1: 'Water\\[1]',
    item2: 'Fire\\<script>',
  });
  assert.deepEqual(extracted, { first: 'Water 1', second: 'Fire script' });

  const withLore = extractGeminiCraftPayload(
    '{"name": "Glacier", "emoji": "🧊", "category": "Nature", "lore": "Ancient ice."}'
  );
  assert.equal(withLore?.object.category, 'Nature');
  assert.equal(withLore?.object.lore, 'Ancient ice.');
});

