import type { ProviderMetadata } from 'ai';

export type ThinkingLevel = 'minimal' | 'low' | 'medium' | 'high';

/** Benchmark-verified default (see README). Override with GEMINI_MODEL. */
const DEFAULT_MODEL = 'gemini-3.5-flash-lite';

export function getGeminiModelName(): string {
  return process.env.GEMINI_MODEL?.trim() || DEFAULT_MODEL;
}

/** Thinking levels supported by each model; invalid values fall back to "low". */
export function getThinkingLevel(): ThinkingLevel {
  const model = getGeminiModelName();
  let allowed: readonly ThinkingLevel[];
  if (model === 'gemini-3.8-flash') {
    allowed = ['low', 'medium', 'high'];
  } else if (model === 'gemini-3.5-flash-lite') {
    allowed = ['minimal', 'low', 'medium', 'high'];
  } else {
    allowed = ['low'];
  }
  const requested = process.env.GEMINI_THINKING_LEVEL?.trim().toLowerCase();
  return requested && allowed.includes(requested as ThinkingLevel)
    ? (requested as ThinkingLevel)
    : 'low';
}

export function googleProviderOptions(): ProviderMetadata {
  return {
    google: {
      thinkingConfig: {
        thinkingLevel: getThinkingLevel(),
        includeThoughts: false,
      },
    },
  };
}

/** Total chat timeout; overridable for testing (e.g. AI_CHAT_TIMEOUT_MS=1000). */
export function getChatTimeoutMs(): number {
  const raw = Number(process.env.AI_CHAT_TIMEOUT_MS);
  return Number.isFinite(raw) && raw >= 100 ? Math.trunc(raw) : 60000;
}
