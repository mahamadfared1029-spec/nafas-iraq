export const GEMINI_INTERACTIONS_URL =
  'https://generativelanguage.googleapis.com/v1beta/interactions';

export const GEMINI_MODEL_CANDIDATES = [
  'gemini-4-hydrogen',
  'gemini-4-neon',
  'gemini-3.5-flash-lite',
] as const;

export const GEMINI_API_REVISION = '2026-05-20';

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Extracts text from a Gemini Interactions REST response.
 * Supports current `steps[]` (`model_output` -> `content[]`), legacy `outputs[]`,
 * and SDK `output_text` fallback.
 */
export function extractInteractionText(interaction: unknown): string {
  if (!isRecord(interaction)) return '';

  const steps = interaction.steps;
  if (Array.isArray(steps)) {
    const parts: string[] = [];
    for (const step of steps) {
      if (!isRecord(step) || step.type !== 'model_output') continue;
      const content = step.content;
      if (!Array.isArray(content)) continue;
      for (const item of content) {
        if (isRecord(item) && item.type === 'text' && typeof item.text === 'string') {
          parts.push(item.text);
        }
      }
    }
    const joined = parts.join('\n').trim();
    if (joined) return joined;
  }

  const outputs = interaction.outputs;
  if (Array.isArray(outputs)) {
    const legacyParts: string[] = [];
    for (const output of outputs) {
      if (isRecord(output) && output.type === 'text' && typeof output.text === 'string') {
        legacyParts.push(output.text);
      }
    }
    const joined = legacyParts.join('\n').trim();
    if (joined) return joined;
  }

  if (typeof interaction.output_text === 'string') {
    return interaction.output_text.trim();
  }

  return '';
}

/**
 * Strips leading/trailing Markdown code fences from a JSON response string.
 */
export function stripJsonFences(text: string): string {
  return text
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```$/i, '')
    .trim();
}

/**
 * Parses model text into a plain JSON object, or returns null on failure.
 */
export function parseModelJson(text: string): Record<string, unknown> | null {
  if (typeof text !== 'string' || !text.trim()) return null;
  try {
    const parsed: unknown = JSON.parse(stripJsonFences(text));
    return isRecord(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * Picks a value from a string enum list or returns the fallback.
 */
export function pickEnum<T extends string>(
  val: unknown,
  allowed: readonly T[],
  fallback: T
): T {
  if (typeof val === 'string' && (allowed as readonly string[]).includes(val)) {
    return val as T;
  }
  return fallback;
}

/**
 * Sanitizes and clamps untrusted model text output (strips HTML tags & control chars).
 */
export function clampText(val: unknown, maxLen: number, fallback = ''): string {
  if (typeof val !== 'string') return fallback;
  const cleaned = val
    .replace(/<\s*(script|style|iframe|object|embed)[^>]*>.*?<\s*\/\s*\1\s*>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
  return cleaned || fallback;
}

export interface CallGeminiInteractionOptions {
  apiKey: string;
  systemInstruction: string;
  input: unknown[];
  responseSchema?: Record<string, unknown>;
  models?: readonly string[];
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

export type CallGeminiInteractionResult =
  | { ok: true; text: string; model: string }
  | { ok: false; status: number };

/**
 * Calls the Gemini Interactions REST API with model fallback on 429/503/network errors.
 */
export async function callGeminiInteraction(
  opts: CallGeminiInteractionOptions
): Promise<CallGeminiInteractionResult> {
  const models = opts.models ?? GEMINI_MODEL_CANDIDATES;
  const timeoutMs = opts.timeoutMs ?? 15000;
  const fetchFn = opts.fetchImpl ?? fetch;
  let lastStatus = 503;

  for (const model of models) {
    try {
      const payload: Record<string, unknown> = {
        model,
        store: false,
        system_instruction: opts.systemInstruction,
        input: opts.input,
      };

      if (opts.responseSchema) {
        payload.response_format = {
          type: 'text',
          mime_type: 'application/json',
          schema: opts.responseSchema,
        };
      }

      const res = await fetchFn(GEMINI_INTERACTIONS_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': opts.apiKey,
          'Api-Revision': GEMINI_API_REVISION,
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(timeoutMs),
      });

      console.log('[gemini] interaction response', { model, status: res.status });

      if (res.ok) {
        const json: unknown = await res.json();
        return {
          ok: true,
          text: extractInteractionText(json),
          model,
        };
      }

      lastStatus = res.status;
      if (res.status !== 429 && res.status !== 503) {
        return { ok: false, status: res.status };
      }
    } catch {
      lastStatus = 504;
      console.error('[gemini] interaction request error', { model, status: lastStatus });
    }
  }

  return { ok: false, status: lastStatus };
}
