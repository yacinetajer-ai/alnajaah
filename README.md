# النجاح — المنصة التعليمية الجزائرية

واجهة عربية باتجاه RTL لدعم تلاميذ السنة الرابعة متوسط ومرافقة أساتذة وإدارة المؤسسات التعليمية.

## التقنية والبنية
- الواجهة: HTML + Tailwind CDN + JavaScript + Supabase JS v2.
- قاعدة البيانات والمصادقة والتخزين والوقت الحقيقي: Supabase.
- الاستضافة والنشر التلقائي: Vercel.
- نقطة الدخول: `index.html`.
- إعداد Vercel: `vercel.json`.
- وظائف المصادقة: `supabase/functions/username-login` و`supabase/functions/username-register`.
- جذر المشروع: جذر المستودع `/`.
- الفرع: `main`.

## المستودعات والنشر
- GitHub: https://github.com/yacinetajer-ai/alnajaah
- Vercel project: `alnajaah-git`
- رابط النشر المرتبط تلقائيًا بالفرع: https://alnajaah-git.vercel.app
- النطاق المختصر `https://alnajaah.vercel.app` مربوط حاليًا بنشر إنتاجي بعينه؛ انظر `docs/PRODUCTION_STATUS.md` قبل الاعتماد على تحديثه تلقائيًا.

## Supabase
- Project ref: `znmlvcgtjnafnzditbhn`
- Edge Functions: `username-login` و`username-register`، الحالة النشطة version 6.
- Buckets: `learning-assets` (عام لملفات الدروس والامتحانات) و`class-chat-files` (خاص بمرفقات المحادثات).
- تتطلب وظائف Edge Function متغيرات Supabase الافتراضية `SUPABASE_URL` و`SUPABASE_ANON_KEY` و`SUPABASE_SERVICE_ROLE_KEY` داخل بيئة Supabase. لا تُضف مفتاح service-role إلى GitHub أو Vercel أو كود المتصفح.

## التحقق الآلي
يوجد GitHub Actions workflow في `.github/workflows/validate.yml` يفحص صياغة JavaScript المضمنة وملفات النشر المطلوبة. آخر تحقق ناجح سجّل نجاح فحص الصياغة ووجود ملفات النشر.

## مصادر تعليمية استرشادية
- الديوان الوطني للمطبوعات المدرسية: https://www.onps.dz/category/الكتب/scolaires/cem/4cem
- موارد السنة الرابعة متوسط في DzExams: https://www.dzexams.com/ar/4am
- المخططات السنوية الرسمية للتربية المدنية: https://education.gov.dz/wp-content/uploads/2015/04/4-AM-ed-civ.pdf

## حدود المحتوى والتحقق
راجع `docs/PRODUCTION_STATUS.md` للأعداد الفعلية في قاعدة البيانات. لا تعتبر ملخصات الدروس المنشورة بديلا عن مراجعة الأستاذ أو عن الكتاب المدرسي. ولا يوصف أرشيف الامتحانات بأنه مكتمل حتى تُرفع صور المواضيع والتصحيحات فعليا إلى التخزين وتُختبر روابطها.


## تفاصيل الدروس (تحديث 2026-12-07)
- تعرض بطاقات الدروس ملخصا قصيرا وزر «اقرأ الدرس كاملا» لفتح نافذة التفاصيل دون مغادرة الصفحة.
- تدعم قاعدة البيانات حقول الشرح المفصل والأمثلة المحلولة والتمرينات والتصحيحات ورابط فيديو يوتيوب محددا.
- يمكن إضافة رابط فيديو محدد وموثوق من لوحة الإدارة. إذا لم يحدد المحرر فيديو، يعرض الموقع نتائج بحث يوتيوب بعنوان الدرس بوضوح، ولا يزعم أنها مراجعة فيديو بعينه.
- لا تُعد الدروس القديمة مفصلة تلقائيا: يلزم إثراء حقولها الجديدة بأمثلة وتمرينات وتفاصيل موثقة قبل وصف كامل المنهاج بأنه مكتمل.
- ينشئ GitHub Actions ملف ZIP للمصدر بعد نجاح فحص JavaScript، ويحتفظ به 14 يوما كأثر قابل للتنزيل للمراجعة المستقلة.
