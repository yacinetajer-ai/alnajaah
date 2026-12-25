\set ON_ERROR_STOP on

do $$
declare
  v_id uuid;
  v_remaining bigint;
begin
  if has_function_privilege('anon','public.ai_reserve_free_question_generation_quota(uuid,integer)','EXECUTE')
     or has_function_privilege('authenticated','public.ai_reserve_free_question_generation_quota(uuid,integer)','EXECUTE')
     or not has_function_privilege('service_role','public.ai_reserve_free_question_generation_quota(uuid,integer)','EXECUTE') then
    raise exception 'free_quota_reservation_grants_invalid';
  end if;

  insert into public.ai_provider_configs(name,provider_type,model_id,base_url,account_id,is_enabled,priority,last_status,question_json_capable)
  values('Unverified fixture','openai_compatible','mock-model','https://mock.invalid/v1',null,true,1,'healthy',true)
  returning id into v_id;

  if public.ai_reserve_free_question_generation_quota(v_id) then
    raise exception 'unverified_provider_was_allowed';
  end if;

  update public.ai_provider_configs
  set qualification_status='qualified_free',
      free_tier_verified=true,
      free_quota_limit=2,
      free_quota_remaining=2,
      free_verified_at=clock_timestamp()-interval '1 minute',
      qualification_expires_at=clock_timestamp()+interval '1 day',
      qualification_evidence='https://provider.example/pricing — verified free tier fixture',
      qualified_tasks=array['question_generation']::text[]
  where id=v_id;

  if public.ai_reserve_free_question_generation_quota(v_id,3) then
    raise exception 'multi_unit_reservation_exceeded_remaining_quota';
  end if;
  select free_quota_remaining into v_remaining from public.ai_provider_configs where id=v_id;
  if v_remaining<>2 then raise exception 'failed_multi_unit_reservation_consumed_quota'; end if;

  if not public.ai_reserve_free_question_generation_quota(v_id) then
    raise exception 'qualified_free_provider_reservation_failed';
  end if;
  select free_quota_remaining into v_remaining from public.ai_provider_configs where id=v_id;
  if v_remaining<>1 then raise exception 'free_quota_was_not_decremented_atomically'; end if;

  if not public.ai_reserve_free_question_generation_quota(v_id) then
    raise exception 'second_free_quota_reservation_failed';
  end if;
  if public.ai_reserve_free_question_generation_quota(v_id) then
    raise exception 'free_quota_overrun_allowed';
  end if;

  update public.ai_provider_configs
  set free_quota_remaining=1,
      qualification_expires_at=clock_timestamp()-interval '1 second'
  where id=v_id;
  if public.ai_reserve_free_question_generation_quota(v_id) then
    raise exception 'expired_free_qualification_was_allowed';
  end if;

  update public.ai_provider_configs set is_enabled=false where id=v_id;
  if (select qualification_status from public.ai_provider_configs where id=v_id)<>'disabled'
     or (select free_tier_verified from public.ai_provider_configs where id=v_id) then
    raise exception 'disabled_provider_qualification_not_cleared';
  end if;

  update public.ai_provider_configs set is_enabled=true where id=v_id;
  update public.ai_provider_configs
  set qualification_status='qualified_free',
      free_tier_verified=true,
      free_quota_limit=3,
      free_quota_remaining=3,
      free_verified_at=clock_timestamp(),
      qualification_expires_at=clock_timestamp()+interval '1 day',
      qualification_evidence='fixture proof',
      qualified_tasks=array['question_generation']::text[]
  where id=v_id;

  update public.ai_provider_configs set model_id='changed-model' where id=v_id;
  if (select qualification_status from public.ai_provider_configs where id=v_id)<>'unverified'
     or (select free_tier_verified from public.ai_provider_configs where id=v_id) then
    raise exception 'model_change_did_not_invalidate_free_qualification';
  end if;
end;
$$;

select 'PASS: free-tier qualification, atomic quota reservation, expiry, disable and model-change invalidation' as result;
