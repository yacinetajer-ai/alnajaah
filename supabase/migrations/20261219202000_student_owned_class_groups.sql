-- 6.1: student-owned class groups, controlled invitations, join approvals and moderation.
-- Additive only. Preserve existing teacher-created groups and all existing messages/memberships.
begin;

alter table public.class_groups
  add column if not exists owner_id uuid references public.profiles(id) on delete set null,
  add column if not exists created_by uuid references public.profiles(id) on delete set null,
  add column if not exists description text not null default '',
  add column if not exists group_type text not null default 'study_class',
  add column if not exists visibility text not null default 'private',
  add column if not exists join_policy text not null default 'invite_only',
  add column if not exists cover_path text;

-- Students are owners, not teachers. Keep teacher_id for legacy teacher-led groups.
alter table public.class_groups alter column teacher_id drop not null;
alter table public.class_groups drop constraint if exists class_groups_teacher_id_fkey;
alter table public.class_groups add constraint class_groups_teacher_id_fkey
  foreign key (teacher_id) references auth.users(id) on delete set null;

alter table public.class_group_members
  add column if not exists group_role text not null default 'member';

update public.class_groups
set owner_id = coalesce(owner_id, teacher_id),
    created_by = coalesce(created_by, teacher_id)
where owner_id is null or created_by is null;

update public.class_group_members m
set group_role = case
  when g.owner_id = m.user_id then 'owner'
  else 'member'
end
from public.class_groups g
where g.id = m.group_id;

do $$
begin
  if not exists (select 1 from pg_constraint where conrelid='public.class_groups'::regclass and conname='class_groups_group_type_check') then
    alter table public.class_groups add constraint class_groups_group_type_check
      check (group_type in ('study_class','revision','collaboration','bem_prep'));
  end if;
  if not exists (select 1 from pg_constraint where conrelid='public.class_groups'::regclass and conname='class_groups_visibility_check') then
    alter table public.class_groups add constraint class_groups_visibility_check
      check (visibility in ('public','private'));
  end if;
  if not exists (select 1 from pg_constraint where conrelid='public.class_groups'::regclass and conname='class_groups_join_policy_check') then
    alter table public.class_groups add constraint class_groups_join_policy_check
      check (join_policy in ('open','approval','invite_only'));
  end if;
  if not exists (select 1 from pg_constraint where conrelid='public.class_group_members'::regclass and conname='class_group_members_group_role_check') then
    alter table public.class_group_members add constraint class_group_members_group_role_check
      check (group_role in ('owner','assistant','member'));
  end if;
end $$;

create unique index if not exists class_group_members_one_owner_idx
  on public.class_group_members(group_id) where group_role='owner';
create index if not exists class_groups_public_discovery_idx
  on public.class_groups(institution_id, academic_year, created_at desc)
  where is_active=true and visibility='public';
create index if not exists class_group_members_user_group_idx
  on public.class_group_members(user_id, group_id);

