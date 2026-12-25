\set ON_ERROR_STOP on

-- Real multi-connection tests. This file runs against the isolated PostgreSQL
-- service in GitHub Actions; no production credentials or data are used.
create extension if not exists dblink;

insert into auth.users(id) values
('00000000-0000-0000-0000-000000000007'),
('00000000-0000-0000-0000-000000000008'),
('00000000-0000-0000-0000-000000000009')
on conflict(id) do nothing;
insert into public.profiles(id,role,is_active,institution_id) values
('00000000-0000-0000-0000-000000000007','student',true,null),
('00000000-0000-0000-0000-000000000008','student',true,null),
('00000000-0000-0000-0000-000000000009','student',true,null)
on conflict(id) do nothing;

-- A second published lesson lets the same student hold two independent stages.
-- Helper functions use tagged dollar quotes ($fn$); bare $ is not a valid PostgreSQL delimiter.
insert into public.lessons(id,subject_id,title,is_published,term) values
('20000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000001','Fractions — Stage 2',true,'الفصل الأول')
on conflict(id) do nothing;
insert into public.lessons(id,subject_id,title,is_published,term) values
('20000000-0000-0000-0000-000000000003','10000000-0000-0000-0000-000000000001','Empty lesson rollback fixture',true,'الفصل الأول')
on conflict(id) do nothing;
insert into public.practice_questions(
  id,subject_id,lesson_id,skill_code,skill_label,difficulty,question_type,
  prompt,options,source_label,status
) values
('30000000-0000-0000-0000-000000000008','10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000002',
 'fraction_compare','مقارنة الكسور',2,'multiple_choice',
 'قارن بين الكسرين المعطيين وحدد الكسر الأكبر في التمرين الثامن.',
 '[{"label":"الخيار أ","value":"A"},{"label":"الخيار ب","value":"B"}]'::jsonb,'مصدر اختبار التزامن','published'),
('30000000-0000-0000-0000-000000000009','10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000002',
 'fraction_order','ترتيب الكسور',2,'multiple_choice',
 'رتب الكسور الآتية تصاعدياً اعتماداً على توحيد المقامات في التمرين التاسع.',
 '[{"label":"الخيار أ","value":"A"},{"label":"الخيار ب","value":"B"}]'::jsonb,'مصدر اختبار التزامن','published')
on conflict(id) do nothing;
insert into public.practice_answer_keys(question_id,correct_answer,explanation)
values
('30000000-0000-0000-0000-000000000008','"A"'::jsonb,'إجابة اختبار التزامن'),
('30000000-0000-0000-0000-000000000009','"B"'::jsonb,'إجابة اختبار التزامن')
on conflict(question_id) do nothing;

-- Dedicated fixture for simultaneous normal-practice submission.
insert into public.lessons(id,subject_id,title,is_published,term) values
('20000000-0000-0000-0000-000000000004','10000000-0000-0000-0000-000000000001','Concurrent submission fixture',true,'الفصل الأول')
on conflict(id) do nothing;
insert into public.practice_questions(
 id,subject_id,lesson_id,skill_code,skill_label,difficulty,question_type,prompt,options,source_label,status
) values
('30000000-0000-0000-0000-000000000010','10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000004','submit-a','اختبار التسليم المتزامن أ',1,'multiple_choice','اختر الإجابة الصحيحة في اختبار التسليم المتزامن الأول.','[{"label":"أ","value":"A"},{"label":"ب","value":"B"}]'::jsonb,'مصدر اختبار التزامن','published'),
('30000000-0000-0000-0000-000000000011','10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000004','submit-b','اختبار التسليم المتزامن ب',1,'multiple_choice','اختر الإجابة الصحيحة في اختبار التسليم المتزامن الثاني.','[{"label":"أ","value":"A"},{"label":"ب","value":"B"}]'::jsonb,'مصدر اختبار التزامن','published')
on conflict(id) do nothing;
insert into public.practice_answer_keys(question_id,correct_answer,explanation) values
('30000000-0000-0000-0000-000000000010','"A"'::jsonb,'إجابة اختبار التسليم الأول'),
('30000000-0000-0000-0000-000000000011','"A"'::jsonb,'إجابة اختبار التسليم الثاني')
on conflict(question_id) do nothing;
insert into public.practice_lesson_inventory(lesson_id,subject_id) values
('20000000-0000-0000-0000-000000000004','10000000-0000-0000-0000-000000000001') on conflict(lesson_id) do nothing;
insert into public.practice_inventory_jobs(id,lesson_id,subject_id,status,requested_count,attempt_count)
values ('60000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000004','10000000-0000-0000-0000-000000000001','queued',100,0);

