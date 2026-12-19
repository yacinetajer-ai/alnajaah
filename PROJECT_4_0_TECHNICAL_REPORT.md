# Alnajaah 4.0 — Technical Execution Report

Updated: 2026-12-17 20:50 UTC

## Repository and deployment state

- Repository: `yacinetajer-ai/alnajaah`, default branch `main`.
- HEAD at the start of this execution: `b8078190f10ac8ff2918ffedaf9655308e4d836e`.
- Latest application-code commits: `df3f930449586dedcc48b97226b5eb83d354c7f8` (client-side external PDF inspection) and `450443fd597efd5c3f60553f3587948e4cac4b35` (remove server-side PDF.js worker dependency).
- Latest documentation commit before this report refresh: `e8cea451e051f88e1fdfec2be2b4e1818dcc3b78` (production status update; this report update follows).
- Supabase project: `znmlvcgtjnafnzditbhn` (`alnajaah`, ACTIVE_HEALTHY, eu-central-1). The separate legacy project `nldkdkrabgwjpsjxcefe` was not used.
- Vercel project: `alnajaah-git`, ID `prj_hAl9asF5X9hIVVnH2n3A1xz1YD2w`; production alias `https://alnajaah-git.vercel.app`.
- Latest READY production deployment inspected: `dpl_CnC2sHHP7KDGJKdhjr1dkFXEvJ6e`, commit `2055ab2e56701c66854fda98cc80d9e9b03b44b4`. It is behind current main.
- A manual production deployment for main commit `71f87e106aa20d33160a9ace742f81ec4b6d4d8f` was attempted after CI passed. Vercel rejected it with HTTP 402 `payment_required`: free-plan API deployment limit exceeded (>100/day), retry-after 86400 seconds. No billing or plan setting was changed. Production remains on the older commit; do not claim the latest CSS, client-side PDF inspection, or security UI changes are live.

## Changes actually made in this execution

### Dependency security remediation

- Initial `npm audit` found 2 direct development dependency advisories: PostCSS (high) and Vite (critical).
- Updated PostCSS from `8.5.6` to `8.5.35` and Vite from `6.4.1` to `6.4.6`; refreshed the lockfile.
- Re-ran `npm ci`, `npm audit --audit-level=high`, `npm test` and `npm run build` in a Vercel sandbox. Audit returned 0 vulnerabilities; tests and build passed.
- Updated GitHub Actions to use `npm ci` and fail the pipeline on high/critical advisories.

### GitHub commits
- `14a0f9df`: created `PROJECT_4_0_EXECUTION_TRACKER.md`.
- `176a4c01`: created `PROJECT_4_0_TECHNICAL_REPORT.md`.
- `2055ab2e`: added provider-stream regression tests.
- `55c932f8`: added AI routing regression tests.
- `5d23f4b1`: corrected an incorrect expected provider-priority order in the new routing test after CI exposed the mismatch.
- `fa72570e`: added a navy/teal/gold CSS foundation, focus-visible styles and reduced-motion handling.
- `71f87e10`: recorded the applied RLS init-plan optimization migration in `supabase/migrations/20261217204423_optimize_active_profile_rls_initplans.sql`.
- `c505794b` / `64c295a3`: patched Vite and PostCSS and refreshed the lockfile.
- `de36c9cb`: made CI installs reproducible and added a high-severity npm audit gate.
- `22463118` / `df3f9304`: moved PDF metadata inspection from the serverless handler to the browser's existing PDF.js worker.
- `596897a4`: updated migration reconciliation counts.
- `77de0268`: refreshed the execution tracker.
- This technical report is being refreshed in a following documentation commit.

