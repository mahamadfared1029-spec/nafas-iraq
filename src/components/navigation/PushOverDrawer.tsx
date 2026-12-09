'use client';

import React from 'react';
import { AnimatePresence, motion, PanInfo, useReducedMotion } from 'framer-motion';
import {
  Award,
  BarChart3,
  BookOpen,
  Box,
  Droplets,
  GraduationCap,
  HeartHandshake,
  HelpCircle,
  Home,
  LogIn,
  LogOut,
  MapPin,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Sprout,
  UserCircle,
  Users,
  X,
} from 'lucide-react';
import { UserProfile } from '@/types';
import { AuthModalMode } from '@/components/auth/AuthModal';
import { isSafeImageSrc } from '@/lib/security/inputSanitizer';
import { SPRING_DRAWER, SPRING_SNAPPY } from '@/lib/ui/motionTokens';
import { RollingNumber } from '@/components/motion/MotionPrimitives';
import { nafasAuth } from '@/lib/auth/authService';

interface PushOverDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  activeView: string;
  onNavigate: (viewId: string) => void;
  authUser: UserProfile | null;
  passportPoints: number;
  onOpenPassportModal: () => void;
  onOpenProfileModal?: () => void;
  onOpenAuthModal?: (mode?: AuthModalMode) => void;
  onOpenCommandCenter?: () => void;
  onOpenHelpModal?: () => void;
}

