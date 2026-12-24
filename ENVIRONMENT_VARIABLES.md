# ENVIRONMENT VARIABLES — Alnajaah 7.0

لا تضع أي قيمة سرية في هذا الملف أو GitHub أو المحادثة. جرد الأسماء والحالة بتاريخ 2026-12-23.

## Vercel
- فحص إعدادات المشروع أعاد envs فارغة وhiddenProductionEnvCount=0.
- العميل في src/main.js يحتوي Supabase URL ومفتاحاً من نوع sb_publishable_. هذا مفتاح عميل عام وليس service_role؛ لا تضع أسراراً في VITE_* أو bundle.

## Supabase Edge Function: practice-inventory-worker
- الدالة منشورة ACTIVE version 1.
- SUPABASE_URL — إعداد خادمي.
- SUPABASE_SERVICE_ROLE_KEY — سر خادمي فقط، لا يضاف إلى أي متغير عميل.
- PRACTICE_WORKER_SECRET — سر استدعاء مستقل وعالي العشوائية؛ لم نستطع التحقق من وجوده أو ضبطه من الأدوات الحالية. الدالة لا ينبغي تشغيلها قبل ضبطه.

## GitHub Actions — worker كل 15 دقيقة
- Repository variable: PRACTICE_INVENTORY_WORKER_ENABLED=true.
- Repository secrets: PRACTICE_WORKER_URL (HTTPS فقط)، PRACTICE_WORKER_SECRET.
- لم نتحقق من هذه الأسرار أو نفعّل workflow.

## GitHub Actions — enqueue كل 6 ساعات
- Repository variable: PRACTICE_INVENTORY_SCHEDULER_ENABLED=true.
- Repository secrets: SUPABASE_TEST_URL وSUPABASE_TEST_SERVICE_ROLE_KEY لقاعدة اختبار معزولة فقط. لا تستخدم بيانات اعتماد الإنتاج.

وجود workflows أو نشر Edge Function لا يثبت ضبط المتغيرات أو الأسرار؛ حالتها غير متحققة في هذه الجولة.

## تحديث 7.1 — 2026-12-24
- تم التحقق مجدداً من أن قائمة Vercel envs فارغة (envs=[] وhiddenProductionEnvCount=0).
- Edge Function practice-inventory-worker موجودة ACTIVE version 1، لكن وجودها لا يعني تشغيلها.
- لا توجد أدلة من الأدوات على ضبط PRACTICE_WORKER_SECRET أو SUPABASE_SERVICE_ROLE_KEY أو GitHub worker secrets/variables. لا تشغّل العامل قبل ضبطها محلياً في لوحات الإدارة، دون كشف القيم.
- 0 مزودين مؤهلين حالياً للاستخدام المجاني، لذلك يجب أن يبقى التوليد متوقفاً fail-closed.
