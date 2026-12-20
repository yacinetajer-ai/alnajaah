import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { parseQuestionBatch, validateQuestionBatch, classifyProviderFailure, prioritizeProviders, simulateProviderFallback, providerCircuitStatus, transitionProviderCircuit } from '../supabase/functions/ai-gateway/routing.js';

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
  assert.match(gateway, /ثبتت مجانيته وحصته المتبقية/);
  assert.match(gateway, /qualification_status==="qualified_free"/);
  assert.match(gateway, /ai_reserve_free_question_generation_quota/);
  const workerLoop = gateway.slice(gateway.indexOf("for(const p of orderedProviders)"));
  assert.ok(workerLoop.indexOf("ai_reserve_free_question_generation_quota") < workerLoop.indexOf("providerSecret(p.secret_id)"));
});

test('provider diagnostics reserve two verified free quota units before reading secrets or sending tests', async () => {
  const gateway = await read('supabase/functions/ai-gateway/index.ts');
  const testOperation = gateway.slice(gateway.indexOf('if (op === "test")'), gateway.indexOf('if (op === "chat")'));
  assert.match(testOperation, /qualification_status==="qualified_free"/);
  assert.match(testOperation, /free_quota_remaining\)>=2/);
  assert.match(testOperation, /ai_reserve_free_question_generation_quota/);
  assert.ok(testOperation.indexOf('p_units:2') < testOperation.indexOf('providerSecret(p.secret_id)'));
});

