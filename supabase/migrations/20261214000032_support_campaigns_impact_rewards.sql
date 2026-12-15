-- =============================================================================
-- NAFAS | نَفَس — Migration 032: Support Center, Strict Admin Campaigns, & Living Impact Ranks/Rewards
-- Idempotent, SQL Editor & Supabase CLI safe
-- =============================================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- =============================================================================
-- PART 1: SUPPORT CENTER MESSAGES (ZERO ADMIN EMAIL EXPOSURE)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.support_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  sender_name VARCHAR(100) NOT NULL CHECK (char_length(trim(sender_name)) >= 2),
  sender_email VARCHAR(254) NOT NULL CHECK (sender_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  category VARCHAR(64) NOT NULL DEFAULT 'مشكلة تقنية',
  message TEXT NOT NULL CHECK (char_length(trim(message)) BETWEEN 5 AND 2000),
  status VARCHAR(24) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved', 'archived')),
  admin_reply TEXT,
  replied_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  replied_at TIMESTAMPTZ,
  email_delivered BOOLEAN NOT NULL DEFAULT FALSE,
  telegram_delivered BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_support_messages_status_created
  ON public.support_messages (status, created_at DESC);

ALTER TABLE public.support_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "support_messages_public_insert" ON public.support_messages;
CREATE POLICY "support_messages_public_insert"
  ON public.support_messages
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    char_length(trim(sender_name)) >= 2
    AND char_length(trim(message)) BETWEEN 5 AND 2000
    AND status = 'open'
    AND admin_reply IS NULL
  );

DROP POLICY IF EXISTS "support_messages_staff_select" ON public.support_messages;
CREATE POLICY "support_messages_staff_select"
  ON public.support_messages
  FOR SELECT
  TO authenticated
  USING (public.is_moderator_or_higher_aal2());

DROP POLICY IF EXISTS "support_messages_staff_update" ON public.support_messages;
CREATE POLICY "support_messages_staff_update"
  ON public.support_messages
  FOR UPDATE
  TO authenticated
  USING (public.is_moderator_or_higher_aal2())
  WITH CHECK (public.is_moderator_or_higher_aal2());

DROP POLICY IF EXISTS "support_messages_staff_delete" ON public.support_messages;
CREATE POLICY "support_messages_staff_delete"
  ON public.support_messages
  FOR DELETE
  TO authenticated
  USING (public.is_admin_or_super_aal2());

REVOKE ALL ON public.support_messages FROM anon;
GRANT INSERT ON public.support_messages TO anon, authenticated;
GRANT SELECT, UPDATE, DELETE ON public.support_messages TO authenticated;

-- =============================================================================
-- PART 2: PURGE MOCK/SEEDED CAMPAIGNS & ENFORCE ADMIN-ONLY CAMPAIGN OWNERSHIP
-- =============================================================================
DELETE FROM public.campaigns
WHERE organizer_id IS NULL
   OR id LIKE 'camp-%'
   OR id IN ('CMP-BAG-01', 'CMP-BAS-02', 'CMP-ERB-03', 'CMP-DHQ-04', 'CMP-NJF-05', 'CMP-NIN-06')
   OR title_ar ILIKE '%ضفاف دجلة%'
   OR title_ar ILIKE '%شط العرب%'
   OR title_ar ILIKE '%غابات باسرمة%'
   OR title_ar ILIKE '%أهوار الجبايش%'
   OR title_ar ILIKE '%بحر النجف%'
   OR title_ar ILIKE '%غابات الموصل%';

ALTER TABLE public.campaigns ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  v_pol RECORD;
BEGIN
  FOR v_pol IN
    SELECT policyname
    FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'campaigns'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.campaigns', v_pol.policyname);
  END LOOP;
END $$;

CREATE POLICY "campaigns_public_select"
  ON public.campaigns
  FOR SELECT
  TO anon, authenticated
  USING (
    status IN ('upcoming', 'in_progress', 'completed')
    OR public.is_admin_or_super_aal2()
  );

CREATE POLICY "campaigns_admin_insert"
  ON public.campaigns
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin_or_super_aal2());

CREATE POLICY "campaigns_admin_update"
  ON public.campaigns
  FOR UPDATE
  TO authenticated
  USING (public.is_admin_or_super_aal2())
  WITH CHECK (public.is_admin_or_super_aal2());

CREATE POLICY "campaigns_admin_delete"
  ON public.campaigns
  FOR DELETE
  TO authenticated
  USING (public.is_admin_or_super_aal2());

