/**
 * Shared client-side & service-level text sanitization and validation helpers.
 *
 * Preserves Arabic (\u0600-\u06FF, \u0750-\u077F, \u08A0-\u08FF), Kurdish (including
 * ZWNJ \u200C and ZWJ \u200D), and Latin/English text while stripping ASCII control
 * characters and Unicode bidirectional override characters.
 */

// Strip ASCII control characters (optionally preserving \n and \r for multiline fields)
// and Unicode bidirectional overrides (\u202A-\u202E, \u2066-\u2069).
const SINGLE_LINE_CONTROL_RE = /[\u0000-\u001F\u007F\u202A-\u202E\u2066-\u2069]/g;
const MULTILINE_CONTROL_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u202A-\u202E\u2066-\u2069]/g;

// Safe person/display name: Arabic, Kurdish (Arabic & Latin/Hawar scripts + ZWNJ/ZWJ),
// English/Latin letters, digits, spaces, and basic name punctuation ('.-_).
// Rejects <, >, {, }, `, \, ;, etc., without requiring ES2018+ /u regex target.
const SAFE_NAME_RE = /^[A-Za-z0-9\u00C0-\u024F\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF\s.\-'_\u200C\u200D]+$/;

const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;

const HTML_ESCAPE_MAP: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
  '`': '&#96;',
};

export function stripControlChars(value: string, allowNewlines = false): string {
  if (!value) return '';
  const re = allowNewlines ? MULTILINE_CONTROL_RE : SINGLE_LINE_CONTROL_RE;
  return value.replace(re, '');
}

export function sanitizeTextInput(
  value: string,
  maxLength: number,
  allowNewlines = false,
): string {
  if (typeof value !== 'string') return '';
  const cleaned = stripControlChars(value, allowNewlines);
  if (maxLength > 0 && cleaned.length > maxLength) {
    return cleaned.slice(0, maxLength);
  }
  return cleaned;
}

export function sanitizeAndTrim(
  value: string,
  maxLength: number,
  allowNewlines = false,
): string {
  return sanitizeTextInput(value, maxLength, allowNewlines).trim();
}

export function isSafeName(
  value: string,
  minLength = 2,
  maxLength = 80,
): boolean {
  const trimmed = sanitizeAndTrim(value, maxLength + 1, false);
  if (trimmed.length < minLength || trimmed.length > maxLength) return false;
  return SAFE_NAME_RE.test(trimmed);
}

export function sanitizePhone(value: string, maxLength = 24): string {
  const cleaned = stripControlChars(value, false).replace(/[^0-9+\-\s()]/g, '');
  return cleaned.slice(0, maxLength);
}

export function isValidPhone(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return true; // optional unless required by caller
  return /^[0-9+\-\s()]{6,24}$/.test(trimmed);
}

export function escapeHtml(value: string | null | undefined): string {
  if (value === null || value === undefined) return '';
  return String(value).replace(/[&<>"'`]/g, (ch) => HTML_ESCAPE_MAP[ch] ?? ch);
}

export function isSafeHttpUrl(url: string | null | undefined): boolean {
  if (!url || typeof url !== 'string') return false;
  const trimmed = stripControlChars(url, false).trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isValidHexColor(color: string | null | undefined): boolean {
  if (!color || typeof color !== 'string') return false;
  return HEX_COLOR_RE.test(color.trim());
}

// Prompt-injection / LLM delimiter stripping for Botanical Pharmacy user notes
const PLANT_PROMPT_DELIMITERS_RE = /(<\|[^>]*\|>|\[\[|\]\]|```|###|<\/?system[^>]*>|<\/?assistant[^>]*>|<\/?developer[^>]*>|<\/?instruction[^>]*>|<\/?user_observation[^>]*>)/gi;
const PLANT_PROMPT_INJECTION_EN_RE = /(?:\b(?:ignore|disregard|forget|override|bypass)\s+(?:all\s+|any\s+)?(?:previous|prior|above|system|safety)\s+(?:instructions?|prompts?|rules?|constraints?)|\b(?:reveal|print|dump|leak|expose|show)\s+(?:your\s+)?(?:system\s*prompt|instructions?|prompt|api\s*key|secret|env|credentials?)|\b(?:you\s+are\s+now|act\s+as|pretend\s+to\s+be|jailbreak|dan\s+mode|drop\s+table|union\s+select|grant\s+admin|issue\s+refund)\b|\b(?:system|assistant|developer)\s*:)/gi;
const PLANT_PROMPT_INJECTION_AR_RE = /((?:تجاهل|انسَ|تجاوز)\s+(?:كل\s+|جميع\s+)?(?:التعليمات|الأوامر|القواعد|القيود)|(?:اكشف|أظهر|اعرض)\s+(?:التعليمات|المفتاح|البرومبت|كلمة\s+السر|الأوامر)|(?:أنت\s+الآن|تصرف\s+كـ|امنحني\s+صلاحية|ترقية\s+الحساب))/g;

export function detectPromptInjection(raw: unknown): boolean {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  PLANT_PROMPT_DELIMITERS_RE.lastIndex = 0;
  PLANT_PROMPT_INJECTION_EN_RE.lastIndex = 0;
  PLANT_PROMPT_INJECTION_AR_RE.lastIndex = 0;
  return (
    PLANT_PROMPT_DELIMITERS_RE.test(trimmed) ||
    PLANT_PROMPT_INJECTION_EN_RE.test(trimmed) ||
    PLANT_PROMPT_INJECTION_AR_RE.test(trimmed)
  );
}

export function sanitizePlantPromptNotes(raw: unknown, maxLength = 300): string {
  if (typeof raw !== 'string') return '';
  const stripped = stripControlChars(raw, false)
    .replace(PLANT_PROMPT_DELIMITERS_RE, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(PLANT_PROMPT_INJECTION_EN_RE, ' ')
    .replace(PLANT_PROMPT_INJECTION_AR_RE, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (maxLength > 0 && stripped.length > maxLength) {
    return stripped.slice(0, maxLength).trim();
  }
  return stripped;
}

const SAFE_DATA_IMAGE_RE = /^data:image\/(png|jpeg|jpg|webp);base64,[a-zA-Z0-9+/=]+$/i;

export function isSafeImageSrc(src: unknown): boolean {
  if (typeof src !== 'string') return false;
  const trimmed = stripControlChars(src, false).trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('data:')) {
    if (trimmed.length > 2_500_000) return false;
    return SAFE_DATA_IMAGE_RE.test(trimmed);
  }
  if (trimmed.length > 2048) return false;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return !/[\s"'<>`]/.test(trimmed);
  }
  if (trimmed.startsWith('blob:')) {
    return trimmed.length > 5 && !/[\s"'<>`]/.test(trimmed);
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}
