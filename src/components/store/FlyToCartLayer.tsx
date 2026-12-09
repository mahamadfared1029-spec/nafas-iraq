'use client';

import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ShoppingBag } from 'lucide-react';

interface FlyParticle {
  id: number;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  label?: string;
}

const FLY_EVENT_NAME = 'nafas:fly-to-cart';
let particleCounter = 0;

export function emitFlyToCart(sourceRect: DOMRect | null | undefined, label?: string) {
  if (typeof window === 'undefined' || !sourceRect) return;
  window.dispatchEvent(
    new CustomEvent(FLY_EVENT_NAME, {
      detail: {
        startX: sourceRect.left + sourceRect.width / 2,
        startY: sourceRect.top + sourceRect.height / 2,
        label,
      },
    })
  );
}

export const FlyToCartLayer: React.FC = () => {
  const [particles, setParticles] = useState<FlyParticle[]>([]);

  useEffect(() => {
    const handler = (ev: Event) => {
      const detail = (ev as CustomEvent<{ startX: number; startY: number; label?: string }>).detail;
      if (!detail) return;

      const cartTargets = Array.from(
        document.querySelectorAll<HTMLElement>('[data-cart-target="true"]')
      ).filter((el) => {
        const rect = el.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0;
      });

      const targetEl = cartTargets[0];
      if (!targetEl) return;

      const targetRect = targetEl.getBoundingClientRect();
      const id = ++particleCounter;

      const particle: FlyParticle = {
        id,
        startX: detail.startX,
        startY: detail.startY,
        endX: targetRect.left + targetRect.width / 2,
        endY: targetRect.top + targetRect.height / 2,
        label: detail.label,
      };

      setParticles((prev) => [...prev.slice(-4), particle]);

      // Pulse target cart badge when particle lands (~460ms)
      setTimeout(() => {
        targetEl.animate?.(
          [
            { transform: 'scale(1)' },
            { transform: 'scale(1.22)' },
            { transform: 'scale(0.95)' },
            { transform: 'scale(1)' },
          ],
          { duration: 320, easing: 'cubic-bezier(0.22, 1.35, 0.36, 1)' }
        );
      }, 420);

      setTimeout(() => {
        setParticles((prev) => prev.filter((p) => p.id !== id));
      }, 650);
    };

    window.addEventListener(FLY_EVENT_NAME, handler);
    return () => window.removeEventListener(FLY_EVENT_NAME, handler);
  }, []);

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none z-[95] overflow-hidden"
    >
      <AnimatePresence>
        {particles.map((p) => {
          const midX = (p.startX + p.endX) / 2;
          const midY = Math.min(p.startY, p.endY) - 68;
          return (
            <motion.div
              key={p.id}
              initial={{
                x: p.startX - 18,
                y: p.startY - 18,
                scale: 0.9,
                opacity: 1,
              }}
              animate={{
                x: [p.startX - 18, midX - 18, p.endX - 18],
                y: [p.startY - 18, midY - 18, p.endY - 18],
                scale: [0.95, 1.15, 0.45],
                opacity: [1, 1, 0.15],
              }}
              exit={{ opacity: 0, scale: 0.2 }}
              transition={{
                duration: 0.5,
                times: [0, 0.48, 1],
                ease: [0.22, 1, 0.36, 1],
              }}
              className="fixed top-0 left-0 w-9 h-9 rounded-full bg-gradient-to-br from-[#2E6F40] to-[#62467D] text-white shadow-xl border-2 border-[#F7F1E7] flex items-center justify-center"
            >
              <ShoppingBag className="w-4 h-4" />
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
};
