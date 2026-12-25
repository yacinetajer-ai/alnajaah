create table if not exists private.username_auth_rate_limits(
 key_hash text not null,
 action text not null,
 window_started_at timestamptz not null,
 attempts integer not null default 0,
 primary key(key_hash,action)
);
revoke all on private.username_auth_rate_limits from public,anon,authenticated;
create or replace function public.consume_username_auth_rate_limit(p_key_hash text,p_action text,p_limit integer,p_window_seconds integer)
returns boolean language plpgsql security definer set search_path=public,private
as $$
declare v private.username_auth_rate_limits%rowtype;
begin
 if p_key_hash is null or length(p_key_hash)<32 or p_limit<1 or p_window_seconds<1 then return false; end if;
 insert into private.username_auth_rate_limits(key_hash,action,window_started_at,attempts)
 values(p_key_hash,p_action,now(),1)
 on conflict(key_hash,action) do update set
  window_started_at=case when private.username_auth_rate_limits.window_started_at < now()-make_interval(secs=>p_window_seconds) then now() else private.username_auth_rate_limits.window_started_at end,
  attempts=case when private.username_auth_rate_limits.window_started_at < now()-make_interval(secs=>p_window_seconds) then 1 else private.username_auth_rate_limits.attempts+1 end
 returning * into v;
 return v.attempts<=p_limit;
end;
$$;
revoke all on function public.consume_username_auth_rate_limit(text,text,integer,integer) from public,anon,authenticated;
grant execute on function public.consume_username_auth_rate_limit(text,text,integer,integer) to service_role;
