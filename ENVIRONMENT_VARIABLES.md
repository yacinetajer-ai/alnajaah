# Environment variables — inventory only

لا يحتوي هذا الملف على قيم أو أسرار. اضبط القيم من لوحات الخدمة أو مخزن الأسرار فقط.

## Supabase Edge Function: practice-inventory-worker
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY` — سر خادمي فقط، لا يضاف إلى أي متغير عميل أو `VITE_*`.
- `PRACTICE_WORKER_SECRET` — سر استدعاء مستقل وعالي العشوائية.

## GitHub Actions: practice-inventory-worker.yml
- Repository variable: `PRACTICE_INVENTORY_WORKER_ENABLED` (يظل false/غير مضبوط حتى اكتمال الترحيلات ونشر العامل).
- Repository secrets: `PRACTICE_WORKER_URL` (HTTPS فقط)، `PRACTICE_WORKER_SECRET`.

## GitHub Actions: practice-inventory-scheduler.yml
- Repository variable: `PRACTICE_INVENTORY_SCHEDULER_ENABLED`.
- Repository secrets: `SUPABASE_TEST_URL` و`SUPABASE_TEST_SERVICE_ROLE_KEY` لقاعدة اختبار معزولة فقط. لا تستخدم بيانات اعتماد الإنتاج لهذا الـworkflow.

## Vercel
راجع أسماء متغيرات الواجهة والخادم الموجودة في إعدادات المشروع وقارنها بملفات التطبيق دون طباعة القيم. لا تنشئ أو تعدل متغيرات Vercel في هذه الجولة.