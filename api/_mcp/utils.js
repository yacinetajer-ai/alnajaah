import { AuthError, getCachedIdempotencyResult, setCachedIdempotencyResult } from './auth.js';

export function clampLimit(limit, defaultLimit = 25, maxLimit = 100) {
  const n = Number(limit);
  if (!Number.isFinite(n) || n < 1) return defaultLimit;
  return Math.min(Math.floor(n), maxLimit);
}

export function clampOffset(offset) {
  const n = Number(offset);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.floor(n);
}

export function isUuid(value) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(value || ''));
}

export function sanitizeSearch(query) {
  return String(query || '')
    .trim()
    .slice(0, 120)
    .replace(/[%_(),]/g, ' ');
}

export function toolSuccess(data, summaryText = null) {
  const text = summaryText
    ? `${summaryText}\n\n${JSON.stringify(data, null, 2)}`
    : JSON.stringify(data, null, 2);
  return {
    content: [{ type: 'text', text }],
    structuredContent: data,
  };
}

export function toolError(message, code = 'tool_error', details = null) {
  const payload = { ok: false, error: message, code, ...(details ? { details } : {}) };
  return {
    isError: true,
    content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }],
    structuredContent: payload,
  };
}

export async function withIdempotency(ctx, toolName, args, fn) {
  const key = args?.idempotency_key ? String(args.idempotency_key).trim() : '';
  if (key) {
    const cached = getCachedIdempotencyResult(ctx.profile.id, toolName, key);
    if (cached) return cached;
  }
  const result = await fn();
  if (key && result && !result.isError) {
    setCachedIdempotencyResult(ctx.profile.id, toolName, key, result);
  }
  return result;
}

export function requireConfirmation(args, actionDescription, expectedPhrase) {
  if (args?.confirm === true && String(args?.confirmation_phrase || '').trim() === expectedPhrase) {
    return null;
  }
  return toolSuccess(
    {
      confirmation_required: true,
      action: actionDescription,
      expected_confirmation_phrase: expectedPhrase,
      instructions_ar: `هذه عملية حساسة (${actionDescription}). للتأكيد، أعد استدعاء الأداة مع confirm=true و confirmation_phrase="${expectedPhrase}".`,
    },
    `مطلوب تأكيد صريح قبل تنفيذ: ${actionDescription}`
  );
}

export function mapError(err) {
  if (err instanceof AuthError) {
    return toolError(err.message, err.code);
  }
  return toolError(err?.message || 'حدث خطأ غير متوقع أثناء تنفيذ الأداة.', 'internal_error');
}
