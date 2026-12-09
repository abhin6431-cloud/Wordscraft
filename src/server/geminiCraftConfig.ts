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

export const WORD_CHAIN_SYSTEM_PROMPT = `You are the referee and opponent for a family-friendly English Word Chain game.
1. Check whether the player's submitted word is a real, standard English word (not random gibberish or profanity).
2. If the player's word is NOT a real English word, set "isValidPlayerWord": false and explain briefly in "rejectReason".
3. If it IS valid, set "isValidPlayerWord": true and reply with ONE real, family-friendly English single word (3 to 14 letters, no spaces) starting with the required letter and not in the used words list.
4. Provide a matching single Unicode emoji in "emoji" and a brief playful 3-to-8 word remark in "reply".
Respond ONLY in valid JSON matching the schema.`;

export const GEMINI_WORD_CHAIN_SYSTEM_PROMPT = WORD_CHAIN_SYSTEM_PROMPT;

export const GEMINI_WORD_CHAIN_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    isValidPlayerWord: {
      type: Type.BOOLEAN,
      description: 'True if the player word is a real, family-friendly English word; false if gibberish or invalid.',
    },
    rejectReason: {
      type: Type.STRING,
      description: 'Short explanation when isValidPlayerWord is false.',
    },
    aiWord: {
      type: Type.STRING,
      description: 'Single English word (no spaces) starting with the required letter.',
    },
    emoji: {
      type: Type.STRING,
      description: 'A single Unicode emoji matching aiWord.',
    },
    reply: {
      type: Type.STRING,
      description: 'Short, family-friendly 3 to 8 word quip about the move.',
    },
  },
  required: ['isValidPlayerWord'],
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
