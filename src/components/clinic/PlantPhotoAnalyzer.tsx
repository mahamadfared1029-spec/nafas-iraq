'use client';

import React, { useState, useRef, useEffect } from 'react';
import { getSupabaseClient, isSupabaseConfigured } from '@/lib/supabase/client';
import { nafasAuth } from '@/lib/auth/authService';
import { sanitizePlantPromptNotes } from '@/lib/security/inputSanitizer';
import { useErrorShake } from '@/lib/ui/motionHacks';
import {
  compressImageForAiAnalysis,
  IMAGE_ACCEPT_ATTR,
  MAX_IMAGE_UPLOAD_BYTES,
} from '@/lib/security/imageUploadValidator';
import {
  Camera,
  Sparkles,
  Loader2,
  Upload,
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
  Leaf,
  Stethoscope,
  X,
} from 'lucide-react';
import { PharmacyTreatmentStrip } from '@/components/store/PharmacyTreatmentStrip';

export interface PlantAiDiagnosis {
  plantNameAr: string;
  scientificName?: string;
  healthStatus: 'healthy' | 'diseased' | 'uncertain';
  confidence?: string;
  diseaseOrPestAr: string;
  symptomsAr: string;
  organicTreatmentAr: string;
  preventionTipsAr: string;
  toxicityWarningAr?: string;
}

interface PlantPhotoAnalyzerProps {
  onFallbackToTriage?: () => void;
  onNavigateToStore?: () => void;
}

