# BACKUP & RESTORE GUIDE — PostgreSQL 17

## الحالة الفعلية (2026-12-23)
لم تنشأ نسخة احتياطية من أدوات هذه الجلسة، ولم يجر اختبار استعادة. لا تطبق أي migration على الإنتاج قبل إتمام النسخ والاستعادة. لا ترسل connection string أو كلمة المرور أو ملف dump إلى المحادثة أو GitHub.

## المتطلبات
- جهاز موثوق بنظام Windows مع PostgreSQL Client 17 أو إصدار متوافق (pg_dump وpg_restore).
- مساحة تخزين مشفرة، وقاعدة اختبار منفصلة وفارغة لاستعادة النسخة.
- خذ connection string من Supabase Dashboard للمشروع `znmlvcgtjnafnzditbhn` محلياً فقط.

## إنشاء النسخة
اضبط DATABASE_URL محلياً من مدير أسرار محلي أو متغير بيئة في جلسة PowerShell خاصة، ولا تكتبه في المستودع:

```powershell
pg_dump --format=custom --no-owner --no-privileges --verbose --file=alnajaah-prod-2026-12-23.dump "$env:DATABASE_URL"
if ($LASTEXITCODE -ne 0) { throw 'pg_dump failed' }
Get-Item .\alnajaah-prod-2026-12-23.dump | Select-Object Name,Length,LastWriteTime
Get-FileHash .\alnajaah-prod-2026-12-23.dump -Algorithm SHA256
```

احتفظ بنسختين مشفرتين في موقعين منفصلين مع التاريخ والحجم وSHA-256. لا تضع connection string في command history.

## اختبار الاستعادة
جهّز PostgreSQL 17 منفصلاً (محلياً عبر Docker أو خدمة اختبار مجانية قائمة)، واضبط RESTORE_URL محلياً. لا تستخدم رابط الإنتاج:

```powershell
pg_restore --exit-on-error --no-owner --no-privileges --dbname="$env:RESTORE_URL" .\alnajaah-prod-2026-12-23.dump
if ($LASTEXITCODE -ne 0) { throw 'pg_restore failed' }
pg_dump --schema-only --no-owner --no-privileges --dbname="$env:RESTORE_URL" --file=restored-schema.sql
if ($LASTEXITCODE -ne 0) { throw 'schema verification dump failed' }
```

بعدها تحقق من الجداول والدوال والسياسات وأعداد السجلات الأساسية، وشغّل استعلامات RLS المناسبة. انتهاء pg_restore وحده ليس كافياً.

## ما ترسله بعد التنفيذ
أرسل فقط نجاح/فشل pg_dump، الحجم، SHA-256، نجاح/فشل pg_restore، ونتيجة فحص الجداول. لا ترسل السر أو ملف dump.

## القرار
لا migrations إنتاجية قبل نجاح restore على قاعدة منفصلة ومصالحة المخطط وخطة rollback. لا تستخدم db reset أو db push لتجاوز drift.

## تحديث 7.1 — 2026-12-24
بناءً على تفويض المستخدم في 7.1، لم يعد غياب backup سبباً لإيقاف الترحيلات المطلوبة، وقد طُبقت migrations الثماني وإصلاح optimistic-lock. مع ذلك، لم تنشأ نسخة dump ولم يجر restore في هذه الجلسة؛ لا تدّعِ وجود نسخة احتياطية. احتفظ بهذا الإجراء قبل أي تغييرات إنتاجية كبيرة لاحقة، وبالأخص تغييرات حذف/إعادة تشكيل البيانات.
