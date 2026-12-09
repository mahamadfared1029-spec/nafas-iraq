'use client';

import React, { useEffect, useState } from 'react';
import { motion, useScroll, useTransform, useReducedMotion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { SPRING_SNAPPY } from '@/lib/ui/motionTokens';

interface CollapsingSectionHeaderProps {
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  onBack: () => void;
}

/**
 * Pattern #9: Collapsing Title
 * Starts as a spacious editorial header block and smoothly interpolates into
 * a compact translucent pinned top bar as the user scrolls down.
 */
export const CollapsingSectionHeader: React.FC<CollapsingSectionHeaderProps> = ({
  title,
  subtitle,
  icon: Icon,
  onBack,
}) => {
  const prefersReduced = useReducedMotion();
  const { scrollY } = useScroll();
  const [collapsed, setCollapsed] = useState(false);

  const paddingBlock = useTransform(scrollY, [0, 90], [16, 8]);
  const titleScale = useTransform(scrollY, [0, 90], [1, 0.88]);
  const subtitleOpacity = useTransform(scrollY, [0, 56], [1, 0]);
  const subtitleHeight = useTransform(scrollY, [0, 56], [22, 0]);

  useEffect(() => {
    const unsub = scrollY.on('change', (latest) => {
      setCollapsed(latest > 48);
    });
    return () => unsub();
  }, [scrollY]);

  return (
    <motion.div
      style={prefersReduced ? undefined : { paddingTop: paddingBlock, paddingBottom: paddingBlock }}
      className={`sticky top-[68px] sm:top-[76px] z-30 border-b border-[#6B463B]/15 px-4 sm:px-6 transition-colors duration-200 ${
        collapsed
          ? 'bg-[#F7F1E7]/90 backdrop-blur-xl shadow-sm'
          : 'bg-[#F7F1E7]/75 backdrop-blur-md'
      }`}
    >
      <div className="max-w-5xl mx-auto flex items-center justify-between gap-3">
        <motion.button
          type="button"
          whileTap={{ scale: 0.96 }}
          transition={SPRING_SNAPPY}
          onClick={onBack}
          className="min-h-[44px] min-w-[44px] flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-white hover:bg-white/90 text-[#222238] font-bold text-xs sm:text-sm border border-[#6B463B]/20 shadow-sm group shrink-0"
          aria-label="العودة للشاشة الرئيسية"
        >
          <ArrowRight className="w-4 h-4 group-hover:-translate-x-0.5 transition-transform" />
          <span>العودة</span>
        </motion.button>

        <div className="flex items-center gap-2.5 text-right min-w-0 flex-1 justify-end">
          <div className="min-w-0 text-right">
            <motion.h2
              style={
                prefersReduced
                  ? undefined
                  : { scale: titleScale, transformOrigin: 'right center' }
              }
              className="text-sm sm:text-lg font-black text-[#222238] leading-tight truncate"
            >
              {title}
            </motion.h2>
            <motion.p
              style={
                prefersReduced
                  ? { display: collapsed ? 'none' : 'block' }
                  : { opacity: subtitleOpacity, maxHeight: subtitleHeight }
              }
              className="text-[11px] text-[#6B463B] truncate overflow-hidden hidden sm:block"
            >
              {subtitle}
            </motion.p>
          </div>

          <div className="w-10 h-10 rounded-xl bg-[#62467D]/12 border border-[#62467D]/25 flex items-center justify-center text-[#62467D] shrink-0">
            <Icon className="w-5 h-5" />
          </div>
        </div>
      </div>
    </motion.div>
  );
};
