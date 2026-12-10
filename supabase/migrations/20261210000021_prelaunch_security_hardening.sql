-- =============================================================================
-- NAFAS | نَفَس — MIGRATION 021: Pre-Launch 14-Vector Security Hardening,
-- Zero-Error Security Advisor Remediation, Rate-Limit Telemetry & Check Guards
-- Target: PostgreSQL 15+ / Supabase (Idempotent, CLI & SQL Editor Safe)
-- =============================================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. FIX `security_definer_view` ON `public.public_reports` (Zero Critical Errors)
--    Move privileged projection into non-exposed `internal` schema function and
--    recreate `public.public_reports` with `security_invoker = true`.
-- -----------------------------------------------------------------------------
CREATE SCHEMA IF NOT EXISTS internal;
REVOKE ALL ON SCHEMA internal FROM PUBLIC;
GRANT USAGE ON SCHEMA internal TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION internal.get_public_reports_projection()
RETURNS TABLE (
    id UUID,
    tracking_number VARCHAR(32),
    title VARCHAR(200),
    description TEXT,
    category pollution_category_type,
    severity severity_level_type,
    status report_status_type,
    governorate_id VARCHAR(32),
    neighborhood VARCHAR(120),
    approximate_lat NUMERIC,
    approximate_lng NUMERIC,
    location_source VARCHAR(32),
    is_hazardous BOOLEAN,
    created_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    SELECT
        r.id,
        r.tracking_number,
        r.title,
        r.description,
        r.category,
        r.severity,
        r.status,
        r.governorate_id,
        r.neighborhood,
        ROUND(r.lat::numeric, 2) AS approximate_lat,
        ROUND(r.lng::numeric, 2) AS approximate_lng,
        r.location_source,
        r.is_hazardous,
        r.created_at,
        r.updated_at
    FROM public.reports r
    WHERE r.status IN ('verified', 'in_progress', 'resolved')
      AND r.is_archived = FALSE;
$$;

REVOKE ALL ON FUNCTION internal.get_public_reports_projection() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION internal.get_public_reports_projection() TO anon, authenticated, service_role;

CREATE OR REPLACE VIEW public.public_reports
WITH (security_invoker = true)
AS
SELECT
    id,
    tracking_number::VARCHAR(32) AS tracking_number,
    title::VARCHAR(200) AS title,
    description,
    category,
    severity,
    status,
    governorate_id::VARCHAR(32) AS governorate_id,
    neighborhood::VARCHAR(120) AS neighborhood,
    approximate_lat,
    approximate_lng,
    location_source::VARCHAR(32) AS location_source,
    is_hazardous,
    created_at,
    updated_at
FROM internal.get_public_reports_projection();

GRANT SELECT ON public.public_reports TO anon, authenticated;

COMMENT ON VIEW public.public_reports IS
  'Security-invoker privacy-preserving public view backed by internal.get_public_reports_projection().';

-- -----------------------------------------------------------------------------
-- 2. SPLIT ANON vs AUTHENTICATED READ POLICIES ON `workshops` & `campaigns`
--    so `anon` never needs EXECUTE privilege on role-check helper functions.
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "workshops_public_or_staff_select" ON public.workshops;
DROP POLICY IF EXISTS "workshops_anon_select" ON public.workshops;
DROP POLICY IF EXISTS "workshops_auth_select" ON public.workshops;

CREATE POLICY "workshops_anon_select"
    ON public.workshops
    FOR SELECT
    TO anon
    USING (is_active = TRUE);

CREATE POLICY "workshops_auth_select"
    ON public.workshops
    FOR SELECT
    TO authenticated
    USING (is_active = TRUE OR public.is_moderator_or_higher_aal2());

DROP POLICY IF EXISTS "Public can view published campaigns" ON public.campaigns;
DROP POLICY IF EXISTS "campaigns_anon_select" ON public.campaigns;
DROP POLICY IF EXISTS "campaigns_auth_select" ON public.campaigns;

CREATE POLICY "campaigns_anon_select"
    ON public.campaigns
    FOR SELECT
    TO anon
    USING (status <> 'draft');

CREATE POLICY "campaigns_auth_select"
    ON public.campaigns
    FOR SELECT
    TO authenticated
    USING (
        status <> 'draft'
        OR organizer_id = (SELECT auth.uid())
        OR public.is_moderator_or_higher()
    );

-- Clean duplicate policies on community_trees
DROP POLICY IF EXISTS "community_trees_public_read" ON public.community_trees;
DROP POLICY IF EXISTS "community_trees_authenticated_insert" ON public.community_trees;
DROP POLICY IF EXISTS "community_trees_authenticated_update" ON public.community_trees;

-- Ensure private workshop tables deny anon SELECT at SQL privilege level too (return 401 instead of empty 200)
REVOKE ALL ON public.workshop_access_codes FROM PUBLIC, anon;
GRANT SELECT ON public.workshop_access_codes TO authenticated;
REVOKE ALL ON public.workshop_claim_attempts FROM PUBLIC, anon;
GRANT SELECT ON public.workshop_claim_attempts TO authenticated;

-- -----------------------------------------------------------------------------
-- 3. REVOKE OVER-EXPOSED EXECUTE PRIVILEGES ON TRIGGER, PIN & HELPER FUNCTIONS
-- -----------------------------------------------------------------------------
DO $$
DECLARE
    v_trigger_fn TEXT;
    v_trigger_fns TEXT[] := ARRAY[
        'public.handle_new_user()',
        'public.trg_fn_community_trees_set_admin()',
        'public.trg_fn_enqueue_report_notification()',
        'public.trg_fn_generate_tracking_number()',
        'public.trg_fn_log_report_status_transition()',
        'public.trg_fn_protect_profile_privileged_fields()',
        'public.trg_fn_store_orders_updated_at()',
        'public.trg_fn_store_products_updated_at()',
        'public.trg_fn_store_ord_ts()',
        'public.trg_fn_store_prod_ts()'
    ];
    v_helper_fn TEXT;
    v_helper_fns TEXT[] := ARRAY[
        'public.current_user_role()',
        'public.has_aal2_assurance()',
        'public.is_admin_or_super()',
        'public.is_admin_or_super_aal2()',
        'public.is_moderator_or_higher()',
        'public.is_moderator_or_higher_aal2()',
        'public.is_super_admin_aal2()'
    ];
BEGIN
    FOREACH v_trigger_fn IN ARRAY v_trigger_fns LOOP
        IF to_regprocedure(v_trigger_fn) IS NOT NULL THEN
            EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated;', v_trigger_fn);
        END IF;
    END LOOP;

    FOREACH v_helper_fn IN ARRAY v_helper_fns LOOP
        IF to_regprocedure(v_helper_fn) IS NOT NULL THEN
            EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon;', v_helper_fn);
            EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated;', v_helper_fn);
        END IF;
    END LOOP;

    IF to_regprocedure('public.set_founder_pin(text)') IS NOT NULL THEN
        REVOKE ALL ON FUNCTION public.set_founder_pin(TEXT) FROM PUBLIC, anon;
        GRANT EXECUTE ON FUNCTION public.set_founder_pin(TEXT) TO authenticated;
    END IF;

    IF to_regprocedure('public.verify_founder_pin(text)') IS NOT NULL THEN
        REVOKE ALL ON FUNCTION public.verify_founder_pin(TEXT) FROM PUBLIC, anon;
        GRANT EXECUTE ON FUNCTION public.verify_founder_pin(TEXT) TO authenticated;
    END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 4. DROP DUPLICATE INDEXES FLAGGED BY SUPABASE ADVISOR
-- -----------------------------------------------------------------------------
DROP INDEX IF EXISTS public.idx_store_orders_status_created;
DROP INDEX IF EXISTS public.idx_store_orders_user_created;
DROP INDEX IF EXISTS public.idx_store_products_category_stock_sort;

-- -----------------------------------------------------------------------------
-- 5. STRICT NUMERIC CHECK CONSTRAINTS (Vector 5: Negative Quantities & Amounts)
-- -----------------------------------------------------------------------------
DO $$
BEGIN
    -- store_orders
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_store_orders_items_pos') THEN
        ALTER TABLE public.store_orders ADD CONSTRAINT chk_store_orders_items_pos CHECK (total_items_count >= 1);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_store_orders_subtotal_nonneg') THEN
        ALTER TABLE public.store_orders ADD CONSTRAINT chk_store_orders_subtotal_nonneg CHECK (subtotal_amount >= 0);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_store_orders_delivery_nonneg') THEN
        ALTER TABLE public.store_orders ADD CONSTRAINT chk_store_orders_delivery_nonneg CHECK (delivery_fee >= 0);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_store_orders_total_nonneg') THEN
        ALTER TABLE public.store_orders ADD CONSTRAINT chk_store_orders_total_nonneg CHECK (total_amount >= 0);
    END IF;

    -- profiles
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_profiles_points_nonneg') THEN
        ALTER TABLE public.profiles ADD CONSTRAINT chk_profiles_points_nonneg CHECK (points >= 0);
    END IF;

    -- campaigns
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_campaigns_capacity_pos') THEN
        ALTER TABLE public.campaigns ADD CONSTRAINT chk_campaigns_capacity_pos CHECK (volunteer_capacity >= 1);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_campaigns_duration_pos') THEN
        ALTER TABLE public.campaigns ADD CONSTRAINT chk_campaigns_duration_pos CHECK (duration_hours > 0);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_campaigns_trees_nonneg') THEN
        ALTER TABLE public.campaigns ADD CONSTRAINT chk_campaigns_trees_nonneg CHECK (COALESCE(target_trees, 0) >= 0);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_campaigns_reg_nonneg') THEN
        ALTER TABLE public.campaigns ADD CONSTRAINT chk_campaigns_reg_nonneg CHECK (COALESCE(registered_count, 0) >= 0);
    END IF;
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'campaigns' AND column_name = 'waste_collected_kg'
    ) THEN
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_campaigns_waste_nonneg') THEN
            ALTER TABLE public.campaigns ADD CONSTRAINT chk_campaigns_waste_nonneg CHECK (COALESCE(waste_collected_kg, 0) >= 0);
        END IF;
    END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 6. ATOMIC SINGLE-USE COUPON SCHEMA & STACKING PROTECTION (Vector 7)
