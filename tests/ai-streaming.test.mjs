import test from "node:test";
import assert from "node:assert/strict";
import { normalizeProviderStream, streamResponse } from "../supabase/functions/ai-gateway/streaming.js";

function sourceFromChunks(chunks) {
  return new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(new TextEncoder().encode(chunk));
      controller.close();
    }
  });
}

async function readText(stream) {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let result = "";
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    result += decoder.decode(value, { stream: true });
  }
  return result;
}

function deltas(text) {
  return text.split(/\r?\n/).filter((line) => line.startsWith("data:"))
    .map((line) => line.slice(5).trim())
    .filter((line) => line && line !== "[DONE]")
    .map((line) => JSON.parse(line))
    .filter((item) => typeof item.delta === "string")
    .map((item) => item.delta);
}

test("OpenAI-compatible and NVIDIA SSE chunks are normalized, including split frames", async () => {
  const upstream = sourceFromChunks([
    'data: {"choices":[{"delta":{"content":"مر"}}]}\n',
    '\ndata: {"choices":[{"delta":{"content":"حباً"}}]}\n\ndata: [DONE]\n\n'
  ]);
  const output = await readText(normalizeProviderStream(upstream, "openai_compatible"));
  assert.deepEqual(deltas(output), ["مر", "حباً"]);
  assert.match(output, /\[DONE\]/);
});

test("NVIDIA-compatible chat completion streams are normalized", async () => {
  const upstream = sourceFromChunks([
    'data: {"choices":[{"delta":{"content":"NVIDIA "}}]}\n\n',
    'data: {"choices":[{"delta":{"content":"stream"}}]}\n\n',
    'data: [DONE]\n\n'
  ]);
  const output = await readText(normalizeProviderStream(upstream, "nvidia"));
  assert.deepEqual(deltas(output), ["NVIDIA ", "stream"]);
});

test("Anthropic content_block_delta events are normalized", async () => {
  const upstream = sourceFromChunks([
    'event: content_block_delta\ndata: {"type":"content_block_delta","delta":{"type":"text_delta","text":"مرحبا"}}\n\n',
    'event: message_stop\ndata: {"type":"message_stop"}\n\n'
  ]);
  const output = await readText(normalizeProviderStream(upstream, "anthropic"));
  assert.deepEqual(deltas(output), ["مرحبا"]);
});

test("Gemini streamed candidate parts are normalized", async () => {
  const upstream = sourceFromChunks([
    'data: {"candidates":[{"content":{"parts":[{"text":"إجابة "},{"text":"جيميني"}]},"finishReason":"STOP"}]}\n\n'
  ]);
  const output = await readText(normalizeProviderStream(upstream, "google_gemini"));
  assert.deepEqual(deltas(output), ["إجابة جيميني"]);
});

test("unexpected OpenAI stream closure is marked as a partial answer", async () => {
  const upstream = sourceFromChunks([
    'data: {"choices":[{"delta":{"content":"جزء من الإجابة"}}]}\n\n'
  ]);
  const output = await readText(normalizeProviderStream(upstream, "openai_compatible"));
  assert.deepEqual(deltas(output), ["جزء من الإجابة"]);
  assert.match(output, /"partial":true/);
});

test("Cloudflare response chunks are normalized", async () => {
  const upstream = sourceFromChunks([
    'data: {"response":"سطر أول"}\n\n',
    'data: {"result":{"response":"سطر ثان"}}\n\n'
  ]);
  const output = await readText(normalizeProviderStream(upstream, "cloudflare_workers_ai"));
  assert.deepEqual(deltas(output), ["سطر أول", "سطر ثان"]);
});

test("aborted upstream requests fail the normalized stream", async () => {
  const controller = new AbortController();
  controller.abort();
  const upstream = new ReadableStream({ start() {} });
  const reader = normalizeProviderStream(upstream, "openai_compatible", controller.signal).getReader();
  await assert.rejects(reader.read(), { name: "AbortError" });
});

test("stream response exposes stable SSE metadata", async () => {
  const body = sourceFromChunks(["data: [DONE]\n\n"]);
  const response = streamResponse(body, { "Access-Control-Allow-Origin": "*" }, "model-x", "provider-x", true, false);
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type"), /text\/event-stream/);
  assert.equal(response.headers.get("x-ai-model"), "model-x");
  assert.equal(response.headers.get("x-ai-fallback"), "true");
  assert.equal(response.headers.get("x-ai-personal"), "false");
  await response.body.cancel();
});
