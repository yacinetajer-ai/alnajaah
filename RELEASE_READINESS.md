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

## ملحق 7.1 — 2026-12-24
- Production Supabase: طُبقت migrations الثماني المطلوبة بالترتيب، ثم إصلاح initial answer version. سجل Supabase إصدارات تشغيلية 20261224072652–20261224072707 و20261224072848؛ لا تطابق timestamps أسماء ملفات المصدر، ويجب حل هذه المصالحة قبل أي db push لاحق.
- جداول practice sessions / families / inventory / job questions / worker runs / dead letters / BEM sessions موجودة. RLS مفعّل على الجداول الحساسة.
- اختبارات rollback على الإنتاج: إنشاء جلسة طالب، عدم كشف الإجابة قبل التسليم، حفظ/تسليم؛ رفض optimistic-lock versions القديمة؛ اعتماد سؤال تجريبي وتحديث job إلى completed/accepted_count=1. لم تترك الاختبارات بيانات دائمة.
- البيانات: 9 مواد نشطة من أصل 13 سجلاً، 9 أسئلة منشورة مع مفاتيحها، 84 صف مخزون. لا درس واحد مستوفٍ لحقول توثيق المنهاج، لا مزود qualified_free، ولا امتحان BEM موثق منشور.
- العامل ACTIVE version 1 فقط؛ لم تضبط أسراره ولم تُفعّل جدولة GitHub Actions ولم يُشغّل مع Mock Provider.
- CI run 51536199704 (#1076) على 8235c868: success في validate وPostgreSQL 16 و17. Preview dpl_2q9F1z9zhEXq215mZUTX4jgdhBe8 READY ومطابق للرأس. تعذر فحصه تفاعلياً بواسطة المتصفح في هذه الجلسة.
- PR #6 مفتوح Draft. Production domain ما زال على النشر السابق. لا دمج ولا ترقية إنتاج.
- لا يوجد dump/restore مختبر؛ لم أوقف تنفيذ الترحيلات لهذا السبب بناءً على تفويض 7.1.

## 7.2 — بوابات الجاهزية بتاريخ 2026-12-24

- [x] استعادة ملفات SQL التاريخية الـ27 من سجل Supabase، مع تنقيح البريد الشخصي من ملف واحد.
- [ ] مصالحة timestamps الـ13 باستخدام Supabase CLI؛ workflow جاهز لكن أسرار الوصول الحالية غير مضبوطة في GitHub Actions.
- [x] PostgreSQL 16 و17 وMock Provider وDeno وPlaywright وbuild ناجحة في CI #1122.
- [x] اختبار RLS الأساسي لبنك الأسئلة ومفاتيح الإجابة، واختبار حفظ/تسليم متزامن واختبار lease fencing.
- [x] نشر نسخة worker v2؛ [ ] السر والجدولة والتشغيل الحقيقي غير مفعّلة.
- [ ] 0 دروس curriculum_verified؛ لا يوجد ترتيب رسمي موثق مؤهل للتوليد.
- [ ] 0 مزود AI مؤهل مجاناً؛ التوليد الخارجي متوقف fail-closed.
- [ ] لا يوجد PDF BEM رسمي موثق منشور.
- [ ] لا يوجد اختبار تفاعلي حقيقي بتسجيل دخول على Preview.
- [ ] Production لم يُرقَّ، وPR #6 يبقى Draft.

**القرار:** غير جاهز للإطلاق الإنتاجي. يمنع الدمج والنشر حتى إغلاق بوابات migration history والمنهاج ومزود AI والعامل والامتحانات والاختبار التفاعلي.