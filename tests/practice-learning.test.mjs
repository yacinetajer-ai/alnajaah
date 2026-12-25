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
  assert.doesNotMatch(migration, /create policy[^;]+on public\.practice_answer_keys/i);
});

test('only active students can submit attempts and only objective questions are auto-scored', () => {
  assert.ok(migration.includes("v_role is distinct from 'student'"));
  assert.ok(migration.includes("q.status='published'"));
  assert.ok(migration.includes("v_question.question_type in ('multiple_choice','true_false')"));
  assert.ok(migration.includes('pending_review_count=v_pending'));
  assert.ok(migration.includes('is_correct is not null'));
});

test('skill mastery uses accumulated evidence and confidence grows with evidence count', () => {
  assert.ok(migration.includes('student_skill_mastery.mastery_score*student_skill_mastery.evidence_count'));
  assert.ok(migration.includes('excluded.correct_count'));
  assert.ok(migration.includes('confidence=least(0.95,1-exp'));
  assert.ok(migration.includes('student_study_plan_items'));
});

test('review scheduling uses spaced-repetition intervals and validates grades', () => {
  assert.ok(migration.includes('review_practice_card'));
  assert.ok(migration.includes('v_interval:=case when v_repetitions=0 then 1 when v_repetitions=1 then 6'));
  assert.ok(migration.includes('p_grade is null or p_grade<0 or p_grade>5'));
});

test('question and review-card publishing require super-admin review', () => {
  for (const fn of ['admin_create_practice_question','admin_review_practice_question','admin_create_review_card','admin_review_review_card']) assert.ok(migration.includes(fn));
  assert.ok(migration.includes("if not is_super_admin() then raise exception 'super_admin_required'"));
});

test('practice workspace is routable and invokes server-side grading and review RPCs', () => {
  assert.ok(html.includes('id="practice"'));
  assert.ok(html.includes('data-page-link="/practice"'));
  assert.ok(main.includes('initPracticeLab('));
  assert.ok(main.includes("'/practice':{selector:'#practice'"));
  assert.ok(moduleSource.includes("db.rpc('submit_practice_session'"));
  assert.ok(moduleSource.includes("db.rpc('review_practice_card'"));
  assert.ok(moduleSource.includes("db.rpc('complete_study_plan_item'"));
  assert.ok(!moduleSource.includes("select('id,subject_id,lesson_id,skill_code,skill_label,difficulty,question_type,prompt,options,source_label')"));
});


test('practice policies separate SELECT from content-management commands and add FK indexes', async () => {
  const patch = await readFile(new URL('../supabase/migrations/20261218085724_refine_practice_rls_and_fk_indexes.sql', import.meta.url), 'utf8');
  assert.ok(patch.includes('create policy practice_questions_select_scope'));
  assert.ok(patch.includes('create policy practice_questions_insert_scope'));
  assert.ok(patch.includes('create policy review_cards_select_scope'));
  assert.ok(patch.includes('create policy review_cards_insert_super_admin'));
  assert.ok(patch.includes('practice_attempt_answers_question_fk_idx'));
  assert.ok(patch.includes('student_review_schedule_card_fk_idx'));
  assert.ok(patch.includes('student_study_plan_items_source_attempt_fk_idx'));
});

test('practice RLS policies cache auth helper calls with scalar SELECTs', async () => {
  const patch = await readFile(new URL('../supabase/migrations/20261218085806_optimize_practice_rls_initplans.sql', import.meta.url), 'utf8');
  assert.ok(patch.includes('(select auth.uid())'));
  assert.ok(patch.includes('(select current_profile_role())'));
  assert.ok(patch.includes('(select current_institution_id())'));
  assert.ok(patch.includes('(select is_super_admin())'));
});


test('written answers can be reviewed by assigned teachers with partial credit and audit attribution', async () => {
  const review = await readFile(new URL('../supabase/migrations/20261218090145_add_teacher_written_answer_review.sql', import.meta.url), 'utf8');
  const scope = await readFile(new URL('../supabase/migrations/20261218090530_fix_teacher_review_scope.sql', import.meta.url), 'utf8');
  assert.ok(review.includes('max_points numeric(6,2)'));
  assert.ok(review.includes('reviewed_by=v_reviewer'));
  assert.ok(review.includes('reviewed_at=now()'));
  assert.ok(review.includes('p_points>v_question.max_points'));
  assert.ok(review.includes('student_skill_mastery'));
  assert.ok(scope.includes('public.can_review_student_practice(student_id)'));
  assert.ok(scope.includes("cgm.member_role='student'"));
  assert.ok(scope.includes('reviewer.institution_id=student.institution_id'));
  assert.ok(moduleSource.includes('loadTeacherReviewQueue'));
  assert.ok(moduleSource.includes("db.rpc('review_practice_answer'"));
  assert.ok(html.includes('id="teacherReviewPanel"'));
});

test('mastery estimates use smoothing and recommendation thresholds require accumulated evidence', async () => {
  const smooth = await readFile(new URL('../supabase/migrations/20261218090607_smooth_mastery_and_recommendation_threshold.sql', import.meta.url), 'utf8');
  assert.ok(smooth.includes('(v_skill.correct_count + 2)::numeric/(v_skill.evidence_count + 4)'));
  assert.ok(smooth.includes('student_skill_mastery.correct_count + excluded.correct_count + 2'));
  assert.ok(smooth.includes('v_skill.evidence_count >= 3'));
  assert.ok(smooth.includes('v_skill_score<0.6'));
});


test('teacher review is limited to submitted attempts awaiting review', async () => {
  const guard = await readFile(new URL('../supabase/migrations/20261219101644_guard_written_answer_review_submission.sql', import.meta.url), 'utf8');
  assert.ok(guard.includes('attempt_not_ready_for_review'));
  assert.ok(moduleSource.includes(".eq('practice_attempts.status', 'needs_review')"));
});
