'use client';

import { RollingNumber } from '@/components/motion/MotionPrimitives';

import React, { useState, useEffect, useRef } from 'react';
import { useNafas } from '@/lib/store';
import { IssuedCertificate, UserRegistration } from '@/types';
import { IRAQ_GOVERNORATES } from '@/lib/constants';
import { nafasCampaigns } from '@/lib/campaigns/campaignService';
import { nafasAuth, AuthUser } from '@/lib/auth/authService';
import { isSafeImageSrc } from '@/lib/security/inputSanitizer';
import { nafasWorkshops } from '@/lib/workshops/workshopService';
import { WorkshopCertificate } from '@/types/workshops';
import { WorkshopCertificateCard } from '@/components/workshops/WorkshopCertificateCard';
import { ImpactRewardsPanel } from '@/components/passport/ImpactRewardsPanel';
import { getBotanicalRankProgress, nafasImpactRewards } from '@/lib/impact/impactRewardsService';
import { useDirectionalSlide, useErrorShake } from '@/lib/ui/motionHacks';
import { 
  UserCircle, 
  Award, 
  Clock, 
  Sprout, 
  ShieldCheck, 
  Lock, 
  Sparkles, 
  ChevronLeft,
  X,
  Calendar,
  MapPin,
  CheckCircle2,
  AlertCircle,
  Camera,
  Pencil,
  Trash2,
  Loader2,
  Gift,
  Trophy
} from 'lucide-react';

interface PassportProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectCertificate: (cert: IssuedCertificate) => void;
}

