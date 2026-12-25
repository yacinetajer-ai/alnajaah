create or replace function public.get_admin_usage_metrics()
returns jsonb
language plpgsql
security definer
set search_path to 'pg_catalog','public'
as $function$
declare
  v_users bigint;
  v_lesson_visits bigint;
  v_ai_users bigint;
  v_ai_requests bigint;
begin
  if not exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'super_admin' and p.is_active = true) then
    raise exception 'غير مصرح';
  end if;
  select count(*) into v_users from public.profiles;
  select count(*) into v_lesson_visits from public.platform_usage_events where event_type = 'lesson_view';
  select count(distinct user_id), count(*) into v_ai_users, v_ai_requests
  from public.platform_usage_events where event_type in ('ai_use','ai_question');
  return jsonb_build_object('total_users',v_users,'lesson_visits',v_lesson_visits,'ai_users',v_ai_users,'ai_requests',v_ai_requests);
end;
$function$;
revoke all on function public.get_admin_usage_metrics() from public, anon;
grant execute on function public.get_admin_usage_metrics() to authenticated;