create table if not exists public.class_group_invites (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.class_groups(id) on delete cascade,
  invite_code text not null unique,
  created_by uuid references public.profiles(id) on delete set null,
  expires_at timestamptz not null,
  max_uses integer not null default 20 check (max_uses between 1 and 200),
  use_count integer not null default 0 check (use_count >= 0),
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists class_group_invites_active_idx
  on public.class_group_invites(group_id, expires_at desc)
  where revoked_at is null;

create table if not exists public.class_group_join_requests (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.class_groups(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  message text not null default '',
  status text not null default 'pending' check (status in ('pending','approved','rejected','cancelled')),
  requested_at timestamptz not null default now(),
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  unique(group_id,user_id,status)
);
create unique index if not exists class_group_join_requests_pending_unique_idx
  on public.class_group_join_requests(group_id,user_id) where status='pending';
create index if not exists class_group_join_requests_manager_idx
  on public.class_group_join_requests(group_id,requested_at desc) where status='pending';

create table if not exists public.class_group_reports (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.class_groups(id) on delete cascade,
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  message_id uuid references public.class_messages(id) on delete set null,
  reason text not null,
  details text not null default '',
  status text not null default 'open' check (status in ('open','reviewed','closed')),
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  check (length(btrim(reason)) between 3 and 80),
  check (length(details) <= 1200)
);
create index if not exists class_group_reports_group_idx
  on public.class_group_reports(group_id,created_at desc);

create table if not exists public.class_group_activity_logs (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.class_groups(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  target_user_id uuid references public.profiles(id) on delete set null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists class_group_activity_logs_group_idx
  on public.class_group_activity_logs(group_id,created_at desc);

alter table public.class_group_invites enable row level security;
alter table public.class_group_join_requests enable row level security;
alter table public.class_group_reports enable row level security;
alter table public.class_group_activity_logs enable row level security;


revoke all on public.class_group_invites, public.class_group_join_requests,
  public.class_group_reports, public.class_group_activity_logs from public, anon, authenticated;
grant select on public.class_group_invites, public.class_group_join_requests,
  public.class_group_reports, public.class_group_activity_logs to authenticated;

-- RLS does not protect TRUNCATE; remove this privilege from browser roles on group data.
revoke truncate, references, trigger on public.class_groups, public.class_group_members,
  public.class_messages from public, anon, authenticated;
revoke truncate, references, trigger on public.class_group_invites, public.class_group_join_requests,
  public.class_group_reports, public.class_group_activity_logs from public, anon, authenticated;
drop policy if exists class_group_members_manage on public.class_group_members;
drop policy if exists class_groups_insert_teacher on public.class_groups;
drop policy if exists class_groups_update_manager on public.class_groups;
drop policy if exists class_groups_delete_manager on public.class_groups;
revoke insert, update, delete on public.class_groups, public.class_group_members from public, anon, authenticated;
revoke all on public.class_groups, public.class_group_members from public, anon;
grant select on public.class_groups, public.class_group_members to authenticated;
-- Hide the legacy non-expiring group invite code from ordinary members.
revoke select on public.class_groups from public, anon, authenticated;
grant select (
  id,institution_id,name,grade,academic_year,subject_id,teacher_id,owner_id,created_by,
  description,group_type,visibility,join_policy,cover_path,is_active,created_at,updated_at
) on public.class_groups to authenticated;


create or replace function public.can_manage_class_group(p_group_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  select exists (
    select 1
    from public.class_groups g
    join public.profiles p on p.id=(select auth.uid())
    where g.id=p_group_id and g.is_active=true and p.is_active=true
      and (
        g.owner_id=p.id
        or (g.teacher_id=p.id and p.role='teacher' and g.institution_id=p.institution_id)
        or p.role='super_admin'
        or (p.role='institution_admin' and g.institution_id=p.institution_id)
      )
  );
$$;

create or replace function public.can_assist_class_group(p_group_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  select public.can_manage_class_group(p_group_id)
    or exists (
      select 1 from public.class_group_members m
      join public.profiles p on p.id=m.user_id
      join public.class_groups g on g.id=m.group_id
      where m.group_id=p_group_id and m.user_id=(select auth.uid())
        and m.group_role='assistant' and p.is_active=true and g.is_active=true
    );
$$;

-- Re-state read policies explicitly while all membership/ownership writes remain RPC-only.
drop policy if exists class_groups_read_member on public.class_groups;
create policy class_groups_read_member on public.class_groups
  for select to authenticated
  using (
    public.is_class_group_member(id)
    or (select public.is_super_admin())
    or (
      (select public.current_profile_role())='institution_admin'
      and institution_id=(select public.current_institution_id())
    )
  );

drop policy if exists class_group_members_read on public.class_group_members;
create policy class_group_members_read on public.class_group_members
  for select to authenticated
  using (
    user_id=(select auth.uid())
    or public.is_class_group_member(group_id)
    or public.can_manage_class_group(group_id)
  );

drop policy if exists class_group_invites_manager_read on public.class_group_invites;
create policy class_group_invites_manager_read on public.class_group_invites
  for select to authenticated using (public.can_manage_class_group(group_id));

drop policy if exists class_group_join_requests_scoped_read on public.class_group_join_requests;
create policy class_group_join_requests_scoped_read on public.class_group_join_requests
  for select to authenticated using (user_id=(select auth.uid()) or public.can_assist_class_group(group_id));

drop policy if exists class_group_reports_scoped_read on public.class_group_reports;
create policy class_group_reports_scoped_read on public.class_group_reports
  for select to authenticated using (reporter_id=(select auth.uid()) or public.can_assist_class_group(group_id));

drop policy if exists class_group_activity_logs_manager_read on public.class_group_activity_logs;
create policy class_group_activity_logs_manager_read on public.class_group_activity_logs
  for select to authenticated using (public.can_manage_class_group(group_id));

create or replace function public.create_class_group(
  p_name text, p_subject_id uuid, p_academic_year text
) returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_profile public.profiles%rowtype;
  v_group_id uuid;
  v_name text;
  v_year text;
begin
  select * into v_profile from public.profiles
  where id=(select auth.uid()) and is_active=true;
  if not found then raise exception 'active_profile_required' using errcode='42501'; end if;
  if v_profile.role not in ('teacher','institution_admin','super_admin') then
    raise exception 'staff_role_required' using errcode='42501';
  end if;
  if v_profile.institution_id is null then raise exception 'institution_required'; end if;
  v_name:=regexp_replace(btrim(normalize(coalesce(p_name,''),NFKC)),'[[:space:]]+',' ','g');
  v_year:=btrim(coalesce(p_academic_year,''));
  if length(v_name)<2 or length(v_name)>80 then raise exception 'invalid_group_name'; end if;
  if v_year !~ '^[0-9]{4}-[0-9]{4}$' then raise exception 'invalid_academic_year'; end if;
  if p_subject_id is not null and not exists(select 1 from public.subjects where id=p_subject_id and is_active=true) then
    raise exception 'invalid_or_inactive_subject';
  end if;
  insert into public.class_groups(name,subject_id,academic_year,institution_id,teacher_id,owner_id,created_by,description,group_type,visibility,join_policy)
  values(v_name,p_subject_id,v_year,v_profile.institution_id,
    case when v_profile.role='teacher' then v_profile.id else v_profile.id end,
    v_profile.id,v_profile.id,'','study_class','private','invite_only')
  returning id into v_group_id;
  insert into public.class_group_members(group_id,user_id,member_role,group_role)
  values(v_group_id,v_profile.id,'teacher','owner');
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,details)
  values(v_profile.id,'class_group_created','class_group',v_group_id::text,
    jsonb_build_object('name',v_name,'academic_year',v_year,'subject_id',p_subject_id,'owner_id',v_profile.id));
  insert into public.class_group_activity_logs(group_id,actor_id,action,details)
  values(v_group_id,v_profile.id,'group_created',jsonb_build_object('kind','staff_managed'));
  return v_group_id;
end;
$$;

create or replace function public.create_managed_class_group(
  p_name text,
  p_description text,
  p_group_type text,
  p_visibility text,
  p_join_policy text,
  p_subject_id uuid,
  p_academic_year text
) returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_uid uuid:=(select auth.uid());
  v_role text;
  v_group_id uuid;
begin
  select role into v_role from public.profiles where id=v_uid and is_active=true;
  if v_role not in ('teacher','institution_admin','super_admin') then
    raise exception 'staff_role_required' using errcode='42501';
  end if;
  if length(coalesce(p_description,''))>500 then raise exception 'description_too_long'; end if;
  if p_group_type not in ('study_class','revision','collaboration','bem_prep')
    or p_visibility not in ('public','private')
    or p_join_policy not in ('open','approval','invite_only') then
    raise exception 'invalid_group_settings';
  end if;
  if p_visibility='public' and p_join_policy='invite_only' then raise exception 'invalid_join_policy'; end if;
  if p_visibility='private' and p_join_policy='open' then raise exception 'invalid_join_policy'; end if;
  v_group_id:=public.create_class_group(p_name,p_subject_id,p_academic_year);
  update public.class_groups set description=btrim(coalesce(p_description,'')),
    group_type=p_group_type,visibility=p_visibility,join_policy=p_join_policy
  where id=v_group_id;
  return v_group_id;
end;
$$;

create or replace function public.create_student_class_group(
  p_name text,
  p_description text,
  p_group_type text,
  p_visibility text,
  p_join_policy text,
  p_subject_id uuid,
  p_academic_year text
) returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_profile public.profiles%rowtype;
  v_group_id uuid;
  v_name text;
  v_description text;
  v_year text;
  v_owned_count integer;
begin
  select * into v_profile from public.profiles
  where id=(select auth.uid()) and is_active=true;
  if not found or v_profile.role<>'student' then
    raise exception 'active_student_required' using errcode='42501';
  end if;
  if v_profile.institution_id is null then raise exception 'institution_required'; end if;
  v_name:=regexp_replace(btrim(normalize(coalesce(p_name,''),NFKC)),'[[:space:]]+',' ','g');
  v_description:=btrim(coalesce(p_description,''));
  v_year:=btrim(coalesce(p_academic_year,''));
  if length(v_name)<2 or length(v_name)>80 then raise exception 'invalid_group_name'; end if;
  if length(v_description)>500 then raise exception 'description_too_long'; end if;
  if p_group_type not in ('study_class','revision','collaboration','bem_prep') then raise exception 'invalid_group_type'; end if;
  if p_visibility not in ('public','private') then raise exception 'invalid_group_visibility'; end if;
  if p_join_policy not in ('open','approval','invite_only') then raise exception 'invalid_join_policy'; end if;
  if p_visibility='public' and p_join_policy='invite_only' then
    raise exception 'public_group_must_allow_open_or_approval_join';
  end if;
  if p_visibility='private' and p_join_policy='open' then
    raise exception 'private_group_cannot_allow_open_join';
  end if;
  if v_year !~ '^[0-9]{4}-[0-9]{4}$' then raise exception 'invalid_academic_year'; end if;
  if p_subject_id is not null and not exists(select 1 from public.subjects where id=p_subject_id and is_active=true) then
    raise exception 'invalid_or_inactive_subject';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(v_profile.id::text || ':student-class-groups',0));
  select count(*) into v_owned_count from public.class_groups
  where owner_id=v_profile.id and is_active=true;
  if v_owned_count>=5 then raise exception 'student_group_limit_reached'; end if;

  insert into public.class_groups(name,subject_id,academic_year,institution_id,teacher_id,owner_id,created_by,description,group_type,visibility,join_policy)
  values(v_name,p_subject_id,v_year,v_profile.institution_id,null,v_profile.id,v_profile.id,v_description,
    p_group_type,p_visibility,p_join_policy)
  returning id into v_group_id;
  insert into public.class_group_members(group_id,user_id,member_role,group_role)
  values(v_group_id,v_profile.id,'student','owner');
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,details)
  values(v_profile.id,'student_class_group_created','class_group',v_group_id::text,
    jsonb_build_object('name',v_name,'group_type',p_group_type,'visibility',p_visibility,'join_policy',p_join_policy));
  insert into public.class_group_activity_logs(group_id,actor_id,action,details)
  values(v_group_id,v_profile.id,'group_created',jsonb_build_object('kind','student_created'));
  return v_group_id;
end;
$$;

create or replace function public.deactivate_class_group(p_group_id uuid)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_group public.class_groups%rowtype;
  v_role text;
  v_members integer;
begin
  if not public.can_manage_class_group(p_group_id) then raise exception 'forbidden' using errcode='42501'; end if;
  select * into v_group from public.class_groups where id=p_group_id for update;
  if not found then raise exception 'group_not_found'; end if;
  if not v_group.is_active then return false; end if;
  select role into v_role from public.profiles where id=(select auth.uid()) and is_active=true;
  select count(*) into v_members from public.class_group_members where group_id=p_group_id;
  if v_role='student' and v_group.owner_id=(select auth.uid()) and v_members>1 then
    raise exception 'transfer_ownership_or_leave_before_archiving';
  end if;
  update public.class_groups set is_active=false,updated_at=now() where id=p_group_id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,details)
  values((select auth.uid()),'class_group_deactivated','class_group',p_group_id::text,
    jsonb_build_object('name',v_group.name,'academic_year',v_group.academic_year,'member_count',v_members));
  insert into public.class_group_activity_logs(group_id,actor_id,action)
  values(p_group_id,(select auth.uid()),'group_archived');
  return true;
end;
$$;

create or replace function public.join_class_group(p_invite_code text)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_profile public.profiles%rowtype;
  v_group public.class_groups%rowtype;
  v_invite public.class_group_invites%rowtype;
  v_has_invite boolean:=false;
  v_inserted integer:=0;
begin
  select * into v_profile from public.profiles
  where id=(select auth.uid()) and is_active=true;
  if not found or v_profile.role not in ('student','teacher') then
    raise exception 'active_student_or_teacher_required' using errcode='42501';
  end if;
  if length(btrim(coalesce(p_invite_code,'')))<6 or length(btrim(p_invite_code))>32 then
    raise exception 'invalid_invitation_code';
  end if;

  select * into v_invite from public.class_group_invites
  where upper(invite_code)=upper(btrim(p_invite_code)) and revoked_at is null
    and expires_at>now() and use_count<max_uses
  for update;
  if found then
    v_has_invite:=true;
    select * into v_group from public.class_groups where id=v_invite.group_id and is_active=true;
  else
    select * into v_group from public.class_groups
    where upper(invite_code)=upper(btrim(p_invite_code)) and is_active=true;
  end if;
  if not found then raise exception 'invalid_or_expired_invitation'; end if;
  if v_profile.institution_id is distinct from v_group.institution_id then
    raise exception 'institution_mismatch' using errcode='42501';
  end if;
  if v_profile.role='teacher' and v_group.teacher_id is distinct from v_profile.id then
    raise exception 'teachers_may_only_join_their_own_groups' using errcode='42501';
  end if;
  if exists(select 1 from public.class_group_members where group_id=v_group.id and user_id=v_profile.id) then
    return v_group.id;
  end if;
  insert into public.class_group_members(group_id,user_id,member_role,group_role)
  values(v_group.id,v_profile.id,case when v_profile.role='teacher' then 'teacher' else 'student' end,'member')
  on conflict(group_id,user_id) do nothing;
  get diagnostics v_inserted=row_count;
  if v_has_invite and v_inserted>0 then
    update public.class_group_invites set use_count=use_count+1 where id=v_invite.id;
  end if;
  insert into public.class_group_activity_logs(group_id,actor_id,action)
  values(v_group.id,v_profile.id,'member_joined_by_invite');
  return v_group.id;
end;
$$;

create or replace function public.list_public_class_groups()
returns table(
  id uuid,name text,description text,group_type text,subject_id uuid,
  academic_year text,grade text,member_count bigint,join_policy text
)
language plpgsql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare v_profile public.profiles%rowtype;
begin
  select * into v_profile from public.profiles where id=(select auth.uid()) and is_active=true;
  if not found or v_profile.role<>'student' then
    raise exception 'active_student_required' using errcode='42501';
  end if;
  return query
  select g.id,g.name,g.description,g.group_type,g.subject_id,g.academic_year,g.grade,
    count(m.user_id),g.join_policy
  from public.class_groups g
  left join public.class_group_members m on m.group_id=g.id
  where g.is_active=true and g.visibility='public'
    and g.institution_id=v_profile.institution_id
    and not exists(select 1 from public.class_group_members mine where mine.group_id=g.id and mine.user_id=v_profile.id)
  group by g.id
  order by g.created_at desc
  limit 100;
end;
$$;

create or replace function public.join_public_class_group(p_group_id uuid)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare v_profile public.profiles%rowtype; v_group public.class_groups%rowtype;
begin
  select * into v_profile from public.profiles where id=(select auth.uid()) and is_active=true and role='student';
  if not found then raise exception 'active_student_required' using errcode='42501'; end if;
  select * into v_group from public.class_groups
  where id=p_group_id and is_active=true and visibility='public'
    and institution_id=v_profile.institution_id for update;
  if not found then raise exception 'public_group_not_found' using errcode='42501'; end if;
  if v_group.join_policy<>'open' then raise exception 'approval_or_invite_required'; end if;
  insert into public.class_group_members(group_id,user_id,member_role,group_role)
  values(v_group.id,v_profile.id,'student','member') on conflict(group_id,user_id) do nothing;
  if found then
    insert into public.class_group_activity_logs(group_id,actor_id,action)
    values(v_group.id,v_profile.id,'member_joined_public_group');
  end if;
  return v_group.id;
end;
$$;

create or replace function public.request_class_group_join(p_group_id uuid,p_message text default '')
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_profile public.profiles%rowtype;
  v_group public.class_groups%rowtype;
  v_request_id uuid;
begin
  select * into v_profile from public.profiles where id=(select auth.uid()) and is_active=true and role='student';
  if not found then raise exception 'active_student_required' using errcode='42501'; end if;
  select * into v_group from public.class_groups
  where id=p_group_id and is_active=true and institution_id=v_profile.institution_id
    and (visibility='public' or join_policy='approval');
  if not found then raise exception 'group_not_available_for_requests' using errcode='42501'; end if;
  if v_group.join_policy<>'approval' then raise exception 'join_request_not_required'; end if;
  if exists(select 1 from public.class_group_members where group_id=p_group_id and user_id=v_profile.id) then
    raise exception 'already_a_member';
  end if;
  if length(coalesce(p_message,''))>500 then raise exception 'request_message_too_long'; end if;
  insert into public.class_group_join_requests(group_id,user_id,message)
  values(p_group_id,v_profile.id,btrim(coalesce(p_message,'')))
  on conflict(group_id,user_id) where status='pending' do nothing;
  select id into v_request_id from public.class_group_join_requests
  where group_id=p_group_id and user_id=v_profile.id and status='pending';
  insert into public.user_notifications(user_id,kind,title,body,entity_type,entity_id)
  values(v_group.owner_id,'class_group_join_request','طلب انضمام جديد',
    v_profile.full_name||' طلب الانضمام إلى '+v_group.name,'class_group_join_request',v_request_id)
  on conflict do nothing;
  return v_request_id;
end;
$$;

create or replace function public.cancel_class_group_join_request(p_request_id uuid)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  update public.class_group_join_requests
  set status='cancelled',reviewed_at=now()
  where id=p_request_id and user_id=(select auth.uid()) and status='pending';
  return found;
end;
$$;

create or replace function public.review_class_group_join_request(p_request_id uuid,p_approve boolean)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_request public.class_group_join_requests%rowtype;
  v_group public.class_groups%rowtype;
begin
  select * into v_request from public.class_group_join_requests
  where id=p_request_id for update;
  if not found or not public.can_assist_class_group(v_request.group_id) then
    raise exception 'forbidden' using errcode='42501';
  end if;
  if v_request.status<>'pending' then raise exception 'request_already_reviewed'; end if;
  select * into v_group from public.class_groups where id=v_request.group_id and is_active=true;
  if p_approve then
    insert into public.class_group_members(group_id,user_id,member_role,group_role)
    select v_request.group_id,v_request.user_id,'student','member'
    where exists(select 1 from public.profiles p where p.id=v_request.user_id and p.is_active=true and p.institution_id=v_group.institution_id)
    on conflict(group_id,user_id) do nothing;
    if not found then raise exception 'requester_not_eligible'; end if;
  end if;
  update public.class_group_join_requests
  set status=case when p_approve then 'approved' else 'rejected' end,
      reviewed_by=(select auth.uid()),reviewed_at=now()
  where id=p_request_id;
  insert into public.class_group_activity_logs(group_id,actor_id,action,target_user_id,details)
  values(v_request.group_id,(select auth.uid()),case when p_approve then 'join_request_approved' else 'join_request_rejected' end,
    v_request.user_id,jsonb_build_object('request_id',p_request_id));
  insert into public.user_notifications(user_id,kind,title,body,entity_type,entity_id)
  values(v_request.user_id,'class_group_join_result',
    case when p_approve then 'تم قبول طلب الانضمام' else 'لم تتم الموافقة على طلب الانضمام' end,
    v_group.name,'class_group',v_group.id);
  return true;
end;
$$;

create or replace function public.create_class_group_invite(
  p_group_id uuid,p_valid_days integer default 7,p_max_uses integer default 20
)
returns text
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare v_code text;
begin
  if not public.can_manage_class_group(p_group_id) then raise exception 'forbidden' using errcode='42501'; end if;
  if p_valid_days<1 or p_valid_days>30 or p_max_uses<1 or p_max_uses>200 then
    raise exception 'invalid_invitation_limits';
  end if;
  v_code:=upper(substr(encode(gen_random_bytes(12),'hex'),1,12));
  insert into public.class_group_invites(group_id,invite_code,created_by,expires_at,max_uses)
  values(p_group_id,v_code,(select auth.uid()),now()+make_interval(days=>p_valid_days),p_max_uses);
  insert into public.class_group_activity_logs(group_id,actor_id,action,details)
  values(p_group_id,(select auth.uid()),'invitation_created',jsonb_build_object('expires_in_days',p_valid_days,'max_uses',p_max_uses));
  return v_code;
end;
$$;

create or replace function public.list_class_group_invites(p_group_id uuid)
returns table(id uuid,expires_at timestamptz,max_uses integer,use_count integer,revoked_at timestamptz,created_at timestamptz)
language plpgsql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  if not public.can_manage_class_group(p_group_id) then raise exception 'forbidden' using errcode='42501'; end if;
  return query
  select i.id,i.expires_at,i.max_uses,i.use_count,i.revoked_at,i.created_at
  from public.class_group_invites i
  where i.group_id=p_group_id order by i.created_at desc limit 30;
end;
$$;

create or replace function public.review_class_group_report(p_report_id uuid,p_status text)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare v_group_id uuid;
begin
  if p_status not in ('reviewed','closed') then raise exception 'invalid_report_status'; end if;
  select group_id into v_group_id from public.class_group_reports where id=p_report_id;
  if v_group_id is null or not public.can_manage_class_group(v_group_id) then
    raise exception 'forbidden' using errcode='42501';
  end if;
  update public.class_group_reports
  set status=p_status,reviewed_by=(select auth.uid()),reviewed_at=now()
  where id=p_report_id;
  insert into public.class_group_activity_logs(group_id,actor_id,action,details)
  values(v_group_id,(select auth.uid()),'report_reviewed',jsonb_build_object('report_id',p_report_id,'status',p_status));
  return true;
end;
$$;

create or replace function public.revoke_class_group_invite(p_invite_id uuid)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare v_group_id uuid;
begin
  select group_id into v_group_id from public.class_group_invites where id=p_invite_id;
  if v_group_id is null or not public.can_manage_class_group(v_group_id) then
    raise exception 'forbidden' using errcode='42501';
  end if;
  update public.class_group_invites set revoked_at=now()
  where id=p_invite_id and revoked_at is null;
  return found;
end;
$$;

create or replace function public.list_class_group_members(p_group_id uuid)
returns table(user_id uuid,full_name text,username text,profile_role text,group_role text,joined_at timestamptz)
language plpgsql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  if not public.is_class_group_member(p_group_id) then raise exception 'forbidden' using errcode='42501'; end if;
  return query
  select p.id,coalesce(p.full_name,'عضو'),p.username,p.role,m.group_role,m.joined_at
  from public.class_group_members m join public.profiles p on p.id=m.user_id
  where m.group_id=p_group_id and p.is_active=true
  order by case when m.group_role='owner' then 0 when m.group_role='assistant' then 1 else 2 end,m.joined_at;
end;
$$;

create or replace function public.list_class_group_join_requests(p_group_id uuid)
returns table(id uuid,user_id uuid,full_name text,username text,message text,requested_at timestamptz)
language plpgsql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  if not public.can_assist_class_group(p_group_id) then raise exception 'forbidden' using errcode='42501'; end if;
  return query
  select r.id,p.id,coalesce(p.full_name,'تلميذ'),p.username,r.message,r.requested_at
  from public.class_group_join_requests r join public.profiles p on p.id=r.user_id
  where r.group_id=p_group_id and r.status='pending'
  order by r.requested_at asc limit 100;
end;
$$;

create or replace function public.update_class_group_details(
  p_group_id uuid,p_name text,p_description text,p_group_type text,
  p_visibility text,p_join_policy text,p_subject_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare v_group public.class_groups%rowtype; v_name text;
begin
  if not public.can_manage_class_group(p_group_id) then raise exception 'forbidden' using errcode='42501'; end if;
  v_name:=regexp_replace(btrim(normalize(coalesce(p_name,''),NFKC)),'[[:space:]]+',' ','g');
  if length(v_name)<2 or length(v_name)>80 or length(coalesce(p_description,''))>500 then
    raise exception 'invalid_group_details';
  end if;
  if p_group_type not in ('study_class','revision','collaboration','bem_prep')
    or p_visibility not in ('public','private')
    or p_join_policy not in ('open','approval','invite_only') then raise exception 'invalid_group_settings'; end if;
  if p_visibility='public' and p_join_policy='invite_only' then raise exception 'invalid_join_policy'; end if;
  if p_visibility='private' and p_join_policy='open' then raise exception 'invalid_join_policy'; end if;
  if p_subject_id is not null and not exists(select 1 from public.subjects where id=p_subject_id and is_active=true) then
    raise exception 'invalid_subject';
  end if;
  update public.class_groups set name=v_name,description=btrim(coalesce(p_description,'')),
    group_type=p_group_type,visibility=p_visibility,join_policy=p_join_policy,
    subject_id=p_subject_id,updated_at=now()
  where id=p_group_id;
  insert into public.class_group_activity_logs(group_id,actor_id,action,details)
  values(p_group_id,(select auth.uid()),'group_details_updated',
    jsonb_build_object('visibility',p_visibility,'join_policy',p_join_policy,'group_type',p_group_type));
  return true;
end;
$$;

create or replace function public.set_class_group_member_role(
  p_group_id uuid,p_user_id uuid,p_group_role text
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  if not public.can_manage_class_group(p_group_id) then raise exception 'forbidden' using errcode='42501'; end if;
  if p_group_role not in ('assistant','member') then raise exception 'invalid_member_role'; end if;
  if p_user_id=(select owner_id from public.class_groups where id=p_group_id) then raise exception 'cannot_change_owner_role'; end if;
  update public.class_group_members set group_role=p_group_role
  where group_id=p_group_id and user_id=p_user_id;
  if not found then raise exception 'member_not_found'; end if;
  insert into public.class_group_activity_logs(group_id,actor_id,action,target_user_id,details)
  values(p_group_id,(select auth.uid()),'member_role_updated',p_user_id,jsonb_build_object('group_role',p_group_role));
  return true;
end;
$$;

create or replace function public.remove_class_group_member(p_group_id uuid,p_user_id uuid)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  if not public.can_manage_class_group(p_group_id) then raise exception 'forbidden' using errcode='42501'; end if;
  if p_user_id=(select owner_id from public.class_groups where id=p_group_id) then raise exception 'transfer_ownership_before_removal'; end if;
  delete from public.class_group_members where group_id=p_group_id and user_id=p_user_id;
  if not found then return false; end if;
  insert into public.class_group_activity_logs(group_id,actor_id,action,target_user_id)
  values(p_group_id,(select auth.uid()),'member_removed',p_user_id);
  insert into public.user_notifications(user_id,kind,title,body,entity_type,entity_id)
  values(p_user_id,'class_group_membership','تمت إزالتك من القسم',
    (select name from public.class_groups where id=p_group_id),'class_group',p_group_id);
  return true;
end;
$$;

create or replace function public.transfer_class_group_ownership(p_group_id uuid,p_new_owner_id uuid)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare v_group public.class_groups%rowtype;
begin
  select * into v_group from public.class_groups where id=p_group_id for update;
  if not found or v_group.owner_id is distinct from (select auth.uid()) then
    raise exception 'only_current_owner_can_transfer' using errcode='42501';
  end if;
  if not exists(
    select 1 from public.class_group_members m join public.profiles p on p.id=m.user_id
    where m.group_id=p_group_id and m.user_id=p_new_owner_id and p.is_active=true
      and p.institution_id=v_group.institution_id
  ) then raise exception 'new_owner_must_be_active_member'; end if;
  update public.class_groups set owner_id=p_new_owner_id,updated_at=now() where id=p_group_id;
  return true;
end;
$$;

create or replace function public.leave_class_group(p_group_id uuid)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare v_profile public.profiles%rowtype; v_group public.class_groups%rowtype;
begin
  select * into v_profile from public.profiles where id=(select auth.uid()) and is_active=true;
  if not found then raise exception 'active_profile_required' using errcode='42501'; end if;
  select * into v_group from public.class_groups where id=p_group_id and is_active=true for update;
  if not found or not exists(select 1 from public.class_group_members where group_id=p_group_id and user_id=v_profile.id) then
    raise exception 'membership_not_found';
  end if;
  if v_group.owner_id=v_profile.id then
    update public.class_groups set owner_id=null,updated_at=now() where id=p_group_id;
    select * into v_group from public.class_groups where id=p_group_id;
    if v_group.owner_id=v_profile.id then raise exception 'owner_transfer_failed'; end if;
    if not v_group.is_active then
      delete from public.class_group_members where group_id=p_group_id and user_id=v_profile.id;
      insert into public.class_group_activity_logs(group_id,actor_id,action)
      values(p_group_id,v_profile.id,'last_owner_left_group_archived');
      return true;
    end if;
  end if;
  delete from public.class_group_members where group_id=p_group_id and user_id=v_profile.id;
  insert into public.class_group_activity_logs(group_id,actor_id,action)
  values(p_group_id,v_profile.id,'member_left_group');
  return true;
end;
$$;

create or replace function public.report_class_group_content(
  p_group_id uuid,p_reason text,p_details text default '',p_message_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare v_uid uuid:=(select auth.uid()); v_report_id uuid;
begin
  if not public.is_class_group_member(p_group_id) then raise exception 'group_membership_required' using errcode='42501'; end if;
  if length(btrim(coalesce(p_reason,'')))<3 or length(btrim(p_reason))>80 or length(coalesce(p_details,''))>1200 then
    raise exception 'invalid_report';
  end if;
  if p_message_id is not null and not exists(select 1 from public.class_messages where id=p_message_id and group_id=p_group_id) then
    raise exception 'message_not_in_group';
  end if;
  insert into public.class_group_reports(group_id,reporter_id,message_id,reason,details)
  values(p_group_id,v_uid,p_message_id,btrim(p_reason),btrim(coalesce(p_details,'')))
  returning id into v_report_id;
  insert into public.class_group_activity_logs(group_id,actor_id,action,details)
  values(p_group_id,v_uid,'content_reported',jsonb_build_object('report_id',v_report_id));
  return v_report_id;
end;
$$;

-- Transfer ownership automatically when the owner is deactivated or detached from the institution.
create or replace function public.ensure_class_group_owner_before_update()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare v_candidate uuid;
begin
  if old.owner_id is not null and new.owner_id is null and new.is_active=true then
    select m.user_id into v_candidate
    from public.class_group_members m
    join public.profiles p on p.id=m.user_id
    where m.group_id=new.id and m.user_id<>old.owner_id and p.is_active=true
      and p.institution_id=new.institution_id
    order by case when p.role='student' then 0 else 1 end,m.joined_at
    limit 1;
    if v_candidate is not null then
      new.owner_id:=v_candidate;
    else
      new.is_active:=false;
    end if;
  end if;
  return new;
end;
$$;

create or replace function public.sync_class_group_owner_membership()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare v_role text;
begin
  if new.owner_id is not null and new.owner_id is distinct from old.owner_id then
    update public.class_group_members set group_role='member'
    where group_id=new.id and group_role='owner' and user_id<>new.owner_id;
    select role into v_role from public.profiles where id=new.owner_id and is_active=true;
    if v_role is not null then
      insert into public.class_group_members(group_id,user_id,member_role,group_role)
      values(new.id,new.owner_id,case when v_role='teacher' then 'teacher' else 'student' end,'owner')
      on conflict(group_id,user_id) do update set group_role='owner';
    end if;
    insert into public.class_group_activity_logs(group_id,actor_id,action,target_user_id)
    values(new.id,new.owner_id,'ownership_transferred',new.owner_id);
  end if;
  return new;
end;
$$;

create or replace function public.transfer_disabled_profile_class_groups()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare g record;
begin
  if old.is_active=true and (new.is_active=false or new.institution_id is distinct from old.institution_id) then
    for g in select id from public.class_groups where owner_id=old.id loop
      update public.class_groups set owner_id=null,updated_at=now() where id=g.id;
    end loop;
  end if;
  return new;
end;
$$;

drop trigger if exists class_group_owner_before_update on public.class_groups;
create trigger class_group_owner_before_update
  before update of owner_id on public.class_groups
  for each row execute function public.ensure_class_group_owner_before_update();
drop trigger if exists class_group_owner_membership_after_update on public.class_groups;
create trigger class_group_owner_membership_after_update
  after update of owner_id on public.class_groups
  for each row execute function public.sync_class_group_owner_membership();
drop trigger if exists profile_class_group_owner_transfer on public.profiles;
create trigger profile_class_group_owner_transfer
  after update of is_active,institution_id on public.profiles
  for each row execute function public.transfer_disabled_profile_class_groups();

-- Replace the former student/teacher invite RPC with an expiring, revocable invitation flow.
revoke all on function public.create_managed_class_group(text,text,text,text,text,uuid,text) from public, anon;
grant execute on function public.create_managed_class_group(text,text,text,text,text,uuid,text) to authenticated;
revoke all on function public.create_class_group(text,uuid,text) from public, anon;
revoke all on function public.create_student_class_group(text,text,text,text,text,uuid,text) from public, anon;
revoke all on function public.join_class_group(text) from public, anon;
revoke all on function public.list_public_class_groups() from public, anon;
revoke all on function public.join_public_class_group(uuid) from public, anon;
revoke all on function public.request_class_group_join(uuid,text) from public, anon;
revoke all on function public.cancel_class_group_join_request(uuid) from public, anon;
revoke all on function public.review_class_group_join_request(uuid,boolean) from public, anon;
revoke all on function public.list_class_group_invites(uuid) from public, anon;
revoke all on function public.review_class_group_report(uuid,text) from public, anon;
revoke all on function public.create_class_group_invite(uuid,integer,integer) from public, anon;
revoke all on function public.revoke_class_group_invite(uuid) from public, anon;
revoke all on function public.list_class_group_members(uuid) from public, anon;
revoke all on function public.list_class_group_join_requests(uuid) from public, anon;
revoke all on function public.update_class_group_details(uuid,text,text,text,text,text,uuid) from public, anon;
revoke all on function public.set_class_group_member_role(uuid,uuid,text) from public, anon;
revoke all on function public.remove_class_group_member(uuid,uuid) from public, anon;
revoke all on function public.transfer_class_group_ownership(uuid,uuid) from public, anon;
revoke all on function public.leave_class_group(uuid) from public, anon;
revoke all on function public.report_class_group_content(uuid,text,text,uuid) from public, anon;
revoke all on function public.can_manage_class_group(uuid) from public, anon;
revoke all on function public.can_assist_class_group(uuid) from public, anon;

grant execute on function public.create_class_group(text,uuid,text) to authenticated;
grant execute on function public.create_student_class_group(text,text,text,text,text,uuid,text) to authenticated;
grant execute on function public.join_class_group(text) to authenticated;
grant execute on function public.list_public_class_groups() to authenticated;
grant execute on function public.join_public_class_group(uuid) to authenticated;
grant execute on function public.request_class_group_join(uuid,text) to authenticated;
grant execute on function public.cancel_class_group_join_request(uuid) to authenticated;
grant execute on function public.review_class_group_join_request(uuid,boolean) to authenticated;
grant execute on function public.list_class_group_invites(uuid) to authenticated;
grant execute on function public.review_class_group_report(uuid,text) to authenticated;
grant execute on function public.create_class_group_invite(uuid,integer,integer) to authenticated;
grant execute on function public.revoke_class_group_invite(uuid) to authenticated;
grant execute on function public.list_class_group_members(uuid) to authenticated;
grant execute on function public.list_class_group_join_requests(uuid) to authenticated;
grant execute on function public.update_class_group_details(uuid,text,text,text,text,text,uuid) to authenticated;
grant execute on function public.set_class_group_member_role(uuid,uuid,text) to authenticated;
grant execute on function public.remove_class_group_member(uuid,uuid) to authenticated;
grant execute on function public.transfer_class_group_ownership(uuid,uuid) to authenticated;
grant execute on function public.leave_class_group(uuid) to authenticated;
grant execute on function public.report_class_group_content(uuid,text,text,uuid) to authenticated;
grant execute on function public.can_manage_class_group(uuid) to authenticated, service_role;
grant execute on function public.can_assist_class_group(uuid) to authenticated, service_role;

commit;
