-- ============================================================================
-- Migration: 20261203000015_community_trees_global_and_moderation.sql
-- Purpose:
--   1. Authoritatively set community_trees.is_admin via server trigger so
--      nobody can spoof admin status and regular users never fail RLS.
--   2. Ensure global public SELECT (anon + authenticated), user INSERT/UPDATE,
--      and AAL2 moderator+ DELETE on public.community_trees.
--   3. Add SECURITY DEFINER RPC rpc_admin_delete_community_tree(UUID) with
--      audit logging to public.admin_audit_logs.
-- Safe for both Supabase CLI and SQL Editor (idempotent).
-- ============================================================================

ALTER TABLE public.community_trees ENABLE ROW LEVEL SECURITY;

-- 1. Server-authoritative trigger for is_admin
CREATE OR REPLACE FUNCTION public.trg_fn_community_trees_set_admin()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  NEW.is_admin := COALESCE(public.is_admin_or_super(), FALSE);
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_community_trees_set_admin ON public.community_trees;
CREATE TRIGGER trg_community_trees_set_admin
  BEFORE INSERT OR UPDATE ON public.community_trees
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_fn_community_trees_set_admin();

-- 2. RLS Policies & Grants on public.community_trees
DROP POLICY IF EXISTS "community_trees_select_public" ON public.community_trees;
DROP POLICY IF EXISTS "community_trees_public_select" ON public.community_trees;
DROP POLICY IF EXISTS "Anyone can view community trees" ON public.community_trees;
CREATE POLICY "community_trees_select_public"
  ON public.community_trees
  FOR SELECT
  TO anon, authenticated
  USING (TRUE);

DROP POLICY IF EXISTS "community_trees_insert_own" ON public.community_trees;
DROP POLICY IF EXISTS "Authenticated users can plant own tree" ON public.community_trees;
CREATE POLICY "community_trees_insert_own"
  ON public.community_trees
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "community_trees_update_own" ON public.community_trees;
DROP POLICY IF EXISTS "Authenticated users can update own tree" ON public.community_trees;
CREATE POLICY "community_trees_update_own"
  ON public.community_trees
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "community_trees_delete_moderator_aal2" ON public.community_trees;
DROP POLICY IF EXISTS "Moderators can delete community trees" ON public.community_trees;
CREATE POLICY "community_trees_delete_moderator_aal2"
  ON public.community_trees
  FOR DELETE
  TO authenticated
  USING (public.is_moderator_or_higher_aal2());

GRANT SELECT ON public.community_trees TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.community_trees TO authenticated;

-- 3. Admin/Moderator Delete RPC with Audit Log
CREATE OR REPLACE FUNCTION public.rpc_admin_delete_community_tree(p_tree_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_deleted RECORD;
BEGIN
  IF NOT public.is_moderator_or_higher_aal2() THEN
    RAISE EXCEPTION 'Unauthorized: requires moderator or higher role with AAL2 MFA';
  END IF;

  DELETE FROM public.community_trees
  WHERE id = p_tree_id
  RETURNING id, user_id, author_name, governorate_id, tree_type, message
  INTO v_deleted;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'الشجرة المطلوبة غير موجودة أو تم حذفها مسبقاً.';
  END IF;

  INSERT INTO public.admin_audit_logs (
    actor_id,
    action,
    target_id,
    details
  )
  VALUES (
    auth.uid(),
    'DELETE_COMMUNITY_TREE',
    p_tree_id::TEXT,
    jsonb_build_object(
      'tree_id', v_deleted.id,
      'owner_user_id', v_deleted.user_id,
      'author_name', v_deleted.author_name,
      'governorate_id', v_deleted.governorate_id,
      'tree_type', v_deleted.tree_type,
      'message', v_deleted.message
    )
  );

  RETURN jsonb_build_object(
    'deleted', TRUE,
    'id', v_deleted.id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_admin_delete_community_tree(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_admin_delete_community_tree(UUID) TO authenticated;
