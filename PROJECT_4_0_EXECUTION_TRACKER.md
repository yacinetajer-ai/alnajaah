# Alnajaah 4.0 — Execution Tracker

Last refreshed: 2026-12-17 20:39 UTC  
Repository: `yacinetajer-ai/alnajaah` · branch: `main`  
Supabase: `znmlvcgtjnafnzditbhn` · Vercel project: `alnajaah-git`

**State definitions:** NOT_STARTED · IN_PROGRESS · BLOCKED · IMPLEMENTED · TESTED · VERIFIED_IN_PRODUCTION. A task is VERIFIED_IN_PRODUCTION only after a production check against the deployed commit.

| ID | Work item | Files / systems | State | Evidence / acceptance still required |
|---|---|---|---|---|
| 0.1 | Verify current repository and branch | GitHub | TESTED | Repo exists, default branch `main`; HEAD at start of this run: `b8078190f10ac8ff2918ffedaf9655308e4d836e`. |
| 0.2 | Verify production deployment is current | Vercel | IN_PROGRESS | Latest inspected READY deployment was built from `86714a95`, behind repository HEAD. Recheck after current Actions run and subsequent pushes. |
| 0.3 | Reconcile migration history and local source | Supabase + `supabase/migrations` | IN_PROGRESS | Live migration inventory includes `20261217203333_bem_exam_verification_workflow`; enumerate local files, compare all versions/checksums and validate clean rebuild before baseline changes. |
| 0.4 | Maintain execution tracker and technical report | This file; `PROJECT_4_0_TECHNICAL_REPORT.md` | IN_PROGRESS | Tracker created; technical report to be maintained alongside implementation. |
| 1.1 | Lessons and curriculum data integrity | `public.subjects`, `public.lessons` | IN_PROGRESS | Live count: 9 active subjects and 99 lessons. Review curriculum alignment, duplicates, lesson quality and approvals. |
| 1.2 | Exam archive content | `public.exam_papers`, Storage | BLOCKED | Live count is 0. No real PDFs can be claimed as added. Need source files with verified redistribution rights and an authenticated upload route. |
| 1.3 | Embedded PDF reader and HTTP Range | `src/main.js`, `api/exam-pdf.js`, browser tests | IMPLEMENTED | Prior commit chain contains reader/range work. Must re-run production browser tests against real PDFs; archive currently empty. |
| 1.4 | BEM source, rights and PDF verification gate | `supabase/migrations/20261217203333_bem_exam_verification_workflow.sql`, Edge/API ingestion | IMPLEMENTED | Schema requires file metadata and super-admin verification; test end-to-end with a lawful real PDF before publication. |
| 2.1 | Real AI streaming path | `src/main.js`, `supabase/functions/ai-gateway/index.ts`, `streaming.js` | IMPLEMENTED | Client consumes SSE with a reader; Edge Function returns provider-normalized SSE. Must verify provider-backed stream, abort, partial/error semantics and conversation persistence in production. |
| 2.2 | AI provider routing and fallback | `routing.js`, AI gateway, provider registry | IN_PROGRESS | Task classifier and provider prioritization exist; monthly quota and 401/403 stop behavior exist. Validate retry semantics, quota races, partial-stream failure, per-provider status and real model connectivity. |
| 2.3 | AI conversation UX, attachments and voice | `src/main.js` | IN_PROGRESS | Verify stop/retry/edit/copy/history/attachments and speech de-duplication on browser with a real account. |
| 3.1 | RLS and SECURITY DEFINER review | Supabase | IN_PROGRESS | Advisor currently reports 3 anon-callable helper functions, 14 authenticated-callable SECURITY DEFINER functions, and 2 RLS/no-policy AI secret tables. Review grants and function bodies in context; do not revoke helper grants blindly because policies call them. |
| 3.2 | Account lifecycle and admin controls | Supabase + `src/main.js` | IMPLEMENTED | Recent commits add audited student deletion and reversible deactivation. Require role-separated API/RLS tests and production UI verification. |
| 3.3 | Class-group integrity and lifecycle | Supabase migrations | IMPLEMENTED | Recent migrations cover uniqueness, lifecycle audit and reactivation; run tenant/role isolation tests. |
| 4.1 | Premium RTL/mobile-first redesign | `src/style.css`, `src/main.js` | NOT_STARTED | Existing CSS still has legacy green/Cairo styling; compare against requested navy/teal/gold system, then implement without losing existing behavior. |
| 5.1 | Diagnostic tests, question bank and simulator | App + Supabase | NOT_STARTED | Inspect current schema and functionality before adding new structures; build validated item provenance and deterministic marking. |
| 6.1 | Adaptive skills and personal study plan | App + Supabase | NOT_STARTED | Requires trusted question metadata and learner attempts; avoid claiming mastery from one response. |
| 7.1 | Spaced revision and flashcards | App + Supabase | NOT_STARTED | Implement only with per-user progress, review scheduling and privacy-safe RLS. |
| 8.1 | Classroom, teacher and guardian spaces | App + Supabase | IN_PROGRESS | Existing classroom and teacher features exist; guardian features and full moderation/notification coverage need verification. |
| 9.1 | Super-admin analytics and quality dashboard | App + Supabase | IN_PROGRESS | Existing admin/AI metrics exist; verify actual counts, access control, and data minimization. |
| 10.1 | PWA, offline and performance | Build + browser | NOT_STARTED | Verify manifest/service worker/cache policy and test stale-version update plus private-data exclusion. |
| 10.2 | Accessibility and SEO | Build + browser | IN_PROGRESS | SEO build scripts exist; run output checks, keyboard/screen-reader review and protect private routes from indexing. |
| 12.1 | Full regression and production acceptance | GitHub Actions + Vercel + Supabase | IN_PROGRESS | Current GitHub Actions run for HEAD: `50152144597`; syntax and smoke checks passed, browser integration currently running at last observation. |
 
## Release blockers
1. The BEM archive contains **zero** exam records, and therefore zero verified exam PDFs/corrections.
2. The latest observed Vercel production build was not yet on repository HEAD at the time of inspection.
3. Supabase security findings need contextual review and role-separated tests; advisor warnings alone are not proof of exploitability.
4. No live provider-backed streaming/abort/fallback test has yet been recorded in this run.
5. Migration source/history parity and clean-database reconstruction remain unverified.
