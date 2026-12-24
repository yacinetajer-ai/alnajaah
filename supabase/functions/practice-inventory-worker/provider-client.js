export function parseJsonContent(value) {
  let raw = String(value ?? "").trim();
  raw = raw.replace(/^`{3}(?:json)?\s*/i, "").replace(/\s*`{3}$/i, "");
  const start = raw.indexOf("[") >= 0 ? raw.indexOf("[") : raw.indexOf("{");
  const end = raw.lastIndexOf("]") >= 0 ? raw.lastIndexOf("]") + 1 : raw.lastIndexOf("}") + 1;
  if (start < 0 || end <= start) throw new Error("provider_json_missing");
  return JSON.parse(raw.slice(start, end));
}

export async function callProvider(provider, key, messages, options = {}) {
  const type = provider.provider_type;
  const model = provider.model_id;
  const base = String(provider.base_url || ({
    openai_compatible: "https://api.openai.com/v1",
    nvidia: "https://integrate.api.nvidia.com/v1",
    google_gemini: "https://generativelanguage.googleapis.com",
    anthropic: "https://api.anthropic.com",
    cloudflare_workers_ai: "https://api.cloudflare.com/client/v4"
  } as Record<string,string>)[type] || "").replace(/\/+$/, "");
  let url = "", headers: Record<string,string> = { "content-type": "application/json" }, body: any;
  if (type === "openai_compatible" || type === "nvidia") {
    url = base + "/chat/completions";
    headers.authorization = "Bearer " + key;
    body = { model, messages, max_tokens: 2200, temperature: 0.15, response_format: { type: "json_object" } };
  } else if (type === "google_gemini") {
    url = base + "/v1beta/models/" + encodeURIComponent(model) + ":generateContent?key=" + encodeURIComponent(key);
    body = {
      contents: messages.filter(m => m.role !== "system").map(m => ({
        role: m.role === "assistant" ? "model" : "user", parts: [{ text: String(m.content) }]
      })),
      systemInstruction: { parts: [{ text: messages.filter(m => m.role === "system").map(m => m.content).join("\n") }] },
      generationConfig: { responseMimeType: "application/json", maxOutputTokens: 2200, temperature: 0.15 }
    };
  } else if (type === "anthropic") {
    url = base + "/v1/messages";
    headers["x-api-key"] = key;
    headers["anthropic-version"] = "2023-06-01";
    body = {
      model, max_tokens: 2200,
      system: messages.filter(m => m.role === "system").map(m => m.content).join("\n"),
      messages: messages.filter(m => m.role !== "system").map(m => ({ role: m.role, content: m.content }))
    };
  } else if (type === "cloudflare_workers_ai") {
    if (!provider.account_id) throw new Error("provider_account_missing");
    url = base + "/accounts/" + encodeURIComponent(provider.account_id) + "/ai/run/" + encodeURIComponent(model);
    headers.authorization = "Bearer " + key;
    body = { messages, max_tokens: 2200, temperature: 0.15 };
  } else {
    throw new Error("provider_type_unsupported");
  }

  const fetchImpl = options.fetchImpl ?? fetch;
  const response = await fetchImpl(url, {
    method: "POST", headers, body: JSON.stringify(body), signal: options.signal ?? AbortSignal.timeout(options.timeoutMs ?? 40000)
  });
  if (!response.ok) throw new Error("provider_http_" + response.status);
  const result = await response.json();
  let content = "";
  if (type === "openai_compatible" || type === "nvidia") content = result?.choices?.[0]?.message?.content ?? "";
  else if (type === "google_gemini") content = result?.candidates?.[0]?.content?.parts?.map((p: any) => p.text || "").join("") ?? "";
  else if (type === "anthropic") content = result?.content?.filter((p: any) => p.type === "text").map((p: any) => p.text).join("") ?? "";
  else content = result?.result?.response ?? result?.response ?? "";
  if (!content) throw new Error("provider_empty_response");
  return parseJsonContent(content);
}