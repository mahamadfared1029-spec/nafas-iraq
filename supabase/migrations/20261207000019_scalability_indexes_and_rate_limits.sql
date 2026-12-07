-- =============================================================================
-- NAFAS | نَفَس — Scalability Pillars 2 & 3:
-- B-Tree / Composite Indexes & Durable Server-Side Rate Limiting
-- Migration: 20261207000019_scalability_indexes_and_rate_limits.sql (Idempotent)
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. RATE LIMIT TABLE & RLS (Private internal counter table)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.api_rate_limits (
    bucket TEXT NOT NULL,
    actor_key TEXT NOT NULL,
    window_start TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    hit_count INT NOT NULL DEFAULT 1,
    PRIMARY KEY (bucket, actor_key)
);

CREATE INDEX IF NOT EXISTS idx_api_rl_window
    ON public.api_rate_limits (window_start);

ALTER TABLE public.api_rate_limits ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.api_rate_limits FROM PUBLIC, anon, authenticated;

DROP POLICY IF EXISTS "api-rate-limits-no-direct" ON public.api_rate_limits;
CREATE POLICY "api-rate-limits-no-direct"
    ON public.api_rate_limits
    FOR ALL
    TO anon, authenticated
    USING (FALSE)
    WITH CHECK (FALSE);

