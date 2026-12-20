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

export function prioritizeProviders(providers = [], task = "general") {
  const score = (provider) => {
    const model = (String(provider?.model_id || "") + " " + String(provider?.name || "")).toLowerCase();
    if (task === "vision") return /gemini|vision|omni|qwen-vl|gpt-4o/.test(model) ? 0 : 100;
    if (task === "coding") return /qwen|deepseek|gpt-oss|coder|code/.test(model) ? 0 : 20;
    if (task === "math") return /qwen|deepseek|gemini|gpt-oss/.test(model) ? 0 : 20;
    if (task === "writing") return /qwen|gemini|claude|gpt/.test(model) ? 0 : 20;
    return 0;
  };
  return [...providers].sort((a, b) =>
    score(a) - score(b) ||
    Number(a?.priority || 0) - Number(b?.priority || 0) ||
    String(a?.created_at || "").localeCompare(String(b?.created_at || ""))
  );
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
