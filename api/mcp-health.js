import { getOAuthSecret, getRequestOrigin, getServiceRoleKey } from './_mcp/config.js';
import { listToolDefinitions } from './_mcp/registry.js';

export default async function handler(req, res) {
  const origin = getRequestOrigin(req);
  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  return res.end(
    JSON.stringify({
      ok: true,
      service: 'النجاح | Alnajaah MCP Server',
      version: '1.0.0',
      mcp_endpoint: `${origin}/mcp`,
      oauth_protected_resource: `${origin}/.well-known/oauth-protected-resource`,
      oauth_authorization_server: `${origin}/.well-known/oauth-authorization-server`,
      tools_count: listToolDefinitions().length,
      oauth_secret_configured: Boolean(getOAuthSecret()),
      service_role_configured: Boolean(getServiceRoleKey()),
      timestamp: new Date().toISOString(),
    })
  );
}
