import { recordAuditLog } from '../audit.js';
import { clampLimit, clampOffset, isUuid, toolError, toolSuccess, withIdempotency } from '../utils.js';

export const commsTools = [
  {
    name: 'get_announcements',
    description: 'عرض الإعلانات المنشورة أو مسودات الإعلانات.',
    inputSchema: {
      type: 'object',
      properties: {
        is_published: { type: 'boolean' },
        institution_id: { type: 'string' },
        limit: { type: 'integer', default: 25, maximum: 100 },
        offset: { type: 'integer', default: 0 },
      },
    },
    async handler(ctx, args) {
      const db = ctx.getScopedClient();
      const limit = clampLimit(args?.limit, 25, 100);
      const offset = clampOffset(args?.offset);
      let query = db.from('announcements').select('*', { count: 'exact' }).order('created_at', { ascending: false });
      if (typeof args?.is_published === 'boolean') query = query.eq('is_published', args.is_published);
      if (args?.institution_id && isUuid(args.institution_id)) query = query.eq('institution_id', args.institution_id);
      const { data, count, error } = await query.range(offset, offset + limit - 1);
      if (error) return toolError(`تعذر جلب الإعلانات: ${error.message}`, 'announcements_read_failed');
      return toolSuccess({ total: count ?? 0, announcements: data || [] });
    },
  },
  {
    name: 'create_announcement',
    description: 'إنشاء إعلان جديد على مستوى المنصة أو لمؤسسة معينة.',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        body: { type: 'string' },
        institution_id: { type: 'string' },
        is_published: { type: 'boolean', default: false },
        idempotency_key: { type: 'string' },
      },
      required: ['title', 'body'],
    },
    async handler(ctx, args) {
      ctx.assertRoles(['super_admin', 'institution_admin']);
      if (!args?.title || !args?.body) return toolError('عنوان الإعلان ونصه مطلوبان.', 'invalid_announcement');
      if (ctx.profile.role === 'institution_admin' && !ctx.profile.institution_id) {
        return toolError('حساب مدير المؤسسة غير مرتبط بمؤسسة.', 'forbidden_no_institution');
      }
      const instId =
        ctx.profile.role === 'super_admin'
          ? isUuid(args.institution_id)
            ? args.institution_id
            : null
          : ctx.profile.institution_id;

      return withIdempotency(ctx, 'create_announcement', args, async () => {
        const db = ctx.profile.role === 'super_admin' ? await ctx.assertSuperAdmin() : ctx.userClient;
        const publish = Boolean(args.is_published);
        const { data, error } = await db
          .from('announcements')
          .insert({
            title: String(args.title).trim(),
            body: String(args.body).trim(),
            institution_id: instId,
            is_published: publish,
            published_at: publish ? new Date().toISOString() : null,
          })
          .select('*')
          .single();
        if (error) return toolError(`فشل إنشاء الإعلان: ${error.message}`, 'announcement_create_failed');

        await recordAuditLog(ctx.serviceClient || db, {
          actorId: ctx.profile.id,
          action: 'mcp_create_announcement',
          entityType: 'announcement',
          entityId: data.id,
          details: { title: data.title, is_published: publish },
        });
        return toolSuccess({ created: true, announcement: data });
      });
    },
  },
  {
    name: 'update_announcement',
    description: 'تعديل إعلان موجود.',
    inputSchema: {
      type: 'object',
      properties: {
        announcement_id: { type: 'string' },
        title: { type: 'string' },
        body: { type: 'string' },
      },
      required: ['announcement_id'],
    },
    async handler(ctx, args) {
      ctx.assertRoles(['super_admin', 'institution_admin']);
      if (!isUuid(args?.announcement_id)) return toolError('معرف الإعلان غير صالح.', 'invalid_announcement_id');
      const db = ctx.profile.role === 'super_admin' ? await ctx.assertSuperAdmin() : ctx.userClient;

      const updates = {};
      if (args.title !== undefined) updates.title = String(args.title).trim();
      if (args.body !== undefined) updates.body = String(args.body).trim();
      if (!Object.keys(updates).length) return toolError('لا توجد تعديلات محددة.', 'no_updates');

      let query = db.from('announcements').update(updates).eq('id', args.announcement_id);
      if (ctx.profile.role === 'institution_admin') {
        if (!ctx.profile.institution_id) return toolError('حساب مدير المؤسسة غير مرتبط بمؤسسة.', 'forbidden_no_institution');
        query = query.eq('institution_id', ctx.profile.institution_id);
      }
      const { data, error } = await query.select('*').maybeSingle();
      if (error) return toolError(`تعذر تحديث الإعلان: ${error.message}`, 'announcement_update_failed');
      if (!data) return toolError('الإعلان غير موجود.', 'announcement_not_found');

      await recordAuditLog(ctx.serviceClient || db, {
        actorId: ctx.profile.id,
        action: 'mcp_update_announcement',
        entityType: 'announcement',
        entityId: data.id,
        details: { updated_fields: Object.keys(updates) },
      });
      return toolSuccess({ updated: true, announcement: data });
    },
  },
  {
    name: 'publish_announcement',
    description: 'نشر إعلان أو إيقاف نشره.',
    inputSchema: {
      type: 'object',
      properties: {
        announcement_id: { type: 'string' },
        is_published: { type: 'boolean', default: true },
      },
      required: ['announcement_id'],
    },
    async handler(ctx, args) {
      ctx.assertRoles(['super_admin', 'institution_admin']);
      if (!isUuid(args?.announcement_id)) return toolError('معرف الإعلان غير صالح.', 'invalid_announcement_id');
      const db = ctx.profile.role === 'super_admin' ? await ctx.assertSuperAdmin() : ctx.userClient;
      const publish = args?.is_published !== false;

      let query = db
        .from('announcements')
        .update({ is_published: publish, published_at: publish ? new Date().toISOString() : null })
        .eq('id', args.announcement_id);
      if (ctx.profile.role === 'institution_admin') {
        if (!ctx.profile.institution_id) return toolError('حساب مدير المؤسسة غير مرتبط بمؤسسة.', 'forbidden_no_institution');
        query = query.eq('institution_id', ctx.profile.institution_id);
      }
      const { data, error } = await query.select('*').maybeSingle();
      if (error) return toolError(`تعذر نشر الإعلان: ${error.message}`, 'announcement_publish_failed');
      if (!data) return toolError('الإعلان غير موجود.', 'announcement_not_found');

      await recordAuditLog(ctx.serviceClient || db, {
        actorId: ctx.profile.id,
        action: publish ? 'mcp_publish_announcement' : 'mcp_unpublish_announcement',
        entityType: 'announcement',
        entityId: data.id,
        details: { is_published: publish },
      });
      return toolSuccess({ updated: true, announcement: data });
    },
  },
  {
    name: 'create_notification',
    description: 'إرسال إشعار مباشر إلى مستخدم محدد.',
    inputSchema: {
      type: 'object',
      properties: {
        user_id: { type: 'string' },
        title: { type: 'string' },
        body: { type: 'string' },
        kind: { type: 'string', default: 'announcement' },
        entity_type: { type: 'string' },
        entity_id: { type: 'string' },
        idempotency_key: { type: 'string' },
      },
      required: ['user_id', 'title', 'body'],
    },
    async handler(ctx, args) {
      const db = await ctx.assertSuperAdmin({ requireServiceRole: true });
      if (!isUuid(args?.user_id)) return toolError('معرف المستخدم غير صالح.', 'invalid_user_id');

      return withIdempotency(ctx, 'create_notification', args, async () => {
        const { data, error } = await db
          .from('user_notifications')
          .insert({
            user_id: args.user_id,
            title: String(args.title).trim(),
            body: String(args.body).trim(),
            kind: String(args.kind || 'announcement'),
            entity_type: args.entity_type ? String(args.entity_type) : null,
            entity_id: isUuid(args.entity_id) ? args.entity_id : null,
            is_read: false,
          })
          .select('*')
          .single();
        if (error) return toolError(`تعذر إرسال الإشعار: ${error.message}`, 'notification_create_failed');

        await recordAuditLog(db, {
          actorId: ctx.profile.id,
          action: 'mcp_create_notification',
          entityType: 'user_notification',
          entityId: data.id,
          details: { target_user_id: args.user_id, kind: data.kind },
        });
        return toolSuccess({ created: true, notification: data });
      });
    },
  },
];
