import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const read = path => readFile(new URL(path, root), 'utf8');

test('question answer keys are returned only through a scoped protected RPC', async () => {
  const migration = await read('supabase/migrations/20261219221000_practice_question_review_editor.sql');
  const lifecycle = await read('supabase/migrations/20261221090000_practice_inventory_review_lifecycle.sql');
  const practice = await read('src/practice-lab.js');
  assert.match(migration, /admin_get_practice_question_for_review/);
  assert.match(migration, /p\.role='super_admin'/);
  assert.match(migration, /q\.status in \('draft','review'\)/);
  assert.match(migration, /'correct_answer',k\.correct_answer/);
  assert.match(migration, /revoke all on function public\.admin_get_practice_question_for_review\(uuid\) from public,anon/);
  assert.match(practice, /db\.rpc\('admin_get_practice_question_for_review'/);
  assert.doesNotMatch(practice, /from\('practice_answer_keys'\)/);
});

test('question edits validate source, active subject, published lesson, type and correct answer, and cannot edit published questions', async () => {
  const migration = await read('supabase/migrations/20261219221000_practice_question_review_editor.sql');
  const editor = migration.slice(
    migration.indexOf('create or replace function public.admin_update_practice_question'),
    migration.indexOf('create or replace function public.admin_review_practice_questions')
  );
  assert.match(editor, /p\.role='super_admin'/);
  assert.match(editor, /status in \('draft','review'\)/);
  assert.match(editor, /l\.is_published=true/);
  assert.match(editor, /multiple_choice_requires_2_to_6_options/);
  assert.match(editor, /answer_must_match_one_option/);
  assert.match(editor, /true_false_answer_must_be_boolean/);
  assert.match(editor, /written_answer_required/);
  assert.match(editor, /question_source_required/);
  assert.match(editor, /update public\.practice_answer_keys/);
  assert.match(editor, /practice_question_edited/);
});

test('batch question review checks scoped role, unique IDs, reviewable status and source/key before publishing', async () => {
  const migration = await read('supabase/migrations/20261221090000_practice_inventory_review_lifecycle.sql');
  const bulk = migration.slice(migration.indexOf('create or replace function public.admin_review_practice_questions'));
  assert.match(bulk, /can_review_practice_lesson\(q\.lesson_id\)/);
  assert.match(bulk, /cardinality\(p_question_ids\)>50/);
  assert.match(bulk, /count\(distinct x\)/);
  assert.match(bulk, /status in \('draft','review'\)/);
  assert.match(bulk, /all_questions_require_valid_source_and_answer_key/);
  assert.match(bulk, /status=case when p_approve then 'published' else 'rejected' end/);
  assert.match(bulk, /practice_questions_bulk_published/);
});

test('review interface supports editing, selecting multiple questions and saves edits through RPC', async () => {
  const html = await read('index.html');
  const practice = await read('src/practice-lab.js');
  for (const id of ['questionEditModal','questionEditForm','questionEditPrompt','questionEditOptions','questionEditAnswer','questionEditExplanation','approveSelectedQuestions','rejectSelectedQuestions']) {
    assert.ok(html.includes('id="' + id + '"'), id);
  }
  assert.match(practice, /data-edit-question/);
  assert.match(practice, /data-select-question/);
  assert.match(practice, /admin_update_practice_question/);
  assert.match(practice, /admin_review_practice_questions/);
  assert.match(practice, /admin_get_practice_question_for_review/);
});


test('teacher review queue is scoped to active classes in the same institution and subject', async () => {
  const migration = await read('supabase/migrations/20261221090000_practice_inventory_review_lifecycle.sql');
  assert.match(migration, /p\.role='teacher'/);
  assert.match(migration, /g\.teacher_id=p\.id/);
  assert.match(migration, /g\.institution_id=p\.institution_id/);
  assert.match(migration, /g\.subject_id is null or g\.subject_id=l\.subject_id/);
  assert.match(migration, /get_practice_questions_review_queue/);
  assert.match(migration, /'subjects',jsonb_build_object\('name',s\.name\)/);
  assert.match(migration, /revoke all on function public\.get_practice_questions_review_queue\(\) from public,anon/);
  assert.match(migration, /grant execute on function public\.get_practice_questions_review_queue\(\) to authenticated/);
});

test('inventory drafts remain unapproved until teacher review and approved count is tied to exact job', async () => {
  const migration = await read('supabase/migrations/20261221090000_practice_inventory_review_lifecycle.sql');
  assert.match(migration, /practice_inventory_job_questions/);
  assert.match(migration, /unique\(job_id,idempotency_key\)/);
  assert.match(migration, /question_status in \('draft','review','published','rejected'\)/);
  assert.match(migration, /v_status:='awaiting_review'/);
  assert.match(migration, /counts\.approved>=j\.requested_count/);
  assert.match(migration, /question_status='published'/);
  assert.match(migration, /question_status in \('draft','review'\)/);
  assert.match(migration, /inventory_job_lease_lost/);
});


test('scoped teacher review queue returns options and answer key only through the protected RPC', async () => {
  const migration = await read('supabase/migrations/20261221090000_practice_inventory_review_lifecycle.sql');
  const ui = await read('src/practice-lab.js');
  assert.match(migration, /get_practice_questions_review_queue/);
  assert.match(migration, /'answer_key',case when k\.question_id is null/);
  assert.match(migration, /left join public\.practice_answer_keys k on k\.question_id=q\.id/);
  assert.match(ui, /الإجابة النموذجية/);
  assert.match(ui, /teacherQuestionReviewQueue/);
});

test('factory metrics are backed by worker run and inventory tables and restricted to super-admin', async () => {
  const migration = await read('supabase/migrations/20261221090000_practice_inventory_review_lifecycle.sql');
  const ui = await read('src/practice-lab.js');
  assert.match(migration, /create table if not exists public\.practice_inventory_worker_runs/);
  assert.match(migration, /create or replace function public\.get_practice_factory_admin_metrics/);
  assert.match(migration, /p\.role='super_admin'/);
  assert.match(migration, /revoke all on function public\.get_practice_factory_admin_metrics\(\) from public,anon/);
  assert.match(ui, /get_practice_factory_admin_metrics/);
  assert.match(ui, /practiceFactoryMetrics/);
});