### Files changed/added by this execution
- `PROJECT_4_0_EXECUTION_TRACKER.md`
- `PROJECT_4_0_TECHNICAL_REPORT.md`
- `package.json`, `package-lock.json`, `.github/workflows/validate.yml`
- `api/exam-pdf.js`, `tests/bem-verification.test.mjs`, `tests/exam-pdf.test.mjs`, `vercel.json`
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
- Follow-up run `50153905472` on commit `b01a823b1515429d2c73523f8e67f265b40cde2b` completed SUCCESS: 68/68 Node tests passed, 30 Playwright browser tests passed, production build passed, built app shell verification passed and source artifact upload succeeded. This includes the PDF-worker packaging regression test. Subsequent commits include BEM external-source intake and review-queue UI, a server-side PDF metadata inspection endpoint, PDF.js worker packaging configuration, reversible account deactivation in the role-filtered user list, active-profile RLS fixes, and stale AI health-check labeling. The latest CI run for the current main head is still in progress; do not treat the earlier green run as proof that all later commits have passed.
- One earlier run `50152856107` failed 1/66 tests because the newly written test expected the wrong ordering between two vision-capable providers with different priorities. The assertion was corrected in commit `5d23f4b1`; the subsequent test runs passed.
- The new tests exercise SSE delta ordering, split UTF-8 chunks, partial stream signaling, Anthropic completion, cancellation propagation, task classification, provider prioritization and client-side PDF inspection/proxy behavior. They do not constitute a live provider/API test.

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
- All 84 active-subject lessons are published, have non-empty detailed content, a non-empty examples array, at least two exercises and a populated term field. Each currently has exactly one example entry; none has a YouTube link.
- Visibility split: 78 public lessons and 6 institution-scoped lessons. The SEO build correctly exposes only the 78 public lessons; institution-scoped lessons are not put into the public sitemap.
- This is a structural check only, not proof of scientific correctness or full official curriculum coverage. Curriculum mapping, duplication review, sources and video selection remain open.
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
- The inspected production deployment commit `2055ab2` did **not** contain the client-side inspection change. Its old `?inspect=1` route returned HTTP 415 because the server-side PDF.js worker was not packaged.
- Current main removes PDF.js from the serverless proxy and uses the existing browser PDF.js runtime to compute SHA-256, byte size and page count after fetching the allowlisted PDF through the same-origin proxy. Regression tests cover this path.
- The production proxy itself returned HTTP 200 for the 2024 mathematics candidate (222,166 bytes, PDF 1.6, byte-range support, two pages). One candidate is stored as `pending`, `is_official=false`, `is_published=false`; it is visible to the super-admin only. SHA-256 remains missing, so the approval action is disabled. Published exams: 0; corrections: 0.

## Visual work

- `src/style.css` now has a premium navy/teal/gold foundation, updated page/surface colors, visible keyboard focus and reduced-motion behavior.
- This is a foundation only. A complete redesign of every route, a tested dark-mode toggle, mobile usability review and accessibility audit remain incomplete.

## Explicit blockers and next actions

1. Vercel production deployment API quota: wait for quota reset or resolve plan/limit from the Vercel account owner. Do not alter billing or security settings automatically.
2. After a new production deploy, test `/api/exam-pdf?inspect=1` against a real, legally reusable PDF and confirm PDF.js worker packaging, HTTP Range, mobile and slow-network behavior.
3. Resolve the pending candidate's year/material discrepancy and establish official provenance and redistribution rights; then add legally reusable original BEM PDFs and correction files.
4. Complete migration parity and clean isolated rebuild without changing production migration history.
5. Complete independent PostgREST tests for visitor/student/teacher/institution-admin/super-admin and real provider-backed AI streaming.
6. Implement the question bank, diagnostic assessments, BEM simulator, adaptive mastery, study plans, flashcards/spaced revision, guardian area and full admin analytics.
7. Review the 45 overlapping RLS policies and 8 unused indexes using per-table behavior/performance evidence; keep existing security semantics.


## Incremental execution update — 2026-12-17 20:50 UTC

### Latest main state
- Current main HEAD at this refresh: `e8cea451e051f88e1fdfec2be2b4e1818dcc3b78`.
- Latest application-code commits: `df3f930449586dedcc48b97226b5eb83d354c7f8` (client-side PDF inspection) and `450443fd597efd5c3f60553f3587948e4cac4b35` (server-side PDF.js removal).
- Starting HEAD at the beginning of this execution remains `b8078190f10ac8ff2918ffedaf9655308e4d836e`.
- The most recent production deployment is still `2055ab2e56701c66854fda98cc80d9e9b03b44b4`; it does not include client-side PDF inspection, later security UI changes, or the newest dependency versions.