-- -----------------------------------------------------------------------------
ALTER TABLE public.store_orders
    ADD COLUMN IF NOT EXISTS discount_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS coupon_code VARCHAR(40);

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_store_orders_discount_nonneg') THEN
        ALTER TABLE public.store_orders ADD CONSTRAINT chk_store_orders_discount_nonneg CHECK (discount_amount >= 0);
    END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.store_coupons (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(40) UNIQUE NOT NULL,
    discount_type VARCHAR(16) NOT NULL CHECK (discount_type IN ('fixed_iqd', 'percent')),
    discount_value NUMERIC(12,2) NOT NULL CHECK (discount_value > 0),
    max_redemptions INT NOT NULL DEFAULT 1 CHECK (max_redemptions >= 1),
    redemption_count INT NOT NULL DEFAULT 0 CHECK (redemption_count >= 0 AND redemption_count <= max_redemptions),
    allow_stacking BOOLEAN NOT NULL DEFAULT FALSE CHECK (allow_stacking = FALSE),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    expires_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_coupon_percent_cap CHECK (discount_type <> 'percent' OR discount_value <= 100)
);

ALTER TABLE public.store_coupons ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.store_coupons FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.store_coupons TO authenticated;

DROP POLICY IF EXISTS "store_coupons_staff_all" ON public.store_coupons;
CREATE POLICY "store_coupons_staff_all"
    ON public.store_coupons
    FOR ALL
    TO authenticated
    USING (public.is_moderator_or_higher_aal2())
    WITH CHECK (public.is_moderator_or_higher_aal2());

