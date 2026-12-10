import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appendWordChainTurn,
  calculateAiCounterDamage,
  calculatePlayerDamage,
  classifyLocalWordInput,
  createInitialWordChainState,
  FALLBACK_WORD_BANK,
  findClosestSpellingSuggestion,
  flagAiWordTurn,
  getDisplayedChainWords,
  getMistakeHpPenalty,
  getRequiredNextLetter,
  getTurnDurationSeconds,
  getUsedWordsFromState,
  isExactWordInChain,
  isTrapEndingLetter,
  lookupLocalWordMeaning,
  normalizeSingleWord,
  parseWordChainJson,
  pickFallbackWord,
  replaceLatestAiTurnWord,
  resetChainAfterTimeout,
  rollbackOptimisticPlayerTurn,
  skipWordChainLetter,
  STARTER_CHAIN_WORDS,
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

test('all 156 FALLBACK_WORD_BANK entries and STARTER_CHAIN_WORDS include 1-line dictionary meanings', () => {
  for (const [letter, bucket] of Object.entries(FALLBACK_WORD_BANK)) {
    for (const entry of bucket) {
      assert.ok(
        typeof entry.meaning === 'string' && entry.meaning.includes('—'),
        `Missing part-of-speech meaning for ${letter}:${entry.word}`
      );
      assert.equal(lookupLocalWordMeaning(entry.word), entry.meaning);
    }
  }
  for (const starter of STARTER_CHAIN_WORDS) {
    assert.ok(
      typeof starter.meaning === 'string' && starter.meaning.includes('—'),
      `Missing meaning for starter ${starter.word}`
    );
  }
});

test('calculatePlayerDamage handles standard, trap-letter critical hit, Fever 2x, and combined crit+Fever damage', () => {
  // Normal 6-letter word: 6 * 2 = 12 DMG
  const normal = calculatePlayerDamage('Planet', false);
  assert.equal(normal.baseDamage, 12);
  assert.equal(normal.isCrit, false);
  assert.equal(normal.critBonus, 0);
  assert.equal(normal.totalDamage, 12);

  // Trap ending letter ('X'): 6 * 2 + 10 = 22 DMG
  assert.equal(isTrapEndingLetter('Vortex'), true);
  assert.equal(isTrapEndingLetter('Quark'), true);
  assert.equal(isTrapEndingLetter('Quartz'), true);
  assert.equal(isTrapEndingLetter('Planet'), false);

  const crit = calculatePlayerDamage('Vortex', false);
  assert.equal(crit.baseDamage, 12);
  assert.equal(crit.isCrit, true);
  assert.equal(crit.critBonus, 10);
  assert.equal(crit.totalDamage, 22);

  // Fever 2x on normal word: 12 * 2 = 24 DMG
  const fever = calculatePlayerDamage('Planet', true);
  assert.equal(fever.feverMultiplier, 2);
  assert.equal(fever.totalDamage, 24);

  // Crit + Fever: (12 + 10) * 2 = 44 DMG
  const critFever = calculatePlayerDamage('Vortex', true);
  assert.equal(critFever.totalDamage, 44);

  // AI counter-damage: 1 DMG per letter
  assert.equal(calculateAiCounterDamage('Telescope'), 9);
});

test('getTurnDurationSeconds escalates down by 0.5s every 5 turns with a 5s floor', () => {
  assert.equal(getTurnDurationSeconds(0), 15);
  assert.equal(getTurnDurationSeconds(4), 15);
  assert.equal(getTurnDurationSeconds(5), 14.5);
  assert.equal(getTurnDurationSeconds(10), 14);
  assert.equal(getTurnDurationSeconds(50), 10);
  assert.equal(getTurnDurationSeconds(100), 5);
  assert.equal(getTurnDurationSeconds(200), 5);
});

