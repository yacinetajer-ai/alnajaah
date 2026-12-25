import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_LESSON_INVENTORY_POLICY,
  planLessonReplenishment,
  calculateReplenishmentRetry,
  questionPromptFingerprint,
  selectUnseenQuestionVariants,
  validateQuestionVariant,
  buildQuestionVariantInstruction,
  selectDueLessonReplenishments
} from '../src/question-inventory.js';

test('lesson stock is independent and queues exactly 100 accepted questions at 50 or below', () => {
  const lessonA = planLessonReplenishment({ lessonId: 'lesson-a', approvedCount: 50 });
  const lessonB = planLessonReplenishment({ lessonId: 'lesson-b', approvedCount: 51 });
  const lessonC = planLessonReplenishment({ lessonId: 'lesson-c', approvedCount: 0 });
  assert.equal(lessonA.requestedAcceptedCount, 100);
  assert.equal(lessonA.projectedApprovedCount, 150);
  assert.equal(lessonB.status, 'healthy');
  assert.equal(lessonB.requestedAcceptedCount, 0);
  assert.equal(lessonC.requestedAcceptedCount, 100);
  assert.equal(lessonC.projectedApprovedCount, 100);
  assert.equal(DEFAULT_LESSON_INVENTORY_POLICY.lowWatermark, 50);
  assert.equal(DEFAULT_LESSON_INVENTORY_POLICY.refillBatch, 100);
});

test('lesson replenishment never opens a duplicate active run for the same lesson', () => {
  const result = planLessonReplenishment({
    lessonId: 'lesson-a',
    approvedCount: 12,
    activeRun: { status: 'running', id: 'run-1' }
  });
  assert.equal(result.status, 'already_running');
  assert.equal(result.requestedAcceptedCount, 0);
});

test('replenishment retry uses capped exponential backoff and stops after the retry limit', () => {
  const now = '2026-12-20T12:00:00.000Z';
  assert.equal(calculateReplenishmentRetry({ attempt: 1, now }).delayMinutes, 15);
  assert.equal(calculateReplenishmentRetry({ attempt: 2, now }).delayMinutes, 30);
  assert.equal(calculateReplenishmentRetry({ attempt: 3, now }).delayMinutes, 60);
  assert.equal(calculateReplenishmentRetry({ attempt: 5, now }).delayMinutes, 240);
  assert.equal(calculateReplenishmentRetry({ attempt: 6, now }).retryable, false);
});

test('Arabic prompt fingerprints normalize diacritics and punctuation for duplicate checks', () => {
  assert.equal(questionPromptFingerprint('مَا هِيَ الْمُعَادَلَةُ؟'), questionPromptFingerprint('ما هي المعادلة'));
});

test('variant selection prefers unseen questions and returns no more than one variant per family', () => {
  const candidates = [
    { id: 'q1', family_id: 'f1', status: 'published', prompt: 'سؤال أصلي طويل' },
    { id: 'q2', family_id: 'f1', status: 'published', prompt: 'صياغة بديلة للسؤال' },
    { id: 'q3', family_id: 'f2', status: 'published', prompt: 'سؤال آخر طويل' },
    { id: 'q4', family_id: 'f3', status: 'draft', prompt: 'مسودة لا تعرض' }
  ];
  const exposures = [
    { question_id: 'q1', exposure_count: 2, last_seen_at: '2026-12-19T12:00:00Z' }
  ];
  const selected = selectUnseenQuestionVariants(candidates, exposures, 10);
  assert.deepEqual(selected.map(item => item.id), ['q2', 'q3']);
  assert.equal(new Set(selected.map(item => item.family_id)).size, selected.length);
});

test('variant metadata cannot silently drift from its original lesson or skill', () => {
  const original = { subject_id: 's1', lesson_id: 'l1', skill_code: 'fractions', question_type: 'multiple_choice', difficulty: 2, prompt: 'ما ناتج جمع كسرين مختلفي المقام؟' };
  const valid = { ...original, prompt: 'كيف تحسب مجموع كسرين لهما مقامان مختلفان؟' };
  assert.equal(validateQuestionVariant(original, valid).valid, true);
  assert.deepEqual(validateQuestionVariant(original, { ...valid, lesson_id: 'l2' }).mismatches, ['lesson_id']);
  assert.equal(validateQuestionVariant(original, valid).requiresHumanReview, true);
});

test('variant generation instruction preserves objective and requires JSON without revealing answers', () => {
  const prompt = buildQuestionVariantInstruction({ prompt: 'ما ناتج جمع 1/2 و1/3؟', skill_label: 'جمع الكسور', question_type: 'multiple_choice', difficulty: 2 });
  assert.match(prompt, /حافظ على المهارة والهدف التعليمي/);
  assert.match(prompt, /لا تكشف الإجابة/);
  assert.match(prompt, /أعد JSON فقط/);
});


test('free scheduler selects only due low-stock lessons and skips active or unpublished lessons', () => {
  const due = selectDueLessonReplenishments([
    { lesson_id: 'lesson-a', approved_count: 50, next_run_at: '2026-12-20T10:00:00Z', is_published: true },
    { lesson_id: 'lesson-b', approved_count: 12, next_run_at: '2026-12-20T10:00:00Z', is_published: true, active_run: { status: 'running' } },
    { lesson_id: 'lesson-c', approved_count: 80, next_run_at: '2026-12-20T10:00:00Z', is_published: true },
    { lesson_id: 'lesson-d', approved_count: 0, next_run_at: '2026-12-21T10:00:00Z', is_published: true },
    { lesson_id: 'lesson-e', approved_count: 20, next_run_at: '2026-12-20T09:00:00Z', is_published: false }
  ], { now: '2026-12-20T12:00:00Z' });
  assert.deepEqual(due.map(item => item.lessonId), ['lesson-a']);
  assert.equal(due[0].requestedAcceptedCount, 100);
});

test('free scheduler applies a bounded batch size and does not duplicate lesson rows', () => {
  const rows = [
    { lesson_id: 'lesson-a', approved_count: 20, is_published: true },
    { lesson_id: 'lesson-a', approved_count: 10, is_published: true },
    { lesson_id: 'lesson-b', approved_count: 30, is_published: true },
    { lesson_id: 'lesson-c', approved_count: 40, is_published: true }
  ];
  const due = selectDueLessonReplenishments(rows, { now: '2026-12-20T12:00:00Z', maxLessons: 2 });
  assert.deepEqual(due.map(item => item.lessonId), ['lesson-a', 'lesson-b']);
});
