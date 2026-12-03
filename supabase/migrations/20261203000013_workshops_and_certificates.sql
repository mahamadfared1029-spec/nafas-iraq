-- =============================================================================
-- NAFAS | نَفَس — Migration 013: Workshops, Academic Certificates & QR Verification
-- Idempotent, SQL Editor & Supabase CLI safe
-- =============================================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. TABLES & RLS
-- -----------------------------------------------------------------------------

-- 1a. public.workshops
CREATE TABLE IF NOT EXISTS public.workshops (
  id VARCHAR(48) PRIMARY KEY,
  title_ar VARCHAR(200) NOT NULL,
  description_ar TEXT,
  delivery_mode VARCHAR(64) NOT NULL DEFAULT 'أونلاين — تليجرام',
  workshop_date DATE NOT NULL,
  duration_label VARCHAR(64) NOT NULL DEFAULT '2 ساعة تدريبية',
  instructors JSONB NOT NULL DEFAULT '[{"name":"أحمد صفاء الدين عزيز","role":"مدرب معتمد","signatureKey":"ahmed_aziz"},{"name":"ملك حيدر عزيز","role":"مدربة معتمدة","signatureKey":"malak_aziz"}]'::jsonb,
  telegram_link TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  template_mode VARCHAR(16) NOT NULL DEFAULT 'academic' CHECK (template_mode IN ('academic', 'canva')),
  template_image_url TEXT,
  template_layout JSONB DEFAULT '{}'::jsonb,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.workshops ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "workshops_public_or_staff_select" ON public.workshops;
CREATE POLICY "workshops_public_or_staff_select"
  ON public.workshops
  FOR SELECT
  TO anon, authenticated
  USING (is_active = TRUE OR public.is_moderator_or_higher_aal2());

DROP POLICY IF EXISTS "workshops_staff_insert" ON public.workshops;
CREATE POLICY "workshops_staff_insert"
  ON public.workshops
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_moderator_or_higher_aal2());

DROP POLICY IF EXISTS "workshops_staff_update" ON public.workshops;
CREATE POLICY "workshops_staff_update"
  ON public.workshops
  FOR UPDATE
  TO authenticated
  USING (public.is_moderator_or_higher_aal2())
  WITH CHECK (public.is_moderator_or_higher_aal2());

DROP POLICY IF EXISTS "workshops_staff_delete" ON public.workshops;
CREATE POLICY "workshops_staff_delete"
  ON public.workshops
  FOR DELETE
  TO authenticated
  USING (public.is_moderator_or_higher_aal2());

