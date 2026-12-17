import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [passwordFunction, auditMigration, rlsMigration] = await Promise.all([
  readFile(new URL('../supabase/functions/username-login/index.ts', import.meta.url), 'utf8'),
  readFile(new URL('../supabase/migrations/20261217200708_protect_audit_log_integrity.sql', import.meta.url), 'utf8'),
  readFile(new URL('../supabase/migrations/20261217201523_optimize_rls_policies_and_fk_indexes.sql', import.meta.url), 'utf8')
]);

test('privileged password reset appends a non-secret audit event', () => {
  assert.match(passwordFunction, /action:"admin_password_reset"/);
  assert.match(passwordFunction, /actor_id:actor\.id/);
  assert.match(passwordFunction, /entity_id:targetId/);
  assert.match(passwordFunction, /details:\{method:"temporary_password"\}/);
  assert.doesNotMatch(passwordFunction, /details:\{[^}]*temporaryPassword/);
});

test('audit-log writes are server-controlled', () => {
  assert.match(auditMigration, /REVOKE ALL ON public\.audit_logs FROM anon/);
  assert.match(auditMigration, /REVOKE INSERT, UPDATE, DELETE, TRUNCATE/);
  assert.match(auditMigration, /DROP POLICY IF EXISTS "authenticated append audit"/);
});

test('RLS policies cache caller identity and FK indexes exist', () => {
  assert.match(rlsMigration, /replace\(v_using,'auth\.uid\(\)','\(select auth\.uid\(\)\)'\)/);
  assert.match(rlsMigration, /idx_ai_conversation_messages_user_id/);
  assert.match(rlsMigration, /idx_ai_provider_configs_created_by/);
  assert.match(rlsMigration, /idx_class_groups_subject_id/);
  assert.match(rlsMigration, /idx_class_groups_teacher_id/);
  assert.match(rlsMigration, /idx_class_messages_sender_id/);
});
