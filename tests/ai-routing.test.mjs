import test from "node:test";
import assert from "node:assert/strict";
import { classifyTask, prioritizeProviders } from "../supabase/functions/ai-gateway/routing.js";

const providers = [
  { name: "OpenRouter Qwen", model_id: "qwen/qwen3.5-27b", priority: 10 },
  { name: "Gemini Flash", model_id: "gemini-3.5-flash", priority: 140 },
  { name: "DeepSeek Flash", model_id: "deepseek/deepseek-v4.1-flash", priority: 120 },
  { name: "GPT OSS", model_id: "openai/gpt-oss-120b", priority: 170 },
  { name: "Generic", model_id: "custom-model", priority: 1 }
];

test("task classifier prioritizes vision when the user attaches an image", () => {
  const messages = [{ role: "user", content: [{ type: "text", text: "اشرح هذه الصورة" }, { type: "image_url", image_url: { url: "data:image/png;base64,..." } }] }];
  assert.equal(classifyTask(messages), "vision");
  assert.equal(prioritizeProviders(providers, "vision")[0].name, "Gemini Flash");
});

test("task classifier recognizes coding questions and prioritizes code-capable models", () => {
  const messages = [{ role: "user", content: "اكتب كود Python لمعالجة ملف CSV" }];
  assert.equal(classifyTask(messages), "coding");
  assert.deepEqual(prioritizeProviders(providers, "coding").slice(0, 3).map((p) => p.name), ["OpenRouter Qwen", "DeepSeek Flash", "GPT OSS"]);
});

test("task classifier recognizes mathematics and prioritizes reasoning models", () => {
  const messages = [{ role: "user", content: "حل هذه المعادلة واحسب الجذر التربيعي" }];
  assert.equal(classifyTask(messages), "math");
  assert.equal(prioritizeProviders(providers, "math")[0].name, "OpenRouter Qwen");
});

test("task classifier recognizes writing and translation requests", () => {
  assert.equal(classifyTask([{ role: "user", content: "ترجم هذه الرسالة إلى الفرنسية" }]), "writing");
});

test("general questions preserve configured priority order", () => {
  assert.equal(classifyTask([{ role: "user", content: "ما عاصمة الجزائر؟" }]), "general");
  assert.deepEqual(prioritizeProviders(providers, "general").map((p) => p.name), ["Generic", "OpenRouter Qwen", "DeepSeek Flash", "Gemini Flash", "GPT OSS"]);
});
