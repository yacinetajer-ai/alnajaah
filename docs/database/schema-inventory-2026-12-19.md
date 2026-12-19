# جرد المخطط الحي — النجاح / Supabase — 2026-12-19

> هذا الجرد قراءة فقط من قاعدة الإنتاج znmlvcgtjnafnzditbhn في 2026-12-19. لا يمثل baseline لإعادة البناء ولا يجيز إعادة تشغيل الترحيلات.

## ملخص المخطط

| العنصر | العدد الحي |
|---|---:|
| جداول public | 30 |
| أعمدة public | 274 |
| قيود | 141 |
| فهارس | 93 |
| سياسات RLS | 57 |
| جداول RLS مفعّل عليها | 30 / 30 |
| دوال public | 35 |
| دوال SECURITY DEFINER | 35 |
| مشغلات public | 1 |

## جداول public وأعداد الأعمدة

ai_conversation_messages (6)، ai_conversations (5)، ai_provider_configs (18)، ai_user_provider_keys (10)، announcements (7)، audit_logs (7)، class_group_members (4)، class_groups (11)، class_messages (8)، contact_channels (8)، enrollments (4)، exam_papers (23)، favorites (5)، institutions (8)، lesson_progress (4)، lessons (18)، platform_settings (5)، platform_usage_events (6)، practice_answer_keys (6)، practice_attempt_answers (10)، practice_attempts (12)، practice_questions (18)، profiles (9)، review_cards (13)، role_permissions (4)، student_review_schedule (9)، student_skill_mastery (10)، student_study_plan_items (12)، subjects (5)، user_notifications (9).

## مخطط التقييم الحالي

### practice_attempts
- id uuid (PK)
- student_id uuid (FK إلى auth.users)
- mode text مع القيم practice, diagnostic, bem_simulation
- status text مع القيم in_progress, submitted, needs_review
- total_questions, objective_questions, correct_count, pending_review_count
- score numeric(5,2)
- started_at, submitted_at, created_at
- لا يوجد حالياً context يربط المحاولة بمرحلة تعلم أو امتحان، ولا expires_at أو duration_seconds.

### practice_attempt_answers
- id uuid (PK)، attempt_id uuid (FK)، question_id uuid (FK)
- response jsonb قابل لـNULL، is_correct boolean قابل لـNULL، points numeric قابل لـNULL
- feedback, answered_at, reviewed_by, reviewed_at
- قيد فريد على (attempt_id, question_id).
- لا يوجد حالياً answer_version أو saved_at؛ لا توجد آلية تعارض حفظ متزامن.

### practice_questions وpractice_answer_keys
- السؤال يرتبط بمادة ودرس ومهارة وصعوبة ونوع ومصدر وحالة مراجعة.
- مفتاح الإجابة في جدول منفصل practice_answer_keys، وصلاحية SELECT ممنوعة عن anon وauthenticated.
- لا يستطيع المتصفح قراءة مفاتيح الإجابات مباشرة؛ التصحيح الحالي عبر RPC خادمي.

### السياسات والصلاحيات الحالية
- practice_attempts_read_own يسمح للتلميذ بقراءة محاولاته، ويسمح للمراجع المخول وفق can_review_student_practice بالوصول إلى النطاق المصرح به.
- practice_answers_read_own يربط قراءة الإجابات بملكية المحاولة أو صلاحية المراجعة.
- لا توجد سياسات كتابة مباشرة على محاولات التلميذ؛ إدراج وتعديل الإجابات يتمان عبر دوال SECURITY DEFINER.
- فحص has_table_privilege أكد أن anon وauthenticated لا يملكان INSERT/UPDATE/DELETE على practice_attempts أو practice_attempt_answers، ولا أي صلاحية على practice_answer_keys.
- لكنه كشف بقاء صلاحيات TRUNCATE, REFERENCES, TRIGGER على جدولي المحاولات والإجابات للأدوار anon وauthenticated. هذه الصلاحيات لا تحكمها RLS. أضيف سحبها إلى ترحيل الحفظ الجديد المقترح؛ لم يطبق السحب على الإنتاج.

## محتوى الأسئلة والامتحانات وقت الجرد

| المادة | Draft | Review | Published | Rejected |
|---|---:|---:|---:|---:|
| اللغة العربية | 1 | 0 | 0 | 0 |
| الرياضيات | 1 | 0 | 0 | 0 |
| اللغة الفرنسية | 1 | 0 | 0 | 0 |
| اللغة الإنجليزية | 1 | 0 | 0 | 0 |
| علوم الطبيعة والحياة | 1 | 0 | 0 | 0 |
| العلوم الفيزيائية والتكنولوجيا | 1 | 0 | 0 | 0 |
| التاريخ والجغرافيا | 1 | 0 | 0 | 0 |
| التربية الإسلامية | 1 | 0 | 0 | 0 |
| التربية المدنية | 1 | 0 | 0 | 0 |
| **المجموع** | **9** | **0** | **0** | **0** |

exam_papers: سجل واحد، pending واحد، رسمي صفر، منشور صفر.

## حدود هذا الجرد
- لم يُصدّر هذا الجرد تعريفات كل الأعمدة والقيود والفهارس والسياسات والدوال إلى baseline SQL كامل؛ الجداول أعلاه مع عدد الأعمدة وقيود التقييم والصلاحيات المهمة تمثل الجزء الذي استُخرج وفُحص في هذه الجولة.
- يلزم استخراج dump مخطط كامل من بيئة منفصلة/نسخة احتياطية موثوقة، ثم مقارنته بالملفات المحلية قبل اعتماد baseline.
- لا تشغّل db push أو db reset ولا تعدّل schema_migrations بناءً على هذا التقرير.
