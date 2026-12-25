import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const read = (path) => readFile(new URL(path, root), 'utf8');

test('AI conversation rename and delete read their real dataset attributes', async () => {
  const main = await read('src/main.js');
  assert.match(main, /const id=rename\.dataset\.aiHistoryRename;/);
  assert.match(main, /const id=del\.dataset\.aiHistoryDelete;/);
  assert.doesNotMatch(main, /rename\.dataset\.aiHistory\b(?!Rename)/);
  assert.doesNotMatch(main, /del\.dataset\.aiHistory\b(?!Delete)/);
});

test('SPA route event matches learning-paths listener name', async () => {
  const main = await read('src/main.js');
  const learning = await read('src/learning-paths.js');
  assert.match(main, /new CustomEvent\('alnajaah:route'/);
  assert.doesNotMatch(main, /new CustomEvent\('alnaja:route'/);
  assert.match(learning, /addEventListener\('alnajaah:route'/);
});

test('no double-escaped regex literals break uploads, BEM ZIP import, or admin auth', async () => {
  const main = await read('src/main.js');
  const login = await read('supabase/functions/username-login/index.ts');
  assert.match(main, /replace\(\/\[\^\\w\.-\]\/g,'_'\)/);
  assert.match(main, /match\(\/\^\(20\\d\{2\}\)__\(\.\+\)__\(موضوع\|التصحيح\|تصحيح\)\\\.pdf\$\/i\)/);
  assert.doesNotMatch(main, /20\\\\d\{2\}/);
  assert.doesNotMatch(login, /Bearer\\\\s\+/);
  assert.equal((login.match(/replace\(\/\^Bearer\\s\+\/i,""\)/g) || []).length, 2);
});

test('practice subject filter no longer calls undefined getFilteredQuestions', async () => {
  const practice = await read('src/practice-lab.js');
  assert.doesNotMatch(practice, /getFilteredQuestions\s*\(/);
});

test('all eight AI learning mode chips exist and wire into the chat composer', async () => {
  const html = await read('index.html');
  const main = await read('src/main.js');
  for (const label of ['اشرح لي', 'حل معي', 'اختبرني', 'صحح إجابتي', 'راجع معي', 'حضرني للبيام', 'لخص الدرس', 'أنشئ تمارين']) {
    assert.ok(html.includes(label), `Missing AI mode chip: ${label}`);
  }
  assert.match(main, /aiLearningModes/);
  assert.match(main, /data-ai-mode-chip/);
  assert.match(main, /function formatMathExpr/);
  assert.match(main, /إعادة توليد الإجابة/);
});

test('mobile attachment inputs stay clickable on iOS without display:none hidden wrapper', async () => {
  const html = await read('index.html');
  assert.doesNotMatch(html, /class="ai-hidden-attachment-controls"\s+hidden/);
  assert.match(html, /class="ai-hidden-attachment-controls"\s+style="position:fixed;width:0;height:0;opacity:0/);
});

test('learning stage prompts guests to sign in instead of reporting no published questions', async () => {
  const learning = await read('src/learning-paths.js');
  assert.match(learning, /const isGuest = !getUser\(\)\?\.id;/);
  assert.match(learning, /data-learning-signin/);
});

test('Anthropic image attachments use base64 source blocks and worker uses constant-time secret check', async () => {
  const gateway = await read('supabase/functions/ai-gateway/index.ts');
  const worker = await read('supabase/functions/practice-inventory-worker/index.ts');
  assert.match(gateway, /type:"image",source:\{type:"base64"/);
  assert.match(worker, /async function secretsEqual/);
  assert.match(worker, /crypto\.subtle\.digest\("SHA-256"/);
});

test('auth edge functions allow Alnajaah Vercel preview origins for CORS', async () => {
  const login = await read('supabase/functions/username-login/index.ts');
  const register = await read('supabase/functions/username-register/index.ts');
  assert.match(login, /isAlnajaahVercelOrigin/);
  assert.match(register, /isAlnajaahVercelOrigin/);
});

test('browser QA fixes: history drawer close button, modal dark mode, Escape key, markdown formatting, and pluralization', async () => {
  const html = await read('index.html');
  const main = await read('src/main.js');
  const learning = await read('src/learning-paths.js');
  const seo = await read('scripts/generate-seo.mjs');
  const practice = await read('src/practice-lab.js');
  assert.match(html, /id="aiHistoryClose"/);
  assert.match(html, /body\.dark-theme #authModal>div/);
  assert.match(html, /html,body,main,main>section\{max-width:100%;overflow-x:clip\}/);
  assert.doesNotMatch(html, /الملفات ليست مستضافة داخل المنصة/);
  assert.match(main, /closeAuth\(\)/);
  assert.match(main, /aiHistoryClose/);
  assert.match(main, /data-retry-public/);
  assert.match(learning, /const formatLessonMarkdown =/);
  assert.match(learning, /const pluralAr =/);
  assert.match(seo, /const renderMd =/);
  assert.match(seo, /const stripMd =/);
  assert.match(html, /id="aiCameraModal"/);
  assert.match(main, /async function openAiCamera/);
  assert.match(main, /getUserMedia\(\{video:\{facingMode:/);
  assert.match(practice, /بنك الأسئلة جاهز/);
});