### Additional code and database work
- `src/main.js`: added the BEM external-PDF source intake form (super-admin only), the pending verification/rejection queue, PDF preview actions in the queue, source/rights display on public exam cards, reversible account deactivation in the role-filtered admin list, and stale AI-provider health labeling.
- `index.html`: added the external source PDF intake form; the form only creates unpublished pending records.
- `api/exam-pdf.js`: allowlisted HTTPS external-PDF proxy, redirect-host validation, PDF signature validation and Range forwarding. Server-side PDF.js inspection was removed after the worker-bundling failure.
- `src/main.js`: external source intake now downloads through the same-origin proxy and calls the existing browser `inspectPdfFile`/PDF.js code to compute SHA-256, size and page count; this avoids a server-side PDF.js worker dependency.
- `vercel.json`: no PDF.js worker include is required after the client-side inspection change.
- BEM migration `20261217203333_bem_exam_verification_workflow`: applied. Publication requires a verified official record, source/rights metadata and file metadata. The super-admin review RPCs require an explicit rights confirmation.
- Active-profile migration `20261217204052_require_active_profiles_for_personal_data_policies`: applied. Disabled accounts lose access to their own AI conversations/messages, notifications, voice notes and profile self-update; contact-channel administration requires an active super-admin.
- Performance migration `20261217204423_optimize_active_profile_rls_initplans`: applied; the six related `auth_rls_initplan` warnings disappeared.
- Migration state is now 44 applied, 17 local, 13 exact matches, 4 version mismatches, and 27 applied versions without a same-name local file. No database reset or `db push` was run.

### Additional live security tests
- A simulated institution admin saw only users in its own institution and successfully changed a same-institution learner role; changing a learner in another institution was rejected.
- The super-admin successfully deactivated and reactivated a learner in a rollback-only transaction; attempting to promote that learner to super-admin through the ordinary profile RPC was rejected.
- A deactivated super-admin saw zero own private voice notes and zero own AI conversations and could not update contact channels.
- The 26 public-schema SECURITY DEFINER functions all have a configured `search_path`; 3 are callable by anon, 14 by authenticated, and the sensitive Vault/deletion/quota functions are service-role-only. These counts overlap by role grants.
- Performance Advisor now reports 45 multiple-permissive-policy warnings and 8 unused indexes; no unindexed-FK finding was present.

### BEM source candidate and production PDF test
- The indexed source `https://www.onec-dz.net/sujets/bem/2025/sujet-bem-math-2025.pdf` appears to be a real BEM mathematics 2024 paper (two pages; the PDF content carries Ministry/ONEC headings despite a 2025 path). It has not been inserted or published because explicit republication rights were not established.
- The production PDF proxy itself successfully fetched the real file: HTTP 200, 222,166 bytes, PDF 1.6, byte-range support, and a two-page page tree. The old `?inspect=1` route returned HTTP 415 because the server-side worker was not bundled; the new client-side inspection fix is in main and passed CI but is not deployed yet.
- One real 2024 mathematics candidate is now stored as a pending, unpublished review record. It is visible to the super-admin only; its SHA-256 is not yet available, its approval action remains disabled, and no corrections or public papers exist.

### Current CI and deployment status
- Latest code-validation run `50155068585` on commit `1f54cea2bde652da5cefc2b6cb9e59c10b97d59` completed SUCCESS: 65/65 Node tests, 30/30 Playwright browser tests, dependency audit, syntax check, production build, app-shell verification and source archive upload passed.
- The current main-head run `50155347424` on commit `e8cea451e051f88e1fdfec2be2b4e1818dcc3b78` is still in progress at this refresh; it contains later documentation and data-state updates and must finish before declaring the current HEAD green.
- A manual production deployment request was rejected with HTTP 402 due the Vercel free-plan API deployment limit (>100/day), retry-after 86400 seconds. No further deploy attempts should be made until quota reset or the account owner resolves the limit.


