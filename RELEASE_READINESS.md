# RELEASE READINESS — Alnajaah 7.0

**التاريخ:** 2026-12-23  
**الفرع:** feature/success-5-execution-baseline  
**Commit المختبر:** 491ab377eb03869f5bc1e289d78ffa30bd223f13

## القرار
**غير جاهز للإطلاق الإنتاجي.** تم إصلاح ثغرة اعتماد، نجح CI، وأصبحت معاينة Vercel READY، ونُشر كود العامل. لكن قاعدة الإنتاج لا تطابق مخطط الفرع، ولا توجد نسخة احتياطية مستعادة ومختبرة، وسر العامل غير متحقق.

## ما تحقق
- Vercel Preview: READY — `dpl_BJApHuYebHbRPV9eHQN7VCRcXVVz`، commit مطابق أعلاه.
- GitHub Actions run `51276510355` (#1063): success؛ validate وPostgreSQL 16 security وPostgreSQL 17 security كلها ناجحة.
- validate اجتاز npm audit بعد رفع mammoth إلى 1.12.3، فحوص JavaScript وTypeScript/Deno، smoke/browser tests، production build وapp shell.
- CI طبق migrations الثماني على fixtures معزولة واختبر RLS والجلسات والتزامن والمراجعة.
- Edge Function practice-inventory-worker منشورة ACTIVE version 1، لكنها غير مفعلة تشغيلياً حتى اكتمال المخطط والسر والجدولة.
- فحص ملفات المصدر المختارة لم يجد أنماط مفاتيح سرية شائعة؛ المفتاح في العميل Supabase publishable فقط.

## Supabase الإنتاجية
- ACTIVE_HEALTHY، PostgreSQL 17.12، 51 migration، آخرها `20261219101644`.
- migrations الثماني المطلوبة غير مطبقة. 30 جدولاً عاماً؛ جداول الجلسات والمخزون والعائلات وجلسات BEM وسجل العامل غير موجودة.
- 9 مواد نشطة، 99 درساً، 84 منشوراً، سجل امتحان واحد، 9 أسئلة منشورة.
- لم تُنفذ أي كتابة DDL/DML على الإنتاج.
- لم تنشأ نسخة backup ولم يختبر restore.

## العامل
- Edge Functions: username-register وusername-login وai-gateway وpractice-inventory-worker.
- العامل ACTIVE version 1؛ سر الاستدعاء `PRACTICE_WORKER_SECRET` غير قابل للتحقق/الضبط من الأدوات الحالية. لم تُفعّل workflows ولم يجر اختبار تكاملي حي مع Mock Provider.
- جدولة GitHub Actions موجودة (كل 15 دقيقة للعامل، وكل 6 ساعات للـenqueue) لكنها مشروطة بأسرار وأعلام تمكين.

## Vercel
- Production alias `alnajaah-git.vercel.app` ما زال على `dpl_ALtzSkKfPvME4Dk816L5jYiQVWPB`، main commit `b3ae17d9a3e92bf0751b9aa7ffa54cccc8321a0a`.
- Preview 491ab ليست Production.
- Vercel env inventory فارغ؛ العميل يستخدم URL ومفتاح publishable داخل المصدر. لا تضع service_role في العميل.

## شروط الإطلاق
- [ ] dump كامل واختبار استعادة ناجح على قاعدة منفصلة.
- [ ] مصالحة تاريخ 51 migration مع ملفات المستودع والاختلافات التاريخية.
- [ ] اختبار backfills والقيود والسياسات على PostgreSQL 17 ببيانات اختبار مماثلة.
- [ ] خطة rollback ثم تطبيق أمامي آمن على الإنتاج.
- [ ] ضبط سر العامل وGitHub Actions، ثم اختبار Mock Provider وتشغيل العامل دون مزود مدفوع.
- [ ] اختبار تفاعلي مصرح به لتسجيل الدخول والمواد والدروس والامتحانات والقسم وAI والتدريب والأدوار.
- [ ] Preview على آخر SHA ثم ترقية Production والتحقق من alias والبيانات.

لا يدمج PR #6 ولا ينشر Production قبل إغلاق هذه الشروط.