-- =============================================================================
-- NAFAS | نَفَس — Security & Row Level Security (RLS) Hardening Migration
-- File: supabase/migrations/001_security_rls_hardening.sql
-- Target: PostgreSQL 15+ / Supabase (SQL Editor & CLI Safe, Idempotent)
--
-- Goals:
-- 1. Enable RLS on every user-owned table in `public` while safely excluding
--    PostGIS `spatial_ref_sys` (owned by `supabase_admin`) to avoid SQLSTATE 42501.
-- 2. Apply strict least-privilege RLS policies and table grants/revocations across
--    all core and optional tables without weakening any existing AAL2 protections.
-- 3. Close residual policy gaps from earlier migrations (e.g., stale FOR ALL on
--    campaigns and stale direct INSERT/DELETE policies on campaign_registrations).
-- 4. Lock down Storage bucket `report-evidence-private` (MIME allowlist, reject
--    SVG/HTML, 5MB limit, AAL2 staff read, and owner/AAL2 super_admin delete).
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. SECURITY DEFINER ROLE & AAL2 ASSURANCE HELPERS (Idempotent)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS user_role_type
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    SELECT role FROM public.profiles WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.has_aal2_assurance()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    SELECT COALESCE(
        (auth.jwt() ->> 'aal') = 'aal2',
        FALSE
    );
$$;

CREATE OR REPLACE FUNCTION public.is_admin_or_super()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = auth.uid()
          AND role IN ('admin', 'super_admin')
          AND is_suspended = FALSE
    );
$$;

CREATE OR REPLACE FUNCTION public.is_moderator_or_higher()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = auth.uid()
          AND role IN ('moderator', 'admin', 'super_admin')
          AND is_suspended = FALSE
    );
$$;

CREATE OR REPLACE FUNCTION public.is_super_admin_aal2()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    SELECT (
        public.current_user_role() = 'super_admin'
        AND public.has_aal2_assurance()
        AND EXISTS (
            SELECT 1 FROM public.profiles
            WHERE id = auth.uid() AND is_suspended = FALSE
        )
    );
$$;

CREATE OR REPLACE FUNCTION public.is_admin_or_super_aal2()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    SELECT (
        public.is_admin_or_super()
        AND public.has_aal2_assurance()
    );
$$;

CREATE OR REPLACE FUNCTION public.is_moderator_or_higher_aal2()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    SELECT (
        public.is_moderator_or_higher()
        AND public.has_aal2_assurance()
    );
$$;

-- -----------------------------------------------------------------------------
-- 2. ENABLE ROW LEVEL SECURITY ON EVERY USER-OWNED TABLE IN `public`
--    (Excludes PostGIS `spatial_ref_sys` owned by `supabase_admin`)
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
ALTER TABLE IF EXISTS public.community_trees ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.plant_ai_usage ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.campaign_checkin_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.campaign_checkin_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.campaign_audit_logs ENABLE ROW LEVEL SECURITY;

-- Safety-net: enable RLS on any other table owned by current_user in `public`
DO $$
DECLARE
    tbl RECORD;
BEGIN
    FOR tbl IN
        SELECT tablename
        FROM pg_tables
        WHERE schemaname = 'public'
          AND rowsecurity = FALSE
          AND tableowner = current_user
          AND tablename <> 'spatial_ref_sys'
    LOOP
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl.tablename);
    END LOOP;
END $$;

-- -----------------------------------------------------------------------------
-- 3. GOVERNORATES (Public Reference Table — Read-Only for Clients)
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Public can view governorates" ON public.governorates;
DROP POLICY IF EXISTS "governorates_public_read" ON public.governorates;
CREATE POLICY "governorates_public_read"
    ON public.governorates
    FOR SELECT
    TO anon, authenticated
    USING (TRUE);

GRANT SELECT ON public.governorates TO anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.governorates FROM anon, authenticated;

-- -----------------------------------------------------------------------------
-- 4. PROFILES (Owner Read/Safe Update; AAL2 Admin Inspection & Super Admin Control)
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;
CREATE POLICY "Users can view own profile"
    ON public.profiles
    FOR SELECT
    TO authenticated
    USING (
        id = auth.uid()
        OR public.is_admin_or_super_aal2()
    );

