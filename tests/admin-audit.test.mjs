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


test('class-group SECURITY DEFINER helpers deny deactivated accounts', async () => {
  const migration = await readFile(new URL('../supabase/migrations/20261217202555_require_active_profile_for_class_group_access.sql', import.meta.url), 'utf8');
  assert.match(migration, /JOIN public\.profiles p ON p\.id = auth\.uid\(\)/);
  assert.equal((migration.match(/p\.is_active = true/g) || []).length, 2);
  assert.match(migration, /REVOKE ALL ON FUNCTION public\.can_manage_class_group\(uuid\) FROM PUBLIC, anon/);
  assert.match(migration, /REVOKE ALL ON FUNCTION public\.is_class_group_member\(uuid\) FROM PUBLIC, anon/);
});


test('student deletion is visible in the role-filtered super-admin list', async () => {
  const main = await readFile(new URL('../src/main.js', import.meta.url), 'utf8');
  const start = main.indexOf('function renderAdminRoleUsers()');
  const end = main.indexOf('async function showAdminUserDetail', start);
  assert.ok(start >= 0 && end > start);
  const renderer = main.slice(start, end);
  assert.match(renderer, /role==='student'\?'<button[^']*data-delete-student=/);
  assert.match(main, /profile\?\.role!=='super_admin'\)return toast\('حذف حسابات التلاميذ متاح للمسؤول الأعلى فقط'\)/);
});


test('role-filtered user management exposes reversible deactivation without deleting data', async () => {
  const main = await readFile(new URL('../src/main.js', import.meta.url), 'utf8');
  const start = main.indexOf('function renderAdminRoleUsers()');
  const end = main.indexOf('async function showAdminUserDetail', start);
  const renderer = main.slice(start, end);
  assert.match(renderer, /data-toggle-user=/);
  assert.match(renderer, /data-active=/);
  assert.match(main, /p_is_active:nextActive/);
  assert.match(main, /تم تعطيل الحساب/);
  assert.match(main, /تم تفعيل الحساب/);
});
