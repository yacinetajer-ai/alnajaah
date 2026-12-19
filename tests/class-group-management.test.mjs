import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [main, html, migration, studentGroupsMigration] = await Promise.all([
  readFile(new URL('../src/main.js', import.meta.url), 'utf8'),
  readFile(new URL('../index.html', import.meta.url), 'utf8'),
  readFile(new URL('../supabase/migrations/20261217201055_safe_class_group_lifecycle_and_audit.sql', import.meta.url), 'utf8'),
  readFile(new URL('../supabase/migrations/20261219202000_student_owned_class_groups.sql', import.meta.url), 'utf8')
]);

test('class-group creation is atomic and server-authorized', () => {
  assert.match(main, /db\.rpc\(rpcName,args\)/);
  assert.match(main, /create_student_class_group/);
  assert.match(main, /create_managed_class_group/);
  assert.match(main, /create_student_class_group/);
  assert.match(main, /create_managed_class_group/);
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
  assert.match(html, /id="deleteGroup"[^>]*>أرشفة القسم/);
  assert.match(migration, /UPDATE public\.class_groups SET is_active=false/);
  assert.match(migration, /g\.is_active=true/);
  assert.match(migration, /class_group_deactivated/);
});


test('students can create their own limited groups without becoming platform administrators', () => {
  assert.match(main, /profile\.role==='student'\?'create_student_class_group':'create_managed_class_group'/);
  assert.match(main, /teacherTools'\)\.classList\.toggle\('hidden',!\['student','teacher','institution_admin','super_admin'\]/);
  assert.match(studentGroupsMigration, /v_profile\.role<>'student'/);
  assert.match(studentGroupsMigration, /v_owned_count>=5/);
  assert.match(studentGroupsMigration, /pg_advisory_xact_lock/);
  assert.match(studentGroupsMigration, /values\(v_group_id,v_profile\.id,'student','owner'\)/);
  assert.match(studentGroupsMigration, /owner_id uuid references public\.profiles/);
});

test('student group visibility and membership changes are restricted to the same institution', () => {
  assert.match(studentGroupsMigration, /g\.institution_id=v_profile\.institution_id/);
  assert.match(studentGroupsMigration, /v_profile\.institution_id is distinct from v_group\.institution_id/);
  assert.match(studentGroupsMigration, /public\.can_assist_class_group\(v_request\.group_id\)/);
  assert.match(studentGroupsMigration, /p\.institution_id=v_group\.institution_id/);
  assert.match(studentGroupsMigration, /class_groups_read_member/);
  assert.match(studentGroupsMigration, /class_group_members_read/);
});

test('group invites expire, can be revoked and have use limits', () => {
  assert.match(studentGroupsMigration, /expires_at timestamptz not null/);
  assert.match(studentGroupsMigration, /max_uses integer not null default 20/);
  assert.match(studentGroupsMigration, /use_count integer not null default 0/);
  assert.match(studentGroupsMigration, /expires_at>now\(\) and use_count<max_uses/);
  assert.match(studentGroupsMigration, /revoked_at is null/);
  assert.match(studentGroupsMigration, /create_class_group_invite/);
  assert.match(studentGroupsMigration, /revoke_class_group_invite/);
  assert.match(main, /create_class_group_invite/);
});

test('student join requests require owner or assistant approval and can be cancelled', () => {
  assert.match(studentGroupsMigration, /create table if not exists public\.class_group_join_requests/);
  assert.match(studentGroupsMigration, /request_class_group_join/);
  assert.match(studentGroupsMigration, /cancel_class_group_join_request/);
  assert.match(studentGroupsMigration, /review_class_group_join_request/);
  assert.match(studentGroupsMigration, /group_join_request/);
  assert.match(main, /review_class_group_join_request/);
  assert.match(main, /data-public-group-request/);
});

test('group owners can manage assistants, members, details, reports and leave safely', () => {
  for (const fn of ['set_class_group_member_role','remove_class_group_member','update_class_group_details','report_class_group_content','leave_class_group','transfer_class_group_ownership','deactivate_class_group']) {
    assert.ok(studentGroupsMigration.includes('public.'+fn+'('), fn);
  }
  assert.match(studentGroupsMigration, /cannot_change_owner_role/);
  assert.match(studentGroupsMigration, /transfer_ownership_or_leave_before_archiving/);
  assert.match(studentGroupsMigration, /ensure_class_group_owner_before_update/);
  assert.match(studentGroupsMigration, /last_owner_left_group_archived/);
  assert.match(main, /data-group-role-user/);
  assert.match(main, /data-remove-member/);
  assert.match(main, /report_class_group_content/);
  assert.match(main, /leave_class_group/);
});

test('browser roles cannot forge group ownership or memberships with direct table writes', () => {
  assert.match(studentGroupsMigration, /drop policy if exists class_group_members_manage/);
  assert.match(studentGroupsMigration, /drop policy if exists class_groups_insert_teacher/);
  assert.match(studentGroupsMigration, /revoke insert, update, delete on public\.class_groups, public\.class_group_members from public, anon, authenticated/);
  assert.match(studentGroupsMigration, /grant select on public\.class_groups, public\.class_group_members to authenticated/);
  assert.doesNotMatch(main, /db\.from\('class_groups'\)\.insert\(/);
  assert.doesNotMatch(main, /db\.from\('class_group_members'\)\.insert\(/);
  assert.doesNotMatch(main, /db\.from\('class_group_members'\)\.delete\(/);
});

test('new group tables enable RLS and do not grant direct browser writes', () => {
  for (const table of ['class_group_invites','class_group_join_requests','class_group_reports','class_group_activity_logs']) {
    assert.match(studentGroupsMigration, new RegExp('alter table public\\.'+table+' enable row level security'));
  }
  assert.match(studentGroupsMigration, /revoke all on public\.class_group_invites, public\.class_group_join_requests,[\s\S]*from public, anon/);
  assert.match(studentGroupsMigration, /grant select on public\.class_group_invites, public\.class_group_join_requests,[\s\S]*to authenticated/);
});


test('new group RPC definitions use balanced dollar quoting and restrict legacy invite-code visibility', () => {
  const dollarTokens = studentGroupsMigration.match(/\$\$/g) || [];
  assert.equal(dollarTokens.length % 2, 0);
  assert.doesNotMatch(studentGroupsMigration, /as \$(?:\r?\n)/);
  assert.doesNotMatch(studentGroupsMigration, /(?:^|\r?\n)\$;(?:\r?\n|$)/);
  assert.ok(studentGroupsMigration.includes('revoke select on public.class_groups from public, anon, authenticated'));
  const selectStart = studentGroupsMigration.indexOf('grant select (');
  const selectEnd = studentGroupsMigration.indexOf(') on public.class_groups to authenticated', selectStart);
  assert.ok(selectStart >= 0 && selectEnd > selectStart);
  assert.ok(!studentGroupsMigration.slice(selectStart, selectEnd).includes('invite_code'));
  assert.ok(!main.includes("select('id,name,description,academic_year,invite_code"));
  assert.ok(!main.includes("class_groups').select('*')"));
});
