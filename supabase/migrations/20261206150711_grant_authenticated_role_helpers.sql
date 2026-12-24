grant execute on function public.can_manage_class_group(uuid) to authenticated;
grant execute on function public.current_institution_id() to authenticated;
grant execute on function public.current_profile_role() to authenticated;
grant execute on function public.is_class_group_member(uuid) to authenticated;
grant execute on function public.is_super_admin() to authenticated;
grant execute on function public.institution_admin_assign_profile(uuid,text,boolean) to authenticated;
grant execute on function public.admin_set_profile(uuid,text,uuid,boolean) to authenticated;
grant execute on function public.join_class_group(text) to authenticated;
