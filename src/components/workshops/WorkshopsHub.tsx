'use client';

import {
  NafasSkeleton,
  CelebrationBurst,
} from '@/components/motion/MotionPrimitives';

import React, { useEffect, useState } from 'react';
import {
  Award,
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  Eye,
  EyeOff,
  GraduationCap,
  KeyRound,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  UserCheck,
  AlertTriangle,
} from 'lucide-react';
import { nafasAuth } from '@/lib/auth/authService';
import { nafasWorkshops } from '@/lib/workshops/workshopService';
import { sanitizeAndTrim, sanitizeTextInput } from '@/lib/security/inputSanitizer';
import { WorkshopCertificate, WorkshopRecord } from '@/types/workshops';
import { WorkshopCertificateCard } from './WorkshopCertificateCard';
import { useErrorShake } from '@/lib/ui/motionHacks';
import { OrchidMotif } from '@/components/brand/OrchidMotif';

interface WorkshopsHubProps {
  onRequireAuth: (
    action: () => void,
    defaultMode?: 'login' | 'register',
    noticeMessage?: string
  ) => void;
  onNavigateToVerify: (code: string) => void;
}

export const WorkshopsHub: React.FC<WorkshopsHubProps> = ({
  onRequireAuth,
  onNavigateToVerify,
}) => {
  const [workshops, setWorkshops] = useState<WorkshopRecord[]>([]);
  const [myCertificates, setMyCertificates] = useState<WorkshopCertificate[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  // Claim Form State
  const [selectedWorkshopId, setSelectedWorkshopId] = useState('');
  const [participantName, setParticipantName] = useState('');
  const [accessCode, setAccessCode] = useState('');
  const [showAccessCode, setShowAccessCode] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [claimError, setClaimError] = useState<string | null>(null);
  const [claimInfo, setClaimInfo] = useState<string | null>(null);
  const [activeCertificate, setActiveCertificate] = useState<WorkshopCertificate | null>(null);

  // Quick Verify State
  const [verifyInput, setVerifyInput] = useState('');
  const { shakeClassName: claimShakeClass, shakeKey: claimShakeKey } = useErrorShake(claimError);

  const loadData = async () => {
    setLoading(true);
    try {
      const list = await nafasWorkshops.listPublicWorkshops();
      setWorkshops(list);
      if (list.length > 0 && !selectedWorkshopId) {
        setSelectedWorkshopId(list[0].id);
      }
      if (nafasAuth.isAuthenticated()) {
        const certs = await nafasWorkshops.getMyWorkshopCertificates();
        setMyCertificates(certs);
      } else {
        setMyCertificates([]);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
    const unsub = nafasAuth.onAuthStateChange((session) => {
      const authed = Boolean(session?.user);
      setIsAuthenticated(authed);
      if (
        session?.user?.fullName &&
        !participantName &&
        /^[A-Za-z][A-Za-z\s'.-]{2,79}$/.test(session.user.fullName.trim())
      ) {
        setParticipantName(session.user.fullName.trim());
      }
      if (authed) {
        nafasWorkshops
          .getMyWorkshopCertificates()
          .then(setMyCertificates)
          .catch(() => {});
      } else {
        setMyCertificates([]);
      }
    });
    return unsub;
  }, []);

  const existingCertForSelected = myCertificates.find(
    (c) => c.workshopId === selectedWorkshopId
  );

  const handleClaimSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setClaimError(null);
    setClaimInfo(null);

    if (!nafasAuth.isAuthenticated()) {
      onRequireAuth(
        () => {},
        'login',
        'يرجى تسجيل الدخول بحسابك في نَفَس لإصدار وحفظ شهادة الورشة في جوازك الرقمي.'
      );
      return;
    }

    if (existingCertForSelected) {
      setClaimInfo('لقد قمت بإصدار شهادتك لهذه الورشة مسبقاً — يُسمح بشهادة واحدة فقط لكل مشارك');
      setActiveCertificate(existingCertForSelected);
      return;
    }

    const cleanName = sanitizeAndTrim(participantName, 80);
    const cleanCode = accessCode.trim().toUpperCase();

    if (!selectedWorkshopId) {
      setClaimError('يرجى اختيار الورشة التدريبية أولاً.');
      return;
    }
    if (cleanName.length < 3 || cleanName.length > 80 || !/^[A-Za-z][A-Za-z\s'.-]{2,79}$/.test(cleanName)) {
      setClaimError('يرجى كتابة الاسم الكامل باللغة الإنجليزية (من 3 إلى 80 حرفاً، أحرف لاتينية فقط).');
      return;
    }
    if (cleanCode.length < 4) {
      setClaimError('يرجى إدخال الكلمة السرية الصحيحة للورشة.');
      return;
    }

    setClaiming(true);
    try {
      const res = await nafasWorkshops.claimCertificate(selectedWorkshopId, cleanCode, cleanName);
      if (res.alreadyIssued) {
        setClaimInfo(
          res.message || 'لقد قمت بإصدار شهادتك لهذه الورشة مسبقاً — يُسمح بشهادة واحدة فقط لكل مشارك'
        );
      }
      setActiveCertificate(res.certificate);
      setAccessCode('');
      setShowAccessCode(false);
      const refreshed = await nafasWorkshops.getMyWorkshopCertificates();
      setMyCertificates(refreshed);
    } catch (err: any) {
      setClaimError(err?.message || 'تعذّر إصدار الشهادة. تأكد من صحة الكلمة السرية للورشة.');
    } finally {
      setClaiming(false);
    }
  };

  const handleQuickVerify = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = verifyInput.trim().toUpperCase();
    if (!clean) return;
    onNavigateToVerify(clean);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-8 font-arabic text-right" dir="rtl">
      {/* Top 2-Column Layout: Active Workshops + Claim Certificate */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Active Workshops List */}
        <div className="lg:col-span-7 space-y-4">
          <div className="bg-nafas-ivory rounded-3xl p-5 sm:p-6 border border-nafas-reed/20 shadow-sm space-y-4">
            <div className="flex items-center justify-between border-b border-nafas-reed/15 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-[#62467D]/10 text-[#62467D] flex items-center justify-center">
                  <GraduationCap className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-black text-nafas-silt">الورشات التدريبية المعتمدة</h2>
                  <p className="text-xs text-nafas-neutral-slate">
                    ورشات نَفَس التفاعلية أونلاين بشهادات أكاديمية موثقة برمز QR
                  </p>
                </div>
              </div>
              <span className="text-xs font-bold px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                {workshops.length} متاحة
              </span>
            </div>

            {loading ? (
              <NafasSkeleton variant="row" count={2} />
            ) : workshops.length === 0 ? (
              <div className="p-8 rounded-2xl bg-nafas-sand/50 border border-dashed border-nafas-reed/30 text-center space-y-2">
                <Sparkles className="w-8 h-8 text-[#62467D] mx-auto" />
                <p className="text-sm font-bold text-nafas-silt">لا توجد ورشات نشطة في هذه اللحظة</p>
                <p className="text-xs text-nafas-neutral-slate">
                  يُعلن عن مواعيد الورشات القادمة وروابط التليجرام هنا فور اعتمادها من فريق التدريب.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {workshops.map((w) => {
                  const isSelected = selectedWorkshopId === w.id;
                  return (
                    <div
                      key={w.id}
                      className={`p-4 sm:p-5 rounded-2xl border transition-all space-y-3 ${
                        isSelected
                          ? 'bg-[#F7F1E7] border-[#62467D] shadow-sm'
                          : 'bg-white border-nafas-reed/20 hover:border-[#62467D]/50'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-[#62467D]/10 text-[#62467D]">
                              {w.deliveryMode}
                            </span>
                            <span className="text-[11px] font-mono text-nafas-neutral-slate">
                              {w.id}
                            </span>
                          </div>
                          <h3 className="text-base font-black text-nafas-silt">{w.titleAr}</h3>
                        </div>

                        <button
                          type="button"
                          onClick={() => setSelectedWorkshopId(w.id)}
                          className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                            isSelected
                              ? 'bg-[#62467D] text-white'
                              : 'bg-nafas-sand text-nafas-silt hover:bg-[#62467D]/10'
                          }`}
                        >
                          {isSelected ? 'محددة لاستلام الشهادة ✓' : 'اختر هذه الورشة'}
                        </button>
                      </div>

                      {w.descriptionAr && (
                        <p className="text-xs text-nafas-neutral-slate leading-relaxed">
                          {w.descriptionAr}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-4 text-xs text-nafas-silt/80 pt-1">
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5 text-[#C66F50]" />
                          {w.workshopDate}
                        </span>
                        <span className="flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-[#62467D]" />
                          {w.durationLabel}
                        </span>
                        <span className="flex items-center gap-1">
                          <UserCheck className="w-3.5 h-3.5 text-emerald-700" />
                          {w.instructors.map((i) => i.name).join(' و ')}
                        </span>
                      </div>

                      {w.telegramLink && (
                        <div className="pt-1">
                          <a
                            href={w.telegramLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#28566E] hover:underline"
                          >
                            <Send className="w-3.5 h-3.5" />
                            <span>رابط قناة / مجموعة الورشة على تليجرام</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Quick Verification Box */}
          <div className="bg-nafas-ivory rounded-3xl p-5 border border-nafas-reed/20 shadow-sm space-y-3">
            <div className="flex items-center gap-2 text-sm font-black text-nafas-silt">
              <ShieldCheck className="w-4 h-4 text-emerald-700" />
              <span>التحقق الفوري من صحة شهادة</span>
            </div>
            <form onSubmit={handleQuickVerify} className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                dir="ltr"
                value={verifyInput}
                onChange={(e) => setVerifyInput(sanitizeTextInput(e.target.value, 40))}
                placeholder="NFS-WSH-2026-XXXXXXXX"
                className="flex-1 bg-nafas-sand border border-nafas-reed/25 rounded-xl px-3.5 py-2.5 text-xs font-mono text-left text-nafas-silt focus:outline-none focus:ring-2 focus:ring-[#62467D]"
              />
              <button
                type="submit"
                className="min-h-[40px] px-5 py-2.5 rounded-xl bg-[#222238] hover:bg-[#222238]/90 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
              >
                <Search className="w-3.5 h-3.5" />
                <span>تحقق الآن</span>
              </button>
            </form>
          </div>
        </div>

        {/* Claim Certificate Form (Von Restorff Highlight) */}
        <div className="lg:col-span-5">
          <div className="bg-[#F7F1E7] rounded-3xl p-5 sm:p-6 border-2 border-[#62467D] ring-4 ring-[#62467D]/10 shadow-md relative overflow-hidden space-y-4">
            <CelebrationBurst triggerKey={activeCertificate?.verificationCode || null} />
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#62467D] text-white text-[10px] font-black shadow-sm">
              <span>الشهادة الموثّقة بـ QR — إصدار فوري</span>
            </div>
            <div className="flex items-center justify-between border-b border-[#6B463B]/15 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-[#C66F50]/15 text-[#C66F50] border border-[#C66F50]/25 flex items-center justify-center">
                  <Award className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-[#222238]">استلام شهادتي</h3>
                  <p className="text-[11px] text-[#6B463B]">
                    أدخل كود الحضور السري المعلن أثناء الورشة لإصدار شهادتك فوراً
                  </p>
                </div>
              </div>
              <OrchidMotif variant="icon" size="sm" />
            </div>

            {!isAuthenticated ? (
              <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 space-y-3 text-xs">
                <p className="font-bold text-amber-950 leading-relaxed">
                  يرجى تسجيل الدخول بحسابك في نَفَس لإصدار وحفظ شهادة الورشة في جوازك الرقمي.
                </p>
                <button
                  type="button"
                  onClick={() =>
                    onRequireAuth(
                      () => {},
                      'login',
                      'يرجى تسجيل الدخول بحسابك في نَفَس لإصدار وحفظ شهادة الورشة في جوازك الرقمي.'
                    )
                  }
                  className="w-full min-h-[42px] py-2.5 rounded-xl bg-[#62467D] hover:bg-[#62467D]/90 text-white font-bold text-xs transition-colors"
                >
                  تسجيل الدخول لإصدار الشهادة
                </button>
              </div>
            ) : (
              <form onSubmit={handleClaimSubmit} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-bold text-nafas-silt mb-1">
                    الورشة التدريبية:
                  </label>
                  <select
                    value={selectedWorkshopId}
                    onChange={(e) => setSelectedWorkshopId(e.target.value)}
                    className="w-full bg-nafas-sand border border-nafas-reed/25 rounded-xl px-3 py-2.5 text-xs font-bold text-nafas-silt focus:outline-none focus:ring-2 focus:ring-[#62467D]"
                  >
                    {workshops.length === 0 && <option value="">لا توجد ورشات متاحة</option>}
                    {workshops.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.titleAr} ({w.workshopDate})
                      </option>
                    ))}
                  </select>
                </div>

                {existingCertForSelected && (
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-950 text-xs space-y-2">
                    <p className="font-bold leading-relaxed">
                      لقد قمت بإصدار شهادتك لهذه الورشة مسبقاً — يُسمح بشهادة واحدة فقط لكل مشارك.
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveCertificate(existingCertForSelected)}
                      className="px-3 py-1.5 rounded-lg bg-[#113830] text-[#FAF8F2] font-bold text-[11px] hover:bg-[#113830]/90 transition-colors"
                    >
                      عرض وتحميل شهادتي الحالية
                    </button>
                  </div>
                )}

                {claimInfo && !existingCertForSelected && (
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-950 text-xs font-bold">
                    {claimInfo}
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-nafas-silt mb-1">
                    الاسم الكامل باللغة الإنجليزية (كما سيظهر على الشهادة):
                  </label>
                  <input
                    type="text"
                    required
                    dir="ltr"
                    minLength={3}
                    maxLength={80}
                    value={participantName}
                    onChange={(e) => setParticipantName(sanitizeTextInput(e.target.value, 80))}
                    placeholder="e.g. Mustafa Kareem Al-Baghdadi"
                    className="w-full bg-nafas-sand border border-nafas-reed/25 rounded-xl px-3.5 py-2.5 text-xs text-left text-nafas-silt focus:outline-none focus:ring-2 focus:ring-[#62467D]"
                  />
                  <p className="text-[10px] text-nafas-silt/70 mt-1">
                    اكتب اسمك الثلاثي بالإنجليزية لاستخدامه في السيرة الذاتية و LinkedIn.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-bold text-nafas-silt mb-1">
                    كلمة الورشة السرية:
                  </label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-[#62467D] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={showAccessCode ? 'text' : 'password'}
                      required
                      dir="ltr"
                      autoComplete="off"
                      spellCheck={false}
                      maxLength={40}
                      value={accessCode}
                      onChange={(e) =>
                        setAccessCode(sanitizeTextInput(e.target.value, 40).toUpperCase())
                      }
                      placeholder="أدخل الكلمة السرية للورشة"
                      className="w-full bg-nafas-sand border border-nafas-reed/25 rounded-xl pr-9 pl-9 py-2.5 text-xs font-mono text-left text-nafas-silt focus:outline-none focus:ring-2 focus:ring-[#62467D]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowAccessCode((prev) => !prev)}
                      aria-label={showAccessCode ? 'إخفاء الكلمة السرية' : 'إظهار الكلمة السرية'}
                      className="absolute left-2.5 top-1/2 -translate-y-1/2 p-1 text-nafas-silt/60 hover:text-nafas-silt"
                    >
                      {showAccessCode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {claimError && (
                  <div
                    key={claimShakeKey}
                    className={`p-3 rounded-xl bg-red-50 border border-red-300 text-red-700 text-xs font-bold flex items-start gap-2 ${claimShakeClass}`}
                  >
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{claimError}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={claiming || workshops.length === 0}
                  className="w-full min-h-[44px] py-3 rounded-2xl bg-[#62467D] hover:bg-[#62467D]/90 text-white text-xs sm:text-sm font-black shadow-md transition-colors disabled:opacity-50"
                >
                  {claiming ? 'جارٍ التحقق وإصدار الشهادة...' : 'إصدار الشهادة المعتمدة'}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>

      {/* User's Previously Claimed Workshop Certificates */}
      {isAuthenticated && myCertificates.length > 0 && (
        <div className="bg-nafas-ivory rounded-3xl p-5 sm:p-6 border border-nafas-reed/20 shadow-sm space-y-4">
          <div className="flex items-center gap-2 text-base font-black text-nafas-silt">
            <CheckCircle2 className="w-5 h-5 text-emerald-700" />
            <span>شهادات الورشات الصادرة لحسابك ({myCertificates.length})</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {myCertificates.map((cert) => (
              <div
                key={cert.id}
                className="p-4 rounded-2xl bg-[#F7F1E7]/70 border border-[#B797D0]/40 space-y-2.5 flex flex-col justify-between"
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-mono font-bold text-[#62467D] bg-white px-2 py-0.5 rounded border border-[#B797D0]/40">
                      {cert.verificationCode}
                    </span>
                    {cert.isRevoked && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-red-100 text-red-800">
                        ملغاة
                      </span>
                    )}
                  </div>
                  <h4 className="text-sm font-black text-nafas-silt">{cert.workshopTitle}</h4>
                  <p className="text-xs text-nafas-neutral-slate">
                    باسم: <strong>{cert.participantName}</strong> · {cert.issueDate}
                  </p>
                </div>

                <div className="flex items-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setActiveCertificate(cert)}
                    className="flex-1 py-2 rounded-xl bg-[#62467D] hover:bg-[#62467D]/90 text-white text-xs font-bold transition-colors"
                  >
                    عرض وتحميل الشهادة
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigateToVerify(cert.verificationCode)}
                    className="px-3 py-2 rounded-xl bg-white border border-nafas-reed/30 hover:bg-nafas-sand text-nafas-silt text-xs font-bold transition-colors"
                  >
                    رابط التحقق
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <WorkshopCertificateCard
        certificate={activeCertificate}
        onClose={() => setActiveCertificate(null)}
      />
    </div>
  );
};
