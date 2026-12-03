'use client';

import React, { useState } from 'react';
import { NafasLogo } from '@/components/brand/NafasLogo';
import { useNafas } from '@/lib/store';
import { ShieldCheck, Heart, Droplets, PhoneCall, Sparkles, PlayCircle, X } from 'lucide-react';

type PolicyDocKey = 'impact' | 'privacy' | 'volunteer';

const POLICY_DOCS: Record<PolicyDocKey, { title: string; points: string[] }> = {
  impact: {
    title: 'ميثاق الأثر والشفافية',
    points: [
      'جميع أرقام البلاغات والشتلات وساعات التطوع تُستخرج من السجل الموثّق فقط دون أرقام مفبركة.',
      'لا يُغلق أي بلاغ إلا بعد المراجعة الإشرافية والتحقق من معالجة الضرر.',
      'تخضع الإحصائيات العامة للتحقق الدوري عبر مركز قيادة المشرف العام.'
    ]
  },
  privacy: {
    title: 'سياسة الخصوصية وحماية البيانات',
    points: [
      'تُجرَّد الصور المرفوعة تلقائياً من بيانات الموقع الدقيق (EXIF/GPS) وبيانات الجهاز قبل الرفع.',
      'أرقام الهواتف والبريد الإلكتروني مشفرة ومحجوبة عن العرض العام، ويُقصر عرض الإحداثيات العامة على نطاق تقريبي لحماية المبلّغين.',
      'يمكنك حذف حسابك وبياناتك الشخصية في أي وقت من إعدادات الملف الشخصي أو عبر قنوات الدعم الرسمية.'
    ]
  },
  volunteer: {
    title: 'دليل المتطوع والمنسق والسلامة الميدانية',
    points: [
      'يُمنع اقتراب المتطوعين أو ملامسة المخلفات الكيميائية أو الطبية الحادة أو الأسلاك الكهربائية المكشوفة؛ يُبلَّغ الدفاع المدني فوراً على الرقم 115.',
      'تُعتمد ساعات التطوع والشهادات الرقمية فقط بعد تسجيل الحضور الميداني الفعلي لدى منسق الحملة.',
      'يلتزم المنسقون والمتطوعون باحترام الخصوصية وعدم نشر صور شخصية للمشاركين دون موافقة.'
    ]
  }
};

