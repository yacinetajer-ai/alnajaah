# Production status — 2026-12-17

## Repository and deployment
- GitHub repository: `yacinetajer-ai/alnajaah`
- Branch: `main`
- Vercel project: `alnajaah-git`
- Stable production hostname: https://alnajaah-git.vercel.app
- Latest verified production deployment: READY, deployment `dpl_CEdm9pWW4VXxyRZu2b4jSbdbq2uk`, commit `7b019a2ac6dcd9d2e04cbdf93183458031d759bd`, alias `alnajaah-git.vercel.app`. It contains the current code; later commits on main are documentation-only.
- The manual deployment API was rate-limited with HTTP 402, but the GitHub/Vercel integration subsequently deployed main automatically.
- Production smoke checks: `/`, `/lessons`, `/about`, `/contact`, `/privacy`, `/terms`, manifest, robots and sitemap all returned HTTP 200; missing PDF path returned 404. Browser worker asset returned HTTP 200 (2,346,450 bytes), and main JS, Supabase JS and CSS assets returned HTTP 200.
- Vercel runtime error query for the last 5 minutes after the new deployment: no runtime errors found. The historical PDF.js fake-worker error belonged to the older deployment.
- The separate hostname `alnajaah.vercel.app` belongs to an older Vercel project; use `alnajaah-git.vercel.app`.

## Supabase database
Project ref: `znmlvcgtjnafnzditbhn`

| Resource | Current records / state |
|---|---:|
| Active curriculum subjects | 9 |
| Total lesson records | 99 |
| Published lessons under active subjects | 84 |
| Publicly readable lessons as anon | 78 |
| Preserved lessons under inactive subjects, unpublished | 15 |
| Exam records | 1 pending candidate (not verified/published) |
| Published exam papers | 0 |
| Institutions | 1 |
| Profiles | 4 (2 students, 1 teacher, 1 super-admin) |
| Class groups / members / messages | 0 / 0 / 0 |
| Storage objects | 2 (private AI voice notes) |
| Announcements | 1 |
| AI provider configurations | 18 (7 enabled, 11 disabled) |

The active curriculum remains restricted to nine subjects: Arabic, mathematics, French, English, natural and life sciences, physical sciences and technology, history and geography, Islamic education, and civic education. The 15 lessons attached to inactive subjects (IT, arts, music, Amazigh) were unpublished, not deleted, and remain recoverable.

### Curriculum quality audit
- All 84 published lessons attached to active subjects have a non-empty source label.
- Minimum detailed-content length: 657 characters; average: 902 characters.
- Every active lesson has exactly one example and exactly three exercises.
- All active lessons have a specified term; no duplicate normalized lesson titles were found within the same subject.
- No active lesson currently has a YouTube URL.
- Distribution: Mathematics 16; Islamic Education 15; Arabic 9; Natural Sciences 9; Physical Sciences & Technology 8; History & Geography 8; French 7; Civic Education 6; English 6.
- Eight existing French/English lessons were expanded and five new language lessons were added (2 English, 3 French); mathematics, natural-science and physical-science lessons were also expanded. See `docs/curriculum/content-audit-2026-12-17.md` for source-by-source detail.
- Several Ministry annual plans are dated 2018 and ONPS textbook references include 2022/2023 editions. These are useful official sources but do not certify full alignment with the 2026/2027 progression; subject-specialist review remains outstanding.
- These are structural checks, not a scientific review by subject specialists or proof of complete alignment with the latest annual progression.

## AI assistant and model routing
- `ai-gateway`: ACTIVE, version 30; deployed files `index.ts`, `streaming.js`, `routing.js` match the repository.
- `username-login`: ACTIVE, version 9.
- `username-register`: ACTIVE, version 6.
- Server normalizes provider streams into SSE/ReadableStream; the browser renders deltas as they arrive, supports AbortController stop, and retains partial answers with a partial/interrupted marker.
- Routing classifies vision, coding, math, writing, and general tasks; vision-capable models are prioritized, then provider priority is applied.
- 429/5xx and quota exhaustion can fall through to another enabled provider with bounded backoff; 401/403 is surfaced as an authentication failure and does not silently hop to another key.
- The 7 enabled provider configurations were last marked healthy, but all have a last-test timestamp older than 24 hours at this audit. The admin UI now labels these as historical results rather than currently healthy. No fresh live request was run for each provider because no separate authenticated test session or disposable test key was available.
- Saved conversations, message copy/edit/retry controls, stop generation, and Arabic voice dictation/voice notes remain in the client. Static and unit tests cover stream normalization and routing; live provider throughput/latency tests remain pending.

