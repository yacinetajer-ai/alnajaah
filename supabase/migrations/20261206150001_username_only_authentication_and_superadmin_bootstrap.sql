alter table public.profiles add column if not exists username text;
create unique index if not exists profiles_username_lower_unique on public.profiles (lower(username)) where username is not null;
create table if not exists private.superadmin_bootstrap_codes(
 id uuid primary key default gen_random_uuid(),
 code_hash bytea not null unique,
 expires_at timestamptz not null,
 consumed_at timestamptz,
 created_at timestamptz not null default now()
);
revoke all on private.superadmin_bootstrap_codes from public,anon,authenticated;
create or replace function public.consume_superadmin_bootstrap(p_code text)
returns boolean language plpgsql security definer set search_path=public,private,extensions
as $$
declare v_id uuid;
begin
 if p_code is null or length(p_code)<20 then return false; end if;
 select id into v_id from private.superadmin_bootstrap_codes
 where code_hash=digest(p_code,'sha256') and consumed_at is null and expires_at>now()
 for update;
 if v_id is null then return false; end if;
 update private.superadmin_bootstrap_codes set consumed_at=now() where id=v_id;
 return true;
end;
$$;
revoke all on function public.consume_superadmin_bootstrap(text) from public,anon,authenticated;
grant execute on function public.consume_superadmin_bootstrap(text) to service_role;
