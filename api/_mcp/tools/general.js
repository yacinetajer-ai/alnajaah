import {
  BLOCKED_TABLES,
  KNOWN_BUSINESS_TABLES,
  SUPABASE_URL,
  isSensitiveColumnName,
  redactRow,
} from '../config.js';
import {
  clampLimit,
  clampOffset,
  sanitizeSearch,
  toolError,
  toolSuccess,
} from '../utils.js';

function normalizeTableName(raw) {
  const clean = String(raw || '').trim().toLowerCase();
  if (!clean) return '';
  if (clean.includes('.')) return clean;
  return `public.${clean}`;
}

export const generalTools = [
  {
    name: 'get_platform_overview',
    description:
      'الحصول على نظرة شاملة حول منصة النجاح التعليمية (المواد، عدد الدروس، امتحانات BEM، المؤسسات، الإعدادات العامة، وهوية المستخدم الحالي ودوره).',
    inputSchema: { type: 'object', properties: {} },
    async handler(ctx) {
      const db = ctx.getScopedClient();
      const [subjectsRes, settingsRes, lessonsRes, examsRes, institutionsRes] = await Promise.all([
        db.from('subjects').select('id, name, code, sort_order, is_active').order('sort_order', { ascending: true }),
        db.from('platform_settings').select('platform_name, maintenance_mode, updated_at').limit(1).maybeSingle(),
        db.from('lessons').select('id', { count: 'exact', head: true }).eq('is_published', true),
        db.from('exam_papers').select('id', { count: 'exact', head: true }).eq('is_published', true),
        db.from('institutions').select('id', { count: 'exact', head: true }).eq('is_active', true),
      ]);

      return toolSuccess({
        platform: settingsRes.data || { platform_name: 'منصة النجاح | Alnajaah', maintenance_mode: false },
        current_user: {
          id: ctx.profile.id,
          username: ctx.profile.username,
          full_name: ctx.profile.full_name,
          role: ctx.profile.role,
          institution_id: ctx.profile.institution_id,
        },
        counts: {
          subjects: subjectsRes.data?.length || 0,
          published_lessons: lessonsRes.count ?? 0,
          published_exam_papers: examsRes.count ?? 0,
          active_institutions: institutionsRes.count ?? 0,
        },
        subjects: subjectsRes.data || [],
      });
    },
  },
  {
    name: 'list_business_tables',
    description:
      'اكتشاف وعرض جداول الأعمال المتاحة في قاعدة بيانات منصة النجاح (بما في ذلك أي جداول أعمال جديدة تُضاف مستقبلاً)، مع استبعاد الجداول الحساسة للأسرار والمصادقة.',
    inputSchema: {
      type: 'object',
      properties: {
        include_row_counts: { type: 'boolean', default: false },
      },
    },
    async handler(ctx, args) {
      ctx.assertRoles(['super_admin', 'institution_admin', 'teacher']);
      const db = ctx.profile.role === 'super_admin' ? await ctx.assertSuperAdmin() : ctx.userClient;

      let discoveredTables = [...KNOWN_BUSINESS_TABLES];
      // Dynamically discover any newly added public tables via PostgREST OpenAPI schema
      try {
        const res = await fetch(`${SUPABASE_URL}/rest/v1/`, {
          headers: {
            apikey: process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || '',
            Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY || ''}`,
          },
        });
        if (res.ok) {
          const openapi = await res.json();
          const paths = Object.keys(openapi?.paths || {});
          const dynamic = paths
            .map((p) => p.replace(/^\//, ''))
            .filter((name) => name && !name.startsWith('rpc/'))
            .map((name) => `public.${name}`)
            .filter((fullName) => !BLOCKED_TABLES.has(fullName));
          discoveredTables = Array.from(new Set([...discoveredTables, ...dynamic])).sort();
        }
      } catch {
        // Fallback to KNOWN_BUSINESS_TABLES if OpenAPI introspection is unavailable
      }

      const filtered = discoveredTables.filter((t) => !BLOCKED_TABLES.has(t));
      if (!args?.include_row_counts || ctx.profile.role !== 'super_admin') {
        return toolSuccess({ tables: filtered, total: filtered.length });
      }

      const counts = await Promise.all(
        filtered.map(async (fullName) => {
          const [, tableName] = fullName.split('.');
          const { count, error } = await db.from(tableName).select('*', { count: 'exact', head: true });
          return { table: fullName, rows: error ? null : count ?? 0 };
        })
      );
      return toolSuccess({ tables: counts, total: counts.length });
    },
  },
  {
    name: 'get_database_schema',
    description:
      'عرض بنية الأعمدة والأنواع لجدول أعمال محدد أو قائمة الجداول، مع إخفاء أي أعمدة حساسة (كلمات المرور، المفاتيح، الرموز).',
    inputSchema: {
      type: 'object',
      properties: {
        table_name: { type: 'string', description: 'اسم الجدول (مثل lessons أو exam_papers أو public.profiles)' },
      },
      required: ['table_name'],
    },
    async handler(ctx, args) {
      ctx.assertRoles(['super_admin', 'institution_admin']);
      const normalized = normalizeTableName(args?.table_name);
      if (!normalized || BLOCKED_TABLES.has(normalized)) {
        return toolError('هذا الجدول غير مسموح باستعراضه أو غير موجود.', 'forbidden_table');
      }
      const [, tableName] = normalized.split('.');
      if (!/^[a-z0-9_]+$/i.test(tableName)) {
        return toolError('اسم الجدول غير صالح.', 'invalid_table_name');
      }

      // Introspect via PostgREST OpenAPI definitions
      try {
        const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || '';
        const res = await fetch(`${SUPABASE_URL}/rest/v1/`, {
          headers: { apikey: key, Authorization: `Bearer ${key}` },
        });
        if (res.ok) {
          const openapi = await res.json();
          const def = openapi?.definitions?.[tableName];
          if (def?.properties) {
            const columns = Object.entries(def.properties).map(([col, info]) => ({
              column: col,
              type: info.format || info.type || 'unknown',
              redacted: isSensitiveColumnName(col),
              description: info.description || null,
            }));
            return toolSuccess({ table: normalized, columns, required: def.required || [] });
          }
        }
      } catch {
        // Fallback below
      }

      const db = ctx.getScopedClient();
      const { data, error } = await db.from(tableName).select('*').limit(1);
      if (error) {
        return toolError(`تعذر قراءة مخطط الجدول: ${error.message}`, 'schema_read_failed');
      }
      const sample = data?.[0] || {};
      const columns = Object.keys(sample).map((col) => ({
        column: col,
        type: typeof sample[col],
        redacted: isSensitiveColumnName(col),
      }));
      return toolSuccess({ table: normalized, columns });
    },
  },
  {
    name: 'query_business_table',
    description:
      'استعلام آمن مع ترقيم صفحات (Pagination) على أي جدول أعمال مسموح به في منصة النجاح (للمسؤول الأعلى فقط)، مع إخفاء الأعمدة الحساسة تلقائياً.',
    inputSchema: {
      type: 'object',
      properties: {
        table_name: { type: 'string', description: 'اسم الجدول في public' },
        filters: { type: 'object', description: 'فلاتر مساواة بسيطة { column: value }' },
        order_by: { type: 'string', default: 'created_at' },
        ascending: { type: 'boolean', default: false },
        limit: { type: 'integer', default: 25, maximum: 100 },
        offset: { type: 'integer', default: 0 },
      },
      required: ['table_name'],
    },
    async handler(ctx, args) {
      const db = await ctx.assertSuperAdmin();
      const normalized = normalizeTableName(args?.table_name);
      if (!normalized || BLOCKED_TABLES.has(normalized) || !normalized.startsWith('public.')) {
        return toolError('الوصول محصور بجداول الأعمال المسموح بها في public فقط.', 'forbidden_table');
      }
      const [, tableName] = normalized.split('.');
      if (!/^[a-z0-9_]+$/i.test(tableName)) {
        return toolError('اسم الجدول غير صالح.', 'invalid_table_name');
      }

      const limit = clampLimit(args?.limit, 25, 100);
      const offset = clampOffset(args?.offset);
      let query = db.from(tableName).select('*', { count: 'exact' });

      if (args?.filters && typeof args.filters === 'object' && !Array.isArray(args.filters)) {
        for (const [col, val] of Object.entries(args.filters)) {
          if (!/^[a-z0-9_]+$/i.test(col) || isSensitiveColumnName(col)) continue;
          if (val === null) query = query.is(col, null);
          else query = query.eq(col, val);
        }
      }

      if (args?.order_by && /^[a-z0-9_]+$/i.test(String(args.order_by))) {
        query = query.order(String(args.order_by), { ascending: Boolean(args?.ascending) });
      }

      const { data, count, error } = await query.range(offset, offset + limit - 1);
      if (error) {
        return toolError(`فشل الاستعلام على ${tableName}: ${error.message}`, 'query_failed');
      }
      return toolSuccess({
        table: normalized,
        total: count ?? data?.length ?? 0,
        limit,
        offset,
        rows: (data || []).map(redactRow),
      });
    },
  },
  {
    name: 'search_platform',
    description: 'البحث الشامل في محتويات منصة النجاح: الدروس، امتحانات BEM، المواد، الإعلانات، والأقسام.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'كلمة أو عبارة البحث' },
        limit: { type: 'integer', default: 10, maximum: 50 },
      },
      required: ['query'],
    },
    async handler(ctx, args) {
      const q = sanitizeSearch(args?.query);
      if (!q) return toolError('يرجى إدخال كلمة بحث صالحة.', 'invalid_query');
      const limit = clampLimit(args?.limit, 10, 50);
      const db = ctx.getScopedClient();

      const [lessonsRes, examsRes, announcementsRes, subjectsRes] = await Promise.all([
        db
          .from('lessons')
          .select('id, title, level, term, unit, is_published, subject_id')
          .or(`title.ilike.%${q}%,content.ilike.%${q}%,unit.ilike.%${q}%`)
          .limit(limit),
        db
          .from('exam_papers')
          .select('id, title, year, session, exam_type, is_published, verification_status, subject_id')
          .or(`title.ilike.%${q}%,session.ilike.%${q}%`)
          .limit(limit),
        db
          .from('announcements')
          .select('id, title, is_published, published_at')
          .or(`title.ilike.%${q}%,body.ilike.%${q}%`)
          .limit(limit),
        db
          .from('subjects')
          .select('id, name, code')
          .or(`name.ilike.%${q}%,code.ilike.%${q}%`)
          .limit(limit),
      ]);

      return toolSuccess({
        query: q,
        lessons: lessonsRes.data || [],
        exam_papers: examsRes.data || [],
        announcements: announcementsRes.data || [],
        subjects: subjectsRes.data || [],
      });
    },
  },
  {
    name: 'get_platform_statistics',
    description: 'عرض إحصاءات منصة النجاح: الدروس (المنشورة والمسودات)، امتحانات BEM، المستخدمين، الأقسام، والأسئلة التدريبية.',
    inputSchema: { type: 'object', properties: {} },
    async handler(ctx) {
      ctx.assertRoles(['super_admin', 'institution_admin', 'teacher']);
      const db = ctx.profile.role === 'super_admin' ? await ctx.assertSuperAdmin() : ctx.userClient;

      const [
        totalLessons,
        publishedLessons,
        totalExams,
        publishedExams,
        totalQuestions,
        approvedQuestions,
        totalGroups,
        totalProfiles,
      ] = await Promise.all([
        db.from('lessons').select('id', { count: 'exact', head: true }),
        db.from('lessons').select('id', { count: 'exact', head: true }).eq('is_published', true),
        db.from('exam_papers').select('id', { count: 'exact', head: true }),
        db.from('exam_papers').select('id', { count: 'exact', head: true }).eq('is_published', true),
        db.from('practice_questions').select('id', { count: 'exact', head: true }),
        db.from('practice_questions').select('id', { count: 'exact', head: true }).eq('status', 'approved'),
        db.from('class_groups').select('id', { count: 'exact', head: true }),
        ctx.profile.role === 'super_admin'
          ? db.from('profiles').select('id', { count: 'exact', head: true })
          : Promise.resolve({ count: null }),
      ]);

      return toolSuccess({
        lessons: {
          total: totalLessons.count ?? 0,
          published: publishedLessons.count ?? 0,
          drafts: Math.max(0, (totalLessons.count ?? 0) - (publishedLessons.count ?? 0)),
        },
        exam_papers: {
          total: totalExams.count ?? 0,
          published: publishedExams.count ?? 0,
        },
        practice_questions: {
          total: totalQuestions.count ?? 0,
          approved: approvedQuestions.count ?? 0,
        },
        class_groups: totalGroups.count ?? 0,
        users: totalProfiles.count,
      });
    },
  },
  {
    name: 'get_audit_logs',
    description: 'عرض سجلات التدقيق الإدارية الأخيرة (للمسؤول الأعلى فقط) مع دعم التصفية والترقيم.',
    inputSchema: {
      type: 'object',
      properties: {
        action: { type: 'string' },
        entity_type: { type: 'string' },
        limit: { type: 'integer', default: 25, maximum: 100 },
        offset: { type: 'integer', default: 0 },
      },
    },
    async handler(ctx, args) {
      const db = await ctx.assertSuperAdmin();
      const limit = clampLimit(args?.limit, 25, 100);
      const offset = clampOffset(args?.offset);
      let query = db
        .from('audit_logs')
        .select('id, actor_id, action, entity_type, entity_id, details, created_at', { count: 'exact' })
        .order('created_at', { ascending: false });
      if (args?.action) query = query.eq('action', String(args.action));
      if (args?.entity_type) query = query.eq('entity_type', String(args.entity_type));
      const { data, count, error } = await query.range(offset, offset + limit - 1);
      if (error) return toolError(`تعذر قراءة سجل التدقيق: ${error.message}`, 'audit_read_failed');
      return toolSuccess({ total: count ?? 0, limit, offset, logs: (data || []).map(redactRow) });
    },
  },
];
