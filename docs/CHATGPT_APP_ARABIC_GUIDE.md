# دليل تشغيل واستخدام إضافة النجاح | Alnajaah في ChatGPT

## 1. نظرة عامة على البنية

تعمل إضافة **النجاح | Alnajaah** عبر خادم **Remote MCP (Streamable HTTP)** منشور داخل مشروع Vercel الحالي (`alnajaah-git`) ومتصل مباشرة بقاعدة بيانات Supabase الإنتاجية (`znmlvcgtjnafnzditbhn`) مع مصادقة **OAuth 2.1 + PKCE + Dynamic Client Registration**.

### المسارات المنشورة
- **نقطة اتصال MCP الرئيسية:** `https://alnajaah-git.vercel.app/mcp` (أو رابط Preview أثناء الاختبار)
- **فحص صحة الخادم:** `https://alnajaah-git.vercel.app/api/mcp-health`
- **بيانات المورد المحمي (RFC 9728):** `https://alnajaah-git.vercel.app/.well-known/oauth-protected-resource`
- **بيانات خادم التفويض (RFC 8414):** `https://alnajaah-git.vercel.app/.well-known/oauth-authorization-server`
- **التسجيل الديناميكي للعملاء (DCR):** `https://alnajaah-git.vercel.app/api/oauth/register`
- **صفحة تسجيل الدخول والموافقة:** `https://alnajaah-git.vercel.app/api/oauth/authorize`
- **نقطة تبادل الرموز:** `https://alnajaah-git.vercel.app/api/oauth/token`

---

## 2. متغيرات البيئة المطلوبة في Vercel (إجراء يدوي من المالك)

> **تنبيه أمني:** لا تضع هذه القيم في الكود أو GitHub أو المحادثة. أضفها فقط في لوحة تحكم Vercel → Settings → Environment Variables.

1. `ALN_MCP_OAUTH_SECRET` — سلسلة عشوائية سرية بطول 32 حرفاً على الأقل لتشفير وتوقيع رموز OAuth 2.1 (AES-256-GCM + HMAC-SHA256).
2. `SUPABASE_SERVICE_ROLE_KEY` — مفتاح Service Role الخاص بمشروع Supabase (`znmlvcgtjnafnzditbhn`) لتنفيذ عمليات المسؤول الأعلى خادمياً بعد التحقق من `profiles.role = 'super_admin'`.
3. `SUPABASE_URL` — `https://znmlvcgtjnafnzditbhn.supabase.co`
4. `SUPABASE_ANON_KEY` — المفتاح العام للمشروع (`anon` / `sb_publishable_`).

---

## 3. خطوات ربط الإضافة داخل ChatGPT

1. افتح ChatGPT وانتقل إلى **Settings → Apps & Connectors** (أو **Developer Mode**).
2. اختر **Create / Add Custom App (MCP Server)**.
3. أدخل البيانات التالية:
   - **Name:** `النجاح | Alnajaah`
   - **Description:** `مساعدك الذكي لإدارة منصة النجاح التعليمية، والبحث في الدروس والامتحانات، وتحليل نتائج التلاميذ، وإدارة المحتوى والعمليات التعليمية مباشرة من ChatGPT.`
   - **MCP Server URL:** `https://alnajaah-git.vercel.app/mcp` (أو رابط Preview للاختبار أولاً).
   - **Authentication:** اختر **OAuth**.
4. احفظ الإعدادات ثم اضغط **Connect / Sign in**.
5. ستظهر لك صفحة تسجيل الدخول العربية الخاصة بمنصة النجاح: أدخل **اسم المستخدم** و**كلمة المرور** لحسابك (مثلاً حساب `super_admin`) واضغط **تسجيل الدخول والموافقة**.

---

## 4. أمثلة أوامر يمكنك تجربتها في ChatGPT

- «اعرض لي نظرة عامة على منصة النجاح وعدد الدروس المنشورة.»
- «ابحث عن دروس الرياضيات في الفصل الأول.»
- «أضف درساً جديداً في الرياضيات بعنوان المعادلات من الدرجة الأولى.»
- «انشر الدرس الذي أنشأناه للتو.»
- «اعرض امتحانات BEM المتاحة.»
- «أضف امتحان شهادة التعليم المتوسط لسنة 2024 في الرياضيات.»
- «ابحث عن التلميذ فلان واعرض تقدمه وإتقانه للمهارات.»
- «حلل أداء القسم الفلاني واستخرج نقاط الضعف المتكررة.»
- «أنشئ إعلاناً جديداً موجهاً للتلاميذ.»
- «اعرض آخر العمليات المسجلة في سجل التدقيق.»

---

## 5. ضوابط الأمان والصلاحيات

- **التلميذ (`student`):** يقرأ الدروس والامتحانات المنشورة وتقدمه وخطته الشخصية فقط.
- **الأستاذ (`teacher`):** يدير دروسه وأقسامه ويراجع الأسئلة ضمن مؤسسته.
- **مدير المؤسسة (`institution_admin`):** يدير محتوى ومستخدمي مؤسسته فقط.
- **المسؤول الأعلى (`super_admin`):** يتم التحقق من دوره وحالة تفعيله خادمياً في كل طلب، مع تسجيل العمليات الإدارية في `public.audit_logs` وطلب تأكيد صريح قبل الحذف أو تغيير الأدوار أو تعطيل الحسابات أو التعديلات الجماعية.
