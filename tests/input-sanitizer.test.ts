import { describe, it, expect } from 'vitest';
import {
  stripControlChars,
  sanitizeTextInput,
  sanitizeAndTrim,
  isSafeName,
  sanitizePhone,
  isValidPhone,
  escapeHtml,
  isSafeHttpUrl,
  isValidHexColor,
} from '../src/lib/security/inputSanitizer';

describe('Input Sanitizer & XSS Helpers', () => {
  it('preserves Arabic, Sorani Kurdish (including ZWNJ/ZWJ), and English text', () => {
    const arabic = 'علي حسين الكرادة';
    const kurdish = 'کوردستان ڕۆژھەڵات نەورۆز\u200Cگیان';
    const english = "Sara Al-Mansoor's Tree 2026";

    expect(sanitizeAndTrim(arabic, 80)).toBe(arabic);
    expect(sanitizeAndTrim(kurdish, 80)).toBe(kurdish);
    expect(sanitizeAndTrim(english, 80)).toBe(english);

    expect(isSafeName(arabic, 2, 80)).toBe(true);
    expect(isSafeName(kurdish, 2, 80)).toBe(true);
    expect(isSafeName(english, 2, 80)).toBe(true);
  });

  it('strips ASCII control characters and Unicode bidi overrides', () => {
    const dirty = 'بغداد\u0000\u0007\u202E<script>\u2066';
    expect(stripControlChars(dirty)).toBe('بغداد<script>');
    expect(sanitizeTextInput('line1\nline2\u0000', 50, true)).toBe('line1\nline2');
    expect(sanitizeTextInput('line1\nline2\u0000', 50, false)).toBe('line1line2');
  });

  it('rejects unsafe characters in names while enforcing bounds', () => {
    expect(isSafeName('<img src=x onerror=alert(1)>', 2, 80)).toBe(false);
    expect(isSafeName('a', 2, 80)).toBe(false);
    expect(isSafeName('ب'.repeat(81), 2, 80)).toBe(false);
  });

  it('escapes HTML entities and validates URLs & hex colors', () => {
    expect(escapeHtml(`<div title="x">'&\`</div>`)).toBe(
      '&lt;div title=&quot;x&quot;&gt;&#39;&amp;&#96;&lt;/div&gt;'
    );
    expect(isSafeHttpUrl('https://example.org/ref')).toBe(true);
    expect(isSafeHttpUrl('http://example.org/ref')).toBe(true);
    expect(isSafeHttpUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeHttpUrl('data:text/html,<script>')).toBe(false);

    expect(isValidHexColor('#62467D')).toBe(true);
    expect(isValidHexColor('#fff')).toBe(true);
    expect(isValidHexColor('red; background:url(x)')).toBe(false);
  });

  it('sanitizes and validates phone numbers', () => {
    expect(sanitizePhone('+964 770-123-4567<script>')).toBe('+964 770-123-4567');
    expect(isValidPhone('+964 770 123 4567')).toBe(true);
    expect(isValidPhone('12')).toBe(false);
  });
});
