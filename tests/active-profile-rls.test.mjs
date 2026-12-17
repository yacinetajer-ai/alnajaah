import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('deactivated accounts lose access to personal AI data, notifications and voice notes', async () => {
  const migration = await readFile(new URL('../supabase/migrations/20261217204052_require_active_profiles_for_personal_data_policies.sql', import.meta.url), 'utf8');
  for (const table of ['ai_conversations','ai_conversation_messages','user_notifications','platform_usage_events','storage.objects']) assert.ok(migration.includes(table), table);
  assert.ok((migration.match(/current_profile_role\(\) IS NOT NULL/g) || []).length >= 8);
  assert.match(migration, /Users manage own AI voice notes/);
});

test('contact-channel administration requires an active super-admin', async () => {
  const migration = await readFile(new URL('../supabase/migrations/20261217204052_require_active_profiles_for_personal_data_policies.sql', import.meta.url), 'utf8');
  assert.match(migration, /Only super admins manage contact channels" ON public\.contact_channels\s+USING \(public\.is_super_admin\(\)\)\s+WITH CHECK \(public\.is_super_admin\(\)\)/);
  assert.match(migration, /Public can view active contact channels" ON public\.contact_channels\s+USING \(is_active = true OR public\.is_super_admin\(\)\)/);
});
