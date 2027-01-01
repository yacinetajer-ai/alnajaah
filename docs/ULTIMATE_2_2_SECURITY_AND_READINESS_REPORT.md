# Alnajaah Ultimate 2.2 — Security & Readiness Report

**Inspection date:** 2027-01-01  
**Repository:** `yacinetajer-ai/alnajaah`  
**PR:** #8 — Open / Draft / not merged  
**Branch:** `feature/alnajaah-ultimate-2.0`  
**Latest implementation commit at report creation:** `4f58d13ad37ec9aecbceefe2f265ee10748224c6`  
**Production changes:** none  
**Production deployment/promotion:** none

> الحالة هنا تفصل بين ما ثبت فعلياً، وما أضيف إلى المصدر ولم يُختبر بعد، وما لا يزال يتطلب صلاحيات أو بيئة اختبار مستقلة. لا يمثل هذا التقرير اعتماداً أمنياً نهائياً.

## 1. Executive status

- PR #8 remains open, Draft, and unmerged.
- The previously pending run `53193784002` completed successfully on `9f3f22f413c4ac8ed208fbfa3dc330045710d075`: Validate, PostgreSQL 16 security, PostgreSQL 17 security all succeeded. Browser integration tests are a step inside Validate and succeeded.
- Seven check runs were visible on SHA `9f3f22f...`: the three checks from run `53193779590`, the three checks from run `53193784002`, and Vercel Preview Comments. All reported success. The comments check is not evidence of deployment readiness.
- Ultimate 2.2 added commits after that run. Latest SHA at report creation is `4f58d13...`; it has a Vercel Preview deployment queued, and no new GitHub Validate/PostgreSQL run was yet visible for that SHA. Do not transfer the earlier CI success to this new commit.
- Vercel deployment `dpl_5ddqHawxJivrEfMmTEMz4HY1deJu` is a Preview for `4f58d13...`, currently QUEUED (not READY at inspection time). URL: https://alnajaah-g3udzshkb-yacinetajer-8675.vercel.app

## 2. Implemented Security & Integrity Center source

Added:
- `src/security-center.js`
- A mount point in `index.html`
- Initialization from `src/main.js`
- `tests/security-center.test.mjs`

The center is placed in the existing super-admin dashboard. It:
- Hides the mount point unless the active profile is marked `super_admin`.
- Independently calls the existing server-side `is_super_admin()` RPC before rendering data.
- Reads only three existing admin RPCs: `get_practice_inventory_dashboard()`, `get_practice_factory_admin_metrics()`, and `get_admin_usage_metrics()`.
- Labels unavailable feeds explicitly instead of inventing values: Supabase Advisor, historical scan log, GitHub check runs/branch protection, Vercel telemetry, cross-role synthetic tests, and remediation history.
- Has no action controls for account blocking, role changes, RLS/Auth changes, deletion, or deployment.

**Limit:** this is a read-only in-app first iteration, not a complete cross-system security console. The existing RPCs expose only their existing metric payloads. There is no persisted security finding/run store, no server-side GitHub/Vercel collector, and no full Advisor feed available to the browser. Those sources remain explicitly unavailable. The new source and tests have not yet passed CI on the new head at report time.

## 3. Live Supabase security snapshot (read-only)

The Supabase Security Issues API currently reports:
- `anon_security_definer_function_executable`: warning, 6 functions.
- `authenticated_security_definer_function_executable`: warning, 70 functions.
- `auth_leaked_password_protection`: warning, 1 finding — disabled.
- `rls_enabled_no_policy`: informational, 13 tables. This is not automatically a vulnerability; tables may intentionally be service-role-only, but grants and every access path must be verified.

Previously observed catalog totals:
- 96 public SECURITY DEFINER functions.
- 47 public tables with RLS enabled; 0 public tables with RLS disabled.
- 60 public RLS policies.
- Supabase migration history: 60 migrations, latest observed version `20261224072848`.

No production grants, policies, Auth settings, schema, migrations, data, Storage, or secrets were changed.

## 4. SECURITY DEFINER review — remaining work

The live catalog query retrieved signatures, argument types, result types, ACLs, owners, search_path settings, and full definitions for the 96 public SECURITY DEFINER functions. The prior targeted semantic review covered a selected set of high-impact admin, review, group, metrics, and Vault helpers.