### Isolated migration test environment cost gate
- Supabase quoted a database branch at **$0.01344/hour**. No branch was created and no cost was incurred because explicit user cost approval is required. The 27 missing historical SQL files were not recovered from the GitHub path history. Production schema changes continue to be tested in rollback-only transactions; a clean isolated rebuild remains unverified.


### Dependency audit and CI hardening
- Direct development dependency advisories were fixed: Vite upgraded from 6.4.1 to 6.4.6 and PostCSS from 8.5.6 to 8.5.35.
- The lockfile was refreshed; `npm ci` and `npm audit --audit-level=high` returned 0 vulnerabilities in the Vercel sandbox.
- GitHub Actions now uses `npm ci` and fails on high/critical dependency advisories.
- Latest code-validation run `50155068585` on `1f54cea2bde652da5cefc2b6cb9e59c10b97d59`: 65/65 Node tests and 30/30 Playwright tests passed; production build and app-shell verification passed. The later current-main run `50155347424` was still in progress at this report refresh.


## Curriculum/content audit — 2026-12-17
- Active lessons: 84 across the nine approved subjects; 15 records attached to inactive subjects remain preserved but unpublished.
- Distribution: Mathematics 16; Islamic Education 15; Arabic 9; Natural Sciences 9; Physical Sciences & Technology 8; History & Geography 8; French 7; Civic Education 6; English 6.
- Content work: expanded the eight existing French/English lessons, added five language lessons (2 English, 3 French), and expanded the 16 mathematics, 9 natural-science and 8 physical-science lessons. The content audit reports all 84 active lessons now contain a source label, at least one example and three solved exercises; average explanation length 902 characters, minimum 657. No duplicate normalized titles were found within a subject.
- Structural gaps: the lessons table has no separate fields for learning objectives or key terminology; none of the 84 active lessons has a YouTube link.
- Official sources reviewed include ONPS textbooks and Ministry annual plans, but several plans are dated 2018 and ONPS references include 2022/2023 editions. This is not sufficient to certify full alignment with the 2026/2027 annual progression. Subject-specialist review and current progression mapping remain mandatory.


## Session verification addendum — 2026-12-17 21:45 UTC

### Confirmed live source-of-truth state
- GitHub main HEAD at verification: `6db98f0b8edc3afa7bde510dcfde2b4fb89341f2`.
- Latest Actions run: `50156397494` on that HEAD; completed with `success`.
- Production deployment: `dpl_CEdm9pWW4VXxyRZu2b4jSbdbq2uk`, READY, alias `alnajaah-git.vercel.app`, source commit `7b019a2ac6dcd9d2e04cbdf93183458031d759bd`. Subsequent main commits in the observed history are documentation/report updates; the deployed code commit includes the current application-code changes.
- Correct active Supabase project: `znmlvcgtjnafnzditbhn`, name `alnajaah`, region `eu-central-1`, status `ACTIVE_HEALTHY`. The separate `nldkdkrabgwjpsjxcefe` project is not the platform's active database.
- Read-only live counts: subjects 13 total / 9 active; lessons 99 total / 84 attached to active subjects; exam_papers 1; AI conversations 4; AI messages 16; enabled AI provider configs 7. The one exam record remains a pending candidate and must not be counted as a published BEM paper.
- Migration ledger: 44 applied versions, latest `20261217204423`.

### Production runtime and deployment observations
- The Vercel 24-hour runtime-error aggregation returned one PDF.js fake-worker error on older deployment `dpl_CnC2sHHP7KDGJKdhjr1dkFXEvJ6e` at 20:44 UTC. The latest production deployment is `dpl_CEdm9pWW4VXxyRZu2b4jSbdbq2uk`, deployed later with the client-side inspection change.
- A 30-minute production error/fatal log query returned no records. This is only a narrow-window observation; the Hobby plan did not allow querying a wider raw runtime-log window. It is not proof of zero errors.
- The web viewer could not open the production URL in this session, so no new interactive browser/device test is claimed. Prior smoke-test evidence remains as recorded above.

