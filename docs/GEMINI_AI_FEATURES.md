# NAFAS | نَفَس — Gemini API AI Features

## Overview

NAFAS integrates four Gemini-powered assistive capabilities routed strictly through Supabase Edge Functions (`analyze-plant` and `ai-assist`) using the Gemini Interactions API (`v1beta/interactions`) with model fallback (`gemini-4-hydrogen` → `gemini-4-neon` → `gemini-3.5-flash-lite`) and structured JSON schema outputs.

### 1. Incident Photo Triage (`report_photo_triage`)
- Available inside `ReportSubmissionModal` after uploading a field photo.
- Classifies the photo into NAFAS pollution categories (`garbage`, `dumping`, `burning`, `water`, `debris`, `flora`, `other`), severity (`low`, `medium`, `high`, `critical`), flags potential hazards (chemical drums, medical waste, exposed wires, batteries, burning, asbestos, gas), and drafts a short title and description in the user's active language (`ar`, `ku`, `en`).
- Suggestions are shown in `AiSuggestionCard` and **never auto-applied or auto-submitted** — the user reviews and clicks **Apply suggestions** or **Dismiss**.

### 2. Voice Incident Reporting (`voice_report`)
- Available inside `ReportSubmissionModal` via `VoiceReportRecorder` (up to 60 seconds via browser `MediaRecorder`).
- Transcribes speech in Iraqi Arabic, Kurdish Sorani, or English verbatim (`transcript`) and drafts structured report fields (`title`, `description`, `category`, `severity`, `isHazardous`) for user review before applying.

### 3. Trilingual Translation (`translate`)
- Available via `AiTranslateButton` in `ReportDetailModal` and the `CampaignList` detail modal.
- Translates titles and descriptions on demand into the active UI language (`ar`, `ku`, `en`) while preserving governorate names, dates, numbers, and tracking codes (`NFS-IQ-...`), with an instant toggle back to original text and in-memory session caching.

### 4. Plant Clinic Photo Diagnosis (`analyze-plant`)
- Existing `PlantPhotoAnalyzer` + `supabase/functions/analyze-plant/index.ts`.
- Updated to parse Interactions API `steps[]` (`model_output` → `content[]`) via `_shared/gemini.ts` and enforce `response_format` JSON schema + `Api-Revision: 2026-05-20`.

---

## Limits, Quotas & Security

- **Authentication**: All AI calls require a valid signed-in Supabase user (`AUTH_REQUIRED` 401 otherwise).
- **Key Isolation**: `GEMINI_API_KEY` is read strictly server-side in Supabase Edge Functions (`Deno.env.get('GEMINI_API_KEY')`). No Gemini API key or endpoint is exposed in client code.
- **Per-User Daily Quotas** (tracked atomically in Postgres):
  - `analyze-plant`: **5 scans / day** (`public.plant_ai_usage`)
  - `report_photo_triage`: **10 requests / day** (`public.ai_assist_usage`)
  - `voice_report`: **10 requests / day** (`public.ai_assist_usage`)
  - `translate`: **40 requests / day** (`public.ai_assist_usage`)
  - Failed upstream Gemini calls refund the consumed quota unit automatically.
- **Burst Rate Limits & Validation**:
  - Per-IP and per-user sliding-window + durable Postgres rate limiting (`rpc_check_edge_rate_limit`).
  - Media payload caps (`<= 2 MB` decoded for `ai-assist`, `<= 5 MB` for `analyze-plant`) and magic-byte verification for JPEG/PNG/WebP and WebM/OGG/MP4/MPEG/WAV.
- **Privacy**: Every Interactions API call sets `"store": false`. Uploaded photos and voice clips for triage are forwarded to Gemini for single-turn inference and are not persisted separately by the AI Edge Function.

---

## Deployment Checklist (Run Locally with Supabase CLI)

Since the Supabase CLI is not installed in the automated environment, apply the database migration and deploy the Edge Functions from your workstation:

```bash
# 1. Push the new ai_assist_usage migration
supabase db push

# 2. Deploy the new ai-assist Edge Function and updated analyze-plant function
supabase functions deploy ai-assist
supabase functions deploy analyze-plant

# 3. Ensure GEMINI_API_KEY is configured (skip if already set)
supabase secrets set GEMINI_API_KEY="YOUR_GEMINI_API_KEY"

# 4. (Optional) Configure extra CORS origins if hosting on a custom domain
# supabase secrets set ALLOWED_ORIGINS="https://your-domain.example"
```

---

## ملخص سريع (العربية)

تضيف هذه التحديثات 3 قدرات ذكية جديدة عبر Gemini API إلى جانب تحديث تشخيص النباتات:
1. **فرز صور البلاغات البيئية**: تحليل صورة البلاغ الميداني واقتراح التصنيف، مستوى الخطورة، التنبيه من المواد الخطرة، وصياغة العنوان والوصف للمراجعة قبل التطبيق.
2. **التبليغ الصوتي**: تسجيل صوتي حتى 60 ثانية بالعربية أو الكردية السورانية أو الإنجليزية لتفريغه وتعبئة مسودة البلاغ.
3. **الترجمة الفورية**: زر ترجمة داخل تفاصيل البلاغ والحملات التطوعية بين العربية والكردية والإنجليزية مع إمكانية الرجوع للنص الأصلي.
4. **تحديث تشخيص النباتات (`analyze-plant`)**: إصلاح قراءة مخرجات `steps[]` وإلزام Gemini ببنية JSON محددة.

جميع الطلبات تمر عبر خوادم Supabase Edge Functions مع إبقاء `GEMINI_API_KEY` سرياً على الخادم وحصص استخدام يومية لكل مستخدم.
