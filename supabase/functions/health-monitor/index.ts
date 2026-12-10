// NAFAS | نَفَس — Supabase Edge Function: health-monitor
// Real-Time Breakage, Latency (>3000ms), and Rate-Limit/5xx Burst Alert Monitor

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { getCorsHeaders } from '../_shared/cors.ts';
import { decodeJwtPayload } from '../_shared/jwt.ts';
import { recordSecurityTelemetry, sendTelegramAlert, timingSafeEqual } from '../_shared/telegram.ts';

const LATENCY_THRESHOLD_MS = 3000;
const ERROR_BURST_THRESHOLD_15M = 10;
const RATE_LIMIT_BURST_THRESHOLD_15M = 25;

function getClientIp(req: Request): string {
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

serve(async (req) => {
  const corsHeaders = getCorsHeaders(req);
  const json = (body: Record<string, unknown>, status: number, extra: Record<string, string> = {}) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...corsHeaders, 'Content-Type': 'application/json', ...extra },
    });

  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  const startedAt = performance.now();
  const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') || '';
  const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';

  if (!supabaseUrl || !supabaseServiceKey) {
    return json({ ok: false, status: 'unhealthy', error: 'MISSING_SUPABASE_ENV' }, 500);
  }

  const adminClient = createClient(supabaseUrl, supabaseServiceKey, {
    auth: { persistSession: false },
  });

  const clientIp = getClientIp(req);

  try {
    if (req.method === 'GET') {
      // Rate-limit public health probes per IP (30/min)
      const { data: rl } = await adminClient.rpc('rpc_check_edge_rate_limit', {
        p_bucket: 'health_monitor_get',
        p_key: clientIp,
        p_max_hits: 30,
        p_window_seconds: 60,
      });

      if (rl && rl.allowed === false) {
        return json(
          {
            ok: false,
            error: 'RATE_LIMITED',
            retryAfterSeconds: rl.retry_after_seconds || 60,
          },
          429,
          { 'Retry-After': String(rl.retry_after_seconds || 60) }
        );
      }

      const dbStart = performance.now();
      const { count, error: dbErr } = await adminClient
        .from('governorates')
        .select('id', { count: 'exact', head: true });
      const dbLatencyMs = Math.round(performance.now() - dbStart);
      const totalLatencyMs = Math.round(performance.now() - startedAt);

      const healthy = !dbErr && (count ?? 0) >= 18;
      const slow = totalLatencyMs > LATENCY_THRESHOLD_MS || dbLatencyMs > LATENCY_THRESHOLD_MS;

      if (!healthy) {
        await sendTelegramAlert({
          supabaseAdmin: adminClient,
          eventType: 'HEALTH_PROBE_FAILED',
          source: 'health-monitor',
          title: 'فشل فحص سلامة قاعدة البيانات (Health Probe)',
          statusCode: 503,
          latencyMs: totalLatencyMs,
          severity: 'critical',
          details: { dbError: dbErr?.message || 'unexpected_governorate_count', count },
        });
        return json(
          {
            ok: false,
            status: 'unhealthy',
            latencyMs: totalLatencyMs,
            thresholdMs: LATENCY_THRESHOLD_MS,
            checks: { database: { ok: false, latencyMs: dbLatencyMs } },
            timestamp: new Date().toISOString(),
          },
          503
        );
      }

      if (slow) {
        await sendTelegramAlert({
          supabaseAdmin: adminClient,
          eventType: 'HIGH_LATENCY_SPIKE',
          source: 'health-monitor',
          title: 'بطء غير طبيعي في استجابة الخادم (> 3000ms)',
          statusCode: 200,
          latencyMs: totalLatencyMs,
          severity: 'warning',
          details: { dbLatencyMs, thresholdMs: LATENCY_THRESHOLD_MS },
        });
      }

      return json(
        {
          ok: true,
          status: slow ? 'degraded' : 'healthy',
          latencyMs: totalLatencyMs,
          thresholdMs: LATENCY_THRESHOLD_MS,
          checks: {
            database: { ok: true, latencyMs: dbLatencyMs, governorates: count },
          },
          timestamp: new Date().toISOString(),
        },
        200
      );
    }

    if (req.method === 'POST') {
      // Deep probe & burst-telemetry sweep requires service_role, worker secret, or AAL2 super_admin
      const authHeader = req.headers.get('Authorization') || '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      const workerSecretHeader = req.headers.get('x-worker-secret') || '';
      const configuredWorkerSecret =
        Deno.env.get('WORKER_SECRET_KEY') || Deno.env.get('CRON_SECRET') || '';

      const isServiceRole = Boolean(token && timingSafeEqual(token, supabaseServiceKey));
      const isValidWorkerSecret = Boolean(
        configuredWorkerSecret && workerSecretHeader && timingSafeEqual(workerSecretHeader, configuredWorkerSecret)
      );

      let isSuperAdminAal2 = false;
      if (!isServiceRole && !isValidWorkerSecret && token && supabaseAnonKey) {
        try {
          const userClient = createClient(supabaseUrl, supabaseAnonKey, {
            global: { headers: { Authorization: `Bearer ${token}` } },
            auth: { persistSession: false },
          });
          const { data: { user } } = await userClient.auth.getUser();
          if (user) {
            const jwtPayload = decodeJwtPayload(token);
            const aal =
              (typeof jwtPayload?.aal === 'string' ? jwtPayload.aal : null) ||
              user.app_metadata?.aal ||
              'aal1';
            const { data: profile } = await adminClient
              .from('profiles')
              .select('role')
              .eq('id', user.id)
              .single();
            if (profile?.role === 'super_admin' && aal === 'aal2') {
              isSuperAdminAal2 = true;
            }
          }
        } catch {
          isSuperAdminAal2 = false;
        }
      }

      if (!isServiceRole && !isValidWorkerSecret && !isSuperAdminAal2) {
        await adminClient.rpc('rpc_check_edge_rate_limit', {
          p_bucket: 'health_monitor_unauth',
          p_key: clientIp,
          p_max_hits: 10,
          p_window_seconds: 300,
        });
        return json({ ok: false, error: '401 Unauthorized' }, 401);
      }

      // Deep probes
      const checks: Record<string, { ok: boolean; latencyMs: number; detail?: string }> = {};

      const runProbe = async (name: string, fn: () => Promise<{ error: any }>) => {
        const t0 = performance.now();
        try {
          const { error } = await fn();
          checks[name] = {
            ok: !error,
            latencyMs: Math.round(performance.now() - t0),
            ...(error ? { detail: error.message } : {}),
          };
        } catch (e: any) {
          checks[name] = {
            ok: false,
            latencyMs: Math.round(performance.now() - t0),
            detail: e?.message || 'probe_exception',
          };
        }
      };

      await Promise.all([
        runProbe('public_reports', () => adminClient.from('public_reports').select('id', { head: true, count: 'exact' })),
        runProbe('store_products', () => adminClient.from('store_products').select('id', { head: true, count: 'exact' })),
        runProbe('workshops', () => adminClient.from('workshops').select('id', { head: true, count: 'exact' })),
        runProbe('verify_rpc', () =>
          adminClient.rpc('rpc_verify_workshop_certificate', { p_verification_code: 'HEALTHCHECK-00' })
        ),
      ]);

      // Inspect last 15 minutes of security_telemetry_events for error / rate-limit bursts
      const sinceIso = new Date(Date.now() - 15 * 60 * 1000).toISOString();
      const { data: recentEvents } = await adminClient
        .from('security_telemetry_events')
        .select('event_type, status_code, latency_ms')
        .gte('created_at', sinceIso)
        .limit(500);

      const errorBurstCount = (recentEvents || []).filter(
        (e: any) => typeof e.status_code === 'number' && e.status_code >= 500
      ).length;
      const rateLimitBurstCount = (recentEvents || []).filter(
        (e: any) => e.event_type === 'RATE_LIMIT_TRIGGERED' || e.status_code === 429
      ).length;

      const failedProbes = Object.entries(checks).filter(([, v]) => !v.ok);
      const totalLatencyMs = Math.round(performance.now() - startedAt);
      const isSlow = totalLatencyMs > LATENCY_THRESHOLD_MS;

      const alertsTriggered: string[] = [];

      if (failedProbes.length > 0) {
        alertsTriggered.push('FAILED_PROBES');
        await sendTelegramAlert({
          supabaseAdmin: adminClient,
          eventType: 'DEEP_HEALTH_PROBE_FAILED',
          source: 'health-monitor',
          title: 'عطل في أحد المسارات الحرجة للنظام',
          statusCode: 503,
          latencyMs: totalLatencyMs,
          severity: 'critical',
          details: { failedProbes: failedProbes.map(([k, v]) => `${k}:${v.detail}`) },
        });
      }

      if (isSlow) {
        alertsTriggered.push('HIGH_LATENCY_SPIKE');
        await sendTelegramAlert({
          supabaseAdmin: adminClient,
          eventType: 'HIGH_LATENCY_SPIKE',
          source: 'health-monitor',
          title: 'ارتفاع زمن الاستجابة عن الحد المسموح (> 3000ms)',
          statusCode: 200,
          latencyMs: totalLatencyMs,
          severity: 'warning',
          details: { checks },
        });
      }

      if (errorBurstCount >= ERROR_BURST_THRESHOLD_15M || rateLimitBurstCount >= RATE_LIMIT_BURST_THRESHOLD_15M) {
        alertsTriggered.push('ANOMALY_BURST');
        await sendTelegramAlert({
          supabaseAdmin: adminClient,
          eventType: 'ANOMALY_BURST_DETECTED',
          source: 'health-monitor',
          title: 'رصد موجة أخطاء 5xx أو هجمة طلبات مكثفة (429)',
          statusCode: 200,
          latencyMs: totalLatencyMs,
          severity: errorBurstCount >= ERROR_BURST_THRESHOLD_15M ? 'critical' : 'warning',
          details: {
            windowMinutes: 15,
            error5xxCount: errorBurstCount,
            rateLimit429Count: rateLimitBurstCount,
          },
        });
      }

      return json(
        {
          ok: failedProbes.length === 0,
          status: failedProbes.length > 0 ? 'unhealthy' : isSlow ? 'degraded' : 'healthy',
          latencyMs: totalLatencyMs,
          thresholdMs: LATENCY_THRESHOLD_MS,
          checks,
          telemetry15m: {
            error5xxCount: errorBurstCount,
            rateLimit429Count: rateLimitBurstCount,
          },
          alertsTriggered,
          timestamp: new Date().toISOString(),
        },
        failedProbes.length > 0 ? 503 : 200
      );
    }

    return json({ ok: false, error: 'Method not allowed' }, 405);
  } catch (err: any) {
    const latencyMs = Math.round(performance.now() - startedAt);
    await recordSecurityTelemetry(adminClient, {
      eventType: 'HEALTH_MONITOR_EXCEPTION',
      source: 'health-monitor',
      statusCode: 500,
      latencyMs,
      actorKey: clientIp,
      details: { message: err?.message || 'unknown' },
    });
    return json({ ok: false, error: err?.message || 'Internal Server Error' }, 500);
  }
});