-- Commit the normal-practice session before the dblink connections try to
-- submit it; dblink connections cannot see an uncommitted outer transaction.
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000009',false);
create temporary table concurrent_submit_fixture(payload jsonb) on commit preserve rows;
insert into concurrent_submit_fixture(payload) values (public.start_practice_session(
  '10000000-0000-0000-0000-000000000001',
  '20000000-0000-0000-0000-000000000004','practice',null,2
));

create or replace function public.test_concurrent_start(p_uid uuid,p_lesson_id uuid,p_count integer)
returns jsonb
language plpgsql
as $$
declare
  v_payload jsonb;
  v_questions jsonb;
begin
  perform set_config('request.jwt.claim.sub',p_uid::text,false);
  v_payload:=public.start_learning_stage_session(p_lesson_id,p_count);
  select coalesce(jsonb_agg(question_id order by position),'[]'::jsonb)
  into v_questions
  from public.practice_session_questions
  where session_id=(v_payload->>'session_id')::uuid;
  return v_payload||jsonb_build_object('assigned_question_ids',v_questions);
end;
$$;

create or replace function public.test_concurrent_save(
  p_uid uuid,p_session_id uuid,p_question_id uuid,p_response jsonb
)
returns text
language plpgsql
as $fn$
begin
  perform set_config('request.jwt.claim.sub',p_uid::text,false);
  perform public.save_practice_session_answer(p_session_id,p_question_id,p_response,0);
  return 'saved';
exception
  when sqlstate '40001' then return 'conflict';
end;
$fn$;


create or replace function public.test_concurrent_submit(p_uid uuid,p_session_id uuid,p_answers jsonb)
returns jsonb language plpgsql as $fn$
begin
  perform set_config('request.jwt.claim.sub',p_uid::text,false);
  return public.submit_practice_session(p_session_id,p_answers);
end;
$fn$;


create or replace function public.test_claim_inventory_job()
returns jsonb language sql as $claim$
  select coalesce(jsonb_agg(jsonb_build_object('id',id,'lease_token',lease_token)),'[]'::jsonb)
  from public.claim_practice_inventory_jobs(1);
$claim$;

create or replace function public.test_failed_start(p_uid uuid,p_lesson_id uuid)
returns text
language plpgsql
as $fn$
begin
  perform set_config('request.jwt.claim.sub',p_uid::text,false);
  perform public.start_learning_stage_session(p_lesson_id,1);
  return 'unexpected_success';
exception when others then
  return sqlerrm;
end;
$fn$;

do $test$
declare
  v_conn text := 'dbname='||current_database()||' host=127.0.0.1 port=5432 user=postgres password=postgres';
  v_a jsonb;
  v_b jsonb;
  v_c jsonb;
  v_d jsonb;
  v_save_a text;
  v_save_b text;
  v_session uuid;
  v_attempt uuid;
  v_question uuid;
  v_count integer;
  v_overlap integer;
  v_submit_payload jsonb;
  v_submit_answers jsonb;
  v_submit_a jsonb;
  v_submit_b jsonb;
  v_submit_session uuid;
  v_submit_attempt uuid;
  v_claim_a jsonb;
  v_claim_b jsonb;
  v_claim_token uuid;
