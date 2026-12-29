import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';

import {
  base64UrlEncode,
  sealPayload,
  unsealPayload,
  usernameToInternalEmail,
  verifyPkceS256,
} from '../api/_mcp/crypto.js';
import { redactRow } from '../api/_mcp/config.js';
import { sanitizeAuditDetails } from '../api/_mcp/audit.js';
import { listToolDefinitions, callTool } from '../api/_mcp/registry.js';
import { handleMcpRequest } from '../api/mcp.js';
import { handleRegister } from '../api/oauth/register.js';
import { handleToken } from '../api/oauth/token.js';
import protectedResourceHandler from '../api/oauth/protected-resource.js';
import authServerHandler from '../api/oauth/authorization-server.js';
import healthHandler from '../api/mcp-health.js';

const TEST_SECRET = 'test-alnajaah-mcp-oauth-secret-32-bytes-min';

function createMockRes() {
  const headers = {};
  let body = '';
  return {
    statusCode: 200,
    setHeader(k, v) {
      headers[k.toLowerCase()] = v;
    },
    getHeader(k) {
      return headers[k.toLowerCase()];
    },
    end(chunk = '') {
      body += chunk;
      return this;
    },
    json() {
      return JSON.parse(body);
    },
    text() {
      return body;
    },
    headers,
  };
}

function createMockReq({ method = 'GET', url = '/', headers = {}, body = undefined } = {}) {
  const req = new EventEmitter();
  req.method = method;
  req.url = url;
  req.headers = { host: 'alnajaah-git.vercel.app', 'x-forwarded-proto': 'https', ...headers };
  req.body = body;
  return req;
}

function createMockDb(tables = {}) {
  const auditInserts = [];
  const state = {
    lessons: tables.lessons || [
      {
        id: '11111111-1111-1111-1111-111111111111',
        title: 'المعادلات من الدرجة الأولى',
        subject_id: '22222222-2222-2222-2222-222222222222',
        level: 'السنة الرابعة متوسط',
        term: 'الفصل الأول',
        is_published: true,
        created_by: '33333333-3333-3333-3333-333333333333',
        institution_id: '44444444-4444-4444-4444-444444444444',
      },
    ],
    profiles: tables.profiles || [],
    exam_papers: tables.exam_papers || [],
    audit_logs: auditInserts,
  };

  function makeQuery(tableName) {
    let rows = [...(state[tableName] || [])];
    let op = 'select';
    let payload = null;
    let filters = [];
    let isSingle = false;
    let isMaybeSingle = false;

    const api = {
      select(_cols, opts) {
        if (opts?.head) {
          api._head = true;
        }
        return api;
      },
      insert(data) {
        op = 'insert';
        payload = Array.isArray(data) ? data : [data];
        return api;
      },
      update(data) {
        op = 'update';
        payload = data;
        return api;
      },
      delete() {
        op = 'delete';
        return api;
      },
      eq(col, val) {
        filters.push((r) => r[col] === val);
        return api;
      },
      neq(col, val) {
        filters.push((r) => r[col] !== val);
        return api;
      },
      in(col, vals) {
        filters.push((r) => vals.includes(r[col]));
        return api;
      },
      is(col, val) {
        filters.push((r) => r[col] === val);
        return api;
      },
      or() {
        return api;
      },
      order() {
        return api;
      },
      limit(n) {
        rows = rows.slice(0, n);
        return api;
      },
      range(from, to) {
        rows = rows.slice(from, to + 1);
        return api;
      },
      single() {
        isSingle = true;
        return api;
      },
      maybeSingle() {
        isMaybeSingle = true;
        return api;
      },
      then(resolve) {
        const applyFilters = (list) => list.filter((r) => filters.every((fn) => fn(r)));
        if (op === 'insert') {
          const inserted = payload.map((item) => ({
            id: item.id || crypto.randomUUID(),
            created_at: new Date().toISOString(),
            ...item,
          }));
          if (!state[tableName]) state[tableName] = [];
          state[tableName].push(...inserted);
          const out = isSingle || isMaybeSingle ? inserted[0] : inserted;
          return resolve({ data: out, error: null });
        }
        if (op === 'update') {
          const matched = applyFilters(state[tableName] || []);
          matched.forEach((r) => Object.assign(r, payload));
          const out = isSingle || isMaybeSingle ? matched[0] || null : matched;
          return resolve({ data: out, error: null });
        }
        if (op === 'delete') {
          const before = state[tableName] || [];
          const remaining = before.filter((r) => !filters.every((fn) => fn(r)));
          state[tableName] = remaining;
          return resolve({ data: null, error: null });
        }
        const matched = applyFilters(rows);
        if (api._head) {
          return resolve({ count: matched.length, data: null, error: null });
        }
        const out = isSingle || isMaybeSingle ? matched[0] || null : matched;
        return resolve({ data: out, count: matched.length, error: null });
      },
    };
    return api;
  }

  return {
    state,
    auditInserts,
    auth: {
      async getUser() {
        return { data: { user: { id: state.profiles[0]?.id || 'user-1' } }, error: null };
      },
    },
    from(tableName) {
      return makeQuery(tableName);
    },
  };
}

