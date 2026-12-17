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
