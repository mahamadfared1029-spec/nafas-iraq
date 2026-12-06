'use client';

import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Loader2,
  MessageCircle,
  Package,
  Phone,
  Plus,
  RefreshCw,
  ShoppingBag,
  Trash2,
  Truck,
  Upload,
} from 'lucide-react';
import {
  formatIqd,
  formatStorePrice,
  plantStoreService,
  STORE_CATEGORY_META,
  STORE_ORDER_STATUS_META,
} from '@/lib/store/plantStoreService';
import { IMAGE_ACCEPT_ATTR } from '@/lib/security/imageUploadValidator';
import { sanitizeTextInput } from '@/lib/security/inputSanitizer';
import {
  StoreOrderRecord,
  StoreOrderStatus,
  StoreProduct,
  StoreProductCategory,
} from '@/types/store';
import { StoreProductVisual } from '@/components/store/StoreProductVisual';

export const StoreAdminTab: React.FC = () => {
  const [subTab, setSubTab] = useState<'catalog' | 'orders'>('catalog');
  const [products, setProducts] = useState<StoreProduct[]>([]);
  const [orders, setOrders] = useState<StoreOrderRecord[]>([]);
  const [orderStatusFilter, setOrderStatusFilter] = useState<string>('all');
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Product Form State
  const [editingId, setEditingId] = useState<string>('');
  const [slug, setSlug] = useState<string>('');
  const [nameAr, setNameAr] = useState('');
  const [subtitleAr, setSubtitleAr] = useState('');
  const [category, setCategory] = useState<StoreProductCategory>('plants');
  const [nurseryName, setNurseryName] = useState('');
  const [priceAmountInput, setPriceAmountInput] = useState('');
  const [priceLabel, setPriceLabel] = useState('');
  const [descriptionAr, setDescriptionAr] = useState('');
  const [usageInstructionsAr, setUsageInstructionsAr] = useState('');
  const [treatmentTagsInput, setTreatmentTagsInput] = useState('');
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [isFeatured, setIsFeatured] = useState(false);
  const [inStock, setInStock] = useState(true);
  const [sortOrder, setSortOrder] = useState(0);
  const [savingProduct, setSavingProduct] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  // Order edits map keyed by order.id
  const [orderEdits, setOrderEdits] = useState<
    Record<string, { status: StoreOrderStatus; deliveryFee: string; adminNotes: string }>
  >({});
  const [savingOrderId, setSavingOrderId] = useState<string | null>(null);

  const loadCatalog = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const list = await plantStoreService.listProducts(true);
      setProducts(list);
    } catch (err: any) {
      setErrorMsg(err?.message || 'تعذر تحميل قائمة المنتجات.');
    } finally {
      setLoading(false);
    }
  };

  const loadOrders = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const list = await plantStoreService.listOrdersForStaff(orderStatusFilter);
      setOrders(list);
      const nextEdits: Record<
        string,
        { status: StoreOrderStatus; deliveryFee: string; adminNotes: string }
      > = {};
      list.forEach((ord) => {
        nextEdits[ord.id] = {
          status: ord.status,
          deliveryFee: ord.deliveryFee > 0 ? String(ord.deliveryFee) : '',
          adminNotes: ord.adminNotes || '',
        };
      });
      setOrderEdits(nextEdits);
    } catch (err: any) {
      setErrorMsg(err?.message || 'تعذر تحميل طلبات الزبائن.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (subTab === 'catalog') {
      loadCatalog();
    } else {
      loadOrders();
    }
  }, [subTab, orderStatusFilter]);

  const resetProductForm = () => {
    setEditingId('');
    setSlug('');
    setNameAr('');
    setSubtitleAr('');
    setCategory('plants');
    setNurseryName('');
    setPriceAmountInput('');
    setPriceLabel('');
    setDescriptionAr('');
    setUsageInstructionsAr('');
    setTreatmentTagsInput('');
    setImageUrl(null);
    setIsFeatured(false);
    setInStock(true);
    setSortOrder(products.length + 1);
  };

  const handleSelectProduct = (p: StoreProduct) => {
    setEditingId(p.id);
    setSlug(p.slug);
    setNameAr(p.nameAr);
    setSubtitleAr(p.subtitleAr || '');
    setCategory(p.category);
    setNurseryName(p.nurseryName || '');
    setPriceAmountInput(p.priceAmount !== null ? String(p.priceAmount) : '');
    setPriceLabel(p.priceLabel || '');
    setDescriptionAr(p.descriptionAr || '');
    setUsageInstructionsAr(p.usageInstructionsAr || '');
    setTreatmentTagsInput((p.treatmentTags || []).join('، '));
    setImageUrl(p.imageUrl);
    setIsFeatured(p.isFeatured);
    setInStock(p.inStock);
    setSortOrder(p.sortOrder);
    setFeedback(null);
    setErrorMsg(null);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      const publicUrl = await plantStoreService.uploadProductImageAsAdmin(
        file,
        slug || editingId || 'nursery-item'
      );
      setImageUrl(publicUrl);
      setFeedback('تم رفع صورة المشتل وضغطها بنجاح. اضغط "حفظ المنتج" لتثبيتها.');
    } catch (err: any) {
      setErrorMsg(err?.message || 'فشل رفع صورة المنتج.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProduct(true);
    setFeedback(null);
    setErrorMsg(null);

    const trimmedPrice = priceAmountInput.trim();
    const parsedPrice = trimmedPrice === '' ? null : Number(trimmedPrice);
    if (trimmedPrice !== '' && (!Number.isFinite(parsedPrice) || (parsedPrice ?? 0) < 0)) {
      setErrorMsg('يرجى إدخال سعر رقمي صالح بالدينار العراقي أو تركه فارغاً للتسعير لاحقاً.');
      setSavingProduct(false);
      return;
    }

    const tags = treatmentTagsInput
      .split(/[,،\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);

    try {
      await plantStoreService.upsertProductAsAdmin({
        id: editingId || undefined,
        slug: slug || undefined,
        nameAr,
        subtitleAr: subtitleAr || null,
        category,
        nurseryName: nurseryName || null,
        priceAmount: parsedPrice,
        priceLabel: priceLabel.trim() || null,
        descriptionAr: descriptionAr || null,
        usageInstructionsAr: usageInstructionsAr || null,
        imageUrl,
        treatmentTags: tags,
        isFeatured,
        inStock,
        sortOrder,
      });
      setFeedback('تم حفظ بيانات المنتج في كتالوج المتجر بنجاح.');
      resetProductForm();
      await loadCatalog();
    } catch (err: any) {
      setErrorMsg(err?.message || 'فشل حفظ المنتج.');
    } finally {
      setSavingProduct(false);
    }
  };

  const handleDeleteProduct = async (productId: string) => {
    if (!window.confirm('هل تريد حذف هذا المنتج نهائياً من كتالوج المتجر؟')) return;
    setErrorMsg(null);
    setFeedback(null);
    try {
      await plantStoreService.deleteProductAsAdmin(productId);
      setFeedback('تم حذف المنتج بنجاح.');
      if (editingId === productId) resetProductForm();
      await loadCatalog();
    } catch (err: any) {
      setErrorMsg(err?.message || 'تعذر حذف المنتج.');
    }
  };

  const handleSaveOrderUpdate = async (order: StoreOrderRecord) => {
    const edit = orderEdits[order.id];
    if (!edit) return;
    setSavingOrderId(order.id);
    setErrorMsg(null);
    setFeedback(null);

    const trimmedFee = edit.deliveryFee.trim();
    const parsedFee = trimmedFee === '' ? 0 : Number(trimmedFee);
    if (trimmedFee !== '' && (!Number.isFinite(parsedFee) || parsedFee < 0)) {
      setErrorMsg('أجور التوصيل يجب أن تكون رقماً موجباً أو صفراً.');
      setSavingOrderId(null);
      return;
    }

    try {
      await plantStoreService.updateOrderStatusForStaff(
        order.id,
        edit.status,
        edit.adminNotes,
        parsedFee
      );
      setFeedback(`تم تحديث حالة الطلب ${order.orderCode} بنجاح.`);
      await loadOrders();
    } catch (err: any) {
      setErrorMsg(err?.message || 'تعذر تحديث الطلب.');
    } finally {
      setSavingOrderId(null);
    }
  };

  const toWhatsAppHref = (phone: string) => {
    const digits = phone.replace(/[^\d]/g, '');
    if (!digits) return '#';
    const normalized = digits.startsWith('0') ? `964${digits.slice(1)}` : digits;
    return `https://wa.me/${normalized}`;
  };

  return (
    <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5 text-right font-arabic" dir="rtl">
      {/* Sub-Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5DCCD] pb-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab('catalog')}
            className={`px-4 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 transition-all ${
              subTab === 'catalog'
                ? 'bg-[#62467D] text-white shadow-sm'
                : 'bg-[#F7F1E7] text-[#6B463B] hover:bg-[#EDE4D3]'
            }`}
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            <span>إدارة المنتجات والمشتل ({products.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('orders')}
            className={`px-4 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 transition-all ${
              subTab === 'orders'
                ? 'bg-emerald-700 text-white shadow-sm'
                : 'bg-[#F7F1E7] text-[#6B463B] hover:bg-[#EDE4D3]'
            }`}
          >
            <Truck className="w-3.5 h-3.5" />
            <span>طلبات الزبائن والتوصيل ({orders.length})</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => (subTab === 'catalog' ? loadCatalog() : loadOrders())}
          className="px-3 py-1.5 rounded-xl bg-[#F7F1E7] hover:bg-[#EDE4D3] text-[#6B463B] text-xs font-bold flex items-center gap-1.5 border border-[#E5DCCD]"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>تحديث</span>
        </button>
      </div>

      {feedback && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold">
          {feedback}
        </div>
      )}

      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs font-bold">
          {errorMsg}
        </div>
      )}

      {subTab === 'catalog' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Product Editor Form */}
          <form
            onSubmit={handleSaveProduct}
            className="lg:col-span-5 bg-[#F7F1E7]/60 border border-[#E5DCCD] rounded-2xl p-4 space-y-3 text-xs"
          >
            <div className="flex items-center justify-between border-b border-[#E5DCCD] pb-2">
              <h3 className="text-sm font-black text-[#222238] flex items-center gap-1.5">
                <Package className="w-4 h-4 text-[#62467D]" />
                <span>{editingId ? 'تعديل منتج قائم' : 'إضافة منتج جديد للمتجر'}</span>
              </h3>
              {editingId && (
                <button
                  type="button"
                  onClick={resetProductForm}
                  className="text-[11px] font-bold text-[#62467D] hover:underline flex items-center gap-1"
                >
                  <Plus className="w-3 h-3" />
                  <span>منتج جديد</span>
                </button>
              )}
            </div>

            <div>
              <label className="block font-bold text-[#6B463B] mb-1">اسم المنتج *</label>
              <input
                type="text"
                required
                maxLength={160}
                value={nameAr}
                onChange={(e) => setNameAr(sanitizeTextInput(e.target.value, 160))}
                placeholder="مثال: تربة البتموز الزراعية"
                className="w-full px-3 py-2 rounded-xl border border-[#E5DCCD] bg-white text-[#222238]"
              />
            </div>

            <div>
              <label className="block font-bold text-[#6B463B] mb-1">وصف مختصر</label>
              <input
                type="text"
                maxLength={240}
                value={subtitleAr}
                onChange={(e) => setSubtitleAr(sanitizeTextInput(e.target.value, 240))}
                placeholder="سطر تعريفي يظهر في البطاقة"
                className="w-full px-3 py-2 rounded-xl border border-[#E5DCCD] bg-white text-[#222238]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block font-bold text-[#6B463B] mb-1">التصنيف *</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as StoreProductCategory)}
                  className="w-full px-3 py-2 rounded-xl border border-[#E5DCCD] bg-white text-[#222238] font-bold"
                >
                  <option value="plants">نباتات</option>
                  <option value="fertilizers">الأسمدة والعلاجات</option>
                  <option value="soil_care">التربة والبتموز</option>
                  <option value="tools">مستلزمات العناية</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-[#6B463B] mb-1">اسم المشتل (اختياري)</label>
                <input
                  type="text"
                  maxLength={120}
                  value={nurseryName}
                  onChange={(e) => setNurseryName(sanitizeTextInput(e.target.value, 120))}
                  placeholder="مثال: مشتل الرافدين"
                  className="w-full px-3 py-2 rounded-xl border border-[#E5DCCD] bg-white text-[#222238]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block font-bold text-[#6B463B] mb-1">
                  السعر بالدينار العراقي (اتركه فارغاً إذا لم يُسعّر بعد)
                </label>
                <input
                  type="number"
                  min={0}
                  step="250"
                  value={priceAmountInput}
                  onChange={(e) => setPriceAmountInput(e.target.value)}
                  placeholder="اختياري (مثال: 10000)"
                  className="w-full px-3 py-2 rounded-xl border border-[#E5DCCD] bg-white text-[#222238]"
                />
              </div>

              <div>
                <label className="block font-bold text-[#6B463B] mb-1">وحدة السعر (اختياري)</label>
                <input
                  type="text"
                  maxLength={80}
                  value={priceLabel}
                  onChange={(e) => setPriceLabel(sanitizeTextInput(e.target.value, 80))}
                  placeholder="مثال: كيس 10 لتر"
                  className="w-full px-3 py-2 rounded-xl border border-[#E5DCCD] bg-white text-[#222238]"
                />
              </div>
            </div>

            <div>
              <label className="block font-bold text-[#6B463B] mb-1">
                كلمات ربط تشخيص الصيدلية النباتية (مفصولة بفاصلة)
              </label>
              <input
                type="text"
                maxLength={300}
                value={treatmentTagsInput}
                onChange={(e) => setTreatmentTagsInput(sanitizeTextInput(e.target.value, 300))}
                placeholder="بتموز، تربة، تجذير، سماد"
                className="w-full px-3 py-2 rounded-xl border border-[#E5DCCD] bg-white text-[#222238]"
              />
            </div>

            <div>
              <label className="block font-bold text-[#6B463B] mb-1">الوصف التفصيلي</label>
              <textarea
                rows={2}
                maxLength={1500}
                value={descriptionAr}
                onChange={(e) => setDescriptionAr(sanitizeTextInput(e.target.value, 1500, true))}
                className="w-full px-3 py-2 rounded-xl border border-[#E5DCCD] bg-white text-[#222238]"
              />
            </div>

            <div>
              <label className="block font-bold text-[#6B463B] mb-1">طريقة الاستخدام</label>
              <textarea
                rows={2}
                maxLength={1500}
                value={usageInstructionsAr}
                onChange={(e) => setUsageInstructionsAr(sanitizeTextInput(e.target.value, 1500, true))}
                className="w-full px-3 py-2 rounded-xl border border-[#E5DCCD] bg-white text-[#222238]"
              />
            </div>

            {/* Nursery Photo Uploader */}
            <div className="p-3 rounded-xl bg-white border border-[#E5DCCD] space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-[#222238]">صورة المشتل (≤ 800px WebP)</span>
                {imageUrl && (
                  <button
                    type="button"
                    onClick={() => setImageUrl(null)}
                    className="text-[11px] font-bold text-rose-600 hover:underline"
                  >
                    إزالة الصورة
                  </button>
                )}
              </div>

              {imageUrl && (
                <img
                  src={imageUrl}
                  alt="معاينة صورة المنتج"
                  className="w-full h-32 object-cover rounded-xl border border-[#E5DCCD]"
                />
              )}

              <label className="w-full py-2 px-3 rounded-xl border border-dashed border-[#62467D]/50 bg-[#F7F1E7]/50 hover:bg-[#F7F1E7] text-[#62467D] font-bold flex items-center justify-center gap-1.5 cursor-pointer">
                {uploadingPhoto ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>جارٍ رفع الصورة...</span>
                  </>
                ) : (
                  <>
                    <Upload className="w-4 h-4" />
                    <span>رفع صورة حقيقية من المشتل</span>
                  </>
                )}
                <input
                  type="file"
                  accept={IMAGE_ACCEPT_ATTR}
                  onChange={handlePhotoUpload}
                  disabled={uploadingPhoto}
                  className="hidden"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-1">
              <label className="inline-flex items-center gap-1.5 font-bold text-[#222238] cursor-pointer">
                <input
                  type="checkbox"
                  checked={inStock}
                  onChange={(e) => setInStock(e.target.checked)}
                />
                <span>متوفر حالياً في المتجر</span>
              </label>

              <label className="inline-flex items-center gap-1.5 font-bold text-[#222238] cursor-pointer">
                <input
                  type="checkbox"
                  checked={isFeatured}
                  onChange={(e) => setIsFeatured(e.target.checked)}
                />
                <span>تمييز المنتج (Featured)</span>
              </label>
            </div>

            <button
              type="submit"
              disabled={savingProduct}
              className="w-full py-2.5 rounded-xl bg-[#62467D] hover:bg-[#52386A] text-white font-black shadow-sm flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              {savingProduct ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>جارٍ الحفظ...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{editingId ? 'حفظ التعديلات على المنتج' : 'إضافة المنتج للمتجر'}</span>
                </>
              )}
            </button>
          </form>

          {/* Products List */}
          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3">
            {products.map((p) => (
              <div
                key={p.id}
                className={`p-3.5 rounded-2xl bg-white border transition-all flex flex-col justify-between gap-3 ${
                  editingId === p.id ? 'border-[#62467D] ring-2 ring-[#62467D]/20' : 'border-[#E5DCCD]'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div className="w-16 h-16 rounded-xl overflow-hidden shrink-0 border border-[#E5DCCD]">
                    <StoreProductVisual
                      imageUrl={p.imageUrl}
                      nameAr={p.nameAr}
                      category={p.category}
                      compact
                    />
                  </div>

                  <div className="min-w-0 flex-1 space-y-1 text-xs">
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          STORE_CATEGORY_META[p.category].badgeClass
                        }`}
                      >
                        {STORE_CATEGORY_META[p.category].shortLabelAr}
                      </span>
                      <span
                        className={`text-[10px] font-bold ${
                          p.inStock ? 'text-emerald-700' : 'text-rose-600'
                        }`}
                      >
                        {p.inStock ? 'متوفر' : 'غير متوفر'}
                      </span>
                    </div>

                    <div className="font-black text-[#222238] truncate">{p.nameAr}</div>
                    <div className="text-[11px] font-bold text-[#6B463B]">
                      {formatStorePrice(p.priceAmount, p.priceLabel, 'قيد التسعير')}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-stone-100 text-xs">
                  <button
                    type="button"
                    onClick={() => handleSelectProduct(p)}
                    className="px-3 py-1.5 rounded-lg bg-[#F7F1E7] hover:bg-[#62467D] hover:text-white text-[#222238] font-bold transition-colors"
                  >
                    تعديل السعر / الصورة
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDeleteProduct(p.id)}
                    aria-label={`حذف ${p.nameAr}`}
                    className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        /* SUB-TAB 2: CUSTOMER ORDERS LEDGER */
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <select
              value={orderStatusFilter}
              onChange={(e) => setOrderStatusFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-[#E5DCCD] bg-white text-xs font-bold text-[#222238]"
            >
              <option value="all">جميع الطلبات</option>
              <option value="pending">قيد المراجعة</option>
              <option value="confirmed">مؤكد</option>
              <option value="preparing">قيد التجهيز في المشتل</option>
              <option value="out_for_delivery">قيد التوصيل</option>
              <option value="delivered">تم التسليم</option>
              <option value="cancelled">ملغى</option>
            </select>
          </div>

          {orders.length === 0 ? (
            <div className="p-10 rounded-2xl bg-gray-50 border border-gray-200 text-center text-xs text-gray-500">
              لا توجد طلبات مسجلة في هذا التصنيف حالياً.
            </div>
          ) : (
            <div className="space-y-4">
              {orders.map((ord) => {
                const statusMeta = STORE_ORDER_STATUS_META[ord.status];
                const edit = orderEdits[ord.id] || {
                  status: ord.status,
                  deliveryFee: ord.deliveryFee > 0 ? String(ord.deliveryFee) : '',
                  adminNotes: ord.adminNotes || '',
                };

                return (
                  <div
                    key={ord.id}
                    className="bg-white rounded-2xl border border-[#E5DCCD] p-4 sm:p-5 space-y-4 shadow-sm text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 pb-3">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-sm font-black text-[#62467D]">
                            {ord.orderCode}
                          </span>
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${statusMeta.badgeClass}`}
                          >
                            {statusMeta.labelAr}
                          </span>
                        </div>
                        <span className="text-[11px] text-gray-500">
                          {new Date(ord.createdAt).toLocaleString('ar-IQ')}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <a
                          href={`tel:${ord.customerPhone}`}
                          className="px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold inline-flex items-center gap-1"
                        >
                          <Phone className="w-3.5 h-3.5" />
                          <span dir="ltr">{ord.customerPhone}</span>
                        </a>

                        <a
                          href={toWhatsAppHref(ord.customerPhone)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-1.5 rounded-xl bg-green-600 hover:bg-green-700 text-white font-bold inline-flex items-center gap-1"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>واتساب</span>
                        </a>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {/* Customer & Delivery Details */}
                      <div className="p-3.5 rounded-xl bg-[#F7F1E7]/60 border border-[#E5DCCD] space-y-1.5">
                        <div>
                          <strong>اسم الزبون:</strong> {ord.customerName}
                        </div>
                        <div>
                          <strong>المحافظة والعنوان:</strong> {ord.governorate} — {ord.customerAddress}
                        </div>
                        {ord.deliveryNotes && (
                          <div>
                            <strong>ملاحظات الزبون:</strong> {ord.deliveryNotes}
                          </div>
                        )}
                      </div>

                      {/* Exact Itemized Breakdown */}
                      <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200 space-y-1.5">
                        <div className="font-black text-[#222238]">
                          حساب المشتريات ({ord.totalItemsCount} قطعة):
                        </div>
                        {ord.items.map((line, i) => (
                          <div key={i} className="flex items-center justify-between gap-2">
                            <span>
                              {line.nameAr} × {line.quantity}
                            </span>
                            <span className="font-mono font-bold text-[#6B463B]">
                              {line.isUnpriced || line.unitPrice === null
                                ? 'يُحدّد مع المشتل'
                                : formatIqd(line.lineTotal)}
                            </span>
                          </div>
                        ))}
                        <div className="pt-1.5 border-t border-gray-200 flex items-center justify-between font-black text-[#222238]">
                          <span>المجموع النهائي (+ التوصيل):</span>
                          <span className="font-mono text-emerald-800">
                            {formatIqd(ord.totalAmount)}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Staff Status Update Controls */}
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end pt-2 border-t border-stone-100">
                      <div className="sm:col-span-3">
                        <label className="block font-bold text-[#6B463B] mb-1">تحديث الحالة</label>
                        <select
                          value={edit.status}
                          onChange={(e) =>
                            setOrderEdits((prev) => ({
                              ...prev,
                              [ord.id]: { ...edit, status: e.target.value as StoreOrderStatus },
                            }))
                          }
                          className="w-full px-2.5 py-2 rounded-xl border border-[#E5DCCD] bg-white font-bold"
                        >
                          <option value="pending">قيد المراجعة</option>
                          <option value="confirmed">مؤكد</option>
                          <option value="preparing">قيد التجهيز في المشتل</option>
                          <option value="out_for_delivery">قيد التوصيل</option>
                          <option value="delivered">تم التسليم</option>
                          <option value="cancelled">ملغى</option>
                        </select>
                      </div>

                      <div className="sm:col-span-3">
                        <label className="block font-bold text-[#6B463B] mb-1">
                          أجور التوصيل (د.ع)
                        </label>
                        <input
                          type="number"
                          min={0}
                          step="500"
                          value={edit.deliveryFee}
                          onChange={(e) =>
                            setOrderEdits((prev) => ({
                              ...prev,
                              [ord.id]: { ...edit, deliveryFee: e.target.value },
                            }))
                          }
                          placeholder="0"
                          className="w-full px-2.5 py-2 rounded-xl border border-[#E5DCCD] bg-white"
                        />
                      </div>

                      <div className="sm:col-span-4">
                        <label className="block font-bold text-[#6B463B] mb-1">ملاحظات الإدارة</label>
                        <input
                          type="text"
                          maxLength={500}
                          value={edit.adminNotes}
                          onChange={(e) =>
                            setOrderEdits((prev) => ({
                              ...prev,
                              [ord.id]: {
                                ...edit,
                                adminNotes: sanitizeTextInput(e.target.value, 500),
                              },
                            }))
                          }
                          placeholder="اسم المشتل المجهّز أو المندوب..."
                          className="w-full px-2.5 py-2 rounded-xl border border-[#E5DCCD] bg-white"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <button
                          type="button"
                          onClick={() => handleSaveOrderUpdate(ord)}
                          disabled={savingOrderId === ord.id}
                          className="w-full py-2 px-3 rounded-xl bg-[#62467D] hover:bg-[#52386A] text-white font-black disabled:opacity-50"
                        >
                          {savingOrderId === ord.id ? 'جاري...' : 'حفظ'}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