**The requested manual, line-by-line review of all 96 functions is not complete.** A catalog inventory and lint warnings are not substitutes for semantic review. In particular, the 6 anon-executable entries include identity helpers and trigger-returning functions; trigger-only functions must be distinguished from PostgREST-callable RPCs. Do not revoke EXECUTE based only on the linter warning.

No new production exploit was confirmed in this pass, but no global no-risk conclusion is justified. Required next step: review each definition in bounded batches, record the exact authorization and tenant-scope proof, then add targeted negative tests before proposing any ACL migration.

## 5. Role authorization and negative tests

Existing repository tests include:
- `tests/active-profile-rls.test.mjs`
- `tests/practice-session-security.test.mjs`
- `tests/class-group-management.test.mjs`
- PostgreSQL integration SQL under `tests/postgres/`

The prior successful PostgreSQL 16/17 jobs exercised practice-session ownership, assigned-question constraints, idempotent submission, concurrency, free-tier quota fencing, and question-review lifecycle.

The new security-center test checks source-level super-admin gating, server-side `is_super_admin()` confirmation, read-only RPC usage, and dashboard mounting.

**Not yet proven:** the complete requested runtime matrix for anon/student/teacher/institution_admin/super_admin across cross-user reads/writes, cross-institution UUID tampering, forged institution_id, direct RPC/REST bypass, unpublished question access, class-group ownership, and cross-user session/exam access. Existing tests do not establish every requested cell. No synthetic multi-user Supabase test environment was available in this pass; production was not used for negative role testing.

## 6. Leaked password protection

Current Supabase security findings confirm that leaked-password protection is disabled. It was not enabled.

Owner action:
1. Open the Supabase project dashboard.
2. Go to **Authentication → Settings → Password Security** (labels can vary).
3. Enable **Leaked Password Protection** and save.
4. Test rejection of a known compromised password during sign-up and password change.
5. Test acceptance of a strong non-compromised password and verify the user-facing error does not expose sensitive data.
6. Re-run the Supabase Security Advisor and confirm the warning is gone.

## 7. GitHub main branch protection

The connected GitHub integration again returned HTTP 403 for `GET /branches/main/protection` (Resource not accessible by integration). This is an access limitation, not proof that protection is disabled. Do not attempt to bypass it.

Owner configuration to verify manually:
- Require pull requests before merge.
- Require successful checks: `validate`, `PostgreSQL 16 security`, `PostgreSQL 17 security`.
- Require approvals and dismiss stale approvals after new pushes.
- Block force pushes and branch deletion.
- Restrict bypass permissions.
- Ensure the checks above are attached to the latest commit/merge candidate.

## 8. Smart Question Factory and worker

Source and existing tests show:
- Question creation is draft-first; publication is routed through review functions.
- The question review path checks lesson review scope; question variants are constrained to preserve the original learning objective/subject/lesson/skill/difficulty and use a prompt similarity threshold.
- Practice session creation/submission is server-session based, with ownership and assigned-question checks, bounded payloads, duplicate-answer checks, and idempotent completion.
- Inventory scheduling is pure selection/planning logic in the client library; the worker is a separately guarded Edge Function.
- Prior live provider snapshot: 18 provider config records, 3 enabled, 0 verified free-qualified, and 0 enabled providers with verified free qualification plus remaining quota.
- No provider was enabled, no paid model was called, and Scheduler was not activated.

Still needed: a full worker lifecycle review, synthetic duplicate/subject/lesson binding tests, full role-negative publication tests, and a separately provisioned test environment before running Scheduler/Worker integration.

## 9. Current changes and CI gate

Changes made on the development branch:
- `src/security-center.js` — read-only security center first iteration.
- `src/main.js` — initialization and account-role lifecycle wiring.
- `index.html` — super-admin dashboard mount point.
- `tests/security-center.test.mjs` — source-level regression checks.
- This report.

The latest commit at report creation is `4f58d13ad37ec9aecbceefe2f265ee10748224c6`. Run `53193784002` is successful only for its own SHA `9f3f22f...`. CI must run again on the latest head before these changes can be considered validated.

## 10. Open risks and owner decisions

