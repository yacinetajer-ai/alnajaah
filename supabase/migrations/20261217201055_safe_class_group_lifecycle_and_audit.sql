-- Create a class group and its creator membership atomically.
CREATE OR REPLACE FUNCTION public.create_class_group(
  p_name text,
  p_subject_id uuid,
  p_academic_year text
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  v_profile public.profiles%rowtype;
  v_group_id uuid;
  v_name text;
  v_year text;
BEGIN
  SELECT * INTO v_profile
  FROM public.profiles
  WHERE id = auth.uid() AND is_active = true;
  IF NOT FOUND THEN RAISE EXCEPTION 'active profile required'; END IF;
  IF v_profile.role NOT IN ('teacher','institution_admin','super_admin') THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  IF v_profile.institution_id IS NULL THEN
    RAISE EXCEPTION 'institution required';
  END IF;
  v_name := regexp_replace(btrim(normalize(coalesce(p_name,''), NFKC)), '[[:space:]]+', ' ', 'g');
  v_year := btrim(coalesce(p_academic_year,''));
  IF length(v_name) < 2 OR length(v_name) > 80 THEN RAISE EXCEPTION 'invalid group name'; END IF;
  IF v_year !~ '^[0-9]{4}-[0-9]{4}$' THEN RAISE EXCEPTION 'invalid academic year'; END IF;
  IF p_subject_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.subjects WHERE id=p_subject_id AND is_active=true
  ) THEN RAISE EXCEPTION 'invalid or inactive subject'; END IF;
  INSERT INTO public.class_groups(name,subject_id,academic_year,institution_id,teacher_id)
  VALUES (v_name,p_subject_id,v_year,v_profile.institution_id,auth.uid())
  RETURNING id INTO v_group_id;
  INSERT INTO public.class_group_members(group_id,user_id,member_role)
  VALUES (v_group_id,auth.uid(),'teacher');
  INSERT INTO public.audit_logs(actor_id,action,entity_type,entity_id,details)
  VALUES (auth.uid(),'class_group_created','class_group',v_group_id::text,
    jsonb_build_object('name',v_name,'academic_year',v_year,'subject_id',p_subject_id));
  RETURN v_group_id;
END;
$function$;

-- Deactivate instead of deleting group messages, memberships and files.
CREATE OR REPLACE FUNCTION public.deactivate_class_group(p_group_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  v_group public.class_groups%rowtype;
BEGIN
  IF NOT public.can_manage_class_group(p_group_id) THEN RAISE EXCEPTION 'forbidden'; END IF;
  SELECT * INTO v_group FROM public.class_groups WHERE id=p_group_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'group not found'; END IF;
  IF NOT v_group.is_active THEN RETURN false; END IF;
  UPDATE public.class_groups SET is_active=false,updated_at=now() WHERE id=p_group_id;
  INSERT INTO public.audit_logs(actor_id,action,entity_type,entity_id,details)
  VALUES (auth.uid(),'class_group_deactivated','class_group',p_group_id::text,
    jsonb_build_object('name',v_group.name,'academic_year',v_group.academic_year));
  RETURN true;
END;
$function$;

-- Members lose access to messages/files when a group is deactivated.
CREATE OR REPLACE FUNCTION public.is_class_group_member(p_group_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public'
AS $function$
  SELECT public.is_super_admin() OR EXISTS (
    SELECT 1
    FROM public.class_groups g
    WHERE g.id=p_group_id
      AND g.is_active=true
      AND (
        (public.current_profile_role()='institution_admin'
          AND g.institution_id=public.current_institution_id())
        OR EXISTS (
          SELECT 1 FROM public.class_group_members m
          WHERE m.group_id=g.id AND m.user_id=auth.uid()
        )
      )
  )
$function$;

REVOKE ALL ON FUNCTION public.create_class_group(text,uuid,text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.deactivate_class_group(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_class_group(text,uuid,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.deactivate_class_group(uuid) TO authenticated;

-- Rollback guidance: restore the previous is_class_group_member definition
-- and drop the two new RPCs after restoring the original direct-write UI.
