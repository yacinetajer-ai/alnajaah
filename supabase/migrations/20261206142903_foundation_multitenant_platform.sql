create extension if not exists pgcrypto;

create table if not exists public.platform_settings (
 id boolean primary key default true check (id),
 platform_name text not null default 'النجاح',
 maintenance_mode boolean not null default false,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
insert into public.platform_settings(id,platform_name) values(true,'النجاح')
on conflict(id) do update set platform_name=excluded.platform_name;

create table if not exists public.institutions (
 id uuid primary key default gen_random_uuid(),
 name text not null,
 slug text not null unique,
 wilaya text,
 municipality text,
 address text,
 is_active boolean not null default true,
 created_at timestamptz not null default now()
);
create table if not exists public.profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 full_name text not null default '',
 role text not null default 'student' check(role in ('super_admin','institution_admin','teacher','student')),
 institution_id uuid references public.institutions(id) on delete set null,
 is_active boolean not null default true,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create table if not exists public.role_permissions (
 id uuid primary key default gen_random_uuid(),
 role text not null,
 permission text not null,
 scope text not null default 'institution' check(scope in ('global','institution','self')),
 unique(role,permission,scope)
);
create table if not exists public.subjects (
 id uuid primary key default gen_random_uuid(),
 name text not null unique,
 code text,
 sort_order integer not null default 0,
 is_active boolean not null default true
);
create table if not exists public.lessons (
 id uuid primary key default gen_random_uuid(),
 subject_id uuid references public.subjects(id) on delete set null,
 title text not null,
 level text not null default '4 متوسط',
 unit text,
 content text not null default '',
 source_label text,
 is_published boolean not null default false,
 created_by uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create table if not exists public.exam_papers (
 id uuid primary key default gen_random_uuid(),
 subject_id uuid references public.subjects(id) on delete set null,
 year integer not null,
 exam_type text not null default 'BEM',
 title text not null,
 image_paths text[] not null default '{}',
 solution_paths text[] not null default '{}',
 source_label text,
 is_published boolean not null default false,
 created_at timestamptz not null default now()
);
create table if not exists public.announcements (
 id uuid primary key default gen_random_uuid(),
 title text not null,
 body text not null default '',
 is_published boolean not null default false,
 published_at timestamptz,
 created_at timestamptz not null default now()
);
create table if not exists public.enrollments (
 id uuid primary key default gen_random_uuid(),
 student_id uuid not null references auth.users(id) on delete cascade,
 institution_id uuid references public.institutions(id) on delete set null,
 class_label text,
 unique(student_id,institution_id)
);
create table if not exists public.lesson_progress (
 id uuid primary key default gen_random_uuid(),
 student_id uuid not null references auth.users(id) on delete cascade,
 lesson_id uuid not null references public.lessons(id) on delete cascade,
 completed_at timestamptz not null default now(),
 unique(student_id,lesson_id)
);
create table if not exists public.favorites (
 id uuid primary key default gen_random_uuid(),
 student_id uuid not null references auth.users(id) on delete cascade,
 lesson_id uuid references public.lessons(id) on delete cascade,
 exam_paper_id uuid references public.exam_papers(id) on delete cascade,
 created_at timestamptz not null default now(),
 check (num_nonnulls(lesson_id,exam_paper_id)=1)
);
create table if not exists public.audit_logs (
 id bigint generated always as identity primary key,
 actor_id uuid references auth.users(id) on delete set null,
 action text not null,
 entity_type text not null,
 entity_id text,
 details jsonb not null default '{}'::jsonb,
 created_at timestamptz not null default now()
);

create or replace function public.current_profile_role()
returns text language sql stable security definer set search_path=public
as $$ select role from public.profiles where id=auth.uid() and is_active=true $$;
create or replace function public.current_institution_id()
returns uuid language sql stable security definer set search_path=public
as $$ select institution_id from public.profiles where id=auth.uid() and is_active=true $$;
create or replace function public.is_super_admin()
returns boolean language sql stable security definer set search_path=public
as $$ select exists(select 1 from public.profiles where id=auth.uid() and role='super_admin' and is_active=true) $$;

create or replace function public.bootstrap_profile()
returns trigger language plpgsql security definer set search_path=public
as $$
begin
 insert into public.profiles(id,full_name,role)
 values(new.id,coalesce(new.raw_user_meta_data->>'full_name',''),'student')
 on conflict(id) do nothing;
 return new;
end;
$$;
drop trigger if exists on_auth_user_created_profile on auth.users;
create trigger on_auth_user_created_profile after insert on auth.users
for each row execute procedure public.bootstrap_profile();

alter table public.platform_settings enable row level security;
alter table public.institutions enable row level security;
alter table public.profiles enable row level security;
alter table public.role_permissions enable row level security;
alter table public.subjects enable row level security;
alter table public.lessons enable row level security;
alter table public.exam_papers enable row level security;
alter table public.announcements enable row level security;
alter table public.enrollments enable row level security;
alter table public.lesson_progress enable row level security;
alter table public.favorites enable row level security;
alter table public.audit_logs enable row level security;

drop policy if exists "public read platform settings" on public.platform_settings;
create policy "public read platform settings" on public.platform_settings for select using(true);
drop policy if exists "super admin manage settings" on public.platform_settings;
create policy "super admin manage settings" on public.platform_settings for all using(public.is_super_admin()) with check(public.is_super_admin());

drop policy if exists "active institutions readable" on public.institutions;
create policy "active institutions readable" on public.institutions for select using(is_active or public.is_super_admin());
drop policy if exists "super admin manage institutions" on public.institutions;
create policy "super admin manage institutions" on public.institutions for all using(public.is_super_admin()) with check(public.is_super_admin());

drop policy if exists "users read own profile or admins scoped" on public.profiles;
create policy "users read own profile or admins scoped" on public.profiles for select using(
 id=auth.uid() or public.is_super_admin() or
 (public.current_profile_role()='institution_admin' and institution_id=public.current_institution_id())
);
drop policy if exists "users update own safe profile" on public.profiles;
create policy "users update own safe profile" on public.profiles for update using(id=auth.uid()) with check(id=auth.uid());
drop policy if exists "super admin manage profiles" on public.profiles;
create policy "super admin manage profiles" on public.profiles for all using(public.is_super_admin()) with check(public.is_super_admin());
revoke update on public.profiles from authenticated;
grant update(full_name) on public.profiles to authenticated;

drop policy if exists "permissions visible to signed in" on public.role_permissions;
create policy "permissions visible to signed in" on public.role_permissions for select to authenticated using(true);
drop policy if exists "super admin manage permissions" on public.role_permissions;
create policy "super admin manage permissions" on public.role_permissions for all using(public.is_super_admin()) with check(public.is_super_admin());

drop policy if exists "subjects readable" on public.subjects;
create policy "subjects readable" on public.subjects for select using(is_active or public.is_super_admin());
drop policy if exists "super admin manage subjects" on public.subjects;
create policy "super admin manage subjects" on public.subjects for all using(public.is_super_admin()) with check(public.is_super_admin());

drop policy if exists "published lessons public" on public.lessons;
create policy "published lessons public" on public.lessons for select using(
 is_published or created_by=auth.uid() or public.is_super_admin() or public.current_profile_role() in ('teacher','institution_admin')
);
drop policy if exists "teachers create lessons" on public.lessons;
create policy "teachers create lessons" on public.lessons for insert to authenticated with check(public.current_profile_role() in ('teacher','institution_admin','super_admin') and (created_by=auth.uid() or public.is_super_admin()));
drop policy if exists "lesson editors update" on public.lessons;
create policy "lesson editors update" on public.lessons for update using(public.is_super_admin() or (created_by=auth.uid() and public.current_profile_role() in ('teacher','institution_admin'))) with check(public.is_super_admin() or (created_by=auth.uid() and public.current_profile_role() in ('teacher','institution_admin')));
drop policy if exists "lesson admins delete" on public.lessons;
create policy "lesson admins delete" on public.lessons for delete using(public.is_super_admin() or (created_by=auth.uid() and public.current_profile_role() in ('teacher','institution_admin')));

drop policy if exists "published exam papers public" on public.exam_papers;
create policy "published exam papers public" on public.exam_papers for select using(is_published or public.is_super_admin());
drop policy if exists "super admin manage exams" on public.exam_papers;
create policy "super admin manage exams" on public.exam_papers for all using(public.is_super_admin()) with check(public.is_super_admin());

drop policy if exists "published announcements public" on public.announcements;
create policy "published announcements public" on public.announcements for select using(is_published or public.is_super_admin());
drop policy if exists "super admin manage announcements" on public.announcements;
create policy "super admin manage announcements" on public.announcements for all using(public.is_super_admin()) with check(public.is_super_admin());

drop policy if exists "users read own enrollments" on public.enrollments;
create policy "users read own enrollments" on public.enrollments for select using(student_id=auth.uid() or public.is_super_admin() or (public.current_profile_role()='institution_admin' and institution_id=public.current_institution_id()));
drop policy if exists "users manage own enrollments" on public.enrollments;
create policy "users manage own enrollments" on public.enrollments for all using(student_id=auth.uid() or public.is_super_admin()) with check(student_id=auth.uid() or public.is_super_admin());

drop policy if exists "users manage own progress" on public.lesson_progress;
create policy "users manage own progress" on public.lesson_progress for all using(student_id=auth.uid() or public.is_super_admin()) with check(student_id=auth.uid() or public.is_super_admin());
drop policy if exists "users manage own favorites" on public.favorites;
create policy "users manage own favorites" on public.favorites for all using(student_id=auth.uid() or public.is_super_admin()) with check(student_id=auth.uid() or public.is_super_admin());

drop policy if exists "super admin read audit" on public.audit_logs;
create policy "super admin read audit" on public.audit_logs for select using(public.is_super_admin());
drop policy if exists "authenticated append audit" on public.audit_logs;
create policy "authenticated append audit" on public.audit_logs for insert to authenticated with check(actor_id=auth.uid() or public.is_super_admin());

insert into public.role_permissions(role,permission,scope) values
('super_admin','*','global'),('institution_admin','manage_teachers','institution'),
('institution_admin','manage_students','institution'),('institution_admin','manage_lessons','institution'),
('teacher','manage_own_lessons','self'),('student','view_learning_content','self')
on conflict do nothing;
insert into public.subjects(name,code,sort_order) values
('اللغة العربية','AR',1),('الرياضيات','MA',2),('اللغة الفرنسية','FR',3),('اللغة الإنجليزية','EN',4),
('العلوم الطبيعية','SN',5),('العلوم الفيزيائية والتكنولوجيا','SP',6),('التاريخ والجغرافيا','HG',7),
('التربية الإسلامية','IS',8),('التربية المدنية','EC',9)
on conflict(name) do nothing;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('learning-assets','learning-assets',true,20971520,array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict(id) do nothing;
drop policy if exists "public read learning assets" on storage.objects;
create policy "public read learning assets" on storage.objects for select using(bucket_id='learning-assets');
drop policy if exists "signed in upload learning assets" on storage.objects;
create policy "signed in upload learning assets" on storage.objects for insert to authenticated with check(bucket_id='learning-assets');
drop policy if exists "super admin manage learning assets" on storage.objects;
create policy "super admin manage learning assets" on storage.objects for all using(bucket_id='learning-assets' and public.is_super_admin()) with check(bucket_id='learning-assets' and public.is_super_admin());

do $$ begin
 if not exists(select 1 from pg_publication where pubname='supabase_realtime') then
  create publication supabase_realtime;
 end if;
end $$;
alter publication supabase_realtime add table public.lessons;
alter publication supabase_realtime add table public.exam_papers;
alter publication supabase_realtime add table public.announcements;