### Current Supabase Advisor findings
- Security Advisor: 3 functions callable by `anon` as SECURITY DEFINER helpers (`current_institution_id()`, `current_profile_role()`, `is_super_admin()`); 14 SECURITY DEFINER functions callable by authenticated users; 2 RLS-enabled provider configuration tables without policies; 45 multiple-permissive-policy findings.
- The provider configuration tables are intentionally restricted by table grants and service-side access; adding permissive policies merely to silence the linter would weaken protection.
- Performance Advisor continues to report multiple permissive policies and unused indexes. No index or policy was changed in this session because usage history and the exact policy overlap need targeted review and regression testing.
- Health Advisor returned no findings.
- No schema, user data, storage object, secret, provider configuration, or production deployment was modified during this verification.

### Release readiness decision
The repository/CI baseline is green and the latest application-code release is deployed. The product is **not yet eligible for a 4.0-complete declaration**: the BEM archive still has no verified published exam/correction; official curriculum mapping and specialist review are incomplete; adaptive learning, question bank, simulator, spaced revision and guardian features remain incomplete; live provider-backed streaming/fallback and five-role browser/PostgREST permission testing remain outstanding; migration history reconciliation and isolated rebuild remain unproven.


## Release increment: adaptive practice and spaced review — 2026-12-18

### Implemented
- Added eight additive tables: `practice_questions`, `practice_answer_keys`, `practice_attempts`, `practice_attempt_answers`, `student_skill_mastery`, `student_study_plan_items`, `review_cards`, and `student_review_schedule`.
- Added the practice workspace at `/practice`, with subject/difficulty filters, objective question rendering, answer review, attempt submission, progress history, skill mastery, recommended study tasks, and spaced-review cards.
- Added a super-admin authoring queue for source-attributed questions and review cards. Content is draft by default and must be explicitly reviewed before publication.
- Added server-side RPCs for attempt grading, review scheduling, plan completion, and super-admin authoring/review.
- Answer keys are not selectable by anon/authenticated browser roles. Objective questions alone are auto-scored; short-answer and essay responses are stored as pending human review.
- Skill score/confidence are updated from accumulated evidence, not a single client assertion. Study recommendations are generated from measured weak skills.

### Live database verification
- Applied migration: `20261218084046_add_adaptive_practice_and_spaced_review`.
- Confirmed all eight tables exist.
- Confirmed nine RLS policies across practice question, attempt, skill, plan, review-card and schedule tables.
- Confirmed authenticated and anon roles cannot SELECT answer keys; service_role can.
- Confirmed anon cannot execute `submit_practice_attempt`; authenticated can. The function itself additionally validates the caller's active student profile.
- No existing table, user, lesson, exam or storage record was deleted or reset.

### Test results
- `npm test`: 72 passed, 0 failed.
- `npm run test:e2e`: 33 passed, 0 failed.
- `npm run build`: passed; SEO output validation passed; 9 active subjects and 78 published lessons observed by the build's live content fetch.
- E2E tests cover guest/student/super-admin visibility and independent `/practice` navigation.
- Chromium was installed in the Sandbox using the Ubuntu 24.04 Playwright fallback and required runtime libraries.

### Not yet complete / release gates
- No real BEM question set or review-card content has been imported or published. This is intentional: content must be source-attributed and checked against the Algerian fourth-year curriculum before publication.
- No live attempt was submitted by a dedicated test student. The UI and RPC security were verified statically and by database privilege/policy inspection, but full student data-path verification still requires a safe test account.
- Short-answer/essay responses are flagged for human review; a complete teacher review workflow and marking rubric editor remain to be implemented.
- The new practice increment has not yet been merged to `main`, deployed to Vercel, or tested in production. It is being prepared on `feature/success-4-adaptive-practice`.
- Existing remote migration history has 44 applied entries while the checked-out repository contains only a subset of historical migration files. This increment was applied using the Supabase migration API and its exact remote version is recorded above; do not run a blanket `db push` until the history reconciliation is addressed.


