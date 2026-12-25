import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const read = path => readFile(new URL(path, root), 'utf8');

test('BEM answer sessions can only be created for published verified official PDFs and same-institution students', async () => {
  const sql = await read('supabase/migrations/20261219223000_resumable_bem_exam_sessions.sql');
  const start = sql.slice(sql.indexOf('create or replace function public.start_bem_exam_session'), sql.indexOf('create or replace function public.save_bem_exam_session_answer'));
  assert.match(start, /role='student'/);
  assert.match(start, /exam_type='BEM'/);
  assert.match(start, /is_published=true/);
  assert.match(start, /is_official=true/);
  assert.match(start, /verification_status='verified'/);
  assert.match(start, /institution_id=v_profile\.institution_id/);
  assert.match(start, /image_paths/);
  assert.match(start, /pg_advisory_xact_lock/);
  assert.match(start, /resumed',true/);
});

test('BEM answers are owner-scoped, autosaved with optimistic versions and locked after due time', async () => {
  const sql = await read('supabase/migrations/20261219223000_resumable_bem_exam_sessions.sql');
  const save = sql.slice(sql.indexOf('create or replace function public.save_bem_exam_session_answer'), sql.indexOf('create or replace function public.submit_bem_exam_session'));
  assert.match(save, /student_id=v_uid/);
  assert.match(save, /v_session\.status<>'in_progress'/);
  assert.match(save, /v_session\.due_at<=now\(\)/);
  assert.match(save, /answer_version<>coalesce\(p_expected_version,0\)/);
  assert.match(save, /errcode='40001'/);
  assert.match(save, /status='expired'/);
  assert.match(save, /return jsonb_build_object\('session_id',p_session_id,'status','expired','saved',false\)/);
});

test('BEM session submission is idempotent, prevents further writes and stores final answers without inventing grades', async () => {
  const sql = await read('supabase/migrations/20261219223000_resumable_bem_exam_sessions.sql');
  const submit = sql.slice(sql.indexOf('create or replace function public.submit_bem_exam_session'));
  assert.match(submit, /student_id=v_uid/);
  assert.match(submit, /if v_session\.status='submitted' then/);
  assert.match(submit, /idempotent',true/);
  assert.match(submit, /status='submitted'/);
  assert.match(submit, /question_ref/);
  assert.doesNotMatch(submit, /score|correct_answer|grading_result/i);
});

test('BEM session tables are RLS-enabled and direct browser writes are revoked', async () => {
  const sql = await read('supabase/migrations/20261219223000_resumable_bem_exam_sessions.sql');
  assert.match(sql, /alter table public\.bem_exam_sessions enable row level security/);
  assert.match(sql, /alter table public\.bem_exam_session_answers enable row level security/);
  assert.match(sql, /student_id=\(select auth\.uid\(\)\)/);
  assert.match(sql, /revoke all on public\.bem_exam_sessions,public\.bem_exam_session_answers from public,anon,authenticated/);
  assert.match(sql, /revoke all on function public\.save_bem_exam_session_answer/);
  assert.match(sql, /grant execute on function public\.submit_bem_exam_session/);
});

test('only verified public official BEM records show the simulator entry; timer is optional and PDF stays in app viewer', async () => {
  const main = await read('src/main.js');
  const html = await read('index.html');
  assert.ok(main.includes("x.is_published===true"));
  assert.ok(main.includes("x.is_official===true"));
  assert.ok(main.includes("x.verification_status==='verified'"));
  assert.ok(main.includes("data-start-bem-session"));
  assert.match(main, /data-start-bem-session/);
  assert.match(main, /duration_minutes\?'المدة الموثقة/);
  assert.match(main, /المدة غير محددة — المؤقت غير مفعل/);
  assert.match(main, /start_bem_exam_session/);
  assert.match(main, /save_bem_exam_session_answer/);
  assert.match(main, /submit_bem_exam_session/);
  assert.match(main, /bem_exam_session_answers/);
  assert.match(main, /openExamPdf\(paperUrl,exam\.title\)/);
  assert.match(html, /id="bemSimulatorModal"/);
  assert.match(html, /id="bemSimulatorAnswers"/);
  assert.match(html, /id="bemSimulatorSubmit"/);
});
