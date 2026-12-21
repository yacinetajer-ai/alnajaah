# Backup and restore guide

## الغرض
تجهيز نسخة قابلة للاستعادة قبل أي تغيير في مخطط قاعدة النجاح. لم تُنشأ نسخة احتياطية عبر أدوات هذه الجلسة، ولم يتم اختبار استعادة؛ يجب عدم اعتبار قاعدة الإنتاج محمية حتى تنفذ الخطوات التالية.

## المتطلبات
- جهاز موثوق، وPostgreSQL client tools متوافقة مع PostgreSQL 17.
- اتصال قاعدة البيانات من لوحة Supabase، دون مشاركة URI أو كلمة المرور في المحادثة أو GitHub.
- مساحة تخزين مشفرة وكافية للنسخة.

## إنشاء نسخة بصيغة custom
ضع رابط الاتصال في متغير بيئة محلي آمن باسم `DATABASE_URL`، ولا تضعه في سجل الأوامر أو ملف داخل المستودع.

```bash
pg_dump --format=custom --no-owner --no-privileges --verbose --file=alnajaah-2026-12-21.dump "$DATABASE_URL"
sha256sum alnajaah-2026-12-21.dump > alnajaah-2026-12-21.dump.sha256
```

## اختبار الاستعادة
استعد النسخة إلى قاعدة اختبار منفصلة وفارغة، وليس فوق الإنتاج:

```bash
createdb alnajaah_restore_test
pg_restore --exit-on-error --no-owner --no-privileges --dbname=alnajaah_restore_test alnajaah-2026-12-21.dump
pg_dump --schema-only --no-owner --no-privileges --dbname=alnajaah_restore_test > restored-schema.sql
```

تحقق من الجداول والدوال والسياسات وأعداد السجلات الأساسية، ثم اختبر التطبيق على قاعدة الاختبار بعد إعداد صلاحياتها ومفاتيحها بشكل منفصل.

## ضوابط
- احتفظ بنسختين مشفرتين في موقعين منفصلين.
- لا ترفع النسخ أو ملفات الأسرار إلى GitHub أو محادثة ChatGPT.
- وثّق تاريخ النسخة وحجمها وSHA-256 ونتيجة اختبار الاستعادة.
- لا تنفذ migrations إنتاجية قبل نجاح اختبار الاستعادة.