import { useCallback, useEffect, useMemo, useState } from 'react';
import { getSupabaseClient, isSupabaseConfigured } from '@/lib/supabase/client';
import { sanitizeAndTrim } from '@/lib/security/inputSanitizer';
import { assertClientRateLimit, nafasCache } from '@/lib/perf/scalableClient';
import { enqueueBackgroundTask } from '@/lib/perf/backgroundQueue';
import {
  getSafeImageExtension,
  MAX_IMAGE_UPLOAD_BYTES,
  validateImageFileSync,
  validateImageMagicBytes,
} from '@/lib/security/imageUploadValidator';
import {
  CartCalculationSummary,
  CartItem,
  CartLineSummary,
  StoreOrderInput,
  StoreOrderLineItem,
  StoreOrderRecord,
  StoreOrderStatus,
  StoreProduct,
  StoreProductCategory,
  UpsertStoreProductInput,
} from '@/types/store';

export const STORE_CART_STORAGE_KEY = 'nafas_plant_store_cart_v1';
const LOCAL_ORDERS_FALLBACK_KEY = 'nafas_plant_store_orders_local_v1';
const VALID_CATEGORIES: readonly StoreProductCategory[] = ['plants', 'fertilizers', 'soil_care', 'tools'];
const VALID_ORDER_STATUSES: readonly StoreOrderStatus[] = [
  'pending',
  'confirmed',
  'preparing',
  'out_for_delivery',
  'delivered',
  'cancelled',
];

export const STORE_CATEGORY_META: Record<
  'all' | StoreProductCategory,
  { labelAr: string; shortLabelAr: string; badgeClass: string }
> = {
  all: {
    labelAr: 'الكل',
    shortLabelAr: 'الكل',
    badgeClass: 'bg-[#222238]/10 text-[#222238] border-[#222238]/20',
  },
  plants: {
    labelAr: 'نباتات',
    shortLabelAr: 'نباتات',
    badgeClass: 'bg-emerald-100 text-emerald-900 border-emerald-300',
  },
  fertilizers: {
    labelAr: 'الأسمدة والعلاجات',
    shortLabelAr: 'الأسمدة',
    badgeClass: 'bg-[#62467D]/15 text-[#62467D] border-[#62467D]/30',
  },
  soil_care: {
    labelAr: 'التربة والبتموز',
    shortLabelAr: 'التربة والبتموز',
    badgeClass: 'bg-[#6B463B]/15 text-[#6B463B] border-[#6B463B]/30',
  },
  tools: {
    labelAr: 'مستلزمات العناية',
    shortLabelAr: 'مستلزمات العناية',
    badgeClass: 'bg-[#C66F50]/15 text-[#8A442C] border-[#C66F50]/35',
  },
};

export const STORE_ORDER_STATUS_META: Record<
  StoreOrderStatus,
  { labelAr: string; badgeClass: string }
> = {
  pending: {
    labelAr: 'قيد المراجعة',
    badgeClass: 'bg-amber-100 text-amber-900 border-amber-300',
  },
  confirmed: {
    labelAr: 'مؤكد',
    badgeClass: 'bg-blue-100 text-blue-900 border-blue-300',
  },
  preparing: {
    labelAr: 'قيد التجهيز في المشتل',
    badgeClass: 'bg-[#62467D]/15 text-[#62467D] border-[#62467D]/30',
  },
  out_for_delivery: {
    labelAr: 'قيد التوصيل',
    badgeClass: 'bg-indigo-100 text-indigo-900 border-indigo-300',
  },
  delivered: {
    labelAr: 'تم التسليم',
    badgeClass: 'bg-emerald-100 text-emerald-900 border-emerald-300',
  },
  cancelled: {
    labelAr: 'ملغى',
    badgeClass: 'bg-rose-100 text-rose-900 border-rose-300',
  },
};