export const Footer: React.FC = () => {
  const { t } = useNafas();
  const [activePolicy, setActivePolicy] = useState<PolicyDocKey | null>(null);

  return (
    <footer className="bg-nafas-silt text-nafas-sand border-t-4 border-nafas-blue pt-16 pb-12 relative overflow-hidden">
      {/* Decorative Mesopotamian river waves SVG in background */}
      <div className="absolute inset-0 opacity-5 pointer-events-none">
        <svg width="100%" height="100%" viewBox="0 0 1000 300" preserveAspectRatio="none">
          <path d="M0 150 C 300 50, 700 250, 1000 150 L 1000 300 L 0 300 Z" fill="#28566E" />
        </svg>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10 pb-12 border-b border-nafas-reed/20">
          {/* Brand & Mission */}
          <div className="space-y-4">
            <NafasLogo size="lg" className="[&_span]:text-nafas-ivory [&_span.text-nafas-blue]:text-nafas-misty" />
            <p className="text-sm text-nafas-sand/80 leading-relaxed font-arabic">
              منصة تكنولوجيا مدنية بيئية مستقلة ولدت في العراق. نحول الوعي البيئي إلى أثر ميداني موثّق، لنحمي دجلة والفرات ونعيد إحياء أرض الرافدين بسواعد أهلها.
            </p>
            <div className="flex items-center gap-2 text-xs text-nafas-misty font-semibold">
              <Sparkles className="w-4 h-4 text-nafas-reed" />
              <span>نبض بلاد الرافدين — خلّي العراق يتنفس</span>
            </div>
          </div>

          {/* Emergency Safety Protocol */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-nafas-misty">
              <PhoneCall className="w-4 h-4 text-nafas-reed" />
              <span>بروتوكول الطوارئ والسلامة</span>
            </div>
            <p className="text-xs text-nafas-sand/70 leading-relaxed font-arabic">
              في حالات المواد الكيميائية السامة، النفايات الطبية الحادة، الأسلاك الكهربائية المتدلية، أو الحرائق النشطة:
            </p>
            <div className="p-3 rounded-xl bg-red-950/40 border border-red-800/40 text-xs space-y-1.5 text-red-200">
              <div className="font-bold flex items-center justify-between">
                <span>الدفاع المدني العراقي:</span>
                <span className="font-mono text-sm bg-red-800/60 px-2 py-0.5 rounded text-white font-black">115</span>
              </div>
              <p className="text-[11px] text-red-300">يُمنع اقتراب المتطوعين أو ملامسة المواد غير المحددة قطيعاً.</p>
            </div>
          </div>

          {/* Pillars of NAFAS */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-nafas-misty">
              <Droplets className="w-4 h-4 text-nafas-blue-light" />
              <span>ركائز نَفَس البيئية</span>
            </div>
            <ul className="text-xs text-nafas-sand/80 space-y-2">
              <li className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-nafas-reed"></span>
                <span>خريطة تفاعلية تغطي كافة محافظات العراق (18)</span>
              </li>
              <li className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-nafas-reed"></span>
                <span>توثيق الأدلة بالصور الميدانية (قبل وبعد)</span>
              </li>
              <li className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-nafas-reed"></span>
                <span>شهادات تطوع رسمية برمز تحقق رقمي QR</span>
              </li>
              <li className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-nafas-reed"></span>
                <span>دليل زراعي موسمي للنباتات والأشجار الأصيلة</span>
              </li>
            </ul>
          </div>

          {/* Transparency & Governance */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-nafas-misty">
              <ShieldCheck className="w-4 h-4 text-nafas-blue-light" />
              <span>الشفافية والخصوصية</span>
            </div>
            <p className="text-xs text-nafas-sand/70 leading-relaxed font-arabic">
              بيانات المتطوعين وأرقام هواتفهم مشفرة وغير قابلة للعرض العام. إحصائيات الأثر مستخرجة مباشرة من سجل العمليات الميدانية دون أرقام مفبركة.
            </p>
            <div className="text-[11px] text-nafas-sand/50 pt-2 border-t border-white/5 flex items-center justify-between">
              <span>منصة مجتمعية مفتوحة المصدر لخدمة العراق.</span>
              <button
                onClick={() => window.dispatchEvent(new CustomEvent('replay-nafas-intro'))}
                className="flex items-center gap-1 text-nafas-misty hover:underline"
              >
                <PlayCircle className="w-3.5 h-3.5" />
                <span>إعادة الدخولية</span>
              </button>
            </div>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="pt-8 flex flex-col sm:flex-row items-center justify-between text-xs text-nafas-sand/60 gap-4">
          <div className="flex items-center gap-1 font-arabic">
            <span>صُنعت بمحبة في بغداد والعراق</span>
            <Heart className="w-3.5 h-3.5 text-nafas-reed fill-nafas-reed inline" />
            <span>— نَفَس © 2026</span>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-xs">
            <button
              type="button"
              onClick={() => setActivePolicy('impact')}
              className="hover:text-nafas-sand transition-colors focus:outline-none focus:underline"
            >
              ميثاق الأثر والشفافية
            </button>
            <button
              type="button"
              onClick={() => setActivePolicy('privacy')}
              className="hover:text-nafas-sand transition-colors focus:outline-none focus:underline"
            >
              سياسة الخصوصية وحماية البيانات
            </button>
            <button
              type="button"
              onClick={() => setActivePolicy('volunteer')}
              className="hover:text-nafas-sand transition-colors focus:outline-none focus:underline"
            >
              دليل المتطوع والمنسق
            </button>
          </div>
        </div>
      </div>

      {activePolicy && (
        <div
          className="fixed inset-0 z-50 bg-nafas-silt/75 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="footer-policy-title"
        >
          <div className="bg-nafas-ivory text-nafas-silt w-full max-w-lg rounded-3xl p-6 shadow-2xl border border-nafas-reed/20 space-y-4 text-right font-arabic">
            <div className="flex items-center justify-between border-b border-nafas-reed/15 pb-3">
              <button
                type="button"
                onClick={() => setActivePolicy(null)}
                className="p-1.5 rounded-full hover:bg-nafas-sand text-nafas-silt transition-colors"
                aria-label="إغلاق"
              >
                <X className="w-5 h-5" />
              </button>
              <h3 id="footer-policy-title" className="text-base font-black text-nafas-silt">
                {POLICY_DOCS[activePolicy].title}
              </h3>
            </div>
            <ul className="space-y-2.5 text-xs text-nafas-neutral-slate leading-relaxed list-disc list-inside">
              {POLICY_DOCS[activePolicy].points.map((point, idx) => (
                <li key={idx}>{point}</li>
              ))}
            </ul>
            <button
              type="button"
              onClick={() => setActivePolicy(null)}
              className="w-full py-2.5 rounded-xl bg-nafas-blue text-nafas-ivory text-xs font-bold hover:bg-nafas-blue/90 transition-colors"
            >
              إغلاق
            </button>
          </div>
        </div>
      )}
    </footer>
  );
};
