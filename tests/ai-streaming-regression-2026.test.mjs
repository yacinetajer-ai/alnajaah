import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeProviderStream } from '../supabase/functions/ai-gateway/streaming.js';

const enc = new TextEncoder();
function source(chunks) {
  return new ReadableStream({ start(controller) { for (const chunk of chunks) controller.enqueue(enc.encode(chunk)); controller.close(); } });
}
async function collect(stream) {
  const reader = stream.getReader(); const decoder = new TextDecoder(); let output = '';
  while (true) { const { value, done } = await reader.read(); if (done) break; output += decoder.decode(value, { stream: true }); }
  return output;
}

test('OpenAI SSE frames preserve delta order and do not duplicate text', async () => {
  const result = await collect(normalizeProviderStream(source([
    'data: {"choices":[{"delta":{"content":"مرح"}}]}\n\n',
    'data: {"choices":[{"delta":{"content":"بًا"}}]}\n\n',
    'data: [DONE]\n\n'
  ]), 'openai_compatible'));
  assert.deepEqual([...result.matchAll(/"delta":"([^"]*)"/g)].map(x => x[1]), ['مرح', 'بًا']);
  assert.doesNotMatch(result, /"partial":true/);
});

test('UTF-8 is retained when SSE frames are split across byte chunks', async () => {
  const bytes = enc.encode('data: {"choices":[{"delta":{"content":"التعلّم"}}]}\n\ndata: [DONE]\n\n');
  const upstream = new ReadableStream({ start(c) { c.enqueue(bytes.slice(0,23)); c.enqueue(bytes.slice(23,31)); c.enqueue(bytes.slice(31)); c.close(); } });
  assert.match(await collect(normalizeProviderStream(upstream,'openai_compatible')), /"delta":"التعلّم"/);
});

test('missing provider completion marker is surfaced as a partial stream', async () => {
  const result = await collect(normalizeProviderStream(source(['data: {"choices":[{"delta":{"content":"جزء"}}]}\n\n']),'openai_compatible'));
  assert.match(result, /"delta":"جزء"/); assert.match(result, /"partial":true/);
});

test('Anthropic message_stop marks the stream complete', async () => {
  const result = await collect(normalizeProviderStream(source([
    'event: content_block_delta\ndata: {"type":"content_block_delta","delta":{"type":"text_delta","text":"مرحبا"}}\n\n',
    'event: message_stop\ndata: {"type":"message_stop"}\n\n'
  ]),'anthropic'));
  assert.match(result, /"delta":"مرحبا"/); assert.doesNotMatch(result, /"partial":true/);
});

test('consumer cancellation is forwarded to the provider reader', async () => {
  let cancelled = false;
  const upstream = new ReadableStream({ pull() {}, cancel() { cancelled = true; } });
  await normalizeProviderStream(upstream,'openai_compatible').getReader().cancel('stop');
  assert.equal(cancelled,true);
});
