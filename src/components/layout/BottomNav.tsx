'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useScroll } from 'framer-motion';
import {
  AlertCircle,
  GraduationCap,
  HeartHandshake,
  Menu,
  Plus,
  Search,
  Sparkles,
  Sprout,
  X,
} from 'lucide-react';
import {
  AnimatedHomeLeafIcon,
  AnimatedMapPinIcon,
  AnimatedPharmacyDropletIcon,
  AnimatedStoreBagIcon,
} from '@/components/navigation/AnimatedTabIcons';
import { BlurCrossfadeIcon, RollingNumber } from '@/components/motion/MotionPrimitives';
import {
  FREQUENCY_FAST_TRANSITION,
  SPRING_BOUNCY,
  SPRING_GENTLE,
  SPRING_SNAPPY,
} from '@/lib/ui/motionTokens';
import { STARTER_STORE_PRODUCTS, usePlantStoreCart } from '@/lib/store/plantStoreService';
import { botanicalData } from '@/lib/plantSearch';
import { sanitizeTextInput } from '@/lib/security/inputSanitizer';

interface BottomNavProps {
  currentView: string;
  onNavigate: (viewId: string, query?: string) => void;
  onOpenReportModal: () => void;
  onOpenPassportModal: () => void;
  onOpenPlantTree?: () => void;
  onOpenDrawer?: () => void;
}

type PrimaryTabId = 'home' | 'map' | 'clinic' | 'store';

interface TabShortcut {
  label: string;
  action: () => void;
}