-- 1b. public.workshop_access_codes (PRIVATE — never readable by anon/citizens)
CREATE TABLE IF NOT EXISTS public.workshop_access_codes (
  workshop_id VARCHAR(48) PRIMARY KEY REFERENCES public.workshops(id) ON DELETE CASCADE,
  code_hash VARCHAR(128) NOT NULL,
  salt VARCHAR(64) NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  is_locked BOOLEAN NOT NULL DEFAULT FALSE,
  created_by UUID REFERENCES auth.users(id),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.workshop_access_codes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "workshop_access_codes_staff_select" ON public.workshop_access_codes;
CREATE POLICY "workshop_access_codes_staff_select"
  ON public.workshop_access_codes
  FOR SELECT
  TO authenticated
  USING (public.is_moderator_or_higher_aal2());

REVOKE INSERT, UPDATE, DELETE ON public.workshop_access_codes FROM anon, authenticated;

-- 1c. public.workshop_claim_attempts (Rate limiting)
CREATE TABLE IF NOT EXISTS public.workshop_claim_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workshop_id VARCHAR(48) NOT NULL REFERENCES public.workshops(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  attempted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_success BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE INDEX IF NOT EXISTS idx_workshop_claim_attempts_user_time
  ON public.workshop_claim_attempts (user_id, attempted_at DESC);

ALTER TABLE public.workshop_claim_attempts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "workshop_claim_attempts_staff_select" ON public.workshop_claim_attempts;
CREATE POLICY "workshop_claim_attempts_staff_select"
  ON public.workshop_claim_attempts
  FOR SELECT
  TO authenticated
  USING (public.is_moderator_or_higher_aal2());

REVOKE INSERT, UPDATE, DELETE ON public.workshop_claim_attempts FROM anon, authenticated;

-- 1d. public.workshop_certificates (Immutable per-user snapshot)
CREATE TABLE IF NOT EXISTS public.workshop_certificates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  verification_code VARCHAR(40) NOT NULL UNIQUE,
  workshop_id VARCHAR(48) NOT NULL REFERENCES public.workshops(id) ON DELETE RESTRICT,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  participant_name VARCHAR(100) NOT NULL,
  workshop_title VARCHAR(200) NOT NULL,
  delivery_mode VARCHAR(64) NOT NULL,
  duration_label VARCHAR(64) NOT NULL,
  instructors JSONB NOT NULL,
  issue_date DATE NOT NULL DEFAULT CURRENT_DATE,
  digital_seal_hash VARCHAR(64) NOT NULL,
  template_mode VARCHAR(16) NOT NULL DEFAULT 'academic',
  template_image_url TEXT,
  template_layout JSONB DEFAULT '{}'::jsonb,
  is_revoked BOOLEAN NOT NULL DEFAULT FALSE,
  revoked_reason TEXT,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_workshop_cert_user UNIQUE (workshop_id, user_id)
);

ALTER TABLE public.workshop_certificates ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "workshop_certificates_owner_or_staff_select" ON public.workshop_certificates;
CREATE POLICY "workshop_certificates_owner_or_staff_select"
  ON public.workshop_certificates
  FOR SELECT
  TO authenticated
  USING (user_id = auth.uid() OR public.is_moderator_or_higher_aal2());

REVOKE ALL ON public.workshop_certificates FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.workshop_certificates FROM authenticated;

-- -----------------------------------------------------------------------------
-- 2. STORAGE BUCKET (workshop-templates-public)
-- -----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'workshop-templates-public',
  'workshop-templates-public',
  TRUE,
  5242880,
  ARRAY['image/png', 'image/jpeg', 'image/webp']
)
ON CONFLICT (id) DO UPDATE
  SET public = TRUE,
      file_size_limit = 5242880,
      allowed_mime_types = ARRAY['image/png', 'image/jpeg', 'image/webp'];

DROP POLICY IF EXISTS "workshop_templates_public_read" ON storage.objects;
CREATE POLICY "workshop_templates_public_read"
  ON storage.objects
  FOR SELECT
  TO anon, authenticated
  USING (bucket_id = 'workshop-templates-public');

DROP POLICY IF EXISTS "workshop_templates_staff_insert" ON storage.objects;
CREATE POLICY "workshop_templates_staff_insert"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'workshop-templates-public'
    AND public.is_moderator_or_higher_aal2()
    AND LOWER(storage.extension(name)) IN ('png', 'jpg', 'jpeg', 'webp')
  );

DROP POLICY IF EXISTS "workshop_templates_staff_update" ON storage.objects;
CREATE POLICY "workshop_templates_staff_update"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (bucket_id = 'workshop-templates-public' AND public.is_moderator_or_higher_aal2())
  WITH CHECK (bucket_id = 'workshop-templates-public' AND public.is_moderator_or_higher_aal2());

DROP POLICY IF EXISTS "workshop_templates_staff_delete" ON storage.objects;
CREATE POLICY "workshop_templates_staff_delete"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (bucket_id = 'workshop-templates-public' AND public.is_moderator_or_higher_aal2());

-- -----------------------------------------------------------------------------
-- 3. SECURITY DEFINER RPCs
-- -----------------------------------------------------------------------------