-- -----------------------------------------------------------------------------
-- 2. SECURITY DEFINER RATE-LIMIT GUARD FUNCTION
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.check_and_record_rate_limit(
    p_bucket TEXT,
    p_key TEXT,
    p_max_hits INT,
    p_window_seconds INT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
    v_bucket TEXT;
    v_key TEXT;
    v_hits INT;
BEGIN
    v_bucket := COALESCE(NULLIF(trim(p_bucket), ''), 'default');
    v_key := COALESCE(NULLIF(trim(p_key), ''), 'anon');

    -- Periodic opportunistic cleanup of stale windows (> 2 hours)
    DELETE FROM public.api_rate_limits
    WHERE window_start < NOW() - INTERVAL '2 hours';

    INSERT INTO public.api_rate_limits (bucket, actor_key, window_start, hit_count)
    VALUES (v_bucket, v_key, NOW(), 1)
    ON CONFLICT (bucket, actor_key) DO UPDATE
    SET
        hit_count = CASE
            WHEN public.api_rate_limits.window_start < NOW() - make_interval(secs => GREATEST(1, p_window_seconds))
                THEN 1
            ELSE public.api_rate_limits.hit_count + 1
        END,
        window_start = CASE
            WHEN public.api_rate_limits.window_start < NOW() - make_interval(secs => GREATEST(1, p_window_seconds))
                THEN NOW()
            ELSE public.api_rate_limits.window_start
        END
    RETURNING hit_count INTO v_hits;

    RETURN v_hits <= GREATEST(1, p_max_hits);
END;
$$;

REVOKE ALL ON FUNCTION public.check_and_record_rate_limit(TEXT, TEXT, INT, INT) FROM PUBLIC, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 3. WIRE RATE LIMITING INTO HIGH-VALUE WRITE RPCs
-- -----------------------------------------------------------------------------

-- 3a. Store Order RPC (`rpc_create_store_order`)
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

    IF NOT public.check_and_record_rate_limit(
        'store_order',
        COALESCE(auth.uid()::text, v_phone, 'anon'),
        6,
        600
    ) THEN
        RAISE EXCEPTION 'تم إرسال عدة طلبات خلال وقت قصير. يرجى الانتظار قليلاً قبل إرسال طلب جديد.';
    END IF;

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

-- 3b. Workshop Certificate Claim RPC (`rpc_claim_workshop_certificate`)
CREATE OR REPLACE FUNCTION public.rpc_claim_workshop_certificate(
  p_workshop_id VARCHAR,
  p_access_code TEXT,
  p_participant_name TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_uid UUID;
  v_suspended BOOLEAN;
  v_clean_name TEXT;
  v_norm_code TEXT;
  v_existing public.workshop_certificates;
  v_failed_recent INT;
  v_workshop public.workshops;
  v_code_row public.workshop_access_codes;
  v_computed_hash TEXT;
  v_ver_code TEXT;
  v_seal_hash TEXT;
  v_inserted public.workshop_certificates;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'AUTH_REQUIRED',
      'message', 'يرجى تسجيل الدخول بحسابك أولاً لإصدار الشهادة.'
    );
  END IF;

  IF NOT public.check_and_record_rate_limit('workshop_claim', v_uid::text, 10, 900) THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'RATE_LIMITED',
      'message', 'تجاوزت الحد المسموح لمحاولات إصدار الشهادة. يرجى الانتظار 15 دقيقة ثم المحاولة مجدداً.'
    );
  END IF;

  SELECT is_suspended INTO v_suspended
  FROM public.profiles
  WHERE id = v_uid;

  IF COALESCE(v_suspended, FALSE) THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'ACCOUNT_SUSPENDED',
      'message', 'حسابك موقوف حالياً ولا يمكن إصدار شهادة جديدة.'
    );
  END IF;

  v_clean_name := regexp_replace(trim(COALESCE(p_participant_name, '')), '[\x00-\x1F\x7F<>`]', ' ', 'g');
  v_clean_name := regexp_replace(v_clean_name, '\s+', ' ', 'g');
  IF char_length(v_clean_name) < 3 OR char_length(v_clean_name) > 80 THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'INVALID_NAME',
      'message', 'يجب أن يتراوح الاسم الكامل بين 3 و80 حرفاً.'
    );
  END IF;

  SELECT * INTO v_existing
  FROM public.workshop_certificates
  WHERE workshop_id = p_workshop_id AND user_id = v_uid;

  IF FOUND THEN
    RETURN jsonb_build_object(
      'success', true,
      'already_issued', true,
      'certificate', row_to_json(v_existing)
    );
  END IF;

  SELECT COUNT(*) INTO v_failed_recent
  FROM public.workshop_claim_attempts
  WHERE user_id = v_uid
    AND is_success = FALSE
    AND attempted_at >= NOW() - INTERVAL '15 minutes';

  IF v_failed_recent >= 5 THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'RATE_LIMITED',
      'message', 'تجاوزت الحد المسموح للمحاولات الفاشلة. يرجى الانتظار 15 دقيقة ثم المحاولة مجدداً.'
    );
  END IF;

  SELECT * INTO v_workshop
  FROM public.workshops
  WHERE id = p_workshop_id;

  IF NOT FOUND OR NOT v_workshop.is_active THEN
    INSERT INTO public.workshop_claim_attempts (workshop_id, user_id, is_success)
    SELECT p_workshop_id, v_uid, FALSE
    WHERE EXISTS (SELECT 1 FROM public.workshops WHERE id = p_workshop_id);

    RETURN jsonb_build_object(
      'success', false,
      'error', 'WORKSHOP_UNAVAILABLE',
      'message', 'هذه الورشة غير متاحة حالياً لاستلام الشهادات.'
    );
  END IF;

  SELECT * INTO v_code_row
  FROM public.workshop_access_codes
  WHERE workshop_id = p_workshop_id;

  v_norm_code := UPPER(TRIM(COALESCE(p_access_code, '')));

  IF NOT FOUND OR v_code_row.is_locked OR NOW() > v_code_row.expires_at OR char_length(v_norm_code) < 4 THEN
    INSERT INTO public.workshop_claim_attempts (workshop_id, user_id, is_success)
    VALUES (p_workshop_id, v_uid, FALSE);

    RETURN jsonb_build_object(
      'success', false,
      'error', 'INVALID_CODE',
      'message', 'كود الحضور غير صحيح أو منتهي الصلاحية.'
    );
  END IF;

  v_computed_hash := encode(digest(v_code_row.salt || ':' || v_norm_code, 'sha256'), 'hex');
  IF v_computed_hash <> v_code_row.code_hash THEN
    INSERT INTO public.workshop_claim_attempts (workshop_id, user_id, is_success)
    VALUES (p_workshop_id, v_uid, FALSE);

    RETURN jsonb_build_object(
      'success', false,
      'error', 'INVALID_CODE',
      'message', 'كود الحضور غير صحيح أو منتهي الصلاحية.'
    );
  END IF;

  v_ver_code := 'NFS-WSH-' || TO_CHAR(NOW(), 'YYYY') || '-' || UPPER(SUBSTRING(encode(gen_random_bytes(5), 'hex') FROM 1 FOR 8));
  v_seal_hash := '0x' || SUBSTRING(encode(digest(v_ver_code || ':' || v_uid::text || ':' || p_workshop_id || ':' || NOW()::text, 'sha256'), 'hex') FROM 1 FOR 16);

  INSERT INTO public.workshop_certificates (
    verification_code,
    workshop_id,
    user_id,
    participant_name,
    workshop_title,
    delivery_mode,
    duration_label,
    instructors,
    issue_date,
    digital_seal_hash,
    template_mode,
    template_image_url,
    template_layout
  )
  VALUES (
    v_ver_code,
    p_workshop_id,
    v_uid,
    v_clean_name,
    v_workshop.title_ar,
    v_workshop.delivery_mode,
    v_workshop.duration_label,
    v_workshop.instructors,
    CURRENT_DATE,
    v_seal_hash,
    v_workshop.template_mode,
    v_workshop.template_image_url,
    COALESCE(v_workshop.template_layout, '{}'::jsonb)
  )
  RETURNING * INTO v_inserted;

  INSERT INTO public.workshop_claim_attempts (workshop_id, user_id, is_success)
  VALUES (p_workshop_id, v_uid, TRUE);

  RETURN jsonb_build_object(
    'success', true,
    'already_issued', false,
    'certificate', row_to_json(v_inserted)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_claim_workshop_certificate(VARCHAR, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_claim_workshop_certificate(VARCHAR, TEXT, TEXT) TO authenticated;

-- -----------------------------------------------------------------------------
-- 4. B-TREE & COMPOSITE INDEXES (Scalability Pillar 3)
-- -----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_store_prod_cat
    ON public.store_products (category, in_stock, sort_order);

CREATE INDEX IF NOT EXISTS idx_store_ord_st_dt
    ON public.store_orders (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_store_ord_uid_dt
    ON public.store_orders (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_wsh_cert_verify
    ON public.workshop_certificates (verification_code);

CREATE INDEX IF NOT EXISTS idx_wsh_cert_uid_dt
    ON public.workshop_certificates (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_wsh_active_dt
    ON public.workshops (is_active, workshop_date DESC);

CREATE INDEX IF NOT EXISTS idx_trees_gov_dt
    ON public.community_trees (governorate_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_rep_gov_st_dt
    ON public.reports (governorate_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_cmp_gov_st_dt
    ON public.campaigns (governorate_id, status, campaign_date ASC);