export const STARTER_STORE_PRODUCTS: StoreProduct[] = [
  {
    id: 'prod-peat-moss-soil',
    slug: 'peat-moss-soil',
    nameAr: 'تربة البتموز الزراعية (Peat Moss)',
    subtitleAr: 'تربة خفيفة مهوّاة لتحسين تصريف الجذور والتجذير السليم',
    category: 'soil_care',
    descriptionAr:
      'خلطة بتموز زراعية نقية تحافظ على رطوبة متوازنة دون اختناق الجذور وتمنع تعفن القاعدة في الأصص والحدائق.',
    usageInstructionsAr:
      'تُخلط بنسبة 50% مع التربة المحلية أو البيرلايت عند إعادة التدوير أو زراعة الشتلات الجديدة، مع التأكد من وجود فتحات تصريف أسفل الأصيص.',
    nurseryName: null,
    priceAmount: null,
    priceLabel: null,
    imageUrl: null,
    treatmentTags: ['بتموز', 'بيتموس', 'تربة', 'تجذير', 'تصريف', 'تهوية', 'جذور'],
    isFeatured: true,
    inStock: true,
    sortOrder: 1,
    createdAt: '2026-12-06T00:00:00.000Z',
    updatedAt: '2026-12-06T00:00:00.000Z',
  },
  {
    id: 'prod-npk-balanced',
    slug: 'npk-balanced-fertilizer',
    nameAr: 'سماد NPK متوازن لتقوية النمو',
    subtitleAr: 'دعم متكامل للأوراق والسيقان ومعالجة شحوب واصفرار النمو',
    category: 'fertilizers',
    descriptionAr:
      'سماد متوازن العناصر الكبرى يعوّض نقص النيتروجين والفسفور والبوتاسيوم ويساعد النباتات المجهدة على استعادة حيويتها.',
    usageInstructionsAr:
      'يُذاب وفق الإرشادات المرفقة مع العبوة ويُستخدم في ساعات الصباح الباكر أو المساء على تربة رطبة كل 14 يوماً.',
    nurseryName: null,
    priceAmount: null,
    priceLabel: null,
    imageUrl: null,
    treatmentTags: ['سماد', 'اصفرار', 'نقص عناصر', 'نمو', 'تغذية', 'شحوب', 'حديد'],
    isFeatured: true,
    inStock: true,
    sortOrder: 2,
    createdAt: '2026-12-06T00:00:00.000Z',
    updatedAt: '2026-12-06T00:00:00.000Z',
  },
  {
    id: 'prod-organic-fungicide',
    slug: 'safe-organic-fungicide',
    nameAr: 'علاج ومبيد فطري آمن للنباتات',
    subtitleAr: 'حماية لطيفة ضد أعفان الجذور والبقع الورقية والبياض الفطري',
    category: 'fertilizers',
    descriptionAr:
      'تركيبة علاجية مخصصة لإيقاف انتشار الفطريات على الأوراق والتربة بطريقة مدروسة وآمنة للنباتات المنزلية والحدائق.',
    usageInstructionsAr:
      'تُزال الأوراق المتضررة أولاً ثم يُرش المحلول المخفف بعيداً عن الشمس المباشرة، مع تخفيف وتباعد فترات السقي.',
    nurseryName: null,
    priceAmount: null,
    priceLabel: null,
    imageUrl: null,
    treatmentTags: ['فطري', 'تعفن', 'بقع', 'عفن', 'جذور', 'فطريات', 'آفة', 'حشرات', 'بق دقيقي'],
    isFeatured: true,
    inStock: true,
    sortOrder: 3,
    createdAt: '2026-12-06T00:00:00.000Z',
    updatedAt: '2026-12-06T00:00:00.000Z',
  },
  {
    id: 'prod-indoor-plant-starter',
    slug: 'indoor-air-purifying-plants',
    nameAr: 'نباتات زينة داخلية منقية للهواء',
    subtitleAr: 'مختارات ظلية متأقلمة مع أجواء المنازل والمكاتب في العراق',
    category: 'plants',
    descriptionAr:
      'نباتات ظل داخلية منتقاة بعناية من المشاتل المحلية لتحسين جودة الهواء وإضفاء لمسة خضراء هادئة داخل المنزل.',
    usageInstructionsAr:
      'توضع قرب إضاءة غير مباشرة بعيداً عن تيارات التكييف المباشرة، وتُسقى فقط عند جفاف السنتيمترين العلويين من التربة.',
    nurseryName: null,
    priceAmount: null,
    priceLabel: null,
    imageUrl: null,
    treatmentTags: ['نبات', 'داخلية', 'ظل منزلي', 'تنقية'],
    isFeatured: true,
    inStock: true,
    sortOrder: 4,
    createdAt: '2026-12-06T00:00:00.000Z',
    updatedAt: '2026-12-06T00:00:00.000Z',
  },
  {
    id: 'prod-outdoor-shade-tree',
    slug: 'outdoor-evergreen-shade-trees',
    nameAr: 'شتلات أشجار ظل دائمة الخضرة',
    subtitleAr: 'شتلات متحملة لحرارة الصيف العراقي ومناسبة للحدائق والأرصفة',
    category: 'plants',
    descriptionAr:
      'أشجار وشجيرات ظل قوية الجذور متكيفة مع المناخ الجاف والحار للمساهمة في خفض الحرارة وتوسيع الرقعة الخضراء.',
    usageInstructionsAr:
      'تُغرس في تربة مخلوطة بالبتموز مع سقي منتظم في الأسابيع الأولى وتثبيت دعامة خشبية حتى اشتداد الساق.',
    nurseryName: null,
    priceAmount: null,
    priceLabel: null,
    imageUrl: null,
    treatmentTags: ['شجرة', 'تشجير', 'ظل', 'سدر', 'خارجية', 'حديقة'],
    isFeatured: false,
    inStock: true,
    sortOrder: 5,
    createdAt: '2026-12-06T00:00:00.000Z',
    updatedAt: '2026-12-06T00:00:00.000Z',
  },
  {
    id: 'prod-pruning-care-kit',
    slug: 'pruning-and-spray-care-kit',
    nameAr: 'طقم تقليم ورش وعناية بالنباتات',
    subtitleAr: 'أدوات أساسية لقص الأوراق التالفة ورش العلاجات والترطيب',
    category: 'tools',
    descriptionAr:
      'طقم عناية متكامل يضم مقص تقليم دقيق وبخاخ رش متوازن لتشذيب الأجزاء اليابسة ومنع انتقال العدوى بين النباتات.',
    usageInstructionsAr:
      'يُعقّم نصل المقص قبل وبعد الاستخدام خاصة عند قص الأوراق المصابة، ويُنظف البخاخ بالماء بعد كل رش علاجي.',
    nurseryName: null,
    priceAmount: null,
    priceLabel: null,
    imageUrl: null,
    treatmentTags: ['تقليم', 'رش', 'عناية', 'مقص', 'أوراق جافة', 'تنظيف'],
    isFeatured: false,
    inStock: true,
    sortOrder: 6,
    createdAt: '2026-12-06T00:00:00.000Z',
    updatedAt: '2026-12-06T00:00:00.000Z',
  },
];

