import {
  createAnonClient,
  createServiceClient,
  createUserClient,
  getOAuthSecret,
} from './config.js';
import { unsealPayload } from './crypto.js';

const rateBuckets = new Map();
const idempotencyCache = new Map();

export function checkRateLimit(key, maxRequests = 60, windowMs = 60_000) {
  const now = Date.now();
  const bucket = rateBuckets.get(key) || { count: 0, resetAt: now + windowMs };
  if (now > bucket.resetAt) {
    bucket.count = 0;
    bucket.resetAt = now + windowMs;
  }
  bucket.count += 1;
  rateBuckets.set(key, bucket);
  if (rateBuckets.size > 5000) {
    for (const [k, v] of rateBuckets.entries()) {
      if (now > v.resetAt) rateBuckets.delete(k);
    }
  }
  return {
    allowed: bucket.count <= maxRequests,
    remaining: Math.max(0, maxRequests - bucket.count),
    resetAt: bucket.resetAt,
  };
}

export function getCachedIdempotencyResult(actorId, toolName, key) {
  if (!key) return null;
  const cacheKey = `${actorId}:${toolName}:${key}`;
  const entry = idempotencyCache.get(cacheKey);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    idempotencyCache.delete(cacheKey);
    return null;
  }
  return entry.result;
}

export function setCachedIdempotencyResult(actorId, toolName, key, result, ttlMs = 10 * 60_000) {
  if (!key) return;
  const cacheKey = `${actorId}:${toolName}:${key}`;
  idempotencyCache.set(cacheKey, { result, expiresAt: Date.now() + ttlMs });
  if (idempotencyCache.size > 1000) {
    const now = Date.now();
    for (const [k, v] of idempotencyCache.entries()) {
      if (now > v.expiresAt) idempotencyCache.delete(k);
    }
  }
}

export class AuthError extends Error {
  constructor(message, status = 401, code = 'unauthorized') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function authenticateMcpRequest(req, expectedResource, deps = {}) {
  const authHeader = String(req.headers?.authorization || '');
  if (!authHeader.toLowerCase().startsWith('bearer ')) {
    throw new AuthError('يلزم تسجيل الدخول عبر OAuth للوصول إلى خادم النجاح.', 401, 'missing_token');
  }
  const token = authHeader.slice(7).trim();
  if (!token) {
    throw new AuthError('رمز الوصول فارغ.', 401, 'empty_token');
  }

  const secret = deps.oauthSecret ?? getOAuthSecret();
  if (!secret) {
    throw new AuthError('إعدادات المصادقة الخادمية (ALN_MCP_OAUTH_SECRET) غير مكتملة.', 503, 'oauth_not_configured');
  }

  let claims;
  try {
    claims = unsealPayload(token, secret, 'mcp-access-token');
  } catch {
    throw new AuthError('رمز الوصول غير صالح أو تالف.', 401, 'invalid_token');
  }

  if (!claims || claims.typ !== 'access' || !claims.exp || Date.now() > claims.exp) {
    throw new AuthError('انتهت صلاحية الجلسة. يرجى إعادة تسجيل الدخول.', 401, 'token_expired');
  }

  if (expectedResource && claims.resource && claims.resource !== expectedResource) {
    throw new AuthError('الرمز غير مخصص لهذا المورد.', 401, 'invalid_resource');
  }

  const sbAccessToken = claims.sb_access_token;
  if (!sbAccessToken) {
    throw new AuthError('جلسة Supabase غير موجودة داخل الرمز.', 401, 'missing_sb_session');
  }

  const userClient = deps.userClient ?? createUserClient(sbAccessToken);
  const { data: userData, error: userErr } = await userClient.auth.getUser(sbAccessToken);
  if (userErr || !userData?.user) {
    throw new AuthError('انتهت صلاحية جلسة Supabase أو أصبحت غير صالحة.', 401, 'sb_session_invalid');
  }

  const serviceClient = deps.serviceClient !== undefined ? deps.serviceClient : createServiceClient();
  const profileReader = serviceClient || userClient;
  const { data: profile, error: profileErr } = await profileReader
    .from('profiles')
    .select('id, username, full_name, role, institution_id, is_active, can_use_personal_ai_key')
    .eq('id', userData.user.id)
    .maybeSingle();

  if (profileErr || !profile) {
    throw new AuthError('تعذر التحقق من ملف المستخدم في منصة النجاح.', 403, 'profile_not_found');
  }
  if (!profile.is_active) {
    throw new AuthError('هذا الحساب معطّل حالياً ولا يملك صلاحية الوصول.', 403, 'account_disabled');
  }

  const rl = checkRateLimit(`mcp:${profile.id}`, 120, 60_000);
  if (!rl.allowed) {
    throw new AuthError('تم تجاوز حد الطلبات المسموح به. يرجى الانتظار قليلاً.', 429, 'rate_limited');
  }

  return {
    user: userData.user,
    profile,
    userClient,
    serviceClient,
    scopes: String(claims.scope || 'alnajaah:read').split(/\s+/).filter(Boolean),
    /**
     * Re-verifies super_admin status directly against the database before privileged operations.
     * Uses serviceClient when configured, otherwise falls back to the authenticated userClient (enforcing RLS).
     */
    async assertSuperAdmin({ requireServiceRole = false } = {}) {
      const reader = serviceClient || userClient;
      const { data: fresh, error } = await reader
        .from('profiles')
        .select('id, role, is_active')
        .eq('id', profile.id)
        .maybeSingle();
      if (error || !fresh || fresh.role !== 'super_admin' || !fresh.is_active) {
        throw new AuthError('هذه العملية محصورة بالمسؤول الأعلى (super_admin) النشط فقط.', 403, 'forbidden_super_admin');
      }
      if (requireServiceRole && !serviceClient) {
        throw new AuthError(
          'هذه العملية الإدارية تتطلب صلاحية خادمية (SUPABASE_SERVICE_ROLE_KEY) غير مضبوطة في بيئة الخادم.',
          503,
          'service_role_not_configured'
        );
      }
      return serviceClient || userClient;
    },
    assertRoles(allowedRoles) {
      if (!allowedRoles.includes(profile.role)) {
        throw new AuthError(
          `صلاحيتك الحالية (${profile.role}) لا تسمح بتنفيذ هذه العملية.`,
          403,
          'forbidden_role'
        );
      }
    },
    getScopedClient() {
      return profile.role === 'super_admin' && serviceClient ? serviceClient : userClient;
    },
    createAnonClient,
  };
}
