-- =============================================================================
-- NAFAS | نَفَس — Migration 030: Strict One-Certificate-Per-Person & Secret Lock
-- Idempotent, SQL Editor & Supabase CLI safe
-- =============================================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. ADD recipient_email SNAPSHOT & DEDUPLICATE SAFELY
-- -----------------------------------------------------------------------------
ALTER TABLE public.workshop_certificates
  ADD COLUMN IF NOT EXISTS recipient_email TEXT;

-- Backfill normalized email from auth.users where user_id is present
UPDATE public.workshop_certificates wc
SET recipient_email = LOWER(TRIM(u.email))
FROM auth.users u
WHERE wc.user_id = u.id
  AND (wc.recipient_email IS NULL OR TRIM(wc.recipient_email) = '')
  AND u.email IS NOT NULL;

-- Safely remove any accidental duplicate (workshop_id, user_id) rows, keeping earliest
DELETE FROM public.workshop_certificates a
USING public.workshop_certificates b
WHERE a.workshop_id = b.workshop_id
  AND a.user_id IS NOT NULL
  AND a.user_id = b.user_id
  AND (a.created_at > b.created_at OR (a.created_at = b.created_at AND a.id > b.id));

-- Safely remove any accidental duplicate (workshop_id, LOWER(TRIM(recipient_email))) rows
DELETE FROM public.workshop_certificates a
USING public.workshop_certificates b
WHERE a.workshop_id = b.workshop_id
  AND a.recipient_email IS NOT NULL
  AND TRIM(a.recipient_email) <> ''
  AND b.recipient_email IS NOT NULL
  AND LOWER(TRIM(a.recipient_email)) = LOWER(TRIM(b.recipient_email))
  AND (a.created_at > b.created_at OR (a.created_at = b.created_at AND a.id > b.id));

-- Unique partial indexes (preserves admin batch certificates where user_id IS NULL)
CREATE UNIQUE INDEX IF NOT EXISTS idx_uq_workshop_cert_user
  ON public.workshop_certificates (workshop_id, user_id)
  WHERE user_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_uq_workshop_cert_email
  ON public.workshop_certificates (workshop_id, LOWER(TRIM(recipient_email)))
  WHERE recipient_email IS NOT NULL AND TRIM(recipient_email) <> '';

-- -----------------------------------------------------------------------------
-- 2. LOCK DIRECT CLIENT MUTATIONS & HIDE ACCESS CODES STRICTLY
-- -----------------------------------------------------------------------------
ALTER TABLE public.workshop_access_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workshop_certificates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workshop_claim_attempts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "workshop_access_codes_staff_select" ON public.workshop_access_codes;
CREATE POLICY "workshop_access_codes_staff_select"
  ON public.workshop_access_codes
  FOR SELECT
  TO authenticated
  USING (public.is_moderator_or_higher_aal2());

REVOKE ALL ON public.workshop_access_codes FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.workshop_access_codes FROM authenticated;

REVOKE ALL ON public.workshop_certificates FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.workshop_certificates FROM authenticated;

REVOKE ALL ON public.workshop_claim_attempts FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.workshop_claim_attempts FROM authenticated;

-- -----------------------------------------------------------------------------
-- 3. HARDENED SERVER-SIDE CLAIM RPC (1 CERTIFICATE PER PERSON PER WORKSHOP)
-- -----------------------------------------------------------------------------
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
  v_email TEXT;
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

  SELECT LOWER(TRIM(COALESCE(email, ''))) INTO v_email
  FROM auth.users
  WHERE id = v_uid;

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

  -- STRICT ONE-CERTIFICATE-PER-PERSON CHECK (by user_id OR normalized email)
  SELECT * INTO v_existing
  FROM public.workshop_certificates
  WHERE workshop_id = p_workshop_id
    AND (
      user_id = v_uid
      OR (v_email <> '' AND LOWER(TRIM(COALESCE(recipient_email, ''))) = v_email)
    )
  ORDER BY created_at ASC
  LIMIT 1;

  IF FOUND THEN
    RETURN jsonb_build_object(
      'success', true,
      'already_issued', true,
      'message', 'لقد قمت بإصدار شهادتك لهذه الورشة مسبقاً — يُسمح بشهادة واحدة فقط لكل مشارك',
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
    recipient_email,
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
    NULLIF(v_email, ''),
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

REVOKE ALL ON FUNCTION public.rpc_claim_workshop_certificate(VARCHAR, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_claim_workshop_certificate(VARCHAR, TEXT, TEXT) TO authenticated;

COMMIT;
