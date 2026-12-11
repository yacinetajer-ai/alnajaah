import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const app = await readFile(new URL('../src/main.js', import.meta.url), 'utf8');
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
