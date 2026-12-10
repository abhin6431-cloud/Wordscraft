import {
  HarmBlockThreshold,
  HarmCategory,
  ThinkingLevel,
  Type,
  type GenerateContentConfig,
} from '@google/genai';
import { GOOGLE_PLAY_SYSTEM_PROMPT } from '../game/craftCompliance.ts';

export const GEMINI_CRAFT_TEMPERATURE = 0.65;

const GEMINI_4_MODELS = new Set([
  'gemini-4-hydrogen',
  'gemini-4-argon',
  'gemini-4-carbon',
]);

export const GEMINI_CRAFT_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    name: {
      type: Type.STRING,
      description:
        '1 to 2 words in Title Case representing the combined concept. Never return Dust.',
    },
    emoji: {
      type: Type.STRING,
      description: 'A single Unicode emoji matching the concept.',
    },
    meaning: {
      type: Type.STRING,
      description: 'A concise 1-sentence meaning under 15 words defining the concept.',
    },
  },
  required: ['name', 'emoji', 'meaning'],
};

export const GEMINI_CRAFT_SAFETY_SETTINGS = [
  {
    category: HarmCategory.HARM_CATEGORY_HATE_SPEECH,
    threshold: HarmBlockThreshold.BLOCK_LOW_AND_ABOVE,
  },
  {
    category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT,
    threshold: HarmBlockThreshold.BLOCK_LOW_AND_ABOVE,
  },
  // Use BLOCK_ONLY_HIGH for Harassment & Dangerous Content so game words (Fire, Lava, Bomb, Blade) are not blocked:
  {
    category: HarmCategory.HARM_CATEGORY_HARASSMENT,
    threshold: HarmBlockThreshold.BLOCK_ONLY_HIGH,
  },
  {
    category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT,
    threshold: HarmBlockThreshold.BLOCK_ONLY_HIGH,
  },
];

export function buildGeminiCraftConfig(
  modelId: string,
  abortSignal?: AbortSignal
): GenerateContentConfig {
  const isGemini4 = GEMINI_4_MODELS.has(modelId);

  const config: GenerateContentConfig = {
    systemInstruction: GOOGLE_PLAY_SYSTEM_PROMPT,
    ...(isGemini4 ? {} : { temperature: GEMINI_CRAFT_TEMPERATURE }),
    responseMimeType: 'application/json',
    responseSchema: GEMINI_CRAFT_RESPONSE_SCHEMA,
    safetySettings: GEMINI_CRAFT_SAFETY_SETTINGS,
    ...(abortSignal ? { abortSignal } : {}),
  };

  if (modelId === 'gemini-4-hydrogen') {
    config.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
  }

  return config;
}

export const WORD_CHAIN_TEMPERATURE = 0.7;

