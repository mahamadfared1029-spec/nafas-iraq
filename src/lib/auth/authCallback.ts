/**
 * NAFAS | نَفَس — Auth Callback Parsing, Redirect Builders & Error Localization
 * Handles static GitHub Pages redirects cleanly across in-app browsers (Telegram, Gmail, Chrome).
 */

import { getBasePath } from '@/lib/basePath';
import type { EmailOtpType } from '@supabase/supabase-js';

export type ParsedAuthCallback =
  | {
      kind: 'error';
      errorCode: string;
      errorDescription: string;
      messageAr: string;
    }
  | {
      kind: 'token_hash';
      tokenHash: string;
      otpType: EmailOtpType;
    }
  | {
      kind: 'pkce_code';
      code: string;
    }
  | {
      kind: 'implicit_tokens';
      accessToken: string;
      refreshToken: string;
      authType: string;
    }
  | {
      kind: 'none';
    };

const PRODUCTION_ROOT = 'https://mahamadfared1029-spec.github.io/nafas-iraq/';
const VALID_OTP_TYPES = new Set<string>([
  'signup',
  'invite',
  'magiclink',
  'recovery',
  'email_change',
  'email',
]);

/**
 * Build an absolute redirect URL honoring:
 * 1) Explicit NEXT_PUBLIC_SITE_URL env override (when configured in Vercel/Netlify/CI)
 * 2) Dynamic client origin + basePath (`/nafas-iraq/` on GitHub Pages, `/` locally)
 * 3) Live GitHub Pages production URL fallback (never localhost)
 */
export function buildAuthRedirectUrl(hashSuffix = ''): string {
  const normalizedHash = hashSuffix
    ? hashSuffix.startsWith('#')
      ? hashSuffix
      : `#${hashSuffix}`
    : '';

  const envSiteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (envSiteUrl) {
    const cleanSiteUrl = envSiteUrl.replace(/\/+$/, '');
    return `${cleanSiteUrl}/${normalizedHash}`;
  }

  if (typeof window !== 'undefined' && window.location?.origin) {
    const base = getBasePath();
    const rootPath = base ? `${base.replace(/\/$/, '')}/` : '/';
    return `${window.location.origin}${rootPath}${normalizedHash}`;
  }

  return `${PRODUCTION_ROOT}${normalizedHash}`;
}

/**
 * Translate Supabase auth redirect errors into clear Arabic user guidance.
 */
export function mapAuthCallbackErrorToArabic(errorCode: string, errorDescription: string): string {
  const code = (errorCode || '').trim().toLowerCase();
  const desc = (errorDescription || '').trim().toLowerCase();

  if (code === 'otp_expired' || desc.includes('expired') || desc.includes('invalid or has expired')) {
    return 'انتهت صلاحية رابط التأكيد أو تم استخدامه مسبقاً. يمكنك إدخال رمز التفعيل المكون من 6 أرقام أو طلب رسالة تفعيل جديدة.';
  }

  if (
    desc.includes('code verifier') ||
    desc.includes('pkce') ||
    code === 'flow_state_not_found' ||
    desc.includes('flow state')
  ) {
    return 'تعذّر إكمال التحقق التلقائي لأن الرابط فُتح في متصفح مختلف عن المتصفح الذي سجّلت منه. أدخل رمز التحقق (6 أرقام) الموجود في رسالة البريد أو اطلب رمز تفعيل جديداً هنا.';
  }

  if (code === 'access_denied' || desc.includes('access_denied')) {
    return 'لم يكتمل تأكيد البريد الإلكتروني أو تم رفض الطلب. يرجى استخدام زر «إعادة إرسال رمز التفعيل» أو إدخال الرمز يدوياً.';
  }

  return 'تعذّر إتمام تفعيل البريد الإلكتروني عبر الرابط. أدخل رمز التحقق المرسل لبريدك أو اضغط «إعادة إرسال رمز التفعيل».';
}

function splitHashParams(rawHash: string): URLSearchParams {
  const stripped = (rawHash || '').replace(/^#/, '').trim();
  if (!stripped) return new URLSearchParams();
  // Support both `#access_token=...&...` and `#view?access_token=...`
  const qIdx = stripped.indexOf('?');
  if (qIdx >= 0) {
    return new URLSearchParams(stripped.slice(qIdx + 1));
  }
  if (stripped.includes('=')) {
    return new URLSearchParams(stripped);
  }
  return new URLSearchParams();
}

/**
 * Inspect both URL query string (`?code=`, `?token_hash=`, `?error=`) and hash (`#access_token=`, `#error=`)
 * BEFORE any client router strips or overwrites parameters.
 */
export function parseAuthCallbackUrl(search: string, hash: string): ParsedAuthCallback {
  const searchParams = new URLSearchParams((search || '').replace(/^\?/, ''));
  const hashParams = splitHashParams(hash);

  const error = hashParams.get('error') || searchParams.get('error') || '';
  const errorCode = hashParams.get('error_code') || searchParams.get('error_code') || '';
  const errorDescription =
    hashParams.get('error_description') || searchParams.get('error_description') || '';

  if (error || errorCode || errorDescription) {
    return {
      kind: 'error',
      errorCode: errorCode || error,
      errorDescription,
      messageAr: mapAuthCallbackErrorToArabic(errorCode || error, errorDescription),
    };
  }

  const tokenHash = searchParams.get('token_hash') || hashParams.get('token_hash');
  const rawType = (searchParams.get('type') || hashParams.get('type') || 'signup').toLowerCase();
  if (tokenHash) {
    const otpType = (VALID_OTP_TYPES.has(rawType) ? rawType : 'signup') as EmailOtpType;
    return {
      kind: 'token_hash',
      tokenHash,
      otpType,
    };
  }

  const code = searchParams.get('code') || hashParams.get('code');
  if (code) {
    return {
      kind: 'pkce_code',
      code,
    };
  }

  const accessToken = hashParams.get('access_token');
  const refreshToken = hashParams.get('refresh_token') || '';
  if (accessToken) {
    return {
      kind: 'implicit_tokens',
      accessToken,
      refreshToken,
      authType: rawType || 'signup',
    };
  }

  return { kind: 'none' };
}

/**
 * Returns true whenever the current URL holds active Supabase auth callback tokens, codes, or errors.
 */
export function hasAuthCallbackParams(search: string, hash: string): boolean {
  return parseAuthCallbackUrl(search, hash).kind !== 'none';
}

/**
 * Clean auth tokens/errors from browser address bar after processing, preserving basePath.
 */
export function cleanAuthParamsFromUrl(preserveHash = ''): void {
  if (typeof window === 'undefined' || !window.history?.replaceState) return;
  try {
    const base = getBasePath();
    const rootPath = base ? `${base.replace(/\/$/, '')}/` : '/';
    const normalizedHash = preserveHash
      ? preserveHash.startsWith('#')
        ? preserveHash
        : `#${preserveHash}`
      : '';
    window.history.replaceState(null, '', `${rootPath}${normalizedHash}`);
  } catch {
    // ignore sandbox history errors
  }
}
