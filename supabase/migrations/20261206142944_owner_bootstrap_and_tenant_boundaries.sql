create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
create table if not exists private.platform_admin_allowlist (
 email text primary key,
 created_at timestamptz not null default now()
);
insert into private.platform_admin_allowlist(email)
select lower(nullif(current_setting('app.bootstrap_owner_email', true), ''))
where nullif(current_setting('app.bootstrap_owner_email', true), '') is not null
on conflict(email) do nothing;

create or replace function public.bootstrap_profile()
returns trigger language plpgsql security definer set search_path=public,private
as $$
declare
 v_role text := 'student';
begin
 if exists(select 1 from private.platform_admin_allowlist a where lower(a.email)=lower(new.email)) then
  v_role := 'super_admin';
 end if;
 insert into public.profiles(id,full_name,role)
 values(new.id,coalesce(new.raw_user_meta_data->>'full_name',''),v_role)
 on conflict(id) do nothing;
 return new;
end;
$$;

create or replace function public.can_manage_institution(p_institution_id uuid)
returns boolean language sql stable security definer set search_path=public
as $$
 select public.is_super_admin() or (
  public.current_profile_role()='institution_admin'
  and p_institution_id is not null
  and p_institution_id=public.current_institution_id()
 )
$$;

alter table public.lessons add column if not exists institution_id uuid references public.institutions(id) on delete cascade;
alter table public.exam_papers add column if not exists institution_id uuid references public.institutions(id) on delete cascade;
alter table public.announcements add column if not exists institution_id uuid references public.institutions(id) on delete cascade;

drop policy if exists "published lessons public" on public.lessons;
drop policy if exists "teachers create lessons" on public.lessons;
drop policy if exists "lesson editors update" on public.lessons;
drop policy if exists "lesson admins delete" on public.lessons;
create policy "read published global or tenant lessons" on public.lessons for select using(
 (is_published and (institution_id is null or institution_id=public.current_institution_id()))
 or created_by=auth.uid() or public.is_super_admin()
 or (public.current_profile_role()='institution_admin' and institution_id=public.current_institution_id())
);
create policy "teachers create tenant lessons" on public.lessons for insert to authenticated with check(
 public.is_super_admin()
 or (public.current_profile_role()='teacher' and created_by=auth.uid() and institution_id=public.current_institution_id())
 or (public.current_profile_role()='institution_admin' and institution_id=public.current_institution_id())
);
create policy "scoped lesson updates" on public.lessons for update using(
 public.is_super_admin()
 or (created_by=auth.uid() and public.current_profile_role()='teacher' and institution_id=public.current_institution_id())
 or (public.current_profile_role()='institution_admin' and institution_id=public.current_institution_id())
) with check(
 public.is_super_admin()
 or (created_by=auth.uid() and public.current_profile_role()='teacher' and institution_id=public.current_institution_id())
 or (public.current_profile_role()='institution_admin' and institution_id=public.current_institution_id())
);
create policy "scoped lesson deletes" on public.lessons for delete using(
 public.is_super_admin()
 or (created_by=auth.uid() and public.current_profile_role()='teacher' and institution_id=public.current_institution_id())
 or (public.current_profile_role()='institution_admin' and institution_id=public.current_institution_id())
);

drop policy if exists "published exam papers public" on public.exam_papers;
drop policy if exists "super admin manage exams" on public.exam_papers;
create policy "read published exams by tenant" on public.exam_papers for select using(
 (is_published and (institution_id is null or institution_id=public.current_institution_id()))
 or public.is_super_admin()
 or (public.current_profile_role()='institution_admin' and institution_id=public.current_institution_id())
);
create policy "admins manage exams by tenant" on public.exam_papers for all using(
 public.is_super_admin() or (public.current_profile_role()='institution_admin' and institution_id=public.current_institution_id())
) with check(
 public.is_super_admin() or (public.current_profile_role()='institution_admin' and institution_id=public.current_institution_id())
);

drop policy if exists "published announcements public" on public.announcements;
drop policy if exists "super admin manage announcements" on public.announcements;
create policy "read published announcements by tenant" on public.announcements for select using(
 is_published and (institution_id is null or institution_id=public.current_institution_id())
 or public.is_super_admin()
 or (public.current_profile_role()='institution_admin' and institution_id=public.current_institution_id())
);
create policy "admins manage announcements by tenant" on public.announcements for all using(
 public.is_super_admin() or (public.current_profile_role()='institution_admin' and institution_id=public.current_institution_id())
) with check(
 public.is_super_admin() or (public.current_profile_role()='institution_admin' and institution_id=public.current_institution_id())
);

drop policy if exists "users read own profile or admins scoped" on public.profiles;
create policy "read own or scoped profiles" on public.profiles for select using(
 id=auth.uid() or public.is_super_admin()
 or (public.current_profile_role()='institution_admin' and institution_id=public.current_institution_id())
);
drop policy if exists "super admin manage profiles" on public.profiles;
create policy "super admin manage profiles" on public.profiles for all using(public.is_super_admin()) with check(public.is_super_admin());
create policy "institution admins update scoped learners" on public.profiles for update using(
 public.current_profile_role()='institution_admin'
 and institution_id=public.current_institution_id()
 and role in ('student','teacher')
) with check(
 public.current_profile_role()='institution_admin'
 and institution_id=public.current_institution_id()
 and role in ('student','teacher')
);
