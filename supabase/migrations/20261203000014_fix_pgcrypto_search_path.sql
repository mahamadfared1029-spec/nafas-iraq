-- ============================================================================
-- Migration: 20261203000014_fix_pgcrypto_search_path.sql
-- Purpose: Include `extensions` in search_path for RPCs using pgcrypto
--          (gen_random_bytes / digest), since Supabase installs pgcrypto in
--          the `extensions` schema.
-- Safe for both Supabase CLI and SQL Editor (idempotent).
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

DO $$
DECLARE
  fn_record RECORD;
  target_names CONSTANT TEXT[] := ARRAY[
    'rpc_admin_upsert_workshop_code',
    'rpc_claim_workshop_certificate',
    'rpc_verify_workshop_certificate',
    'rpc_admin_revoke_workshop_certificate',
    'rpc_generate_campaign_checkin_code',
    'rpc_volunteer_checkin',
    'rpc_organizer_approve_attendance'
  ];
BEGIN
  FOR fn_record IN
    SELECT
      p.oid,
      p.proname,
      pg_get_function_identity_arguments(p.oid) AS identity_args
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname = ANY(target_names)
  LOOP
    EXECUTE format(
      'ALTER FUNCTION public.%I(%s) SET search_path = public, extensions, pg_temp;',
      fn_record.proname,
      fn_record.identity_args
    );
  END LOOP;
END
$$;