export function formatIqd(amount: number): string {
  const rounded = Math.round(amount * 100) / 100;
  try {
    return `${new Intl.NumberFormat('ar-IQ', { maximumFractionDigits: 2 }).format(rounded)} د.ع`;
  } catch {
    return `${rounded} د.ع`;
  }
}

export function formatStorePrice(
  priceAmount: number | null,
  priceLabel?: string | null,
  fallbackText = 'السعر يُحدّد مع المشتل'
): string {
  if (typeof priceAmount === 'number' && Number.isFinite(priceAmount)) {
    const formatted = formatIqd(priceAmount);
    return priceLabel ? `${formatted} / ${priceLabel}` : formatted;
  }
  if (priceLabel && priceLabel.trim()) {
    return priceLabel.trim();
  }
  return fallbackText;
}

export function normalizeArabicForMatch(text: string): string {
  return (text || '')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .toLowerCase()
    .replace(/[^\u0600-\u06FFa-zA-Z0-9\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface DiagnosisMatchInput {
  title?: string;
  summary?: string;
  treatment?: string;
  symptoms?: string;
}

export interface MatchedStoreTreatment {
  product: StoreProduct;
  relevanceLabel: string;
  score: number;
}

export function matchDiagnosisToProducts(
  diagnosis: DiagnosisMatchInput,
  products: StoreProduct[],
  limit = 3
): MatchedStoreTreatment[] {
  const available = (products && products.length > 0 ? products : STARTER_STORE_PRODUCTS).filter(
    (p) => p.inStock
  );
  if (available.length === 0) return [];

  const combined = normalizeArabicForMatch(
    [diagnosis.title, diagnosis.summary, diagnosis.treatment, diagnosis.symptoms]
      .filter(Boolean)
      .join(' ')
  );
  const words = new Set(combined.split(' ').filter(Boolean));

  const scored = available.map((product) => {
    let score = 0;
    const matchedReasons: string[] = [];

    for (const rawTag of product.treatmentTags || []) {
      const tag = normalizeArabicForMatch(rawTag);
      if (!tag) continue;
      if (words.has(tag) || combined.includes(` ${tag} `) || combined.startsWith(`${tag} `) || combined.endsWith(` ${tag}`)) {
        score += 12;
        matchedReasons.push(rawTag);
      } else if (combined.includes(tag)) {
        score += 6;
        matchedReasons.push(rawTag);
      }
    }

    const normName = normalizeArabicForMatch(product.nameAr);
    for (const token of normName.split(' ')) {
      if (token.length >= 4 && combined.includes(token)) {
        score += 4;
      }
    }

    // Symptom-to-treatment semantic heuristics for Iraqi plant clinic wording
    if (
      product.category === 'soil_care' &&
      /(تربه|تصريف|بتموز|بيتموس|تغدق|تشبع|تملح|تهويه|تدوير|اصيص)/.test(combined)
    ) {
      score += 8;
      if (matchedReasons.length === 0) matchedReasons.push('تهوية وتصريف التربة');
    }
    if (
      product.id === 'prod-npk-balanced' &&
      /(اصفرار|شحوب|نقص|سماد|تغذيه|عناصر|ضعف|بطء)/.test(combined)
    ) {
      score += 8;
      if (matchedReasons.length === 0) matchedReasons.push('دعم العناصر الغذائية');
    }
    if (
      product.id === 'prod-organic-fungicide' &&
      /(فطر|عفن|تعفن|بقع|بياض|افه|حشر|بق|من|عنكبوت)/.test(combined)
    ) {
      score += 8;
      if (matchedReasons.length === 0) matchedReasons.push('مكافحة الفطريات والآفات');
    }
    if (
      product.category === 'tools' &&
      /(تقليم|قص|اوراق جافه|رش|تنظيف|تشذيب)/.test(combined)
    ) {
      score += 7;
      if (matchedReasons.length === 0) matchedReasons.push('أدوات التقليم والرش');
    }

    const relevanceLabel =
      matchedReasons.length > 0
        ? `ملائم لـ: ${matchedReasons.slice(0, 2).join(' · ')}`
        : product.category === 'soil_care'
        ? 'تحسين التربة والتجذير'
        : product.category === 'fertilizers'
        ? 'تغذية وحماية النبات'
        : 'عناية أساسية موصى بها';

    return { product, relevanceLabel, score };
  });

  const positive = scored
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.product.sortOrder - b.product.sortOrder);

  if (positive.length > 0) {
    return positive.slice(0, limit);
  }

  // Fallback to soil/fertilizer care essentials so user always has actionable treatments
  const essentials = available
    .filter((p) => p.category === 'soil_care' || p.category === 'fertilizers' || p.category === 'tools')
    .sort((a, b) => a.sortOrder - b.sortOrder);

  return (essentials.length > 0 ? essentials : available).slice(0, limit).map((product) => ({
    product,
    relevanceLabel: 'عناية أساسية موصى بها',
    score: 1,
  }));
}

export function calculateCartSummary(items: CartItem[], deliveryFee = 0): CartCalculationSummary {
  const safeDelivery =
    typeof deliveryFee === 'number' && Number.isFinite(deliveryFee) && deliveryFee >= 0
      ? Math.round(deliveryFee * 100) / 100
      : 0;

  let totalItemsCount = 0;
  let subtotalCents = 0;
  let unpricedItemsCount = 0;

  const lines: CartLineSummary[] = items
    .filter((item) => item && item.product && Number.isFinite(item.quantity) && item.quantity > 0)
    .map((item) => {
      const qty = Math.min(50, Math.max(1, Math.floor(item.quantity)));
      const rawPrice = item.product.priceAmount;
      const isUnpriced = rawPrice === null || rawPrice === undefined || !Number.isFinite(rawPrice);
      const unitPrice = isUnpriced ? null : Math.round(rawPrice * 100) / 100;
      const lineCents = unitPrice !== null ? Math.round(unitPrice * 100) * qty : 0;

      totalItemsCount += qty;
      subtotalCents += lineCents;
      if (isUnpriced) {
        unpricedItemsCount += qty;
      }

      return {
        productId: item.product.id,
        nameAr: item.product.nameAr,
        category: item.product.category,
        quantity: qty,
        unitPrice,
        priceLabel: item.product.priceLabel ?? null,
        lineTotal: lineCents / 100,
        isUnpriced,
      };
    });

  const pricedItemsSubtotal = subtotalCents / 100;
  const grandTotal = (subtotalCents + Math.round(safeDelivery * 100)) / 100;

  return {
    lines,
    totalItemsCount,
    pricedItemsSubtotal,
    unpricedItemsCount,
    hasUnpricedItems: unpricedItemsCount > 0,
    deliveryFee: safeDelivery,
    grandTotal,
  };
}

function mapProductRow(row: any): StoreProduct {
  const rawPrice = row.price_amount;
  const parsedPrice =
    rawPrice === null || rawPrice === undefined || rawPrice === ''
      ? null
      : Number(rawPrice);
  return {
    id: String(row.id),
    slug: String(row.slug || row.id),
    nameAr: String(row.name_ar || ''),
    subtitleAr: row.subtitle_ar ? String(row.subtitle_ar) : null,
    category: (VALID_CATEGORIES.includes(row.category) ? row.category : 'plants') as StoreProductCategory,
    descriptionAr: row.description_ar ? String(row.description_ar) : null,
    usageInstructionsAr: row.usage_instructions_ar ? String(row.usage_instructions_ar) : null,
    nurseryName: row.nursery_name ? String(row.nursery_name) : null,
    priceAmount: parsedPrice !== null && Number.isFinite(parsedPrice) ? parsedPrice : null,
    priceLabel: row.price_label ? String(row.price_label) : null,
    imageUrl: row.image_url ? String(row.image_url) : null,
    treatmentTags: Array.isArray(row.treatment_tags)
      ? row.treatment_tags.map((t: unknown) => String(t)).filter(Boolean)
      : [],
    isFeatured: Boolean(row.is_featured),
    inStock: row.in_stock !== false,
    sortOrder: typeof row.sort_order === 'number' && Number.isFinite(row.sort_order) ? row.sort_order : 0,
    createdAt: String(row.created_at || new Date().toISOString()),
    updatedAt: String(row.updated_at || row.created_at || new Date().toISOString()),
  };
}

function mapOrderRow(row: any): StoreOrderRecord {
  const rawItems = Array.isArray(row.items) ? row.items : [];
  const items: StoreOrderLineItem[] = rawItems.map((it: any) => ({
    productId: String(it?.productId || it?.product_id || ''),
    nameAr: String(it?.nameAr || it?.name_ar || ''),
    category: String(it?.category || 'plants'),
    quantity: Math.max(1, Number(it?.quantity || 1)),
    unitPrice:
      it?.unitPrice === null || it?.unitPrice === undefined || it?.unitPrice === ''
        ? null
        : Number(it.unitPrice),
    lineTotal: Number(it?.lineTotal || 0),
    isUnpriced: Boolean(it?.isUnpriced),
  }));

  return {
    id: String(row.id),
    orderCode: String(row.order_code),
    userId: row.user_id ? String(row.user_id) : null,
    customerName: String(row.customer_name || ''),
    customerPhone: String(row.customer_phone || ''),
    governorate: String(row.governorate || ''),
    customerAddress: String(row.customer_address || ''),
    deliveryNotes: row.delivery_notes ? String(row.delivery_notes) : null,
    items,
    totalItemsCount: Number(row.total_items_count || 0),
    subtotalAmount: Number(row.subtotal_amount || 0),
    deliveryFee: Number(row.delivery_fee || 0),
    totalAmount: Number(row.total_amount || 0),
    hasUnpricedItems: Boolean(row.has_unpriced_items),
    status: (VALID_ORDER_STATUSES.includes(row.status) ? row.status : 'pending') as StoreOrderStatus,
    adminNotes: row.admin_notes ? String(row.admin_notes) : null,
    createdAt: String(row.created_at || new Date().toISOString()),
    updatedAt: String(row.updated_at || row.created_at || new Date().toISOString()),
  };
}

// -----------------------------------------------------------------------------
// Shared Reactive Cart & Checkout Drawer Store
// -----------------------------------------------------------------------------
export type StoreDrawerTab = 'checkout' | 'orders';

interface StoreUiState {
  items: CartItem[];
  isDrawerOpen: boolean;
  drawerTab: StoreDrawerTab;
}

const uiState: StoreUiState = {
  items: [],
  isDrawerOpen: false,
  drawerTab: 'checkout',
};

let cartHydrated = false;
const listeners = new Set<() => void>();

function notifyListeners() {
  listeners.forEach((cb) => {
    try {
      cb();
    } catch {
      // ignore listener errors
    }
  });
}

function readStoredCart(): CartItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORE_CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((entry) => entry && typeof entry === 'object' && entry.product && typeof entry.product.id === 'string')
      .slice(0, 30)
      .map((entry) => ({
        product: {
          ...entry.product,
          id: String(entry.product.id),
          nameAr: sanitizeAndTrim(String(entry.product.nameAr || ''), 160),
          category: VALID_CATEGORIES.includes(entry.product.category)
            ? entry.product.category
            : 'plants',
          priceAmount:
            typeof entry.product.priceAmount === 'number' && Number.isFinite(entry.product.priceAmount)
              ? entry.product.priceAmount
              : null,
          priceLabel: entry.product.priceLabel ? String(entry.product.priceLabel) : null,
          imageUrl: entry.product.imageUrl ? String(entry.product.imageUrl) : null,
          treatmentTags: Array.isArray(entry.product.treatmentTags)
            ? entry.product.treatmentTags.map((t: unknown) => String(t))
            : [],
          inStock: entry.product.inStock !== false,
          isFeatured: Boolean(entry.product.isFeatured),
          sortOrder: Number(entry.product.sortOrder || 0),
        } as StoreProduct,
        quantity: Math.min(50, Math.max(1, Math.floor(Number(entry.quantity) || 1))),
      }));
  } catch {
    return [];
  }
}

