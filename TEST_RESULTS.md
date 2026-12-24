# TEST RESULTS — Alnajaah 7.0

**Commit المختبر:** 491ab377eb03869f5bc1e289d78ffa30bd223f13  
**GitHub Actions:** [51276510355](https://github.com/yacinetajer-ai/alnajaah/actions/runs/51276510355) — **success**  
**Vercel Preview:** [READY](https://alnajaah-kz8rsvmcn-yacinetajer-8675.vercel.app) — `dpl_BJApHuYebHbRPV9eHQN7VCRcXVVz`

## CI jobs
- validate: success — npm ci، npm audit (بعد تحديث mammoth 1.12.3)، JavaScript syntax، TypeScript للعامل، Deno type-check، smoke tests، Browser integration tests، production build، app shell verification.
- PostgreSQL 16 security: success — تطبيق migrations الثماني على fixture معزول، ثم اختبارات RLS وملكية الجلسات والتخصيص والتزامن وحصص المزودين ودورة مراجعة الأسئلة.
- PostgreSQL 17 security: success — النطاق نفسه على PostgreSQL 17.

## Vercel build
- Vite build ناجح على commit 491ab.
- أرقام build/SEO: 9 مواد، 78 درساً منشوراً، 78 صفحة درس، 0 صفحات PDF امتحان مفهرسة، 93 sitemap URLs.
- يوجد تحذير bundle لحجم chunk يتجاوز 500KB، لكنه لم يمنع البناء.

## فحص الإنتاج (قراءة فقط)
- Supabase ACTIVE_HEALTHY، PostgreSQL 17.12، 51 migration، آخرها 20261219101644.
- 30 جدولاً عاماً؛ migrations الثماني غير مطبقة، وجداول الجلسات/المخزون/العامل غير موجودة.
- 9 مواد نشطة، 99 درساً، 84 منشوراً، امتحان واحد، 9 أسئلة منشورة.
- Edge Functions المنشورة: username-register وusername-login وai-gateway وpractice-inventory-worker (version 1).
- لا توجد نسخة backup أو restore مختبرة.

## حدود الاختبار
- CI استخدم fixture اختبارياً، وليس نسخة مستعادة من بيانات الإنتاج.
- لم يجر تسجيل دخول حقيقي أو اختبار صلاحيات الطالب/الأستاذ/المسؤول الأعلى لغياب حسابات اختبار مصرح بها ومخطط متوافق.
- لم يجر إرسال سؤال حي إلى AI أو تشغيل العامل مع Mock Provider؛ لم تستهلك أي حصة حقيقية.
- قارئ الويب لم يتمكن من فتح نطاق المعاينة في هذه الجولة؛ حالة READY وCI لا يثبتان اختباراً تفاعلياً كاملاً.
- لم تطبق أي migrations على الإنتاج، ولم يفعّل العامل، ولم يتغير alias الإنتاجي.

## تحديث 7.1 — 2026-12-24
**رأس الفرع:** 8235c8680855dd212433b011c04541fb0ee5fe5b  
**CI:** run 51536199704 (#1076) — success في validate وPostgreSQL 16 وPostgreSQL 17.  
**Preview:** dpl_2q9F1z9zhEXq215mZUTX4jgdhBe8 READY على SHA مطابق.

اختبارات قاعدة الإنتاج ضمن معاملات ROLLBACK:
- start_practice_session أعاد سؤالاً واحداً من الدرس المحدد دون correct_answer.
- save_practice_session_answer حفظ الإصدار الأول 1، ثم submit_practice_session أعاد submitted.
- بعد إصلاح initial version: expected_version=99 في أول كتابة رُفض، expected_version=0 قُبل، وإعادة الكتابة بـ0 بعد الحفظ رُفضت بتعارض 40001.
- admin_review_practice_questions اعتمد سؤال اختبار واحداً؛ trigger حدّث job إلى completed وaccepted_count=1.
- امتيازات RPC تحققت: لا anon على وظائف الجلسات/العامل؛ جلسات الطالب authenticated؛ enqueue/claim/complete/quota لـservice_role.

حدود الاختبار: لم يُختبر ضغط متزامن متعدد الاتصالات على الإنتاج، ولم تُجر اختبارات RLS لكل الأدوار في جلسة تفاعلية، ولم يُشغّل العامل أو أي مزود AI، ولم يُفتح Preview تفاعلياً عبر قارئ الويب. لم تُستهلك حصص مزودين.

## 2026-12-24 — نتائج اختبارات الإصدار 7.2

| الاختبار | النتيجة | الدليل |
|---|---|---|
| PostgreSQL 16 | ناجح | CI #1122 job `PostgreSQL 16 security` |
| PostgreSQL 17 | ناجح | CI #1122 job `PostgreSQL 17 security` |
| TypeScript/Deno worker | ناجح | CI #1122 `deno check` |
| npm audit / build | ناجح | CI #1122 validate |
| Mock Provider | ناجح | CI #1122 smoke tests؛ نجاح JSON المتداخل، malformed/empty، HTTP 429/500/503، transport failure، timeout، Gemini envelope |
| حفظ أول إجابة بإصدار مزيف | ناجح | PostgreSQL security regression test |
| تسليم جلسة متزامن | ناجح | PostgreSQL concurrency test؛ نتيجتان تعيدان attempt واحداً |
| Idempotency وlease fencing | ناجح | PostgreSQL lifecycle test؛ stale token لا يكتب ولا يكمل المهمة |
| RLS إنتاجي | ناجح للمسارات المفحوصة | الطالب 0 سؤال؛ الأستاذ/المسؤول 9؛ answer_keys غير قابل للقراءة |
| Preview routes | ناجح لرد HTTP shell | ستة مسارات HTTP 200 وRTL |
| PDF worker asset | ناجح كتحميل asset | worker chunk و`.mjs` HTTP 200 |

لم يُختبر تسجيل دخول حقيقي على Preview لعدم وجود حساب اختبار مصرح به، ولم يُختبر عرض PDF فعلي لعدم وجود ملف امتحان موثوق، ولم يُشغّل العامل أو أي مزود AI خارجي. اختبارات التزامن لا تغطي بعد اختبار ضغط شامل لجميع عمليات المخزون.