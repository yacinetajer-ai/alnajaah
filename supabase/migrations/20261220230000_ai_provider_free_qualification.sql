-- Fail-closed free-tier qualification for AI question generation.
-- No provider is qualified by default; health, a key, and a JSON test are insufficient.
begin;

alter table public.ai_provider_configs
  add column if not exists qualification_status text not null default 'unverified',
  add column if not exists free_tier_verified boolean not null default false,
  add column if not exists free_quota_limit bigint,
  add column if not exists free_quota_remaining bigint,
  add column if not exists free_verified_at timestamptz,
  add column if not exists qualification_expires_at timestamptz,
  add column if not exists qualification_evidence text,
  add column if not exists qualified_tasks text[] not null default '{}',
  add column if not exists question_generation_priority integer not null default 100;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid='public.ai_provider_configs'::regclass
      and conname='ai_provider_configs_qualification_status_check'
  ) then
    alter table public.ai_provider_configs
      add constraint ai_provider_configs_qualification_status_check
      check (qualification_status in ('qualified_free','qualified_limited','unverified','failed','disabled'));
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid='public.ai_provider_configs'::regclass
      and conname='ai_provider_configs_free_quota_check'
  ) then
    alter table public.ai_provider_configs
      add constraint ai_provider_configs_free_quota_check
      check (
        (free_quota_limit is null or free_quota_limit >= 0)
        and (free_quota_remaining is null or free_quota_remaining >= 0)
        and (free_quota_limit is null or free_quota_remaining is null or free_quota_remaining <= free_quota_limit)
      );
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid='public.ai_provider_configs'::regclass
      and conname='ai_provider_configs_qualified_free_evidence_check'
  ) then
    alter table public.ai_provider_configs
      add constraint ai_provider_configs_qualified_free_evidence_check
      check (
        qualification_status <> 'qualified_free'
        or (
          free_tier_verified=true
          and free_quota_limit is not null
          and free_quota_remaining is not null
          and free_verified_at is not null
          and qualification_expires_at is not null
          and nullif(btrim(coalesce(qualification_evidence,'')),'') is not null
          and cardinality(qualified_tasks)>0
        )
      );
  end if;
end;
$$;

create or replace function public.invalidate_ai_provider_free_qualification()
returns trigger
language plpgsql
set search_path = ''
as $invalidate$
begin
  if tg_op='INSERT' then
    if new.is_enabled=false then new.qualification_status:='disabled'; end if;
    return new;
  end if;
  if new.is_enabled=false then
    new.qualification_status:='disabled';
    new.free_tier_verified:=false;
    new.free_quota_limit:=null;
    new.free_quota_remaining:=null;
    new.free_verified_at:=null;
    new.qualification_expires_at:=null;
    new.qualification_evidence:=null;
    new.qualified_tasks:='{}';
  elsif old.is_enabled=false and new.is_enabled=true then
    new.qualification_status:='unverified';
    new.free_tier_verified:=false;
    new.free_quota_limit:=null;
    new.free_quota_remaining:=null;
    new.free_verified_at:=null;
    new.qualification_expires_at:=null;
    new.qualification_evidence:=null;
    new.qualified_tasks:='{}';
  elsif new.provider_type is distinct from old.provider_type
     or new.model_id is distinct from old.model_id
     or new.base_url is distinct from old.base_url
     or new.account_id is distinct from old.account_id
     or new.secret_id is distinct from old.secret_id then
    new.qualification_status:='unverified';
    new.free_tier_verified:=false;
    new.free_quota_limit:=null;
    new.free_quota_remaining:=null;
    new.free_verified_at:=null;
    new.qualification_expires_at:=null;
    new.qualification_evidence:=null;
    new.qualified_tasks:='{}';
  end if;
  return new;
end;
$invalidate$;

drop trigger if exists ai_provider_free_qualification_invalidate on public.ai_provider_configs;
create trigger ai_provider_free_qualification_invalidate
before insert or update of is_enabled,provider_type,model_id,base_url,account_id,secret_id
on public.ai_provider_configs
for each row execute function public.invalidate_ai_provider_free_qualification();

-- Reserve one free request before the provider call. Failed requests are not refunded:
-- this conservative accounting prevents retries from exceeding the verified allowance.
create or replace function public.ai_reserve_free_question_generation_quota(p_provider_id uuid,p_units integer default 1)
returns boolean
language plpgsql
security definer
set search_path = ''
as $reserve$
declare v_reserved boolean:=false;
begin
  if p_units is null or p_units<1 or p_units>5 then return false; end if;
  update public.ai_provider_configs
  set free_quota_remaining=free_quota_remaining-p_units,
      updated_at=clock_timestamp()
  where id=p_provider_id
    and is_enabled=true
    and qualification_status='qualified_free'
    and free_tier_verified=true
        and free_quota_remaining>=p_units
    and free_verified_at<=clock_timestamp()
    and qualification_expires_at>clock_timestamp()
    and qualified_tasks @> array['question_generation']::text[]
  returning true into v_reserved;
  return coalesce(v_reserved,false);
end;
$reserve$;

revoke all on function public.ai_reserve_free_question_generation_quota(uuid,integer) from public,anon,authenticated;
grant execute on function public.ai_reserve_free_question_generation_quota(uuid,integer) to service_role;
revoke all on function public.invalidate_ai_provider_free_qualification() from public,anon,authenticated;

commit;
