# Vercel deployment guide — 2026-12-21

## المشروع الصحيح
- Team: `yacinetajer-8675` (Hobby)
- Project: `alnajaah-git`
- Project ID: `prj_hAl9asF5X9hIVVnH2n3A1xz1YD2w`
- Production alias: `https://alnajaah-git.vercel.app`

## الوضع الذي تحققنا منه
- نشر الإنتاج `dpl_ALtzSkKfPvME4Dk816L5jYiQVWPB` READY على `main` commit `b3ae17d9a3e92bf0751b9aa7ffa54cccc8321a0a`.
- آخر Preview معروف `dpl_DGEe6eiRVtLZoUKe3ux77RWMAdWj` READY على commit `bf5b0f9b81b1f8941d0aa1a0391b87b624fb5cb9`.
- رأس الفرع وقت التدقيق `ce32c7102a0847a5f0bf030ad7787ad7850ab668`، ولم يظهر له Deployment في استعلام Vercel.

## قبل إنشاء Preview
لا تنشر نسخة تتوقع الجداول الجديدة قبل تجهيز قاعدة اختبار متوافقة. بعد اكتمال ذلك، أنشئ Preview من الفرع نفسه وتحقق من أن SHA في Vercel يطابق SHA الذي اختبرته.

## النشر
لا تنفذ `vercel --prod` من فرع التطوير. استخدم Git integration المعتاد للـPreview، ثم لا تنشر Production إلا بعد مصالحة قاعدة البيانات واختبار المعاينة وموافقة صاحب المشروع.

لا توجد في هذا التدقيق محاولة نشر جديدة أو ترقية خطة أو تغيير alias.