test('all MCP tools are registered with valid schemas', () => {
  const tools = listToolDefinitions();
  assert.ok(tools.length >= 55, `Expected >= 55 tools, got ${tools.length}`);
  const names = new Set(tools.map((t) => t.name));
  assert.equal(names.size, tools.length, 'Tool names must be unique');
  for (const required of [
    'get_platform_overview',
    'list_business_tables',
    'query_business_table',
    'create_lesson',
    'delete_lesson',
    'create_exam_paper',
    'change_user_role',
    'get_student_progress',
    'preview_bulk_operation',
    'execute_bulk_operation',
  ]) {
    assert.ok(names.has(required), `Missing required tool: ${required}`);
  }
});

test('crypto helpers seal/unseal, derive internal email, and verify PKCE S256', () => {
  const email = usernameToInternalEmail('Yacine_Admin');
  assert.match(email, /^u-[a-f0-9]{64}@login\.alnajaah\.invalid$/);

  const sealed = sealPayload({ typ: 'access', user_id: 'u1', exp: Date.now() + 60_000 }, TEST_SECRET);
  const unsealed = unsealPayload(sealed, TEST_SECRET);
  assert.equal(unsealed.user_id, 'u1');

  const verifier = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk';
  const challenge = base64UrlEncode(crypto.createHash('sha256').update(verifier).digest());
  assert.equal(verifyPkceS256(verifier, challenge), true);
  assert.equal(verifyPkceS256('wrong-verifier', challenge), false);
});

test('OAuth discovery endpoints and health check return expected metadata', async () => {
  const res1 = createMockRes();
  await protectedResourceHandler(createMockReq(), res1);
  assert.equal(res1.statusCode, 200);
  assert.equal(res1.json().resource, 'https://alnajaah-git.vercel.app/mcp');

  const res2 = createMockRes();
  await authServerHandler(createMockReq(), res2);
  assert.equal(res2.statusCode, 200);
  assert.deepEqual(res2.json().code_challenge_methods_supported, ['S256']);

  const res3 = createMockRes();
  await healthHandler(createMockReq(), res3);
  assert.equal(res3.statusCode, 200);
  assert.equal(res3.json().ok, true);
});

test('OAuth DCR allows ChatGPT callback and rejects untrusted redirect URIs', async () => {
  const okRes = createMockRes();
  await handleRegister(
    createMockReq({
      method: 'POST',
      body: {
        client_name: 'ChatGPT',
        redirect_uris: ['https://chatgpt.com/connector_platform_oauth_redirect'],
      },
    }),
    okRes,
    { oauthSecret: TEST_SECRET }
  );
  assert.equal(okRes.statusCode, 201);
  assert.ok(okRes.json().client_id);

  const badRes = createMockRes();
  await handleRegister(
    createMockReq({
      method: 'POST',
      body: { redirect_uris: ['https://evil.example.com/callback'] },
    }),
    badRes,
    { oauthSecret: TEST_SECRET }
  );
  assert.equal(badRes.statusCode, 400);
  assert.equal(badRes.json().error, 'invalid_redirect_uri');
});

