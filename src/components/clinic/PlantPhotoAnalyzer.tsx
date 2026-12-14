'use client';

import React, { useState, useRef, useEffect } from 'react';
import {
  getSupabaseAnonKey,
  getSupabaseClient,
  getSupabaseUrl,
  isSupabaseConfigured,
} from '@/lib/supabase/client';
import { nafasAuth } from '@/lib/auth/authService';
import { sanitizePlantPromptNotes } from '@/lib/security/inputSanitizer';
import { useErrorShake } from '@/lib/ui/motionHacks';
import {
  LaborProgressTracker,
  MaskReveal,
  PulseConfirmButton,
} from '@/components/motion/MotionPrimitives';
import {
  compressImageForAiAnalysis,
  IMAGE_ACCEPT_ATTR,
  MAX_IMAGE_UPLOAD_BYTES,
} from '@/lib/security/imageUploadValidator';
import {
  Camera,
  Sparkles,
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
  const [compressedKb, setCompressedKb] = useState<number | null>(null);
  const [mimeType, setMimeType] = useState<string>('image/jpeg');
  const [notes, setNotes] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nonPlantNotice, setNonPlantNotice] = useState<string | null>(null);
  const [diagnosis, setDiagnosis] = useState<PlantAiDiagnosis | null>(null);
  const [isSignedIn, setIsSignedIn] = useState(false);
  const [remainingToday, setRemainingToday] = useState<number | null>(null);
  const [dailyLimit, setDailyLimit] = useState<number>(5);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { shakeClassName: analyzerShakeClass, shakeKey: analyzerShakeKey } = useErrorShake(error);

  useEffect(() => {
    setIsSignedIn(nafasAuth.isAuthenticated());
    const unsub = nafasAuth.onAuthStateChange((session) => {
      setIsSignedIn(Boolean(session?.user?.id));
    });
    return unsub;
  }, []);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setError(null);
    setNonPlantNotice(null);
    setDiagnosis(null);
    if (!file) return;

    try {
      const compressed = await compressImageForAiAnalysis(file, {
        maxPreCompressBytes: 20 * 1024 * 1024,
        targetMaxBytes: 390 * 1024,
        maxBytes: MAX_IMAGE_UPLOAD_BYTES,
        maxDimension: 1024,
        quality: 0.78,
      });
      setPreviewUrl(compressed.previewUrl);
      setImageBase64(compressed.base64);
      setMimeType(compressed.mimeType);
      setCompressedKb(Math.max(1, Math.round(compressed.sizeBytes / 1024)));
    } catch (err: any) {
      setPreviewUrl('');
      setImageBase64('');
      setCompressedKb(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setError(err?.message || 'تعذّر تجهيز الصورة.');
    }
  };

  const handleClear = () => {
    setPreviewUrl('');
    setImageBase64('');
    setCompressedKb(null);
    setDiagnosis(null);
    setNonPlantNotice(null);
    setError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleAnalyze = async () => {
    if (!imageBase64) {
      setError('يرجى اختيار أو التقاط صورة للنبات أولاً.');
      return;
    }

    const supabaseUrl = getSupabaseUrl();
    const supabaseAnonKey = getSupabaseAnonKey();
    if (!isSupabaseConfigured() || !supabaseUrl || !supabaseAnonKey) {
      setError('خدمة الذكاء الاصطناعي تتطلب ربط Supabase السحابي. يمكنك استخدام الفحص الموجّه بالأعراض أدناه.');
      return;
    }

    setAnalyzing(true);
    setError(null);
    setNonPlantNotice(null);
    setDiagnosis(null);

    try {
      const supabase = getSupabaseClient();
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData?.session?.access_token;
      const bearer = accessToken || supabaseAnonKey;

      const res = await fetch(`${supabaseUrl}/functions/v1/analyze-plant`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: supabaseAnonKey,
          Authorization: `Bearer ${bearer}`,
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
      if (typeof data?.dailyLimit === 'number') {
        setDailyLimit(data.dailyLimit);
      }

      if (data?.isNonPlant === true) {
        setNonPlantNotice(
          data?.message ||
            'هذه الصورة لا تحتوي على نبات واضح، يرجى تصوير الورقة أو النبات بإضاءة جيدة.'
        );
        return;
      }

      if (!res.ok || !data?.diagnosis) {
        setError(
          data?.message ||
            'تعذّر تحليل الصورة حالياً. يرجى تصوير الورقة بإضاءة واضحة والمحاولة مجدداً.'
        );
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
    <section
      id="nafas-ai-plant-scanner"
      className="rounded-3xl p-5 sm:p-8 bg-[#0D211A]/85 backdrop-blur-xl border border-emerald-300/20 shadow-[0_16px_48px_rgba(0,0,0,0.35)] space-y-6 font-arabic text-right text-emerald-50"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-emerald-200/15 pb-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-emerald-400/15 border border-emerald-300/30 flex items-center justify-center text-emerald-300 shrink-0 shadow-inner">
            <Camera className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base sm:text-lg font-black text-emerald-50">
                تشخيص النبات بالصور (Gemini Vision)
              </h2>
              <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-[#B6934C]/20 text-[#F2DFB3] border border-[#B6934C]/35 inline-flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-[#F2DFB3]" />
                <span>ضغط تلقائي ذكي &lt; 400KB</span>
              </span>
              {remainingToday !== null && (
                <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-400/15 text-emerald-200 border border-emerald-300/30">
                  متبقي اليوم: {remainingToday} / {dailyLimit}
                </span>
              )}
            </div>
            <p className="text-xs text-emerald-100/70 mt-1">
              التقط صورة للورقة أو الساق أو الزهرة لتحديد اسم النبات وتشخيص الآفات واقتراح علاج عضوي آمن لبيئة العراق.
            </p>
            {!isSignedIn && (
              <p className="text-[11px] font-semibold text-[#F2DFB3]/90 mt-1">
                متاح للتجربة الفورية (3 فحوصات يومياً للزوار • 5 للأعضاء • 15 لحاملي باقة VIP).
              </p>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Upload & Prompt Column */}
        <div className="lg:col-span-5 space-y-3.5">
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
              className="flex flex-col items-center justify-center gap-3 p-8 rounded-2xl border-2 border-dashed border-emerald-300/35 bg-emerald-950/40 hover:bg-emerald-900/35 hover:border-emerald-300/60 cursor-pointer transition-all text-center group"
            >
              <div className="w-12 h-12 rounded-full bg-emerald-400/15 border border-emerald-300/30 flex items-center justify-center text-emerald-300 group-hover:scale-105 transition-transform">
                <Upload className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <span className="text-xs sm:text-sm font-black text-emerald-50 block">
                  التقط صورة أو اخترها من جهازك
                </span>
                <span className="text-[11px] text-emerald-200/65 block">
                  يفضّل تصوير الورقة المصابة أو النبات كاملًا في إضاءة واضحة
                </span>
              </div>
            </label>
          ) : (
            <div className="relative rounded-2xl overflow-hidden border border-emerald-300/25 bg-[#060F0C]">
              <img
                src={previewUrl}
                alt="معاينة صورة النبات"
                className="w-full h-56 object-contain bg-[#050C0A]"
              />
              {compressedKb !== null && (
                <span className="absolute bottom-2.5 right-2.5 px-2.5 py-0.5 rounded-full bg-black/70 border border-emerald-300/25 text-[10px] font-mono text-emerald-200">
                  JPEG • {compressedKb} KB
                </span>
              )}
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
            <label className="block text-xs font-bold text-emerald-100/90 mb-1.5">
              ملاحظة إضافية (اختياري):
            </label>
            <input
              type="text"
              maxLength={300}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="مثال: اصفرار في الأطراف منذ 4 أيام..."
              className="w-full text-xs bg-[#071410]/85 border border-emerald-300/25 rounded-xl px-3.5 py-2.5 text-emerald-50 placeholder:text-emerald-200/40 focus:outline-none focus:ring-2 focus:ring-emerald-400"
            />
          </div>

          <PulseConfirmButton
            type="button"
            onClick={handleAnalyze}
            disabled={analyzing || !imageBase64}
            loading={analyzing}
            confirmed={Boolean(diagnosis && !analyzing)}
            loadingLabel="جارٍ الفحص في المختبر..."
            confirmedLabel="اكتمل التشخيص ✓"
            label={
              <>
                <Sparkles className="w-4 h-4" />
                <span>تحديد اسم النبات وتشخيص المرض</span>
              </>
            }
            className="w-full py-3 rounded-2xl bg-gradient-to-l from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-[#04120D] text-xs sm:text-sm font-black shadow-lg disabled:opacity-50"
          />

          {nonPlantNotice && (
            <div className="p-3.5 rounded-2xl bg-[#B6934C]/15 border border-[#B6934C]/45 text-[#F7E7C2] text-xs space-y-1.5">
              <div className="flex items-start gap-2 font-bold">
                <AlertTriangle className="w-4 h-4 text-[#F2DFB3] shrink-0 mt-0.5" />
                <span>{nonPlantNotice}</span>
              </div>
            </div>
          )}

          {error && (
            <div
              key={analyzerShakeKey}
              className={`p-3.5 rounded-2xl bg-rose-950/70 border border-rose-400/40 text-rose-100 text-xs space-y-2 ${analyzerShakeClass}`}
            >
              <div className="flex items-start gap-2 font-bold">
                <AlertTriangle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
              {onFallbackToTriage && (
                <button
                  type="button"
                  onClick={onFallbackToTriage}
                  className="px-3 py-1.5 rounded-xl bg-rose-500/25 hover:bg-rose-500/35 border border-rose-300/30 text-rose-100 text-[11px] font-bold transition-colors"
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
            <LaborProgressTracker
              active={analyzing}
              title="تحليل العينة في الصيدلية النباتية (Gemini AI)"
              steps={[
                'ضغط الصورة وتحليل نسيج الورقة والألوان...',
                'فحص علامات الآفات ونقص العناصر والأمراض...',
                'تجهيز خطة العلاج العضوي والتربة المناسبة لمناخ العراق...',
              ]}
            />
          ) : !diagnosis ? (
            <div className="h-full min-h-[250px] rounded-2xl bg-white/[0.03] border border-emerald-200/15 p-6 flex flex-col items-center justify-center text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-emerald-400/12 border border-emerald-300/25 flex items-center justify-center text-emerald-300 shadow-sm">
                <Stethoscope className="w-6 h-6" />
              </div>
              <div className="space-y-1 max-w-md">
                <h3 className="text-sm font-black text-emerald-50">
                  نتيجة الفحص النباتي ستظهر هنا
                </h3>
                <p className="text-xs text-emerald-100/65 leading-relaxed">
                  سيقوم نموذج Gemini بتحديد نوع النبات، حالته الصحية، أي آفات أو أمراض ظاهرة، واقتراح علاج عضوي آمن ملائم لبيئة العراق.
                </p>
              </div>
            </div>
          ) : (
            <MaskReveal>
              <div className="rounded-2xl bg-[#091913]/90 border border-emerald-300/30 p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-emerald-200/15 pb-3">
                  <div>
                    <span className="text-[11px] font-bold text-emerald-300 block">
                      النبات المحدّد:
                    </span>
                    <h3 className="text-lg sm:text-xl font-black text-white">
                      {diagnosis.plantNameAr}
                    </h3>
                    {diagnosis.scientificName && (
                      <span dir="ltr" className="text-xs font-mono text-emerald-200/70 italic">
                        {diagnosis.scientificName}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <span
                      className={`px-3 py-1 rounded-full text-xs font-bold inline-flex items-center gap-1 border ${
                        diagnosis.healthStatus === 'healthy'
                          ? 'bg-emerald-400/15 text-emerald-200 border-emerald-300/40'
                          : diagnosis.healthStatus === 'diseased'
                          ? 'bg-rose-500/20 text-rose-200 border-rose-400/40'
                          : 'bg-amber-400/15 text-amber-200 border-amber-300/40'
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
                      <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-white/10 border border-white/15 text-emerald-100">
                        ثقة: {diagnosis.confidence}
                      </span>
                    )}
                  </div>
                </div>

                {diagnosis.toxicityWarningAr && diagnosis.toxicityWarningAr.trim() !== '' && (
                  <div className="p-3 rounded-xl bg-rose-950/80 border border-rose-400/40 text-rose-100 text-xs font-bold flex items-start gap-2">
                    <ShieldAlert className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
                    <span>تنبيه أمان: {diagnosis.toxicityWarningAr}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-3.5 rounded-xl bg-white/[0.04] border border-white/10 space-y-1">
                    <span className="font-black text-rose-300 block">التشخيص / المشكلة:</span>
                    <p className="text-emerald-50/90 leading-relaxed">{diagnosis.diseaseOrPestAr}</p>
                  </div>

                  <div className="p-3.5 rounded-xl bg-white/[0.04] border border-white/10 space-y-1">
                    <span className="font-black text-[#F2DFB3] block">الأعراض المرصودة:</span>
                    <p className="text-emerald-50/90 leading-relaxed">{diagnosis.symptomsAr}</p>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-emerald-500/12 border border-emerald-300/25 space-y-1 text-xs">
                  <span className="font-black text-emerald-200 flex items-center gap-1.5">
                    <Leaf className="w-4 h-4 text-emerald-300" />
                    <span>العلاج العضوي الآمن المقترح:</span>
                  </span>
                  <p className="text-emerald-50 leading-relaxed">{diagnosis.organicTreatmentAr}</p>
                </div>

                <div className="p-4 rounded-xl bg-white/[0.04] border border-white/10 space-y-1 text-xs">
                  <span className="font-black text-emerald-200 block">
                    نصائح الرعاية والوقاية في العراق:
                  </span>
                  <p className="text-emerald-100/80 leading-relaxed">{diagnosis.preventionTipsAr}</p>
                </div>

                <div className="rounded-2xl bg-[#FAF8F2] text-[#222238] p-3">
                  <PharmacyTreatmentStrip
                    diagnosisTitle={diagnosis.diseaseOrPestAr}
                    diagnosisSummary={diagnosis.plantNameAr}
                    treatmentText={`${diagnosis.organicTreatmentAr} ${diagnosis.preventionTipsAr}`}
                    symptomsText={diagnosis.symptomsAr}
                    onNavigateToStore={onNavigateToStore}
                  />
                </div>
              </div>
            </MaskReveal>
          )}
        </div>
      </div>
    </section>
  );
};
