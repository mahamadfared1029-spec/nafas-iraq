-- =============================================================================
-- NAFAS | نَفَس — Comprehensive RLS Security Fix (rls_disabled_in_public)
-- Safe, idempotent, least-privilege script for Supabase SQL Editor
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. ENABLE ROW LEVEL SECURITY ON EVERY KNOWN PUBLIC TABLE
-- -----------------------------------------------------------------------------
ALTER TABLE IF EXISTS public.governorates ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.report_media ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.report_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.admin_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.notification_outbox ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.campaign_registrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.certificates ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.system_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.founder_admin_pin ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.campaign_checkin_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.campaign_checkin_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.campaign_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.community_trees ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.plant_ai_usage ENABLE ROW LEVEL SECURITY;

-- Safety net: enable RLS on any other user-owned table in public schema that still has it disabled
-- (Excludes PostGIS extension tables like spatial_ref_sys owned by supabase_admin)
DO $$
DECLARE
  tbl record;
BEGIN
  FOR tbl IN
    SELECT tablename
    FROM pg_tables
    WHERE schemaname = 'public'
      AND rowsecurity = false
      AND tableowner = current_user
      AND tablename <> 'spatial_ref_sys'
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl.tablename);
  END LOOP;
END $$;

-- -----------------------------------------------------------------------------
-- 2. GOVERNORATES (Public Reference Table — Was Missing RLS!)
--    Allow SELECT for anon & authenticated; block all client-side writes.
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Public can view governorates" ON public.governorates;
DROP POLICY IF EXISTS "governorates_public_read" ON public.governorates;
CREATE POLICY "governorates_public_read"
  ON public.governorates
  FOR SELECT
  TO anon, authenticated
  USING (true);

REVOKE INSERT, UPDATE, DELETE ON public.governorates FROM anon, authenticated;

-- -----------------------------------------------------------------------------
-- 3. COMMUNITY TREES (Hardened Least-Privilege + Prevent Self-Admin Spoofing)
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "community_trees_public_read" ON public.community_trees;
CREATE POLICY "community_trees_public_read"
  ON public.community_trees
  FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "community_trees_authenticated_insert" ON public.community_trees;
CREATE POLICY "community_trees_authenticated_insert"
  ON public.community_trees
  FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND (is_admin = false OR public.is_admin_or_super())
  );

DROP POLICY IF EXISTS "community_trees_authenticated_update" ON public.community_trees;
CREATE POLICY "community_trees_authenticated_update"
  ON public.community_trees
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (
    auth.uid() = user_id
    AND (is_admin = false OR public.is_admin_or_super())
  );

REVOKE DELETE ON public.community_trees FROM anon, authenticated;

-- -----------------------------------------------------------------------------
-- 4. PLANT AI USAGE (Daily Quota Table — Own Read Only; Writes via service_role)
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "plant_ai_usage_own_read" ON public.plant_ai_usage;
CREATE POLICY "plant_ai_usage_own_read"
  ON public.plant_ai_usage
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

REVOKE INSERT, UPDATE, DELETE ON public.plant_ai_usage FROM anon, authenticated;

-- -----------------------------------------------------------------------------
-- 5. SYSTEM SETTINGS (Public Read Only for is_public=TRUE; Admin AAL2 for Writes)
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Public can view public settings" ON public.system_settings;
CREATE POLICY "Public can view public settings"
  ON public.system_settings
  FOR SELECT
  TO anon, authenticated
  USING (is_public = TRUE);

DROP POLICY IF EXISTS "Only super admin can update settings" ON public.system_settings;
CREATE POLICY "Only super admin can update settings"
  ON public.system_settings
  FOR ALL
  TO authenticated
  USING (
    public.current_user_role() = 'super_admin'
    AND public.has_aal2_assurance()
  )
  WITH CHECK (
    public.current_user_role() = 'super_admin'
    AND public.has_aal2_assurance()
  );

-- -----------------------------------------------------------------------------
-- 6. CERTIFICATES (Own Read or Staff Read; Writes via RPC / service_role Only)
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Users can view own certificates" ON public.certificates;
CREATE POLICY "Users can view own certificates"
  ON public.certificates
  FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()
    OR public.is_moderator_or_higher()
  );

REVOKE INSERT, UPDATE, DELETE ON public.certificates FROM anon, authenticated;

-- -----------------------------------------------------------------------------
-- 7. AUDIT LOGS & OUTBOX (Ensure Anon/Client Cannot Tamper or Delete)
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'report_audit_logs',
    'admin_audit_logs'
  ] LOOP
    IF to_regclass('public.' || t) IS NOT NULL THEN
      EXECUTE format('REVOKE UPDATE, DELETE ON public.%I FROM anon, authenticated;', t);
    END IF;
  END LOOP;

  FOREACH t IN ARRAY ARRAY[
    'notification_outbox',
    'campaign_checkin_codes',
    'campaign_checkin_attempts',
    'campaign_audit_logs'
  ] LOOP
    IF to_regclass('public.' || t) IS NOT NULL THEN
      EXECUTE format('REVOKE INSERT, UPDATE, DELETE ON public.%I FROM anon, authenticated;', t);
    END IF;
  END LOOP;
END $$;

COMMIT;
