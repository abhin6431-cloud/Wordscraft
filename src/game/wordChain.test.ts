import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appendWordChainTurn,
  createInitialWordChainState,
  FALLBACK_WORD_BANK,
  flagAiWordTurn,
  getRequiredNextLetter,
  getUsedWordsFromState,
  normalizeSingleWord,
  parseWordChainJson,
  pickFallbackWord,
  rollbackOptimisticPlayerTurn,
  skipWordChainLetter,
  validatePlayerWord,
} from './wordChain';

test('normalizeSingleWord trims and Title-Cases input cleanly', () => {
  assert.equal(normalizeSingleWord('  river  '), 'River');
  assert.equal(normalizeSingleWord('OCEAN'), 'Ocean');
  assert.equal(normalizeSingleWord(''), '');
});

test('validatePlayerWord rejects empty, multi-word, non-English, vowel-less, wrong-letter, invalid-state, and duplicate inputs', () => {
  assert.deepEqual(validatePlayerWord('   ', 'R', []), {
    valid: false,
    error: 'Type a word to continue the chain.',
  });

  assert.deepEqual(validatePlayerWord('red river', 'R', []), {
    valid: false,
    error: 'Enter a single word only (no spaces).',
  });

  assert.deepEqual(validatePlayerWord('a', 'A', []), {
    valid: false,
    error: 'Use 2 to 24 English letters only.',
  });

  assert.deepEqual(validatePlayerWord('river123', 'R', []), {
    valid: false,
    error: 'Use 2 to 24 English letters only.',
  });

  assert.deepEqual(validatePlayerWord('rhythmzqx', 'R', []), {
    valid: true,
    normalizedWord: 'Rhythmzqx',
  });

  assert.deepEqual(validatePlayerWord('bcdfg', 'B', []), {
    valid: false,
    error: 'Enter a real English word.',
  });

  assert.deepEqual(validatePlayerWord('river', '1', []), {
    valid: false,
    error: 'Invalid starting letter state. Please restart.',
  });

  assert.deepEqual(validatePlayerWord('ocean', 'R', []), {
    valid: false,
    error: 'Your word must start with the letter "R".',
  });

  assert.deepEqual(validatePlayerWord('RIVER', 'r', ['Ember', 'River']), {
    valid: false,
    error: '"River" was already used in this session. Try a fresh word!',
  });

  assert.deepEqual(validatePlayerWord('  rocket ', 'r', ['Ember']), {
    valid: true,
    normalizedWord: 'Rocket',
  });
});

test('pickFallbackWord selects unused words from matching letter bucket and sets exhausted=true only when depleted', () => {
  const bucketQ = FALLBACK_WORD_BANK.Q;
  assert.ok(bucketQ.length >= 4);

  const allButOne = bucketQ.slice(0, -1).map((e) => e.word);
  const lastUnused = pickFallbackWord('q', allButOne);
  assert.equal(lastUnused.word, bucketQ[bucketQ.length - 1].word);
  assert.equal(lastUnused.exhausted, false);

  const allUsed = bucketQ.map((e) => e.word.toLowerCase());
  const recycled = pickFallbackWord('Q', allUsed);
  assert.equal(recycled.exhausted, true);
  assert.ok(bucketQ.some((entry) => entry.word === recycled.word));

  // Unknown letter falls back safely to A bucket
  const fallbackA = pickFallbackWord('?', []);
  assert.equal(fallbackA.exhausted, false);
  assert.ok(FALLBACK_WORD_BANK.A.some((entry) => entry.word === fallbackA.word));
});

test('FALLBACK_WORD_BANK covers all 26 English letters with valid words and emojis', () => {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
  for (const letter of alphabet) {
    const bucket = FALLBACK_WORD_BANK[letter];
    assert.ok(Array.isArray(bucket) && bucket.length >= 6, `Missing entries for ${letter}`);
    for (const entry of bucket) {
      const check = validatePlayerWord(entry.word, letter, []);
      assert.equal(check.valid, true, `Invalid bank word "${entry.word}" for letter ${letter}`);
      assert.ok(entry.emoji.trim().length > 0, `Missing emoji for ${entry.word}`);
    }
  }
});

