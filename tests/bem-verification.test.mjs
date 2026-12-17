import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('BEM publication is restricted to reviewed, official, metadata-complete files', async () => {
  const migration = await readFile(new URL('../supabase/migrations/20261217203333_bem_exam_verification_workflow.sql', import.meta.url), 'utf8');
  assert.match(migration, /exam_papers_bem_published_requires_verified/);
  assert.match(migration, /verification_status='verified' AND is_official=true/);
  assert.match(migration, /paper_sha256s/);
  assert.match(migration, /paper_page_counts/);
  assert.match(migration, /p_rights_confirmed IS DISTINCT FROM true/);
  assert.match(migration, /IF NOT public\.is_super_admin\(\) THEN RAISE EXCEPTION 'forbidden'/);
});

test('super-admin review queue previews files and requires explicit rights confirmation', async () => {
  const main = await readFile(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.match(main, /async function loadBemReviewQueue\(\)/);
  assert.match(main, /data-verify-bem=/);
  assert.match(main, /data-reject-bem=/);
  assert.match(main, /admin_verify_bem_exam/);
  assert.match(main, /admin_reject_bem_exam/);
  assert.match(main, /راجعت الملف والمصدر، وأن إعادة نشره مسموحة قانونياً/);
  assert.match(main, /solutionsReady/);
});

test('external BEM PDF preview URLs use the same-site allowlisted proxy', async () => {
  const main = await readFile(new URL('../src/main.js', import.meta.url), 'utf8');
  const api = await readFile(new URL('../api/exam-pdf.js', import.meta.url), 'utf8');
  assert.match(main, /api\/exam-pdf\?url=/);
  assert.match(api, /EXTERNAL_PDF_HOSTS/);
  assert.match(api, /PDF source redirected outside the allowlist/);
  assert.match(api, /File signature is not PDF/);
});


test('external PDF intake inspects metadata and creates unpublished pending records', async () => {
  const main = await readFile(new URL('../src/main.js', import.meta.url), 'utf8');
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /id="examSourceLinkForm"/);
  assert.match(main, /examSourceLinkForm.*addEventListener\('submit'/s);
  assert.match(main, /fetch\(proxy\+'&inspect=1'/);
  assert.match(main, /verification_status:'pending'/);
  assert.match(main, /is_published:false/);
  assert.match(main, /examSourceLinkForm'\)\?\.classList\.toggle\('hidden',!isRoot\)/);
});


test('Vercel bundles the PDF.js worker required by server-side inspection', async () => {
  const config = JSON.parse(await readFile(new URL('../vercel.json', import.meta.url), 'utf8'));
  assert.equal(config.functions['api/exam-pdf.js'].includeFiles, 'node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs');
});
