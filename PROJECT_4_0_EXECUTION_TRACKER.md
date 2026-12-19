# Alnajaah 4.0 — Execution Tracker

Last refreshed: 2026-12-17 20:52 UTC  
Repository: `yacinetajer-ai/alnajaah` · branch: `main`  
Latest report commit: `6f8cb372c366ccc00ac22abf026e4f9b756c5eae`  
Supabase: `znmlvcgtjnafnzditbhn` · Vercel project: `alnajaah-git`

**State definitions:** NOT_STARTED · IN_PROGRESS · BLOCKED · IMPLEMENTED · TESTED · VERIFIED_IN_PRODUCTION. A task is VERIFIED_IN_PRODUCTION only after a production check against the deployed commit.

| ID | Work item | Files / systems | State | Evidence / acceptance still required |
|---|---|---|---|---|
| 0.1 | Verify repository and branch | GitHub | TESTED | Correct repo and `main`; starting HEAD was `b807819`. Latest application-code commits `df3f9304` (client-side PDF inspection) and `450443fd` (remove server PDF.js worker); latest report commit `6f8cb372`. |
| 0.2 | Production deployment matches main | Vercel | VERIFIED_IN_PRODUCTION | Latest READY deployment `dpl_CEdm9pWW4VXxyRZu2b4jSbdbq2uk` is on commit `7b019a2` and aliases `alnajaah-git.vercel.app`. It includes all current code changes; later main commits are documentation-only. Production HTTP smoke checks passed for `/`, `/lessons`, `/about`, `/contact`, `/privacy`, `/terms`, manifest, robots and sitemap (all 200); missing PDF returns 404; browser PDF worker asset (2,346,450 bytes), app JS, Supabase chunk and CSS all return 200. Vercel reports no runtime errors in the last 5 minutes. |
| 0.3 | Migration history and local source reconciliation | Supabase + `supabase/migrations` | IN_PROGRESS | Live: 44 applied migrations; local: 17 files; 13 exact version matches, 4 version mismatches, 27 applied versions without same-name local files. Latest migration `20261217204423_optimize_active_profile_rls_initplans` is applied and committed locally. No `db push`, reset, or migration-history rewrite. A clean isolated rebuild remains unverified. Supabase branch pricing was checked at $0.01344/hour; creating a branch requires user cost approval, so no branch was created. |
| 0.4 | Execution tracker and technical report | This file; `PROJECT_4_0_TECHNICAL_REPORT.md` | TESTED | Both documents committed; keep synchronized with each release. |
| 1.1 | Nine-subject curriculum data | `public.subjects`, `public.lessons` | IN_PROGRESS | Live: 9 active subjects, 84 lessons linked to active subjects (99 total lesson rows including inactive subjects). All 84 active lesson rows have non-empty content; 84 active lessons were structurally expanded and audited: 16 mathematics, 15 Islamic Education, 9 Arabic, 9 natural sciences, 8 physical sciences, 8 history/geography, 7 French, 6 civic education, 6 English. All have source labels, at least one example and three solved exercises; average explanation 902 characters, minimum 657; no duplicate normalized titles. Full 2026/2027 progression mapping and subject-specialist review remain; no YouTube links or structured objective/terminology fields exist. |
| 1.2 | Real BEM exam archive | `public.exam_papers`, Storage | BLOCKED | Live: 1 pending mathematics candidate (2024 label), 0 verified/published exam PDFs, 0 corrections. Actual PDF fetched (222,166 bytes, 2 pages) and SHA-256 recorded; year/material discrepancy and redistribution rights remain unverified. No synthetic exam files added. |
| 1.3 | Embedded PDF reader, byte ranges and worker packaging | `src/main.js`, `api/exam-pdf.js`, `vercel.json`, tests | IN_PROGRESS | Reader and HTTP Range support exist. The real external PDF proxy fetch returned HTTP 200 (222,166 bytes; PDF 1.6; two pages). The former server-side `?inspect=1` endpoint returned HTTP 415 due a missing worker. Server-side PDF.js was removed; current main inspects through the existing browser PDF.js runtime. Production still runs the older source-intake handler until deployment. Mobile/slow-network tests remain pending. |
| 1.4 | BEM source/rights/verification gate | `20261217203333_bem_exam_verification_workflow.sql` | IMPLEMENTED | Metadata, external-source intake, super-admin review/rejection queue and verified-only publication gate are implemented and applied. One real mathematics PDF candidate labelled 2024 is stored as `pending`, unpublished and super-admin-only. SHA-256 `90f350d745fe5efaaaefe9b8c43c9d0c3c1a7f77fd1bc330cd62f756383a2a00`, size 222166 bytes and 2 pages are recorded. Source path contains 2025, scanned PDF yielded no text, and redistribution rights are unverified; do not approve or publish. No correction or published exam exists. |
| 2.1 | AI provider streaming | `src/main.js`, `supabase/functions/ai-gateway/{index.ts,streaming.js}` | IN_PROGRESS | Real SSE reader/writer path exists. Added split-frame UTF-8, partial-stream, Anthropic completion and cancellation tests. AI Gateway Edge Function is ACTIVE version 30. No live authenticated provider-backed stream/abort test yet. |
| 2.2 | Multi-provider routing/fallback | `routing.js`, AI gateway | IN_PROGRESS | Task classification, provider prioritization, quota checks and 401/403 stop behavior exist. Routing regression tests added. Seven provider configs are enabled in DB, but their live connectivity was not re-tested in this run; real quota/fallback under concurrent traffic remains unverified. |
| 2.3 | Conversation UX, attachments and voice | `src/main.js` | IN_PROGRESS | Existing edit/copy/retry/stop/history/attachment/voice code is present. Dictation rebuilds the text from the current recognition result set rather than appending repeated interim segments; voice-note transcription uses resultIndex. Real-user browser verification of de-duplication and interruption persistence remains. |
| 3.1 | RLS, SECURITY DEFINER and Storage | Supabase | IN_PROGRESS | DB role tests: visitor cannot SELECT profiles; student sees 1, teacher sees 1, simulated institution admin sees only its tenant (2) and cannot update outside-tenant users, super-admin sees 4. Direct authenticated UPDATE on role/is_active/institution_id is not granted. Deactivated super-admin loses private voice-note/conversation access and contact-channel writes. All 26 SECURITY DEFINER functions have fixed search_path; 3 anon-callable helpers and 14 authenticated-callable functions; sensitive Vault/deletion/quota functions are service-role-only. Six auth-initplan warnings removed. Remaining: 45 multiple-permissive-policy findings, 8 unused-index notices, leaked-password protection disabled. PostgREST browser tests with separate accounts still needed. |
| 3.2 | User lifecycle and student deletion | Supabase + `src/main.js` | TESTED | Super-admin preview/deletion flow, privacy-safe retention and reversible account deactivation are present with automated coverage. No real account has been deleted; no five-role browser matrix yet. |
| 3.3 | Class-group integrity/lifecycle | Supabase migrations + app | TESTED | Uniqueness, audited create/deactivate/reactivate and active-profile checks exist; tests use rollback transactions. No production class-group cohort is available for full user testing. |
| 4.1 | Premium RTL visual system | `src/style.css` | IMPLEMENTED | Added navy/teal/gold foundation, improved surfaces and focus visibility, and reduced-motion handling. This is a foundation, not the complete page-by-page redesign or optional dark-mode toggle. |
| 5.1 | Diagnostic assessments, question bank and simulator | App + Supabase | NOT_STARTED | No question/assessment/attempt tables exist yet. Build only with reviewed questions and deterministic marking rules. |
| 6.1 | Adaptive mastery and personal study plans | App + Supabase | NOT_STARTED | Requires assessment evidence and per-skill attempt history. |
| 7.1 | Spaced revision/flashcards | App + Supabase | NOT_STARTED | Requires per-user review history and privacy-safe RLS. |
| 8.1 | Classroom, teacher and guardian spaces | App + Supabase | IN_PROGRESS | Existing class/teacher functions remain; full guardian space and moderation/notification coverage are not complete. |
| 9.1 | Super-admin analytics and quality dashboard | App + Supabase | IN_PROGRESS | Existing metrics/admin UI require role-based production verification and coverage for new learning features. |
| 10.1 | PWA/offline/performance | Build + browser | IN_PROGRESS | Manifest and offline registration exist; offline content correctness, private cache exclusion and update behavior need real device tests. |
| 10.2 | Accessibility and SEO | Build + browser | IN_PROGRESS | SEO build verification exists; full keyboard/screen-reader and private-route indexing audit remains. |
| 12.1 | Regression and release acceptance | GitHub Actions + Vercel + Supabase | IN_PROGRESS | Run `50153457170` on commit `71f87e1`: 66/66 Node tests, browser integration, production build, app-shell verification and source artifact all passed. Run `50155068585` on commit `1f54cea2bde652da5cefc2b6cb9e59c10b97d59` completed SUCCESS: 65/65 Node tests, 30/30 Playwright browser tests, dependency audit, production build, app-shell verification and source archive upload passed. Current main-head run `50155347424` on commit `e8cea451e051f88e1fdfec2be2b4e1818dcc3b78` is still in progress at refresh; it contains later documentation/data updates. Production deployment is blocked by Vercel quota. |

