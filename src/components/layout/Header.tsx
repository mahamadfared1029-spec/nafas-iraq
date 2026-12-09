'use client';

import React, { useEffect, useState } from 'react';
import { motion, useScroll } from 'framer-motion';
import {
  AlertCircle,
  HelpCircle,
  LogIn,
  Menu,
  PlayCircle,
  Search,
  ShieldAlert,
  ShieldCheck,
  ShoppingCart,
  X,
} from 'lucide-react';
import { useNafas } from '@/lib/store';
import { usePlantStoreCart } from '@/lib/store/plantStoreService';
import { isSafeImageSrc } from '@/lib/security/inputSanitizer';
import { useTooltipSkipDelay } from '@/lib/ui/motionHacks';
import { SPRING_GENTLE, SPRING_SNAPPY } from '@/lib/ui/motionTokens';
import { Role, UserProfile } from '@/types';
import { nafasAuth } from '@/lib/auth/authService';
import { NafasLogo } from '../brand/NafasLogo';
import {
  AnimatedHomeLeafIcon,
  AnimatedMapPinIcon,
  AnimatedPharmacyDropletIcon,
  AnimatedStoreBagIcon,
} from '@/components/navigation/AnimatedTabIcons';
import { BlurCrossfadeIcon, RollingNumber } from '@/components/motion/MotionPrimitives';

interface HeaderProps {
  onOpenReportModal: () => void;
  onOpenPassportModal: () => void;
  onOpenProfileModal?: () => void;
  onOpenAuthModal?: (mode?: 'login' | 'register' | 'mfa-enroll') => void;
  onOpenCommandCenter?: () => void;
  onOpenSearchModal?: () => void;
  onOpenHelpModal?: () => void;
  onOpenDrawer?: () => void;
  isDrawerOpen?: boolean;
  activeTab: string;
  setActiveTab: (tab: string) => void;
}

