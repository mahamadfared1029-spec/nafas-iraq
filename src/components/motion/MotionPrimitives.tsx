'use client';

import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, PanInfo, useReducedMotion } from 'framer-motion';
import { Check, Copy, Loader2, Share2, Sparkles } from 'lucide-react';
import confetti from 'canvas-confetti';
import {
  getCappedStaggerDelay,
  isDismissSwipe,
  SPRING_BOUNCY,
  SPRING_GENTLE,
  SPRING_SHEET,
  SPRING_SNAPPY,
} from '@/lib/ui/motionTokens';

/* ============================================================================
   13. Rolling Number Odometer
   ============================================================================ */
interface RollingNumberProps {
  value: number;
  locale?: string;
  suffix?: string;
  className?: string;
}

export const RollingNumber: React.FC<RollingNumberProps> = ({
  value,
  locale = 'ar-IQ',
  suffix = '',
  className = '',
}) => {
  const prefersReduced = useReducedMotion();
  const [displayValue, setDisplayValue] = useState<number>(value);
  const currentRef = useRef<number>(value);

  useEffect(() => {
    const safeTarget = Number.isFinite(value) ? value : 0;
    if (prefersReduced || currentRef.current === safeTarget) {
      currentRef.current = safeTarget;
      setDisplayValue(safeTarget);
      return;
    }

    const startVal = currentRef.current;
    const diff = safeTarget - startVal;
    const durationMs = 460;
    const startTs = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const t = Math.min(1, (now - startTs) / durationMs);
      // Cubic ease-out
      const eased = 1 - Math.pow(1 - t, 3);
      const next = startVal + diff * eased;
      currentRef.current = next;
      setDisplayValue(Math.abs(diff) < 10 && Number.isInteger(safeTarget) ? Math.round(next) : Math.round(next * 10) / 10);
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        currentRef.current = safeTarget;
        setDisplayValue(safeTarget);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [value, prefersReduced]);

  const formatted = (() => {
    const num = Number.isInteger(value) ? Math.round(displayValue) : displayValue;
    try {
      return new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(num);
    } catch {
      return String(num);
    }
  })();

  return (
    <motion.span
      key={Math.round(value)}
      initial={prefersReduced ? false : { y: -3, opacity: 0.78 }}
      animate={{ y: 0, opacity: 1 }}
      transition={SPRING_SNAPPY}
      className={`inline-block tabular-nums ${className}`}
    >
      {formatted}
      {suffix}
    </motion.span>
  );
};

/* ============================================================================
   3. Blur Crossfade Icon Swap
   ============================================================================ */
export const BlurCrossfadeIcon: React.FC<{
  iconKey: string;
  children: React.ReactNode;
  className?: string;
}> = ({ iconKey, children, className = '' }) => {
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.span
        key={iconKey}
        initial={{ opacity: 0, scale: 0.85, filter: 'blur(4px)' }}
        animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
        exit={{ opacity: 0, scale: 0.85, filter: 'blur(4px)' }}
        transition={{ duration: 0.16, ease: 'easeOut' }}
        className={`inline-flex items-center justify-center ${className}`}
      >
        {children}
      </motion.span>
    </AnimatePresence>
  );
};

/* ============================================================================
   1 & 5 & 6. Pulse to Confirm + Morph Loading Pill + Squash & Stretch
   ============================================================================ */
interface PulseConfirmButtonProps {
  onClick?: (e: React.MouseEvent<HTMLButtonElement>) => void;
  type?: 'button' | 'submit';
  disabled?: boolean;
  loading?: boolean;
  confirmed?: boolean;
  label: React.ReactNode;
  loadingLabel?: string;
  confirmedLabel?: string;
  className?: string;
  ariaLabel?: string;
}

