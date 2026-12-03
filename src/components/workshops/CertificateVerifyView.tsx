'use client';

import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Calendar,
  CheckCircle2,
  Clock,
  GraduationCap,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { nafasWorkshops } from '@/lib/workshops/workshopService';
import { sanitizeTextInput } from '@/lib/security/inputSanitizer';
import { WorkshopVerificationResult } from '@/types/workshops';

interface CertificateVerifyViewProps {
  initialCode?: string;
  onNavigateToWorkshops: () => void;
}

export const CertificateVerifyView: React.FC<CertificateVerifyViewProps> = ({
  initialCode = '',
  onNavigateToWorkshops,
}) => {
  const [codeInput, setCodeInput] = useState(initialCode);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<WorkshopVerificationResult | null>(null);
  const [searchedCode, setSearchedCode] = useState('');

  const runVerify = async (codeToVerify: string) => {
    const clean = codeToVerify.trim().toUpperCase();
    if (!clean) return;
    setSearchedCode(clean);
    setLoading(true);
    try {
      const res = await nafasWorkshops.verifyCertificateByCode(clean);
      setResult(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let resolved = initialCode;
    if (!resolved && typeof window !== 'undefined') {
      const hash = window.location.hash || '';
      const qIdx = hash.indexOf('?');
      if (qIdx >= 0) {
        const params = new URLSearchParams(hash.slice(qIdx + 1));
        resolved = params.get('code') || '';
      }
      if (!resolved && window.location.search) {
        resolved = new URLSearchParams(window.location.search).get('code') || '';
      }
    }
    if (resolved) {
      setCodeInput(resolved.toUpperCase());
      void runVerify(resolved);
    }
  }, [initialCode]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runVerify(codeInput);
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6 space-y-6 font-arabic text-right" dir="rtl">
      {/* Search Bar */}
      <div className="bg-nafas-ivory rounded-3xl p-5 sm:p-6 border border-nafas-reed/20 shadow-sm space-y-3">
        <div className="flex items-center gap-2 text-base font-black text-nafas-silt">
          <ShieldCheck className="w-5 h-5 text-[#62467D]" />
          <span>نظام التحقق الرسمي من شهادات نَفَس</span>
        </div>
        <p className="text-xs text-nafas-neutral-slate">
          أدخل رمز التحقق الموجود أسفل رمز QR على الشهادة للتحقق المباشر من سجل منصة نَفَس.
        </p>
        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            dir="ltr"
            value={codeInput}
            onChange={(e) => setCodeInput(sanitizeTextInput(e.target.value, 40).toUpperCase())}
            placeholder="NFS-WSH-2026-XXXXXXXX"
            className="flex-1 bg-nafas-sand border border-nafas-reed/25 rounded-xl px-4 py-3 text-xs sm:text-sm font-mono text-left text-nafas-silt focus:outline-none focus:ring-2 focus:ring-[#62467D]"
          />
          <button
            type="submit"
            disabled={loading || !codeInput.trim()}
            className="min-h-[44px] px-6 py-3 rounded-xl bg-[#62467D] hover:bg-[#62467D]/90 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
          >
            <Search className="w-4 h-4" />
            <span>{loading ? 'جارٍ التحقق...' : 'التحقق من الشهادة'}</span>
          </button>
        </form>
      </div>

      {/* Result */}
      {loading && (
        <div className="bg-nafas-ivory rounded-3xl p-6 border border-nafas-reed/20 space-y-3 animate-pulse">
          <div className="h-8 w-56 rounded-xl bg-nafas-sand" />
          <div className="h-24 rounded-2xl bg-nafas-sand" />
        </div>
      )}

      {!loading && result && !result.found && (
        <div className="bg-red-50 border-2 border-red-200 rounded-3xl p-6 space-y-2 text-red-900">
          <div className="flex items-center gap-2 font-black text-base text-red-800">
            <XCircle className="w-6 h-6 text-red-600" />
            <span>تعذّر التحقق من الشهادة</span>
          </div>
          <p className="text-xs leading-relaxed">
            لم يتم العثور على أي شهادة مسجّلة بالرمز{' '}
            <span className="font-mono font-bold">{searchedCode}</span> في سجل منصة نَفَس. يرجى التأكد من الرمز وإعادة المحاولة.
          </p>
        </div>
      )}

      {!loading && result && result.found && result.revoked && (
        <div className="bg-amber-50 border-2 border-amber-300 rounded-3xl p-6 space-y-3 text-amber-950">
          <div className="flex items-center gap-2 font-black text-base text-amber-900">
            <ShieldAlert className="w-6 h-6 text-amber-700" />
            <span>شهادة غير سارية (ملغاة)</span>
          </div>
          <p className="text-xs leading-relaxed">
            تم إلغاء هذه الشهادة ({result.verificationCode}) الصادرة باسم{' '}
            <strong>{result.participantName}</strong> بتاريخ {result.revokedAt || 'غير محدد'}.
            {result.revokedReason ? ` السبب الموثّق: ${result.revokedReason}` : ''}
          </p>
        </div>
      )}

      {!loading && result && result.found && result.valid && (
        <div className="space-y-5">
          {/* Formal Green Verified Banner */}
          <div className="bg-emerald-50 border-2 border-emerald-300 rounded-3xl p-6 space-y-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-emerald-200 pb-4">
              <div className="flex items-center gap-2.5 text-emerald-900 font-black text-base sm:text-lg">
                <CheckCircle2 className="w-7 h-7 text-emerald-600 shrink-0" />
                <span>وثيقة معتمدة وسارية المفعول — تم التحقق بنجاح</span>
              </div>
              <span className="text-xs font-mono font-bold px-3 py-1 rounded-full bg-white text-emerald-900 border border-emerald-300">
                {result.verificationCode}
              </span>
            </div>

            <div className="bg-white/90 rounded-2xl p-5 border border-emerald-200/80 space-y-3 text-sm text-[#222238] leading-relaxed">
              <p>
                تؤكد <strong>منصة نَفَس للبيئة الاجتماعية</strong> أن الشهادة المرقمة{' '}
                <span className="font-mono font-bold text-[#62467D]">{result.verificationCode}</span>{' '}
                صادرة رسمياً وموثقة باسم المشارك/ة{' '}
                <strong className="text-[#62467D]">{result.participantName}</strong>، وذلك لإتمام
                الورشة التدريبية بعنوان{' '}
                <strong>«{result.workshopTitle}»</strong> بنظام ({result.deliveryMode}).
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 text-xs">
                <div className="p-3 rounded-xl bg-[#F7F1E7]/70 border border-nafas-reed/20 space-y-1">
                  <div className="text-nafas-neutral-slate font-bold flex items-center gap-1.5">
                    <UserCheck className="w-4 h-4 text-[#62467D]" />
                    <span>المدربون المعتمدون</span>
                  </div>
                  <div className="font-black text-nafas-silt">
                    {(result.instructors || []).map((i) => i.name).join(' و ')}
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-[#F7F1E7]/70 border border-nafas-reed/20 space-y-1">
                  <div className="text-nafas-neutral-slate font-bold flex items-center gap-1.5">
                    <Calendar className="w-4 h-4 text-[#C66F50]" />
                    <span>تاريخ الإصدار والمدة</span>
                  </div>
                  <div className="font-black text-nafas-silt">
                    {result.issueDate} · {result.durationLabel}
                  </div>
                </div>

                <div className="sm:col-span-2 p-3 rounded-xl bg-[#F7F1E7]/70 border border-nafas-reed/20 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-nafas-neutral-slate font-bold flex items-center gap-1.5">
                    <Award className="w-4 h-4 text-emerald-700" />
                    <span>البصمة الرقمية للختم (Digital Seal Hash):</span>
                  </span>
                  <span className="font-mono font-bold text-[#222238]">{result.digitalSealHash}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Bottom CTA Card */}
          <div className="bg-gradient-to-l from-[#62467D] to-[#222238] text-white rounded-3xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-md">
            <div className="space-y-1">
              <h3 className="text-base font-black flex items-center gap-2">
                <GraduationCap className="w-5 h-5 text-[#B797D0]" />
                <span>هل ترغب بالانضمام لورشاتنا القادمة؟</span>
              </h3>
              <p className="text-xs text-white/80">
                تصفح الورشات التدريبية النشطة في منصة نَفَس أو تابع قناة الفريق على تليجرام.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={onNavigateToWorkshops}
                className="px-4 py-2.5 rounded-xl bg-white text-[#222238] hover:bg-[#F7F1E7] text-xs font-black transition-colors"
              >
                الانتقال إلى الورشات
              </button>
              <a
                href="https://t.me/nafas_iraq"
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-2.5 rounded-xl bg-[#C66F50] hover:bg-[#C66F50]/90 text-white text-xs font-bold flex items-center gap-1.5 transition-colors"
              >
                <Send className="w-3.5 h-3.5" />
                <span>قناة نَفَس على تليجرام</span>
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
