export function classifyTask(messages = []) {
  const userMessages = Array.isArray(messages) ? messages.filter((message) => message?.role === "user") : [];
  let hasImage = false;
  const text = userMessages.map((message) => {
    const content = message?.content;
    if (Array.isArray(content)) {
      hasImage ||= content.some((part) => part?.type === "image_url" || part?.type === "image");
      return content.filter((part) => part?.type === "text").map((part) => String(part.text || "")).join(" ");
    }
    if (content && typeof content === "object") return String(content.text || content.transcript || "");
    return String(content || "");
  }).join(" ").toLowerCase();

  if (hasImage) return "vision";
  if (/\`\`\`|\b(python|javascript|typescript|sql|html|css|react|node\.js)\b|برمجة|شفرة|كود|تصحيح خطأ|debug|stack trace/i.test(text)) return "coding";
  if (/رياضيات|مسألة|معادلة|متراجحة|احسب|حلّ|حل\s|جذر|نسبة|مثلث|طالس|مشتقة|تكامل|equation|algebra|\bmath\b/i.test(text)) return "math";
  if (/اكتب|صياغة|حرّر|حرر|ترجم|تلخيص|مقال|بحث|رسالة|\bemail\b|rewrite|translate|summarize/i.test(text)) return "writing";
  return "general";
}

export function providerCircuitStatus(provider = {}, now = Date.now()) {
  const timestamp = typeof now === "number" ? now : new Date(now).getTime();
  if (!Number.isFinite(timestamp)) throw new TypeError("now must be a valid timestamp");
  if (provider?.circuit_state !== "open") {
    return { allowed: true, state: provider?.circuit_state === "half_open" ? "half_open" : "closed", retryAt: null };
  }
  const openUntil = provider?.circuit_open_until ? new Date(provider.circuit_open_until).getTime() : NaN;
  if (!Number.isFinite(openUntil) || openUntil <= timestamp) {
    return { allowed: true, state: "half_open", retryAt: null };
  }
  return { allowed: false, state: "open", retryAt: new Date(openUntil).toISOString() };
}

export function transitionProviderCircuit(provider = {}, outcome = {}, options = {}) {
  const nowValue = options.now ?? new Date();
  const nowMs = typeof nowValue === "number" ? nowValue : new Date(nowValue).getTime();
  if (!Number.isFinite(nowMs)) throw new TypeError("now must be a valid timestamp");
  const failureThreshold = Math.max(1, Math.min(10, Number(options.failureThreshold) || 3));
  const cooldownMs = Math.max(1000, Math.min(3600000, Number(options.cooldownMs) || 300000));
  const status = String(outcome.status || "failure");
  if (status === "success") {
    return {
      ...provider,
      circuit_state: "closed",
      consecutive_failures: 0,
      circuit_open_until: null,
      last_success_at: new Date(nowMs).toISOString()
    };
  }
  const failureCode = String(outcome.failureCode || status);
  if (["quota_exhausted", "invalid_key", "permission_denied", "model_retired", "model_not_found", "invalid_output"].includes(failureCode)) {
    return { ...provider, circuit_state: provider.circuit_state || "closed", consecutive_failures: Number(provider.consecutive_failures || 0), circuit_open_until: provider.circuit_open_until || null };
  }
  const currentState = providerCircuitStatus(provider, nowMs).state;
  const failures = Number(provider.consecutive_failures || 0) + 1;
  const shouldOpen = currentState === "half_open" || failures >= failureThreshold;
  return {
    ...provider,
    consecutive_failures: failures,
    circuit_state: shouldOpen ? "open" : "closed",
    circuit_open_until: shouldOpen ? new Date(nowMs + cooldownMs).toISOString() : null
  };
}

export function prioritizeProviders(providers = [], task = "general") {
  const score = (provider) => {
    const model = (String(provider?.model_id || "") + " " + String(provider?.name || "")).toLowerCase();
    if (task === "vision") return /gemini|vision|omni|qwen-vl|gpt-4o/.test(model) ? 0 : 100;
    if (task === "coding") return /qwen|deepseek|gpt-oss|coder|code/.test(model) ? 0 : 20;
    if (task === "math") return /qwen|deepseek|gemini|gpt-oss/.test(model) ? 0 : 20;
    if (task === "writing") return /qwen|gemini|claude|gpt/.test(model) ? 0 : 20;
    return 0;
  };
  return [...providers].sort((a, b) => {
    const taskA = Number(a?.task_priorities?.[task]);
    const taskB = Number(b?.task_priorities?.[task]);
    const hasA = Number.isFinite(taskA), hasB = Number.isFinite(taskB);
    if (hasA || hasB) {
      if (!hasA) return 1;
      if (!hasB) return -1;
      if (taskA !== taskB) return taskA - taskB;
    }
    return score(a) - score(b) ||
      Number(a?.priority || 0) - Number(b?.priority || 0) ||
      String(a?.created_at || "").localeCompare(String(b?.created_at || ""));
  });
}

/**
 * Deterministic, network-free provider failover simulation.
 * Outcomes are keyed by provider id, model id, or name and contain
 * { status: "success" | failure code, latencyMs?: number }.
 * No credentials, HTTP calls, quota consumption, or provider state are touched.
 */
export function simulateProviderFallback(providers = [], task = "general", outcomes = {}, options = {}) {
  const maxAttempts = Math.max(1, Math.min(3, Number(options.maxAttempts) || 3));
  const now = options.now ?? Date.now();
  const eligible = providers.filter((provider) => {
    const circuit = providerCircuitStatus(provider, now);
    if (provider?.is_enabled === false || !circuit.allowed) return false;
    if (provider?.last_status && provider.last_status !== "healthy" && circuit.state !== "half_open") return false;
    const supported = provider?.supported_tasks;
    if (Array.isArray(supported) && !supported.includes(task)) return false;
    const capabilities = provider?.task_capabilities;
    if (capabilities && capabilities[task] === false) return false;
    if (task === "question_generation" && provider?.question_json_capable === false) return false;
    return true;
  });
  const ordered = prioritizeProviders(eligible, task);
  const attempts = [];
  for (const provider of ordered.slice(0, maxAttempts)) {
    const key = String(provider?.id || provider?.model_id || provider?.name || "");
    const outcome = outcomes[key] || {};
    const status = String(outcome.status || "unknown");
    attempts.push({
      provider: String(provider?.name || provider?.model_id || key),
      model: String(provider?.model_id || ""),
      status,
      latencyMs: Number.isFinite(Number(outcome.latencyMs)) ? Number(outcome.latencyMs) : null
    });
    if (status === "success") {
      return {
        ok: true,
        task,
        selectedProvider: attempts[attempts.length - 1].provider,
        selectedModel: attempts[attempts.length - 1].model,
        fallbackUsed: attempts.length > 1,
        attempts
      };
    }
  }
  return { ok: false, task, selectedProvider: null, selectedModel: null, fallbackUsed: false, attempts };
}

export function parseQuestionBatch(content, expectedCount) {
  const raw = String(content || "").trim()
    .replace(/^\`\`\`(?:json)?\s*/i, "")
    .replace(/\s*\`\`\`$/, "");
  let parsed;
  try { parsed = JSON.parse(raw); }
  catch { throw new Error("invalid_structured_output: response is not valid JSON"); }
  if (!Array.isArray(parsed)) throw new Error("invalid_structured_output: expected a JSON array");
  if (!Number.isInteger(expectedCount) || parsed.length !== expectedCount) {
    throw new Error("invalid_structured_output: question count mismatch");
  }
  if (parsed.some((item) => !item || typeof item !== "object" || Array.isArray(item))) {
    throw new Error("invalid_structured_output: every question must be an object");
  }
  return parsed;
}

export function classifyProviderFailure(message) {
  const value = String(message || "");
  if (/HTTP 401|مفتاح API غير صحيح/i.test(value)) return "invalid_key";
  if (/HTTP 403|لا توجد صلاحية/i.test(value)) return "permission_denied";
  if (/HTTP 410|end of life|no longer available|model.{0,30}(retired|deprecated)/i.test(value)) return "model_retired";
  if (/HTTP 404|النموذج أو المسار غير موجود|not a valid model id|model.{0,40}(does not exist|not found)/i.test(value)) return "model_not_found";
  if (/HTTP 402|HTTP 429|insufficient balance|more credits|credit balance|no credits remaining|quota|حصة|حد السرعة/i.test(value)) return "quota_exhausted";
  if (/HTTP 400.{0,100}(credit|balance|model id)/i.test(value)) return /credit|balance/i.test(value) ? "quota_exhausted" : "model_not_found";
  if (/timeout|timed out|AbortError|مهلة|انتهت المهلة/i.test(value)) return "timeout";
  if (/HTTP 5\d\d|المزود متوقف|unavailable/i.test(value)) return "provider_unavailable";
  if (/invalid_structured_output|JSON|تنسيق/i.test(value)) return "invalid_output";
  return "request_failed";
}

export function validateQuestionBatch(content, expectedCount, expectedType = null, expectedDifficulty = null) {
  const items = parseQuestionBatch(content, expectedCount);
  const allowedTypes = new Set(["multiple_choice", "true_false", "short_answer", "essay"]);
  for (const item of items) {
    const type = String(item.question_type || "");
    const prompt = String(item.prompt || "").trim();
    const skillCode = String(item.skill_code || "").trim();
    const skillLabel = String(item.skill_label || "").trim();
    const explanation = String(item.explanation || "").trim();
    const difficulty = Number(item.difficulty);
    if (!allowedTypes.has(type) || (expectedType && type !== expectedType)) throw new Error("invalid_structured_output: unsupported question type");
    if (prompt.length < 12 || prompt.length > 6000 || skillCode.length < 2 || skillLabel.length < 2 || explanation.length < 3) throw new Error("invalid_structured_output: required question fields are missing");
    if (!Number.isInteger(difficulty) || difficulty < 1 || difficulty > 3 || (expectedDifficulty && difficulty !== expectedDifficulty)) throw new Error("invalid_structured_output: invalid difficulty");
    if (type === "multiple_choice") {
      const options = Array.isArray(item.options) ? item.options : [];
      if (options.length < 2 || options.length > 6 || !options.every((option) => typeof option?.label === "string" && option.label.trim() && option.value !== undefined)) throw new Error("invalid_structured_output: invalid multiple-choice options");
      if (!options.some((option) => JSON.stringify(option.value) === JSON.stringify(item.correct_answer))) throw new Error("invalid_structured_output: answer does not match an option");
    } else if (type === "true_false") {
      if (typeof item.correct_answer !== "boolean") throw new Error("invalid_structured_output: true/false answer must be boolean");
    } else if (typeof item.correct_answer !== "string" || item.correct_answer.trim().length < 2) {
      throw new Error("invalid_structured_output: written answer is required");
    }
  }
  return items;
}