DROP POLICY IF EXISTS "Users can insert own profile" ON public.profiles;
CREATE POLICY "Users can insert own profile"
    ON public.profiles
    FOR INSERT
    TO authenticated
    WITH CHECK (
        id = auth.uid()
        AND role = 'citizen'
        AND is_suspended = FALSE
        AND points = 0
        AND is_verified_volunteer = FALSE
    );

DROP POLICY IF EXISTS "Users can update own safe profile details" ON public.profiles;
CREATE POLICY "Users can update own safe profile details"
    ON public.profiles
    FOR UPDATE
    TO authenticated
    USING (id = auth.uid())
    WITH CHECK (
        id = auth.uid()
        AND role = (SELECT p.role FROM public.profiles p WHERE p.id = auth.uid())
        AND is_suspended = (SELECT p.is_suspended FROM public.profiles p WHERE p.id = auth.uid())
        AND points = (SELECT p.points FROM public.profiles p WHERE p.id = auth.uid())
        AND is_verified_volunteer = (SELECT p.is_verified_volunteer FROM public.profiles p WHERE p.id = auth.uid())
    );

DROP POLICY IF EXISTS "Super admin can update any profile" ON public.profiles;
CREATE POLICY "Super admin can update any profile"
    ON public.profiles
    FOR ALL
    TO authenticated
    USING (public.is_super_admin_aal2())
    WITH CHECK (public.is_super_admin_aal2());

REVOKE ALL ON public.profiles FROM anon;
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
REVOKE DELETE ON public.profiles FROM anon, authenticated;

-- -----------------------------------------------------------------------------
-- 5. REPORTS & PUBLIC PROJECTION VIEW
--    Raw `reports` isolated from `anon`; staff inspection/moderation requires AAL2;
--    destructive DELETE requires super_admin + AAL2.
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Public can view approved public reports" ON public.reports;
DROP POLICY IF EXISTS "Authorized access to raw reports table" ON public.reports;
CREATE POLICY "Authorized access to raw reports table"
    ON public.reports
    FOR SELECT
    TO authenticated
    USING (
        reported_by = auth.uid()
        OR public.is_moderator_or_higher_aal2()
    );

DROP POLICY IF EXISTS "Authenticated users can submit reports" ON public.reports;
CREATE POLICY "Authenticated users can submit reports"
    ON public.reports
    FOR INSERT
    TO authenticated
    WITH CHECK (
        auth.uid() IS NOT NULL
        AND status = 'submitted'
        AND reported_by = auth.uid()
        AND is_archived = FALSE
    );

DROP POLICY IF EXISTS "Staff can update report moderation status" ON public.reports;
CREATE POLICY "Staff can update report moderation status"
    ON public.reports
    FOR UPDATE
    TO authenticated
    USING (public.is_moderator_or_higher_aal2())
    WITH CHECK (public.is_moderator_or_higher_aal2());

DROP POLICY IF EXISTS "Super admin can delete reports" ON public.reports;
CREATE POLICY "Super admin can delete reports"
    ON public.reports
    FOR DELETE
    TO authenticated
    USING (public.is_super_admin_aal2());

REVOKE ALL ON public.reports FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.reports TO authenticated;

DO $$
BEGIN
    IF to_regclass('public.public_reports') IS NOT NULL THEN
        EXECUTE 'GRANT SELECT ON public.public_reports TO anon, authenticated;';
    END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 6. REPORT MEDIA (Owner or AAL2 Staff Read; Authenticated Submit; No Client Updates/Deletes)
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "View report media" ON public.report_media;
CREATE POLICY "View report media"
    ON public.report_media
    FOR SELECT
    TO authenticated
    USING (
        uploaded_by = auth.uid()
        OR public.is_moderator_or_higher_aal2()
    );