function writeStoredCart(items: CartItem[]) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORE_CART_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // ignore storage quota errors
  }
}

function ensureCartHydrated() {
  if (cartHydrated || typeof window === 'undefined') return;
  cartHydrated = true;
  uiState.items = readStoredCart();
}

export function addToCart(product: StoreProduct, quantity = 1) {
  ensureCartHydrated();
  const delta = Math.max(1, Math.floor(quantity));
  const idx = uiState.items.findIndex((entry) => entry.product.id === product.id);
  if (idx >= 0) {
    uiState.items = uiState.items.map((entry, i) =>
      i === idx
        ? { product, quantity: Math.min(50, entry.quantity + delta) }
        : entry
    );
  } else {
    uiState.items = [...uiState.items.slice(0, 29), { product, quantity: Math.min(50, delta) }];
  }
  writeStoredCart(uiState.items);
  notifyListeners();
}

export function updateCartQuantity(productId: string, nextQuantity: number) {
  ensureCartHydrated();
  if (!Number.isFinite(nextQuantity) || nextQuantity <= 0) {
    removeFromCart(productId);
    return;
  }
  const clamped = Math.min(50, Math.floor(nextQuantity));
  uiState.items = uiState.items.map((entry) =>
    entry.product.id === productId ? { ...entry, quantity: clamped } : entry
  );
  writeStoredCart(uiState.items);
  notifyListeners();
}

