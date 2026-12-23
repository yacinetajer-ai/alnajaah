# MANUAL ACTIONS REQUIRED — Alnajaah 7.0

## الإجراء الخارجي المطلوب الآن
**إنشاء dump كامل لـPostgreSQL 17 واختبار استعادته على قاعدة منفصلة.** أدوات هذه الجلسة لا تستطيع تصدير نسخة أو إثبات restore، ولا يجوز تطبيق migrations إنتاجية دون ذلك.

اتبع BACKUP_RESTORE_GUIDE.md على جهاز موثوق. لا ترسل كلمة المرور أو connection string أو ملف dump. أرسل فقط نتيجة pg_dump/pg_restore والحجم وSHA-256 ونتيجة التحقق من الجداول.

## إجراءات لاحقة بعد نجاح النسخة والاستعادة
1. مصالحة مخطط الإنتاج وسجل 51 migration مع ملفات المستودع، واختبار backfills والقيود على نسخة مستعادة أو PostgreSQL 17 محلياً.
2. بعد اجتياز التوافق وخطة rollback، تطبيق migrations أمامية آمنة على الإنتاج عبر المسار الرسمي.
3. نشر practice-inventory-worker بعد اكتمال الجداول، وضبط PRACTICE_WORKER_SECRET من لوحة Supabase دون كشفه.
4. ضبط GitHub Actions variables/secrets المذكورة في ENVIRONMENT_VARIABLES.md مع قاعدة اختبار منفصلة للـenqueue، ثم اختبار العامل مع Mock Provider.
5. توفير حسابات اختبار مصرح بها للطالب والأستاذ والمسؤول الأعلى لاستكمال اختبارات الدخول والأدوار والوظائف.
6. إنشاء Preview على آخر SHA ثم ترقية Production والتحقق من alias.

لا db reset ولا db push أعمى، ولا دمج PR #6 أو نشر Production قبل إغلاق البوابات.