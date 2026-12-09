'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Clock,
  Info,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Sprout,
  Truck,
  X,
} from 'lucide-react';
import { motion } from 'framer-motion';
import { StoreProduct, StoreProductCategory } from '@/types/store';
import {
  formatIqd,
  formatStorePrice,
  plantStoreService,
  STARTER_STORE_PRODUCTS,
  STORE_CATEGORY_META,
  usePlantStoreCart,
} from '@/lib/store/plantStoreService';
import { sanitizeTextInput } from '@/lib/security/inputSanitizer';
import { StoreProductVisual } from './StoreProductVisual';
import { emitFlyToCart } from './FlyToCartLayer';
import { OrchidMotif } from '@/components/brand/OrchidMotif';
import { useRubberBandScroll } from '@/lib/ui/motionHacks';
import {
  BlurCrossfadeIcon,
  MaskReveal,
  NafasSkeleton,
  RollingNumber,
  StaggerItem,
  SwipeBackSheet,
} from '@/components/motion/MotionPrimitives';
import { SPRING_BOUNCY, SPRING_SNAPPY } from '@/lib/ui/motionTokens';

export const PlantStoreView: React.FC = () => {
  const [products, setProducts] = useState<StoreProduct[]>(STARTER_STORE_PRODUCTS);
  const [loading, setLoading] = useState(true);
  const [activeCategory, setActiveCategory] = useState<'all' | StoreProductCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [detailProduct, setDetailProduct] = useState<StoreProduct | null>(null);
  const [careExpanded, setCareExpanded] = useState(true);
  const [addedToastId, setAddedToastId] = useState<string | null>(null);
  const { containerRef: catStripRef, stripStyle: catStripStyle } = useRubberBandScroll<HTMLElement>();

  const {
    items,
    summary,
    addToCart,
    updateQuantity,
    buyNowSingleItem,
    openCheckoutDrawer,
  } = usePlantStoreCart();

  useEffect(() => {
    let active = true;
    setLoading(true);
    plantStoreService
      .listProducts(false)
      .then((list) => {
        if (active) setProducts(list);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      const catMatch = activeCategory === 'all' || p.category === activeCategory;
      if (!catMatch) return false;
      if (!q) return true;
      return (
        p.nameAr.toLowerCase().includes(q) ||
        (p.subtitleAr || '').toLowerCase().includes(q) ||
        (p.descriptionAr || '').toLowerCase().includes(q) ||
        (p.nurseryName || '').toLowerCase().includes(q) ||
        p.treatmentTags.some((tag) => tag.toLowerCase().includes(q))
      );
    });
  }, [products, activeCategory, searchQuery]);

  const getCartQuantity = (productId: string) =>
    items.find((entry) => entry.product.id === productId)?.quantity || 0;

  const handleAddClick = (product: StoreProduct, e?: React.MouseEvent<HTMLElement>) => {
    if (e?.currentTarget) {
      emitFlyToCart(e.currentTarget.getBoundingClientRect(), product.nameAr);
    }
    addToCart(product, 1);
    setAddedToastId(product.id);
    setTimeout(() => {
      setAddedToastId((prev) => (prev === product.id ? null : prev));
    }, 1500);
  };

  return (
    <div className="space-y-6 pb-24 font-arabic text-right" dir="rtl">
      {/* 1. Store Hero & Nursery Partnership Strip */}
      <MaskReveal>
      <section className="relative bg-gradient-to-br from-[#222238] via-[#2F2847] to-[#62467D] text-[#F7F1E7] rounded-3xl p-5 sm:p-8 shadow-xl overflow-hidden border border-[#B797D0]/30">
        <div className="absolute -left-12 -bottom-12 opacity-15 pointer-events-none">
          <OrchidMotif className="w-56 h-56 text-[#B797D0]" />
        </div>

        <div className="relative z-10 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-2 max-w-2xl">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/20 text-[11px] font-bold text-[#F7F1E7]">
                <Sprout className="w-3.5 h-3.5 text-emerald-300" />
                <span>بالتعاون المباشر مع المشاتل المحلية وشركات التوصيل في العراق</span>
              </div>

              <h1 className="text-2xl sm:text-3xl font-black text-white leading-tight">
                متجر نَفَس للنباتات والعلاجات الزراعية
              </h1>

              <p className="text-xs sm:text-sm text-[#F7F1E7]/85 leading-relaxed">
                اطلب النباتات الداخلية، شتلات الظل، تربة البتموز، والأسمدة والعلاجات العضوية المقترحة من الصيدلية النباتية مع تجهيز مباشر من المشتل وتوصيل إلى باب منزلك.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => openCheckoutDrawer('orders')}
                className="px-3.5 py-2.5 rounded-2xl bg-white/10 hover:bg-white/20 border border-white/25 text-white text-xs font-bold flex items-center gap-1.5 transition-colors"
              >
                <Clock className="w-4 h-4 text-[#B797D0]" />
                <span>طلباتي السابقة</span>
              </button>

              <button
                type="button"
                data-cart-target="true"
                onClick={() => openCheckoutDrawer('checkout')}
                className="min-h-[44px] px-4 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center gap-2 shadow-lg transition-all active:scale-95"
              >
                <ShoppingCart className="w-4 h-4" />
                <span>سلة المشتريات</span>
                <span className="px-2 py-0.5 rounded-full bg-white text-emerald-900 font-mono text-[11px] font-black">
                  <RollingNumber value={summary.totalItemsCount} />
                </span>
              </button>
            </div>
          </div>

          {/* Search & Partnership Trust Pills */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-center pt-1">
            <div className="lg:col-span-6 relative">
              <Search className="w-4 h-4 text-[#6B463B] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(sanitizeTextInput(e.target.value, 100))}
                placeholder="ابحث عن نبتة، بتموز، سماد NPK، علاج فطري..."
                className="w-full pr-10 pl-9 py-2.5 rounded-2xl bg-[#F7F1E7] text-[#222238] placeholder:text-[#6B463B]/70 text-xs sm:text-sm font-semibold border border-white/30 focus:outline-none focus:ring-2 focus:ring-[#B797D0]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="مسح البحث"
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-[#6B463B] hover:text-[#222238]"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="lg:col-span-6 flex flex-wrap items-center gap-2 text-[11px] font-bold">
              <span className="px-3 py-1.5 rounded-xl bg-white/10 border border-white/15 inline-flex items-center gap-1.5">
                <Truck className="w-3.5 h-3.5 text-amber-300" />
                <span>توصيل للمحافظات عبر شركاء النقل</span>
              </span>
              <span className="px-3 py-1.5 rounded-xl bg-white/10 border border-white/15 inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-emerald-300" />
                <span>تسعير شفاف ومباشر من المشتل</span>
              </span>
            </div>
          </div>
        </div>
      </section>
      </MaskReveal>

      {/* 2. Category Tabs & Filter Bar (Rubber-Band + Scroll Snap) */}
      <section
        ref={catStripRef}
        style={catStripStyle}
        className="nafas-carousel-strip nafas-snap-carousel flex items-center gap-2 overflow-x-auto pb-1"
      >
        {(['all', 'plants', 'fertilizers', 'soil_care', 'tools'] as const).map((catKey) => {
          const meta = STORE_CATEGORY_META[catKey];
          const isActive = activeCategory === catKey;
          const count =
            catKey === 'all'
              ? products.length
              : products.filter((p) => p.category === catKey).length;

          return (
            <button
              key={catKey}
              type="button"
              onClick={() => setActiveCategory(catKey)}
              className={`nafas-snap-item min-h-[44px] shrink-0 px-4 py-2 rounded-2xl text-xs font-extrabold border transition-colors flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#62467D] ${
                isActive
                  ? 'bg-[#62467D] text-white border-[#62467D] shadow-sm'
                  : 'bg-white text-[#222238] border-[#6B463B]/20 hover:bg-[#F7F1E7]'
              }`}
            >
              <span>{meta.labelAr}</span>
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono ${
                  isActive ? 'bg-white/20 text-white' : 'bg-[#F7F1E7] text-[#6B463B]'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </section>

      {/* 3. Product Grid (2-Col Mobile / 4-Col Desktop) */}
      {loading ? (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
          <NafasSkeleton variant="card" count={4} />
        </div>
      ) : filteredProducts.length === 0 ? (
        <div className="bg-white rounded-3xl border border-[#6B463B]/20 p-10 text-center space-y-3">
          <ShoppingBag className="w-10 h-10 text-[#B797D0] mx-auto" />
          <h3 className="text-base font-black text-[#222238]">
            لا توجد منتجات مطابقة لبحثك حالياً
          </h3>
          <p className="text-xs text-[#6B463B]">
            جرّب اختيار تصنيف آخر أو مسح عبارة البحث لعرض جميع منتجات المشتل.
          </p>
          <button
            type="button"
            onClick={() => {
              setActiveCategory('all');
              setSearchQuery('');
            }}
            className="px-4 py-2 rounded-xl bg-[#62467D] text-white text-xs font-bold"
          >
            عرض جميع المنتجات
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
          {filteredProducts.map((product, idx) => {
            const qty = getCartQuantity(product.id);
            const catMeta = STORE_CATEGORY_META[product.category];
            const justAdded = addedToastId === product.id;

            return (
              <StaggerItem key={product.id} index={idx}>
              <motion.article
                layoutId={`store-card-${product.id}`}
                whileTap={{ scale: 0.985 }}
                transition={SPRING_SNAPPY}
                className={`h-full bg-white rounded-2xl transition-all overflow-hidden flex flex-col justify-between group ${
                  product.isFeatured
                    ? 'border-2 border-[#62467D]/50 ring-2 ring-[#62467D]/10 shadow-md hover:shadow-xl'
                    : 'border border-[#6B463B]/15 shadow-sm hover:shadow-md hover:border-[#62467D]/40'
                }`}
              >
                <div>
                  {/* Card Visual (Clickable to Open Details Sheet) */}
                  <button
                    type="button"
                    onClick={() => setDetailProduct(product)}
                    className="relative w-full aspect-[4/5] block overflow-hidden text-right focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#62467D]"
                    aria-label={`عرض تفاصيل ${product.nameAr}`}
                  >
                    <StoreProductVisual
                      imageUrl={product.imageUrl}
                      nameAr={product.nameAr}
                      category={product.category}
                      className="group-hover:scale-[1.03] transition-transform duration-300"
                    />

                    <div className="absolute top-2.5 right-2.5 flex flex-col items-start gap-1">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border shadow-sm backdrop-blur-sm ${catMeta.badgeClass}`}
                      >
                        {catMeta.shortLabelAr}
                      </span>
                      {product.isFeatured && (
                        <span className="px-2 py-0.5 rounded-full bg-gradient-to-l from-[#62467D] to-[#2E6F40] text-white text-[10px] font-black shadow-sm">
                          الأكثر اختياراً — موصى به
                        </span>
                      )}
                    </div>

                    {product.nurseryName && (
                      <div className="absolute bottom-2 right-2 left-2">
                        <span className="inline-block max-w-full truncate px-2 py-0.5 rounded-lg bg-white/90 text-[#222238] text-[10px] font-bold border border-[#6B463B]/20 shadow-sm">
                          مشتل: {product.nurseryName}
                        </span>
                      </div>
                    )}
                  </button>

                  {/* Title & Subtitle */}
                  <div className="p-3 sm:p-3.5 space-y-1.5">
                    <button
                      type="button"
                      onClick={() => setDetailProduct(product)}
                      className="text-right w-full group-hover:text-[#62467D] transition-colors"
                    >
                      <h3 className="text-xs sm:text-sm font-black text-[#222238] line-clamp-2 leading-snug">
                        {product.nameAr}
                      </h3>
                    </button>

                    {product.subtitleAr && (
                      <p className="text-[11px] text-[#6B463B]/85 line-clamp-2 leading-relaxed">
                        {product.subtitleAr}
                      </p>
                    )}

                    {/* Price Slot */}
                    <div className="pt-1">
                      {product.priceAmount !== null ? (
                        <div className="inline-flex items-baseline gap-1 px-2.5 py-1 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 font-black text-xs sm:text-sm">
                          <span>{formatStorePrice(product.priceAmount, product.priceLabel)}</span>
                        </div>
                      ) : (
                        <div className="inline-flex items-center px-2.5 py-1 rounded-xl bg-[#F7F1E7] border border-[#6B463B]/20 text-[#6B463B] font-bold text-[10px] sm:text-[11px]">
                          {formatStorePrice(null, product.priceLabel, 'السعر يُحدّد عند التأكيد')}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Card Actions */}
                <div className="px-3 pb-3 sm:px-3.5 sm:pb-3.5 pt-1 space-y-1.5">
                  {qty > 0 ? (
                    <div className="flex items-center justify-between gap-2 bg-[#F7F1E7] border border-[#62467D]/30 rounded-xl p-1">
                      <button
                        type="button"
                        onClick={() => updateQuantity(product.id, qty + 1)}
                        aria-label={`زيادة كمية ${product.nameAr}`}
                        className="w-8 h-8 rounded-lg bg-white hover:bg-[#62467D] hover:text-white text-[#222238] flex items-center justify-center border border-[#6B463B]/20 transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>

                      <span className="text-xs font-black text-[#222238] font-mono">
                        {qty} في السلة
                      </span>

                      <button
                        type="button"
                        onClick={() => updateQuantity(product.id, qty - 1)}
                        aria-label={`إنقاص كمية ${product.nameAr}`}
                        className="w-8 h-8 rounded-lg bg-white hover:bg-rose-600 hover:text-white text-[#222238] flex items-center justify-center border border-[#6B463B]/20 transition-colors"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.94 }}
                        transition={SPRING_BOUNCY}
                        onClick={(e) => handleAddClick(product, e)}
                        className="min-h-[44px] py-2 px-2 rounded-xl border border-[#62467D]/35 bg-white hover:bg-[#F7F1E7] text-[#62467D] text-[11px] font-bold inline-flex items-center justify-center gap-1 transition-colors"
                      >
                        <BlurCrossfadeIcon iconKey={justAdded ? 'added' : 'cart'}>
                          {justAdded ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700">
                              <Check className="w-3.5 h-3.5" />
                              <span>أُضيف</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1">
                              <ShoppingCart className="w-3.5 h-3.5" />
                              <span>إضافة للسلة</span>
                            </span>
                          )}
                        </BlurCrossfadeIcon>
                      </motion.button>

                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.94 }}
                        transition={SPRING_BOUNCY}
                        onClick={() => buyNowSingleItem(product)}
                        className="min-h-[44px] py-2 px-2 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white text-[11px] font-black transition-colors shadow-sm"
                      >
                        اشتري الآن
                      </motion.button>
                    </div>
                  )}
                </div>
              </motion.article>
              </StaggerItem>
            );
          })}
        </div>
      )}

      {/* 4. Sticky Bottom Cart Bar (Shein/Savana mobile pattern) */}
      {summary.totalItemsCount > 0 && (
        <div className="fixed bottom-24 sm:bottom-4 inset-x-3 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 sm:w-full sm:max-w-2xl z-40">
          <div className="bg-[#222238]/95 backdrop-blur-md text-[#F7F1E7] rounded-2xl px-4 py-3 shadow-2xl border border-[#B797D0]/40 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs sm:text-sm font-black">
                <span className="px-2 py-0.5 rounded-full bg-emerald-500 text-white font-mono text-xs">
                  <RollingNumber value={summary.totalItemsCount} />
                </span>
                <span>قطع في سلتك</span>
                {summary.pricedItemsSubtotal > 0 && (
                  <span className="text-emerald-300 font-mono">
                    · {formatIqd(summary.pricedItemsSubtotal)}
                  </span>
                )}
              </div>
              {summary.hasUnpricedItems && (
                <p className="text-[10px] text-[#B797D0] mt-0.5 truncate">
                  يشمل {summary.unpricedItemsCount} قطعة يُحدّد سعرها عند تأكيد المشتل
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={() => openCheckoutDrawer('checkout')}
              className="min-h-[44px] shrink-0 px-4 py-2.5 rounded-xl bg-[#C66F50] hover:bg-[#B25E41] text-white text-xs sm:text-sm font-black shadow-md transition-all active:scale-95"
            >
              إتمام الطلب والسلة ←
            </button>
          </div>
        </div>
      )}

      {/* 5. Product Detail Sheet Modal (Shared Element layoutId + SwipeBackSheet) */}
      <SwipeBackSheet
        isOpen={Boolean(detailProduct)}
        onClose={() => setDetailProduct(null)}
        ariaLabelledBy="store-detail-title"
        className="w-full max-w-xl my-auto"
      >
        {detailProduct && (
          <motion.div
            layoutId={`store-card-${detailProduct.id}`}
            transition={SPRING_SNAPPY}
            className="bg-white rounded-3xl w-full border border-[#6B463B]/20 shadow-2xl overflow-hidden text-right"
          >
            <div className="relative h-60 sm:h-72">
              <StoreProductVisual
                imageUrl={detailProduct.imageUrl}
                nameAr={detailProduct.nameAr}
                category={detailProduct.category}
              />
              <button
                type="button"
                onClick={() => setDetailProduct(null)}
                aria-label="إغلاق تفاصيل المنتج"
                className="min-w-[44px] min-h-[44px] absolute top-3 left-3 p-2 rounded-full bg-[#222238]/80 text-white hover:bg-[#222238] flex items-center justify-center transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <span
                    className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold border mb-1.5 ${
                      STORE_CATEGORY_META[detailProduct.category].badgeClass
                    }`}
                  >
                    {STORE_CATEGORY_META[detailProduct.category].labelAr}
                  </span>
                  <h2 id="store-detail-title" className="text-lg sm:text-xl font-black text-[#222238]">
                    {detailProduct.nameAr}
                  </h2>
                  {detailProduct.nurseryName && (
                    <p className="text-xs font-bold text-[#62467D] mt-0.5">
                      مجهّز عبر: {detailProduct.nurseryName}
                    </p>
                  )}
                </div>

                <span className="px-3 py-1.5 rounded-xl bg-[#F7F1E7] border border-[#6B463B]/25 text-xs font-black text-[#6B463B]">
                  {formatStorePrice(detailProduct.priceAmount, detailProduct.priceLabel, 'السعر يُحدّد مع المشتل')}
                </span>
              </div>

              {detailProduct.descriptionAr && (
                <p className="text-xs sm:text-sm text-[#222238]/85 leading-relaxed">
                  {detailProduct.descriptionAr}
                </p>
              )}

              {detailProduct.usageInstructionsAr && (
                <div className="rounded-2xl bg-[#F7F1E7] border border-[#6B463B]/20 overflow-hidden text-xs">
                  <button
                    type="button"
                    onClick={() => setCareExpanded((prev) => !prev)}
                    aria-expanded={careExpanded}
                    className="w-full min-h-[44px] p-3.5 flex items-center justify-between font-black text-[#222238] hover:bg-white/60 transition-colors"
                  >
                    <span className="flex items-center gap-1.5">
                      <Info className="w-4 h-4 text-[#2E6F40]" />
                      <span>طريقة الاستخدام والعناية:</span>
                    </span>
                    <span className="text-[11px] font-bold text-[#62467D]">
                      {careExpanded ? 'إخفاء' : 'عرض'}
                    </span>
                  </button>
                  <div className="nafas-accordion-grid" data-open={careExpanded ? 'true' : 'false'}>
                    <div className="nafas-accordion-inner">
                      <p className="px-3.5 pb-3.5 text-[#222238]/85 leading-relaxed">
                        {detailProduct.usageInstructionsAr}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {detailProduct.treatmentTags.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {detailProduct.treatmentTags.map((tag) => (
                    <span
                      key={tag}
                      className="px-2 py-0.5 rounded-full bg-[#F7F1E7] text-[#6B463B] border border-[#6B463B]/15 text-[10px] font-bold"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-stone-100">
                <button
                  type="button"
                  onClick={(e) => {
                    emitFlyToCart(e.currentTarget.getBoundingClientRect(), detailProduct.nameAr);
                    addToCart(detailProduct, 1);
                    setDetailProduct(null);
                  }}
                  className="min-h-[44px] py-3 rounded-xl border border-[#62467D]/40 bg-white hover:bg-[#F7F1E7] text-[#62467D] text-xs sm:text-sm font-black flex items-center justify-center gap-1.5 transition-colors"
                >
                  <ShoppingCart className="w-4 h-4" />
                  <span>إضافة للسلة</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setDetailProduct(null);
                    buyNowSingleItem(detailProduct);
                  }}
                  className="min-h-[44px] py-3 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white text-xs sm:text-sm font-black shadow-md transition-colors"
                >
                  اشتري الآن
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </SwipeBackSheet>
    </div>
  );
};
