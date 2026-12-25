const QUESTION_TYPES = new Set(["multiple_choice", "true_false", "short_answer", "essay"]);
const MAX_PROVIDER_FALLBACKS = 3;
const MAX_BATCH_SIZE = 5;

function text(value) {
  return String(value ?? "").normalize("NFKC").toLocaleLowerCase("ar")
    .replace(/[\u064B-\u065F\u0670]/g, "")
    .replace(/[ـ]/g, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ").trim();
}

export function questionFingerprint(prompt) {
  return text(prompt);
}

function tokenSet(value) {
  return new Set(text(value).split(" ").filter(token => token.length > 1));
}

export function questionSimilarity(left, right) {
  const a = tokenSet(left), b = tokenSet(right);
  if (!a.size && !b.size) return 1;
  let overlap = 0;
  for (const token of a) if (b.has(token)) overlap++;
  return overlap / (a.size + b.size - overlap || 1);
}

/**
 * A healthy key is not proof of a free plan. Qualification requires an explicit,
 * unexpired free-tier attestation, remaining quota, and question-generation capability.
 */
export function isProviderQualifiedFree(provider, now = new Date()) {
  if (!provider || provider.is_enabled !== true || provider.last_status !== "healthy") return false;
  if (provider.qualification_status !== "qualified_free") return false;
  if (provider.free_tier_verified !== true || provider.question_json_capable !== true) return false;
  if (!Array.isArray(provider.qualified_tasks) || !provider.qualified_tasks.includes("question_generation")) return false;
  if (!Number.isFinite(Number(provider.free_quota_remaining)) || Number(provider.free_quota_remaining) < 1) return false;
  if (!provider.free_verified_at || !provider.qualification_expires_at) return false;
  const verifiedAt = new Date(provider.free_verified_at).getTime();
  const expiresAt = new Date(provider.qualification_expires_at).getTime();
  const nowAt = new Date(now).getTime();
  return Number.isFinite(verifiedAt) && Number.isFinite(expiresAt) &&
    Number.isFinite(nowAt) && verifiedAt <= nowAt && expiresAt > nowAt;
}

export function selectQualifiedFreeProviders(providers = [], now = new Date(), limit = MAX_PROVIDER_FALLBACKS) {
  const cap = Math.max(1, Math.min(MAX_PROVIDER_FALLBACKS, Number(limit) || MAX_PROVIDER_FALLBACKS));
  return providers.filter(provider => isProviderQualifiedFree(provider, now))
    .sort((a, b) => Number(a.question_generation_priority ?? a.priority ?? 100) -
      Number(b.question_generation_priority ?? b.priority ?? 100))
    .slice(0, cap);
}

function answerMatchesOption(question) {
  const options = Array.isArray(question.options) ? question.options : [];
  const answer = JSON.stringify(question.correct_answer);
  return options.filter(option => JSON.stringify(option?.value) === answer).length === 1 &&
    new Set(options.map(option => JSON.stringify(option?.value))).size === options.length;
}

export function validateFactoryQuestion(question, lesson, context = {}) {
  const errors = [];
  if (!lesson || lesson.verified !== true || !lesson.curriculum_reference || (!Number.isInteger(lesson.official_order_index) || lesson.official_order_index < 1)) {
    errors.push("lesson_curriculum_reference_unverified");
  }
  if (!question || typeof question !== "object" || Array.isArray(question)) {
    return { valid: false, errors: ["question_must_be_object"] };
  }
  if (String(question.subject_id ?? "") !== String(lesson?.subject_id ?? "")) errors.push("subject_mismatch");
  if (String(question.lesson_id ?? "") !== String(lesson?.id ?? "")) errors.push("lesson_mismatch");
  if (!String(question.prompt ?? "").trim() || text(question.prompt).length < 12 || text(question.prompt).length > 6000) errors.push("invalid_prompt");
  if (!QUESTION_TYPES.has(question.question_type)) errors.push("unsupported_question_type");
  if (!String(question.skill_code ?? "").trim() || !String(question.skill_label ?? "").trim()) errors.push("missing_skill");
  if (!String(question.learning_objective ?? "").trim()) errors.push("missing_learning_objective");
  if (!String(question.explanation ?? "").trim()) errors.push("missing_explanation");
  if (![1, 2, 3].includes(Number(question.difficulty))) errors.push("invalid_difficulty");
  if (question.question_type === "multiple_choice") {
    const options = Array.isArray(question.options) ? question.options : [];
    if (options.length < 2 || options.length > 6 ||
        options.some(option => !String(option?.label ?? "").trim() || option.value === undefined) ||
        !answerMatchesOption(question)) errors.push("invalid_multiple_choice_answer");
  } else if (question.question_type === "true_false") {
    if (typeof question.correct_answer !== "boolean") errors.push("invalid_true_false_answer");
  } else if (!String(question.correct_answer ?? "").trim() || String(question.correct_answer).trim().length < 2) {
    errors.push("missing_written_answer");
  }
  if (context.expectedDifficulty && Number(question.difficulty) !== Number(context.expectedDifficulty)) errors.push("difficulty_mismatch");
  if (context.expectedType && question.question_type !== context.expectedType) errors.push("question_type_mismatch");

  // Deterministic arithmetic check when the question carries a machine-checkable
  // expected value. Uncheckable answers must be reviewed by a qualified verifier.
  if (question.verification?.kind === "numeric") {
    const expected = Number(question.verification.expected_answer);
    const actual = Number(question.correct_answer);
    const tolerance = Math.max(0, Number(question.verification.tolerance) || 0);
    if (!Number.isFinite(expected) || !Number.isFinite(actual) || Math.abs(expected - actual) > tolerance) {
      errors.push("numeric_answer_mismatch");
    }
  }
  return { valid: errors.length === 0, errors };
}

function familySignature(question) {
  return [
    question.subject_id, question.lesson_id, question.skill_code,
    text(question.learning_objective), question.question_type, Number(question.difficulty)
  ].join("|");
}

function isDuplicate(question, accepted, existingQuestions) {
  const candidates = [...existingQuestions, ...accepted];
  const signature = familySignature(question);
  const fingerprint = questionFingerprint(question.prompt);
  return candidates.some(existing => {
    if (String(existing.lesson_id) !== String(question.lesson_id)) return false;
    if (existing.family_id && question.family_id && String(existing.family_id) === String(question.family_id)) return true;
    const previous = questionFingerprint(existing.prompt);
    const similarity = questionSimilarity(previous, fingerprint);
    if (previous === fingerprint || similarity >= 0.82) return true;
    return familySignature(existing) === signature && similarity >= 0.65;
  });
}

/**
 * Adapter-driven factory. Provider, quota reservation and persistence are injected,
 * so CI can exercise the complete algorithm with deterministic local fakes.
 * Saved items are always drafts for human review; this function never publishes.
 */
export async function runQuestionFactory({
  lesson,
  providers = [],
  existingQuestions = [],
  targetAccepted = 100,
  maxBatches = 20,
  batchSize = MAX_BATCH_SIZE,
  now = new Date(),
  reserveFreeQuota,
  generateBatch,
  verifyAnswer,
  saveDraft,
  onProgress = () => {}
}) {
  if (!lesson?.id || !lesson?.subject_id) throw new TypeError("verified lesson metadata is required");
  if (lesson.verified !== true || !lesson.curriculum_reference || !Number.isInteger(lesson.official_order_index)) {
    return { status: "blocked_unverified_curriculum", accepted: 0, rejected: 0, duplicates: 0, pendingReview: 0, errors: ["lesson_curriculum_reference_unverified"] };
  }
  if (typeof reserveFreeQuota !== "function" || typeof generateBatch !== "function" ||
      typeof verifyAnswer !== "function" || typeof saveDraft !== "function") {
    throw new TypeError("factory adapters are required");
  }
  const eligible = selectQualifiedFreeProviders(providers, now);
  if (!eligible.length) {
    return { status: "waiting_for_qualified_free_provider", accepted: 0, rejected: 0, duplicates: 0, pendingReview: 0, errors: ["no_qualified_free_provider"] };
  }

  const target = Math.max(1, Math.min(100, Number(targetAccepted) || 100));
  const batchLimit = Math.max(1, Math.min(20, Number(maxBatches) || 20));
  const size = Math.max(1, Math.min(MAX_BATCH_SIZE, Number(batchSize) || MAX_BATCH_SIZE));
  const accepted = [], errors = [], rejectedReasons = {};
  let rejected = 0, duplicates = 0, providerIndex = 0, batches = 0, providerCalls = 0, quotaBlocked = false;

  while (accepted.length < target && batches < batchLimit && providerIndex < eligible.length) {
    const provider = eligible[providerIndex];
    const requested = Math.min(size, target - accepted.length);
    let generated = null;
    let selectedProvider = provider;

    // A batch gets at most one attempt per eligible provider. A failed provider
    // is skipped; no unbounded retry loop and no unqualified fallback is possible.
    while (providerIndex < eligible.length && generated === null) {
      const candidate = eligible[providerIndex];
      const reserved = await reserveFreeQuota(candidate, 1, now);
      if (reserved !== true) {
        errors.push(candidate.name + ": free_quota_reservation_denied");
        quotaBlocked = true;
        providerIndex++;
        continue;
      }
      providerCalls++;
      try {
        generated = await generateBatch(candidate, {
          lesson, count: requested, batchNumber: batches + 1,
          temperature: 0.2, timeoutMs: 45000,
          idempotencyKey: lesson.id + ":" + (batches + 1) + ":" + target
        });
        if (!Array.isArray(generated)) throw new Error("provider_output_must_be_array");
        if (generated.length > requested) generated = generated.slice(0, requested);
      } catch (error) {
        errors.push(candidate.name + ": " + String(error?.code || error?.message || "provider_failure").slice(0, 180));
        providerIndex++;
        generated = null;
      }
    }
    if (generated === null) break;
    batches++;
    const acceptedBeforeBatch = accepted.length;
    const rejectedBeforeBatch = rejected;
    const duplicatesBeforeBatch = duplicates;

    for (let index = 0; index < generated.length; index++) {
      const question = generated[index];
      const validation = validateFactoryQuestion(question, lesson);
      if (!validation.valid) {
        rejected++;
        for (const reason of validation.errors) rejectedReasons[reason] = (rejectedReasons[reason] || 0) + 1;
        continue;
      }
      if (isDuplicate(question, accepted, existingQuestions)) {
        duplicates++;
        continue;
      }
      let answerResult;
      try { answerResult = await verifyAnswer(question, lesson); }
      catch { answerResult = { verified: false, reason: "independent_verification_failed" }; }
      if (answerResult !== true && answerResult?.verified !== true) {
        rejected++;
        const reason = String(answerResult?.reason || "answer_not_independently_verified").slice(0, 120);
        rejectedReasons[reason] = (rejectedReasons[reason] || 0) + 1;
        continue;
      }
      const idempotencyKey = lesson.id + ":" + questionFingerprint(question.prompt);
      let saved;
      try {
        saved = await saveDraft({
          ...question, status: "draft", question_origin: "ai_generated",
          curriculum_reference: lesson.curriculum_reference,
          official_order_index: lesson.official_order_index,
          idempotencyKey
        });
      } catch {
        saved = null;
      }
      if (saved?.created !== true) {
        if (saved?.alreadyExists === true) duplicates++;
        else {
          rejected++;
          rejectedReasons.persistence_failed = (rejectedReasons.persistence_failed || 0) + 1;
        }
        continue;
      }
      accepted.push(question);
      if (accepted.length >= target) break;
    }
    onProgress({ batches, accepted: accepted.length, rejected, duplicates, provider: selectedProvider.name });
    if (accepted.length === acceptedBeforeBatch && (generated.length === 0 || rejected > rejectedBeforeBatch || duplicates > duplicatesBeforeBatch)) {
      providerIndex++;
    }
  }
  const status = accepted.length >= target ? "completed_pending_human_review" :
    eligible.length === 0 ? "waiting_for_qualified_free_provider" :
    quotaBlocked && providerCalls === 0 ? "waiting_for_free_quota" :
    providerIndex >= eligible.length ? "providers_exhausted_partial" : "partial_pending_retry";
  return {
    status, accepted: accepted.length, rejected, duplicates,
    pendingReview: accepted.length, batches, providerAttempts: providerCalls,
    errors, rejectedReasons
  };
}
