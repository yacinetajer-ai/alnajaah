import {
  createAnonClient,
  createServiceClient,
  getOAuthSecret,
  getRequestOrigin,
  isAllowedRedirectUri,
} from '../_mcp/config.js';
import {
  randomId,
  sealPayload,
  signObject,
  usernameToInternalEmail,
  verifySignedObject,
} from '../_mcp/crypto.js';

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function validateClientAndRedirect(clientId, redirectUri, secret) {
  if (!redirectUri || !isAllowedRedirectUri(redirectUri)) {
    return { ok: false, error: 'عنوان إعادة التوجيه (redirect_uri) غير مسموح به.' };
  }
  if (!clientId) {
    return { ok: false, error: 'معرف العميل (client_id) مطلوب.' };
  }
  if (clientId.startsWith('aln_dcr_')) {
    try {
      const parsed = verifySignedObject(clientId.slice('aln_dcr_'.length), secret, 'dcr-client');
      if (!Array.isArray(parsed.redirect_uris) || !parsed.redirect_uris.includes(redirectUri)) {
        return { ok: false, error: 'redirect_uri لا يطابق العميل المسجل.' };
      }
      return { ok: true, clientName: parsed.client_name || 'ChatGPT' };
    } catch {
      return { ok: false, error: 'معرف العميل (client_id) غير صالح.' };
    }
  }
  return { ok: true, clientName: 'ChatGPT' };
}