-- 3a. Upsert Workshop Access Code (Staff AAL2 only)
CREATE OR REPLACE FUNCTION public.rpc_admin_upsert_workshop_code(
  p_workshop_id VARCHAR,
  p_plain_code TEXT,
  p_valid_hours INT DEFAULT 24
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_norm_code TEXT;
  v_salt TEXT;
  v_hash TEXT;
  v_hours INT;
  v_expires TIMESTAMPTZ;
BEGIN
  IF NOT public.is_moderator_or_higher_aal2() THEN
    RAISE EXCEPTION '403 Forbidden: هذا الإجراء محصور بالطاقم الإداري مع التحقق الثنائي (AAL2).';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.workshops WHERE id = p_workshop_id) THEN
    RAISE EXCEPTION '404 Not Found: الورشة غير موجودة.';
  END IF;

  v_norm_code := UPPER(TRIM(COALESCE(p_plain_code, '')));
  IF char_length(v_norm_code) < 4 THEN
    RAISE EXCEPTION '400 Bad Request: يجب أن يتكون كود الحضور من 4 أحرف أو أرقام على الأقل.';
  END IF;

  v_salt := encode(gen_random_bytes(32), 'hex');
  v_hash := encode(digest(v_salt || ':' || v_norm_code, 'sha256'), 'hex');
  v_hours := LEAST(720, GREATEST(1, COALESCE(p_valid_hours, 24)));
  v_expires := NOW() + (v_hours || ' hours')::INTERVAL;

  INSERT INTO public.workshop_access_codes (
    workshop_id, code_hash, salt, expires_at, is_locked, created_by, updated_at
  )
  VALUES (
    p_workshop_id, v_hash, v_salt, v_expires, FALSE, auth.uid(), NOW()
  )
  ON CONFLICT (workshop_id) DO UPDATE
    SET code_hash = EXCLUDED.code_hash,
        salt = EXCLUDED.salt,
        expires_at = EXCLUDED.expires_at,
        is_locked = FALSE,
        created_by = auth.uid(),
        updated_at = NOW();

  RETURN jsonb_build_object(
    'success', true,
    'workshop_id', p_workshop_id,
    'expires_at', v_expires
  );
END;
$$;

-- 3b. Claim Workshop Certificate (Authenticated non-suspended user, rate-limited)
CREATE OR REPLACE FUNCTION public.rpc_claim_workshop_certificate(
  p_workshop_id VARCHAR,
  p_access_code TEXT,
  p_participant_name TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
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

  -- Check existing certificate first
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

  -- Per-user rate limit: max 5 failed attempts in last 15 minutes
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

  -- Generate unique verification code & digital seal hash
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

-- 3c. Public Exact-Match QR Certificate Verification (Zero enumeration, no PII)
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
  v_cert public.workshop_certificates;
BEGIN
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

-- 3d. Admin Revoke Workshop Certificate (Staff AAL2 only)
CREATE OR REPLACE FUNCTION public.rpc_admin_revoke_workshop_certificate(
  p_certificate_id UUID,
  p_reason TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_clean_reason TEXT;
BEGIN
  IF NOT public.is_moderator_or_higher_aal2() THEN
    RAISE EXCEPTION '403 Forbidden: إلغاء الشهادات محصور بالطاقم الإداري مع التحقق الثنائي (AAL2).';
  END IF;

  v_clean_reason := COALESCE(
    NULLIF(left(regexp_replace(trim(COALESCE(p_reason, '')), '[\x00-\x1F\x7F]', ' ', 'g'), 300), ''),
    'تم إلغاء الشهادة من قِبل الإدارة.'
  );

  UPDATE public.workshop_certificates
  SET is_revoked = TRUE,
      revoked_reason = v_clean_reason,
      revoked_at = NOW()
  WHERE id = p_certificate_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION '404 Not Found: الشهادة المطلوبة غير موجودة.';
  END IF;

  RETURN jsonb_build_object('success', true, 'id', p_certificate_id);
END;
$$;

-- Strict RPC Privileges
REVOKE ALL ON FUNCTION public.rpc_admin_upsert_workshop_code(VARCHAR, TEXT, INT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_admin_upsert_workshop_code(VARCHAR, TEXT, INT) TO authenticated;

REVOKE ALL ON FUNCTION public.rpc_claim_workshop_certificate(VARCHAR, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_claim_workshop_certificate(VARCHAR, TEXT, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.rpc_verify_workshop_certificate(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_verify_workshop_certificate(TEXT) TO anon, authenticated;

REVOKE ALL ON FUNCTION public.rpc_admin_revoke_workshop_certificate(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_admin_revoke_workshop_certificate(UUID, TEXT) TO authenticated;

COMMIT;
