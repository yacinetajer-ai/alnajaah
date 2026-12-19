do $$
declare
  v_definition text;
  v_marker text:='v_student_id:=v_attempt.student_id;';
  v_guard text:='if v_attempt.status is distinct from ''needs_review'' then
    raise exception ''attempt_not_ready_for_review'';
  end if;
  v_student_id:=v_attempt.student_id;';
begin
  select pg_get_functiondef('public.review_practice_answer(uuid,numeric,text)'::regprocedure)
    into v_definition;
  if position(v_marker in v_definition)=0 then
    raise exception 'Expected review function marker was not found; migration aborted safely.';
  end if;
  v_definition:=replace(v_definition,v_marker,v_guard);
  execute v_definition;
end;
$$;