export const PulseConfirmButton: React.FC<PulseConfirmButtonProps> = ({
  onClick,
  type = 'button',
  disabled = false,
  loading = false,
  confirmed = false,
  label,
  loadingLabel = 'جارٍ التنفيذ...',
  confirmedLabel = 'تم بنجاح',
  className = '',
  ariaLabel,
}) => {
  const stateKey = loading ? 'loading' : confirmed ? 'confirmed' : 'idle';

  return (
    <motion.button
      type={type}
      onClick={onClick}
      disabled={disabled || loading}
      aria-label={ariaLabel}
      whileTap={!disabled && !loading ? { scale: 0.96 } : undefined}
      transition={SPRING_BOUNCY}
      layout
      className={`relative overflow-hidden min-h-[44px] flex items-center justify-center gap-2 ${className}`}
    >
      {confirmed && (
        <span
          aria-hidden="true"
          className="nafas-pulse-ring pointer-events-none absolute inset-0 rounded-inherit border-2 border-emerald-300"
        />
      )}

      <AnimatePresence mode="wait" initial={false}>
        {stateKey === 'loading' ? (
          <motion.span
            key="loading"
            initial={{ opacity: 0, scale: 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.92 }}
            transition={SPRING_SNAPPY}
            className="inline-flex items-center gap-2"
          >
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>{loadingLabel}</span>
          </motion.span>
        ) : stateKey === 'confirmed' ? (
          <motion.span
            key="confirmed"
            initial={{ opacity: 0, scale: 0.88 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.88 }}
            transition={SPRING_BOUNCY}
            className="inline-flex items-center gap-1.5"
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={3}>
              <motion.path
                d="M5 13l4 4L19 7"
                pathLength={1}
                strokeDasharray="1"
                strokeLinecap="round"
                strokeLinejoin="round"
                initial={{ strokeDashoffset: 1 }}
                animate={{ strokeDashoffset: 0 }}
                transition={{ duration: 0.32, ease: 'easeOut' }}
              />
            </svg>
            <span>{confirmedLabel}</span>
          </motion.span>
        ) : (
          <motion.span
            key="idle"
            initial={{ opacity: 0, y: 2 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -2 }}
            transition={{ duration: 0.14 }}
            className="inline-flex items-center justify-center gap-1.5"
          >
            {label}
          </motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  );
};

/* ============================================================================
   9. Reveal with Masks (clip-path wipe)
   ============================================================================ */
export const MaskReveal: React.FC<{
  children: React.ReactNode;
  className?: string;
  delay?: number;
}> = ({ children, className = '', delay = 0 }) => {
  const prefersReduced = useReducedMotion();
  if (prefersReduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial={{ clipPath: 'inset(0 0 18% 0 round 24px)', opacity: 0.4, y: 8 }}
      animate={{ clipPath: 'inset(0 0 0% 0 round 24px)', opacity: 1, y: 0 }}
      transition={{ ...SPRING_GENTLE, delay }}
      className={className}
    >
      {children}
    </motion.div>
  );
};

/* ============================================================================
   10. Tight Staggering Grid/List
   ============================================================================ */
export const StaggerItem: React.FC<{
  index: number;
  children: React.ReactNode;
  className?: string;
}> = ({ index, children, className = '' }) => {
  const prefersReduced = useReducedMotion();
  if (prefersReduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 10, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ ...SPRING_GENTLE, delay: getCappedStaggerDelay(index) }}
      className={className}
    >
      {children}
    </motion.div>
  );
};

/* ============================================================================
   17. Labor Illusion Multi-Step Progress Tracker
   ============================================================================ */
