'use client';

import React, { useState, useEffect } from 'react';
import {
  X,
  HelpCircle,
  Send,
  Mail,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ChevronDown,
  MessageSquare,
  ShieldCheck,
} from 'lucide-react';
import { nafasAuth } from '@/lib/auth/authService';
import { nafasSupport } from '@/lib/support/supportService';
import { OrchidMotif } from '@/components/brand/OrchidMotif';
import { isSafeName, sanitizeAndTrim, sanitizeTextInput } from '@/lib/security/inputSanitizer';
import { useErrorShake } from '@/lib/ui/motionHacks';

interface HelpCenterModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const FAQ_ITEMS = [
  {
    q: 'كيف أسجل الدخول أو أؤكد حسابي؟',
    a: 'بعد إنشاء حساب جديد، قد يصلك رابط تأكيد إلى بريدك الإلكتروني. افتح الرسالة واضغط على رابط التفعيل، ثم سجل الدخول بنفس البريد وكلمة المرور.',
  },
  {
    q: 'كيف أبلغ عن تلوث أو مخالفة بيئية؟',
    a: 'اضغط على زر "بلّغ عن مشكلة" في الشريط العلوي أو من الخريطة، وحدد الموقع ونوع البلاغ وأرفق صورة واضحة.',
  },
  {
    q: 'كيف أشارك في الحملات التطوعية وأحصل على شهادة؟',
    a: 'انتقل إلى قسم "الحملات" واختر الحملة المناسبة لمحافظتك ثم اضغط تسجيل. بعد حضورك واعتماد المنسق تصدر لك شهادة موثقة في جواز المتطوع.',
  },
  {
    q: 'كيف أكسب نقاط الأثر وأستبدلها بالمكافآت؟',
    a: 'تكسب نقاط الأثر تلقائياً عند اعتماد بلاغ بيئي (+30)، أو زراعة وتوثيق شجرة (+50)، أو إتمام ورشة (+40)، أو المشاركة بحملة ميدانية (+100)، ويمكنك استبدالها بقسائم وشهادات من ملفك الشخصي.',
  },
];

