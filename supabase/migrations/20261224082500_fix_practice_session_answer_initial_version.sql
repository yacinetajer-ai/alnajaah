-- Reject a non-zero optimistic-lock version when an answer row has not been saved yet.
-- The first write must use expected version 0; subsequent writes must match the stored version.
create or replace function public.save_practice_session_answer(
  p_session_id uuid,
  p_question_id uuid,
  p_response jsonb,
  p_expected_version bigint
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $fn$
declare
  v_uid uuid:=(select auth.uid());
  v_session public.practice_sessions%rowtype;
  v_version bigint;
  v_saved_at timestamptz;
begin
  if not exists(select 1 from public.profiles p where p.id=v_uid and p.is_active=true and p.role='student') then
    raise exception 'active_student_required' using errcode='42501';
  end if;
  if p_response is not null and octet_length(p_response::text)>12000 then raise exception 'answer_too_large'; end if;
  select * into v_session from public.practice_sessions s
  where s.id=p_session_id and s.student_id=v_uid for update;
  if not found then raise exception 'practice_session_not_owned' using errcode='42501'; end if;
  if v_session.status<>'active' then raise exception 'practice_session_not_active'; end if;
  if v_session.expires_at<=now() then
    update public.practice_sessions set status='expired' where id=p_session_id;
    raise exception 'practice_session_expired';
  end if;
  if not exists(select 1 from public.practice_session_questions sq
    where sq.session_id=p_session_id and sq.question_id=p_question_id) then
    raise exception 'question_not_in_practice_session' using errcode='42501';
  end if;

  -- A missing row is version 0. Do not accept a stale or fabricated version
  -- on the initial insert; concurrent first writes are still serialized by
  -- the unique key and the ON CONFLICT version predicate below.
  if coalesce(p_expected_version,0)<>0 and not exists(
    select 1 from public.practice_session_answers sa
    where sa.session_id=p_session_id and sa.question_id=p_question_id
  ) then
    raise exception 'answer_version_conflict' using errcode='40001';
  end if;

  insert into public.practice_session_answers(session_id,question_id,response,answer_state,answer_version,saved_at)
  values(p_session_id,p_question_id,p_response,
    case when p_response is null or jsonb_typeof(p_response)='null' then 'unanswered' else 'answered' end,
    1,clock_timestamp())
  on conflict(session_id,question_id) do update
  set response=excluded.response,
      answer_state=excluded.answer_state,
      answer_version=public.practice_session_answers.answer_version+1,
      saved_at=excluded.saved_at
  where public.practice_session_answers.answer_version=p_expected_version
  returning answer_version,saved_at into v_version,v_saved_at;

  if not found then
    if not exists(select 1 from public.practice_session_answers sa
      where sa.session_id=p_session_id and sa.question_id=p_question_id) then
      raise exception 'question_not_in_practice_session' using errcode='42501';
    end if;
    raise exception 'answer_version_conflict' using errcode='40001';
  end if;
  return jsonb_build_object('session_id',p_session_id,'question_id',p_question_id,
    'answer_version',v_version,'saved_at',v_saved_at);
end;
$fn$;

revoke all on function public.save_practice_session_answer(uuid,uuid,jsonb,bigint) from public,anon;
grant execute on function public.save_practice_session_answer(uuid,uuid,jsonb,bigint) to authenticated;
