import { recordAuditLog } from '../audit.js';
import { getOAuthSecret, getServiceRoleKey, redactRow } from '../config.js';
import { signObject, verifySignedObject } from '../crypto.js';
import { clampLimit, requireConfirmation, toolError, toolSuccess } from '../utils.js';

const ALLOWED_BULK_TABLES = new Set(['lessons', 'exam_papers', 'announcements', 'practice_questions']);

export const adminTools = [
  {
    name: 'get_system_health',
    description: 'فحص صحة خدمة MCP والاتصال بقاعدة بيانات Supabase (للمسؤول الأعلى).',
    inputSchema: { type: 'object', properties: {} },
    async handler(ctx) {
      const db = await ctx.assertSuperAdmin();
      const started = Date.now();
      const { error } = await db.from('platform_settings').select('id').limit(1);
      const latencyMs = Date.now() - started;

      return toolSuccess({
        ok: !error,
        database_reachable: !error,
        database_latency_ms: latencyMs,
        oauth_configured: Boolean(getOAuthSecret()),
        service_role_configured: Boolean(getServiceRoleKey()),
        timestamp: new Date().toISOString(),
      });
    },
  },
  {
    name: 'get_database_statistics',
    description: 'إحصاءات تفصيلية عن جداول قاعدة البيانات الرئيسية في منصة النجاح (للمسؤول الأعلى).',
    inputSchema: { type: 'object', properties: {} },
    async handler(ctx) {
      const db = await ctx.assertSuperAdmin();
      const tables = [
        'subjects',
        'lessons',
        'exam_papers',
        'profiles',
        'institutions',
        'class_groups',
        'practice_questions',
        'practice_sessions',
        'announcements',
        'audit_logs',
      ];
      const counts = await Promise.all(
        tables.map(async (t) => {
          const { count, error } = await db.from(t).select('*', { count: 'exact', head: true });
          return { table: `public.${t}`, rows: error ? null : count ?? 0 };
        })
      );
      return toolSuccess({ tables: counts, collected_at: new Date().toISOString() });
    },
  },
  {
    name: 'get_recent_errors',
    description: 'عرض آخر الأخطاء المسجلة في العمال أو سجل المهام الميتة (Dead Letters) وسجلات التدقيق.',
    inputSchema: {
      type: 'object',
      properties: { limit: { type: 'integer', default: 20, maximum: 50 } },
    },
    async handler(ctx, args) {
      const db = await ctx.assertSuperAdmin({ requireServiceRole: true });
      const limit = clampLimit(args?.limit, 20, 50);

      const [deadLettersRes, workerRunsRes] = await Promise.all([
        db.from('practice_inventory_dead_letters').select('*').order('created_at', { ascending: false }).limit(limit),
        db
          .from('practice_inventory_worker_runs')
          .select('*')
          .neq('status', 'completed')
          .order('started_at', { ascending: false })
          .limit(limit),
      ]);

      return toolSuccess({
        dead_letters: (deadLettersRes.data || []).map(redactRow),
        incomplete_worker_runs: (workerRunsRes.data || []).map(redactRow),
      });
    },
  },
  {
    name: 'get_usage_analytics',
    description: 'استخراج تقارير الاستخدام وأحداث المنصة الأخيرة (للمسؤول الأعلى).',
    inputSchema: {
      type: 'object',
      properties: { limit: { type: 'integer', default: 50, maximum: 100 } },
    },
    async handler(ctx, args) {
      const db = await ctx.assertSuperAdmin();
      const limit = clampLimit(args?.limit, 50, 100);
      const { data, error } = await db
        .from('platform_usage_events')
        .select('id, user_id, event_type, lesson_id, metadata, created_at')
        .order('created_at', { ascending: false })
        .limit(limit);
      if (error) return toolError(`تعذر جلب تحليلات الاستخدام: ${error.message}`, 'usage_analytics_failed');

      const byType = {};
      for (const ev of data || []) {
        byType[ev.event_type] = (byType[ev.event_type] || 0) + 1;
      }
      return toolSuccess({ summary_by_event: byType, recent_events: data || [] });
    },
  },
  {
    name: 'preview_bulk_operation',
    description: 'معاينة عملية تعديل جماعي آمنة قبل التنفيذ وإصدار رمز معاينة (preview_token) صالح لمدة 10 دقائق.',
    inputSchema: {
      type: 'object',
      properties: {
        table_name: { type: 'string', enum: ['lessons', 'exam_papers', 'announcements', 'practice_questions'] },
        ids: { type: 'array', items: { type: 'string' }, maxItems: 50 },
        updates: { type: 'object' },
      },
      required: ['table_name', 'ids', 'updates'],
    },
    async handler(ctx, args) {
      const db = await ctx.assertSuperAdmin();
      const table = String(args?.table_name || '');
      if (!ALLOWED_BULK_TABLES.has(table)) {
        return toolError('الجدول غير مسموح به للعمليات الجماعية.', 'forbidden_bulk_table');
      }
      const ids = Array.isArray(args?.ids) ? args.ids.slice(0, 50) : [];
      if (!ids.length) return toolError('قائمة المعرفات فارغة.', 'empty_ids');
      if (!args?.updates || typeof args.updates !== 'object' || Array.isArray(args.updates)) {
        return toolError('بيانات التحديث غير صالحة.', 'invalid_updates');
      }

      const { data: affected, error } = await db.from(table).select('id').in('id', ids);
      if (error) return toolError(`فشلت معاينة العملية: ${error.message}`, 'bulk_preview_failed');

      const secret = getOAuthSecret() || 'preview-fallback-only-for-test';
      const previewToken = signObject(
        {
          actor_id: ctx.profile.id,
          table,
          ids: (affected || []).map((r) => r.id),
          updates: args.updates,
          exp: Date.now() + 10 * 60_000,
        },
        secret,
        'bulk-preview'
      );

      return toolSuccess({
        preview: true,
        table,
        matched_count: affected?.length || 0,
        matched_ids: (affected || []).map((r) => r.id),
        updates: args.updates,
        preview_token: previewToken,
      });
    },
  },
  {
    name: 'execute_bulk_operation',
    description: 'تنفيذ عملية تعديل جماعي بعد المعاينة والتأكيد الصريح (للمسؤول الأعلى فقط).',
    inputSchema: {
      type: 'object',
      properties: {
        preview_token: { type: 'string' },
        confirm: { type: 'boolean' },
        confirmation_phrase: { type: 'string' },
      },
      required: ['preview_token'],
    },
    async handler(ctx, args) {
      const db = await ctx.assertSuperAdmin();
      const secret = getOAuthSecret();
      if (!secret) return toolError('ALN_MCP_OAUTH_SECRET غير مضبوط.', 'oauth_not_configured');

      let plan;
      try {
        plan = verifySignedObject(args?.preview_token, secret, 'bulk-preview');
      } catch {
        return toolError('رمز المعاينة غير صالح.', 'invalid_preview_token');
      }
      if (plan.actor_id !== ctx.profile.id || Date.now() > plan.exp) {
        return toolError('رمز المعاينة منتهي الصلاحية أو يخص مستخدماً آخر.', 'expired_preview_token');
      }

      const gate = requireConfirmation(
        args,
        `تعديل جماعي على ${plan.ids.length} سجل في ${plan.table}`,
        `BULK ${plan.table} ${plan.ids.length}`
      );
      if (gate) return gate;

      const { data, error } = await db.from(plan.table).update(plan.updates).in('id', plan.ids).select('id');
      if (error) return toolError(`فشل التنفيذ الجماعي: ${error.message}`, 'bulk_execute_failed');

      await recordAuditLog(db, {
        actorId: ctx.profile.id,
        action: 'mcp_execute_bulk_operation',
        entityType: plan.table,
        details: { updated_count: data?.length || 0, updated_fields: Object.keys(plan.updates) },
      });
      return toolSuccess({ executed: true, table: plan.table, updated_count: data?.length || 0 });
    },
  },
];
