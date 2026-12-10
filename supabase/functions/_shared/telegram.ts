// NAFAS | نَفَس — Shared Telegram Breakage/Latency/Security Alert & Telemetry Helper
// Keeps TELEGRAM_BOT_TOKEN and TELEGRAM_ADMIN_CHAT_ID strictly server-side in Edge Function secrets.

export type AlertSeverity = 'info' | 'warning' | 'critical';

export interface TelemetryAlertInput {
  supabaseAdmin: any;
  eventType: string;
  source: string;
  title: string;
  details?: Record<string, unknown>;
  statusCode?: number;
  latencyMs?: number;
  actorKey?: string;
  severity?: AlertSeverity;
  cooldownSeconds?: number;
}

export function timingSafeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const aBytes = enc.encode(a);
  const bBytes = enc.encode(b);
  const maxLen = Math.max(aBytes.length, bBytes.length);
  let diff = aBytes.length ^ bBytes.length;
  for (let i = 0; i < maxLen; i++) {
    const ab = i < aBytes.length ? aBytes[i] : 0;
    const bb = i < bBytes.length ? bBytes[i] : 0;
    diff |= ab ^ bb;
  }
  return diff === 0 && aBytes.length > 0;
}

function escapeTelegramHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export async function recordSecurityTelemetry(
  supabaseAdmin: any,
  input: {
    eventType: string;
    source: string;
    statusCode?: number;
    latencyMs?: number;
    actorKey?: string;
    details?: Record<string, unknown>;
  }
): Promise<void> {
  if (!supabaseAdmin) return;
  try {
    await supabaseAdmin.from('security_telemetry_events').insert({
      event_type: input.eventType.slice(0, 64),
      source: input.source.slice(0, 64),
      status_code: typeof input.statusCode === 'number' ? input.statusCode : null,
      latency_ms: typeof input.latencyMs === 'number' ? Math.round(input.latencyMs) : null,
      actor_key: input.actorKey ? input.actorKey.slice(0, 128) : null,
      details: input.details || {},
    });
  } catch {
    // Non-blocking telemetry
  }
}

export async function sendTelegramAlert(
  input: TelemetryAlertInput
): Promise<{ delivered: boolean; throttled?: boolean; reason?: string }> {
  const {
    supabaseAdmin,
    eventType,
    source,
    title,
    details = {},
    statusCode,
    latencyMs,
    actorKey,
    severity = 'warning',
    cooldownSeconds = 300,
  } = input;

  await recordSecurityTelemetry(supabaseAdmin, {
    eventType,
    source,
    statusCode,
    latencyMs,
    actorKey,
    details: { severity, title, ...details },
  });

  const botToken = Deno.env.get('TELEGRAM_BOT_TOKEN') || '';
  const chatId = Deno.env.get('TELEGRAM_ADMIN_CHAT_ID') || '';

  if (!botToken || !chatId) {
    return { delivered: false, reason: 'TELEGRAM_NOT_CONFIGURED' };
  }

  // Cooldown guard in Postgres so spike storms never flood Telegram
  if (supabaseAdmin && cooldownSeconds > 0) {
    try {
      const { data: rlData, error: rlErr } = await supabaseAdmin.rpc('rpc_check_edge_rate_limit', {
        p_bucket: `tg_alert:${eventType}:${source}`.slice(0, 80),
        p_key: 'admin',
        p_max_hits: 1,
        p_window_seconds: cooldownSeconds,
      });
      if (!rlErr && rlData && rlData.allowed === false) {
        return { delivered: false, throttled: true, reason: 'COOLDOWN_ACTIVE' };
      }
    } catch {
      // Proceed even if rate-limit RPC is unavailable
    }
  }

  const icon = severity === 'critical' ? '🚨' : severity === 'warning' ? '⚠️' : 'ℹ️';
  const detailLines = Object.entries(details)
    .slice(0, 8)
    .map(([k, v]) => `• <b>${escapeTelegramHtml(k)}:</b> <code>${escapeTelegramHtml(typeof v === 'object' ? JSON.stringify(v) : v)}</code>`)
    .join('\n');

  const text = [
    `${icon} <b>[NAFAS MONITOR] ${escapeTelegramHtml(title)}</b>`,
    `<b>المصدر:</b> <code>${escapeTelegramHtml(source)}</code>`,
    `<b>الحدث:</b> <code>${escapeTelegramHtml(eventType)}</code>`,
    typeof statusCode === 'number' ? `<b>HTTP:</b> <code>${statusCode}</code>` : '',
    typeof latencyMs === 'number' ? `<b>زمن الاستجابة:</b> <code>${Math.round(latencyMs)} ms</code>` : '',
    detailLines,
    `<b>الوقت (UTC):</b> <code>${new Date().toISOString()}</code>`,
  ]
    .filter(Boolean)
    .join('\n');

  try {
    const res = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: 'HTML',
        disable_web_page_preview: true,
      }),
      signal: AbortSignal.timeout(8000),
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      return { delivered: false, reason: `TELEGRAM_HTTP_${res.status}:${errBody.slice(0, 120)}` };
    }
    return { delivered: true };
  } catch (err: any) {
    return { delivered: false, reason: err?.message || 'TELEGRAM_NETWORK_ERROR' };
  }
}
