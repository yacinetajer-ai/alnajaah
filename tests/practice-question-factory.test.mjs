import test from "node:test";
import assert from "node:assert/strict";
import {
  isProviderQualifiedFree, selectQualifiedFreeProviders,
  questionFingerprint, questionSimilarity, validateFactoryQuestion, runQuestionFactory
} from "../src/practice-question-factory.js";

const now = "2026-12-20T12:00:00.000Z";
const verifiedProvider = (id, priority = 1, extra = {}) => ({
  id, name: id, is_enabled: true, qualification_status: "qualified_free",
  free_tier_verified: true, question_json_capable: true,
  qualified_tasks: ["question_generation"], free_quota_remaining: 100,
  free_verified_at: "2026-12-20T00:00:00.000Z",
  qualification_expires_at: "2026-12-31T00:00:00.000Z",
  question_generation_priority: priority, last_status: "healthy", ...extra
});
const lesson = {
  id: "lesson-1", subject_id: "subject-1", title: "الكسور",
  verified: true, curriculum_reference: "منهاج الرياضيات 4 متوسط، مرجع موثق",
  official_order_index: 3, content: "محتوى الدرس الموثق"
};
const question = (n, overrides = {}) => ({
  subject_id: lesson.subject_id, lesson_id: lesson.id,
  prompt: `في تطبيق الدرس رقم ${n}، احسب القيمة المطلوبة باستعمال القاعدة المناسبة والمعطيات المعطاة.`,
  question_type: "multiple_choice",
  options: [{ label: "الخيار الأول", value: String(n) }, { label: "الخيار الثاني", value: String(n + 1000) }],
  correct_answer: String(n), explanation: "نطبق القاعدة المناسبة على المعطيات ثم نتحقق من الناتج.",
  skill_code: "fraction-calculation", skill_label: "حساب الكسور",
  learning_objective: "تطبيق قواعد الحساب على الكسور", difficulty: 2,
  ...overrides
});

test("provider qualification requires explicit, current free-tier proof and remaining quota", () => {
  assert.equal(isProviderQualifiedFree(verifiedProvider("free"), now), true);
  assert.equal(isProviderQualifiedFree(verifiedProvider("paid", 1, { qualification_status: "qualified_limited" }), now), false);
  assert.equal(isProviderQualifiedFree(verifiedProvider("unknown", 1, { free_tier_verified: false }), now), false);
  assert.equal(isProviderQualifiedFree(verifiedProvider("empty", 1, { free_quota_remaining: 0 }), now), false);
  assert.equal(isProviderQualifiedFree(verifiedProvider("expired", 1, { qualification_expires_at: "2026-12-20T11:59:59Z" }), now), false);
  assert.deepEqual(selectQualifiedFreeProviders([
    verifiedProvider("third", 3), verifiedProvider("first", 1),
    verifiedProvider("paid", 0, { qualification_status: "qualified_limited" })
  ], now).map(item => item.id), ["first", "third"]);
});

test("Arabic fingerprints normalize diacritics and punctuation and similarity detects near duplicates", () => {
  assert.equal(questionFingerprint("مَا هِيَ الْمُعَادَلَةُ؟"), questionFingerprint("ما هي المعادلة"));
  assert.ok(questionSimilarity("احسب مساحة المثلث باستعمال القاعدة", "احسب مساحة المثلث باستعمال القاعدة المناسبة") > 0.7);
});

test("question validation enforces curriculum linkage, exact option answer, and numeric correctness", () => {
  assert.equal(validateFactoryQuestion(question(1), lesson).valid, true);
  assert.ok(validateFactoryQuestion(question(2, { lesson_id: "other" }), lesson).errors.includes("lesson_mismatch"));
  assert.ok(validateFactoryQuestion(question(3, { correct_answer: "not-an-option" }), lesson).errors.includes("invalid_multiple_choice_answer"));
  assert.ok(validateFactoryQuestion(question(4, { verification: { kind: "numeric", expected_answer: 5 } }), lesson).errors.includes("numeric_answer_mismatch"));
  assert.ok(validateFactoryQuestion(question(5), { ...lesson, verified: false }).errors.includes("lesson_curriculum_reference_unverified"));
});

test("factory stops before generation when no model has verified free quota", async () => {
  let calls = 0;
  const result = await runQuestionFactory({
    lesson, providers: [verifiedProvider("paid", 1, { qualification_status: "qualified_limited" })],
    reserveFreeQuota: async () => { calls++; return true; },
    generateBatch: async () => { calls++; return []; },
    verifyAnswer: async () => true, saveDraft: async () => true, now
  });
  assert.equal(result.status, "waiting_for_qualified_free_provider");
  assert.equal(calls, 0);
});

