/**
 * NAFAS | نَفَس — Motion Physics Tokens, Stagger Caps & RTL Gesture Helpers
 * Part of `ux-motion-navigation-pro` 35-pattern specification.
 */

export const SPRING_SNAPPY = {
  type: 'spring' as const,
  stiffness: 460,
  damping: 32,
  mass: 0.8,
};

export const SPRING_GENTLE = {
  type: 'spring' as const,
  stiffness: 320,
  damping: 28,
  mass: 0.9,
};

export const SPRING_BOUNCY = {
  type: 'spring' as const,
  stiffness: 520,
  damping: 24,
  mass: 0.7,
};

export const SPRING_DRAWER = {
  type: 'spring' as const,
  stiffness: 380,
  damping: 34,
  mass: 0.9,
};

export const SPRING_SHEET = {
  type: 'spring' as const,
  stiffness: 360,
  damping: 32,
  mass: 0.85,
};

export const STAGGER_DELAY_S = 0.04;
export const MAX_STAGGER_S = 0.28;

export function getCappedStaggerDelay(index: number): number {
  const safeIdx = Math.max(0, Math.floor(index));
  return Math.min(MAX_STAGGER_S, safeIdx * STAGGER_DELAY_S);
}

/**
 * High-frequency UI transition budget (Frequency of Use <= 80ms)
 */
export const FREQUENCY_FAST_TRANSITION = {
  duration: 0.075,
  ease: 'easeOut' as const,
};

/**
 * Views where horizontal viewport swipe-between-tabs MUST stay disabled
 * so interactive maps and 3D WebGL panning never conflict.
 */
export const SWIPE_EXCLUDED_VIEWS = new Set(['map', 'map-3d', 'orchid-3d']);

/**
 * Mobile horizontal swipe order between primary tabs.
 */
export const PRIMARY_MOBILE_SWIPE_VIEWS = [
  'home',
  'map',
  'clinic',
  'store',
  'workshops',
] as const;

/**
 * Compute horizontal tab step delta (-1, 0, +1) from drag offset & velocity.
 * In Arabic RTL, tabs flow Right -> Left visually:
 *   swiping LEFT (dx < 0) moves FORWARD (+1) toward left-hand tabs;
 *   swiping RIGHT (dx > 0) moves BACK (-1) toward Home on the right.
 * In LTR, tabs flow Left -> Right:
 *   swiping LEFT (dx < 0) moves FORWARD (+1); swiping RIGHT (dx > 0) moves BACK (-1).
 * Note: for native "Natural/Page Pull" feel in RTL vs LTR:
 *   Wait - let's keep `isRtl` explicit: in RTL, dragging rightward pushes page right to reveal previous tab (-1),
 *   wait: or if user pulls left (`dx < 0`), next page enters from left (`+1`) OR in RTL right-edge origin:
 *   Let's make both RTL and LTR deterministic and clear:
 *   - `isRtl = true`: `dx >= threshold` -> `-1` (towards Home/previous if already past index 0, Wait: right-to-left means Home=0 is rightmost; next tab is to the LEFT!). So dragging RIGHT (`dx > 0`) pulls Home back into view (`-1`), while dragging LEFT (`dx < 0`) advances to the next tab (`+1`)!
 *   - Wait what about "Swipe Back Anywhere" (#10)?
 *     Notice user prompt explicitly specified:
 *     "Swipe Back Anywhere: Allow dragging horizontally from anywhere on detail views/modals/sheets (rightward in LTR, leftward in RTL, respecting scrollable sub-containers) with velocity-aware spring dismissal."
 */
export function getSwipeTabDelta(
  dx: number,
  vx: number,
  isRtl: boolean,
  distanceThreshold = 68,
  velocityThreshold = 260
): -1 | 0 | 1 {
  const triggered = Math.abs(dx) >= distanceThreshold || Math.abs(vx) >= velocityThreshold;
  if (!triggered) return 0;
  const effectiveSign = Math.abs(dx) >= 16 ? Math.sign(dx) : Math.sign(vx);
  if (effectiveSign === 0) return 0;

  if (isRtl) {
    // In RTL, Home (index 0) sits on the right edge; pulling rightward returns toward Home (-1) or leftward advances (+1)
    return effectiveSign > 0 ? -1 : 1;
  }
  return effectiveSign < 0 ? 1 : -1;
}

/**
 * Swipe Back Anywhere (#10):
 * Rightward in LTR (dx > +84 or vx > +360), Leftward in RTL (dx < -84 or vx < -360).
 */
export function isDismissSwipe(
  dx: number,
  vx: number,
  isRtl: boolean,
  distanceThreshold = 84,
  velocityThreshold = 360
): boolean {
  if (isRtl) {
    return dx <= -distanceThreshold || (vx <= -velocityThreshold && dx < -24);
  }
  return dx >= distanceThreshold || (vx >= velocityThreshold && dx > 24);
}