1. Manual review of all 96 function definitions and a complete per-function evidence matrix.
2. Full synthetic runtime role matrix across all 12 attack classes and positive cases.
3. Extend the Security Center with a server-side, least-privilege collector and persisted findings/run history. Do not expose service-role credentials to the browser.
4. Enable leaked password protection manually, then verify.
5. Confirm main branch protection in GitHub UI or with an integration authorized for the branch-protection read endpoint.
6. Provide a separate, non-production Supabase test project if the full multi-user integration suite needs real Supabase Auth/PostgREST behavior.
7. Wait for GitHub CI and Vercel Preview readiness on the newest SHA.

No production action, migration, merge, or promotion was performed.

## 11. Follow-up verification — 2027-01-01 (after the initial report)

This section supersedes the stale CI and Preview statements in sections 1 and 9.

- Verified PR #8 head: `3de02e04e20bf695fbf88d0526c64750b2c5da0c`; PR remains **open / Draft / unmerged**.
- GitHub Actions run `53199533213` completed with conclusion **success** on that exact SHA.
- Its three jobs all completed successfully:
  - `validate`: dependency audit, JavaScript syntax, inventory worker TypeScript checks, smoke tests, Browser integration tests, production build, and built-app-shell verification.
  - `PostgreSQL 16 security`: all listed migration and security/concurrency/quota/review lifecycle steps passed.
  - `PostgreSQL 17 security`: same listed integration/security steps passed.
- Vercel Preview for the same SHA is **READY**: https://alnajaah-hrcknasl2-yacinetajer-8675.vercel.app
- The successful Vercel Preview Comments check is not used as deployment evidence; the READY state above came from the deployment record itself.

### Additional live SECURITY DEFINER inspection

A read-only catalog query confirmed 96 public SECURITY DEFINER functions. The six anon-executable findings were inspected by full definition and ACL:

- `current_institution_id()`, `current_profile_role()`, and `is_super_admin()` return values derived from `auth.uid()` and an active profile; with an anonymous request, `auth.uid()` is null and these return null/false-like results. They remain callable by anon and are still lint findings.
- `ensure_class_group_owner_before_update()`, `sync_class_group_owner_membership()`, and `transfer_disabled_profile_class_groups()` are trigger-returning functions, not ordinary data-returning RPCs. Their direct EXECUTE ACLs are still broader than ideal; their trigger invocation context and function ACL design require a migration-reviewed correction, not an ad hoc production change.
- The review also identified authenticated-callable SECURITY DEFINER functions whose authorization is delegated to helper functions such as `can_review_practice_lesson()` or `can_manage_class_group()`. Their scope checks must be evaluated from the helper definitions and role semantics, not by counting textual occurrences of `auth.uid()` or `is_super_admin()`.

This was a targeted inspection, **not** completion of the requested line-by-line review of all 96 definitions. No EXECUTE grants, function definitions, policies, or production settings were changed.

### Live Supabase security findings reconfirmed

The Security Issues and Advisor reads continue to report:
- 6 anon-executable SECURITY DEFINER functions.
- 70 authenticated-executable SECURITY DEFINER functions.
- Leaked-password protection disabled.
- 13 RLS-enabled tables without policies. These may be service-role-only, but table grants and all exposed access paths still require verification.

The 13 tables include provider configuration and user provider keys, practice answer keys, inventory jobs/worker records, practice sessions/answers/questions, and student question exposure records. No access was attempted using production user credentials and no production changes were made.

### Remaining completion gates

- Full manual semantic review and per-function authorization evidence for all 96 definitions remains incomplete.
- Full runtime positive/negative matrix for anon, student, teacher, institution_admin, and super_admin remains incomplete; the passing CI suites are not equivalent to that complete matrix.
- Branch-protection state remains unverified because the GitHub integration's protection endpoint returned 403.
- Leaked-password protection still requires owner action in Supabase Dashboard.
- The Security & Integrity Center remains a read-only first iteration and does not yet collect or persist findings from GitHub, Vercel, or Supabase Advisor.

**Safety reaffirmed:** no Production deployment/promotion, PR merge, Supabase production migration, schema/data/Auth/Storage/RLS/ACL change, AI provider activation, paid AI call, or Scheduler activation was performed.
