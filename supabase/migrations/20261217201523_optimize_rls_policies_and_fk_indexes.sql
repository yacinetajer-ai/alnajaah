-- Evaluate caller identity and stable role/institution helpers once per
-- statement instead of once per candidate row in RLS expressions.
DO $$
DECLARE r record; v_using text; v_check text;
BEGIN
  FOR r IN
    SELECT n.nspname,c.relname,p.polname,
           pg_get_expr(p.polqual,p.polrelid) AS using_expr,
           pg_get_expr(p.polwithcheck,p.polrelid) AS check_expr
    FROM pg_policy p
    JOIN pg_class c ON c.oid=p.polrelid
    JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='public'
      AND p.polname = ANY (ARRAY[
        'users read own enrollments','users manage own enrollments',
        'users manage own progress','users manage own favorites',
        'read published global or tenant lessons','teachers create tenant lessons',
        'scoped lesson updates','read own or scoped profiles','profiles_update_own_name',
        'notifications_update_own','notifications_read_own',
        'class_groups_insert_teacher','class_group_members_read',
        'class_messages_send_member','class_messages_edit_own'
      ])
  LOOP
    v_using:=r.using_expr;
    v_check:=r.check_expr;
    IF v_using IS NOT NULL THEN
      v_using:=replace(v_using,'auth.uid()','(select auth.uid())');
      v_using:=replace(v_using,'current_profile_role()','(select public.current_profile_role())');
      v_using:=replace(v_using,'current_institution_id()','(select public.current_institution_id())');
      v_using:=replace(v_using,'is_super_admin()','(select public.is_super_admin())');
    END IF;
    IF v_check IS NOT NULL THEN
      v_check:=replace(v_check,'auth.uid()','(select auth.uid())');
      v_check:=replace(v_check,'current_profile_role()','(select public.current_profile_role())');
      v_check:=replace(v_check,'current_institution_id()','(select public.current_institution_id())');
      v_check:=replace(v_check,'is_super_admin()','(select public.is_super_admin())');
    END IF;
    IF v_using IS NOT NULL AND v_check IS NOT NULL THEN
      EXECUTE format('ALTER POLICY %I ON %I.%I USING (%s) WITH CHECK (%s)',r.polname,r.nspname,r.relname,v_using,v_check);
    ELSIF v_using IS NOT NULL THEN
      EXECUTE format('ALTER POLICY %I ON %I.%I USING (%s)',r.polname,r.nspname,r.relname,v_using);
    ELSIF v_check IS NOT NULL THEN
      EXECUTE format('ALTER POLICY %I ON %I.%I WITH CHECK (%s)',r.polname,r.nspname,r.relname,v_check);
    END IF;
  END LOOP;
END $$;

-- This SELECT policy duplicated the broader "read own or scoped profiles"
-- policy; removing it does not broaden or reduce access.
DROP POLICY IF EXISTS profiles_read_scoped ON public.profiles;

-- Cover foreign-key columns used in joins and parent-row updates/deletes.
CREATE INDEX IF NOT EXISTS idx_ai_conversation_messages_user_id ON public.ai_conversation_messages(user_id);
CREATE INDEX IF NOT EXISTS idx_ai_provider_configs_created_by ON public.ai_provider_configs(created_by);
CREATE INDEX IF NOT EXISTS idx_class_groups_subject_id ON public.class_groups(subject_id);
CREATE INDEX IF NOT EXISTS idx_class_groups_teacher_id ON public.class_groups(teacher_id);
CREATE INDEX IF NOT EXISTS idx_class_messages_sender_id ON public.class_messages(sender_id);

-- Rollback: restore the prior policy expressions and recreate
-- profiles_read_scoped if a future verified access model requires it;
-- the indexes may be dropped individually if proven unused.
