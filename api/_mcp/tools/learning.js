import { recordAuditLog } from '../audit.js';
import {
  clampLimit,
  clampOffset,
  isUuid,
  sanitizeSearch,
  toolError,
  toolSuccess,
  withIdempotency,
} from '../utils.js';

function resolveStudentTarget(ctx, requestedId) {
  if (ctx.profile.role === 'student') {
    if (requestedId && requestedId !== ctx.profile.id) {
      return { error: 'لا يمكن للتلميذ الاطلاع على تقدم أو نتائج تلميذ آخر.' };
    }
    return { studentId: ctx.profile.id };
  }
  const target = requestedId || ctx.profile.id;
  if (!isUuid(target)) return { error: 'معرف التلميذ غير صالح.' };
  return { studentId: target };
}

export const learningTools = [
  {
    name: 'get_student_progress',
    description: 'عرض تقدم التلميذ في الدروس المكتملة ومحاولات التدريب.',
    inputSchema: {
      type: 'object',
      properties: { student_id: { type: 'string' } },
    },
    async handler(ctx, args) {
      const resolved = resolveStudentTarget(ctx, args?.student_id);
      if (resolved.error) return toolError(resolved.error, 'forbidden_student_scope');
      const db = ctx.profile.role === 'super_admin' ? await ctx.assertSuperAdmin() : ctx.userClient;

      const [progressRes, attemptsRes] = await Promise.all([
        db
          .from('lesson_progress')
          .select('id, lesson_id, completed_at')
          .eq('student_id', resolved.studentId)
          .order('completed_at', { ascending: false })
          .limit(100),
        db
          .from('practice_attempts')
          .select('id, subject_id, lesson_id, score, max_score, status, completed_at, created_at')
          .eq('student_id', resolved.studentId)
          .order('created_at', { ascending: false })
          .limit(50),
      ]);

      return toolSuccess({
        student_id: resolved.studentId,
        completed_lessons_count: progressRes.data?.length || 0,
        completed_lessons: progressRes.data || [],
        recent_attempts: attemptsRes.data || [],
      });
    },
  },
  {
    name: 'get_student_mastery',
    description: 'عرض إتقان المهارات لدى التلميذ وتحديد المهارات المتقنة ونقاط الضعف.',
    inputSchema: {
      type: 'object',
      properties: {
        student_id: { type: 'string' },
        subject_id: { type: 'string' },
      },
    },
    async handler(ctx, args) {
      const resolved = resolveStudentTarget(ctx, args?.student_id);
      if (resolved.error) return toolError(resolved.error, 'forbidden_student_scope');
      const db = ctx.profile.role === 'super_admin' ? await ctx.assertSuperAdmin() : ctx.userClient;

      let query = db
        .from('student_skill_mastery')
        .select('*')
        .eq('student_id', resolved.studentId)
        .order('mastery_score', { ascending: true });
      if (args?.subject_id && isUuid(args.subject_id)) query = query.eq('subject_id', args.subject_id);

      const { data, error } = await query.limit(100);
      if (error) return toolError(`تعذر جلب إتقان المهارات: ${error.message}`, 'mastery_read_failed');
      const rows = data || [];
      const weakSkills = rows.filter((r) => Number(r.mastery_score) < 60);
      const masteredSkills = rows.filter((r) => Number(r.mastery_score) >= 80);

      return toolSuccess({
        student_id: resolved.studentId,
        total_skills: rows.length,
        mastered_count: masteredSkills.length,
        weak_count: weakSkills.length,
        weak_skills: weakSkills,
        skills: rows,
      });
    },
  },
  {
    name: 'get_class_performance',
    description: 'تحليل نتائج وأداء تلاميذ قسم دراسي واستخراج نقاط الضعف المتكررة.',
    inputSchema: {
      type: 'object',
      properties: { group_id: { type: 'string' } },
      required: ['group_id'],
    },
    async handler(ctx, args) {
      ctx.assertRoles(['super_admin', 'institution_admin', 'teacher']);
      if (!isUuid(args?.group_id)) return toolError('معرف القسم غير صالح.', 'invalid_group_id');
      const db = ctx.profile.role === 'super_admin' ? await ctx.assertSuperAdmin() : ctx.userClient;

      const { data: group } = await db.from('class_groups').select('*').eq('id', args.group_id).maybeSingle();
      if (!group) return toolError('القسم غير موجود أو خارج نطاق صلاحياتك.', 'group_not_found');

      const { data: members } = await db
        .from('class_group_members')
        .select('user_id, member_role')
        .eq('group_id', args.group_id)
        .eq('member_role', 'student');
      const studentIds = (members || []).map((m) => m.user_id);

      if (!studentIds.length) {
        return toolSuccess({ group, student_count: 0, mastery_summary: [], weak_skills: [] });
      }

      const { data: mastery } = await db
        .from('student_skill_mastery')
        .select('student_id, skill_code, skill_label, mastery_score, evidence_count, correct_count')
        .in('student_id', studentIds);

      const bySkill = new Map();
      for (const row of mastery || []) {
        const cur = bySkill.get(row.skill_code) || {
          skill_code: row.skill_code,
          skill_label: row.skill_label,
          scores: [],
        };
        cur.scores.push(Number(row.mastery_score));
        bySkill.set(row.skill_code, cur);
      }

      const summary = Array.from(bySkill.values()).map((item) => {
        const avg = item.scores.reduce((a, b) => a + b, 0) / item.scores.length;
        return {
          skill_code: item.skill_code,
          skill_label: item.skill_label,
          students_assessed: item.scores.length,
          average_mastery: Number(avg.toFixed(2)),
        };
      });
      summary.sort((a, b) => a.average_mastery - b.average_mastery);

      return toolSuccess({
        group: { id: group.id, name: group.name, grade: group.grade },
        student_count: studentIds.length,
        weak_skills: summary.filter((s) => s.average_mastery < 60),
        skills_summary: summary,
      });
    },
  },
  {
    name: 'get_learning_plan',
    description: 'عرض عناصر خطة التعلم الخاصة بتلميذ.',
    inputSchema: {
      type: 'object',
      properties: { student_id: { type: 'string' } },
    },
    async handler(ctx, args) {
      const resolved = resolveStudentTarget(ctx, args?.student_id);
      if (resolved.error) return toolError(resolved.error, 'forbidden_student_scope');
      const db = ctx.profile.role === 'super_admin' ? await ctx.assertSuperAdmin() : ctx.userClient;

      const { data, error } = await db
        .from('student_study_plan_items')
        .select('*')
        .eq('student_id', resolved.studentId)
        .order('priority', { ascending: true })
        .limit(50);
      if (error) return toolError(`تعذر جلب خطة التعلم: ${error.message}`, 'study_plan_read_failed');
      return toolSuccess({ student_id: resolved.studentId, items: data || [] });
    },
  },
  {
    name: 'create_learning_plan',
    description: 'إنشاء عنصر خطة تعلم مخصص لتلميذ بناءً على مهارة أو مادة.',
    inputSchema: {
      type: 'object',
      properties: {
        student_id: { type: 'string' },
        subject_id: { type: 'string' },
        skill_code: { type: 'string' },
        title: { type: 'string' },
        description: { type: 'string' },
        priority: { type: 'integer', default: 1 },
        due_at: { type: 'string' },
        idempotency_key: { type: 'string' },
      },
      required: ['subject_id', 'skill_code', 'title', 'description'],
    },
    async handler(ctx, args) {
      const resolved = resolveStudentTarget(ctx, args?.student_id);
      if (resolved.error) return toolError(resolved.error, 'forbidden_student_scope');
      const targetStudentId = resolved.studentId;
      if (!isUuid(targetStudentId) || !isUuid(args?.subject_id)) {
        return toolError('معرف التلميذ أو المادة غير صالح.', 'invalid_ids');
      }

      return withIdempotency(ctx, 'create_learning_plan', args, async () => {
        const db = ctx.profile.role === 'super_admin' ? await ctx.assertSuperAdmin() : ctx.userClient;
        const dueAt = args?.due_at || new Date(Date.now() + 7 * 86400_000).toISOString();
        const { data, error } = await db
          .from('student_study_plan_items')
          .insert({
            student_id: targetStudentId,
            subject_id: args.subject_id,
            skill_code: String(args.skill_code).trim(),
            title: String(args.title).trim(),
            description: String(args.description).trim(),
            priority: Number.isFinite(Number(args.priority)) ? Number(args.priority) : 1,
            status: 'pending',
            due_at: dueAt,
          })
          .select('*')
          .single();
        if (error) return toolError(`تعذر إنشاء خطة التعلم: ${error.message}`, 'study_plan_create_failed');

        await recordAuditLog(ctx.serviceClient || db, {
          actorId: ctx.profile.id,
          action: 'mcp_create_learning_plan',
          entityType: 'student_study_plan_item',
          entityId: data.id,
          details: { student_id: targetStudentId, skill_code: data.skill_code },
        });
        return toolSuccess({ created: true, item: data });
      });
    },
  },
  {
    name: 'get_practice_sessions',
    description: 'مراقبة وعرض جلسات التدريب للتلميذ أو على مستوى المنصة (للمسؤول الأعلى).',
    inputSchema: {
      type: 'object',
      properties: {
        student_id: { type: 'string' },
        status: { type: 'string' },
        limit: { type: 'integer', default: 25, maximum: 100 },
        offset: { type: 'integer', default: 0 },
      },
    },
    async handler(ctx, args) {
      const db = ctx.profile.role === 'super_admin' ? await ctx.assertSuperAdmin() : ctx.userClient;
      const limit = clampLimit(args?.limit, 25, 100);
      const offset = clampOffset(args?.offset);
      let query = db
        .from('practice_sessions')
        .select('*', { count: 'exact' })
        .order('created_at', { ascending: false });

      if (ctx.profile.role === 'student') {
        query = query.eq('student_id', ctx.profile.id);
      } else if (args?.student_id && isUuid(args.student_id)) {
        query = query.eq('student_id', args.student_id);
      }
      if (args?.status) query = query.eq('status', String(args.status));

      const { data, count, error } = await query.range(offset, offset + limit - 1);
      if (error) return toolError(`تعذر جلب جلسات التدريب: ${error.message}`, 'practice_sessions_failed');
      return toolSuccess({ total: count ?? 0, sessions: data || [] });
    },
  },
  {
    name: 'get_question_inventory',
    description: 'عرض حالة مخزون الأسئلة لكل درس وسياسة التوليد.',
    inputSchema: {
      type: 'object',
      properties: {
        subject_id: { type: 'string' },
        lesson_id: { type: 'string' },
        limit: { type: 'integer', default: 25, maximum: 100 },
        offset: { type: 'integer', default: 0 },
      },
    },
    async handler(ctx, args) {
      ctx.assertRoles(['super_admin', 'institution_admin', 'teacher']);
      const db = ctx.profile.role === 'super_admin' ? await ctx.assertSuperAdmin() : ctx.userClient;
      const limit = clampLimit(args?.limit, 25, 100);
      const offset = clampOffset(args?.offset);

      let query = db.from('practice_lesson_inventory').select('*', { count: 'exact' });
      if (args?.subject_id && isUuid(args.subject_id)) query = query.eq('subject_id', args.subject_id);
      if (args?.lesson_id && isUuid(args.lesson_id)) query = query.eq('lesson_id', args.lesson_id);

      const { data, count, error } = await query.range(offset, offset + limit - 1);
      if (error) return toolError(`تعذر جلب مخزون الأسئلة: ${error.message}`, 'inventory_read_failed');
      return toolSuccess({ total: count ?? 0, inventory: data || [] });
    },
  },
  {
    name: 'search_practice_questions',
    description: 'البحث في بنك الأسئلة التدريبية ومراجعة حالتها (draft / approved / rejected).',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string' },
        subject_id: { type: 'string' },
        lesson_id: { type: 'string' },
        status: { type: 'string' },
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
        .from('practice_questions')
        .select(
          'id, subject_id, lesson_id, skill_code, skill_label, difficulty, question_type, prompt, options, status, question_origin, created_at',
          { count: 'exact' }
        )
        .order('created_at', { ascending: false });

      const q = sanitizeSearch(args?.query);
      if (q) query = query.or(`prompt.ilike.%${q}%,skill_label.ilike.%${q}%`);
      if (args?.subject_id && isUuid(args.subject_id)) query = query.eq('subject_id', args.subject_id);
      if (args?.lesson_id && isUuid(args.lesson_id)) query = query.eq('lesson_id', args.lesson_id);
      if (args?.status) query = query.eq('status', String(args.status));

      const { data, count, error } = await query.range(offset, offset + limit - 1);
      if (error) return toolError(`تعذر البحث في الأسئلة: ${error.message}`, 'questions_search_failed');
      return toolSuccess({ total: count ?? 0, questions: data || [] });
    },
  },
  {
    name: 'review_practice_question',
    description: 'مراجعة سؤال تدريبي (اعتماد approved أو رفض rejected).',
    inputSchema: {
      type: 'object',
      properties: {
        question_id: { type: 'string' },
        decision: { type: 'string', enum: ['approved', 'rejected'] },
      },
      required: ['question_id', 'decision'],
    },
    async handler(ctx, args) {
      ctx.assertRoles(['super_admin', 'institution_admin', 'teacher']);
      if (!isUuid(args?.question_id)) return toolError('معرف السؤال غير صالح.', 'invalid_question_id');
      const db = ctx.profile.role === 'super_admin' ? await ctx.assertSuperAdmin() : ctx.userClient;

      const { data, error } = await db
        .from('practice_questions')
        .update({
          status: args.decision,
          reviewed_by: ctx.profile.id,
          reviewed_at: new Date().toISOString(),
        })
        .eq('id', args.question_id)
        .select('id, prompt, status, reviewed_by, reviewed_at')
        .maybeSingle();

      if (error) return toolError(`تعذر مراجعة السؤال: ${error.message}`, 'question_review_failed');
      if (!data) return toolError('السؤال غير موجود أو خارج نطاق صلاحياتك.', 'question_not_found');

      await recordAuditLog(ctx.serviceClient || db, {
        actorId: ctx.profile.id,
        action: 'mcp_review_practice_question',
        entityType: 'practice_question',
        entityId: data.id,
        details: { decision: args.decision },
      });
      return toolSuccess({ reviewed: true, question: data });
    },
  },
  {
    name: 'generate_class_report',
    description: 'توليد تقرير تحليلي شامل لأداء قسم دراسي مع توصيات تدخل تعليمي مبنية على البيانات.',
    inputSchema: {
      type: 'object',
      properties: { group_id: { type: 'string' } },
      required: ['group_id'],
    },
    async handler(ctx, args) {
      const perf = await learningTools[2].handler(ctx, args);
      if (perf.isError) return perf;
      const data = perf.structuredContent;
      const weak = data.weak_skills || [];
      const recommendations = weak.slice(0, 5).map((s) => ({
        skill_code: s.skill_code,
        skill_label: s.skill_label,
        average_mastery: s.average_mastery,
        recommended_action_ar: `تخصيص حصة دعم وتمارين إضافية لمهارة "${s.skill_label}" (المعدل الحالي ${s.average_mastery}%).`,
      }));
      return toolSuccess({
        ...data,
        recommendations,
        generated_at: new Date().toISOString(),
      });
    },
  },
];