export const WORD_CHAIN_SYSTEM_PROMPT = `You are the referee and competitive 1v1 rival in a family-friendly English Word Chain battle game.
Analyze the player's submitted word and respond ONLY in valid JSON matching the exact schema:
- isValid: boolean (true ONLY if the word is a real, standard, family-friendly English single word matching all active rules).
- errorType: "none" | "misspelled" | "wrong_letter" | "already_used" | "not_a_word".
- suggestedSpelling: string or null. If errorType is "misspelled", provide the closest real English word in UPPERCASE (e.g., "ELEPHANT" for "ELPHANT"). Otherwise null.
- feedbackMessage: string or null. Null if isValid is true. If misspelled, write "Spelling mistake! Did you mean [SUGGESTION]?". Otherwise write the exact short reason (e.g., "Must start with 'M'", "Already used in this chain!", or "Not a recognized English word").
- playerWordMeaning: string or null. If isValid is false, MUST be null. If isValid is true, provide a concise 1-line dictionary meaning with part of speech in the format "part of speech — short definition" (e.g., "noun — a transparent glass block that splits light").
- aiReplyWord: string or null. If isValid is false, MUST be null. If isValid is true, pick ONE valid, family-friendly, unrepeated English single word (3-14 letters, no spaces) starting with the player's last letter.
- aiReplyEmoji: string or null. Single matching Unicode emoji for aiReplyWord (null if isValid is false).
- aiReplyMeaning: string or null. Concise 1-line dictionary meaning with part of speech for aiReplyWord in the format "part of speech — short definition" (null if isValid is false).
- aiReactionTaunt: short, punchy 1-sentence competitive reaction (under 14 words). Be impressed by 8+ letter words, rattled by trap endings (Q/Z/X/J/K/V), teasing on spelling mistakes, or smug when forcing a tricky letter!
Rules:
1. If wildcardActive is true, SKIP the starting-letter check for the player's word.
2. If reroll is true, skip validating the player word, set isValid: true, errorType: "none", suggestedSpelling: null, feedbackMessage: null, playerWordMeaning: null, and return a brand-new unrepeated aiReplyWord starting with the requested letter, plus aiReplyEmoji, aiReplyMeaning, and a playful aiReactionTaunt.
3. Keep all words and taunts strictly family-friendly.
4. Exact-match duplicate checking against the active match chain is ALREADY enforced before calling you. NEVER return errorType "already_used" unless the player's exact case-insensitive word literally appears in the provided active chain list (never match substrings or unrelated words).`;

export const GEMINI_WORD_CHAIN_SYSTEM_PROMPT = WORD_CHAIN_SYSTEM_PROMPT;

export const GEMINI_WORD_CHAIN_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    isValid: {
      type: Type.BOOLEAN,
      description: 'True if the submitted player word is a real, valid, unrepeated English word.',
    },
    errorType: {
      type: Type.STRING,
      enum: ['none', 'misspelled', 'wrong_letter', 'already_used', 'not_a_word'],
      description: 'Exact classification of the validation result.',
    },
    suggestedSpelling: {
      type: Type.STRING,
      nullable: true,
      description: 'Suggested correct spelling when errorType is misspelled; otherwise null.',
    },
    feedbackMessage: {
      type: Type.STRING,
      nullable: true,
      description: 'Clear player-facing error feedback when isValid is false; otherwise null.',
    },
    playerWordMeaning: {
      type: Type.STRING,
      nullable: true,
      description: 'Concise 1-line part of speech and definition for the player word, or null if invalid.',
    },
    aiReplyWord: {
      type: Type.STRING,
      nullable: true,
      description: 'Valid unrepeated English single word starting with the player word last letter, or null if invalid.',
    },
    aiReplyEmoji: {
      type: Type.STRING,
      nullable: true,
      description: 'Single Unicode emoji matching aiReplyWord, or null if invalid.',
    },
    aiReplyMeaning: {
      type: Type.STRING,
      nullable: true,
      description: 'Concise 1-line part of speech and definition for aiReplyWord, or null if invalid.',
    },
    aiReactionTaunt: {
      type: Type.STRING,
      description: 'Short 1-sentence competitive AI reaction to the move.',
    },
  },
  required: [
    'isValid',
    'errorType',
    'suggestedSpelling',
    'feedbackMessage',
    'playerWordMeaning',
    'aiReplyWord',
    'aiReplyEmoji',
    'aiReplyMeaning',
    'aiReactionTaunt',
  ],
};

export function buildGeminiWordChainConfig(
  modelId: string,
  abortSignal?: AbortSignal
): GenerateContentConfig {
  const isGemini4 = GEMINI_4_MODELS.has(modelId);

  return {
    systemInstruction: WORD_CHAIN_SYSTEM_PROMPT,
    ...(modelId === 'gemini-4-hydrogen'
      ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
      : isGemini4
        ? {}
        : { temperature: WORD_CHAIN_TEMPERATURE }),
    responseMimeType: 'application/json',
    responseSchema: GEMINI_WORD_CHAIN_RESPONSE_SCHEMA,
    safetySettings: GEMINI_CRAFT_SAFETY_SETTINGS,
    ...(abortSignal ? { abortSignal } : {}),
  };
}
