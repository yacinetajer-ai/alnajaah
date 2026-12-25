-- Super-admin question-review editor and atomic batch approval.
-- Students still never receive answer keys; review payloads are only returned by guarded RPCs.
begin;

create or replace function public.admin_get_practice_question_for_review(p_question_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare v_result jsonb;
begin
  if not exists(
    select 1 from public.profiles p
    where p.id=(select auth.uid()) and p.is_active=true and p.role='super_admin'
  ) then raise exception 'super_admin_required' using errcode='42501'; end if;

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
  where q.id=p_question_id and q.status in ('draft','review');

  if v_result is null then raise exception 'question_not_reviewable'; end if;
  return v_result;
end;
$$;

create or replace function public.admin_update_practice_question(
  p_question_id uuid,
  p_payload jsonb
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_uid uuid:=(select auth.uid());
  v_question public.practice_questions%rowtype;
  v_subject_id uuid;
  v_lesson_id uuid;
  v_type text;
  v_options jsonb;
  v_answer jsonb;
  v_prompt text;
  v_source text;
begin
  if not exists(
    select 1 from public.profiles p
    where p.id=v_uid and p.is_active=true and p.role='super_admin'
  ) then raise exception 'super_admin_required' using errcode='42501'; end if;

  select * into v_question from public.practice_questions
  where id=p_question_id and status in ('draft','review') for update;
  if not found then raise exception 'question_not_reviewable'; end if;

  v_subject_id:=coalesce(nullif(p_payload->>'subject_id','')::uuid,v_question.subject_id);
  v_lesson_id:=nullif(p_payload->>'lesson_id','')::uuid;
  v_type:=p_payload->>'question_type';
  v_options:=coalesce(p_payload->'options','[]'::jsonb);
  v_answer:=p_payload->'correct_answer';
  v_prompt:=btrim(coalesce(p_payload->>'prompt',''));
  v_source:=btrim(coalesce(p_payload->>'source_label',''));

  if not exists(select 1 from public.subjects s where s.id=v_subject_id and s.is_active=true) then
    raise exception 'active_subject_required';
  end if;
  if v_lesson_id is not null and not exists(
    select 1 from public.lessons l
    where l.id=v_lesson_id and l.subject_id=v_subject_id and l.is_published=true
  ) then raise exception 'published_lesson_subject_mismatch'; end if;
  if length(v_prompt)<5 or length(v_prompt)>6000 then raise exception 'invalid_question_prompt'; end if;
  if length(btrim(coalesce(p_payload->>'skill_code','')))<2
    or length(btrim(coalesce(p_payload->>'skill_label','')))<2 then
    raise exception 'question_skill_required';
  end if;
  if v_type not in ('multiple_choice','true_false','short_answer','essay') then
    raise exception 'invalid_question_type';
  end if;
  if coalesce((p_payload->>'difficulty')::integer,0) not between 1 and 3 then
    raise exception 'invalid_question_difficulty';
  end if;
  if length(v_source)<3 or length(v_source)>300 then raise exception 'question_source_required'; end if;
  if v_type='multiple_choice' then
    if jsonb_typeof(v_options) is distinct from 'array'
      or jsonb_array_length(v_options)<2 or jsonb_array_length(v_options)>6 then
      raise exception 'multiple_choice_requires_2_to_6_options';
    end if;
    if not exists(select 1 from jsonb_array_elements(v_options) o where o->'value'=v_answer) then
      raise exception 'answer_must_match_one_option';
    end if;
  elsif v_type='true_false' then
    v_options:='[]'::jsonb;
    if v_answer is null or v_answer not in ('true'::jsonb,'false'::jsonb) then
      raise exception 'true_false_answer_must_be_boolean';
    end if;
  else
    v_options:='[]'::jsonb;
    if jsonb_typeof(v_answer) is distinct from 'string' or length(btrim(v_answer #>> '{}'))<2 then
      raise exception 'written_answer_required';
    end if;
  end if;

  update public.practice_questions
  set subject_id=v_subject_id,lesson_id=v_lesson_id,
      prompt=v_prompt,options=v_options,
      skill_code=btrim(p_payload->>'skill_code'),
      skill_label=btrim(p_payload->>'skill_label'),
      difficulty=(p_payload->>'difficulty')::smallint,
      question_type=v_type,source_label=v_source,updated_at=now()
  where id=p_question_id;

  update public.practice_answer_keys
  set correct_answer=v_answer,
      explanation=btrim(coalesce(p_payload->>'explanation','')),
      grading_rubric=coalesce(p_payload->'grading_rubric',grading_rubric),
      updated_at=now()
  where question_id=p_question_id;
  if not found then raise exception 'question_answer_key_missing'; end if;

  insert into public.audit_logs(actor_id,action,entity_type,entity_id,details)
  values(v_uid,'practice_question_edited','practice_question',p_question_id::text,
    jsonb_build_object('status_before',v_question.status,'question_type',v_type,'subject_id',v_subject_id,'lesson_id',v_lesson_id));
  return true;
end;
$$;

create or replace function public.admin_review_practice_questions(
  p_question_ids uuid[],
  p_approve boolean
)
returns integer
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_uid uuid:=(select auth.uid());
  v_count integer;
  v_updated integer;
begin
  if not exists(
    select 1 from public.profiles p
    where p.id=v_uid and p.is_active=true and p.role='super_admin'
  ) then raise exception 'super_admin_required' using errcode='42501'; end if;
  if coalesce(cardinality(p_question_ids),0)<1 or cardinality(p_question_ids)>50 then
    raise exception 'review_batch_must_be_1_to_50';
  end if;
  if (select count(distinct x) from unnest(p_question_ids) x)<>cardinality(p_question_ids) then
    raise exception 'duplicate_question_in_review_batch';
  end if;
  select count(*) into v_count from public.practice_questions q
  where q.id=any(p_question_ids) and q.status in ('draft','review');
  if v_count<>cardinality(p_question_ids) then raise exception 'one_or_more_questions_not_reviewable'; end if;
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
          or not exists(select 1 from jsonb_array_elements(q.options) o where o->'value'=k.correct_answer)
        ))
        or (q.question_type='true_false' and jsonb_typeof(k.correct_answer)<>'boolean')
        or (q.question_type in ('short_answer','essay') and
          (jsonb_typeof(k.correct_answer)<>'string' or length(btrim(k.correct_answer #>> '{}'))<2))
      )
  ) then raise exception 'all_questions_require_valid_source_and_answer_key'; end if;

  update public.practice_questions
  set status=case when p_approve then 'published' else 'rejected' end,
      reviewed_by=v_uid,reviewed_at=now(),updated_at=now()
  where id=any(p_question_ids) and status in ('draft','review');
  get diagnostics v_updated=row_count;

  insert into public.audit_logs(actor_id,action,entity_type,entity_id,details)
  values(v_uid,case when p_approve then 'practice_questions_bulk_published' else 'practice_questions_bulk_rejected' end,
    'practice_question_batch',null,jsonb_build_object('question_ids',p_question_ids,'count',v_updated));
  return v_updated;
end;
$$;

revoke all on function public.admin_get_practice_question_for_review(uuid) from public,anon;
revoke all on function public.admin_update_practice_question(uuid,jsonb) from public,anon;
revoke all on function public.admin_review_practice_questions(uuid[],boolean) from public,anon;
grant execute on function public.admin_get_practice_question_for_review(uuid) to authenticated;
grant execute on function public.admin_update_practice_question(uuid,jsonb) to authenticated;
grant execute on function public.admin_review_practice_questions(uuid[],boolean) to authenticated;

commit;
