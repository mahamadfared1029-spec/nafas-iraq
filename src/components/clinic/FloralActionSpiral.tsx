'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  Flame,
  ShoppingBag,
  Sparkles,
  Sprout,
} from 'lucide-react';

export type SpiralModuleId =
  | 'ai_scanner'
  | 'catalog_93'
  | 'problems'
  | 'orchid_3d'
  | 'poison_911'
  | 'store';

interface FloralActionSpiralProps {
  plantsCount: number;
  problemsCount: number;
  activeModule?: SpiralModuleId;
  onSelectModule: (moduleId: SpiralModuleId) => void;
}

interface SpiralCardSpec {
  id: SpiralModuleId;
  step: string;
  titleAr: string;
  subtitleAr: string;
  badgeAr: string;
  ctaAr: string;
  accent: 'emerald' | 'gold' | 'orchid' | 'crimson';
  icon: React.ComponentType<{ className?: string }>;
}

export const FloralActionSpiral: React.FC<FloralActionSpiralProps> = ({
  plantsCount,
  problemsCount,
  activeModule,
  onSelectModule,
}) => {
  const cardRefs = useRef<Array<HTMLDivElement | null>>([]);
  const [focusWeights, setFocusWeights] = useState<number[]>([1, 0.85, 0.72, 0.65, 0.6, 0.58]);
  const [reducedMotion, setReducedMotion] = useState(false);

  const cards: SpiralCardSpec[] = [
    {
      id: 'ai_scanner',
      step: '01',
      titleAr: 'فحص وتشخيص النبات بالذكاء الاصطناعي',
      subtitleAr:
        'التقط صورة للورقة أو الساق ليقوم محرك Gemini بتحديد نوع النبات وتشخيص الآفة واقتراح العلاج العضوي فوراً.',
      badgeAr: 'Gemini Vision • فوري',
      ctaAr: 'ابدأ الفحص بالصورة',
      accent: 'emerald',
      icon: Camera,
    },
    {
      id: 'catalog_93',
      step: '02',
      titleAr: `دليل النباتات العراقية — ${plantsCount} نوعاً`,
      subtitleAr:
        'موسوعة علمية موثّقة لنباتات العراق والأهوار والجبال وحدائق المنازل، مع درجات السمية وطرق العناية.',
      badgeAr: 'فلورا العراق الموثّقة',
      ctaAr: 'استكشف الدليل النباتي',
      accent: 'gold',
      icon: Sprout,
    },
    {
      id: 'problems',
      step: '03',
      titleAr: 'مشاكل وأمراض النباتات',
      subtitleAr: `مصفوفة تشخيصية لـ ${problemsCount} أعراض شائعة (اصفرار، تعفن جذور، ملوحة، آفات) مع حلول عضوية مرتبطة بالمتجر.`,
      badgeAr: 'علاج عضوي آمن',
      ctaAr: 'تصفح مصفوفة الأمراض',
      accent: 'emerald',
      icon: AlertTriangle,
    },
    {
      id: 'orchid_3d',
      step: '04',
      titleAr: 'الأوركيد والتشريح 3D',
      subtitleAr:
        'مختبر تفاعلي ثلاثي الأبعاد لتشريح البتلات والمسام الورقية والجذور الهوائية والأنسجة الوعائية.',
      badgeAr: 'مجسم WebGL تفاعلي',
      ctaAr: 'افتح مختبر التشريح 3D',
      accent: 'orchid',
      icon: Sparkles,
    },
    {
      id: 'poison_911',
      step: '05',
      titleAr: 'إسعاف التسمم 911',
      subtitleAr:
        'بروتوكول طوارئ فوري بدون قيود عند الاشتباه بابتلاع طفل أو حيوان أليف لأوراق أو عصارة نبات سام.',
      badgeAr: 'طوارئ فورية • 911',
      ctaAr: 'افتح بروتوكول الإسعاف',
      accent: 'crimson',
      icon: Flame,
    },
    {
      id: 'store',
      step: '06',
      titleAr: 'متجر العلاجات والتربة',
      subtitleAr:
        'اطلب تربة البتموز، الأسمدة المتوازنة، العلاجات الفطرية الآمنة، والشتلات مباشرة من المشاتل الشريكة.',
      badgeAr: 'شراكة المشاتل',
      ctaAr: 'انتقل إلى متجر نَفَس',
      accent: 'gold',
      icon: ShoppingBag,
    },
  ];

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || reducedMotion) return;
    let rafId = 0;

    const updateSpiralFocus = () => {
      const vh = window.innerHeight || 800;
      const centerY = vh * 0.5;
      const next = cardRefs.current.map((el, idx) => {
        if (!el) return idx === 0 ? 1 : 0.78;
        const rect = el.getBoundingClientRect();
        const cardCenter = rect.top + rect.height * 0.5;
        const dist = Math.abs(cardCenter - centerY);
        const normalized = Math.max(0, 1 - dist / (vh * 0.68));
        return Number((0.68 + normalized * 0.32).toFixed(3));
      });
      setFocusWeights(next);
    };

    const onScroll = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(updateSpiralFocus);
    };

    updateSpiralFocus();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [reducedMotion]);

  const getAccentClasses = (accent: SpiralCardSpec['accent'], isSelected: boolean) => {
    if (accent === 'crimson') {
      return {
        border: isSelected
          ? 'border-rose-400/70 shadow-[0_0_32px_rgba(244,63,94,0.18)]'
          : 'border-rose-400/25 hover:border-rose-400/55',
        badge: 'bg-rose-500/15 text-rose-200 border-rose-400/30',
        iconBox: 'bg-rose-500/15 text-rose-300 border-rose-400/30',
        cta: 'text-rose-300 group-hover:text-rose-200',
      };
    }
    if (accent === 'orchid') {
      return {
        border: isSelected
          ? 'border-purple-300/70 shadow-[0_0_32px_rgba(192,132,252,0.18)]'
          : 'border-purple-300/25 hover:border-purple-300/55',
        badge: 'bg-purple-400/15 text-purple-200 border-purple-300/30',
        iconBox: 'bg-purple-400/15 text-purple-200 border-purple-300/30',
        cta: 'text-purple-200 group-hover:text-white',
      };
    }
    if (accent === 'gold') {
      return {
        border: isSelected
          ? 'border-[#D4AF6A]/75 shadow-[0_0_32px_rgba(182,147,76,0.2)]'
          : 'border-[#B6934C]/25 hover:border-[#D4AF6A]/55',
        badge: 'bg-[#B6934C]/18 text-[#F2DFB3] border-[#B6934C]/35',
        iconBox: 'bg-[#B6934C]/18 text-[#F2DFB3] border-[#B6934C]/35',
        cta: 'text-[#F2DFB3] group-hover:text-white',
      };
    }
    return {
      border: isSelected
        ? 'border-emerald-300/75 shadow-[0_0_34px_rgba(52,211,153,0.2)]'
        : 'border-emerald-300/20 hover:border-emerald-300/50',
      badge: 'bg-emerald-400/15 text-emerald-200 border-emerald-300/30',
      iconBox: 'bg-emerald-400/15 text-emerald-300 border-emerald-300/30',
      cta: 'text-emerald-300 group-hover:text-emerald-200',
    };
  };

  return (
    <div className="relative py-6 sm:py-10 select-none" dir="rtl">
      {/* Central Translucent Floral Glass Spine (runs vertically down center axis) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-2 left-1/2 -translate-x-1/2 w-12 sm:w-16 flex flex-col items-center justify-between z-0"
      >
        {/* Frosted Cylindrical Glass Core */}
        <div className="absolute inset-y-0 left-1/2 -translate-x-1/2 w-3 sm:w-4 rounded-full bg-gradient-to-b from-emerald-300/10 via-emerald-300/30 to-[#B6934C]/20 backdrop-blur-md border border-white/20 shadow-[0_0_28px_rgba(52,211,153,0.22)]" />
        <div className="absolute inset-y-4 left-1/2 -translate-x-1/2 w-[2px] bg-gradient-to-b from-transparent via-emerald-200/70 to-transparent" />

        {/* Intertwined Glowing Botanical Vines, Leaves & Blossoms SVG */}
        <svg
          viewBox="0 0 80 760"
          fill="none"
          className="relative w-14 sm:w-16 h-full opacity-90 overflow-visible"
        >
          {/* Helical Glass Vine Twine */}
          <path
            d="M40 10 C12 75, 68 140, 40 205 C12 270, 68 335, 40 400 C12 465, 68 530, 40 595 C16 655, 64 705, 40 750"
            stroke="url(#nafasVineGrad)"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <path
            d="M40 10 C68 75, 12 140, 40 205 C68 270, 12 335, 40 400 C68 465, 12 530, 40 595 C64 655, 16 705, 40 750"
            stroke="rgba(212,175,106,0.45)"
            strokeWidth="1.3"
            strokeDasharray="4 4"
            strokeLinecap="round"
          />

          {/* Glowing Botanical Flowers & Leaves at Spiral Nodes */}
          {[75, 195, 320, 445, 570, 690].map((cy, idx) => {
            const isEven = idx % 2 === 0;
            const leafX = isEven ? 20 : 60;
            return (
              <g key={cy}>
                {/* Leaf Pair */}
                <path
                  d={
                    isEven
                      ? `M40 ${cy} C24 ${cy - 14}, 10 ${cy - 4}, 22 ${cy + 10} C30 ${cy + 12}, 36 ${cy + 6}, 40 ${cy} Z`
                      : `M40 ${cy} C56 ${cy - 14}, 70 ${cy - 4}, 58 ${cy + 10} C50 ${cy + 12}, 44 ${cy + 6}, 40 ${cy} Z`
                  }
                  fill="rgba(52,211,153,0.34)"
                  stroke="rgba(167,243,208,0.75)"
                  strokeWidth="1"
                />
                {/* Glowing 4-Petal Glass Blossom */}
                <circle
                  cx="40"
                  cy={cy}
                  r="9"
                  fill="rgba(16,185,129,0.16)"
                  stroke="rgba(212,175,106,0.65)"
                  strokeWidth="1.1"
                />
                <circle cx="40" cy={cy} r="3.2" fill="#F2DFB3" />
                <circle cx={leafX} cy={cy - 4} r="1.8" fill="rgba(167,243,208,0.85)" />
              </g>
            );
          })}

          <defs>
            <linearGradient id="nafasVineGrad" x1="40" y1="0" x2="40" y2="760" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="rgba(167,243,208,0.2)" />
              <stop offset="35%" stopColor="rgba(52,211,153,0.85)" />
              <stop offset="70%" stopColor="rgba(212,175,106,0.8)" />
              <stop offset="100%" stopColor="rgba(167,243,208,0.25)" />
            </linearGradient>
          </defs>
        </svg>
      </div>

      {/* Scroll-Driven Action Spiral Cards */}
      <div className="relative z-10 space-y-5 sm:space-y-7 max-w-5xl mx-auto">
        {cards.map((card, idx) => {
          const Icon = card.icon;
          const isRightSide = idx % 2 === 0;
          const weight = focusWeights[idx] ?? 0.85;
          const isSelected = activeModule === card.id;
          const accent = getAccentClasses(card.accent, isSelected);
          const tiltDeg = reducedMotion ? 0 : (isRightSide ? -1 : 1) * (1 - weight) * 9;
          const scaleVal = reducedMotion ? 1 : 0.94 + (weight - 0.68) * 0.22;

          return (
            <div
              key={card.id}
              ref={(el) => {
                cardRefs.current[idx] = el;
              }}
              className={`flex items-center ${
                isRightSide ? 'md:justify-start' : 'md:justify-end'
              } justify-center`}
              style={{ perspective: '1200px' }}
            >
              <button
                type="button"
                onClick={() => onSelectModule(card.id)}
                style={
                  reducedMotion
                    ? undefined
                    : {
                        transform: `scale(${scaleVal.toFixed(3)}) rotateY(${tiltDeg.toFixed(2)}deg)`,
                        opacity: Math.min(1, 0.58 + weight * 0.45),
                      }
                }
                className={`group relative w-full md:w-[45.5%] text-right rounded-3xl p-5 sm:p-6 bg-[#0E241C]/78 hover:bg-[#122D23]/90 backdrop-blur-xl border transition-all duration-300 ease-out cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 ${accent.border}`}
              >
                {/* Connector filament toward central floral spine (desktop) */}
                <span
                  aria-hidden="true"
                  className={`hidden md:block absolute top-1/2 -translate-y-1/2 h-px w-8 bg-gradient-to-r from-emerald-300/55 to-[#B6934C]/45 ${
                    isRightSide ? '-left-8' : '-right-8'
                  }`}
                />

                <div className="flex items-start justify-between gap-3 mb-3">
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-11 h-11 rounded-2xl border flex items-center justify-center shrink-0 transition-transform duration-300 group-hover:scale-105 ${accent.iconBox}`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <div>
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${accent.badge}`}
                      >
                        {card.badgeAr}
                      </span>
                      <h3 className="text-sm sm:text-base font-black text-emerald-50 mt-1 leading-snug">
                        {card.titleAr}
                      </h3>
                    </div>
                  </div>

                  <span className="font-mono text-xs font-black text-emerald-200/35">
                    {card.step}
                  </span>
                </div>

                <p className="text-xs text-emerald-100/75 leading-relaxed mb-4">
                  {card.subtitleAr}
                </p>

                <div className={`flex items-center justify-between text-xs font-black pt-2.5 border-t border-white/10 ${accent.cta}`}>
                  <span>{card.ctaAr}</span>
                  <ArrowLeft className="w-4 h-4 transition-transform duration-200 group-hover:-translate-x-1" />
                </div>
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};