test('super-admin model cards expose qualification state and disable tests without verified free quota', async () => {
  const app = await read('src/main.js');
  assert.match(app, /freeQualified=p\.qualification_status==='qualified_free'/);
  assert.match(app, /أهلية التوليد:/);
  assert.match(app, /disabled title="يلزم إثبات المجانية وحجز وحدتي اختبار"/);
  assert.match(app, /أهلية مجانية:/);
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


test('offline fallback simulation skips quota/auth/provider failures and selects the first successful alternative', () => {
  const providers = [
    { id: 'primary', name: 'Primary', model_id: 'gpt-main', priority: 1, last_status: 'healthy' },
    { id: 'backup-a', name: 'Backup A', model_id: 'qwen-backup', priority: 2, last_status: 'healthy' },
    { id: 'backup-b', name: 'Backup B', model_id: 'deepseek-backup', priority: 3, last_status: 'healthy' },
    { id: 'disabled', name: 'Disabled', model_id: 'disabled-model', priority: 0, is_enabled: false, last_status: 'healthy' }
  ];
  const result = simulateProviderFallback(providers, 'general', {
    primary: { status: 'quota_exhausted', latencyMs: 120 },
    'backup-a': { status: 'permission_denied', latencyMs: 80 },
    'backup-b': { status: 'success', latencyMs: 240 }
  });
  assert.equal(result.ok, true);
  assert.equal(result.selectedProvider, 'Backup B');
  assert.equal(result.fallbackUsed, true);
  assert.deepEqual(result.attempts.map(item => item.status), ['quota_exhausted', 'permission_denied', 'success']);
  assert.equal(result.attempts[2].latencyMs, 240);
});

test('offline fallback simulation respects task capabilities, task-specific priority and a three-provider ceiling', () => {
  const providers = [
    { id: 'general', name: 'General', model_id: 'generic', priority: 1, task_priorities: { math: 30 }, last_status: 'healthy' },
    { id: 'math-a', name: 'Math A', model_id: 'qwen-math', priority: 20, task_priorities: { math: 1 }, supported_tasks: ['math'], last_status: 'healthy' },
    { id: 'math-b', name: 'Math B', model_id: 'deepseek-math', priority: 30, task_priorities: { math: 2 }, supported_tasks: ['math'], last_status: 'healthy' },
    { id: 'math-c', name: 'Math C', model_id: 'gemini-math', priority: 40, task_priorities: { math: 3 }, supported_tasks: ['math'], last_status: 'healthy' },
    { id: 'math-d', name: 'Math D', model_id: 'fourth-model', priority: 50, task_priorities: { math: 4 }, supported_tasks: ['math'], last_status: 'healthy' },
    { id: 'unhealthy', name: 'Unhealthy', model_id: 'failed', priority: 0, last_status: 'failed' }
  ];
  const result = simulateProviderFallback(providers, 'math', {
    'math-a': { status: 'timeout' },
    'math-b': { status: 'quota_exhausted' },
    'math-c': { status: 'provider_unavailable' },
    'math-d': { status: 'success' }
  });
  assert.equal(result.ok, false);
  assert.equal(result.attempts.length, 3);
  assert.deepEqual(result.attempts.map(item => item.provider), ['Math A', 'Math B', 'Math C']);
});

test('question-generation simulation excludes models without a verified JSON capability', () => {
  const providers = [
    { id: 'chat-only', name: 'Chat only', model_id: 'chat', priority: 1, last_status: 'healthy', question_json_capable: false },
    { id: 'json-ok', name: 'JSON capable', model_id: 'json-model', priority: 2, last_status: 'healthy', question_json_capable: true }
  ];
  const result = simulateProviderFallback(providers, 'question_generation', {
    'json-ok': { status: 'success' }
  });
  assert.equal(result.ok, true);
  assert.equal(result.selectedProvider, 'JSON capable');
  assert.equal(result.attempts.length, 1);
});


test('provider circuit breaker opens after repeated transient failures and blocks requests during cooldown', () => {
  const now = '2026-12-20T12:00:00.000Z';
  let provider = { id: 'primary', circuit_state: 'closed', consecutive_failures: 0 };
  provider = transitionProviderCircuit(provider, { status: 'failure', failureCode: 'timeout' }, { now });
  assert.equal(provider.circuit_state, 'closed');
  provider = transitionProviderCircuit(provider, { status: 'failure', failureCode: 'provider_unavailable' }, { now });
  assert.equal(provider.circuit_state, 'closed');
  provider = transitionProviderCircuit(provider, { status: 'failure', failureCode: 'timeout' }, { now });
  assert.equal(provider.circuit_state, 'open');
  assert.equal(provider.consecutive_failures, 3);
  assert.equal(providerCircuitStatus(provider, new Date(now).getTime()+60_000).allowed, false);
  assert.equal(providerCircuitStatus(provider, new Date(now).getTime()+301_000).state, 'half_open');
});

test('a successful half-open probe closes the circuit and resets failure history', () => {
  const now = '2026-12-20T12:00:00.000Z';
  const open = { circuit_state: 'open', consecutive_failures: 4, circuit_open_until: '2026-12-20T12:05:00.000Z' };
  const recovered = transitionProviderCircuit(open, { status: 'success' }, { now: '2026-12-20T12:06:00.000Z' });
  assert.equal(recovered.circuit_state, 'closed');
  assert.equal(recovered.consecutive_failures, 0);
  assert.equal(recovered.circuit_open_until, null);
  assert.equal(recovered.last_success_at, '2026-12-20T12:06:00.000Z');
  assert.equal(providerCircuitStatus(recovered, now).allowed, true);
});

test('quota and credential errors do not trip the availability circuit breaker', () => {
  const provider = { circuit_state: 'closed', consecutive_failures: 2 };
  const quota = transitionProviderCircuit(provider, { status: 'failure', failureCode: 'quota_exhausted' }, { now: '2026-12-20T12:00:00Z' });
  const auth = transitionProviderCircuit(provider, { status: 'failure', failureCode: 'invalid_key' }, { now: '2026-12-20T12:00:00Z' });
  const schema = transitionProviderCircuit(provider, { status: 'failure', failureCode: 'invalid_output' }, { now: '2026-12-20T12:00:00Z' });
  assert.equal(quota.circuit_state, 'closed');
  assert.equal(quota.consecutive_failures, 2);
  assert.equal(auth.consecutive_failures, 2);
  assert.equal(schema.consecutive_failures, 2);
});

test('fallback simulation skips an open circuit and allows a half-open probe after cooldown', () => {
  const providers = [
    { id: 'primary', name: 'Primary', model_id: 'gpt-primary', priority: 1, last_status: 'failed', circuit_state: 'open', circuit_open_until: '2026-12-20T12:05:00Z' },
    { id: 'backup', name: 'Backup', model_id: 'qwen-backup', priority: 2, last_status: 'healthy', circuit_state: 'closed' }
  ];
  const blocked = simulateProviderFallback(providers, 'general', {
    primary: { status: 'success' }, backup: { status: 'success' }
  }, { now: '2026-12-20T12:04:00Z' });
  assert.equal(blocked.selectedProvider, 'Backup');
  const halfOpen = simulateProviderFallback(providers, 'general', {
    primary: { status: 'success' }
  }, { now: '2026-12-20T12:06:00Z' });
  assert.equal(halfOpen.selectedProvider, 'Primary');
});