CREATE TABLE IF NOT EXISTS public.store_coupon_redemptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    coupon_id UUID NOT NULL REFERENCES public.store_coupons(id) ON DELETE CASCADE,
    order_id UUID NOT NULL REFERENCES public.store_orders(id) ON DELETE CASCADE,
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    customer_phone VARCHAR(40) NOT NULL,
    redeemed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_coupon_redemption_order UNIQUE (order_id),
    CONSTRAINT uq_coupon_redemption_user UNIQUE (coupon_id, user_id),
    CONSTRAINT uq_coupon_redemption_phone UNIQUE (coupon_id, customer_phone)
);

ALTER TABLE public.store_coupon_redemptions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.store_coupon_redemptions FROM PUBLIC, anon;
GRANT SELECT ON public.store_coupon_redemptions TO authenticated;

DROP POLICY IF EXISTS "store_coupon_redemptions_owner_or_staff" ON public.store_coupon_redemptions;
CREATE POLICY "store_coupon_redemptions_owner_or_staff"
    ON public.store_coupon_redemptions
    FOR SELECT
    TO authenticated
    USING (
        public.is_moderator_or_higher_aal2()
        OR (user_id IS NOT NULL AND user_id = (SELECT auth.uid()))
    );

-- -----------------------------------------------------------------------------
-- 7. SERVER-SIDE XSS SANITIZATION & SECURITY TELEMETRY TABLES (Vectors 9 & 11)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.sanitize_plain_text(p_input TEXT, p_max_len INT DEFAULT 1000)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public, pg_temp
AS $$
DECLARE
    v_clean TEXT;
BEGIN
    IF p_input IS NULL THEN
        RETURN NULL;
    END IF;
    -- Strip script/style blocks first, then any remaining HTML tags, dangerous URI schemes, and control/bidi chars
    v_clean := regexp_replace(p_input, '<\s*(script|style|iframe|object|embed)[^>]*>.*?<\s*/\s*\1\s*>', '', 'gi');
    v_clean := regexp_replace(v_clean, '<[^>]*>', '', 'g');
    v_clean := regexp_replace(v_clean, '(javascript|vbscript|data\s*:\s*text/html)\s*:', '', 'gi');
    v_clean := regexp_replace(v_clean, '[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]', '', 'g');
    v_clean := trim(v_clean);
    IF p_max_len > 0 AND char_length(v_clean) > p_max_len THEN
        v_clean := left(v_clean, p_max_len);
    END IF;
    RETURN v_clean;
END;
$$;