begin
  perform dblink_connect('same_student_a',v_conn);
  perform dblink_connect('same_student_b',v_conn);

  -- Two simultaneous submits for one normal-practice session must resolve to
  -- the same completed attempt, never create duplicate attempts or answers.
  select payload into v_submit_payload from concurrent_submit_fixture;
  v_submit_session:=(v_submit_payload->>'session_id')::uuid;
  select jsonb_agg(jsonb_build_object('question_id',q->>'id','response','"A"'::jsonb) order by ord)
  into v_submit_answers
  from jsonb_array_elements(v_submit_payload->'questions') with ordinality as t(q,ord);
  if jsonb_array_length(v_submit_answers)<>2 then raise exception 'FAIL_concurrent_submit_fixture_question_count'; end if;
  if dblink_send_query('same_student_a',format(
    'select public.test_concurrent_submit(%L::uuid,%L::uuid,%L::jsonb)',
    '00000000-0000-0000-0000-000000000009',v_submit_session,v_submit_answers::text))<>1 then
    raise exception 'FAIL_concurrent_submit_request_a_not_sent';
  end if;
  if dblink_send_query('same_student_b',format(
    'select public.test_concurrent_submit(%L::uuid,%L::uuid,%L::jsonb)',
    '00000000-0000-0000-0000-000000000009',v_submit_session,v_submit_answers::text))<>1 then
    raise exception 'FAIL_concurrent_submit_request_b_not_sent';
  end if;
  select result into v_submit_a from dblink_get_result('same_student_a') as t(result jsonb);
  perform * from dblink_get_result('same_student_a') as t(result jsonb);
  select result into v_submit_b from dblink_get_result('same_student_b') as t(result jsonb);
  perform * from dblink_get_result('same_student_b') as t(result jsonb);
  v_submit_attempt:=(v_submit_a->>'attempt_id')::uuid;
  if v_submit_attempt is null or (v_submit_b->>'attempt_id')::uuid is distinct from v_submit_attempt then
    raise exception 'FAIL_concurrent_submit_not_idempotent';
  end if;
  if (select count(*) from public.practice_attempts a
      where a.id=v_submit_attempt and a.student_id='00000000-0000-0000-0000-000000000009'
        and a.context->>'practice_session_id'=v_submit_session::text)<>1 then
    raise exception 'FAIL_concurrent_submit_created_duplicate_attempt';
  end if;
  if (select count(*) from public.practice_attempt_answers where attempt_id=v_submit_attempt)<>2 then
    raise exception 'FAIL_concurrent_submit_answer_count_mismatch';
  end if;
  if (select status from public.practice_sessions where id=v_submit_session)<>'completed' then
    raise exception 'FAIL_concurrent_submit_session_not_completed';
  end if;

  -- Same student + same stage: overlapping RPC requests must resolve to the
  -- exact same session and learning attempt, not duplicate rows.
  if dblink_send_query('same_student_a',
    'select public.test_concurrent_start(''00000000-0000-0000-0000-000000000001'',''20000000-0000-0000-0000-000000000001'',2)')<>1 then
    raise exception 'FAIL_concurrent_start_request_a_not_sent';
  end if;
  if dblink_send_query('same_student_b',
    'select public.test_concurrent_start(''00000000-0000-0000-0000-000000000001'',''20000000-0000-0000-0000-000000000001'',2)')<>1 then
    raise exception 'FAIL_concurrent_start_request_b_not_sent';
  end if;
  select result into v_a from dblink_get_result('same_student_a') as t(result jsonb);
  perform * from dblink_get_result('same_student_a') as t(result jsonb);
  select result into v_b from dblink_get_result('same_student_b') as t(result jsonb);
  perform * from dblink_get_result('same_student_b') as t(result jsonb);

  if (v_a->>'session_id')::uuid is distinct from (v_b->>'session_id')::uuid
    or (v_a->>'attempt_id')::uuid is distinct from (v_b->>'attempt_id')::uuid
    or v_a->'assigned_question_ids' is distinct from v_b->'assigned_question_ids' then
    raise exception 'FAIL_concurrent_same_student_start_not_idempotent';
  end if;
  v_session:=(v_a->>'session_id')::uuid;
  v_attempt:=(v_a->>'attempt_id')::uuid;
  select count(*) into v_count
  from public.practice_attempts
  where student_id='00000000-0000-0000-0000-000000000001'
    and context->>'practice_session_id'=v_session::text;
  if v_count<>1 then raise exception 'FAIL_concurrent_duplicate_learning_attempt'; end if;

  -- Two simultaneous writes with the same expected version: exactly one wins.
  v_question:=(v_a->'assigned_question_ids'->>0)::uuid;
  if dblink_send_query('same_student_a',
    format($q$select public.test_concurrent_save('00000000-0000-0000-0000-000000000001','%s','%s','"A"'::jsonb)$q$,v_session,v_question))<>1 then
    raise exception 'FAIL_concurrent_save_request_a_not_sent';
  end if;
  if dblink_send_query('same_student_b',
    format($q$select public.test_concurrent_save('00000000-0000-0000-0000-000000000001','%s','%s','"B"'::jsonb)$q$,v_session,v_question))<>1 then
    raise exception 'FAIL_concurrent_save_request_b_not_sent';
  end if;
  select result into v_save_a from dblink_get_result('same_student_a') as t(result text);
  perform * from dblink_get_result('same_student_a') as t(result text);
  select result into v_save_b from dblink_get_result('same_student_b') as t(result text);
  perform * from dblink_get_result('same_student_b') as t(result text);
  if (case when v_save_a='saved' then 1 else 0 end)+(case when v_save_b='saved' then 1 else 0 end)<>1
    or (case when v_save_a='conflict' then 1 else 0 end)+(case when v_save_b='conflict' then 1 else 0 end)<>1 then
    raise exception 'FAIL_concurrent_answer_version_not_serialized: %, %',v_save_a,v_save_b;
  end if;
  if (select answer_version from public.practice_session_answers
      where session_id=v_session and question_id=v_question)<>1 then
    raise exception 'FAIL_concurrent_answer_saved_more_than_once';
  end if;

  -- The same student can start a different lesson stage while the first
  -- session remains active; its lock scope must not be global per student.
  if dblink_send_query('same_student_a',
    'select public.test_concurrent_start(''00000000-0000-0000-0000-000000000001'',''20000000-0000-0000-0000-000000000001'',2)')<>1 then
    raise exception 'FAIL_same_stage_resume_request_not_sent';
  end if;
  if dblink_send_query('same_student_b',
    'select public.test_concurrent_start(''00000000-0000-0000-0000-000000000001'',''20000000-0000-0000-0000-000000000002'',1)')<>1 then
    raise exception 'FAIL_different_stage_request_not_sent';
  end if;
  select result into v_a from dblink_get_result('same_student_a') as t(result jsonb);
  perform * from dblink_get_result('same_student_a') as t(result jsonb);
  select result into v_b from dblink_get_result('same_student_b') as t(result jsonb);
  perform * from dblink_get_result('same_student_b') as t(result jsonb);
  if (v_a->>'session_id')::uuid is distinct from v_session
    or (v_b->>'session_id')::uuid=v_session
    or v_b->>'lesson_id' is distinct from '20000000-0000-0000-0000-000000000002' then
    raise exception 'FAIL_different_learning_stages_blocked_or_misrouted';
  end if;
  if (select count(*) from public.practice_sessions
      where student_id='00000000-0000-0000-0000-000000000001' and status='active')<>2 then
    raise exception 'FAIL_student_cannot_hold_independent_active_learning_stages';
  end if;

  perform dblink_disconnect('same_student_a');
  perform dblink_disconnect('same_student_b');

  perform dblink_connect('different_student_a',v_conn);
  perform dblink_connect('different_student_b',v_conn);

  -- Independent students may start in parallel; SKIP LOCKED must prevent the
  -- same question being assigned to both active sessions.
  if dblink_send_query('different_student_a',
    'select public.test_concurrent_start(''00000000-0000-0000-0000-000000000007'',''20000000-0000-0000-0000-000000000001'',1)')<>1 then
    raise exception 'FAIL_concurrent_student_a_not_sent';
  end if;
  if dblink_send_query('different_student_b',
    'select public.test_concurrent_start(''00000000-0000-0000-0000-000000000008'',''20000000-0000-0000-0000-000000000001'',1)')<>1 then
    raise exception 'FAIL_concurrent_student_b_not_sent';
  end if;
  select result into v_c from dblink_get_result('different_student_a') as t(result jsonb);
  perform * from dblink_get_result('different_student_a') as t(result jsonb);
  select result into v_d from dblink_get_result('different_student_b') as t(result jsonb);
  perform * from dblink_get_result('different_student_b') as t(result jsonb);

  if (v_c->>'session_id')::uuid=(v_d->>'session_id')::uuid then
    raise exception 'FAIL_different_students_shared_session';
  end if;
  select count(*) into v_overlap
  from jsonb_array_elements_text(v_c->'assigned_question_ids') a(value)
  join jsonb_array_elements_text(v_d->'assigned_question_ids') b(value) using(value);
  if v_overlap<>0 then raise exception 'FAIL_question_assigned_to_two_concurrent_sessions'; end if;
  if (select count(*) from public.practice_sessions
      where id in ((v_c->>'session_id')::uuid,(v_d->>'session_id')::uuid)
        and status='active')<>2 then
    raise exception 'FAIL_concurrent_student_sessions_not_persisted';
  end if;

  -- A failure after the session row is inserted must roll back the whole
  -- operation; no orphan active session may remain for a lesson with no stock.
  if dblink_send_query('different_student_a',
    'select public.test_failed_start(''00000000-0000-0000-0000-000000000007'',''20000000-0000-0000-0000-000000000003'')')<>1 then
    raise exception 'FAIL_failed_start_request_not_sent';
  end if;
  select result into v_save_a from dblink_get_result('different_student_a') as t(result text);
  perform * from dblink_get_result('different_student_a') as t(result text);
  if v_save_a<>'no_approved_questions_available' then
    raise exception 'FAIL_empty_inventory_start_error_unexpected: %',v_save_a;
  end if;
  if exists(select 1 from public.practice_sessions
      where student_id='00000000-0000-0000-0000-000000000007'
        and lesson_id='20000000-0000-0000-0000-000000000003') then
    raise exception 'FAIL_failed_session_creation_left_partial_row';
  end if;


  -- Two concurrent worker claimers must never acquire the same queued job.
  if has_function_privilege('authenticated','public.claim_practice_inventory_jobs(integer)','EXECUTE') then
    raise exception 'FAIL_authenticated_can_claim_inventory_jobs';
  end if;
  if not has_function_privilege('service_role','public.claim_practice_inventory_jobs(integer)','EXECUTE') then
    raise exception 'FAIL_service_role_cannot_claim_inventory_jobs';
  end if;
  if dblink_send_query('different_student_a','select public.test_claim_inventory_job()')<>1 then
    raise exception 'FAIL_worker_claim_a_not_sent';
  end if;
  if dblink_send_query('different_student_b','select public.test_claim_inventory_job()')<>1 then
    raise exception 'FAIL_worker_claim_b_not_sent';
  end if;
  select result into v_claim_a from dblink_get_result('different_student_a') as t(result jsonb);
  perform * from dblink_get_result('different_student_a') as t(result jsonb);
  select result into v_claim_b from dblink_get_result('different_student_b') as t(result jsonb);
  perform * from dblink_get_result('different_student_b') as t(result jsonb);
  if jsonb_array_length(v_claim_a)+jsonb_array_length(v_claim_b)<>1 then
    raise exception 'FAIL_inventory_job_claimed_by_zero_or_two_workers: %, %',v_claim_a,v_claim_b;
  end if;
  v_claim_token:=coalesce(v_claim_a->0->>'lease_token',v_claim_b->0->>'lease_token')::uuid;
  if (coalesce(v_claim_a->0->>'id',v_claim_b->0->>'id'))::uuid is distinct from '60000000-0000-0000-0000-000000000002'::uuid then
    raise exception 'FAIL_wrong_inventory_job_claimed';
  end if;
  if not exists(select 1 from public.practice_inventory_jobs
      where id='60000000-0000-0000-0000-000000000002' and status='running'
        and attempt_count=1 and lease_token=v_claim_token
        and lease_expires_at>clock_timestamp()) then
    raise exception 'FAIL_inventory_claim_did_not_persist_single_fenced_lease';
  end if;

  perform dblink_disconnect('different_student_a');
  perform dblink_disconnect('different_student_b');
end;
$test$;

drop function public.test_concurrent_start(uuid,uuid,integer);
drop function public.test_concurrent_save(uuid,uuid,uuid,jsonb);
drop function public.test_concurrent_submit(uuid,uuid,jsonb);
drop function public.test_claim_inventory_job();
drop function public.test_failed_start(uuid,uuid);