test('word chain state initializes and advances requiredLetter and playerScore accurately', () => {
  const initial = createInitialWordChainState({ word: 'Ember', emoji: '🔥' }, 1000);
  assert.equal(initial.requiredLetter, 'R');
  assert.equal(initial.playerScore, 0);
  assert.equal(getRequiredNextLetter('Ember'), 'R');

  const afterPlayer = appendWordChainTurn(
    initial,
    { word: 'river', emoji: '🏞️', actor: 'player', source: 'player' },
    2000
  );
  assert.equal(afterPlayer.requiredLetter, 'R');
  assert.equal(afterPlayer.playerScore, 1);
  assert.equal(afterPlayer.turns.length, 2);

  const afterAi = appendWordChainTurn(
    afterPlayer,
    { word: 'Rocket', emoji: '🚀', reply: 'Blast off!', actor: 'ai', source: 'gemini' },
    3000
  );
  assert.equal(afterAi.requiredLetter, 'T');
  assert.equal(afterAi.playerScore, 1);
  assert.equal(afterAi.turns.length, 3);
  assert.equal(afterAi.turns[2].reply, 'Blast off!');
});

test('parseWordChainJson parses strict JSON, markdown fences, prose-wrapped JSON, rejections, and returns null on invalid input', () => {
  assert.deepEqual(
    parseWordChainJson(
      '{"isValidPlayerWord":true,"aiWord":"Telescope","emoji":"🔭","reply":"Spot the stars!"}'
    ),
    {
      isValidPlayerWord: true,
      aiWord: 'Telescope',
      emoji: '🔭',
      reply: 'Spot the stars!',
    }
  );

  assert.deepEqual(
    parseWordChainJson(
      '```json\n{"isValidPlayerWord":false,"rejectReason":"Not a real English word."}\n```'
    ),
    {
      isValidPlayerWord: false,
      rejectReason: 'Not a real English word.',
    }
  );

  assert.deepEqual(
    parseWordChainJson(
      'Here is my move:\n{"isValidPlayerWord":true,"aiWord":"Orchard","emoji":"🍎"}\nYour turn!'
    ),
    {
      isValidPlayerWord: true,
      aiWord: 'Orchard',
      emoji: '🍎',
    }
  );

  assert.equal(parseWordChainJson(''), null);
  assert.equal(parseWordChainJson('No JSON object at all'), null);
  assert.equal(parseWordChainJson('{invalid json'), null);
});

test('flagAiWordTurn swaps only the latest AI turn and updates requiredLetter while retaining flagged word as used', () => {
  const s0 = createInitialWordChainState({ word: 'Ember', emoji: '🔥' }, 1000, 'starter-1');
  const s1 = appendWordChainTurn(
    s0,
    { id: 'player-2', word: 'River', emoji: '🏞️', actor: 'player', source: 'player' },
    2000
  );
  const s2 = appendWordChainTurn(
    s1,
    { id: 'ai-3', word: 'Rocket', emoji: '🚀', actor: 'ai', source: 'gemini' },
    3000
  );

  const result = flagAiWordTurn(s2, 'ai-3');
  assert.equal(result.isLatestAiTurn, true);
  assert.equal(result.flaggedWord, 'Rocket');

  const updatedTurn = result.state.turns[2];
  assert.equal(updatedTurn.flagged, true);
  assert.equal(updatedTurn.hidden, false);
  assert.equal(updatedTurn.word.charAt(0).toUpperCase(), 'R');
  assert.notEqual(updatedTurn.word.toLowerCase(), 'rocket');
  assert.equal(result.state.requiredLetter, getRequiredNextLetter(updatedTurn.word));
  assert.match(updatedTurn.reply ?? '', /Word hidden and replaced with/);

  const used = getUsedWordsFromState(result.state).map((w) => w.toLowerCase());
  assert.ok(used.includes('rocket'), 'flagged word remains tracked as used');
  assert.ok(used.includes(updatedTurn.word.toLowerCase()), 'replacement word is tracked as used');
});

