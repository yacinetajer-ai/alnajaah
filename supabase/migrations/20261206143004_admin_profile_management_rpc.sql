create or replace function public.admin_set_profile(
 p_user_id uuid,
 p_role text,
 p_institution_id uuid default null,
 p_is_active boolean default true
)
returns void
language plpgsql
security definer
set search_path=public
as $$
begin
 if not public.is_super_admin() then
  raise exception 'forbidden';
 end if;
 if p_role not in ('super_admin','institution_admin','teacher','student') then
  raise exception 'invalid role';
 end if;
 if p_role='super_admin' and p_institution_id is not null then
  raise exception 'super_admin must be global';
 end if;
 update public.profiles
 set role=p_role,
     institution_id=p_institution_id,
     is_active=p_is_active,
     updated_at=now()
 where id=p_user_id;
 if not found then
  raise exception 'profile not found';
 end if;
 insert into public.audit_logs(actor_id,action,entity_type,entity_id,details)
 values(auth.uid(),'profile_role_changed','profile',p_user_id::text,
 jsonb_build_object('role',p_role,'institution_id',p_institution_id,'is_active',p_is_active));
end;
$$;
revoke all on function public.admin_set_profile(uuid,text,uuid,boolean) from public, anon;
grant execute on function public.admin_set_profile(uuid,text,uuid,boolean) to authenticated;

grant select on public.platform_settings, public.institutions, public.subjects, public.lessons, public.exam_papers, public.announcements to anon, authenticated;
grant select,insert,update,delete on public.institutions, public.subjects, public.lessons, public.exam_papers, public.announcements, public.enrollments, public.lesson_progress, public.favorites, public.audit_logs, public.role_permissions to authenticated;
grant select on public.profiles to authenticated;
grant update(full_name) on public.profiles to authenticated;