## Current release blockers
1. Vercel rejected the production deployment request due to its free-plan API deployment limit (>100/day); wait for quota reset or user-side plan/limit resolution. Do not alter billing automatically.
2. The production domain is still on commit `2055ab2`; it does not include the current PDF.js worker bundling configuration.
3. BEM archive remains empty (0 exams, 0 solutions); source rights and file uploads are external dependencies.
4. Migration source/history still has 4 version mismatches and 27 applied versions without same-name local files; clean isolated reconstruction is not yet proven.
5. No live provider-backed AI streaming/fallback test with an authenticated platform account was possible.
6. Full adaptive learning, simulator, question bank, spaced revision, guardian area and page-by-page redesign are not yet implemented.


## Additional security hardening (2026-12-17)
- Direct dev dependency advisories were fixed: Vite `6.4.1` → `6.4.6` (critical advisory) and PostCSS `8.5.6` → `8.5.35` (high advisory).
- Verified lockfile consistency with `git diff --exit-code` against fetched `main`, then ran `npm ci`, `npm audit --audit-level=high`, `npm test` and `npm run build`: audit 0 vulnerabilities; 69 tests and build passed in the sandbox. The latest CI after the client-side PDF migration passed 65 Node tests and 30 Playwright tests.
- CI now installs with `npm ci` and runs the high-severity audit gate.
- PDF.js inspection now runs client-side; the serverless PDF proxy no longer imports PDF.js. Production still awaits a new deployment.


