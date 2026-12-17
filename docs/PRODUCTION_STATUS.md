# Production status — 2026-12-17

## Repository and deployment
- GitHub repository: `yacinetajer-ai/alnajaah`
- Branch: `main`
- Vercel project: `alnajaah-git`
- Stable production hostname: https://alnajaah-git.vercel.app
- Latest verified production deployment at the time of this audit: READY, commit `2055ab2e56701c66854fda98cc80d9e9b03b44b4` (`Add regression tests for provider AI streaming`). A manual deployment of newer main was rejected by Vercel with HTTP 402: free-plan API deployment quota exceeded (>100/day), retry-after 86400 seconds. Do not retry before quota reset; production does not match current main.
- Vercel runtime error query for the last hour: no runtime errors found.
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
| Exam records | 1 pending candidate |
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
- Every active lesson has at least one example and three exercises.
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
- `exam_papers` currently contains **1 pending 2024 mathematics candidate**, 0 published exams, and 0 correction files. The record is not official/published and is visible only to the super-admin.
- The internal PDF.js reader remains the default preview path and supports page navigation, zoom, fit, text search when the PDF has text, and optional download.
- Migration `20261217203333_bem_exam_verification_workflow` adds source URL, rights note, verification status, official marker, verification timestamp, SHA-256, byte size, and page counts.
- The super-admin can import a ZIP, inspect PDFs, and send records to a review queue. Approval requires a separate rights confirmation; only verified official BEM records can be published.
- A same-origin proxy was added for a strict allowlist of education-source domains, with HTTPS/host checks, redirect validation, byte-range forwarding, PDF signature checks, and PDF.js metadata inspection.
- A real candidate was identified on `onec-dz.net`: the indexed PDF content carries the Ministry/ONEC heading and states BEM mathematics, session 2024, two pages, although the filename path contains 2025. It has not been added or published because the host is not an official government domain and explicit republication rights were not established.
- First production inspection of that external PDF failed because Vercel did not bundle the PDF.js worker. The worker is now explicitly listed in `vercel.json`, and a regression test covers the packaging configuration. A new deployment and live retest are blocked by the Vercel quota error. Do not count the candidate as an added or verified archive record yet.

## Database migrations
- Supabase reports 44 applied migrations.
- Repository contains 17 local migration files: 13 exact version matches, 4 historical version mismatches, and 27 applied historical migrations still without a matching local file.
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
1. Populate the BEM archive with genuine, rights-cleared PDF papers and corrections; the count is still zero.
2. Finish production retest of the PDF.js external inspection endpoint after the worker-bundling deployment.
3. Perform fresh live connection tests for all enabled AI providers using a dedicated test session; no model should be considered freshly tested based only on stored status.
4. Complete Playwright/real-browser role tests with independent visitor, student, teacher, institution-admin, and super-admin sessions. There is no real institution-admin account and no real class group in the database.
5. Complete subject-specialist review of the 84 active lessons and add verified learning-video links.
6. Continue migration-history reconciliation; never use `db push` while 27 applied migrations lack matching local files.

Do not describe the platform as a complete national BEM archive or nationally launch-ready until these blockers have been cleared.