export const HelpCenterModal: React.FC<HelpCenterModalProps> = ({ isOpen, onClose }) => {
  const [name, setName] = useState('');
  const [senderEmail, setSenderEmail] = useState('');
  const [category, setCategory] = useState('مشكلة تقنية');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [sentSuccess, setSentSuccess] = useState(false);
  const [ticketId, setTicketId] = useState<string>('');
  const [sendError, setSendError] = useState<string | null>(null);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const { shakeClassName: errorShakeClass, shakeKey: errorShakeKey } = useErrorShake(sendError);

  useEffect(() => {
    if (isOpen) {
      const user = nafasAuth.getCurrentUser();
      if (user) {
        if (!name && user.fullName) setName(user.fullName);
        if (!senderEmail && user.email) setSenderEmail(user.email);
      }
      setSendError(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSendError(null);

    const cleanName = sanitizeAndTrim(name, 80);
    const cleanEmail = sanitizeAndTrim(senderEmail, 254).toLowerCase();
    const cleanMessage = sanitizeAndTrim(message, 2000, true);

    if (!cleanName || !cleanEmail || !cleanMessage) {
      setSendError('يرجى ملء الاسم وبريدك الإلكتروني ونص الرسالة.');
      return;
    }
    if (!isSafeName(cleanName, 2, 80)) {
      setSendError('يرجى إدخال اسم صالح دون رموز غير مسموحة.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setSendError('يرجى إدخال بريد إلكتروني صالح للرد عليك.');
      return;
    }
    if (cleanMessage.length < 5) {
      setSendError('يرجى كتابة تفاصيل واضحة للرسالة (5 أحرف على الأقل).');
      return;
    }

    setSending(true);
    try {
      const res = await nafasSupport.submitSupportMessage({
        name: cleanName,
        email: cleanEmail,
        category,
        message: cleanMessage,
      });
      setTicketId(res.ticketId);
      setSentSuccess(true);
      setMessage('');
    } catch (err: any) {
      setSendError(
        err?.message || 'تعذّر إرسال الرسالة حالياً. يرجى المحاولة مرة أخرى بعد قليل.'
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-nafas-silt/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div
        className="nafas-dialog-enter relative bg-nafas-ivory w-full max-w-2xl rounded-3xl shadow-2xl border border-[#6B463B]/20 overflow-hidden text-right font-arabic"
        role="dialog"
        aria-modal="true"
        aria-labelledby="help-center-title"
      >
        {/* Header */}
        <div className="bg-nafas-silt text-nafas-limestone px-6 py-4 flex items-center justify-between border-b border-white/10">
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] p-1.5 rounded-full hover:bg-white/10 text-white transition-colors flex items-center justify-center"
            aria-label="إغلاق مركز المساعدة"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-2">
            <OrchidMotif variant="icon" size="sm" />
            <h2 id="help-center-title" className="font-black text-lg text-nafas-limestone">
              مركز المساعدة والدعم
            </h2>
            <HelpCircle className="w-5 h-5 text-nafas-misty" />
          </div>
        </div>

        {/* Content */}
        <div className="p-6 sm:p-7 space-y-6 max-h-[82vh] overflow-y-auto">
          {/* Quick FAQ */}
          <div className="space-y-2.5">
            <h3 className="text-sm font-black text-nafas-silt flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-nafas-blue" />
              <span>أسئلة شائعة سريعة</span>
            </h3>
            <div className="space-y-2">
              {FAQ_ITEMS.map((item, idx) => {
                const isExpanded = openFaqIdx === idx;
                return (
                  <div
                    key={idx}
                    className="rounded-2xl border border-nafas-reed/25 bg-white overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFaqIdx(isExpanded ? null : idx)}
                      aria-expanded={isExpanded}
                      className="w-full px-4 py-3 flex items-center justify-between text-xs sm:text-sm font-bold text-nafas-silt hover:bg-nafas-sand/30 transition-colors"
                    >
                      <span>{item.q}</span>
                      <ChevronDown
                        className={`w-4 h-4 text-nafas-blue transition-transform duration-200 shrink-0 ${
                          isExpanded ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    <div
                      className="nafas-accordion-grid"
                      data-open={isExpanded ? 'true' : 'false'}
                    >
                      <div className="nafas-accordion-inner">
                        <div className="px-4 pb-3 text-xs text-stone-600 leading-relaxed border-t border-nafas-reed/15 pt-2.5">
                          {item.a}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Direct Support Form */}
          <div className="bg-white p-5 rounded-2xl border border-nafas-reed/25 space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div>
                <h3 className="text-sm font-black text-nafas-silt flex items-center gap-2">
                  <Mail className="w-4 h-4 text-nafas-blue" />
                  <span>تواصل مباشر مع فريق الدعم</span>
                </h3>
                <p className="text-[11px] text-stone-600 mt-0.5 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                  <span>
                    نستخدم بريدك للرد عليك فقط — رسالتك تصل مباشرة لفريق دعم نَفَس بسرية تامة.
                  </span>
                </p>
              </div>
            </div>

            {sentSuccess ? (
              <div className="p-5 rounded-2xl bg-emerald-50 border border-emerald-200 text-center space-y-3">
                <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
                <h4 className="text-sm font-black text-emerald-950">
                  تم استلام رسالتك في مركز دعم نَفَس بنجاح!
                </h4>
                <p className="text-xs text-emerald-800 leading-relaxed">
                  شكراً لتواصلك معنا. تم تسجيل رسالتك وإشعار فريق الدعم للرد على بريدك الإلكتروني في أقرب وقت.
                </p>
                {ticketId && (
                  <p className="text-[11px] font-mono font-bold text-emerald-900">
                    رقم التذكرة: {ticketId.slice(0, 8).toUpperCase()}
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setSentSuccess(false);
                    setTicketId('');
                  }}
                  className="px-4 py-2 rounded-xl bg-emerald-700 text-white text-xs font-bold hover:bg-emerald-800 transition-colors"
                >
                  إرسال رسالة أخرى
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-3">
                {sendError && (
                  <div
                    key={errorShakeKey}
                    className={`p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs flex items-start gap-2 ${errorShakeClass}`}
                  >
                    <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <span>{sendError}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">
                      الاسم الكامل
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={80}
                      value={name}
                      onChange={(e) => setName(sanitizeTextInput(e.target.value, 80))}
                      placeholder="اسمك الكريم"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-nafas-sand/20 text-xs text-stone-900 focus:ring-2 focus:ring-nafas-blue outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">
                      بريدك الإلكتروني (للرد عليك)
                    </label>
                    <input
                      type="email"
                      required
                      maxLength={254}
                      value={senderEmail}
                      onChange={(e) => setSenderEmail(sanitizeTextInput(e.target.value, 254))}
                      placeholder="your-email@domain.com"
                      dir="ltr"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-nafas-sand/20 text-xs text-stone-900 focus:ring-2 focus:ring-nafas-blue outline-none text-left"
                    />
                    <p className="text-[10px] text-stone-500 mt-1">
                      نستخدم بريدك للرد عليك فقط — رسالتك تصل مباشرة لفريق دعم نَفَس بسرية تامة
                    </p>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">
                    نوع الطلب
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-nafas-sand/20 text-xs text-stone-900 focus:ring-2 focus:ring-nafas-blue outline-none"
                  >
                    <option value="مشكلة تقنية">مشكلة تقنية أو تسجيل دخول</option>
                    <option value="استفسار عام">استفسار عام</option>
                    <option value="اقتراح تطوير">اقتراح لتطوير المنصة</option>
                    <option value="شراكة أو تطوع">طلب شراكة أو تنسيق حملة</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">
                    تفاصيل الرسالة
                  </label>
                  <textarea
                    required
                    rows={4}
                    maxLength={2000}
                    value={message}
                    onChange={(e) => setMessage(sanitizeTextInput(e.target.value, 2000, true))}
                    placeholder="اكتب مشكلتك أو استفسارك بوضوح هنا..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-nafas-sand/20 text-xs text-stone-900 focus:ring-2 focus:ring-nafas-blue outline-none resize-none"
                  />
                </div>

                <div className="pt-1">
                  <button
                    type="submit"
                    disabled={sending}
                    className="w-full min-h-[44px] py-3 px-4 rounded-xl bg-nafas-blue hover:bg-nafas-blue-dark text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors disabled:opacity-60 active:scale-[0.98]"
                  >
                    {sending ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>جاري الإرسال...</span>
                      </>
                    ) : (
                      <>
                        <Send className="w-4 h-4" />
                        <span>إرسال رسالة للدعم</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
