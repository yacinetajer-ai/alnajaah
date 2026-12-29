import { AuthError, authenticateMcpRequest } from './_mcp/auth.js';
import { getRequestOrigin } from './_mcp/config.js';
import { callTool, listToolDefinitions } from './_mcp/registry.js';

const SERVER_INFO = {
  name: 'النجاح | Alnajaah',
  version: '1.0.0',
};

const SERVER_INSTRUCTIONS = `أنت المساعد الرسمي لمنصة النجاح التعليمية (Alnajaah) الخاصة بالسنة الرابعة متوسط وشهادة التعليم المتوسط (BEM / البيام) في الجزائر.
استخدم الأدوات المتاحة لتنفيذ الطلبات فعلياً على قاعدة بيانات المنصة (دروس، امتحانات BEM، أقسام، تلاميذ، أساتذة، مخزون الأسئلة، إعلانات، وتقارير).
قواعد مهمة:
1. لا تدّعِ إنشاء أو تعديل أو حذف أي عنصر إلا بعد نجاح استدعاء الأداة وتأكيد النتيجة.
2. للعمليات الحساسة (حذف درس، حذف امتحان، تغيير دور مستخدم، تعطيل حساب، تعديل جماعي)، اعرض للمستخدم رسالة التأكيد المطلوبة ولا تنفذ قبل موافقته الصريحة.
3. افهم المصطلحات التعليمية الجزائرية (البيام، الفرض، الاختبار، الفصل الأول/الثاني/الثالث، الرابعة متوسط).`;

function setCorsHeaders(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, Accept, Mcp-Session-Id, MCP-Protocol-Version');
  res.setHeader('Cache-Control', 'no-store');
}

function sendJson(res, statusCode, payload) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  return res.end(JSON.stringify(payload));
}

async function readJsonBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > 2 * 1024 * 1024) {
      throw new Error('Request payload too large');
    }
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return null;
  return JSON.parse(raw);
}

export async function handleMcpRequest(req, res, deps = {}) {
  setCorsHeaders(res);
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    return res.end();
  }

  const origin = getRequestOrigin(req);
  const resourceUrl = `${origin}/mcp`;

  if (req.method === 'GET') {
    return sendJson(res, 200, {
      ok: true,
      server: SERVER_INFO,
      transport: 'streamable-http',
      endpoint: resourceUrl,
      oauth_protected_resource: `${origin}/.well-known/oauth-protected-resource`,
    });
  }

  if (req.method === 'DELETE') {
    res.statusCode = 204;
    return res.end();
  }

  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: 'Method not allowed' });
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    return sendJson(res, 400, {
      jsonrpc: '2.0',
      id: null,
      error: { code: -32700, message: err?.message || 'Parse error' },
    });
  }

  if (!body || typeof body !== 'object') {
    return sendJson(res, 400, {
      jsonrpc: '2.0',
      id: null,
      error: { code: -32600, message: 'Invalid Request' },
    });
  }

  const { id = null, method, params = {} } = body;

  // Allow unauthenticated initialize / ping / notifications for protocol handshake,
  // while tools/list and tools/call require valid OAuth 2.1 Bearer authentication.
  if (method === 'initialize') {
    return sendJson(res, 200, {
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: params?.protocolVersion || '2025-03-26',
        capabilities: {
          tools: { listChanged: false },
        },
        serverInfo: SERVER_INFO,
        instructions: SERVER_INSTRUCTIONS,
      },
    });
  }

  if (method === 'notifications/initialized') {
    res.statusCode = 202;
    return res.end();
  }

  if (method === 'ping') {
    return sendJson(res, 200, { jsonrpc: '2.0', id, result: {} });
  }

  let ctx;
  try {
    ctx = await authenticateMcpRequest(req, resourceUrl, deps);
  } catch (err) {
    const status = err instanceof AuthError ? err.status : 401;
    if (status === 401) {
      res.setHeader(
        'WWW-Authenticate',
        `Bearer realm="Alnajaah MCP", resource_metadata="${origin}/.well-known/oauth-protected-resource"`
      );
    }
    return sendJson(res, status, {
      jsonrpc: '2.0',
      id,
      error: {
        code: status === 401 ? -32001 : -32003,
        message: err?.message || 'Unauthorized',
        data: { code: err?.code || 'unauthorized' },
      },
    });
  }

  if (method === 'tools/list') {
    return sendJson(res, 200, {
      jsonrpc: '2.0',
      id,
      result: {
        tools: listToolDefinitions(),
      },
    });
  }

  if (method === 'tools/call') {
    const toolName = params?.name;
    if (typeof toolName !== 'string' || !toolName.trim()) {
      return sendJson(res, 200, {
        jsonrpc: '2.0',
        id,
        error: { code: -32602, message: 'Invalid params: tool name is required' },
      });
    }
    const rawArgs = params?.arguments;
    const toolArgs = rawArgs && typeof rawArgs === 'object' && !Array.isArray(rawArgs) ? rawArgs : {};
    const result = await callTool(ctx, toolName.trim(), toolArgs);
    return sendJson(res, 200, {
      jsonrpc: '2.0',
      id,
      result,
    });
  }

  return sendJson(res, 200, {
    jsonrpc: '2.0',
    id,
    error: { code: -32601, message: `Method not found: ${method}` },
  });
}

export default async function handler(req, res) {
  return handleMcpRequest(req, res);
}
