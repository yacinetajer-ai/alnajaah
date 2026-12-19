import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const migration = await readFile(new URL('../supabase/migrations/20261218084046_add_adaptive_practice_and_spaced_review.sql', import.meta.url), 'utf8');
const moduleSource = await readFile(new URL('../src/practice-lab.js', import.meta.url), 'utf8');
const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const main = await readFile(new URL('../src/main.js', import.meta.url), 'utf8');

test('practice schema is additive and includes question bank, attempts, mastery, plans and review scheduling', () => {
  for (const table of ['practice_questions','practice_answer_keys','practice_attempts','practice_attempt_answers','student_skill_mastery','student_study_plan_items','review_cards','student_review_schedule']) {
    assert.ok(migration.includes('create table if not exists public.' + table));
  }
  assert.doesNotMatch(migration, /drop table|truncate table|delete from public\.(profiles|lessons|exam_papers)/i);
});

test('correct answer keys are not exposed to browser roles', () => {
  assert.ok(migration.includes('alter table public.practice_answer_keys enable row level security'));
  assert.ok(migration.includes('revoke all on public.practice_answer_keys from anon, authenticated'));
  assert.ok(migration.includes('grant all on public.practice_answer_keys to service_role'));
  assert.doesNotMatch(migration, /create policy[^;]+on public\.practic¶»§q«^