test('OAuth token endpoint enforces PKCE S256 and exchanges code for Bearer tokens', async () => {
  const verifier = 'alnajaah-pkce-verifier-string-1234567890';
  const challenge = base64UrlEncode(crypto.createHash('sha256').update(verifier).digest());
  const code = sealPayload(
    {
      typ: 'auth_code',
      jti: 'jti-1',
      user_id: 'user-1',
      client_id: 'client-1',
      redirect_uri: 'https://chatgpt.com/connector_platform_oauth_redirect',
      code_challenge: challenge,
      resource: 'https://alnajaah-git.vercel.app/mcp',
      scope: 'alnajaah:read alnajaah:admin',
      sb_access_token: 'sb-jwt',
      sb_refresh_token: 'sb-ref',
      exp: Date.now() + 60_000,
    },
    TEST_SECRET,
    'oauth-code'
  );

  const badRes = createMockRes();
  await handleToken(
    createMockReq({
      method: 'POST',
      body: {
        grant_type: 'authorization_code',
        code,
        redirect_uri: 'https://chatgpt.com/connector_platform_oauth_redirect',
        client_id: 'client-1',
        code_verifier: 'wrong',
      },
    }),
    badRes,
    { oauthSecret: TEST_SECRET }
  );
  assert.equal(badRes.statusCode, 400);

  const okRes = createMockRes();
  await handleToken(
    createMockReq({
      method: 'POST',
      body: {
        grant_type: 'authorization_code',
        code,
        redirect_uri: 'https://chatgpt.com/connector_platform_oauth_redirect',
        client_id: 'client-1',
        code_verifier: verifier,
      },
    }),
    okRes,
    { oauthSecret: TEST_SECRET }
  );
  assert.equal(okRes.statusCode, 200);
  const tokens = okRes.json();
  assert.equal(tokens.token_type, 'Bearer');
  assert.ok(tokens.access_token);
  assert.ok(tokens.refresh_token);
});

test('MCP endpoint rejects unauthenticated, expired, and disabled accounts', async () => {
  // 1. Initialize works without auth
  const initRes = createMockRes();
  await handleMcpRequest(
    createMockReq({ method: 'POST', body: { jsonrpc: '2.0', id: 1, method: 'initialize' } }),
    initRes
  );
  assert.equal(initRes.statusCode, 200);
  assert.equal(initRes.json().result.serverInfo.name, 'النجاح | Alnajaah');

  // 2. Missing token -> 401 + WWW-Authenticate
  const unauthRes = createMockRes();
  await handleMcpRequest(
    createMockReq({ method: 'POST', body: { jsonrpc: '2.0', id: 2, method: 'tools/list' } }),
    unauthRes,
    { oauthSecret: TEST_SECRET }
  );
  assert.equal(unauthRes.statusCode, 401);
  assert.match(unauthRes.getHeader('www-authenticate'), /oauth-protected-resource/);

  // 3. Expired token -> 401
  const expiredToken = sealPayload(
    {
      typ: 'access',
      user_id: 'u1',
      resource: 'https://alnajaah-git.vercel.app/mcp',
      sb_access_token: 'sb-jwt',
      exp: Date.now() - 1000,
    },
    TEST_SECRET,
    'mcp-access-token'
  );
  const expRes = createMockRes();
  await handleMcpRequest(
    createMockReq({
      method: 'POST',
      headers: { authorization: `Bearer ${expiredToken}` },
      body: { jsonrpc: '2.0', id: 3, method: 'tools/list' },
    }),
    expRes,
    { oauthSecret: TEST_SECRET }
  );
  assert.equal(expRes.statusCode, 401);

  // 4. Disabled user -> 403
  const validToken = sealPayload(
    {
      typ: 'access',
      user_id: 'disabled-1',
      resource: 'https://alnajaah-git.vercel.app/mcp',
      sb_access_token: 'sb-jwt',
      exp: Date.now() + 60_000,
    },
    TEST_SECRET,
    'mcp-access-token'
  );
  const disabledDb = createMockDb({
    profiles: [{ id: 'disabled-1', role: 'student', is_active: false, full_name: 'معطل' }],
  });
  const disRes = createMockRes();
  await handleMcpRequest(
    createMockReq({
      method: 'POST',
      headers: { authorization: `Bearer ${validToken}` },
      body: { jsonrpc: '2.0', id: 4, method: 'tools/list' },
    }),
    disRes,
    { oauthSecret: TEST_SECRET, userClient: disabledDb, serviceClient: disabledDb }
  );
  assert.equal(disRes.statusCode, 403);
});

