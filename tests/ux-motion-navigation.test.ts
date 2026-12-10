import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import {
  SPRING_SNAPPY,
  SPRING_DRAWER,
  SPRING_SHEET,
  MAX_STAGGER_S,
  getCappedStaggerDelay,
  SWIPE_EXCLUDED_VIEWS,
  getSwipeTabDelta,
  isDismissSwipe,
} from '../src/lib/ui/motionTokens';

const ROOT_DIR = path.resolve(__dirname, '..');
const SKILL_PATH = 'C:/Users/D Kurdistan/.gemini/config/skills/ux-motion-navigation-pro/SKILL.md';

describe('NAFAS 35-Pattern UX, Motion Physics & Navigation Suite', () => {
  it('saves ux-motion-navigation-pro permanent Antigravity skill with frontmatter and all patterns', (ctx) => {
    if (!fs.existsSync(SKILL_PATH)) {
      ctx.skip();
      return;
    }
    expect(fs.existsSync(SKILL_PATH)).toBe(true);
    const content = fs.readFileSync(SKILL_PATH, 'utf8');
    expect(content).toMatch(/^---\r?\nname:\s*ux-motion-navigation-pro/m);
    expect(content).toContain('Floating Pill');
    expect(content).toContain('Push-Over Drawer');
    expect(content).toContain('Swipe Back Anywhere');
    expect(content).toContain('Rolling Numbers');
    expect(content).toContain('Peak-End Rule');
    expect(content).toContain('prefers-reduced-motion');
  });

  it('caps stagger delays cleanly so long lists never lag', () => {
    expect(getCappedStaggerDelay(0)).toBe(0);
    expect(getCappedStaggerDelay(2)).toBeCloseTo(0.08, 4);
    expect(getCappedStaggerDelay(50)).toBe(MAX_STAGGER_S);
    expect(getCappedStaggerDelay(-3)).toBe(0);
  });

  it('provides interruptible spring presets', () => {
    expect(SPRING_SNAPPY.type).toBe('spring');
    expect(SPRING_DRAWER.type).toBe('spring');
    expect(SPRING_SHEET.type).toBe('spring');
  });

  it('excludes interactive maps and 3D scenes from viewport horizontal tab swiping', () => {
    expect(SWIPE_EXCLUDED_VIEWS.has('map')).toBe(true);
    expect(SWIPE_EXCLUDED_VIEWS.has('map-3d')).toBe(true);
    expect(SWIPE_EXCLUDED_VIEWS.has('orchid-3d')).toBe(true);
  });

  it('computes RTL & LTR swipe tab deltas and dismiss thresholds accurately', () => {
    // Below distance & velocity threshold -> 0
    expect(getSwipeTabDelta(20, 50, true)).toBe(0);
    // Arabic RTL: dragging left advances forward (+1), dragging right returns (-1)
    expect(getSwipeTabDelta(-85, 0, true)).toBe(1);
    expect(getSwipeTabDelta(85, 0, true)).toBe(-1);
    // LTR: dragging left advances (+1), dragging right returns (-1)
    expect(getSwipeTabDelta(-85, 0, false)).toBe(1);
    expect(getSwipeTabDelta(85, 0, false)).toBe(-1);

    // Swipe Back Anywhere: leftward in RTL, rightward in LTR
    expect(isDismissSwipe(-95, 0, true)).toBe(true);
    expect(isDismissSwipe(95, 0, true)).toBe(false);
    expect(isDismissSwipe(-30, -420, true)).toBe(true);

    expect(isDismissSwipe(95, 0, false)).toBe(true);
    expect(isDismissSwipe(-95, 0, false)).toBe(false);
    expect(isDismissSwipe(30, 420, false)).toBe(true);
  });

  it('enforces reducedMotion="user" in NafasMotionProvider and CSS rules in globals.css', () => {
    const providerSrc = fs.readFileSync(
      path.join(ROOT_DIR, 'src/components/motion/NafasMotionProvider.tsx'),
      'utf8'
    );
    expect(providerSrc).toContain('MotionConfig');
    expect(providerSrc).toContain('reducedMotion="user"');
    expect(providerSrc).toContain('FlyToCartLayer');

    const cssSrc = fs.readFileSync(path.join(ROOT_DIR, 'src/app/globals.css'), 'utf8');
    expect(cssSrc).toContain('.nafas-snap-carousel');
    expect(cssSrc).toContain('.nafas-shimmer');
    expect(cssSrc).toContain('.nafas-shake-error');
    expect(cssSrc).toContain('.nafas-touch-target');
    expect(cssSrc).toContain('prefers-reduced-motion: reduce');
  });

  it('mounts NafasIntroOverlay and BottomNav outside the transformed motion stage and supports forced replay', () => {
    const pageSrc = fs.readFileSync(path.join(ROOT_DIR, 'src/app/page.tsx'), 'utf8');
    const introIdx = pageSrc.indexOf('<NafasIntroOverlay />');
    const motionOpenIdx = pageSrc.indexOf('<motion.div');
    const motionCloseIdx = pageSrc.indexOf('</motion.div>');
    const bottomNavIdx = pageSrc.indexOf('<BottomNav');

    expect(introIdx).toBeGreaterThan(-1);
    expect(motionOpenIdx).toBeGreaterThan(-1);
    expect(motionCloseIdx).toBeGreaterThan(motionOpenIdx);
    expect(introIdx).toBeLessThan(motionOpenIdx);
    expect(bottomNavIdx).toBeGreaterThan(motionCloseIdx);

    const introHtml = fs.readFileSync(path.join(ROOT_DIR, 'public/intro.html'), 'utf8');
    expect(introHtml).toContain("get('force') === '1'");
  });
});
