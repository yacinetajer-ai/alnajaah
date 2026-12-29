import { createClient } from '@supabase/supabase-js';

export const SUPABASE_URL =
  process.env.SUPABASE_URL ||
  process.env.VITE_SUPABASE_URL ||
  'https://znmlvcgtjnafnzditbhn.supabase.co';

export const SUPABASE_ANON_KEY =
  process.env.SUPABASE_ANON_KEY ||
  process.env.VITE_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InpubWx2Y2d0am5hZm56ZGl0YmhuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY1NjE5OTgsImV4cCI6MjExMjEzNzk5OH0.ksyknwscgJVL9YaRXMCNmNIS3tFISPC6av8ZJUku6aI';

export function getServiceRoleKey() {
  return process.env.SUPABASE_SERVICE_ROLE_KEY || '';
}

export function getOAuthSecret() {
  return process.env.ALN_MCP_OAUTH_SECRET || process.env.MCP_OAUTH_SECRET || '';
}

export function createAnonClient() {
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function createUserClient(accessToken) {
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  });
}

export function createServiceClient() {
  const serviceKey = getServiceRoleKey();
  if (!serviceKey) {
    return null;
  }
  return createClient(SUPABASE_URL, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export const BLOCKED_TABLES = new Set([
  'private.platform_admin_allowlist',
  'private.superadmin_bootstrap_codes',
  'private.username_auth_rate_limits',
  'public.ai_user_provider_keys',
]);

export const REDACTED_COLUMN_PATTERNS = [
  /password/i,
  /secret/i,
  /token/i,
  /api_key/i,
  /private_key/i,
  /signing_key/i,
  /hash$/i,
  /vault/i,
  /credential/i,
  /bootstrap_code/i,
];

export function isSensitiveColumnName(columnName) {
  const name = String(columnName || '');
  return REDACTED_COLUMN_PATTERNS.some((pattern) => pattern.test(name));
}

export function redactRow(row) {
  if (!row || typeof row !== 'object' || Array.isArray(row)) return row;
  const out = {};
  for (const [key, value] of Object.entries(row)) {
    if (isSensitiveColumnName(key)) {
      out[key] = '[REDACTED]';
    } else {
      out[key] = value;
    }
  }
  return out;
}

export const KNOWN_BUSINESS_TABLES = [
  'public.subjects',
  'public.lessons',
  'public.exam_papers',
  'public.announcements',
  'public.institutions',
  'public.profiles',
  'public.role_permissions',
  'public.enrollments',
  'public.lesson_progress',
  'public.favorites',
  'public.class_groups',
  'public.class_group_members',
  'public.class_messages',
  'public.class_group_invites',
  'public.class_group_join_requests',
  'public.class_group_reports',
  'public.class_group_activity_logs',
  'public.user_notifications',
  'public.platform_settings',
  'public.platform_usage_events',
  'public.contact_channels',
  'public.audit_logs',
  'public.ai_conversations',
  'public.ai_conversation_messages',
  'public.ai_provider_configs',
  'public.practice_questions',
  'public.practice_answer_keys',
  'public.practice_question_families',
  'public.practice_lesson_inventory',
  'public.practice_inventory_jobs',
  'public.practice_inventory_job_questions',
  'public.practice_inventory_worker_runs',
  'public.practice_inventory_dead_letters',
  'public.practice_question_generation_runs',
  'public.practice_sessions',
  'public.practice_session_questions',
  'public.practice_session_answers',
  'public.practice_attempts',
  'public.practice_attempt_answers',
  'public.student_question_exposures',
  'public.student_skill_mastery',
  'public.student_study_plan_items',
  'public.review_cards',
  'public.student_review_schedule',
  'public.bem_exam_sessions',
  'public.bem_exam_session_answers',
];

export const ALLOWED_REDIRECT_HOST_PATTERNS = [
  /^https:\/\/chatgpt\.com$/i,
  /^https:\/\/chat\.openai\.com$/i,
  /^https:\/\/platform\.openai\.com$/i,
  /^https:\/\/[a-z0-9-]+\.openai\.com$/i,
  /^http:\/\/localhost(:\d+)?$/i,
  /^http:\/\/127\.0\.0\.1(:\d+)?$/i,
];

export function isAllowedRedirectUri(rawUri) {
  try {
    const parsed = new URL(String(rawUri || ''));
    const origin = parsed.origin;
    return ALLOWED_REDIRECT_HOST_PATTERNS.some((re) => re.test(origin));
  } catch {
    return false;
  }
}

export function getRequestOrigin(req) {
  const proto = String(req.headers?.['x-forwarded-proto'] || 'https').split(',')[0].trim();
  const host = String(req.headers?.['x-forwarded-host'] || req.headers?.host || 'alnajaah-git.vercel.app')
    .split(',')[0]
    .trim();
  return `${proto}://${host}`;
}
