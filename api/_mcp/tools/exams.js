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

export const examTools = [
  {
    name: 'search_exam_papers',
    description: 'البحث في أرشيف امتحانات شهادة التعليم المتوسط (BEM) والاختبارات حسب السنة والمادة والدورة.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string' },
        year: { type: 'integer' },
        subject_id: { type: 'string' },
        session: { type: 'string', description: 'الدورة مثل: دورة جوان 2024' },
        exam_type: { type: 'string', description: 'مثل: bem أو mock' },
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
        .from('exam_papers')
        .select(
          'id, title, subject_id, year, session, exam_type, is_published, is_official, verification_status, duration_minutes, image_paths, solution_paths, created_at',
          { count: 'exact' }
        )
        .order('year', { ascending: false });

      const q = sanitizeSearch(args?.query);
      if (q) query = query.or(`title.ilike.%${q}%,session.ilike.%${q}%`);
      if (args?.year) query = query.eq('year', Number(args.year));
      if (args?.subject_id && isUuid(args.subject_id)) query = query.eq('subject_id', args.subject_id);
      if (args?.session) query = query.eq('session', String(args.session));
      if (args?.exam_type) query = query.eq('exam_type', String(args.exam_type));
      if (typeof args?.is_published === 'boolean') query = query.eq('is_published', args.is_published);

      const { data, count, error } = await query.range(offset, offset + limit - 1);
      if (error) return toolError(`تعذر البحث في الامتحانات: ${error.message}`, 'exam_search_failed');
      return toolSuccess({ total: count ?? 0, limit, offset, exam_papers: data || [] });
    },
  },
  {
    name: 'list_exam_papers',
    description: 'سرد امتحانات أرشيف BEM المتاحة.',
    inputSchema: {
      type: 'object',
      properties: {
        year: { type: 'integer' },
        subject_id: { type: 'string' },
        is_published: { type: 'boolean' },
        limit: { type: 'integer', default: 25, maximum: 100 },
        offset: { type: 'integer', default: 0 },
      },
    },
    async handler(ctx, args) {
      return examTools[0].handler(ctx, args);
    },
  },
  {
    name: 'get_exam_paper',
    description: 'عرض التفاصيل الكاملة لامتحان BEM بما في ذلك مسارات الموضوع والحل وحالة التحقق.',
    inputSchema: {
      type: 'object',
      properties: { exam_id: { type: 'string' } },
      required: ['exam_id'],
    },
    async handler(ctx, args) {
      if (!isUuid(args?.exam_id)) return toolError('معرف الامتحان غير صالح.', 'invalid_exam_id');
      const db = ctx.getScopedClient();
      const { data, error } = await db.from('exam_papers').select('*').eq('id', args.exam_id).maybeSingle();
      if (error) return toolError(`تعذر جلب الامتحان: ${error.message}`, 'exam_get_failed');
      if (!data) return toolError('الامتحان غير موجود.', 'exam_not_found');
      return toolSuccess({ exam_paper: data });
    },
  },
  {
    name: 'create_exam_paper',
    description: 'إضافة امتحان جديد إلى أرشيف BEM (للمسؤول الأعلى أو مدير المؤسسة).',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        subject_id: { type: 'string' },
        year: { type: 'integer' },
        session: { type: 'string', default: 'دورة جوان' },
        exam_type: { type: 'string', default: 'bem' },
        duration_minutes: { type: 'integer', default: 90 },
        source_label: { type: 'string' },
        source_url: { type: 'string' },
        license_note: { type: 'string' },
        is_official: { type: 'boolean', default: false },
        is_published: { type: 'boolean', default: false },
        idempotency_key: { type: 'string' },
      },
      required: ['title', 'subject_id', 'year'],
    },
    async handler(ctx, args) {
      const db = await ctx.assertSuperAdmin();
      const year = Number(args?.year);
      if (!args?.title || !isUuid(args?.subject_id) || !Number.isInteger(year) || year < 1990 || year > 2100) {
        return toolError('الحقول title و subject_id و year (1990-2100) مطلوبة ويجب أن تكون صالحة.', 'invalid_exam_input');
      }

      return withIdempotency(ctx, 'create_exam_paper', args, async () => {
        const payload = {
          title: String(args.title).trim(),
          subject_id: args.subject_id,
          year: Number(args.year),
          session: String(args.session || 'دورة جوان').trim(),
          exam_type: String(args.exam_type || 'bem').trim(),
          duration_minutes: Number.isFinite(Number(args.duration_minutes)) ? Number(args.duration_minutes) : 90,
          source_label: args.source_label ? String(args.source_label).trim() : null,
          source_url: args.source_url ? String(args.source_url).trim() : null,
          license_note: args.license_note ? String(args.license_note).trim() : null,
          is_official: Boolean(args.is_official),
          is_published: Boolean(args.is_published),
          verification_status: 'pending',
          image_paths: [],
          solution_paths: [],
          paper_sha256s: [],
          solution_sha256s: [],
          paper_sizes: [],
          solution_sizes: [],
          paper_page_counts: [],
          solution_page_counts: [],
        };

        const { data, error } = await db.from('exam_papers').insert(payload).select('*').single();
        if (error) return toolError(`فشل إضافة الامتحان: ${error.message}`, 'exam_create_failed');

        await recordAuditLog(db, {
          actorId: ctx.profile.id,
          action: 'mcp_create_exam_paper',
          entityType: 'exam_paper',
          entityId: data.id,
          details: { title: data.title, year: data.year, session: data.session },
        });
        return toolSuccess({ created: true, exam_paper: data });
      });
    },
  },
  {
    name: 'update_exam_paper',
    description: 'تعديل بيانات امتحان موجود في أرشيف BEM.',
    inputSchema: {
      type: 'object',
      properties: {
        exam_id: { type: 'string' },
        title: { type: 'string' },
        year: { type: 'integer' },
        session: { type: 'string' },
        exam_type: { type: 'string' },
        duration_minutes: { type: 'integer' },
        source_label: { type: 'string' },
        source_url: { type: 'string' },
        license_note: { type: 'string' },
        is_official: { type: 'boolean' },
      },
      required: ['exam_id'],
    },
    async handler(ctx, args) {
      const db = await ctx.assertSuperAdmin();
      if (!isUuid(args?.exam_id)) return toolError('معرف الامتحان غير صالح.', 'invalid_exam_id');
      const updates = {};
      for (const f of ['title', 'year', 'session', 'exam_type', 'duration_minutes', 'source_label', 'source_url', 'license_note', 'is_official']) {
        if (args[f] !== undefined) updates[f] = args[f];
      }
      if (!Object.keys(updates).length) return toolError('لا توجد حقول لتحديثها.', 'no_updates');

      const { data, error } = await db.from('exam_papers').update(updates).eq('id', args.exam_id).select('*').maybeSingle();
      if (error) return toolError(`تعذر تحديث الامتحان: ${error.message}`, 'exam_update_failed');
      if (!data) return toolError('الامتحان غير موجود.', 'exam_not_found');

      await recordAuditLog(db, {
        actorId: ctx.profile.id,
        action: 'mcp_update_exam_paper',
        entityType: 'exam_paper',
        entityId: data.id,
        details: { updated_fields: Object.keys(updates) },
      });
      return toolSuccess({ updated: true, exam_paper: data });
    },
  },
  {
    name: 'upload_exam_file',
    description: 'ربط أو رفع ملف موضوع الامتحان (PDF أو مسار تخزين في learning-assets) وتحديث بياناته.',
    inputSchema: {
      type: 'object',
      properties: {
        exam_id: { type: 'string' },
        storage_path: { type: 'string', description: 'مسار التخزين مثل papers/2024/math.pdf' },
        file_base64: { type: 'string', description: 'اختياري: محتوى PDF بصيغة base64 لرفعه إلى التخزين' },
        content_type: { type: 'string', default: 'application/pdf' },
        sha256: { type: 'string' },
        size_bytes: { type: 'integer' },
        page_count: { type: 'integer' },
      },
      required: ['exam_id', 'storage_path'],
    },
    async handler(ctx, args) {
      return attachExamAsset(ctx, args, 'paper');
    },
  },
  {
    name: 'upload_exam_solution',
    description: 'ربط أو رفع ملف الحل النموذجي للامتحان وتحديث بياناته.',
    inputSchema: {
      type: 'object',
      properties: {
        exam_id: { type: 'string' },
        storage_path: { type: 'string', description: 'مسار التخزين مثل solutions/2024/math.pdf' },
        file_base64: { type: 'string', description: 'اختياري: محتوى PDF بصيغة base64 لرفعه إلى التخزين' },
        content_type: { type: 'string', default: 'application/pdf' },
        sha256: { type: 'string' },
        size_bytes: { type: 'integer' },
        page_count: { type: 'integer' },
      },
      required: ['exam_id', 'storage_path'],
    },
    async handler(ctx, args) {
      return attachExamAsset(ctx, args, 'solution');
    },
  },
  {
    name: 'verify_exam_paper',
    description: 'تحديث حالة التحقق من صحة الامتحان (verified أو rejected) للمسؤول الأعلى.',
    inputSchema: {
      type: 'object',
      properties: {
        exam_id: { type: 'string' },
        status: { type: 'string', enum: ['verified', 'rejected', 'pending'] },
      },
      required: ['exam_id', 'status'],
    },
    async handler(ctx, args) {
      const db = await ctx.assertSuperAdmin();
      if (!isUuid(args?.exam_id)) return toolError('معرف الامتحان غير صالح.', 'invalid_exam_id');
      const status = String(args.status);
      const { data, error } = await db
        .from('exam_papers')
        .update({
          verification_status: status,
          verified_at: status === 'verified' ? new Date().toISOString() : null,
        })
        .eq('id', args.exam_id)
        .select('id, title, verification_status, verified_at')
        .maybeSingle();
      if (error) return toolError(`تعذر تحديث حالة التحقق: ${error.message}`, 'exam_verify_failed');
      if (!data) return toolError('الامتحان غير موجود.', 'exam_not_found');

      await recordAuditLog(db, {
        actorId: ctx.profile.id,
        action: 'mcp_verify_exam_paper',
        entityType: 'exam_paper',
        entityId: data.id,
        details: { verification_status: status },
      });
      return toolSuccess({ updated: true, exam_paper: data });
    },
  },
  {
    name: 'publish_exam_paper',
    description: 'نشر امتحان BEM أو إيقاف نشره.',
    inputSchema: {
      type: 'object',
      properties: {
        exam_id: { type: 'string' },
        is_published: { type: 'boolean', default: true },
      },
      required: ['exam_id'],
    },
    async handler(ctx, args) {
      const db = await ctx.assertSuperAdmin();
      if (!isUuid(args?.exam_id)) return toolError('معرف الامتحان غير صالح.', 'invalid_exam_id');
      const publish = args?.is_published !== false;
      const { data, error } = await db
        .from('exam_papers')
        .update({ is_published: publish })
        .eq('id', args.exam_id)
        .select('id, title, is_published')
        .maybeSingle();
      if (error) return toolError(`تعذر تحديث نشر الامتحان: ${error.message}`, 'exam_publish_failed');
      if (!data) return toolError('الامتحان غير موجود.', 'exam_not_found');

      await recordAuditLog(db, {
        actorId: ctx.profile.id,
        action: publish ? 'mcp_publish_exam_paper' : 'mcp_unpublish_exam_paper',
        entityType: 'exam_paper',
        entityId: data.id,
        details: { is_published: publish },
      });
      return toolSuccess({ updated: true, exam_paper: data });
    },
  },
  {
    name: 'delete_exam_paper',
    description: 'حذف امتحان من أرشيف BEM (للمسؤول الأعلى فقط مع تأكيد مستقل).',
    inputSchema: {
      type: 'object',
      properties: {
        exam_id: { type: 'string' },
        confirm: { type: 'boolean' },
        confirmation_phrase: { type: 'string' },
      },
      required: ['exam_id'],
    },
    async handler(ctx, args) {
      const db = await ctx.assertSuperAdmin();
      if (!isUuid(args?.exam_id)) return toolError('معرف الامتحان غير صالح.', 'invalid_exam_id');
      const { data: existing } = await db.from('exam_papers').select('id, title').eq('id', args.exam_id).maybeSingle();
      if (!existing) return toolError('الامتحان غير موجود.', 'exam_not_found');

      const gate = requireConfirmation(args, `حذف الامتحان "${existing.title}"`, `DELETE EXAM ${existing.id}`);
      if (gate) return gate;

      const { error } = await db.from('exam_papers').delete().eq('id', args.exam_id);
      if (error) return toolError(`فشل حذف الامتحان: ${error.message}`, 'exam_delete_failed');

      await recordAuditLog(db, {
        actorId: ctx.profile.id,
        action: 'mcp_delete_exam_paper',
        entityType: 'exam_paper',
        entityId: existing.id,
        details: { title: existing.title },
      });
      return toolSuccess({ deleted: true, exam_id: existing.id });
    },
  },
];

