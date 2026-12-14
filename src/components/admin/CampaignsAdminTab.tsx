'use client';

import React, { useEffect, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  RefreshCw,
  ShieldAlert,
  Sprout,
  Trash2,
  Users,
} from 'lucide-react';
import { nafasCampaigns } from '@/lib/campaigns/campaignService';
import { IRAQ_GOVERNORATES } from '@/lib/constants';
import { sanitizeTextInput } from '@/lib/security/inputSanitizer';
import { useNafas } from '@/lib/store';
import { CampaignStatus, CampaignType, VolunteerCampaign } from '@/types';

const CAMPAIGN_TYPES: Array<{ id: CampaignType; label: string }> = [
  { id: 'reforestation', label: 'تشجير وتخضير' },
  { id: 'river_protection', label: 'حماية الأنهر' },
  { id: 'cleanup', label: 'تنظيف بيئي' },
  { id: 'recycling', label: 'فرز وتدوير' },
  { id: 'education', label: 'توعية بيئية' },
  { id: 'biodiversity', label: 'تنوع أحيائي' },
];

const STATUS_META: Record<CampaignStatus, { label: string; cls: string }> = {
  draft: { label: 'مسودة (غير منشورة)', cls: 'bg-stone-100 text-stone-700 border-stone-300' },
  upcoming: { label: 'منشورة — مفتوحة للتسجيل', cls: 'bg-emerald-100 text-emerald-900 border-emerald-300' },
  in_progress: { label: 'جارية ميدانياً', cls: 'bg-blue-100 text-blue-900 border-blue-300' },
  completed: { label: 'مكتملة', cls: 'bg-purple-100 text-purple-900 border-purple-300' },
  cancelled: { label: 'ملغاة', cls: 'bg-rose-100 text-rose-900 border-rose-300' },
};

