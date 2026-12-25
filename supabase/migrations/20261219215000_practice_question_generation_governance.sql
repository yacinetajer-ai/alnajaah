-- Governance and audit trail for supervised AI question generation.
-- All generated questions remain drafts; publishing continues through the review RPC.
begin;

alter table public.practice_questions
  add column if not exists question_origin text not null default 'manual',
  add column if not exists generation_run_id uuid,
  add column if not exists generation_provider text,
  add column if not exists generation_model text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid='public.practice_questions'::regclass
      and conname='practice_questions_question_origin_check'
  ) then
    alter table public.practice_questions
      add constraint practice_questions_question_origin_check
      check (question_origin in ('manual','ai_generated'));
  end if;
end $$;

create table if not exists public.practice_question_generation_runs (
  id uuid primary key default gen_random_uuid(),
  requested_by uuid not null references public.profiles(id) on delete restrict,
  subject_id uuid not null references public.subjects(id) on delete restrict,
  lesson_id uuid not null references public.lessons(id) on delete restrict,
  question_type text not null check (question_type in ('multiple_choice','true_false','short_answer','essay')),
  difficulty smallint not null check (difficulty between 1 and 3),
  requested_count smallint not null check (requested_count between 1 and 5),
  generated_count smallint not null default 0 check (generated_count between 0 and 5),
  duplicate_count smallint not null default 0 check (duplicate_count between 0 and 5),
  provider text,
  model text,
  status text not null default 'started' check (status in ('started','completed','failed')),
  error_message text,
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  check (generated_count + duplicate_count <= requested_count)
);

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid='public.practice_questions'::regclass
      and conname='practice_questions_generation_run_id_fkey'
  ) then
    alter table public.practice_questions
      add constraint practice_questions_generation_run_id_fkey
      foreign key (generation_run_id)
      references public.practice_question_generation_runs(id)
      on delete set null;
  end if;
end $$;

create index if not exists practice_question_generation_runs_daily_idx
  on public.practice_question_generation_runs(requested_by,created_at desc);
create index if not exists practice_question_generation_runs_subject_idx
  on public.practice_question_generation_runs(subject_id,lesson_id,created_at desc);
create index if not exists practice_questions_generation_run_idx
  on public.practice_questions(generation_run_id)
  where generation_run_id is not null;

alter table public.practice_question_generation_runs enable row level security;

drop policy if exists practice_question_generation_runs_superadmin_read
  on public.practice_question_generation_runs;
create policy practice_question_generation_runs_superadmin_read
  on public.practice_question_generation_runs
  for select to authenticated
  using (
    requested_by=(select auth.uid())
    and exists(
      select 1 from public.profiles p
      where p.id=(select auth.uid()) and p.is_active=true and p.role='super_admin'
    )
  );

revoke all on public.practice_question_generation_runs from public,anon,authenticated;
grant select on public.practice_question_generation_runs to authenticated;

