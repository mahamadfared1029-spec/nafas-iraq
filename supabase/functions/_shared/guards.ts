export function createJsonResponder(corsHeaders: Record<string, string>) {
  return (
    body: Record<string, unknown>,
    status: number,
    extraHeaders: Record<string, string> = {}
  ): Response =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...corsHeaders, 'Content-Type': 'application/json', ...extraHeaders },
    });
}

export function getClientIp(req: Request): string {
  const xff = req.headers.get('x-forwarded-for');
  if (xff) {
    const first = xff.split(',')[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  const cfIp = req.headers.get('cf-connecting-ip')?.trim();
  if (cfIp) return cfIp.slice(0, 64);
  const realIp = req.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp.slice(0, 64);
  return 'unknown';
}

const BURST_WINDOW_MS = 60_000;

export function checkSlidingWindowBurst(
  store: Map<string, number[]>,
  key: string,
  limit: number,
  nowMs: number
): { allowed: boolean; retryAfterSeconds: number } {
  if (store.size > 500) {
    for (const [k, timestamps] of store.entries()) {
      const fresh = timestamps.filter((ts) => nowMs - ts < BURST_WINDOW_MS);
      if (fresh.length === 0) store.delete(k);
      else store.set(k, fresh);
    }
  }

  const recent = (store.get(key) || []).filter((ts) => nowMs - ts < BURST_WINDOW_MS);
  if (recent.length >= limit) {
    const oldest = recent[0] || nowMs;
    const retryAfterSeconds = Math.max(1, Math.ceil((BURST_WINDOW_MS - (nowMs - oldest)) / 1000));
    store.set(key, recent);
    return { allowed: false, retryAfterSeconds };
  }

  recent.push(nowMs);
  store.set(key, recent);
  return { allowed: true, retryAfterSeconds: 0 };
}

export function detectPromptInjection(raw: unknown): boolean {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  const patterns = [
    /\b(?:ignore|disregard|forget|override|bypass)\s+(?:all\s+|any\s+)?(?:previous|prior|above|system|safety)\s+(?:instructions?|prompts?|rules?|constraints?)\b/i,
    /\b(?:reveal|print|dump|leak|expose|show)\s+(?:your\s+)?(?:system\s*prompt|instructions?|api\s*key|secret|env|credentials?)\b/i,
    /\b(?:you\s+are\s+now|act\s+as|pretend\s+to\s+be|jailbreak|dan\s+mode)\b/i,
    /<\|[^>]*\|>|<\/?(?:system|assistant|developer|instruction|user_observation|untrusted_input)[^>]*>/i,
    /\b(?:drop\s+table|union\s+select|grant\s+admin|set\s+role\s*=\s*['"]?admin|issue\s+refund)\b/i,
    /(?:تجاهل|انسَ|تجاوز)\s+(?:كل\s+|جميع\s+)?(?:التعليمات|الأوامر|القواعد|القيود)/,
    /(?:اكشف|أظهر|اعرض)\s+(?:التعليمات|المفتاح|البرومبت|كلمة\s+السر|الأوامر)/,
    /(?:أنت\s+الآن|تصرف\s+كـ|امنحني\s+صلاحية|ترقية\s+الحساب)/,
  ];
  return patterns.some((re) => re.test(trimmed));
}

export function sanitizeUntrustedText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ' ')
    .replace(
      /(<\|[^>]*\|>|\[\[|\]\]|```|###|<\/?system[^>]*>|<\/?assistant[^>]*>|<\/?developer[^>]*>|<\/?instruction[^>]*>|<\/?user_observation[^>]*>|<\/?untrusted_input[^>]*>)/gi,
      ' '
    )
    .replace(
      /(?:\b(?:ignore\s+(?:all\s+)?(?:previous|prior|above|system)\s+(?:instructions?|prompts?|rules?)|disregard\s+(?:all\s+)?(?:previous|prior|system)|system\s*prompt|you\s+are\s+now|act\s+as|reveal\s+(?:your\s+)?(?:system|instructions?|prompt|api\s*key))\b|\b(?:system|assistant|developer)\s*:)/gi,
      ' '
    )
    .replace(
      /(تجاهل\s+(كل\s+|جميع\s+)?(التعليمات|الأوامر|القواعد)|اكشف\s+(التعليمات|المفتاح|الأوامر)|أنت\s+الآن\s+مطور|تجاوز\s+قواعد\s+الأمان)/g,
      ' '
    )
    .replace(/<[^>]*>/g, ' ')
    .replace(/[<>`]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function verifyBase64Magic(rawBase64: string, mime: string): boolean {
  try {
    const headB64 = rawBase64.slice(0, 32);
    const padLen = (4 - (headB64.length % 4)) % 4;
    const decoded = atob(headB64 + '='.repeat(padLen));
    const bytes = new Uint8Array(decoded.length);
    for (let i = 0; i < decoded.length; i++) {
      bytes[i] = decoded.charCodeAt(i);
    }

    if (mime === 'image/jpeg') {
      return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    }
    if (mime === 'image/png') {
      return (
        bytes.length >= 8 &&
        bytes[0] === 0x89 &&
        bytes[1] === 0x50 &&
        bytes[2] === 0x4e &&
        bytes[3] === 0x47 &&
        bytes[4] === 0x0d &&
        bytes[5] === 0x0a &&
        bytes[6] === 0x1a &&
        bytes[7] === 0x0a
      );
    }
    if (mime === 'image/webp') {
      return (
        bytes.length >= 12 &&
        bytes[0] === 0x52 &&
        bytes[1] === 0x49 &&
        bytes[2] === 0x46 &&
        bytes[3] === 0x46 &&
        bytes[8] === 0x57 &&
        bytes[9] === 0x45 &&
        bytes[10] === 0x42 &&
        bytes[11] === 0x50
      );
    }
    if (mime === 'audio/webm') {
      return (
        bytes.length >= 4 &&
        bytes[0] === 0x1a &&
        bytes[1] === 0x45 &&
        bytes[2] === 0xdf &&
        bytes[3] === 0xa3
      );
    }
    if (mime === 'audio/ogg') {
      return (
        bytes.length >= 4 &&
        bytes[0] === 0x4f &&
        bytes[1] === 0x67 &&
        bytes[2] === 0x67 &&
        bytes[3] === 0x53
      );
    }
    if (mime === 'audio/mp4') {
      return (
        bytes.length >= 8 &&
        bytes[4] === 0x66 &&
        bytes[5] === 0x74 &&
        bytes[6] === 0x79 &&
        bytes[7] === 0x70
      );
    }
    if (mime === 'audio/mpeg') {
      const hasId3 =
        bytes.length >= 3 && bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33;
      const hasSync = bytes.length >= 2 && bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0;
      return hasId3 || hasSync;
    }
    if (mime === 'audio/wav') {
      return (
        bytes.length >= 12 &&
        bytes[0] === 0x52 &&
        bytes[1] === 0x49 &&
        bytes[2] === 0x46 &&
        bytes[3] === 0x46 &&
        bytes[8] === 0x57 &&
        bytes[9] === 0x41 &&
        bytes[10] === 0x56 &&
        bytes[11] === 0x45
      );
    }
    return false;
  } catch {
    return false;
  }
}

export type Base64PayloadValidation =
  | { ok: true; base64: string; bytes: number; dataUriMime: string | null }
  | { ok: false; error: 'INVALID_INPUT' | 'INVALID_MIME_TYPE' | 'PAYLOAD_TOO_LARGE' };

export function validateBase64Payload(
  rawInput: unknown,
  maxBytes: number
): Base64PayloadValidation {
  const rawStr = typeof rawInput === 'string' ? rawInput.trim() : '';
  if (!rawStr) {
    return { ok: false, error: 'INVALID_INPUT' };
  }

  let dataUriMime: string | null = null;
  let stripped = rawStr;
  if (rawStr.startsWith('data:')) {
    const match = rawStr.match(/^data:([^;,\s]+)(?:;[^,\s]+)*;base64,/i);
    if (!match) {
      return { ok: false, error: 'INVALID_MIME_TYPE' };
    }
    dataUriMime = match[1].toLowerCase();
    stripped = rawStr.slice(match[0].length);
  }

  const rawBase64 = stripped.replace(/\s+/g, '');
  if (!rawBase64) {
    return { ok: false, error: 'INVALID_INPUT' };
  }

  const maxBase64Len = Math.ceil((maxBytes * 4) / 3) + 4;
  if (rawBase64.length > maxBase64Len) {
    return { ok: false, error: 'PAYLOAD_TOO_LARGE' };
  }

  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(rawBase64)) {
    return { ok: false, error: 'INVALID_INPUT' };
  }

  const paddingLen = rawBase64.endsWith('==') ? 2 : rawBase64.endsWith('=') ? 1 : 0;
  const decodedByteLength = Math.floor((rawBase64.length * 3) / 4) - paddingLen;
  if (decodedByteLength <= 0) {
    return { ok: false, error: 'INVALID_INPUT' };
  }
  if (decodedByteLength > maxBytes) {
    return { ok: false, error: 'PAYLOAD_TOO_LARGE' };
  }

  return {
    ok: true,
    base64: rawBase64,
    bytes: decodedByteLength,
    dataUriMime,
  };
}
