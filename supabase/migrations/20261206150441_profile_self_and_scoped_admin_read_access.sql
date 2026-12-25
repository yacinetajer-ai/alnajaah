drop policy if exists profiles_read_scoped on public.profiles;
create policy profiles_read_scoped on public.profiles for select to authenticated
using (
 id=auth.uid()
 or public.is_super_admin()
 or (public.current_profile_role()='institution_admin' and institution_id=public.current_institution_id())
);
drop policy if exists profiles_update_own_name on public.profiles;
create policy profiles_update_own_name on public.profiles for update to authenticated
using(id=auth.uid()) with check(id=auth.uid());
