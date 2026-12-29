import crypto from 'node:crypto';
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

export const userTools = [
  {
    name: 'search_users',
    description: 'البحث عن المستخدمين (التلاميذ والأساتذة والمديرين) حسب الاسم أو اسم المستخدم أو الدور أو المؤسسة.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string' },
        role: { type: 'string', enum: ['student', 'teacher', 'institution_admin', 'super_admin'] },
        institution_id: { type: 'string' },
        is_active: { type: 'boolean' },
        limit: { type: 'integer', default: 25, maximum: 100 },
        offset: { type: 'integer', default: 0 },
      },
    },
    async handler(ctx, args) {
      ctx.assertRoles(['super_admin', 'institution_admin', 'teacher']);
      const db = ctx.profile.role === 'super_admin' ? await ctx.assertSuperAdmin() : ctx.userClient;
      const limit = clampLimit(args?.limit, 25, 100);
      const offset = clampOffset(args?.offset);

      let query = db
        .from('profiles')
        .select('id, username, full_name, role, institution_id, is_active, can_use_personal_ai_key, created_at', {
          count: 'exact',
        })
        .order('created_at', { ascending: false });

      if (ctx.profile.role !== 'super_admin') {
        if (!ctx.profile.institution_id) {
          return toolError('حسابك غير مرتبط بمؤسسة تعليمية.', 'no_institution_scope');
        }
        query = query.eq('institution_id', ctx.profile.institution_id);
      } else if (args?.institution_id && isUuid(args.institution_id)) {
        query = query.eq('institution_id', args.institution_id);
      }

      const q = sanitizeSearch(args?.query);
      if (q) query = query.or(`full_name.ilike.%${q}%,username.ilike.%${q}%`);
      if (args?.role) query = query.eq('role', String(args.role));
      if (typeof args?.is_active === 'boolean') query = query.eq('is_active', args.is_active);

      const { data, count, error } = await query.range(offset, offset + limit - 1);
      if (error) return toolError(`تعذر البحث عن المستخدمين: ${error.message}`, 'user_search_failed');
      return toolSuccess({ total: count ?? 0, limit, offset, users: data || [] });
    },
  },
  {
    name: 'get_user_profile',
    description: 'عرض الملف الشخصي لمستخدم محدد (أو الملف الشخصي للمستخدم الحالي إذا لم يُحدد user_id).',
    inputSchema: {
      type: 'object',
      properties: { user_id: { type: 'string' } },
    },
    async handler(ctx, args) {
      const targetId = args?.user_id || ctx.profile.id;
      if (!isUuid(targetId)) return toolError('معرف المستخدم غير صالح.', 'invalid_user_id');

      if (targetId !== ctx.profile.id) {
        ctx.assertRoles(['super_admin', 'institution_admin', 'teacher']);
      }

      const db = ctx.profile.role === 'super_admin' ? await ctx.assertSuperAdmin() : ctx.userClient;
      const { data, error } = await db
        .from('profiles')
        .select('id, username, full_name, role, institution_id, is_active, can_use_personal_ai_key, created_at, updated_at')
        .eq('id', targetId)
        .maybeSingle();

      if (error) return toolError(`تعذر جلب الملف الشخصي: ${error.message}`, 'profile_get_failed');
      if (!data) return toolError('المستخدم غير موجود أو خارج نطاق صلاحياتك.', 'profile_not_found');
      if (
        ctx.profile.role !== 'super_admin' &&
        data.id !== ctx.profile.id &&
        data.institution_id !== ctx.profile.institution_id
      ) {
        return toolError('لا يمكنك عرض مستخدم من مؤسسة أخرى.', 'forbidden_cross_institution');
      }
      return toolSuccess({ profile: data });
    },
  },
  {
    name: 'update_user_profile',
    description: 'تعديل بيانات الملف الشخصي لمستخدم (الاسم الكامل، المؤسسة، إذن مفتاح الذكاء الاصطناعي الشخصي).',
    inputSchema: {
      type: 'object',
      properties: {
        user_id: { type: 'string' },
        full_name: { type: 'string' },
        institution_id: { type: 'string' },
        can_use_personal_ai_key: { type: 'boolean' },
      },
      required: ['user_id'],
    },
    async handler(ctx, args) {
      if (!isUuid(args?.user_id)) return toolError('معرف المستخدم غير صالح.', 'invalid_user_id');
      ctx.assertRoles(['super_admin', 'institution_admin']);
      const db = ctx.profile.role === 'super_admin' ? await ctx.assertSuperAdmin() : ctx.userClient;

      if (ctx.profile.role === 'institution_admin') {
        const { data: target } = await db
          .from('profiles')
          .select('id, institution_id, role')
          .eq('id', args.user_id)
          .maybeSingle();
        if (!target || target.institution_id !== ctx.profile.institution_id || target.role === 'super_admin') {
          return toolError('لا تملك صلاحية تعديل هذا المستخدم.', 'forbidden_user_update');
        }
      }

      const updates = { updated_at: new Date().toISOString() };
      if (args.full_name !== undefined) updates.full_name = String(args.full_name).trim();
      if (args.institution_id !== undefined && ctx.profile.role === 'super_admin') {
        updates.institution_id = args.institution_id === null ? null : String(args.institution_id);
      }
      if (typeof args.can_use_personal_ai_key === 'boolean' && ctx.profile.role === 'super_admin') {
        updates.can_use_personal_ai_key = args.can_use_personal_ai_key;
      }

      const { data, error } = await db
        .from('profiles')
        .update(updates)
        .eq('id', args.user_id)
        .select('id, username, full_name, role, institution_id, is_active, can_use_personal_ai_key')
        .maybeSingle();
      if (error) return toolError(`فشل تحديث الملف: ${error.message}`, 'profile_update_failed');
      if (!data) return toolError('المستخدم غير موجود.', 'profile_not_found');

      await recordAuditLog(ctx.serviceClient || db, {
        actorId: ctx.profile.id,
        action: 'mcp_update_user_profile',
        entityType: 'profile',
        entityId: data.id,
        details: { updated_fields: Object.keys(updates).filter((k) => k !== 'updated_at') },
      });
      return toolSuccess({ updated: true, profile: data });
    },
  },
  {
    name: 'change_user_role',
    description: 'تغيير دور المستخدم (student/teacher/institution_admin/super_admin) — للمسؤول الأعلى فقط مع تأكيد مستقل.',
    inputSchema: {
      type: 'object',
      properties: {
        user_id: { type: 'string' },
        new_role: { type: 'string', enum: ['student', 'teacher', 'institution_admin', 'super_admin'] },
        confirm: { type: 'boolean' },
        confirmation_phrase: { type: 'string' },
      },
      required: ['user_id', 'new_role'],
    },
    async handler(ctx, args) {
      const db = await ctx.assertSuperAdmin();
      if (!isUuid(args?.user_id)) return toolError('معرف المستخدم غير صالح.', 'invalid_user_id');
      const { data: target } = await db
        .from('profiles')
        .select('id, username, full_name, role')
        .eq('id', args.user_id)
        .maybeSingle();
      if (!target) return toolError('المستخدم غير موجود.', 'profile_not_found');

      const gate = requireConfirmation(
        args,
        `تغيير دور "${target.username || target.full_name}" من ${target.role} إلى ${args.new_role}`,
        `ROLE ${target.id} ${args.new_role}`
      );
      if (gate) return gate;

      const { data, error } = await db
        .from('profiles')
        .update({ role: String(args.new_role), updated_at: new Date().toISOString() })
        .eq('id', target.id)
        .select('id, username, full_name, role, is_active')
        .single();
      if (error) return toolError(`تعذر تغيير الدور: ${error.message}`, 'role_change_failed');

      await recordAuditLog(db, {
        actorId: ctx.profile.id,
        action: 'mcp_change_user_role',
        entityType: 'profile',
        entityId: target.id,
        details: { previous_role: target.role, new_role: args.new_role },
      });
      return toolSuccess({ updated: true, profile: data });
    },
  },
  {
    name: 'activate_user',
    description: 'تفعيل حساب مستخدم معطّل.',
    inputSchema: {
      type: 'object',
      properties: { user_id: { type: 'string' } },
      required: ['user_id'],
    },
    async handler(ctx, args) {
      const db = await ctx.assertSuperAdmin();
      if (!isUuid(args?.user_id)) return toolError('معرف المستخدم غير صالح.', 'invalid_user_id');
      const { data, error } = await db
        .from('profiles')
        .update({ is_active: true, updated_at: new Date().toISOString() })
        .eq('id', args.user_id)
        .select('id, username, full_name, role, is_active')
        .maybeSingle();
      if (error) return toolError(`تعذر تفعيل الحساب: ${error.message}`, 'activate_failed');
      if (!data) return toolError('المستخدم غير موجود.', 'profile_not_found');

      await recordAuditLog(db, {
        actorId: ctx.profile.id,
        action: 'mcp_activate_user',
        entityType: 'profile',
        entityId: data.id,
        details: { is_active: true },
      });
      return toolSuccess({ updated: true, profile: data });
    },
  },
  {
    name: 'deactivate_user',
    description: 'تعطيل حساب مستخدم (يتطلب تأكيداً مستقلاً).',
    inputSchema: {
      type: 'object',
      properties: {
        user_id: { type: 'string' },
        confirm: { type: 'boolean' },
        confirmation_phrase: { type: 'string' },
      },
      required: ['user_id'],
    },
    async handler(ctx, args) {
      const db = await ctx.assertSuperAdmin();
      if (!isUuid(args?.user_id)) return toolError('معرف المستخدم غير صالح.', 'invalid_user_id');
      if (args.user_id === ctx.profile.id) {
        return toolError('لا يمكنك تعطيل حسابك الشخصي أثناء الجلسة.', 'cannot_self_deactivate');
      }
      const { data: target } = await db
        .from('profiles')
        .select('id, username, full_name')
        .eq('id', args.user_id)
        .maybeSingle();
      if (!target) return toolError('المستخدم غير موجود.', 'profile_not_found');

      const gate = requireConfirmation(
        args,
        `تعطيل حساب "${target.username || target.full_name}"`,
        `DEACTIVATE ${target.id}`
      );
      if (gate) return gate;

      const { data, error } = await db
        .from('profiles')
        .update({ is_active: false, updated_at: new Date().toISOString() })
        .eq('id', target.id)
        .select('id, username, full_name, role, is_active')
        .single();
      if (error) return toolError(`تعذر تعطيل الحساب: ${error.message}`, 'deactivate_failed');

      await recordAuditLog(db, {
        actorId: ctx.profile.id,
        action: 'mcp_deactivate_user',
        entityType: 'profile',
        entityId: target.id,
        details: { is_active: false },
      });
      return toolSuccess({ updated: true, profile: data });
    },
  },
  {
    name: 'list_institutions',
    description: 'عرض المؤسسات التعليمية المسجلة في المنصة.',
    inputSchema: {
      type: 'object',
      properties: {
        is_active: { type: 'boolean' },
        limit: { type: 'integer', default: 50, maximum: 100 },
        offset: { type: 'integer', default: 0 },
      },
    },
    async handler(ctx, args) {
      const db = ctx.getScopedClient();
      const limit = clampLimit(args?.limit, 50, 100);
      const offset = clampOffset(args?.offset);
      let query = db.from('institutions').select('*', { count: 'exact' }).order('created_at', { ascending: false });
      if (ctx.profile.role !== 'super_admin' && ctx.profile.institution_id) {
        query = query.eq('id', ctx.profile.institution_id);
      }
      if (typeof args?.is_active === 'boolean') query = query.eq('is_active', args.is_active);
      const { data, count, error } = await query.range(offset, offset + limit - 1);
      if (error) return toolError(`تعذر جلب المؤسسات: ${error.message}`, 'institutions_list_failed');
      return toolSuccess({ total: count ?? 0, institutions: data || [] });
    },
  },
  {
    name: 'create_institution',
    description: 'إنشاء مؤسسة تعليمية جديدة (للمسؤول الأعلى فقط).',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string' },
        slug: { type: 'string' },
        wilaya: { type: 'string' },
        municipality: { type: 'string' },
        address: { type: 'string' },
        idempotency_key: { type: 'string' },
      },
      required: ['name'],
    },
    async handler(ctx, args) {
      const db = await ctx.assertSuperAdmin();
      const name = String(args?.name || '').trim();
      if (name.length < 2) return toolError('اسم المؤسسة مطلوب.', 'invalid_name');
      const slug =
        String(args?.slug || '')
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9-]+/g, '-') || `inst-${crypto.randomBytes(3).toString('hex')}`;

      return withIdempotency(ctx, 'create_institution', args, async () => {
        const { data, error } = await db
          .from('institutions')
          .insert({
            name,
            slug,
            wilaya: args?.wilaya ? String(args.wilaya).trim() : null,
            municipality: args?.municipality ? String(args.municipality).trim() : null,
            address: args?.address ? String(args.address).trim() : null,
            is_active: true,
          })
          .select('*')
          .single();
        if (error) return toolError(`فشل إنشاء المؤسسة: ${error.message}`, 'institution_create_failed');

        await recordAuditLog(db, {
          actorId: ctx.profile.id,
          action: 'mcp_create_institution',
          entityType: 'institution',
          entityId: data.id,
          details: { name: data.name, slug: data.slug },
        });
        return toolSuccess({ created: true, institution: data });
      });
    },
  },
  {
    name: 'update_institution',
    description: 'تحديث بيانات مؤسسة تعليمية (للمسؤول الأعلى فقط).',
    inputSchema: {
      type: 'object',
      properties: {
        institution_id: { type: 'string' },
        name: { type: 'string' },
        wilaya: { type: 'string' },
        municipality: { type: 'string' },
        address: { type: 'string' },
        is_active: { type: 'boolean' },
      },
      required: ['institution_id'],
    },
    async handler(ctx, args) {
      const db = await ctx.assertSuperAdmin();
      if (!isUuid(args?.institution_id)) return toolError('معرف المؤسسة غير صالح.', 'invalid_institution_id');
      const updates = {};
      for (const f of ['name', 'wilaya', 'municipality', 'address', 'is_active']) {
        if (args[f] !== undefined) updates[f] = args[f];
      }
      const { data, error } = await db
        .from('institutions')
        .update(updates)
        .eq('id', args.institution_id)
        .select('*')
        .maybeSingle();
      if (error) return toolError(`تعذر تحديث المؤسسة: ${error.message}`, 'institution_update_failed');
      if (!data) return toolError('المؤسسة غير موجودة.', 'institution_not_found');

      await recordAuditLog(db, {
        actorId: ctx.profile.id,
        action: 'mcp_update_institution',
        entityType: 'institution',
        entityId: data.id,
        details: { updated_fields: Object.keys(updates) },
      });
      return toolSuccess({ updated: true, institution: data });
    },
  },
  {
    name: 'list_class_groups',
    description: 'عرض الأقسام والمجموعات الدراسية حسب المؤسسة أو الأستاذ أو الحالة.',
    inputSchema: {
      type: 'object',
      properties: {
        institution_id: { type: 'string' },
        teacher_id: { type: 'string' },
        is_active: { type: 'boolean' },
        limit: { type: 'integer', default: 25, maximum: 100 },
        offset: { type: 'integer', default: 0 },
      },
    },
    async handler(ctx, args) {
      const db = ctx.getScopedClient();
      const limit = clampLimit(args?.limit, 25, 100);
      const offset = clampOffset(args?.offset);
      let query = db.from('class_groups').select('*', { count: 'exact' }).order('created_at', { ascending: false });
      if (args?.institution_id && isUuid(args.institution_id)) query = query.eq('institution_id', args.institution_id);
      if (args?.teacher_id && isUuid(args.teacher_id)) query = query.eq('teacher_id', args.teacher_id);
      if (typeof args?.is_active === 'boolean') query = query.eq('is_active', args.is_active);
      const { data, count, error } = await query.range(offset, offset + limit - 1);
      if (error) return toolError(`تعذر جلب الأقسام: ${error.message}`, 'class_groups_list_failed');
      return toolSuccess({ total: count ?? 0, class_groups: data || [] });
    },
  },
  {
    name: 'create_class_group',
    description: 'إنشاء قسم أو مجموعة دراسية جديدة.',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string' },
        institution_id: { type: 'string' },
        grade: { type: 'string', default: 'السنة الرابعة متوسط' },
        academic_year: { type: 'string', default: '2026-2027' },
        subject_id: { type: 'string' },
        teacher_id: { type: 'string' },
        description: { type: 'string', default: '' },
        group_type: { type: 'string', default: 'official_class' },
        visibility: { type: 'string', default: 'institution' },
        join_policy: { type: 'string', default: 'invite_only' },
        idempotency_key: { type: 'string' },
      },
      required: ['name', 'institution_id'],
    },
    async handler(ctx, args) {
      ctx.assertRoles(['super_admin', 'institution_admin', 'teacher']);
      if (!args?.name || !isUuid(args?.institution_id)) {
        return toolError('اسم القسم ومعرف المؤسسة مطلوبان.', 'invalid_class_group');
      }
      if (ctx.profile.role !== 'super_admin' && args.institution_id !== ctx.profile.institution_id) {
        return toolError('لا يمكنك إنشاء قسم في مؤسسة أخرى.', 'forbidden_institution');
      }

      return withIdempotency(ctx, 'create_class_group', args, async () => {
        const db = ctx.profile.role === 'super_admin' ? await ctx.assertSuperAdmin() : ctx.userClient;
        const inviteCode = `ALN-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
        const { data, error } = await db
          .from('class_groups')
          .insert({
            name: String(args.name).trim(),
            institution_id: args.institution_id,
            grade: String(args.grade || 'السنة الرابعة متوسط'),
            academic_year: String(args.academic_year || '2026-2027'),
            subject_id: isUuid(args.subject_id) ? args.subject_id : null,
            teacher_id: isUuid(args.teacher_id) ? args.teacher_id : ctx.profile.id,
            owner_id: ctx.profile.id,
            created_by: ctx.profile.id,
            invite_code: inviteCode,
            description: String(args.description || ''),
            group_type: String(args.group_type || 'official_class'),
            visibility: String(args.visibility || 'institution'),
            join_policy: String(args.join_policy || 'invite_only'),
            is_active: true,
          })
          .select('*')
          .single();
        if (error) return toolError(`فشل إنشاء القسم: ${error.message}`, 'class_group_create_failed');

        await recordAuditLog(ctx.serviceClient || db, {
          actorId: ctx.profile.id,
          action: 'mcp_create_class_group',
          entityType: 'class_group',
          entityId: data.id,
          details: { name: data.name, institution_id: data.institution_id },
        });
        return toolSuccess({ created: true, class_group: data });
      });
    },
  },
  {
    name: 'update_class_group',
    description: 'تعديل معلومات قسم دراسي أو تفعيله/تعطيله.',
    inputSchema: {
      type: 'object',
      properties: {
        group_id: { type: 'string' },
        name: { type: 'string' },
        grade: { type: 'string' },
        academic_year: { type: 'string' },
        teacher_id: { type: 'string' },
        description: { type: 'string' },
        is_active: { type: 'boolean' },
      },
      required: ['group_id'],
    },
    async handler(ctx, args) {
      ctx.assertRoles(['super_admin', 'institution_admin', 'teacher']);
      if (!isUuid(args?.group_id)) return toolError('معرف القسم غير صالح.', 'invalid_group_id');
      const db = ctx.profile.role === 'super_admin' ? await ctx.assertSuperAdmin() : ctx.userClient;

      const updates = { updated_at: new Date().toISOString() };
      for (const f of ['name', 'grade', 'academic_year', 'description', 'is_active']) {
        if (args[f] !== undefined) updates[f] = args[f];
      }
      if (args.teacher_id !== undefined) {
        if (!isUuid(args.teacher_id)) return toolError('معرف الأستاذ غير صالح.', 'invalid_teacher_id');
        updates.teacher_id = args.teacher_id;
      }

      let query = db.from('class_groups').update(updates).eq('id', args.group_id);
      if (ctx.profile.role === 'institution_admin') query = query.eq('institution_id', ctx.profile.institution_id);
      if (ctx.profile.role === 'teacher') query = query.eq('teacher_id', ctx.profile.id);

      const { data, error } = await query.select('*').maybeSingle();
      if (error) return toolError(`تعذر تحديث القسم: ${error.message}`, 'class_group_update_failed');
      if (!data) return toolError('القسم غير موجود أو خارج نطاق صلاحياتك.', 'class_group_not_found');

      await recordAuditLog(ctx.serviceClient || db, {
        actorId: ctx.profile.id,
        action: 'mcp_update_class_group',
        entityType: 'class_group',
        entityId: data.id,
        details: { updated_fields: Object.keys(updates).filter((k) => k !== 'updated_at') },
      });
      return toolSuccess({ updated: true, class_group: data });
    },
  },
];
