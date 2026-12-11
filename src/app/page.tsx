'use client';

import React, { useState, useEffect, useRef } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import NafasIntroOverlay from '@/components/intro/NafasIntroOverlay';
import { Header } from '@/components/layout/Header';
import { BottomNav } from '@/components/layout/BottomNav';
import { PushOverDrawer } from '@/components/navigation/PushOverDrawer';
import { CollapsingSectionHeader } from '@/components/navigation/CollapsingSectionHeader';
import { HomeDashboard } from '@/components/home/HomeDashboard';
import { IraqEnvironmentalMap } from '@/components/map/IraqEnvironmentalMap';
import { CampaignList } from '@/components/campaigns/CampaignList';
import { PublicImpactDashboard } from '@/components/impact/PublicImpactDashboard';
import { BeforeAfterShowcase } from '@/components/home/BeforeAfterShowcase';
import { PlantingGuide } from '@/components/education/PlantingGuide';
import { HeritageAtlas } from '@/components/heritage/HeritageAtlas';
import { RiverJourney } from '@/components/journey/RiverJourney';
import { PlantClinic } from '@/components/clinic/PlantClinic';
import { ReportSubmissionModal } from '@/components/reports/ReportSubmissionModal';
import { ReportDetailModal } from '@/components/reports/ReportDetailModal';
import { VolunteerPassport } from '@/components/passport/VolunteerPassport';
import { RewardsModal } from '@/components/rewards/RewardsModal';
import { CertificateModal } from '@/components/certificates/CertificateModal';
import { AuthModal, AuthModalMode } from '@/components/auth/AuthModal';
import { FounderCommandCenter } from '@/components/admin/FounderCommandCenter';
import { SectionSearchModal } from '@/components/layout/SectionSearchModal';
import { HelpCenterModal } from '@/components/support/HelpCenterModal';
import { NafasAssistantWidget } from '@/components/support/NafasAssistantWidget';
import { ProfileModal } from '@/components/profile/ProfileModal';
import { WorkshopsHub } from '@/components/workshops/WorkshopsHub';
import { CertificateVerifyView } from '@/components/workshops/CertificateVerifyView';
import { PlantStoreView } from '@/components/store/PlantStoreView';
import { StoreCheckoutDrawer } from '@/components/store/StoreCheckoutDrawer';
import { EnvironmentalReport, IssuedCertificate, UserProfile } from '@/types';
import { getBasePath, getAssetUrl } from '@/lib/basePath';
import { nafasAuth, AuthCallbackEvent } from '@/lib/auth/authService';
import { useNafas } from '@/lib/store';
import { withInstantViewSwitch } from '@/lib/ui/motionHacks';
import {
  getSwipeTabDelta,
  PRIMARY_MOBILE_SWIPE_VIEWS,
  SPRING_DRAWER,
  SWIPE_EXCLUDED_VIEWS,
} from '@/lib/ui/motionTokens';
import { 
  ArrowRight, 
  MapPin, 
  Users, 
  BarChart3, 
  Sprout, 
  BookOpen, 
  HeartHandshake,
  Box,
  Sparkles,
  ShieldCheck,
  Droplets,
  GraduationCap,
  ShoppingBag,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  X
} from 'lucide-react';

const VALID_VIEWS = [
  'home', 
  'map', 
  'map-3d', 
  'campaigns', 
  'workshops',
  'verify',
  'impact', 
  'planting', 
  'atlas', 
  'river-journey',
  'clinic', 
  'store',
  'orchid-3d',
  'admin'
];

