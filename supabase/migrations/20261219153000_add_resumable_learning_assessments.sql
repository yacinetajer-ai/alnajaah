-- Resumable learning-stage assessments.
-- This migration is intentionally additive. It does not grant direct table writes;
-- all mutations remain behind authenticated SECURITY DEFINER RPCs with ownership checks.

alter table public.practice_attempts
  add column if not exists context jsonb not null default '{}'::jsonb,
  add column if not exists duration_seconds integer,
  add column if not exists expires_at timestamptz;

alter table public.practice_attempt_answers
  add column if not exists answer_version bigint not null default 0,
  add column if not exists saved_at timestamptz;

-- RLS does not protect TRUNCATE; remove non-essential table privileges from browser roles.
revoke truncate, references, trigger on public.practice_attempts, public.practice_attempt_answers
  from public, anon, authenticated;

-- Completion records must not be forgeable through direct PostgREST writes.
-- Keep legacy rows intact, but trust only a server-validated successful stage attempt.
drop policy if exists "users manage own progress" on public.lesson_progress;
drop policy if exists "users read own progress" on public.lesson_progress;
create policy "users read own progress"
  on public.lesson_progress for select to authenticated
  using (student_id=(select auth.uid()) or (select public.is_super_admin()));
revoke insert, update, delete, truncate, references, trigger
  on public.lesson_progress from public, anon, authenticated;
revoke select on public.lesson_progress from public, anon;
grant select on public.lesson_progress to authenticated;

create index if not exists practice_attempts_active_learning_context_idx
  on public.practice_attempts (student_id, mode, (context->>'lesson_id'), started_at desc)
  where status='in_progress' and context->>'kind'='learning_stage';

