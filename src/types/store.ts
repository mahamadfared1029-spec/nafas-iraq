export type StoreProductCategory = 'plants' | 'fertilizers' | 'soil_care' | 'tools';

export type StoreOrderStatus =
  | 'pending'
  | 'confirmed'
  | 'preparing'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled';

export interface StoreProduct {
  id: string;
  slug: string;
  nameAr: string;
  subtitleAr: string | null;
  category: StoreProductCategory;
  descriptionAr: string | null;
  usageInstructionsAr: string | null;
  nurseryName: string | null;
  priceAmount: number | null;
  priceLabel: string | null;
  imageUrl: string | null;
  treatmentTags: string[];
  isFeatured: boolean;
  inStock: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface UpsertStoreProductInput {
  id?: string;
  slug?: string;
  nameAr: string;
  subtitleAr?: string | null;
  category: StoreProductCategory;
  descriptionAr?: string | null;
  usageInstructionsAr?: string | null;
  nurseryName?: string | null;
  priceAmount?: number | null;
  priceLabel?: string | null;
  imageUrl?: string | null;
  treatmentTags: string[];
  isFeatured?: boolean;
  inStock?: boolean;
  sortOrder?: number;
}

export interface CartItem {
  product: StoreProduct;
  quantity: number;
}

export interface CartLineSummary {
  productId: string;
  nameAr: string;
  category: StoreProductCategory;
  quantity: number;
  unitPrice: number | null;
  priceLabel: string | null;
  lineTotal: number;
  isUnpriced: boolean;
}

export interface CartCalculationSummary {
  lines: CartLineSummary[];
  totalItemsCount: number;
  pricedItemsSubtotal: number;
  unpricedItemsCount: number;
  hasUnpricedItems: boolean;
  deliveryFee: number;
  grandTotal: number;
}

export interface StoreOrderLineItem {
  productId: string;
  nameAr: string;
  category: StoreProductCategory | string;
  quantity: number;
  unitPrice: number | null;
  lineTotal: number;
  isUnpriced: boolean;
}

export interface StoreOrderInput {
  customerName: string;
  customerPhone: string;
  governorate: string;
  customerAddress: string;
  deliveryNotes?: string;
  items: CartItem[];
}

export interface StoreOrderRecord {
  id: string;
  orderCode: string;
  userId: string | null;
  customerName: string;
  customerPhone: string;
  governorate: string;
  customerAddress: string;
  deliveryNotes: string | null;
  items: StoreOrderLineItem[];
  totalItemsCount: number;
  subtotalAmount: number;
  deliveryFee: number;
  totalAmount: number;
  hasUnpricedItems: boolean;
  status: StoreOrderStatus;
  adminNotes: string | null;
  createdAt: string;
  updatedAt: string;
}