DROP POLICY IF EXISTS "Insert report media on submission" ON public.report_media;
CREATE POLICY "Insert report media on submission"
    ON public.report_media
    FOR INSERT
    TO authenticated
    WITH CHECK (
        uploaded_by = auth.uid()
        OR public.is_moderator_or_higher_aal2()
    );

REVOKE ALL ON public.report_media FROM anon;
GRANT SELECT, INSERT ON public.report_media TO authenticated;
REVOKE UPDATE, DELETE ON public.report_media FROM anon, authenticated;

-- -----------------------------------------------------------------------------
-- 7. REPORT AUDIT LOGS (Immutable; AAL2 Staff Read-Only; Writes via Trigger)
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Moderators and admins can view report audit logs" ON public.report_audit_logs;
CREATE POLICY "Moderators and admins can view report audit logs"
    ON public.report_audit_logs
    FOR SELECT
    TO authenticated
    USING (public.is_moderator_or_higher_aal2());

REVOKE ALL ON public.report_audit_logs FROM anon;
GRANT SELECT ON public.report_audit_logs TO authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.report_audit_logs FROM anon, authenticated;

-- -----------------------------------------------------------------------------
-- 8. ADMIN AUDIT LOGS (Immutable; AAL2 Super Admin Read-Only)
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Super admin can view admin audit logs" ON public.admin_audit_logs;
CREATE POLICY "Super admin can view admin audit logs"
    ON public.admin_audit_logs
    FOR SELECT
    TO authenticated
    USING (public.is_super_admin_aal2());

REVOKE ALL ON public.admin_audit_logs FROM anon;
GRANT SELECT ON public.admin_audit_logs TO authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.admin_audit_logs FROM anon, authenticated;

-- -----------------------------------------------------------------------------
-- 9. NOTIFICATION OUTBOX (AAL2 Super Admin Read-Only; Writes via Trigger / service_role)
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Only super admin can view notification outbox" ON public.notification_outbox;
CREATE POLICY "Only super admin can view notification outbox"
    ON public.notification_outbox
    FOR SELECT
    TO authenticated
    USING (public.is_super_admin_aal2());

REVOKE ALL ON public.notification_outbox FROM anon;
GRANT SELECT ON public.notification_outbox TO authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.notification_outbox FROM anon, authenticated;

-- -----------------------------------------------------------------------------
-- 10. CAMPAIGNS (Public Non-Draft Read; Scoped Organizer/Staff Writes; AAL2 Super Admin Delete)
--     Purges legacy permissive FOR ALL policy from migration 006.
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Public can view published campaigns" ON public.campaigns;
DROP POLICY IF EXISTS "Organizers and admins can manage campaigns" ON public.campaigns;
DROP POLICY IF EXISTS "Organizers and staff can create campaigns" ON public.campaigns;
DROP POLICY IF EXISTS "Organizers and staff can update own campaigns" ON public.campaigns;
DROP POLICY IF EXISTS "Super admin can delete campaigns" ON public.campaigns;

CREATE POLICY "Public can view published campaigns"
    ON public.campaigns
    FOR SELECT
    TO anon, authenticated
    USING (
        status <> 'draft'
        OR organizer_id = auth.uid()
        OR public.is_moderator_or_higher()
    );

CREATE POLICY "Organizers and staff can create campaigns"
    ON public.campaigns
    FOR INSERT
    TO authenticated
    WITH CHECK (
        public.is_moderator_or_higher()
        OR (
            organizer_id = auth.uid()
            AND EXISTS (
                SELECT 1 FROM public.profiles p
                WHERE p.id = auth.uid()
                  AND p.role IN ('organizer', 'moderator', 'admin', 'super_admin')
                  AND p.is_suspended = FALSE
            )
        )
    );

CREATE POLICY "Organizers and staff can update own campaigns"
    ON public.campaigns
    FOR UPDATE
    TO authenticated
    USING (
        public.is_moderator_or_higher()
        OR organizer_id = auth.uid()
    )
    WITH CHECK (
        public.is_moderator_or_higher()
        OR organizer_id = auth.uid()
    );

