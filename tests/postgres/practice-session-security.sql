\set ON_ERROR_STOP on

insert into auth.users(id) values
('00000000-0000-0000-0000-000000000001'),
('00000000-0000-0000-0000-000000000002'),
('00000000-0000-0000-0000-000000000003'),
('00000000-0000-0000-0000-000000000004'),
('00000000-0000-0000-0000-000000000005'),
('00000000-0000-0000-0000-000000000006');
insert into public.institutions(id) values('40000000-0000-0000-0000-000000000001');
insert into public.profiles(id,role,is_active,institution_id) values
('00000000-0000-0000-0000-000000000001','student',true,null),
('00000000-0000-0000-0000-000000000002','student',true,null),
('00000000-0000-0000-0000-000000000003','super_admin',true,null),
('00000000-0000-0000-0000-000000000004','teacher',true,'40000000-0000-0000-0000-000000000001'),
('00000000-0000-0000-0000-000000000005','teacher',true,'40000000-0000-0000-0000-000000000001'),
('00000000-0000-0000-0000-000000000006','institution_admin',true,'40000000-0000-0000-0000-000000000001');
insert into public.subjects(id,name) values('10000000-0000-0000-0000-000000000001','Mathematics');
insert into public.lessons(id,subject_id,title,is_published,term,curriculum_verified,curriculum_reference,official_order_index) values
('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','Fractions',true,'الفصل الأول',true,'Verified PostgreSQL fixture curriculum reference',1);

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
insert into public.practice_questions(
  id,subject_id,lesson_id,institution_id,skill_code,skill_label,difficulty,question_type,
  prompt,options,source_label,status,created_by
) values
('30000000-0000-0000-0000-000000000006','10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001',
 '40000000-0000-0000-0000-000000000001','institution_math','رياضيات المؤسسة',2,'multiple_choice',
 'احسب محيط الشكل السداسي المنتظم في السؤال المدرسي المحلي.',
 '[{"label":"الخيار أ","value":"A"},{"label":"الخيار ب","value":"B"}]'::jsonb,
 'مصدر مدرسي محلي','published','00000000-0000-0000-0000-000000000004'),
('30000000-0000-0000-0000-000000000007','10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001',
 '40000000-0000-0000-0000-000000000001','institution_math','رياضيات المؤسسة',2,'multiple_choice',
 'حدد قياس الزاوية الداخلية في المضلع المنتظم ذي الأضلاع السبعة.',
 '[{"label":"الخيار أ","value":"A"},{"label":"الخيار ب","value":"B"}]'::jsonb,
 'مصدر مدرسي محلي','published','00000000-0000-0000-0000-000000000005');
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

