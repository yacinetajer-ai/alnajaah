# Alnajaah 4.0 — Execution Tracker

Last refreshed: 2026-12-17 20:49 UTC  
Repository: `yacinetajer-ai/alnajaah` · branch: `main`  
Latest report commit: `f1272c45a776c4ce1ecfc4e0d6167b55a9947539`  
Supabase: `znmlvcgtjnafnzditbhn` · Vercel project: `alnajaah-git`

**State definitions:** NOT_STARTED · IN_PROGRESS · BLOCKED · IMPLEMENTED · TESTED · VERIFIED_IN_PRODUCTION. A task is VERIFIED_IN_PRODUCTION only after a production check against the deployed commit.

| ID | Work item | Files / systems | State | Evidence / acceptance still required |
|---|---|---|---|---|
| 0.1 | Verify repository and branch | GitHub | TESTED | Correct repo and `main`; starting HEAD was `b807819`. Latest code commit `b01a823`; latest documentation commit `596897a`. |
| 0.2 | Production deployment matches main | Vercel | BLOCKED | Latest READY production deployment is still `dpl_CnC2sHHP7KDGJKdhjr1dkFXEvJ6e` from commit `2055ab2`, not current main. Manual production deployment was rejected with HTTP 402: Vercel free-plan API deployment quota exceeded (>100/day), retry-after 86400 seconds. Do not retry before quota reset. |
| 0.3 | Migration history and local source reconciliation | Supabase + `supabase/migrations` | IN_PROGRESS | Live: 44 applied migrations; local: 17 files; 13 exact version matches, 4 version mismatches, 27 applied versions without same-name local files. Latest migration `20261217204423_optimize_active_profile_rls_initplans` is applied and committed locally. No `db push`, reset, or migration-history rewrite. A clean isolated rebuild remains unverified. |
| 0.4 | Execution tracker and technical report | This file; `PROJECT_4_0_TECHNICAL_REPORT.md` | TESTED | Both documents committed; keep synchronized with each release. |
| 1.1 | Nine-subject curriculum data | `public.subjects`, `public.lessons` | IN_PROGRESS | Live: 9 active subjects, 84 lessons linked to active subjects (99 total lesson rows including inactive subjects). All 84 active lesson rows have non-empty content; scientific review, curriculum mapping and duplication audit remain. |
| 1.2 | Real BEM exam archive | `public.exam_papers`, Storage | BLOCKED | Live exam records: 0; verified exam PDFs: 0; corrections: 0. Need legally reusable, verified original PDFs and an authenticated upload route. No synthetic exam files added. |
| 1.3 | Embedded PDF reader, byte ranges and worker packaging | `src/main.js`, `api/exam-pdf.js`, `vercel.json`, tests | IN_PROGRESS | Reader and HTTP Range support exist. Current main includes `includeFiles` for `pdf.worker.mjs`; regression test added. Production still runs an older deployment without that setting; real-PDF mobile/slow-network test awaits a lawful PDF and a new deployment. |
| 1.4 | BEM source/rights/verification gate | `20261217203333_bem_exam_verification_workflow.sql` | IMPLEMENTED | Metadata and super-admin verification/rejection gate are applied; no end-to-end real file verification possible while archive is empty. |
| 2.1 | AI provider streaming | `src/main.js`, `supabase/functions/ai-gateway/{index.ts,streaming.js}` | IN_PROGRESS | Real SSE reader/writer path exists. Added split-frame UTF-8, partial-stream, Anthropic completion and cancellation tests. AI Gateway Edge Function is ACTIVE version 30. No live authenticated provider-backed stream/abort test yet. |
| 2.2 | Multi-provider routing/fallback | `routing.js`, AI gateway | IN_PROGRESS | Task classification, provider prioritization, quota checks and 401/403 stop behavior exist. Routing regression tests added. Seven provider configs are enabled in DB, but their live connectivity was not re-tested in this run; real quota/fallback under concurrent traffic remains unverified. |
| 2.3 | Conversation UX, attachments and voice | `src/main.js` | IN_PROGRESS | Existing edit/copy/retry/stop/history/attachment/voice code is present. Need real-user browser verification, especially voice de-duplication and interruption persistence. |
| 3.1 | RLS, SECURITY DEFINER and Storage | Supabase | IN_PROGRESS | DB role tests: student sees 1 profile, teacher sees 1, super-admin sees 4; anon SELECT on profiles is denied. Security Advisor: 3 anon-callable helper SECURITY DEFINER functions, 14 authenticated-callable functions, 2 RLS/no-policy secret tables (service-role-only SELECT). Six auth-initplan warnings removed. Remaining: 45 multiple-permissive-policy findings, 8 unused-index notices, leaked-password protection disabled. PostgREST browser tests with separate accounts still needed. |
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
| 12.1 | Regression and release acceptance | GitHub Actions + Vercel + Supabase | IN_PROGRESS | Run `50153457170` on commit `71f87e1`: 66/66 Node tests, browser integration, production build, app-shell verification and source artifact all passed. Run `50153905472` on commit `b01a823b1515429d2c73523f8e67f265b40cde2b` completed SUCCESS: 68/68 Node tests, 30 Playwright browser tests, production build, app-shell verification and source artifact upload all passed. This run predates only subsequent documentation commits. Production deployment is blocked by Vercel quota. |

## Current release blockers
1. Vercel rejected the production deployment request due to its free-plan API deployment limit (>100/day); wait for quota reset or user-side plan/limit resolution. Do not alter billing automatically.
2. The production domain is still on commit `2055ab2`; it does not include the current PDF.js worker bundling configuration.
3. BEM archive remains empty (0 exams, 0 solutions); source rights and file uploads are external dependencies.
4. Migration source/history still has 4 version mismatches and 27 applied versions without same-name local files; clean isolated reconstruction is not yet proven.
5. No live provider-backed AI streaming/fallback test with an authenticated platform account was possible.
6. Full adaptive learning, simulator, question bank, spaced revision, guardian area and page-by-page redesign are not yet implemented.
