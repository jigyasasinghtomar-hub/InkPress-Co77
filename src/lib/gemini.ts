import { GoogleGenAI, Type } from '@google/genai';

const VALID_MODELS = new Set([
  'gemini-helium',
  'gemini-4-hydrogen',
  'gemini-4-argon',
  'gemini-3.1-flash-lite',
]);

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new GeminiUnavailableError(
      'Google Gemini is not configured yet. Please add a valid GEMINI_API_KEY in Settings > Secrets.',
      503,
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export class GeminiUnavailableError extends Error {
  status: number;
  constructor(message: string, status = 503) {
    super(message);
    this.status = status;
  }
}

export function resolveGeminiModel(requestedMode?: 'standard' | 'deep'): string {
  const envModel = process.env.GEMINI_MODEL?.trim();
  if (envModel && VALID_MODELS.has(envModel)) {
    return envModel;
  }
  if (requestedMode === 'deep') {
    return 'gemini-4-hydrogen';
  }
  return 'gemini-helium';
}

// Per-user sliding window rate limiter (20 requests / 10 minutes)
const rateBucket = new Map<string, number[]>();

export function checkAiRateLimit(key: string, maxRequests = 20, windowMs = 10 * 60 * 1000): boolean {
  const now = Date.now();
  const timestamps = (rateBucket.get(key) || []).filter((t) => now - t < windowMs);
  if (timestamps.length >= maxRequests) {
    rateBucket.set(key, timestamps);
    return false;
  }
  timestamps.push(now);
  rateBucket.set(key, timestamps);
  return true;
}

export function sanitizeAiInput(input: string, maxLength = 20000): string {
  return (input || '').trim().slice(0, maxLength);
}

function mapGeminiError(err: unknown): GeminiUnavailableError {
  if (err instanceof GeminiUnavailableError) {
    return err;
  }
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
    return new GeminiUnavailableError(
      'Google Gemini rate limit reached. Please wait a moment and try again.',
      429,
    );
  }
  if (
    msg.includes('403') ||
    msg.includes('401') ||
    msg.includes('API_KEY') ||
    msg.includes('API key') ||
    msg.includes('PERMISSION_DENIED') ||
    msg.includes('INVALID_ARGUMENT')
  ) {
    return new GeminiUnavailableError(
      'Google Gemini rejected the request. Please verify your GEMINI_API_KEY in Settings > Secrets.',
      403,
    );
  }
  return new GeminiUnavailableError(
    'Google Gemini is temporarily unavailable. Please try again later.',
    502,
  );
}

function extractJsonObject(raw: string): string {
  const trimmed = raw.trim();
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch && fenceMatch[1]) {
    return fenceMatch[1].trim();
  }
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

export interface GenerateTextOptions {
  prompt: string;
  systemInstruction: string;
  mode?: 'standard' | 'deep';
}

export async function runGeminiText(options: GenerateTextOptions): Promise<{
  text: string;
  model: string;
  mode: 'standard' | 'deep';
}> {
  const ai = getClient();
  const mode = options.mode === 'deep' ? 'deep' : 'standard';
  const model = resolveGeminiModel(mode);

  try {
    const interaction = await ai.interactions.create({
      model,
      input: options.prompt,
      system_instruction: options.systemInstruction,
      store: false,
    });

    const text = (interaction.output_text || '').trim();
    if (!text) {
      throw new GeminiUnavailableError(
        'Google Gemini returned an empty response. Please try rephrasing your prompt.',
        502,
      );
    }
    return { text, model, mode };
  } catch (err: unknown) {
    throw mapGeminiError(err);
  }
}

export async function runGeminiJson<T>(options: {
  prompt: string;
  systemInstruction: string;
  mode?: 'standard' | 'deep';
  responseSchema?: Record<string, unknown>;
  schemaDescription?: string;
}): Promise<{ data: T; model: string }> {
  const ai = getClient();
  const mode = options.mode === 'deep' ? 'deep' : 'standard';
  const model = resolveGeminiModel(mode);

  const schemaNote = options.schemaDescription
    ? `\n\nRespond ONLY with valid JSON matching this exact shape (no markdown fences, no extra text):\n${options.schemaDescription}`
    : options.responseSchema
      ? `\n\nRespond ONLY with valid JSON matching this schema (no markdown fences, no extra text):\n${JSON.stringify(options.responseSchema)}`
      : '\n\nRespond ONLY with a valid JSON object.';

  try {
    const interaction = await ai.interactions.create({
      model,
      input: options.prompt,
      system_instruction: `${options.systemInstruction}${schemaNote}`,
      store: false,
    });

    const raw = (interaction.output_text || '').trim();
    if (!raw) {
      throw new GeminiUnavailableError(
        'Google Gemini returned an empty structured response.',
        502,
      );
    }
    const parsed = JSON.parse(extractJsonObject(raw)) as T;
    return { data: parsed, model };
  } catch (err: unknown) {
    if (err instanceof SyntaxError) {
      throw new GeminiUnavailableError(
        'Google Gemini returned an unexpected format. Please try again.',
        502,
      );
    }
    throw mapGeminiError(err);
  }
}

export { Type };