do $session_test$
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
  v_save jsonb;
  v_expired jsonb;
  v_cancelled jsonb;
  v_variant uuid;
  v_original uuid;
  v_family uuid;
  v_expired_session uuid;
  v_cancelled_session uuid;
  v_expired_question uuid;
  v_cancelled_question uuid;
  v_b_question uuid;
  v_dashboard jsonb;
  v_queued integer;
  v_claimed integer;
  v_job_id uuid;
  v_job_token uuid;
  v_old_job_token uuid;
  v_lease_before timestamptz;
  v_lease_after timestamptz;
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
  -- A first write with a fabricated non-zero version must fail and leave no row.
  begin
    perform public.save_practice_session_answer(v_session_a,v_question_ids[1],'"X"'::jsonb,99);
    raise exception 'FAIL_nonzero_initial_answer_version_accepted';
  exception when others then
    if sqlerrm='FAIL_nonzero_initial_answer_version_accepted' then raise; end if;
    if sqlerrm not like '%answer_version_conflict%' then raise; end if;
  end;
  if exists(select 1 from public.practice_session_answers
      where session_id=v_session_a and question_id=v_question_ids[1]) then
    raise exception 'FAIL_invalid_initial_version_created_answer';
  end if;
  v_save:=public.save_practice_session_answer(v_session_a,v_question_ids[1],'"A"'::jsonb,0);
  if (v_save->>'answer_version')::integer<>1 then raise exception 'FAIL_session_answer_not_saved'; end if;
  begin
    perform public.save_practice_session_answer(v_session_a,v_question_ids[1],'"B"'::jsonb,0);
    raise exception 'FAIL_stale_answer_version_accepted';
  exception when others then
    if sqlerrm='FAIL_stale_answer_version_accepted' then raise; end if;
    if sqlerrm not like '%answer_version_conflict%' then raise; end if;
  end;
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
  v_b_question:=(v_b->'questions'->0->>'id')::uuid;
  if v_b_question=any(v_question_ids) then raise exception 'FAIL_active_session_question_was_reserved_twice'; end if;
  begin
    perform public.save_practice_session_answer(v_session_a,v_question_ids[1],'"A"'::jsonb,1);
    raise exception 'FAIL_cross_student_answer_save_accepted';
  exception when others then
    if sqlerrm='FAIL_cross_student_answer_save_accepted' then raise; end if;
    if sqlerrm not like '%practice_session_not_owned%' then raise; end if;
  end;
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
  -- Completed attempts remain reviewable; the session-expiry guard only blocks in-progress learner writes.
  update public.practice_attempt_answers set feedback=coalesce(feedback,'')||' مراجعة اختبارية'
  where attempt_id=v_attempt and question_id=v_question_ids[1];

  -- Only the super-admin can create a sibling variant, and it stays in the same family.
  perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
  v_original:=v_question_ids[1];
  select family_id into v_family from public.practice_questions where id=v_original;
  v_variant:=public.admin_create_question_variant(v_original,jsonb_build_object(
    'subject_id','10000000-0000-0000-0000-000000000001',
    'lesson_id','20000000-0000-0000-0000-000000000001',
    'skill_code','fraction_add','difficulty',2,
    'prompt','استخرج العامل المشترك من الحدود الجبرية الآتية ثم اكتب الناتج في أبسط صورة.',
    'options','[{"label":"الخيار أ","value":"A"},{"label":"الخيار ب","value":"B"}]'::jsonb,
    'correct_answer','"A"'::jsonb,'source_label','مصدر تجريبي مستقل'
  ));
  if (select family_id from public.practice_questions where id=v_variant) is distinct from v_family then
    raise exception 'FAIL_variant_not_linked_to_original_family';
  end if;
  begin
    perform public.admin_create_question_variant(v_original,jsonb_build_object(
      'subject_id','10000000-0000-0000-0000-000000000001',
      'lesson_id','20000000-0000-0000-0000-000000000001',
      'skill_code','fraction_add','difficulty',3,
      'prompt','صياغة مختلفة لكنها تغير درجة الصعوبة والهدف التعليمي لهذا السؤال.',
      'options','[{"label":"الخيار أ","value":"A"},{"label":"الخيار ب","value":"B"}]'::jsonb,
      'correct_answer','"A"'::jsonb,'source_label','مصدر تجريبي مستقل'
    ));
    raise exception 'FAIL_variant_metadata_drift_accepted';
  exception when others then
    if sqlerrm='FAIL_variant_metadata_drift_accepted' then raise; end if;
    if sqlerrm not like '%question_variant_learning_objective_mismatch%' then raise; end if;
  end;

  -- Learning-stage wrapper assigns server-selected questions and returns only that set.
  perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
  v_learning:=public.start_learning_stage_session('20000000-0000-0000-0000-000000000001',2);
  if v_learning->>'attempt_id' is null or jsonb_array_length(v_learning->'questions')<>2 then
    raise exception 'FAIL_learning_stage_session_not_created';
  end if;
  v_attempt:=(v_learning->>'attempt_id')::uuid;
  select array_agg((q->>'id')::uuid) into v_question_ids
  from jsonb_array_elements(v_learning->'questions') q;
  if jsonb_array_length((public.get_learning_stage_session(v_attempt))->'questions')<>2 then
    raise exception 'FAIL_learning_stage_session_not_resumable';
  end if;
  v_again:=public.start_learning_stage_session('20000000-0000-0000-0000-000000000001',2);
  if (v_again->>'attempt_id')::uuid is distinct from v_attempt
    or (v_again->>'session_id')::uuid is distinct from (v_learning->>'session_id')::uuid then
    raise exception 'FAIL_learning_stage_session_resume_created_duplicate_attempt';
  end if;

  -- The learning-stage compatibility RPC must obey the linked session expiry too.
  update public.practice_sessions set created_at=now()-interval '2 hours',expires_at=now()-interval '1 minute'
  where id=(v_learning->>'session_id')::uuid;
  begin
    update public.practice_attempt_answers
    set response='"A"'::jsonb
    where attempt_id=v_attempt and question_id=v_question_ids[1];
    raise exception 'FAIL_expired_learning_stage_answer_save_accepted';
  exception when others then
    if sqlerrm='FAIL_expired_learning_stage_answer_save_accepted' then raise; end if;
    if sqlerrm not like '%practice_session_expired%' then raise; end if;
  end;
  begin
    perform public.get_learning_stage_session(v_attempt);
    raise exception 'FAIL_expired_learning_stage_questions_retrieved';
  exception when others then
    if sqlerrm='FAIL_expired_learning_stage_questions_retrieved' then raise; end if;
    if sqlerrm not like '%practice_session_expired_or_closed%' then raise; end if;
  end;

  -- Expired and cancelled sessions cannot accept answers.
  update public.practice_sessions set status='completed'
  where id=(v_learning->>'session_id')::uuid;
  v_expired:=public.start_practice_session(
    '10000000-0000-0000-0000-000000000001',
    '20000000-0000-0000-0000-000000000001','practice',null,1
  );
  v_expired_session:=(v_expired->>'session_id')::uuid;
  v_expired_question:=(v_expired->'questions'->0->>'id')::uuid;
  update public.practice_sessions set created_at=now()-interval '2 hours',expires_at=now()-interval '1 minute' where id=v_expired_session;
  begin
    perform public.submit_practice_session(v_expired_session,jsonb_build_array(
      jsonb_build_object('question_id',v_expired_question,'response','"A"'::jsonb)
    ));
    raise exception 'FAIL_expired_session_submission_accepted';
  exception when others then
    if sqlerrm='FAIL_expired_session_submission_accepted' then raise; end if;
    if sqlerrm not like '%practice_session_expired%' then raise; end if;
  end;

  v_cancelled:=public.start_practice_session(
    '10000000-0000-0000-0000-000000000001',
    '20000000-0000-0000-0000-000000000001','practice',null,1
  );
  v_cancelled_session:=(v_cancelled->>'session_id')::uuid;
  v_cancelled_question:=(v_cancelled->'questions'->0->>'id')::uuid;
  update public.practice_sessions set status='cancelled' where id=v_cancelled_session;
  begin
    perform public.submit_practice_session(v_cancelled_session,jsonb_build_array(
      jsonb_build_object('question_id',v_cancelled_question,'response','"A"'::jsonb)
    ));
    raise exception 'FAIL_cancelled_session_submission_accepted';
  exception when others then
    if sqlerrm='FAIL_cancelled_session_submission_accepted' then raise; end if;
    if sqlerrm not like '%practice_session_not_active%' then raise; end if;
  end;

  -- New lesson policies enter the queue without creating duplicate active jobs.
  perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
  perform public.admin_update_practice_lesson_inventory_policy(
    '20000000-0000-0000-0000-000000000001',6,100,5
  );
  v_queued:=public.enqueue_due_practice_inventory_jobs(20);
  if v_queued<>1 then raise exception 'FAIL_due_inventory_job_not_enqueued'; end if;
  if public.enqueue_due_practice_inventory_jobs(20)<>0 then raise exception 'FAIL_duplicate_inventory_job_enqueued'; end if;
  select count(*),(array_agg(id))[1],(array_agg(lease_token))[1]
  into v_claimed,v_job_id,v_job_token from public.claim_practice_inventory_jobs(20);
  if v_claimed<>1 or v_job_id is null or v_job_token is null then raise exception 'FAIL_inventory_job_not_claimed'; end if;
  select lease_expires_at into v_lease_before from public.practice_inventory_jobs where id=v_job_id;
  v_lease_after:=public.renew_practice_inventory_job_lease(v_job_id,v_job_token,15);
  if v_lease_after<=v_lease_before then raise exception 'FAIL_inventory_lease_not_renewed'; end if;
  insert into public.practice_questions(
    id,subject_id,lesson_id,skill_code,skill_label,difficulty,question_type,prompt,options,source_label,status,created_by
  )
  select ('50000000-0000-0000-0000-'||lpad(n::text,12,'0'))::uuid,
    '10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001',
    'inventory_test','اختبار المخزون',2,'multiple_choice',
    'ما النتيجة العددية في المسألة ذات الرمز الفريد متغير'||n||' معامل'||n||' مقدار'||n||' عند تطبيق القاعدة على المعطيات '||(n*17)||' ورمز'||n||'؟',
    '[{"label":"الخيار أ","value":"A"},{"label":"الخيار ب","value":"B"}]'::jsonb,
    'اختبار مخزون PostgreSQL','published','00000000-0000-0000-0000-000000000003'
  from generate_series(1,40) n;
  insert into public.practice_answer_keys(question_id,correct_answer,explanation)
  select id,'"A"'::jsonb,'اختبار قبول مخزون' from public.practice_questions
  where id between '50000000-0000-0000-0000-000000000001'::uuid and '50000000-0000-0000-0000-000000000040'::uuid;
  insert into public.practice_inventory_job_questions(job_id,question_id,idempotency_key,question_status)
  select v_job_id,id,'security-test:'||id::text,'published' from public.practice_questions
  where id between '50000000-0000-0000-0000-000000000001'::uuid and '50000000-0000-0000-0000-000000000040'::uuid;
  if public.complete_practice_inventory_job(v_job_id,v_job_token,40,'simulated partial batch')<>'queued' then
    raise exception 'FAIL_inventory_partial_batch_not_requeued';
  end if;
  if (select accepted_count from public.practice_inventory_jobs where id=v_job_id)<>40 then
    raise exception 'FAIL_inventory_accepted_count_not_verified';
  end if;
  update public.practice_inventory_jobs set next_run_at=now()-interval '1 minute' where id=v_job_id;
  select count(*) into v_claimed from public.claim_practice_inventory_jobs(20);
  if v_claimed<>1 then raise exception 'FAIL_inventory_job_not_resumed'; end if;
  select lease_token into v_old_job_token from public.practice_inventory_jobs where id=v_job_id;
  update public.practice_inventory_jobs set lease_expires_at=now()-interval '1 minute' where id=v_job_id;
  select count(*) into v_claimed from public.claim_practice_inventory_jobs(20);
  if v_claimed<>1 then raise exception 'FAIL_expired_inventory_lease_not_reclaimed'; end if;
  select lease_token into v_job_token from public.practice_inventory_jobs where id=v_job_id;
  if v_job_token is null or v_job_token=v_old_job_token then
    raise exception 'FAIL_inventory_lease_token_not_rotated';
  end if;
  begin
    perform public.complete_practice_inventory_job(v_job_id,v_old_job_token,100,null);
    raise exception 'FAIL_stale_inventory_worker_completed_job';
  exception when others then
    if sqlerrm='FAIL_stale_inventory_worker_completed_job' then raise; end if;
    if sqlerrm not like '%inventory_job_lease_lost%' then raise; end if;
  end;
  insert into public.practice_questions(
    id,subject_id,lesson_id,skill_code,skill_label,difficulty,question_type,prompt,options,source_label,status,created_by
  )
  select ('50000000-0000-0000-0000-'||lpad(n::text,12,'0'))::uuid,
    '10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001',
    'inventory_test','اختبار المخزون',2,'multiple_choice',
    'ما النتيجة العددية في المسألة ذات الرمز الفريد متغير'||n||' معامل'||n||' مقدار'||n||' عند تطبيق القاعدة على المعطيات '||(n*17)||' ورمز'||n||'؟',
    '[{"label":"الخيار أ","value":"A"},{"label":"الخيار ب","value":"B"}]'::jsonb,
    'اختبار مخزون PostgreSQL','published','00000000-0000-0000-0000-000000000003'
  from generate_series(41,100) n;
  insert into public.practice_answer_keys(question_id,correct_answer,explanation)
  select id,'"A"'::jsonb,'اختبار قبول مخزون' from public.practice_questions
  where id between '50000000-0000-0000-0000-000000000041'::uuid and '50000000-0000-0000-0000-000000000100'::uuid;
  insert into public.practice_inventory_job_questions(job_id,question_id,idempotency_key,question_status)
  select v_job_id,id,'security-test:'||id::text,'published' from public.practice_questions
  where id between '50000000-0000-0000-0000-000000000041'::uuid and '50000000-0000-0000-0000-000000000100'::uuid;
  if public.complete_practice_inventory_job(v_job_id,v_job_token,100,null)<>'completed' then
    raise exception 'FAIL_inventory_job_not_completed';
  end if;
  -- A caller cannot claim 100 accepted questions when no new published rows exist.
  insert into public.practice_inventory_jobs(lesson_id,subject_id,requested_count,starting_published_count,status)
  values('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001',100,
    (select count(*) from public.practice_questions where lesson_id='20000000-0000-0000-0000-000000000001' and status='published'),'queued')
  returning id into v_job_id;
  select count(*) into v_claimed from public.claim_practice_inventory_jobs(20);
  if v_claimed<>1 then raise exception 'FAIL_unverified_inventory_job_not_claimed'; end if;
  select lease_token into v_job_token from public.practice_inventory_jobs where id=v_job_id;
  if public.complete_practice_inventory_job(v_job_id,v_job_token,100,null)<>'queued' then
    raise exception 'FAIL_unverified_inventory_acceptance_marked_complete';
  end if;
  if (select accepted_count from public.practice_inventory_jobs where id=v_job_id)<>0 then
    raise exception 'FAIL_unverified_inventory_count_was_trusted';
  end if;
  v_dashboard:=public.get_practice_inventory_dashboard();
  if jsonb_array_length(v_dashboard)<>1 then raise exception 'FAIL_inventory_dashboard_missing_lesson'; end if;
  if (v_dashboard->0->>'low_watermark')::integer<>6 then raise exception 'FAIL_inventory_policy_not_saved'; end if;
