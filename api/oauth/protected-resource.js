import { getRequestOrigin } from '../_mcp/config.js';

export default async function handler(req, res) {
  const origin = getRequestOrigin(req);
  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'public, max-age=300');
  return res.end(
    JSON.stringify({
      resource: `${origin}/mcp`,
      authorization_servers: [origin],
      scopes_supported: ['alnajaah:read', 'alnajaah:write', 'alnajaah:admin', 'offline_access'],
      bearer_methods_supported: ['header'],
      resource_name: 'النجاح | Alnajaah',
    })
  );
}
