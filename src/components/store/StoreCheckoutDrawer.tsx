'use client';

import { motion } from 'framer-motion';
import { SPRING_DRAWER, isDismissSwipe } from '@/lib/ui/motionTokens';
import {
  PulseConfirmButton,
  CelebrationBurst,
  AchievementShareCard,
} from '@/components/motion/MotionPrimitives';

import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Copy,
  Loader2,
  MapPin,
  Minus,
  Phone,
  Plus,
  Receipt,
  ShoppingBag,
  ShoppingCart,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { GOVERNORATES } from '@/data/governorates';
import { nafasAuth } from '@/lib/auth/authService';
import { sanitizeTextInput } from '@/lib/security/inputSanitizer';
import {
  formatIqd,
  formatStorePrice,
  plantStoreService,
  STORE_ORDER_STATUS_META,
  usePlantStoreCart,
} from '@/lib/store/plantStoreService';
import { StoreOrderRecord } from '@/types/store';
import { useDirectionalSlide, useErrorShake } from '@/lib/ui/motionHacks';

interface StoreCheckoutDrawerProps {
  onNavigateToStore?: () => void;
}

export const StoreCheckoutDrawer: React.FC<StoreCheckoutDrawerProps> = ({
  onNavigateToStore,
}) => {
  const {
    items,
    summary,
    isDrawerOpen,
    drawerTab,
    updateQuantity,
    removeFromCart,
    clearCart,
    closeCheckoutDrawer,
    setDrawerTab,
  } = usePlantStoreCart();

  // Customer info state
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [governorate, setGovernorate] = useState('baghdad');
  const [customerAddress, setCustomerAddress] = useState('');
  const [deliveryNotes, setDeliveryNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const { shakeClassName: submitShakeClass, shakeKey: submitShakeKey } = useErrorShake(submitError);
  const tabSlideClass = useDirectionalSlide(drawerTab === 'checkout' ? 0 : 1);
  const [completedOrder, setCompletedOrder] = useState<StoreOrderRecord | null>(null);
  const [copiedReceipt, setCopiedReceipt] = useState(false);

  // Previous orders state
  const [myOrders, setMyOrders] = useState<StoreOrderRecord[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [ordersError, setOrdersError] = useState<string | null>(null);
  const [isSignedIn, setIsSignedIn] = useState(false);

  // Sync auth prefill
  useEffect(() => {
    const unsub = nafasAuth.onAuthStateChange((session) => {
      const user = session?.user;
      setIsSignedIn(Boolean(user?.id));
      if (user) {
        setCustomerName((prev) => prev || user.fullName || '');
        if (user.governorateId && GOVERNORATES.some((g) => g.id === user.governorateId)) {
          setGovernorate(user.governorateId);
        }
      }
    });
    return unsub;
  }, []);

  // Load previous orders when switching to 'orders' tab
  useEffect(() => {
    if (!isDrawerOpen || drawerTab !== 'orders') return;
    let active = true;
    setOrdersLoading(true);
    setOrdersError(null);
    plantStoreService
      .getMyOrders()
      .then((rows) => {
        if (active) setMyOrders(rows);
      })
      .catch((err: any) => {
        if (active) setOrdersError(err?.message || 'تعذر تحميل الطلبات السابقة.');
      })
      .finally(() => {
        if (active) setOrdersLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isDrawerOpen, drawerTab]);

  if (!isDrawerOpen) return null;

  const getGovName = (govIdOrName: string) =>
    GOVERNORATES.find((g) => g.id === govIdOrName)?.nameAr || govIdOrName;

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    setSubmitting(true);
    try {
      const { order } = await plantStoreService.submitOrder({
        customerName,
        customerPhone,
        governorate: getGovName(governorate),
        customerAddress,
        deliveryNotes,
        items,
      });
      setCompletedOrder(order);
      clearCart();
    } catch (err: any) {
      setSubmitError(err?.message || 'تعذر تأكيد الطلب. يرجى التحقق من الحقول والمحاولة مجدداً.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyReceipt = async () => {
    if (!completedOrder) return;
    const linesText = completedOrder.items
      .map(
        (it, idx) =>
          `${idx + 1}. ${it.nameAr} × ${it.quantity} — ${
            it.isUnpriced || it.unitPrice === null
              ? 'السعر يُحدّد مع المشتل'
              : formatIqd(it.lineTotal)
          }`
      )
      .join('\n');

    const text = [
      `طلب متجر نَفَس — رقم ${completedOrder.orderCode}`,
      `الزبون: ${completedOrder.customerName}`,
      `الهاتف: ${completedOrder.customerPhone}`,
      `المحافظة والعنوان: ${completedOrder.governorate} — ${completedOrder.customerAddress}`,
      `المواد المطلوبة (${completedOrder.totalItemsCount} قطعة):`,
      linesText,
      `مجموع المواد المسعّرة: ${formatIqd(completedOrder.subtotalAmount)}`,
      completedOrder.hasUnpricedItems ? 'ملاحظة: توجد مواد بانتظار تسعير المشتل.' : '',
    ]
      .filter(Boolean)
      .join('\n');

    try {
      await navigator.clipboard?.writeText(text);
      setCopiedReceipt(true);
      setTimeout(() => setCopiedReceipt(false), 2200);
    } catch {
      // ignore clipboard restriction
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[60] bg-[#222238]/75 backdrop-blur-sm flex justify-end font-arabic text-right"
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-labelledby="store-checkout-title"
      onClick={closeCheckoutDrawer}
    >
      <motion.div
        initial={{ x: '-100%' }}
        animate={{ x: 0 }}
        exit={{ x: '-100%' }}
        transition={SPRING_DRAWER}
        drag="x"
        dragConstraints={{ left: -160, right: 0 }}
        dragElastic={{ left: 0.25, right: 0.04 }}
        dragSnapToOrigin
        onDragEnd={(_, info) => {
          if (isDismissSwipe(info.offset.x, info.velocity.x, true)) {
            closeCheckoutDrawer();
          }
        }}
        className="nafas-drawer-panel w-full max-w-xl bg-[#F7F1E7] h-full shadow-2xl border-r border-[#6B463B]/20 flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Drawer Header */}
        <div className="bg-[#222238] text-[#F7F1E7] px-5 py-4 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-emerald-400" />
            <div>
              <h2 id="store-checkout-title" className="text-sm sm:text-base font-black text-white">
                سلة نَفَس وإتمام الطلب
              </h2>
              <p className="text-[11px] text-[#B797D0]">
                تجهيز مباشر من المشتل وتوصيل للمحافظات العراقية
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={closeCheckoutDrawer}
            aria-label="إغلاق السلة"
            className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Drawer Tabs */}
        <div className="bg-white border-b border-[#6B463B]/15 px-4 py-2 flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setCompletedOrder(null);
              setDrawerTab('checkout');
            }}
            className={`flex-1 py-2 px-3 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition-all ${
              drawerTab === 'checkout'
                ? 'bg-[#62467D] text-white shadow-sm'
                : 'bg-[#F7F1E7]/70 text-[#222238] hover:bg-[#F7F1E7]'
            }`}
          >
            <ShoppingCart className="w-3.5 h-3.5" />
            <span>السلة والطلب ({summary.totalItemsCount})</span>
          </button>

          <button
            type="button"
            onClick={() => setDrawerTab('orders')}
            className={`flex-1 py-2 px-3 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition-all ${
              drawerTab === 'orders'
                ? 'bg-[#62467D] text-white shadow-sm'
                : 'bg-[#F7F1E7]/70 text-[#222238] hover:bg-[#F7F1E7]'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>طلباتي السابقة</span>
          </button>
        </div>

        {/* Body */}
        <div key={drawerTab} className={`flex-1 overflow-y-auto p-4 sm:p-5 space-y-5 ${tabSlideClass}`}>
          {drawerTab === 'orders' ? (
            <div className="space-y-3">
              {ordersLoading ? (
                <div className="p-10 text-center text-xs text-[#6B463B] flex flex-col items-center gap-2">
                  <Loader2 className="w-6 h-6 animate-spin text-[#62467D]" />
                  <span>جارٍ تحميل طلباتك...</span>
                </div>
              ) : ordersError ? (
                <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold">
                  {ordersError}
                </div>
              ) : !isSignedIn && myOrders.length === 0 ? (
                <div className="p-8 rounded-3xl bg-white border border-[#6B463B]/15 text-center space-y-2">
                  <Clock className="w-8 h-8 text-[#B797D0] mx-auto" />
                  <h3 className="text-sm font-black text-[#222238]">
                    سجّل الدخول لمتابعة حالة طلباتك السحابية
                  </h3>
                  <p className="text-xs text-[#6B463B]">
                    يمكنك إرسال الطلب كزائر أيضاً؛ والاحتفاظ برقم الطلب للتواصل المباشر مع المشتل.
                  </p>
                </div>
              ) : myOrders.length === 0 ? (
                <div className="p-8 rounded-3xl bg-white border border-[#6B463B]/15 text-center space-y-2">
                  <ShoppingBag className="w-8 h-8 text-[#B797D0] mx-auto" />
                  <h3 className="text-sm font-black text-[#222238]">لا توجد طلبات سابقة بعد</h3>
                  <p className="text-xs text-[#6B463B]">
                    تصفح النباتات والعلاجات الزراعية وأضف ما تحتاجه إلى السلة.
                  </p>
                </div>
              ) : (
                myOrders.map((ord) => {
                  const statusMeta = STORE_ORDER_STATUS_META[ord.status];
                  return (
                    <div
                      key={ord.id}
                      className="bg-white rounded-2xl border border-[#6B463B]/15 p-4 space-y-3 shadow-sm"
                    >
                      <div className="flex items-center justify-between gap-2 border-b border-stone-100 pb-2">
                        <div>
                          <span className="font-mono text-xs font-black text-[#62467D]">
                            {ord.orderCode}
                          </span>
                          <span className="block text-[10px] text-stone-500">
                            {new Date(ord.createdAt).toLocaleString('ar-IQ')}
                          </span>
                        </div>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${statusMeta.badgeClass}`}
                        >
                          {statusMeta.labelAr}
                        </span>
                      </div>

                      <div className="space-y-1 text-xs">
                        {ord.items.map((line, i) => (
                          <div key={i} className="flex items-center justify-between gap-2">
                            <span className="text-[#222238] font-bold">
                              {line.nameAr} × {line.quantity}
                            </span>
                            <span className="text-[#6B463B] font-mono text-[11px]">
                              {line.isUnpriced || line.unitPrice === null
                                ? 'يُحدّد مع المشتل'
                                : formatIqd(line.lineTotal)}
                            </span>
                          </div>
                        ))}
                      </div>

                      <div className="pt-2 border-t border-stone-100 flex items-center justify-between text-xs font-black text-[#222238]">
                        <span>المجموع ({ord.totalItemsCount} قطعة):</span>
                        <span className="font-mono text-[#62467D]">
                          {ord.totalAmount > 0 ? formatIqd(ord.totalAmount) : 'بانتظار تسعير المشتل'}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          ) : completedOrder ? (
            /* Rich Order Receipt Card */
            <div className="bg-white rounded-3xl border-2 border-emerald-300 p-5 sm:p-6 space-y-5 shadow-md">
              <CelebrationBurst triggerKey={completedOrder.orderCode} />
              <div className="text-center space-y-2">
                <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-8 h-8" />
                </div>
                <h3 className="text-lg font-black text-[#222238]">
                  تم استلام طلبك بنجاح وإحالته للمشتل
                </h3>
                <p className="text-xs text-[#6B463B]">
                  سيتواصل معك فريق التوصيل والمشتل قريباً لتأكيد وقت التسليم.
                </p>
                <div className="inline-block px-4 py-2 rounded-2xl bg-[#F7F1E7] border border-[#62467D]/30 font-mono text-base font-black text-[#62467D]">
                  {completedOrder.orderCode}
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-[#F7F1E7]/70 border border-[#6B463B]/15 space-y-1 text-xs">
                <div>
                  <strong>الزبون:</strong> {completedOrder.customerName}
                </div>
                <div>
                  <strong>الهاتف:</strong> <span dir="ltr">{completedOrder.customerPhone}</span>
                </div>
                <div>
                  <strong>العنوان:</strong> {completedOrder.governorate} — {completedOrder.customerAddress}
                </div>
              </div>

              <div className="space-y-2">
                <h4 className="text-xs font-black text-[#222238] flex items-center gap-1.5">
                  <Receipt className="w-4 h-4 text-[#62467D]" />
                  <span>حساب الشغلات التي اشتريتها ({completedOrder.totalItemsCount} قطعة):</span>
                </h4>
                <div className="divide-y divide-stone-100 border border-stone-200 rounded-2xl px-3">
                  {completedOrder.items.map((line, idx) => (
                    <div key={idx} className="py-2 flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-[#222238]">
                        {line.nameAr} × {line.quantity}
                      </span>
                      <span className="font-mono text-[#6B463B]">
                        {line.isUnpriced || line.unitPrice === null
                          ? 'يُحدّد مع المشتل'
                          : formatIqd(line.lineTotal)}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="flex items-center justify-between pt-2 text-xs sm:text-sm font-black text-[#222238]">
                  <span>المجموع الكلي للمواد المسعّرة:</span>
                  <span className="font-mono text-emerald-800">
                    {completedOrder.subtotalAmount > 0
                      ? formatIqd(completedOrder.subtotalAmount)
                      : 'بانتظار تسعير المشتل'}
                  </span>
                </div>
              </div>

              <AchievementShareCard
                title="تم تأكيد طلبك من متجر نَفَس!"
                subtitle={`طلب رقم ${completedOrder.orderCode} قيد المتابعة مع المشتل والتوصيل.`}
                codeLabel={completedOrder.orderCode}
                shareText={`طلبت نباتات ومستلزمات زراعية من متجر نَفَس البيئي — رمز الطلب: ${completedOrder.orderCode}`}
                badgeText="متجر نَفَس الأخضر"
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <PulseConfirmButton
                  type="button"
                  onClick={handleCopyReceipt}
                  confirmed={copiedReceipt}
                  label={
                    <span className="inline-flex items-center gap-1.5">
                      <Copy className="w-4 h-4" />
                      <span>نسخ ملخص الطلب</span>
                    </span>
                  }
                  confirmedLabel="تم نسخ الملخص"
                  className="py-2.5 px-4 rounded-xl bg-[#62467D] hover:bg-[#52386A] text-white text-xs font-black flex items-center justify-center gap-1.5"
                />

                <button
                  type="button"
                  onClick={() => {
                    setCompletedOrder(null);
                    closeCheckoutDrawer();
                    if (onNavigateToStore) onNavigateToStore();
                  }}
                  className="py-2.5 px-4 rounded-xl border border-[#6B463B]/25 bg-white hover:bg-[#F7F1E7] text-[#222238] text-xs font-black"
                >
                  متابعة التصفح في المتجر
                </button>
              </div>
            </div>
          ) : items.length === 0 ? (
            <div className="bg-white rounded-3xl border border-[#6B463B]/15 p-8 text-center space-y-3">
              <ShoppingCart className="w-10 h-10 text-[#B797D0] mx-auto" />
              <h3 className="text-base font-black text-[#222238]">سلة المشتريات فارغة</h3>
              <p className="text-xs text-[#6B463B]">
                يمكنك إضافة تربة البتموز أو الأسمدة أو النباتات مباشرة من المتجر أو الصيدلية النباتية.
              </p>
              <button
                type="button"
                onClick={() => {
                  closeCheckoutDrawer();
                  if (onNavigateToStore) onNavigateToStore();
                }}
                className="px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-black"
              >
                الانتقال إلى متجر النباتات
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmitOrder} className="space-y-5">
              {/* TOP SECTION: Customer Information */}
              <div className="bg-white rounded-2xl border border-[#6B463B]/20 p-4 space-y-3.5 shadow-sm">
                <div className="flex items-center gap-2 border-b border-stone-100 pb-2">
                  <User className="w-4 h-4 text-[#62467D]" />
                  <h3 className="text-sm font-black text-[#222238]">
                    معلومات الزبون والتوصيل
                  </h3>
                </div>

                {submitError && (
                  <div
                    key={submitShakeKey}
                    className={`p-3 rounded-xl bg-rose-50 border border-rose-300 text-rose-800 text-xs font-bold ${submitShakeClass}`}
                  >
                    {submitError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block font-bold text-[#6B463B] mb-1">
                      اسم الزبون *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={100}
                      value={customerName}
                      onChange={(e) => setCustomerName(sanitizeTextInput(e.target.value, 100))}
                      placeholder="الاسم الكامل للمستلم"
                      className="w-full px-3 py-2 rounded-xl border border-[#6B463B]/25 bg-[#F7F1E7]/50 text-[#222238] focus:outline-none focus:ring-2 focus:ring-[#62467D]"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-[#6B463B] mb-1">
                      رقم الهاتف *
                    </label>
                    <div className="relative">
                      <Phone className="w-3.5 h-3.5 text-[#6B463B] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="tel"
                        required
                        dir="ltr"
                        maxLength={25}
                        value={customerPhone}
                        onChange={(e) => setCustomerPhone(sanitizeTextInput(e.target.value, 25))}
                        placeholder="07XX XXX XXXX"
                        className="w-full pr-8 pl-3 py-2 rounded-xl border border-[#6B463B]/25 bg-[#F7F1E7]/50 text-[#222238] text-left focus:outline-none focus:ring-2 focus:ring-[#62467D]"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block font-bold text-[#6B463B] mb-1">
                      المحافظة *
                    </label>
                    <select
                      value={governorate}
                      onChange={(e) => setGovernorate(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-[#6B463B]/25 bg-[#F7F1E7]/50 text-[#222238] font-bold focus:outline-none focus:ring-2 focus:ring-[#62467D]"
                    >
                      {GOVERNORATES.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.nameAr}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold text-[#6B463B] mb-1">
                      العنوان التفصيلي *
                    </label>
                    <div className="relative">
                      <MapPin className="w-3.5 h-3.5 text-[#6B463B] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        required
                        maxLength={300}
                        value={customerAddress}
                        onChange={(e) => setCustomerAddress(sanitizeTextInput(e.target.value, 300))}
                        placeholder="الحي، الشارع، أقرب نقطة دالة..."
                        className="w-full pr-8 pl-3 py-2 rounded-xl border border-[#6B463B]/25 bg-[#F7F1E7]/50 text-[#222238] focus:outline-none focus:ring-2 focus:ring-[#62467D]"
                      />
                    </div>
                  </div>
                </div>

                <div className="text-xs">
                  <label className="block font-bold text-[#6B463B] mb-1">
                    ملاحظات إضافية (اختياري)
                  </label>
                  <input
                    type="text"
                    maxLength={500}
                    value={deliveryNotes}
                    onChange={(e) => setDeliveryNotes(sanitizeTextInput(e.target.value, 500, true))}
                    placeholder="وقت الاستلام المفضل أو أي تعليمات للمندوب..."
                    className="w-full px-3 py-2 rounded-xl border border-[#6B463B]/25 bg-[#F7F1E7]/50 text-[#222238] focus:outline-none focus:ring-2 focus:ring-[#62467D]"
                  />
                </div>
              </div>

              {/* BOTTOM SECTION: Exact Itemized Account */}
              <div className="bg-white rounded-2xl border-2 border-[#62467D]/25 p-4 space-y-3.5 shadow-sm">
                <div className="flex items-center justify-between border-b border-stone-100 pb-2">
                  <div className="flex items-center gap-2">
                    <Receipt className="w-4 h-4 text-[#62467D]" />
                    <h3 className="text-sm font-black text-[#222238]">
                      حساب الشغلات التي اشتراها بالضبط
                    </h3>
                  </div>
                  <span className="text-[11px] font-bold text-[#62467D]">
                    {summary.totalItemsCount} قطعة
                  </span>
                </div>

                <div className="divide-y divide-stone-100">
                  {items.map((entry) => {
                    const line = summary.lines.find((l) => l.productId === entry.product.id);
                    return (
                      <div key={entry.product.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="font-black text-[#222238] truncate">
                            {entry.product.nameAr}
                          </div>
                          <div className="text-[11px] text-[#6B463B] flex flex-wrap items-center gap-2">
                            <span>
                              سعر المفرد:{' '}
                              {!line || line.isUnpriced || line.unitPrice === null
                                ? 'يُحدّد من المشتل'
                                : formatStorePrice(line.unitPrice, line.priceLabel)}
                            </span>
                            <span>·</span>
                            <span className="font-bold text-[#62467D]">
                              السطر:{' '}
                              {!line || line.isUnpriced || line.unitPrice === null
                                ? 'يُحدّد عند التأكيد'
                                : formatIqd(line.lineTotal)}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => updateQuantity(entry.product.id, entry.quantity + 1)}
                            aria-label={`زيادة ${entry.product.nameAr}`}
                            className="w-7 h-7 rounded-lg bg-[#F7F1E7] hover:bg-[#62467D] hover:text-white text-[#222238] flex items-center justify-center transition-colors"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                          <span className="w-6 text-center font-mono font-black text-[#222238]">
                            {entry.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateQuantity(entry.product.id, entry.quantity - 1)}
                            aria-label={`إنقاص ${entry.product.nameAr}`}
                            className="w-7 h-7 rounded-lg bg-[#F7F1E7] hover:bg-rose-600 hover:text-white text-[#222238] flex items-center justify-center transition-colors"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeFromCart(entry.product.id)}
                            aria-label={`حذف ${entry.product.nameAr}`}
                            className="p-1.5 text-stone-400 hover:text-rose-600 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Exact Summary Totals Footer */}
                <div className="bg-[#F7F1E7]/70 rounded-2xl p-3.5 space-y-2 text-xs border border-[#6B463B]/15">
                  <div className="flex items-center justify-between">
                    <span className="text-[#6B463B] font-bold">إجمالي عدد القطع:</span>
                    <span className="font-mono font-black text-[#222238]">
                      {summary.totalItemsCount}
                    </span>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-[#6B463B] font-bold">مجموع قيمة المواد:</span>
                    <span className="font-mono font-black text-[#222238]">
                      {summary.pricedItemsSubtotal > 0
                        ? formatIqd(summary.pricedItemsSubtotal)
                        : 'قيد التسعير من المشتل'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-[#6B463B] font-bold">أجور التوصيل:</span>
                    <span className="font-bold text-[#62467D]">
                      {summary.deliveryFee > 0
                        ? formatIqd(summary.deliveryFee)
                        : 'تُحدّد حسب المحافظة / المشتل'}
                    </span>
                  </div>

                  <div className="pt-2 border-t border-[#6B463B]/20 flex items-center justify-between text-sm font-black text-[#222238]">
                    <span>المجموع الكلي النهائي:</span>
                    <span className="font-mono text-emerald-800">
                      {summary.grandTotal > 0
                        ? formatIqd(summary.grandTotal)
                        : 'يُحدّد عند تأكيد الطلب'}
                    </span>
                  </div>

                  {summary.hasUnpricedItems && (
                    <p className="text-[11px] text-[#6B463B] font-semibold pt-1">
                      ملاحظة: السلة تحتوي على {summary.unpricedItemsCount} قطعة لم يُثبّت سعرها بعد؛ سيزودك المشتل بالسعر الدقيق قبل الإرسال.
                    </p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3.5 rounded-2xl bg-emerald-700 hover:bg-emerald-600 text-white text-sm font-black shadow-lg flex items-center justify-center gap-2 transition-all active:scale-95 disabled:opacity-60"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>جارٍ إرسال الطلب للمشتل...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>تأكيد وإرسال الطلب</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
};
