# DATABASE MIGRATION PLAN — Alnajaah 7.0

**Supabase:** znmlvcgtjnafnzditbhn — PostgreSQL 17.12  
**سجل الإنتاج:** 51 migration؛ آخرها `20261219101644` (فحص 2026-12-23، قراءة فقط).

## الترحيلات الثماني غير المطبقة ومراجعتها
1. **20261219153000_add_resumable_learning_assessments** — أعمدة context/duration/expiry لمحاولات التدريب وanswer_version/saved_at للإجابات؛ تغيير سياسات وامتيازات lesson_progress؛ RPCs بدء/حفظ/إنهاء المرحلة. أثر توافق: يلزم أن تستخدم الواجهة RPC بدلاً من الكتابة المباشرة.
2. **20261219202000_student_owned_class_groups** — تعديل class_groups وclass_group_members، backfill للمالك/الأدوار، إنشاء invites/join_requests/reports/activity_logs، قيود وفهارس وسياسات وRPCs متعددة. مخاطرها أعلى بسبب تغيير teacher_id/owner semantics وتحديث بيانات قائمة وقيود فريدة؛ افحص orphan/duplicate/ownership قبل التنفيذ.
3. **20261219215000_practice_question_generation_governance** — حقول حوكمة على practice_questions وجدول generation_runs وفهارس وسياسات وRPCs begin/attach/finish. افحص ربط الأسئلة الحالية وحدود الحصص.
4. **20261219221000_practice_question_review_editor** — RPCs إدارية لجلب/تحرير/اعتماد/رفض الأسئلة وتسجيل التعديلات في audit_logs؛ يلزم اختبار صلاحيات المسؤول الأعلى وبنية answer key.
5. **20261219223000_resumable_bem_exam_sessions** — duration_minutes على exam_papers وجدولا bem_exam_sessions وbem_exam_session_answers وفهارس وسياسات RLS وRPCs بدء/حفظ/تسليم؛ إضافة تراكمية مع قيد جلسة نشطة واحدة لكل تلميذ/ورقة.
6. **20261220190000_secure_practice_sessions_inventory_families** — حقول circuit breaker للمزودين؛ backfill لعائلات الأسئلة وبصماتها؛ جداول practice_question_families وpractice_sessions وpractice_session_questions وpractice_session_answers وstudent_question_exposures وpractice_lesson_inventory وpractice_inventory_jobs؛ تغييرات RLS وامتيازات الأسئلة/مفاتيح الإجابة وRPCs الجلسات والـleases. تغيير كبير عالي الحساسية؛ افحص بصمات التكرار والقيود والتزامن وصلاحيات القراءة.
7. **20261220230000_ai_provider_free_qualification** — حقول تأهيل الخطة المجانية والحصة وتواريخ التأهيل، trigger لإبطال الأهلية عند تغير إعداد المزود، وRPC لحجز quota. لا تصنف مزوداً healthy على أنه qualified_free دون دليل مجاني موثق.
8. **20261221090000_practice_inventory_review_lifecycle** — metadata المنهاج، ربط الأسئلة بمهام المخزون، جدول job_questions وworker_runs وdead_letters، triggers لمزامنة حالة المسودات، RPCs مراجعة/اعتماد/إعادة محاولة/metrics. يعتمد على 6 و7؛ ترتيب التنفيذ إلزامي.

## التوافق والاعتماديات
- 1 يغيّر الكتابة إلى lesson_progress؛ اختبر واجهة التعلم بعده.
- 2 يغيّر ملكية الأقسام ويحتوي backfill؛ افحص البيانات الحالية قبل القيود.
- 3 ثم 4 لحوكمة التوليد والمراجعة.
- 5 لجلسات BEM.
- 6 يغيّر RLS ويضيف جلسات ومخزون؛ اختبره مع practice-lab وlearning paths معاً.
- 7 يضيف أهلية المزود التي يعتمد عليها العامل.
- 8 يعتمد على 6 و7 ويكمل دورة العامل والمراجعة.

## حالة المخطط الفعلية
- 30 جدولاً عاماً. جداول التدريب القديمة موجودة، لكن أعمدة context/duration/expiry وanswer_version/saved_at غير موجودة.
- لا توجد جداول practice_sessions أو practice_session_questions أو practice_session_answers أو practice_question_families أو practice_lesson_inventory أو practice_inventory_jobs أو bem_exam_sessions أو practice_inventory_worker_runs.
- بيانات القراءة فقط: 9 مواد نشطة، 99 درساً، 84 منشوراً، امتحان واحد، 9 أسئلة منشورة.

## خطة التنفيذ الآمنة
1. dump كامل واختبار restore على قاعدة منفصلة.
2. مقارنة تاريخ migrations الـ51 مع كامل ملفات المستودع، بما فيها الملفات التاريخية المفقودة وأي drift.
3. تشغيل migrations بالترتيب على نسخة مستعادة/بيئة PostgreSQL 17؛ اختبار backfills والقيود والفهارس والسياسات ومدة الأقفال.
4. توثيق خطة rollback ثم تطبيق forward migrations فقط بعد نجاح كل البوابات.

لم تُطبق أي migration من الثماني على الإنتاج. لا db reset ولا db push أعمى ولا تعديل migration history لإسكات اختلاف التاريخ.