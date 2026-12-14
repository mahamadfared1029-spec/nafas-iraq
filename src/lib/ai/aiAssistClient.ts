import {
  getSupabaseAnonKey,
  getSupabaseClient,
  getSupabaseUrl,
  isSupabaseConfigured,
} from '@/lib/supabase/client';
import { Language, PollutionCategory, SeverityLevel } from '@/types';

export type AiAssistTask = 'report_photo_triage' | 'voice_report' | 'translate';

export interface ReportAiSuggestion {
  category: PollutionCategory;
  severity: SeverityLevel;
  isHazardous: boolean;
  hazardNote?: string;
  title: string;
  description: string;
  confidence: 'high' | 'medium' | 'low';
  isEnvironmentalIssue?: boolean;
  transcript?: string;
}

export type AiAssistResult<T> =
  | { ok: true; data: T; remainingToday?: number }
  | { ok: false; code: string; message?: string };

const RECORDER_MIME_CANDIDATES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/ogg;codecs=opus',
  'audio/mp4',
] as const;

const translationCache = new Map<string, string>();

export function normalizeAudioMime(mime: string): string {
  return mime.split(';')[0].trim().toLowerCase();
}

export function pickRecorderMime(): string {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return '';
  }
  for (const candidate of RECORDER_MIME_CANDIDATES) {
    if (MediaRecorder.isTypeSupported(candidate)) {
      return candidate;
    }
  }
  return '';
}

export function translationCacheKey(target: Language, text: string): string {
  return `${target}::${text}`;
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      if (commaIdx === -1) {
        reject(new Error('Invalid data URL'));
        return;
      }
      resolve(result.slice(commaIdx + 1));
    };
    reader.onerror = () => reject(reader.error || new Error('Failed to read audio blob'));
    reader.readAsDataURL(blob);
  });
}

export async function callAiAssist<T>(
  task: AiAssistTask,
  payload: Record<string, unknown>
): Promise<AiAssistResult<T>> {
  const supabaseUrl = getSupabaseUrl();
  const supabaseAnonKey = getSupabaseAnonKey();

  if (!isSupabaseConfigured() || !supabaseUrl || !supabaseAnonKey) {
    return { ok: false, code: 'NOT_CONFIGURED' };
  }

  try {
    const supabase = getSupabaseClient();
    const { data: sessionData } = await supabase.auth.getSession();
    const accessToken = sessionData?.session?.access_token;

    if (!accessToken && task !== 'translate') {
      return { ok: false, code: 'AUTH_REQUIRED' };
    }

    const res = await fetch(`${supabaseUrl}/functions/v1/ai-assist`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: supabaseAnonKey,
        Authorization: `Bearer ${accessToken || supabaseAnonKey}`,
      },
      body: JSON.stringify({ task, ...payload }),
    });

    if (res.status === 404) {
      return { ok: false, code: 'NOT_CONFIGURED' };
    }

    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.result) {
      return {
        ok: false,
        code: typeof data?.error === 'string' ? data.error : 'AI_ERROR',
        message: typeof data?.message === 'string' ? data.message : undefined,
      };
    }

    return {
      ok: true,
      data: data.result as T,
      remainingToday: typeof data.remainingToday === 'number' ? data.remainingToday : undefined,
    };
  } catch {
    return { ok: false, code: 'NETWORK_ERROR' };
  }
}

export async function translateTexts(
  texts: string[],
  target: Language
): Promise<AiAssistResult<string[]>> {
  if (texts.length === 0) {
    return { ok: false, code: 'INVALID_INPUT' };
  }

  const allCached = texts.every(
    (item) => !item.trim() || translationCache.has(translationCacheKey(target, item))
  );
  if (allCached) {
    return {
      ok: true,
      data: texts.map((item) =>
        item.trim() ? (translationCache.get(translationCacheKey(target, item)) as string) : item
      ),
    };
  }

  const res = await callAiAssist<{ translations?: string[] }>('translate', {
    texts,
    targetLanguage: target,
  });

  if (!res.ok) return res;

  const translated = Array.isArray(res.data?.translations) ? res.data.translations : null;
  if (!translated || translated.length !== texts.length) {
    return { ok: false, code: 'AI_PARSE_FAILED' };
  }

  texts.forEach((orig, idx) => {
    if (orig.trim() && typeof translated[idx] === 'string') {
      translationCache.set(translationCacheKey(target, orig), translated[idx]);
    }
  });

  return {
    ok: true,
    data: translated,
    remainingToday: res.remainingToday,
  };
}
