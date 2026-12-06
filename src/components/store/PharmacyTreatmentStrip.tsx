'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Check, ShoppingBag, ShoppingCart, Sparkles } from 'lucide-react';
import { StoreProduct } from '@/types/store';
import {
  formatStorePrice,
  matchDiagnosisToProducts,
  plantStoreService,
  STARTER_STORE_PRODUCTS,
  usePlantStoreCart,
} from '@/lib/store/plantStoreService';
import { StoreProductVisual } from './StoreProductVisual';

interface PharmacyTreatmentStripProps {
  diagnosisTitle?: string;
  diagnosisSummary?: string;
  treatmentText?: string;
  symptomsText?: string;
  onNavigateToStore?: () => void;
  compact?: boolean;
}

export const PharmacyTreatmentStrip: React.FC<PharmacyTreatmentStripProps> = ({
  diagnosisTitle,
  diagnosisSummary,
  treatmentText,
  symptomsText,
  onNavigateToStore,
  compact = false,
}) => {
  const [products, setProducts] = useState<StoreProduct[]>(STARTER_STORE_PRODUCTS);
  const [recentlyAddedId, setRecentlyAddedId] = useState<string | null>(null);
  const { addToCart, buyNowSingleItem } = usePlantStoreCart();

  useEffect(() => {
    let active = true;
    plantStoreService.listProducts(false).then((rows) => {
      if (active && rows.length > 0) {
        setProducts(rows);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const matched = useMemo(
    () =>
      matchDiagnosisToProducts(
        {
          title: diagnosisTitle,
          summary: diagnosisSummary,
          treatment: treatmentText,
          symptoms: symptomsText,
        },
        products,
        compact ? 2 : 3
      ),
    [diagnosisTitle, diagnosisSummary, treatmentText, symptomsText, products, compact]
  );

  if (matched.length === 0) return null;

  const handleBrowseStore = () => {
    if (onNavigateToStore) {
      onNavigateToStore();
    } else if (typeof window !== 'undefined') {
      window.location.hash = '#store';
    }
  };

  const handleAdd = (product: StoreProduct) => {
    addToCart(product, 1);
    setRecentlyAddedId(product.id);
    setTimeout(() => {
      setRecentlyAddedId((prev) => (prev === product.id ? null : prev));
    }, 1800);
  };

  return (
    <div
      className={`rounded-2xl border border-[#62467D]/25 bg-gradient-to-br from-[#F7F1E7] via-white to-[#F7F1E7]/80 ${
        compact ? 'p-3.5 space-y-2.5' : 'p-4 sm:p-5 space-y-3.5'
      } text-right font-arabic shadow-sm`}
      dir="rtl"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-xl bg-[#62467D]/15 text-[#62467D] flex items-center justify-center shrink-0">
            <ShoppingBag className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-xs sm:text-sm font-black text-[#222238]">
              العلاج المقترح المتوفر في متجر نَفَس
            </h4>
            {!compact && (
              <p className="text-[11px] text-[#6B463B]">
                مستلزمات علاجية مطابقة للتشخيص مع تجهيز مباشر من المشاتل المحلية وتوصيل لباب البيت
              </p>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={handleBrowseStore}
          className="text-[11px] font-bold text-[#62467D] hover:text-[#222238] inline-flex items-center gap-1 transition-colors"
        >
          <span>تصفح كل العلاجات والنباتات في المتجر</span>
          <ArrowLeft className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="space-y-2.5">
        {matched.map(({ product, relevanceLabel }) => {
          const isAdded = recentlyAddedId === product.id;
          return (
            <div
              key={product.id}
              className="rounded-xl bg-white border border-[#6B463B]/15 p-2.5 sm:p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-12 h-12 rounded-xl overflow-hidden shrink-0 border border-[#6B463B]/15">
                  <StoreProductVisual
                    imageUrl={product.imageUrl}
                    nameAr={product.nameAr}
                    category={product.category}
                    compact
                  />
                </div>
                <div className="min-w-0 space-y-1">
                  <div className="text-xs sm:text-sm font-black text-[#222238] truncate">
                    {product.nameAr}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-bold">
                      <Sparkles className="w-2.5 h-2.5" />
                      <span>{relevanceLabel}</span>
                    </span>
                    {product.nurseryName && (
                      <span className="text-[10px] font-bold text-[#6B463B]">
                        المشتل: {product.nurseryName}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 shrink-0 border-t sm:border-t-0 pt-2 sm:pt-0 border-stone-100">
                <span className="px-2.5 py-1 rounded-lg bg-[#F7F1E7] border border-[#6B463B]/20 text-[11px] font-extrabold text-[#6B463B]">
                  {formatStorePrice(product.priceAmount, product.priceLabel, 'السعر: يُحدّد من المشتل')}
                </span>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleAdd(product)}
                    className="px-2.5 py-1.5 rounded-xl border border-[#62467D]/30 bg-white hover:bg-[#F7F1E7] text-[#62467D] text-[11px] font-bold inline-flex items-center gap-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#62467D]"
                  >
                    {isAdded ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-700" />
                        <span className="text-emerald-800">تمت الإضافة</span>
                      </>
                    ) : (
                      <>
                        <ShoppingCart className="w-3.5 h-3.5" />
                        <span>أضف للسلة</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => buyNowSingleItem(product)}
                    className="px-3.5 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-600 active:scale-95 text-white text-[11px] font-black shadow-sm transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                  >
                    اشتري الآن
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