export const PlantPhotoAnalyzer: React.FC<PlantPhotoAnalyzerProps> = ({
  onFallbackToTriage,
  onNavigateToStore,
}) => {
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [imageBase64, setImageBase64] = useState<string>('');
  const [mimeType, setMimeType] = useState<string>('image/jpeg');
  const [notes, setNotes] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [diagnosis, setDiagnosis] = useState<PlantAiDiagnosis | null>(null);
  const [isSignedIn, setIsSignedIn] = useState(false);
  const [remainingToday, setRemainingToday] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { shakeClassName: analyzerShakeClass, shakeKey: analyzerShakeKey } = useErrorShake(error);

  useEffect(() => {
    const unsub = nafasAuth.onAuthStateChange((session) => {
      setIsSignedIn(Boolean(session?.user?.id));
    });
    return unsub;
  }, []);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setError(null);
    setDiagnosis(null);
    if (!file) return;

    try {
      const compressed = await compressImageForAiAnalysis(file, {
        maxBytes: MAX_IMAGE_UPLOAD_BYTES,
        maxDimension: 1024,
        quality: 0.84,
      });
      setPreviewUrl(compressed.previewUrl);
      setImageBase64(compressed.base64);
      setMimeType(compressed.mimeType);
    } catch (err: any) {
      setPreviewUrl('');
      setImageBase64('');
      if (fileInputRef.current) fileInputRef.current.value = '';
      setError(err?.message || 'تعذّر تجهيز الصورة.');
    }
  };

  const handleClear = () => {
    setPreviewUrl('');
    setImageBase64('');
    setDiagnosis(null);
    setError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleAnalyze = async () => {
    if (!imageBase64) {
      setError('يرجى اختيار أو التقاط صورة للنبات أولاً.');
      return;
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
    if (!isSupabaseConfigured() || !supabaseUrl || !supabaseAnonKey) {
      setError('خدمة الذكاء الاصطناعي تتطلب ربط Supabase السحابي. يمكنك استخدام الفحص الموجّه بالأعراض أدناه.');
      return;
    }

    setAnalyzing(true);
    setError(null);
    setDiagnosis(null);

    try {
      const supabase = getSupabaseClient();
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData?.session?.access_token;

      if (!accessToken) {
        setError('يرجى تسجيل الدخول بحسابك لاستخدام تشخيص الصور بالذكاء الاصطناعي (5 فحوصات يومياً لكل عضو).');
        setAnalyzing(false);
        return;
      }

      const res = await fetch(`${supabaseUrl}/functions/v1/analyze-plant`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: supabaseAnonKey,
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          imageBase64,
          mimeType,
          notes: sanitizePlantPromptNotes(notes, 300),
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (typeof data?.remainingToday === 'number') {
        setRemainingToday(data.remainingToday);
      }
      if (!res.ok || !data?.diagnosis) {
        if (res.status === 404 || data?.error === 'GEMINI_NOT_CONFIGURED') {
          setError(
            'ميزة تشخيص الصور عبر Gemini جاهزة برمجياً وبانتظار تفعيل دالة analyze-plant ومفتاح GEMINI_API_KEY في Supabase. يمكنك حالياً استخدام الفحص الموجّه بالأعراض.'
          );
        } else {
          setError(data?.message || 'تعذّر تحليل الصورة حالياً. يرجى المحاولة لاحقاً.');
        }
        return;
      }

      setDiagnosis(data.diagnosis as PlantAiDiagnosis);
    } catch {
      setError('تعذّر الاتصال بخدمة التحليل الذكي. تأكد من اتصالك بالإنترنت أو استخدم الفحص الموجّه.');
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <section className="bg-[#F7F1E7] rounded-3xl p-5 sm:p-7 border border-[#6B463B]/20 shadow-sm space-y-5 font-arabic text-right">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#6B463B]/15 pb-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-[#2E6F40]/12 border border-[#2E6F40]/25 flex items-center justify-center text-[#2E6F40] shrink-0">
            <Camera className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base sm:text-lg font-black text-[#222238]">
                تشخيص النبات بالصور (Gemini AI)
              </h2>
              <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-[#62467D]/10 text-[#62467D] border border-[#62467D]/25 inline-flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-[#62467D]" />
                <span>مدعوم بـ Gemini</span>
              </span>
              {remainingToday !== null && (
                <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-300">
                  متبقي اليوم: {remainingToday} / 5
                </span>
              )}
            </div>
            <p className="text-xs text-nafas-neutral-slate mt-0.5">
              أرسل صورة واضحة للورقة أو الساق أو الزهرة لتحديد اسم النبات أو تشخيص مرضه واقتراح علاج آمن (5 فحوصات يومياً لكل عضو).
            </p>
            {!isSignedIn && (
              <p className="text-[11px] font-bold text-amber-800 mt-1">
                ملاحظة: يتطلب الفحص بالصور تسجيل الدخول بحسابك لحماية حصة الذكاء الاصطناعي.
              </p>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Upload & Prompt Column */}
        <div className="lg:col-span-5 space-y-3">
          <input
            ref={fileInputRef}
            type="file"
            accept={IMAGE_ACCEPT_ATTR}
            capture="environment"
            onChange={handleFileChange}
            className="hidden"
            id="nafas-plant-photo-input"
          />

          {!previewUrl ? (
            <label
              htmlFor="nafas-plant-photo-input"
              className="flex flex-col items-center justify-center gap-2.5 p-7 rounded-2xl border-2 border-dashed border-emerald-400/60 bg-emerald-50/50 hover:bg-emerald-50 cursor-pointer transition-colors text-center"
            >
              <div className="w-12 h-12 rounded-full bg-white shadow-sm border border-emerald-200 flex items-center justify-center text-emerald-700">
                <Upload className="w-5 h-5" />
              </div>
              <div className="space-y-0.5">
                <span className="text-xs sm:text-sm font-black text-emerald-950 block">
                  التقط صورة أو اخترها من جهازك
                </span>
                <span className="text-[11px] text-nafas-neutral-slate block">
                  يفضّل تصوير الأوراق المصابة أو النبات كاملًا في إضاءة واضحة
                </span>
              </div>
            </label>
          ) : (
            <div className="relative rounded-2xl overflow-hidden border border-nafas-reed/30 bg-stone-900">
              <img
                src={previewUrl}
                alt="معاينة صورة النبات"
                className="w-full h-56 object-contain bg-stone-950"
              />
              <button
                type="button"
                onClick={handleClear}
                className="absolute top-2.5 left-2.5 p-1.5 rounded-full bg-black/70 hover:bg-black text-white transition-colors"
                aria-label="إزالة الصورة"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-nafas-silt mb-1">
              ملاحظة إضافية (اختياري):
            </label>
            <input
              type="text"
              maxLength={300}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="مثال: اصفرار في الأطراف منذ 4 أيام..."
              className="w-full text-xs bg-nafas-sand border border-nafas-reed/30 rounded-xl px-3.5 py-2.5 text-nafas-silt focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <button
            type="button"
            onClick={handleAnalyze}
            disabled={analyzing || !imageBase64}
            className="w-full py-3 rounded-2xl bg-emerald-700 hover:bg-emerald-600 text-white text-xs sm:text-sm font-black flex items-center justify-center gap-2 transition-colors shadow-md disabled:opacity-50"
          >
            {analyzing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>جارٍ فحص النبتة بالذكاء الاصطناعي...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>تحديد اسم النبات وتشخيص المرض</span>
              </>
            )}
          </button>

          {error && (
            <div
              key={analyzerShakeKey}
              className={`p-3.5 rounded-2xl bg-amber-50 border border-amber-300 text-amber-900 text-xs space-y-2 ${analyzerShakeClass}`}
            >
              <div className="flex items-start gap-2 font-bold">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
              {onFallbackToTriage && (
                <button
                  type="button"
                  onClick={onFallbackToTriage}
                  className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold transition-colors"
                >
                  افتح الفحص الموجّه بالأعراض
                </button>
              )}
            </div>
          )}
        </div>

        {/* Diagnosis Result Column */}
        <div className="lg:col-span-7">
          {analyzing ? (
            <div
              className="h-full min-h-[240px] rounded-2xl bg-nafas-sand/50 border border-emerald-300/40 p-5 space-y-4 animate-pulse"
              aria-busy="true"
              aria-label="جارٍ تحليل صورة النبات"
            >
              <div className="flex items-start justify-between gap-3 border-b border-nafas-reed/20 pb-3">
                <div className="space-y-2 flex-1">
                  <div className="h-3 w-24 rounded bg-emerald-200/70" />
                  <div className="h-6 w-48 rounded-lg bg-nafas-reed/30" />
                  <div className="h-3 w-36 rounded bg-nafas-reed/20" />
                </div>
                <div className="h-7 w-24 rounded-full bg-emerald-200/70 shrink-0" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="h-20 rounded-xl bg-white/80 border border-nafas-reed/15 p-3 space-y-2">
                  <div className="h-3 w-24 rounded bg-nafas-reed/30" />
                  <div className="h-3 w-full rounded bg-nafas-reed/20" />
                </div>
                <div className="h-20 rounded-xl bg-white/80 border border-nafas-reed/15 p-3 space-y-2">
                  <div className="h-3 w-20 rounded bg-nafas-reed/30" />
                  <div className="h-3 w-full rounded bg-nafas-reed/20" />
                </div>
              </div>
              <div className="h-24 rounded-xl bg-emerald-50/70 border border-emerald-200/60 p-3.5 space-y-2">
                <div className="h-3.5 w-32 rounded bg-emerald-200/70" />
                <div className="h-3 w-full rounded bg-emerald-200/50" />
                <div className="h-3 w-4/5 rounded bg-emerald-200/40" />
              </div>
            </div>
          ) : !diagnosis ? (
            <div className="h-full min-h-[240px] rounded-2xl bg-nafas-sand/50 border border-nafas-reed/25 p-6 flex flex-col items-center justify-center text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-white border border-nafas-reed/20 flex items-center justify-center text-emerald-700 shadow-sm">
                <Stethoscope className="w-6 h-6" />
              </div>
              <div className="space-y-1 max-w-md">
                <h3 className="text-sm font-black text-nafas-silt">
                  نتيجة الفحص النباتي ستظهر هنا
                </h3>
                <p className="text-xs text-nafas-neutral-slate leading-relaxed">
                  سيقوم نموذج Gemini بتحديد نوع النبات، حالته الصحية، أي آفات أو أمراض ظاهرة، واقتراح علاج عضوي آمن ملائم لبيئة العراق.
                </p>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl bg-nafas-sand/40 border border-emerald-300/60 p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-nafas-reed/20 pb-3">
                <div>
                  <span className="text-[11px] font-bold text-emerald-800 block">
                    النبات المحدّد:
                  </span>
                  <h3 className="text-lg sm:text-xl font-black text-nafas-silt">
                    {diagnosis.plantNameAr}
                  </h3>
                  {diagnosis.scientificName && (
                    <span dir="ltr" className="text-xs font-mono text-nafas-neutral-slate italic">
                      {diagnosis.scientificName}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <span
                    className={`px-3 py-1 rounded-full text-xs font-bold inline-flex items-center gap-1 border ${
                      diagnosis.healthStatus === 'healthy'
                        ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                        : diagnosis.healthStatus === 'diseased'
                        ? 'bg-rose-100 text-rose-900 border-rose-300'
                        : 'bg-amber-100 text-amber-900 border-amber-300'
                    }`}
                  >
                    {diagnosis.healthStatus === 'healthy' ? (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {diagnosis.healthStatus === 'healthy'
                        ? 'نبات سليم'
                        : diagnosis.healthStatus === 'diseased'
                        ? 'حالة مرضية / آفة'
                        : 'يحتاج فحصاً أدق'}
                    </span>
                  </span>
                  {diagnosis.confidence && (
                    <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-white border border-nafas-reed/30 text-nafas-silt">
                      ثقة: {diagnosis.confidence}
                    </span>
                  )}
                </div>
              </div>

              {diagnosis.toxicityWarningAr && diagnosis.toxicityWarningAr.trim() !== '' && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs font-bold flex items-start gap-2">
                  <ShieldAlert className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  <span>تنبيه أمان: {diagnosis.toxicityWarningAr}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3.5 rounded-xl bg-white border border-nafas-reed/20 space-y-1">
                  <span className="font-black text-rose-800 block">التشخيص / المشكلة:</span>
                  <p className="text-nafas-silt leading-relaxed">{diagnosis.diseaseOrPestAr}</p>
                </div>

                <div className="p-3.5 rounded-xl bg-white border border-nafas-reed/20 space-y-1">
                  <span className="font-black text-nafas-blue block">الأعراض المرصودة:</span>
                  <p className="text-nafas-silt leading-relaxed">{diagnosis.symptomsAr}</p>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-1 text-xs">
                <span className="font-black text-emerald-900 flex items-center gap-1.5">
                  <Leaf className="w-4 h-4 text-emerald-700" />
                  <span>العلاج العضوي الآمن المقترح:</span>
                </span>
                <p className="text-emerald-950 leading-relaxed">{diagnosis.organicTreatmentAr}</p>
              </div>

              <div className="p-4 rounded-xl bg-white border border-nafas-reed/20 space-y-1 text-xs">
                <span className="font-black text-nafas-silt block">نصائح الرعاية والوقاية في العراق:</span>
                <p className="text-nafas-neutral-slate leading-relaxed">{diagnosis.preventionTipsAr}</p>
              </div>

              <PharmacyTreatmentStrip
                diagnosisTitle={diagnosis.diseaseOrPestAr}
                diagnosisSummary={diagnosis.plantNameAr}
                treatmentText={`${diagnosis.organicTreatmentAr} ${diagnosis.preventionTipsAr}`}
                symptomsText={diagnosis.symptomsAr}
                onNavigateToStore={onNavigateToStore}
              />
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