export function removeFromCart(productId: string) {
  ensureCartHydrated();
  uiState.items = uiState.items.filter((entry) => entry.product.id !== productId);
  writeStoredCart(uiState.items);
  notifyListeners();
}

export function clearCart() {
  ensureCartHydrated();
  uiState.items = [];
  writeStoredCart(uiState.items);
  notifyListeners();
}

export function openCheckoutDrawer(tab: StoreDrawerTab = 'checkout') {
  ensureCartHydrated();
  uiState.drawerTab = tab;
  uiState.isDrawerOpen = true;
  notifyListeners();
}

export function closeCheckoutDrawer() {
  uiState.isDrawerOpen = false;
  notifyListeners();
}

export function buyNowSingleItem(product: StoreProduct) {
  ensureCartHydrated();
  const exists = uiState.items.some((entry) => entry.product.id === product.id);
  if (!exists) {
    addToCart(product, 1);
  }
  openCheckoutDrawer('checkout');
}

export function syncCartProducts(latestProducts: StoreProduct[]) {
  ensureCartHydrated();
  if (uiState.items.length === 0 || latestProducts.length === 0) return;
  const map = new Map(latestProducts.map((p) => [p.id, p]));
  let changed = false;
  uiState.items = uiState.items.map((entry) => {
    const fresh = map.get(entry.product.id);
    if (!fresh) return entry;
    changed = true;
    return { ...entry, product: fresh };
  });
  if (changed) {
    writeStoredCart(uiState.items);
    notifyListeners();
  }
}

export function usePlantStoreCart() {
  const [, setTick] = useState(0);

  useEffect(() => {
    ensureCartHydrated();
    const onChange = () => setTick((v) => v + 1);
    listeners.add(onChange);
    onChange();
    return () => {
      listeners.delete(onChange);
    };
  }, []);

  const summary = useMemo(() => calculateCartSummary(uiState.items, 0), [uiState.items]);

  const setDrawerTab = useCallback((tab: StoreDrawerTab) => {
    uiState.drawerTab = tab;
    notifyListeners();
  }, []);

  return {
    items: uiState.items,
    summary,
    isDrawerOpen: uiState.isDrawerOpen,
    drawerTab: uiState.drawerTab,
    addToCart,
    updateQuantity: updateCartQuantity,
    removeFromCart,
    clearCart,
    buyNowSingleItem,
    openCheckoutDrawer,
    closeCheckoutDrawer,
    setDrawerTab,
    syncCartProducts,
  };
}

