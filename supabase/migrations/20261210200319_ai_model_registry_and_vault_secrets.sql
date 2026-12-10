create table if not exists public.ai_provider_configs (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 2 and 80),
  provider_type text not null check (provider_type in ('openai_compatible','google_gemini','anthropic','cloudflare_workers_ai')),
  model_id text not null check (length(trim(model_id)) between 1 and 200),
  base_url text,
  account_id text,
  secret_id uuid,
  priority integer not null default 100 check (priority between 1 and 10000),
  monthly_quota integer check (monthly_quota is null or monthly_quota > 0),
  monthly_requests integer not null default 0 check (monthly_requests >= 0),
  quota_period date not null default date_trunc('month', now())::date,
  is_enabled boolean not null default false,
  last_status text not null default 'not_tested' check (last_status in ('not_tested','healthy','failed','quota_exhausted')),
  last_error text,
  last_tested_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists ai_provider_configs_routing_idx on public.ai_provider_configs (is_enabled, priority, created_at);
alter table public.ai_provider_configs enable row level security;
revoke all on public.ai_provider_configs from anon, authenticated;
grant select, insert, update, delete on public.ai_provider_configs to service_role;
create or replace function public.ai_create_provider_secret(p_secret text, p_name text) returns uuid language sql security definer set search_path = pg_catalog, vault as $$ select vault.create_secret(p_secret, p_name, 'AI provider API credential', null); $$;
create or replace function public.ai_update_provider_secret(p_secret_id uuid, p_secret text, p_name text) returns void language sql security definer set search_path = pg_catalog, vault as $$ select vault.update_secret(p_secret_id, p_secret, p_name, 'AI provider API credential', null); $$;
create or replace function public.ai_read_provider_secret(p_secret_id uuid) returns text language sql security definer set search_path = pg_catalog, vault as $$ select decrypted_secret from vault.decrypted_secrets where id = p_secret_id; $$;
create or replace function public.ai_consume_provider_quota(p_provider_id uuid) returns boolean language plpgsql security definer set search_path = pg_catalog, public as $$
declare consumed boolean := false;
begin
 update public.ai_provider_configs
 set monthly_requests = case when quota_period < date_trunc('month', now())::date then 1 else monthly_requests + 1 end,
     quota_period = date_trunc('month', now())::date, updated_at = now()
 where id = p_provider_id and is_enabled = true
   and (quota_period < date_trunc('month', now())::date or monthly_quota is null or monthly_requests < monthly_quota);
 consumed := found; return consumed;
end; $$;
revoke all on function public.ai_create_provider_secret(text,text) from public, anon, authenticated;
revoke all on function public.ai_update_provider_secret(uuid,text,text) from public, anon, authenticated;
revoke all on function public.ai_read_provider_secret(uuid) from public, anon, authenticated;
revoke all on function public.ai_consume_provider_quota(uuid) from public, anon, authenticated;
grant execute on function public.ai_create_provider_secret(text,text) to service_role;
grant execute on function public.ai_update_provider_secret(uuid,text,text) to service_role;
grant execute on function public.ai_read_provider_secret(uuid) to service_role;
grant execute on function public.ai_consume_provider_quota(uuid) to service_role;
comment on table public.ai_provider_configs is 'Server-side AI provider registry. Credentials are encrypted in Supabase Vault and never exposed to clients.';