CREATE POLICY "Super admin can delete campaigns"
    ON public.campaigns
    FOR DELETE
    TO authenticated
    USING (public.is_super_admin_aal2());

REVOKE INSERT, UPDATE, DELETE ON public.campaigns FROM anon;
GRANT SELECT ON public.campaigns TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.campaigns TO authenticated;

-- -----------------------------------------------------------------------------
-- 11. CAMPAIGN REGISTRATIONS (Read-Only for Volunteers/Organizers/Staff;
--     All Mutations Strictly via SECURITY DEFINER RPCs)
--     Purges stale direct INSERT/DELETE policies from migration 006.
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Authenticated users can register for campaigns" ON public.campaign_registrations;
DROP POLICY IF EXISTS "Volunteers and staff can view registrations" ON public.campaign_registrations;
DROP POLICY IF EXISTS "Volunteers can cancel own registration" ON public.campaign_registrations;
DROP POLICY IF EXISTS "Users and organizers can view registrations" ON public.campaign_registrations;
DROP POLICY IF EXISTS "Users can insert own registration" ON public.campaign_registrations;
DROP POLICY IF EXISTS "Users can update own registration status" ON public.campaign_registrations;
DROP POLICY IF EXISTS "Staff can manage registrations" ON public.campaign_registrations;

CREATE POLICY "Users and organizers can view registrations"
    ON public.campaign_registrations
    FOR SELECT
    TO authenticated
    USING (
        user_id = auth.uid()
        OR public.is_moderator_or_higher()
        OR EXISTS (
            SELECT 1 FROM public.campaigns c
            WHERE c.id = campaign_registrations.campaign_id
              AND c.organizer_id = auth.uid()
        )
    );

REVOKE ALL ON public.campaign_registrations FROM anon;
GRANT SELECT ON public.campaign_registrations TO authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.campaign_registrations FROM anon, authenticated;

-- -----------------------------------------------------------------------------
-- 12. CERTIFICATES (Owner or Staff Read; Issued/Revoked Exclusively via RPC / service_role)
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Public can view valid certificates for verification" ON public.certificates;
DROP POLICY IF EXISTS "Only organizers and admins can issue certificates" ON public.certificates;
DROP POLICY IF EXISTS "Only organizers and admins can revoke certificates" ON public.certificates;
DROP POLICY IF EXISTS "Users can view own certificates" ON public.certificates;

CREATE POLICY "Users can view own certificates"
    ON public.certificates
    FOR SELECT
    TO authenticated
    USING (
        user_id = auth.uid()
        OR public.is_moderator_or_higher()
    );

REVOKE ALL ON public.certificates FROM anon;
GRANT SELECT ON public.certificates TO authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.certificates FROM anon, authenticated;

-- -----------------------------------------------------------------------------
-- 13. SYSTEM SETTINGS (Public Flags Read-Only; AAL2 Super Admin Full Control)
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
    USING (public.is_super_admin_aal2())
    WITH CHECK (public.is_super_admin_aal2());

REVOKE INSERT, UPDATE, DELETE ON public.system_settings FROM anon;
GRANT SELECT ON public.system_settings TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.system_settings TO authenticated;

-- -----------------------------------------------------------------------------
-- 14. FOUNDER ADMIN PIN VAULT (AAL2 Super Admin Owner-Only; Accessed via RPC)
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Founder PIN vault restricted to super admin with AAL2" ON public.founder_admin_pin;
CREATE POLICY "Founder PIN vault restricted to super admin with AAL2"
    ON public.founder_admin_pin
    FOR ALL
    TO authenticated
    USING (
        public.is_super_admin_aal2()
        AND user_id = auth.uid()
    )
    WITH CHECK (
        public.is_super_admin_aal2()
        AND user_id = auth.uid()
    );

REVOKE ALL ON public.founder_admin_pin FROM anon, authenticated;

-- -----------------------------------------------------------------------------
-- 15. COMMUNITY TREES (Public Read; Owner Write with Anti-Admin-Spoofing Check)
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "community_trees_public_read" ON public.community_trees;
CREATE POLICY "community_trees_public_read"
    ON public.community_trees
    FOR SELECT
    TO anon, authenticated
    USING (TRUE);

