# VERCEL DEPLOYMENT GUIDE — Alnajaah 7.0

## المشروع
- Team Hobby: yacinetajer-8675.
- Project: alnajaah-git — `prj_hAl9asF5X9hIVVnH2n3A1xz1YD2w`.
- Production domain: `https://alnajaah-git.vercel.app`.

## Preview الحالية
- Deployment `dpl_BJApHuYebHbRPV9eHQN7VCRcXVVz` — READY.
- URL: `https://alnajaah-kz8rsvmcn-yacinetajer-8675.vercel.app`.
- Branch: feature/success-5-execution-baseline.
- Commit: `491ab377eb03869f5bc1e289d78ffa30bd223f13`.
- CI run `51276510355` (#1063) على SHA نفسه success.
- build أنتج 9 مواد و78 صفحة درس منشورة و0 صفحة PDF امتحان مفهرسة و93 sitemap URLs.

## Production الحالي
- Deployment `dpl_ALtzSkKfPvME4Dk816L5jYiQVWPB` — READY.
- Commit main: `b3ae17d9a3e92bf0751b9aa7ffa54cccc8321a0a`.
- alias الإنتاج ما زال مرتبطاً بهذا النشر؛ لم تتم ترقية Preview.

## Environment
- Vercel API أعاد envs فارغة وhiddenProductionEnvCount=0.
- كود العميل يحدد Supabase URL ومفتاح publishable داخل src/main.js. المفتاح عام؛ لا تضع service_role أو أسرار العامل في bundle.
- لم نغير alias أو environment أو خطة Vercel.

## بوابة النشر
لا تنشر الفرع على Production قبل backup/restore ومصالحة مخطط Supabase ونشر العامل وضبط سره واختبار الوظائف الفعلية على Preview. بعد الترقية تحقق من target=production وDeployment ID وCommit SHA وalias.