import { getOAuthSecret, isAllowedRedirectUri } from '../_mcp/config.js';
import { randomId, signObject } from '../_mcp/crypto.js';

function sendJson(res, status, data) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'no-store');
  return res.end(JSON.stringify(data));
}

async function readJson(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  return raw ? JSON.parse(raw) : {};
}

export async function handleRegister(req, res, deps = {}) {
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    return res.end();
  }
  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: 'invalid_request', error_description: 'Method not allowed' });
  }

  const secret = deps.oauthSecret ?? getOAuthSecret();
  if (!secret) {
    return sendJson(res, 503, {
      error: 'server_error',
      error_description: 'ALN_MCP_OAUTH_SECRET is not configured on the server.',
    });
  }

  let body;
  try {
    body = await readJson(req);
  } catch {
    return sendJson(res, 400, { error: 'invalid_client_metadata', error_description: 'Invalid JSON body' });
  }

  const redirectUris = Array.isArray(body.redirect_uris) ? body.redirect_uris.map(String) : [];
  if (!redirectUris.length || !redirectUris.every(isAllowedRedirectUri)) {
    return sendJson(res, 400, {
      error: 'invalid_redirect_uri',
      error_description: 'All redirect_uris must be valid ChatGPT/OpenAI HTTPS or localhost callback URLs.',
    });
  }

  const clientName = String(body.client_name || 'ChatGPT Alnajaah Client').slice(0, 120);
  const iat = Math.floor(Date.now() / 1000);
  const clientId =
    'aln_dcr_' +
    signObject(
      {
        cid: randomId(8),
        client_name: clientName,
        redirect_uris: redirectUris,
        iat,
      },
      secret,
      'dcr-client'
    );

  return sendJson(res, 201, {
    client_id: clientId,
    client_name: clientName,
    redirect_uris: redirectUris,
    token_endpoint_auth_method: 'none',
    grant_types: ['authorization_code', 'refresh_token'],
    response_types: ['code'],
    client_id_issued_at: iat,
  });
}

export default async function handler(req, res) {
  return handleRegister(req, res);
}
