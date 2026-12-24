import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const migration = await readFile(new URL('../supabase/migrations/20261220190000_secure_practice_sessions_inventory_families.sql', import.meta.url), 'utf8');
const answerVersionFix = await readFile(new URL('../supabase/migrations/20261224082500_fix_practice_session_answer_initial_version.sql', import.meta.url), 'utf8');
const basePracticeMigration = await readFile(new URL('../supabase/migrations/20261218084046_add_adaptive_practice_and_spaced_review.sql', import.meta.url), 'utf8');
const practiceLab = await readFile(new URL('../src/practice-lab.js', import.meta.url), 'utf8');
const learningPaths = await readFile(new URL('../src/learning-paths.js', import.meta.url), 'utf8');
const workflow = await readFile(new URL('../.github/workflows/validate.yml', import.meta.url), 'utf8');
const gateway = await readFile(new URL('../supabase/functions/ai-gateway/index.ts', import.meta.url), 'utf8');
const adminHtml = await readFile(new URL('../index.html', import.meta.url), 'utf8');

test('students cannot enumerate the question bank and legacy arbitrary-question RPCs are revoked', () => {
  assert.match(migration, /drop policy if exists practice_questions_read_published/);
  assert.match(migration, /drop policy if exists practice_questions_select_scope/);
  assert.match(migration, /create policy practice_questions_select_scope on public\.practice_questions[\s\S]+?for select to authenticated using/);
  assert.match(migration, /revoke select on public\.practice_questions from public,anon/);
  assert.match(migration, /revoke all on function public\.submit_practice_attempt\(jsonb,text\) from public,anon,authenticated/);
  assert.match(migration, /revoke all on function public\.start_learning_stage_attempt\(uuid\[\],uuid\) from public,anon,authenticated/);
  assert.match(basePracticeMigration, /revoke all on public\.practice_answer_keys from anon, authenticated/);
  assert.match(migration, /revoke all on public\.practice_answer_keys from public,anon,authenticated/);
});

test('session creation returns only server-assigned question fields and validates active student ownership', () => {
  assert.match(migration, /create or replace function public\.start_practice_session/);
  assert.match(migration, /p\.role='student'/);
  assert.match(migration, /create or replace function public\.practice_session_payload/);
  assert.match(migration, /'questions',v_questions/);
  assert.doesNotMatch(migration.slice(migration.indexOf('create or replace function public.practice_session_payload'), migration.indexOf('create or replace function public.start_practice_session')), /correct_answer/);
});

test('submission requires the exact assigned question set, owner and active unexpired session', () => {
  assert.match(migration, /create or replace function public\.submit_practice_session/);
  assert.match(migration, /s\.id=p_session_id and s\.student_id=v_uid for update/);
  assert.match(migration, /v_session\.expires_at<=now\(\)/);
  assert.match(migration, /answer_question_not_assigned_to_session/);
  assert.match(migration, /duplicate_question_answer/);
  assert.match(migration, /v_session\.status='completed'/);
  assert.match(migration, /create or replace function public\.save_practice_session_answer/);
  assert.match(migration, /answer_version=p_expected_version/);
  assert.match(migration, /errcode='40001'/);
  assert.match(migration, /create table if not exists public\.practice_session_answers/);
});

test('learning path uses session RPCs and never reads the question bank directly', () => {
  assert.match(learningPaths, /db\.rpc\('start_learning_stage_session'/);
  assert.match(learningPaths, /db\.rpc\('get_learning_stage_session'/);
  assert.doesNotMatch(learningPaths, /\.from\(['"]practice_questions['"]\)/);
  assert.doesNotMatch(learningPaths, /db\.rpc\(['"]start_learning_stage_attempt['"]/);
  assert.doesNotMatch(learningPaths, /db\.rpc\(['"]submit_practice_attempt['"]/);
});

test('general practice uses only server-issued sessions; the admin authoring path remains available', () => {
  assert.match(practiceLab, /db\.rpc\('start_practice_session'/);
  assert.match(practiceLab, /db\.rpc\('submit_practice_session'/);
  assert.match(practiceLab, /db\.rpc\('admin_create_practice_question'/);
  assert.doesNotMatch(practiceLab, /select\('id,subject_id,lesson_id,skill_code,skill_label,difficulty,question_type,prompt,options,source_label'\)/);
});

test('per-lesson inventory and family exposure records are database-backed', () => {
  for (const table of ['practice_question_families','student_question_exposures','practice_lesson_inventory','practice_inventory_jobs','practice_sessions','practice_session_questions']) {
    assert.match(migration, new RegExp('create table if not exists public\\.' + table));
  }
  assert.match(migration, /practice_inventory_one_active_job_per_lesson/);
  assert.match(migration, /enqueue_due_practice_inventory_jobs/);
  assert.match(migration, /admin_create_question_variant/);
  assert.match(practiceLab, /db\.rpc\('admin_create_question_variant'/);
  assert.match(adminHtml, /practiceVariantOriginal/);
  assert.match(migration, /question_json_capable boolean not null default false/);
  assert.match(gateway, /providerCircuitStatus\(provider,Date\.now\(\)\)/);
  assert.match(migration, /practice_prompt_similarity/);
  assert.match(migration, /admin_update_practice_lesson_inventory_policy/);
  assert.match(migration, /create or replace function public\.enqueue_due_practice_inventory_jobs/);
  assert.match(migration, /create or replace function public\.claim_practice_inventory_jobs/);
  assert.match(migration, /create or replace function public\.complete_practice_inventory_job/);
  assert.match(migration, /create or replace function public\.get_practice_inventory_dashboard/);
  assert.match(migration, /circuit_state text not null default 'closed'/);
  assert.match(migration, /circuit_open_until timestamptz/);
});

test('PostgreSQL security test is wired into GitHub Actions with an isolated database service', () => {
  assert.match(workflow, /postgres-security:/);
  assert.match(workflow, /postgres-version: \[16, 17\]/);
  assert.match(workflow, /image: postgres:\$\{\{ matrix\.postgres-version \}\}/);
  assert.match(workflow, /tests\/postgres\/practice-session-fixture\.sql/);
  assert.match(workflow, /20261220190000_secure_practice_sessions_inventory_families\.sql/);
  assert.match(workflow, /tests\/postgres\/practice-session-security\.sql/);
});


test('initial practice-session answer writes require expected version zero', () => {
  assert.match(answerVersionFix, /coalesce\(p_expected_version,0\)<>0 and not exists/);
  assert.match(answerVersionFix, /raise exception 'answer_version_conflict' using errcode='40001'/);
  assert.match(answerVersionFix, /where public\.practice_session_answers\.answer_version=p_expected_version/);
});
