-- =============================================================================
-- NAFAS | نَفَس — Urgent Security Fix for `rls_disabled_in_public`
-- Migration: 20261208000020_enforce_rls_all_public_tables.sql (Idempotent)
--
-- Findings on nafas-iraq (ucaavthzcmobobilbmqu):
--   All 21 application tables in `public` already have RLS enabled.
--   The single table triggering `rls_disabled_in_public` is `public.spatial_ref_sys`
--   (owned by `supabase_admin` because `postgis` was originally installed in `public`).
--
-- Remediation (zero data loss):
--   1. Atomically snapshot `public.reports.geom`, relocate the `postgis` extension
--      from `public` into `extensions`, restore `public.reports.geom` + `idx_reports_geom`,
--      removing `spatial_ref_sys` (and extension views/functions) from PostgREST's
--      exposed `public` schema.
--   2. Enforce `ENABLE ROW LEVEL SECURITY` on any remaining `public` base/partitioned
--      table without RLS enabled.
-- =============================================================================

BEGIN;

CREATE SCHEMA IF NOT EXISTS extensions;
GRANT USAGE ON SCHEMA extensions TO postgres, anon, authenticated, service_role;

DO $$
DECLARE
    v_postgis_in_public BOOLEAN;
    v_tbl RECORD;
BEGIN
    SELECT EXISTS (
        SELECT 1
        FROM pg_extension e
        JOIN pg_namespace n ON n.oid = e.extnamespace
        WHERE e.extname = 'postgis'
          AND n.nspname = 'public'
    ) INTO v_postgis_in_public;

    IF v_postgis_in_public THEN
        EXECUTE '
            CREATE TEMP TABLE _tmp_reports_geom_bak ON COMMIT DROP AS
            SELECT
                id,
                lat,
                lng,
                CASE WHEN geom IS NOT NULL THEN public.ST_AsEWKT(geom) ELSE NULL END AS geom_ewkt
            FROM public.reports
        ';

        DROP EXTENSION postgis CASCADE;
        CREATE EXTENSION postgis SCHEMA extensions;

        EXECUTE 'ALTER TABLE public.reports ADD COLUMN IF NOT EXISTS geom extensions.geometry(Point, 4326)';

        EXECUTE '
            UPDATE public.reports r
            SET geom = COALESCE(
                CASE WHEN b.geom_ewkt IS NOT NULL THEN extensions.ST_GeomFromEWKT(b.geom_ewkt) END,
                CASE
                    WHEN r.lat IS NOT NULL AND r.lng IS NOT NULL
                    THEN extensions.ST_SetSRID(extensions.ST_MakePoint(r.lng, r.lat), 4326)
                END
            )
            FROM _tmp_reports_geom_bak b
            WHERE r.id = b.id
        ';

        EXECUTE 'CREATE INDEX IF NOT EXISTS idx_reports_geom ON public.reports USING gist (geom)';
    END IF;

    -- Defense-in-depth: guarantee every regular/partitioned table in `public` has RLS enabled
    FOR v_tbl IN
        SELECT c.relname AS tbl_name
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public'
          AND c.relkind IN ('r', 'p')
          AND NOT c.relrowsecurity
    LOOP
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', v_tbl.tbl_name);
    END LOOP;
END;
$$;

COMMIT;
