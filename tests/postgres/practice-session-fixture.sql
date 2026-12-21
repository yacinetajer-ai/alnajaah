-- Minimal Supabase-compatible schema fixture for real PostgreSQL security tests.
-- This is isolated test data, not a production schema dump.
create extension if not exists pgcrypto;

do $$ begin create role anon nologin; exception when duplicate_object then null; end $$;
do $$ begin create role authenticated nologin; exception when duplicate_object then null; end $$;
do $$ begin create role service_role nologin bypassrls; exception when duplicate_object then null; end $$;

create schema if not exists auth;
create table auth.users(id uuid primary key);
create or replace function auth.uid()
returns uuid language sql stable
as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
grant usage on schema auth to anon,authenticated,service_role;
grant execute on function auth.uid() to anon,authenticated,service_role;

create table public.ai_provider_configs(
  id uuid primary key default gen_random_uuid(),
  name text not null,
  provider_type text not null,
  model_id text not null,
  base_url text,
  account_id text,
  is_enabled boolean not null default false,
  priority integer not null default 100,
  last_status text not null default 'not_tested',
  last_error text,
  last_tested_at timestamptz,
  secret_id uuid,
  monthly_quota integer,
  monthly_requests integer not null default 0,
  quota_period date not null default current_date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.institutions(id uuid primary key default gen_random_uuid());
create table public.profiles(
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null,
  is_active boolean not null default true,
  institution_id uuid references public.institutions(id)
);
create table public.subjects(id uuid primary key default gen_random_uuid(),name text not null,is_active boolean not null default true);
create table public.lessons(
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects(id),
  institution_id uuid references public.institutions(id),
  title text not null,
  is_published boolean not null default true,
  term text,
  lesson_order integer default 1,
  detailed_content text,
  content text,
  created_at timestamptz not null default now()
);
create table public.practice_questions(
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects(id),
  lesson_id uuid references public.lessons(id),
  institution_id uuid references public.institutions(id),
  skill_code text not null,
  skill_label text not null,
  difficulty smallint not null default 2,
  question_type text not null,
  prompt text not null,
  options jsonb not null default '[]'::jsonb,
  source_label text,
  status text not null default 'draft',
  created_by uuid references auth.users(id),
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  max_points numeric(6,2) not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.practice_answer_keys(
  question_id uuid primary key references public.practice_questions(id) on delete cascade,
  correct_answer jsonb not null,
  explanation text not null default '',
  grading_rubric jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.practice_attempts(
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references auth.users(id),
  mode text not null default 'practice',
  status text not null default 'in_progress',
  total_questions integer not null default 0,
  objective_questions integer not null default 0,
  correct_count integer not null default 0,
  pending_review_count integer not null default 0,
  score numeric(5,2),
  started_at timestamptz not null default now(),
  submitted_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  context jsonb not null default '{}'::jsonb,
  duration_seconds integer,
  expires_at timestamptz
);
create table public.practice_attempt_answers(
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null references public.practice_attempts(id) on delete cascade,
  question_id uuid not null references public.practice_questions(id),
  response jsonb,
  is_correct boolean,
  points numeric(6,2),
  feedback text not null default '',
  answered_at timestamptz not null default now(),
  answer_version bigint not null default 0,
  saved_at timestamptz,
  unique(attempt_id,question_id)
);
create table public.student_skill_mastery(
  student_id uuid not null references auth.users(id),
  subject_id uuid not null references public.subjects(id),
  skill_code text not null,
  skill_label text not null,
  mastery_score numeric(5,4) not null default 0,
  evidence_count integer not null default 0,
  correct_count integer not null default 0,
  confidence numeric(5,4) not null default 0,
  last_practiced_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key(student_id,subject_id,skill_code)
);
create table public.student_study_plan_items(
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references auth.users(id),
  subject_id uuid not null references public.subjects(id),
  skill_code text not null,
  title text not null,
  description text not null default '',
  source_attempt_id uuid references public.practice_attempts(id),
  priority smallint not null default 2,
  status text not null default 'pending',
  due_at timestamptz not null default now(),
  completed_at timestamptz,
  created_at timestamptz not null default now()
);

create or replace function public.current_profile_role()
returns text language sql stable security definer set search_path=pg_catalog,public
as $$ select p.role from public.profiles p where p.id=(select auth.uid()) and p.is_active $$;
create or replace function public.current_institution_id()
returns uuid language sql stable security definer set search_path=pg_catalog,public
as $$ select p.institution_id from public.profiles p where p.id=(select auth.uid()) and p.is_active $$;
create or replace function public.is_super_admin()
returns boolean language sql stable security definer set search_path=pg_catalog,public
as $$ select exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_active and p.role='super_admin') $$;
grant execute on function public.current_profile_role(),public.current_institution_id(),public.is_super_admin() to anon,authenticated,service_role;

alter table public.practice_questions enable row level security;
create policy practice_questions_read_published on public.practice_questions
for select to anon,authenticated using (status='published');
create policy practice_questions_select_scope on public.practice_questions
for select to anon,authenticated using (status='published');
grant select on public.practice_questions to anon,authenticated;

-- Minimal trusted grading function, called only from submit_practice_session after
-- that wrapper validates exact session membership. The real application function
-- is exercised in the main project tests; this fixture isolates the new boundary.
create or replace function public.submit_practice_attempt(p_answers jsonb,p_mode text default 'practice')
returns jsonb language plpgsql security definer set search_path=pg_catalog,public
as $$
declare
  v_uid uuid:=auth.uid();
  v_attempt uuid;
  v_item jsonb;
  v_q public.practice_questions%rowtype;
  v_key public.practice_answer_keys%rowtype;
  v_correct boolean;
  v_count integer:=0;
  v_good integer:=0;
begin
  insert into public.practice_attempts(student_id,mode,status,total_questions)
  values(v_uid,p_mode,'in_progress',jsonb_array_length(p_answers)) returning id into v_attempt;
  for v_item in select value from jsonb_array_elements(p_answers)
  loop
    select * into v_q from public.practice_questions where id=(v_item->>'question_id')::uuid;
    select * into v_key from public.practice_answer_keys where question_id=v_q.id;
    v_correct:=coalesce(v_item->'response'=v_key.correct_answer,false);
    insert into public.practice_attempt_answers(attempt_id,question_id,response,is_correct,points)
    values(v_attempt,v_q.id,v_item->'response',v_correct,case when v_correct then 1 else 0 end);
    if v_correct then v_good:=v_good+1; end if;
    v_count:=v_count+1;
  end loop;
  update public.practice_attempts set status='submitted',objective_questions=v_count,correct_count=v_good,
    score=round((v_good::numeric/nullif(v_count,0))*100,2),submitted_at=now() where id=v_attempt;
  return jsonb_build_object('attempt_id',v_attempt,'total_questions',v_count,
    'objective_questions',v_count,'correct_count',v_good,'pending_review_count',0,
    'score',round((v_good::numeric/nullif(v_count,0))*100,2),'status','submitted');
end;
$$;

create or replace function public.start_learning_stage_attempt(p_question_ids uuid[],p_lesson_id uuid)
returns uuid language plpgsql security definer set search_path=pg_catalog,public
as $$
declare v_uid uuid:=auth.uid(); v_attempt uuid;
begin
  insert into public.practice_attempts(student_id,mode,status,total_questions,context)
  values(v_uid,'practice','in_progress',cardinality(p_question_ids),
    jsonb_build_object('kind','learning_stage','lesson_id',p_lesson_id::text))
  returning id into v_attempt;
  insert into public.practice_attempt_answers(attempt_id,question_id)
  select v_attempt,x from unnest(p_question_ids) x;
  return v_attempt;
end;
$$;


-- Additional relations required by the 6.5 teacher-scoped review lifecycle.
create table if not exists public.class_groups(
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id),
  name text not null default 'Test class',
  grade text not null default '4 متوسط',
  academic_year text not null default '2026-2027',
  subject_id uuid references public.subjects(id),
  teacher_id uuid not null references public.profiles(id),
  invite_code text unique default upper(substr(encode(gen_random_bytes(8),'hex'),1,10)),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.audit_logs(
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id),
  action text not null,
  entity_type text not null,
  entity_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);


-- Legacy lesson progress exists in production before the resumable assessment migration.
create table if not exists public.lesson_progress(
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete cascade,
  lesson_id uuid not null references public.lessons(id) on delete cascade,
  completed_at timestamptz,
  progress_percent integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(student_id,lesson_id)
);
alter table public.lesson_progress enable row level security;


-- Existing official exam catalogue is part of the production baseline.
create table if not exists public.exam_papers(
  id uuid primary key default gen_random_uuid(),
  institution_id uuid references public.institutions(id) on delete cascade,
  subject_id uuid references public.subjects(id) on delete restrict,
  title text not null default 'Fixture BEM paper',
  exam_type text not null default 'BEM',
  is_official boolean not null default false,
  verification_status text not null default 'pending',
  is_published boolean not null default false,
  image_paths text[] not null default '{}',
  created_at timestamptz not null default now()
);
alter table public.exam_papers enable row level security;


create table if not exists public.class_group_members(
  group_id uuid not null references public.class_groups(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  member_role text not null default 'student' check (member_role in ('teacher','student')),
  joined_at timestamptz not null default now(),
  primary key(group_id,user_id)
);
alter table public.class_group_members enable row level security;


create table if not exists public.class_messages(
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.class_groups(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  content text not null default '',
  created_at timestamptz not null default now()
);
alter table public.class_messages enable row level security;


-- Authorization helpers that exist in the production baseline before this migration.
create or replace function public.can_manage_class_group(p_group_id uuid)
returns boolean language sql stable security definer set search_path=pg_catalog,public
as $fn$
  select exists(
    select 1 from public.class_groups g
    join public.profiles p on p.id=auth.uid()
    where g.id=p_group_id and p.is_active=true
      and ((g.teacher_id=p.id and p.role in ('teacher','institution_admin'))
        or p.role='super_admin'
        or (p.role='institution_admin' and g.institution_id=p.institution_id))
  );
$fn$;
create or replace function public.is_class_group_member(p_group_id uuid)
returns boolean language sql stable security definer set search_path=pg_catalog,public
as $fn$
  select exists(
    select 1 from public.profiles p
    where p.id=auth.uid() and p.is_active=true
      and (p.role='super_admin' or exists(
        select 1 from public.class_groups g
        where g.id=p_group_id and g.is_active=true
          and ((p.role='institution_admin' and g.institution_id=p.institution_id)
            or exists(select 1 from public.class_group_members m where m.group_id=g.id and m.user_id=p.id))
      ))
  );
$fn$;
