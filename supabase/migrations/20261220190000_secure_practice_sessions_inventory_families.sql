begin;

-- Provider health circuit state is metadata only; it stores no credentials.
alter table public.ai_provider_configs
  add column if not exists circuit_state text not null default 'closed',
  add column if not exists consecutive_failures integer not null default 0,
  add column if not exists circuit_open_until timestamptz,
  add column if not exists last_success_at timestamptz,
  add column if not exists question_json_capable boolean not null default false;

update public.ai_provider_configs
set question_json_capable=true
where last_error='capability:question-json-v1' and question_json_capable=false;

do $fn$
begin
  if not exists(select 1 from pg_constraint where conrelid='public.ai_provider_configs'::regclass and conname='ai_provider_configs_circuit_state_check') then
    alter table public.ai_provider_configs add constraint ai_provider_configs_circuit_state_check
      check (circuit_state in ('closed','open','half_open'));
  end if;
  if not exists(select 1 from pg_constraint where conrelid='public.ai_provider_configs'::regclass and conname='ai_provider_configs_consecutive_failures_check') then
    alter table public.ai_provider_configs add constraint ai_provider_configs_consecutive_failures_check
      check (consecutive_failures between 0 and 100);
  end if;
end;
$fn$;

-- Private, server-issued practice sessions. Students never receive direct SELECT
-- on the question bank; only the session RPC returns assigned question payloads.
create table if not exists public.practice_question_families (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects(id) on delete restrict,
  lesson_id uuid references public.lessons(id) on delete set null,
  skill_code text not null,
  learning_objective text not null default '',
  cognitive_level text not null default 'understand',
  difficulty smallint not null check (difficulty between 1 and 3),
  question_type text not null check (question_type in ('multiple_choice','true_false','short_answer','essay')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.practice_questions
  add column if not exists family_id uuid,
  add column if not exists learning_objective text not null default '',
  add column if not exists cognitive_level text not null default 'understand',
  add column if not exists prompt_fingerprint text;

do $$
begin
  if not exists (select 1 from pg_constraint where conrelid='public.practice_questions'::regclass and conname='practice_questions_family_id_fkey') then
    alter table public.practice_questions
      add constraint practice_questions_family_id_fkey
      foreign key (family_id) references public.practice_question_families(id) on delete set null;
  end if;
end $$;

-- Existing questions become independent families. No question or answer is deleted.
do $$
declare
  q record;
  family_uuid uuid;
begin
  for q in select id,subject_id,lesson_id,skill_code,difficulty,question_type,learning_objective,cognitive_level
           from public.practice_questions where family_id is null
  loop
    insert into public.practice_question_families(
      subject_id,lesson_id,skill_code,learning_objective,cognitive_level,difficulty,question_type
    ) values (
      q.subject_id,q.lesson_id,q.skill_code,coalesce(q.learning_objective,''),
      coalesce(q.cognitive_level,'understand'),q.difficulty,q.question_type
    ) returning id into family_uuid;
    update public.practice_questions set family_id=family_uuid where id=q.id;
  end loop;
end $$;

create or replace function public.practice_question_fingerprint(p_prompt text)
returns text
language sql
immutable
strict
set search_path = pg_catalog
as $$
  select trim(regexp_replace(
    translate(lower(normalize(p_prompt, NFKC)),
      'ًٌٍَُِّْـٰٕٓٔ',
      ''),
    '[[:space:][:punct:]]+', ' ', 'g'
  ));
$$;

update public.practice_questions
set prompt_fingerprint=public.practice_question_fingerprint(prompt)
where prompt_fingerprint is null;


create or replace function public.practice_prompt_similarity(p_left text,p_right text)
returns numeric
language sql
immutable
strict
set search_path = pg_catalog, public
as $fn$
  with a as (
    select distinct token from regexp_split_to_table(public.practice_question_fingerprint(p_left),'\s+') token
    where length(token)>1
  ), b as (
    select distinct token from regexp_split_to_table(public.practice_question_fingerprint(p_right),'\s+') token
    where length(token)>1
  ), sizes as (
    select (select count(*) from a)::numeric as ac,
           (select count(*) from b)::numeric as bc,
           (select count(*) from a join b using(token))::numeric as overlap
  )
  select case when ac+bc-overlap=0 then 0 else overlap/(ac+bc-overlap) end from sizes;
$fn$;

create index if not exists practice_questions_lesson_fingerprint_idx
  on public.practice_questions(lesson_id,prompt_fingerprint);
create index if not exists practice_questions_family_status_idx
  on public.practice_questions(family_id,status,created_at);

create or replace function public.assign_practice_question_family()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_family public.practice_question_families%rowtype;
begin
  new.prompt_fingerprint:=public.practice_question_fingerprint(new.prompt);
  if new.family_id is null then
    insert into public.practice_question_families(
      subject_id,lesson_id,skill_code,learning_objective,cognitive_level,difficulty,question_type
    ) values (
      new.subject_id,new.lesson_id,new.skill_code,coalesce(new.learning_objective,''),
      coalesce(new.cognitive_level,'understand'),new.difficulty,new.question_type
    ) returning id into new.family_id;
  else
    select * into v_family from public.practice_question_families where id=new.family_id;
    if not found then raise exception 'question_family_not_found'; end if;
    if v_family.subject_id is distinct from new.subject_id
       or v_family.lesson_id is distinct from new.lesson_id
       or v_family.skill_code is distinct from new.skill_code
       or v_family.difficulty is distinct from new.difficulty
       or v_family.question_type is distinct from new.question_type then
      if tg_op='UPDATE' and new.family_id=old.family_id then
        -- Editing the learning objective creates a new independent family;
        -- it must not silently mutate the meaning of sibling variants.
        insert into public.practice_question_families(
          subject_id,lesson_id,skill_code,learning_objective,cognitive_level,difficulty,question_type
        ) values (
          new.subject_id,new.lesson_id,new.skill_code,coalesce(new.learning_objective,''),
          coalesce(new.cognitive_level,'understand'),new.difficulty,new.question_type
        ) returning id into new.family_id;
      else
        raise exception 'question_variant_learning_objective_mismatch';
      end if;
    end if;
  end if;

  if new.status='published' and exists(
    select 1 from public.practice_questions q
    where q.id is distinct from new.id
      and q.lesson_id is not distinct from new.lesson_id
      and q.status='published'
      and public.practice_prompt_similarity(q.prompt,new.prompt)>=0.82
  ) then
    raise exception 'duplicate_published_question_prompt';
  end if;
  return new;
end;
$$;

drop trigger if exists practice_question_family_guard on public.practice_questions;
create trigger practice_question_family_guard
before insert or update of subject_id,lesson_id,skill_code,difficulty,question_type,prompt,status,family_id
on public.practice_questions
for each row execute function public.assign_practice_question_family();

create table if not exists public.practice_sessions (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references auth.users(id) on delete cascade,
  subject_id uuid references public.subjects(id) on delete restrict,
  lesson_id uuid references public.lessons(id) on delete restrict,
  mode text not null check (mode in ('practice','diagnostic','bem_simulation')),
  difficulty smallint check (difficulty between 1 and 3),
  question_count smallint not null check (question_count between 1 and 20),
  status text not null default 'active' check (status in ('active','completed','expired','cancelled')),
  attempt_id uuid references public.practice_attempts(id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now()+interval '2 hours'),
  completed_at timestamptz,
  check (expires_at>created_at)
);

create table if not exists public.practice_session_questions (
  session_id uuid not null references public.practice_sessions(id) on delete cascade,
  question_id uuid not null references public.practice_questions(id) on delete restrict,
  family_id uuid references public.practice_question_families(id) on delete set null,
  position smallint not null check (position between 1 and 20),
  assigned_at timestamptz not null default now(),
  primary key (session_id,question_id),
  unique (session_id,position)
);

create table if not exists public.practice_session_answers (
  session_id uuid not null,
  question_id uuid not null,
  response jsonb,
  answer_state text not null default 'unanswered' check (answer_state in ('unanswered','answered')),
  answer_version bigint not null default 0 check (answer_version>=0),
  saved_at timestamptz,
  primary key(session_id,question_id),
  foreign key(session_id,question_id)
    references public.practice_session_questions(session_id,question_id) on delete cascade
);
create index if not exists practice_session_answers_question_idx
  on public.practice_session_answers(question_id);

create index if not exists practice_sessions_student_active_idx
  on public.practice_sessions(student_id,created_at desc)
  where status='active';
create unique index if not exists practice_sessions_student_active_scope_uidx
  on public.practice_sessions(
    student_id,
    coalesce(lesson_id,'00000000-0000-0000-0000-000000000000'::uuid),
    coalesce(subject_id,'00000000-0000-0000-0000-000000000000'::uuid)
  ) where status='active';
create index if not exists practice_session_questions_question_idx
  on public.practice_session_questions(question_id);
create index if not exists practice_session_questions_family_idx
  on public.practice_session_questions(session_id,family_id);

create table if not exists public.student_question_exposures (
  student_id uuid not null references auth.users(id) on delete cascade,
  question_id uuid not null references public.practice_questions(id) on delete cascade,
  family_id uuid references public.practice_question_families(id) on delete set null,
  exposure_count integer not null default 0 check (exposure_count>=0),
  last_seen_at timestamptz,
  primary key(student_id,question_id)
);
create index if not exists student_question_exposures_family_idx
  on public.student_question_exposures(student_id,family_id,last_seen_at);

alter table public.practice_question_families enable row level security;
alter table public.practice_sessions enable row level security;
alter table public.practice_session_questions enable row level security;
alter table public.practice_session_answers enable row level security;
alter table public.student_question_exposures enable row level security;

revoke all on public.practice_question_families,public.practice_sessions,
  public.practice_session_questions,public.practice_session_answers,public.student_question_exposures
  from public,anon,authenticated;
grant all on public.practice_question_families,public.practice_sessions,
  public.practice_session_questions,public.practice_session_answers,public.student_question_exposures to service_role;

-- A student may no longer enumerate published questions through REST/PostgREST.
-- Teachers retain only their existing institution-scoped authoring visibility.
drop policy if exists practice_questions_read_published on public.practice_questions;
drop policy if exists practice_questions_select_scope on public.practice_questions;
create policy practice_questions_select_scope on public.practice_questions
for select to authenticated using (
  (select is_super_admin())
  or (
    (select auth.uid()) is not null
    and (select current_profile_role())='teacher'
    and (
      (status='published' and (institution_id is null or institution_id=(select current_institution_id())))
      or (created_by=(select auth.uid()) and institution_id=(select current_institution_id()))
    )
  )
  or (
    (select auth.uid()) is not null
    and (select current_profile_role())='institution_admin'
    and institution_id=(select current_institution_id())
  )
);
revoke select on public.practice_questions from public,anon;
revoke all on public.practice_answer_keys from public,anon,authenticated;
grant select on public.practice_questions to authenticated;

-- Existing public RPC entry points accepted arbitrary published question IDs.
-- Keep their implementation for trusted nested calls, but remove browser execution.
revoke all on function public.submit_practice_attempt(jsonb,text) from public,anon,authenticated;
revoke all on function public.start_learning_stage_attempt(uuid[],uuid) from public,anon,authenticated;

create or replace function public.practice_session_payload(p_session_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_session public.practice_sessions%rowtype;
  v_questions jsonb;
begin
  select * into v_session
  from public.practice_sessions s
  where s.id=p_session_id and s.student_id=v_uid
    and s.status='active' and s.expires_at>now();
  if not found then raise exception 'practice_session_not_found_or_closed' using errcode='42501'; end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id',q.id,'subject_id',q.subject_id,'lesson_id',q.lesson_id,
    'skill_code',q.skill_code,'skill_label',q.skill_label,
    'difficulty',q.difficulty,'question_type',q.question_type,
    'prompt',q.prompt,'options',q.options,'max_points',coalesce(q.max_points,1),
    'response',sa.response,'answer_version',coalesce(sa.answer_version,0)
  ) order by sq.position),'[]'::jsonb)
  into v_questions
  from public.practice_session_questions sq
  join public.practice_questions q on q.id=sq.question_id
  left join public.practice_session_answers sa
    on sa.session_id=sq.session_id and sa.question_id=sq.question_id
  where sq.session_id=v_session.id;

  return jsonb_build_object(
    'session_id',v_session.id,'mode',v_session.mode,'subject_id',v_session.subject_id,
    'lesson_id',v_session.lesson_id,'question_count',v_session.question_count,
    'expires_at',v_session.expires_at,'questions',v_questions
  );
