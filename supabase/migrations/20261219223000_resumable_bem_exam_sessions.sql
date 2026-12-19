-- Resumable BEM exam sessions for verified official PDF papers.
-- No score is invented for free-text answers; the session stores a digital answer sheet.
begin;

alter table public.exam_papers
  add column if not exists duration_minutes integer;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid='public.exam_papers'::regclass
      and conname='exam_papers_duration_minutes_check'
  ) then
    alter table public.exam_papers
      add constraint exam_papers_duration_minutes_check
      check (duration_minutes is null or duration_minutes between 30 and 240);
  end if;
end $$;

create table if not exists public.bem_exam_sessions (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete cascade,
  exam_paper_id uuid not null references public.exam_papers(id) on delete restrict,
  status text not null default 'in_progress'
    check (status in ('in_progress','submitted','expired','abandoned')),
  duration_seconds integer check (duration_seconds is null or duration_seconds between 1800 and 14400),
  started_at timestamptz not null default now(),
  due_at timestamptz,
  submitted_at timestamptz,
  last_saved_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists bem_exam_sessions_one_active_per_student_paper
  on public.bem_exam_sessions(student_id,exam_paper_id)
  where status='in_progress';
create index if not exists bem_exam_sessions_student_history
  on public.bem_exam_sessions(student_id,started_at desc);

create table if not exists public.bem_exam_session_answers (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.bem_exam_sessions(id) on delete cascade,
  question_ref text not null,
  response text not null default '',
  answer_version bigint not null default 0,
  saved_at timestamptz not null default now(),
  unique(session_id,question_ref),
  check (length(btrim(question_ref)) between 1 and 120),
  check (length(response)<=12000)
);
create index if not exists bem_exam_session_answers_session_idx
  on public.bem_exam_session_answers(session_id,question_ref);

alter table public.bem_exam_sessions enable row level security;
alter table public.bem_exam_session_answers enable row level security;

drop policy if exists bem_exam_sessions_read_own on public.bem_exam_sessions;
create policy bem_exam_sessions_read_own on public.bem_exam_sessions
  for select to authenticated
  using (student_id=(select auth.uid()));

drop policy if exists bem_exam_session_answers_read_own on public.bem_exam_session_answers;
create policy bem_exam_session_answers_read_own on public.bem_exam_session_answers
  for select to authenticated
  using (
    exists (
      select 1 from public.bem_exam_sessions s
      where s.id=session_id and s.student_id=(select auth.uid())
    )
  );

revoke all on public.bem_exam_sessions,public.bem_exam_session_answers from public,anon,authenticated;
grant select on public.bem_exam_sessions,public.bem_exam_session_answers to authenticated;

create or replace function public.admin_set_bem_exam_duration(
  p_exam_paper_id uuid,
  p_duration_minutes integer
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  if not exists (
    select 1 from public.profiles p
    where p.id=(select auth.uid()) and p.is_active=true and p.role='super_admin'
  ) then raise exception 'super_admin_required' using errcode='42501'; end if;
  if p_duration_minutes is not null and p_duration_minutes not between 30 and 240 then
    raise exception 'duration_must_be_30_to_240_minutes';
  end if;
  update public.exam_papers
  set duration_minutes=p_duration_minutes
  where id=p_exam_paper_id
    and exam_type='BEM'
    and is_official=true
    and verification_status='verified'
    and is_published=true;
  if not found then raise exception 'verified_published_bem_paper_required'; end if;
  return true;
end;
$$;

create or replace function public.start_bem_exam_session(p_exam_paper_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_uid uuid:=(select auth.uid());
  v_profile public.profiles%rowtype;
  v_exam public.exam_papers%rowtype;
  v_session public.bem_exam_sessions%rowtype;
  v_duration integer;
  v_resumed boolean:=false;
begin
  select * into v_profile from public.profiles
  where id=v_uid and is_active=true and role='student';
  if not found then raise exception 'active_student_required' using errcode='42501'; end if;

  select * into v_exam from public.exam_papers
  where id=p_exam_paper_id
    and exam_type='BEM'
    and is_published=true
    and is_official=true
    and verification_status='verified'
    and (institution_id is null or institution_id=v_profile.institution_id);
  if not found then raise exception 'verified_published_bem_exam_not_available' using errcode='42501'; end if;
  if coalesce(cardinality(v_exam.image_paths),0)=0 then raise exception 'exam_paper_pdf_missing'; end if;

  perform pg_advisory_xact_lock(hashtextextended(v_uid::text||':'||p_exam_paper_id::text,0));
  select * into v_session from public.bem_exam_sessions
  where student_id=v_uid and exam_paper_id=p_exam_paper_id and status='in_progress'
  order by started_at desc limit 1 for update;

  if found then
    if v_session.due_at is not null and v_session.due_at<=now() then
      update public.bem_exam_sessions set status='expired',updated_at=now()
      where id=v_session.id returning * into v_session;
    else
      v_resumed:=true;
      return jsonb_build_object(
        'session_id',v_session.id,'status',v_session.status,
        'duration_seconds',v_session.duration_seconds,'started_at',v_session.started_at,
        'due_at',v_session.due_at,'last_saved_at',v_session.last_saved_at,'resumed',true
      );
    end if;
  end if;

  v_duration:=v_exam.duration_minutes;
  insert into public.bem_exam_sessions(
    student_id,exam_paper_id,duration_seconds,due_at
  ) values (
    v_uid,p_exam_paper_id,
    case when v_duration is null then null else v_duration*60 end,
    case when v_duration is null then null else now()+make_interval(mins=>v_duration) end
  ) returning * into v_session;

  return jsonb_build_object(
    'session_id',v_session.id,'status',v_session.status,
    'duration_seconds',v_session.duration_seconds,'started_at',v_session.started_at,
    'due_at',v_session.due_at,'last_saved_at',v_session.last_saved_at,'resumed',false
  );
end;
$$;

create or replace function public.save_bem_exam_session_answer(
  p_session_id uuid,
  p_question_ref text,
  p_response text,
  p_expected_version bigint default 0
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_uid uuid:=(select auth.uid());
  v_session public.bem_exam_sessions%rowtype;
  v_answer public.bem_exam_session_answers%rowtype;
begin
  if not exists(
    select 1 from public.profiles p
    where p.id=v_uid and p.is_active=true and p.role='student'
  ) then raise exception 'active_student_required' using errcode='42501'; end if;
  select * into v_session from public.bem_exam_sessions
  where id=p_session_id and student_id=v_uid for update;
  if not found then raise exception 'exam_session_not_found' using errcode='42501'; end if;
  if v_session.status<>'in_progress' then raise exception 'exam_session_not_editable'; end if;
  if v_session.due_at is not null and v_session.due_at<=now() then
    update public.bem_exam_sessions
    set status='expired',updated_at=now()
    where id=p_session_id;
    return jsonb_build_object('session_id',p_session_id,'status','expired','saved',false);
  end if;
  if length(btrim(coalesce(p_question_ref,''))) not between 1 and 120 then
    raise exception 'invalid_question_reference';
  end if;
  if length(coalesce(p_response,''))>12000 then raise exception 'exam_answer_too_large'; end if;

  select * into v_answer from public.bem_exam_session_answers
  where session_id=p_session_id and question_ref=btrim(p_question_ref) for update;
  if found then
    if v_answer.answer_version<>coalesce(p_expected_version,0) then
      raise exception 'exam_answer_version_conflict' using errcode='40001';
    end if;
    update public.bem_exam_session_answers
    set response=coalesce(p_response,''),answer_version=answer_version+1,saved_at=now()
    where id=v_answer.id returning * into v_answer;
  else
    if coalesce(p_expected_version,0)<>0 then raise exception 'exam_answer_version_conflict' using errcode='40001'; end if;
    insert into public.bem_exam_session_answers(session_id,question_ref,response)
    values(p_session_id,btrim(p_question_ref),coalesce(p_response,''))
    returning * into v_answer;
  end if;
  update public.bem_exam_sessions set last_saved_at=now(),updated_at=now() where id=p_session_id;

  return jsonb_build_object(
    'session_id',p_session_id,'question_ref',v_answer.question_ref,
    'answer_version',v_answer.answer_version,'saved_at',v_answer.saved_at
  );
end;
$$;

create or replace function public.submit_bem_exam_session(p_session_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_uid uuid:=(select auth.uid());
  v_session public.bem_exam_sessions%rowtype;
  v_answers jsonb;
begin
  if not exists(
    select 1 from public.profiles p
    where p.id=v_uid and p.is_active=true and p.role='student'
  ) then raise exception 'active_student_required' using errcode='42501'; end if;
  select * into v_session from public.bem_exam_sessions
  where id=p_session_id and student_id=v_uid for update;
  if not found then raise exception 'exam_session_not_found' using errcode='42501'; end if;

  if v_session.status='submitted' then
    select coalesce(jsonb_agg(jsonb_build_object(
      'question_ref',a.question_ref,'response',a.response,'saved_at',a.saved_at
    ) order by a.question_ref),'[]'::jsonb)
    into v_answers from public.bem_exam_session_answers a where a.session_id=p_session_id;
    return jsonb_build_object('session_id',p_session_id,'status','submitted','submitted_at',v_session.submitted_at,'answers',v_answers,'idempotent',true);
  end if;

  if v_session.status<>'in_progress' then
    return jsonb_build_object('session_id',p_session_id,'status',v_session.status,'answers','[]'::jsonb,'idempotent',true);
  end if;

  if v_session.due_at is not null and v_session.due_at<=now() then
    update public.bem_exam_sessions set status='expired',updated_at=now() where id=p_session_id returning * into v_session;
    select coalesce(jsonb_agg(jsonb_build_object(
      'question_ref',a.question_ref,'response',a.response,'saved_at',a.saved_at
    ) order by a.question_ref),'[]'::jsonb)
    into v_answers from public.bem_exam_session_answers a where a.session_id=p_session_id;
    return jsonb_build_object('session_id',p_session_id,'status','expired','answers',v_answers,'idempotent',true);
  end if;

  update public.bem_exam_sessions
  set status='submitted',submitted_at=now(),updated_at=now()
  where id=p_session_id returning * into v_session;

  select coalesce(jsonb_agg(jsonb_build_object(
    'question_ref',a.question_ref,'response',a.response,'saved_at',a.saved_at
  ) order by a.question_ref),'[]'::jsonb)
  into v_answers from public.bem_exam_session_answers a where a.session_id=p_session_id;

  return jsonb_build_object(
    'session_id',p_session_id,'status','submitted',
    'submitted_at',v_session.submitted_at,'answers',v_answers,'idempotent',false
  );
end;
$$;

revoke all on function public.admin_set_bem_exam_duration(uuid,integer) from public,anon;
revoke all on function public.start_bem_exam_session(uuid) from public,anon;
revoke all on function public.save_bem_exam_session_answer(uuid,text,text,bigint) from public,anon;
revoke all on function public.submit_bem_exam_session(uuid) from public,anon;
grant execute on function public.admin_set_bem_exam_duration(uuid,integer) to authenticated;
grant execute on function public.start_bem_exam_session(uuid) to authenticated;
grant execute on function public.save_bem_exam_session_answer(uuid,text,text,bigint) to authenticated;
grant execute on function public.submit_bem_exam_session(uuid) to authenticated;

commit;
