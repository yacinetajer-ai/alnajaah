import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const moduleSource = await readFile(new URL('../src/security-center.js', import.meta.url), 'utf8');
const mainSource = await readFile(new URL('../src/main.js', import.meta.url), 'utf8');
const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');

test('security center requires active super-admin profile and server-side authorization', () => {
  assert.match(moduleSource, /profile\?\.role === 'super_admin'/);
  assert.match(moduleSource, /profile\?\.is_active !== false/);
  assert.match(moduleSource, /db\.rpc\('is_super_admin'\)/);
  assert.match(moduleSource, /auth\.data !== true/);
});

test('security center exposes only read RPCs and contains no automated security mutations', () => {
  assert.match(moduleSource, /get_practice_inventory_dashboard/);
  assert.match(moduleSource, /get_practice_factory_admin_metrics/);
  assert.match(moduleSource, /get_admin_usage_metrics/);
  assert.doesNotMatch(moduleSource, /\.insert\(|\.update\(|\.delete\(|\.upsert\(|apply_migration|deploy_edge_function|auth\.admin/);
});

test('security center is mounted in the existing super-admin dashboard and initialized after account refresh', () => {
  assert.match(html, /id="securityIntegrityCenter" hidden/);
  assert.match(mainSource, /initSecurityCenter\(\{db,user,profile\}\)/);
  assert.match(mainSource, /import \{ initSecurityCenter \} from '\.\/security-center\.js'/);
});
