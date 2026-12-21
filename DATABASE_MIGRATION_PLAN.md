# Database migration plan — 2026-12-21

## الحالة الحية
المشروع `znmlvcgtjnafnzditbhn` نشط على PostgreSQL 17.12. سجل الإنتاج: 51 migration، آخرها `20261219101644`.

## ترحيلات الفرع غير الموجودة في سجل الإنتاج
1. `20261219153000_add_resumable_learning_assessments`
2. `20261219202000_student_owned_class_groups`
3. `20261219215000_practice_question_generation_governance`
4. `20261219221000_practice_question_review_editor`
5. `20261219223000_resumable_bem_exam_sessions`
6. `20261220190000_secure_practice_sessions_inventory_families`
7. `20261220230000_ai_provider_free_qualification`
8. `20261221090000_practice_inventory_review_lifecycle`

## التحقق الاختباري
CI run `50772375695` نجح على PostgreSQL 16 و17، وطبّق هذه الترحيلات بالترتيب على fixture اختباري معزول، ثم شغّل اختبارات RLS والجلسات والتزامن والمخزون والمراجعة. هذا ليس تطبيقاً على الإنتاج.

## فجوة الإنتاج
الاستعلام الحي لم يجد جداول `practice_sessions` و`practice_session_questions` و`practice_lesson_inventory` و`practice_inventory_jobs` و`practice_question_families` و`practice_inventory_job_questions`؛ الموجود من مجموعة الفحص هو `practice_answer_keys` فقط.

## خطة آمنة
1. أخذ dump كامل باستخدام أداة موثوقة واختبار استعادته على قاعدة منفصلة.
2. جرد كل ملفات migrations المحلية ومقارنتها بالـ51 المطبقة، بما فيها الاختلافات التاريخية والملفات المفقودة.
3. لا تستخدم `supabase db push` أو `db reset` أو تعديل migration history لتجاوز الفجوة.
4. جهّز baseline موثقاً من مخطط الإنتاج أو خطة ترحيل أمامية reconciled، ثم اختبرها على نسخة مستعادة من بيانات الإنتاج بعد إخفاء/تنقية البيانات الحساسة.
5. افحص كل ترحيل من حيث القيود والفهارس والقفل ومدة التنفيذ والتوافق الرجعي.
6. نفّذ الترحيلات على الإنتاج فقط بعد نجاح الاستعادة والاختبارات ووجود نافذة صيانة وخطة rollback عملية.
7. بعد التطبيق، أعد فحص الجداول والأعمدة والوظائف وعدد السجلات ثم اختبر التطبيق.

**لم تُنفذ أي كتابة على قاعدة الإنتاج في تدقيق 2026-12-21.**