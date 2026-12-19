-- Allow assigned teachers and institution administrators to review written answers safely.
alter table public.practice_questions
  add column if not exists max_points numeric(6,2) not null default 1
  check (max_points > 0 and max_points <= 100);
alter table public.practice_attempt_answers
  add column if not exists reviewed_by uuid references auth.users(id) on delete set null,
  add column if not exists reviewed_at timestamptz;
create index if not exists practice_attempt_answers_reviewed_by_fk_idx
  on public.practice_attempt_answers(reviewed_by);

drop policy if exists practice_attempts_read_own on public.practice_attempts;
create policy practice_attempts_read_own on public.practice_attempts
  for select to authenticated using (
    student_id=(select auth.uid())
    or (select is_super_admin())
    or (
      (select current_profile_role())='institution_admin'
      and exists(select 1 from public.profiles p
        where p.id=student_id and p.institution_id=(select current_institution_id()))
    )
    or exists(
      select 1 from public.class_groups cg
      join public.class_group_members cgm on cgm.group_id=cg.id
      where cg.teacher_id=(select auth.uid()) and cg.is_active=true
        and cg.institution_id=(select current_institution_id())
        and cgm.user_id=student_id and cgm.member_role='student'
    )
  );

drop policy if exists practice_answers_read_own on public.practice_attempt_answers;
create policy practice_answers_read_own on public.practice_attempt_answers
  for select to authenticated using (
    exists(
      select 1 from public.practice_attempts a
      where a.id=attempt_id and (
        a.student_id=(select auth.uid())
        or (select is_super_admin())
        or (
          (select current_profile_role())='institution_admin'
          and exists(select 1 from public.profiles p
            where p.id=a.student_id and p.institution_id=(select current_institution_id()))
        )
        or exists(
          select 1 from public.class_groups cg
          join public.class_group_members cgm on cgm.group_id=cg.id
          where cg.teacher_id=(select auth.uid()) and cg.is_active=true
            and cg.institution_id=(select current_institution_id())
            and cgm.user_id=a.student_id and cgm.member_role='student'
        )
      )
    )
  );

create or replace function public.review_practice_answer(
  p_answer_id uuid,
  p_points numeric,
  p_feedback text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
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
         coalesce(sum(a.points)/nullif(sum(q.max_points),0),0)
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
$$;

revoke all on function public.review_practice_answer(uuid,numeric,text) from public,anon;
grant execute on function public.review_practice_answer(uuid,numeric,text) to authenticated;
