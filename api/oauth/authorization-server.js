import { getRequestOrigin } from '../_mcp/config.js';

export default async function handler(req, res) {
  const origin = getRequestOrigin(req);
  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'public, max-age=300');
  return res.end(
    JSON.stringify({
      issuer: origin,
      authorization_endpoint: `${origin}/api/oauth/authorize`,
      token_endpoint: `${origin}/api/oauth/token`,
      registration_endpoint: `${origin}/api/oauth/register`,
      response_types_supported: ['code'],
      grant_types_supported: ['authorization_code', 'refresh_token'],
      code_challenge_methods_supported: ['S256'],
      token_endpoint_auth_methods_supported: ['none', 'client_secret_post'],
      client_id_metadata_document_supported: true,
      scopes_supported: ['alnajaah:read', 'alnajaah:write', 'alnajaah:admin', 'offline_access'],
      service_documentation: `${origin}/`,
    })
  );
}
