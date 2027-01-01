# Alnajaah Ultimate 2.1 — Security & Readiness Report

**تاريخ الفحص:** 2027-01-01  
**Repository:** yacinetajer-ai/alnajaah  
**PR:** #8 — Open / Draft / not merged  
**Branch:** feature/alnajaah-ultimate-2.0  
**Head SHA at inspection:** 9b786727ca3ac737f7385a8813e922ac52c36a4a  
**Production changes during this task:** none  
**Production deployment during this task:** none

> هذا التقرير يميّز بين الملاحظات الحية للقراءة فقط، وأدلة CI، ومراجعة المصدر، والعناصر غير المتحقق منها. ليس إعلاناً باجتياز كل بوابات الإطلاق.

## 1. Executive result

- PR #8 مفتوح وDraft وغير مدمج. Head يطابق SHA أعلاه.
- آخر تشغيل PR تم فحصه هو GitHub Actions run 53157854118 (run 1147). انتهت وظائفه الثلاث بنجاح: validate وPostgreSQL 17 security وPostgreSQL 16 security.
- وظيفة Validate شغّلت 40 اختبار Playwright للمتصفح؛ نجحت كلها دون فشل.
- وظيفتا PostgreSQL 16 و17 نفذتا اختبارات الأمان والتزامن ومخزون الأسئلة في قواعد اختبار محلية معزولة، وانتهتا بنجاح.
- يوجد Vercel Preview لهذا الفرع والرأس الحالي، وحالته READY:
  https://alnajaah-879soe17j-yacinetajer-8675.vercel.app
  هدف النشر Preview وليس Production. لم تتم ترقية أي نشر إلى Production.
- Workflow سجل الترحيلات في PR #8 أصبح للقراءة فقط، وأضيف اختبار مصدر يمنع إعادة إدخال migration repair أو db push أو db reset إليه.

## 2. PR and CI evidence

| Item | Observed result |
|---|---|
| PR #8 | Open, Draft, not merged |
| Head branch | feature/alnajaah-ultimate-2.0 |
| Head SHA | 9b786727ca3ac737f7385a8813e922ac52c36a4a |
| GitHub Actions run | https://github.com/yacinetajer-ai/alnajaah/actions/runs/53157854118 |
| Validate job | Success |
| PostgreSQL 16 security job | Success |
| PostgreSQL 17 security job | Success |
| Browser integration | 40 passed, 0 failed |
| Production build and app-shell checks | Passed in Validate |
| Vercel branch Preview | READY |
| Production promotion | Not performed |

سجلات الوظائف تبين أن GitHub Actions اختبر PR merge ref:
f6753f48c48c7b0d27b83f7dc43534193adbfeb4
وهو يجمع PR head مع الفرع الأساسي. لذلك هذه نتيجة لاختبار مرشح الدمج، وليست تشغيل push منفصلاً على head وحده.

تحذيرات غير مانعة ظهرت في سجل المتصفح والبناء:
- اكتشاف أكثر من GoTrueClient في سياق متصفح واحد. التحذير غير فاشل، لكن يستحسن توحيد تهيئة العميل.
- Playwright يمنع تسجيل Service Worker داخل بيئة الاختبار؛ لا يثبت ذلك وجود عطل في Service Worker الإنتاج.
- تحذيرات إهمال من Node وبعض التبعيات، دون فشل في البناء أو الاختبارات.

## 3. Database security inventory — read-only

الأعداد التالية مستخرجة من PostgreSQL catalogs ومن موجز Supabase Security Issues. لم تُنفذ أي كتابة على قاعدة البيانات.

| Metric | Current observed count |
|---|---:|
| Public SECURITY DEFINER functions | 96 |
| SECURITY DEFINER executable by anon | 6 |
| SECURITY DEFINER executable by authenticated | 70 |
| Public-schema RLS policies | 60 |
| Public tables with RLS enabled | 47 |
| Public tables with RLS disabled | 0 |

تحذيرات Supabase الحالية:
- anon_security_definer_function_executable: warning، عدد 6.
- authenticated_security_definer_function_executable: warning، عدد 70.
- auth_leaked_password_protection: warning، عدد 1.

هذه التحذيرات لا تثبت وحدها وجود ثغرة قابلة للاستغلال. قد تكون دالة SECURITY DEFINER قابلة للاستدعاء من مستخدم مصادق عليه بشكل مقصود، بشرط أن تتحقق داخلياً من الهوية والدور والنطاق.

### 3.1 Semantic source review performed

تم استعلام تعريفات الدوال الحية وبيانات صلاحياتها، ثم فحص تعريفات عدد من الدوال الحساسة فعلياً، منها:

