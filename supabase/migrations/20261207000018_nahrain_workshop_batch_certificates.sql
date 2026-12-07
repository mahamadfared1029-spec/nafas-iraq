-- =============================================================================
-- NAFAS | نَفَس — MIGRATION 018: Al-Nahrain University Workshop & Batch Certificates
-- Target: PostgreSQL 15+ / Supabase (Idempotent, SQL Editor & CLI safe)
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. ALLOW ADMIN-ISSUED PAPER-ATTENDANCE CERTIFICATES (user_id NULLABLE)
-- -----------------------------------------------------------------------------
ALTER TABLE public.workshop_certificates
  ALTER COLUMN user_id DROP NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_uq_workshop_cert_manual_name
  ON public.workshop_certificates (workshop_id, participant_name)
  WHERE user_id IS NULL;

-- -----------------------------------------------------------------------------
-- 2. ADMIN BATCH ISSUANCE RPC (SECURITY DEFINER, AAL2 STAFF ONLY)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rpc_admin_batch_issue_workshop_certificates(
  p_workshop_id VARCHAR,
  p_participant_names TEXT[]
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_workshop public.workshops%ROWTYPE;
  v_raw_name TEXT;
  v_clean_name TEXT;
  v_existing public.workshop_certificates%ROWTYPE;
  v_ver_code TEXT;
  v_seal_hash TEXT;
  v_inserted public.workshop_certificates%ROWTYPE;
  v_results JSONB := '[]'::jsonb;
BEGIN
  IF NOT public.is_moderator_or_higher_aal2() THEN
    RAISE EXCEPTION '403 Forbidden: إصدار الشهادات الجماعي محصور بالطاقم الإداري مع التحقق الثنائي (AAL2).';
  END IF;

  SELECT * INTO v_workshop
  FROM public.workshops
  WHERE id = p_workshop_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION '404 Not Found: الورشة المطلوبة غير موجودة.';
  END IF;

  IF p_participant_names IS NULL OR array_length(p_participant_names, 1) IS NULL THEN
    RETURN jsonb_build_object('success', true, 'count', 0, 'certificates', '[]'::jsonb);
  END IF;

  FOREACH v_raw_name IN ARRAY p_participant_names
  LOOP
    v_clean_name := regexp_replace(trim(COALESCE(v_raw_name, '')), '[\x00-\x1F\x7F<>`]', ' ', 'g');
    v_clean_name := regexp_replace(v_clean_name, '\s+', ' ', 'g');

    IF char_length(v_clean_name) < 3 OR char_length(v_clean_name) > 100 THEN
      CONTINUE;
    END IF;

    SELECT * INTO v_existing
    FROM public.workshop_certificates
    WHERE workshop_id = p_workshop_id
      AND participant_name = v_clean_name
    LIMIT 1;

    IF FOUND THEN
      v_results := v_results || jsonb_build_array(row_to_json(v_existing));
      CONTINUE;
    END IF;

    v_ver_code := 'NFS-WSH-' || TO_CHAR(v_workshop.workshop_date, 'YYYY') || '-' ||
      UPPER(SUBSTRING(encode(gen_random_bytes(5), 'hex') FROM 1 FOR 8));
    v_seal_hash := '0x' || SUBSTRING(
      encode(digest(v_ver_code || ':' || v_clean_name || ':' || p_workshop_id || ':' || clock_timestamp()::text, 'sha256'), 'hex')
      FROM 1 FOR 16
    );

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
      NULL,
      v_clean_name,
      v_workshop.title_ar,
      v_workshop.delivery_mode,
      v_workshop.duration_label,
      v_workshop.instructors,
      v_workshop.workshop_date,
      v_seal_hash,
      v_workshop.template_mode,
      v_workshop.template_image_url,
      COALESCE(v_workshop.template_layout, '{}'::jsonb)
    )
    RETURNING * INTO v_inserted;

    v_results := v_results || jsonb_build_array(row_to_json(v_inserted));
  END LOOP;

  RETURN jsonb_build_object(
    'success', true,
    'count', jsonb_array_length(v_results),
    'certificates', v_results
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_admin_batch_issue_workshop_certificates(VARCHAR, TEXT[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_admin_batch_issue_workshop_certificates(VARCHAR, TEXT[]) TO authenticated;

-- -----------------------------------------------------------------------------
-- 3. UPSERT TODAY'S WORKSHOP (2026-12-07 — AL-NAHRAIN UNIVERSITY)
-- -----------------------------------------------------------------------------
INSERT INTO public.workshops (
  id,
  title_ar,
  description_ar,
  delivery_mode,
  workshop_date,
  duration_label,
  instructors,
  telegram_link,
  is_active,
  template_mode
)
VALUES (
  'WSH-2026-NAHRAIN-1207',
  'بيئة العراق — مع شرح تطبيقي لرصد المشكلات البيئية والإبلاغ عنها',
  'برعاية الأستاذ الدكتورة نغم حسين نعمة عميد كلية اقتصاديات الأعمال - جامعة النهرين، وبالتعاون مع مؤسسة نَفَس للبيئة الاجتماعية: تتحدث الورشة عن واقع البيئة في العراق وأبرز المشكلات التي تعاني منها وما نحتاج إلى معالجته، ونشرح كيف نساهم في تطويرها ومتابعتها وتحويلها إلى حملات تطوعية.',
  'حضوري — كلية اقتصاديات الأعمال / جامعة النهرين',
  DATE '2026-12-07',
  '2 ساعة تدريبية',
  '[{"name":"أحمد صفاء الدين عزيز","role":"مدرب ومحاضر معتمد","signatureKey":"ahmed_aziz"},{"name":"ملك حيدر عزيز","role":"مدربة ومحاضرة معتمدة","signatureKey":"malak_aziz"}]'::jsonb,
  NULL,
  TRUE,
  'academic'
)
ON CONFLICT (id) DO UPDATE SET
  title_ar = EXCLUDED.title_ar,
  description_ar = EXCLUDED.description_ar,
  delivery_mode = EXCLUDED.delivery_mode,
  workshop_date = EXCLUDED.workshop_date,
  duration_label = EXCLUDED.duration_label,
  instructors = EXCLUDED.instructors,
  is_active = TRUE,
  template_mode = 'academic',
  updated_at = NOW();

-- -----------------------------------------------------------------------------
-- 4. ISSUE ALL 17 OFFICIAL QR-VERIFIED CERTIFICATES (IDEMPOTENT)
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_names CONSTANT TEXT[] := ARRAY[
    'نور الهدى أحمد',
    'مسار أحمد عيسى',
    'تبارك علي شهيب',
    'فرح سعدي جبار',
    'يارا نوفل حسين',
    'زهراء سعد عبد الصاحب',
    'عسل فارس محمد صادق',
    'أديان سعد محسن',
    'نبأ ضياء علي',
    'علي إبراهيم صغير',
    'سجاد فاضل عباس',
    'نبأ سعد أبو الهيل',
    'ورود كامل محمد',
    'حوراء حيدر نوري',
    'رقية إحسان علي',
    'محمد جلال فخري',
    'م. د. نجاة حميد صمد'
  ];
  v_workshop public.workshops%ROWTYPE;
  v_name TEXT;
  v_ver_code TEXT;
  v_seal_hash TEXT;
BEGIN
  SELECT * INTO v_workshop
  FROM public.workshops
  WHERE id = 'WSH-2026-NAHRAIN-1207';

  FOREACH v_name IN ARRAY v_names
  LOOP
    IF NOT EXISTS (
      SELECT 1
      FROM public.workshop_certificates
      WHERE workshop_id = 'WSH-2026-NAHRAIN-1207'
        AND participant_name = v_name
    ) THEN
      v_ver_code := 'NFS-WSH-2026-' || UPPER(SUBSTRING(encode(extensions.gen_random_bytes(5), 'hex') FROM 1 FOR 8));
      v_seal_hash := '0x' || SUBSTRING(
        encode(extensions.digest(v_ver_code || ':' || v_name || ':WSH-2026-NAHRAIN-1207:' || clock_timestamp()::text, 'sha256'), 'hex')
        FROM 1 FOR 16
      );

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
        'WSH-2026-NAHRAIN-1207',
        NULL,
        v_name,
        v_workshop.title_ar,
        v_workshop.delivery_mode,
        v_workshop.duration_label,
        v_workshop.instructors,
        DATE '2026-12-07',
        v_seal_hash,
        v_workshop.template_mode,
        v_workshop.template_image_url,
        COALESCE(v_workshop.template_layout, '{}'::jsonb)
      );
    END IF;
  END LOOP;
END
$$;
