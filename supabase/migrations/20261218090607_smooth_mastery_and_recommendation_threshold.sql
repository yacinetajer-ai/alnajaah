CREATE OR REPLACE FUNCTION public.submit_practice_attempt(p_answers jsonb, p_mode text DEFAULT 'practice'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := auth.uid();
  v_role text;
  v_attempt_id uuid;
  v_item jsonb;
  v_question public.practice_questions%rowtype;
  v_key public.practice_answer_keys%rowtype;
  v_response jsonb;
  v_correct boolean;
  v_total integer := 0;
  v_auto integer := 0;
  v_correct_count integer := 0;
  v_pending integer := 0;
  v_details jsonb := '[]'::jsonb;
  v_score numeric(5,2);
  v_skill record;
  v_old_count integer;
  v_old_correct integer;
  v_new_count integer;
  v_new_correct integer;
begin
  if v_uid is null then raise exception 'authentication_required' using errcode='42501'; end if;
  select role into v_role from public.profiles where id=v_uid and is_active=true;
  if v_role is distinct from 'student' then raise exception 'active_student_required' using errcode='42501'; end if;
  if p_mode is null or p_mode not in ('practice','diagnostic','bem_simulation') then raise exception 'invalid_attempt_mode'; end if;
  if jsonb_typeof(p_answers) is distinct from 'array'
     or jsonb_array_length(p_answers)<1 or jsonb_array_length(p_answers)>50 then
    raise exception 'answers_must_contain_1_to_50_items';
  end if;
  if (select count(distinct (x->>'question_id')) from jsonb_array_elements(p_answers) x)
      <> jsonb_array_length(p_answers) then raise exception 'duplicate_question'; end if;
  if exists (
    select 1 from jsonb_array_elements(p_answers) x
    where not exists (
      select 1 from public.practice_questions q
      join public.practice_answer_keys k on k.question_id=q.id
      where q.id=(x->>'question_id')::uuid and q.status='published'
        and (q.institution_id is null or q.institution_id=(select institution_id from public.profiles where id=v_uid))
    )
  ) then raise exception 'question_not_available'; end if;

  insert into public.practice_attempts(student_id,mode,status,total_questions,started_at,submitted_at)
  values(v_uid,p_mode,'in_progress',jsonb_array_length(p_answers),now(),now())
  returning id into v_attempt_id;

  for v_item in select value from jsonb_array_elements(p_answers)
  loop
    select * into v_question from public.practice_questions
    where id=(v_item->>'question_id')::uuid and status='published';
    select * into v_key from public.practice_answer_keys where question_id=v_question.id;
    v_response := v_item->'response';
    v_correct := null;
    if v_question.question_type in ('multiple_choice','true_false') then
      v_correct := coalesce(v_response = v_key.correct_answer,false);
      v_auto := v_auto + 1;
      if v_correct then v_correct_count := v_correct_count + 1; end if;
    else
      v_pending := v_pending + 1;
    end if;
    insert into public.practice_attempt_answers(attempt_id,question_id,response,is_correct,points,feedback)
    values(
      v_attempt_id,v_question.id,v_response,v_correct,
      case when v_correct is null then null when v_correct then 1 else 0 end,
      case when v_correct is null then 'إجابتك محفوظة وتحتاج إلى مراجعة الأستاذ.'
           when v_correct then 'إجابة صحيحة. '||coalesce(v_key.explanation,'')
           else 'ليست الإجابة الصحيحة. '||coalesce(v_key.explanation,'') end
    );
    v_details := v_details || jsonb_build_array(jsonb_build_object(
      'question_id',v_question.id,'is_correct',v_correct,'pending_review',(v_correct is null),
      'explanation',v_key.explanation,'correct_answer',case when v_correct is null then null else v_key.correct_answer end
    ));
    v_total := v_total + 1;
  end loop;

  v_score := case when v_auto>0 then round((v_correct_count::numeric/v_auto)*100,2) else null end;
  update public.practice_attempts
  set status=case when v_pending>0 then 'needs_review' else 'submitted' end,
      objective_questions=v_auto,correct_count=v_correct_count,pending_review_count=v_pending,
      score=v_score,submitted_at=now()
  where id=v_attempt_id;

  for v_skill in
    select q.subject_id,q.skill_code,max(q.skill_label) as skill_label,
           count(*)::integer as evidence_count,count(*) filter(where a.is_correct)::integer as correct_count
    from public.practice_attempt_answers a
    join public.practice_questions q on q.id=a.question_id
    where a.attempt_id=v_attempt_id and a.is_correct is not null and q.skill_code is not null
    group by q.subject_id,q.skill_code
  loop
    insert into public.student_skill_mastery(student_id,subject_id,skill_code,skill_label,mastery_score,evidence_count,correct_count,confidence,last_practiced_at,updated_at)
    values(v_uid,v_skill.subject_id,v_skill.skill_code,v_skill.skill_label,
      (v_skill.correct_count + 2)::numeric/(v_skill.evidence_count + 4),v_skill.evidence_count,v_skill.correct_count,
      least(0.95,1-exp(-v_skill.evidence_count::numeric/5)),now(),now())
    on conflict(student_id,subject_id,skill_code) do update set
      mastery_score=(student_skill_mastery.correct_count + excluded.correct_count + 2)::numeric
                    /(student_skill_mastery.evidence_count + excluded.evidence_count + 4),
      evidence_count=student_skill_mastery.evidence_count+excluded.evidence_count,
      correct_count=student_skill_mastery.correct_count+excluded.correct_count,
      skill_label=excluded.skill_label,
      confidence=least(0.95,1-exp(-(student_skill_mastery.evidence_count+excluded.evidence_count)::numeric/5)),
      last_practiced_at=now(),updated_at=now();

    if v_skill.evidence_count >= 3 and ((v_skill.correct_count + 2)::numeric/(v_skill.evidence_count + 4)) < 0.6 then
      insert into public.student_study_plan_items(student_id,subject_id,skill_code,title,description,source_attempt_id,priority,due_at)
      select v_uid,v_skill.subject_id,v_skill.skill_code,'مراجعة مهارة: '||v_skill.skill_label,
        'أعد مراجعة الدرس المرتبط ثم أجب عن تمارين إضافية. هذه التوصية مبنية على إجاباتك الصحيحة والخاطئة.',
        v_attempt_id,1,now()
      where not exists(select 1 from public.student_study_plan_items p where p.student_id=v_uid
        and p.subject_id=v_skill.subject_id and p.skill_code=v_skill.skill_code and p.status in ('pending','in_progress'));
    end if;
  end loop;

  return jsonb_build_object('attempt_id',v_attempt_id,'total_questions',v_total,
    'objective_questions',v_auto,'correct_count',v_correct_count,'pending_review_count',v_pending,
    'score',v_score,'status',case when v_pending>0 then 'needs_review' else 'submitted' end,'answers',v_details);
end;
$function$
;
CREATE OR REPLACE FUNCTION public.review_practice_answer(p_answer_id uuid, p_points numeric, p_feedback text DEFAULT ''::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_reviewer uuid:=auth.uid();
  v_reviewer_profile public.profiles%rowtype;
  v_student_profile public.profiles%rowtype;
  v_attempt public.practice_attempts%rowtype;
  v_question public.practice_questions%rowtype;
  v_student_id uuid;
  v_pending integer;
  v_graded integer;
  v_correct integer;
  v_total_points numeric;
  v_total_possible numeric;
  v_score numeric(5,2);
  v_status text;
  v_evidence integer;
  v_skill_correct integer;
  v_skill_score numeric(5,4);
begin
  if v_reviewer is null then raise exception 'authentication_required' using errcode='42501'; end if;
  select * into v_reviewer_profile from public.profiles where id=v_reviewer and is_active=true;
  if not found or v_reviewer_profile.role not in ('teacher','institution_admin','super_admin') then
    raise exception 'active_reviewer_required' using errcode='42501';
  end if;

  select t.* into v_attempt
  from public.practice_attempts t
  join public.practice_attempt_answers a on a.attempt_id=t.id
  where a.id=p_answer_id
  for update of t;
  if not found then raise exception 'answer_not_found'; end if;
  v_student_id:=v_attempt.student_id;
  select * into v_student_profile from public.profiles where id=v_student_id and is_active=true;
  if not found then raise exception 'student_profile_not_active'; end if;
  select q.* into v_question
  from public.practice_questions q
  join public.practice_attempt_answers a on a.question_id=q.id
  where a.id=p_answer_id;
  if not found then raise exception 'question_not_found'; end if;

  if v_reviewer_profile.role='teacher' and not exists(
    select 1 from public.class_groups cg
    join public.class_group_members cgm on cgm.group_id=cg.id
    where cg.teacher_id=v_reviewer and cg.is_active=true
      and cg.institution_id=v_reviewer_profile.institution_id
      and cgm.user_id=v_student_id and cgm.member_role='student'
  ) then raise exception 'teacher_not_assigned_to_student' using errcode='42501'; end if;
  if v_reviewer_profile.role='institution_admin'
    and v_student_profile.institution_id is distinct from v_reviewer_profile.institution_id then
    raise exception 'student_outside_institution' using errcode='42501';
  end if;
  if v_question.question_type not in ('short_answer','essay') then
    raise exception 'only_written_answers_require_manual_review';
  end if;
  if p_points is null or p_points<0 or p_points>v_question.max_points then
    raise exception 'points_out_of_range';
  end if;
  if length(coalesce(p_feedback,''))>2000 then raise exception 'feedback_too_long'; end if;

  update public.practice_attempt_answers
  set points=p_points,is_correct=(p_points>=v_question.max_points),
      feedback=coalesce(nullif(btrim(p_feedback),''),'تمت مراجعة الإجابة.'),
      reviewed_by=v_reviewer,reviewed_at=now()
  where id=p_answer_id and is_correct is null;
  if not found then raise exception 'answer_already_reviewed'; end if;

  select count(*) filter(where a.is_correct is null)::integer,
         count(*) filter(where a.is_correct is not null)::integer,
         count(*) filter(where a.is_correct=true)::integer,
         coalesce(sum(a.points),0),
         coalesce(sum(q.max_points),0)
  into v_pending,v_graded,v_correct,v_total_points,v_total_possible
  from public.practice_attempt_answers a
  join public.practice_questions q on q.id=a.question_id
  where a.attempt_id=v_attempt.id;

  v_status:=case when v_pending>0 then 'needs_review' else 'submitted' end;
  v_score:=case when v_pending=0 and v_total_possible>0
    then round((v_total_points/v_total_possible)*100,2) else null end;
  update public.practice_attempts
  set pending_review_count=v_pending,correct_count=v_correct,
      status=v_status,score=v_score,submitted_at=case when v_pending=0 then now() else submitted_at end
  where id=v_attempt.id;

  select count(*)::integer,
         count(*) filter(where a.is_correct=true)::integer,
         (coalesce(sum(a.points),0)+2)/(coalesce(sum(q.max_points),0)+4)
  into v_evidence,v_skill_correct,v_skill_score
  from public.practice_attempt_answers a
  join public.practice_attempts t on t.id=a.attempt_id
  join public.practice_questions q on q.id=a.question_id
  where t.student_id=v_student_id and q.subject_id=v_question.subject_id
    and q.skill_code=v_question.skill_code and a.is_correct is not null;

  if v_evidence>0 and v_question.skill_code is not null then
    insert into public.student_skill_mastery(student_id,subject_id,skill_code,skill_label,mastery_score,evidence_count,correct_count,confidence,last_practiced_at,updated_at)
    values(v_student_id,v_question.subject_id,v_question.skill_code,v_question.skill_label,
      v_skill_score,v_evidence,v_skill_correct,least(0.95,1-exp(-v_evidence::numeric/5)),now(),now())
    on conflict(student_id,subject_id,skill_code) do update set
      mastery_score=excluded.mastery_score,evidence_count=excluded.evidence_count,
      correct_count=excluded.correct_count,confidence=excluded.confidence,
      skill_label=excluded.skill_label,last_practiced_at=now(),updated_at=now();

    if v_evidence>=3 and v_skill_score<0.6 then
      insert into public.student_study_plan_items(student_id,subject_id,skill_code,title,description,source_attempt_id,priority,due_at)
      select v_student_id,v_question.subject_id,v_question.skill_code,
        'مراجعة مهارة: '||v_question.skill_label,
        'تُظهر الإجابات المصححة تراكم صعوبات في هذه المهارة. راجع الدرس ثم أعد التدريب.',
        v_attempt.id,1,now()
      where not exists(select 1 from public.student_study_plan_items p
        where p.student_id=v_student_id and p.subject_id=v_question.subject_id
          and p.skill_code=v_question.skill_code and p.status in ('pending','in_progress'));
    end if;
  end if;

  return jsonb_build_object('attempt_id',v_attempt.id,'student_id',v_student_id,
    'pending_review_count',v_pending,'graded_count',v_graded,'correct_count',v_correct,
    'score',v_score,'status',v_status);
end;
$function$
;