end;
$$;

create or replace function public.start_practice_session(
  p_subject_id uuid default null,
  p_lesson_id uuid default null,
  p_mode text default 'practice',
  p_difficulty integer default null,
  p_question_count integer default 10
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_profile public.profiles%rowtype;
  v_lesson public.lessons%rowtype;
  v_session_id uuid;
  v_existing public.practice_sessions%rowtype;
  v_count integer;
  v_lesson_max integer:=20;
begin
  select * into v_profile from public.profiles p
  where p.id=v_uid and p.is_active=true and p.role='student';
  if not found then raise exception 'active_student_required' using errcode='42501'; end if;
  if p_mode not in ('practice','diagnostic','bem_simulation') then raise exception 'invalid_practice_mode'; end if;
  if p_question_count is null or p_question_count<1 or p_question_count>20 then
    raise exception 'question_count_must_be_1_to_20';
  end if;
  if p_difficulty is not null and p_difficulty not between 1 and 3 then raise exception 'invalid_difficulty'; end if;

  if p_lesson_id is not null then
    select * into v_lesson from public.lessons l
    where l.id=p_lesson_id and l.is_published=true
      and (l.institution_id is null or l.institution_id=v_profile.institution_id);
    if not found then raise exception 'lesson_not_available' using errcode='42501'; end if;
    if p_subject_id is not null and p_subject_id<>v_lesson.subject_id then raise exception 'lesson_subject_mismatch'; end if;
    p_subject_id:=v_lesson.subject_id;
    select max_session_questions into v_lesson_max
    from public.practice_lesson_inventory where lesson_id=p_lesson_id;
    p_question_count:=least(p_question_count,coalesce(v_lesson_max,20));
  end if;
  if p_subject_id is not null and not exists(
    select 1 from public.subjects s where s.id=p_subject_id and s.is_active=true
  ) then raise exception 'active_subject_required'; end if;

  perform pg_advisory_xact_lock(hashtextextended(
    v_uid::text||':practice-session:'||coalesce('lesson:'||p_lesson_id::text,'subject:'||p_subject_id::text,'general'),0
  ));
  update public.practice_sessions set status='expired'
  where student_id=v_uid and status='active' and expires_at<=now();

  select * into v_existing from public.practice_sessions s
  where s.student_id=v_uid and s.status='active' and s.expires_at>now()
    and s.lesson_id is not distinct from p_lesson_id
    and s.subject_id is not distinct from p_subject_id
  order by s.created_at desc limit 1 for update;
  if found then
    if v_existing.subject_id is distinct from p_subject_id
      or v_existing.lesson_id is distinct from p_lesson_id
      or v_existing.mode is distinct from p_mode
      or v_existing.difficulty is distinct from p_difficulty then
      raise exception 'active_practice_session_exists' using errcode='55000';
    end if;
    return public.practice_session_payload(v_existing.id);
  end if;

  insert into public.practice_sessions(student_id,subject_id,lesson_id,mode,difficulty,question_count)
  values(v_uid,p_subject_id,p_lesson_id,p_mode,p_difficulty,p_question_count)
  returning id into v_session_id;

  with eligible_locked as materialized (
    select q.id,q.family_id,coalesce(e.exposure_count,0) as exposure_count,e.last_seen_at
    from public.practice_questions q
    join public.practice_answer_keys k on k.question_id=q.id
    left join public.student_question_exposures e
      on e.student_id=v_uid and e.question_id=q.id
    where q.status='published'
      and (p_subject_id is null or q.subject_id=p_subject_id)
      and (p_lesson_id is null or q.lesson_id=p_lesson_id)
      and (p_difficulty is null or q.difficulty=p_difficulty)
      and (q.institution_id is null or q.institution_id=v_profile.institution_id)
      and not exists(
        select 1 from public.practice_session_questions reserved
        join public.practice_sessions rs on rs.id=reserved.session_id
        where reserved.question_id=q.id and rs.status='active' and rs.expires_at>now()
      )
    order by random()
    limit least(100,p_question_count*5)
    for update of q skip locked
  ), eligible as (
    select id,family_id,
      row_number() over(
        partition by coalesce(family_id,id)
        order by case when exposure_count=0 then 0 else 1 end,
          last_seen_at nulls first,random()
      ) as family_rank
    from eligible_locked
  ), chosen as (
    select id,family_id from eligible where family_rank=1
    order by random() limit p_question_count
  )
  insert into public.practice_session_questions(session_id,question_id,family_id,position)
  select v_session_id,c.id,c.family_id,row_number() over(order by random())::smallint
  from chosen c;

  get diagnostics v_count=row_count;
  if v_count=0 then raise exception 'no_approved_questions_available'; end if;
  update public.practice_sessions set question_count=v_count where id=v_session_id;

  insert into public.student_question_exposures(student_id,question_id,family_id,exposure_count,last_seen_at)
  select v_uid,sq.question_id,sq.family_id,1,now()
  from public.practice_session_questions sq where sq.session_id=v_session_id
  on conflict(student_id,question_id) do update
  set exposure_count=public.student_question_exposures.exposure_count+1,
      last_seen_at=excluded.last_seen_at,family_id=excluded.family_id;

  return public.practice_session_payload(v_session_id);
end;
$$;


create or replace function public.save_practice_session_answer(
  p_session_id uuid,
  p_question_id uuid,
  p_response jsonb,
  p_expected_version bigint
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $fn$
declare
  v_uid uuid:=(select auth.uid());
  v_session public.practice_sessions%rowtype;
  v_version bigint;
  v_saved_at timestamptz;
begin
  if not exists(select 1 from public.profiles p where p.id=v_uid and p.is_active=true and p.role='student') then
    raise exception 'active_student_required' using errcode='42501';
  end if;
  if p_response is not null and octet_length(p_response::text)>12000 then raise exception 'answer_too_large'; end if;
  select * into v_session from public.practice_sessions s
  where s.id=p_session_id and s.student_id=v_uid for update;
  if not found then raise exception 'practice_session_not_owned' using errcode='42501'; end if;
  if v_session.status<>'active' then raise exception 'practice_session_not_active'; end if;
  if v_session.expires_at<=now() then
    update public.practice_sessions set status='expired' where id=p_session_id;
    raise exception 'practice_session_expired';
  end if;
  if not exists(select 1 from public.practice_session_questions sq
    where sq.session_id=p_session_id and sq.question_id=p_question_id) then
    raise exception 'question_not_in_practice_session' using errcode='42501';
  end if;

  insert into public.practice_session_answers(session_id,question_id,response,answer_state,answer_version,saved_at)
  values(p_session_id,p_question_id,p_response,
    case when p_response is null or jsonb_typeof(p_response)='null' then 'unanswered' else 'answered' end,
    1,clock_timestamp())
  on conflict(session_id,question_id) do update
  set response=excluded.response,
      answer_state=excluded.answer_state,
      answer_version=public.practice_session_answers.answer_version+1,
      saved_at=excluded.saved_at
  where public.practice_session_answers.answer_version=p_expected_version
  returning answer_version,saved_at into v_version,v_saved_at;

  if not found then
    if not exists(select 1 from public.practice_session_answers sa
      where sa.session_id=p_session_id and sa.question_id=p_question_id) then
      raise exception 'question_not_in_practice_session' using errcode='42501';
    end if;
    raise exception 'answer_version_conflict' using errcode='40001';
  end if;
  return jsonb_build_object('session_id',p_session_id,'question_id',p_question_id,
    'answer_version',v_version,'saved_at',v_saved_at);
end;
$fn$;

create or replace function public.submit_practice_session(
  p_session_id uuid,
  p_answers jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_session public.practice_sessions%rowtype;
  v_result jsonb;
  v_attempt_id uuid;
  v_expected integer;
begin
  select * into v_session from public.practice_sessions s
  where s.id=p_session_id and s.student_id=v_uid for update;
  if not found then raise exception 'practice_session_not_owned' using errcode='42501'; end if;

  if v_session.status='completed' and v_session.attempt_id is not null then
    select jsonb_build_object(
      'attempt_id',a.id,'total_questions',a.total_questions,
      'objective_questions',a.objective_questions,'correct_count',a.correct_count,
      'pending_review_count',a.pending_review_count,'score',a.score,'status',a.status,
      'answers',coalesce((
        select jsonb_agg(jsonb_build_object(
          'question_id',aa.question_id,'response',aa.response,'is_correct',aa.is_correct,
          'points',aa.points,'feedback',aa.feedback,
          'correct_answer',k.correct_answer,'explanation',k.explanation
        ) order by q.created_at,q.id)
        from public.practice_attempt_answers aa
        join public.practice_questions q on q.id=aa.question_id
        left join public.practice_answer_keys k on k.question_id=aa.question_id
        where aa.attempt_id=a.id
      ),'[]'::jsonb)
    ) into v_result
    from public.practice_attempts a where a.id=v_session.attempt_id and a.student_id=v_uid;
    return v_result;
  end if;

  if v_session.status<>'active' then raise exception 'practice_session_not_active' using errcode='55000'; end if;
  if v_session.expires_at<=now() then
    update public.practice_sessions set status='expired' where id=p_session_id;
    raise exception 'practice_session_expired' using errcode='55000';
  end if;
  if jsonb_typeof(p_answers) is distinct from 'array'
    or jsonb_array_length(p_answers)<>v_session.question_count then
    raise exception 'answers_must_match_session_question_count';
  end if;
  if octet_length(p_answers::text)>250000
    or exists(select 1 from jsonb_array_elements(p_answers) x
      where octet_length(coalesce(x->'response','null'::jsonb)::text)>12000) then
    raise exception 'practice_session_answer_payload_too_large';
  end if;
  if (select count(distinct x->>'question_id') from jsonb_array_elements(p_answers) x)<>jsonb_array_length(p_answers) then
    raise exception 'duplicate_question_answer';
  end if;

  select count(*) into v_expected from public.practice_session_questions sq
  where sq.session_id=p_session_id;
  if v_expected<>jsonb_array_length(p_answers) or exists(
    select 1 from jsonb_array_elements(p_answers) x
    where not exists(
      select 1 from public.practice_session_questions sq
      where sq.session_id=p_session_id and sq.question_id=(x->>'question_id')::uuid
    )
  ) then raise exception 'answer_question_not_assigned_to_session' using errcode='42501'; end if;

  -- The legacy grading function is now reachable only through this owner-checked wrapper.
  insert into public.practice_session_answers(session_id,question_id,response,answer_state,answer_version,saved_at)
  select p_session_id,(x->>'question_id')::uuid,x->'response',
    case when x->'response' is null or jsonb_typeof(x->'response')='null' then 'unanswered' else 'answered' end,
    1,clock_timestamp()
  from jsonb_array_elements(p_answers) x
  on conflict(session_id,question_id) do update
  set response=excluded.response,answer_state=excluded.answer_state,
      answer_version=public.practice_session_answers.answer_version+1,saved_at=excluded.saved_at;

  v_result:=public.submit_practice_attempt(p_answers,v_session.mode);
  v_attempt_id:=(v_result->>'attempt_id')::uuid;
  if v_attempt_id is null then raise exception 'practice_attempt_creation_failed'; end if;

  update public.practice_attempts
  set context=coalesce(context,'{}'::jsonb)||jsonb_build_object('practice_session_id',p_session_id)
  where id=v_attempt_id and student_id=v_uid;
  update public.practice_sessions
  set status='completed',attempt_id=v_attempt_id,completed_at=now()
  where id=p_session_id;
  return v_result;
end;
$$;

create or replace function public.start_learning_stage_session(
  p_lesson_id uuid,
  p_question_count integer default 20
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_payload jsonb;
  v_session_id uuid;
  v_attempt_id uuid;
  v_existing_attempt public.practice_attempts%rowtype;
  v_ids uuid[];
begin
  if v_uid is null then
    raise exception 'authentication_required' using errcode='42501';
  end if;

  v_payload:=public.start_practice_session(null,p_lesson_id,'practice',null,p_question_count);
  v_session_id:=(v_payload->>'session_id')::uuid;

  -- Serialize repeated starts for this student's active session and reuse its
  -- learning attempt instead of creating a new attempt on every RPC retry.
  select s.attempt_id into v_attempt_id
  from public.practice_sessions s
  where s.id=v_session_id and s.student_id=v_uid
    and s.status='active' and s.expires_at>now()
  for update;
  if not found then
    raise exception 'practice_session_not_owned_or_active' using errcode='42501';
  end if;

  select array_agg(sq.question_id order by sq.position) into v_ids
  from public.practice_session_questions sq where sq.session_id=v_session_id;

  if v_attempt_id is not null then
    select * into v_existing_attempt
    from public.practice_attempts a
    where a.id=v_attempt_id and a.student_id=v_uid;
    if not found then
      raise exception 'learning_stage_attempt_not_owned' using errcode='42501';
    end if;
    if v_existing_attempt.context->>'kind' is distinct from 'learning_stage'
      or v_existing_attempt.context->>'lesson_id' is distinct from p_lesson_id::text
      or v_existing_attempt.context->>'practice_session_id' is distinct from v_session_id::text then
      raise exception 'learning_stage_attempt_context_mismatch';
    end if;
    if (select count(*) from public.practice_attempt_answers aa where aa.attempt_id=v_attempt_id)<>cardinality(v_ids)
      or exists(
        select 1 from public.practice_attempt_answers aa
        where aa.attempt_id=v_attempt_id and not (aa.question_id=any(v_ids))
      ) then
      raise exception 'existing_learning_attempt_question_set_mismatch';
    end if;
    return v_payload||jsonb_build_object('attempt_id',v_attempt_id);
  end if;

  v_attempt_id:=public.start_learning_stage_attempt(v_ids,p_lesson_id);
  if (select count(*) from public.practice_attempt_answers aa where aa.attempt_id=v_attempt_id)<>cardinality(v_ids)
    or exists(
      select 1 from public.practice_attempt_answers aa
      where aa.attempt_id=v_attempt_id and not (aa.question_id=any(v_ids))
    ) then
    raise exception 'existing_learning_attempt_question_set_mismatch';
  end if;
  update public.practice_attempts
  set context=coalesce(context,'{}'::jsonb)||jsonb_build_object('practice_session_id',v_session_id)
  where id=v_attempt_id and student_id=v_uid;
  if not found then
    raise exception 'learning_stage_attempt_not_owned' using errcode='42501';
  end if;
  update public.practice_sessions set attempt_id=v_attempt_id
  where id=v_session_id and student_id=v_uid and status='active';
  if not found then
    raise exception 'practice_session_not_owned_or_active' using errcode='42501';
  end if;
  return v_payload||jsonb_build_object('attempt_id',v_attempt_id);
end;
$$;

create or replace function public.get_learning_stage_session(p_attempt_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_attempt public.practice_attempts%rowtype;
  v_session_id uuid;
  v_questions jsonb;
begin
  select * into v_attempt from public.practice_attempts a
  where a.id=p_attempt_id and a.student_id=v_uid;
  if not found then raise exception 'attempt_not_owned' using errcode='42501'; end if;
  if v_attempt.context->>'kind' is distinct from 'learning_stage' then raise exception 'invalid_learning_stage_attempt'; end if;
  v_session_id:=nullif(v_attempt.context->>'practice_session_id','')::uuid;
  if v_session_id is not null and v_attempt.status='in_progress' and not exists(
    select 1 from public.practice_sessions s
    where s.id=v_session_id and s.student_id=v_uid
      and s.status='active' and s.expires_at>now()
  ) then
    raise exception 'practice_session_expired_or_closed' using errcode='55000';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id',q.id,'subject_id',q.subject_id,'lesson_id',q.lesson_id,
    'skill_code',q.skill_code,'skill_label',q.skill_label,
    'difficulty',q.difficulty,'question_type',q.question_type,
    'prompt',q.prompt,'options',q.options,'max_points',coalesce(q.max_points,1),
    'response',aa.response,'answer_version',aa.answer_version,'saved_at',aa.saved_at
  ) order by q.created_at,q.id),'[]'::jsonb)
  into v_questions
  from public.practice_attempt_answers aa
  join public.practice_questions q on q.id=aa.question_id
  where aa.attempt_id=p_attempt_id
    and (v_session_id is null or exists(
      select 1 from public.practice_session_questions sq
      where sq.session_id=v_session_id and sq.question_id=aa.question_id
    ));

  return jsonb_build_object(
    'attempt_id',p_attempt_id,'session_id',v_session_id,
    'status',v_attempt.status,'questions',v_questions
  );
end;
$$;


-- Learning-stage attempts are linked to a practice session after the legacy
-- start RPC creates their answer rows. Once linked, every subsequent answer
-- update (autosave or grading) must still belong to an active, unexpired session.
create or replace function public.guard_linked_practice_session_answer_write()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $guard$
declare
  v_attempt public.practice_attempts%rowtype;
  v_session public.practice_sessions%rowtype;
  v_session_id uuid;
begin
  select * into v_attempt from public.practice_attempts a
  where a.id=new.attempt_id;
  if not found then raise exception 'attempt_not_found'; end if;
  v_session_id:=nullif(v_attempt.context->>'practice_session_id','')::uuid;
  if v_session_id is null or v_attempt.status is distinct from 'in_progress' then return new; end if;

  select * into v_session from public.practice_sessions s
  where s.id=v_session_id and s.student_id=v_attempt.student_id
  for update;
  if not found then raise exception 'practice_session_not_owned' using errcode='42501'; end if;
  if v_session.status<>'active' then raise exception 'practice_session_not_active' using errcode='55000'; end if;
  if v_session.expires_at<=now() then raise exception 'practice_session_expired' using errcode='55000'; end if;
  if not exists(
    select 1 from public.practice_session_questions sq
    where sq.session_id=v_session_id and sq.question_id=new.question_id
  ) then raise exception 'question_not_in_practice_session' using errcode='42501'; end if;
  return new;
end;
$guard$;

drop trigger if exists practice_session_answer_expiry_guard on public.practice_attempt_answers;
create trigger practice_session_answer_expiry_guard
before update on public.practice_attempt_answers
for each row execute function public.guard_linked_practice_session_answer_write();

revoke all on function public.guard_linked_practice_session_answer_write() from public,anon,authenticated;

create or replace function public.close_practice_session_after_learning_attempt()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $fn$
declare v_session_id uuid;
begin
  if old.status='in_progress' and new.status in ('submitted','needs_review') then
    v_session_id:=nullif(new.context->>'practice_session_id','')::uuid;
    if v_session_id is not null then
      update public.practice_sessions
      set status='completed',attempt_id=new.id,completed_at=coalesce(completed_at,now())
      where id=v_session_id and student_id=new.student_id and status='active';
    end if;
  end if;
  return new;
end;
$fn$;
drop trigger if exists practice_attempt_close_session on public.practice_attempts;
create trigger practice_attempt_close_session
after update of status on public.practice_attempts
for each row execute function public.close_practice_session_after_learning_attempt();

-- Durable per-lesson inventory policy and queue. The free scheduler only enqueues;
-- it never invokes an AI provider or consumes provider credits.
create table if not exists public.practice_lesson_inventory (
  lesson_id uuid primary key references public.lessons(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete restrict,
  low_watermark integer not null default 50 check (low_watermark between 1 and 5000),
  refill_batch integer not null default 100 check (refill_batch between 1 and 1000),
  max_session_questions integer not null default 20 check (max_session_questions between 1 and 20),
  generation_enabled boolean not null default true,
  next_check_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.practice_inventory_jobs (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.lessons(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete restrict,
  status text not null default 'queued' check (status in ('queued','claimed','running','completed','failed','cancelled')),
  requested_count integer not null default 100 check (requested_count between 1 and 1000),
  starting_published_count integer not null default 0 check (starting_published_count>=0),
  accepted_count integer not null default 0 check (accepted_count between 0 and requested_count),
  attempt_count integer not null default 0 check (attempt_count between 0 and 5),
  next_run_at timestamptz not null default now(),
  lease_expires_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz
);
alter table public.practice_inventory_jobs add column if not exists lease_token uuid;
update public.practice_inventory_jobs
set lease_token=gen_random_uuid()
where status in ('claimed','running') and lease_token is null;
create unique index if not exists practice_inventory_one_active_job_per_lesson
  on public.practice_inventory_jobs(lesson_id)
  where status in ('queued','claimed','running');
create index if not exists practice_inventory_jobs_due_idx
  on public.practice_inventory_jobs(status,next_run_at,created_at);
alter table public.practice_lesson_inventory enable row level security;
alter table public.practice_inventory_jobs enable row level security;
revoke all on public.practice_lesson_inventory,public.practice_inventory_jobs from public,anon,authenticated;
grant all on public.practice_lesson_inventory,public.practice_inventory_jobs to service_role;

insert into public.practice_lesson_inventory(lesson_id,subject_id)
select l.id,l.subject_id from public.lessons l
where l.is_published=true
on conflict(lesson_id) do update set subject_id=excluded.subject_id;

create or replace function public.enqueue_due_practice_inventory_jobs(p_limit integer default 20)
returns integer
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  r record;
  v_added integer:=0;
  v_available integer;
  v_published integer;
begin
  if p_limit is null or p_limit<1 or p_limit>100 then raise exception 'invalid_inventory_batch_limit'; end if;
  insert into public.practice_lesson_inventory(lesson_id,subject_id)
  select l.id,l.subject_id from public.lessons l where l.is_published=true
  on conflict(lesson_id) do nothing;
  for r in
    select i.lesson_id,i.subject_id,i.low_watermark,i.refill_batch
    from public.practice_lesson_inventory i
    join public.lessons l on l.id=i.lesson_id and l.is_published=true
    where i.generation_enabled=true and i.next_check_at<=now()
    order by i.next_check_at,i.lesson_id
    limit p_limit
  loop
    perform pg_advisory_xact_lock(hashtextextended(r.lesson_id::text||':practice-inventory',0));
    select count(*)::integer into v_available
    from public.practice_questions q
    join public.practice_answer_keys k on k.question_id=q.id
    where q.lesson_id=r.lesson_id and q.status='published'
      and not exists(
        select 1 from public.practice_session_questions sq
        join public.practice_sessions s on s.id=sq.session_id
        where sq.question_id=q.id and s.status='active' and s.expires_at>now()
      );
    select count(*)::integer into v_published
    from public.practice_questions q
    join public.practice_answer_keys k on k.question_id=q.id
    where q.lesson_id=r.lesson_id and q.status='published';
    if v_available<=r.low_watermark and not exists(
      select 1 from public.practice_inventory_jobs j
      where j.lesson_id=r.lesson_id and j.status in ('queued','claimed','running')
    ) then
      insert into public.practice_inventory_jobs(lesson_id,subject_id,requested_count,starting_published_count)
      values(r.lesson_id,r.subject_id,r.refill_batch,v_published)
      on conflict do nothing;
      if found then v_added:=v_added+1; end if;
    end if;
    update public.practice_lesson_inventory set next_check_at=now()+interval '6 hours',updated_at=now()
    where lesson_id=r.lesson_id;
  end loop;
  return v_added;
end;
$$;


-- Create a genuinely related alternative wording under the same family.
-- It is always a draft and must pass the existing human review workflow.
create or replace function public.admin_create_question_variant(
  p_original_question_id uuid,
  p_payload jsonb
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $fn$
declare
  v_uid uuid:=(select auth.uid());
  v_original public.practice_questions%rowtype;
  v_family public.practice_question_families%rowtype;
  v_type text;
  v_prompt text;
  v_options jsonb;
  v_answer jsonb;
  v_id uuid;
begin
  if not exists(select 1 from public.profiles p where p.id=v_uid and p.is_active=true and p.role='super_admin') then
    raise exception 'super_admin_required' using errcode='42501';
  end if;
  select * into v_original from public.practice_questions
  where id=p_original_question_id and status='published';
  if not found then raise exception 'published_original_question_required'; end if;
  select * into v_family from public.practice_question_families where id=v_original.family_id;
  if not found then raise exception 'question_family_not_found'; end if;

  v_type:=coalesce(p_payload->>'question_type',v_original.question_type);
  v_prompt:=btrim(coalesce(p_payload->>'prompt',''));
  v_options:=coalesce(p_payload->'options','[]'::jsonb);
  v_answer:=p_payload->'correct_answer';
  if v_type is distinct from v_original.question_type
    or coalesce(p_payload->>'skill_code',v_original.skill_code) is distinct from v_original.skill_code
    or coalesce((p_payload->>'difficulty')::integer,v_original.difficulty::integer) is distinct from v_original.difficulty::integer
    or nullif(p_payload->>'lesson_id','')::uuid is distinct from v_original.lesson_id
    or nullif(p_payload->>'subject_id','')::uuid is distinct from v_original.subject_id then
    raise exception 'question_variant_learning_objective_mismatch';
  end if;
  if length(v_prompt)<12 or length(v_prompt)>6000 then raise exception 'invalid_variant_prompt'; end if;
  if exists(
    select 1 from public.practice_questions q
    where q.lesson_id is not distinct from v_original.lesson_id
      and public.practice_prompt_similarity(q.prompt,v_prompt)>=0.82
  ) then
    raise exception 'question_variant_too_similar_to_existing';
  end if;
  if v_type='multiple_choice' then
    if jsonb_typeof(v_options) is distinct from 'array' or jsonb_array_length(v_options)<2 or jsonb_array_length(v_options)>6
      or not exists(select 1 from jsonb_array_elements(v_options) o where o->'value'=v_answer) then
      raise exception 'invalid_variant_options_or_answer';
    end if;
  elsif v_type='true_false' then
    v_options:='[]'::jsonb;
    if v_answer is null or v_answer not in ('true'::jsonb,'false'::jsonb) then raise exception 'invalid_true_false_answer'; end if;
  else
    v_options:='[]'::jsonb;
    if jsonb_typeof(v_answer) is distinct from 'string' or length(btrim(v_answer #>> '{}'))<2 then
      raise exception 'invalid_written_answer';
    end if;
  end if;

  insert into public.practice_questions(
    subject_id,lesson_id,institution_id,skill_code,skill_label,difficulty,question_type,
    prompt,options,source_label,status,created_by,family_id,learning_objective,cognitive_level
  ) values (
    v_original.subject_id,v_original.lesson_id,v_original.institution_id,v_original.skill_code,
    v_original.skill_label,v_original.difficulty,v_original.question_type,v_prompt,v_options,
    nullif(btrim(p_payload->>'source_label'),''),
    'draft',v_uid,v_original.family_id,
    v_family.learning_objective,v_family.cognitive_level
  ) returning id into v_id;

  insert into public.practice_answer_keys(question_id,correct_answer,explanation,grading_rubric)
  values(v_id,v_answer,coalesce(p_payload->>'explanation',''),coalesce(p_payload->'grading_rubric','{}'::jsonb));
  return v_id;
end;
$fn$;


-- Lease-based queue processing is available to a trusted free runner. It does not
-- generate questions itself; the worker must validate and save drafts separately.
create or replace function public.claim_practice_inventory_jobs(p_limit integer default 5)
returns table(
  id uuid,lesson_id uuid,subject_id uuid,requested_count integer,
  accepted_count integer,attempt_count integer,lease_expires_at timestamptz,lease_token uuid
)
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $fn$
begin
  if p_limit is null or p_limit<1 or p_limit>20 then raise exception 'invalid_inventory_claim_limit'; end if;
  update public.practice_inventory_jobs as jobs
  set status='failed',lease_expires_at=null,lease_token=null,
      last_error='انتهت مهلة المهمة بعد استنفاد محاولات الاستئناف.',
      updated_at=now()
  where jobs.status in ('claimed','running')
    and jobs.lease_expires_at<=now() and jobs.attempt_count>=5;
  return query
  with due as (
    select j.id
    from public.practice_inventory_jobs j
    where (
      (j.status='queued' and j.next_run_at<=now())
      or (j.status in ('claimed','running') and j.lease_expires_at<=now() and j.attempt_count<5)
    )
    order by j.next_run_at,j.created_at
    limit p_limit
    for update skip locked
  ), claimed as (
    update public.practice_inventory_jobs j
    set status='running',attempt_count=j.attempt_count+1,
        lease_expires_at=now()+interval '15 minutes',
        lease_token=gen_random_uuid(),updated_at=now()
    from due where j.id=due.id
    returning j.id,j.lesson_id,j.subject_id,j.requested_count,j.accepted_count,
      j.attempt_count,j.lease_expires_at,j.lease_token
  )
  select * from claimed;
end;
$fn$;

create or replace function public.renew_practice_inventory_job_lease(
  p_job_id uuid,
  p_lease_token uuid,
  p_lease_minutes integer default 15
)
returns timestamptz
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $fn$
declare
  v_expires timestamptz;
begin
  if p_lease_minutes is null or p_lease_minutes<1 or p_lease_minutes>30 then
    raise exception 'invalid_inventory_lease_duration';
  end if;
  update public.practice_inventory_jobs
  set lease_expires_at=greatest(lease_expires_at,now()+make_interval(mins=>p_lease_minutes)),
      updated_at=now()
  where id=p_job_id and status='running'
    and lease_token=p_lease_token and lease_expires_at>now()
  returning lease_expires_at into v_expires;
  if not found then raise exception 'inventory_job_lease_lost' using errcode='40001'; end if;
  return v_expires;
end;
$fn$;

drop function if exists public.complete_practice_inventory_job(uuid,integer,text);
create or replace function public.complete_practice_inventory_job(
  p_job_id uuid,
  p_lease_token uuid,
  p_accepted_count integer,
  p_error text default null
)
returns text
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $fn$
declare
  v_job public.practice_inventory_jobs%rowtype;
  v_status text;
  v_delay integer;
  v_published_now integer;
  v_verified_accepted integer;
begin
  select * into v_job from public.practice_inventory_jobs where id=p_job_id for update;
  if not found then raise exception 'inventory_job_not_found'; end if;
  if v_job.status not in ('running','claimed')
    or v_job.lease_token is distinct from p_lease_token
    or v_job.lease_expires_at is null or v_job.lease_expires_at<=now() then
    raise exception 'inventory_job_lease_lost' using errcode='40001';
  end if;
  if p_accepted_count is null or p_accepted_count<0 or p_accepted_count>v_job.requested_count then
    raise exception 'invalid_accepted_question_count';
  end if;
  select count(*)::integer into v_published_now
  from public.practice_questions q
  join public.practice_answer_keys k on k.question_id=q.id
  where q.lesson_id=v_job.lesson_id and q.status='published';
  v_verified_accepted:=least(
    greatest(0,v_published_now-v_job.starting_published_count),
    p_accepted_count
  );
  if v_verified_accepted>=v_job.requested_count then
    v_status:='completed';
  elsif v_job.attempt_count>=5 then
    v_status:='failed';
  else
    v_status:='queued';
  end if;
  v_delay:=least(360,15*(2::integer ^ greatest(v_job.attempt_count-1,0)));
  update public.practice_inventory_jobs
  set accepted_count=greatest(accepted_count,v_verified_accepted),
      status=v_status,
      next_run_at=case when v_status='queued' then now()+make_interval(mins=>v_delay) else next_run_at end,
      lease_expires_at=null,lease_token=null,
      last_error=case when v_status='completed' then null else left(coalesce(p_error,'لم تكتمل دفعة الأسئلة المعتمدة.'),500) end,
      completed_at=case when v_status='completed' then now() else null end,
      updated_at=now()
  where id=p_job_id;
  return v_status;
end;
$fn$;

create or replace function public.get_practice_inventory_dashboard()
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare v_result jsonb;
begin
  if not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_active=true and p.role='super_admin') then
    raise exception 'super_admin_required' using errcode='42501';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'lesson_id',i.lesson_id,'subject_id',i.subject_id,
    'lesson_title',l.title,'subject_name',s.name,
    'low_watermark',i.low_watermark,'refill_batch',i.refill_batch,
    'max_session_questions',i.max_session_questions,
    'available',counts.available,'reserved',counts.reserved,'used',counts.used,
    'family_count',counts.family_count,'variant_count',counts.variant_count,
    'pending_review',counts.pending_review,'rejected',counts.rejected,
    'jobs',coalesce(jobs.items,'[]'::jsonb)
  ) order by i.subject_id,i.lesson_id),'[]'::jsonb)
  into v_result
  from public.practice_lesson_inventory i
  join public.lessons l on l.id=i.lesson_id
  join public.subjects s on s.id=i.subject_id
  left join lateral (
    select
      count(*) filter(where q.status='published' and answer_key.question_id is not null and not exists(
        select 1 from public.practice_session_questions sq
        join public.practice_sessions s on s.id=sq.session_id
        where sq.question_id=q.id and s.status='active' and s.expires_at>now()
      ))::integer as available,
      count(*) filter(where q.status='published' and answer_key.question_id is not null and exists(
        select 1 from public.practice_session_questions sq
        join public.practice_sessions s on s.id=sq.session_id
        where sq.question_id=q.id and s.status='active' and s.expires_at>now()
      ))::integer as reserved,
      count(*) filter(where exists(
        select 1 from public.student_question_exposures e
        where e.question_id=q.id and e.exposure_count>0
      ))::integer as used,
      count(distinct q.family_id) filter(where q.status='published' and answer_key.question_id is not null)::integer as family_count,
      count(*) filter(where q.status='published' and exists(
        select 1 from public.practice_questions sibling
        where sibling.family_id=q.family_id and sibling.id<>q.id and sibling.status='published'
      ))::integer as variant_count,
      count(*) filter(where q.status in ('draft','review'))::integer as pending_review,
      count(*) filter(where q.status='rejected')::integer as rejected
    from public.practice_questions q
    left join public.practice_answer_keys answer_key on answer_key.question_id=q.id
    where q.lesson_id=i.lesson_id
  ) counts on true
  left join lateral (
    select jsonb_agg(jsonb_build_object('id',j.id,'status',j.status,'requested_count',j.requested_count,
      'accepted_count',j.accepted_count,'attempt_count',j.attempt_count,'next_run_at',j.next_run_at,
      'last_error',j.last_error) order by j.created_at desc) as items
    from public.practice_inventory_jobs j where j.lesson_id=i.lesson_id
  ) jobs on true;
  return v_result;
end;
$$;


create or replace function public.admin_update_practice_lesson_inventory_policy(
  p_lesson_id uuid,
  p_low_watermark integer,
  p_refill_batch integer,
  p_max_session_questions integer
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $fn$
declare v_subject_id uuid;
begin
  if not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_active=true and p.role='super_admin') then
    raise exception 'super_admin_required' using errcode='42501';
  end if;
  if p_low_watermark not between 1 and 5000
    or p_refill_batch not between 1 and 1000
    or p_max_session_questions not between 1 and 20 then
    raise exception 'invalid_inventory_policy';
  end if;
  select subject_id into v_subject_id from public.lessons
  where id=p_lesson_id and is_published=true;
  if not found then raise exception 'published_lesson_required'; end if;
  insert into public.practice_lesson_inventory(
    lesson_id,subject_id,low_watermark,refill_batch,max_session_questions,updated_at
  ) values(p_lesson_id,v_subject_id,p_low_watermark,p_refill_batch,p_max_session_questions,now())
  on conflict(lesson_id) do update set
    subject_id=excluded.subject_id,low_watermark=excluded.low_watermark,
    refill_batch=excluded.refill_batch,max_session_questions=excluded.max_session_questions,
    updated_at=now();
  return true;
end;
$fn$;

revoke all on function public.admin_update_practice_lesson_inventory_policy(uuid,integer,integer,integer) from public,anon;
grant execute on function public.admin_update_practice_lesson_inventory_policy(uuid,integer,integer,integer) to authenticated;
revoke all on function public.admin_create_question_variant(uuid,jsonb) from public,anon;
grant execute on function public.admin_create_question_variant(uuid,jsonb) to authenticated;
revoke all on function public.practice_prompt_similarity(text,text) from public,anon,authenticated;
revoke all on function public.close_practice_session_after_learning_attempt() from public,anon,authenticated;
revoke all on function public.practice_question_fingerprint(text) from public,anon,authenticated;
revoke all on function public.assign_practice_question_family() from public,anon,authenticated;
revoke all on function public.practice_session_payload(uuid) from public,anon,authenticated;
revoke all on function public.start_practice_session(uuid,uuid,text,integer,integer) from public,anon;
revoke all on function public.save_practice_session_answer(uuid,uuid,jsonb,bigint) from public,anon;
revoke all on function public.submit_practice_session(uuid,jsonb) from public,anon;
revoke all on function public.start_learning_stage_session(uuid,integer) from public,anon;
revoke all on function public.get_learning_stage_session(uuid) from public,anon;
revoke all on function public.enqueue_due_practice_inventory_jobs(integer) from public,anon,authenticated;
revoke all on function public.claim_practice_inventory_jobs(integer) from public,anon,authenticated;
revoke all on function public.complete_practice_inventory_job(uuid,uuid,integer,text) from public,anon,authenticated;
revoke all on function public.renew_practice_inventory_job_lease(uuid,uuid,integer) from public,anon,authenticated;
grant execute on function public.enqueue_due_practice_inventory_jobs(integer) to service_role;
grant execute on function public.claim_practice_inventory_jobs(integer) to service_role;
grant execute on function public.complete_practice_inventory_job(uuid,uuid,integer,text) to service_role;
grant execute on function public.renew_practice_inventory_job_lease(uuid,uuid,integer) to service_role;
revoke all on function public.get_practice_inventory_dashboard() from public,anon;
grant execute on function public.start_practice_session(uuid,uuid,text,integer,integer) to authenticated;
grant execute on function public.save_practice_session_answer(uuid,uuid,jsonb,bigint) to authenticated;
grant execute on function public.submit_practice_session(uuid,jsonb) to authenticated;
grant execute on function public.start_learning_stage_session(uuid,integer) to authenticated;
grant execute on function public.get_learning_stage_session(uuid) to authenticated;
grant execute on function public.enqueue_due_practice_inventory_jobs(integer) to service_role;
grant execute on function public.claim_practice_inventory_jobs(integer) to service_role;
grant execute on function public.complete_practice_inventory_job(uuid,integer,text) to service_role;
grant execute on function public.get_practice_inventory_dashboard() to authenticated;

commit;