export const CampaignsAdminTab: React.FC = () => {
  const { refreshLiveData } = useNafas();
  const [campaigns, setCampaigns] = useState<VolunteerCampaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Volunteer signups drawer state
  const [signupsCampaign, setSignupsCampaign] = useState<VolunteerCampaign | null>(null);
  const [signups, setSignups] = useState<
    Array<{
      registrationId: string;
      userId: string;
      fullName: string;
      governorate: string;
      status: string;
      attended: boolean;
      verifiedHours: number;
      registeredAt: string;
    }>
  >([]);
  const [loadingSignups, setLoadingSignups] = useState(false);

  // Form fields
  const [titleAr, setTitleAr] = useState('');
  const [descriptionAr, setDescriptionAr] = useState('');
  const [campaignType, setCampaignType] = useState<CampaignType>('reforestation');
  const [governorateId, setGovernorateId] = useState('baghdad');
  const [meetingArea, setMeetingArea] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [startTime, setStartTime] = useState('09:00 ص');
  const [durationHours, setDurationHours] = useState(3.5);
  const [volunteerCapacity, setVolunteerCapacity] = useState(30);
  const [targetTrees, setTargetTrees] = useState(40);
  const [isDraft, setIsDraft] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const rows = await nafasCampaigns.listAllCampaignsForAdmin();
      setCampaigns(rows);
    } catch (err: any) {
      setErrorMsg(err?.message || 'تعذّر جلب الحملات الميدانية.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const resetForm = () => {
    setEditingId(null);
    setTitleAr('');
    setDescriptionAr('');
    setCampaignType('reforestation');
    setGovernorateId('baghdad');
    setMeetingArea('');
    setDate(new Date().toISOString().slice(0, 10));
    setStartTime('09:00 ص');
    setDurationHours(3.5);
    setVolunteerCapacity(30);
    setTargetTrees(40);
    setIsDraft(false);
  };

  const populateForEdit = (c: VolunteerCampaign) => {
    setEditingId(c.id);
    setTitleAr(c.titleAr);
    setDescriptionAr(c.descriptionAr);
    setCampaignType(c.campaignType || 'reforestation');
    setGovernorateId(c.governorateId);
    setMeetingArea(c.meetingArea);
    setDate(c.date);
    setStartTime(c.startTime);
    setDurationHours(c.durationHours);
    setVolunteerCapacity(c.volunteerCapacity);
    setTargetTrees(c.targetTrees || 0);
    setIsDraft(c.status === 'draft');
    setFeedback(null);
    setErrorMsg(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      if (editingId) {
        await nafasCampaigns.updateCampaignAsAdmin(editingId, {
          titleAr,
          descriptionAr,
          campaignType,
          governorateId,
          meetingArea,
          date,
          startTime,
          durationHours: Number(durationHours),
          volunteerCapacity: Number(volunteerCapacity),
          targetTrees: Number(targetTrees),
          status: isDraft ? 'draft' : 'upcoming',
        });
        setFeedback('تم حفظ تعديلات الحملة الميدانية بنجاح.');
      } else {
        const res = await nafasCampaigns.createCampaign({
          titleAr,
          descriptionAr,
          campaignType,
          governorateId,
          meetingArea,
          date,
          startTime,
          durationHours: Number(durationHours),
          volunteerCapacity: Number(volunteerCapacity),
          targetTrees: Number(targetTrees),
          isDraft,
        });
        setFeedback(res.message);
      }
      resetForm();
      await loadAll();
      await refreshLiveData();
    } catch (err: any) {
      setErrorMsg(err?.message || 'فشل حفظ الحملة. تأكد من صلاحية المشرف AAL2.');
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublish = async (c: VolunteerCampaign) => {
    setErrorMsg(null);
    setFeedback(null);
    try {
      const nextStatus: CampaignStatus = c.status === 'draft' ? 'upcoming' : 'draft';
      await nafasCampaigns.updateCampaignAsAdmin(c.id, { status: nextStatus });
      setFeedback(
        nextStatus === 'upcoming'
          ? 'تم نشر الحملة وإتاحتها للمتطوعين.'
          : 'تم إخفاء الحملة وتحويلها إلى مسودة.'
      );
      await loadAll();
      await refreshLiveData();
    } catch (err: any) {
      setErrorMsg(err?.message || 'تعذّر تغيير حالة النشر.');
    }
  };

  const handleDelete = async (c: VolunteerCampaign) => {
    if (!window.confirm(`هل أنت متأكد من حذف الحملة "${c.titleAr}" نهائياً؟`)) return;
    setErrorMsg(null);
    setFeedback(null);
    try {
      await nafasCampaigns.deleteCampaignAsAdmin(c.id);
      if (editingId === c.id) resetForm();
      if (signupsCampaign?.id === c.id) setSignupsCampaign(null);
      setFeedback('تم حذف الحملة الميدانية بنجاح.');
      await loadAll();
      await refreshLiveData();
    } catch (err: any) {
      setErrorMsg(err?.message || 'تعذّر حذف الحملة.');
    }
  };

  const handleOpenSignups = async (c: VolunteerCampaign) => {
    setSignupsCampaign(c);
    setLoadingSignups(true);
    setErrorMsg(null);
    try {
      const list = await nafasCampaigns.listCampaignSignupsForAdmin(c.id);
      setSignups(list);
    } catch (err: any) {
      setErrorMsg(err?.message || 'تعذّر جلب المتطوعين المسجلين.');
    } finally {
      setLoadingSignups(false);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto p-6 space-y-5 font-arabic text-right" dir="rtl">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#F7F1E7] p-4 rounded-2xl border border-[#E5DCCD]">
        <div className="flex items-center gap-2.5">
          <Sprout className="w-5 h-5 text-emerald-700" />
          <div>
            <h3 className="text-sm font-black text-[#222238]">
              إدارة الحملات الميدانية ({campaigns.length})
            </h3>
            <p className="text-[11px] text-[#6B463B]">
              إنشاء ونشر الحملات الميدانية محصور حصرياً بإدارة نَفَس المعتمدة (AAL2). لا توجد أي حملات وهمية.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={resetForm}
            className="px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>حملة جديدة</span>
          </button>
          <button
            type="button"
            onClick={loadAll}
            className="p-2 rounded-xl bg-white border border-[#E5DCCD] text-[#222238] hover:bg-stone-50"
            title="تحديث"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {feedback && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}
      {errorMsg && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-900 text-xs font-bold flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Create / Edit Form */}
        <form
          onSubmit={handleSave}
          className="lg:col-span-5 bg-white rounded-2xl border border-[#E5DCCD] p-5 space-y-3.5 text-xs h-fit"
        >
          <div className="flex items-center justify-between border-b border-[#E5DCCD] pb-2.5">
            <h4 className="text-sm font-black text-[#222238]">
              {editingId ? `تعديل الحملة (${editingId})` : 'إطلاق حملة ميدانية جديدة'}
            </h4>
            <label className="flex items-center gap-1.5 font-bold text-[#6B463B] cursor-pointer">
              <input
                type="checkbox"
                checked={isDraft}
                onChange={(e) => setIsDraft(e.target.checked)}
              />
              <span>حفظ كمسودة</span>
            </label>
          </div>

          <div>
            <label className="block font-bold text-[#6B463B] mb-1">عنوان الحملة *</label>
            <input
              type="text"
              required
              minLength={4}
              maxLength={140}
              value={titleAr}
              onChange={(e) => setTitleAr(sanitizeTextInput(e.target.value, 140))}
              placeholder="مثال: حملة تشجير محيط جامعة بغداد"
              className="w-full px-3 py-2 rounded-xl border border-[#E5DCCD] bg-[#F7F1E7]/35 text-[#222238]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-[#6B463B] mb-1">المحافظة *</label>
              <select
                value={governorateId}
                onChange={(e) => setGovernorateId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#E5DCCD] bg-[#F7F1E7]/35 text-[#222238]"
              >
                {IRAQ_GOVERNORATES.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.nameAr}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-bold text-[#6B463B] mb-1">نوع المبادرة *</label>
              <select
                value={campaignType}
                onChange={(e) => setCampaignType(e.target.value as CampaignType)}
                className="w-full px-3 py-2 rounded-xl border border-[#E5DCCD] bg-[#F7F1E7]/35 text-[#222238]"
              >
                {CAMPAIGN_TYPES.map((ct) => (
                  <option key={ct.id} value={ct.id}>
                    {ct.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block font-bold text-[#6B463B] mb-1">نقطة التجمع الميدانية *</label>
            <input
              type="text"
              required
              minLength={3}
              maxLength={200}
              value={meetingArea}
              onChange={(e) => setMeetingArea(sanitizeTextInput(e.target.value, 200))}
              placeholder="العنوان الدقيق لنقطة التجمع"
              className="w-full px-3 py-2 rounded-xl border border-[#E5DCCD] bg-[#F7F1E7]/35 text-[#222238]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-[#6B463B] mb-1">التاريخ *</label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#E5DCCD] bg-[#F7F1E7]/35 text-[#222238]"
              />
            </div>

            <div>
              <label className="block font-bold text-[#6B463B] mb-1">وقت الانطلاق *</label>
              <input
                type="text"
                required
                maxLength={30}
                value={startTime}
                onChange={(e) => setStartTime(sanitizeTextInput(e.target.value, 30))}
                placeholder="09:00 ص"
                className="w-full px-3 py-2 rounded-xl border border-[#E5DCCD] bg-[#F7F1E7]/35 text-[#222238]"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block font-bold text-[#6B463B] mb-1">المدة (ساعة)</label>
              <input
                type="number"
                step="0.5"
                min={0.5}
                max={12}
                value={durationHours}
                onChange={(e) => setDurationHours(Number(e.target.value))}
                className="w-full px-2.5 py-2 rounded-xl border border-[#E5DCCD] bg-[#F7F1E7]/35 text-[#222238]"
              />
            </div>
            <div>
              <label className="block font-bold text-[#6B463B] mb-1">سعة المتطوعين</label>
              <input
                type="number"
                min={5}
                max={1000}
                value={volunteerCapacity}
                onChange={(e) => setVolunteerCapacity(Number(e.target.value))}
                className="w-full px-2.5 py-2 rounded-xl border border-[#E5DCCD] bg-[#F7F1E7]/35 text-[#222238]"
              />
            </div>
            <div>
              <label className="block font-bold text-[#6B463B] mb-1">هدف الشتلات</label>
              <input
                type="number"
                min={0}
                max={10000}
                value={targetTrees}
                onChange={(e) => setTargetTrees(Number(e.target.value))}
                className="w-full px-2.5 py-2 rounded-xl border border-[#E5DCCD] bg-[#F7F1E7]/35 text-[#222238]"
              />
            </div>
          </div>

          <div>
            <label className="block font-bold text-[#6B463B] mb-1">وصف الحملة وخطة العمل *</label>
            <textarea
              required
              rows={3}
              minLength={10}
              maxLength={1500}
              value={descriptionAr}
              onChange={(e) => setDescriptionAr(sanitizeTextInput(e.target.value, 1500, true))}
              placeholder="اكتب أهداف الحملة ومتطلبات السلامة للمتطوعين..."
              className="w-full px-3 py-2 rounded-xl border border-[#E5DCCD] bg-[#F7F1E7]/35 text-[#222238]"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold shadow-sm transition-colors disabled:opacity-50"
          >
            {saving
              ? 'جارٍ الحفظ...'
              : editingId
              ? 'حفظ تعديلات الحملة'
              : isDraft
              ? 'حفظ المسودة'
              : 'نشر الحملة الميدانية'}
          </button>
        </form>

        {/* Campaigns List & Signups Viewer */}
        <div className="lg:col-span-7 space-y-4">
          {loading ? (
            <div className="p-10 text-center text-xs text-stone-500 bg-white rounded-2xl border border-[#E5DCCD] flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>جارٍ تحميل الحملات...</span>
            </div>
          ) : campaigns.length === 0 ? (
            <div className="p-10 text-center bg-white rounded-2xl border border-[#E5DCCD] space-y-2">
              <Sprout className="w-8 h-8 text-emerald-700 mx-auto" />
              <p className="text-sm font-black text-[#222238]">
                لا توجد حملات ميدانية مسجلة حالياً
              </p>
              <p className="text-xs text-[#6B463B]">
                استخدم النموذج على اليمين لإنشاء ونشر أول حملة ميدانية رسمية.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {campaigns.map((c) => {
                const st = STATUS_META[c.status] || STATUS_META.upcoming;
                const gov = IRAQ_GOVERNORATES.find((g) => g.id === c.governorateId)?.nameAr || c.governorateId;
                return (
                  <div
                    key={c.id}
                    className="p-4 rounded-2xl bg-white border border-[#E5DCCD] shadow-xs space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="text-sm font-black text-[#222238]">{c.titleAr}</h4>
                          <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${st.cls}`}>
                            {st.label}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#6B463B] mt-1">
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5" />
                            {gov} — {c.meetingArea}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="w-3.5 h-3.5" />
                            {c.date} ({c.startTime})
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-stone-100">
                      <button
                        type="button"
                        onClick={() => handleOpenSignups(c)}
                        className="px-3 py-1.5 rounded-xl bg-[#F7F1E7] hover:bg-[#EDE4D3] text-[#222238] text-xs font-bold inline-flex items-center gap-1.5"
                      >
                        <Users className="w-3.5 h-3.5 text-[#62467D]" />
                        <span>
                          المتطوعون المسجلون ({c.registeredCount} / {c.volunteerCapacity})
                        </span>
                      </button>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleTogglePublish(c)}
                          className="px-2.5 py-1.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs font-bold inline-flex items-center gap-1"
                        >
                          {c.status === 'draft' ? (
                            <>
                              <Eye className="w-3.5 h-3.5 text-emerald-700" />
                              <span>نشر</span>
                            </>
                          ) : (
                            <>
                              <EyeOff className="w-3.5 h-3.5 text-amber-700" />
                              <span>إلغاء النشر</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => populateForEdit(c)}
                          className="px-2.5 py-1.5 rounded-xl bg-[#62467D]/10 hover:bg-[#62467D]/20 text-[#62467D] text-xs font-bold inline-flex items-center gap-1"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>تعديل</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDelete(c)}
                          className="px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold inline-flex items-center gap-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>حذف</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Volunteer Signups Panel */}
          {signupsCampaign && (
            <div className="p-4 rounded-2xl bg-[#F7F1E7] border border-[#E5DCCD] space-y-3">
              <div className="flex items-center justify-between">
                <h5 className="text-xs font-black text-[#222238]">
                  المتطوعون المسجلون في: {signupsCampaign.titleAr}
                </h5>
                <button
                  type="button"
                  onClick={() => setSignupsCampaign(null)}
                  className="text-xs font-bold text-[#6B463B] hover:underline"
                >
                  إغلاق القائمة
                </button>
              </div>
              {loadingSignups ? (
                <div className="py-4 text-center text-xs text-stone-500">جارٍ التحميل...</div>
              ) : signups.length === 0 ? (
                <p className="text-xs text-stone-600">لا يوجد متطوعون مسجلون في هذه الحملة بعد.</p>
              ) : (
                <div className="space-y-1.5 max-h-52 overflow-y-auto">
                  {signups.map((s) => (
                    <div
                      key={s.registrationId}
                      className="p-2.5 rounded-xl bg-white border border-[#E5DCCD] flex items-center justify-between text-xs"
                    >
                      <div>
                        <span className="font-bold text-[#222238]">{s.fullName}</span>
                        {s.governorate && (
                          <span className="mr-2 text-[10px] text-[#6B463B]">({s.governorate})</span>
                        )}
                      </div>
                      <span className="text-[11px] font-bold text-emerald-800">
                        {s.attended ? `حضر (${s.verifiedHours} ساعة)` : s.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
