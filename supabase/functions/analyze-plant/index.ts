// NAFAS | نَفَس — Supabase Edge Function: analyze-plant
// Server-side Multimodal Plant Identification & Disease Diagnosis via Gemini API
// Owns GEMINI_API_KEY privately on the server; never exposed to client bundles.

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { GoogleGenAI } from 'npm:@google/genai@^3.5.0';
import { corsHeaders } from '../_shared/cors.ts';

const MAX_IMAGE_BASE64_LENGTH = 6 * 1024 * 1024; // ~4.5MB decoded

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

    const client = new GoogleGenAI({ apiKey: geminiApiKey });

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

    const interaction = await client.interactions.create({
      model: 'gemini-4-hydrogen',
      store: false,
      system_instruction: systemInstruction,
      input: [
        { type: 'text', text: promptText },
        { type: 'image', data: rawBase64, mime_type: mimeType },
      ],
    });

    const rawText = (interaction.output_text || '').trim();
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
      JSON.stringify({ ok: true, diagnosis: parsed }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    console.error('analyze-plant error:', err);
    return new Response(
      JSON.stringify({
        error: 'ANALYSIS_FAILED',
        message: 'تعذّر تحليل الصورة حالياً. يرجى المحاولة مجدداً أو استخدام الفحص الموجّه بالأعراض.',
      }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
