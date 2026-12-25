create or replace function public.is_class_group_member(p_group_id uuid)
returns boolean language sql stable security definer set search_path=public
as $$
 select public.is_super_admin() or exists(
  select 1 from public.class_groups g
  where g.id=p_group_id and public.current_profile_role()='institution_admin'
    and g.institution_id=public.current_institution_id()
 ) or exists(
  select 1 from public.class_group_members m where m.group_id=p_group_id and m.user_id=auth.uid()
 )
$$;
