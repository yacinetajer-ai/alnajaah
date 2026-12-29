import { createAnonClient, getOAuthSecret } from '../_mcp/config.js';
import { randomId, sealPayload, unsealPayload, verifyPkceS256 } from '../_mcp/crypto.js';

const usedAuthCodes = new Map();

function markAuthCodeUsed(jti, exp) {
  if (!jti) return true;
  const now = Date.now();
  if (usedAuthCodes.has(jti)) return false;
  usedAuthCodes.set(jti, exp || now + 5 * 60_000);
  if (usedAuthCodes.size > 2000) {
    for (const [k, v] of usedAuthCodes.entries()) {
      if (now > v) usedAuthCodes.delete(k);
    }
  }
  return true;
}

function sendJson(res, status, data) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Pragma', 'no-cache');
  return res.end(JSON.stringify(data));
}

async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString('utf8');
  const ct = String(req.headers?.['content-type'] || '').toLowerCase();
  if (ct.includes('application/json')) return raw ? JSON.parse(raw) : {};
  return Object.fromEntries(new URLSearchParams(raw).entries());
}

export async function handleToken(req, res, deps = {}) {
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    return res.end();
  }
  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: 'invalid_request', error_description: 'Method not allowed' });
  }

  const secret = deps.oauthSecret ?? getOAuthSecret();
  if (!secret) {
    return sendJson(res, 503, { error: 'server_error', error_description: 'OAuth secret not configured' });
  }

  let body;
  try {
    body = await readBody(req);
  } catch {
    return sendJson(res, 400, { error: 'invalid_request', error_description: 'Malformed request body' });
  }

  const grantType = String(body.grant_type || '');

  if (grantType === 'authorization_code') {
    let payload;
    try {
      payload = unsealPayload(body.code, secret, 'oauth-code');
    } catch {
      return sendJson(res, 400, { error: 'invalid_grant', error_description: 'Invalid authorization code' });
    }

    if (!payload || payload.typ !== 'auth_code' || Date.now() > payload.exp) {
      return sendJson(res, 400, { error: 'invalid_grant', error_description: 'Authorization code expired' });
    }
    if (String(body.redirect_uri || '') !== payload.redirect_uri) {
      return sendJson(res, 400, { error: 'invalid_grant', error_description: 'redirect_uri mismatch' });
    }
    if (body.client_id && String(body.client_id) !== payload.client_id) {
      return sendJson(res, 400, { error: 'invalid_client', error_description: 'client_id mismatch' });
    }
    if (!verifyPkceS256(body.code_verifier, payload.code_challenge)) {
      return sendJson(res, 400, { error: 'invalid_grant', error_description: 'PKCE verification failed' });
    }
    if (body.resource && payload.resource && String(body.resource) !== payload.resource) {
      return sendJson(res, 400, { error: 'invalid_target', error_description: 'Resource mismatch' });
    }
    if (!markAuthCodeUsed(payload.jti, payload.exp)) {
      return sendJson(res, 400, { error: 'invalid_grant', error_description: 'Authorization code already used' });
    }

    const accessToken = sealPayload(
      {
        typ: 'access',
        jti: randomId(10),
        user_id: payload.user_id,
        client_id: payload.client_id,
        resource: payload.resource,
        scope: payload.scope,
        sb_access_token: payload.sb_access_token,
        exp: Date.now() + 3600 * 1000,
      },
      secret,
      'mcp-access-token'
    );

    const refreshToken = sealPayload(
      {
        typ: 'refresh',
        jti: randomId(10),
        user_id: payload.user_id,
        client_id: payload.client_id,
        resource: payload.resource,
        scope: payload.scope,
        sb_refresh_token: payload.sb_refresh_token,
        exp: Date.now() + 30 * 24 * 3600 * 1000,
      },
      secret,
      'mcp-refresh-token'
    );

    return sendJson(res, 200, {
      access_token: accessToken,
      token_type: 'Bearer',
      expires_in: 3600,
      refresh_token: refreshToken,
      scope: payload.scope,
    });
  }

  if (grantType === 'refresh_token') {
    let payload;
    try {
      payload = unsealPayload(body.refresh_token, secret, 'mcp-refresh-token');
    } catch {
      return sendJson(res, 400, { error: 'invalid_grant', error_description: 'Invalid refresh token' });
    }

    if (!payload || payload.typ !== 'refresh' || Date.now() > payload.exp) {
      return sendJson(res, 400, { error: 'invalid_grant', error_description: 'Refresh token expired' });
    }

    const anon = deps.anonClient ?? createAnonClient();
    const { data: refreshed, error } = await anon.auth.refreshSession({
      refresh_token: payload.sb_refresh_token,
    });
    if (error || !refreshed?.session) {
      return sendJson(res, 400, { error: 'invalid_grant', error_description: 'Supabase session refresh failed' });
    }

    const accessToken = sealPayload(
      {
        typ: 'access',
        jti: randomId(10),
        user_id: payload.user_id,
        client_id: payload.client_id,
        resource: payload.resource,
        scope: payload.scope,
        sb_access_token: refreshed.session.access_token,
        exp: Date.now() + 3600 * 1000,
      },
      secret,
      'mcp-access-token'
    );

    const nextRefreshToken = sealPayload(
      {
        typ: 'refresh',
        jti: randomId(10),
        user_id: payload.user_id,
        client_id: payload.client_id,
        resource: payload.resource,
        scope: payload.scope,
        sb_refresh_token: refreshed.session.refresh_token,
        exp: Date.now() + 30 * 24 * 3600 * 1000,
      },
      secret,
      'mcp-refresh-token'
    );

    return sendJson(res, 200, {
      access_token: accessToken,
      token_type: 'Bearer',
      expires_in: 3600,
      refresh_token: nextRefreshToken,
      scope: payload.scope,
    });
  }

  return sendJson(res, 400, { error: 'unsupported_grant_type' });
}

export default async function handler(req, res) {
  return handleToken(req, res);
}
