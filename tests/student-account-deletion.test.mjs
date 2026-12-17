import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [app, edge, fkMigration, vaultMigration] = await Promise.all([
  readFile(new URL('../src/main.js', import.meta.url), 'utf8'),
  readFile(new URL('../supabase/functions/username-login/index.ts', import.meta.url), 'utf8'),
  readFile(new URL('../supabase/migrations/20261217202134_safe_student_account_deletion_support.sql', import.meta.url), 'utf8'),
  readFile(new URL('../supabase/migrations/20261217202518_delete_orphaned_student_vault_secrets.sql', import.meta.url), 'utf8')
]);

test('only super-admin can preview and permanently delete student accounts', () => {
  assert.match(app, /data-delete-student/);
  assert.match(app, /admin_delete_student_preview/);
  assert.match(app, /admin_delete_student/);
  assert.match(app, /اكتب اسم المستخدم تماماً/);
  assert.match(edge, /actorProfile\?\.role!==\"super_admin\"/);
  assert.match(edge, /admin_student_deletion_data/);
  assert.match(edge, /confirm_username/);
  assert.match(edge, /admin\.auth\.admin\.deleteUser\(targetId\)/);
});

test('student deletion preserves and anonymizes classroom messages', () => {
  assert.match(fkMigration, /ALTER COLUMN sender_id DROP NOT NULL/);
  assert.match(fkMigration, /ON DELETE SET NULL/);
  assert.match(app, /مستخدم محذوف/);
  assert.match(edge, /class_messages_anonymized/);
});

test('student deletion removes personal Vault secrets and private voice notes', () => {
  assert.match(vaultMigration, /personal_secret_ids/);
  assert.match(vaultMigration, /DELETE FROM vault\.secrets/);
  assert.match(vaultMigration, /GRANT EXECUTE ON FUNCTION public\.admin_delete_vault_secrets\(uuid\[\]\) TO service_role/);
  assert.match(edge, /admin_delete_vault_secrets/);
  assert.match(edge, /storage\.from\("ai-voice-notes"\)\.remove/);
  assert.match(edge, /admin_student_deleted/);
});