### Follow-up security/performance hardening
- Applied `20261218085724_refine_practice_rls_and_fk_indexes`: replaced broad FOR ALL content policies with separate SELECT/INSERT/UPDATE/DELETE policies. Practice questions are institution-scoped for teacher/admin drafts; only super-admin may author/review global review cards. Added 14 foreign-key indexes.
- Applied `20261218085806_optimize_practice_rls_initplans`: wrapped auth/role/tenant helper calls in scalar SELECTs in the new RLS policies.
- Live policy query confirms 4 distinct practice-question policies and 4 review-card policies, with a single SELECT policy per table.
- Live Performance Advisor no longer reports `auth_rls_initplan` or `unindexed_foreign_keys` findings for the new practice tables, and no longer reports duplicate permissive SELECT policies for practice questions/review cards. Remaining 45 multiple-permissive-policy findings are on pre-existing tables.
- Live Security Advisor reports 3 intentional RLS-enabled/no-policy tables: existing AI provider configuration tables and the answer-key table. The answer-key table is deliberately inaccessible to anon/authenticated and accessible to service_role only. Existing anonymous SECURITY DEFINER helper warnings remain; the new authenticated SECURITY DEFINER RPCs all enforce role/profile checks internally.
- Final local unit suite: 74 passed. Playwright E2E: 33 passed. Production build passed; the live content build observed 9 active subjects, 78 published lessons and 0 published exam PDF pages.


---

## Execution update — 2026-12-19

### Teacher written-answer review
- Added max_points to practice_questions and reviewed_by/reviewed_at to practice_attempt_answers.
- Added review_practice_answer RPC with active-role, assigned-teacher and institution-boundary checks; partial marks; reviewer attribution; attempt score/status recomputation; and accumulated skill mastery updates.
- Added can_review_student_practice SECURITY DEFINER helper with fixed search_path and explicit grants. Updated attempt/answer SELECT RLS policies for owner, assigned teacher, institution administrator in the same institution, and super-admin.
- Added teacher review queue UI, with partial-credit and feedback controls. RLS and server RPC enforce authorization.

### Validation evidence
- npm ci completed; npm audit reported 0 vulnerabilities.
- node --check src/practice-lab.js passed.
- npm test: 77 passed, 0 failed.
- npm run build: passed locally; 9 active subjects and 78 public lesson pages.
- Full Playwright suite: 33 passed; focused teacher-role test: 1 passed.
- Chromium dependencies installed after initial launch failed due to missing libglib.
- Tailwind line-clamp warning removed locally by removing the redundant plugin import; the dependency was left in package manifests to avoid unnecessary lockfile churn.

### Live data audit
- 13 subject records exist; exactly 9 are active. Amazigh, Informatics, Arts and Music are inactive.
- 99 lesson records; 84 published across active subjects. Of those, 78 are global and 6 tenant-private; the public SEO generator correctly returns 78.
- One BEM exam record exists (2024, ordinary session), pending and unpublished, referencing an external PDF URL. Authenticity and reuse rights are not established. There are zero published BEM PDF pages.
- No active class groups were found, so live teacher-to-student assignment testing is blocked.
- Storage buckets: learning-assets (public), class-chat-files (private), ai-voice-notes (private).

### Security advisor observations
- Supabase advisor reports anon-executable SECURITY DEFINER helpers current_institution_id, current_profile_role, and is_super_admin; these require policy-aware review.
- Leaked-password protection is disabled.
- ai_provider_configs, ai_user_provider_keys, and practice_answer_keys have RLS enabled without policies; verify direct grants before changing.
- The new review RPC is callable by authenticated users but performs its own role, assignment and score checks. The helper is callable by authenticated users and returns only a scoped boolean.

