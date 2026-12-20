const DEFAULT_POLICY = Object.freeze({
  lowWatermark: 50,
  refillBatch: 100,
  retryBaseMinutes: 15,
  retryMaxMinutes: 360,
  maxRetries: 5
});

function asNonNegativeInteger(value, label) {
  const number = Number(value);
  if (!Number.isInteger(number) || number < 0) throw new TypeError(label + " must be a non-negative integer");
  return number;
}

export function normalizeInventoryPolicy(overrides = {}) {
  const policy = { ...DEFAULT_POLICY, ...overrides };
  for (const key of ["lowWatermark", "refillBatch", "retryBaseMinutes", "retryMaxMinutes", "maxRetries"]) {
    policy[key] = asNonNegativeInteger(policy[key], key);
  }
  if (policy.refillBatch < 1 || policy.retryBaseMinutes < 1 || policy.retryMaxMinutes < policy.retryBaseMinutes || policy.maxRetries < 1) {
    throw new RangeError("invalid lesson inventory policy");
  }
  return Object.freeze(policy);
}

/**
 * Each lesson owns its own approved-question stock. When stock reaches 50
 * or less, request a batch of 100 accepted questions for that lesson only.
 * The count is based on published questions, never drafts or rejected rows.
 */
export function planLessonReplenishment({
  lessonId,
  approvedCount,
  activeRun = null,
  policy: policyOverrides = {}
}) {
  if (!String(lessonId || "").trim()) throw new TypeError("lessonId is required");
  const count = asNonNegativeInteger(approvedCount, "approvedCount");
  const policy = normalizeInventoryPolicy(policyOverrides);
  if (activeRun && ["queued", "claimed", "running"].includes(String(activeRun.status))) {
    return { lessonId, status: "already_running", approvedCount: count, requestedAcceptedCount: 0, reason: "active_run_exists" };
  }
  if (count > policy.lowWatermark) {
    return { lessonId, status: "healthy", approvedCount: count, requestedAcceptedCount: 0, reason: "above_low_watermark" };
  }
  return {
    lessonId,
    status: "queued",
    approvedCount: count,
    requestedAcceptedCount: policy.refillBatch,
    projectedApprovedCount: count + policy.refillBatch,
    reason: "at_or_below_low_watermark"
  };
}

/** Exponential retry delay with a hard ceiling; no timers or network calls. */
export function calculateReplenishmentRetry({
  attempt,
  now = new Date(),
  policy: policyOverrides = {}
}) {
  const policy = normalizeInventoryPolicy(policyOverrides);
  const retry = asNonNegativeInteger(attempt, "attempt");
  if (retry < 1 || retry > policy.maxRetries) {
    return { retryable: false, nextAttemptAt: null, delayMinutes: null };
  }
  const delayMinutes = Math.min(policy.retryMaxMinutes, policy.retryBaseMinutes * (2 ** (retry - 1)));
  const timestamp = new Date(now).getTime();
  if (!Number.isFinite(timestamp)) throw new TypeError("now must be a valid date");
  return {
    retryable: true,
    nextAttemptAt: new Date(timestamp + delayMinutes * 60_000).toISOString(),
    delayMinutes
  };
}