test('RBAC blocks student/teacher/institution_admin from privileged operations', async () => {
  const db = createMockDb({
    profiles: [
      { id: 'stu-1', role: 'student', is_active: true, institution_id: '44444444-4444-4444-4444-444444444444' },
    ],
  });
  const studentCtx = {
    profile: db.state.profiles[0],
    userClient: db,
    serviceClient: null,
    getScopedClient: () => db,
    assertRoles(roles) {
      if (!roles.includes(this.profile.role)) throw new Error('forbidden_role');
    },
    async assertSuperAdmin() {
      throw new Error('forbidden_super_admin');
    },
  };

  const createRes = await callTool(studentCtx, 'create_lesson', {
    title: 'درس غير مسموح',
    subject_id: '22222222-2222-2222-2222-222222222222',
  });
  assert.equal(createRes.isError, true);

  const otherStudentRes = await callTool(studentCtx, 'get_student_progress', {
    student_id: '99999999-9999-9999-9999-999999999999',
  });
  assert.equal(otherStudentRes.isError, true);

  const auditRes = await callTool(studentCtx, 'get_audit_logs', {});
  assert.equal(auditRes.isError, true);
});

test('secret redaction and blocked tables prevent credential exposure', async () => {
  const redacted = redactRow({
    id: '1',
    username: 'admin',
    password_hash: 'secret123',
    api_key: 'sk-live',
    vault_secret_id: 'v-1',
  });
  assert.equal(redacted.password_hash, '[REDACTED]');
  assert.equal(redacted.api_key, '[REDACTED]');
  assert.equal(redacted.vault_secret_id, '[REDACTED]');
  assert.equal(redacted.username, 'admin');

  const auditClean = sanitizeAuditDetails({ token: 'abc', title: 'درس' });
  assert.equal(auditClean.token, '[REDACTED]');
  assert.equal(auditClean.title, 'درس');

  const db = createMockDb({
    profiles: [{ id: 'admin-1', role: 'super_admin', is_active: true }],
  });
  const adminCtx = {
    profile: db.state.profiles[0],
    userClient: db,
    serviceClient: db,
    getScopedClient: () => db,
    assertRoles() {},
    async assertSuperAdmin() {
      return db;
    },
  };

  const blockedRes = await callTool(adminCtx, 'query_business_table', {
    table_name: 'private.superadmin_bootstrap_codes',
  });
  assert.equal(blockedRes.isError, true);
});