## Live verification addendum — 2026-12-17 21:45 UTC
This addendum supersedes older deployment/runtime statements above where they conflict.

- Current main HEAD: `6db98f0b8edc3afa7bde510dcfde2b4fb89341f2`.
- Latest GitHub Actions run: `50156397494`, head `6db98f0`, conclusion `success`.
- Current READY production deployment: `dpl_CEdm9pWW4VXxyRZu2b4jSbdbq2uk`, alias `https://alnajaah-git.vercel.app`, deployed commit `7b019a2ac6dcd9d2e04cbdf93183458031d759bd`. Main has newer documentation-only commits; production includes the current application-code release.
- Live read-only database counts reconfirmed: 13 subject rows / 9 active; 99 lesson rows / 84 linked to active subjects; 1 exam_papers row; 4 AI conversations / 16 messages; 7 enabled provider configs. The single exam row is not a published, verified exam.
- Migration history query reconfirmed 44 applied versions, latest `20261217204423`.
- Vercel runtime error aggregation over 24h found one historical PDF inspection worker error on older deployment `dpl_CnC2sHHP7KDGJKdhjr1dkFXEvJ6e` at 20:44 UTC. The current production deployment is newer; no error/fatal runtime logs were returned for the most recent 30-minute query. Hobby retention does not permit a reliable wider runtime-log query.
- Supabase Security Advisor reconfirmed 3 anon-callable SECURITY DEFINER helper functions, 14 authenticated-callable SECURITY DEFINER functions, 2 RLS-enabled AI configuration tables with no policies (their access is intended to be restricted by grants), and 45 multiple-permissive-policy findings. No policy or privilege was changed during this verification.
- Supabase Health Advisor returned no findings. Performance Advisor still reports multiple-permissive-policy and unused-index notices; unused indexes were not dropped because workload history is limited.
- Live production HTTP browser inspection through the web viewer was unavailable in this session; prior production smoke-test evidence remains in the technical report. Do not claim new browser/device acceptance from this check.
- No database schema, data, secret, provider configuration, or production deployment was modified during this verification.