## Exam archive and PDF
- `exam_papers` currently contains **1 pending mathematics candidate labelled 2024**, 0 published exams, and 0 correction files. The record is not official/published and is visible only to the super-admin.
- The internal PDF.js reader remains the default preview path and supports page navigation, zoom, fit, text search when the PDF has text, and optional download.
- Migration `20261217203333_bem_exam_verification_workflow` adds source URL, rights note, verification status, official marker, verification timestamp, SHA-256, byte size, and page counts.
- The super-admin can import a ZIP, inspect PDFs, and send records to a review queue. Approval requires a separate rights confirmation; only verified official BEM records can be published.
- A same-origin proxy was added for a strict allowlist of education-source domains, with HTTPS/host checks, redirect validation, byte-range forwarding, PDF signature checks, and PDF.js metadata inspection.
- The candidate PDF was fetched through the production same-origin proxy: 222,166 bytes, PDF 1.6, two pages. SHA-256 is recorded as `90f350d745fe5efaaaefe9b8c43c9d0c3c1a7f77fd1bc330cd62f756383a2a00`; the metadata arrays now match the fetched file.
- The source URL path contains `/2025/` while the candidate record is labelled 2024; XMP metadata indicates a 2024-06-04 date and creator `ency-education.com`, but PDF text extraction returned no text (scanned pages). The year and subject have not been independently confirmed by visual page review.
- The host `onec-dz.net` is not an official government domain and explicit republication rights are not established. The candidate remains `verification_status=pending`, `is_official=false`, `is_published=false`; do not treat it as a verified/public exam.
- PDF inspection has moved client-side: the browser uses the existing PDF.js module and Vite-bundled worker. The serverless `api/exam-pdf.js` now only proxies allowlisted PDF bytes and HTTP Range; it no longer imports PDF.js. The worker asset was verified on production with HTTP 200.

## Database migrations
- Supabase reports 51 applied migrations (live check: 2026-12-19).
- Repository contains 24 local migration files: 20 exact version matches, 4 historical version mismatches, and 27 applied historical migrations still without a matching local file. The written-answer review guard now uses the exact applied version 20261219101644.
- The mismatch is documented in `docs/database/migration-reconciliation-2026-12-17.md`.
- Do not run `supabase db push`, reset, or rewrite migration history until the remaining historical migrations are recovered or a separately tested baseline is prepared.

## Security and role checks
- Two migrations were applied to require active profiles in class-group access and personal-data RLS policies.
- Verified in rollback-only database tests: visitor cannot select profiles; student and teacher see their own profile only; a simulated institution admin sees only same-institution profiles; super-admin sees all four profiles.
- Authenticated has no table-wide UPDATE grant on profiles and cannot directly update `role`, `is_active`, or `institution_id`; only the permitted name column is updatable.
- A deactivated super-admin sees zero private voice notes and zero own AI conversations and cannot update contact channels.
- A deactivated teacher loses class-group management and membership checks.
- Group-name normalization and invite-code uniqueness reject duplicates; students can join an active group and are rejected from inactive groups.
- Account deletion preview and role-filtered super-admin delete control are implemented; no real account was deleted. Reversible account deactivation is also exposed in the role-filtered admin list.
- Storage: `learning-assets` is public but currently empty; `class-chat-files` is private and empty; `ai-voice-notes` is private and has two objects.
- Security Advisor still reports 3 anon-callable identity helper functions used by public policies, 14 authenticated SECURITY DEFINER functions, 2 RLS-enabled service-role-only AI tables without policies, and 45 multiple-permissive-policy warnings. A new migration converted the 6 active-profile `auth_rls_initplan` policies to initplan-safe expressions; those 6 warnings disappeared. Performance Advisor still reports 45 multiple-permissive-policy warnings and 8 unused indexes. The three anon helpers were not revoked because doing so without policy redesign would break public reads.
- Supabase Auth leaked-password protection remains disabled and could not be changed through the available project tools.

## Current release blockers
1. Resolve the candidate's year/material discrepancy and establish official provenance and redistribution rights; then add genuine BEM papers and corrections. Current count: 1 pending candidate, 0 verified/published papers, 0 corrections.
2. Run actual PDF reader rendering/printing/HTTP Range tests on this scanned candidate across phone and desktop; the worker and proxy are deployed, but a real visual reader acceptance run is still outstanding.
3. Perform fresh live connection tests for all enabled AI providers using a dedicated authenticated test session; no model should be considered freshly tested based only on stored status.
4. Complete Playwright/real-browser role tests with independent visitor, student, teacher, institution-admin, and super-admin sessions. There is no real institution-admin account and no real class group in the database.
5. Complete subject-specialist review of the 84 active lessons and add verified learning-video links.
6. Continue migration-history reconciliation; never use `db push` while 27 applied migrations lack matching local files.

