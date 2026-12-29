# Alnajaah ChatGPT MCP integration

## Scope

This integration belongs to the existing Alnajaah application and its existing Supabase project
(`znmlvcgtjnafnzditbhn`). It must not create a second educational database.

The administrator-facing tools are intended to operate on all application data tables in the
Alnajaah database, including lessons, subjects, exam papers, users' profiles, classrooms,
practice inventory, question families, attempts, study plans, announcements, and audit records.
The integration must not reach unrelated Supabase projects owned by the account.

## Security boundary

- Every request must be authenticated as a real Alnajaah user.
- Every administrative operation must re-check `public.profiles.role = 'super_admin'`
  and `is_active = true` on the server. A client-supplied role or user metadata is never trusted.
- Keep Supabase service-role credentials server-side only. Never include them in a plugin archive,
  browser bundle, source control, logs, or tool output.
- Do not expose password hashes, refresh tokens, OAuth secrets, MFA recovery codes, Vault secrets,
  storage signing keys, or other authentication/cryptographic internals through generic database
  browsing.
- Respect existing RLS for student, teacher, and institution-scoped workflows. The administrator
  connector must not weaken or replace existing RLS policies.
- Record actor, action, entity, timestamp, and a redacted summary in `public.audit_logs`.
- Use allowlisted tables and explicit CRUD operations. Do not expose arbitrary SQL execution.
- Require a separate confirmation step for destructive operations, bulk changes, user suspension,
  role changes, and deletion. Support dry-run/preview for bulk operations.
- Apply pagination, row limits, request-size limits, rate limits, and idempotency keys to writes.

## Planned MCP tool groups

1. Platform overview: health, counts, schemas/tables, subjects, institutions, and configuration
   summaries (never secret values).
2. Curriculum: search/list/create/update/publish/archive lessons and manage subject ordering.
3. BEM archive: search/list/create/update/verify/publish exam papers and their solution metadata.
4. Practice: inspect question families and inventory, review questions, and inspect practice runs.
5. Users and classes: search users, inspect profiles, manage class groups and membership within
   explicit role/scope checks.
6. Learning analytics: progress, mastery, study plans, attempts, and aggregate reports.
7. Communications: announcements, class messages, and notifications with scoped permissions.
8. Audit: search and export redacted audit events.

## Database scope

The live project currently exposes application schemas including `public` and `private`, plus
Supabase-managed schemas such as `auth`, `storage`, `vault`, `realtime`, and `net`.
"Access to all databases" is interpreted as broad administrative access to the Alnajaah
application's business data, not unrestricted access to credential stores or Supabase internals.
Private allowlists and bootstrap codes must not be returned as ordinary content. The plugin must
not connect to other projects such as CleaningFlow or FitCoach.

## Hosting and connection prerequisites

The current repository is a Vite static application hosted on Vercel. A verified remote MCP
endpoint and a supported OAuth connection are prerequisites before a ChatGPT plugin can be
connected. A website URL alone is not an MCP endpoint. The Sites MCP skill/backend is not present
in the currently available toolset, so no Site, OAuth provider, or canonical cloud plugin may be
claimed as created until a supported hosting/connection path is available and verified.

## Verification gates

- Unit tests for authentication, role checks, schema/table allowlists, pagination, and audit events.
- Negative tests for student, teacher, institution-admin, inactive, expired, and missing-token users.
- Integration tests proving reads and writes target only the Alnajaah project.
- Tests proving secrets and Supabase-managed credential tables are not exposed.
- Preview deployment verification before any production promotion.
- No production migration, RLS change, production promotion, or PR merge as part of initial setup.
