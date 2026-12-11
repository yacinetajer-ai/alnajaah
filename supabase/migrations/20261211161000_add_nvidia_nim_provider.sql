alter table public.ai_provider_configs drop constraint if exists ai_provider_configs_provider_type_check;
alter table public.ai_provider_configs add constraint ai_provider_configs_provider_type_check check (provider_type in ('openai_compatible','google_gemini','anthropic','cloudflare_workers_ai','nvidia'));
alter table public.ai_user_provider_keys drop constraint if exists ai_user_provider_keys_provider_type_check;
alter table public.ai_user_provider_keys add constraint ai_user_provider_keys_provider_type_check check (provider_type in ('openai_compatible','google_gemini','anthropic','cloudflare_workers_ai','nvidia'));
