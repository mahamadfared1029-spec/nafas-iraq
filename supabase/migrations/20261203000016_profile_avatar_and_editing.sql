-- =============================================================================
-- NAFAS | نَفَس — MIGRATION 016: Profile Avatar Storage & Safe Profile Editing
-- Target: PostgreSQL 15+ / Supabase (Idempotent)
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. ADD `avatar_url` TO `public.profiles`
-- -----------------------------------------------------------------------------
ALTER TABLE public.profiles
    ADD COLUMN IF NOT EXISTS avatar_url TEXT;

-- -----------------------------------------------------------------------------
-- 2. STORAGE BUCKET: `profile-avatars` (Public Read, 2MB, JPEG/PNG/WebP)
-- -----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'profile-avatars',
    'profile-avatars',
    TRUE,
    2097152, -- 2MB maximum file size
    ARRAY['image/jpeg', 'image/png', 'image/webp']::text[]
)
ON CONFLICT (id) DO UPDATE SET
    name = EXCLUDED.name,
    public = TRUE,
    file_size_limit = 2097152,
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp']::text[];

-- -----------------------------------------------------------------------------
-- 3. `storage.objects` RLS FOR `profile-avatars` (Strict Per-User Path Ownership)
--    Object path convention: `<auth.uid()>/<filename>.(jpg|jpeg|png|webp)`
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "profile_avatars_public_read" ON storage.objects;
CREATE POLICY "profile_avatars_public_read"
    ON storage.objects
    FOR SELECT
    TO anon, authenticated
    USING (bucket_id = 'profile-avatars');

DROP POLICY IF EXISTS "profile_avatars_owner_insert" ON storage.objects;
CREATE POLICY "profile_avatars_owner_insert"
    ON storage.objects
    FOR INSERT
    TO authenticated
    WITH CHECK (
        bucket_id = 'profile-avatars'
        AND (storage.foldername(name))[1] = auth.uid()::text
        AND lower(storage.extension(name)) IN ('jpg', 'jpeg', 'png', 'webp')
        AND lower(name) !~ '\.(svg|svgz|html|htm|xhtml)(\?|$)'
    );

DROP POLICY IF EXISTS "profile_avatars_owner_update" ON storage.objects;
CREATE POLICY "profile_avatars_owner_update"
    ON storage.objects
    FOR UPDATE
    TO authenticated
    USING (
        bucket_id = 'profile-avatars'
        AND (storage.foldername(name))[1] = auth.uid()::text
    )
    WITH CHECK (
        bucket_id = 'profile-avatars'
        AND (storage.foldername(name))[1] = auth.uid()::text
        AND lower(storage.extension(name)) IN ('jpg', 'jpeg', 'png', 'webp')
        AND lower(name) !~ '\.(svg|svgz|html|htm|xhtml)(\?|$)'
    );

DROP POLICY IF EXISTS "profile_avatars_owner_or_staff_delete" ON storage.objects;
CREATE POLICY "profile_avatars_owner_or_staff_delete"
    ON storage.objects
    FOR DELETE
    TO authenticated
    USING (
        bucket_id = 'profile-avatars'
        AND (
            (storage.foldername(name))[1] = auth.uid()::text
            OR public.is_moderator_or_higher_aal2()
        )
    );

-- -----------------------------------------------------------------------------
-- 4. `public.profiles` SELF-UPDATE POLICY & PRIVILEGED-FIELD PROTECTION TRIGGER
--    Actual schema columns on `public.profiles`:
--      safe user-editable: `full_name`, `governorate_id`, `avatar_url`
--      protected: `role`, `is_verified_volunteer`, `is_suspended`, `points`
-- -----------------------------------------------------------------------------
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

CREATE OR REPLACE FUNCTION public.trg_fn_protect_profile_privileged_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
    -- Allow migrations, service_role, SECURITY DEFINER RPCs, and verified staff
    IF current_user IN ('postgres', 'supabase_admin', 'service_role')
       OR auth.uid() IS NULL
       OR COALESCE(auth.jwt() ->> 'role', '') = 'service_role'
       OR public.is_moderator_or_higher_aal2()
       OR public.is_admin_or_super() THEN
        RETURN NEW;
    END IF;

    IF NEW.role IS DISTINCT FROM OLD.role
       OR NEW.is_verified_volunteer IS DISTINCT FROM OLD.is_verified_volunteer
       OR NEW.is_suspended IS DISTINCT FROM OLD.is_suspended
       OR NEW.points IS DISTINCT FROM OLD.points THEN
        RAISE EXCEPTION 'Forbidden: non-staff users cannot modify protected profile fields (role, is_verified_volunteer, is_suspended, points).'
            USING ERRCODE = '42501';
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_profile_privileged_fields ON public.profiles;
CREATE TRIGGER trg_protect_profile_privileged_fields
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW
    EXECUTE FUNCTION public.trg_fn_protect_profile_privileged_fields();

COMMIT;
