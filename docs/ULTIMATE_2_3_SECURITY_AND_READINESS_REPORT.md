# Alnajaah Ultimate 2.3 — Security & Readiness Report

**Inspection date:** 2027-01-01  
**Repository:** `yacinetajer-ai/alnajaah`  
**Branch:** `feature/alnajaah-ultimate-2.0`  
**PR:** [#8](https://github.com/yacinetajer-ai/alnajaah/pull/8) — Open / Draft / unmerged  
**Inspected head:** `ea4fe56207965dccb69482536c2b877ffba2771e`  
**Latest CI:** [Run 53201660617](https://github.com/yacinetajer-ai/alnajaah/actions/runs/53201660617) — success on the inspected head  
**Preview:** https://alnajaah-hid2f5str-yacinetajer-8675.vercel.app — READY for the inspected head

> **Scope and truthfulness:** this is a read-only live catalog/source review plus CI/Preview verification. It is not a completed 96-function semantic audit or a completed five-role runtime penetration test. No production schema, data, Auth, RLS, Storage, secrets, provider configuration, Scheduler, or deployment target was modified.

## 1. Executive result

- PR #8 is still open, Draft, and not merged.
- The branch head advanced beyond the SHA supplied in the task. This report uses the live head `ea4fe562...`.
- GitHub Actions run `53201660617` completed successfully on that exact SHA. Its three jobs passed: `validate`, `PostgreSQL 16 security`, and `PostgreSQL 17 security`.
- The Validate job completed Browser integration tests, Production build, and built app shell verification successfully. PostgreSQL 16/17 jobs completed the existing RLS/ownership, concurrency, AI quota fencing, and inventory review lifecycle checks.
- Vercel Preview deployment `dpl_7Ncxb4w9KHG2gq4Ytd5EnoDcv3N1` is READY and tied to the same SHA. This is Preview, not Production.
- These checks validate existing automated suites. They do not prove the requested complete role matrix or the semantic safety of all 96 functions.

## 2. SECURITY DEFINER catalog — live inventory

A read-only catalog query against the connected Supabase project returned **96 public SECURITY DEFINER functions**. For each record, the query retrieved the identity signature, return type, owner, configured search_path, ACL, and trigger attachment count. The owner was `postgres` for the inspected functions.

The complete name/signature inventory is represented below. **Every row remains NOT_TESTED for the requested line-by-line semantic audit** unless explicitly identified as a trigger-returning function. Catalog metadata and lint counts are not evidence that authorization, tenant isolation, or input handling is safe.

| Function | Classification / review state |
|---|---|
| `admin_create_practice_question(jsonb)` | NOT_TESTED — semantic review required |
| `admin_create_question_variant(uuid,jsonb)` | NOT_TESTED — semantic review required |
| `admin_create_review_card(jsonb)` | NOT_TESTED — semantic review required |
| `admin_delete_vault_secrets(uuid[])` | NOT_TESTED — service_role-only ACL; inspect caller path |
| `admin_get_practice_question_for_review(uuid)` | NOT_TESTED — semantic review required |
| `admin_reject_bem_exam(uuid,text)` | NOT_TESTED — semantic review required |
| `admin_retry_practice_inventory_job(uuid)` | NOT_TESTED — semantic review required |
| `admin_review_practice_question(uuid,boolean)` | NOT_TESTED — semantic review required |
| `admin_review_practice_questions(uuid[],boolean)` | NOT_TESTED — delegated lesson-review scope; semantic review required |
| `admin_review_review_card(uuid,boolean)` | NOT_TESTED — semantic review required |
| `admin_set_ai_key_permission(uuid,boolean)` | NOT_TESTED — service_role-only ACL; inspect caller path |
| `admin_set_bem_exam_duration(uuid,integer)` | NOT_TESTED — semantic review required |
| `admin_set_profile(uuid,text,uuid,boolean)` | NOT_TESTED — high-impact role mutation; semantic review required |
| `admin_student_deletion_data(uuid)` | NOT_TESTED — service_role-only ACL; inspect caller path |
| `admin_update_practice_lesson_inventory_policy(uuid,integer,integer,integer)` | NOT_TESTED — semantic review required |
| `admin_update_practice_question(uuid,jsonb)` | NOT_TESTED — semantic review required |
| `admin_verify_bem_exam(uuid,boolean)` | NOT_TESTED — semantic review required |
| `ai_consume_provider_quota(uuid)` | NOT_TESTED — service_role-only ACL |
| `ai_create_provider_secret(text,text)` | NOT_TESTED — service_role-only ACL; Vault access |
| `ai_read_provider_secret(uuid)` | NOT_TESTED — service_role-only ACL; secret-returning |
| `ai_reserve_free_question_generation_quota(uuid,integer)` | NOT_TESTED — service_role-only ACL; empty search_path |
| `ai_update_provider_secret(uuid,text,text)` | NOT_TESTED — service_role-only ACL; Vault access |
| `assign_practice_question_family()` | TRIGGER-ONLY signature; attached trigger observed; body review pending |
| `attach_generated_practice_question(uuid,uuid,text,text)` | NOT_TESTED — semantic review required |
| `begin_practice_question_generation(uuid,uuid,text,integer,integer)` | NOT_TESTED — semantic review required |
| `bootstrap_profile()` | TRIGGER-ONLY signature; attached trigger observed; body review pending |
| `can_assist_class_group(uuid)` | NOT_TESTED — authorization helper; review caller and scope |
| `can_manage_class_group(uuid)` | NOT_TESTED — authorization helper; review caller and scope |
| `can_manage_institution(uuid)` | NOT_TESTED — service_role-only ACL |
| `can_review_practice_lesson(uuid)` | NOT_TESTED — authorization helper; review caller and scope |
| `can_review_student_practice(uuid)` | NOT_TESTED — authorization helper; review caller and scope |
| `cancel_class_group_join_request(uuid)` | NOT_TESTED — semantic review required |
| `capture_practice_inventory_dead_letter()` | TRIGGER-ONLY signature; attached trigger observed; body review pending |
| `claim_practice_inventory_jobs(integer)` | NOT_TESTED — service_role-only worker RPC |
| `close_practice_session_after_learning_attempt()` | TRIGGER-ONLY signature; attached trigger observed; body review pending |
| `complete_learning_stage_lesson(uuid)` | NOT_TESTED — semantic review required |
| `complete_practice_inventory_job(uuid,uuid,integer,text)` | NOT_TESTED — service_role-only worker RPC |
| `complete_study_plan_item(uuid)` | NOT_TESTED — semantic review required |
| `consume_superadmin_bootstrap(text)` | NOT_TESTED — service_role-only; bootstrap sensitive |
| `consume_username_auth_rate_limit(text,text,integer,integer)` | NOT_TESTED — service_role-only; rate-limit helper |
| `create_class_group(text,uuid,text)` | NOT_TESTED — semantic review required |
| `create_class_group_invite(uuid,integer,integer)` | NOT_TESTED — semantic review required |
| `create_managed_class_group(text,text,text,text,text,uuid,text)` | NOT_TESTED — semantic review required |
| `create_student_class_group(text,text,text,text,text,uuid,text)` | NOT_TESTED — semantic review required |
| `current_institution_id()` | NOT_TESTED — anon/authenticated callable identity helper |
| `current_profile_role()` | NOT_TESTED — anon/authenticated callable identity helper |
| `deactivate_class_group(uuid)` | NOT_TESTED — semantic review required |
| `enqueue_due_practice_inventory_jobs(integer)` | NOT_TESTED — service_role-only worker RPC |
| `ensure_class_group_owner_before_update()` | TRIGGER-ONLY signature; attached trigger observed; anon/authenticated ACL is broader than needed |
| `finalize_learning_stage_attempt(uuid)` | NOT_TESTED — semantic review required |
| `finish_practice_question_generation(uuid,text,integer,integer,text,text,text)` | NOT_TESTED — semantic review required |
| `get_admin_usage_metrics()` | NOT_TESTED — authenticated callable; body contains super_admin check |
| `get_learning_stage_session(uuid)` | NOT_TESTED — semantic review required |
| `get_practice_factory_admin_metrics()` | NOT_TESTED — authenticated callable; body contains active super_admin check |
| `get_practice_inventory_dashboard()` | NOT_TESTED — authenticated callable; body contains active super_admin check |
| `get_practice_questions_review_queue()` | NOT_TESTED — semantic review required |
| `guard_linked_practice_session_answer_write()` | TRIGGER-ONLY signature; attached trigger observed; body review pending |
| `institution_admin_assign_profile(uuid,text,boolean)` | NOT_TESTED — institution-scope authorization present in inspected definition |
| `is_class_group_member(uuid)` | NOT_TESTED — authorization helper; review caller and scope |
| `is_super_admin()` | NOT_TESTED — anon/authenticated callable; returns boolean derived from auth.uid() and active profile |
| `join_class_group(text)` | NOT_TESTED — semantic review required |
| `join_public_class_group(uuid)` | NOT_TESTED — semantic review required |
| `leave_class_group(uuid)` | NOT_TESTED — semantic review required |
| `list_class_group_invites(uuid)` | NOT_TESTED — semantic review required |
| `list_class_group_join_requests(uuid)` | NOT_TESTED — semantic review required |
| `list_class_group_members(uuid)` | NOT_TESTED — semantic review required |
| `list_public_class_groups()` | NOT_TESTED — semantic review required |
| `notify_class_group_message()` | TRIGGER-ONLY signature; attached trigger observed; body review pending |
| `practice_session_payload(uuid)` | NOT_TESTED — service_role-only ACL |
| `reactivate_class_group(uuid)` | NOT_TESTED — semantic review required |
| `record_practice_inventory_job_question(uuid,uuid,text,jsonb,jsonb,text,text)` | NOT_TESTED — service_role-only worker RPC |
| `remove_class_group_member(uuid,uuid)` | NOT_TESTED — semantic review required |
| `renew_practice_inventory_job_lease(uuid,uuid,integer)` | NOT_TESTED — service_role-only worker RPC |
| `report_class_group_content(uuid,text,text,uuid)` | NOT_TESTED — semantic review required |
| `request_class_group_join(uuid,text)` | NOT_TESTED — semantic review required |
| `review_class_group_join_request(uuid,boolean)` | NOT_TESTED — semantic review required |
| `review_class_group_report(uuid,text)` | NOT_TESTED — semantic review required |
| `review_practice_answer(uuid,numeric,text)` | NOT_TESTED — semantic review required |
| `review_practice_card(uuid,smallint)` | NOT_TESTED — semantic review required |
| `revoke_class_group_invite(uuid)` | NOT_TESTED — semantic review required |
| `save_bem_exam_session_answer(uuid,text,text,bigint)` | NOT_TESTED — semantic review required |
| `save_learning_stage_answer(uuid,uuid,jsonb,bigint)` | NOT_TESTED — semantic review required |
| `save_practice_session_answer(uuid,uuid,jsonb,bigint)` | NOT_TESTED — semantic review required |
| `set_class_group_member_role(uuid,uuid,text)` | NOT_TESTED — semantic review required |
| `start_bem_exam_session(uuid)` | NOT_TESTED — semantic review required |
| `start_learning_stage_attempt(uuid[],uuid)` | NOT_TESTED — service_role-only ACL |
| `start_learning_stage_session(uuid,integer)` | NOT_TESTED — semantic review required |
| `start_practice_session(uuid,uuid,text,integer,integer)` | NOT_TESTED — semantic review required |
| `submit_bem_exam_session(uuid)` | NOT_TESTED — semantic review required |
| `submit_practice_attempt(jsonb,text)` | NOT_TESTED — service_role-only ACL |
| `submit_practice_session(uuid,jsonb)` | NOT_TESTED — semantic review required |
| `sync_class_group_owner_membership()` | TRIGGER-ONLY signature; attached trigger observed; anon/authenticated ACL is broader than needed |
| `sync_practice_inventory_job_question_status()` | TRIGGER-ONLY signature; attached trigger observed; body review pending |
| `transfer_class_group_ownership(uuid,uuid)` | NOT_TESTED — semantic review required |
| `transfer_disabled_profile_class_groups()` | TRIGGER-ONLY signature; attached trigger observed; anon/authenticated ACL is broader than needed |
| `update_class_group_details(uuid,text,text,text,text,text,uuid)` | NOT_TESTED — semantic review required |

### Catalog conclusions and targeted source observations

- Catalog ACL snapshot: 6 functions are executable by `anon`; 70 by `authenticated`. These are exposure counts, not vulnerability counts.
- Three anon-callable identity helpers (`current_institution_id`, `current_profile_role`, `is_super_admin`) derive output from `auth.uid()` and an active profile. Anonymous calls therefore have no authenticated profile context; however, public EXECUTE should be reconsidered as least-privilege hardening.
- Three trigger-returning functions (`ensure_class_group_owner_before_update`, `sync_class_group_owner_membership`, `transfer_disabled_profile_class_groups`) have anon/authenticated EXECUTE in the ACL snapshot and are attached to triggers. Trigger-returning functions are not ordinary RPC functions callable as scalar/table RPCs, but their ACLs should be narrowed in a reviewed development migration. No production change was made.
- `admin_delete_vault_secrets`, `admin_set_ai_key_permission`, and `admin_student_deletion_data` were not granted to anon/authenticated in the inspected ACL snapshot; they are service_role-only (plus owner).
- The three Security Center metric RPC definitions each contain an independent active-super-admin check. `get_admin_usage_metrics` checks active profile and role; the other two explicitly check active `super_admin`.
- `institution_admin_assign_profile` checks the caller role and constrains the target to the caller's institution, but the full helper/tenant boundary audit remains pending.
- `admin_set_profile` and question mutation/review functions contain explicit super-admin checks in the inspected definitions. This is targeted evidence only, not a substitute for reviewing all overloads and call chains.
- Search paths are set on the inspected functions. One function (`ai_reserve_free_question_generation_quota`) has an empty search_path; its use of fully qualified object references and every referenced object must be checked during its semantic review.
- No SQL injection or exploitable tenant bypass is confirmed by this pass. No global no-risk conclusion is justified.

**Required next action:** review each definition and every helper it calls, including dynamic SQL, tenant ownership, input casts, row locking, return payloads, and EXECUTE grants. Add a separate migration proposal and negative tests for any confirmed issue; do not apply it to production.

## 3. EXECUTE privileges

| Caller | Current live catalog/linter evidence | Assessment |
|---|---|---|
| anon | 6 SECURITY DEFINER functions | 3 identity helpers return auth-context-derived values; 3 trigger-returning functions are not normal RPC entry points. All six still need explicit least-privilege review. |
| authenticated | 70 SECURITY DEFINER functions | Mixed user workflows, authorization helpers, and admin operations. Review each function's in-body role/ownership checks; the linter count alone does not establish a flaw. |
| service_role | Present on service/worker functions | Server-side trust boundary; verify service-role credentials never reach browser bundles. |
| public | No evidence of an additional blanket PUBLIC grant beyond catalog ACL expansion | Re-check all overloads and default ACLs before any grant change. |

Do not revoke EXECUTE globally. Recommended candidate hardening is to remove anon/authenticated grants from trigger-only functions and remove anon EXECUTE from identity helpers if no anonymous use case exists. This requires a development migration and trigger-regression tests first.

## 4. Five-role authorization matrix

**Runtime state: NOT_TESTED.** No independent Supabase test project with five synthetic identities was available. Production was not used for role or attack testing. Existing PostgreSQL CI runs use isolated Supabase-compatible test schemas and validate specific existing workflows, but they do not constitute the complete matrix below.

| Operation / attack class | anon | student | teacher | institution_admin | super_admin |
|---|---|---|---|---|---|
| Read own profile | NOT_TESTED | NOT_TESTED | NOT_TESTED | NOT_TESTED | NOT_TESTED |
| Read another user's profile | NOT_TESTED | NOT_TESTED | NOT_TESTED | NOT_TESTED | NOT_TESTED |
| Read own institution | NOT_TESTED | NOT_TESTED | NOT_TESTED | NOT_TESTED | NOT_TESTED |
| Read another institution | NOT_TESTED | NOT_TESTED | NOT_TESTED | NOT_TESTED | NOT_TESTED |
| Manage users / roles | NOT_TESTED | NOT_TESTED | NOT_TESTED | NOT_TESTED | NOT_TESTED |
| Create/edit lesson content | NOT_TESTED | NOT_TESTED | NOT_TESTED | NOT_TESTED | NOT_TESTED |
| Review/approve/reject questions | NOT_TESTED | NOT_TESTED | NOT_TESTED | NOT_TESTED | NOT_TESTED |
| Manage question inventory | NOT_TESTED | NOT_TESTED | NOT_TESTED | NOT_TESTED | NOT_TESTED |
| Read admin usage metrics | NOT_TESTED | NOT_TESTED | NOT_TESTED | NOT_TESTED | NOT_TESTED |
| Manage AI provider settings | NOT_TESTED | NOT_TESTED | NOT_TESTED | NOT_TESTED | NOT_TESTED |
| Access Security Center | NOT_TESTED | NOT_TESTED | NOT_TESTED | NOT_TESTED | NOT_TESTED |
| Direct admin RPC / REST bypass | NOT_TESTED | NOT_TESTED | NOT_TESTED | NOT_TESTED | NOT_TESTED |
| Tamper resource / institution UUID | NOT_TESTED | NOT_TESTED | NOT_TESTED | NOT_TESTED | NOT_TESTED |
| Access non-owned session / exam | NOT_TESTED | NOT_TESTED | NOT_TESTED | NOT_TESTED | NOT_TESTED |

The Security Center's current browser gate is not treated as an authorization boundary. Server-side RPC checks are present in the three metric functions, but runtime direct-RPC DENY tests for all five roles remain required.

## 5. Security Center review

Inspected source files: `src/security-center.js`, `src/main.js`, `index.html`, and `tests/security-center.test.mjs`.

**Verified in source:**
- UI mount is hidden unless the local profile appears to be an active super-admin; this is presentation gating only.
- Before loading metrics, the module calls `is_super_admin()` and requires a strict boolean `true`.
- Each of the three metric RPCs independently checks active super-admin authorization in its database definition.
- The module uses read RPCs only and has no insert/update/delete/upsert, Auth admin, migration, or deployment action.
- Source-level tests assert the gate, server RPC check, read-only invariant, and dashboard mount.

**Limitations:**
- No authenticated browser session was used to test each role against the Preview.
- No live RPC failure-injection test was run for permission denied, network failure, empty data, or no-data responses.
- Current UI distinguishes success/failure at the RPC level but does not yet expose all requested typed states (permission failure vs connection failure vs empty data) as separate, verified statuses.
- GitHub, Vercel, Advisor, historical findings, and remediation history are not live feeds in the browser; they must remain labelled unavailable.
- No persistent findings/scans store exists, and none was added to production.

## 6. RLS tables without policies

The live Supabase security issues endpoint reports 13 public tables with RLS enabled and no policies. A read-only catalog check confirmed each table currently has RLS enabled, zero policies, and table ACL grantees only `postgres` and `service_role` (no `anon` or `authenticated` table grants).

| Table | RLS | Policies | Table grantees | Preliminary result |
|---|---:|---:|---|---|
| ai_provider_configs | on | 0 | postgres, service_role | service-only; review SECURITY DEFINER paths |
| ai_user_provider_keys | on | 0 | postgres, service_role | service-only; review secret access paths |
| practice_answer_keys | on | 0 | postgres, service_role | service-only; review answer-return RPCs |
| practice_inventory_dead_letters | on | 0 | postgres, service_role | worker-only candidate |
| practice_inventory_job_questions | on | 0 | postgres, service_role | worker-only candidate |
| practice_inventory_jobs | on | 0 | postgres, service_role | worker-only candidate |
| practice_inventory_worker_runs | on | 0 | postgres, service_role | worker-only candidate |
| practice_lesson_inventory | on | 0 | postgres, service_role | worker/admin RPC access path review required |
| practice_question_families | on | 0 | postgres, service_role | review RPC access path |
| practice_session_answers | on | 0 | postgres, service_role | session RPC access path review required |
| practice_session_questions | on | 0 | postgres, service_role | session RPC access path review required |
| practice_sessions | on | 0 | postgres, service_role | session RPC access path review required |
| student_question_exposures | on | 0 | postgres, service_role | exposure tracking RPC access path review required |

This is consistent with an intentionally service-role-only table design, but it does not prove indirect access is safe. SECURITY DEFINER functions and views must be reviewed individually. No policies or grants were changed.

## 7. Leaked password protection

The current Supabase Security Issues endpoint still reports `auth_leaked_password_protection` as a warning. It is **disabled** and was not changed.

Owner action:
1. Open the Supabase project dashboard.
2. Go to **Authentication → Settings → Password Security** (labels may vary).
3. Enable **Leaked Password Protection** and save.
4. Test rejection of a known compromised password during sign-up and password change.
5. Test a strong non-compromised password.
6. Re-run Security Issues/Advisor and confirm the warning is gone.

## 8. GitHub main branch protection

- `GET /repos/yacinetajer-ai/alnajaah/branches/main/protection` returned HTTP 403: `Resource not accessible by integration`.
- Rulesets endpoint returned an empty list (`[]`) for the connected integration.
- These facts do **not** establish whether classic branch protection exists or is absent. Required checks, approval rules, force-push and deletion restrictions remain unverified.

Owner verification in GitHub Settings → Branches:
- Require PR before merge and the intended approval count.
- Require `validate`, `PostgreSQL 16 security`, and `PostgreSQL 17 security` checks.
- Dismiss stale approvals after new commits.
- Block force pushes and branch deletion.
- Restrict bypass permissions.

## 9. Smart Question Factory

- Existing PostgreSQL 16/17 CI passed the current inventory lifecycle, review, concurrency, and quota-fencing tests.
- The latest live provider snapshot in the previous audit showed 18 configurations, 3 enabled, and zero verified free-qualified providers with remaining quota. This pass did not enable providers or call external AI APIs.
- No paid provider was enabled and Scheduler/worker was not manually triggered.
- Full worker source/role audit, duplicate job replay against synthetic identities, and all provider quota edge cases remain open.
- Keep generation disabled for providers without verified free eligibility and available quota.

## 10. CI and Preview evidence

| Check | Evidence | Result |
|---|---|---|
| Validate | Run 53201660617, job 164749965768 | success |
| Browser integration tests | Validate step 10 | success |
| Production build | Validate step 11 | success |
| Built app shell verification | Validate step 12 | success |
| PostgreSQL 16 security | Run 53201660617, job 164749965764 | success |
| PostgreSQL 17 security | Run 53201660617, job 164749965556 | success |
| Vercel Preview | Deployment dpl_7Ncxb4w9KHG2gq4Ytd5EnoDcv3N1 | READY |

Run URL: https://github.com/yacinetajer-ai/alnajaah/actions/runs/53201660617  
Preview URL: https://alnajaah-hid2f5str-yacinetajer-8675.vercel.app

No role-authenticated Preview session tests were performed. READY means build/deployment readiness, not security certification.

## 11. Findings and owner actions

| ID | Severity | Finding | State / next action |
|---|---|---|---|
| A23-01 | High (unresolved assurance gap) | 96 SECURITY DEFINER functions not all semantically reviewed | Complete per-function definition and call-chain review; do not change production |
| A23-02 | High (unresolved assurance gap) | Five-role direct-RPC matrix not run on isolated Supabase Auth/PostgREST | Provision isolated test project and synthetic users |
| A23-03 | Medium | Three trigger-only functions retain anon/authenticated EXECUTE ACLs | Prepare and test least-privilege migration in dev; verify trigger behavior |
| A23-04 | Medium | Three identity helpers remain anon-callable | Decide whether anon EXECUTE is necessary; test removal in dev |
| A23-05 | Medium | Leaked Password Protection disabled | Owner enables in Supabase Dashboard and rechecks |
| A23-06 | Medium | Main branch protection cannot be read (403) | Owner verifies settings or grants read-only integration permission |
| A23-07 | Medium | Security Center has no typed failure taxonomy / external live feeds | Add only through trusted server-side collectors; no browser secrets |
| A23-08 | Medium | Indirect access paths to 13 no-policy tables not fully reviewed | Audit all views, RPCs, triggers and service-role callers |

## 12. What was and was not done

**Done and verified**
- Rechecked live PR and branch head.
- Rechecked latest CI run and all three jobs on the exact head.
- Rechecked Vercel Preview deployment on the exact head.
- Read live SECURITY DEFINER catalog metadata and definitions for targeted high-impact functions and the three Security Center RPCs.
- Rechecked 6 anon / 70 authenticated linter findings.
- Rechecked all 13 RLS-enabled/no-policy tables and their table grantees.
- Inspected Security Center source and its source-level tests.

**Done but not runtime-tested**
- Security Center role presentation gate and source-level regression assertions.
- Candidate least-privilege recommendations for trigger-only functions and anon identity helpers.

**Not done / NOT_TESTED**
- Manual semantic review of all 96 function bodies and all transitive helpers.
- Complete five-role positive/negative runtime matrix and direct RPC bypass tests.
- Live browser tests of Security Center under all five roles and injected RPC/network failures.
- Full indirect access audit for every view/function touching the 13 no-policy tables.
- Full Smart Question Factory worker adversarial replay tests.

**Requires owner / external environment**
- Enable leaked-password protection.
- Confirm main branch protection.
- Provide isolated Supabase test project with five synthetic identities and safe disposable fixtures if PostgREST/Auth role testing is required.

## 13. Release gate

Ultimate 2.3 is **not security-complete**. Do not merge PR #8 or treat the platform as security-certified until A23-01 and A23-02 are closed with evidence, the remaining findings are addressed or accepted explicitly, and the final CI/Preview checks are rerun on the final SHA. No production change was made in this pass.
