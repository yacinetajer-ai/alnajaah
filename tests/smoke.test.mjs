import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const app = await readFile(new URL('../src/main.js', import.meta.url), 'utf8');
const learningSource = await readFile(new URL('../src/learning-paths.js', import.meta.url), 'utf8');
const manifest = JSON.parse(await readFile(new URL('../manifest.webmanifest', import.meta.url), 'utf8'));

test('Arabic RTL app shell and viewport metadata exist', () => {
  assert.match(html, /lang="ar" dir="rtl"/);
  assert.match(html, /name="viewport"/);
  assert.match(html, /manifest\.webmanifest/);
});
test('lesson curriculum, administration and class communication controls exist', () => {
  for (const token of ['lessonFilterTerm','lessonAdminPanel','data-delete-lesson','lessonForm','examForm','sendMessage','class_messages']) {
    assert.ok(html.includes(token) || app.includes(token), token);
  }
});
test('app includes Supabase initialization and offline registration', () => {
  assert.match(app, /createClient\(/);
  assert.match(app, /serviceWorker\.register/);
});
test('PWA manifest is Arabic RTL and installable', () => {
  assert.equal(manifest.lang, 'ar-DZ');
  assert.equal(manifest.dir, 'rtl');
  assert.equal(manifest.display, 'standalone');
});

test('AI tutor is placed after the landing introduction and supports lesson and file context', async () => {
 const html=await readFile(new URL('../index.html',import.meta.url),'utf8');
 const app=await readFile(new URL('../src/main.js',import.meta.url),'utf8');
 assert.ok(html.indexOf('<section class=\"hero text-white\"')<html.indexOf('<section id=\"aiTutor\"'));
 assert.match(html,/id=\"aiLessonSelect\"/);assert.match(html,/id=\"aiAttachment\"/);
 assert.match(app,/extractPdfText/);assert.match(app,/image_url/);assert.match(app,/aiLessonSelect/);
});

test('personal AI key permission is per student and model choice is explicit on every chat', async () => {
 assert.match(html,/id="aiMode"[\s\S]*value="platform"[\s\S]*value="personal"/);
 assert.match(app,/canUsePersonalAI\?\$\('aiMode'\)\.value:'platform'/);
 assert.match(app,/ai_mode:aiMode/);
 assert.match(app,/data-ai-permission="'\+x\.id/);
});

test('class sections can be deactivated and reactivated without deleting records', async () => {
 assert.match(html,/id="deleteGroup"[^>]*>تعطيل القسم/);
 assert.match(app,/db\.rpc\('deactivate_class_group'/);
 assert.match(app,/db\.rpc\(reactivating\?'reactivate_class_group':'deactivate_class_group'/);
 assert.doesNotMatch(app,/db\.from\('class_groups'\)\.delete\(\)/);
 assert.match(app,/ستُحفظ الرسائل والعضويات والملفات/);
});

test('AI chat messages expose copy controls, user edit/resend, and assistant regeneration without answer editing', () => {
 assert.match(app,/data-copy-ai/);assert.match(app,/data-edit-ai/);assert.match(app,/data-retry-ai/);assert.match(app,/async function retryAi/);assert.match(app,/navigator\.clipboard\.writeText/);
 assert.match(app,/aiConversation\.slice\(0,index\+1\)/);
 assert.match(html,/ai-message-actions/);assert.match(html,/ai-icon-btn/);
});


test('4.2 shared navigation and learning route are separate from the lesson archive and practice page', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const app = await readFile(new URL('../src/main.js', import.meta.url), 'utf8');
  const learning = await readFile(new URL('../src/learning-paths.js', import.meta.url), 'utf8');
  assert.match(html, /id="mainNav"/);
  for (const path of ['/', '/learn', '/practice', '/exams', '/assistant', '/library', '/classroom']) {
    assert.ok(html.includes('href="' + path + '"') || app.includes("'" + path + "':"), path);
  }
  assert.doesNotMatch(html, /id="platformQuickBar"/);
  assert.match(html, /id="learningPaths"/);
  assert.match(app, /'\/learn':\{selector:'#learningPaths'/);
  assert.match(learning, /from\('practice_attempts'\)/);
  assert.match(learning, /context,score,status,pending_review_count/);
  assert.match(learning, /rpc\('complete_learning_stage_lesson'/);
  assert.doesNotMatch(learning, /from\('lesson_progress'\)\s*\.upsert/);
  assert.match(learning, /detailed_content \|\| lesson\.content/);
});

test('lesson detail completion sends students through assessed learning instead of writing progress directly', () => {
  assert.match(app, /window\.location\.assign\(target\.pathname\+target\.search\)/);
  assert.doesNotMatch(app, /from\('lesson_progress'\)\.insert/);
  assert.doesNotMatch(app, /from\('lesson_progress'\)\.upsert/);
  assert.match(app, /target\.searchParams\.set\('stage',lesson\.id\)/);
  assert.match(learningSource, /complete_learning_stage_lesson/);
});
test('assistant supports a direct camera capture option without hiding the voice recorder on mobile', async () => {
  assert.match(html, /id="aiCameraAttachment"[^>]*capture="environment"/);
  assert.match(html, /id="aiFrontCameraAttachment"[^>]*capture="user"/);
  assert.match(html, /data-ai-attach="camera"/);
  assert.match(app, /aiCameraAttachment/);
  assert.match(app, /action==='camera'/);
  assert.match(app, /action==='camera-front'/);
  assert.match(app, /aiFrontCameraAttachment/);
  assert.doesNotMatch(html, /#aiVoiceRecordBtn\{display:none\}/);
});
