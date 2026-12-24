import test from 'node:test';
import assert from 'node:assert/strict';
import { callProvider, parseJsonContent } from '../supabase/functions/practice-inventory-worker/provider-client.js';

const provider = { provider_type: 'openai_compatible', model_id: 'mock-model', base_url: 'https://mock.invalid/v1' };
const messages = [{ role: 'system', content: 'Return JSON only.' }, { role: 'user', content: 'Generate one question.' }];
const response = (payload, status = 200) => new Response(JSON.stringify(payload), { status, headers: { 'content-type': 'application/json' } });

test('mock provider returns structured JSON without any external network request', async () => {
  let called = 0;
  const result = await callProvider(provider, 'mock-secret', messages, {
    fetchImpl: async (url, init) => {
      called += 1;
      assert.equal(url, 'https://mock.invalid/v1/chat/completions');
      assert.equal(init.method, 'POST');
      assert.equal(init.headers.authorization, 'Bearer mock-secret');
      assert.equal(JSON.parse(init.body).model, 'mock-model');
      return response({ choices: [{ message: { content: '```json\\n{"ok":true,"questions":[1]}\\n```' } }] });
    }
  });
  assert.equal(called, 1);
  assert.deepEqual(result, { ok: true, questions: [1] });
});

test('mock provider rejects malformed JSON output', async () => {
  await assert.rejects(callProvider(provider, 'mock-secret', messages, {
    fetchImpl: async () => response({ choices: [{ message: { content: 'not-json' } }] })
  }), /provider_json_missing/);
});

test('mock provider rejects an empty model response', async () => {
  await assert.rejects(callProvider(provider, 'mock-secret', messages, {
    fetchImpl: async () => response({ choices: [{ message: { content: '' } }] })
  }), /provider_empty_response/);
});

test('mock provider classifies quota and service HTTP failures without exposing response bodies', async () => {
  for (const status of [429, 500, 503]) {
    await assert.rejects(callProvider(provider, 'mock-secret', messages, {
      fetchImpl: async () => new Response('sensitive provider body', { status })
    }), new RegExp('provider_http_' + status));
  }
});

test('mock provider preserves transport failures for retry classification', async () => {
  await assert.rejects(callProvider(provider, 'mock-secret', messages, {
    fetchImpl: async () => { throw new Error('ECONNRESET'); }
  }), /ECONNRESET/);
});

test('mock provider passes an abort signal and handles timeout without network access', async () => {
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(callProvider(provider, 'mock-secret', messages, {
    signal: controller.signal,
    fetchImpl: async (_url, init) => {
      assert.equal(init.signal, controller.signal);
      assert.equal(init.signal.aborted, true);
      throw new DOMException('The operation was aborted', 'TimeoutError');
    }
  }), /aborted/);
});

test('Gemini mock response uses the provider-specific content envelope', async () => {
  const gemini = { provider_type: 'google_gemini', model_id: 'gemini-mock', base_url: 'https://gemini.invalid' };
  const result = await callProvider(gemini, 'mock-key', messages, {
    fetchImpl: async (url, init) => {
      assert.match(url, /gemini-mock:generateContent\\?key=mock-key/);
      const body = JSON.parse(init.body);
      assert.equal(body.generationConfig.responseMimeType, 'application/json');
      return response({ candidates: [{ content: { parts: [{ text: '{"mock":true}' }] } }] });
    }
  });
  assert.deepEqual(result, { mock: true });
});

test('JSON parser accepts fenced arrays and rejects empty source', () => {
  assert.deepEqual(parseJsonContent('```json\\n[{"id":1}]\\n```'), [{ id: 1 }]);
  assert.throws(() => parseJsonContent(''), /provider_json_missing/);
});