- admin_set_profile: تتحقق من super-admin، وتتحقق من الأدوار المسموحة، وتحمي هوية root super-admin، وتسجل حدث تدقيق. لا يوجد رفض صريح مبكر لقيمة role تساوي NULL؛ لكن قيود عمود profiles.role يجب أن تدخل في إثبات حالات الحواف. لم يتم إجراء أي تغيير.
- admin_verify_bem_exam وadmin_reject_bem_exam: تتطلبان صلاحية super-admin وتتحققان من هوية الامتحان وحالته قبل تعديل التوثيق.
- admin_set_bem_exam_duration: تتطلب super-admin نشطاً وتحصر التعديل في امتحان BEM منشور وموثق، وتحد المدة بين 30 و240 دقيقة.
- admin_update_practice_lesson_inventory_policy وadmin_retry_practice_inventory_job: تتطلبان super-admin نشطاً وتتحققان من حالة السياسة أو المهمة.
- admin_review_practice_questions وadmin_get_practice_question_for_review وget_practice_questions_review_queue: تستخدم can_review_practice_lesson لتحديد الوصول؛ وتسمح هذه الدالة بـ super-admin نشط أو أستاذ له مجموعة تدريس نشطة في المؤسسة نفسها وبنطاق المادة.
- review_practice_answer: تتحقق من دور المراجع، وتتحقق من تعيين الأستاذ للتلميذ أو انتماء مسؤول المؤسسة إلى المؤسسة نفسها قبل التصحيح.
- review_class_group_join_request: تتحقق من can_assist_class_group وحالة الطلب وأهلية صاحب الطلب ضمن مؤسسة المجموعة قبل القبول.
- can_manage_class_group وcan_review_student_practice: تتحققان من نشاط الحساب والدور والمؤسسة والعضوية ونطاق التلميذ.
- get_admin_usage_metrics وget_practice_factory_admin_metrics وget_practice_inventory_dashboard: تشترط حساب super-admin نشطاً قبل إرجاع بيانات الإدارة.
- دوال AI Vault التي تمت مراجعتها مقيدة بدور service_role؛ لم يتم استعلام قيم الأسرار أو طباعتها.

الدوال التي تمت مراجعتها لديها search_path صريح. وتظهر إعدادات مختلفة مثل pg_catalog, public, pg_temp أو pg_catalog, vault أو public. هذه نقطة إيجابية، لكنها لا تعني اكتمال مراجعة كل تعريفات الدوال الـ96 سطراً بسطر.

### 3.2 Anonymous execution warning triage

من بين الدوال الست التي يعرضها التحذير:
- دوال الهوية الحالية: current_institution_id() وcurrent_profile_role() وis_super_admin().
- دوال تعيد نوع trigger: ensure_class_group_owner_before_update() وsync_class_group_owner_membership() وtransfer_disabled_profile_class_groups().

تعتمد دوال الهوية على auth.uid()، وبالتالي لا تحصل مكالمة مجهولة على هوية مستخدم مصادق عليه. ودوال trigger هي نقاط دخول للمشغلات وليست دوال RPC عادية ذات قيمة إرجاع قياسية.

هذا يقلل الخطر الظاهر لكنه لا يبرر تجاهل التحذير. ينبغي تأكيد ACL الفعلي وسلوك PostgREST باختبار أدوار معزول قبل اقتراح migration لسحب الصلاحيات. لم يتم تعديل أي grant أو RLS.

### 3.3 Current risk classification

| Finding | Severity | Reason / next action |
|---|---|---|
| Leaked password protection disabled | Medium | قد تسمح كلمات المرور المسربة أو المعاد استخدامها. على المالك تفعيلها يدوياً ثم إجراء اختبارات القبول أدناه. |
| 70 authenticated-executable SECURITY DEFINER functions | Informational pending full review | عدد الدوال القابلة للاستدعاء لا يثبت فشل التفويض. أظهر الفحص الموجّه ضوابط دور ونطاق داخل عينة الدوال الإدارية ودوال المؤسسات. لا تزال المراجعة الكاملة مفتوحة. |
| 6 anon-executable SECURITY DEFINER functions | Low / Informational pending exposure tests | تشمل دوال هوية ودوال trigger. يلزم اختبار RPC مباشر في أدوار معزولة قبل تغيير ACL. |
| Multiple GoTrueClient instances in browser test | Low | تحذير غير فاشل؛ راجع تهيئة العميل وتجنب تكرار النسخ في السياق نفسه. |
| GitHub branch protection | Unverified | أعادت واجهة GitHub API خطأ 403 عند قراءة حماية الفرع. هذا قيد صلاحية للتكامل وليس دليلاً على تعطيل الحماية. |

لم يثبت الفحص الموجّه وجود استغلال Critical أو High. وهذا ليس ادعاءً بعدم وجود أي مشكلة من هذا النوع في بقية الدوال.