GRANT SELECT ON public.campaigns TO anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.campaigns FROM anon;
GRANT INSERT, UPDATE, DELETE ON public.campaigns TO authenticated;

-- Staff volunteer signups viewer RPC (AAL2 admins only)
CREATE OR REPLACE FUNCTION public.rpc_admin_list_campaign_signups(p_campaign_id VARCHAR)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_rows JSONB;
BEGIN
  IF NOT public.is_admin_or_super_aal2() THEN
    RAISE EXCEPTION 'صلاحية المشرف مع التحقق الثنائي (AAL2) مطلوبة.';
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'registrationId', cr.id,
        'userId', cr.user_id,
        'fullName', COALESCE(p.full_name, 'متطوع نَفَس'),
        'governorate', COALESCE(p.governorate, ''),
        'status', cr.status,
        'attended', COALESCE(cr.attended, FALSE),
        'verifiedHours', COALESCE(cr.verified_hours, 0),
        'registeredAt', cr.registered_at
      )
      ORDER BY cr.registered_at DESC
    ),
    '[]'::jsonb
  )
  INTO v_rows
  FROM public.campaign_registrations cr
  LEFT JOIN public.profiles p ON p.id = cr.user_id
  WHERE cr.campaign_id = p_campaign_id;

  RETURN v_rows;
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_admin_list_campaign_signups(VARCHAR) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_admin_list_campaign_signups(VARCHAR) TO authenticated;

-- =============================================================================
-- PART 4: IMPACT POINTS RANKS, ATOMIC REWARDS REDEMPTION & GOVERNORATE LEADERBOARD
-- =============================================================================
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS impact_points INT NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS public.impact_reward_redemptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reward_key VARCHAR(48) NOT NULL CHECK (
    reward_key IN (
      'cert_50_off',
      'store_10_off',
      'free_qr_cert',
      'vip_pharmacy_30d',
      'real_tree_cv_letter'
    )
  ),
  reward_title_ar VARCHAR(180) NOT NULL,
  points_cost INT NOT NULL CHECK (points_cost > 0),
  voucher_code VARCHAR(40) NOT NULL UNIQUE,
  status VARCHAR(24) NOT NULL DEFAULT 'issued' CHECK (status IN ('issued', 'fulfilled', 'cancelled')),
  expires_at TIMESTAMPTZ,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_impact_redemptions_user_created
  ON public.impact_reward_redemptions (user_id, created_at DESC);

ALTER TABLE public.impact_reward_redemptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "impact_redemptions_owner_or_staff_select" ON public.impact_reward_redemptions;
CREATE POLICY "impact_redemptions_owner_or_staff_select"
  ON public.impact_reward_redemptions
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id OR public.is_moderator_or_higher_aal2());

REVOKE ALL ON public.impact_reward_redemptions FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.impact_reward_redemptions FROM authenticated;
GRANT SELECT ON public.impact_reward_redemptions TO authenticated;

