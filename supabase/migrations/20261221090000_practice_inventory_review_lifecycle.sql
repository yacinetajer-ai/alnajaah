-- 6.5: bind generated drafts to their inventory job and make human review
-- the only event that counts stock. Additive migration; no existing question is deleted.
begin;

alter table public.lessons
  add column if not exists curriculum_verified boolean not null default false,
  add column if not exists curriculum_reference text,
  add column if not exists official_order_index integer;

alter table public.practice_inventory_jobs
  drop constraint if exists practice_inventory_jobs_status_check;
alter table public.practice_inventory_jobs
  add constraint practice_inventory_jobs_status_check
  check (status in ('queued','claimed','running','awaiting_review','completed','failed','cancelled'));


-- Only lessons with an explicitly verified curriculum mapping may enter the AI queue.
-- Awaiting-review jobs remain active and block duplicate replenishment for the same lesson.
drop index if exists public.practice_inventory_one_active_job_per_lesson;
create unique index practice_inventory_one_active_job_per_lesson
  on public.practice_inventory_jobs(lesson_id)
  where status in ('queued','claimed','running','awaiting_review');

create or replace function public.enqueue_due_practice_inventory_jobs(p_limit integer default 20)
returns integer
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $enqueue$
declare
  r record;
  v_added integer:=0;
  v_available integer;
  v_published integer;
begin
  if p_limit is null or p_limit<1 or p_limit>100 then raise exception 'invalid_inventory_batch_limit'; end if;
  insert into public.practice_lesson_inventory(lesson_id,subject_id)
  select l.id,l.subject_id from public.lessons l
  where l.is_published=true and l.curriculum_verified=true
    and nullif(btrim(coalesce(l.curriculum_reference,'')),'') is not null
    and l.official_order_index>0
  on conflict(lesson_id) do nothing;

  for r in
    select i.lesson_id,i.subject_id,i.low_watermark,i.refill_batch
    from public.practice_lesson_inventory i
    join public.lessons l on l.id=i.lesson_id and l.is_published=true
      and l.curriculum_verified=true
      and nullif(btrim(coalesce(l.curriculum_reference,'')),'') is not null
      and l.official_order_index>0
    where i.generation_enabled=true and i.next_check_at<=clock_timestamp()
    order by l.official_order_index,i.lesson_id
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
        where sq.question_id=q.id and s.status='active' and s.expires_at>clock_timestamp()
      );
    select count(*)::integer into v_published
    from public.practice_questions q
    join public.practice_answer_keys k on k.question_id=q.id
    where q.lesson_id=r.lesson_id and q.status='published';
    if v_available<=r.low_watermark and not exists(
      select 1 from public.practice_inventory_jobs j
      where j.lesson_id=r.lesson_id and j.status in ('queued','claimed','running','awaiting_review')
    ) then
      insert into public.practice_inventory_jobs(lesson_id,subject_id,requested_count,starting_published_count)
      values(r.lesson_id,r.subject_id,r.refill_batch,v_published)
      on conflict do nothing;
      if found then v_added:=v_added+1; end if;
    end if;
    update public.practice_lesson_inventory
    set next_check_at=clock_timestamp()+interval '6 hours',updated_at=clock_timestamp()
    where lesson_id=r.lesson_id;
  end loop;
  return v_added;
end;
$enqueue$;

create table if not exists public.practice_inventory_job_questions (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.practice_inventory_jobs(id) on delete cascade,
  question_id uuid not null references public.practice_questions(id) on delete restrict,
  idempotency_key text not null,
  question_status text not null default 'draft'
    check (question_status in ('draft','review','published','rejected')),
  created_at timestamptz not null default clock_timestamp(),
  reviewed_at timestamptz,
  reviewed_by uuid references public.profiles(id) on delete set null,
  unique(job_id,question_id),
  unique(job_id,idempotency_key)
);

create index if not exists practice_inventory_job_questions_status_idx
  on public.practice_inventory_job_questions(job_id,question_status,created_at);
create index if not exists practice_inventory_job_questions_question_idx
  on public.practice_inventory_job_questions(question_id);

