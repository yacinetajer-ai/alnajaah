import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const migrationPath = new URL('../supabase/migrations/20261219153000_add_resumable_learning_assessments.sql', import.meta.url);

test('resumable assessment migration is additive and preserves RLS-only writes', async () => {
  const sql = await readFile(migrationPath, 'utf8');
  assert.match(sql, /add column if not exists context jsonb/i);
  assert.match(sql, /add column if not exists answer_version bigint/i);
  assert.match(sql, /create index if not exists practice_attempts_active_learning_context_idx/i);
  assert.doesNotMatch(sql, /drop table|truncate table|delete from public\./i);
  assert.doesNotMatch(sql, /grant\s+(insert|update|delete|all)\s+on\s+public\.practice_attempt/i);
  assert.match(sql, /revoke truncate, references, trigger on public\.practice_attempts, public\.practice_attempt_answers[\s\S]*from public, anon, authenticated/i);
  assert.match(sql, /revoke all on function public\.save_learning_stage_answer[\s\S]*from public, anon/i);
  assert.match(sql, /grant execute on function public\.save_learning_stage_answer[\s\S]*to authenticated/i);
});

test('autosave RPC enforces owner, active student, open attempt and optimistic version checks', async () => {
  const sql = await readFile(migrationPath, 'utf8');
  const save = sql.slice(sql.indexOf('create or replace function public.save_learning_stage_answer'), sql.indexOf('create or replace function public.finalize_learning_stage_attempt'));
  assert.match(save, /auth\.uid\(\)/);
  assert.match(save, /p\.role='student'/);
  assert.match(save, /a\.student_id=v_uid[\s\S]*for update/i);
  assert.match(save, /v_attempt\.status is distinct from 'in_progress'/i);
  assert.match(save, /a\.answer_version=p_expected_version/);
  assert.match(save, /errcode='40001'/);
  assert.doesNotMatch(save, /practice_answer_keys/);
});

test('start RPC is idempotent for a student and learning stage; finalization is idempotent after submission', async () => {
  const sql = await readFile(migrationPath, 'utf8');
  const start = sql.slice(sql.indexOf('create or replace function public.start_learning_stage_attempt'), sql.indexOf('create or replace function public.save_learning_stage_answer'));
  const finalize = sql.slice(sql.indexOf('create or replace function public.finalize_learning_stage_attempt'));
  assert.match(start, /pg_advisory_xact_lock/);
  assert.match(start, /a\.status='in_progress'/);
  assert.match(start, /return v_attempt_id/);
  assert.match(start, /join public\.practice_answer_keys k on k\.question_id=q\.id/);
  assert.match(start, /l\.is_published=true/);
  assert.match(start, /l\.institution_id is null or l\.institution_id=p\.institution_id/);
  assert.match(finalize, /if v_attempt\.status='in_progress' then/);
  assert.match(finalize, /elsif v_attempt\.status not in \('submitted','needs_review'\)/);
  assert.match(finalize, /'correct_answer',k\.correct_answer/);
  assert.match(finalize, /is_correct=coalesce\(a\.response=k\.correct_answer,false\)/);
  assert.match(finalize, /v_attempt\.context->>'kind' is distinct from 'learning_stage'/);
});

test('learning path client restores active attempts, autosaves answers and finalizes through guarded RPCs', async () => {
  const client = await readFile(new URL('../src/learning-paths.js', import.meta.url), 'utf8');
  assert.match(client, /start_learning_stage_session/);
  assert.match(client, /get_learning_stage_session/);
  assert.doesNotMatch(client, /db\.rpc\(['"]start_learning_stage_attempt['"]/);
  assert.match(client, /save_learning_stage_answer/);
  assert.match(client, /finalize_learning_stage_attempt/);
  assert.match(client, /answer_version/);
  assert.match(client, /تعذر استعادة الأسئلة المخصصة لهذه المحاولة/);
  assert.match(client, /اكتُشف تعديل متزامن من جهاز آخر/);
  assert.match(client, /data-learning-retry-assessment/);

  assert.match(client, /lessons\.slice\(0, lessonIndex\)\.some/);
  assert.match(client, /lessons\.slice\(0, index\)\.some/);
  assert.match(client, /setTimeout\(save, 500\)/);
  assert.match(client, /queueKey = attemptId \+ ':' \+ questionId/);
  assert.match(client, /stageAttemptId === attemptId/);
  assert.match(client, /submittingAttemptId/);
});


test('learning progression is enforced server-side with the same deterministic stage order as the client', async () => {
  const sql = await readFile(migrationPath, 'utf8');
  const start = sql.slice(sql.indexOf('create or replace function public.start_learning_stage_attempt'), sql.indexOf('create or replace function public.save_learning_stage_answer'));
  const client = await readFile(new URL('../src/learning-paths.js', import.meta.url), 'utf8');
  assert.match(start, /previous_learning_stage_incomplete/);
  assert.match(start, /completed\.context->>'kind'='learning_stage'/);
  assert.match(start, /completed\.status='submitted'/);
  assert.match(start, /completed\.score>=70/);
  assert.match(start, /previous\.institution_id is null or previous\.institution_id=\(select p\.institution_id/);
  assert.doesNotMatch(start, /public\.lesson_progress/);
  assert.match(start, /previous\.created_at < v_lesson\.created_at/);
  assert.match(start, /previous\.id < v_lesson\.id/);
  assert.match(client, /new Date\(a\.created_at \|\| 0\)/);
});


test('lesson completion cannot be forged through direct table writes and requires a passed owned assessment', async () => {
  const sql = await readFile(migrationPath, 'utf8');
  const completion = sql.slice(sql.indexOf('create or replace function public.complete_learning_stage_lesson'));
  const client = await readFile(new URL('../src/learning-paths.js', import.meta.url), 'utf8');
  assert.match(sql, /drop policy if exists "users manage own progress" on public\.lesson_progress/i);
  assert.match(sql, /create policy "users read own progress"[\s\S]*for select to authenticated/i);
  assert.match(sql, /revoke insert, update, delete, truncate, references, trigger[\s\S]*on public\.lesson_progress from public, anon, authenticated/i);
  assert.match(completion, /auth\.uid\(\)/);
  assert.match(completion, /a\.student_id=v_uid/);
  assert.match(completion, /a\.status='submitted'/);
  assert.match(completion, /a\.score>=70/);
  assert.match(completion, /a\.pending_review_count=0/);
  assert.match(completion, /a\.context->>'lesson_id'=p_lesson_id::text/);
  assert.match(completion, /previous\.institution_id is null or previous\.institution_id=\(select p\.institution_id/);
  assert.match(completion, /insert into public\.lesson_progress/);
  assert.match(sql, /revoke all on function public\.complete_learning_stage_lesson\(uuid\) from public, anon/i);
  assert.match(client, /db\.rpc\('complete_learning_stage_lesson'/);
  assert.doesNotMatch(client, /db\.from\('lesson_progress'\)\s*\n\s*\.upsert/);
  assert.match(client, /select\('context,score,status,pending_review_count'\)/);
});
