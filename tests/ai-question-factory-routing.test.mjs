import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { parseQuestionBatch, validateQuestionBatch, classifyProviderFailure, prioritizeProviders } from '../supabase/functions/ai-gateway/routing.js';

const root = new URL('../', import.meta.url);
const read = path => readFile(new URL(path, root), 'utf8');

const validQuestion = {
  question_type: 'multiple_choice',
  prompt: 'Which number is even?',
  options: [{ label: 'Two', value: '2' }, { label: 'Three', value: '3' }],
  correct_answer: '2',
  explanation: 'Two is divisible by two.',
  skill_code: 'test_even',
  skill_label: 'تمييز العدد الزوجي',
  difficulty: 1
};

test('question batch parser rejects invalid JSON, wrong count and non-object entries', () => {
  assert.throws(() => parseQuestionBatch('not json', 1), /invalid_structured_output/);
  assert.throws(() => parseQuestionBatch('[]', 1), /question count mismatch/);
  assert.throws(() => parseQuestionBatch('[null]', 1), /every question must be an object/);
  assert.deepEqual(parseQuestionBatch(JSON.stringify([validQuestion]), 1), [validQuestion]);
});

test('question batch validator enforces supported types, skill, difficulty, answer and options', () => {
  assert.deepEqual(validateQuestionBatch(JSON.stringify([validQuestion]), 1, 'multiple_choice', 1), [validQuestion]);
  assert.throws(() => validateQuestionBatch(JSON.stringify([{ ...validQuestion, correct_answer: '4' }]), 1), /answer does not match an option/);
  assert.throws(() => validateQuestionBatch(JSON.stringify([{ ...validQuestion, difficulty: 4 }]), 1), /invalid difficulty/);
  assert.throws(() => validateQuestionBatch(JSON.stringify([{ ...validQuestion, question_type: 'fill_blank' }]), 1), /unsupported question type/);
  assert.throws(() => validateQuestionBatch(JSON.stringify([{ ...validQuestion, options: [] }]), 1), /invalid multiple-choice options/);
});

test('provider failure classifier distinguishes credentials, missing models, quotas, timeouts and output format', () => {
  assert.equal(classifyProviderFailure('HTTP 401 — مفتاح API غير صحيح'), 'invalid_key');
  assert.equal(classifyProviderFailure('HTTP 404 — النموذج أو المسار غير موجود'), 'model_not_found');
  assert.equal(classifyProviderFailure('HTTP 429 — تجاوز الحصة أو حد السرعة'), 'quota_exhausted');
  assert.equal(classifyProviderFailure('HTTP 402: request requires more credits'), 'quota_exhausted');
  assert.equal(classifyProviderFailure('HTTP 400: credit balance is too low'), 'quota_exhausted');
  assert.equal(classifyProviderFailure('HTTP 410: model reached end of life'), 'model_retired');
  assert.equal(classifyProviderFailure('HTTP 400: not a valid model ID'), 'model_not_found');
  assert.equal(classifyProviderFailure('AbortError timeout'), 'timeout');
  assert.equal(classifyProviderFailure('HTTP 503'), 'provider_unavailable');
  assert.equal(classifyProviderFailure('invalid_structured_output: JSON'), 'invalid_output');
});

test('question generation only selects providers that passed the structured-question capability test', async () => {
  const gateway = await read('supabase/functions/ai-gateway/index.ts');
  assert.match(gateway, /last_error==="capability:question-json-v1"/);
  assert.match(gateway, /validateQuestionBatch\(result\.content,Number\(input\.question_count\)\)/);
  assert.match(gateway, /callProvider\(p,key,\[\],48,"json"\)/);
  assert.match(gateway, /latency_ms:latencyMs/);
  assert.match(gateway, /last_error:"capability:question-json-v1"/);
  assert.match(gateway, /last_error:"capability:chat-only"/);
  assert.match(gateway, /لا يوجد نموذج اجتاز اختبار JSON البنيوي بعد/);
  assert.match(gateway, /!questionGeneration\|\|provider\.last_error==="capability:question-json-v1"/);
});

test('gateway classifies and falls back after authentication failures rather than terminating the chain', async () => {
  const gateway = await read('supabase/functions/ai-gateway/index.ts');
    assert.ok(gateway.includes('failures.push(p.name+" ["+failureCode+"]: "+message);'));
  assert.equal(gateway.includes('if(/HTTP 401|HTTP 403/.test(message))return json'), false);
});

test('model prioritization preserves priority order within equivalent capability groups', () => {
  const providers = [
    { name: 'Other', model_id: 'small-model', priority: 1 },
    { name: 'Qwen coder', model_id: 'qwen-coder', priority: 10 },
    { name: 'DeepSeek coder', model_id: 'deepseek-coder', priority: 20 }
  ];
  assert.deepEqual(prioritizeProviders(providers, 'coding').map(provider => provider.name), ['Qwen coder', 'DeepSeek coder', 'Other']);
});