function renderAuthHtml({ params, clientName, csrfToken, errorMessage = '' }) {
  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>تسجيل الدخول — النجاح | Alnajaah</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #0f172a; color: #f8fafc; margin: 0; display: grid; place-items: center; min-height: 100vh; padding: 16px; }
    .card { background: #1e293b; border: 1px solid #334155; border-radius: 16px; max-width: 420px; width: 100%; padding: 28px; box-shadow: 0 20px 45px rgba(0,0,0,0.4); }
    h1 { margin: 0 0 8px; font-size: 22px; color: #38bdf8; }
    p { margin: 0 0 18px; color: #cbd5e1; font-size: 14px; line-height: 1.6; }
    label { display: block; margin-bottom: 6px; font-size: 13px; color: #e2e8f0; }
    input[type="text"], input[type="password"] { width: 100%; box-sizing: border-box; padding: 11px 12px; border-radius: 10px; border: 1px solid #475569; background: #0f172a; color: #fff; margin-bottom: 14px; font-size: 15px; }
    button { width: 100%; padding: 12px; border: 0; border-radius: 10px; background: #0284c7; color: #fff; font-weight: 700; font-size: 15px; cursor: pointer; }
    button:hover { background: #0369a1; }
    .err { background: rgba(239,68,68,0.15); border: 1px solid #ef4444; color: #fecaca; padding: 10px 12px; border-radius: 10px; font-size: 13px; margin-bottom: 14px; }
    .meta { margin-top: 14px; font-size: 12px; color: #94a3b8; }
  </style>
</head>
<body>
  <div class="card">
    <h1>النجاح | Alnajaah</h1>
    <p>يرغب التطبيق <strong>${escapeHtml(clientName)}</strong> في الاتصال بحسابك على منصة النجاح لتنفيذ الأوامر حسب صلاحياتك.</p>
    ${errorMessage ? `<div class="err">${escapeHtml(errorMessage)}</div>` : ''}
    <form method="POST" action="/api/oauth/authorize">
      <input type="hidden" name="csrf_token" value="${escapeHtml(csrfToken)}" />
      <input type="hidden" name="client_id" value="${escapeHtml(params.client_id)}" />
      <input type="hidden" name="redirect_uri" value="${escapeHtml(params.redirect_uri)}" />
      <input type="hidden" name="state" value="${escapeHtml(params.state)}" />
      <input type="hidden" name="code_challenge" value="${escapeHtml(params.code_challenge)}" />
      <input type="hidden" name="code_challenge_method" value="${escapeHtml(params.code_challenge_method)}" />
      <input type="hidden" name="resource" value="${escapeHtml(params.resource)}" />
      <input type="hidden" name="scope" value="${escapeHtml(params.scope)}" />
      <label for="username">اسم المستخدم</label>
      <input id="username" name="username" type="text" required autocomplete="username" />
      <label for="password">كلمة المرور</label>
      <input id="password" name="password" type="password" required autocomplete="current-password" />
      <button type="submit">تسجيل الدخول والموافقة</button>
    </form>
    <div class="meta">النطاق المطلوب: ${escapeHtml(params.scope || 'alnajaah:read')}</div>
  </div>
</body>
</html>`;
}

async function readFormOrJson(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString('utf8');
  const ct = String(req.headers?.['content-type'] || '').toLowerCase();
  if (ct.includes('application/json')) return raw ? JSON.parse(raw) : {};
  const sp = new URLSearchParams(raw);
  return Object.fromEntries(sp.entries());
}

export async function handleAuthorize(req, res, deps = {}) {
  const secret = deps.oauthSecret ?? getOAuthSecret();
  if (!secret) {
    res.statusCode = 503;
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    return res.end('ALN_MCP_OAUTH_SECRET is not configured.');
  }

  const origin = getRequestOrigin(req);

  if (req.method === 'GET') {
    const url = new URL(req.url || '/', origin);
    const params = {
      response_type: url.searchParams.get('response_type') || '',
      client_id: url.searchParams.get('client_id') || '',
      redirect_uri: url.searchParams.get('redirect_uri') || '',
      state: url.searchParams.get('state') || '',
      code_challenge: url.searchParams.get('code_challenge') || '',
      code_challenge_method: url.searchParams.get('code_challenge_method') || '',
      resource: url.searchParams.get('resource') || `${origin}/mcp`,
      scope: url.searchParams.get('scope') || 'alnajaah:read',
    };

    if (params.response_type !== 'code') {
      res.statusCode = 400;
      return res.end('Unsupported response_type');
    }
    if (!params.code_challenge || params.code_challenge_method !== 'S256') {
      res.statusCode = 400;
      return res.end('PKCE S256 is required');
    }

    const clientCheck = validateClientAndRedirect(params.client_id, params.redirect_uri, secret);
    if (!clientCheck.ok) {
      res.statusCode = 400;
      return res.end(clientCheck.error);
    }

    const csrfToken = signObject({ nonce: randomId(8), exp: Date.now() + 15 * 60_000 }, secret, 'oauth-csrf');
    res.statusCode = 200;
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    return res.end(renderAuthHtml({ params, clientName: clientCheck.clientName, csrfToken }));
  }

  if (req.method === 'POST') {
    const body = await readFormOrJson(req);
    const params = {
      client_id: String(body.client_id || ''),
      redirect_uri: String(body.redirect_uri || ''),
      state: String(body.state || ''),
      code_challenge: String(body.code_challenge || ''),
      code_challenge_method: String(body.code_challenge_method || ''),
      resource: String(body.resource || `${origin}/mcp`),
      scope: String(body.scope || 'alnajaah:read'),
    };

    const clientCheck = validateClientAndRedirect(params.client_id, params.redirect_uri, secret);
    if (!clientCheck.ok) {
      res.statusCode = 400;
      return res.end(clientCheck.error);
    }

    const newCsrf = signObject({ nonce: randomId(8), exp: Date.now() + 15 * 60_000 }, secret, 'oauth-csrf');
    try {
      const csrf = verifySignedObject(body.csrf_token, secret, 'oauth-csrf');
      if (Date.now() > csrf.exp) throw new Error('expired');
    } catch {
      res.statusCode = 400;
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      return res.end(
        renderAuthHtml({
          params,
          clientName: clientCheck.clientName,
          csrfToken: newCsrf,
          errorMessage: 'انتهت صلاحية نموذج تسجيل الدخول. يرجى المحاولة مرة أخرى.',
        })
      );
    }

    const username = String(body.username || '').normalize('NFKC').trim().toLowerCase();
    const password = String(body.password || '');
    if (!username || !password) {
      res.statusCode = 400;
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      return res.end(
        renderAuthHtml({
          params,
          clientName: clientCheck.clientName,
          csrfToken: newCsrf,
          errorMessage: 'يرجى إدخال اسم المستخدم وكلمة المرور.',
        })
      );
    }

    const anon = deps.anonClient ?? createAnonClient();
    const email = usernameToInternalEmail(username);
    const { data: signed, error: signErr } = await anon.auth.signInWithPassword({ email, password });
    if (signErr || !signed?.session) {
      res.statusCode = 401;
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      return res.end(
        renderAuthHtml({
          params,
          clientName: clientCheck.clientName,
          csrfToken: newCsrf,
          errorMessage: 'اسم المستخدم أو كلمة المرور غير صحيحة.',
        })
      );
    }

    const service = deps.serviceClient !== undefined ? deps.serviceClient : createServiceClient();
    const reader = service || anon;
    const { data: profile } = await reader
      .from('profiles')
      .select('id, role, is_active')
      .eq('id', signed.user.id)
      .maybeSingle();

    if (!profile || !profile.is_active) {
      res.statusCode = 403;
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      return res.end(
        renderAuthHtml({
          params,
          clientName: clientCheck.clientName,
          csrfToken: newCsrf,
          errorMessage: 'هذا الحساب معطّل أو غير مفعل في منصة النجاح.',
        })
      );
    }

    const code = sealPayload(
      {
        typ: 'auth_code',
        jti: randomId(12),
        user_id: signed.user.id,
        client_id: params.client_id,
        redirect_uri: params.redirect_uri,
        code_challenge: params.code_challenge,
        resource: params.resource,
        scope: params.scope,
        sb_access_token: signed.session.access_token,
        sb_refresh_token: signed.session.refresh_token,
        exp: Date.now() + 5 * 60_000,
      },
      secret,
      'oauth-code'
    );

    const target = new URL(params.redirect_uri);
    target.searchParams.set('code', code);
    if (params.state) target.searchParams.set('state', params.state);
    res.statusCode = 302;
    res.setHeader('Location', target.toString());
    res.setHeader('Cache-Control', 'no-store');
    return res.end();
  }

  res.statusCode = 405;
  return res.end('Method not allowed');
}

export default async function handler(req, res) {
  return handleAuthorize(req, res);
}
