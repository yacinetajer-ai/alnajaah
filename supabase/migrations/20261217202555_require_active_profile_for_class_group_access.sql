-- Prevent deactivated or demoted accounts from retaining class-group access through SECURITY DEFINER helpers.
CREATE OR REPLACE FUNCTION public.can_manage_class_group(p_group_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.class_groups g
    JOIN public.profiles p ON p.id = auth.uid()
    WHERE g.id = p_group_id
      AND p.is_active = true
      AND (
        (g.teacher_id = p.id AND p.role IN ('teacher', 'institution_admin'))
        OR p.role = 'super_admin'
        OR (p.role = 'institution_admin' AND g.institution_id = p.institution_id)
      )
  );
$function$;

CREATE OR REPLACE FUNCTION public.is_class_group_member(p_group_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.is_active = true
      AND (
        p.role = 'super_admin'
        OR EXISTS (
          SELECT 1
          FROM public.class_groups g
          WHERE g.id = p_group_id
            AND g.is_active = true
            AND (
              (p.role = 'institution_admin' AND g.institution_id = p.institution_id)
              OR EXISTS (
                SELECT 1
                FROM public.class_group_members m
                WHERE m.group_id = g.id
                  AND m.user_id = p.id
              )
            )
        )
      )
  );
$function$;

REVOKE ALL ON FUNCTION public.can_manage_class_group(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_manage_class_group(uuid) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.is_class_group_member(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_class_group_member(uuid) TO authenticated, service_role;