function normalizedText(value) {
  return String(value || "")
    .normalize("NFKC")
    .toLocaleLowerCase("ar")
    .replace(/[\u064B-\u065F\u0670]/g, "")
    .replace(/[ـ]/g, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** A stable comparison key for deduplicating a prompt inside a lesson/family. */
export function questionPromptFingerprint(value) {
  return normalizedText(value);
}

/**
 * Selects at most one variant from each family in a session.
 * Unseen variants are preferred; when all variants were seen, the least
 * recently seen variant wins. The caller persists exposures after session
 * creation/submission; this function itself is pure and side-effect free.
 */
export function selectUnseenQuestionVariants(candidates = [], exposures = [], requestedCount = 10) {
  const limit = Math.max(0, Math.min(50, asNonNegativeInteger(requestedCount, "requestedCount")));
  const exposureByQuestion = new Map(exposures.map((item) => [String(item.question_id), item]));
  const eligible = candidates.filter((item) =>
    item && item.id && item.family_id && item.status === "published" && String(item.prompt || "").trim()
  );
  const ranked = eligible.map((item) => {
    const exposure = exposureByQuestion.get(String(item.id));
    const seen = Number(exposure?.exposure_count || 0) > 0;
    const lastSeen = exposure?.last_seen_at ? new Date(exposure.last_seen_at).getTime() : 0;
    return { item, seen, lastSeen: Number.isFinite(lastSeen) ? lastSeen : 0 };
  }).sort((a, b) =>
    Number(a.seen) - Number(b.seen) ||
    a.lastSeen - b.lastSeen ||
    String(a.item.created_at || "").localeCompare(String(b.item.created_at || "")) ||
    String(a.item.id).localeCompare(String(b.item.id))
  );
  if (limit === 0) return [];
  const selected = [];
  const usedFamilies = new Set();
  for (const entry of ranked) {
    const familyId = String(entry.item.family_id);
    if (usedFamilies.has(familyId)) continue;
    selected.push(entry.item);
    usedFamilies.add(familyId);
    if (selected.length >= limit) break;
  }
  return selected;
}

/** Keep alternate variants attached to the same learning objective. */
export function validateQuestionVariant(original, variant) {
  if (!original || !variant) throw new TypeError("original and variant are required");
  const fields = ["subject_id", "lesson_id", "skill_code", "question_type", "difficulty"];
  const mismatches = fields.filter((field) => String(original[field] ?? "") !== String(variant[field] ?? ""));
  if (mismatches.length) {
    return { valid: false, mismatches, requiresHumanReview: true };
  }
  const prompt = normalizedText(variant.prompt);
  if (prompt.length < 12 || prompt.length > 6000) {
    return { valid: false, mismatches: ["prompt"], requiresHumanReview: true };
  }
  return { valid: true, mismatches: [], requiresHumanReview: true };
}

/** Prompt contract for paraphrase generation; never changes the learning objective. */
export function buildQuestionVariantInstruction(question) {
  if (!question || !String(question.prompt || "").trim()) throw new TypeError("question prompt is required");
  return [
    "أعد صياغة السؤال الآتي بصياغة عربية مختلفة وواضحة لتلميذ السنة الرابعة متوسط.",
    "حافظ على المهارة والهدف التعليمي ومستوى الصعوبة ونوع السؤال دون تغيير.",
    "لا تضف معلومة من خارج الدرس، ولا تكشف الإجابة في نص السؤال.",
    "حافظ على صحة مفتاح الإجابة؛ وإذا استلزم تغيير المعطيات تغيير المفتاح فأعد المعطيات الأصلية ولا تخمّن.",
    "لا تنشئ نسخة قريبة لفظياً من السؤال الأصلي؛ غيّر بنية العبارة مع بقاء المطلوب نفسه.",
    "أعد JSON فقط بالحقول: prompt, options, correct_answer, explanation, skill_code, skill_label, difficulty, question_type.",
    "السؤال الأصلي: " + String(question.prompt).trim(),
    "المهارة: " + String(question.skill_label || question.skill_code || ""),
    "نوع السؤال: " + String(question.question_type || ""),
    "مستوى الصعوبة: " + String(question.difficulty || "")
  ].join("\n");
}

export { DEFAULT_POLICY as DEFAULT_LESSON_INVENTORY_POLICY };


/**
 * Pure scheduler selection for a free external runner (for example, a
 * repository workflow). It only returns due lessons; it does not start jobs,
 * call providers, or mutate inventory records.
 */
export function selectDueLessonReplenishments(inventories = [], {
  now = new Date(),
  maxLessons = 20,
  policy: policyOverrides = {}
} = {}) {
  const policy = normalizeInventoryPolicy(policyOverrides);
  const nowMs = new Date(now).getTime();
  if (!Number.isFinite(nowMs)) throw new TypeError("now must be a valid date");
  const limit = Math.max(1, Math.min(100, asNonNegativeInteger(maxLessons, "maxLessons")));
  const seen = new Set();
  return inventories
    .filter((item) => {
      if (!item || !item.lesson_id || item.is_published === false || item.generation_enabled === false) return false;
      const lessonId = String(item.lesson_id);
      if (seen.has(lessonId)) return false;
      seen.add(lessonId);
      if (item.active_run && ["queued", "claimed", "running"].includes(String(item.active_run.status))) return false;
      const dueMs = item.next_run_at ? new Date(item.next_run_at).getTime() : 0;
      if (!Number.isFinite(dueMs) || dueMs > nowMs) return false;
      return Number(item.approved_count || 0) <= policy.lowWatermark;
    })
    .sort((a, b) =>
      (a.next_run_at ? new Date(a.next_run_at).getTime() : 0) -
      (b.next_run_at ? new Date(b.next_run_at).getTime() : 0) ||
      String(a.lesson_id).localeCompare(String(b.lesson_id))
    )
    .slice(0, limit)
    .map((item) => planLessonReplenishment({
      lessonId: String(item.lesson_id),
      approvedCount: Number(item.approved_count || 0),
      policy
    }));
}
