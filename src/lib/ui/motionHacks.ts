'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Hack 3: Shake on Error
 * Triggers a deterministic 440ms horizontal shake keyframe whenever an error occurs,
 * including repeated identical validation errors when `triggerShake()` is invoked.
 */
export function useErrorShake(errorMessage: string | null | undefined) {
  const [shakeCount, setShakeCount] = useState(0);
  const [isShaking, setIsShaking] = useState(false);

  const triggerShake = useCallback(() => {
    setIsShaking(false);
    setShakeCount((c) => c + 1);
    if (typeof requestAnimationFrame !== 'undefined') {
      requestAnimationFrame(() => setIsShaking(true));
    } else {
      setIsShaking(true);
    }
  }, []);

  useEffect(() => {
    if (errorMessage) {
      triggerShake();
    } else {
      setIsShaking(false);
    }
  }, [errorMessage, triggerShake]);

  useEffect(() => {
    if (!isShaking) return;
    const timer = setTimeout(() => setIsShaking(false), 460);
    return () => clearTimeout(timer);
  }, [isShaking, shakeCount]);

  return {
    isShaking,
    shakeKey: shakeCount,
    triggerShake,
    shakeClassName: isShaking ? 'nafas-shake-error' : '',
  };
}

/**
 * Hack 4: Directional RTL Slides
 * Returns the directional slide CSS class according to forward/backward step progression.
 */
export function useDirectionalSlide(activeIndex: number): string {
  const prevIndexRef = useRef<number>(activeIndex);
  const [directionClass, setDirectionClass] = useState<'nafas-slide-rtl-next' | 'nafas-slide-rtl-prev'>(
    'nafas-slide-rtl-next'
  );

  useEffect(() => {
    if (activeIndex < prevIndexRef.current) {
      setDirectionClass('nafas-slide-rtl-prev');
    } else if (activeIndex > prevIndexRef.current) {
      setDirectionClass('nafas-slide-rtl-next');
    }
    prevIndexRef.current = activeIndex;
  }, [activeIndex]);

  return directionClass;
}

/**
 * Hack 7: Instant Theme / Top-Level View Switch Suppression
 * Suppresses unintended CSS color/layout transition flashes across a rapid view swap.
 */
export function withInstantViewSwitch(applySwitch: () => void): void {
  if (typeof document === 'undefined' || !document.documentElement) {
    applySwitch();
    return;
  }

  const root = document.documentElement;
  root.classList.add('nafas-instant-switch');
  applySwitch();

  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        root.classList.remove('nafas-instant-switch');
      });
    });
  } else {
    setTimeout(() => {
      root.classList.remove('nafas-instant-switch');
    }, 32);
  }
}

/**
 * Hack 8: Tooltip / Hover Skip-Delay
 * Initial hover waits 450ms; moving swiftly to an adjacent action within 900ms shows at 0ms.
 */
let lastTooltipClosedAt = 0;

export function useTooltipSkipDelay(warmWindowMs = 900) {
  const [isOpen, setIsOpen] = useState(false);
  const [isWarm, setIsWarm] = useState(false);
  const openTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const onEnter = useCallback(() => {
    if (openTimerRef.current) {
      clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    const recentlyActive = Date.now() - lastTooltipClosedAt <= warmWindowMs;
    setIsWarm(recentlyActive);
    if (recentlyActive) {
      setIsOpen(true);
    } else {
      openTimerRef.current = setTimeout(() => {
        setIsOpen(true);
      }, 450);
    }
  }, [warmWindowMs]);

  const onLeave = useCallback(() => {
    if (openTimerRef.current) {
      clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    setIsOpen(false);
    lastTooltipClosedAt = Date.now();
  }, []);

  useEffect(() => {
    return () => {
      if (openTimerRef.current) {
        clearTimeout(openTimerRef.current);
      }
    };
  }, []);

  return {
    isOpen,
    isWarm,
    triggerProps: {
      onMouseEnter: onEnter,
      onMouseLeave: onLeave,
      onFocus: onEnter,
      onBlur: onLeave,
    },
  };
}

/**
 * Hack 10: Rubber-Banding at Carousel Edges
 * Applies gentle damped elastic resistance when scrolling past the horizontal strip ends.
 */
export function useRubberBandScroll<T extends HTMLElement>() {
  const containerRef = useRef<T | null>(null);
  const [stretchPx, setStretchPx] = useState(0);
  const resetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const touchStartXRef = useRef<number | null>(null);

  const scheduleSnapBack = useCallback(() => {
    if (resetTimerRef.current) {
      clearTimeout(resetTimerRef.current);
    }
    resetTimerRef.current = setTimeout(() => {
      setStretchPx(0);
    }, 140);
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const applyEdgeStretch = (deltaX: number) => {
      const atStart = el.scrollLeft <= 1;
      const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
      const atEnd = el.scrollLeft >= maxScroll - 1;
      if (maxScroll <= 0 || (!atStart && !atEnd)) return;

      const damp = Math.max(-24, Math.min(24, -deltaX * 0.22));
      if (damp !== 0) {
        setStretchPx(damp);
        scheduleSnapBack();
      }
    };

    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
        applyEdgeStretch(e.deltaX);
      }
    };

    const onTouchStart = (e: TouchEvent) => {
      touchStartXRef.current = e.touches[0]?.clientX ?? null;
    };

    const onTouchMove = (e: TouchEvent) => {
      if (touchStartXRef.current === null) return;
      const currentX = e.touches[0]?.clientX ?? touchStartXRef.current;
      const diff = touchStartXRef.current - currentX;
      applyEdgeStretch(diff * 0.45);
    };

    const onTouchEnd = () => {
      touchStartXRef.current = null;
      setStretchPx(0);
    };

    el.addEventListener('wheel', onWheel, { passive: true });
    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchmove', onTouchMove, { passive: true });
    el.addEventListener('touchend', onTouchEnd, { passive: true });

    return () => {
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      if (resetTimerRef.current) {
        clearTimeout(resetTimerRef.current);
      }
    };
  }, [scheduleSnapBack]);

  return {
    containerRef,
    stripStyle: {
      transform: `translate3d(${stretchPx}px, 0, 0)`,
      transition: stretchPx === 0 ? 'transform 320ms cubic-bezier(0.22, 1.35, 0.36, 1)' : 'none',
    },
  };
}
