import { recordAuditLog } from '../audit.js';
import {
  clampLimit,
  clampOffset,
  isUuid,
  requireConfirmation,
  sanitizeSearch,
  toolError,
  toolSuccess,
  withIdempotency,
} from '../utils.js';

export const lessonTools = [
  {
    name: 'search_lessons',
    description: 'البحث عن الدروس في منصة النجاح حسب العنوان أو المحتوى أو المادة أو الفصل الدراسي أو المستوى.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string' },
        subject_id: { type: 'string' },
        term: { type: 'string', description: 'الفصل الدراسي مثل: الفصل الأول، الفصل الثاني، الفصل الثالث' },
        is_published: { type: 'boolean' },
        limit: { type: 'integer', default: 25, maximum: 100 },
        offset: { type: 'integer', default: 0 },
      },
    },
    async handler(ctx, args) {
      const db = ctx.getScopedClient();
      const limit = clampLimit(args?.limit, 25, 100);
      const offset = clampOffset(args?.offset);
      let query = db
        .from('lessons')
        .select(
          'id, title, subject_id, level, term, unit, lesson_order, is_published, curriculum_verified, youtube_url, updated_at',
          { count: 'exact' }
        )
        .order('lesson_order', { ascending: true });

      const q = sanitizeSearch(args?.query);
      if (q) query = query.or(`title.ilike.%${q}%,content.ilike.%${q}%,detailed_content.ilike.%${q}%,unit.ilike.%${q}%`);
      if (args?.subject_id && isUuid(args.subject_id)) query = query.eq('subject_id', args.subject_id);
      if (args?.term) query = query.eq('term', String(args.term));
      if (typeof args?.is_published === 'boolean') query = query.eq('is_published', args.is_published);

      const { data, count, error } = await query.range(offset, offset + limit - 1);
      if (error) return toolError(`تعذر البحث في الدروس: ${error.message}`, 'lesson_search_failed');
      return toolSuccess({ total: count ?? 0, limit, offset, lessons: data || [] });
    },
  },
  {
    name: 'list_lessons',
    description: 'سرد الدروس مع الترتيب والتصفية حسب المادة أو الفصل أو حالة النشر.',
    inputSchema: {
      type: 'object',
      properties: {
        subject_id: { type: 'string' },
        term: { type: 'string' },
        is_published: { type: 'boolean' },
        limit: { type: 'integer', default: 25, maximum: 100 },
        offset: { type: 'integer', default: 0 },
      },
    },
    async handler(ctx, args) {
      return lessonTools[0].handler(ctx, args);
    },
  },
  {
    name: 'get_lesson',
    description: 'عرض التفاصيل الكاملة لدرس محدد بما في ذلك المحتوى المفصل والأمثلة والتمارين ورابط الفيديو.',
    inputSchema: {
      type: 'object',
      properties: { lesson_id: { type: 'string' } },
      required: ['lesson_id'],
    },
    async handler(ctx, args) {
      if (!isUuid(args?.lesson_id)) return toolError('معرف الدرس غير صالح.', 'invalid_lesson_id');
      const db = ctx.getScopedClient();
      const { data, error } = await db.from('lessons').select('*').eq('id', args.lesson_id).maybeSingle();
      if (error) return toolError(`تعذر جلب الدرس: ${error.message}`, 'lesson_get_failed');
      if (!data) return toolError('الدرس غير موجود أو لا تملك صلاحية عرضه.', 'lesson_not_found');
      return toolSuccess({ lesson: data });
    },
  },
  {
    name: 'create_lesson',
    description: 'إنشاء درس جديد في منصة النجاح (للمسؤول الأعلى أو مدير المؤسسة أو الأستاذ).',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'عنوان الدرس' },
        subject_id: { type: 'string', description: 'معرف المادة UUID' },
        level: { type: 'string', default: 'السنة الرابعة متوسط' },
        term: { type: 'string', default: 'الفصل الأول' },
        unit: { type: 'string' },
        content: { type: 'string', description: 'ملخص أو محتوى الدرس' },
        detailed_content: { type: 'string', default: '' },
        examples: { type: 'array', default: [] },
        exercises: { type: 'array', default: [] },
        youtube_url: { type: 'string' },
        lesson_order: { type: 'integer', default: 1 },
        is_published: { type: 'boolean', default: false },
        source_label: { type: 'string' },
        curriculum_reference: { type: 'string' },
        idempotency_key: { type: 'string' },
      },
      required: ['title', 'subject_id'],
    },
    async handler(ctx, args) {
      ctx.assertRoles(['super_admin', 'institution_admin', 'teacher']);
      if (!args?.title || String(args.title).trim().length < 2) {
        return toolError('عنوان الدرس مطلوب (حرفان على الأقل).', 'invalid_title');
      }
      if (!isUuid(args?.subject_id)) {
        return toolError('معرف المادة (subject_id) غير صالح.', 'invalid_subject_id');
      }

      return withIdempotency(ctx, 'create_lesson', args, async () => {
        const db = ctx.profile.role === 'super_admin' ? await ctx.assertSuperAdmin() : ctx.userClient;
        const payload = {
          title: String(args.title).trim(),
          subject_id: args.subject_id,
          level: String(args.level || 'السنة الرابعة متوسط').trim(),
          term: String(args.term || 'الفصل الأول').trim(),
          unit: args.unit ? String(args.unit).trim() : null,
          content: String(args.content || args.title).trim(),
          detailed_content: String(args.detailed_content || ''),
          examples: Array.isArray(args.examples) ? args.examples : [],
          exercises: Array.isArray(args.exercises) ? args.exercises : [],
          youtube_url: args.youtube_url ? String(args.youtube_url).trim() : null,
          lesson_order: Number.isFinite(Number(args.lesson_order)) ? Number(args.lesson_order) : 1,
          is_published: Boolean(args.is_published),
          source_label: args.source_label ? String(args.source_label).trim() : null,
          curriculum_reference: args.curriculum_reference ? String(args.curriculum_reference).trim() : null,
          created_by: ctx.profile.id,
          institution_id: ctx.profile.role === 'super_admin' ? null : ctx.profile.institution_id,
        };

        const { data, error } = await db.from('lessons').insert(payload).select('*').single();
        if (error) return toolError(`فشل إنشاء الدرس: ${error.message}`, 'lesson_create_failed');

        await recordAuditLog(ctx.serviceClient || db, {
          actorId: ctx.profile.id,
          action: 'mcp_create_lesson',
          entityType: 'lesson',
          entityId: data.id,
          details: { title: data.title, subject_id: data.subject_id, is_published: data.is_published },
        });
        return toolSuccess({ created: true, lesson: data }, `تم إنشاء الدرس "${data.title}" بنجاح.`);
      });
    },
  },
  {
    name: 'update_lesson',
    description: 'تعديل محتوى أو بيانات درس موجود.',
    inputSchema: {
      type: 'object',
      properties: {
        lesson_id: { type: 'string' },
        title: { type: 'string' },
        level: { type: 'string' },
        term: { type: 'string' },
        unit: { type: 'string' },
        content: { type: 'string' },
        detailed_content: { type: 'string' },
        examples: { type: 'array' },
        exercises: { type: 'array' },
        youtube_url: { type: 'string' },
        lesson_order: { type: 'integer' },
        source_label: { type: 'string' },
        curriculum_reference: { type: 'string' },
        curriculum_verified: { type: 'boolean' },
      },
      required: ['lesson_id'],
    },
    async handler(ctx, args) {
      ctx.assertRoles(['super_admin', 'institution_admin', 'teacher']);
      if (!isUuid(args?.lesson_id)) return toolError('معرف الدرس غير صالح.', 'invalid_lesson_id');

      const db = ctx.profile.role === 'super_admin' ? await ctx.assertSuperAdmin() : ctx.userClient;
      const updates = { updated_at: new Date().toISOString() };
      const allowed = [
        'title',
        'level',
        'term',
        'unit',
        'content',
        'detailed_content',
        'examples',
        'exercises',
        'youtube_url',
        'lesson_order',
        'source_label',
        'curriculum_reference',
        'curriculum_verified',
      ];
      for (const field of allowed) {
        if (args[field] !== undefined) updates[field] = args[field];
      }

      let query = db.from('lessons').update(updates).eq('id', args.lesson_id);
      if (ctx.profile.role === 'teacher') query = query.eq('created_by', ctx.profile.id);
      if (ctx.profile.role === 'institution_admin') query = query.eq('institution_id', ctx.profile.institution_id);

      const { data, error } = await query.select('*').maybeSingle();
      if (error) return toolError(`تعذر تحديث الدرس: ${error.message}`, 'lesson_update_failed');
      if (!data) return toolError('الدرس غير موجود أو لا تملك صلاحية تعديله.', 'lesson_not_found_or_forbidden');

      await recordAuditLog(ctx.serviceClient || db, {
        actorId: ctx.profile.id,
        action: 'mcp_update_lesson',
        entityType: 'lesson',
        entityId: data.id,
        details: { updated_fields: Object.keys(updates).filter((k) => k !== 'updated_at') },
      });
      return toolSuccess({ updated: true, lesson: data });
    },
  },
  {
    name: 'publish_lesson',
    description: 'نشر درس ليصبح متاحاً للتلاميذ في المنصة.',
    inputSchema: {
      type: 'object',
      properties: { lesson_id: { type: 'string' } },
      required: ['lesson_id'],
    },
    async handler(ctx, args) {
      return setLessonPublishState(ctx, args?.lesson_id, true);
    },
  },
  {
    name: 'unpublish_lesson',
    description: 'إيقاف نشر درس وإعادته إلى حالة المسودة.',
    inputSchema: {
      type: 'object',
      properties: { lesson_id: { type: 'string' } },
      required: ['lesson_id'],
    },
    async handler(ctx, args) {
      return setLessonPublishState(ctx, args?.lesson_id, false);
    },
  },
  {
    name: 'reorder_lessons',
    description: 'إعادة ترتيب الدروس عبر تحديث lesson_order لمجموعة من الدروس.',
    inputSchema: {
      type: 'object',
      properties: {
        items: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              lesson_id: { type: 'string' },
              lesson_order: { type: 'integer' },
            },
            required: ['lesson_id', 'lesson_order'],
          },
        },
      },
      required: ['items'],
    },
    async handler(ctx, args) {
      const db = await ctx.assertSuperAdmin();
      const items = Array.isArray(args?.items) ? args.items.slice(0, 50) : [];
      if (!items.length) return toolError('قائمة الترتيب فارغة.', 'invalid_items');

      const results = [];
      for (const item of items) {
        if (!isUuid(item.lesson_id) || !Number.isFinite(Number(item.lesson_order))) {
          return toolError(`بيانات غير صالحة للعنصر ${item.lesson_id}`, 'invalid_reorder_item');
        }
        const { data, error } = await db
          .from('lessons')
          .update({ lesson_order: Number(item.lesson_order), updated_at: new Date().toISOString() })
          .eq('id', item.lesson_id)
          .select('id, title, lesson_order')
          .maybeSingle();
        if (error) return toolError(`تعذر تحديث الترتيب: ${error.message}`, 'reorder_failed');
        if (data) results.push(data);
      }

      await recordAuditLog(db, {
        actorId: ctx.profile.id,
        action: 'mcp_reorder_lessons',
        entityType: 'lesson',
        details: { count: results.length },
      });
      return toolSuccess({ reordered: results.length, lessons: results });
    },
  },
  {
    name: 'delete_lesson',
    description: 'حذف درس نهائياً (للمسؤول الأعلى فقط، ويتطلب تأكيداً مستقلاً).',
    inputSchema: {
      type: 'object',
      properties: {
        lesson_id: { type: 'string' },
        confirm: { type: 'boolean' },
        confirmation_phrase: { type: 'string' },
      },
      required: ['lesson_id'],
    },
    async handler(ctx, args) {
      const db = await ctx.assertSuperAdmin();
      if (!isUuid(args?.lesson_id)) return toolError('معرف الدرس غير صالح.', 'invalid_lesson_id');

      const { data: existing } = await db
        .from('lessons')
        .select('id, title')
        .eq('id', args.lesson_id)
        .maybeSingle();
      if (!existing) return toolError('الدرس غير موجود.', 'lesson_not_found');

      const gate = requireConfirmation(args, `حذف الدرس "${existing.title}"`, `DELETE LESSON ${existing.id}`);
      if (gate) return gate;

      const { error } = await db.from('lessons').delete().eq('id', args.lesson_id);
      if (error) return toolError(`فشل حذف الدرس: ${error.message}`, 'lesson_delete_failed');

      await recordAuditLog(db, {
        actorId: ctx.profile.id,
        action: 'mcp_delete_lesson',
        entityType: 'lesson',
        entityId: existing.id,
        details: { title: existing.title },
      });
      return toolSuccess({ deleted: true, lesson_id: existing.id, title: existing.title });
    },
  },
];