create or replace function public.begin_practice_question_generation(
  p_subject_id uuid,
  p_lesson_id uuid,
  p_question_type text,
  p_difficulty integer,
  p_requested_count integer
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_uid uuid:=(select auth.uid());
  v_daily integer;
  v_weekly integer;
  v_run_id uuid;
begin
  if not exists(
    select 1 from public.profiles p
    where p.id=v_uid and p.is_active=true and p.role='super_admin'
  ) then raise exception 'super_admin_required' using errcode='42501'; end if;
  if p_requested_count is null or p_requested_count<1 or p_requested_count>5 then
    raise exception 'generation_batch_must_be_1_to_5';
  end if;
  if p_question_type not in ('multiple_choice','true_false','short_answer','essay') then
    raise exception 'unsupported_question_type';
  end if;
  if p_difficulty not between 1 and 3 then raise exception 'invalid_question_difficulty'; end if;
  if not exists(select 1 from public.subjects s where s.id=p_subject_id and s.is_active=true) then
    raise exception 'active_subject_required';
  end if;
  if not exists(
    select 1 from public.lessons l
    where l.id=p_lesson_id and l.subject_id=p_subject_id and l.is_published=true
      and (l.institution_id is null or l.institution_id=(select p.institution_id from public.profiles p where p.id=v_uid))
  ) then raise exception 'published_lesson_not_available'; end if;

  -- Serialize quota checks for this super-admin. A forged client-side count cannot bypass these limits.
  perform pg_advisory_xact_lock(hashtextextended(v_uid::text||':practice-question-generation',0));
  select coalesce(sum(requested_count),0)::integer into v_daily
  from public.practice_question_generation_runs
  where requested_by=v_uid and created_at>=date_trunc('day',now());

  select coalesce(sum(requested_count),0)::integer into v_weekly
  from public.practice_question_generation_runs
  where requested_by=v_uid and created_at>=now()-interval '7 days';

  if v_daily+p_requested_count>20 then raise exception 'daily_question_generation_limit_reached'; end if;
  if v_weekly+p_requested_count>60 then raise exception 'weekly_question_generation_limit_reached'; end if;

  insert into public.practice_question_generation_runs(
    requested_by,subject_id,lesson_id,question_type,difficulty,requested_count,status
  ) values(v_uid,p_subject_id,p_lesson_id,p_question_type,p_difficulty,p_requested_count,'started')
  returning id into v_run_id;
  return v_run_id;
end;
$$;

create or replace function public.attach_generated_practice_question(
  p_question_id uuid,
  p_run_id uuid,
  p_provider text,
  p_model text
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_uid uuid:=(select auth.uid());
  v_run public.practice_question_generation_runs%rowtype;
begin
  if not exists(
    select 1 from public.profiles p
    where p.id=v_uid and p.is_active=true and p.role='super_admin'
  ) then raise exception 'super_admin_required' using errcode='42501'; end if;
  select * into v_run from public.practice_question_generation_runs
  where id=p_run_id and requested_by=v_uid and status='started' for update;
  if not found then raise exception 'generation_run_not_owned_or_open'; end if;

  update public.practice_questions q
  set question_origin='ai_generated',
      generation_run_id=p_run_id,
      generation_provider=nullif(left(btrim(coalesce(p_provider,'')),100),''),
      generation_model=nullif(left(btrim(coalesce(p_model,'')),160),''),
      updated_at=now()
  where q.id=p_question_id
    and q.created_by=v_uid
    and q.status='draft'
    and q.subject_id=v_run.subject_id
    and q.lesson_id=v_run.lesson_id;
  if not found then raise exception 'draft_question_not_owned_or_mismatched'; end if;
  return true;
end;
$$;

create or replace function public.finish_practice_question_generation(
  p_run_id uuid,
  p_status text,
  p_generated_count integer,
  p_duplicate_count integer,
  p_provider text default null,
  p_model text default null,
  p_error_message text default null
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_uid uuid:=(select auth.uid());
  v_run public.practice_question_generation_runs%rowtype;
begin
  if not exists(
    select 1 from public.profiles p
    where p.id=v_uid and p.is_active=true and p.role='super_admin'
  ) then raise exception 'super_admin_required' using errcode='42501'; end if;
  if p_status not in ('completed','failed') then raise exception 'invalid_generation_run_status'; end if;
  if coalesce(p_generated_count,-1)<0 or p_generated_count>5
    or coalesce(p_duplicate_count,-1)<0 or p_duplicate_count>5 then
    raise exception 'invalid_generation_result_counts';
  end if;
  select * into v_run from public.practice_question_generation_runs
  where id=p_run_id and requested_by=v_uid and status='started' for update;
  if not found then raise exception 'generation_run_not_owned_or_open'; end if;
  if p_generated_count+p_duplicate_count>v_run.requested_count then
    raise exception 'generation_result_exceeds_request';
  end if;
  if p_status='completed' and p_generated_count<1 then
    raise exception 'completed_run_requires_saved_questions';
  end if;
  update public.practice_question_generation_runs
  set status=p_status,generated_count=p_generated_count,duplicate_count=p_duplicate_count,
      provider=nullif(left(btrim(coalesce(p_provider,'')),100),''),
      model=nullif(left(btrim(coalesce(p_model,'')),160),''),
      error_message=nullif(left(btrim(coalesce(p_error_message,'')),500),''),
      completed_at=now()
  where id=p_run_id;
  return true;
end;
$$;

revoke all on function public.begin_practice_question_generation(uuid,uuid,text,integer,integer) from public,anon;
revoke all on function public.attach_generated_practice_question(uuid,uuid,text,text) from public,anon;
revoke all on function public.finish_practice_question_generation(uuid,text,integer,integer,text,text,text) from public,anon;

grant execute on function public.begin_practice_question_generation(uuid,uuid,text,integer,integer) to authenticated;
grant execute on function public.attach_generated_practice_question(uuid,uuid,text,text) to authenticated;
grant execute on function public.finish_practice_question_generation(uuid,text,integer,integer,text,text,text) to authenticated;

commit;
