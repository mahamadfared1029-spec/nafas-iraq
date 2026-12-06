-- =============================================================================
-- NAFAS | نَفَس — MIGRATION 017: Plant & Care Store, Orders & Tamper-Proof RPC
-- Target: PostgreSQL 15+ / Supabase (Idempotent, SQL Editor & CLI safe)
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. TABLE: `public.store_products`
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.store_products (
    id TEXT PRIMARY KEY,
    slug TEXT UNIQUE NOT NULL,
    name_ar TEXT NOT NULL,
    subtitle_ar TEXT,
    category VARCHAR(32) NOT NULL CHECK (category IN ('plants', 'fertilizers', 'soil_care', 'tools')),
    description_ar TEXT,
    usage_instructions_ar TEXT,
    nursery_name TEXT,
    price_amount NUMERIC(12,2) CHECK (price_amount IS NULL OR price_amount >= 0),
    price_label TEXT,
    image_url TEXT,
    treatment_tags TEXT[] NOT NULL DEFAULT '{}'::text[],
    is_featured BOOLEAN NOT NULL DEFAULT FALSE,
    in_stock BOOLEAN NOT NULL DEFAULT TRUE,
    sort_order INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_store_products_category_stock_sort
    ON public.store_products (category, in_stock, sort_order);

CREATE INDEX IF NOT EXISTS idx_store_products_treatment_tags_gin
    ON public.store_products USING GIN (treatment_tags);

ALTER TABLE public.store_products ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.trg_fn_store_products_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
    NEW.updated_at := NOW();
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_store_products_updated_at ON public.store_products;
CREATE TRIGGER trg_store_products_updated_at
    BEFORE UPDATE ON public.store_products
    FOR EACH ROW
    EXECUTE FUNCTION public.trg_fn_store_products_updated_at();

GRANT SELECT ON public.store_products TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.store_products TO authenticated;

DROP POLICY IF EXISTS "store_products_public_select" ON public.store_products;
CREATE POLICY "store_products_public_select"
    ON public.store_products
    FOR SELECT
    TO anon, authenticated
    USING (TRUE);

DROP POLICY IF EXISTS "store_products_staff_insert" ON public.store_products;
CREATE POLICY "store_products_staff_insert"
    ON public.store_products
    FOR INSERT
    TO authenticated
    WITH CHECK (public.is_moderator_or_higher_aal2());

DROP POLICY IF EXISTS "store_products_staff_update" ON public.store_products;
CREATE POLICY "store_products_staff_update"
    ON public.store_products
    FOR UPDATE
    TO authenticated
    USING (public.is_moderator_or_higher_aal2())
    WITH CHECK (public.is_moderator_or_higher_aal2());

DROP POLICY IF EXISTS "store_products_staff_delete" ON public.store_products;
CREATE POLICY "store_products_staff_delete"
    ON public.store_products
    FOR DELETE
    TO authenticated
    USING (public.is_moderator_or_higher_aal2());

-- -----------------------------------------------------------------------------
-- 2. TABLE: `public.store_orders` (PII Protected)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.store_orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_code VARCHAR(32) UNIQUE NOT NULL,
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    customer_name VARCHAR(120) NOT NULL,
    customer_phone VARCHAR(40) NOT NULL,
    governorate VARCHAR(64) NOT NULL,
    customer_address TEXT NOT NULL,
    delivery_notes TEXT,
    items JSONB NOT NULL DEFAULT '[]'::jsonb,
    total_items_count INT NOT NULL DEFAULT 0,
    subtotal_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
    delivery_fee NUMERIC(12,2) NOT NULL DEFAULT 0,
    total_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
    has_unpriced_items BOOLEAN NOT NULL DEFAULT TRUE,
    status VARCHAR(24) NOT NULL DEFAULT 'pending' CHECK (
        status IN ('pending', 'confirmed', 'preparing', 'out_for_delivery', 'delivered', 'cancelled')
    ),
    admin_notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_store_orders_user_created
    ON public.store_orders (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_store_orders_status_created
    ON public.store_orders (status, created_at DESC);

ALTER TABLE public.store_orders ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.trg_fn_store_orders_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
    NEW.updated_at := NOW();
    NEW.total_amount := ROUND(COALESCE(NEW.subtotal_amount, 0) + COALESCE(NEW.delivery_fee, 0), 2);
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_store_orders_updated_at ON public.store_orders;
CREATE TRIGGER trg_store_orders_updated_at
    BEFORE UPDATE ON public.store_orders
    FOR EACH ROW
    EXECUTE FUNCTION public.trg_fn_store_orders_updated_at();

REVOKE ALL ON public.store_orders FROM PUBLIC, anon;
REVOKE INSERT ON public.store_orders FROM authenticated;
GRANT SELECT, UPDATE, DELETE ON public.store_orders TO authenticated;

DROP POLICY IF EXISTS "store_orders_owner_or_staff_select" ON public.store_orders;
CREATE POLICY "store_orders_owner_or_staff_select"
    ON public.store_orders
    FOR SELECT
    TO authenticated
    USING (
        public.is_moderator_or_higher_aal2()
        OR (auth.uid() IS NOT NULL AND user_id = auth.uid())
    );

DROP POLICY IF EXISTS "store_orders_staff_update" ON public.store_orders;
CREATE POLICY "store_orders_staff_update"
    ON public.store_orders
    FOR UPDATE
    TO authenticated
    USING (public.is_moderator_or_higher_aal2())
    WITH CHECK (public.is_moderator_or_higher_aal2());

DROP POLICY IF EXISTS "store_orders_staff_delete" ON public.store_orders;
CREATE POLICY "store_orders_staff_delete"
    ON public.store_orders
    FOR DELETE
    TO authenticated
    USING (public.is_moderator_or_higher_aal2());

-- -----------------------------------------------------------------------------
-- 3. STORAGE BUCKET: `store-product-images` (Public Read, 3MB, JPEG/PNG/WebP)
-- -----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'store-product-images',
    'store-product-images',
    TRUE,
    3145728,
    ARRAY['image/jpeg', 'image/png', 'image/webp']::text[]
)
ON CONFLICT (id) DO UPDATE SET
    name = EXCLUDED.name,
    public = TRUE,
    file_size_limit = 3145728,
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp']::text[];

DROP POLICY IF EXISTS "store_product_images_public_read" ON storage.objects;
CREATE POLICY "store_product_images_public_read"
    ON storage.objects
    FOR SELECT
    TO anon, authenticated
    USING (bucket_id = 'store-product-images');

DROP POLICY IF EXISTS "store_product_images_staff_insert" ON storage.objects;
CREATE POLICY "store_product_images_staff_insert"
    ON storage.objects
    FOR INSERT
    TO authenticated
    WITH CHECK (
        bucket_id = 'store-product-images'
        AND public.is_moderator_or_higher_aal2()
        AND lower(storage.extension(name)) IN ('jpg', 'jpeg', 'png', 'webp')
        AND lower(name) !~ '\.(svg|svgz|html|htm|xhtml)(\?|$)'
    );

DROP POLICY IF EXISTS "store_product_images_staff_update" ON storage.objects;
CREATE POLICY "store_product_images_staff_update"
    ON storage.objects
    FOR UPDATE
    TO authenticated
    USING (
        bucket_id = 'store-product-images'
        AND public.is_moderator_or_higher_aal2()
    )
    WITH CHECK (
        bucket_id = 'store-product-images'
        AND public.is_moderator_or_higher_aal2()
        AND lower(storage.extension(name)) IN ('jpg', 'jpeg', 'png', 'webp')
        AND lower(name) !~ '\.(svg|svgz|html|htm|xhtml)(\?|$)'
    );

DROP POLICY IF EXISTS "store_product_images_staff_delete" ON storage.objects;
CREATE POLICY "store_product_images_staff_delete"
    ON storage.objects
    FOR DELETE
    TO authenticated
    USING (
        bucket_id = 'store-product-images'
        AND public.is_moderator_or_higher_aal2()
    );

-- -----------------------------------------------------------------------------
-- 4. TAMPER-PROOF ORDER RPC: `public.rpc_create_store_order`
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rpc_create_store_order(
    p_customer_name TEXT,
    p_customer_phone TEXT,
    p_governorate TEXT,
    p_customer_address TEXT,
    p_delivery_notes TEXT,
    p_items JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
    v_name TEXT;
    v_phone TEXT;
    v_gov TEXT;
    v_address TEXT;
    v_notes TEXT;
    v_recent_count INT := 0;
    v_item JSONB;
    v_pid TEXT;
    v_qty INT;
    v_prod public.store_products%ROWTYPE;
    v_sanitized_items JSONB := '[]'::jsonb;
    v_seen_ids TEXT[] := '{}'::text[];
    v_total_items_count INT := 0;
    v_subtotal_amount NUMERIC(12,2) := 0;
    v_has_unpriced_items BOOLEAN := FALSE;
    v_is_unpriced BOOLEAN;
    v_unit_price NUMERIC(12,2);
    v_line_total NUMERIC(12,2);
    v_order_code TEXT;
    v_attempts INT := 0;
    v_inserted public.store_orders%ROWTYPE;
BEGIN
    v_name := trim(regexp_replace(regexp_replace(COALESCE(p_customer_name, ''), '<[^>]*>', '', 'g'), '[\x00-\x1F\x7F\s]+', ' ', 'g'));
    v_phone := trim(regexp_replace(regexp_replace(COALESCE(p_customer_phone, ''), '<[^>]*>', '', 'g'), '[\x00-\x1F\x7F\s]+', ' ', 'g'));
    v_gov := trim(regexp_replace(regexp_replace(COALESCE(p_governorate, ''), '<[^>]*>', '', 'g'), '[\x00-\x1F\x7F\s]+', ' ', 'g'));
    v_address := trim(regexp_replace(regexp_replace(COALESCE(p_customer_address, ''), '<[^>]*>', '', 'g'), '[\x00-\x1F\x7F\s]+', ' ', 'g'));
    v_notes := NULLIF(left(trim(regexp_replace(regexp_replace(COALESCE(p_delivery_notes, ''), '<[^>]*>', '', 'g'), '[\x00-\x1F\x7F]+', ' ', 'g')), 500), '');

    IF char_length(v_name) < 3 OR char_length(v_name) > 100 THEN
        RAISE EXCEPTION 'يرجى إدخال اسم الزبون الكامل (من 3 إلى 100 حرف).';
    END IF;

    IF char_length(v_phone) < 7 OR char_length(v_phone) > 25 OR v_phone !~ '^[0-9+\-\s()٠-٩]+$' THEN
        RAISE EXCEPTION 'يرجى إدخال رقم هاتف عراقي صحيح للتواصل عند التوصيل.';
    END IF;

    IF char_length(v_gov) < 2 OR char_length(v_gov) > 64 THEN
        RAISE EXCEPTION 'يرجى اختيار المحافظة.';
    END IF;

    IF char_length(v_address) < 6 OR char_length(v_address) > 300 THEN
        RAISE EXCEPTION 'يرجى كتابة العنوان التفصيلي للتوصيل (6 أحرف على الأقل).';
    END IF;

    IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' THEN
        RAISE EXCEPTION 'قائمة المشتريات غير صالحة.';
    END IF;

    IF jsonb_array_length(p_items) < 1 OR jsonb_array_length(p_items) > 30 THEN
        RAISE EXCEPTION 'يجب أن يحتوي الطلب على منتج واحد على الأقل وبحد أقصى 30 منتجاً.';
    END IF;

    SELECT COUNT(*)
    INTO v_recent_count
    FROM public.store_orders
    WHERE created_at >= NOW() - INTERVAL '10 minutes'
      AND (
          customer_phone = v_phone
          OR (auth.uid() IS NOT NULL AND user_id = auth.uid())
      );

    IF v_recent_count >= 6 THEN
        RAISE EXCEPTION 'تم إرسال عدة طلبات خلال وقت قصير. يرجى الانتظار قليلاً قبل إرسال طلب جديد.';
    END IF;

    FOR v_item IN SELECT value FROM jsonb_array_elements(p_items)
    LOOP
        IF jsonb_typeof(v_item) <> 'object' THEN
            RAISE EXCEPTION 'عنصر غير صالح في السلة.';
        END IF;

        v_pid := trim(COALESCE(v_item ->> 'productId', v_item ->> 'product_id', ''));
        IF v_pid = '' THEN
            RAISE EXCEPTION 'معرّف المنتج مفقود في الطلب.';
        END IF;

        IF v_pid = ANY(v_seen_ids) THEN
            RAISE EXCEPTION 'تكرار نفس المنتج في الطلب غير مسموح؛ استخدم حقل الكمية.';
        END IF;
        v_seen_ids := array_append(v_seen_ids, v_pid);

        BEGIN
            v_qty := (v_item ->> 'quantity')::INT;
        EXCEPTION WHEN OTHERS THEN
            RAISE EXCEPTION 'كمية غير صالحة للمنتج %.', v_pid;
        END;

        IF v_qty IS NULL OR v_qty < 1 OR v_qty > 50 THEN
            RAISE EXCEPTION 'الكمية المسموحة لكل منتج بين 1 و 50.';
        END IF;

        SELECT *
        INTO v_prod
        FROM public.store_products
        WHERE id = v_pid AND in_stock = TRUE;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'المنتج (%) غير متوفر حالياً.', v_pid;
        END IF;

        v_is_unpriced := (v_prod.price_amount IS NULL);
        v_unit_price := v_prod.price_amount;
        v_line_total := ROUND(COALESCE(v_prod.price_amount, 0) * v_qty, 2);

        IF v_is_unpriced THEN
            v_has_unpriced_items := TRUE;
        END IF;

        v_total_items_count := v_total_items_count + v_qty;
        v_subtotal_amount := ROUND(v_subtotal_amount + v_line_total, 2);

        v_sanitized_items := v_sanitized_items || jsonb_build_array(
            jsonb_build_object(
                'productId', v_prod.id,
                'nameAr', v_prod.name_ar,
                'category', v_prod.category,
                'quantity', v_qty,
                'unitPrice', v_unit_price,
                'lineTotal', v_line_total,
                'isUnpriced', v_is_unpriced
            )
        );
    END LOOP;

    LOOP
        v_attempts := v_attempts + 1;
        v_order_code := 'NFS-ORD-' || TO_CHAR(NOW(), 'YYYY') || '-' || UPPER(SUBSTRING(encode(gen_random_bytes(4), 'hex') FROM 1 FOR 6));
        EXIT WHEN NOT EXISTS (SELECT 1 FROM public.store_orders WHERE order_code = v_order_code) OR v_attempts >= 8;
    END LOOP;

    INSERT INTO public.store_orders (
        order_code,
        user_id,
        customer_name,
        customer_phone,
        governorate,
        customer_address,
        delivery_notes,
        items,
        total_items_count,
        subtotal_amount,
        delivery_fee,
        total_amount,
        has_unpriced_items,
        status
    )
    VALUES (
        v_order_code,
        auth.uid(),
        v_name,
        v_phone,
        v_gov,
        v_address,
        v_notes,
        v_sanitized_items,
        v_total_items_count,
        v_subtotal_amount,
        0,
        v_subtotal_amount,
        v_has_unpriced_items,
        'pending'
    )
    RETURNING *
    INTO v_inserted;

    RETURN jsonb_build_object(
        'success', TRUE,
        'order_code', v_inserted.order_code,
        'order', to_jsonb(v_inserted)
    );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_create_store_order(TEXT, TEXT, TEXT, TEXT, TEXT, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_create_store_order(TEXT, TEXT, TEXT, TEXT, TEXT, JSONB) TO anon, authenticated;

-- -----------------------------------------------------------------------------
-- 5. SEED STARTER CATALOG (Zero Invented Prices / External Photos)
-- -----------------------------------------------------------------------------
INSERT INTO public.store_products (
    id,
    slug,
    name_ar,
    subtitle_ar,
    category,
    description_ar,
    usage_instructions_ar,
    nursery_name,
    price_amount,
    price_label,
    image_url,
    treatment_tags,
    is_featured,
    in_stock,
    sort_order
)
VALUES
(
    'prod-peat-moss-soil',
    'peat-moss-soil',
    'تربة البتموز الزراعية (Peat Moss)',
    'تربة خفيفة مهوّاة لتحسين تصريف الجذور والتجذير السليم',
    'soil_care',
    'خلطة بتموز زراعية نقية تحافظ على رطوبة متوازنة دون اختناق الجذور وتمنع تعفن القاعدة في الأصص والحدائق.',
    'تُخلط بنسبة 50% مع التربة المحلية أو البيرلايت عند إعادة التدوير أو زراعة الشتلات الجديدة، مع التأكد من وجود فتحات تصريف أسفل الأصيص.',
    NULL,
    NULL,
    NULL,
    NULL,
    ARRAY['بتموز', 'بيتموس', 'تربة', 'تجذير', 'تصريف', 'تهوية', 'جذور']::text[],
    TRUE,
    TRUE,
    1
),
(
    'prod-npk-balanced',
    'npk-balanced-fertilizer',
    'سماد NPK متوازن لتقوية النمو',
    'دعم متكامل للأوراق والسيقان ومعالجة شحوب واصفرار النمو',
    'fertilizers',
    'سماد متوازن العناصر الكبرى يعوّض نقص النيتروجين والفسفور والبوتاسيوم ويساعد النباتات المجهدة على استعادة حيويتها.',
    'يُذاب وفق الإرشادات المرفقة مع العبوة ويُستخدم في ساعات الصباح الباكر أو المساء على تربة رطبة كل 14 يوماً.',
    NULL,
    NULL,
    NULL,
    NULL,
    ARRAY['سماد', 'اصفرار', 'نقص عناصر', 'نمو', 'تغذية', 'شحوب', 'حديد']::text[],
    TRUE,
    TRUE,
    2
),
(
    'prod-organic-fungicide',
    'safe-organic-fungicide',
    'علاج ومبيد فطري آمن للنباتات',
    'حماية لطيفة ضد أعفان الجذور والبقع الورقية والبياض الفطري',
    'fertilizers',
    'تركيبة علاجية مخصصة لإيقاف انتشار الفطريات على الأوراق والتربة بطريقة مدروسة وآمنة للنباتات المنزلية والحدائق.',
    'تُزال الأوراق المتضررة أولاً ثم يُرش المحلول المخفف بعيداً عن الشمس المباشرة، مع تخفيف وتباعد فترات السقي.',
    NULL,
    NULL,
    NULL,
    NULL,
    ARRAY['فطري', 'تعفن', 'بقع', 'عفن', 'جذور', 'فطريات', 'آفة', 'حشرات', 'بق دقيقي']::text[],
    TRUE,
    TRUE,
    3
),
(
    'prod-indoor-plant-starter',
    'indoor-air-purifying-plants',
    'نباتات زينة داخلية منقية للهواء',
    'مختارات ظلية متأقلمة مع أجواء المنازل والمكاتب في العراق',
    'plants',
    'نباتات ظل داخلية منتقاة بعناية من المشاتل المحلية لتحسين جودة الهواء وإضفاء لمسة خضراء هادئة داخل المنزل.',
    'توضع قرب إضاءة غير مباشرة بعيداً عن تيارات التكييف المباشرة، وتُسقى فقط عند جفاف السنتيمترين العلويين من التربة.',
    NULL,
    NULL,
    NULL,
    NULL,
    ARRAY['نبات', 'داخلية', 'ظل منزلي', 'تنقية']::text[],
    TRUE,
    TRUE,
    4
),
(
    'prod-outdoor-shade-tree',
    'outdoor-evergreen-shade-trees',
    'شتلات أشجار ظل دائمة الخضرة',
    'شتلات متحملة لحرارة الصيف العراقي ومناسبة للحدائق والأرصفة',
    'plants',
    'أشجار وشجيرات ظل قوية الجذور متكيفة مع المناخ الجاف والحار للمساهمة في خفض الحرارة وتوسيع الرقعة الخضراء.',
    'تُغرس في تربة مخلوطة بالبتموز مع سقي منتظم في الأسابيع الأولى وتثبيت دعامة خشبية حتى اشتداد الساق.',
    NULL,
    NULL,
    NULL,
    NULL,
    ARRAY['شجرة', 'تشجير', 'ظل', 'سدر', 'خارجية', 'حديقة']::text[],
    FALSE,
    TRUE,
    5
),
(
    'prod-pruning-care-kit',
    'pruning-and-spray-care-kit',
    'طقم تقليم ورش وعناية بالنباتات',
    'أدوات أساسية لقص الأوراق التالفة ورش العلاجات والترطيب',
    'tools',
    'طقم عناية متكامل يضم مقص تقليم دقيق وبخاخ رش متوازن لتشذيب الأجزاء اليابسة ومنع انتقال العدوى بين النباتات.',
    'يُعقّم نصل المقص قبل وبعد الاستخدام خاصة عند قص الأوراق المصابة، ويُنظف البخاخ بالماء بعد كل رش علاجي.',
    NULL,
    NULL,
    NULL,
    NULL,
    ARRAY['تقليم', 'رش', 'عناية', 'مقص', 'أوراق جافة', 'تنظيف']::text[],
    FALSE,
    TRUE,
    6
)
ON CONFLICT (id) DO NOTHING;