test('getMistakeHpPenalty and classifyLocalWordInput enforce penalties and Wildcard bypass', () => {
  assert.equal(getMistakeHpPenalty('misspelled'), 5);
  assert.equal(getMistakeHpPenalty('wrong_letter'), 10);
  assert.equal(getMistakeHpPenalty('already_used'), 10);
  assert.equal(getMistakeHpPenalty('not_a_word'), 10);
  assert.equal(getMistakeHpPenalty('none'), 0);

  const wrong = classifyLocalWordInput('Tiger', 'M', ['Ember'], false);
  assert.equal(wrong.ok, false);
  if (!wrong.ok) {
    assert.equal(wrong.errorType, 'wrong_letter');
    assert.equal(wrong.feedbackMessage, "Must start with 'M'");
    assert.equal(wrong.hpPenalty, 10);
  }

  // Wildcard lets any starting letter pass
  const wild = classifyLocalWordInput('Tiger', 'M', ['Ember'], true);
  assert.deepEqual(wild, { ok: true, normalizedWord: 'Tiger' });

  // Duplicate still rejected even with Wildcard
  const dup = classifyLocalWordInput('Ember', 'M', ['Ember'], true);
  assert.equal(dup.ok, false);
  if (!dup.ok) {
    assert.equal(dup.errorType, 'already_used');
    assert.equal(dup.hpPenalty, 10);
  }

  // Close spelling typo reaches Gemini without being blocked locally
  const typo = classifyLocalWordInput('ELPHANT', 'E', [], false);
  assert.deepEqual(typo, { ok: true, normalizedWord: 'Elphant' });
  assert.equal(findClosestSpellingSuggestion('ELPHANT', 'E'), 'ELEPHANT');
});

test('replaceLatestAiTurnWord resets retiredWords on starter reroll and resetChainAfterTimeout starts fresh', () => {
  const s0 = createInitialWordChainState(
    { word: 'Prism', emoji: '🌈', meaning: 'noun — a glass block that splits light' },
    1000,
    'starter-1'
  );
  const rerolled = replaceLatestAiTurnWord(s0, {
    word: 'Planet',
    emoji: '🪐',
    meaning: 'noun — a celestial body orbiting a star',
    source: 'fallback',
  });
  assert.equal(rerolled.turns[0].word, 'Planet');
  assert.equal(rerolled.turns[0].meaning, 'noun — a celestial body orbiting a star');
  assert.equal(rerolled.requiredLetter, 'T');
  assert.deepEqual(getDisplayedChainWords(rerolled), ['Planet']);
  assert.deepEqual(rerolled.retiredWords, []);

  const reset = resetChainAfterTimeout(rerolled, 'timeout-2', 2000);
  assert.equal(reset.turns.length, 1);
  assert.equal(reset.playerScore, 0);
  assert.notEqual(reset.requiredLetter, 'T');
  assert.ok(reset.turns[0].meaning && reset.turns[0].meaning.includes('—'));
});

test('exact-match active chain validation accepts "numb" after "Ocean" and never false-positives on substrings or retired words', () => {
  const s0 = createInitialWordChainState(
    { word: 'Ocean', emoji: '🌊', meaning: 'noun — a vast expanse of salt water' },
    1000,
    'starter-ocean'
  );
  assert.deepEqual(getDisplayedChainWords(s0), ['Ocean']);
  assert.equal(isExactWordInChain('numb', getDisplayedChainWords(s0)), false);
  assert.equal(isExactWordInChain('oceanic', getDisplayedChainWords(s0)), false);
  assert.equal(isExactWordInChain('cea', getDisplayedChainWords(s0)), false);
  assert.equal(isExactWordInChain('  OCEAN  ', getDisplayedChainWords(s0)), true);

  // Submitting "numb" after "Ocean" must pass cleanly
  const checkNumb = classifyLocalWordInput('numb', s0.requiredLetter, getDisplayedChainWords(s0), false);
  assert.deepEqual(checkNumb, { ok: true, normalizedWord: 'Numb' });

  // Submitting "Ocean" again with extra spaces / lowercase must be rejected as exact duplicate
  const checkOceanDup = classifyLocalWordInput(
    '  ocean ',
    s0.requiredLetter,
    getDisplayedChainWords(s0),
    true
  );
  assert.equal(checkOceanDup.ok, false);
  if (!checkOceanDup.ok) {
    assert.equal(checkOceanDup.errorType, 'already_used');
    assert.equal(checkOceanDup.feedbackMessage, 'Already used in this chain!');
  }

  // Words only in retiredWords (not visibly displayed) must NOT trigger duplicate on displayed chain
  const withRetired = { ...s0, retiredWords: ['Numb'] };
  assert.deepEqual(getDisplayedChainWords(withRetired), ['Ocean']);
  assert.deepEqual(
    classifyLocalWordInput('numb', withRetired.requiredLetter, getDisplayedChainWords(withRetired), false),
    { ok: true, normalizedWord: 'Numb' }
  );
});



