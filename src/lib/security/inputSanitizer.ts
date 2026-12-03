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
