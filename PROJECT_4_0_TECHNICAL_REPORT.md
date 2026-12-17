# Alnajaah 4.0 — Technical Execution Report

Updated: 2026-12-17 20:49 UTC

## Repository and deployment state

- Repository: `yacinetajer-ai/alnajaah`, default branch `main`.
- HEAD at the start of this execution: `b8078190f10ac8ff2918ffedaf9655308e4d836e`.
- Latest implementation commit: `b01a823b1515429d2c73523f8e67f265b40cde2b` (PDF.js worker packaging regression test).
- Latest documentation commit before this report refresh: `77de0268427e7cc0889ed47f2b250861f9417480` (execution tracker update; this report update follows).
- Supabase project: `znmlvcgtjnafnzditbhn` (`alnajaah`, ACTIVE_HEALTHY, eu-central-1). The separate legacy project `nldkdkrabgwjpsjxcefe` was not used.
- Vercel project: `alnajaah-git`, ID `prj_hAl9asF5X9hIVVnH2n3A1xz1YD2w`; production alias `https://alnajaah-git.vercel.app`.
- Latest READY production deployment inspected: `dpl_CnC2sHHP7KDGJKdhjr1dkFXEvJ6e`, commit `2055ab2e56701c66854fda98cc80d9e9b03b44b4`. It is behind current main.
- A manual production deployment for main commit `71f87e106aa20d33160a9ace742f81ec4b6d4d8f` was attempted after CI passed. Vercel rejected it with HTTP 402 `payment_required`: free-plan API deployment limit exceeded (>100/day), retry-after 86400 seconds. No billing or plan setting was changed. Production remains on the older commit; do not claim the latest CSS/PDF worker configuration is live.

## Changes actually made in this execution

### GitHub commits
- `14a0f9df`: created `PROJECT_4_0_EXECUTION_TRACKER.md`.
- `176a4c01`: created `PROJECT_4_0_TECHNICAL_REPORT.md`.
- `2055ab2e`: added provider-stream regression tests.
- `55c932f8`: added AI routing regression tests.
- `5d23f4b1`: corrected an incorrect expected provider-priority order in the new routing test after CI exposed the mismatch.
- `fa72570e`: added a navy/teal/gold CSS foundation, focus-visible styles and reduced-motion handling.
- `71f87e10`: recorded the applied RLS init-plan optimization migration in `supabase/migrations/20261217204423_optimize_active_profile_rls_initplans.sql`.
- `b01a823b`: added a regression test requiring Vercel to bundle the PDF.js worker.
- `596897a4`: updated migration reconciliation counts.
- `77de0268`: refreshed the execution tracker.
- This technical report is being refreshed in a following documentation commit.

### Files changed/added by this execution
- `PROJECT_4_0_EXECUTION_TRACKER.md`
- `PROJECT_4_0_TECHNICAL_REPORT.md`
- `tests/ai-streaming-regression-2026.test.mjs`
- `tests/ai-routing-regression-2026.test.mjs`
- `tests/pdf-worker-deployment.test.mjs`
- `src/style.css`
- `supabase/migrations/20261217204423_optimize_active_profile_rls_initplans.sql`
- `docs/database/migration-reconciliation-2026-12-17.md`

## CI and test evidence

- GitHub Actions run `50153457170` on commit `71f87e106aa20d33160a9ace742f81ec4b6d4d8f` completed SUCCESS:
  - 66/66 Node tests passed, 0 failed.
  - Browser integration tests passed.
  - Production build passed.
  - Built app shell verification passed.
  - Source review artifact uploaded successfully.
- Follow-up run `50153905472` on commit `b01a823b1515429d2c73523f8e67f265b40cde2b` completed SUCCESS: 68/68 Node tests passed, 30 Playwright browser tests passed, production build passed, built app shell verification passed and source artifact upload succeeded. This includes the PDF-worker packaging regression test. Subsequent commits only refreshed documentation.
- One earlier run `50152856107` failed 1/66 tests because the newly written test expected the wrong ordering between two vision-capable providers with different priorities. The assertion was corrected in commit `5d23f4b1`; the later 66-test run passed.
- The new tests exercise SSE delta ordering, split UTF-8 chunks, partial stream signaling, Anthropic completion, cancellation propagation, task classification, provider prioritization and Vercel PDF worker configuration. They do not constitute a live provider/API test.

## AI streaming and routing findings

The app already has a streaming implementation:
- Browser `src/main.js` sends `stream:true` and reads the SSE response using `ReadableStream.getReader()`.
- Supabase Edge Function `ai-gateway` requests provider streaming and normalizes OpenAI-compatible/NVIDIA, Anthropic, Gemini and Cloudflare response formats.
- Edge Function status: ACTIVE, version 30.
- Task classification and provider prioritization are implemented; monthly quota checks and stop-on-401/403 behavior are present.
- Live provider test was not performed because this execution had no authenticated admin/student browser session and must not expose or retrieve API secrets. Seven enabled provider configurations are configuration state only, not proof of live connectivity.
- A provider stream that fails after response headers have been sent cannot transparently switch models without risking duplicate output; the browser preserves partial text and offers retry. Validate this with live provider failure tests when a permitted account is available.

