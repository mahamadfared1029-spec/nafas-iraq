import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import {
  STARTER_STORE_PRODUCTS,
  matchDiagnosisToProducts,
  calculateCartSummary,
  formatStorePrice,
} from '@/lib/store/plantStoreService';

describe('NAFAS Plant & Care Store — Integrity, Matching & Calculator', () => {
  it('starter catalog has zero invented prices or external stock photo URLs', () => {
    expect(STARTER_STORE_PRODUCTS.length).toBeGreaterThanOrEqual(6);
    for (const product of STARTER_STORE_PRODUCTS) {
      expect(product.priceAmount).toBeNull();
      expect(product.priceLabel).toBeNull();
      expect(product.imageUrl).toBeNull();
    }
    expect(formatStorePrice(null, null)).toBe('السعر يُحدّد مع المشتل');
  });

  it('matches Botanical Pharmacy diagnoses accurately to starter treatments', () => {
    const peatMatches = matchDiagnosisToProducts(
      {
        title: 'تعفن الجذور وتغدق التربة',
        treatment: 'إضافة تربة البتموز لتحسين التصريف وتهوية الأصيص.',
      },
      STARTER_STORE_PRODUCTS
    );
    expect(peatMatches[0]?.product.id).toBe('prod-peat-moss-soil');

    const npkMatches = matchDiagnosisToProducts(
      {
        title: 'اصفرار الأوراق ونقص العناصر الغذائية',
        treatment: 'التسميد المتوازن بسماد NPK لتعويض نقص العناصر.',
      },
      STARTER_STORE_PRODUCTS
    );
    expect(npkMatches[0]?.product.id).toBe('prod-npk-balanced');

    const fungiMatches = matchDiagnosisToProducts(
      {
        title: 'تعفن الجذور وبقع فطرية',
        symptoms: 'ظهور عفن أبيض وبقع فطرية على الأوراق.',
      },
      STARTER_STORE_PRODUCTS
    );
    expect(fungiMatches[0]?.product.id).toBe('prod-organic-fungicide');

    const genericMatches = matchDiagnosisToProducts(
      {
        title: 'مراقبة عامة للنبات',
      },
      STARTER_STORE_PRODUCTS
    );
    expect(genericMatches.length).toBeGreaterThan(0);
  });

  it('calculates exact cart totals for unpriced and priced items without floating-point drift', () => {
    const unpricedSummary = calculateCartSummary([
      { product: STARTER_STORE_PRODUCTS[0], quantity: 2 },
      { product: STARTER_STORE_PRODUCTS[1], quantity: 1 },
    ]);
    expect(unpricedSummary.totalItemsCount).toBe(3);
    expect(unpricedSummary.pricedItemsSubtotal).toBe(0);
    expect(unpricedSummary.unpricedItemsCount).toBe(3);
    expect(unpricedSummary.hasUnpricedItems).toBe(true);
    expect(unpricedSummary.grandTotal).toBe(0);

    const pricedSummary = calculateCartSummary(
      [
        { product: { ...STARTER_STORE_PRODUCTS[0], priceAmount: 5000 }, quantity: 3 },
        { product: { ...STARTER_STORE_PRODUCTS[1], priceAmount: 2500 }, quantity: 2 },
      ],
      4000
    );
    expect(pricedSummary.totalItemsCount).toBe(5);
    expect(pricedSummary.pricedItemsSubtotal).toBe(20000);
    expect(pricedSummary.deliveryFee).toBe(4000);
    expect(pricedSummary.grandTotal).toBe(24000);
    expect(pricedSummary.hasUnpricedItems).toBe(false);
  });

  it('migration 017 enforces strict RLS, revokes anon order access, and hardens rpc_create_store_order search_path', () => {
    const sqlPath = path.resolve(
      __dirname,
      '../supabase/migrations/20261206000017_plant_store_and_orders.sql'
    );
    const sql = fs.readFileSync(sqlPath, 'utf-8');

    expect(sql).toContain('ALTER TABLE public.store_products ENABLE ROW LEVEL SECURITY;');
    expect(sql).toContain('ALTER TABLE public.store_orders ENABLE ROW LEVEL SECURITY;');
    expect(sql).toContain('REVOKE ALL ON public.store_orders FROM PUBLIC, anon;');
    expect(sql).toContain('REVOKE INSERT ON public.store_orders FROM authenticated;');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.rpc_create_store_order(');
    expect(sql).toContain('SET search_path = public, extensions, pg_temp');
    expect(sql).toContain("'store-product-images'");
  });
});