DROP POLICY IF EXISTS "community_trees_authenticated_insert" ON public.community_trees;
CREATE POLICY "community_trees_authenticated_insert"
    ON public.community_trees
    FOR INSERT
    TO authenticated
    WITH CHECK (
        auth.uid() = user_id
        AND (is_admin = FALSE OR public.is_admin_or_super())
    );

DROP POLICY IF EXISTS "community_trees_authenticated_update" ON public.community_trees;
CREATE POLICY "community_trees_authenticated_update"
    ON public.community_trees
    FOR UPDATE
    TO authenticated
    USING (auth.uid() = user_id)
    WITH CHECK (
        auth.uid() = user_id
        AND (is_admin = FALSE OR public.is_admin_or_super())
    );

REVOKE INSERT, UPDATE, DELETE ON public.community_trees FROM anon;
GRANT SELECT ON public.community_trees TO anon, authenticated;
GRANT INSERT, UPDATE ON public.community_trees TO authenticated;
REVOKE DELETE ON public.community_trees FROM authenticated;

-- -----------------------------------------------------------------------------
-- 16. PLANT AI USAGE (Own Read Only; Writes Exclusively via Edge Function service_role)
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "plant_ai_usage_own_read" ON public.plant_ai_usage;
CREATE POLICY "plant_ai_usage_own_read"
    ON public.plant_ai_usage
    FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);

REVOKE ALL ON public.plant_ai_usage FROM anon;
GRANT SELECT ON public.plant_ai_usage TO authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.plant_ai_usage FROM anon, authenticated;

-- -----------------------------------------------------------------------------
-- 17. OPTIONAL PHASE 2A TABLES (Guarded via `to_regclass`)
-- -----------------------------------------------------------------------------
DO $$
BEGIN
    IF to_regclass('public.campaign_checkin_codes') IS NOT NULL THEN
        EXECUTE 'ALTER TABLE public.campaign_checkin_codes ENABLE ROW LEVEL SECURITY;';
        EXECUTE 'DROP POLICY IF EXISTS "Checkin codes restricted to organizers" ON public.campaign_checkin_codes;';
        EXECUTE $pol$
            CREATE POLICY "Checkin codes restricted to organizers"
                ON public.campaign_checkin_codes
                FOR SELECT
                TO authenticated
                USING (
                    public.is_moderator_or_higher()
                    OR EXISTS (
                        SELECT 1 FROM public.campaigns c
                        WHERE c.id = campaign_checkin_codes.campaign_id
                          AND c.organizer_id = auth.uid()
                    )
                );
        $pol$;
        EXECUTE 'REVOKE ALL ON public.campaign_checkin_codes FROM anon;';
        EXECUTE 'GRANT SELECT ON public.campaign_checkin_codes TO authenticated;';
        EXECUTE 'REVOKE INSERT, UPDATE, DELETE ON public.campaign_checkin_codes FROM anon, authenticated;';
    END IF;

    IF to_regclass('public.campaign_checkin_attempts') IS NOT NULL THEN
        EXECUTE 'ALTER TABLE public.campaign_checkin_attempts ENABLE ROW LEVEL SECURITY;';
        EXECUTE 'DROP POLICY IF EXISTS "Checkin attempts viewable by organizers" ON public.campaign_checkin_attempts;';
        EXECUTE $pol$
            CREATE POLICY "Checkin attempts viewable by organizers"
                ON public.campaign_checkin_attempts
                FOR SELECT
                TO authenticated
                USING (
                    public.is_moderator_or_higher()
                    OR EXISTS (
                        SELECT 1 FROM public.campaigns c
                        WHERE c.id = campaign_checkin_attempts.campaign_id
                          AND c.organizer_id = auth.uid()
                    )
                );
        $pol$;
        EXECUTE 'REVOKE ALL ON public.campaign_checkin_attempts FROM anon;';
        EXECUTE 'GRANT SELECT ON public.campaign_checkin_attempts TO authenticated;';
        EXECUTE 'REVOKE INSERT, UPDATE, DELETE ON public.campaign_checkin_attempts FROM anon, authenticated;';
    END IF;

    IF to_regclass('public.campaign_audit_logs') IS NOT NULL THEN
        EXECUTE 'ALTER TABLE public.campaign_audit_logs ENABLE ROW LEVEL SECURITY;';
        EXECUTE 'DROP POLICY IF EXISTS "Audit logs viewable by staff and organizers" ON public.campaign_audit_logs;';
        EXECUTE $pol$
            CREATE POLICY "Audit logs viewable by staff and organizers"
                ON public.campaign_audit_logs
                FOR SELECT
                TO authenticated
                USING (
                    public.is_moderator_or_higher()
                    OR EXISTS (
                        SELECT 1 FROM public.campaigns c
                        WHERE c.id = campaign_audit_logs.campaign_id
                          AND c.organizer_id = auth.uid()
                    )
                );
        $pol$;
        EXECUTE 'REVOKE ALL ON public.campaign_audit_logs FROM anon;';
        EXECUTE 'GRANT SELECT ON public.campaign_audit_logs TO authenticated;';
        EXECUTE 'REVOKE INSERT, UPDATE, DELETE ON public.campaign_audit_logs FROM anon, authenticated;';
    END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 18. STORAGE BUCKET & `storage.objects` RLS (`report-evidence-private`)
