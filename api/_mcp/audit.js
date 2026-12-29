import { isSensitiveColumnName } from './config.js';

export function sanitizeAuditDetails(details) {
  if (!details || typeof details !== 'object') {
    return {};
  }
  if (Array.isArray(details)) {
    return { items: details.slice(0, 20).map((item) => sanitizeAuditDetails(item)) };
  }
  const clean = {};
  for (const [key, value] of Object.entries(details)) {
    if (isSensitiveColumnName(key)) {
      clean[key] = '[REDACTED]';
    } else if (typeof value === 'string') {
      clean[key] = value.length > 300 ? `${value.slice(0, 300)}...` : value;
    } else if (value && typeof value === 'object') {
      clean[key] = sanitizeAuditDetails(value);
    } else {
      clean[key] = value;
    }
  }
  return clean;
}

export async function recordAuditLog(dbClient, { actorId, action, entityType, entityId = null, details = {} }) {
  if (!dbClient || !actorId || !action || !entityType) {
    return { ok: false, error: 'missing_audit_params' };
  }
  try {
    const { error } = await dbClient.from('audit_logs').insert({
      actor_id: actorId,
      action: String(action),
      entity_type: String(entityType),
      entity_id: entityId ? String(entityId) : null,
      details: sanitizeAuditDetails({ ...details, source: 'chatgpt_mcp' }),
    });
    if (error) {
      return { ok: false, error: error.code || error.message || 'audit_insert_failed' };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err?.message || 'audit_exception' };
  }
}
