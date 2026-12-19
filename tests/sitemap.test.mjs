import test from 'node:test';
import assert from 'node:assert/strict';
import handler from '../api/sitemap.js';
import { readFile } from 'node:fs/promises';

test('dynamic sitemap includes public subject and lesson pages and only internal PDF exam pages', async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async url => {
    const table = new URL(url).pathname.split('/').pop();
    calls.push(table);
    const rows = {
      subjects: [{ id:'subject-1', name:'الرياضيات', code:'mathematics', is_active:true }],
      lessons: [
        { id:'lesson-1', subject_id:'subject-1', title:'المعادلات من الدرجة الأولى', content:'شرح مفصل '.repeat(30), detailed_content:'شرح مفصل '.repeat(30), is_published:true, updated_at:'2026-12-16T10:00:00Z' },
        { id:'lesson-2', subject_id:'subject-1', title:'عنوان بلا محتوى', content:'قصير', detailed_content:'', is_published:true }
      ],
      exam_papers: [
        { id:'exam-1', subject_id:'subject-1', year:2025, title:'امتحان PDF', image_paths:['bem/2025/math.pdf'], solution_paths:[], is_published:true, created_at:'2025-06-01T00:00:00Z' },
        { id:'exam-2', subject_id:'subject-1', year:2024, title:'رابط خارجي', image_paths:['https://example.com/paper.pdf'], solution_paths:[], is_published:true },
        { id:'exam-3', subject_id:'subject-1', year:2024, title:'امتحان فصلي', exam_type:'term', image_paths:['papers/term/2024/math.pdf'], solution_paths:[], is_published:true, created_at:'2024-03-01T00:00:00Z' }
      ]
    };
    return new Response(JSON.stringify(rows[table] || []), { status:200, headers:{'content-type':'application/json'} });
  };
  const headers = {};
  let output = '';
  const res = { setHeader:(k,v)=>headers[k]=v, end:value=>output=value, statusCode:0 };
  try {
    await handler({ method:'GET' },res);
    assert.equal(res.statusCode,200);
    assert.match(headers['Content-Type'],/application\/xml/);
    assert.match(headers['Cache-Control'],/s-maxage=300/);
    assert.match(output,/<urlset/);
    assert.match(output,/\/lessons\/mathematics/);
    assert.match(output,/المعادلات/);
    assert.doesNotMatch(output,/lesson-2/);
    assert.match(output,/\/exams\/bem\/2025\/mathematics\/exam-1/);
    assert.ok(output.includes('/exams/term-exams/2024/mathematics/exam-3'));
    assert.doesNotMatch(output,/example\.com/);
    assert.doesNotMatch(output,/admin|assistant|classroom/);
    assert.deepEqual(calls.sort(),['exam_papers','lessons','subjects']);
  } finally {
    globalThis.fetch = originalFetch;
  }
});


test('client-side route canonical URLs use the active production hostname', async () => {
  const source = await readFile(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.ok(source.includes("const SITE_ORIGIN='https://alnajaah-git.vercel.app'"));
  assert.ok(source.includes('canonical.href=SITE_ORIGIN+path'));
  assert.doesNotMatch(source, /https:\/\/alnajaah\.vercel\.app/);
});


test('lesson search retains matches found in detailed content', async () => {
  const source = await readFile(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.match(source, /x\.detailed_content/);
  assert.match(source, /lessonSearch.*addEventListener\('input',renderLessonResults\)/s);
  assert.doesNotMatch(source, /lessonSearch'\)\.oninput=/);
});