// -----------------------------------------------------------------------------
// Canvas Compression for Nursery Product Images (WebP <= 800px)
// -----------------------------------------------------------------------------
async function compressProductImageForStore(file: File): Promise<{ file: File; extension: 'webp' | 'jpg'; mimeType: string }> {
  const syncCheck = validateImageFileSync(file, MAX_IMAGE_UPLOAD_BYTES);
  if (!syncCheck.valid) {
    throw new Error(syncCheck.error || 'ملف الصورة غير صالح.');
  }
  const magicCheck = await validateImageMagicBytes(file);
  if (!magicCheck.valid) {
    throw new Error(magicCheck.error || 'بصمة الصورة غير صالحة.');
  }

  if (typeof window === 'undefined' || typeof document === 'undefined') {
    throw new Error('معالجة الصورة غير متاحة خارج المتصفح.');
  }

  const maxDimension = 800;
  const objectUrl = URL.createObjectURL(file);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('تعذر قراءة الصورة المختارة.'));
      el.src = objectUrl;
    });

    let width = img.naturalWidth || img.width;
    let height = img.naturalHeight || img.height;
    if (!width || !height) {
      throw new Error('تعذر تحديد أبعاد الصورة.');
    }

    if (width > maxDimension || height > maxDimension) {
      if (width >= height) {
        height = Math.round((height * maxDimension) / width);
        width = maxDimension;
      } else {
        width = Math.round((width * maxDimension) / height);
        height = maxDimension;
      }
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('تعذر تهيئة أداة ضغط الصور.');
    }
    ctx.drawImage(img, 0, 0, width, height);

    const toBlob = (mime: string, quality: number) =>
      new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mime, quality));

    let blob = await toBlob('image/webp', 0.84);
    let mimeType = 'image/webp';
    let extension: 'webp' | 'jpg' = 'webp';

    if (!blob || blob.type !== 'image/webp') {
      blob = await toBlob('image/jpeg', 0.85);
      mimeType = 'image/jpeg';
      extension = 'jpg';
    }

    if (!blob) {
      throw new Error('فشل ضغط صورة المنتج.');
    }
    if (blob.size > 3 * 1024 * 1024) {
      throw new Error('حجم الصورة بعد الضغط يتجاوز 3 ميجابايت.');
    }

    const compressedFile = new File([blob], `product.${extension}`, { type: mimeType });
    return { file: compressedFile, extension, mimeType };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

