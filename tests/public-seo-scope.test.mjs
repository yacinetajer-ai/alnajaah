import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('public sitemap excludes institution-scoped lessons before emitting URLs', async () => {
  const sitemap = await readFile(new URL('../api/sitemap.js', import.meta.url), 'utf8');
  assert.ok(
    sitemap.includes('&institution_id=is.null'),
    'public sitemap must query globally available lessons only'
  );
});

test('static SEO generation excludes institution-scoped lessons from public HTML pages', async () => {
  const generator = await readFile(new URL('../scripts/generate-seo.mjs', import.meta.url), 'utf8');
  assert.ok(
    generator.includes('&institution_id=is.null'),
    'public static lesson pages must only be generated for global lessons'
  );
});
