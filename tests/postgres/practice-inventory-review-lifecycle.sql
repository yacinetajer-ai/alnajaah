\set ON_ERROR_STOP on
begin;

insert into public.institutions(id) values ('10000000-0000-4000-8000-000000000001');
insert into auth.users(id) values
 ('20000000-0000-4000-8000-000000000001'),
 ('20000000-0000-4000-8000-000000000002'),
 ('20000000-0000-4000-8000-000000000003');
insert into public.profiles(id,role,is_active,institution_id) values
 ('20000000-0000-4000-8000-000000000001','teacher',true,'10000000-0000-4000-8000-000000000001'),
 ('20000000-0000-4000-8000-000000000002','student',true,'10000000-0000-4000-8000-000000000001'),
 ('20000000-0000-4000-8000-000000000003','super_admin',true,'10000000-0000-4000-8000-000000000001');

insert into public.subjects(id,name,is_active)
values ('30000000-0000-4000-8000-000000000001','رياضيات',true);
insert into public.lessons(id,subject_id,institution_id,title,is_published,lesson_order,
  curriculum_verified,curriculum_reference,official_order_index)
values ('40000000-0000-4000-8000-000000000001',
 '30000000-0000-4000-8000-000000000001',
 '10000000-0000-4000-8000-000000000001',
 'العمليات على الأعداد النسبية',true,1,true,'منهاج الرياضيات الرسمي — مرجع اختبار',1);
insert into public.class_groups(id,institution_id,name,subject_id,teacher_id,is_active)
values ('50000000-0000-4000-8000-000000000001',
 '10000000-0000-4000-8000-000000000001','4AM-A',
 '30000000-0000-4000-8000-000000000001',
 '20000000-0000-4000-8000-000000000001',true);

insert into public.practice_lesson_inventory(lesson_id,subject_id)
values ('40000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001')
on conflict(lesson_id) do update set generation_enabled=true;

insert into public.practice_inventory_jobs(
 id,lesson_id,subject_id,status,requested_count,attempt_count,lease_expires_at,lease_token
) values (
 '60000000-0000-4000-8000-000000000001',
 '40000000-0000-4000-8000-000000000001',
 '30000000-0000-4000-8000-000000000001',
 'running',1,1,clock_timestamp()+interval '10 minutes',
 '70000000-0000-4000-8000-000000000001'
);

select set_config('request.jwt.claim.role','service_role',true);
select public.record_practice_inventory_job_question(
 '60000000-0000-4000-8000-000000000001',
 '70000000-0000-4000-8000-000000000001',
 'job-6-5-question-0001',
 '{"prompt":"احسب مجموع العددين النسبيين 1 و1.","question_type":"multiple_choice","options":[{"label":"2","value":"2"},{"label":"3","value":"3"}],"skill_code":"rational-addition","skill_label":"جمع الأعداد النسبية","difficulty":1,"learning_objective":"إجراء جمع عددين نسبيين","explanation":"نجمع العددين فنحصل على 2."}'::jsonb,
 '{"correct_answer":"2","explanation":"نجمع العددين فنحصل على 2."}'::jsonb,
 'mock-provider','mock-model'
);

-- Duplicate persistence with the same idempotency key returns the original
-- question. Once the lease token changes, the stale worker cannot write or
-- complete the job even if it still holds the old token.
do $fence$
declare v_question uuid; v_repeat jsonb;
begin
  select question_id into v_question from public.practice_inventory_job_questions
  where job_id='60000000-0000-4000-8000-000000000001';
  v_repeat:=public.record_practice_inventory_job_question(
    '60000000-0000-4000-8000-000000000001',
    '70000000-0000-4000-8000-000000000001',
    'job-6-5-question-0001',
    '{}'::jsonb,'{}'::jsonb,'mock-provider','mock-model'
  );
  if coalesce((v_repeat->>'inserted')::boolean,true) or v_repeat->>'question_id'<>v_question::text then
    raise exception 'FAIL_inventory_idempotency_did_not_return_original_question';
  end if;
  update public.practice_inventory_jobs
  set lease_token='70000000-0000-4000-8000-000000000099',
      lease_expires_at=clock_timestamp()+interval '10 minutes'
  where id='60000000-0000-4000-8000-000000000001';
  begin
    perform public.record_practice_inventory_job_question(
      '60000000-0000-4000-8000-000000000001',
      '70000000-0000-4000-8000-000000000001',
      'job-6-5-stale-worker-0001','{}'::jsonb,'{}'::jsonb,'mock-provider','mock-model'
    );
    raise exception 'FAIL_stale_worker_wrote_after_lease_rotation';
  exception when sqlstate '40001' then null;
  end;
  begin
    perform public.complete_practice_inventory_job(
      '60000000-0000-4000-8000-000000000001',
      '70000000-0000-4000-8000-000000000001',0,null
    );
    raise exception 'FAIL_stale_worker_completed_after_lease_rotation';
  exception when sqlstate '40001' then null;
  end;
end $fence$;

do $review$
declare v_status text;
begin
  v_status:=public.complete_practice_inventory_job(
    '60000000-0000-4000-8000-000000000001',
    '70000000-0000-4000-8000-000000000099',0,null
  );
  if v_status<>'awaiting_review' then raise exception 'drafts_must_wait_for_review_not_requeue: %',v_status; end if;
  if (select accepted_count from public.practice_inventory_jobs where id='60000000-0000-4000-8000-000000000001')<>0 then
    raise exception 'drafts_must_not_count_as_approved_stock';
  end if;
end $review$;