test('flagAiWordTurn hides older AI turns cleanly without altering active requiredLetter or breaking history', () => {
  const s0 = createInitialWordChainState({ word: 'Ember', emoji: '🔥' }, 1000, 'starter-1');
  const s1 = appendWordChainTurn(
    s0,
    { id: 'player-2', word: 'River', emoji: '🏞️', actor: 'player', source: 'player' },
    2000
  );
  const s2 = appendWordChainTurn(
    s1,
    { id: 'ai-3', word: 'Rocket', emoji: '🚀', actor: 'ai', source: 'gemini' },
    3000
  );
  const s3 = appendWordChainTurn(
    s2,
    { id: 'player-4', word: 'Tulip', emoji: '🌷', actor: 'player', source: 'player' },
    4000
  );
  const s4 = appendWordChainTurn(
    s3,
    { id: 'ai-5', word: 'Prism', emoji: '🌈', actor: 'ai', source: 'gemini' },
    5000
  );

  assert.equal(s4.requiredLetter, 'M');

  const result = flagAiWordTurn(s4, 'ai-3');
  assert.equal(result.isLatestAiTurn, false);
  assert.equal(result.flaggedWord, 'Rocket');
  assert.equal(result.state.requiredLetter, 'M');

  const olderTurn = result.state.turns[2];
  assert.equal(olderTurn.flagged, true);
  assert.equal(olderTurn.hidden, true);
  assert.equal(olderTurn.word, '');
  assert.equal(olderTurn.emoji, '');
  assert.equal(olderTurn.reply, 'Word hidden by player.');

  // Latest turn and used history stay intact
  assert.equal(result.state.turns[4].word, 'Prism');
  assert.ok(
    getUsedWordsFromState(result.state)
      .map((w) => w.toLowerCase())
      .includes('rocket')
  );

  // Flagging starter or player turn is a no-op
  const noop = flagAiWordTurn(result.state, 'player-2');
  assert.equal(noop.flaggedWord, undefined);
  assert.equal(noop.state, result.state);
});

test('rollbackOptimisticPlayerTurn reverts only the rejected player turn and restores requiredLetter', () => {
  const s0 = createInitialWordChainState({ word: 'Ember', emoji: '🔥' }, 1000, 'starter-1');
  const s1 = appendWordChainTurn(
    s0,
    { id: 'player-2', word: 'River', emoji: '🏞️', actor: 'player', source: 'player' },
    2000
  );
  const s2 = appendWordChainTurn(
    s1,
    { id: 'ai-3', word: 'Rocket', emoji: '🚀', actor: 'ai', source: 'gemini' },
    3000
  );
  const s3 = appendWordChainTurn(
    s2,
    { id: 'player-4', word: 'Txyz', emoji: '🔤', actor: 'player', source: 'player' },
    4000
  );
  assert.equal(s3.playerScore, 2);
  assert.equal(s3.requiredLetter, 'Z');

  const rolled = rollbackOptimisticPlayerTurn(s3, 'player-4');
  assert.equal(rolled.turns.length, 3);
  assert.equal(rolled.playerScore, 1);
  assert.equal(rolled.requiredLetter, 'T');
  assert.equal(rolled.turns[2].word, 'Rocket');
});

test('skipWordChainLetter switches to a fresh required letter while preserving playerScore', () => {
  const s0 = createInitialWordChainState({ word: 'Ember', emoji: '🔥' }, 1000, 'starter-1');
  const s1 = appendWordChainTurn(
    s0,
    { id: 'player-2', word: 'River', emoji: '🏞️', actor: 'player', source: 'player' },
    2000
  );
  const s2 = appendWordChainTurn(
    s1,
    { id: 'ai-3', word: 'Quartz', emoji: '💎', actor: 'ai', source: 'fallback' },
    3000
  );
  assert.equal(s2.requiredLetter, 'Z');
  assert.equal(s2.playerScore, 1);

  const skipped = skipWordChainLetter(s2, 'skip-4', 4000);
  assert.equal(skipped.playerScore, 1);
  assert.notEqual(skipped.requiredLetter, 'Z');
  assert.equal(skipped.turns.length, 4);
  assert.equal(skipped.turns[3].id, 'skip-4');
  assert.equal(skipped.requiredLetter, getRequiredNextLetter(skipped.turns[3].word));
});

