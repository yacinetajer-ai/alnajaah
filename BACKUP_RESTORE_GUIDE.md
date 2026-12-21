# Backup and restore guide

## الغرض
تجهيز نسخة قابلة للاستعادة قبل أي تغيير في مخطط قاعدة النجاح. لم تُنشأ نسخة احتياطية عبر أدوات هذه الجلسة، ولم يتم اختبار استعادة؛ يجب عدم اعتبار قاعدة الإنتاج محمية حتى تنفذ الخطوات التالية.

## المتطلبات
- جهاز موثوق بنظام Windows، وأدوات PostgreSQL Client متوافقة مع PostgreSQL 17 (pg_dump وpg_restore).
- اتصال قاعدة البيانات من لوحة Supabase، دون مشاركة URI أو كلمة المرور في المحادثة أو GitHub.
- مساحة تخزين مشفرة وكافية للنسخة.

## إنشاء نسخة بصيغة custom (PowerShell)
اضبط `DATABASE_URL` محلياً من خلال متغير بيئة آمن أو مدير أسرار محلي؛ لا تكتب الرابط السري في ملف أو مستودع، ولا تلصقه في المحادثة.

```powershell
pg_dump --format=custom --no-owner --no-privileges --verbose --file=alnajaah-2026-12-21.dump "$env:DATABASE_URL"
if ($LASTEXITCODE -ne 0) { throw "pg_dump failed" }
Get-FileHash .\alnajaah-2026-12-21.dump -Algorithm SHA256 | Format-List
```

احتفظ بقيمة SHA-256 مع سجل النسخة في مكان آمن.

## اختبار الاستعادة
أنشئ قاعدة اختبار منفصلة وفارغة، محلياً أو في مشروع اختبار موجود، ثم اضبط `RESTORE_URL` لها. لا تستخدم رابط الإنتاج في هذا المتغير.

```powershell
pg_restore --exit-on-error --no-owner --no-privileges --dbname="$env:RESTORE_URL" .\alnajaah-2026-12-21.dump
if ($LASTEXITCODE -ne 0) { throw "pg_restore failed" }
pg_dump --schema-only --no-owner --no-privileges --dbname="$env:RESTORE_URL" --file=restored-schema.sql
```

تحقق من الجداول والدوال والسياسات وأعداد السجلات الأساسية، ثم اختبر التطبيق على قاعدة الاختبار بعد إعداد صلاحياتها ومفاتيحها بشكل منفصل.

## ضوابط
- احتفظ بنسختين مشفرتين في موقعين منفصلين.
- لا ترفع النسخ أو ملفات الأسرار إلى GitHub أو محادثة ChatGPT.
- وثّق تاريخ النسخة وحجمها وSHA-256 ونتيجة اختبار الاستعادة.
- لا تنفذ migrations إنتاجية قبل نجاح اختبار الاستعادة.