## 4. RLS and negative-test coverage

- يعرض catalog الحي 47 جدولاً عاماً مع RLS مفعّل، ولا يعرض جداول عامة مع RLS معطل.
- يحتوي مخطط public على 60 سياسة RLS. تمت معاينة تعبيرات سياسات منها ملكية سجلات تقدم الطالب ومحاولاته، ومراجعة التدريب ضمن نطاق المؤسسة، ومجموعات الصف، ومقاييس الإدارة الخاصة بـ super-admin.
- شغّل CI اختبارات PostgreSQL 16 و17 المعزولة. ويظهر في السجل صراحة نجاح practice session PostgreSQL security tests؛ كما انتهت سكربتات التزامن وحصة AI المجانية ودورة مراجعة المخزون بنجاح.
- تتضمن قاعدة الاختبارات tests/active-profile-rls.test.mjs وtests/practice-session-security.test.mjs وملفات PostgreSQL ضمن tests/postgres/.

ما لم يثبت بعد: مصفوفة كاملة anonymous/student/teacher/institution-admin/super-admin مقابل كل SECURITY DEFINER function؛ وحالات عدائية عابرة للمؤسسات لكل RPC إداري؛ واختبارات هاتف على أجهزة فعلية. تبقى هذه فجوات اختبار صريحة.

## 5. Leaked password protection — manual owner action

يؤكد موجز Supabase Security Issues أن حماية كلمات المرور المسرّبة معطلة. كما أن استعلام SQL مباشر على auth.config ليس وسيلة تحقق مدعومة في هذا المشروع؛ فالجدول غير موجود.

الإجراء اليدوي المقترح:
1. افتح Supabase Dashboard للمشروع znmlvcgtjnafnzditbhn.
2. انتقل إلى Authentication → Settings (قد تختلف تسمية القوائم).
3. ابحث عن Password Security أو Leaked Password Protection.
4. فعّل الحماية واحفظ.
5. تحقق من الحالة في لوحة التحكم ثم أعد تشغيل فحوصات Supabase الأمنية.

اختبارات القبول بعد التفعيل:
- رفض كلمة مرور معروفة بأنها مسربة عند التسجيل أو تغيير كلمة المرور.
- قبول كلمة مرور قوية غير مسربة.
- التأكد من عدم إبطال الجلسات الحالية إلا إذا نص توثيق Supabase على ذلك.
- ظهور رسالة واضحة وغير كاشفة للأسرار عند رفض كلمة المرور في مسارات التغيير والاستعادة.

لم يتم تغيير أي إعداد Auth في هذه المهمة.

## 6. GitHub main branch protection

أعادت قراءة /branches/main/protection خطأ HTTP 403: Resource not accessible by integration. لذلك حالة حماية الفرع غير متحقق منها.

إعدادات المالك الموصى بها، ولا تطبق دون موافقة:
- اشتراط Pull Request قبل الدمج.
- اشتراط نجاح Validate وPostgreSQL 16 وPostgreSQL 17.
- اشتراط مراجعة للتغييرات الحساسة.
- إبطال الموافقات القديمة عند دفع commits جديدة.
- منع Force Push وحذف الفرع.
- حصر صلاحيات تجاوز الحماية في مشرفين محددين.
- مواءمة قواعد الدمج مع قائمة الاختبارات الإلزامية.

## 7. Alnajaah Security & Integrity Center — architecture decision

يستخدم المشروع حالياً مدخل متصفح رئيسياً واحداً في src/main.js مع واجهة إدارة تعتمد على الدور داخل الملف نفسه. توجد بالفعل RPCs إدارية محدودة للقراءة مثل مقاييس الاستخدام ولوحة مخزون الأسئلة، وهي مقيدة بـ super-admin. لم يظهر في شجرة المصدر مسار أو وحدة مستقلة لمركز أمني، ولم يظهر API آمن يجمع بيانات Supabase Advisor وGitHub CI وVercel.

لا ينبغي لواجهة المتصفح أن تستعلم بيانات catalog أو Advisor الحساسة بمفتاح Supabase العام. يتطلب التنفيذ الآمن جامعاً خادمياً للقراءة فقط، ونتيجة محدودة لا تعيد أسرار مزودي AI أو رموز Auth أو بيانات شخصية أو سجلات خام غير منقحة.

يجب أن يغطي عقد البيانات:
- جرد RLS والسياسات وتغير الصلاحيات.
- ACL وsearch_path للدوال الحساسة.
- اتساق سجل الترحيلات.
- نتائج CI وGitHub checks.
- بيانات نشر Vercel Preview وProduction.
- ملخصات أخطاء تشغيل منقحة.
- سجل التغييرات الأمنية.
- توصيات مصنفة بالخطورة مع وقت وأدلة الفحص.

