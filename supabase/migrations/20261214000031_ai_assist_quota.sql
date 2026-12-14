BEGIN;

-- Daily per-user per-feature quota table for Gemini AI Assist features
CREATE TABLE IF NOT EXISTS public.ai_assist_usage (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  feature TEXT NOT NULL CHECK (feature IN ('report_photo_triage', 'translate', 'voice_report')),
  usage_date DATE NOT NULL DEFAULT (now() AT TIME ZONE 'utc')::date,
  request_count INTEGER NOT NULL DEFAULT 0 CHECK (request_count >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, feature, usage_date)
);

ALTER TABLE public.ai_assist_usage ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "ai_assist_usage_own_read" ON public.ai_assist_usage;
CREATE POLICY "ai_assist_usage_own_read"
  ON public.ai_assist_usage
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.rpc_consume_ai_assist_quota(
  p_user_id UUID,
  p_feature TEXT,
  p_usage_date DATE,
  p_daily_limit INT DEFAULT 10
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

  INSERT INTO public.ai_assist_usage (user_id, feature, usage_date, request_count, updated_at)
  VALUES (p_user_id, p_feature, p_usage_date, 1, now())
  ON CONFLICT (user_id, feature, usage_date) DO UPDATE
    SET request_count = public.ai_assist_usage.request_count + 1,
        updated_at = now()
    WHERE public.ai_assist_usage.request_count < p_daily_limit
  RETURNING request_count INTO v_count;

  IF NOT FOUND THEN
    SELECT request_count INTO v_count
    FROM public.ai_assist_usage
    WHERE user_id = p_user_id
      AND feature = p_feature
      AND usage_date = p_usage_date;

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

CREATE OR REPLACE FUNCTION public.rpc_refund_ai_assist_quota(
  p_user_id UUID,
  p_feature TEXT,
  p_usage_date DATE
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  UPDATE public.ai_assist_usage
  SET request_count = GREATEST(0, request_count - 1),
      updated_at = now()
  WHERE user_id = p_user_id
    AND feature = p_feature
    AND usage_date = p_usage_date;
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_consume_ai_assist_quota(UUID, TEXT, DATE, INT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_consume_ai_assist_quota(UUID, TEXT, DATE, INT) TO service_role;

REVOKE ALL ON FUNCTION public.rpc_refund_ai_assist_quota(UUID, TEXT, DATE) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_refund_ai_assist_quota(UUID, TEXT, DATE) TO service_role;

COMMIT;