Do not describe the platform as a complete national BEM archive or nationally launch-ready until these blockers have been cleared.


## Dependency security and CI
- Vite updated to 6.4.6 and PostCSS to 8.5.35 after npm audit identified one critical and one high advisory. Latest `npm audit --audit-level=high`: 0 vulnerabilities.
- GitHub Actions now uses `npm ci` and enforces the high/critical dependency audit gate.
- Latest CI for implementation commit `1f54cea2` passed 65/65 Node tests, 30 Playwright tests, dependency audit, production build, app-shell checks and source artifact upload.


## Success 5.1 — resumable learning assessment (prepared, not applied)
- Live schema inventory on 2026-12-19: 30 public tables, 274 columns, 141 constraints, 93 indexes, 57 RLS policies, 30/30 tables with RLS, 35 public functions (all SECURITY DEFINER), and 1 public trigger.
- practice_attempts currently has in_progress status, but no learning-stage context or expiry metadata. practice_attempt_answers has nullable response but no answer revision/saved timestamp. Existing RPC submits a complete attempt atomically; it does not persist an unsent draft.
- Prepared additive migration 20261219153000_add_resumable_learning_assessments.sql adds learning-stage context and optimistic answer revisions, with owner-checked start_learning_stage_attempt, save_learning_stage_answer, and idempotent finalize_learning_stage_attempt RPCs. It also revokes nonessential TRUNCATE/REFERENCES/TRIGGER grants from browser roles on attempt tables.
- Client integration in src/learning-paths.js uses the resumable RPCs when available and retains the old submit-at-once path on deployments where the migration is not yet installed. It restores active drafts, serializes per-question saves, handles version conflicts, and locks submitted attempts.
- Migration is not applied to production. No database schema or privilege change was made during this preparation. Live SQL execution against an isolated Postgres/Supabase branch remains required before this migration can be approved for production.
- The new source test checks migration safety/guards; local Node suite passed 85/85 and source JavaScript syntax checks passed. Browser E2E was updated but awaits GitHub Actions; no local Playwright browser run was possible because the source artifact contains no node_modules and package downloads were unavailable in this environment.
- Current bank: 9 internal drafts (1 per active subject), 0 published. Exam archive: 1 pending candidate, 0 verified official papers, 0 published corrections.
- Current production still grants TRUNCATE, REFERENCES, and TRIGGER on practice_attempts and practice_attempt_answers to anon and authenticated at the PostgreSQL privilege layer, although direct INSERT/UPDATE/DELETE are denied and RLS policies restrict reads. A revoke is prepared in the new migration but has not been applied.


## CI checkpoint — 2026-12-19 (commit 496fbfce)
- GitHub Actions run 50503868426 passed: 38/38 Playwright browser tests, npm audit, syntax, smoke, production build, app-shell verification and source artifact upload.
- Vercel preview READY: https://alnajaah-nzxpzrpni-yacinetajer-8675.vercel.app; HTTP 200 on /, /learn, /practice.
- Playwright simulates the new RPCs. The production database migration remains unapplied, so autosave is not yet live against the actual Supabase database.


## Latest 5.1 verification — 2026-12-19
- Functional commit 60467fa6: CI run 50504265526 success, including 38/38 Playwright tests after the queued-autosave race fix.
- Schema snapshot commit e1a3f4ca: CI run 50504401745 success, including 38/38 Playwright tests and all build checks.
- Read-only full catalog snapshot: docs/database/schema-snapshot-2026-12-19.md.
- Vercel preview for e1a3f4ca READY at https://alnajaah-pu1t3d0sp-yacinetajer-8675.vercel.app; HTTP 200 on /, /learn, /practice.
- The resumable assessment migration remains unapplied; Playwright uses RPC mocks and does not constitute a live database integration test.


## Final 5.1 checkpoint — 2026-12-19
- Last functional commit: 60467fa6c654031cc038b46bb7739cbc0aa06b7a (queued autosave race fix).
- Full read-only catalog snapshot: docs/database/schema-snapshot-2026-12-19.md (30 tables, 274 columns, 141 constraints, 93 indexes, 57 RLS policies, 35 functions, 1 trigger).
- GitHub Actions run 50504627614 passed on commit f1790c4a9b5ef562bb056e0eeb3c2df3deffad38: 38/38 Playwright and all audit/build steps passed.
- Vercel preview READY: https://alnajaah-kyk4ybkly-yacinetajer-8675.vercel.app; HTTP 200 on /, /learn, /practice.
- Migration remains unapplied; autosave RPC behavior is mocked in Playwright, not live-tested against Supabase.