لم تتم إضافة جدول أو RPC أو واجهة أو migration لهذا المركز في هذه المرحلة؛ لأن تنفيذ ذلك قبل تحديد واختبار جامع آمن وحدود الدور سيضيف سطحاً أمنياً جديداً دون مصدر بيانات موثوق. هذه ميزة مؤجلة وليست منجزة. يجب أن يبقى المركز للقراءة فقط وألا يحتوي على إجراءات لتغيير Auth أو الأدوار أو RLS أو البيانات أو النشر.

## 8. Smart Question Factory and worker

ملخص مزودي AI الحي:
- 18 سجل إعداد لمزودي AI.
- 3 مفعّلة.
- 0 مؤهلة مجاناً وفق الحالة المسجلة.
- 0 مزود مفعّل يجمع بين التحقق المجاني والحصة المتبقية.

يتحقق مصنع الأسئلة في العميل من حالة التفعيل والصحة والتصريح المجاني وقدرة JSON والمهمة المسموحة والحصة المتبقية وانتهاء صلاحية التأهيل. يتم التوليد بدفعات صغيرة وتخزين الأسئلة كمسودات؛ والنشر يخضع للمراجعة. ويتضمن مسار SQL فحوص تكرار وربط عائلات الأسئلة وحداً أقصى لجلسة التدريب.

يشترط Scheduler وجود متغير تفعيل صريح مع SUPABASE_TEST_URL وSUPABASE_TEST_SERVICE_ROLE_KEY لقاعدة اختبار معزولة. ولا يستخدم بيانات الإنتاج كبديل. ويشترط Worker تفعيل صريحاً ورابط HTTPS وسر استدعاء. تشغيل CI الذي تم فحصه لم يشغّل Scheduler كاختبار.

لم يتم تفعيل أي مزود، أو استدعاء نموذج مدفوع، أو تغيير إعدادات Scheduler أو Worker.

## 9. Changes and production boundary

الملفات التي سبق أن غيّرها PR #8 عند الرأس المفحوص:
- .github/workflows/reconcile-supabase-migration-history.yml
- .github/workflows/validate.yml
- tests/migration-history-source.test.mjs

التغيير الذي أُضيف في هذه المرحلة:
- docs/ULTIMATE_2_1_SECURITY_AND_READINESS_REPORT.md (هذا التقرير)

لم يتم تغيير بيانات أو مخطط قاعدة الإنتاج أو سجل ترحيلاتها أو سياسات RLS أو أدوار المستخدمين أو Auth أو Storage أو Supabase Functions أو مفاتيح المزودين أو نشر Vercel Production في هذه المرحلة.

## 10. Remaining work / owner decisions

1. الحصول على صلاحية قراءة إعدادات حماية GitHub، ثم تطبيق الإعدادات الموصى بها فقط بعد موافقة المالك.
2. تفعيل حماية كلمات المرور المسرّبة يدوياً وإعادة الفحص.
3. إكمال مراجعة سطرية لجميع 96 SECURITY DEFINER function، بما يشمل الحالات الحدية وNULL وSQL الديناميكي وsearch_path وACL الفعلي.
4. إضافة اختبارات سلبية معزولة لمصفوفة الدور × الدالة × المؤسسة، خصوصاً القراءة والكتابة العابرة للمؤسسات واستدعاء RPC المباشر.
5. تنفيذ Security & Integrity Center بعد اعتماد عقد جامع خادمي آمن للقراءة فقط واختباره.
6. تجهيز مشروع/بيانات اعتماد Supabase غير إنتاجية منفصلة إذا قرر المالك تفعيل Scheduler. يمنع استخدام بيانات اعتماد الإنتاج لهذا الغرض.
7. معالجة تحذير تعدد GoTrueClient وإضافة اختبارات مخصصة لأحجام الهاتف إن لم تكن موجودة ضمن E2E الحالية.

## 11. Revalidation instructions

- تحقق من بقاء PR #8 في حالة Draft وافحص Head SHA الحالي.
- أعد تشغيل Validate وافحص كل وظيفة، لا الحالة الإجمالية فقط.
- تحقق من نجاح PostgreSQL 16 و17 ومجموعة اختبارات المتصفح.
- أعد فحص Supabase security/performance/health وقارن أعداد التحذيرات.
- أعد استعلامات catalog للـ SECURITY DEFINER ACL وجداول RLS والسياسات.
- تحقق من تفعيل leaked-password protection في Supabase Auth بعد الإجراء اليدوي.
- تحقق من جاهزية Preview وعدم ترقية Production.
- لا تشغّل supabase db push أو supabase db reset أو supabase migration repair أو DDL على الإنتاج ضمن إعادة التحقق.