create or replace function public.start_learning_stage_attempt(
  p_question_ids uuid[],
  p_lesson_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_role text;
  v_attempt_id uuid;
  v_question_count integer;
  v_lesson public.lessons%rowtype;
begin
  if v_uid is null then raise exception 'authentication_required' using errcode='42501'; end if;
  select p.role into v_role from public.profiles p where p.id=v_uid and p.is_active=true;
  if v_role is distinct from 'student' then raise exception 'active_student_required' using errcode='42501'; end if;
  if p_lesson_id is null then raise exception 'lesson_required'; end if;

  -- Do not allow starting an assessment through a direct RPC call for an
  -- unpublished lesson or a lesson outside the student's institution.
  select l.* into v_lesson
  from public.lessons l
  join public.profiles p on p.id=v_uid
  where l.id=p_lesson_id
    and l.is_published=true
    and (l.institution_id is null or l.institution_id=p.institution_id);
  if not found then
    raise exception 'lesson_not_available' using errcode='42501';
  end if;

  -- Gate progression on a successfully submitted assessment, never on the
  -- client-writable legacy lesson_progress table.
  if exists (
    select 1
    from public.lessons previous
    where previous.subject_id=v_lesson.subject_id
      and previous.is_published=true
      and (previous.institution_id is null or previous.institution_id=(select p.institution_id from public.profiles p where p.id=v_uid))
      and coalesce(nullif(btrim(previous.detailed_content),''),nullif(btrim(previous.content),'')) is not null
      and (
        (case coalesce(previous.term,'غير محدد')
          when 'الفصل الأول' then 1 when 'الفصل الثاني' then 2
          when 'الفصل الثالث' then 3 else 4 end)
        <
        (case coalesce(v_lesson.term,'غير محدد')
          when 'الفصل الأول' then 1 when 'الفصل الثاني' then 2
          when 'الفصل الثالث' then 3 else 4 end)
        or (
          coalesce(previous.term,'غير محدد')=coalesce(v_lesson.term,'غير محدد')
          and (
            coalesce(previous.lesson_order,0) < coalesce(v_lesson.lesson_order,0)
            or (
              coalesce(previous.lesson_order,0)=coalesce(v_lesson.lesson_order,0)
              and (
                previous.created_at < v_lesson.created_at
                or (previous.created_at=v_lesson.created_at and previous.id < v_lesson.id)
              )
            )
          )
        )
      )
      and not exists (
        select 1 from public.practice_attempts completed
        where completed.student_id=v_uid
          and completed.mode='practice'
          and completed.status='submitted'
          and completed.score>=70
          and completed.pending_review_count=0
          and completed.context->>'kind'='learning_stage'
          and completed.context->>'lesson_id'=previous.id::text
      )
  ) then
    raise exception 'previous_learning_stage_incomplete' using errcode='42501';
  end if;

  if coalesce(cardinality(p_question_ids),0)<1 or cardinality(p_question_ids)>50 then
    raise exception 'question_count_must_be_1_to_50';
  end if;
  if (select count(distinct x) from unnest(p_question_ids) x) <> cardinality(p_question_ids) then
    raise exception 'duplicate_question';
  end if;
  select count(*) into v_question_count
  from public.practice_questions q
  join public.practice_answer_keys k on k.question_id=q.id
  where q.id=any(p_question_ids)
    and q.lesson_id=p_lesson_id
    and q.subject_id=v_lesson.subject_id
    and q.status='published'
    and (q.institution_id is null or q.institution_id=(select p.institution_id from public.profiles p where p.id=v_uid));
  if v_question_count <> cardinality(p_question_ids) then
    raise exception 'question_not_available_for_lesson' using errcode='42501';
  end if;

  -- Serialize starts for this student/lesson so two tabs cannot create competing drafts.
  perform pg_advisory_xact_lock(hashtextextended(v_uid::text || ':' || p_lesson_id::text, 0));
  select a.id into v_attempt_id
  from public.practice_attempts a
  where a.student_id=v_uid and a.mode='practice' and a.status='in_progress'
    and a.context=jsonb_build_object('kind','learning_stage','lesson_id',p_lesson_id::text)
  order by a.started_at desc
  limit 1
  for update;

  if v_attempt_id is not null then
    if exists (
      select 1 from public.practice_attempt_answers a
      where a.attempt_id=v_attempt_id
        and not (a.question_id=any(p_question_ids))
    ) or (select count(*) from public.practice_attempt_answers a where a.attempt_id=v_attempt_id) <> cardinality(p_question_ids) then
      raise exception 'active_attempt_question_set_mismatch';
    end if;
    return v_attempt_id;
  end if;

  insert into public.practice_attempts(
    student_id,mode,status,total_questions,started_at,submitted_at,context
  ) values (
    v_uid,'practice','in_progress',cardinality(p_question_ids),now(),now(),
    jsonb_build_object('kind','learning_stage','lesson_id',p_lesson_id::text)
  ) returning id into v_attempt_id;

  insert into public.practice_attempt_answers(attempt_id,question_id,response)
  select v_attempt_id,x,null from unnest(p_question_ids) x;

  return v_attempt_id;
end;
$$;

create or replace function public.save_learning_stage_answer(
  p_attempt_id uuid,
  p_question_id uuid,
  p_response jsonb,
  p_expected_version bigint
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_attempt public.practice_attempts%rowtype;
  v_version bigint;
  v_saved_at timestamptz;
begin
  if v_uid is null then raise exception 'authentication_required' using errcode='42501'; end if;
  if not exists(select 1 from public.profiles p where p.id=v_uid and p.is_active=true and p.role='student') then
    raise exception 'active_student_required' using errcode='42501';
  end if;
  if p_response is not null and octet_length(p_response::text)>12000 then raise exception 'answer_too_large'; end if;

  select * into v_attempt from public.practice_attempts a
  where a.id=p_attempt_id and a.student_id=v_uid
  for update;
  if not found then raise exception 'attempt_not_found' using errcode='42501'; end if;
  if v_attempt.status is distinct from 'in_progress' then raise exception 'attempt_already_closed'; end if;
  if v_attempt.expires_at is not null and v_attempt.expires_at<=now() then raise exception 'attempt_expired'; end if;
  if v_attempt.context->>'kind' is distinct from 'learning_stage' then raise exception 'invalid_attempt_context'; end if;

  update public.practice_attempt_answers a
  set response=p_response,
      answer_version=a.answer_version+1,
      saved_at=clock_timestamp(),
      answered_at=clock_timestamp()
  where a.attempt_id=p_attempt_id
    and a.question_id=p_question_id
    and a.answer_version=p_expected_version
  returning a.answer_version,a.saved_at into v_version,v_saved_at;
  if not found then
    if not exists(select 1 from public.practice_attempt_answers a where a.attempt_id=p_attempt_id and a.question_id=p_question_id) then
      raise exception 'question_not_in_attempt' using errcode='42501';
    end if;
    raise exception 'answer_version_conflict' using errcode='40001';
  end if;

  return jsonb_build_object('attempt_id',p_attempt_id,'question_id',p_question_id,
    'answer_version',v_version,'saved_at',v_saved_at);
end;
$$;

create or replace function public.finalize_learning_stage_attempt(p_attempt_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_attempt public.practice_attempts%rowtype;
  v_total integer;
  v_objective integer;
  v_correct integer;
  v_pending integer;
  v_score numeric(5,2);
  v_status text;
  v_answers jsonb;
begin
  if v_uid is null then raise exception 'authentication_required' using errcode='42501'; end if;
  if not exists(select 1 from public.profiles p where p.id=v_uid and p.is_active=true and p.role='student') then
    raise exception 'active_student_required' using errcode='42501';
  end if;

  select * into v_attempt from public.practice_attempts a
  where a.id=p_attempt_id and a.student_id=v_uid
  for update;
  if not found then raise exception 'attempt_not_found' using errcode='42501'; end if;
  if v_attempt.context->>'kind' is distinct from 'learning_stage' then raise exception 'invalid_attempt_context'; end if;

  if v_attempt.status='in_progress' then
    update public.practice_attempt_answers a
    set is_correct=coalesce(a.response=k.correct_answer,false),
        points=case when a.response=k.correct_answer then q.max_points else 0 end,
        feedback=case when a.response=k.correct_answer
          then 'إجابة صحيحة. '||coalesce(k.explanation,'')
          else 'إجابة غير صحيحة أو غير مكتملة. '||coalesce(k.explanation,'') end
    from public.practice_questions q
    join public.practice_answer_keys k on k.question_id=q.id
    where a.attempt_id=p_attempt_id and a.question_id=q.id
      and q.question_type in ('multiple_choice','true_false');

    update public.practice_attempt_answers a
    set is_correct=case when a.response is null or jsonb_typeof(a.response)='null'
                              or nullif(btrim(a.response #>> '{}'),'') is null then false else null end,
        points=case when a.response is null or jsonb_typeof(a.response)='null'
                         or nullif(btrim(a.response #>> '{}'),'') is null then 0 else null end,
        feedback=case when a.response is null or jsonb_typeof(a.response)='null'
                           or nullif(btrim(a.response #>> '{}'),'') is null then 'لم تُسجل إجابة لهذا السؤال.'
                      else 'إجابتك محفوظة وتحتاج إلى مراجعة الأستاذ.' end
    from public.practice_questions q
    where a.attempt_id=p_attempt_id and a.question_id=q.id
      and q.question_type in ('short_answer','essay');

    select count(*)::integer,
      count(*) filter(where q.question_type in ('multiple_choice','true_false'))::integer,
      count(*) filter(where a.is_correct=true)::integer,
      count(*) filter(where a.is_correct is null)::integer
    into v_total,v_objective,v_correct,v_pending
    from public.practice_attempt_answers a
    join public.practice_questions q on q.id=a.question_id
    where a.attempt_id=p_attempt_id;

    v_score:=case when v_objective>0 then round((v_correct::numeric/v_objective)*100,2) else null end;
    v_status:=case when v_pending>0 then 'needs_review' else 'submitted' end;
    update public.practice_attempts
    set total_questions=v_total,objective_questions=v_objective,correct_count=v_correct,
        pending_review_count=v_pending,score=v_score,status=v_status,submitted_at=now()
    where id=p_attempt_id;

    -- Update mastery only from objectively graded responses; the prior smooths small samples.
    insert into public.student_skill_mastery as current_mastery(
      student_id,subject_id,skill_code,skill_label,mastery_score,evidence_count,
      correct_count,confidence,last_practiced_at,updated_at
    )
    select v_uid,q.subject_id,q.skill_code,max(q.skill_label),
      (count(*) filter(where a.is_correct=true)::numeric+2)/(count(*)+4),
      count(*)::integer,count(*) filter(where a.is_correct=true)::integer,
      least(0.95,1-exp(-count(*)::numeric/5)),now(),now()
    from public.practice_attempt_answers a
    join public.practice_questions q on q.id=a.question_id
    where a.attempt_id=p_attempt_id and a.is_correct is not null and q.skill_code is not null
    group by q.subject_id,q.skill_code
    on conflict(student_id,subject_id,skill_code) do update set
      mastery_score=(current_mastery.correct_count+excluded.correct_count+2)::numeric /
                    (current_mastery.evidence_count+excluded.evidence_count+4),
      evidence_count=current_mastery.evidence_count+excluded.evidence_count,
      correct_count=current_mastery.correct_count+excluded.correct_count,
      skill_label=excluded.skill_label,confidence=least(0.95,1-exp(-(current_mastery.evidence_count+excluded.evidence_count)::numeric/5)),
      last_practiced_at=now(),updated_at=now();
  elsif v_attempt.status not in ('submitted','needs_review') then
    raise exception 'attempt_not_submittable';
  end if;

  select a.status into v_status from public.practice_attempts a where a.id=p_attempt_id;
  select a.score,a.total_questions,a.objective_questions,a.correct_count,a.pending_review_count
  into v_score,v_total,v_objective,v_correct,v_pending
  from public.practice_attempts a where a.id=p_attempt_id;
  select coalesce(jsonb_agg(jsonb_build_object(
    'question_id',a.question_id,'response',a.response,'is_correct',a.is_correct,
    'points',a.points,'feedback',a.feedback,'correct_answer',k.correct_answer,
    'explanation',k.explanation
  ) order by q.created_at,q.id),'[]'::jsonb)
  into v_answers
  from public.practice_attempt_answers a
  join public.practice_questions q on q.id=a.question_id
  left join public.practice_answer_keys k on k.question_id=q.id
  where a.attempt_id=p_attempt_id;

  return jsonb_build_object('attempt_id',p_attempt_id,'total_questions',v_total,
    'objective_questions',v_objective,'correct_count',v_correct,
    'pending_review_count',v_pending,'score',v_score,'status',v_status,'answers',v_answers);
end;
$$;

create or replace function public.complete_learning_stage_lesson(p_lesson_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_lesson public.lessons%rowtype;
begin
  if v_uid is null then raise exception 'authentication_required' using errcode='42501'; end if;
  if not exists (
    select 1 from public.profiles p
    where p.id=v_uid and p.is_active=true and p.role='student'
  ) then
    raise exception 'active_student_required' using errcode='42501';
  end if;
  if p_lesson_id is null then raise exception 'lesson_required'; end if;

  select l.* into v_lesson
  from public.lessons l
  join public.profiles p on p.id=v_uid
  where l.id=p_lesson_id
    and l.is_published=true
    and (l.institution_id is null or l.institution_id=p.institution_id);
  if not found then
    raise exception 'lesson_not_available' using errcode='42501';
  end if;

  -- A lesson can be completed only from this student's own submitted,
  -- objectively passed learning-stage attempt for this exact lesson.
  if not exists (
    select 1 from public.practice_attempts a
    where a.student_id=v_uid
      and a.mode='practice'
      and a.status='submitted'
      and a.score>=70
      and a.pending_review_count=0
      and a.context->>'kind'='learning_stage'
      and a.context->>'lesson_id'=p_lesson_id::text
  ) then
    raise exception 'successful_stage_assessment_required' using errcode='42501';
  end if;

  -- Re-check prerequisites inside the trusted function to prevent direct RPC
  -- calls from fabricating or skipping progression.
  if exists (
    select 1
    from public.lessons previous
    where previous.subject_id=v_lesson.subject_id
      and previous.is_published=true
      and (previous.institution_id is null or previous.institution_id=(select p.institution_id from public.profiles p where p.id=v_uid))
      and coalesce(nullif(btrim(previous.detailed_content),''),nullif(btrim(previous.content),'')) is not null
      and (
        (case coalesce(previous.term,'غير محدد')
          when 'الفصل الأول' then 1 when 'الفصل الثاني' then 2
          when 'الفصل الثالث' then 3 else 4 end)
        <
        (case coalesce(v_lesson.term,'غير محدد')
          when 'الفصل الأول' then 1 when 'الفصل الثاني' then 2
          when 'الفصل الثالث' then 3 else 4 end)
        or (
          coalesce(previous.term,'غير محدد')=coalesce(v_lesson.term,'غير محدد')
          and (
            coalesce(previous.lesson_order,0) < coalesce(v_lesson.lesson_order,0)
            or (
              coalesce(previous.lesson_order,0)=coalesce(v_lesson.lesson_order,0)
              and (
                previous.created_at < v_lesson.created_at
                or (previous.created_at=v_lesson.created_at and previous.id < v_lesson.id)
              )
            )
          )
        )
      )
      and not exists (
        select 1 from public.practice_attempts completed
        where completed.student_id=v_uid
          and completed.mode='practice'
          and completed.status='submitted'
          and completed.score>=70
          and completed.pending_review_count=0
          and completed.context->>'kind'='learning_stage'
          and completed.context->>'lesson_id'=previous.id::text
      )
  ) then
    raise exception 'previous_learning_stage_incomplete' using errcode='42501';
  end if;

  insert into public.lesson_progress(student_id,lesson_id)
  values(v_uid,p_lesson_id)
  on conflict(student_id,lesson_id) do nothing;

  return jsonb_build_object('lesson_id',p_lesson_id,'completed',true);
end;
$$;

revoke all on function public.start_learning_stage_attempt(uuid[],uuid) from public, anon;
revoke all on function public.save_learning_stage_answer(uuid,uuid,jsonb,bigint) from public, anon;
revoke all on function public.finalize_learning_stage_attempt(uuid) from public, anon;
grant execute on function public.start_learning_stage_attempt(uuid[],uuid) to authenticated;
grant execute on function public.save_learning_stage_answer(uuid,uuid,jsonb,bigint) to authenticated;
grant execute on function public.finalize_learning_stage_attempt(uuid) to authenticated;
revoke all on function public.complete_learning_stage_lesson(uuid) from public, anon;
grant execute on function public.complete_learning_stage_lesson(uuid) to authenticated;