end $session_test$;

-- New inventory rows do not create a direct student enumeration path.
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
do $student_after_refill$
declare n integer;
begin
  select count(*) into n from public.practice_questions;
  if n<>0 then raise exception 'FAIL_student_can_enumerate_refilled_question_bank'; end if;
end $student_after_refill$;
reset role;

-- Privilege boundary checks run as the database owner, not by reading secrets.
do $$
begin
  if has_table_privilege('anon','public.practice_questions','SELECT') then
    raise exception 'FAIL_anon_has_question_bank_select';
  end if;
  if exists(select 1 from pg_policies where schemaname='public' and tablename='practice_questions' and policyname='practice_questions_read_published') then
    raise exception 'FAIL_legacy_public_question_policy_still_exists';
  end if;
  if exists(select 1 from pg_policies where schemaname='public' and tablename='practice_questions' and 'anon'::name=any(roles)) then
    raise exception 'FAIL_anon_policy_still_grants_question_access';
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
  if has_function_privilege('authenticated','public.claim_practice_inventory_jobs(integer)','EXECUTE') then
    raise exception 'FAIL_student_can_claim_inventory_jobs';
  end if;
end $$;

-- Super-admin retains direct review access.
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
do $$
declare n integer;
begin
  select count(*) into n from public.practice_questions;
  if n<>108 then raise exception 'FAIL_super_admin_cannot_review_question_bank'; end if;
end $$;
reset role;

-- Teacher reads preserve the former published global/institution scope plus their own institution drafts.
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000004',false);
do $teacher1$
declare n integer;
begin
  select count(*) into n from public.practice_questions;
  if n<>107 then raise exception 'FAIL_teacher_published_scope_not_preserved'; end if;
end $teacher1$;
reset role;

set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000005',false);
do $teacher2$
declare n integer;
begin
  select count(*) into n from public.practice_questions;
  if n<>107 then raise exception 'FAIL_second_teacher_published_scope_not_preserved'; end if;
end $teacher2$;
reset role;

set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000006',false);
do $institution_admin$
declare n integer;
begin
  select count(*) into n from public.practice_questions;
  if n<>2 then raise exception 'FAIL_institution_admin_scope_not_preserved'; end if;
end $institution_admin$;
reset role;

select 'practice session PostgreSQL security tests passed' as result;