async function setLessonPublishState(ctx, lessonId, isPublished) {
  ctx.assertRoles(['super_admin', 'institution_admin']);
  if (!isUuid(lessonId)) return toolError('معرف الدرس غير صالح.', 'invalid_lesson_id');
  const db = ctx.profile.role === 'super_admin' ? await ctx.assertSuperAdmin() : ctx.userClient;

  let query = db
    .from('lessons')
    .update({ is_published: isPublished, updated_at: new Date().toISOString() })
    .eq('id', lessonId);
  if (ctx.profile.role === 'institution_admin') query = query.eq('institution_id', ctx.profile.institution_id);

  const { data, error } = await query.select('id, title, is_published').maybeSingle();
  if (error) return toolError(`تعذر تغيير حالة النشر: ${error.message}`, 'publish_toggle_failed');
  if (!data) return toolError('الدرس غير موجود أو لا تملك صلاحية تعديله.', 'lesson_not_found');

  await recordAuditLog(ctx.serviceClient || db, {
    actorId: ctx.profile.id,
    action: isPublished ? 'mcp_publish_lesson' : 'mcp_unpublish_lesson',
    entityType: 'lesson',
    entityId: data.id,
    details: { title: data.title, is_published: isPublished },
  });
  return toolSuccess({ updated: true, lesson: data });
}