select set_config('request.jwt.claim.role','authenticated',true);
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
do $$
declare v_question uuid; v_count integer; v_status text;
begin
  select question_id into v_question from public.practice_inventory_job_questions
  where job_id='60000000-0000-4000-8000-000000000001';
  if public.can_review_practice_lesson('40000000-0000-4000-8000-000000000001') is not true then
    raise exception 'assigned_teacher_should_review_lesson';
  end if;
  v_count:=public.admin_review_practice_questions(array[v_question],true);
  if v_count<>1 then raise exception 'teacher_approval_failed'; end if;
  select status into v_status from public.practice_inventory_jobs
  where id='60000000-0000-4000-8000-000000000001';
  if v_status<>'completed' then raise exception 'approved_target_must_complete_job: %',v_status; end if;
  if (select accepted_count from public.practice_inventory_jobs where id='60000000-0000-4000-8000-000000000001')<>1 then
    raise exception 'approved_count_not_updated_atomically';
  end if;
end $$;

-- A second generated draft is rejected; it must not count as stock and the same
-- inventory job must return to queued for replacement generation.
select set_config('request.jwt.claim.role','service_role',true);
insert into public.practice_inventory_jobs(
 id,lesson_id,subject_id,status,requested_count,attempt_count,lease_expires_at,lease_token
) values (
 '60000000-0000-4000-8000-000000000002',
 '40000000-0000-4000-8000-000000000001',
 '30000000-0000-4000-8000-000000000001',
 'running',1,1,clock_timestamp()+interval '10 minutes',
 '70000000-0000-4000-8000-000000000002'
);
select public.record_practice_inventory_job_question(
 '60000000-0000-4000-8000-000000000002',
 '70000000-0000-4000-8000-000000000002',
 'job-6-5-question-0002',
 '{"prompt":"ما ناتج طرح العدد 5 من العدد 9؟","question_type":"multiple_choice","options":[{"label":"4","value":"4"},{"label":"5","value":"5"}],"skill_code":"integer-subtraction","skill_label":"طرح الأعداد الصحيحة","difficulty":1,"learning_objective":"إجراء عملية طرح","explanation":"9 ناقص 5 يساوي 4."}'::jsonb,
 '{"correct_answer":"4","explanation":"9 ناقص 5 يساوي 4."}'::jsonb,
 'mock-provider','mock-model'
);
select public.complete_practice_inventory_job(
 '60000000-0000-4000-8000-000000000002',
 '70000000-0000-4000-8000-000000000002',0,null
);

select set_config('request.jwt.claim.role','authenticated',true);
do $$
declare v_question uuid; v_status text;
begin
  select question_id into v_question from public.practice_inventory_job_questions
  where job_id='60000000-0000-4000-8000-000000000002';
  perform public.admin_review_practice_questions(array[v_question],false);
  select status into v_status from public.practice_inventory_jobs
  where id='60000000-0000-4000-8000-000000000002';
  if v_status<>'queued' then raise exception 'rejected_question_must_requeue_for_replacement: %',v_status; end if;
  if (select accepted_count from public.practice_inventory_jobs where id='60000000-0000-4000-8000-000000000002')<>0 then
    raise exception 'rejected_question_counted_as_approved';
  end if;
end $$;


-- Failed work is captured in the dead-letter table. Only super-admin can retry it.
select set_config('request.jwt.claim.role','service_role',true);
update public.practice_inventory_jobs
set status='failed',last_error='test_dead_letter_reason',attempt_count=5
where id='60000000-0000-4000-8000-000000000002';
do $$
begin
  if not exists(select 1 from public.practice_inventory_dead_letters
    where job_id='60000000-0000-4000-8000-000000000002'
      and failure_reason='test_dead_letter_reason') then
    raise exception 'failed_job_not_captured_in_dead_letter_queue';
  end if;
end $$;

select set_config('request.jwt.claim.role','authenticated',true);
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
do $$
begin
  begin
    perform public.admin_retry_practice_inventory_job('60000000-0000-4000-8000-000000000002');
    raise exception 'teacher_must_not_retry_dead_letter_job';
  exception when insufficient_privilege then
    null;
  end;
end $$;

select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000003',true);
select public.admin_retry_practice_inventory_job('60000000-0000-4000-8000-000000000002');
do $$
begin
  if (select status from public.practice_inventory_jobs where id='60000000-0000-4000-8000-000000000002')<>'queued' then
    raise exception 'super_admin_retry_did_not_requeue_job';
  end if;
  if (select attempt_count from public.practice_inventory_jobs where id='60000000-0000-4000-8000-000000000002')<>0 then
    raise exception 'retry_did_not_reset_attempt_counter';
  end if;
  if (select resolved_at from public.practice_inventory_dead_letters where job_id='60000000-0000-4000-8000-000000000002') is null then
    raise exception 'dead_letter_not_marked_resolved';
  end if;
end $$;


-- Real admin metrics include current queue and model states without exposing provider secrets.
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000003',true);
do $$
declare v_metrics jsonb;
begin
  select public.get_practice_factory_admin_metrics() into v_metrics;
  if (v_metrics#>>'{jobs,queued}') is null or (v_metrics#>>'{questions,approved}')::integer<1 then
    raise exception 'factory_admin_metrics_missing_live_counts';
  end if;
  if v_metrics ? 'last_worker_run' is false then
    raise exception 'factory_metrics_missing_worker_state';
  end if;
end $$;

select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true);
do $$
begin
  begin
    perform public.get_practice_factory_admin_metrics();
    raise exception 'student_must_not_read_factory_metrics';
  exception when insufficient_privilege then
    null;
  end;
end $$;

rollback;
