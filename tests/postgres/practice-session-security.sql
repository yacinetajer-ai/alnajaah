\set ON_ERROR_STOP on

insert into auth.users(id) values
('00000000-0000-0000-0000-000000000001'),
('00000000-0000-0000-0000-000000000002'),
('00000000-0000-0000-0000-000000000003');
insert into public.profiles(id,role,is_active) values
('00000000-0000-0000-0000-000000000001','student',true),
('00000000-0000-0000-0000-000000000002','student',true),
('00000000-0000-0000-0000-000000000003','super_admin',true);
insert into public.subjects(id,name) values('10000000-0000-0000-0000-000000000001','Mathematics');
insert into public.lessons(id,subject_id,title,is_published,term) values
('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','Fractions',true,'الفصل الأول');

insert into public.practice_questions(id,subject_id,lesson_id,skill_code,skill_label,difficulty,question_type,prompt,options,source_label,status)
select ('30000000-0000-0000-0000-00000000000'||n)::uuid,
  '10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001',
  'fraction_add','جمع الكسور',2,'multiple_choice',
  case n
    when 1 then 'ما قيمة ثلاثة أرباع العدد عشرين في المسألة الأولى؟'
    when 2 then 'أي عبارة تمثل كسراً مكافئاً للنصف؟'
    when 3 then 'رتب الأعداد الكسرية تصاعدياً في التمرين الثالث.'
    when 4 then 'حدد المقام المشترك الأصغر للكسرين في الوضعية الرابعة.'
    else 'اختر العملية المناسبة لحساب الباقي بعد توزيع كمية من التفاح.'
  end,
  '[{"label":"الخيار أ","value":"A"},{"label":"الخيار ب","value":"B"}]'::jsonb,
  'مصدر تجريبي موثق','published'
from generate_series(1,5) n;
insert into public.practice_answer_keys(question_id,correct_answer,explanation)
select id,'"A"'::jsonb,'التفسير التجريبي' from public.practice_questions;

-- Direct REST-like SELECT is denied for students, while answer keys remain unreadable.
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
do $$
declare n integer;
begin
  select count(*) into n from public.practice_questions;
  if n<>0 then raise exception 'FAIL_student_can_read_question_bank'; end if;
end $$;
reset role;

do $$
declare
  v_a jsonb;
  v_b jsonb;
  v_session_a uuid;
  v_session_b uuid;
  v_attempt uuid;
  v_question_ids uuid[];
  v_unassigned uuid;
  v_answers jsonb;
  v_result jsonb;
  v_again jsonb;
  v_learning jsonb;
begin
  perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
  v_a:=public.start_practice_session(
    '10000000-0000-0000-0000-000000000001',
    '20000000-0000-0000-0000-000000000001','practice',null,2
  );
  v_session_a:=(v_a->>'session_id')::uuid;
  if jsonb_array_length(v_a->'questions')<>2 then raise exception 'FAIL_expected_two_assigned_questions'; end if;
  if v_a::text like '%correct_answer%' then raise exception 'FAIL_answer_key_leaked_in_session_payload'; end if;
  select array_agg((q->>'id')::uuid) into v_question_ids
  from jsonb_array_elements(v_a->'questions') q;
  select q.id into v_unassigned from public.practice_questions q
  where not (q.id=any(v_question_ids)) limit 1;
  if v_unassigned is null then raise exception 'FAIL_no_unassigned_question_fixture'; end if;

  -- A question outside the session must be rejected and create no attempt.
  begin
    perform public.submit_practice_session(v_session_a,jsonb_build_array(
      jsonb_build_object('question_id',v_question_ids[1],'response','"A"'::jsonb),
      jsonb_build_object('question_id',v_unassigned,'response','"A"'::jsonb)
    ));
    raise exception 'FAIL_unassigned_question_accepted';
  exception when others then
    if sqlerrm='FAIL_unassigned_question_accepted' then raise; end if;
    if sqlerrm not like '%answer_question_not_assigned_to_session%' then raise; end if;
  end;

  -- A second student cannot submit against the first student's session.
  perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
  v_b:=public.start_practice_session(
    '10000000-0000-0000-0000-000000000001',
    '20000000-0000-0000-0000-000000000001','practice',null,1
  );
  v_session_b:=(v_b->>'session_id')::uuid;
  begin
    perform public.submit_practice_session(v_session_a,jsonb_build_array(
      jsonb_build_object('question_id',v_question_ids[1],'response','"A"'::jsonb),
      jsonb_build_object('question_id',v_question_ids[2],'response','"A"'::jsonb)
    ));
    raise exception 'FAIL_cross_student_session_submission_accepted';
  exception when others then
    if sqlerrm='FAIL_cross_student_session_submission_accepted' then raise; end if;
    if sqlerrm not like '%practice_session_not_owned%' then raise; end if;
  end;

  -- Student B can only get their own active session; Student A can now submit.
  perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
  v_answers:=jsonb_build_array(
    jsonb_build_object('question_id',v_question_ids[1],'response','"A"'::jsonb),
    jsonb_build_object('question_id',v_question_ids[2],'response','"A"'::jsonb)
  );
  v_result:=public.submit_practice_session(v_session_a,v_answers);
  v_attempt:=(v_result->>'attempt_id')::uuid;
  if v_attempt is null or v_result->>'score'<>'100.00' then raise exception 'FAIL_valid_session_answer_not_graded'; end if;
  v_again:=public.submit_practice_session(v_session_a,v_answers);
  if (v_again->>'attempt_id')::uuid is distinct from v_attempt then raise exception 'FAIL_submission_not_idempotent'; end if;

  -- Learning-stage wrapper assigns server-selected questions and returns only that set.
  v_learning:=public.start_learning_stage_session('20000000-0000-0000-0000-000000000001',2);
  if v_learning->>'attempt_id' is null or jsonb_array_length(v_learning->'questions')<>2 then
    raise exception 'FAIL_learning_stage_session_not_created';
  end if;
  v_attempt:=(v_learning->>'attempt_id')::uuid;
  if jsonb_array_length((public.get_learning_stage_session(v_attempt))->'questions')<>2 then
    raise exception 'FAIL_learning_stage_session_not_resumable';
  end if;
end $$;

-- Privilege boundary checks run as the database owner, not by reading secrets.
do $$
begin
  if has_table_privilege('anon','public.practice_questions','SELECT') then
    raise exception 'FAIL_anon_has_question_bank_select';
  end if;
  if has_table_privilege('authenticated','public.practice_answer_keys','SELECT') then
    raise exception 'FAIL_authenticated_has_answer_key_select';
  end if;
  if has_function_privilege('authenticated','public.submit_practice_attempt(jsonb,text)','EXECUTE') then
    raise exception 'FAIL_legacy_submit_rpc_still_executable';
  end if;
  if has_function_privilege('authenticated','public.start_learning_stage_attempt(uuid[],uuid)','EXECUTE') then
    raise exception 'FAIL_legacy_learning_start_rpc_still_executable';
  end if;
end $$;

-- Super-admin retains direct review access.
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
do $$
declare n integer;
begin
  select count(*) into n from public.practice_questions;
  if n<>5 then raise exception 'FAIL_super_admin_cannot_review_question_bank'; end if;
end $$;
reset role;

select 'practice session PostgreSQL security tests passed' as result;