export const Header: React.FC<HeaderProps> = ({
  onOpenReportModal,
  onOpenPassportModal,
  onOpenProfileModal,
  onOpenAuthModal,
  onOpenCommandCenter,
  onOpenSearchModal,
  onOpenHelpModal,
  onOpenDrawer,
  isDrawerOpen = false,
  activeTab,
  setActiveTab,
}) => {
  const { t, passport } = useNafas();
  const { summary: cartSummary, openCheckoutDrawer } = usePlantStoreCart();
  const [authUser, setAuthUser] = useState<UserProfile | null>(null);
  const [condensed, setCondensed] = useState(false);

  const { scrollY } = useScroll();
  const searchTooltip = useTooltipSkipDelay();
  const helpTooltip = useTooltipSkipDelay();
  const cartTooltip = useTooltipSkipDelay();

  useEffect(() => {
    const unsub = scrollY.on('change', (latest) => {
      setCondensed(latest > 44);
    });
    return () => unsub();
  }, [scrollY]);

  useEffect(() => {
    const unsub = nafasAuth.onAuthStateChange((session) => {
      setAuthUser(session?.user || null);
    });
    return unsub;
  }, []);

  const getRoleBadge = (role: Role) => {
    switch (role) {
      case 'super_admin':
        return {
          label: 'المشرف العام',
          badgeColor: 'bg-emerald-100 text-emerald-900 border border-emerald-300 font-bold',
        };
      case 'admin':
        return {
          label: 'إدارة النظام',
          badgeColor: 'bg-purple-100 text-purple-900 border border-purple-300 font-bold',
        };
      case 'moderator':
        return {
          label: 'مشرف بيئي',
          badgeColor: 'bg-nafas-misty text-nafas-blue border border-nafas-blue/30 font-bold',
        };
      case 'organizer':
        return {
          label: 'منسق حملات',
          badgeColor: 'bg-amber-100 text-amber-900 border border-amber-300 font-bold',
        };
      case 'volunteer':
        return {
          label: 'متطوع موثق',
          badgeColor: 'bg-nafas-blue/15 text-nafas-blue font-bold',
        };
      case 'citizen':
      default:
        return {
          label: 'مواطن بيئي',
          badgeColor: 'bg-nafas-misty text-nafas-silt font-medium',
        };
    }
  };

  const currentRoleBadge = authUser
    ? getRoleBadge(authUser.role)
    : { label: 'زائر عام', badgeColor: 'bg-stone-200 text-stone-700' };

  const renderUserAvatar = (user: UserProfile) => {
    const initial = user.fullName?.trim().charAt(0) || 'ن';
    if (user.avatarUrl && isSafeImageSrc(user.avatarUrl)) {
      return (
        <img
          src={user.avatarUrl}
          alt={user.fullName}
          className="w-7 h-7 rounded-full object-cover border border-[#62467D]/40 shrink-0"
        />
      );
    }
    return (
      <div className="w-7 h-7 rounded-full bg-[#62467D]/15 flex items-center justify-center text-[#62467D] text-xs font-bold border border-[#62467D]/30 shrink-0">
        {initial}
      </div>
    );
  };

  // Hick's Law (#20): 4 Primary Core Navigation Views on Desktop Dock + More Drawer
  const primaryDesktopNav = [
    {
      id: 'home',
      label: 'الرئيسية',
      match: (v: string) => v === 'home',
      icon: (active: boolean) => <AnimatedHomeLeafIcon active={active} className="w-4 h-4" />,
    },
    {
      id: 'map',
      label: t.mapNav,
      match: (v: string) => v === 'map' || v === 'map-3d',
      icon: (active: boolean) => <AnimatedMapPinIcon active={active} className="w-4 h-4" />,
    },
    {
      id: 'clinic',
      label: t.clinicNav,
      match: (v: string) => v === 'clinic' || v === 'orchid-3d',
      icon: (active: boolean) => <AnimatedPharmacyDropletIcon active={active} className="w-4 h-4" />,
    },
    {
      id: 'store',
      label: 'المتجر',
      match: (v: string) => v === 'store',
      icon: (active: boolean) => <AnimatedStoreBagIcon active={active} className="w-4 h-4" />,
    },
  ];

  return (
    <header className="sticky top-0 z-40 transition-all duration-300">
      {/* Slim Top National Statement Bar */}
      <div
        className={`bg-[#222238] text-[#F7F1E7] px-4 text-xs flex items-center justify-between border-b border-[#6B463B]/20 transition-all duration-200 ${
          condensed ? 'py-0.5' : 'py-1'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-[11px] text-[#F7F1E7]/85 truncate">
            جمهورية العراق — المنصة الوطنية للعمل البيئي والمجتمعي
          </span>
          <span
            className={`text-[10px] px-2 py-0.5 rounded-full hidden sm:inline-block shrink-0 ${currentRoleBadge.badgeColor}`}
          >
            {currentRoleBadge.label}
          </span>
        </div>

        <button
          type="button"
          onClick={() => window.dispatchEvent(new CustomEvent('replay-nafas-intro'))}
          className="hover:text-white flex items-center gap-1 font-medium transition-colors text-[#F7F1E7]/85 text-[11px] shrink-0"
          title="إعادة تشغيل المشهد الافتتاحي"
        >
          <PlayCircle className="w-3.5 h-3.5 text-[#B797D0]" />
          <span>مشاهدة الدخولية</span>
        </button>
      </div>

      {/* Main Floating Glassmorphic Dock Container (Shrinks subtly on scroll) */}
      <div className={`max-w-7xl mx-auto px-2 sm:px-4 lg:px-6 transition-all duration-200 ${condensed ? 'pt-1 pb-1' : 'pt-2 pb-1.5'}`}>
        <motion.div
          animate={{ height: condensed ? 56 : 64 }}
          transition={SPRING_GENTLE}
          className="bg-[#F7F1E7]/90 backdrop-blur-xl border border-[#6B463B]/18 rounded-2xl shadow-[0_8px_24px_rgba(34,34,56,0.08)] px-3 sm:px-4 flex items-center justify-between gap-2"
        >
          {/* Brand Logo */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('home')}
              className="cursor-pointer text-right flex items-center shrink-0 min-h-[44px]"
              aria-label="الصفحة الرئيسية نَفَس"
            >
              <NafasLogo size="md" />
            </button>
          </div>

          {/* Desktop 4-Item Primary Floating Pill Nav (Hick's Law <= 4 items) */}
          <nav
            aria-label="التنقل الرئيسي"
            className="hidden lg:flex items-center gap-1 bg-white/75 border border-[#6B463B]/12 rounded-2xl p-1"
          >
            {primaryDesktopNav.map((item) => {
              const active = item.match(activeTab);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`relative min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-extrabold flex items-center gap-2 transition-colors ${
                    active ? 'text-white' : 'text-[#222238]/85 hover:text-[#222238]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="desktop-nav-pill"
                      transition={SPRING_SNAPPY}
                      className="absolute inset-0 rounded-xl bg-[#62467D] shadow-sm -z-10"
                    />
                  )}
                  <span className={active ? 'text-white' : 'text-[#62467D]'}>
                    {item.icon(active)}
                  </span>
                  <span>{item.label}</span>
                </button>
              );
            })}

            {onOpenDrawer && (
              <button
                type="button"
                onClick={onOpenDrawer}
                aria-expanded={isDrawerOpen}
                aria-label="فتح القائمة الجانبية لكل الأقسام"
                className="min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-extrabold flex items-center gap-1.5 text-[#6B463B] hover:bg-[#F7F1E7] transition-colors"
              >
                <BlurCrossfadeIcon iconKey={isDrawerOpen ? 'close' : 'menu'}>
                  {isDrawerOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
                </BlurCrossfadeIcon>
                <span>الأقسام</span>
              </button>
            )}
          </nav>

          {/* Desktop Right Action Controls (Fitts's Law >= 44px targets, zero clipping at 1280px) */}
          <div className="hidden lg:flex items-center gap-1.5 shrink-0">
            {onOpenSearchModal && (
              <div className="relative" {...searchTooltip.triggerProps}>
                <button
                  type="button"
                  onClick={onOpenSearchModal}
                  className="min-w-[44px] min-h-[44px] p-2 rounded-xl border border-[#6B463B]/20 bg-white/85 hover:bg-white text-[#222238] flex items-center justify-center transition-colors"
                  aria-label="بحث عن الأقسام"
                >
                  <Search className="w-4 h-4 text-[#62467D]" />
                </button>
                <span
                  role="tooltip"
                  data-warm={searchTooltip.isWarm ? 'true' : 'false'}
                  style={{ transformOrigin: 'top center' }}
                  className={`nafas-tooltip-bubble pointer-events-none absolute top-full mt-1.5 left-1/2 -translate-x-1/2 whitespace-nowrap px-2.5 py-1 rounded-lg bg-[#222238] text-[#F7F1E7] text-[10px] font-bold shadow-md z-50 ${
                    searchTooltip.isOpen ? 'opacity-100 scale-100' : 'opacity-0 scale-95'
                  }`}
                >
                  بحث عن الأقسام
                </span>
              </div>
            )}

            {onOpenHelpModal && (
              <div className="relative" {...helpTooltip.triggerProps}>
                <button
                  type="button"
                  onClick={onOpenHelpModal}
                  className="min-w-[44px] min-h-[44px] p-2 rounded-xl border border-[#6B463B]/20 bg-white/85 hover:bg-white text-[#222238] flex items-center justify-center transition-colors"
                  aria-label="مركز المساعدة والدعم"
                >
                  <HelpCircle className="w-4 h-4 text-[#62467D]" />
                </button>
                <span
                  role="tooltip"
                  data-warm={helpTooltip.isWarm ? 'true' : 'false'}
                  style={{ transformOrigin: 'top center' }}
                  className={`nafas-tooltip-bubble pointer-events-none absolute top-full mt-1.5 left-1/2 -translate-x-1/2 whitespace-nowrap px-2.5 py-1 rounded-lg bg-[#222238] text-[#F7F1E7] text-[10px] font-bold shadow-md z-50 ${
                    helpTooltip.isOpen ? 'opacity-100 scale-100' : 'opacity-0 scale-95'
                  }`}
                >
                  مركز المساعدة والدعم
                </span>
              </div>
            )}

            {/* Plant Store Cart Target Button */}
            <div className="relative" {...cartTooltip.triggerProps}>
              <button
                type="button"
                data-cart-target="true"
                onClick={() => openCheckoutDrawer('checkout')}
                className="relative min-w-[44px] min-h-[44px] p-2 rounded-xl border border-[#2E6F40]/30 bg-white/85 hover:bg-emerald-50 text-[#2E6F40] flex items-center justify-center transition-colors"
                aria-label="سلة متجر النباتات"
              >
                <ShoppingCart className="w-4 h-4" />
                {cartSummary.totalItemsCount > 0 && (
                  <span className="absolute -top-1.5 -left-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#2E6F40] text-white text-[10px] font-mono font-black flex items-center justify-center">
                    <RollingNumber value={cartSummary.totalItemsCount} />
                  </span>
                )}
              </button>
              <span
                role="tooltip"
                data-warm={cartTooltip.isWarm ? 'true' : 'false'}
                style={{ transformOrigin: 'top center' }}
                className={`nafas-tooltip-bubble pointer-events-none absolute top-full mt-1.5 left-1/2 -translate-x-1/2 whitespace-nowrap px-2.5 py-1 rounded-lg bg-[#222238] text-[#F7F1E7] text-[10px] font-bold shadow-md z-50 ${
                  cartTooltip.isOpen ? 'opacity-100 scale-100' : 'opacity-0 scale-95'
                }`}
              >
                سلة متجر النباتات
              </span>
            </div>

            {authUser &&
              (authUser.role === 'super_admin' ||
                authUser.role === 'moderator' ||
                authUser.role === 'admin') &&
              onOpenCommandCenter && (
                <button
                  type="button"
                  onClick={onOpenCommandCenter}
                  className="min-h-[44px] px-3 py-2 rounded-xl bg-[#62467D] hover:bg-[#52386A] text-white text-xs font-bold flex items-center gap-1.5 shadow-sm"
                  title="فتح مركز القيادة والرقابة البيئية"
                >
                  <ShieldCheck className="w-4 h-4 text-emerald-300" />
                  <span>القيادة</span>
                </button>
              )}

            {authUser ? (
              <button
                type="button"
                onClick={onOpenProfileModal || onOpenPassportModal}
                className="min-h-[44px] px-2.5 py-1 rounded-xl border border-[#6B463B]/20 bg-white/90 hover:bg-white text-[#222238] text-xs font-bold flex items-center gap-1.5"
                title="الملف الشخصي وجواز نَفَس"
              >
                {renderUserAvatar(authUser)}
                <span className="max-w-[96px] truncate">{authUser.fullName}</span>
                {authUser.mfaEnabled ? (
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                ) : (
                  <ShieldAlert className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                )}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onOpenAuthModal && onOpenAuthModal('login')}
                className="min-h-[44px] px-3 py-2 rounded-xl border border-[#6B463B]/30 bg-white/85 text-[#6B463B] hover:bg-white text-xs font-bold flex items-center gap-1.5"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>دخول</span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenReportModal}
              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#2E6F40] hover:bg-[#255933] text-white text-xs font-black flex items-center gap-1.5 shadow-md"
            >
              <AlertCircle className="w-4 h-4" />
              <span>{t.reportIssueCta}</span>
            </button>
          </div>

          {/* Mobile / Tablet Compact Top Actions (Fitts's Law >= 44px) */}
          <div className="lg:hidden flex items-center gap-1.5">
            <button
              type="button"
              data-cart-target="true"
              onClick={() => openCheckoutDrawer('checkout')}
              className="relative min-w-[44px] min-h-[44px] p-2 rounded-xl border border-[#2E6F40]/30 bg-white/85 text-[#2E6F40] flex items-center justify-center"
              aria-label="سلة متجر النباتات"
            >
              <ShoppingCart className="w-4 h-4" />
              {cartSummary.totalItemsCount > 0 && (
                <span className="absolute -top-1 -left-1 min-w-[16px] h-[16px] px-1 rounded-full bg-[#2E6F40] text-white text-[9px] font-mono font-black flex items-center justify-center">
                  <RollingNumber value={cartSummary.totalItemsCount} />
                </span>
              )}
            </button>

            {authUser ? (
              <button
                type="button"
                onClick={onOpenDrawer || onOpenPassportModal}
                className="min-h-[44px] px-2 py-1 rounded-xl border border-[#62467D]/25 bg-white text-[#222238] text-xs font-bold flex items-center gap-1.5 shadow-xs"
              >
                {renderUserAvatar(authUser)}
                <span className="max-w-[78px] truncate">{authUser.fullName}</span>
                <span className="text-[10px] font-mono text-[#62467D]">{passport.points}ن</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onOpenAuthModal && onOpenAuthModal('login')}
                className="min-h-[44px] px-3 py-1.5 rounded-xl border border-[#6B463B]/30 bg-white text-[#6B463B] text-xs font-bold flex items-center gap-1"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>دخول</span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenDrawer}
              aria-expanded={isDrawerOpen}
              aria-label={isDrawerOpen ? 'إغلاق القائمة الجانبية' : 'فتح القائمة الجانبية'}
              className="min-w-[44px] min-h-[44px] rounded-xl bg-white border border-[#6B463B]/20 text-[#222238] flex items-center justify-center"
            >
              <BlurCrossfadeIcon iconKey={isDrawerOpen ? 'close' : 'menu'}>
                {isDrawerOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </BlurCrossfadeIcon>
            </button>
          </div>
        </motion.div>
      </div>
    </header>
  );
};
