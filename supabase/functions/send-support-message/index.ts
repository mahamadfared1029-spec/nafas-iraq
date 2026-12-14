// NAFAS | نَفَس — Supabase Edge Function: send-support-message
// Server-side Support Ticket Intake + Private Email (Resend) + Instant Telegram Alert.
// Keeps SUPPORT_RECEIVER_EMAIL, RESEND_API_KEY, and TELEGRAM_BOT_TOKEN 100% private on the server.

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { getCorsHeaders } from '../_shared/cors.ts';
import {
  checkSlidingWindowBurst,
  createJsonResponder,
  getClientIp,
  sanitizeUntrustedText,
} from '../_shared/guards.ts';

const MAX_BODY_BYTES = 24_576; // 24 KB strict cap
const MAX_BURST_PER_IP_PER_MIN = 5;
const ipBurstStore = new Map<string, number[]>();

const ALLOWED_CATEGORIES = new Set([
  'مشكلة تقنية',
  'استفسار عام',
  'اقتراح تطوير',
  'شراكة أو تطوع',
]);

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function stripHeaderNewlines(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').trim();
}

serve(async (req) => {
  const corsHeaders = getCorsHeaders(req);
  const jsonResponse = createJsonResponder(corsHeaders);

  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'METHOD_NOT_ALLOWED', message: 'Method not allowed.' }, 405);
  }

  try {
    const nowMs = Date.now();
    const clientIp = getClientIp(req);

    // 1. In-memory burst rate limit
    const burst = checkSlidingWindowBurst(ipBurstStore, clientIp, MAX_BURST_PER_IP_PER_MIN, nowMs);
    if (!burst.allowed) {
      return jsonResponse(
        {
          error: 'RATE_LIMITED',
          retryAfterSeconds: burst.retryAfterSeconds,
          message: 'تم إرسال عدة رسائل خلال وقت قصير. يرجى الانتظار دقيقة ثم المحاولة مجدداً.',
        },
        429,
        { 'Retry-After': String(burst.retryAfterSeconds) }
      );
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') || '';
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
    const supportReceiverEmail =
      Deno.env.get('SUPPORT_RECEIVER_EMAIL') || Deno.env.get('NAFAS_ALERT_EMAIL') || '';
    const resendApiKey = Deno.env.get('RESEND_API_KEY') || '';
    const resendFromEmail =
      Deno.env.get('RESEND_FROM_EMAIL') || 'NAFAS Support <onboarding@resend.dev>';
    const telegramBotToken = Deno.env.get('TELEGRAM_BOT_TOKEN') || '';
    const telegramChatId =
      Deno.env.get('TELEGRAM_ADMIN_CHAT_ID') || Deno.env.get('TELEGRAM_CHAT_ID') || '';

    if (!supabaseUrl || !supabaseServiceKey) {
      return jsonResponse(
        { error: 'SERVER_MISCONFIGURED', message: 'إعدادات الخادم غير مكتملة.' },
        500
      );
    }

    const adminClient = createClient(supabaseUrl, supabaseServiceKey, {
      auth: { persistSession: false },
    });

    // 2. Durable Postgres IP rate limit (max 6 messages per 10 minutes per IP)
    try {
      const { data: rl } = await adminClient.rpc('rpc_check_edge_rate_limit', {
        p_bucket: 'send_support_message_ip',
        p_key: clientIp,
        p_max_hits: 6,
        p_window_seconds: 600,
      });
      if (rl && rl.allowed === false) {
        return jsonResponse(
          {
            error: 'RATE_LIMITED',
            retryAfterSeconds: rl.retry_after_seconds || 600,
            message: 'تجاوزت الحد المسموح لإرسال رسائل الدعم مؤقتاً. يرجى المحاولة بعد قليل.',
          },
          429,
          { 'Retry-After': String(rl.retry_after_seconds || 600) }
        );
      }
    } catch {
      // Fallback to in-memory limiter
    }

    // 3. Parse & sanitize body
    const rawBody = await req.text();
    if (rawBody.length > MAX_BODY_BYTES) {
      return jsonResponse(
        { error: 'PAYLOAD_TOO_LARGE', message: 'حجم الرسالة يتجاوز الحد المسموح.' },
        413
      );
    }

    let body: Record<string, unknown>;
    try {
      const parsed = JSON.parse(rawBody);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return jsonResponse({ error: 'INVALID_INPUT', message: 'صيغة البيانات غير صالحة.' }, 400);
      }
      body = parsed as Record<string, unknown>;
    } catch {
      return jsonResponse({ error: 'INVALID_JSON', message: 'تعذّر قراءة البيانات المرسلة.' }, 400);
    }

    const senderName = stripHeaderNewlines(sanitizeUntrustedText(body.name, 80));
    const senderEmail = stripHeaderNewlines(String(body.email ?? '').trim().toLowerCase()).slice(
      0,
      254
    );
    const rawCategory = stripHeaderNewlines(sanitizeUntrustedText(body.category, 64));
    const category = ALLOWED_CATEGORIES.has(rawCategory) ? rawCategory : 'استفسار عام';
    const message = sanitizeUntrustedText(body.message, 2000);

    if (senderName.length < 2) {
      return jsonResponse(
        { error: 'INVALID_NAME', message: 'يرجى إدخال اسم صالح (حرفان على الأقل).' },
        400
      );
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(senderEmail)) {
      return jsonResponse(
        { error: 'INVALID_EMAIL', message: 'يرجى إدخال بريد إلكتروني صالح للرد عليك.' },
        400
      );
    }
    if (message.length < 5) {
      return jsonResponse(
        { error: 'INVALID_MESSAGE', message: 'يرجى كتابة تفاصيل الرسالة (5 أحرف على الأقل).' },
        400
      );
    }

    // 4. Optional user attribution if authenticated
    let userId: string | null = null;
    const authHeader = req.headers.get('Authorization') || '';
    const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (bearer && bearer !== supabaseAnonKey && supabaseAnonKey) {
      try {
        const userClient = createClient(supabaseUrl, supabaseAnonKey, {
          global: { headers: { Authorization: `Bearer ${bearer}` } },
          auth: { persistSession: false },
        });
        const {
          data: { user },
        } = await userClient.auth.getUser();
        if (user?.id) userId = user.id;
      } catch {
        userId = null;
      }
    }

    // 5. Store ticket durably in public.support_messages
    const { data: inserted, error: insertError } = await adminClient
      .from('support_messages')
      .insert({
        user_id: userId,
        sender_name: senderName,
        sender_email: senderEmail,
        category,
        message,
        status: 'open',
      })
      .select('id, created_at')
      .single();

    if (insertError || !inserted) {
      console.error('[send-support-message] DB insert failed:', insertError?.message);
      return jsonResponse(
        {
          error: 'DB_INSERT_FAILED',
          message: 'تعذّر حفظ رسالة الدعم حالياً. يرجى المحاولة بعد قليل.',
        },
        500
      );
    }

    let emailDelivered = false;
    let telegramDelivered = false;

    // 6. Private server-side email forward via Resend (when RESEND_API_KEY & SUPPORT_RECEIVER_EMAIL exist)
    if (resendApiKey && supportReceiverEmail) {
      try {
        const emailHtml = `
          <div dir="rtl" style="font-family: Tahoma, Arial, sans-serif; line-height: 1.7; color: #113830;">
            <h2 style="margin-bottom: 8px;">رسالة دعم جديدة — منصة نَفَس</h2>
            <p><strong>رقم التذكرة:</strong> <code>${escapeHtml(inserted.id)}</code></p>
            <p><strong>المرسل:</strong> ${escapeHtml(senderName)}</p>
            <p><strong>البريد للرد:</strong> ${escapeHtml(senderEmail)}</p>
            <p><strong>التصنيف:</strong> ${escapeHtml(category)}</p>
            <hr style="border: none; border-top: 1px solid #ddd; margin: 12px 0;" />
            <p style="white-space: pre-wrap;">${escapeHtml(message)}</p>
          </div>
        `;
        const resendRes = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${resendApiKey}`,
          },
          body: JSON.stringify({
            from: resendFromEmail,
            to: [supportReceiverEmail],
            reply_to: senderEmail,
            subject: `[دعم نَفَس] ${category} — ${senderName}`,
            html: emailHtml,
          }),
          signal: AbortSignal.timeout(8000),
        });
        emailDelivered = resendRes.ok;
      } catch (e) {
        console.warn('[send-support-message] Resend delivery warning:', e);
      }
    }

    // 7. Instant Telegram Admin Alert (direct, unthrottled per ticket)
    if (telegramBotToken && telegramChatId) {
      try {
        const tgText = [
          `📩 <b>[دعم نَفَس — تذكرة جديدة]</b>`,
          `<b>التصنيف:</b> <code>${escapeHtml(category)}</code>`,
          `<b>الاسم:</b> <code>${escapeHtml(senderName)}</code>`,
          `<b>بريد الرد:</b> <code>${escapeHtml(senderEmail)}</code>`,
          `<b>الرسالة:</b>\n${escapeHtml(message.slice(0, 1200))}`,
          `<b>رقم التذكرة:</b> <code>${escapeHtml(inserted.id)}</code>`,
        ].join('\n');

        const tgRes = await fetch(
          `https://api.telegram.org/bot${telegramBotToken}/sendMessage`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              chat_id: telegramChatId,
              text: tgText,
              parse_mode: 'HTML',
              disable_web_page_preview: true,
            }),
            signal: AbortSignal.timeout(8000),
          }
        );
        telegramDelivered = tgRes.ok;
      } catch (e) {
        console.warn('[send-support-message] Telegram delivery warning:', e);
      }
    }

    if (emailDelivered || telegramDelivered) {
      await adminClient
        .from('support_messages')
        .update({
          email_delivered: emailDelivered,
          telegram_delivered: telegramDelivered,
          updated_at: new Date().toISOString(),
        })
        .eq('id', inserted.id);
    }

    // Never expose SUPPORT_RECEIVER_EMAIL in any response payload
    return jsonResponse(
      {
        ok: true,
        ticketId: inserted.id,
        createdAt: inserted.created_at,
        channels: {
          inboxStored: true,
          emailDelivered,
          telegramDelivered,
        },
        message: 'تم استلام رسالتك بنجاح وسيتواصل معك فريق دعم نَفَس قريباً.',
      },
      200
    );
  } catch (err) {
    console.error('[send-support-message] unexpected error:', err);
    return jsonResponse(
      {
        error: 'INTERNAL_ERROR',
        message: 'تعذّر إرسال الرسالة حالياً. يرجى المحاولة مرة أخرى.',
      },
      500
    );
  }
});
