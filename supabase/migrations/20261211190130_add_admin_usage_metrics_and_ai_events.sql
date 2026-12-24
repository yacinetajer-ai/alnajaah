create table if not exists public.platform_usage_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  event_type text not null check (event_type in ('lesson_view','ai_use')),
  lesson_id uuid null references public.lessons(id) on delete set null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists platform_usage_events_type_created_idx on public.platform_usage_events(event_type, created_at desc);
create index if not exists platform_usage_events_user_type_idx on public.platform_usage_events(user_id, event_type);
create index if not exists platform_usage_events_lesson_idx on public.platform_usage_events(lesson_id) where lesson_id is not null;
alter table public.platform_usage_events enable row level security;
drop policy if exists platform_usage_events_insert_own_lesson_view on public.platform_usage_events;
create policy platform_usage_events_insert_own_lesson_view on public.platform_usage_events for insert to authenticated with check (user_id = (select auth.uid()) and event_type = 'lesson_view' and lesson_id is not null);
drop policy if exists platform_usage_events_select_super_admin on public.platform_usage_events;
create policy platform_usage_events_select_super_admin on public.platform_usage_events for select to authenticated using (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'super_admin' and p.is_active = true));
create or replace function public.get_admin_usage_metrics()
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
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
  select count(distinct user_id), count(*) into v_ai_users, v_ai_requests from public.platform_usage_events where event_type = 'ai_use';
  return jsonb_build_object('total_users',v_users,'lesson_visits',v_lesson_visits,'ai_users',v_ai_users,'ai_requests',v_ai_requests);
end;
$function$;
revoke all on function public.get_admin_usage_metrics() from public;
grant execute on function public.get_admin_usage_metrics() to authenticated;
grant insert on public.platform_usage_events to authenticated;
grant select on public.platform_usage_events to authenticated;
