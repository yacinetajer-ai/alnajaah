create table if not exists public.class_groups (
 id uuid primary key default gen_random_uuid(),
 institution_id uuid not null references public.institutions(id) on delete cascade,
 name text not null check (length(trim(name)) between 2 and 120),
 grade text not null default '4 متوسط',
 academic_year text not null default '2026-2027',
 subject_id uuid references public.subjects(id) on delete set null,
 teacher_id uuid not null references auth.users(id) on delete restrict,
 invite_code text not null unique default upper(substr(encode(gen_random_bytes(8),'hex'),1,10)),
 is_active boolean not null default true,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create table if not exists public.class_group_members (
 group_id uuid not null references public.class_groups(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 member_role text not null default 'student' check(member_role in ('teacher','student')),
 joined_at timestamptz not null default now(),
 primary key(group_id,user_id)
);
create table if not exists public.class_messages (
 id uuid primary key default gen_random_uuid(),
 group_id uuid not null references public.class_groups(id) on delete cascade,
 sender_id uuid not null references auth.users(id) on delete restrict,
 body text not null check(length(trim(body)) between 1 and 4000),
 attachments jsonb not null default '[]'::jsonb,
 created_at timestamptz not null default now(),
 edited_at timestamptz,
 deleted_at timestamptz
);
create index if not exists class_messages_group_created_idx on public.class_messages(group_id,created_at desc);
create index if not exists class_group_members_user_idx on public.class_group_members(user_id,group_id);
create table if not exists public.user_notifications (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 kind text not null,
 title text not null,
 body text not null default '',
 entity_type text,
 entity_id uuid,
 is_read boolean not null default false,
 created_at timestamptz not null default now()
);
create index if not exists user_notifications_user_created_idx on public.user_notifications(user_id,created_at desc);

create or replace function public.is_class_group_member(p_group_id uuid)
returns boolean language sql stable security definer set search_path=public
as $$ select exists(select 1 from public.class_group_members m where m.group_id=p_group_id and m.user_id=auth.uid()) $$;
create or replace function public.can_manage_class_group(p_group_id uuid)
returns boolean language sql stable security definer set search_path=public
as $$ select exists(
 select 1 from public.class_groups g
 where g.id=p_group_id and (
  g.teacher_id=auth.uid() or public.is_super_admin() or
  (public.current_profile_role()='institution_admin' and g.institution_id=public.current_institution_id())
 )
) $$;

alter table public.class_groups enable row level security;
alter table public.class_group_members enable row level security;
alter table public.class_messages enable row level security;
alter table public.user_notifications enable row level security;

drop policy if exists class_groups_read_member on public.class_groups;
create policy class_groups_read_member on public.class_groups for select to authenticated
using (public.is_class_group_member(id) or public.is_super_admin() or
 (public.current_profile_role()='institution_admin' and institution_id=public.current_institution_id()));
drop policy if exists class_groups_insert_teacher on public.class_groups;
create policy class_groups_insert_teacher on public.class_groups for insert to authenticated
with check (
 teacher_id=auth.uid() and institution_id=public.current_institution_id()
 and public.current_profile_role() in ('teacher','institution_admin','super_admin')
);
drop policy if exists class_groups_update_manager on public.class_groups;
create policy class_groups_update_manager on public.class_groups for update to authenticated
using (public.can_manage_class_group(id)) with check (public.can_manage_class_group(id));
drop policy if exists class_groups_delete_manager on public.class_groups;
create policy class_groups_delete_manager on public.class_groups for delete to authenticated
using (public.can_manage_class_group(id));

drop policy if exists class_group_members_read on public.class_group_members;
create policy class_group_members_read on public.class_group_members for select to authenticated
using (user_id=auth.uid() or public.is_class_group_member(group_id) or public.can_manage_class_group(group_id));
drop policy if exists class_group_members_manage on public.class_group_members;
create policy class_group_members_manage on public.class_group_members for all to authenticated
using (public.can_manage_class_group(group_id)) with check (public.can_manage_class_group(group_id));

drop policy if exists class_messages_read_member on public.class_messages;
create policy class_messages_read_member on public.class_messages for select to authenticated
using (public.is_class_group_member(group_id) and deleted_at is null);
drop policy if exists class_messages_send_member on public.class_messages;
create policy class_messages_send_member on public.class_messages for insert to authenticated
with check (sender_id=auth.uid() and public.is_class_group_member(group_id) and length(trim(body)) between 1 and 4000);
drop policy if exists class_messages_edit_own on public.class_messages;
create policy class_messages_edit_own on public.class_messages for update to authenticated
using (sender_id=auth.uid() and created_at>now()-interval '15 minutes' and public.is_class_group_member(group_id))
with check (sender_id=auth.uid() and public.is_class_group_member(group_id));

drop policy if exists notifications_read_own on public.user_notifications;
create policy notifications_read_own on public.user_notifications for select to authenticated using(user_id=auth.uid());
drop policy if exists notifications_update_own on public.user_notifications;
create policy notifications_update_own on public.user_notifications for update to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());

create or replace function public.join_class_group(p_invite_code text)
returns uuid language plpgsql security definer set search_path=public
as $$
declare v_group public.class_groups%rowtype; v_role text;
begin
 if auth.uid() is null then raise exception 'authentication required'; end if;
 select role into v_role from public.profiles where id=auth.uid() and is_active=true;
 if v_role is null then raise exception 'active profile required'; end if;
 if v_role not in ('student','teacher') then raise exception 'only students and teachers may join groups'; end if;
 select * into v_group from public.class_groups where invite_code=upper(trim(p_invite_code)) and is_active=true;
 if not found then raise exception 'invalid or inactive invitation code'; end if;
 if (select institution_id from public.profiles where id=auth.uid()) is distinct from v_group.institution_id then
  raise exception 'your account is not assigned to this institution';
 end if;
 if v_role='teacher' and auth.uid()<>v_group.teacher_id then raise exception 'teachers may only join their own groups'; end if;
 insert into public.class_group_members(group_id,user_id,member_role)
 values(v_group.id,auth.uid(),case when v_role='teacher' then 'teacher' else 'student' end)
 on conflict(group_id,user_id) do nothing;
 return v_group.id;
end;
$$;
revoke all on function public.join_class_group(text) from public,anon;
grant execute on function public.join_class_group(text) to authenticated;

create or replace function public.notify_class_group_message()
returns trigger language plpgsql security definer set search_path=public
as $$
declare v_title text; v_group_name text;
begin
 select name into v_group_name from public.class_groups where id=new.group_id;
 insert into public.user_notifications(user_id,kind,title,body,entity_type,entity_id)
 select m.user_id,'class_message',coalesce(v_group_name,'رسالة جديدة'),
 left(new.body,180),'class_message',new.id
 from public.class_group_members m
 where m.group_id=new.group_id and m.user_id<>new.sender_id;
 return new;
end;
$$;
drop trigger if exists class_message_notification on public.class_messages;
create trigger class_message_notification after insert on public.class_messages
for each row execute function public.notify_class_group_message();

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('class-chat-files','class-chat-files',false,10485760,array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict(id) do update set public=false,file_size_limit=10485760,allowed_mime_types=array['image/jpeg','image/png','image/webp','application/pdf'];
drop policy if exists class_chat_files_read on storage.objects;
create policy class_chat_files_read on storage.objects for select to authenticated
using(bucket_id='class-chat-files' and public.is_class_group_member((storage.foldername(name))[1]::uuid));
drop policy if exists class_chat_files_upload on storage.objects;
create policy class_chat_files_upload on storage.objects for insert to authenticated
with check(bucket_id='class-chat-files' and (storage.foldername(name))[2]=auth.uid()::text
 and public.is_class_group_member((storage.foldername(name))[1]::uuid));
drop policy if exists class_chat_files_delete on storage.objects;
create policy class_chat_files_delete on storage.objects for delete to authenticated
using(bucket_id='class-chat-files' and (storage.foldername(name))[2]=auth.uid()::text
 and public.is_class_group_member((storage.foldername(name))[1]::uuid));

do $$ begin
 if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='class_messages') then
  alter publication supabase_realtime add table public.class_messages;
 end if;
 if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='user_notifications') then
  alter publication supabase_realtime add table public.user_notifications;
 end if;
end $$;