## Adaptive practice implementation — 2026-12-18

| Task | Status | Evidence |
|---|---|---|
| Additive practice schema (8 tables) | TESTED | Supabase migration `20261218084046_add_adaptive_practice_and_spaced_review` applied; all 8 tables confirmed present |
| RLS on practice, attempts, mastery, study plans and review cards | VERIFIED | Live `pg_policies` query returned 9 expected policies |
| Answer-key isolation | VERIFIED | `has_table_privilege`: authenticated=false, anon=false, service_role=true |
| Attempt submission authorization | VERIFIED | anon execute=false; authenticated execute=true; function independently requires active student profile |
| Objective grading / manual review distinction | TESTED | Unit assertions and server-side RPC; only MCQ/true-false auto-scored |
| Evidence-based skill profile | TESTED | Aggregated evidence count, score and confidence stored per student/subject/skill |
| Adaptive study recommendations | IMPLEMENTED | Low-performing skills generate pending study plan items; completion is server-authorized |
| Spaced review | TESTED | SM-2-style ease/interval/repetition schedule and grade validation |
| Super-admin content authoring/review | TESTED | Server RPCs require active super-admin; draft-to-publish requires a source |
| Student/guest/admin workspace access | VERIFIED_IN_TESTS | Playwright covers guest, student and super-admin visibility |
| Browser unit tests | TESTED | 72/72 passed |
| Browser E2E tests | TESTED | 33/33 passed |
| Production build | TESTED | Vite + SEO generation/verification succeeded |
| Live student attempt with a real user account | BLOCKED | No dedicated test student account was created or used; avoid writing test data into real student records |
| Verified curriculum question/card content | BLOCKED | No questions or cards were seeded; official source validation and editorial review required |

Do not mark the practice feature fully verified in production until an approved question and review card are entered, and a dedicated test student completes a real attempt and review cycle.


## Database hardening follow-up — 2026-12-18

| Task | Status | Evidence |
|---|---|---|
| Split question/review content SELECT policies from write policies | TESTED | Supabase migration `20261218085724_refine_practice_rls_and_fk_indexes`; 8 explicit scoped policies verified live |
| Index all newly added foreign-key paths | TESTED | 14 FK indexes confirmed in `pg_indexes`; Security/Performance Advisor no longer reports unindexed FKs for the new practice tables |
| Cache auth/role helpers in practice RLS | TESTED | Supabase migration `20261218085806_optimize_practice_rls_initplans`; Advisor no longer reports `auth_rls_initplan` for practice tables |
| Avoid duplicate permissive SELECT policies in practice content | VERIFIED | Performance Advisor total remains 45 for pre-existing tables; no practice/review-card findings remain |
| Final unit suite after hardening | TESTED | 74 passed, 0 failed |
| Preview E2E suite | TESTED | 33 passed, 0 failed |
| Production build | TESTED | Passed; 9 active subjects, 78 published lessons, 0 published BEM PDF pages |

The practice code is still on the draft feature branch and preview deployment. The main production application has not been changed by this PR yet.


## Execution update — 2026-12-19