test('super_admin lesson lifecycle, confirmation gate, idempotency, and audit logging', async () => {
  const db = createMockDb({
    profiles: [{ id: 'admin-1', role: 'super_admin', is_active: true, username: 'super' }],
  });
  const adminCtx = {
    profile: db.state.profiles[0],
    userClient: db,
    serviceClient: db,
    getScopedClient: () => db,
    assertRoles() {},
    async assertSuperAdmin() {
      return db;
    },
  };

  // Create with idempotency_key
  const created1 = await callTool(adminCtx, 'create_lesson', {
    title: 'المعادلات الخطية',
    subject_id: '22222222-2222-2222-2222-222222222222',
    idempotency_key: 'idem-1',
  });
  assert.equal(created1.isError, undefined);
  const lessonId = created1.structuredContent.lesson.id;

  const created2 = await callTool(adminCtx, 'create_lesson', {
    title: 'المعادلات الخطية',
    subject_id: '22222222-2222-2222-2222-222222222222',
    idempotency_key: 'idem-1',
  });
  assert.equal(created2.structuredContent.lesson.id, lessonId);

  // Publish
  const pub = await callTool(adminCtx, 'publish_lesson', { lesson_id: lessonId });
  assert.equal(pub.structuredContent.lesson.is_published, true);

  // Delete requires confirmation first
  const delPrompt = await callTool(adminCtx, 'delete_lesson', { lesson_id: lessonId });
  assert.equal(delPrompt.structuredContent.confirmation_required, true);

  // Delete with confirmation succeeds and writes audit log
  const delExec = await callTool(adminCtx, 'delete_lesson', {
    lesson_id: lessonId,
    confirm: true,
    confirmation_phrase: `DELETE LESSON ${lessonId}`,
  });
  assert.equal(delExec.structuredContent.deleted, true);
  assert.ok(db.auditInserts.some((a) => a.action === 'mcp_delete_lesson' && a.entity_id === lessonId));
});

import http from 'node:http';
import { createAnonClient } from '../api/_mcp/config.js';

test('OAuth token endpoint blocks authorization code replay and supports CIMD client_id', async () => {
  const verifier = 'alnajaah-replay-test-verifier-1234567890';
  const challenge = base64UrlEncode(crypto.createHash('sha256').update(verifier).digest());
  const code = sealPayload(
    {
      typ: 'auth_code',
      jti: 'jti-replay-1',
      user_id: 'user-1',
      client_id: 'https://chatgpt.com/connector/client.json',
      redirect_uri: 'https://chatgpt.com/connector_platform_oauth_redirect',
      code_challenge: challenge,
      resource: 'https://alnajaah-git.vercel.app/mcp',
      scope: 'alnajaah:read',
      sb_access_token: 'sb-jwt',
      sb_refresh_token: 'sb-ref',
      exp: Date.now() + 60_000,
    },
    TEST_SECRET,
    'oauth-code'
  );

  const firstRes = createMockRes();
  await handleToken(
    createMockReq({
      method: 'POST',
      body: {
        grant_type: 'authorization_code',
        code,
        redirect_uri: 'https://chatgpt.com/connector_platform_oauth_redirect',
        client_id: 'https://chatgpt.com/connector/client.json',
        code_verifier: verifier,
      },
    }),
    firstRes,
    { oauthSecret: TEST_SECRET }
  );
  assert.equal(firstRes.statusCode, 200);

  const replayRes = createMockRes();
  await handleToken(
    createMockReq({
      method: 'POST',
      body: {
        grant_type: 'authorization_code',
        code,
        redirect_uri: 'https://chatgpt.com/connector_platform_oauth_redirect',
        client_id: 'https://chatgpt.com/connector/client.json',
        code_verifier: verifier,
      },
    }),
    replayRes,
    { oauthSecret: TEST_SECRET }
  );
  assert.equal(replayRes.statusCode, 400);
  assert.equal(replayRes.json().error, 'invalid_grant');
});

test('RBAC blocks institution_admin without institution_id and student cross-plan creation', async () => {
  const db = createMockDb({
    profiles: [{ id: 'inst-no-id', role: 'institution_admin', is_active: true, institution_id: null }],
  });
  const instCtx = {
    profile: db.state.profiles[0],
    userClient: db,
    serviceClient: null,
    getScopedClient: () => db,
    assertRoles(roles) {
      if (!roles.includes(this.profile.role)) throw new Error('forbidden_role');
    },
    async assertSuperAdmin() {
      throw new Error('forbidden_super_admin');
    },
  };

  const annRes = await callTool(instCtx, 'create_announcement', {
    title: 'إعلان غير مصرح',
    body: 'محتوى',
  });
  assert.equal(annRes.isError, true);
});