test("factory uses deterministic adapters to fill a 100-question review batch in bounded calls", async () => {
  const provider = verifiedProvider("mock-free");
  let generated = 0, reserved = 0, saved = 0;
  const result = await runQuestionFactory({
    lesson, providers: [provider], targetAccepted: 100, maxBatches: 20, now,
    reserveFreeQuota: async (candidate, count) => {
      assert.equal(candidate.id, "mock-free");
      assert.equal(count, 1);
      reserved++;
      return true;
    },
    generateBatch: async (_candidate, request) => {
      generated++;
      return Array.from({ length: request.count }, (_, index) => {
        const id = (generated - 1) * 5 + index + 1;
        const topics = ["المثلثات", "المعادلات", "الكسور", "النسب", "الزوايا"];
        return question(id, { prompt: "في موضوع " + topics[id % topics.length] + " حل المسألة رمز" + id + " باستعمال مفهوم" + id + " ثم تحقق من النتيجة وفق المعطيات الجديدة.", skill_code: "skill-" + id, learning_objective: "objective-" + id });
      });
    },
    verifyAnswer: async () => ({ verified: true }),
    saveDraft: async item => {
      assert.equal(item.status, "draft");
      assert.equal(item.question_origin, "ai_generated");
      saved++;
      return { saved: true, created: true };
    }
  });
  assert.equal(result.status, "completed_pending_human_review");
  assert.equal(result.accepted, 100);
  assert.equal(result.pendingReview, 100);
  assert.equal(result.batches, 20);
  assert.equal(generated, 20);
  assert.equal(reserved, 20);
  assert.equal(saved, 100);
});

test("factory rejects structurally invalid and independently unverified questions", async () => {
  let saved = 0;
  const result = await runQuestionFactory({
    lesson, providers: [verifiedProvider("mock")], targetAccepted: 2, maxBatches: 1, now,
    reserveFreeQuota: async () => true,
    generateBatch: async () => [
      question(1, { correct_answer: "missing" }),
      question(2)
    ],
    verifyAnswer: async () => ({ verified: false, reason: "answer_uncertain" }),
    saveDraft: async () => { saved++; return true; }
  });
  assert.equal(result.accepted, 0);
  assert.equal(result.rejected, 2);
  assert.equal(saved, 0);
  assert.equal(result.rejectedReasons.invalid_multiple_choice_answer, 1);
  assert.equal(result.rejectedReasons.answer_uncertain, 1);
});

test("factory detects same-family near-duplicates and does not publish saved drafts", async () => {
  const base = question(1);
  const near = question(2, {
    prompt: "في تطبيق الدرس رقم 1 احسب القيمة المطلوبة باستعمال القاعدة المناسبة والمعطيات المعطاة.",
    options: base.options, correct_answer: base.correct_answer
  });
  let saved = 0;
  const result = await runQuestionFactory({
    lesson, providers: [verifiedProvider("mock")], existingQuestions: [base],
    targetAccepted: 2, maxBatches: 1, now,
    reserveFreeQuota: async () => true,
    generateBatch: async () => [near, question(3, { prompt: "حل تمرين هندسي مختلف حول الزوايا المتقابلة بالرأس باستعمال خاصية التوازي ثم تحقق من النتيجة.", skill_code: "geometry-angles", learning_objective: "استنتاج علاقة الزوايا المتقابلة" })],
    verifyAnswer: async () => true,
    saveDraft: async item => { saved++; assert.equal(item.status, "draft"); return { saved: true, created: true }; }
  });
  assert.equal(result.duplicates, 1);
  assert.equal(result.accepted, 1);
  assert.equal(saved, 1);
});

test("factory falls back at most once per failed provider and never selects a paid alternative", async () => {
  const providers = [
    verifiedProvider("primary", 1),
    verifiedProvider("paid", 2, { qualification_status: "qualified_limited" }),
    verifiedProvider("backup", 3)
  ];
  const calls = [];
  const result = await runQuestionFactory({
    lesson, providers, targetAccepted: 1, maxBatches: 1, now,
    reserveFreeQuota: async () => true,
    generateBatch: async provider => {
      calls.push(provider.id);
      if (provider.id === "primary") throw Object.assign(new Error("temporary failure"), { code: "timeout" });
      return [question(9)];
    },
    verifyAnswer: async () => true,
    saveDraft: async () => ({ saved: true, created: true })
  });
  assert.deepEqual(calls, ["primary", "backup"]);
  assert.equal(result.accepted, 1);
  assert.equal(result.providerAttempts, 2);
});

test("factory falls back when a provider returns only rejected questions", async () => {
  const providers = [verifiedProvider("low-quality", 1), verifiedProvider("backup-quality", 2)];
  const calls = [];
  const result = await runQuestionFactory({
    lesson, providers, targetAccepted: 1, maxBatches: 2, now,
    reserveFreeQuota: async () => true,
    generateBatch: async provider => {
      calls.push(provider.id);
      return provider.id === "low-quality"
        ? [question(10, { correct_answer: "not-an-option" })]
        : [question(11)];
    },
    verifyAnswer: async () => true,
    saveDraft: async () => ({ saved: true, created: true })
  });
  assert.deepEqual(calls, ["low-quality", "backup-quality"]);
  assert.equal(result.rejected, 1);
  assert.equal(result.accepted, 1);
});

test("quota reservation denial skips a provider without making a generation request", async () => {
  let generated = 0;
  const result = await runQuestionFactory({
    lesson, providers: [verifiedProvider("no-quota")], targetAccepted: 1, now,
    reserveFreeQuota: async () => false,
    generateBatch: async () => { generated++; return []; },
    verifyAnswer: async () => true, saveDraft: async () => true
  });
  assert.equal(generated, 0);
  assert.equal(result.status, "waiting_for_free_quota");
  assert.ok(result.errors.includes("no-quota: free_quota_reservation_denied"));
});