--     - Private bucket, 5MB limit, strictly image/jpeg, image/png, image/webp
--     - Rejects SVG / HTML extensions and MIME types
--     - Preserves AAL2 staff inspection while allowing owner AAL1 access
--     - Locks DELETE to object owner (within own namespace) or AAL2 super_admin
-- -----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'report-evidence-private',
    'report-evidence-private',
    FALSE,
    5242880, -- 5MB maximum file size
    ARRAY['image/jpeg', 'image/png', 'image/webp']::text[]
)
ON CONFLICT (id) DO UPDATE SET
    public = FALSE,
    file_size_limit = 5242880,
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp']::text[];

DROP POLICY IF EXISTS "Authenticated users can upload report evidence" ON storage.objects;
CREATE POLICY "Authenticated users can upload report evidence"
    ON storage.objects
    FOR INSERT
    TO authenticated
    WITH CHECK (
        bucket_id = 'report-evidence-private'
        AND lower(storage.extension(name)) IN ('jpg', 'jpeg', 'png', 'webp')
        AND lower(name) !~ '\.(svg|svgz|html|htm|xhtml)(\?|$)'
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
        AND (storage.foldername(name))[2] = auth.uid()::text
    );

DROP POLICY IF EXISTS "Authorized users can read report evidence" ON storage.objects;
CREATE POLICY "Authorized users can read report evidence"
    ON storage.objects
    FOR SELECT
    TO authenticated
    USING (
        bucket_id = 'report-evidence-private'
        AND (
            -- Privileged staff inspection strictly requires AAL2
            public.is_moderator_or_higher_aal2()
            OR
            -- Citizen can access their own uploaded namespace at standard assurance (AAL1)
            ((storage.foldername(name))[1] = 'reports' AND (storage.foldername(name))[2] = auth.uid()::text)
            OR
            -- Confirmed report owner
            EXISTS (
                SELECT 1 FROM public.reports r
                WHERE r.reported_by = auth.uid()
                  AND (r.image_before_storage_path = name OR r.image_after_storage_path = name)
            )
        )
    );

DROP POLICY IF EXISTS "Owner or AAL2 super admin can delete report evidence" ON storage.objects;
CREATE POLICY "Owner or AAL2 super admin can delete report evidence"
    ON storage.objects
    FOR DELETE
    TO authenticated
    USING (
        bucket_id = 'report-evidence-private'
        AND (
            public.is_super_admin_aal2()
            OR (
                owner = auth.uid()
                AND (storage.foldername(name))[1] = 'reports'
                AND (storage.foldername(name))[2] = auth.uid()::text
            )
        )
    );

COMMIT;
