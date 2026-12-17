# Alnajaah 4.0 — Execution Tracker

Last refreshed: 2026-12-17 20:52 UTC  
Repository: `yacinetajer-ai/alnajaah` · branch: `main`  
Latest report commit: `85adaecd3cda28374342c9afc3204a18e5fb6776`  
Supabase: `znmlvcgtjnafnzditbhn` · Vercel project: `alnajaah-git`

**State definitions:** NOT_STARTED · IN_PROGRESS · BLOCKED · IMPLEMENTED · TESTED · VERIFIED_IN_PRODUCTION. A task is VERIFIED_IN_PRODUCTION only after a production check against the deployed commit.

| ID | Work item | Files / systems | State | Evidence / acceptance still required |
|---|---|---|---|---|
| 0.1 | Verify repository and branch | GitHub | TESTED | Correct repo and `main`; starting HEAD was `b807819`. Latest code commit `bafb0cdc`; latest report commit `85adaecd`. |
| 0.2 | Production deployment matches main | Vercel | BLOCKED | Latest READY production deployment is still `dpl_CnC2sHHP7KDGJKdhjr1dkFXEvJ6e` from commit `2055ab2`, not current main. Manual production deployment was rejected with HTTP 402: Vercel free-plan API deployment quota exceeded (>100/day), retry-after 86400 seconds. Do not retry before quota reset. |
| 0.3 | Migration history and local source reconciliation | Supabase + `supabase/migrations` | IN_PROGRESS | Live: 44 applied migrations; local: 17 files; 13 exact version matches, 4 version mismatches, 27 applied versions without same-name local files. Latest migration `20261217204423_optimize_active_profile_rls_initplans` is applied and committed locally. No `db push`, reset, or migration-history rewrite. A clean isolated rebuild remains unverified. Supabase branch pricing was checked at $0.01344/hour; creating a branch requires user cost approval, so no branch was created. |
| 0.4 | Execution tracker and technical report | This file; `PROJECT_4_0_TECHNICAL_REPORT.md` | TESTED | Both documents committed; keep synchronized with each release. |
| 1.1 | Nine-subject curriculum data | `public.subjects`, `public.lessons` | IN_PROGRESS | Live: 9 active subjects, 84 lessons linked to active subjects (99 total lesson rows including inactive subjects). All 84 active lesson rows have non-empty content; scientific review and curriculum mapping remain; a normalized duplicate-title audit found no duplicates. |
| 1.2 | Real BEM exam archive | `public.exam_papers`, Storage | BLOCKED | Live exam records: 0; verified exam PDFs: 0; corrections: 0. Need legally reusable, verified original PDFs and an authenticated upload route. No synthetic exam files added. |
| 1.3 | Embedded PDF reader, byte ranges and worker packaging | `src/main.js`, `api/exam-pdf.js`, `vercel.json`, tests | IN_PROGRESS | Reader and HTTP Range support exist. Current main includes `includeFiles` for `pdf.worker.mjs`; regression test added. Production inspection of a real external PDF returned HTTP 415 because the worker was missing; Runtime Logs confirmed the cause. The fix is in main but production still runs an older deployment. Mobile/slow-network testing awaits a lawful PDF and deployment. |
| 1.4 | BEM source/rights/verification gate | `20261217203333_bem_exam_verification_workflow.sql` | IMPLEMENTED | Metadata, external-source intake, super-admin review/rejection queue and verified-only publication gate are implemented and applied. Archive remains empty; a 2024 mathematics source candidate is not added because republication rights are unverified. |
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
| 12.1 | Regression and release acceptance | GitHub Actions + Vercel + Supabase | IN_PROGRESS | Run `50153457170` on commit `71f87e1`: 66/66 Node tests, browser integration, production build, app-shell verification and source artifact all passed. Run `50153905472` on commit `b01a823b1515429d2c73523f8e67f265b40cde2b` completed SUCCESS: 68/68 Node tests, 30 Playwright browser tests, production build, app-shell verification and source artifact upload all passed. Run `50154121709` on commit `6104909` also passed after stale-health UI coverage. Later code and migration changes are being checked by current main-head run `50154545996`, still in progress at refresh. Production deployment is blocked by Vercel quota. |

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
