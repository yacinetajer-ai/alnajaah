import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const read = path => readFile(new URL(path, root), 'utf8');

const [practice, html, gateway, governance] = await Promise.all([
  read('src/practice-lab.js'),
  read('index.html'),
  read('supabase/functions/ai-gateway/index.ts'),
  read('supabase/migrations/20261219215000_practice_question_generation_governance.sql')
]);

test('AI question generation is available only in the super-admin review panel and caps each batch at five', () => {
  assert.match(html, /id="questionGenerationForm"/);
  assert.match(html, /id="questionGenerationCount"[^>]*max="5"/);
  assert.match(practice, /currentProfile\(\)\?\.role !== 'super_admin'/);
  assert.match(practice, /count = Math\.min\(5/);
  assert.match(gateway, /questionGeneration && profile\.role !== "super_admin"/);
  assert.match(gateway, /Number\(input\.question_count\)>5/);
});

test('generation must be anchored to a published lesson and uses the strict JSON-purpose gateway prompt', () => {
  assert.match(practice, /\.eq\('is_published', true\)/);
  assert.match(practice, /lessonText\.length < 120/);
  assert.match(practice, /purpose: 'practice_question_generation'/);
  assert.match(practice, /question_count: count/);
  assert.match(gateway, /input\.purpose === "practice_question_generation"/);
  assert.match(gateway, /أعد مصفوفة JSON صالحة فقط/);
});

test('generated question validation checks type, answer-option consistency, explanations and similarity', () => {
  assert.match(practice, /questionSimilarity\(previous, normalized\) >= 0\.82/);
  assert.match(practice, /خيارات أحد أسئلة الاختيار المتعدد غير مكتملة/);
  assert.match(practice, /مفتاح إجابة أحد الأسئلة لا يطابق أي خيار/);
  assert.match(practice, /إجابة سؤال الصح والخطأ يجب أن تكون true أو false/);
  assert.match(practice, /الإجابة النموذجية للسؤال الكتابي غير كافية/);
  assert.match(practice, /!explanation/);
});

test('each generation batch has owner-bound audit records and serialized daily and weekly caps', () => {
  assert.match(governance, /create table if not exists public\.practice_question_generation_runs/);
  assert.match(governance, /requested_by uuid not null references public\.profiles/);
  assert.match(governance, /pg_advisory_xact_lock/);
  assert.match(governance, /v_daily\+p_requested_count>20/);
  assert.match(governance, /v_weekly\+p_requested_count>60/);
  assert.match(governance, /p_requested_count>5/);
  assert.match(governance, /enable row level security/);
  assert.match(governance, /revoke all on public\.practice_question_generation_runs from public,anon,authenticated/);
  assert.match(governance, /grant select on public\.practice_question_generation_runs to authenticated/);
});

test('only the owning super-admin can attach generated metadata and close the generation run', () => {
  assert.match(governance, /requested_by=v_uid and status='started'/);
  assert.match(governance, /q\.created_by=v_uid/);
  assert.match(governance, /q\.status='draft'/);
  assert.match(governance, /question_origin='ai_generated'/);
  assert.match(governance, /generation_run_id=p_run_id/);
  assert.match(governance, /finish_practice_question_generation/);
  assert.match(practice, /begin_practice_question_generation/);
  assert.match(practice, /attach_generated_practice_question/);
  assert.match(practice, /finish_practice_question_generation/);
});

test('AI-generated questions are saved through the existing draft-only creation path and never auto-published', () => {
  const start = practice.indexOf('async function generateQuestionDrafts');
  const end = practice.indexOf('async function loadQuestionBank', start);
  const generator = practice.slice(start, end);
  assert.match(generator, /admin_create_practice_question/);
  assert.doesNotMatch(generator, /admin_review_practice_question/);
  assert.match(generator, /لم يُنشر أي سؤال/);
  assert.match(generator, /تتطلب مراجعة بشرية/);
});