// -----------------------------------------------------------------------------
// Supabase Service API
// -----------------------------------------------------------------------------
export const plantStoreService = {
  async listProducts(includeOutOfStock = false): Promise<StoreProduct[]> {
    if (!isSupabaseConfigured()) {
      const base = includeOutOfStock
        ? STARTER_STORE_PRODUCTS
        : STARTER_STORE_PRODUCTS.filter((p) => p.inStock);
      syncCartProducts(base);
      return base;
    }

    const products = await nafasCache.staleWhileRevalidate(
      `store:products:${includeOutOfStock ? 'all' : 'instock'}`,
      async () => {
        try {
          const supabase = getSupabaseClient();
          let query = supabase
            .from('store_products')
            .select(
              'id, slug, name_ar, subtitle_ar, category, description_ar, usage_instructions_ar, nursery_name, price_amount, price_label, image_url, treatment_tags, is_featured, in_stock, sort_order, created_at, updated_at'
            )
            .order('sort_order', { ascending: true })
            .order('created_at', { ascending: true });

          if (typeof (query as any)?.limit === 'function') {
            query = (query as any).limit(200);
          }

          if (!includeOutOfStock && typeof (query as any)?.eq === 'function') {
            query = (query as any).eq('in_stock', true);
          }

          const { data, error } = await query;
          if (error || !data) {
            return includeOutOfStock
              ? STARTER_STORE_PRODUCTS
              : STARTER_STORE_PRODUCTS.filter((p) => p.inStock);
          }

          return data.map(mapProductRow);
        } catch {
          return includeOutOfStock
            ? STARTER_STORE_PRODUCTS
            : STARTER_STORE_PRODUCTS.filter((p) => p.inStock);
        }
      },
      { ttlMs: 30_000, staleMs: 120_000 }
    );

    syncCartProducts(products);
    return products;
  },

  async submitOrder(input: StoreOrderInput): Promise<{ orderCode: string; order: StoreOrderRecord }> {
    const cleanName = sanitizeAndTrim(input.customerName || '', 100);
    const cleanPhone = sanitizeAndTrim(input.customerPhone || '', 25);
    const cleanGov = sanitizeAndTrim(input.governorate || '', 64);
    const cleanAddress = sanitizeAndTrim(input.customerAddress || '', 300);
    const cleanNotes = sanitizeAndTrim(input.deliveryNotes || '', 500, true);

    if (cleanName.length < 3) {
      throw new Error('يرجى إدخال اسم الزبون الكامل (3 أحرف على الأقل).');
    }
    if (!/^[0-9+\-\s()٠-٩]{7,25}$/.test(cleanPhone)) {
      throw new Error('يرجى إدخال رقم هاتف صحيح للتوصيل (مثال: 07701234567).');
    }
    if (!cleanGov) {
      throw new Error('يرجى اختيار المحافظة.');
    }
    if (cleanAddress.length < 6) {
      throw new Error('يرجى إدخال العنوان التفصيلي للتوصيل.');
    }
    if (!input.items || input.items.length === 0) {
      throw new Error('السلة فارغة؛ أضف منتجاً واحداً على الأقل لإتمام الطلب.');
    }

    for (const entry of input.items) {
      if (
        !entry ||
        !entry.product ||
        typeof entry.product.id !== 'string' ||
        !entry.product.id.trim() ||
        !Number.isInteger(entry.quantity) ||
        entry.quantity < 1 ||
        entry.quantity > 50
      ) {
        throw new Error('الكمية المسموحة لكل منتج عدد صحيح بين 1 و 50.');
      }
    }

    const rpcItems = input.items.map((entry) => ({
      productId: entry.product.id.trim(),
      quantity: entry.quantity,
    }));

    if (isSupabaseConfigured()) {
      assertClientRateLimit(
        'store:submit-order',
        6,
        60_000,
        'تم إرسال عدة طلبات خلال وقت قصير. يرجى الانتظار قليلاً قبل إرسال طلب جديد.'
      );
      const supabase = getSupabaseClient();
      const { data, error } = await supabase.rpc('rpc_create_store_order', {
        p_customer_name: cleanName,
        p_customer_phone: cleanPhone,
        p_governorate: cleanGov,
        p_customer_address: cleanAddress,
        p_delivery_notes: cleanNotes || null,
        p_items: rpcItems,
      });

      if (error) {
        throw new Error(error.message || 'تعذر إرسال الطلب حالياً. يرجى المحاولة مرة أخرى.');
      }

      if (!data?.order) {
        throw new Error('لم يتم استلام تأكيد الطلب من الخادم.');
      }

      const order = mapOrderRow(data.order);
      return { orderCode: order.orderCode, order };
    }

    // Local preview fallback ONLY when Supabase env is not configured (tests/offline preview)
    const calc = calculateCartSummary(input.items, 0);
    const rand = Math.random().toString(16).slice(2, 8).toUpperCase();
    const orderCode = `NFS-ORD-${new Date().getFullYear()}-${rand}`;
    const now = new Date().toISOString();
    const localOrder: StoreOrderRecord = {
      id: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : orderCode,
      orderCode,
      userId: null,
      customerName: cleanName,
      customerPhone: cleanPhone,
      governorate: cleanGov,
      customerAddress: cleanAddress,
      deliveryNotes: cleanNotes || null,
      items: calc.lines.map((l) => ({
        productId: l.productId,
        nameAr: l.nameAr,
        category: l.category,
        quantity: l.quantity,
        unitPrice: l.unitPrice,
        lineTotal: l.lineTotal,
        isUnpriced: l.isUnpriced,
      })),
      totalItemsCount: calc.totalItemsCount,
      subtotalAmount: calc.pricedItemsSubtotal,
      deliveryFee: 0,
      totalAmount: calc.grandTotal,
      hasUnpricedItems: calc.hasUnpricedItems,
      status: 'pending',
      adminNotes: null,
      createdAt: now,
      updatedAt: now,
    };

    if (typeof window !== 'undefined') {
      try {
        const existingRaw = window.localStorage.getItem(LOCAL_ORDERS_FALLBACK_KEY);
        const existing = existingRaw ? JSON.parse(existingRaw) : [];
        const updated = Array.isArray(existing) ? [localOrder, ...existing].slice(0, 30) : [localOrder];
        window.localStorage.setItem(LOCAL_ORDERS_FALLBACK_KEY, JSON.stringify(updated));
      } catch {
        // ignore storage errors
      }
    }

    return { orderCode, order: localOrder };
  },

  async getMyOrders(): Promise<StoreOrderRecord[]> {
    if (!isSupabaseConfigured()) {
      if (typeof window === 'undefined') return [];
      try {
        const raw = window.localStorage.getItem(LOCAL_ORDERS_FALLBACK_KEY);
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    }

    const supabase = getSupabaseClient();
    const { data: sessionData } = await supabase.auth.getSession();
    const uid = sessionData?.session?.user?.id;
    if (!uid) return [];

    const { data, error } = await supabase
      .from('store_orders')
      .select('*')
      .eq('user_id', uid)
      .order('created_at', { ascending: false })
      .limit(50);

    if (error || !data) {
      throw new Error(error?.message || 'تعذر تحميل طلباتك السابقة.');
    }

    return data.map(mapOrderRow);
  },

  async upsertProductAsAdmin(input: UpsertStoreProductInput): Promise<StoreProduct> {
    const cleanName = sanitizeAndTrim(input.nameAr || '', 160);
    if (cleanName.length < 2) {
      throw new Error('يرجى إدخال اسم المنتج بالعربية.');
    }

    const safeId =
      input.id?.trim() ||
      `prod-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const safeSlug =
      input.slug?.trim() ||
      safeId
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, '-')
        .replace(/^-+|-+$/g, '') ||
      `item-${Date.now()}`;

    const cleanPrice =
      input.priceAmount === null || input.priceAmount === undefined || Number.isNaN(Number(input.priceAmount))
        ? null
        : Math.max(0, Math.round(Number(input.priceAmount) * 100) / 100);

    const payload = {
      id: safeId,
      slug: safeSlug,
      name_ar: cleanName,
      subtitle_ar: sanitizeAndTrim(input.subtitleAr || '', 240) || null,
      category: VALID_CATEGORIES.includes(input.category) ? input.category : 'plants',
      description_ar: sanitizeAndTrim(input.descriptionAr || '', 1500, true) || null,
      usage_instructions_ar: sanitizeAndTrim(input.usageInstructionsAr || '', 1500, true) || null,
      nursery_name: sanitizeAndTrim(input.nurseryName || '', 120) || null,
      price_amount: cleanPrice,
      price_label: sanitizeAndTrim(input.priceLabel || '', 80) || null,
      image_url: input.imageUrl ? sanitizeAndTrim(input.imageUrl, 500) : null,
      treatment_tags: (input.treatmentTags || [])
        .map((t) => sanitizeAndTrim(t, 40))
        .filter(Boolean)
        .slice(0, 20),
      is_featured: Boolean(input.isFeatured),
      in_stock: input.inStock !== false,
      sort_order: Number.isFinite(input.sortOrder) ? Number(input.sortOrder) : 0,
    };

    if (!isSupabaseConfigured()) {
      throw new Error('إدارة المتجر تتطلب ربط Supabase السحابي.');
    }

    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('store_products')
      .upsert(payload, { onConflict: 'id' })
      .select('*')
      .single();

    if (error || !data) {
      const msg = error?.message || '';
      if (msg.includes('row-level security') || msg.includes('policy') || msg.includes('42501')) {
        throw new Error('يتطلب تعديل منتجات المتجر صلاحية إشراف مفعّلة مع التحقق الثنائي (AAL2).');
      }
      throw new Error(msg || 'تعذر حفظ المنتج في قاعدة البيانات.');
    }

    nafasCache.invalidate('store:products:');
    return mapProductRow(data);
  },

  async deleteProductAsAdmin(productId: string): Promise<void> {
    if (!productId) throw new Error('معرّف المنتج غير صالح.');
    if (!isSupabaseConfigured()) {
      throw new Error('حذف المنتجات يتطلب ربط Supabase السحابي.');
    }

    const supabase = getSupabaseClient();
    const { error } = await supabase.from('store_products').delete().eq('id', productId);
    if (error) {
      const msg = error.message || '';
      if (msg.includes('row-level security') || msg.includes('42501')) {
        throw new Error('يتطلب حذف المنتج صلاحية إشراف مع التحقق الثنائي (AAL2).');
      }
      throw new Error(msg || 'تعذر حذف المنتج.');
    }
    nafasCache.invalidate('store:products:');
  },

  async uploadProductImageAsAdmin(file: File, slugOrId: string): Promise<string> {
    if (!isSupabaseConfigured()) {
      throw new Error('رفع صور المنتجات يتطلب ربط Supabase السحابي.');
    }

    const { file: compressedFile, extension, mimeType } = await enqueueBackgroundTask(
      async () => compressProductImageForStore(file),
      { id: `compress-store-${Date.now()}`, priority: 2, maxRetries: 0 }
    );
    const safeSlug =
      (slugOrId || 'product')
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 48) || 'product';
    const path = `products/${safeSlug}-${Date.now()}.${getSafeImageExtension(mimeType) || extension}`;

    const supabase = getSupabaseClient();
    const { error: uploadError } = await supabase.storage
      .from('store-product-images')
      .upload(path, compressedFile, {
        contentType: mimeType,
        upsert: true,
      });

    if (uploadError) {
      const msg = uploadError.message || '';
      if (msg.includes('row-level security') || msg.includes('42501') || msg.includes('Unauthorized')) {
        throw new Error('يتطلب رفع صورة المنتج صلاحية إشراف مع التحقق الثنائي (AAL2).');
      }
      throw new Error(msg || 'فشل رفع صورة المنتج.');
    }

    const { data: urlData } = supabase.storage.from('store-product-images').getPublicUrl(path);
    return urlData.publicUrl;
  },

  async listOrdersForStaff(statusFilter?: string): Promise<StoreOrderRecord[]> {
    if (!isSupabaseConfigured()) {
      return [];
    }

    const supabase = getSupabaseClient();
    let query = supabase
      .from('store_orders')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(200);

    if (statusFilter && statusFilter !== 'all' && VALID_ORDER_STATUSES.includes(statusFilter as StoreOrderStatus)) {
      query = query.eq('status', statusFilter);
    }

    const { data, error } = await query;
    if (error || !data) {
      const msg = error?.message || '';
      if (msg.includes('row-level security') || msg.includes('42501')) {
        throw new Error('عرض جميع طلبات الزبائن يتطلب صلاحية إشراف مع التحقق الثنائي (AAL2).');
      }
      throw new Error(msg || 'تعذر تحميل سجل الطلبات.');
    }

    return data.map(mapOrderRow);
  },

  async updateOrderStatusForStaff(
    orderId: string,
    status: StoreOrderStatus,
    adminNotes?: string,
    deliveryFee?: number
  ): Promise<StoreOrderRecord> {
    if (!isSupabaseConfigured()) {
      throw new Error('تحديث حالة الطلب يتطلب ربط Supabase السحابي.');
    }
    if (!VALID_ORDER_STATUSES.includes(status)) {
      throw new Error('حالة الطلب غير صالحة.');
    }

    const updatePayload: Record<string, unknown> = {
      status,
      admin_notes: sanitizeAndTrim(adminNotes || '', 500, true) || null,
    };

    if (typeof deliveryFee === 'number' && Number.isFinite(deliveryFee) && deliveryFee >= 0) {
      updatePayload.delivery_fee = Math.round(deliveryFee * 100) / 100;
    }

    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('store_orders')
      .update(updatePayload)
      .eq('id', orderId)
      .select('*')
      .single();

    if (error || !data) {
      const msg = error?.message || '';
      if (msg.includes('row-level security') || msg.includes('42501')) {
        throw new Error('يتطلب تحديث حالة الطلب صلاحية إشراف مع التحقق الثنائي (AAL2).');
      }
      throw new Error(msg || 'تعذر تحديث حالة الطلب.');
    }

    return mapOrderRow(data);
  },
};