| ID | Task | Status | Evidence / test | Commit | Notes |
|---|---|---|---|---|---|
| 4.0-RV-01 | Restore repository and inspect current state | TESTED | Fresh sandbox at HEAD 241bf09; npm ci completed, 0 audit vulnerabilities | pending | Feature branch feature/success-4-teacher-review |
| 4.0-RV-02 | Add written-answer grading schema and RPC | IMPLEMENTED | Live columns, functions and grants verified in Supabase | pending | Applied live; migration files restored into repository |
| 4.0-RV-03 | Scope teacher review to assigned students | TESTED | RLS uses can_review_student_practice; anon execute false, authenticated execute true | pending | No active class groups exist for a real assignment test |
| 4.0-RV-04 | Teacher review queue UI | TESTED | Focused Playwright teacher-role test passed | pending | UI hidden for non-reviewer roles; server RLS/RPC enforce access |
| 4.0-RV-05 | Regression suite | TESTED | 77 unit tests passed; 34 E2E tests passed | pending | Browser tests use mocked roles, not a real teacher/student session |
| 4.0-RV-06 | Production build | TESTED | Build passed; 9 active subjects; 78 public lesson pages | pending | JSON-LD and robots output valid |
| 4.0-RV-07 | Verify public versus tenant lesson indexing | TESTED | 78 global published + 6 tenant-private published | — | Six tenant-private lessons are correctly excluded from public SEO |
| 4.0-RV-08 | Complete verified BEM PDF archive | BLOCKED | One pending unpublished record; zero published PDF pages | — | Source and rights are unverified; do not publish it |
| 4.0-RV-09 | Live teacher assignment validation | BLOCKED | No active class groups found | — | Requires legitimate teacher/student membership data |
| 4.0-RV-10 | Deploy current branch | VERIFIED_IN_PRODUCTION | Vercel deployment dpl_4yP93BzP9cYRq3VQBgMwqYg1KX8J READY; production HTTP/browser smoke passed | d4f2c82415f032da0c7a401b6ff8a156ce8d64d9 | Production alias https://alnajaah-git.vercel.app |


## Production verification — 2026-12-19

- GitHub feature branch: feature/success-4-teacher-review; commit 71ae82dea62680bfad309a2a40092062879e7f2f.
- Vercel preview: dpl_J1nxH9HYdVu8TG6XgHv9wMdbBCqa — READY.
- Vercel production: dpl_5Na9TtwJFsB7zRDXq7HYAYJrtfrx — READY; alias https://alnajaah-git.vercel.app.
- Production HTTP checks: /, /practice and /sitemap.xml returned 200.
- Production browser check at 390x844: home loaded, AI composer and quick navigation present, practice route loaded, teacher-review panel exists but remains hidden for guest, zero page errors.
- Full local verification: 76 unit tests passed; 34 Playwright E2E tests passed; production build and SEO verifier passed.
- Remaining release blockers: verified BEM PDF files (currently zero published); live assigned teacher/student test data (no active class groups); live model-provider credentials and streaming/fallback check; cross-role RLS tests with separate live accounts; backup/restore drill.


## Final verification update — 2026-12-19

| ID | Task | Status | Evidence / test | Commit | Notes |
|---|---|---|---|---|---|
| 4.0-RV-11 | Prevent grading before submission | VERIFIED_IN_PRODUCTION | Migration 20261219110000 applied; RPC rejects attempts not in needs_review; teacher queue filters needs_review | d4f2c82415f032da0c7a401b6ff8a156ce8d64d9 | Prevents review of drafts/in-progress attempts |
| 4.0-RV-12 | Latest production release after review guard | VERIFIED_IN_PRODUCTION | dpl_4yP93BzP9cYRq3VQBgMwqYg1KX8J READY; /, /practice, /sitemap.xml HTTP 200; browser 390x844 no page errors | d4f2c82415f032da0c7a401b6ff8a156ce8d64d9 | Alias https://alnajaah-git.vercel.app |
| 4.0-RV-13 | GitHub Actions validation | TESTED | Run 50475387915 (run 573) completed success; install, audit, syntax, smoke, browser, build, app-shell verification all passed | d4f2c82415f032da0c7a401b6ff8a156ce8d64d9 | GitHub Actions run URL: https://github.com/yacinetajer-ai/alnajaah/actions/runs/50475387915 |
| 4.0-RV-14 | Live AI provider validation | BLOCKED | 7 providers enabled and last_status healthy, but last_tested_at dates are Dec 12–16 | — | Requires authenticated super-admin live test; do not claim current provider health |
| 4.0-RV-15 | Real teacher/student authorization test | BLOCKED | No active class groups found | — | Requires real class membership records |