REVOKE ALL ON FUNCTION public.sanitize_plain_text(TEXT, INT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sanitize_plain_text(TEXT, INT) TO anon, authenticated, service_role;

CREATE TABLE IF NOT EXISTS public.security_telemetry_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_type VARCHAR(64) NOT NULL,
    source VARCHAR(64) NOT NULL,
    status_code INT,
    latency_ms INT,
    actor_key VARCHAR(128),
    details JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sec_telemetry_created
    ON public.security_telemetry_events (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_sec_telemetry_type_created
    ON public.security_telemetry_events (event_type, created_at DESC);

ALTER TABLE public.security_telemetry_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.security_telemetry_events FROM PUBLIC, anon, authenticated;

DROP POLICY IF EXISTS "sec_telemetry_super_admin_select" ON public.security_telemetry_events;
CREATE POLICY "sec_telemetry_super_admin_select"
    ON public.security_telemetry_events
    FOR SELECT
    TO authenticated
    USING (public.is_super_admin_aal2());

-- -----------------------------------------------------------------------------
-- 8. DURABLE EDGE RATE-LIMITER RPC & CERTIFICATE VERIFY THROTTLING (Vector 9)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rpc_check_edge_rate_limit(
    p_bucket TEXT,
    p_key TEXT,
    p_max_hits INT,
    p_window_seconds INT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
    v_bucket TEXT;
    v_key TEXT;
    v_max INT;
    v_win INT;
    v_hits INT;
    v_win_start TIMESTAMPTZ;
    v_retry_after INT := 0;
    v_allowed BOOLEAN;
BEGIN
    v_bucket := COALESCE(NULLIF(trim(p_bucket), ''), 'default');
    v_key := COALESCE(NULLIF(trim(p_key), ''), 'anon');
    v_max := GREATEST(1, COALESCE(p_max_hits, 10));
    v_win := GREATEST(1, COALESCE(p_window_seconds, 60));

    DELETE FROM public.api_rate_limits
    WHERE window_start < NOW() - INTERVAL '2 hours';

    INSERT INTO public.api_rate_limits (bucket, actor_key, window_start, hit_count)
    VALUES (v_bucket, v_key, NOW(), 1)
    ON CONFLICT (bucket, actor_key) DO UPDATE
    SET
        hit_count = CASE
            WHEN public.api_rate_limits.window_start < NOW() - make_interval(secs => v_win)
                THEN 1
            ELSE public.api_rate_limits.hit_count + 1
        END,
        window_start = CASE
            WHEN public.api_rate_limits.window_start < NOW() - make_interval(secs => v_win)
                THEN NOW()
            ELSE public.api_rate_limits.window_start
        END
    RETURNING hit_count, window_start INTO v_hits, v_win_start;

    v_allowed := (v_hits <= v_max);
    IF NOT v_allowed THEN
        v_retry_after := GREATEST(1, CEIL(EXTRACT(EPOCH FROM ((v_win_start + make_interval(secs => v_win)) - NOW())))::INT);
        INSERT INTO public.security_telemetry_events (event_type, source, status_code, actor_key, details)
        VALUES (
            'RATE_LIMIT_TRIGGERED',
            v_bucket,
            429,
            left(v_key, 128),
            jsonb_build_object('hits', v_hits, 'limit', v_max, 'window_seconds', v_win)
        );
    END IF;

    RETURN jsonb_build_object(
        'allowed', v_allowed,
        'hits', v_hits,
        'limit', v_max,
        'remaining', GREATEST(0, v_max - v_hits),
        'retry_after_seconds', v_retry_after
    );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_check_edge_rate_limit(TEXT, TEXT, INT, INT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_check_edge_rate_limit(TEXT, TEXT, INT, INT) TO service_role;

-- Upgrade `rpc_verify_workshop_certificate` with server-side rate limiting
CREATE OR REPLACE FUNCTION public.rpc_verify_workshop_certificate(
  p_verification_code TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_code TEXT;
  v_actor TEXT;
  v_headers JSONB;
  v_cert public.workshop_certificates;
BEGIN
  BEGIN
    v_headers := COALESCE(NULLIF(current_setting('request.headers', true), ''), '{}')::jsonb;
  EXCEPTION WHEN OTHERS THEN
    v_headers := '{}'::jsonb;
  END;

  v_actor := COALESCE(
    auth.uid()::text,
    NULLIF(trim(split_part(COALESCE(v_headers ->> 'x-forwarded-for', v_headers ->> 'cf-connecting-ip', ''), ',', 1)), ''),
    'anon'
  );

  IF NOT public.check_and_record_rate_limit('cert_verify', v_actor, 25, 300) THEN
    INSERT INTO public.security_telemetry_events (event_type, source, status_code, actor_key, details)
    VALUES ('RATE_LIMIT_TRIGGERED', 'rpc_verify_workshop_certificate', 429, left(v_actor, 128), '{"limit":25,"window_seconds":300}'::jsonb);

    RETURN jsonb_build_object(
      'found', false,
      'valid', false,
      'error', 'RATE_LIMITED',
      'message', 'تم تجاوز الحد المسموح للتحقق من الشهادات. يرجى الانتظار 5 دقائق ثم المحاولة مجدداً.'
    );
  END IF;

  v_code := UPPER(TRIM(COALESCE(p_verification_code, '')));
  IF char_length(v_code) < 8 THEN
    RETURN jsonb_build_object('found', false, 'valid', false);
  END IF;

  SELECT * INTO v_cert
  FROM public.workshop_certificates
  WHERE verification_code = v_code
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('found', false, 'valid', false);
  END IF;

  RETURN jsonb_build_object(
    'found', true,
    'valid', NOT v_cert.is_revoked,
    'revoked', v_cert.is_revoked,
    'revoked_reason', v_cert.revoked_reason,
    'revoked_at', v_cert.revoked_at,
    'participant_name', v_cert.participant_name,
    'workshop_title', v_cert.workshop_title,
    'delivery_mode', v_cert.delivery_mode,
    'duration_label', v_cert.duration_label,
    'instructors', v_cert.instructors,
    'issue_date', v_cert.issue_date,
    'verification_code', v_cert.verification_code,
    'digital_seal_hash', v_cert.digital_seal_hash,
    'template_mode', v_cert.template_mode,
    'template_image_url', v_cert.template_image_url,
    'template_layout', v_cert.template_layout
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_verify_workshop_certificate(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_verify_workshop_certificate(TEXT) TO anon, authenticated;

-- -----------------------------------------------------------------------------
-- 9. TAMPER-PROOF ORDER RPC & INTEGRITY/PRIVILEGE TRIGGERS (Vectors 4, 6, 8, 11)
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
    v_name := public.sanitize_plain_text(regexp_replace(COALESCE(p_customer_name, ''), '\s+', ' ', 'g'), 100);
    v_phone := public.sanitize_plain_text(regexp_replace(COALESCE(p_customer_phone, ''), '\s+', ' ', 'g'), 25);
    v_gov := public.sanitize_plain_text(regexp_replace(COALESCE(p_governorate, ''), '\s+', ' ', 'g'), 64);
    v_address := public.sanitize_plain_text(regexp_replace(COALESCE(p_customer_address, ''), '\s+', ' ', 'g'), 300);
    v_notes := NULLIF(public.sanitize_plain_text(COALESCE(p_delivery_notes, ''), 500), '');

    IF NOT public.check_and_record_rate_limit(
        'store_order',
        COALESCE(auth.uid()::text, v_phone, 'anon'),
        6,
        600
    ) THEN
        RAISE EXCEPTION 'تم إرسال عدة طلبات خلال وقت قصير. يرجى الانتظار قليلاً قبل إرسال طلب جديد.';
    END IF;

    IF char_length(COALESCE(v_name, '')) < 3 OR char_length(v_name) > 100 THEN
        RAISE EXCEPTION 'يرجى إدخال اسم الزبون الكامل (من 3 إلى 100 حرف).';
    END IF;

    IF char_length(COALESCE(v_phone, '')) < 7 OR char_length(v_phone) > 25 OR v_phone !~ '^[0-9+\-\s()٠-٩]+$' THEN
        RAISE EXCEPTION 'يرجى إدخال رقم هاتف عراقي صحيح للتواصل عند التوصيل.';
    END IF;

    IF char_length(COALESCE(v_gov, '')) < 2 OR char_length(v_gov) > 64 THEN
        RAISE EXCEPTION 'يرجى اختيار المحافظة.';
    END IF;

    IF char_length(COALESCE(v_address, '')) < 6 OR char_length(v_address) > 300 THEN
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

        -- Reject client-side price/total/discount tampering attempts
        IF v_item ?| ARRAY['unitPrice', 'unit_price', 'price', 'priceAmount', 'price_amount', 'lineTotal', 'line_total', 'discount', 'discountAmount', 'discount_amount', 'totalAmount', 'total_amount', 'status'] THEN
            RAISE EXCEPTION 'تم رفض الطلب: لا يُسمح بإرسال الأسعار أو الخصومات أو الحالة من المتصفح.';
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
        v_line_total := GREATEST(0, ROUND(COALESCE(v_prod.price_amount, 0) * v_qty, 2));

        IF v_is_unpriced THEN
            v_has_unpriced_items := TRUE;
        END IF;

        v_total_items_count := v_total_items_count + v_qty;
        v_subtotal_amount := GREATEST(0, ROUND(v_subtotal_amount + v_line_total, 2));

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

    PERFORM set_config('nafas.internal_order_rpc', 'true', true);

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
        discount_amount,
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

-- Upgrade profile privilege protection to cover BOTH INSERT & UPDATE strictly
CREATE OR REPLACE FUNCTION public.trg_fn_protect_profile_privileged_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_is_privileged BOOLEAN;
BEGIN
    NEW.full_name := COALESCE(NULLIF(public.sanitize_plain_text(NEW.full_name, 120), ''), 'مواطن نَفَس');

    v_is_privileged := (
        current_user IN ('postgres', 'supabase_admin', 'service_role')
        OR COALESCE(auth.jwt() ->> 'role', '') = 'service_role'
        OR public.is_super_admin_aal2()
    );

    IF TG_OP = 'INSERT' THEN
        -- Allow auth.users trigger (auth.uid() IS NULL in signup trigger context) only if citizen/default or privileged
        IF NOT v_is_privileged AND auth.uid() IS NOT NULL THEN
            IF NEW.role IS DISTINCT FROM 'citizen'::user_role_type
               OR COALESCE(NEW.is_verified_volunteer, FALSE) = TRUE
               OR COALESCE(NEW.is_suspended, FALSE) = TRUE
               OR COALESCE(NEW.points, 0) <> 0 THEN
                RAISE EXCEPTION 'Forbidden: self-assignment of privileged profile attributes is prohibited.'
                    USING ERRCODE = '42501';
            END IF;
        END IF;
        RETURN NEW;
    END IF;

    -- UPDATE
    IF NOT v_is_privileged THEN
        IF NEW.role IS DISTINCT FROM OLD.role
           OR NEW.is_verified_volunteer IS DISTINCT FROM OLD.is_verified_volunteer
           OR NEW.is_suspended IS DISTINCT FROM OLD.is_suspended
           OR NEW.points IS DISTINCT FROM OLD.points THEN
            RAISE EXCEPTION 'Forbidden: only verified AAL2 super_admin or service_role may modify protected profile fields.'
                USING ERRCODE = '42501';
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.trg_fn_protect_profile_privileged_fields() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_protect_profile_privileged_fields ON public.profiles;
CREATE TRIGGER trg_protect_profile_privileged_fields
    BEFORE INSERT OR UPDATE ON public.profiles
    FOR EACH ROW
    EXECUTE FUNCTION public.trg_fn_protect_profile_privileged_fields();

-- Store Orders integrity & status transition guard
CREATE OR REPLACE FUNCTION public.trg_fn_store_orders_integrity_guard()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_is_privileged BOOLEAN;
BEGIN
    v_is_privileged := (
        current_user IN ('postgres', 'supabase_admin', 'service_role')
        OR COALESCE(auth.jwt() ->> 'role', '') = 'service_role'
        OR current_setting('nafas.internal_order_rpc', true) = 'true'
        OR public.is_moderator_or_higher_aal2()
    );

    IF NOT v_is_privileged THEN
        IF TG_OP = 'INSERT' AND NEW.status IS DISTINCT FROM 'pending' THEN
            RAISE EXCEPTION 'Forbidden: clients cannot forge order status.'
                USING ERRCODE = '42501';
        END IF;
        IF TG_OP = 'UPDATE' AND (
            NEW.status IS DISTINCT FROM OLD.status
            OR NEW.subtotal_amount IS DISTINCT FROM OLD.subtotal_amount
            OR NEW.delivery_fee IS DISTINCT FROM OLD.delivery_fee
            OR NEW.discount_amount IS DISTINCT FROM OLD.discount_amount
            OR NEW.total_amount IS DISTINCT FROM OLD.total_amount
        ) THEN
            RAISE EXCEPTION 'Forbidden: only AAL2 staff or service_role may update order status or pricing.'
                USING ERRCODE = '42501';
        END IF;
    END IF;

    NEW.customer_name := COALESCE(NULLIF(public.sanitize_plain_text(NEW.customer_name, 120), ''), 'زبون نَفَس');
    NEW.customer_address := COALESCE(NULLIF(public.sanitize_plain_text(NEW.customer_address, 300), ''), 'العنوان غير محدد');
    NEW.delivery_notes := NULLIF(public.sanitize_plain_text(NEW.delivery_notes, 500), '');
    NEW.total_amount := GREATEST(
        0,
        ROUND(COALESCE(NEW.subtotal_amount, 0) + COALESCE(NEW.delivery_fee, 0) - COALESCE(NEW.discount_amount, 0), 2)
    );
    NEW.updated_at := NOW();
    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.trg_fn_store_orders_integrity_guard() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_store_orders_integrity_guard ON public.store_orders;
CREATE TRIGGER trg_store_orders_integrity_guard
    BEFORE INSERT OR UPDATE ON public.store_orders
    FOR EACH ROW
    EXECUTE FUNCTION public.trg_fn_store_orders_integrity_guard();

-- Reports XSS sanitization, rate limiting & forged-status protection
CREATE OR REPLACE FUNCTION public.trg_fn_reports_integrity_guard()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
    v_is_staff BOOLEAN;
    v_actor TEXT;
BEGIN
    v_is_staff := (
        current_user IN ('postgres', 'supabase_admin', 'service_role')
        OR COALESCE(auth.jwt() ->> 'role', '') = 'service_role'
        OR public.is_moderator_or_higher_aal2()
    );

    NEW.title := public.sanitize_plain_text(NEW.title, 200);
    NEW.description := public.sanitize_plain_text(NEW.description, 2000);
    NEW.neighborhood := COALESCE(NULLIF(public.sanitize_plain_text(NEW.neighborhood, 120), ''), 'ميداني');
    NEW.reporter_display_name := COALESCE(NULLIF(public.sanitize_plain_text(NEW.reporter_display_name, 120), ''), 'مواطن عراقي');

    IF char_length(COALESCE(NEW.title, '')) < 5 OR char_length(COALESCE(NEW.description, '')) < 15 THEN
        RAISE EXCEPTION 'عنوان أو وصف البلاغ غير صالح بعد التنقية الأمنية.';
    END IF;

    IF TG_OP = 'INSERT' THEN
        IF NOT v_is_staff THEN
            IF NEW.status IS DISTINCT FROM 'submitted'::report_status_type OR COALESCE(NEW.is_archived, FALSE) = TRUE THEN
                RAISE EXCEPTION 'Forbidden: clients cannot set initial report verification status.'
                    USING ERRCODE = '42501';
            END IF;

            v_actor := COALESCE(auth.uid()::text, 'anon');
            IF NOT public.check_and_record_rate_limit('reports_insert', v_actor, 5, 600) THEN
                RAISE EXCEPTION 'تم إرسال عدة بلاغات خلال وقت قصير. يرجى الانتظار قليلاً قبل إرسال بلاغ جديد.';
            END IF;
        END IF;
    ELSIF TG_OP = 'UPDATE' THEN
        IF NOT v_is_staff AND (
            NEW.status IS DISTINCT FROM OLD.status
            OR NEW.is_archived IS DISTINCT FROM OLD.is_archived
            OR NEW.assigned_moderator_id IS DISTINCT FROM OLD.assigned_moderator_id
        ) THEN
            RAISE EXCEPTION 'Forbidden: report status transitions require AAL2 moderator authorization.'
                USING ERRCODE = '42501';
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.trg_fn_reports_integrity_guard() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_reports_integrity_guard ON public.reports;
CREATE TRIGGER trg_reports_integrity_guard
    BEFORE INSERT OR UPDATE ON public.reports
    FOR EACH ROW
    EXECUTE FUNCTION public.trg_fn_reports_integrity_guard();

-- Community Trees XSS sanitization & rate-limit guard
CREATE OR REPLACE FUNCTION public.trg_fn_community_trees_set_admin()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
    v_is_privileged BOOLEAN;
    v_actor TEXT;
BEGIN
    v_is_privileged := (
        current_user IN ('postgres', 'supabase_admin', 'service_role')
        OR COALESCE(auth.jwt() ->> 'role', '') = 'service_role'
        OR public.is_moderator_or_higher_aal2()
    );

    NEW.author_name := public.sanitize_plain_text(NEW.author_name, 40);
    NEW.message := public.sanitize_plain_text(NEW.message, 120);

    IF NOT v_is_privileged THEN
        v_actor := COALESCE(auth.uid()::text, NEW.user_id::text, 'anon');
        IF NOT public.check_and_record_rate_limit('community_trees_mutate', v_actor, 10, 600) THEN
            RAISE EXCEPTION 'تم تحديث شجرتك عدة مرات خلال وقت قصير. يرجى الانتظار قليلاً.';
        END IF;
    END IF;

    NEW.is_admin := COALESCE(public.is_admin_or_super(), FALSE);
    NEW.updated_at := NOW();
    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.trg_fn_community_trees_set_admin() FROM PUBLIC, anon, authenticated;

-- Tighten report_media INSERT policy to prevent IDOR media attachment
DROP POLICY IF EXISTS "Insert report media on submission" ON public.report_media;
CREATE POLICY "Insert report media on submission"
    ON public.report_media
    FOR INSERT
    TO authenticated
    WITH CHECK (
        public.is_moderator_or_higher_aal2()
        OR (
            uploaded_by = (SELECT auth.uid())
            AND EXISTS (
                SELECT 1 FROM public.reports r
                WHERE r.id = report_media.report_id
                  AND r.reported_by = (SELECT auth.uid())
            )
        )
    );

-- -----------------------------------------------------------------------------
-- 10. HARDEN ALL 4 STORAGE BUCKETS AGAINST DOUBLE EXTENSIONS & FAKE MIME (Vector 12)
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Authenticated users can upload report evidence" ON storage.objects;
CREATE POLICY "Authenticated users can upload report evidence"
    ON storage.objects
    FOR INSERT
    TO authenticated
    WITH CHECK (
        bucket_id = 'report-evidence-private'
        AND lower(storage.extension(name)) IN ('jpg', 'jpeg', 'png', 'webp')
        AND name !~ '\.\.'
        AND name !~ '[\x00-\x1F\x7F]'
        AND lower(name) !~ '\.(php|phtml|phar|svg|svgz|html|htm|xhtml|js|mjs|cjs|exe|dll|bat|cmd|sh|ps1|jsp|asp|aspx|cgi)(\.|/|\?|$)'
        AND (
            COALESCE(metadata->>'mimetype', '') = ''
            OR lower(metadata->>'mimetype') IN ('image/jpeg', 'image/png', 'image/webp')
        )
        AND (
            COALESCE(metadata->>'size', '') = ''
            OR (
                (metadata->>'size') ~ '^[0-9]+$'
                AND (metadata->>'size')::bigint <= 5242880
            )
        )
        AND (storage.foldername(name))[1] = 'reports'
        AND (storage.foldername(name))[2] = (SELECT auth.uid())::text
    );

DROP POLICY IF EXISTS "profile_avatars_owner_insert" ON storage.objects;
CREATE POLICY "profile_avatars_owner_insert"
    ON storage.objects
    FOR INSERT
    TO authenticated
    WITH CHECK (
        bucket_id = 'profile-avatars'
        AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
        AND lower(storage.extension(name)) IN ('jpg', 'jpeg', 'png', 'webp')
        AND name !~ '\.\.'
        AND name !~ '[\x00-\x1F\x7F]'
        AND lower(name) !~ '\.(php|phtml|phar|svg|svgz|html|htm|xhtml|js|mjs|cjs|exe|dll|bat|cmd|sh|ps1|jsp|asp|aspx|cgi)(\.|/|\?|$)'
        AND (
            COALESCE(metadata->>'mimetype', '') = ''
            OR lower(metadata->>'mimetype') IN ('image/jpeg', 'image/png', 'image/webp')
        )
        AND (
            COALESCE(metadata->>'size', '') = ''
            OR (
                (metadata->>'size') ~ '^[0-9]+$'
                AND (metadata->>'size')::bigint <= 2097152
            )
        )
    );

DROP POLICY IF EXISTS "profile_avatars_owner_update" ON storage.objects;
CREATE POLICY "profile_avatars_owner_update"
    ON storage.objects
    FOR UPDATE
    TO authenticated
    USING (
        bucket_id = 'profile-avatars'
        AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
    )
    WITH CHECK (
        bucket_id = 'profile-avatars'
        AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
        AND lower(storage.extension(name)) IN ('jpg', 'jpeg', 'png', 'webp')
        AND name !~ '\.\.'
        AND name !~ '[\x00-\x1F\x7F]'
        AND lower(name) !~ '\.(php|phtml|phar|svg|svgz|html|htm|xhtml|js|mjs|cjs|exe|dll|bat|cmd|sh|ps1|jsp|asp|aspx|cgi)(\.|/|\?|$)'
        AND (
            COALESCE(metadata->>'mimetype', '') = ''
            OR lower(metadata->>'mimetype') IN ('image/jpeg', 'image/png', 'image/webp')
        )
        AND (
            COALESCE(metadata->>'size', '') = ''
            OR (
                (metadata->>'size') ~ '^[0-9]+$'
                AND (metadata->>'size')::bigint <= 2097152
            )
        )
    );

DROP POLICY IF EXISTS "store-product-images-staff-insert" ON storage.objects;
DROP POLICY IF EXISTS "store_product_images_staff_insert" ON storage.objects;
CREATE POLICY "store-product-images-staff-insert"
    ON storage.objects
    FOR INSERT
    TO authenticated
    WITH CHECK (
        bucket_id = 'store-product-images'
        AND public.is_moderator_or_higher_aal2()
        AND lower(storage.extension(name)) IN ('jpg', 'jpeg', 'png', 'webp')
        AND name !~ '\.\.'
        AND name !~ '[\x00-\x1F\x7F]'
        AND lower(name) !~ '\.(php|phtml|phar|svg|svgz|html|htm|xhtml|js|mjs|cjs|exe|dll|bat|cmd|sh|ps1|jsp|asp|aspx|cgi)(\.|/|\?|$)'
    );

DROP POLICY IF EXISTS "store-product-images-staff-update" ON storage.objects;
DROP POLICY IF EXISTS "store_product_images_staff_update" ON storage.objects;
CREATE POLICY "store-product-images-staff-update"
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
        AND name !~ '\.\.'
        AND name !~ '[\x00-\x1F\x7F]'
        AND lower(name) !~ '\.(php|phtml|phar|svg|svgz|html|htm|xhtml|js|mjs|cjs|exe|dll|bat|cmd|sh|ps1|jsp|asp|aspx|cgi)(\.|/|\?|$)'
    );

DROP POLICY IF EXISTS "workshop_templates_staff_insert" ON storage.objects;
CREATE POLICY "workshop_templates_staff_insert"
    ON storage.objects
    FOR INSERT
    TO authenticated
    WITH CHECK (
        bucket_id = 'workshop-templates-public'
        AND public.is_moderator_or_higher_aal2()
        AND lower(storage.extension(name)) IN ('png', 'jpg', 'jpeg', 'webp')
        AND name !~ '\.\.'
        AND name !~ '[\x00-\x1F\x7F]'
        AND lower(name) !~ '\.(php|phtml|phar|svg|svgz|html|htm|xhtml|js|mjs|cjs|exe|dll|bat|cmd|sh|ps1|jsp|asp|aspx|cgi)(\.|/|\?|$)'
    );

DROP POLICY IF EXISTS "workshop_templates_staff_update" ON storage.objects;
CREATE POLICY "workshop_templates_staff_update"
    ON storage.objects
    FOR UPDATE
    TO authenticated
    USING (bucket_id = 'workshop-templates-public' AND public.is_moderator_or_higher_aal2())
    WITH CHECK (
        bucket_id = 'workshop-templates-public'
        AND public.is_moderator_or_higher_aal2()
        AND lower(storage.extension(name)) IN ('png', 'jpg', 'jpeg', 'webp')
        AND name !~ '\.\.'
        AND name !~ '[\x00-\x1F\x7F]'
        AND lower(name) !~ '\.(php|phtml|phar|svg|svgz|html|htm|xhtml|js|mjs|cjs|exe|dll|bat|cmd|sh|ps1|jsp|asp|aspx|cgi)(\.|/|\?|$)'
    );

COMMIT;