## Supabase data and migrations

Current live data:
- 9 active subjects.
- 84 lessons linked to active subjects; 99 lesson rows total when inactive subjects are included.
- All 84 active-subject lesson rows have non-empty content. This is a structural check only, not proof of scientific correctness or full official curriculum coverage.
- `exam_papers`: 0 records.
- Enabled AI provider configurations: 7.

Migration reconciliation after the latest migration:
- 44 migrations applied in Supabase.
- 17 local migration files.
- 13 exact local/remote version matches.
- 4 local/remote version mismatches.
- 27 applied versions without a same-name local file.
- The latest migration `20261217204423_optimize_active_profile_rls_initplans` is applied and its matching SQL file is committed.
- No `db push`, database reset, deletion of migration history, or destructive schema change was performed.
- The repository still does not constitute a proven clean-room schema rebuild. A separate isolated database/branch reconstruction and comparison remains required.

## RLS and security results

- Student role simulation: sees exactly 1 profile row (own profile).
- Teacher role simulation: sees exactly 1 profile row (own profile).
- Super-admin role simulation: sees 4 profile rows.
- Anonymous SELECT on `profiles` is denied at the table grant level.
- These are actual PostgreSQL role/RLS tests inside rolled-back transactions, not separate browser/PostgREST sessions.
- Latest Security Advisor findings:
  - 3 anon-callable SECURITY DEFINER helpers: `current_institution_id()`, `current_profile_role()`, `is_super_admin()`. Their use in anonymous-visible RLS policies means grants must not be revoked without redesigning and testing those policies.
  - 14 authenticated-callable SECURITY DEFINER functions. Review their role checks and fixed search_path; callable does not automatically mean vulnerable.
  - 2 RLS-enabled tables without policies: `ai_provider_configs`, `ai_user_provider_keys`. Verified SELECT is restricted to `service_role`; do not add broad policies just to silence the advisor.
  - Supabase Auth leaked-password protection remains disabled and requires a user-side Auth settings change.
- Performance Advisor after migration `20261217204423`:
  - The 6 `auth_rls_initplan` warnings on active-profile policies disappeared.
  - 45 `multiple_permissive_policies` warnings remain; these require policy-by-policy review and should not be deleted blindly.
  - 8 unused-index notices remain; no index was dropped.
  - No unindexed-FK finding was present in the latest report.
- The RLS optimization was first executed inside a transaction with `ROLLBACK`; a student profile-scope test passed. The migration was then applied and recorded.

## PDF and BEM archive

- The embedded PDF reader and byte-range proxy already exist in the project.
- Latest main contains `vercel.json` configuration to include `node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs` in `api/exam-pdf.js`.
- The inspected production deployment commit `2055ab2` did **not** yet contain this `includeFiles` setting. Its runtime log showed a PDF inspection error because the PDF.js worker module was not packaged.
- A new automated regression test checks the Vercel function configuration and the production dependency.
- The new test cannot prove Vercel packaged the worker. Production verification is blocked by the deployment quota and should be performed after a deployment containing the current main commit is available.
- Live BEM archive is empty: 0 exam records, 0 official PDFs, 0 correction PDFs. No exams were fabricated or uploaded. The BEM verification migration prevents publication without source/rights and validated file metadata.

## Visual work

- `src/style.css` now has a premium navy/teal/gold foundation, updated page/surface colors, visible keyboard focus and reduced-motion behavior.
- This is a foundation only. A complete redesign of every route, a tested dark-mode toggle, mobile usability review and accessibility audit remain incomplete.

## Explicit blockers and next actions

1. Vercel production deployment API quota: wait for quota reset or resolve plan/limit from the Vercel account owner. Do not alter billing or security settings automatically.
2. After a new production deploy, test `/api/exam-pdf?inspect=1` against a real, legally reusable PDF and confirm PDF.js worker packaging, HTTP Range, mobile and slow-network behavior.
3. Provide/obtain legally reusable original BEM PDFs and correction files; until then the archive count must remain zero.
4. Complete migration parity and clean isolated rebuild without changing production migration history.
5. Complete independent PostgREST tests for visitor/student/teacher/institution-admin/super-admin and real provider-backed AI streaming.
6. Implement the question bank, diagnostic assessments, BEM simulator, adaptive mastery, study plans, flashcards/spaced revision, guardian area and full admin analytics.
7. Review the 45 overlapping RLS policies and 8 unused indexes using per-table behavior/performance evidence; keep existing security semantics.