alter table public.practice_inventory_job_questions enable row level security;
revoke all on public.practice_inventory_job_questions from public,anon,authenticated;
grant all on public.practice_inventory_job_questions to service_role;

-- Teacher review is restricted to an active class taught by that teacher,
-- in the same institution and subject as the lesson. Super-admin retains access.
create or replace function public.can_review_practice_lesson(p_lesson_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $fn$
  select exists (
    select 1 from public.profiles p
    where p.id=(select auth.uid()) and p.is_active=true
      and (
        p.role='super_admin'
        or (
          p.role='teacher'
          and p.institution_id is not null
          and p_lesson_id is not null
          and exists (
            select 1
            from public.lessons l
            join public.class_groups g on g.institution_id=p.institution_id
            where l.id=p_lesson_id
              and g.teacher_id=p.id and g.is_active=true
              and (g.subject_id is null or g.subject_id=l.subject_id)
              and (l.institution_id is null or l.institution_id=p.institution_id)
          )
        )
      )
  );
$fn$;
revoke all on function public.can_review_practice_lesson(uuid) from public,anon;
grant execute on function public.can_review_practice_lesson(uuid) to authenticated;

create or replace function public.admin_get_practice_question_for_review(p_question_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $fn$
declare v_result jsonb;
begin
  select jsonb_build_object(
    'question',to_jsonb(q),
    'answer_key',jsonb_build_object(
      'correct_answer',k.correct_answer,
      'explanation',k.explanation,
      'grading_rubric',k.grading_rubric
    ),
    'lesson_title',l.title,
    'subject_name',s.name
  )
  into v_result
  from public.practice_questions q
  join public.practice_answer_keys k on k.question_id=q.id
  join public.subjects s on s.id=q.subject_id
  left join public.lessons l on l.id=q.lesson_id
  where q.id=p_question_id and q.status in ('draft','review')
    and public.can_review_practice_lesson(q.lesson_id);
  if v_result is null then raise exception 'question_not_reviewable_or_out_of_scope' using errcode='42501'; end if;
  return v_result;
end;
$fn$;

create or replace function public.admin_review_practice_questions(
  p_question_ids uuid[],
  p_approve boolean
)
returns integer
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $fn$
declare
  v_count integer;
  v_updated integer;
begin
  if coalesce(cardinality(p_question_ids),0)<1 or cardinality(p_question_ids)>50 then
    raise exception 'review_batch_must_be_1_to_50';
  end if;
  if (select count(distinct x) from unnest(p_question_ids) x)<>cardinality(p_question_ids) then
    raise exception 'duplicate_question_in_review_batch';
  end if;
  select count(*) into v_count
  from public.practice_questions q
  where q.id=any(p_question_ids)
    and q.status in ('draft','review')
    and public.can_review_practice_lesson(q.lesson_id);
  if v_count<>cardinality(p_question_ids) then
    raise exception 'one_or_more_questions_not_reviewable_or_out_of_scope' using errcode='42501';
  end if;
  if p_approve and exists(
    select 1 from public.practice_questions q
    left join public.practice_answer_keys k on k.question_id=q.id
    where q.id=any(p_question_ids)
      and (
        k.question_id is null
        or length(btrim(coalesce(q.source_label,'')))<3
        or length(btrim(coalesce(q.prompt,'')))<5
        or length(btrim(coalesce(k.explanation,'')))<3
        or (q.question_type='multiple_choice' and (
          jsonb_typeof(q.options) is distinct from 'array'
          or jsonb_array_length(q.options)<2
          or (select count(*) from jsonb_array_elements(q.options) o where o->'value'=k.correct_answer)<>1
        ))
        or (q.question_type='true_false' and jsonb_typeof(k.correct_answer)<>'boolean')
        or (q.question_type in ('short_answer','essay') and
          (jsonb_typeof(k.correct_answer)<>'string' or length(btrim(k.correct_answer #>> '{}'))<2))
      )
  ) then raise exception 'all_questions_require_valid_source_and_answer_key'; end if;

  update public.practice_questions
  set status=case when p_approve then 'published' else 'rejected' end,
      reviewed_by=(select auth.uid()),reviewed_at=clock_timestamp(),updated_at=clock_timestamp()
  where id=any(p_question_ids) and status in ('draft','review');
  get diagnostics v_updated=row_count;

  insert into public.audit_logs(actor_id,action,entity_type,entity_id,details)
  values((select auth.uid()),
    case when p_approve then 'practice_questions_bulk_published' else 'practice_questions_bulk_rejected' end,
    'practice_question_batch',null,jsonb_build_object('question_ids',p_question_ids,'count',v_updated));
  return v_updated;
end;
$fn$;

revoke all on function public.admin_get_practice_question_for_review(uuid) from public,anon;
revoke all on function public.admin_review_practice_questions(uuid[],boolean) from public,anon;
grant execute on function public.admin_get_practice_question_for_review(uuid) to authenticated;
grant execute on function public.admin_review_practice_questions(uuid[],boolean) to authenticated;


create or replace function public.get_practice_questions_review_queue()
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $queue$
declare v_result jsonb;
begin
  if not exists(
    select 1 from public.profiles p
    where p.id=(select auth.uid()) and p.is_active=true
      and p.role in ('teacher','super_admin')
  ) then raise exception 'question_review_access_denied' using errcode='42501'; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',q.id,'subject_id',q.subject_id,'lesson_id',q.lesson_id,
    'prompt',q.prompt,'options',q.options,'question_type',q.question_type,'difficulty',q.difficulty,
    'skill_label',q.skill_label,'source_label',q.source_label,'status',q.status,
    'answer_key',case when k.question_id is null then null else
      jsonb_build_object('correct_answer',k.correct_answer,'explanation',k.explanation) end,
    'subjects',jsonb_build_object('name',s.name),
    'lesson_title',l.title
  ) order by q.created_at desc),'[]'::jsonb)
  into v_result
  from public.practice_questions q
  join public.subjects s on s.id=q.subject_id
  left join public.practice_answer_keys k on k.question_id=q.id
  left join public.lessons l on l.id=q.lesson_id
  where q.status in ('draft','review')
    and public.can_review_practice_lesson(q.lesson_id);
  return v_result;
end;
$queue$;
revoke all on function public.get_practice_questions_review_queue() from public,anon;
grant execute on function public.get_practice_questions_review_queue() to authenticated;

-- Every state transition from the review workflow is reflected in the exact job
-- that produced the question. Rejected drafts reopen only that job for top-up.
create or replace function public.sync_practice_inventory_job_question_status()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $fn$
declare
  v_uid uuid := (select auth.uid());
begin
  update public.practice_inventory_job_questions
  set question_status=new.status,
      reviewed_at=case when new.status in ('published','rejected') then coalesce(new.reviewed_at,clock_timestamp()) else reviewed_at end,
      reviewed_by=case when new.status in ('published','rejected') then coalesce(new.reviewed_by,v_uid) else reviewed_by end
  where question_id=new.id;

  update public.practice_inventory_jobs j
  set accepted_count=counts.approved,
      status=case
        when j.status in ('running','claimed','cancelled','failed') then j.status
        when counts.approved>=j.requested_count then 'completed'
        when counts.pending>0 then 'awaiting_review'
        when j.attempt_count>=5 then 'failed'
        else 'queued'
      end,
      next_run_at=case
        when counts.approved<j.requested_count and counts.pending=0 and j.attempt_count<5
          and j.status not in ('running','claimed','cancelled','failed')
          then clock_timestamp()
        else j.next_run_at
      end,
      completed_at=case when counts.approved>=j.requested_count then clock_timestamp() else null end,
      lease_expires_at=case when j.status in ('running','claimed') then j.lease_expires_at else null end,
      lease_token=case when j.status in ('running','claimed') then j.lease_token else null end,
      last_error=case when counts.approved>=j.requested_count then null else j.last_error end,
      updated_at=clock_timestamp()
  from (
    select link.job_id,
      count(*) filter(where link.question_status='published')::integer as approved,
      count(*) filter(where link.question_status in ('draft','review'))::integer as pending
    from public.practice_inventory_job_questions link
    where link.job_id in (
      select job_id from public.practice_inventory_job_questions where question_id=new.id
    )
    group by link.job_id
  ) counts
  where j.id=counts.job_id;
  return new;
end;
$fn$;

drop trigger if exists practice_inventory_job_question_status_sync on public.practice_questions;
create trigger practice_inventory_job_question_status_sync
after update of status on public.practice_questions
for each row when (old.status is distinct from new.status)
execute function public.sync_practice_inventory_job_question_status();
revoke all on function public.sync_practice_inventory_job_question_status() from public,anon,authenticated;
grant execute on function public.sync_practice_inventory_job_question_status() to service_role;

-- Save question + answer key + idempotent job link in one transaction.
-- This endpoint is for the isolated worker role only, never a browser/user token.
create or replace function public.record_practice_inventory_job_question(
  p_job_id uuid,
  p_lease_token uuid,
  p_idempotency_key text,
  p_question jsonb,
  p_answer_key jsonb,
  p_provider text default null,
  p_model text default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $fn$
declare
  v_job public.practice_inventory_jobs%rowtype;
  v_lesson public.lessons%rowtype;
  v_question_id uuid;
  v_prompt text;
  v_type text;
  v_options jsonb;
  v_answer jsonb;
  v_skill text;
  v_objective text;
  v_family uuid;
  v_existing uuid;
  v_active_count integer;
begin
  if coalesce(current_setting('request.jwt.claim.role',true),'')<>'service_role' then
    raise exception 'inventory_worker_role_required' using errcode='42501';
  end if;
  if length(btrim(coalesce(p_idempotency_key,'')))<8 or length(p_idempotency_key)>180 then
    raise exception 'invalid_inventory_idempotency_key';
  end if;
  select * into v_job from public.practice_inventory_jobs
  where id=p_job_id for update;
  if not found or v_job.status<>'running' or v_job.lease_token is distinct from p_lease_token
    or v_job.lease_expires_at is null or v_job.lease_expires_at<=clock_timestamp() then
    raise exception 'inventory_job_lease_lost' using errcode='40001';
  end if;

  select question_id into v_existing from public.practice_inventory_job_questions
  where job_id=p_job_id and idempotency_key=p_idempotency_key;
  if found then
    return jsonb_build_object('inserted',false,'duplicate',false,'question_id',v_existing);
  end if;

  select * into v_lesson from public.lessons
  where id=v_job.lesson_id and subject_id=v_job.subject_id and is_published=true
    and curriculum_verified=true and curriculum_reference is not null
    and official_order_index is not null and official_order_index>0;
  if not found then raise exception 'lesson_curriculum_not_verified'; end if;

  v_prompt:=btrim(coalesce(p_question->>'prompt',''));
  v_type:=coalesce(p_question->>'question_type','');
  v_options:=coalesce(p_question->'options','[]'::jsonb);
  v_answer:=p_answer_key->'correct_answer';
  v_skill:=btrim(coalesce(p_question->>'skill_code',''));
  v_objective:=btrim(coalesce(p_question->>'learning_objective',''));
  if length(v_prompt)<12 or length(v_prompt)>6000 then raise exception 'invalid_question_prompt'; end if;
  if v_type not in ('multiple_choice','true_false','short_answer','essay') then raise exception 'invalid_question_type'; end if;
  if length(v_skill)<2 or length(btrim(coalesce(p_question->>'skill_label','')))<2 then raise exception 'question_skill_required'; end if;
  if length(v_objective)<3 or length(btrim(coalesce(p_question->>'explanation','')))<3 then raise exception 'question_objective_and_explanation_required'; end if;
  if coalesce((p_question->>'difficulty')::integer,0) not between 1 and 3 then raise exception 'invalid_question_difficulty'; end if;
  if v_type='multiple_choice' then
    if jsonb_typeof(v_options) is distinct from 'array' or jsonb_array_length(v_options)<2 or jsonb_array_length(v_options)>6
      or (select count(*) from jsonb_array_elements(v_options) o where o->'value'=v_answer)<>1
      or (select count(distinct o->'value') from jsonb_array_elements(v_options) o)<>jsonb_array_length(v_options) then
      raise exception 'invalid_multiple_choice_answer';
    end if;
  elsif v_type='true_false' then
    if jsonb_typeof(v_answer)<>'boolean' then raise exception 'invalid_true_false_answer'; end if;
    v_options:='[]'::jsonb;
  else
    if jsonb_typeof(v_answer)<>'string' or length(btrim(v_answer #>> '{}'))<2 then raise exception 'invalid_written_answer'; end if;
    v_options:='[]'::jsonb;
  end if;

  if exists (
    select 1 from public.practice_questions q
    where q.lesson_id=v_job.lesson_id
      and (q.prompt_fingerprint=public.practice_question_fingerprint(v_prompt)
        or public.practice_prompt_similarity(q.prompt,v_prompt)>=0.82)
  ) then
    return jsonb_build_object('inserted',false,'duplicate',true,'question_id',null);
  end if;

  select count(*)::integer into v_active_count
  from public.practice_inventory_job_questions l
  where l.job_id=p_job_id and l.question_status in ('draft','review','published');
  if v_active_count>=v_job.requested_count then
    raise exception 'inventory_job_target_already_staged';
  end if;

  insert into public.practice_questions(
    subject_id,lesson_id,institution_id,skill_code,skill_label,difficulty,question_type,
    prompt,options,source_label,status,created_by,learning_objective,cognitive_level,
    question_origin,generation_provider,generation_model
  ) values (
    v_job.subject_id,v_job.lesson_id,v_lesson.institution_id,v_skill,
    btrim(p_question->>'skill_label'),(p_question->>'difficulty')::smallint,v_type,
    v_prompt,v_options,'AI-generated draft — pending teacher review','draft',null,
    v_objective,coalesce(nullif(p_question->>'cognitive_level',''),'understand'),
    'ai_generated',left(coalesce(p_provider,''),100),left(coalesce(p_model,''),160)
  ) returning id into v_question_id;

  insert into public.practice_answer_keys(question_id,correct_answer,explanation,grading_rubric)
  values(v_question_id,v_answer,btrim(p_question->>'explanation'),coalesce(p_answer_key->'grading_rubric','{}'::jsonb));

  insert into public.practice_inventory_job_questions(job_id,question_id,idempotency_key,question_status)
  values(p_job_id,v_question_id,p_idempotency_key,'draft');
  return jsonb_build_object('inserted',true,'duplicate',false,'question_id',v_question_id);
end;
$fn$;

revoke all on function public.record_practice_inventory_job_question(uuid,uuid,text,jsonb,jsonb,text,text) from public,anon,authenticated;
grant execute on function public.record_practice_inventory_job_question(uuid,uuid,text,jsonb,jsonb,text,text) to service_role;

-- The count is now per-job approved questions, not a lesson-wide delta. Drafts
-- wait for a teacher; rejected questions are replaced on the next worker pass.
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
  v_approved integer;
  v_pending integer;
  v_status text;
  v_delay integer;
begin
  select * into v_job from public.practice_inventory_jobs where id=p_job_id for update;
  if not found then raise exception 'inventory_job_not_found'; end if;
  if v_job.status not in ('running','claimed')
    or v_job.lease_token is distinct from p_lease_token
    or v_job.lease_expires_at is null or v_job.lease_expires_at<=clock_timestamp() then
    raise exception 'inventory_job_lease_lost' using errcode='40001';
  end if;
  if p_accepted_count is null or p_accepted_count<0 or p_accepted_count>v_job.requested_count then
    raise exception 'invalid_accepted_question_count';
  end if;

  select count(*) filter(where question_status='published')::integer,
         count(*) filter(where question_status in ('draft','review'))::integer
  into v_approved,v_pending
  from public.practice_inventory_job_questions where job_id=p_job_id;

  if v_approved>=v_job.requested_count then
    v_status:='completed';
  elsif v_pending>0 then
    v_status:='awaiting_review';
  elsif v_job.attempt_count>=5 then
    v_status:='failed';
  else
    v_status:='queued';
  end if;
  v_delay:=least(360,15*(2::integer ^ greatest(v_job.attempt_count-1,0)));
  update public.practice_inventory_jobs
  set accepted_count=v_approved,status=v_status,
      next_run_at=case when v_status='queued' then clock_timestamp()+make_interval(mins=>v_delay) else next_run_at end,
      lease_expires_at=null,lease_token=null,
      last_error=case when v_status in ('completed','awaiting_review') then null else left(coalesce(p_error,'لم يكتمل العدد المستهدف من الأسئلة المعتمدة.'),500) end,
      completed_at=case when v_status='completed' then clock_timestamp() else null end,
      updated_at=clock_timestamp()
  where id=p_job_id;
  return v_status;
end;
$fn$;

revoke all on function public.complete_practice_inventory_job(uuid,uuid,integer,text) from public,anon,authenticated;
grant execute on function public.complete_practice_inventory_job(uuid,uuid,integer,text) to service_role;



create table if not exists public.practice_inventory_worker_runs (
  id uuid primary key default gen_random_uuid(),
  status text not null check(status in ('started','idle','waiting_for_free_provider','processed','failed')),
  claimed_count integer not null default 0 check(claimed_count>=0),
  processed_count integer not null default 0 check(processed_count>=0),
  staged_drafts integer not null default 0 check(staged_drafts>=0),
  rejected_count integer not null default 0 check(rejected_count>=0),
  duplicate_count integer not null default 0 check(duplicate_count>=0),
  error_code text,
  started_at timestamptz not null default clock_timestamp(),
  completed_at timestamptz
);
create index if not exists practice_inventory_worker_runs_started_idx
  on public.practice_inventory_worker_runs(started_at desc);
alter table public.practice_inventory_worker_runs enable row level security;
revoke all on public.practice_inventory_worker_runs from public,anon,authenticated;
grant all on public.practice_inventory_worker_runs to service_role;

-- Failed jobs form an auditable dead-letter queue. Only a super-admin can retry.
create table if not exists public.practice_inventory_dead_letters (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null unique references public.practice_inventory_jobs(id) on delete cascade,
  lesson_id uuid not null references public.lessons(id) on delete cascade,
  failure_reason text not null,
  attempt_count integer not null,
  failed_at timestamptz not null default clock_timestamp(),
  resolved_at timestamptz,
  resolved_by uuid references public.profiles(id) on delete set null
);
alter table public.practice_inventory_dead_letters enable row level security;
revoke all on public.practice_inventory_dead_letters from public,anon,authenticated;
grant all on public.practice_inventory_dead_letters to service_role;

create or replace function public.capture_practice_inventory_dead_letter()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $dead$
begin
  if new.status='failed' and old.status is distinct from 'failed' then
    insert into public.practice_inventory_dead_letters(job_id,lesson_id,failure_reason,attempt_count)
    values(new.id,new.lesson_id,left(coalesce(new.last_error,'inventory_job_failed'),500),new.attempt_count)
    on conflict(job_id) do update set
      failure_reason=excluded.failure_reason,
      attempt_count=excluded.attempt_count,
      failed_at=clock_timestamp(),
      resolved_at=null,
      resolved_by=null;
  end if;
  return new;
end;
$dead$;
drop trigger if exists practice_inventory_dead_letter_capture on public.practice_inventory_jobs;
create trigger practice_inventory_dead_letter_capture
after update of status on public.practice_inventory_jobs
for each row execute function public.capture_practice_inventory_dead_letter();
revoke all on function public.capture_practice_inventory_dead_letter() from public,anon,authenticated;
grant execute on function public.capture_practice_inventory_dead_letter() to service_role;

create or replace function public.admin_retry_practice_inventory_job(p_job_id uuid)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $retry$
declare v_job public.practice_inventory_jobs%rowtype; v_uid uuid:=(select auth.uid());
begin
  if not exists(select 1 from public.profiles p where p.id=v_uid and p.is_active=true and p.role='super_admin') then
    raise exception 'super_admin_required' using errcode='42501';
  end if;
  select * into v_job from public.practice_inventory_jobs where id=p_job_id for update;
  if not found or v_job.status<>'failed' then raise exception 'failed_inventory_job_required'; end if;
  if exists(select 1 from public.practice_inventory_jobs j
    where j.lesson_id=v_job.lesson_id and j.id<>v_job.id
      and j.status in ('queued','claimed','running','awaiting_review')) then
    raise exception 'lesson_has_active_inventory_job';
  end if;
  update public.practice_inventory_jobs
  set status='queued',attempt_count=0,next_run_at=clock_timestamp(),
      lease_expires_at=null,lease_token=null,last_error=null,completed_at=null,updated_at=clock_timestamp()
  where id=p_job_id;
  update public.practice_inventory_dead_letters
  set resolved_at=clock_timestamp(),resolved_by=v_uid
  where job_id=p_job_id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,details)
  values(v_uid,'practice_inventory_job_retried','practice_inventory_job',p_job_id::text,
    jsonb_build_object('lesson_id',v_job.lesson_id,'previous_attempt_count',v_job.attempt_count));
  return true;
end;
$retry$;
revoke all on function public.admin_retry_practice_inventory_job(uuid) from public,anon;
grant execute on function public.admin_retry_practice_inventory_job(uuid) to authenticated;


create or replace function public.get_practice_factory_admin_metrics()
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $metrics$
declare v_result jsonb; v_uid uuid:=(select auth.uid());
begin
  if not exists(select 1 from public.profiles p where p.id=v_uid and p.is_active=true and p.role='super_admin') then
    raise exception 'super_admin_required' using errcode='42501';
  end if;
  select jsonb_build_object(
    'jobs',jsonb_build_object(
      'queued',(select count(*) from public.practice_inventory_jobs where status='queued'),
      'processing',(select count(*) from public.practice_inventory_jobs where status in ('claimed','running')),
      'awaiting_review',(select count(*) from public.practice_inventory_jobs where status='awaiting_review'),
      'completed',(select count(*) from public.practice_inventory_jobs where status='completed'),
      'failed',(select count(*) from public.practice_inventory_jobs where status='failed')
    ),
    'questions',jsonb_build_object(
      'approved',(select count(*) from public.practice_questions where status='published'),
      'draft',(select count(*) from public.practice_questions where status in ('draft','review')),
      'rejected',(select count(*) from public.practice_questions where status='rejected'),
      'acceptance_rate',coalesce((
        select round(100.0*count(*) filter(where status='published')/
          nullif(count(*) filter(where status in ('published','rejected')),0),1)
        from public.practice_questions
      ),0)
    ),
    'lessons',jsonb_build_object(
      'total',(select count(*) from public.practice_lesson_inventory where generation_enabled=true),
      'at_target',(select count(*) from (
        select i.lesson_id,count(q.id) filter(where q.status='published') as approved
        from public.practice_lesson_inventory i
        left join public.practice_questions q on q.lesson_id=i.lesson_id
        where i.generation_enabled=true group by i.lesson_id,i.low_watermark,i.refill_batch
        having count(q.id) filter(where q.status='published')>=i.low_watermark+i.refill_batch
      ) x),
      'need_replenishment',(select count(*) from (
        select i.lesson_id,count(q.id) filter(where q.status='published') as approved
        from public.practice_lesson_inventory i
        left join public.practice_questions q on q.lesson_id=i.lesson_id
        where i.generation_enabled=true group by i.lesson_id,i.low_watermark
        having count(q.id) filter(where q.status='published')<=i.low_watermark
      ) x)
    ),
    'models',jsonb_build_object(
      'qualified_free',(select count(*) from public.ai_provider_configs where is_enabled=true and qualification_status='qualified_free' and free_tier_verified=true and free_quota_remaining>0),
      'limited_or_unverified',(select count(*) from public.ai_provider_configs where is_enabled=true and qualification_status in ('qualified_limited','unverified')),
      'failed_or_disabled',(select count(*) from public.ai_provider_configs where is_enabled=false or qualification_status in ('failed','disabled'))
    ),
    'last_worker_run',(select case when r.id is null then null else jsonb_build_object(
      'status',r.status,'started_at',r.started_at,'completed_at',r.completed_at,
      'claimed_count',r.claimed_count,'processed_count',r.processed_count,
      'staged_drafts',r.staged_drafts,'rejected_count',r.rejected_count,
      'duplicate_count',r.duplicate_count,'error_code',r.error_code
    ) end from public.practice_inventory_worker_runs r order by r.started_at desc limit 1)
  ) into v_result;
  return v_result;
end;
$metrics$;
revoke all on function public.get_practice_factory_admin_metrics() from public,anon;
grant execute on function public.get_practice_factory_admin_metrics() to authenticated;

commit;
