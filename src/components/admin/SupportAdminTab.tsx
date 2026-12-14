'use client';

import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Copy,
  Inbox,
  Loader2,
  MessageSquare,
  RefreshCw,
  Save,
  ShieldAlert,
} from 'lucide-react';
import {
  nafasSupport,
  SupportMessageRecord,
  SupportTicketStatus,
} from '@/lib/support/supportService';
import { sanitizeTextInput } from '@/lib/security/inputSanitizer';

const STATUS_LABELS: Record<SupportTicketStatus, { label: string; badge: string }> = {
  open: { label: 'جديدة', badge: 'bg-amber-100 text-amber-900 border-amber-300' },
  in_progress: { label: 'قيد المتابعة', badge: 'bg-blue-100 text-blue-900 border-blue-300' },
  resolved: { label: 'تم الحل', badge: 'bg-emerald-100 text-emerald-900 border-emerald-300' },
  archived: { label: 'مؤرشفة', badge: 'bg-stone-100 text-stone-700 border-stone-300' },
};

export const SupportAdminTab: React.FC = () => {
  const [tickets, setTickets] = useState<SupportMessageRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'all' | SupportTicketStatus>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadTickets = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const list = await nafasSupport.listMessagesForStaff();
      setTickets(list);
      if (list.length > 0 && !selectedId) {
        setSelectedId(list[0].id);
        setReplyDraft(list[0].adminReply || '');
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'تعذّر جلب رسائل الدعم الفني.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTickets();
  }, []);

  const filtered = tickets.filter((t) =>
    statusFilter === 'all' ? true : t.status === statusFilter
  );

  const selectedTicket = tickets.find((t) => t.id === selectedId) || null;

  const handleSelect = (t: SupportMessageRecord) => {
    setSelectedId(t.id);
    setReplyDraft(t.adminReply || '');
    setFeedback(null);
  };

  const handleSaveTicket = async (nextStatus?: SupportTicketStatus) => {
    if (!selectedTicket) return;
    setSaving(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      const targetStatus = nextStatus || selectedTicket.status;
      await nafasSupport.updateTicketForStaff(selectedTicket.id, {
        status: targetStatus,
        adminReply: replyDraft,
      });
      setFeedback('تم حفظ حالة التذكرة وملاحظة الرد بنجاح.');
      await loadTickets();
    } catch (err: any) {
      setErrorMsg(err?.message || 'تعذّر تحديث التذكرة.');
    } finally {
      setSaving(false);
    }
  };

  const handleCopyEmail = async (email: string) => {
    try {
      await navigator.clipboard.writeText(email);
      setFeedback('تم نسخ بريد المرسل للرد عليه.');
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-4 font-arabic text-right" dir="rtl">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#F7F1E7] p-4 rounded-2xl border border-[#E5DCCD]">
        <div className="flex items-center gap-2">
          <Inbox className="w-5 h-5 text-[#62467D]" />
          <div>
            <h3 className="text-sm font-black text-[#222238]">
              صندوق رسائل الدعم الفني ({tickets.length})
            </h3>
            <p className="text-[11px] text-[#6B463B]">
              تصل جميع رسائل مركز المساعدة هنا بسرية تامة دون كشف أي بريد إداري للزوار.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(['all', 'open', 'in_progress', 'resolved', 'archived'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                statusFilter === st
                  ? 'bg-[#62467D] text-white border-[#62467D]'
                  : 'bg-white text-[#222238] border-[#E5DCCD] hover:bg-stone-50'
              }`}
            >
              {st === 'all' ? 'الكل' : STATUS_LABELS[st].label}
            </button>
          ))}

          <button
            type="button"
            onClick={loadTickets}
            className="p-2 rounded-xl bg-white border border-[#E5DCCD] text-[#222238] hover:bg-stone-50"
            title="تحديث"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {feedback && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold">
          {feedback}
        </div>
      )}
      {errorMsg && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-900 text-xs font-bold flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {loading ? (
        <div className="p-10 text-center text-xs text-stone-500 flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>جارٍ تحميل رسائل الدعم...</span>
        </div>
      ) : filtered.length === 0 ? (
        <div className="p-10 rounded-2xl bg-white border border-[#E5DCCD] text-center space-y-2">
          <MessageSquare className="w-8 h-8 text-stone-400 mx-auto" />
          <p className="text-sm font-bold text-[#222238]">لا توجد رسائل دعم في هذا التصنيف حالياً</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Ticket List */}
          <div className="lg:col-span-5 space-y-2 max-h-[60vh] overflow-y-auto pr-1">
            {filtered.map((t) => {
              const active = t.id === selectedId;
              const st = STATUS_LABELS[t.status] || STATUS_LABELS.open;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => handleSelect(t)}
                  className={`w-full text-right p-3.5 rounded-2xl border transition-all space-y-1.5 ${
                    active
                      ? 'bg-[#62467D]/10 border-[#62467D] shadow-sm'
                      : 'bg-white border-[#E5DCCD] hover:bg-stone-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black text-[#222238] truncate">
                      {t.senderName}
                    </span>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${st.badge}`}>
                      {st.label}
                    </span>
                  </div>
                  <div className="text-[11px] font-bold text-[#62467D]">{t.category}</div>
                  <p className="text-xs text-stone-600 line-clamp-2">{t.message}</p>
                  <div className="flex items-center justify-between text-[10px] text-stone-400 pt-1">
                    <span dir="ltr">{t.senderEmail}</span>
                    <span>{new Date(t.createdAt).toLocaleDateString('ar-IQ')}</span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Selected Ticket Detail */}
          <div className="lg:col-span-7 bg-white rounded-2xl border border-[#E5DCCD] p-5 space-y-4">
            {selectedTicket ? (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E5DCCD] pb-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="text-sm font-black text-[#222238]">
                        {selectedTicket.senderName}
                      </h4>
                      <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#F7F1E7] text-[#6B463B]">
                        {selectedTicket.category}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 mt-1">
                      <span className="text-xs font-mono text-stone-700" dir="ltr">
                        {selectedTicket.senderEmail}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopyEmail(selectedTicket.senderEmail)}
                        className="px-2 py-0.5 rounded-lg bg-stone-100 hover:bg-stone-200 text-[10px] font-bold text-stone-800 inline-flex items-center gap-1"
                      >
                        <Copy className="w-3 h-3" />
                        <span>نسخ البريد للرد</span>
                      </button>
                    </div>
                  </div>
                  <div className="text-[11px] text-stone-500 flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    <span>{new Date(selectedTicket.createdAt).toLocaleString('ar-IQ')}</span>
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-[#F7F1E7]/60 border border-[#E5DCCD] text-xs text-[#222238] whitespace-pre-wrap leading-relaxed">
                  {selectedTicket.message}
                </div>

                <div className="space-y-2">
                  <label className="block text-xs font-bold text-[#6B463B]">
                    رد أو ملاحظات فريق الدعم (تُحفظ في سجل التذكرة):
                  </label>
                  <textarea
                    rows={3}
                    maxLength={2000}
                    value={replyDraft}
                    onChange={(e) => setReplyDraft(sanitizeTextInput(e.target.value, 2000, true))}
                    placeholder="دوّن ملخص الرد أو الإجراء المتخذ..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5DCCD] bg-[#F7F1E7]/30 text-xs text-[#222238]"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleSaveTicket('resolved')}
                    className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>تحديد كـ «تم الحل» وحفظ</span>
                  </button>

                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleSaveTicket('in_progress')}
                    className="px-3.5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>قيد المتابعة</span>
                  </button>

                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleSaveTicket('archived')}
                    className="px-3.5 py-2 rounded-xl bg-stone-200 hover:bg-stone-300 text-stone-800 text-xs font-bold disabled:opacity-50"
                  >
                    أرشفة
                  </button>
                </div>
              </>
            ) : (
              <p className="text-xs text-stone-500 text-center py-8">
                اختر رسالة من القائمة لعرض تفاصيلها والرد عليها.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
