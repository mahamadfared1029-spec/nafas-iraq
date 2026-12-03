'use client';

import React, { useEffect, useState } from 'react';
import {
  Award,
  Copy,
  Download,
  GraduationCap,
  KeyRound,
  Plus,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  DEFAULT_CANVA_TEMPLATE_LAYOUT,
  DEFAULT_WORKSHOP_INSTRUCTORS,
  nafasWorkshops,
} from '@/lib/workshops/workshopService';
import { sanitizeTextInput } from '@/lib/security/inputSanitizer';
import {
  WorkshopCertificate,
  WorkshopInstructor,
  WorkshopRecord,
  WorkshopTemplateLayout,
  WorkshopTemplateMode,
} from '@/types/workshops';

export const WorkshopsAdminTab: React.FC = () => {
  const [workshops, setWorkshops] = useState<WorkshopRecord[]>([]);
  const [selectedWorkshopId, setSelectedWorkshopId] = useState<string>('');
  const [certificates, setCertificates] = useState<WorkshopCertificate[]>([]);
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Workshop Create/Edit Form
  const [editingId, setEditingId] = useState<string>('');
  const [titleAr, setTitleAr] = useState('');
  const [descriptionAr, setDescriptionAr] = useState('');
  const [workshopDate, setWorkshopDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [durationLabel, setDurationLabel] = useState('2 ساعة تدريبية');
  const [telegramLink, setTelegramLink] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [instructors, setInstructors] = useState<WorkshopInstructor[]>(DEFAULT_WORKSHOP_INSTRUCTORS);
  const [templateMode, setTemplateMode] = useState<WorkshopTemplateMode>('academic');
  const [templateImageUrl, setTemplateImageUrl] = useState('');
  const [templateLayout, setTemplateLayout] = useState<Required<WorkshopTemplateLayout>>(
    DEFAULT_CANVA_TEMPLATE_LAYOUT
  );
  const [savingWorkshop, setSavingWorkshop] = useState(false);
  const [uploadingTemplate, setUploadingTemplate] = useState(false);

  // Access Code State
  const [plainCode, setPlainCode] = useState('');
  const [validHours, setValidHours] = useState(24);
  const [savingCode, setSavingCode] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const loadWorkshopsAndCerts = async (targetWorkshopId?: string) => {
    setLoading(true);
    try {
      const list = await nafasWorkshops.listAllWorkshopsForStaff();
      setWorkshops(list);
      const activeId = targetWorkshopId || selectedWorkshopId || list[0]?.id || '';
      if (activeId) {
        setSelectedWorkshopId(activeId);
        const certs = await nafasWorkshops.listWorkshopCertificatesForStaff(activeId);
        setCertificates(certs);
      } else {
        setCertificates([]);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'تعذّر تحميل بيانات الورشات.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadWorkshopsAndCerts();
  }, []);

  const populateForm = (w: WorkshopRecord) => {
    setEditingId(w.id);
    setTitleAr(w.titleAr);
    setDescriptionAr(w.descriptionAr);
    setWorkshopDate(w.workshopDate);
    setDurationLabel(w.durationLabel);
    setTelegramLink(w.telegramLink || '');
    setIsActive(w.isActive);
    setInstructors(w.instructors.length > 0 ? w.instructors : DEFAULT_WORKSHOP_INSTRUCTORS);
    setTemplateMode(w.templateMode);
    setTemplateImageUrl(w.templateImageUrl || '');
    setTemplateLayout({
      participantName: {
        ...DEFAULT_CANVA_TEMPLATE_LAYOUT.participantName,
        ...(w.templateLayout?.participantName || {}),
      },
      workshopTitle: {
        ...DEFAULT_CANVA_TEMPLATE_LAYOUT.workshopTitle,
        ...(w.templateLayout?.workshopTitle || {}),
      },
      metaLine: {
        ...DEFAULT_CANVA_TEMPLATE_LAYOUT.metaLine,
        ...(w.templateLayout?.metaLine || {}),
      },
      qrBox: {
        ...DEFAULT_CANVA_TEMPLATE_LAYOUT.qrBox,
        ...(w.templateLayout?.qrBox || {}),
      },
    });
    setSelectedWorkshopId(w.id);
    void nafasWorkshops.listWorkshopCertificatesForStaff(w.id).then(setCertificates);
  };

  const resetFormToNew = () => {
    setEditingId('');
    setTitleAr('');
    setDescriptionAr('');
    setWorkshopDate(new Date().toISOString().slice(0, 10));
    setDurationLabel('2 ساعة تدريبية');
    setTelegramLink('');
    setIsActive(true);
    setInstructors(DEFAULT_WORKSHOP_INSTRUCTORS);
    setTemplateMode('academic');
    setTemplateImageUrl('');
    setTemplateLayout(DEFAULT_CANVA_TEMPLATE_LAYOUT);
  };

  const handleSaveWorkshop = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);
    setSavingWorkshop(true);
    try {
      const saved = await nafasWorkshops.createOrUpdateWorkshop({
        id: editingId || undefined,
        titleAr,
        descriptionAr,
        workshopDate,
        durationLabel,
        instructors,
        telegramLink,
        isActive,
        templateMode,
        templateImageUrl: templateMode === 'canva' ? templateImageUrl : undefined,
        templateLayout: templateMode === 'canva' ? templateLayout : {},
      });
      setStatusMsg(`تم حفظ الورشة (${saved.id}) بنجاح.`);
      setEditingId(saved.id);
      await loadWorkshopsAndCerts(saved.id);
    } catch (err: any) {
      setErrorMsg(err?.message || 'فشل حفظ الورشة.');
    } finally {
      setSavingWorkshop(false);
    }
  };

  const handleUploadCanvaTemplate = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setUploadingTemplate(true);
    try {
      const url = await nafasWorkshops.uploadCanvaTemplate(file, editingId || 'workshop');
      setTemplateImageUrl(url);
      setTemplateMode('canva');
      setStatusMsg('تم رفع قالب Canva وحفظ رابطه بنجاح.');
    } catch (err: any) {
      setErrorMsg(err?.message || 'فشل رفع قالب Canva.');
    } finally {
      setUploadingTemplate(false);
      e.target.value = '';
    }
  };

  const handleGenerateRandomCode = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let suffix = '';
    const arr = new Uint32Array(6);
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      crypto.getRandomValues(arr);
      for (let i = 0; i < 6; i++) suffix += chars[arr[i] % chars.length];
    } else {
      suffix = Math.random().toString(36).slice(2, 8).toUpperCase();
    }
    setPlainCode(`NAFAS-${suffix}`);
  };

  const handleSaveCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedWorkshopId) {
      setErrorMsg('يرجى حفظ أو اختيار ورشة أولاً قبل تعيين كود الحضور.');
      return;
    }
    setErrorMsg(null);
    setStatusMsg(null);
    setSavingCode(true);
    try {
      const res = await nafasWorkshops.setWorkshopAccessCode(
        selectedWorkshopId,
        plainCode,
        validHours
      );
      setStatusMsg(`تم تفعيل كود الحضور (${plainCode.trim().toUpperCase()}) للورشة حتى ${res.expiresAt}.`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'فشل حفظ كود الحضور.');
    } finally {
      setSavingCode(false);
    }
  };

  const handleRevokeCert = async (certId: string) => {
    const reason = window.prompt('اذكر سبب إلغاء الشهادة:');
    if (!reason) return;
    setErrorMsg(null);
    try {
      await nafasWorkshops.revokeCertificate(certId, reason);
      setStatusMsg('تم إلغاء الشهادة وتحديث سجل التحقق.');
      await loadWorkshopsAndCerts(selectedWorkshopId);
    } catch (err: any) {
      setErrorMsg(err?.message || 'فشل إلغاء الشهادة.');
    }
  };

  const handleExportCsv = () => {
    const header = ['VerificationCode', 'ParticipantName', 'WorkshopTitle', 'IssueDate', 'Revoked'];
    const rows = certificates.map((c) => [
      c.verificationCode,
      `"${c.participantName.replace(/"/g, '""')}"`,
      `"${c.workshopTitle.replace(/"/g, '""')}"`,
      c.issueDate,
      c.isRevoked ? 'YES' : 'NO',
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `NAFAS-Workshop-Certificates-${selectedWorkshopId || 'all'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="p-5 sm:p-6 space-y-6 overflow-y-auto flex-1 font-arabic text-right" dir="rtl">
      {statusMsg && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold">
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs font-bold flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Existing Workshops Selector */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#F7F1E7] p-4 rounded-2xl border border-[#E5DCCD]">
        <div className="flex items-center gap-2">
          <GraduationCap className="w-5 h-5 text-[#62467D]" />
          <span className="text-sm font-black text-[#222238]">
            الورشات المسجلة ({workshops.length})
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {workshops.map((w) => (
            <button
              key={w.id}
              type="button"
              onClick={() => populateForm(w)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                selectedWorkshopId === w.id
                  ? 'bg-[#62467D] text-white border-[#62467D]'
                  : 'bg-white text-[#222238] border-[#E5DCCD] hover:bg-white/80'
              }`}
            >
              {w.titleAr}
            </button>
          ))}
          <button
            type="button"
            onClick={resetFormToNew}
            className="px-3 py-1.5 rounded-xl text-xs font-bold bg-[#C66F50] text-white hover:bg-[#C66F50]/90 flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>ورشة جديدة</span>
          </button>
          <button
            type="button"
            onClick={() => loadWorkshopsAndCerts()}
            className="p-2 rounded-xl bg-white border border-[#E5DCCD] text-[#222238] hover:bg-stone-50"
            title="تحديث"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Create / Edit Workshop + Access Code */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Workshop Form */}
        <form
          onSubmit={handleSaveWorkshop}
          className="lg:col-span-7 bg-white rounded-2xl border border-[#E5DCCD] p-5 space-y-4 text-xs"
        >
          <div className="flex items-center justify-between border-b border-[#E5DCCD] pb-2.5">
            <h3 className="text-sm font-black text-[#222238]">
              {editingId ? `تعديل الورشة (${editingId})` : 'إنشاء ورشة تدريبية جديدة'}
            </h3>
            <label className="flex items-center gap-1.5 font-bold text-[#222238] cursor-pointer">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
              />
              <span>نشطة ومتاحة</span>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block font-bold text-[#6B463B] mb-1">عنوان الورشة *</label>
              <input
                type="text"
                required
                maxLength={200}
                value={titleAr}
                onChange={(e) => setTitleAr(sanitizeTextInput(e.target.value, 200))}
                placeholder="مثال: أساسيات الزراعة المستدامة وحماية التربة"
                className="w-full px-3 py-2 rounded-xl border border-[#E5DCCD] bg-[#F7F1E7]/40 text-[#222238]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block font-bold text-[#6B463B] mb-1">الوصف</label>
              <textarea
                rows={2}
                maxLength={1500}
                value={descriptionAr}
                onChange={(e) => setDescriptionAr(sanitizeTextInput(e.target.value, 1500, true))}
                className="w-full px-3 py-2 rounded-xl border border-[#E5DCCD] bg-[#F7F1E7]/40 text-[#222238]"
              />
            </div>

            <div>
              <label className="block font-bold text-[#6B463B] mb-1">تاريخ الورشة *</label>
              <input
                type="date"
                required
                value={workshopDate}
                onChange={(e) => setWorkshopDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#E5DCCD] bg-[#F7F1E7]/40 text-[#222238]"
              />
            </div>

            <div>
              <label className="block font-bold text-[#6B463B] mb-1">المدة التدريبية</label>
              <input
                type="text"
                maxLength={64}
                value={durationLabel}
                onChange={(e) => setDurationLabel(sanitizeTextInput(e.target.value, 64))}
                className="w-full px-3 py-2 rounded-xl border border-[#E5DCCD] bg-[#F7F1E7]/40 text-[#222238]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block font-bold text-[#6B463B] mb-1">رابط قناة / مجموعة تليجرام</label>
              <input
                type="url"
                dir="ltr"
                maxLength={300}
                value={telegramLink}
                onChange={(e) => setTelegramLink(sanitizeTextInput(e.target.value, 300))}
                placeholder="https://t.me/nafas_iraq"
                className="w-full px-3 py-2 rounded-xl border border-[#E5DCCD] bg-[#F7F1E7]/40 text-[#222238] text-left"
              />
            </div>
          </div>

          {/* Instructors */}
          <div className="space-y-2 border-t border-[#E5DCCD] pt-3">
            <div className="flex items-center justify-between">
              <span className="font-bold text-[#6B463B]">المدربون والتواقيع:</span>
              <button
                type="button"
                onClick={() =>
                  setInstructors((prev) => [
                    ...prev,
                    { name: '', role: 'مدرب معتمد', signatureKey: 'custom' },
                  ])
                }
                className="text-[11px] font-bold text-[#62467D] hover:underline"
              >
                + إضافة مدرب
              </button>
            </div>
            {instructors.map((inst, idx) => (
              <div key={idx} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  value={inst.name}
                  onChange={(e) => {
                    const next = [...instructors];
                    next[idx] = { ...inst, name: sanitizeTextInput(e.target.value, 80) };
                    setInstructors(next);
                  }}
                  placeholder="اسم المدرب"
                  className="px-2.5 py-1.5 rounded-lg border border-[#E5DCCD] bg-[#F7F1E7]/30"
                />
                <input
                  type="text"
                  value={inst.role}
                  onChange={(e) => {
                    const next = [...instructors];
                    next[idx] = { ...inst, role: sanitizeTextInput(e.target.value, 80) };
                    setInstructors(next);
                  }}
                  placeholder="الصفة"
                  className="px-2.5 py-1.5 rounded-lg border border-[#E5DCCD] bg-[#F7F1E7]/30"
                />
                <select
                  value={inst.signatureKey}
                  onChange={(e) => {
                    const next = [...instructors];
                    next[idx] = { ...inst, signatureKey: e.target.value };
                    setInstructors(next);
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-[#E5DCCD] bg-[#F7F1E7]/30"
                >
                  <option value="ahmed_aziz">توقيع أحمد عزيز</option>
                  <option value="malak_aziz">توقيع ملك عزيز</option>
                  <option value="custom">توقيع قياسي</option>
                </select>
              </div>
            ))}
          </div>

          {/* Template Mode Switcher */}
          <div className="space-y-3 border-t border-[#E5DCCD] pt-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <span className="font-bold text-[#6B463B]">تصميم الشهادة:</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setTemplateMode('academic')}
                  className={`px-3 py-1.5 rounded-lg font-bold ${
                    templateMode === 'academic'
                      ? 'bg-[#62467D] text-white'
                      : 'bg-[#F7F1E7] text-[#222238]'
                  }`}
                >
                  التصميم الأكاديمي الافتراضي
                </button>
                <button
                  type="button"
                  onClick={() => setTemplateMode('canva')}
                  className={`px-3 py-1.5 rounded-lg font-bold ${
                    templateMode === 'canva'
                      ? 'bg-[#62467D] text-white'
                      : 'bg-[#F7F1E7] text-[#222238]'
                  }`}
                >
                  قالب Canva مخصص
                </button>
              </div>
            </div>

            {templateMode === 'canva' && (
              <div className="p-3 rounded-xl bg-[#F7F1E7]/60 border border-[#E5DCCD] space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <label className="px-3 py-2 rounded-lg bg-[#222238] text-white font-bold cursor-pointer flex items-center gap-1.5">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{uploadingTemplate ? 'جاري الرفع...' : 'رفع خلفية Canva (PNG/JPG)'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleUploadCanvaTemplate}
                      className="hidden"
                    />
                  </label>
                  {templateImageUrl && (
                    <span className="text-[11px] text-emerald-800 font-bold">تم ربط القالب ✓</span>
                  )}
                </div>

                {templateImageUrl && (
                  <div className="space-y-3">
                    <div className="relative w-full aspect-[297/210] rounded-lg overflow-hidden border border-[#6B463B]/40 bg-white">
                      <img
                        src={templateImageUrl}
                        alt="معاينة قالب Canva"
                        className="w-full h-full object-cover"
                      />
                      <div
                        style={{
                          left: `${templateLayout.participantName.xPercent}%`,
                          top: `${templateLayout.participantName.yPercent}%`,
                          color: templateLayout.participantName.color,
                        }}
                        className="absolute -translate-x-1/2 -translate-y-1/2 font-black text-sm"
                      >
                        اسم المشارك التجريبي
                      </div>
                      <div
                        style={{
                          left: `${templateLayout.workshopTitle.xPercent}%`,
                          top: `${templateLayout.workshopTitle.yPercent}%`,
                          color: templateLayout.workshopTitle.color,
                        }}
                        className="absolute -translate-x-1/2 -translate-y-1/2 font-bold text-xs"
                      >
                        {titleAr || 'عنوان الورشة'}
                      </div>
                      <div
                        style={{
                          left: `${templateLayout.qrBox.xPercent}%`,
                          top: `${templateLayout.qrBox.yPercent}%`,
                        }}
                        className="absolute -translate-x-1/2 -translate-y-1/2 w-12 h-12 bg-white border border-[#62467D] flex items-center justify-center text-[9px] font-mono font-bold"
                      >
                        QR
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px]">
                      <label className="space-y-1">
                        <span>الاسم Y% ({templateLayout.participantName.yPercent}%)</span>
                        <input
                          type="range"
                          min={15}
                          max={85}
                          value={templateLayout.participantName.yPercent}
                          onChange={(e) =>
                            setTemplateLayout((prev) => ({
                              ...prev,
                              participantName: {
                                ...prev.participantName,
                                yPercent: Number(e.target.value),
                              },
                            }))
                          }
                          className="w-full"
                        />
                      </label>
                      <label className="space-y-1">
                        <span>العنوان Y% ({templateLayout.workshopTitle.yPercent}%)</span>
                        <input
                          type="range"
                          min={15}
                          max={85}
                          value={templateLayout.workshopTitle.yPercent}
                          onChange={(e) =>
                            setTemplateLayout((prev) => ({
                              ...prev,
                              workshopTitle: {
                                ...prev.workshopTitle,
                                yPercent: Number(e.target.value),
                              },
                            }))
                          }
                          className="w-full"
                        />
                      </label>
                      <label className="space-y-1">
                        <span>QR X% ({templateLayout.qrBox.xPercent}%)</span>
                        <input
                          type="range"
                          min={8}
                          max={92}
                          value={templateLayout.qrBox.xPercent}
                          onChange={(e) =>
                            setTemplateLayout((prev) => ({
                              ...prev,
                              qrBox: { ...prev.qrBox, xPercent: Number(e.target.value) },
                            }))
                          }
                          className="w-full"
                        />
                      </label>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={savingWorkshop}
            className="w-full py-2.5 rounded-xl bg-[#62467D] hover:bg-[#62467D]/90 text-white font-bold shadow-sm transition-colors disabled:opacity-50"
          >
            {savingWorkshop ? 'جارٍ الحفظ...' : editingId ? 'حفظ تعديلات الورشة' : 'إنشاء الورشة'}
          </button>
        </form>

        {/* Secret Attendance Code Generator */}
        <form
          onSubmit={handleSaveCode}
          className="lg:col-span-5 bg-white rounded-2xl border border-[#E5DCCD] p-5 space-y-4 text-xs h-fit"
        >
          <div className="flex items-center gap-2 border-b border-[#E5DCCD] pb-2.5">
            <KeyRound className="w-4 h-4 text-[#C66F50]" />
            <h3 className="text-sm font-black text-[#222238]">كود حضور الورشة السري</h3>
          </div>

          <p className="text-[11px] text-[#6B463B]">
            يُحفظ الكود مشفراً (SHA-256 + Salt) ولا يظهر للجمهور. انسخه وشاركه في التليجرام عند نهاية الورشة.
          </p>

          <div>
            <label className="block font-bold text-[#6B463B] mb-1">الكود السري (4 أحرف على الأقل)</label>
            <div className="flex gap-2">
              <input
                type="text"
                dir="ltr"
                required
                minLength={4}
                maxLength={40}
                value={plainCode}
                onChange={(e) => setPlainCode(sanitizeTextInput(e.target.value, 40).toUpperCase())}
                placeholder="NAFAS-24"
                className="flex-1 px-3 py-2 rounded-xl border border-[#E5DCCD] bg-[#F7F1E7]/40 font-mono text-left"
              />
              <button
                type="button"
                onClick={handleGenerateRandomCode}
                className="px-3 py-2 rounded-xl bg-[#F7F1E7] border border-[#E5DCCD] font-bold hover:bg-stone-100 flex items-center gap-1"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#62467D]" />
                <span>توليد</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  if (!plainCode) return;
                  await navigator.clipboard?.writeText(plainCode).catch(() => {});
                  setCopiedCode(true);
                  setTimeout(() => setCopiedCode(false), 2000);
                }}
                className="px-3 py-2 rounded-xl bg-[#222238] text-white font-bold flex items-center gap-1"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>{copiedCode ? 'تم' : 'نسخ'}</span>
              </button>
            </div>
          </div>

          <div>
            <label className="block font-bold text-[#6B463B] mb-1">مدة الصلاحية</label>
            <select
              value={validHours}
              onChange={(e) => setValidHours(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-xl border border-[#E5DCCD] bg-[#F7F1E7]/40 font-bold"
            >
              <option value={2}>ساعتان (2h)</option>
              <option value={24}>24 ساعة (يوم واحد)</option>
              <option value={72}>72 ساعة (3 أيام)</option>
            </select>
          </div>

          <button
            type="submit"
            disabled={savingCode || !selectedWorkshopId || plainCode.trim().length < 4}
            className="w-full py-2.5 rounded-xl bg-[#C66F50] hover:bg-[#C66F50]/90 text-white font-bold shadow-sm transition-colors disabled:opacity-50"
          >
            {savingCode ? 'جارٍ التفعيل...' : 'اعتماد وحفظ كود الورشة'}
          </button>
        </form>
      </div>

      {/* Issued Certificates Table */}
      <div className="bg-white rounded-2xl border border-[#E5DCCD] p-5 space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5DCCD] pb-3">
          <div className="flex items-center gap-2">
            <Award className="w-4 h-4 text-[#62467D]" />
            <h3 className="text-sm font-black text-[#222238]">
              الشهادات الصادرة للورشة ({certificates.length})
            </h3>
          </div>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={certificates.length === 0}
            className="px-3 py-1.5 rounded-lg bg-[#222238] text-white font-bold flex items-center gap-1.5 disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5" />
            <span>تصدير CSV</span>
          </button>
        </div>

        {certificates.length === 0 ? (
          <p className="text-center py-6 text-[#6B463B]">لا توجد شهادات صادرة لهذه الورشة بعد.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right border-collapse">
              <thead>
                <tr className="border-b border-[#E5DCCD] text-[#6B463B]">
                  <th className="py-2 px-2">رمز التحقق</th>
                  <th className="py-2 px-2">اسم المشارك</th>
                  <th className="py-2 px-2">تاريخ الإصدار</th>
                  <th className="py-2 px-2">الحالة</th>
                  <th className="py-2 px-2">إجراء</th>
                </tr>
              </thead>
              <tbody>
                {certificates.map((cert) => (
                  <tr key={cert.id} className="border-b border-[#E5DCCD]/50">
                    <td className="py-2 px-2 font-mono font-bold text-[#62467D]">
                      {cert.verificationCode}
                    </td>
                    <td className="py-2 px-2 font-bold text-[#222238]">{cert.participantName}</td>
                    <td className="py-2 px-2">{cert.issueDate}</td>
                    <td className="py-2 px-2">
                      {cert.isRevoked ? (
                        <span className="px-2 py-0.5 rounded bg-red-100 text-red-800 font-bold">
                          ملغاة
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold">
                          سارية
                        </span>
                      )}
                    </td>
                    <td className="py-2 px-2">
                      {!cert.isRevoked && (
                        <button
                          type="button"
                          onClick={() => handleRevokeCert(cert.id)}
                          className="px-2.5 py-1 rounded bg-red-50 hover:bg-red-100 text-red-700 font-bold inline-flex items-center gap-1"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>إلغاء الشهادة</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
