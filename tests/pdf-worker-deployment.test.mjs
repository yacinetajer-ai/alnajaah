import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('Vercel bundles the PDF.js legacy worker required by the server-side PDF inspector', async () => {
  const config = JSON.parse(await readFile(new URL('../vercel.json', import.meta.url), 'utf8'));
  const includeFiles = config.functions?.['api/exam-pdf.js']?.includeFiles;
  assert.ok(
    Array.isArray(includeFiles)
      ? includeFiles.includes('node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs')
      : includeFiles === 'node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs',
    'PDF.js worker must be included in the exam PDF serverless function bundle'
  );
  const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
  assert.ok(pkg.dependencies?.['pdfjs-dist'], 'pdfjs-dist must be a production dependency');
});