export const PushOverDrawer: React.FC<PushOverDrawerProps> = ({
  isOpen,
  onClose,
  activeView,
  onNavigate,
  authUser,
  passportPoints,
  onOpenPassportModal,
  onOpenProfileModal,
  onOpenAuthModal,
  onOpenCommandCenter,
  onOpenHelpModal,
}) => {
  const prefersReduced = useReducedMotion();

  const sections = [
    { id: 'home', label: 'الرئيسية', icon: Home },
    { id: 'map', label: 'الخريطة البيئية', icon: MapPin },
    { id: 'map-3d', label: 'مجسم تضاريس العراق 3D', icon: Box },
    { id: 'clinic', label: 'الصيدلية النباتية', icon: HeartHandshake },
    { id: 'store', label: 'متجر النباتات', icon: ShoppingBag },
    { id: 'workshops', label: 'الورشات والشهادات', icon: GraduationCap },
    { id: 'campaigns', label: 'الحملات التطوعية', icon: Users },
    { id: 'impact', label: 'لوحة الأثر والشفافية', icon: BarChart3 },
    { id: 'planting', label: 'التقويم الزراعي للتشجير', icon: Sprout },
    { id: 'atlas', label: 'أطلس تراث العراق', icon: BookOpen },
    { id: 'river-journey', label: 'رحلة قطرة ماء', icon: Droplets },
    { id: 'orchid-3d', label: 'الأوركيد التفاعلية 3D', icon: Sparkles },
  ];

  const handleDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    // Opening from right in RTL: dragging rightward (> +72px or velocity > +320) closes cleanly
    if (info.offset.x > 72 || info.velocity.x > 320) {
      onClose();
    }
  };

  const navigateAndClose = (id: string) => {
    onNavigate(id);
    onClose();
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-start font-arabic text-right"
          dir="rtl"
          role="dialog"
          aria-modal="true"
          aria-label="القائمة الجانبية والتصفح السريع"
        >
          {/* Dimmed backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#222238]/55 backdrop-blur-sm"
          />

          {/* Right-anchored RTL Push-Over Drawer Panel */}
          <motion.aside
            initial={prefersReduced ? { opacity: 0 } : { x: '100%' }}
            animate={{ x: 0, opacity: 1 }}
            exit={prefersReduced ? { opacity: 0 } : { x: '100%' }}
            transition={SPRING_DRAWER}
            drag={prefersReduced ? false : 'x'}
            dragConstraints={{ left: -24, right: 280 }}
            dragElastic={0.28}
            onDragEnd={handleDragEnd}
            className="relative z-10 w-[86vw] max-w-[330px] h-full bg-[#F7F1E7] border-l border-[#6B463B]/20 shadow-2xl flex flex-col overflow-hidden"
          >
            {/* Drawer Header */}
            <div className="bg-[#222238] text-[#F7F1E7] px-4 py-4 flex items-center justify-between border-b border-[#C66F50]/30 shrink-0">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-xl bg-[#62467D]/30 border border-[#B797D0]/30 flex items-center justify-center text-[#E5D7F4] font-black text-sm">
                  ن
                </span>
                <div>
                  <h2 className="text-sm font-black text-white leading-tight">دليل نَفَس الشامل</h2>
                  <p className="text-[10px] text-[#B797D0]">كل الأقسام، الجواز، والإعدادات</p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="إغلاق القائمة الجانبية"
                className="min-w-[44px] min-h-[44px] rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Drawer Content */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {/* User Identity & Passport Card */}
              {authUser ? (
                <div className="p-3.5 rounded-2xl bg-white border border-[#6B463B]/15 shadow-sm space-y-3">
                  <div className="flex items-center gap-3">
                    {authUser.avatarUrl && isSafeImageSrc(authUser.avatarUrl) ? (
                      <img
                        src={authUser.avatarUrl}
                        alt={authUser.fullName}
                        className="w-11 h-11 rounded-2xl object-cover border border-[#62467D]/30 shrink-0"
                      />
                    ) : (
                      <div className="w-11 h-11 rounded-2xl bg-[#62467D]/15 text-[#62467D] font-black text-base flex items-center justify-center shrink-0">
                        {authUser.fullName?.trim().charAt(0) || 'ن'}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-black text-[#222238] truncate">{authUser.fullName}</div>
                      <div className="text-[10px] text-[#6B463B] truncate">{authUser.email}</div>
                    </div>
                    <div className="px-2 py-1 rounded-xl bg-[#F7F1E7] border border-[#6B463B]/15 text-[10px] font-black text-[#62467D]">
                      <RollingNumber value={passportPoints} suffix=" ن" />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenPassportModal();
                      }}
                      className="min-h-[44px] px-3 py-2 rounded-xl bg-[#62467D]/10 hover:bg-[#62467D]/15 text-[#62467D] text-xs font-bold flex items-center justify-center gap-1.5"
                    >
                      <Award className="w-4 h-4" />
                      <span>جوازي والشهادات</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenProfileModal?.();
                      }}
                      className="min-h-[44px] px-3 py-2 rounded-xl bg-[#F7F1E7] hover:bg-white border border-[#6B463B]/20 text-[#222238] text-xs font-bold flex items-center justify-center gap-1.5"
                    >
                      <UserCircle className="w-4 h-4" />
                      <span>الملف الشخصي</span>
                    </button>
                  </div>

                  {authUser.mfaEnabled ? (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenAuthModal?.('mfa-enroll');
                      }}
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center justify-between"
                    >
                      <span className="flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4 text-emerald-700" />
                        <span>المصادقة الثنائية نشطة</span>
                      </span>
                      <span className="text-[10px] underline">إدارة</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenAuthModal?.('mfa-enroll');
                      }}
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs font-bold flex items-center justify-between"
                    >
                      <span className="flex items-center gap-1.5">
                        <ShieldAlert className="w-4 h-4 text-amber-700" />
                        <span>تفعيل حماية الحساب (MFA)</span>
                      </span>
                      <span className="text-[10px] px-2 py-0.5 rounded bg-amber-200">تفعيل</span>
                    </button>
                  )}

                  {(authUser.role === 'super_admin' ||
                    authUser.role === 'moderator' ||
                    authUser.role === 'admin') &&
                    onOpenCommandCenter && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenCommandCenter();
                        }}
                        className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#222238] text-white text-xs font-black flex items-center justify-center gap-2 shadow-sm"
                      >
                        <ShieldCheck className="w-4 h-4 text-emerald-300" />
                        <span>مركز القيادة والرقابة البيئية</span>
                      </button>
                    )}
                </div>
              ) : (
                <div className="p-4 rounded-2xl bg-white border border-[#6B463B]/15 shadow-sm space-y-2.5 text-center">
                  <p className="text-xs font-bold text-[#222238]">
                    سجّل دخولك لحفظ شهاداتك التطوعية ونقاط الأثر البيئي
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenAuthModal?.('login');
                    }}
                    className="w-full min-h-[44px] py-2.5 rounded-xl bg-[#62467D] hover:bg-[#52386A] text-white text-xs font-black flex items-center justify-center gap-2"
                  >
                    <LogIn className="w-4 h-4" />
                    <span>تسجيل الدخول / إنشاء حساب</span>
                  </button>
                </div>
              )}

              {/* All App Sections */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-black text-[#6B463B] px-1 pb-1">
                  بوابات وأقسام المنصة
                </div>
                {sections.map((sec) => {
                  const Icon = sec.icon;
                  const isActive = activeView === sec.id;
                  return (
                    <motion.button
                      key={sec.id}
                      type="button"
                      whileTap={{ scale: 0.97 }}
                      transition={SPRING_SNAPPY}
                      onClick={() => navigateAndClose(sec.id)}
                      className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-2xl text-xs font-bold flex items-center gap-3 transition-colors ${
                        isActive
                          ? 'bg-[#62467D] text-white shadow-sm'
                          : 'bg-white/90 hover:bg-white text-[#222238] border border-[#6B463B]/12'
                      }`}
                    >
                      <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-[#62467D]'}`} />
                      <span className="truncate">{sec.label}</span>
                    </motion.button>
                  );
                })}
              </div>

              {/* Support & Sign Out Footer */}
              <div className="pt-2 border-t border-[#6B463B]/15 space-y-2">
                {onOpenHelpModal && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenHelpModal();
                    }}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-2xl bg-white border border-[#6B463B]/15 text-[#222238] text-xs font-bold flex items-center gap-2.5 hover:bg-[#F7F1E7]"
                  >
                    <HelpCircle className="w-4 h-4 text-[#62467D]" />
                    <span>مركز المساعدة والدعم الفني</span>
                  </button>
                )}

                {authUser && (
                  <button
                    type="button"
                    onClick={() => {
                      nafasAuth.signOut();
                      onClose();
                    }}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-2xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-800 text-xs font-bold flex items-center gap-2.5"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>تسجيل الخروج</span>
                  </button>
                )}
              </div>
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
};