### Release blockers
- The first preview attempt failed because the initial GitHub API transfer truncated long files. The repository content was restored from the verified base and the corrective commit d4f2c82415f032da0c7a401b6ff8a156ce8d64d9 then built successfully.
- Acquire, verify, rights-check, upload and test actual BEM PDFs; keep unverified records unpublished.
- Validate the teacher queue with legitimate active class groups.
- Test live AI provider streaming/fallback with configured credentials.
- Test role isolation with separate live accounts and complete a backup/restore drill.

Production deployment is verified: dpl_4yP93BzP9cYRq3VQBgMwqYg1KX8J READY, alias https://alnajaah-git.vercel.app. Production /, /practice and /sitemap.xml returned HTTP 200; a 390x844 Chromium smoke test reported zero page errors, AI composer and navigation present, and teacher review panel hidden for guest. Full local suite: 76 unit tests and 34 E2E tests passed.


## Production release evidence — 2026-12-19

- Production deployment: dpl_5Na9TtwJFsB7zRDXq7HYAYJrtfrx, READY, target production, source commit 71ae82dea62680bfad309a2a40092062879e7f2f.
- Production alias: https://alnajaah-git.vercel.app.
- Preview deployment: dpl_J1nxH9HYdVu8TG6XgHv9wMdbBCqa, READY.
- Smoke checks on production: /, /practice, /sitemap.xml all HTTP 200. Browser viewport 390x844: no page errors; home title correct; AI composer and quick navigation present; teacher-review panel exists and is hidden for unauthenticated guest.
- Build reports 9 active subjects, 78 public lesson pages, 0 published BEM PDF pages, valid JSON-LD and robots output.
- Local automated checks: 76 unit tests passed; 34 Playwright E2E tests passed; npm audit 0 vulnerabilities.

This is an incremental production deployment, not a declaration that every Alnajaah 4.0 acceptance criterion is complete. Verified BEM PDF archive, real teacher/student assignment testing, live AI provider validation, full live RLS role tests and backup/restore verification remain open.


## Final production verification — 2026-12-19

- Added and applied migration 20261219110000_guard_written_answer_review_submission.sql. It safely updates the existing review RPC to reject attempts unless status is needs_review; the teacher queue now filters to submitted attempts awaiting review.
- Database introspection confirms the submission guard is present.
- Regression suite after the guard: 77 unit tests passed; 34 Playwright E2E tests passed; production build passed.
- GitHub Actions run 50475387915 (run 573) completed successfully. Dependency install, npm audit, JavaScript syntax, automated smoke tests, browser integration, production build, and built-app shell verification all passed.
- Latest production deployment: dpl_4yP93BzP9cYRq3VQBgMwqYg1KX8J, READY, target production, main branch, commit d4f2c82415f032da0c7a401b6ff8a156ce8d64d9.
- Production alias https://alnajaah-git.vercel.app. HTTP 200 for /, /practice and /sitemap.xml. Chromium at 390x844: no JavaScript page errors, AI composer and quick navigation present, teacher panel exists but hidden for guest. The deployed JS bundle contains the submitted-attempt review filter.
- AI provider inventory: 18 configured, 7 enabled. Their last_status is healthy, but last_tested_at values are from 2026-12-12 through 2026-12-16; a current live provider test was not run because it requires an authenticated super-admin session. Do not interpret the historical healthy status as a fresh test.

## Remaining release blockers

1. BEM archive: one pending unpublished candidate only; zero published PDF pages. Source authenticity and reuse rights are not verified.
2. Teacher review: no active class groups exist, so the assignment-scoped real teacher/student flow remains untested with live membership records.
3. AI: live provider tests, real streaming/fallback under current credentials, and fresh quota checks remain pending.
4. Security: Supabase advisor still reports anon-executable identity helper functions, authenticated SECURITY DEFINER RPCs, and leaked-password protection disabled. The inspected application RPCs contain caller/role checks and the identity helpers return only the caller's own role/institution context; nevertheless, a full role-by-role live RLS test and a decision on leaked-password protection remain open.
5. Backups: no backup/restore drill was performed in this batch.

The latest incremental update is deployed and verified, but these blockers mean the full Alnajaah 4.0 acceptance checklist is not yet complete.
