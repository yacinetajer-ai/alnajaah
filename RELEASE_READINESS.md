# RELEASE READINESS — Alnajaah 7.0

**التاريخ:** 2026-12-23  
**الفرع:** feature/success-5-execution-baseline  
**Commit المعاينة:** 9ddf61c9a6c0816e2956d1ea8b6051a497b79d60

## القرار
**غير جاهز للإطلاق الإنتاجي.** المعاينة READY وCI ناجح، لكن قاعدة الإنتاج لا تطابق مخطط الفرع، ولا توجد نسخة احتياطية قابلة للاستعادة تم اختبارها، والعامل الخلفي غير منشور.

## ما تحقق
- Preview: READY — `dpl_GEdta2DNU2GwyEYCQ6XU5Ye5p5VK`، SHA مطابق.
- CI run `50791894663`: success؛ validate وPostgreSQL 16 و17 security كلها ناجحة.
- CI غطى build وsmoke وbrowser tests وTypeScript/Deno، وتطبيق migrations الثماني على fixture معزول واختبارات RLS والجلسات والتزامن والمراجعة.
- مسح ملفات المصدر المختارة لم يجد أنماط مفاتيح سرية شائعة؛ مفتاح العميل Supabase publishable فقط.

## Supabase الإنتاجية
- ACTIVE_HEALTHY، PostgreSQL 17.12، 51 migration، آخرها `20261219101644`.
- migrations الثماني المطلوبة غير مطبقة. 30 جدولاً عاماً؛ جداول الجلسات والمخزون والعائلات والعامل وجلسات BEM غير موجودة.
- 9 مواد نشطة، 99 درساً، 84 منشوراً، سجل امتحان واحد، 9 أسئلة منشورة.
- لم تُنفذ أي كتابة DDL/DML على الإنتاج.
- لم تنشأ نسخة احتياطية ولم يختبر restore.

## العامل
- Edge Functions: username-register وusername-login وai-gateway فقط.
- practice-inventory-worker غير منشور؛ أسرار Supabase/GitHub غير قابلة للتحقق من الأدوات الحالية.
- جدولة GitHub Actions موجودة (كل 15 دقيقة للعامل، وكل 6 ساعات لإضافة المهام) لكنها مشروطة بأسرار وأعلام تمكين.

## Vercel
- Production alias `alnajaah-git.vercel.app` ما زال على `dpl_ALtzSkKfPvME4Dk816L5jYiQVWPB`، main commit `b3ae17d9a3e92bf0751b9aa7ffa54cccc8321a0a`.
- Preview 9dd ليست Production.
- Vercel env inventory فارغ؛ العميل يستخدم URL ومفتاح publishable داخل المصدر. لا تضع service_role في العميل.

## شروط الإطلاق
- [ ] dump كامل واختبار استعادة ناجح على قاعدة منفصلة.
- [ ] مصالحة تاريخ 51 migration مع ملفات المستودع والاختلافات التاريخية.
- [ ] اختبار backfills والقيود والسياسات على PostgreSQL 17 ببيانات اختبار مماثلة.
- [ ] خطة rollback ثم تطبيق أمامي آمن على الإنتاج.
- [ ] نشر العامل وضبط سره وإعداد GitHub Actions.
- [ ] اختبار Mock Provider ثم اختبارات تفاعلية مصرح بها لتسجيل الدخول والدروس والامتحانات والقسم وAI والتدريب والأدوار.
- [ ] Preview على آخر SHA ثم ترقية Production والتحقق من alias والبيانات.

لا يدمج PR #6 ولا ينشر Production قبل إغلاق هذه الشروط.