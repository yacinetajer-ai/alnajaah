drop policy if exists "users update own safe profile" on public.profiles;
revoke update on public.profiles from authenticated;
grant update(full_name) on public.profiles to authenticated;

create or replace function public.institution_admin_assign_profile(
 p_user_id uuid,p_role text,p_is_active boolean default true
) returns void language plpgsql security definer set search_path=public
as $$
declare v_target public.profiles%rowtype;
begin
 if public.current_profile_role()<>'institution_admin' then raise exception 'forbidden'; end if;
 select * into v_target from public.profiles where id=p_user_id for update;
 if not found then raise exception 'profile not found'; end if;
 if v_target.institution_id is distinct from public.current_institution_id() then raise exception 'outside institution scope'; end if;
 if v_target.role='super_admin' or p_role not in ('student','teacher') then raise exception 'invalid role change'; end if;
 update public.profiles set role=p_role,is_active=p_is_active,updated_at=now()
 where id=p_user_id and institution_id=public.current_institution_id();
 insert into public.audit_logs(actor_id,action,entity_type,entity_id,details)
 values(auth.uid(),'institution_profile_updated','profile',p_user_id::text,
 jsonb_build_object('role',p_role,'is_active',p_is_active));
end;
$$;
revoke all on function public.institution_admin_assign_profile(uuid,text,boolean) from public,anon;
grant execute on function public.institution_admin_assign_profile(uuid,text,boolean) to authenticated;