function parseViewFromHash(hashOverride?: string): string {
  if (typeof window === 'undefined' && typeof hashOverride !== 'string') return 'home';
  const rawHash = typeof hashOverride === 'string' ? hashOverride : window.location.hash;
  const cleanFull = rawHash.replace(/^#\/?/, '').trim();
  const baseView = cleanFull.split('?')[0].trim();
  if (baseView === 'map3d') return 'map-3d';
  if (baseView === 'shop') return 'store';
  if (baseView === 'orchid' || baseView === 'clinic-3d' || baseView === 'orchid-3d') return 'orchid-3d';
  return VALID_VIEWS.includes(baseView) && baseView !== 'home' ? baseView : 'home';
}

function parseVerifyCodeFromHash(hashOverride?: string, searchOverride?: string): string {
  const rawHash =
    typeof hashOverride === 'string'
      ? hashOverride
      : typeof window !== 'undefined'
      ? window.location.hash
      : '';
  const qIdx = rawHash.indexOf('?');
  if (qIdx >= 0) {
    const code = new URLSearchParams(rawHash.slice(qIdx + 1)).get('code');
    if (code) return code.trim().toUpperCase();
  }
  const rawSearch =
    typeof searchOverride === 'string'
      ? searchOverride
      : typeof window !== 'undefined'
      ? window.location.search
      : '';
  if (rawSearch) {
    const code = new URLSearchParams(rawSearch).get('code');
    if (code) return code.trim().toUpperCase();
  }
  return '';
}

export default function HomePage() {
  const { passport } = useNafas();
  const prefersReduced = useReducedMotion();

  // Navigation View State: initialized from URL hash if present
  const [currentView, setCurrentView] = useState<string>('home');
  const [verifyCode, setVerifyCode] = useState<string>('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [authUser, setAuthUser] = useState<UserProfile | null>(null);
  const touchSwipeStartRef = useRef<{ x: number; y: number; ts: number } | null>(null);

  // Modals state
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [passportModalOpen, setPassportModalOpen] = useState(false);
  const [rewardsModalOpen, setRewardsModalOpen] = useState(false);
  const [searchModalOpen, setSearchModalOpen] = useState(false);
  const [helpModalOpen, setHelpModalOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<AuthModalMode>('login');
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [authPrefillEmail, setAuthPrefillEmail] = useState<string | null>(null);
  const [authPrefillError, setAuthPrefillError] = useState<string | null>(null);
  const [authCallbackBanner, setAuthCallbackBanner] = useState<AuthCallbackEvent | null>(null);
  const [commandCenterOpen, setCommandCenterOpen] = useState(false);
  const [selectedReport, setSelectedReport] = useState<EnvironmentalReport | null>(null);
  const [selectedCertificate, setSelectedCertificate] = useState<IssuedCertificate | null>(null);
  const [pinnedCoords, setPinnedCoords] = useState<{ lat: number; lng: number; governorateId: string } | null>(null);
  const pendingActionRef = useRef<(() => void) | null>(null);

  const handleRequireAuth = (action: () => void, mode: AuthModalMode = 'login', noticeText?: string) => {
    if (!nafasAuth.isAuthenticated()) {
      pendingActionRef.current = action;
      setAuthModalMode(mode);
      setAuthNotice(noticeText || 'يرجى تسجيل الدخول أو إنشاء حساب للمتابعة.');
      setAuthModalOpen(true);
      return;
    }
    action();
  };

  useEffect(() => {
    const unsub = nafasAuth.onAuthStateChange((session) => {
      setAuthUser(session?.user || null);
      if (session && pendingActionRef.current) {
        const action = pendingActionRef.current;
        pendingActionRef.current = null;
        setAuthModalOpen(false);
        setAuthNotice(null);
        action();
      }
    });
    return unsub;
  }, []);

  // Listen to returning email confirmation / OAuth / password recovery callbacks
  useEffect(() => {
    let dismissTimer: ReturnType<typeof setTimeout> | null = null;
    const unsub = nafasAuth.onAuthCallbackEvent((ev) => {
      if (dismissTimer) {
        clearTimeout(dismissTimer);
        dismissTimer = null;
      }
      if (ev.status === 'idle') {
        setAuthCallbackBanner(null);
        return;
      }
      if (ev.status === 'recovery') {
        setAuthCallbackBanner(null);
        setAuthPrefillEmail(null);
        setAuthPrefillError(null);
        setAuthNotice(ev.messageAr || null);
        setAuthModalMode('reset-password');
        setAuthModalOpen(true);
        return;
      }
      setAuthCallbackBanner(ev);
      if (ev.status === 'verified') {
        dismissTimer = setTimeout(() => {
          setAuthCallbackBanner(null);
          nafasAuth.clearCallbackEvent();
        }, 6500);
      }
    });
    return () => {
      if (dismissTimer) clearTimeout(dismissTimer);
      unsub();
    };
  }, []);

  // Sync with browser back navigation, initial hash, and refresh
  useEffect(() => {
    const syncView = () => {
      const view = parseViewFromHash();
      setCurrentView(view);
      setVerifyCode(parseVerifyCodeFromHash());
    };

    syncView();

    const handlePopState = (e: PopStateEvent) => {
      if (e.state && e.state.view && VALID_VIEWS.includes(e.state.view)) {
        setCurrentView(e.state.view);
        setVerifyCode(parseVerifyCodeFromHash());
      } else {
        syncView();
      }
    };

    window.addEventListener('popstate', handlePopState);
    window.addEventListener('hashchange', syncView);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('hashchange', syncView);
    };
  }, []);

  const navigateTo = (viewId: string, queryParams?: string) => {
    const [rawView, inlineQuery] = viewId.split('?');
    const target = VALID_VIEWS.includes(rawView) ? rawView : 'home';
    const effectiveQuery = queryParams || (inlineQuery ? `?${inlineQuery}` : '');
    if (target === 'verify' && effectiveQuery) {
      const parsed = new URLSearchParams(effectiveQuery.replace(/^\?/, '')).get('code') || '';
      setVerifyCode(parsed.toUpperCase());
    }
    withInstantViewSwitch(() => {
      setCurrentView(target);
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
    try {
      const base = getBasePath();
      const targetUrl = target === 'home'
        ? (base ? `${base}/` : '/')
        : (base ? `${base}/#${target}${effectiveQuery}` : `#${target}${effectiveQuery}`);
      window.history.pushState({ view: target }, '', targetUrl);
    } catch {
      // Fallback for sandboxed frames
    }
  };

  const handleOpenReportWithCoords = (lat: number, lng: number, governorateId: string) => {
    setPinnedCoords({ lat, lng, governorateId });
    setReportModalOpen(true);
  };

  // View Title and Subtitle Mapping
  const viewHeaders: Record<string, { title: string; subtitle: string; icon: any }> = {
    map: {
      title: 'الخريطة البيئية التفاعلية للعراق',
      subtitle: 'مسارات دجلة والفرات وشط العرب، وحملات التشجير والتنظيف وبلاغات التلوث',
      icon: MapPin
    },
    campaigns: {
      title: 'الحملات التطوعية والمبادرات الميدانية',
      subtitle: 'سجّل حضورك في حملات تنظيف الأنهر وغرس الأشجار واحصل على ساعات موثقة',
      icon: Users
    },
    workshops: {
      title: 'الورشات التدريبية والشهادات الأكاديمية',
      subtitle: 'ورشات نَفَس التفاعلية أونلاين بشهادات معتمدة ورمز تحقق QR فوري',
      icon: GraduationCap
    },
    verify: {
      title: 'التحقق من الشهادات الرقمية',
      subtitle: 'فحص صحة وأصالة شهادات الورشات التدريبية الصادرة عن منصة نَفَس',
      icon: ShieldCheck
    },
    impact: {
      title: 'أثر نَفَس ولوحة الشفافية الوطنية',
      subtitle: 'أرقام وإحصاءات حقيقية مدعمة بتوثيق مصوّر قبل وبعد المعالجة البيئية',
      icon: BarChart3
    },
    planting: {
      title: 'التقويم الزراعي ودليل التشجير العراقي',
      subtitle: 'إرشادات زراعة النخيل، السدر، الغاف، والأنواع المتأقلمة مع مناخ بلاد الرافدين',
      icon: Sprout
    },
    atlas: {
      title: 'أطلس تراث العراق البيئي — روح الرافدين',
      subtitle: 'تاريخ الأهوار، زقورة أور، جنائن بابل، وحكمة الأسلاف في إدارة المياه والأرض',
      icon: BookOpen
    },
    'river-journey': {
      title: 'رحلة قطرة ماء — من زاخو إلى الفاو',
      subtitle: 'تجربة تفاعلية بالتمرير تتتبع مسار دجلة والفرات عبر 6 محطات من الشمال إلى المصب',
      icon: Droplets
    },
    clinic: {
      title: 'صيدلية نَفَس النباتية',
      subtitle: 'دليل تشخيص آفات النباتات وعلاجات بيئية مستدامة خالية من الكيماويات الضارة',
      icon: HeartHandshake
    },
    store: {
      title: 'متجر نَفَس للنباتات والعناية الزراعية',
      subtitle: 'نباتات ومستلزمات وتربة وأسمدة بالتعاون المباشر مع المشاتل المحلية وخدمة التوصيل',
      icon: ShoppingBag
    },
    'map-3d': {
      title: 'مجسم تضاريس العراق ثلاثي الأبعاد (3D WebGL)',
      subtitle: 'تضاريس ثلاثية الأبعاد تفاعلية لبلاد الرافدين وحوضي دجلة والفرات مع إسقاط بيانات البلاغات',
      icon: Box
    },
    'orchid-3d': {
      title: 'المجسم التشريحي لزهرة الأوركيد (3D Orchid)',
      subtitle: 'نموذج نباتي تفاعلي ثلاثي الأبعاد لاستكشاف بنية الأزهار والأوراق والجذور ومكافحة الآفات',
      icon: Sparkles
    },
    admin: {
      title: 'مركز القيادة والرقابة البيئية',
      subtitle: 'لوحة تحكم المشرف العام (Super Admin) وتدقيق البلاغات الميدانية وإدارة الكادر',
      icon: ShieldCheck
    }
  };

  const activeHeader = viewHeaders[currentView];
  const hasActiveModal =
    reportModalOpen ||
    passportModalOpen ||
    rewardsModalOpen ||
    searchModalOpen ||
    helpModalOpen ||
    profileModalOpen ||
    authModalOpen ||
    commandCenterOpen ||
    Boolean(selectedReport) ||
    Boolean(selectedCertificate);

  // Pattern #4: Swipe Between Primary Mobile Tabs (Disabled on 3D/Map views & scrollable strips)
  const handleStageTouchStart = (e: React.TouchEvent<HTMLElement>) => {
    if (drawerOpen || hasActiveModal || SWIPE_EXCLUDED_VIEWS.has(currentView)) {
      touchSwipeStartRef.current = null;
      return;
    }
    const target = e.target as HTMLElement | null;
    if (
      target?.closest(
        'canvas, iframe, input, textarea, select, [data-no-swipe="true"], .nafas-carousel-strip, .nafas-snap-carousel'
      )
    ) {
      touchSwipeStartRef.current = null;
      return;
    }
    const touch = e.touches[0];
    if (touch) {
      touchSwipeStartRef.current = { x: touch.clientX, y: touch.clientY, ts: Date.now() };
    }
  };

  const handleStageTouchEnd = (e: React.TouchEvent<HTMLElement>) => {
    const start = touchSwipeStartRef.current;
    touchSwipeStartRef.current = null;
    if (!start || SWIPE_EXCLUDED_VIEWS.has(currentView)) return;

    const touch = e.changedTouches[0];
    if (!touch) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dy) > Math.abs(dx) * 0.75) return;

    const dtSec = Math.max(0.08, (Date.now() - start.ts) / 1000);
    const vx = dx / dtSec;
    const step = getSwipeTabDelta(dx, vx, true);
    if (step === 0) return;

    const currentIdx = PRIMARY_MOBILE_SWIPE_VIEWS.indexOf(
      currentView as (typeof PRIMARY_MOBILE_SWIPE_VIEWS)[number]
    );
    if (currentIdx === -1) return;
    const nextIdx = currentIdx + step;
    if (nextIdx >= 0 && nextIdx < PRIMARY_MOBILE_SWIPE_VIEWS.length) {
      navigateTo(PRIMARY_MOBILE_SWIPE_VIEWS[nextIdx]);
    }
  };

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip bg-[#222238] relative">
      {/* 0. Cinematic Mesopotamian Opening Scene (Viewport-fixed outside transformed motion stage) */}
      <NafasIntroOverlay />

      <motion.div
        animate={
          prefersReduced
            ? undefined
            : {
                x: drawerOpen ? -240 : 0,
                scale: drawerOpen ? 0.92 : hasActiveModal ? 0.97 : 1,
                borderRadius: drawerOpen ? 28 : 0,
              }
        }
        transition={SPRING_DRAWER}
        className={`min-h-screen w-full max-w-full overflow-x-clip flex flex-col bg-nafas-sand text-nafas-silt pb-24 sm:pb-8 selection:bg-nafas-orchid/20 selection:text-nafas-orchid origin-center ${
          drawerOpen ? 'shadow-2xl pointer-events-none select-none overflow-hidden' : ''
        } ${hasActiveModal && !drawerOpen ? 'blur-[1.5px] opacity-90' : ''}`}
      >

      {/* 1. Global Navigation Header */}
      <Header
        activeTab={currentView}
        setActiveTab={navigateTo}
        isDrawerOpen={drawerOpen}
        onOpenDrawer={() => setDrawerOpen((prev) => !prev)}
        onOpenReportModal={() => {
          handleRequireAuth(
            () => {
              setPinnedCoords(null);
              setReportModalOpen(true);
            },
            'register',
            'يرجى تسجيل الدخول أو إنشاء حساب مواطن للمشاركة في الإبلاغ عن الانتهاكات البيئية وحماية بيئة العراق.'
          );
        }}
        onOpenPassportModal={() => {
          handleRequireAuth(
            () => setPassportModalOpen(true),
            'login',
            'جواز نَفَس البيئي مخصص للمواطنين المسجلين لجمع نقاط الأثر ونيل الأوسمة والشهادات.'
          );
        }}
        onOpenProfileModal={() => {
          handleRequireAuth(
            () => setProfileModalOpen(true),
            'login',
            'يرجى تسجيل الدخول لتعديل ملفك الشخصي.'
          );
        }}
        onOpenAuthModal={(mode?: AuthModalMode) => {
          setAuthModalMode(mode || 'login');
          setAuthNotice(null);
          setAuthModalOpen(true);
        }}
        onOpenCommandCenter={() => {
          handleRequireAuth(
            () => setCommandCenterOpen(true),
            'login',
            'مركز القيادة والرقابة البيئية مخصص للمشرفين العامين وأعضاء الكادر الإداري المعتمدين.'
          );
        }}
        onOpenSearchModal={() => setSearchModalOpen(true)}
        onOpenHelpModal={() => setHelpModalOpen(true)}
      />

      {/* 2. Main Content Area (with RTL Mobile Swipe Between Tabs) */}
      <main
        className="flex-1 w-full"
        onTouchStart={handleStageTouchStart}
        onTouchEnd={handleStageTouchEnd}
      >
        {/* Email Confirmation / Callback Status Banner (Never Fails Silently) */}
        {authCallbackBanner && (
          <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-3">
            {authCallbackBanner.status === 'error' ? (
              <div
                role="alert"
                className="p-4 rounded-2xl bg-red-50 border-2 border-red-200 text-red-900 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-start gap-2.5 text-xs sm:text-sm leading-relaxed">
                  <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-black text-red-950">تعذّر إكمال تأكيد البريد الإلكتروني</p>
                    <p className="text-red-800 mt-0.5">{authCallbackBanner.messageAr}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthPrefillEmail(authCallbackBanner.emailHint || null);
                      setAuthPrefillError(authCallbackBanner.messageAr || null);
                      setAuthNotice(null);
                      setAuthModalMode('verify-email');
                      setAuthModalOpen(true);
                    }}
                    className="min-h-[40px] px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition-colors"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>إعادة إرسال رمز التفعيل</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthCallbackBanner(null);
                      nafasAuth.clearCallbackEvent();
                    }}
                    aria-label="إغلاق التنبيه"
                    className="min-h-[40px] min-w-[40px] p-2 rounded-xl bg-red-100 hover:bg-red-200 text-red-800 flex items-center justify-center transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ) : (
              <div
                role="status"
                className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 shadow-sm flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-2.5 text-xs sm:text-sm font-bold">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                  <span>{authCallbackBanner.messageAr}</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setAuthCallbackBanner(null);
                    nafasAuth.clearCallbackEvent();
                  }}
                  aria-label="إغلاق التنبيه"
                  className="p-1.5 rounded-lg hover:bg-emerald-100 text-emerald-700"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        )}
        
        {/* =====================================================================
            A. HOME DASHBOARD (When currentView === 'home')
            ===================================================================== */}
        {currentView === 'home' && (
          <HomeDashboard
            onNavigate={navigateTo}
            onOpenReportModal={() => {
              handleRequireAuth(
                () => {
                  setPinnedCoords(null);
                  setReportModalOpen(true);
                },
                'register',
                'يرجى تسجيل الدخول أو إنشاء حساب مواطن للمشاركة في الإبلاغ عن الانتهاكات البيئية وحماية بيئة العراق.'
              );
            }}
            onOpenPassportModal={() => {
              handleRequireAuth(
                () => setPassportModalOpen(true),
                'login',
                'جواز نَفَس البيئي مخصص للمواطنين المسجلين لجمع نقاط الأثر ونيل الأوسمة والشهادات.'
              );
            }}
            onOpenRewardsModal={() => setRewardsModalOpen(true)}
          />
        )}

        {/* =====================================================================
            B. DEDICATED SUB-SCREEN VIEWS (When currentView !== 'home')
            ===================================================================== */}
        {currentView !== 'home' && activeHeader && (
          <div className="w-full">
            
            {/* Pattern #9: Collapsing Editorial Title Bar */}
            <CollapsingSectionHeader
              title={activeHeader.title}
              subtitle={activeHeader.subtitle}
              icon={activeHeader.icon}
              onBack={() => navigateTo('home')}
            />

            {/* Sub-screen Body Container */}
            <div className="py-4 sm:py-6">
              
              {/* 1. Map View (Standard or 3D WebGL) */}
              {(currentView === 'map' || currentView === 'map-3d') && (
                <div className="max-w-6xl mx-auto px-4">
                  <IraqEnvironmentalMap
                    initialLayer={currentView === 'map-3d' ? '3d' : undefined}
                    onSelectReport={(report) => setSelectedReport(report)}
                    onNavigateToCampaigns={() => navigateTo('campaigns')}
                    onRequireAuth={(notice) => {
                      setAuthModalMode('register');
                      setAuthNotice(notice || 'يرجى تسجيل الدخول أو إنشاء حساب للمتابعة.');
                      setAuthModalOpen(true);
                    }}
                    onOpenReportModalWithCoords={(lat, lng, gov) => {
                      handleRequireAuth(
                        () => handleOpenReportWithCoords(lat, lng, gov),
                        'register',
                        'يرجى تسجيل الدخول أو إنشاء حساب مواطن للإبلاغ عن الانتهاك البيئي في هذا الموقع.'
                      );
                    }}
                  />
                </div>
              )}

              {/* 2. Campaigns View */}
              {currentView === 'campaigns' && (
                <div className="max-w-5xl mx-auto px-4">
                  <CampaignList
                    onViewCertificate={(cert) => setSelectedCertificate(cert)}
                    onRequireAuth={(notice) => {
                      setAuthModalMode('register');
                      setAuthNotice(notice || 'يرجى تسجيل الدخول أو إنشاء حساب للمتابعة.');
                      setAuthModalOpen(true);
                    }}
                  />
                </div>
              )}

              {/* 3. Impact & Verified Evidence View */}
              {currentView === 'impact' && (
                <div className="max-w-5xl mx-auto px-4 space-y-8">
                  <PublicImpactDashboard />
                  <BeforeAfterShowcase />
                </div>
              )}

              {/* 4. Planting Guide View */}
              {currentView === 'planting' && (
                <div className="max-w-5xl mx-auto px-4">
                  <PlantingGuide />
                </div>
              )}

              {/* 5. Heritage Atlas View */}
              {currentView === 'atlas' && (
                <div className="max-w-5xl mx-auto px-4">
                  <HeritageAtlas onNavigate={navigateTo} />
                </div>
              )}

              {/* 5b. River Journey Scrollytelling View */}
              {currentView === 'river-journey' && (
                <div className="max-w-6xl mx-auto px-3 sm:px-4">
                  <RiverJourney
                    onNavigate={navigateTo}
                    onOpenReportModal={() => {
                      handleRequireAuth(
                        () => {
                          setPinnedCoords(null);
                          setReportModalOpen(true);
                        },
                        'register',
                        'يرجى تسجيل الدخول أو إنشاء حساب مواطن للمشاركة في الإبلاغ عن الانتهاكات البيئية.'
                      );
                    }}
                  />
                </div>
              )}

              {/* 6. Plant Clinic View */}
              {currentView === 'clinic' && (
                <div className="max-w-5xl mx-auto px-4">
                  <PlantClinic onNavigateToStore={() => navigateTo('store')} />
                </div>
              )}

              {/* 6b. Plant & Care E-Commerce Store */}
              {currentView === 'store' && (
                <div className="max-w-6xl mx-auto px-4">
                  <PlantStoreView />
                </div>
              )}

              {/* 7. 3D Orchid Interactive Studio View */}
              {currentView === 'orchid-3d' && (
                <div className="max-w-6xl mx-auto px-4">
                  <div className="rounded-3xl overflow-hidden border border-nafas-reed/30 shadow-2xl bg-[#140912]">
                    <iframe
                      src={getAssetUrl('/nafas-orchid-3d.html')}
                      title="أوركيد ثلاثية الأبعاد — الخارج، الداخل، والعمليات الداخلية"
                      className="w-full h-[78vh] min-h-[540px] border-0"
                    />
                  </div>
                </div>
              )}

              {/* 9. Workshops Hub */}
              {currentView === 'workshops' && (
                <WorkshopsHub
                  onRequireAuth={handleRequireAuth}
                  onNavigateToVerify={(code) =>
                    navigateTo('verify', `?code=${encodeURIComponent(code)}`)
                  }
                />
              )}

              {/* 10. Public QR Certificate Verification */}
              {currentView === 'verify' && (
                <CertificateVerifyView
                  initialCode={verifyCode}
                  onNavigateToWorkshops={() => navigateTo('workshops')}
                />
              )}

            </div>
          </div>
        )}

      </main>

      </motion.div>

      {/* 3. Sticky Mobile Floating Pill Navigation (Outside transformed stage for true viewport fixing) */}
      {!drawerOpen && (
        <BottomNav
          currentView={currentView}
          onNavigate={navigateTo}
          onOpenPlantTree={() => navigateTo('map-3d')}
          onOpenDrawer={() => setDrawerOpen(true)}
          onOpenReportModal={() => {
            handleRequireAuth(
              () => {
                setPinnedCoords(null);
                setReportModalOpen(true);
              },
              'register',
              'يرجى تسجيل الدخول أو إنشاء حساب مواطن للمشاركة في الإبلاغ عن الانتهاكات البيئية وحماية بيئة العراق.'
            );
          }}
          onOpenPassportModal={() => {
            handleRequireAuth(
              () => setPassportModalOpen(true),
              'login',
              'جواز نَفَس البيئي مخصص للمواطنين المسجلين لجمع نقاط الأثر ونيل الأوسمة والشهادات.'
            );
          }}
        />
      )}

      {/* Pattern #7: Physical Push-Over Secondary Navigation Drawer */}
      <PushOverDrawer
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        activeView={currentView}
        onNavigate={navigateTo}
        authUser={authUser}
        passportPoints={passport.points}
        onOpenPassportModal={() => {
          handleRequireAuth(
            () => setPassportModalOpen(true),
            'login',
            'جواز نَفَس البيئي مخصص للمواطنين المسجلين لجمع نقاط الأثر ونيل الأوسمة والشهادات.'
          );
        }}
        onOpenProfileModal={() => {
          handleRequireAuth(
            () => setProfileModalOpen(true),
            'login',
            'يرجى تسجيل الدخول لتعديل ملفك الشخصي.'
          );
        }}
        onOpenAuthModal={(mode?: AuthModalMode) => {
          setAuthModalMode(mode || 'login');
          setAuthNotice(null);
          setAuthModalOpen(true);
        }}
        onOpenCommandCenter={() => {
          handleRequireAuth(
            () => setCommandCenterOpen(true),
            'login',
            'مركز القيادة والرقابة البيئية مخصص للمشرفين العامين وأعضاء الكادر الإداري المعتمدين.'
          );
        }}
        onOpenHelpModal={() => setHelpModalOpen(true)}
      />

      {/* 4. Modals & Overlays */}
      <ReportSubmissionModal
        isOpen={reportModalOpen}
        onClose={() => {
          setReportModalOpen(false);
          setPinnedCoords(null);
        }}
        initialCoords={pinnedCoords}
      />

      <ReportDetailModal
        report={selectedReport}
        onClose={() => setSelectedReport(null)}
      />

      <VolunteerPassport
        isOpen={passportModalOpen}
        onClose={() => setPassportModalOpen(false)}
        onSelectCertificate={(cert) => setSelectedCertificate(cert)}
      />

      <RewardsModal
        isOpen={rewardsModalOpen}
        onClose={() => setRewardsModalOpen(false)}
      />

      <CertificateModal
        certificate={selectedCertificate}
        onClose={() => setSelectedCertificate(null)}
      />

      <AuthModal
        isOpen={authModalOpen}
        onClose={() => {
          setAuthModalOpen(false);
          setAuthNotice(null);
          setAuthPrefillEmail(null);
          setAuthPrefillError(null);
          pendingActionRef.current = null;
        }}
        onAuthSuccess={() => {
          const action = pendingActionRef.current;
          pendingActionRef.current = null;
          if (action && nafasAuth.isAuthenticated()) {
            action();
          }
        }}
        initialMode={authModalMode}
        notice={authNotice}
        initialEmail={authPrefillEmail}
        initialError={authPrefillError}
      />

      <FounderCommandCenter
        isOpen={commandCenterOpen || currentView === 'admin'}
        onClose={() => {
          setCommandCenterOpen(false);
          if (currentView === 'admin') navigateTo('home');
        }}
      />

      <SectionSearchModal
        isOpen={searchModalOpen}
        onClose={() => setSearchModalOpen(false)}
        onSelectView={(viewId) => navigateTo(viewId)}
        onOpenReport={() => {
          handleRequireAuth(
            () => {
              setPinnedCoords(null);
              setReportModalOpen(true);
            },
            'register',
            'يرجى تسجيل الدخول أو إنشاء حساب مواطن للمشاركة في الإبلاغ عن الانتهاكات البيئية.'
          );
        }}
        onOpenPassport={() => {
          handleRequireAuth(
            () => setPassportModalOpen(true),
            'login',
            'جواز نَفَس البيئي مخصص للمواطنين المسجلين.'
          );
        }}
        onOpenHelp={() => setHelpModalOpen(true)}
      />

      <HelpCenterModal
        isOpen={helpModalOpen}
        onClose={() => setHelpModalOpen(false)}
      />

      <ProfileModal
        isOpen={profileModalOpen}
        onClose={() => setProfileModalOpen(false)}
      />

      <StoreCheckoutDrawer onNavigateToStore={() => navigateTo('store')} />

      <NafasAssistantWidget
        onSelectView={(viewId) => navigateTo(viewId)}
        onOpenReport={() => {
          handleRequireAuth(
            () => {
              setPinnedCoords(null);
              setReportModalOpen(true);
            },
            'register',
            'يرجى تسجيل الدخول أو إنشاء حساب مواطن للمشاركة في الإبلاغ عن الانتهاكات البيئية.'
          );
        }}
        onOpenPassport={() => {
          handleRequireAuth(
            () => setPassportModalOpen(true),
            'login',
            'جواز نَفَس البيئي مخصص للمواطنين المسجلين.'
          );
        }}
        onOpenHelp={() => setHelpModalOpen(true)}
        onOpenAuth={() => {
          setAuthModalMode('login');
          setAuthNotice(null);
          setAuthModalOpen(true);
        }}
      />

    </div>
  );
}