-- Atomic Reward Redemption RPC (FOR UPDATE row lock prevents double-spending & negative balance)
CREATE OR REPLACE FUNCTION public.rpc_redeem_impact_reward(p_reward_key TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_clean_key TEXT := TRIM(COALESCE(p_reward_key, ''));
  v_cost INT;
  v_title TEXT;
  v_expires TIMESTAMPTZ := NULL;
  v_points INT;
  v_suspended BOOLEAN;
  v_new_balance INT;
  v_voucher TEXT;
  v_inserted public.impact_reward_redemptions;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'AUTH_REQUIRED',
      'message', 'يرجى تسجيل الدخول لاستبدال نقاط الأثر.'
    );
  END IF;

  CASE v_clean_key
    WHEN 'cert_50_off' THEN
      v_cost := 200;
      v_title := 'خصم 50% على الشهادة الموثّقة بـ QR';
      v_expires := NOW() + INTERVAL '90 days';
    WHEN 'store_10_off' THEN
      v_cost := 300;
      v_title := 'قسيمة خصم 10% في متجر نَفَس';
      v_expires := NOW() + INTERVAL '90 days';
    WHEN 'free_qr_cert' THEN
      v_cost := 400;
      v_title := 'شهادة ورشة موثّقة بـ QR مجانية';
      v_expires := NOW() + INTERVAL '120 days';
    WHEN 'vip_pharmacy_30d' THEN
      v_cost := 500;
      v_title := 'فحوصات VIP إضافية في الصيدلية النباتية (30 يوماً)';
      v_expires := NOW() + INTERVAL '30 days';
    WHEN 'real_tree_cv_letter' THEN
      v_cost := 800;
      v_title := 'غرس وتوثيق شجرة حقيقية باسمك على الخريطة + كتاب شكر موثّق للـ CV';
      v_expires := NULL;
    ELSE
      RETURN jsonb_build_object(
        'success', false,
        'error', 'INVALID_REWARD',
        'message', 'المكافأة المطلوبة غير معروفة.'
      );
  END CASE;

  -- Lock user profile row atomically
  SELECT COALESCE(impact_points, 0), COALESCE(is_suspended, FALSE)
  INTO v_points, v_suspended
  FROM public.profiles
  WHERE id = v_uid
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'PROFILE_NOT_FOUND',
      'message', 'تعذّر العثور على ملفك الشخصي.'
    );
  END IF;

  IF v_suspended THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'ACCOUNT_SUSPENDED',
      'message', 'الحساب موقوف حالياً ولا يمكن استبدال النقاط.'
    );
  END IF;

  IF v_points < v_cost THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'INSUFFICIENT_POINTS',
      'current_balance', v_points,
      'required_points', v_cost,
      'message', format('رصيد نقاطك الحالي (%s نقطة) أقل من المطلوب (%s نقطة).', v_points, v_cost)
    );
  END IF;

  v_new_balance := v_points - v_cost;
  IF v_new_balance < 0 THEN
    RAISE EXCEPTION 'Negative balance prevented';
  END IF;

  UPDATE public.profiles
  SET impact_points = v_new_balance
  WHERE id = v_uid;

  v_voucher := 'NFS-RWD-' || UPPER(SUBSTRING(encode(gen_random_bytes(5), 'hex') FROM 1 FOR 8));

  INSERT INTO public.impact_reward_redemptions (
    user_id,
    reward_key,
    reward_title_ar,
    points_cost,
    voucher_code,
    status,
    expires_at
  )
  VALUES (
    v_uid,
    v_clean_key,
    v_title,
    v_cost,
    v_voucher,
    'issued',
    v_expires
  )
  RETURNING * INTO v_inserted;

  RETURN jsonb_build_object(
    'success', true,
    'new_balance', v_new_balance,
    'voucher_code', v_voucher,
    'redemption', row_to_json(v_inserted),
    'message', 'تم استبدال نقاط الأثر بنجاح وإصدار قسيمة المكافأة!'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_redeem_impact_reward(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_redeem_impact_reward(TEXT) TO authenticated;

-- Check if user currently holds active 30-day VIP Pharmacy scans (+10 extra scans/day)
CREATE OR REPLACE FUNCTION public.rpc_has_active_vip_pharmacy(p_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.impact_reward_redemptions
    WHERE user_id = p_user_id
      AND reward_key = 'vip_pharmacy_30d' -- gitleaks:allow
      AND status IN ('issued', 'fulfilled')
      AND (expires_at IS NULL OR expires_at > NOW())
  );
$$;

REVOKE ALL ON FUNCTION public.rpc_has_active_vip_pharmacy(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_has_active_vip_pharmacy(UUID) TO service_role;

-- Privacy-Safe Governorate & Top Contributors Leaderboard RPC
CREATE OR REPLACE FUNCTION public.rpc_get_impact_leaderboard()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_govs JSONB;
  v_top JSONB;
BEGIN
  WITH gov_points AS (
    SELECT
      LOWER(TRIM(COALESCE(NULLIF(governorate, ''), 'baghdad'))) AS gov_id,
      COUNT(*) FILTER (WHERE COALESCE(impact_points, 0) > 0) AS active_members,
      COALESCE(SUM(GREATEST(0, COALESCE(impact_points, 0))), 0) AS member_points
    FROM public.profiles
    WHERE COALESCE(is_suspended, FALSE) = FALSE
    GROUP BY 1
  ),
  gov_trees AS (
    SELECT
      LOWER(TRIM(COALESCE(NULLIF(governorate, ''), 'baghdad'))) AS gov_id,
      COUNT(*) AS trees_count
    FROM public.community_trees
    GROUP BY 1
  ),
  gov_reports AS (
    SELECT
      LOWER(TRIM(COALESCE(NULLIF(governorate_id, ''), 'baghdad'))) AS gov_id,
      COUNT(*) AS verified_reports
    FROM public.reports
    WHERE status IN ('verified', 'in_progress', 'resolved', 'assigned')
    GROUP BY 1
  ),
  combined AS (
    SELECT
      COALESCE(gp.gov_id, gt.gov_id, gr.gov_id) AS governorate_id,
      COALESCE(gp.active_members, 0) AS active_members,
      COALESCE(gt.trees_count, 0) AS trees_count,
      COALESCE(gr.verified_reports, 0) AS verified_reports,
      (
        COALESCE(gp.member_points, 0)
        + COALESCE(gt.trees_count, 0) * 50
        + COALESCE(gr.verified_reports, 0) * 30
      )::INT AS total_points
    FROM gov_points gp
    FULL OUTER JOIN gov_trees gt ON gt.gov_id = gp.gov_id
    FULL OUTER JOIN gov_reports gr ON gr.gov_id = COALESCE(gp.gov_id, gt.gov_id)
  )
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'governorateId', governorate_id,
        'activeMembers', active_members,
        'treesCount', trees_count,
        'verifiedReports', verified_reports,
        'totalPoints', total_points
      )
      ORDER BY total_points DESC, trees_count DESC
    ),
    '[]'::jsonb
  )
  INTO v_govs
  FROM combined
  WHERE total_points > 0 OR trees_count > 0 OR verified_reports > 0;

  SELECT COALESCE(
    jsonb_agg(row_obj),
    '[]'::jsonb
  )
  INTO v_top
  FROM (
    SELECT jsonb_build_object(
      'displayName', COALESCE(NULLIF(TRIM(p.full_name), ''), 'عضو نَفَس'),
      'governorateId', LOWER(TRIM(COALESCE(NULLIF(p.governorate, ''), 'baghdad'))),
      'impactPoints', COALESCE(p.impact_points, 0),
      'avatarUrl', p.avatar_url
    ) AS row_obj
    FROM public.profiles p
    WHERE COALESCE(p.is_suspended, FALSE) = FALSE
      AND COALESCE(p.impact_points, 0) > 0
    ORDER BY p.impact_points DESC, p.created_at ASC
    LIMIT 15
  ) sub;

  RETURN jsonb_build_object(
    'governorates', v_govs,
    'topContributors', v_top
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.rpc_get_impact_leaderboard() TO anon, authenticated;

-- Automatic Verified Impact Points Award Triggers
CREATE OR REPLACE FUNCTION public.trg_fn_award_impact_points()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF TG_TABLE_NAME = 'reports' THEN
    IF TG_OP = 'UPDATE'
       AND OLD.status IS DISTINCT FROM 'verified'
       AND NEW.status = 'verified'
       AND NEW.reporter_id IS NOT NULL THEN
      UPDATE public.profiles
      SET impact_points = COALESCE(impact_points, 0) + 30
      WHERE id = NEW.reporter_id;
    END IF;
  ELSIF TG_TABLE_NAME = 'community_trees' THEN
    IF TG_OP = 'INSERT' AND NEW.user_id IS NOT NULL THEN
      UPDATE public.profiles
      SET impact_points = COALESCE(impact_points, 0) + 50
      WHERE id = NEW.user_id;
    END IF;
  ELSIF TG_TABLE_NAME = 'workshop_certificates' THEN
    IF TG_OP = 'INSERT' AND NEW.user_id IS NOT NULL THEN
      UPDATE public.profiles
      SET impact_points = COALESCE(impact_points, 0) + 40
      WHERE id = NEW.user_id;
    END IF;
  ELSIF TG_TABLE_NAME = 'certificates' THEN
    IF TG_OP = 'INSERT' AND NEW.user_id IS NOT NULL THEN
      UPDATE public.profiles
      SET impact_points = COALESCE(impact_points, 0) + 100
      WHERE id = NEW.user_id;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_award_points_verified_report ON public.reports;
CREATE TRIGGER trg_award_points_verified_report
  AFTER UPDATE OF status ON public.reports
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_fn_award_impact_points();

DROP TRIGGER IF EXISTS trg_award_points_community_tree ON public.community_trees;
CREATE TRIGGER trg_award_points_community_tree
  AFTER INSERT ON public.community_trees
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_fn_award_impact_points();

DROP TRIGGER IF EXISTS trg_award_points_workshop_cert ON public.workshop_certificates;
CREATE TRIGGER trg_award_points_workshop_cert
  AFTER INSERT ON public.workshop_certificates
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_fn_award_impact_points();

DROP TRIGGER IF EXISTS trg_award_points_campaign_cert ON public.certificates;
CREATE TRIGGER trg_award_points_campaign_cert
  AFTER INSERT ON public.certificates
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_fn_award_impact_points();

COMMIT;
