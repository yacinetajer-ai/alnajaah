-- Restore an inactive class group without deleting its messages or memberships.
CREATE OR REPLACE FUNCTION public.reactivate_class_group(p_group_id uuid)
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
  IF v_group.is_active THEN RETURN false; END IF;
  UPDATE public.class_groups SET is_active=true,updated_at=now() WHERE id=p_group_id;
  INSERT INTO public.audit_logs(actor_id,action,entity_type,entity_id,details)
  VALUES (auth.uid(),'class_group_reactivated','class_group',p_group_id::text,
    jsonb_build_object('name',v_group.name,'academic_year',v_group.academic_year));
  RETURN true;
END;
$function$;
REVOKE ALL ON FUNCTION public.reactivate_class_group(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reactivate_class_group(uuid) TO authenticated;

-- Rollback: DROP FUNCTION public.reactivate_class_group(uuid);
