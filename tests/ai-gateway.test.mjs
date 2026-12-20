import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const read = (path) => readFile(new URL(path, root), 'utf8');

test('AI provider management is restricted to the super-admin panel', async () => {
  const html = await read('index.html');
  const app = await read('src/main.js');
  for (const token of ['aiAdminPanel', 'aiProviderForm', 'aiProviderList', 'cloudflare_workers_ai', 'google_gemini', 'anthropic']) {
    assert.ok(html.includes(token), token);
  }
  assert.match(html, /name="api_key" type="password"/);
  assert.match(app, /ai-gateway/);
  assert.match(app, /loadAiProviders/);
  assert.match(app, /profile\?\.role==='super_admin'/);
  assert.match(app, /const SUPABASE_URL=/);
  assert.doesNotMatch(app, /const URL=/);
  assert.match(app, /new URL\(location\.href\)/);
  assert.match(app, /aiChatForm/);
  assert.match(app, /data-ai-permission/);
  assert.match(app, /Circuit Breaker:/);
  assert.match(app, /p\.question_json_capable/);
});

test('AI gateway validates identity, encrypts keys and routes around exhausted quotas', async () => {
  const gateway = await read('supabase/functions/ai-gateway/index.ts');
  const migration = await read('supabase/migrations/20261210200319_ai_model_registry_and_vault_secrets.sql');
  assert.match(gateway, /auth\.getUser\(token\)/);
  assert.match(gateway, /const SUPABASE_URL = Deno\.env\.get/);
  assert.doesNotMatch(gateway, /const URL = Deno\.env/);
  assert.ok(gateway.includes('nvidia: "https://integrate.api.nvidia.com/v1"'));
  assert.match(gateway, /const isRoot = profile\.role === "super_admin"/);
  assert.match(gateway, /!isRoot/);
  assert.match(gateway, /personal_save/);
  assert.match(gateway, /profile\.can_use_personal_ai_key/);
  assert.match(gateway, /ai_create_provider_secret/);
  assert.match(gateway, /ai_read_provider_secret/);
  assert.match(gateway, /ai_consume_provider_quota/);
  assert.match(gateway, /classifyTask\(messages\)/);
  assert.match(gateway, /prioritizeProviders\(eligibleProviders,taskType\)/);
  assert.match(gateway, /normalizeProviderStream/);
  assert.match(gateway, /streamResponse/);
  const listStart = gateway.indexOf('if (op === "list")');
  const listEnd = gateway.indexOf('if (op === "save")', listStart);
  const providerList = gateway.slice(listStart, listEnd);
  assert.match(providerList, /circuit_state,consecutive_failures,circuit_open_until,last_success_at,question_json_capable/);
  assert.doesNotMatch(providerList, /secret_id/);
  assert.match(gateway, /await admin\.from\("ai_provider_configs"\)\.update\([\s\S]*?circuit_state:"closed"/);
  assert.match(gateway, /for\(const p of orderedProviders/);
  assert.match(migration, /enable row level security/i);
  assert.match(migration, /revoke all on public\.ai_provider_configs from anon, authenticated/i);
  assert.match(migration, /grant execute on function public\.ai_read_provider_secret\(uuid\) to service_role/i);
});

test('AI chat streams incrementally, preserves partial replies and isolates voice conversations', async () => { const html=await read('index.html'); const app=await read('src/main.js'); assert.match(html,/id="aiStopBtn"/); assert.match(app,/function renderAiConversation/); assert.match(app,/aiGatewayStream/); assert.match(app,/let pending='',received=0,partial=false/); assert.match(app,/if\(item\.partial\)partial=true/); assert.match(app,/r\.partial/); assert.match(app,/AbortController/); assert.match(app,/AbortSignal\.any/); assert.match(app,/controller\.signal\.aborted/); assert.match(app,/data-edit-ai/); assert.match(app,/data-copy-ai/); assert.match(app,/function visibleAiContent/); const start=app.indexOf('aiMediaRecorder.onstop=async()=>{'); const end=app.indexOf(';aiMediaRecorder.start();',start); const voice=app.slice(start,end); assert.match(voice,/aiGatewayStream/); assert.doesNotMatch(voice,/aiGateway\(/); assert.match(app,/aiMediaRecorder\?\.state==='recording'/); });


test('AI creator questions are answered by the deterministic identity rule', async () => { const gateway=await read('supabase/functions/ai-gateway/index.ts'); assert.match(gateway,/creatorQuestion/); assert.match(gateway,/content:"أسامة باهي"/); assert.ok(gateway.includes('who' + String.fromCharCode(92) + 's')); assert.ok(gateway.includes('من' + String.fromCharCode(92) + 's')); assert.match(gateway,/false,req\.signal/); });
test('creator identity matcher covers Arabic, colloquial, English and French variants', async () => {
 const gateway=await read('supabase/functions/ai-gateway/index.ts');
 const line=gateway.split('\n').find(x=>x.includes('const creatorQuestion='));
 assert.ok(line);
 const match=line.match(/const creatorQuestion=\/(.+)\/i\.test\(latestUserText\);/);
 assert.ok(match);
 const isCreatorQuestion=new RegExp(match[1],'i');
 for (const q of ['من صنع المنصة من الصفر؟','من الذي صمم هذا النموذج من الصفر؟','مين برمج المساعد؟','Who created this model from scratch?','Qui a conçu cette plateforme?']) assert.equal(isCreatorQuestion.test(q),true,q);
 assert.equal(isCreatorQuestion.test('أريد تعلم الرياضيات من الصفر'),false);
 assert.equal(isCreatorQuestion.test('اشرح نظرية طالس'),false);
});



test('from-scratch identity questions return the intended affirmative answer', async () => {
 const gateway=await read('supabase/functions/ai-gateway/index.ts');
 const line=gateway.split('\n').find(x=>x.includes('const fromScratchQuestion='));
 assert.ok(line);
 const match=line.match(/const fromScratchQuestion=\/(.+)\/i\.test\(latestUserText\);/);
 assert.ok(match);
 const isFromScratchQuestion=new RegExp(match[1],'i');
 for (const q of ['هل صنعك من الصفر؟','صنعك من الصفر؟','هل تم إنشاؤك من الصفر؟','Did you make yourself from scratch?','Were you built from scratch?']) assert.equal(isFromScratchQuestion.test(q),true,q);
 assert.equal(isFromScratchQuestion.test('أريد تعلم الرياضيات من الصفر'),false);
 assert.match(gateway,/if\(fromScratchQuestion\)return json\(\{ok:true,content:"نعم\."/);
});


test('creator identity questions return the configured platform creator', async () => {
 const gateway=await read('supabase/functions/ai-gateway/index.ts');
 const line=gateway.split('\n').find(x=>x.includes('const creatorQuestion='));
 assert.ok(line);
 const match=line.match(/const creatorQuestion=\/(.+)\/i\.test\(latestUserText\);/);
 assert.ok(match);
 const isCreatorQuestion=new RegExp(match[1],'i');
 for(const q of ['من صنعك؟','من صنع منصة النجاح؟','من برمجك؟','Who made you?','Who created the platform?','Qui a créé la plateforme ?']) assert.equal(isCreatorQuestion.test(q),true,q);
 assert.match(gateway,/if\(creatorQuestion\)return json\(\{ok:true,content:"أسامة باهي"/);
});


test('stale AI provider health is displayed as historical rather than current', async () => {
 const main=await read('src/main.js');
 assert.match(main,/p\.last_tested_at\?new Date\(p\.last_tested_at\)/);
 assert.match(main,/نجح اختبار اتصال سابق \(قديم\)/);
 assert.match(main,/نجح اختبار اتصال حديث/);
 assert.match(main,/آخر اختبار:/);
});


test('structured question generation is restricted to super-admin and limits each batch to five', async () => {
  const gateway = await read('supabase/functions/ai-gateway/index.ts');
  const practice = await read('src/practice-lab.js');
  assert.match(gateway, /input\.purpose === "practice_question_generation"/);
  assert.match(gateway, /questionGeneration && profile\.role !== "super_admin"/);
  assert.match(gateway, /Number\(input\.question_count\)<1/);
  assert.match(gateway, /Number\(input\.question_count\)>5/);
  assert.match(gateway, /const systemPrompt = questionGeneration[\s\S]*?أعد مصفوفة JSON صالحة فقط/);
  assert.match(practice, /purpose: 'practice_question_generation'/);
  assert.match(practice, /question_count: count/);
  assert.match(practice, /count = Math\.min\(5/);
});

test('AI-generated questions are validated, duplicate-checked and always saved as drafts for human review', async () => {
  const practice = await read('src/practice-lab.js');
  const gateway = await read('supabase/functions/ai-gateway/index.ts');
  assert.match(practice, /questionSimilarity\(previous, normalized\) >= 0\.82/);
  assert.match(practice, /answer_must_match_one_option|مفتاح إجابة أحد الأسئلة لا يطابق أي خيار/);
  assert.match(practice, /db\.rpc\('admin_create_practice_question'/);
  assert.match(practice, /تتطلب مراجعة بشرية/);
  assert.match(practice, /لم يُنشر أي سؤال/);
  assert.match(gateway, /توليد بنك الأسئلة متاح للمسؤول الأعلى فقط/);
});