async function attachExamAsset(ctx, args, kind) {
  const db = await ctx.assertSuperAdmin();
  if (!isUuid(args?.exam_id)) return toolError('معرف الامتحان غير صالح.', 'invalid_exam_id');
  const storagePath = String(args?.storage_path || '').trim().replace(/^\/+/, '');
  const expectedPrefix = kind === 'paper' ? 'papers/' : 'solutions/';
  if (
    !storagePath.startsWith(expectedPrefix) ||
    storagePath.includes('..') ||
    storagePath.includes('\\') ||
    storagePath.includes('\0') ||
    !/\.(pdf|png|jpe?g|webp)$/i.test(storagePath)
  ) {
    return toolError(`يجب أن يبدأ المسار بـ ${expectedPrefix} وينتهي بـ pdf/png/jpg/webp دون '..'`, 'invalid_storage_path');
  }

  const { data: existing, error: fetchErr } = await db
    .from('exam_papers')
    .select('id, title, image_paths, solution_paths, paper_sha256s, solution_sha256s, paper_sizes, solution_sizes, paper_page_counts, solution_page_counts')
    .eq('id', args.exam_id)
    .maybeSingle();
  if (fetchErr || !existing) return toolError('الامتحان غير موجود.', 'exam_not_found');

  if (args.file_base64) {
    const buffer = Buffer.from(String(args.file_base64), 'base64');
    if (buffer.length > 20 * 1024 * 1024) {
      return toolError('حجم الملف يتجاوز الحد الأقصى (20 MB).', 'file_too_large');
    }
    const { error: uploadErr } = await db.storage.from('learning-assets').upload(storagePath, buffer, {
      contentType: String(args.content_type || 'application/pdf'),
      upsert: true,
    });
    if (uploadErr) return toolError(`فشل رفع الملف إلى التخزين: ${uploadErr.message}`, 'storage_upload_failed');
  }

  const updates = {};
  if (kind === 'paper') {
    updates.image_paths = Array.from(new Set([...(existing.image_paths || []), storagePath]));
    if (args.sha256) updates.paper_sha256s = [...(existing.paper_sha256s || []), String(args.sha256)];
    if (args.size_bytes) updates.paper_sizes = [...(existing.paper_sizes || []), Number(args.size_bytes)];
    if (args.page_count) updates.paper_page_counts = [...(existing.paper_page_counts || []), Number(args.page_count)];
  } else {
    updates.solution_paths = Array.from(new Set([...(existing.solution_paths || []), storagePath]));
    if (args.sha256) updates.solution_sha256s = [...(existing.solution_sha256s || []), String(args.sha256)];
    if (args.size_bytes) updates.solution_sizes = [...(existing.solution_sizes || []), Number(args.size_bytes)];
    if (args.page_count) updates.solution_page_counts = [...(existing.solution_page_counts || []), Number(args.page_count)];
  }

  const { data, error } = await db.from('exam_papers').update(updates).eq('id', existing.id).select('*').single();
  if (error) return toolError(`فشل ربط الملف بالامتحان: ${error.message}`, 'exam_asset_update_failed');

  await recordAuditLog(db, {
    actorId: ctx.profile.id,
    action: kind === 'paper' ? 'mcp_upload_exam_file' : 'mcp_upload_exam_solution',
    entityType: 'exam_paper',
    entityId: existing.id,
    details: { storage_path: storagePath },
  });
  return toolSuccess({ updated: true, exam_paper: data });
}