export const BottomNav: React.FC<BottomNavProps> = ({
  currentView,
  onNavigate,
  onOpenReportModal,
  onOpenPassportModal,
  onOpenPlantTree,
  onOpenDrawer,
}) => {
  const { summary: cartSummary } = usePlantStoreCart();
  const { scrollY } = useScroll();

  // Pattern #2: Shrinks on Scroll
  const [condensed, setCondensed] = useState(false);
  const lastScrollRef = useRef(0);

  // Pattern #3: Grows into a Menu
  const [quickMenuOpen, setQuickMenuOpen] = useState(false);

  // Pattern #6: Search at the Bottom
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Pattern #8: Hold for Shortcuts
  const [shortcutTab, setShortcutTab] = useState<PrimaryTabId | null>(null);
  const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pointerOriginRef = useRef<{ x: number; y: number } | null>(null);
  const holdTriggeredRef = useRef(false);

  useEffect(() => {
    const unsub = scrollY.on('change', (latest) => {
      const prev = lastScrollRef.current;
      if (latest > 96 && latest - prev > 8) {
        setCondensed(true);
      } else if (prev - latest > 12 || latest <= 48) {
        setCondensed(false);
      }
      lastScrollRef.current = latest;
    });
    return () => unsub();
  }, [scrollY]);

  useEffect(() => {
    if (searchOpen) {
      const timer = setTimeout(() => searchInputRef.current?.focus(), 80);
      return () => clearTimeout(timer);
    }
  }, [searchOpen]);

  const tabShortcuts: Record<PrimaryTabId, TabShortcut[]> = {
    home: [
      { label: 'الأثر والشفافية البيئية', action: () => onNavigate('impact') },
      { label: 'جواز المتطوع وشهاداتي', action: onOpenPassportModal },
    ],
    map: [
      { label: 'مجسم تضاريس العراق 3D', action: () => onNavigate('map-3d') },
      { label: 'ازرع شجرتك في الخريطة', action: () => (onOpenPlantTree ? onOpenPlantTree() : onNavigate('map-3d')) },
    ],
    clinic: [
      { label: 'فحص سريع بالكاميرا AI', action: () => onNavigate('clinic') },
      { label: 'الأوركيد التفاعلية 3D', action: () => onNavigate('orchid-3d') },
    ],
    store: [
      { label: 'تربة البتموز والعلاجات', action: () => onNavigate('store') },
      { label: 'الورشات والشهادات QR', action: () => onNavigate('workshops') },
    ],
  };

  // Pattern #15 (Frequency of Use <= 80ms) instantaneous bottom search results
  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const baseSections = [
      { id: 'workshops', title: 'الورشات والشهادات الأكاديمية (QR)', tag: 'قسم', target: 'workshops' },
      { id: 'clinic', title: 'الصيدلية النباتية وفحص الصور', tag: 'قسم', target: 'clinic' },
      { id: 'store', title: 'متجر النباتات والأسمدة', tag: 'قسم', target: 'store' },
      { id: 'map-3d', title: 'مجسم تضاريس العراق 3D وغرس الأشجار', tag: 'خريطة', target: 'map-3d' },
      { id: 'campaigns', title: 'الحملات التطوعية الميدانية', tag: 'قسم', target: 'campaigns' },
      { id: 'impact', title: 'لوحة الأثر والشفافية الوطنية', tag: 'قسم', target: 'impact' },
    ];

    if (!q) {
      return baseSections.slice(0, 4);
    }

    const sectionMatches = baseSections.filter(
      (s) => s.title.toLowerCase().includes(q) || s.tag.toLowerCase().includes(q)
    );
    const productMatches = STARTER_STORE_PRODUCTS.filter(
      (p) =>
        p.nameAr.toLowerCase().includes(q) ||
        p.treatmentTags.some((t) => t.toLowerCase().includes(q))
    )
      .slice(0, 3)
      .map((p) => ({
        id: p.id,
        title: p.nameAr,
        tag: 'منتج متجر',
        target: 'store',
      }));
    const plantMatches = botanicalData.plants
      .filter((pl) => {
        const names = pl.locale?.common_names?.map((c) => c.name.toLowerCase()) || [];
        return (
          names.some((n) => n.includes(q)) ||
          (pl.taxon?.scientific_name || '').toLowerCase().includes(q)
        );
      })
      .slice(0, 3)
      .map((pl) => ({
        id: pl.id,
        title: pl.locale?.common_names?.[0]?.name || pl.taxon?.scientific_name || 'نبتة موثقة',
        tag: 'دليل نباتي',
        target: 'clinic',
      }));

    return [...sectionMatches, ...productMatches, ...plantMatches].slice(0, 6);
  }, [searchQuery]);

  const cancelHoldTimer = () => {
    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    pointerOriginRef.current = null;
  };

  const handleTabPointerDown = (tabId: PrimaryTabId, e: React.PointerEvent) => {
    cancelHoldTimer();
    holdTriggeredRef.current = false;
    pointerOriginRef.current = { x: e.clientX, y: e.clientY };
    holdTimerRef.current = setTimeout(() => {
      holdTriggeredRef.current = true;
      setQuickMenuOpen(false);
      setSearchOpen(false);
      setShortcutTab(tabId);
    }, 400);
  };

  const handleTabPointerMove = (e: React.PointerEvent) => {
    if (!pointerOriginRef.current) return;
    const dx = Math.abs(e.clientX - pointerOriginRef.current.x);
    const dy = Math.abs(e.clientY - pointerOriginRef.current.y);
    if (dx > 10 || dy > 10) {
      cancelHoldTimer();
    }
  };

  const handleTabClick = (tabId: PrimaryTabId) => {
    cancelHoldTimer();
    if (holdTriggeredRef.current) {
      holdTriggeredRef.current = false;
      return;
    }
    setShortcutTab(null);
    setQuickMenuOpen(false);
    setSearchOpen(false);
    onNavigate(tabId);
  };

  const isTabActive = (tabId: PrimaryTabId) => {
    if (tabId === 'map') return currentView === 'map' || currentView === 'map-3d';
    if (tabId === 'clinic') return currentView === 'clinic' || currentView === 'orchid-3d';
    return currentView === tabId;
  };

  const primaryTabs: Array<{
    id: PrimaryTabId;
    label: string;
    renderIcon: (active: boolean) => React.ReactNode;
  }> = [
    {
      id: 'home',
      label: 'الرئيسية',
      renderIcon: (active) => <AnimatedHomeLeafIcon active={active} className="w-5 h-5" />,
    },
    {
      id: 'map',
      label: 'الخريطة',
      renderIcon: (active) => <AnimatedMapPinIcon active={active} className="w-5 h-5" />,
    },
    {
      id: 'clinic',
      label: 'الصيدلية',
      renderIcon: (active) => <AnimatedPharmacyDropletIcon active={active} className="w-5 h-5" />,
    },
    {
      id: 'store',
      label: 'المتجر',
      renderIcon: (active) => (
        <span className="relative inline-flex" data-cart-target="true">
          <AnimatedStoreBagIcon active={active} className="w-5 h-5" />
          {cartSummary.totalItemsCount > 0 && (
            <span className="absolute -top-1.5 -left-2 min-w-[16px] h-[16px] px-1 rounded-full bg-[#2E6F40] text-white text-[9px] font-mono font-black flex items-center justify-center">
              <RollingNumber value={cartSummary.totalItemsCount} />
            </span>
          )}
        </span>
      ),
    },
  ];

  const quickActions = [
    {
      id: 'plant-tree',
      label: 'زراعة وتوثيق شجرة',
      sub: 'غابة نَفَس 3D',
      icon: Sprout,
      color: 'bg-[#2E6F40] text-white',
      onSelect: () => (onOpenPlantTree ? onOpenPlantTree() : onNavigate('map-3d')),
    },
    {
      id: 'photo-ai',
      label: 'فحص نبتة بالصيدلية',
      sub: 'تشخيص ذكي بالصور',
      icon: HeartHandshake,
      color: 'bg-[#62467D] text-white',
      onSelect: () => onNavigate('clinic'),
    },
    {
      id: 'report-issue',
      label: 'إبلاغ عن ضرر بيئي',
      sub: 'توثيق ميداني موثوق',
      icon: AlertCircle,
      color: 'bg-[#C66F50] text-white',
      onSelect: onOpenReportModal,
    },
    {
      id: 'workshops',
      label: 'الورشات والشهادات',
      sub: 'شهادة QR فورية',
      icon: GraduationCap,
      color: 'bg-[#222238] text-white',
      onSelect: () => onNavigate('workshops'),
    },
  ];

  return (
    <>
      {/* Backdrop for Hold Shortcuts / Expanded Quick Menu / Bottom Search */}
      <AnimatePresence>
        {(quickMenuOpen || searchOpen || shortcutTab) && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => {
              setQuickMenuOpen(false);
              setSearchOpen(false);
              setShortcutTab(null);
            }}
            className="fixed inset-0 z-30 bg-[#222238]/30 backdrop-blur-[2px] sm:hidden"
          />
        )}
      </AnimatePresence>

      {/* Mobile Floating Pill Dock (Patterns 1, 2, 3, 5, 6, 8, 19, 20) */}
      <div
        className="fixed bottom-3 inset-x-3 z-40 sm:hidden pb-[env(safe-area-inset-bottom,0px)] pointer-events-none font-arabic"
        dir="rtl"
      >
        <div className="max-w-md mx-auto relative pointer-events-auto">
          {/* Pattern #8: Hold for Shortcuts Origin-Aware Popover */}
          <AnimatePresence>
            {shortcutTab && (
              <motion.div
                initial={{ opacity: 0, scale: 0.88, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.88, y: 12 }}
                transition={SPRING_SNAPPY}
                style={{ transformOrigin: 'bottom center' }}
                className="mb-3 rounded-2xl bg-[#222238]/95 backdrop-blur-xl text-[#F7F1E7] border border-[#B797D0]/30 p-3 shadow-2xl space-y-2"
              >
                <div className="flex items-center justify-between text-[11px] font-black text-[#B797D0] px-1">
                  <span className="flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>اختصارات سريعة</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setShortcutTab(null)}
                    aria-label="إغلاق الاختصارات"
                    className="p-1 text-white/70 hover:text-white"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="grid grid-cols-1 gap-1.5">
                  {tabShortcuts[shortcutTab].map((sc) => (
                    <button
                      key={sc.label}
                      type="button"
                      onClick={() => {
                        setShortcutTab(null);
                        sc.action();
                      }}
                      className="min-h-[44px] px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-right text-xs font-bold text-white transition-colors"
                    >
                      {sc.label}
                    </button>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Pattern #3: Center '+' Button Grows Into Quick Action Menu */}
          <AnimatePresence>
            {quickMenuOpen && (
              <motion.div
                layoutId="nafas-quick-menu"
                initial={{ opacity: 0, scale: 0.86, y: 18 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.86, y: 18 }}
                transition={SPRING_BOUNCY}
                style={{ transformOrigin: 'bottom center' }}
                className="mb-3 rounded-3xl bg-[#F7F1E7]/95 backdrop-blur-xl border border-[#6B463B]/20 shadow-2xl p-3.5 space-y-2.5"
              >
                <div className="flex items-center justify-between px-1">
                  <span className="text-xs font-black text-[#222238]">إجراء بيئي سريع</span>
                  <button
                    type="button"
                    onClick={() => setQuickMenuOpen(false)}
                    aria-label="إغلاق قائمة الإجراءات السريعة"
                    className="min-w-[44px] min-h-[44px] -m-2 rounded-full flex items-center justify-center text-[#6B463B]"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {quickActions.map((qa) => {
                    const Icon = qa.icon;
                    return (
                      <motion.button
                        key={qa.id}
                        type="button"
                        whileTap={{ scale: 0.96 }}
                        transition={SPRING_SNAPPY}
                        onClick={() => {
                          setQuickMenuOpen(false);
                          qa.onSelect();
                        }}
                        className="min-h-[56px] p-3 rounded-2xl bg-white border border-[#6B463B]/15 shadow-sm flex items-center gap-2.5 text-right"
                      >
                        <span className={`w-9 h-9 rounded-xl ${qa.color} flex items-center justify-center shrink-0`}>
                          <Icon className="w-4 h-4" />
                        </span>
                        <span className="min-w-0">
                          <span className="block text-[11px] font-black text-[#222238] leading-snug truncate">
                            {qa.label}
                          </span>
                          <span className="block text-[9px] text-[#6B463B] truncate">{qa.sub}</span>
                        </span>
                      </motion.button>
                    );
                  })}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Pattern #6: Search at the Bottom Expandable Panel */}
          <AnimatePresence>
            {searchOpen && (
              <motion.div
                layoutId="nafas-bottom-search"
                initial={{ opacity: 0, scale: 0.92, y: 14 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.92, y: 14 }}
                transition={SPRING_SNAPPY}
                style={{ transformOrigin: 'bottom left' }}
                className="mb-3 rounded-3xl bg-white/95 backdrop-blur-xl border border-[#62467D]/25 shadow-2xl p-3 space-y-2.5"
              >
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-[#62467D] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      ref={searchInputRef}
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(sanitizeTextInput(e.target.value, 60))}
                      placeholder="ابحث عن نبتة، بتموز، ورشة، خريطة..."
                      className="w-full min-h-[44px] pr-9 pl-3 py-2 rounded-2xl bg-[#F7F1E7] border border-[#6B463B]/20 text-xs font-bold text-[#222238] focus:outline-none focus:ring-2 focus:ring-[#62467D]"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchOpen(false);
                      setSearchQuery('');
                    }}
                    aria-label="إغلاق البحث السفلي"
                    className="min-w-[44px] min-h-[44px] rounded-2xl bg-[#F7F1E7] text-[#222238] flex items-center justify-center"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="space-y-1 max-h-52 overflow-y-auto">
                  {searchResults.length === 0 ? (
                    <div className="py-4 text-center text-xs text-[#6B463B]">
                      لا توجد نتائج مطابقة حالياً
                    </div>
                  ) : (
                    searchResults.map((res) => (
                      <motion.button
                        key={`${res.target}-${res.id}`}
                        type="button"
                        transition={FREQUENCY_FAST_TRANSITION}
                        onClick={() => {
                          setSearchOpen(false);
                          setSearchQuery('');
                          onNavigate(res.target);
                        }}
                        className="w-full min-h-[44px] px-3 py-2 rounded-xl hover:bg-[#F7F1E7] flex items-center justify-between text-right text-xs font-bold text-[#222238]"
                      >
                        <span className="truncate">{res.title}</span>
                        <span className="px-2 py-0.5 rounded-full bg-[#62467D]/10 text-[#62467D] text-[10px] shrink-0">
                          {res.tag}
                        </span>
                      </motion.button>
                    ))
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Pattern #1 & #2: Floating Glassmorphic Pill Tab Bar (Condenses on scroll) */}
          <motion.nav
            aria-label="شريط التنقل العائم"
            animate={{
              paddingTop: condensed ? 4 : 6,
              paddingBottom: condensed ? 4 : 6,
              scale: condensed ? 0.96 : 1,
            }}
            transition={SPRING_GENTLE}
            className="bg-[#F7F1E7]/90 backdrop-blur-xl border border-[#6B463B]/20 rounded-[28px] shadow-[0_10px_32px_rgba(34,34,56,0.16)] px-2 flex items-center justify-between gap-1"
          >
            {/* 2 Left-of-center tabs in RTL (`الرئيسية`, `الخريطة`) */}
            {primaryTabs.slice(0, 2).map((tab) => {
              const active = isTabActive(tab.id);
              return (
                <button
                  key={tab.id}
                  type="button"
                  onPointerDown={(e) => handleTabPointerDown(tab.id, e)}
                  onPointerMove={handleTabPointerMove}
                  onPointerUp={cancelHoldTimer}
                  onPointerCancel={cancelHoldTimer}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setShortcutTab(tab.id);
                  }}
                  onClick={() => handleTabClick(tab.id)}
                  className={`relative flex-1 min-h-[44px] min-w-[44px] rounded-2xl flex flex-col items-center justify-center py-1 transition-colors select-none ${
                    active ? 'text-[#222238] font-black' : 'text-[#6B463B]/80'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="mobile-tab-pill"
                      transition={SPRING_SNAPPY}
                      className="absolute inset-0.5 rounded-2xl bg-white shadow-sm border border-[#62467D]/20 -z-10"
                    />
                  )}
                  <span className={active ? 'text-[#62467D]' : 'text-[#6B463B]'}>
                    {tab.renderIcon(active)}
                  </span>
                  {!condensed && (
                    <span className="text-[10px] mt-0.5 leading-none">{tab.label}</span>
                  )}
                </button>
              );
            })}

            {/* Pattern #3 Center Quick-Action Morph Button */}
            <motion.button
              type="button"
              layoutId={quickMenuOpen ? undefined : 'nafas-quick-menu'}
              whileTap={{ scale: 0.92 }}
              transition={SPRING_BOUNCY}
              onClick={() => {
                setShortcutTab(null);
                setSearchOpen(false);
                setQuickMenuOpen((prev) => !prev);
              }}
              aria-label="قائمة الإجراءات السريعة"
              aria-expanded={quickMenuOpen}
              className="min-w-[46px] min-h-[46px] rounded-2xl bg-gradient-to-br from-[#62467D] to-[#C66F50] text-white shadow-md border border-white/60 flex items-center justify-center shrink-0"
            >
              <BlurCrossfadeIcon iconKey={quickMenuOpen ? 'close' : 'plus'}>
                {quickMenuOpen ? <X className="w-5 h-5" /> : <Plus className="w-5 h-5 stroke-[2.5]" />}
              </BlurCrossfadeIcon>
            </motion.button>

            {/* 2 Right-of-center tabs in RTL (`الصيدلية`, `المتجر`) */}
            {primaryTabs.slice(2, 4).map((tab) => {
              const active = isTabActive(tab.id);
              return (
                <button
                  key={tab.id}
                  type="button"
                  onPointerDown={(e) => handleTabPointerDown(tab.id, e)}
                  onPointerMove={handleTabPointerMove}
                  onPointerUp={cancelHoldTimer}
                  onPointerCancel={cancelHoldTimer}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setShortcutTab(tab.id);
                  }}
                  onClick={() => handleTabClick(tab.id)}
                  className={`relative flex-1 min-h-[44px] min-w-[44px] rounded-2xl flex flex-col items-center justify-center py-1 transition-colors select-none ${
                    active ? 'text-[#222238] font-black' : 'text-[#6B463B]/80'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="mobile-tab-pill"
                      transition={SPRING_SNAPPY}
                      className="absolute inset-0.5 rounded-2xl bg-white shadow-sm border border-[#62467D]/20 -z-10"
                    />
                  )}
                  <span className={active ? 'text-[#62467D]' : 'text-[#6B463B]'}>
                    {tab.renderIcon(active)}
                  </span>
                  {!condensed && (
                    <span className="text-[10px] mt-0.5 leading-none">{tab.label}</span>
                  )}
                </button>
              );
            })}

            {/* Pattern #6 Bottom Thumb Search + Pattern #7 Push-Over Drawer Menu Trigger */}
            <button
              type="button"
              onClick={() => {
                setShortcutTab(null);
                setQuickMenuOpen(false);
                setSearchOpen((prev) => !prev);
              }}
              aria-label="بحث سريع من الأسفل"
              className={`min-w-[44px] min-h-[44px] rounded-2xl flex items-center justify-center shrink-0 transition-colors ${
                searchOpen
                  ? 'bg-[#62467D] text-white'
                  : 'bg-white/80 text-[#62467D] border border-[#6B463B]/15'
              }`}
            >
              <Search className="w-4 h-4" />
            </button>

            {onOpenDrawer && (
              <button
                type="button"
                onClick={onOpenDrawer}
                aria-label="فتح القائمة الجانبية الشاملة"
                className="min-w-[44px] min-h-[44px] rounded-2xl bg-white/80 text-[#222238] border border-[#6B463B]/15 flex items-center justify-center shrink-0"
              >
                <Menu className="w-4 h-4" />
              </button>
            )}
          </motion.nav>
        </div>
      </div>
    </>
  );
};
