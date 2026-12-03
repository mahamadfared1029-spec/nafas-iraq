-- =============================================================================
-- NAFAS | نَفَس — Migration 012: Phase 1 Critical Bug Fixes & Cloud Security
-- Idempotent, SQL Editor & Supabase CLI safe
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. GOVERNORATE ID ALIGNMENT ('babylon' -> 'babil')
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.governorates WHERE id = 'babylon') THEN
    INSERT INTO public.governorates (id, name_ar, name_ku, name_en, lat, lng, zoom, climate_zone)
    SELECT 'babil', name_ar, name_ku, name_en, lat, lng, zoom, climate_zone
    FROM public.governorates
    WHERE id = 'babylon'
    ON CONFLICT (id) DO NOTHING;
  ELSE
    INSERT INTO public.governorates (id, name_ar, name_ku, name_en, lat, lng, zoom, climate_zone)
    VALUES ('babil', 'بابل', 'بابل', 'Babylon (Babil)', 32.4637, 44.4196, 11, 'سهل رسوبي نهري')
    ON CONFLICT (id) DO NOTHING;
  END IF;

  UPDATE public.reports SET governorate_id = 'babil' WHERE governorate_id = 'babylon';
  UPDATE public.campaigns SET governorate_id = 'babil' WHERE governorate_id = 'babylon';
  UPDATE public.profiles SET governorate_id = 'babil' WHERE governorate_id = 'babylon';
  IF to_regclass('public.community_trees') IS NOT NULL THEN
    UPDATE public.community_trees SET governorate_id = 'babil' WHERE governorate_id = 'babylon';
  END IF;

  DELETE FROM public.governorates WHERE id = 'babylon';
END $$;

-- -----------------------------------------------------------------------------
-- 2. TRIGGER DEDUPLICATION + ATOMIC MODERATOR RPC (rpc_moderate_report)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.trg_fn_log_report_status_transition()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
    IF current_setting('nafas.skip_audit_trigger', true) = 'true' THEN
        RETURN NEW;
    END IF;

    IF (TG_OP = 'UPDATE' AND OLD.status IS DISTINCT FROM NEW.status) THEN
        INSERT INTO public.report_audit_logs (
            report_id,
            actor_id,
            actor_name,
            actor_role,
            previous_status,
            new_status,
            notes
        ) VALUES (
            NEW.id,
            auth.uid(),
            COALESCE((SELECT full_name FROM public.profiles WHERE id = auth.uid()), 'إشراف المنصة المعتمد'),
            COALESCE((SELECT role FROM public.profiles WHERE id = auth.uid()), 'moderator'),
            OLD.status,
            NEW.status,
            COALESCE(NEW.verification_evidence, 'تحديث الحالة عبر بوابة الإشراف الرسمية')
        );
    END IF;
    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_moderate_report(
    p_report_id UUID,
    p_new_status report_status_type,
    p_notes TEXT,
    p_assigned_moderator_id UUID DEFAULT NULL
)
RETURNS public.reports
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_existing public.reports;
    v_updated public.reports;
    v_actor_name TEXT;
    v_actor_role user_role_type;
    v_clean_notes TEXT;
BEGIN
    IF NOT public.is_moderator_or_higher_aal2() THEN
        RAISE EXCEPTION '403 Forbidden: هذا الإجراء محصور بمشرفي المنصة مع التحقق الثنائي النشط (AAL2).';
    END IF;

    SELECT * INTO v_existing
    FROM public.reports
    WHERE id = p_report_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION '404 Not Found: البلاغ المطلوب غير موجود.';
    END IF;

    SELECT full_name, role
    INTO v_actor_name, v_actor_role
    FROM public.profiles
    WHERE id = auth.uid();

    v_clean_notes := NULLIF(
        left(regexp_replace(trim(COALESCE(p_notes, '')), '[\x00-\x1F\x7F]', ' ', 'g'), 500),
        ''
    );

    PERFORM set_config('nafas.skip_audit_trigger', 'true', true);

    UPDATE public.reports
    SET
        status = p_new_status,
        assigned_moderator_id = COALESCE(p_assigned_moderator_id, assigned_moderator_id),
        updated_at = now()
    WHERE id = p_report_id
    RETURNING * INTO v_updated;

    INSERT INTO public.report_audit_logs (
        report_id,
        actor_id,
        actor_name,
        actor_role,
        previous_status,
        new_status,
        notes
    ) VALUES (
        p_report_id,
        auth.uid(),
        COALESCE(v_actor_name, 'إشراف المنصة المعتمد') || ' (' || COALESCE(v_actor_role::text, 'moderator') || ')',
        COALESCE(v_actor_role, 'moderator'),
        v_existing.status,
        p_new_status,
        COALESCE(v_clean_notes, 'تحديث الحالة إلى ' || p_new_status::text)
    );

    RETURN v_updated;
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_moderate_report(UUID, report_status_type, TEXT, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_moderate_report(UUID, report_status_type, TEXT, UUID) TO authenticated;

-- -----------------------------------------------------------------------------
-- 3. ATOMIC AI QUOTA RPCs (service_role ONLY)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rpc_consume_plant_ai_quota(
    p_user_id UUID,
    p_usage_date DATE,
    p_daily_limit INT DEFAULT 5
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_count INT;
BEGIN
    IF p_daily_limit <= 0 THEN
        RETURN jsonb_build_object('allowed', false, 'request_count', 0, 'remaining', 0);
    END IF;

    INSERT INTO public.plant_ai_usage (user_id, usage_date, request_count, updated_at)
    VALUES (p_user_id, p_usage_date, 1, now())
    ON CONFLICT (user_id, usage_date) DO UPDATE
        SET request_count = public.plant_ai_usage.request_count + 1,
            updated_at = now()
        WHERE public.plant_ai_usage.request_count < p_daily_limit
    RETURNING request_count INTO v_count;

    IF NOT FOUND THEN
        SELECT request_count INTO v_count
        FROM public.plant_ai_usage
        WHERE user_id = p_user_id AND usage_date = p_usage_date;

        RETURN jsonb_build_object(
            'allowed', false,
            'request_count', COALESCE(v_count, p_daily_limit),
            'remaining', 0
        );
    END IF;

    RETURN jsonb_build_object(
        'allowed', true,
        'request_count', v_count,
        'remaining', GREATEST(0, p_daily_limit - v_count)
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_refund_plant_ai_quota(
    p_user_id UUID,
    p_usage_date DATE
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
    UPDATE public.plant_ai_usage
    SET request_count = GREATEST(0, request_count - 1),
        updated_at = now()
    WHERE user_id = p_user_id AND usage_date = p_usage_date;
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_consume_plant_ai_quota(UUID, DATE, INT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_consume_plant_ai_quota(UUID, DATE, INT) TO service_role;

REVOKE ALL ON FUNCTION public.rpc_refund_plant_ai_quota(UUID, DATE) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_refund_plant_ai_quota(UUID, DATE) TO service_role;

COMMIT;
