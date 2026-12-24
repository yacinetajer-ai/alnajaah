create or replace function public.admin_set_profile(
 p_user_id uuid,
 p_role text,
 p_institution_id uuid default null,
 p_is_active boolean default true
)
returns void language plpgsql security definer set search_path=public
as $$
declare
 v_target_role text;
begin
 if not public.is_super_admin() then raise exception 'forbidden'; end if;
 if p_role not in ('super_admin','institution_admin','teacher','student') then raise exception 'invalid role'; end if;
 select role into v_target_role from public.profiles where id=p_user_id for update;
 if v_target_role is null then raise exception 'profile not found'; end if;
 if v_target_role='super_admin' and (p_user_id <> auth.uid() or p_role <> 'super_admin' or not p_is_active) then
   raise exception 'root super admin identity is immutable';
 end if;
 if p_role='super_admin' and v_target_role <> 'super_admin' then
   raise exception 'only allowlisted bootstrap can create a root super admin';
 end if;
 if p_role='super_admin' and p_institution_id is not null then raise exception 'super_admin must be global'; end if;
 update public.profiles set role=p_role,institution_id=p_institution_id,is_active=p_is_active,updated_at=now()
 where id=p_user_id;
 insert into public.audit_logs(actor_id,action,entity_type,entity_id,details)
 values(auth.uid(),'profile_role_changed','profile',p_user_id::text,
 jsonb_build_object('role',p_role,'institution_id',p_institution_id,'is_active',p_is_active));
end;
$$;
revoke all on function public.admin_set_profile(uuid,text,uuid,boolean) from public,anon;
grant execute on function public.admin_set_profile(uuid,text,uuid,boolean) to authenticated;