export const LaborProgressTracker: React.FC<{
  steps: string[];
  active: boolean;
  stepIntervalMs?: number;
  title?: string;
  className?: string;
}> = ({ steps, active, stepIntervalMs = 1150, title = 'معالجة ذكية دقيقة...', className = '' }) => {
  const [currentStepIdx, setCurrentStepIdx] = useState(0);

  useEffect(() => {
    if (!active || steps.length === 0) {
      setCurrentStepIdx(0);
      return;
    }
    setCurrentStepIdx(0);
    const interval = setInterval(() => {
      setCurrentStepIdx((prev) => (prev < steps.length - 1 ? prev + 1 : prev));
    }, stepIntervalMs);
    return () => clearInterval(interval);
  }, [active, steps.length, stepIntervalMs]);

  if (!active || steps.length === 0) return null;

  const pct = Math.round(((currentStepIdx + 1) / steps.length) * 100);

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={SPRING_GENTLE}
      className={`rounded-2xl bg-[#F7F1E7] border border-[#62467D]/25 p-4 space-y-3 text-right ${className}`}
      aria-live="polite"
    >
      <div className="flex items-center justify-between gap-2 text-xs font-black text-[#222238]">
        <span className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[#62467D] animate-pulse" />
          <span>{title}</span>
        </span>
        <span className="font-mono text-[#62467D]">{pct}%</span>
      </div>

      <div className="w-full h-2 rounded-full bg-white border border-[#6B463B]/15 overflow-hidden">
        <motion.div
          className="h-full bg-gradient-to-l from-[#62467D] to-[#2E6F40] rounded-full"
          initial={{ width: '12%' }}
          animate={{ width: `${pct}%` }}
          transition={SPRING_GENTLE}
        />
      </div>

      <ul className="space-y-1.5 text-[11px]">
        {steps.map((stepText, idx) => {
          const isDone = idx < currentStepIdx;
          const isCurrent = idx === currentStepIdx;
          return (
            <li
              key={stepText}
              className={`flex items-center gap-2 transition-colors ${
                isDone
                  ? 'text-[#2E6F40] font-bold'
                  : isCurrent
                  ? 'text-[#222238] font-black'
                  : 'text-[#6B463B]/50'
              }`}
            >
              <span
                className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 text-[9px] font-bold ${
                  isDone
                    ? 'bg-[#2E6F40] text-white'
                    : isCurrent
                    ? 'bg-[#62467D] text-white animate-pulse'
                    : 'bg-white border border-[#6B463B]/20 text-[#6B463B]/60'
                }`}
              >
                {isDone ? <Check className="w-2.5 h-2.5" /> : idx + 1}
              </span>
              <span>{stepText}</span>
            </li>
          );
        })}
      </ul>
    </motion.div>
  );
};

/* ============================================================================
   18. Layout-Matched Skeleton Screens
   ============================================================================ */
export const NafasSkeleton: React.FC<{
  variant?: 'card' | 'row' | 'metric' | 'profile';
  count?: number;
  className?: string;
}> = ({ variant = 'card', count = 1, className = '' }) => {
  const items = Array.from({ length: count });

  if (variant === 'metric') {
    return (
      <>
        {items.map((_, idx) => (
          <div
            key={idx}
            className={`rounded-3xl border border-[#6B463B]/15 bg-white p-6 space-y-3 ${className}`}
          >
            <div className="flex items-center justify-between">
              <div className="h-3 w-24 rounded-full nafas-shimmer" />
              <div className="w-6 h-6 rounded-lg nafas-shimmer" />
            </div>
            <div className="h-8 w-20 rounded-xl nafas-shimmer" />
            <div className="h-2.5 w-32 rounded-full nafas-shimmer" />
          </div>
        ))}
      </>
    );
  }

  if (variant === 'row') {
    return (
      <div className={`space-y-3 ${className}`}>
        {items.map((_, idx) => (
          <div
            key={idx}
            className="rounded-2xl border border-[#6B463B]/15 bg-white p-4 flex items-center justify-between gap-4"
          >
            <div className="flex-1 space-y-2">
              <div className="flex items-center gap-2">
                <div className="h-4 w-24 rounded-md nafas-shimmer" />
                <div className="h-4 w-16 rounded-md nafas-shimmer" />
              </div>
              <div className="h-4 w-3/4 rounded-lg nafas-shimmer" />
              <div className="h-3 w-1/2 rounded-full nafas-shimmer" />
            </div>
            <div className="h-10 w-24 rounded-xl nafas-shimmer shrink-0" />
          </div>
        ))}
      </div>
    );
  }

  if (variant === 'profile') {
    return (
      <div className={`rounded-3xl border border-[#6B463B]/15 bg-white p-6 flex items-center gap-4 ${className}`}>
        <div className="w-20 h-20 rounded-2xl nafas-shimmer shrink-0" />
        <div className="flex-1 space-y-2.5">
          <div className="h-5 w-40 rounded-lg nafas-shimmer" />
          <div className="h-3 w-28 rounded-full nafas-shimmer" />
          <div className="h-3 w-48 rounded-full nafas-shimmer" />
        </div>
      </div>
    );
  }

  return (
    <>
      {items.map((_, idx) => (
        <div
          key={idx}
          className={`bg-white rounded-2xl border border-[#6B463B]/15 p-3 space-y-3 ${className}`}
        >
          <div className="aspect-[4/5] rounded-xl nafas-shimmer" />
          <div className="h-4 w-3/4 rounded-lg nafas-shimmer" />
          <div className="h-3 w-1/2 rounded-full nafas-shimmer" />
          <div className="h-10 w-full rounded-xl nafas-shimmer" />
        </div>
      ))}
    </>
  );
};

/* ============================================================================
   10 (Nav) + 7 (Rubber Band & Fling) + 14 (Stage Focus): SwipeBackSheet
   ============================================================================ */
interface SwipeBackSheetProps {
  isOpen: boolean;
  onClose: () => void;
  children: React.ReactNode;
  className?: string;
  backdropClassName?: string;
  ariaLabelledBy?: string;
  dir?: 'rtl' | 'ltr';
}

export const SwipeBackSheet: React.FC<SwipeBackSheetProps> = ({
  isOpen,
  onClose,
  children,
  className = '',
  backdropClassName = '',
  ariaLabelledBy,
  dir = 'rtl',
}) => {
  const prefersReduced = useReducedMotion();
  const isRtl = dir === 'rtl';

  const handleDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (isDismissSwipe(info.offset.x, info.velocity.x, isRtl)) {
      onClose();
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className={`fixed inset-0 z-[60] bg-[#222238]/70 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 overflow-y-auto ${backdropClassName}`}
          role="dialog"
          aria-modal="true"
          aria-labelledby={ariaLabelledBy}
          onClick={onClose}
        >
          <motion.div
            drag={prefersReduced ? false : 'x'}
            dragConstraints={isRtl ? { left: -240, right: 24 } : { left: -24, right: 240 }}
            dragElastic={0.35}
            onDragEnd={handleDragEnd}
            initial={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0, x: 0 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 12 }}
            transition={SPRING_SHEET}
            onClick={(e) => e.stopPropagation()}
            className={className}
          >
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

/* ============================================================================
   23. Peak-End Rule: Celebration Burst + Shareable Achievement Card
   ============================================================================ */
export const CelebrationBurst: React.FC<{
  triggerKey: string | number | null;
}> = ({ triggerKey }) => {
  const prefersReduced = useReducedMotion();
  const lastFiredRef = useRef<string | number | null>(null);

  useEffect(() => {
    if (!triggerKey || prefersReduced || lastFiredRef.current === triggerKey) return;
    lastFiredRef.current = triggerKey;

    try {
      void confetti({
        particleCount: 55,
        spread: 68,
        origin: { y: 0.62 },
        colors: ['#2E6F40', '#62467D', '#C66F50', '#F7F1E7', '#B797D0'],
      });
    } catch {
      // ignore headless canvas restrictions
    }
  }, [triggerKey, prefersReduced]);

  return null;
};

export const AchievementShareCard: React.FC<{
  title: string;
  subtitle: string;
  codeLabel?: string;
  shareText: string;
  badgeText?: string;
}> = ({ title, subtitle, codeLabel, shareText, badgeText = 'إنجاز بيئي موثّق' }) => {
  const [copied, setCopied] = useState(false);

  const handleCopyShare = async () => {
    try {
      if (typeof navigator !== 'undefined' && navigator.share) {
        await navigator.share({ title, text: shareText });
        return;
      }
    } catch {
      // fall through to clipboard
    }

    try {
      await navigator.clipboard?.writeText(shareText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={SPRING_GENTLE}
      className="rounded-2xl bg-gradient-to-br from-[#F7F1E7] to-white border border-[#62467D]/25 p-4 space-y-2.5 text-right shadow-sm"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#2E6F40]/12 text-[#2E6F40] border border-[#2E6F40]/25 text-[10px] font-black">
          <Sparkles className="w-3 h-3" />
          <span>{badgeText}</span>
        </span>
        {codeLabel && (
          <span className="font-mono text-[11px] font-black text-[#62467D] bg-[#62467D]/10 px-2 py-0.5 rounded-lg">
            {codeLabel}
          </span>
        )}
      </div>

      <div>
        <h4 className="text-sm font-black text-[#222238]">{title}</h4>
        <p className="text-xs text-[#6B463B] leading-relaxed mt-0.5">{subtitle}</p>
      </div>

      <PulseConfirmButton
        onClick={handleCopyShare}
        confirmed={copied}
        confirmedLabel="تم نسخ بطاقة الإنجاز ✓"
        label={
          <>
            <Share2 className="w-3.5 h-3.5" />
            <span>مشاركة أو نسخ الإنجاز</span>
            <Copy className="w-3 h-3 opacity-70" />
          </>
        }
        className="w-full py-2 px-3 rounded-xl bg-[#62467D] hover:bg-[#52386A] text-white text-xs font-black"
      />
    </motion.div>
  );
};
