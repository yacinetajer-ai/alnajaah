# Alnajaah 4.0 — Technical Execution Report

Updated: 2026-12-17 20:40 UTC

## Verified environment at start of this execution

- GitHub repository: `yacinetajer-ai/alnajaah`, public, default branch `main`, write permission confirmed.
- HEAD before this execution's documentation commits: `b8078190f10ac8ff2918ffedaf9655308e4d836e` ("Test reversible account deactivation controls").
- Supabase project: `znmlvcgtjnafnzditbhn` (`alnajaah`, ACTIVE_HEALTHY, eu-central-1). The separate older project `nldkdkrabgwjpsjxcefe` was not used.
- Vercel project: `alnajaah-git`, project ID `prj_hAl9asF5X9hIVVnH2n3A1xz1YD2w`; production domain `alnajaah-git.vercel.app`.
- Latest Vercel deployment observed at 20:38: was READY but built from commit `86714a95a05eecbab2d72c871c6856a5eb876050`, not the current Git HEAD. Deployment freshness must be rechecked after the current push/Actions pipeline.

## Current data snapshot

- Active subjects: 9.
- Lessons: 99.
- Exam records: 0.
- Enabled AI provider configurations: 7.
- The enabled count is configuration state only; it is not proof that all seven credentials/providers are currently reachable.
- Supabase migration inventory includes the BEM verification migration `20261217203333_bem_exam_verification_workflow`. Do not run `db push` until every local migration version and remote migration record is reconciled.

## AI gateway implementation discovered

The repository already contains a real streaming path:
- Browser code in `src/main.js` posts `stream:true` to the Supabase `ai-gateway` Edge Function and reads its response body with `getReader()`, decoding SSE `data:` frames.
- Edge Function code in `supabase/functions/ai-gateway/index.ts` requests streaming from providers, classifies tasks, prioritizes providers, checks monthly quotas, records usage events, and returns `streamResponse(...)`.
- Provider stream normalization is in `supabase/functions/ai-gateway/streaming.js`; routing heuristics are in `supabase/functions/ai-gateway/routing.js`.
- Current routing catches provider failures, stops the platform fallback chain for HTTP 401/403, and backs off briefly for HTTP 429/5xx before trying the next provider.
- Remaining correctness questions: stream truncation/partial signaling, cancellation propagation through each provider fetch, provider-specific completion detection, quota consumption after a provider starts streaming, and what happens if persistence fails after deltas have already reached the browser. These require focused tests and a real provider test; no such live test is claimed here.
- AI Edge Function deployment freshness/version must be checked independently from the Vercel web deployment.

## Security review findings

Latest Supabase Security Advisor output at 20:38 UTC:
- 2 tables have RLS enabled with no policies: `ai_provider_configs`, `ai_user_provider_keys`. Review direct grants and service-role-only access; do not add broad policies merely to silence the linter.
- 3 SECURITY DEFINER helper functions are executable by `anon`: `current_institution_id()`, `current_profile_role()`, `is_super_admin()`. Their definitions query active profiles through `auth.uid()`; unauthenticated calls return no user-derived profile data. They may also be called inside anonymous-visible RLS policies, so revoking anon execution without rewriting and testing those policies can break public reads. Review the complete policy dependency graph before changing grants.
- 14 SECURITY DEFINER functions are executable by `authenticated`. These include role-gated administration/class-group operations and the BEM verification/rejection RPCs. This is not automatically a vulnerability: verify each body checks the caller and has a fixed safe search_path. `admin_verify_bem_exam` and `admin_reject_bem_exam` explicitly call `is_super_admin()` and write audit events.
- Auth leaked-password protection is reported disabled. This requires an Auth configuration change and a deliberate product decision; do not claim it has been enabled.
- Performance advisor returned no lints at the time checked; health advisor returned no lints.

## BEM archive safeguards

The live `exam_papers` count remains zero. The existing migration adds source/rights and verification metadata, prevents unverified BEM records from being published, checks PDF metadata arrays, and provides super-admin verification/rejection RPCs with audit entries. This is a publication gate, not an exam archive. No real exam PDFs or correction files have been uploaded or counted.

## Test/deployment observations

- GitHub Actions run `50152144597` for commit `b8078190f10ac8ff2918ffedaf9655308e4d836e` was in progress when checked.
- Completed steps: dependency installation, JavaScript syntax check, automated smoke tests. Browser integration tests were running; production build and subsequent checks were pending at the last observation.
- The new execution tracker commit `14a0f9df5c7eba193ea119ff72a47e22dff50104` was pushed to `main`; it requires its own CI and deployment freshness check.
- No production migration was applied during this execution. No data rows were deleted or rewritten.

## Important implementation cautions

1. Keep secrets in Supabase Vault/managed environment variables. Never fetch or print secret values.
2. Do not publish an exam unless its PDF bytes are validated, source attribution and redistribution rights are confirmed, and the verification gate succeeds.
3. Do not conflate GitHub Actions success, Vercel READY, or configured AI providers with end-to-end functionality.
4. Do not use the legacy Supabase project for any operation.
5. Do not change RLS grants or migration history to reduce warning counts without an authenticated role matrix and a clean rebuild test.
