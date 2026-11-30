// NAFAS | نَفَس — Supabase Edge Function: analyze-plant
// Server-side Multimodal Plant Identification & Disease Diagnosis via Gemini API
// Enforces authenticated user check + daily per-user quota (5 scans/day) and keeps GEMINI_API_KEY private on server.

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { corsHeaders } from '../_shared/cors.ts';

const MAX_IMAGE_BASE64_LENGTH = 6 * 1024 * 1024; // ~4.5MB decoded
const MAX_DAILY_SCANS_PER_USER = 5;

interface AnalyzePlantRequest {
  imageBase64?: string;
  mimeType?: string;
  notes?: string;
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return new Response(
      JSON.stringify({ error: 'Method not allowed' }),
      { status: 405, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') || '';
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
    const geminiApiKey = Deno.env.get('GEMINI_API_KEY') || '';

    if (!geminiApiKey) {
      return new Response(
        JSON.stringify({
          error: 'GEMINI_NOT_CONFIGURED',
          message: 'مفتاح GEMINI_API_KEY غير مهيأ على الخادم بعد.',
        }),
        { status: 503, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // 1. Require authenticated Supabase user to prevent anonymous quota drain
    const authHeader = req.headers.get('Authorization') || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.replace('Bearer ', '').trim() : '';
    if (!token || !supabaseUrl || !supabaseAnonKey) {
      return new Response(
        JSON.stringify({
          error: 'AUTH_REQUIRED',
          message: 'يرجى تسجيل الدخول بحسابك لاستخدام تشخيص الصور بالذكاء الاصطناعي.',
        }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false },
    });
    const { data: { user }, error: authErr } = await userClient.auth.getUser();
    if (authErr || !user) {
      return new Response(
        JSON.stringify({
          error: 'AUTH_REQUIRED',
          message: 'انتهت جلسة الدخول أو غير صالحة. يرجى تسجيل الدخول مجدداً.',
        }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // 2. Check daily per-user quota (5 scans/day) — only increment after a successful AI response
    let currentCount = 0;
    let remainingToday = MAX_DAILY_SCANS_PER_USER;
    const todayUtc = new Date().toISOString().slice(0, 10);
    const adminClient = supabaseServiceKey
      ? createClient(supabaseUrl, supabaseServiceKey, { auth: { persistSession: false } })
      : null;

    if (adminClient) {
      try {
        const { data: usageRow, error: usageErr } = await adminClient
          .from('plant_ai_usage')
          .select('request_count')
          .eq('user_id', user.id)
          .eq('usage_date', todayUtc)
          .maybeSingle();

        if (!usageErr) {
          currentCount = usageRow?.request_count || 0;
          if (currentCount >= MAX_DAILY_SCANS_PER_USER) {
            return new Response(
              JSON.stringify({
                error: 'QUOTA_EXCEEDED',
                remainingToday: 0,
                message: `وصلت إلى الحد اليومي المسموح (${MAX_DAILY_SCANS_PER_USER} فحوصات يومياً). يمكنك المحاولة غداً أو استخدام الفحص الموجّه بالأعراض.`,
              }),
              { status: 429, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            );
          }
          remainingToday = Math.max(0, MAX_DAILY_SCANS_PER_USER - currentCount);
        }
      } catch {
        // Proceed gracefully if quota table is not yet migrated
      }
    }

    // 3. Validate image payload
    const body = (await req.json()) as AnalyzePlantRequest;
    const rawBase64 = (body.imageBase64 || '').replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '').trim();
    const mimeType = body.mimeType && body.mimeType.startsWith('image/') ? body.mimeType : 'image/jpeg';
    const userNotes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 300) : '';

    if (!rawBase64) {
      return new Response(
        JSON.stringify({ error: 'INVALID_INPUT', message: 'يرجى إرسال صورة صالحة للنبات.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (rawBase64.length > MAX_IMAGE_BASE64_LENGTH) {
      return new Response(
        JSON.stringify({ error: 'IMAGE_TOO_LARGE', message: 'حجم الصورة كبير جداً. يرجى اختيار صورة أصغر.' }),
        { status: 413, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // 4. Call Gemini API (gemini-4-hydrogen on v1beta via fetch with 25s timeout)
    const systemInstruction = `أنت خبير نباتي وزراعي متخصص في نباتات العراق وبلاد الرافدين لصالح «صيدلية نَفَس النباتية».
مهمتك تحليل صورة النبات المرفقة وتقديم تشخيص دقيق وآمن بيئياً باللغة العربية الفصحى المبسطة.
أعد الإجابة بصيغة JSON فقط بدون أي نص خارجي أو علامات Markdown:
{
  "plantNameAr": "الاسم الشائع للنبات بالعربية (أو غير محدد بدقة)",
  "scientificName": "الاسم العلمي باللاتينية إن أمكن",
  "healthStatus": "healthy" | "diseased" | "uncertain",
  "confidence": "عالية" | "متوسطة" | "منخفضة",
  "diseaseOrPestAr": "اسم المرض أو الآفة أو نقص العناصر (أو لا توجد علامات مرضية واضحة)",
  "symptomsAr": "وصف مختصر للأعراض الظاهرة في الصورة",
  "organicTreatmentAr": "خطوات علاج عضوي وآمن بيئياً بدون كيماويات خطرة",
  "preventionTipsAr": "نصائح رعاية وري وإضاءة مناسبة لمناخ العراق",
  "toxicityWarningAr": "تحذير مختصر إن كان النبات ساماً للأطفال أو الحيوانات، وإلا اتركه فارغاً"
}`;

    const promptText = userNotes
      ? `حلّل صورة هذا النبات وحدد اسمه وحالته الصحية أو مرضه. ملاحظة المستخدم: ${userNotes}`
      : 'حلّل صورة هذا النبات وحدد اسمه وحالته الصحية أو مرضه وخطة العلاج المناسبة.';

    const MODEL_CANDIDATES = ['gemini-4-hydrogen', 'gemini-4-neon', 'gemini-3.5-flash-lite'];
    let geminiRes: Response | null = null;
    let lastErrStatus = 503;

    for (const model of MODEL_CANDIDATES) {
      console.log('[analyze-plant] calling Gemini v1beta/interactions', { model, mimeType, base64Len: rawBase64.length });
      const res = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': geminiApiKey,
        },
        body: JSON.stringify({
          model,
          store: false,
          system_instruction: systemInstruction,
          input: [
            { type: 'text', text: promptText },
            { type: 'image', data: rawBase64, mime_type: mimeType },
          ],
        }),
        signal: AbortSignal.timeout(15000),
      });

      if (res.ok) {
        geminiRes = res;
        break;
      }

      lastErrStatus = res.status;
      const errBody = await res.text();
      console.error('[analyze-plant] Gemini HTTP error:', model, res.status, errBody);
      if (res.status !== 503 && res.status !== 429) {
        geminiRes = res;
        break;
      }
    }

    if (!geminiRes || !geminiRes.ok) {
      const outStatus = lastErrStatus === 429 ? 429 : 502;
      return new Response(
        JSON.stringify({
          error: outStatus === 429 ? 'RATE_LIMITED' : 'GEMINI_API_ERROR',
          geminiStatus: lastErrStatus,
          message:
            outStatus === 429
              ? 'الخدمة تشهد ضغطاً عالياً الآن، يرجى المحاولة بعد دقيقة أو استخدام الفحص الموجّه بالأعراض.'
              : 'خدمة الذكاء الاصطناعي مزدحمة مؤقتاً الآن، يرجى المحاولة بعد قليل أو استخدام الفحص الموجّه بالأعراض.',
        }),
        { status: outStatus, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (adminClient) {
      try {
        const nextCount = currentCount + 1;
        await adminClient.from('plant_ai_usage').upsert(
          {
            user_id: user.id,
            usage_date: todayUtc,
            request_count: nextCount,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'user_id,usage_date' }
        );
        remainingToday = Math.max(0, MAX_DAILY_SCANS_PER_USER - nextCount);
      } catch {
        // Non-blocking quota write
      }
    }

    const interaction = await geminiRes.json();
    const outputsText = Array.isArray(interaction?.outputs)
      ? interaction.outputs
          .filter((o: any) => o?.type === 'text' && typeof o?.text === 'string')
          .map((o: any) => o.text)
          .join('\n')
      : '';
    const rawText = (interaction?.output_text || outputsText || '').trim();
    const cleanedJson = rawText
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/```$/i, '')
      .trim();

    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(cleanedJson);
    } catch {
      parsed = {
        plantNameAr: 'نتيجة التحليل النباتي',
        scientificName: '',
        healthStatus: 'uncertain',
        confidence: 'متوسطة',
        diseaseOrPestAr: 'راجع التفاصيل أدناه',
        symptomsAr: rawText || 'تعذّر تنسيق النتيجة، يرجى التقاط صورة أوضح للورقة أو الساق.',
        organicTreatmentAr: 'يُنصح بعزل النبات مؤقتاً وفحص التربة والتهوية.',
        preventionTipsAr: 'تجنب الإفراط في الري ووفّر إضاءة غير مباشرة مناسبة.',
        toxicityWarningAr: '',
      };
    }

    return new Response(
      JSON.stringify({ ok: true, remainingToday, diagnosis: parsed }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (err: any) {
    console.error('analyze-plant error:', err);
    const status = err?.status === 429 ? 429 : 500;
    return new Response(
      JSON.stringify({
        error: status === 429 ? 'RATE_LIMITED' : 'ANALYSIS_FAILED',
        message:
          status === 429
            ? 'الخدمة تشهد ضغطاً عالياً الآن، يرجى المحاولة بعد دقيقة أو استخدام الفحص الموجّه بالأعراض.'
            : 'تعذّر تحليل الصورة حالياً. يرجى المحاولة مجدداً أو استخدام الفحص الموجّه بالأعراض.',
      }),
      { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
