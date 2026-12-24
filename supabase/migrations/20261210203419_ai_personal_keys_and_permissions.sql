alter table public.profiles add column if not exists can_use_personal_ai_key boolean not null default false;
create table if not exists public.ai_user_provider_keys (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 provider_type text not null check(provider_type in ('openai_compatible','google_gemini','anthropic','cloudflare_workers_ai')),
 model_id text not null check(length(trim(model_id)) between 1 and 200),
 base_url text,
 secret_id uuid not null,
 is_enabled boolean not null default true,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(user_id)
);
alter table public.ai_user_provider_keys enable row level security;
revoke all on public.ai_user_provider_keys from anon, authenticated;
grant select,insert,update,delete on public.ai_user_provider_keys to service_role;
create or replace function public.admin_set_ai_key_permission(p_user_id uuid,p_allowed boolean)
returns void language plpgsql security definer set search_path=pg_catalog,public as $$
begin
 if not exists(select 1 from public.profiles where id=auth.uid() and role='super_admin' and is_active=true) then
  raise exception 'غير مصرح: هذه الصلاحية للمسؤول الأعلى فقط.';
 end if;
 update public.profiles set can_use_personal_ai_key=p_allowed,updated_at=now() where id=p_user_id;
 if not found then raise exception 'الحساب غير موجود.'; end if;
end; $$;
revoke all on function public.admin_set_ai_key_permission(uuid,boolean) from public,anon;
grant execute on function public.admin_set_ai_key_permission(uuid,boolean) to authenticated;