export const VolunteerPassport: React.FC<PassportProps> = ({
  isOpen,
  onClose,
  onSelectCertificate
}) => {
  const { passport, campaigns, userRegisteredCampaignIds, cancelCampaignRegistration, t } = useNafas();
  const [activeTab, setActiveTab] = useState<'overview' | 'rewards' | 'leaderboard' | 'registered' | 'certificates'>('overview');
  const [liveRegistrations, setLiveRegistrations] = useState<UserRegistration[]>([]);
  const [liveCertificates, setLiveCertificates] = useState<IssuedCertificate[]>([]);
  const [workshopCertificates, setWorkshopCertificates] = useState<WorkshopCertificate[]>([]);
  const [selectedWorkshopCert, setSelectedWorkshopCert] = useState<WorkshopCertificate | null>(null);
  const [loading, setLoading] = useState(false);
  const [authUser, setAuthUser] = useState<AuthUser | null>(() => nafasAuth.getCurrentUser());
  const [liveImpactPoints, setLiveImpactPoints] = useState<number>(() => nafasAuth.getCurrentUser()?.points ?? 0);

  // Inline Profile Edit Modal state
  const [isEditProfileOpen, setIsEditProfileOpen] = useState(false);
  const [editFullName, setEditFullName] = useState('');
  const [editGovernorateId, setEditGovernorateId] = useState('baghdad');
  const [pendingAvatarFile, setPendingAvatarFile] = useState<File | null>(null);
  const [avatarPreviewUrl, setAvatarPreviewUrl] = useState<string | null>(null);
  const [avatarRemoved, setAvatarRemoved] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileSuccessToast, setProfileSuccessToast] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { shakeClassName: profileShakeClass, shakeKey: profileShakeKey } = useErrorShake(profileError);
  const tabIdx = ['overview', 'rewards', 'leaderboard', 'registered', 'certificates'].indexOf(activeTab);
  const tabSlideClass = useDirectionalSlide(tabIdx >= 0 ? tabIdx : 0);

  useEffect(() => {
    setAuthUser(nafasAuth.getCurrentUser());
    const unsub = nafasAuth.onAuthStateChange((session) => {
      setAuthUser(session?.user || null);
    });
    return unsub;
  }, []);

  useEffect(() => {
    return () => {
      if (avatarPreviewUrl) {
        URL.revokeObjectURL(avatarPreviewUrl);
      }
    };
  }, [avatarPreviewUrl]);

  useEffect(() => {
    if (!profileSuccessToast) return;
    const timer = setTimeout(() => setProfileSuccessToast(null), 4000);
    return () => clearTimeout(timer);
  }, [profileSuccessToast]);

  const openProfileEditModal = () => {
    if (!authUser) return;
    if (avatarPreviewUrl) {
      URL.revokeObjectURL(avatarPreviewUrl);
    }
    setEditFullName(authUser.fullName || passport.userName || '');
    setEditGovernorateId(authUser.governorateId || passport.governorateId || 'baghdad');
    setPendingAvatarFile(null);
    setAvatarPreviewUrl(null);
    setAvatarRemoved(false);
    setProfileError(null);
    setIsEditProfileOpen(true);
  };

  const closeProfileEditModal = () => {
    if (savingProfile) return;
    if (avatarPreviewUrl) {
      URL.revokeObjectURL(avatarPreviewUrl);
    }
    setAvatarPreviewUrl(null);
    setPendingAvatarFile(null);
    setAvatarRemoved(false);
    setProfileError(null);
    setIsEditProfileOpen(false);
  };

  const handleAvatarFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setProfileError(null);
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setProfileError('يرجى اختيار صورة بصيغة JPEG أو PNG أو WebP فقط.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setProfileError('حجم الصورة يجب أن لا يتجاوز 5 ميغابايت.');
      return;
    }
    if (avatarPreviewUrl) {
      URL.revokeObjectURL(avatarPreviewUrl);
    }
    setPendingAvatarFile(file);
    setAvatarPreviewUrl(URL.createObjectURL(file));
    setAvatarRemoved(false);
    e.target.value = '';
  };

  const handleRemoveAvatar = () => {
    if (avatarPreviewUrl) {
      URL.revokeObjectURL(avatarPreviewUrl);
    }
    setPendingAvatarFile(null);
    setAvatarPreviewUrl(null);
    setAvatarRemoved(true);
    setProfileError(null);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUser) return;

    const cleanedName = editFullName.replace(/\s+/g, ' ').trim();
    if (cleanedName.length < 3 || cleanedName.length > 80) {
      setProfileError('يجب أن يتراوح الاسم الكامل بين 3 و 80 حرفاً.');
      return;
    }

    const validGov = IRAQ_GOVERNORATES.some((g) => g.id === editGovernorateId);
    if (!validGov) {
      setProfileError('يرجى اختيار محافظة صالحة.');
      return;
    }

    setProfileError(null);
    setSavingProfile(true);
    try {
      let uploadedAvatarUrl: string | undefined;
      if (pendingAvatarFile) {
        setUploadingAvatar(true);
        uploadedAvatarUrl = await nafasAuth.uploadProfileAvatar(pendingAvatarFile);
        setUploadingAvatar(false);
      }

      await nafasAuth.updateProfileDetails({
        fullName: cleanedName,
        governorate: editGovernorateId,
        ...(avatarRemoved
          ? { avatarUrl: null }
          : uploadedAvatarUrl
            ? { avatarUrl: uploadedAvatarUrl }
            : {}),
      });

      if (avatarPreviewUrl) {
        URL.revokeObjectURL(avatarPreviewUrl);
      }
      setAvatarPreviewUrl(null);
      setPendingAvatarFile(null);
      setAvatarRemoved(false);
      setIsEditProfileOpen(false);
      setProfileSuccessToast('تم حفظ التغييرات وتحديث ملفك الشخصي بنجاح.');
    } catch (err) {
      setUploadingAvatar(false);
      setProfileError(err instanceof Error ? err.message : 'تعذر حفظ التغييرات، يرجى المحاولة مجدداً.');
    } finally {
      setSavingProfile(false);
    }
  };

  useEffect(() => {
    if (isOpen && nafasAuth.isAuthenticated()) {
      setLoading(true);
      Promise.all([
        nafasCampaigns.getUserRegistrations(),
        nafasCampaigns.getUserCertificates(),
        nafasWorkshops.getMyWorkshopCertificates(),
        nafasImpactRewards.getMyLivePoints(authUser?.points ?? 0)
      ]).then(([regs, certs, wCerts, pts]) => {
        if (regs) setLiveRegistrations(regs);
        if (certs && certs.length > 0) setLiveCertificates(certs);
        if (wCerts) setWorkshopCertificates(wCerts);
        if (typeof pts === 'number') setLiveImpactPoints(pts);
      }).catch(err => {
        console.warn('Passport sync notice:', err);
      }).finally(() => {
        setLoading(false);
      });
    }
  }, [isOpen]);

  if (!isOpen) return null;

  // Registered upcoming campaigns
  const upcomingRegisteredCampaigns = campaigns.filter(c => 
    userRegisteredCampaignIds.includes(c.id)
  );

  // Use live certificates if available, otherwise store certificates
  const displayCertificates = liveCertificates.length > 0 ? liveCertificates : passport.certificates;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-[#222238]/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div 
        className="nafas-dialog-enter relative bg-[#F7F1E7] w-full max-w-3xl rounded-3xl shadow-2xl border border-[#6B463B]/20 overflow-hidden text-right font-arabic"
        role="dialog"
        aria-modal="true"
      >
        {/* Header */}
        <div className="bg-[#222238] text-[#F7F1E7] px-6 py-4 flex items-center justify-between border-b border-[#C66F50]/30">
          <button
            onClick={onClose}
            className="p-1 rounded-full hover:bg-white/10 text-white transition-colors"
            aria-label="إغلاق"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-2">
            <span className="font-black text-lg text-white">
              جواز نَفَس التطوعي — السجل البيئي الموثّق
            </span>
            <UserCircle className="w-6 h-6 text-emerald-400" />
          </div>
        </div>

        {/* Tab Switcher */}
        <div className="flex items-center overflow-x-auto border-b border-nafas-reed/15 bg-nafas-sand/50 px-6 pt-3 text-xs font-bold gap-3 whitespace-nowrap">
          <button
            onClick={() => setActiveTab('overview')}
            className={`pb-3 px-2 border-b-2 transition-all ${
              activeTab === 'overview'
                ? 'border-nafas-blue text-nafas-blue'
                : 'border-transparent text-nafas-neutral-slate hover:text-nafas-silt'
            }`}
          >
            نظرة عامة والرتبة
          </button>

          <button
            onClick={() => setActiveTab('rewards')}
            className={`pb-3 px-2 border-b-2 transition-all flex items-center gap-1.5 ${
              activeTab === 'rewards'
                ? 'border-[#113830] text-[#113830]'
                : 'border-transparent text-nafas-neutral-slate hover:text-nafas-silt'
            }`}
          >
            <Gift className="w-3.5 h-3.5 text-[#B6934C]" />
            <span>استبدال النقاط</span>
          </button>

          <button
            onClick={() => setActiveTab('leaderboard')}
            className={`pb-3 px-2 border-b-2 transition-all flex items-center gap-1.5 ${
              activeTab === 'leaderboard'
                ? 'border-[#113830] text-[#113830]'
                : 'border-transparent text-nafas-neutral-slate hover:text-nafas-silt'
            }`}
          >
            <Trophy className="w-3.5 h-3.5 text-[#B6934C]" />
            <span>لوحة شرف المحافظات</span>
          </button>

          <button
            onClick={() => setActiveTab('registered')}
            className={`pb-3 px-2 border-b-2 transition-all flex items-center gap-1.5 ${
              activeTab === 'registered'
                ? 'border-nafas-blue text-nafas-blue'
                : 'border-transparent text-nafas-neutral-slate hover:text-nafas-silt'
            }`}
          >
            <span>الحملات المسجلة القادمة</span>
            <span className="bg-nafas-blue/10 text-nafas-blue px-2 py-0.5 rounded-full text-[10px]">
              {upcomingRegisteredCampaigns.length}
            </span>
          </button>

          <button
            onClick={() => setActiveTab('certificates')}
            className={`pb-3 px-2 border-b-2 transition-all flex items-center gap-1.5 ${
              activeTab === 'certificates'
                ? 'border-nafas-blue text-nafas-blue'
                : 'border-transparent text-nafas-neutral-slate hover:text-nafas-silt'
            }`}
          >
            <span>الشهادات ووثائق الأثر</span>
            <span className="bg-purple-100 text-purple-800 px-2 py-0.5 rounded-full text-[10px]">
              {displayCertificates.length}
            </span>
          </button>
        </div>

        {/* Body */}
        <div key={activeTab} className={`p-6 sm:p-8 space-y-6 max-h-[80vh] overflow-y-auto text-xs ${tabSlideClass}`}>
          
          {/* TAB 1: OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {profileSuccessToast && (
                <div
                  role="status"
                  className="nafas-toast-float p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 flex items-center justify-between gap-3 shadow-sm"
                >
                  <div className="flex items-center gap-2 font-bold text-xs">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>{profileSuccessToast}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setProfileSuccessToast(null)}
                    className="p-1 rounded-lg hover:bg-emerald-100 text-emerald-700"
                    aria-label="إغلاق الإشعار"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Identity Card */}
              {(() => {
                const displayName = authUser?.fullName || passport.userName;
                const activeGovId = authUser?.governorateId || passport.governorateId;
                const govLabel = IRAQ_GOVERNORATES.find((g) => g.id === activeGovId)?.nameAr;

                return (
                  <div className="p-6 rounded-3xl bg-gradient-to-r from-nafas-sand via-white to-nafas-sand border border-nafas-reed/15 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-6">
                    <div className="flex flex-col sm:flex-row items-center gap-4 text-center sm:text-right">
                      <button
                        type="button"
                        onClick={authUser ? openProfileEditModal : undefined}
                        disabled={!authUser}
                        title={authUser ? 'تغيير الصورة وتعديل الملف الشخصي' : undefined}
                        className={`relative group shrink-0 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-nafas-blue focus-visible:ring-offset-2 ${
                          authUser ? 'cursor-pointer' : 'cursor-default'
                        }`}
                      >
                        {authUser?.avatarUrl && isSafeImageSrc(authUser.avatarUrl) ? (
                          <img
                            src={authUser.avatarUrl}
                            alt={displayName}
                            className="object-cover rounded-2xl w-20 h-20 shadow-md border-2 border-nafas-blue"
                          />
                        ) : (
                          <div className="w-20 h-20 rounded-2xl bg-nafas-silt text-white flex items-center justify-center font-black text-2xl shadow-md border-2 border-nafas-blue">
                            {displayName?.trim().charAt(0) || 'ن'}
                          </div>
                        )}
                        {authUser && (
                          <span
                            className={`absolute -bottom-1.5 -left-1.5 flex items-center gap-1 rounded-xl border border-white shadow-md transition-transform group-hover:scale-105 ${
                              authUser.avatarUrl
                                ? 'bg-nafas-blue text-white p-1.5'
                                : 'bg-nafas-blue text-white px-2 py-1 text-[10px] font-bold'
                            }`}
                          >
                            <Camera className="w-3.5 h-3.5" />
                            {!authUser.avatarUrl && <span>تغيير الصورة</span>}
                          </span>
                        )}
                      </button>

                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5">
                          <h3 className="text-xl font-black text-nafas-silt">
                            {displayName}
                          </h3>
                          {authUser && (
                            <button
                              type="button"
                              onClick={openProfileEditModal}
                              className="px-2.5 py-1 rounded-xl border border-nafas-blue/30 bg-white hover:bg-nafas-misty/40 text-nafas-blue text-[11px] font-bold flex items-center gap-1 transition-colors shadow-xs"
                            >
                              <Pencil className="w-3 h-3" />
                              <span>تعديل الملف الشخصي</span>
                            </button>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 text-xs text-nafas-neutral-slate">
                          <span className="bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded font-bold">
                            متطوع بيئي موثّق
                          </span>
                          {govLabel && (
                            <span className="flex items-center gap-1 bg-nafas-ivory px-2 py-0.5 rounded border border-nafas-reed/20 text-[11px] font-bold text-nafas-silt">
                              <MapPin className="w-3 h-3 text-nafas-blue" />
                              {govLabel}
                            </span>
                          )}
                          {passport.userPhoneMasked && (
                            <span className="flex items-center gap-1 font-mono text-[11px] text-gray-500">
                              <Lock className="w-3 h-3 text-nafas-blue" />
                              {passport.userPhoneMasked}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Impact Points Counter */}
                    <div className="text-center bg-nafas-ivory px-5 py-3 rounded-2xl border border-nafas-reed/15 shadow-sm">
                      <span className="text-xs text-nafas-neutral-slate font-bold block">
                        رصيد نقاط الأثر (الموثقة)
                      </span>
                      <span className="text-3xl font-black font-mono text-nafas-blue">
                        <RollingNumber value={liveImpactPoints} />
                      </span>
                      <span className="text-[10px] text-emerald-800 block mt-0.5 font-bold">
                        {getBotanicalRankProgress(liveImpactPoints).currentRank.emoji}{' '}
                        {getBotanicalRankProgress(liveImpactPoints).currentRank.titleAr}
                      </span>
                    </div>
                  </div>
                );
              })()}

              {/* Living Botanical Ranks, Animated Progress Bar & How to Earn Points */}
              <ImpactRewardsPanel
                initialPoints={liveImpactPoints}
                mode="rank_summary_only"
                onPointsUpdated={setLiveImpactPoints}
                onOpenRewardsTab={() => setActiveTab('rewards')}
              />

              {/* 4 Core Quantitative Metrics */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div className="bg-nafas-sand p-4 rounded-2xl border border-nafas-reed/15 text-center">
                  <Clock className="w-5 h-5 text-nafas-blue mx-auto mb-1.5" />
                  <div className="text-2xl font-black font-mono text-nafas-silt">
                    <RollingNumber value={passport.verifiedHours} />
                  </div>
                  <div className="text-xs text-nafas-neutral-slate mt-0.5 font-medium">
                    ساعة تطوع معتمدة
                  </div>
                </div>

                <div className="bg-nafas-sand p-4 rounded-2xl border border-nafas-reed/15 text-center">
                  <Award className="w-5 h-5 text-purple-600 mx-auto mb-1.5" />
                  <div className="text-2xl font-black font-mono text-nafas-silt">
                    <RollingNumber value={passport.completedCampaignsCount} />
                  </div>
                  <div className="text-xs text-nafas-neutral-slate mt-0.5 font-medium">
                    حملات مكتملة
                  </div>
                </div>

                <div className="bg-nafas-sand p-4 rounded-2xl border border-nafas-reed/15 text-center">
                  <Sprout className="w-5 h-5 text-emerald-600 mx-auto mb-1.5" />
                  <div className="text-2xl font-black font-mono text-nafas-blue">
                    <RollingNumber value={passport.treesPlantedCount} />
                  </div>
                  <div className="text-xs text-nafas-neutral-slate mt-0.5 font-medium">
                    شتلة مغروسة
                  </div>
                </div>

                <div className="bg-nafas-sand p-4 rounded-2xl border border-nafas-reed/15 text-center">
                  <ShieldCheck className="w-5 h-5 text-blue-600 mx-auto mb-1.5" />
                  <div className="text-2xl font-black font-mono text-nafas-silt">
                    <RollingNumber value={passport.verifiedReportsCount} />
                  </div>
                  <div className="text-xs text-nafas-neutral-slate mt-0.5 font-medium">
                    بلاغات تمت معالجتها
                  </div>
                </div>
              </div>

              {/* Earned Badges */}
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-sm font-bold text-nafas-silt">
                  <Sparkles className="w-4 h-4 text-amber-500" />
                  <span>الأوسمة البيئية المكتسبة</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {passport.badges.map(b => (
                    <div key={b.id} className="p-3.5 rounded-2xl bg-nafas-sand border border-nafas-reed/15 flex items-center gap-3 shadow-sm">
                      <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0 border border-amber-200">
                        <Award className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="font-bold text-xs text-nafas-silt">{b.nameAr}</div>
                        <div className="text-[10px] text-nafas-neutral-slate font-arabic">منذ {b.earnedDate}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Anti-Farming & Transparency Note */}
              <div className="p-4 rounded-2xl bg-gray-50 border border-nafas-reed/30 text-xs text-nafas-neutral-slate space-y-1">
                <div className="font-bold text-nafas-silt flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-nafas-blue" />
                  <span>نزاهة السجل التطوعي والوثائق الرسمية</span>
                </div>
                <p className="leading-relaxed">
                  تُسجل ساعات التطوع والشهادات حصرياً بعد الحضور الميداني المعتمد عبر رمز التحقق الميداني اللحظي. لا تُمنح أي ساعات لمجرد التسجيل، لضمان أعلى معايير النزاهة والمصداقية البيئية في العراق.
                </p>
              </div>
            </div>
          )}

          {/* TAB: REWARDS REDEMPTION */}
          {activeTab === 'rewards' && (
            <ImpactRewardsPanel
              initialPoints={liveImpactPoints}
              mode="rewards_only"
              onPointsUpdated={setLiveImpactPoints}
            />
          )}

          {/* TAB: GOVERNORATE LEADERBOARD */}
          {activeTab === 'leaderboard' && (
            <ImpactRewardsPanel
              initialPoints={liveImpactPoints}
              mode="leaderboard_only"
            />
          )}

          {/* TAB 2: REGISTERED UPCOMING CAMPAIGNS */}
          {activeTab === 'registered' && (
            <div className="space-y-4">
              <div className="text-xs text-nafas-neutral-slate">
                قائمة الحملات الميدانية التي قمت بحجز مقعد فيها. يرجى التواجد في الموعد المحدد عند نقطة التجمع.
              </div>

              {upcomingRegisteredCampaigns.length === 0 ? (
                <div className="p-10 text-center bg-nafas-sand rounded-3xl border border-nafas-reed/15 space-y-3">
                  <Calendar className="w-10 h-10 text-gray-400 mx-auto" />
                  <div className="font-bold text-sm text-nafas-silt">لا توجد حملات مسجلة حالياً</div>
                  <p className="text-xs text-nafas-neutral-slate max-w-sm mx-auto">
                    تصفح قسم الحملات التطوعية وانضم إلى المبادرات الميدانية في محافظتك لخدمة بيئة العراق.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {upcomingRegisteredCampaigns.map(camp => (
                    <div 
                      key={camp.id}
                      className="p-5 rounded-2xl bg-nafas-sand border border-nafas-reed/15 shadow-sm space-y-3"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-nafas-reed/10 pb-2">
                        <div className="space-y-1">
                          <span className="text-[10px] font-bold text-nafas-blue bg-nafas-blue/10 px-2 py-0.5 rounded">
                            حملة مؤكدة
                          </span>
                          <h4 className="text-sm font-bold text-nafas-silt">
                            {camp.titleAr}
                          </h4>
                        </div>
                        <button
                          onClick={() => cancelCampaignRegistration(camp.id)}
                          className="text-xs font-bold text-red-600 hover:text-red-800 self-start sm:self-auto"
                        >
                          إلغاء الحجز
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-nafas-neutral-slate">
                        <div className="flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5 text-nafas-blue" />
                          <span>{camp.date} ({camp.startTime})</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-nafas-blue" />
                          <span className="truncate">{camp.meetingArea}</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: CERTIFICATES & DIGITAL SEALS */}
          {activeTab === 'certificates' && (
            <div className="space-y-4">
              <div className="text-xs text-nafas-neutral-slate">
                الشهادات الممنوحة لك رسمياً بعد تأكيد حضورك الميداني وإتمام متطلبات الحملة. تحتوي كل شهادة على بصمة رقمية ورمز QR فريد.
              </div>

              {displayCertificates.length === 0 && workshopCertificates.length === 0 ? (
                <div className="p-10 text-center bg-nafas-sand rounded-3xl border border-nafas-reed/15 space-y-3">
                  <Award className="w-10 h-10 text-gray-400 mx-auto" />
                  <div className="font-bold text-sm text-nafas-silt">لا توجد شهادات صادرة بعد</div>
                  <p className="text-xs text-nafas-neutral-slate max-w-sm mx-auto">
                    احضر الحملات الميدانية أو الورشات التدريبية لاستلام وثائق مشاركتك الرسمية.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {workshopCertificates.map(wCert => (
                    <div
                      key={wCert.id}
                      onClick={() => setSelectedWorkshopCert(wCert)}
                      className="p-4 rounded-2xl bg-[#F7F1E7] border border-[#B797D0]/50 hover:border-[#62467D] transition-all flex items-center justify-between cursor-pointer group shadow-sm"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-mono font-bold text-[#62467D] bg-white px-2 py-0.5 rounded border border-[#B797D0]/40">
                            {wCert.verificationCode}
                          </span>
                          <span className="font-bold text-sm text-nafas-silt group-hover:text-[#62467D] transition-colors">
                            {wCert.workshopTitle}
                          </span>
                        </div>
                        <div className="text-xs text-nafas-neutral-slate">
                          ورشة تدريبية ({wCert.durationLabel}) • تاريخ الإصدار: {wCert.issueDate}
                        </div>
                      </div>

                      <div className="text-xs font-bold text-[#62467D] flex items-center gap-1 group-hover:underline">
                        <span>عرض وتحميل</span>
                        <ChevronLeft className="w-4 h-4" />
                      </div>
                    </div>
                  ))}
                  {displayCertificates.map(cert => (
                    <div
                      key={cert.id}
                      onClick={() => onSelectCertificate(cert)}
                      className="p-4 rounded-2xl bg-nafas-sand border border-nafas-reed/15 hover:border-nafas-blue transition-all flex items-center justify-between cursor-pointer group shadow-sm"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-mono font-bold text-nafas-blue bg-nafas-blue/10 px-2 py-0.5 rounded">
                            {cert.verificationCode}
                          </span>
                          <span className="font-bold text-sm text-nafas-silt group-hover:text-nafas-blue transition-colors">
                            {cert.campaignTitle}
                          </span>
                        </div>
                        <div className="text-xs text-nafas-neutral-slate">
                          {cert.hoursAwarded} ساعات موثقة • تاريخ الإصدار: {cert.issueDate} • المحافظة: {cert.governorate}
                        </div>
                      </div>

                      <div className="text-xs font-bold text-nafas-blue flex items-center gap-1 group-hover:underline">
                        <span>عرض الوثيقة</span>
                        <ChevronLeft className="w-4 h-4" />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

        </div>
      </div>
      <WorkshopCertificateCard
        certificate={selectedWorkshopCert}
        onClose={() => setSelectedWorkshopCert(null)}
      />

      {/* Inline Profile Edit Modal */}
      {isEditProfileOpen && authUser && (
        <div
          className="fixed inset-0 z-[60] bg-nafas-silt/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-profile-title"
        >
          <div className="bg-nafas-ivory w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl border border-nafas-reed/25 shadow-2xl overflow-hidden text-right font-arabic animate-in fade-in zoom-in-95">
            <div className="bg-nafas-silt text-white px-5 py-4 flex items-center justify-between border-b border-white/10">
              <button
                type="button"
                onClick={closeProfileEditModal}
                disabled={savingProfile}
                className="p-1.5 rounded-full hover:bg-white/10 text-white transition-colors disabled:opacity-50"
                aria-label="إغلاق نافذة تعديل الملف الشخصي"
              >
                <X className="w-4 h-4" />
              </button>
              <h4 id="edit-profile-title" className="font-black text-base">
                تعديل الملف الشخصي
              </h4>
            </div>

            <form onSubmit={handleSaveProfile} className="p-5 sm:p-6 space-y-5 max-h-[82vh] overflow-y-auto text-xs">
              {profileError && (
                <div
                  key={profileShakeKey}
                  className={`p-3 rounded-2xl bg-red-50 border border-red-300 text-red-800 flex items-center gap-2 font-bold ${profileShakeClass}`}
                >
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                  <span>{profileError}</span>
                </div>
              )}

              {/* Avatar Upload / Preview / Remove */}
              {(() => {
                const candidateAvatar = avatarRemoved
                  ? null
                  : avatarPreviewUrl || authUser.avatarUrl || null;
                const effectiveAvatar =
                  candidateAvatar && isSafeImageSrc(candidateAvatar) ? candidateAvatar : null;
                const initialChar = (editFullName || authUser.fullName || 'ن').trim().charAt(0) || 'ن';

                return (
                  <div className="flex flex-col items-center gap-3 p-4 rounded-2xl bg-nafas-sand/70 border border-nafas-reed/15">
                    <div className="relative">
                      {effectiveAvatar ? (
                        <img
                          src={effectiveAvatar}
                          alt={editFullName || authUser.fullName}
                          className="w-20 h-20 rounded-2xl object-cover border-2 border-nafas-blue shadow-md"
                        />
                      ) : (
                        <div className="w-20 h-20 rounded-2xl bg-nafas-silt text-white flex items-center justify-center font-black text-2xl border-2 border-nafas-blue shadow-md">
                          {initialChar}
                        </div>
                      )}
                      {uploadingAvatar && (
                        <div className="absolute inset-0 rounded-2xl bg-nafas-silt/70 flex items-center justify-center">
                          <Loader2 className="w-6 h-6 text-white animate-spin" />
                        </div>
                      )}
                    </div>

                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleAvatarFileChange}
                      className="hidden"
                    />

                    <div className="flex flex-wrap items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={savingProfile}
                        className="px-3 py-1.5 rounded-xl bg-nafas-blue hover:bg-nafas-blue-dark text-white font-bold flex items-center gap-1.5 transition-colors disabled:opacity-50"
                      >
                        <Camera className="w-3.5 h-3.5" />
                        <span>{effectiveAvatar ? 'تغيير الصورة' : 'رفع صورة'}</span>
                      </button>

                      {effectiveAvatar && (
                        <button
                          type="button"
                          onClick={handleRemoveAvatar}
                          disabled={savingProfile}
                          className="px-3 py-1.5 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 font-bold flex items-center gap-1.5 transition-colors disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>إزالة الصورة</span>
                        </button>
                      )}
                    </div>
                    <p className="text-[11px] text-nafas-neutral-slate text-center">
                      JPEG أو PNG أو WebP — تُقص وتُضغط تلقائياً لحماية خصوصيتك.
                    </p>
                  </div>
                );
              })()}

              {/* Full Name */}
              <div className="space-y-1.5">
                <label htmlFor="passport-edit-fullname" className="block font-bold text-nafas-silt">
                  الاسم الكامل
                </label>
                <input
                  id="passport-edit-fullname"
                  type="text"
                  value={editFullName}
                  onChange={(e) => setEditFullName(e.target.value)}
                  minLength={3}
                  maxLength={80}
                  required
                  disabled={savingProfile}
                  placeholder="أدخل اسمك الكامل (3 إلى 80 حرفاً)"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-nafas-reed/30 bg-white text-nafas-silt font-medium focus:outline-none focus:ring-2 focus:ring-nafas-blue disabled:opacity-50"
                />
                <p className="text-[11px] text-nafas-neutral-slate leading-relaxed">
                  ملاحظة: ستعتمد الشهادات التطوعية والتدريبية الصادرة مستقبلاً هذا الاسم المحدّث.
                </p>
              </div>

              {/* Governorate */}
              <div className="space-y-1.5">
                <label htmlFor="passport-edit-governorate" className="block font-bold text-nafas-silt">
                  المحافظة
                </label>
                <select
                  id="passport-edit-governorate"
                  value={editGovernorateId}
                  onChange={(e) => setEditGovernorateId(e.target.value)}
                  disabled={savingProfile}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-nafas-reed/30 bg-white text-nafas-silt font-medium focus:outline-none focus:ring-2 focus:ring-nafas-blue disabled:opacity-50"
                >
                  {IRAQ_GOVERNORATES.map((gov) => (
                    <option key={gov.id} value={gov.id}>
                      {gov.nameAr}
                    </option>
                  ))}
                </select>
              </div>

              {/* Actions */}
              <div className="flex items-center gap-2.5 pt-2">
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-nafas-blue hover:bg-nafas-blue-dark text-white font-bold flex items-center justify-center gap-2 shadow-sm transition-colors disabled:opacity-50"
                >
                  {savingProfile && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{savingProfile ? 'جارٍ الحفظ...' : 'حفظ التغييرات'}</span>
                </button>
                <button
                  type="button"
                  onClick={closeProfileEditModal}
                  disabled={savingProfile}
                  className="py-2.5 px-4 rounded-xl border border-nafas-reed/30 bg-white hover:bg-nafas-sand text-nafas-silt font-bold transition-colors disabled:opacity-50"
                >
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
