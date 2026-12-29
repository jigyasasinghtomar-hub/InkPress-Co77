import { GoogleGenAI, Type } from '@google/genai';

const VALID_MODELS = new Set([
  'gemini-helium',
  'gemini-4-hydrogen',
  'gemini-3.5-flash-lite',
]);

const REQUEST_TIMEOUT_MS = 18_000;
const DEEP_PRIMARY_TIMEOUT_MS = 16_000;
const RETRY_DELAY_MS = 500;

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
      timeout: REQUEST_TIMEOUT_MS,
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
  return requestedMode === 'deep' ? 'gemini-helium' : 'gemini-3.5-flash-lite';
}

function resolveThinkingLevel(mode: 'standard' | 'deep', model: string): 'minimal' | 'low' | 'medium' | undefined {
  if (model === 'gemini-3.5-flash-lite') return undefined;
  return mode === 'deep' ? 'medium' : 'minimal';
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

function isTransientError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  const status = (err as { status?: number })?.status;
  return (
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504 ||
    msg.includes('503') ||
    msg.includes('500') ||
    msg.includes('504') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('high demand') ||
    msg.includes('temporarily') ||
    msg.includes('timed out') ||
    msg.includes('timeout') ||
    msg.includes('AbortError') ||
    msg.includes('fetch failed')
  );
}

function mapGeminiError(err: unknown): GeminiUnavailableError {
  if (err instanceof GeminiUnavailableError) {
    return err;
  }
  const msg = err instanceof Error ? err.message : String(err);
  const status = (err as { status?: number })?.status;
  console.error('Gemini API error:', { status, message: msg.slice(0, 300) });

  if (status === 429 || msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
    return new GeminiUnavailableError(
      'Google Gemini rate limit reached. Please wait a moment and try again.',
      429,
    );
  }
  if (
    status === 403 ||
    status === 401 ||
    msg.includes('403') ||
    msg.includes('401') ||
    msg.includes('API_KEY') ||
    msg.includes('API key') ||
    msg.includes('PERMISSION_DENIED') ||
    msg.includes('INVALID_ARGUMENT')
  ) {
    return new GeminiUnavailableError(
      'Google Gemini rejected the request. Please check your GEMINI_API_KEY in Settings > Secrets.',
      403,
    );
  }
  if (status === 503 || msg.includes('503') || msg.includes('high demand') || msg.includes('UNAVAILABLE')) {
    return new GeminiUnavailableError(
      'Google Gemini is experiencing high demand right now. Please try again in a few seconds.',
      503,
    );
  }
  if (msg.includes('timeout') || msg.includes('timed out') || msg.includes('AbortError')) {
    return new GeminiUnavailableError(
      'Google Gemini took too long to respond. Please try again with a shorter prompt.',
      504,
    );
  }
  return new GeminiUnavailableError(
    'Google Gemini is temporarily unavailable. Please try again later.',
    502,
  );
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function normalizeJsonSchema(node: unknown): unknown {
  if (Array.isArray(node)) {
    return node.map(normalizeJsonSchema);
  }
  if (!node || typeof node !== 'object') {
    return node;
  }
  const obj = node as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (k === 'type' && typeof v === 'string') {
      out[k] = v.toLowerCase();
    } else {
      out[k] = normalizeJsonSchema(v);
    }
  }
  return out;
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

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

async function createInteractionWithRetry(
  ai: GoogleGenAI,
  primaryModel: string,
  params: {
    input: string;
    systemInstruction: string;
    mode: 'standard' | 'deep';
    responseFormat?: { type: 'text'; mime_type: 'application/json'; schema?: Record<string, unknown> };
  },
): Promise<{ outputText: string; modelUsed: string }> {
  const attempts: Array<{ model: string; thinkingLevel?: 'minimal' | 'low' | 'medium'; timeoutMs: number }> = [
    {
      model: primaryModel,
      thinkingLevel: resolveThinkingLevel(params.mode, primaryModel),
      timeoutMs: params.mode === 'deep' ? DEEP_PRIMARY_TIMEOUT_MS : REQUEST_TIMEOUT_MS,
    },
  ];

  // Fall back to the companion valid model on transient high-demand or timeout spikes
  if (primaryModel === 'gemini-3.5-flash-lite') {
    attempts.push({ model: 'gemini-helium', thinkingLevel: 'minimal', timeoutMs: REQUEST_TIMEOUT_MS });
  } else {
    attempts.push({ model: 'gemini-3.5-flash-lite', timeoutMs: REQUEST_TIMEOUT_MS });
  }

  let lastError: unknown;
  for (let i = 0; i < attempts.length; i++) {
    const attempt = attempts[i];
    if (i > 0) {
      await sleep(RETRY_DELAY_MS);
    }
    try {
      const requestBody: Record<string, unknown> = {
        model: attempt.model,
        input: params.input,
        system_instruction: params.systemInstruction,
        store: false,
      };
      if (attempt.thinkingLevel) {
        requestBody.generation_config = { thinking_level: attempt.thinkingLevel };
      }
      if (params.responseFormat) {
        requestBody.response_format = params.responseFormat;
      }

      const interaction = await withTimeout(
        ai.interactions.create(requestBody as any),
        attempt.timeoutMs,
        attempt.model,
      );
      return {
        outputText: (interaction.output_text || '').trim(),
        modelUsed: attempt.model,
      };
    } catch (err) {
      lastError = err;
      if (!isTransientError(err) || i === attempts.length - 1) {
        throw err;
      }
      console.warn(`Gemini attempt ${i + 1} (${attempt.model}) failed transiently, trying fallback (${attempts[i + 1].model})...`);
    }
  }
  throw lastError;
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
    const { outputText, modelUsed } = await createInteractionWithRetry(ai, model, {
      input: options.prompt,
      systemInstruction: options.systemInstruction,
      mode,
    });

    if (!outputText) {
      throw new GeminiUnavailableError(
        'Google Gemini returned an empty response. Please try rephrasing your prompt.',
        502,
      );
    }
    return { text: outputText, model: modelUsed, mode };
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

  const normalizedSchema = options.responseSchema
    ? (normalizeJsonSchema(options.responseSchema) as Record<string, unknown>)
    : undefined;

  const schemaNote = options.schemaDescription
    ? `\n\nRespond ONLY with valid JSON matching this exact shape:\n${options.schemaDescription}`
    : '';

  try {
    const { outputText, modelUsed } = await createInteractionWithRetry(ai, model, {
      input: options.prompt,
      systemInstruction: `${options.systemInstruction}${schemaNote}`,
      mode,
      responseFormat: {
        type: 'text',
        mime_type: 'application/json',
        ...(normalizedSchema ? { schema: normalizedSchema } : {}),
      },
    });

    if (!outputText) {
      throw new GeminiUnavailableError(
        'Google Gemini returned an empty structured response.',
        502,
      );
    }
    const parsed = JSON.parse(extractJsonObject(outputText)) as T;
    return { data: parsed, model: modelUsed };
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
