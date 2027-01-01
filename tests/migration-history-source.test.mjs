import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const migrationDir = join(root, 'supabase', 'migrations');
const files = readdirSync(migrationDir).filter((name) => name.endsWith('.sql')).sort();
const expectedRecovered = [
  '20261206142903_foundation_multitenant_platform.sql',
  '20261206142944_owner_bootstrap_and_tenant_boundaries.sql',
  '20261206143004_admin_profile_management_rpc.sql',
  '20261206143327_security_function_privileges_and_indexes.sql',
  '20261206144602_protect_root_super_admin_identity.sql',
  '20261206144721_restrict_learning_asset_uploads.sql',
  '20261206145303_class_groups_realtime_messaging.sql',
  '20261206145328_harden_profile_self_service_permissions.sql',
  '20261206145530_allow_scoped_admin_moderation_of_class_chats.sql',
  '20261206150001_username_only_authentication_and_superadmin_bootstrap.sql',
  '20261206150026_username_auth_rate_limiting.sql',
  '20261206150441_profile_self_and_scoped_admin_read_access.sql',
  '20261206150636_lock_down_profile_table_privileges.sql',
  '20261206150707_revoke_anonymous_security_definer_execution.sql',
  '20261206150711_grant_authenticated_role_helpers.sql',
  '20261207181824_curriculum_terms_and_superadmin_lesson_deletion.sql',
  '20261207182328_cascade_lesson_dependents_on_superadmin_delete.sql',
  '20261210203419_ai_personal_keys_and_permissions.sql',
  '20261211190007_enable_pg_net_for_secure_provider_validation.sql',
  '20261211190130_add_admin_usage_metrics_and_ai_events.sql',
  '20261213205229_ai_conversation_history.sql',
  '20261214103945_secure_ai_history_admin_read_and_voice_notes.sql',
  '20261214104406_align_admin_ai_metrics_and_restrict_metrics_rpc.sql',
  '20261214104834_replace_generic_lesson_examples_with_subject_specific_tasks.sql',
  '20261214104850_replace_generic_lesson_exercises_with_applied_practice.sql',
  '20261214104854_disable_openrouter_provider_without_available_credits.sql',
  '20261217115852_add_admin_managed_contact_channels.sql'
];
const mismatchedLocalVersions = [
  '20261207171000','20261207174200','20261210204000','20261211161000',
  '20261219153000','20261219202000','20261219215000','20261219221000',
  '20261219223000','20261220190000','20261220230000','20261221090000','20261224082500'
];

test('migration source contains all 60 unique timestamped files', () => {
  assert.equal(files.length, 60, 'expected 60 migration files recovered from the live migration registry');
  const versions = files.map((name) => name.slice(0, 14));
  assert.ok(files.every((name) => /^[0-9]{14}_[a-z0-9_]+[.]sql$/.test(name)), 'all migration files use timestamp_name.sql');
  assert.equal(new Set(versions).size, 60, 'migration timestamps must be unique');
  assert.deepEqual(files, [...files].sort(), 'migration files must be deterministically ordered');
  for (const name of files) assert.ok(statSync(join(migrationDir, name)).size > 0, `${name} must not be empty`);
});

test('all 27 recovered historical migration files are present', () => {
  for (const name of expectedRecovered) assert.ok(files.includes(name), `missing recovered migration ${name}`);
});

test('all 13 verified local timestamp-mismatch files remain present', () => {
  const versions = new Set(files.map((name) => name.slice(0, 14)));
  for (const version of mismatchedLocalVersions) assert.ok(versions.has(version), `missing local mismatch version ${version}`);
});

test('owner bootstrap migration does not hard-code a personal email', () => {
  const owner = readFileSync(join(migrationDir, '20261206142944_owner_bootstrap_and_tenant_boundaries.sql'), 'utf8');
  assert.match(owner, /current_setting[(]'app[.]bootstrap_owner_email', true[)]/);
  assert.doesNotMatch(owner, /[A-Z0-9._%+-]+@[A-Z0-9.-]+[.][A-Z]{2,}/i);
});

test('migration history workflow is strictly read-only', () => {
  const workflow = readFileSync(join(root, '.github', 'workflows', 'reconcile-supabase-migration-history.yml'), 'utf8');
  assert.match(workflow, /workflow_dispatch:/);
  assert.match(workflow, /read-only/i);
  assert.doesNotMatch(workflow, /supabase migration repair\b/i);
  assert.doesNotMatch(workflow, /supabase db push\b/i);
  assert.doesNotMatch(workflow, /supabase db reset\b/i);
});