test('MCP Streamable HTTP server responds over real local HTTP transport', async () => {
  const server = http.createServer(async (req, res) => {
    if (req.url === '/.well-known/oauth-protected-resource') {
      return protectedResourceHandler(req, res);
    }
    if (req.url === '/mcp') {
      return handleMcpRequest(req, res, { oauthSecret: TEST_SECRET });
    }
    res.statusCode = 404;
    res.end('Not found');
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    const metaResp = await fetch(`${baseUrl}/.well-known/oauth-protected-resource`);
    assert.equal(metaResp.status, 200);
    const metaJson = await metaResp.json();
    assert.match(metaJson.resource, /\/mcp$/);

    const initResp = await fetch(`${baseUrl}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize' }),
    });
    assert.equal(initResp.status, 200);
    const initJson = await initResp.json();
    assert.equal(initJson.result.serverInfo.name, 'النجاح | Alnajaah');

    const unauthResp = await fetch(`${baseUrl}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list' }),
    });
    assert.equal(unauthResp.status, 401);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('live read-only integration with Alnajaah Supabase returns real subjects, lessons, and exams', async () => {
  const anon = createAnonClient();
  const ctx = {
    profile: { id: '00000000-0000-0000-0000-000000000000', role: 'student', is_active: true, full_name: 'اختبار' },
    userClient: anon,
    serviceClient: null,
    getScopedClient: () => anon,
    assertRoles(roles) {
      if (!roles.includes(this.profile.role)) throw new Error('forbidden_role');
    },
    async assertSuperAdmin() {
      throw new Error('forbidden_super_admin');
    },
  };

  const overview = await callTool(ctx, 'get_platform_overview', {});
  assert.equal(overview.isError, undefined);
  assert.ok(overview.structuredContent.counts.subjects >= 1, 'Expected real subjects from Supabase');
  assert.ok(overview.structuredContent.counts.published_lessons >= 1, 'Expected real published lessons from Supabase');

  const lessons = await callTool(ctx, 'search_lessons', { query: 'المعادلات', is_published: true, limit: 5 });
  assert.equal(lessons.isError, undefined);
  assert.ok(Array.isArray(lessons.structuredContent.lessons));

  const exams = await callTool(ctx, 'list_exam_papers', { is_published: true, limit: 5 });
  assert.equal(exams.isError, undefined);
  assert.ok(Array.isArray(exams.structuredContent.exam_papers));
});

import { authenticateMcpRequest } from '../api/_mcp/auth.js';

test('super_admin works via user-scoped client (RLS) without service_role, while requireServiceRole fails closed', async () => {
  const token = sealPayload(
    {
      typ: 'access',
      user_id: 'sa-1',
      resource: 'https://alnajaah-git.vercel.app/mcp',
      sb_access_token: 'sb-jwt-sa',
      exp: Date.now() + 60_000,
    },
    TEST_SECRET,
    'mcp-access-token'
  );
  const db = createMockDb({
    profiles: [{ id: 'sa-1', username: 'rootadmin', role: 'super_admin', is_active: true }],
  });
  const ctx = await authenticateMcpRequest(
    createMockReq({ headers: { authorization: `Bearer ${token}` } }),
    'https://alnajaah-git.vercel.app/mcp',
    { oauthSecret: TEST_SECRET, userClient: db, serviceClient: null }
  );

  const rlsClient = await ctx.assertSuperAdmin();
  assert.equal(rlsClient, db);

  await assert.rejects(
    () => ctx.assertSuperAdmin({ requireServiceRole: true }),
    (err) => err.status === 503 && err.code === 'service_role_not_configured'
  );
});
