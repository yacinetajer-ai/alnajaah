import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [main, html, migration] = await Promise.all([
  readFile(new URL('../src/main.js', import.meta.url), 'utf8'),
  readFile(new URL('../index.html', import.meta.url), 'utf8'),
  readFile(new URL('../supabase/migrations/20261217201055_safe_class_group_lifecycle_and_audit.sql', import.meta.url), 'utf8')
]);

test('class-group creation is atomic and server-authorized', () => {
  assert.match(main, /db\.rpc\('create_class_group'/);
  assert.doesNotMatch(main, /db\.from\('class_groups'\)\.insert\(/);
  assert.doesNotMatch(main, /db\.from\('class_group_members'\)\.insert\(/);
  assert.match(migration, /v_profile\.role NOT IN \('teacher','institution_admin','super_admin'\)/);
  assert.match(migration, /INSERT INTO public\.class_group_members/);
  assert.match(migration, /class_group_created/);
});

test('group deactivation preserves records and can be reversed', () => {
  assert.match(main, /db\.rpc\('deactivate_class_group'/);
  assert.match(main, /db\.rpc\(reactivating\?'reactivate_class_group':'deactivate_class_group'/);
  assert.doesNotMatch(main, /db\.from\('class_groups'\)\.delete\(/);
  assert.match(html, /id="deleteGroup"[^>]*>تعطيل القسم/);
  assert.match(migration, /UPDATE public\.class_groups SET is_active=false/);
  assert.match(migration, /g\.is_active=true/);
  assert.match(migration, /class_group_deactivated/);
});
