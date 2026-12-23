# VERCEL DEPLOYMENT GUIDE — Alnajaah 7.0

## المشروع
- Team Hobby: yacinetajer-8675.
- Project: alnajaah-git — `prj_hAl9asF5X9hIVVnH2n3A1xz1YD2w`.
- Production domain: `https://alnajaah-git.vercel.app`.

## Preview المتحقق منها
- Deployment `dpl_GEdta2DNU2GwyEYCQ6XU5Ye5p5VK` — READY.
- URL: `https://alnajaah-lw642uwsv-yacinetajer-8675.vercel.app`.
- Branch: feature/success-5-execution-baseline.
- Commit: `9ddf61c9a6c0816e2956d1ea8b6051a497b79d60`.
- CI run `50791894663` على SHA نفسه success.

## Production الحالي
- Deployment `dpl_ALtzSkKfPvME4Dk816L5jYiQVWPB` — READY.
- Commit main: `b3ae17d9a3e92bf0751b9aa7ffa54cccc8321a0a`.
- alias الإنتاج ما زال مرتبطاً بهذا النشر؛ لم تتم ترقية Preview.

## Environment
- Vercel API أعاد envs فارغة وhiddenProductionEnvCount=0.
- كود العميل يحدد Supabase URL ومفتاح publishable داخل src/main.js. المفتاح عام؛ لا تضع service_role أو أسرار العامل في bundle.
- لم نغير alias أو environment أو خطة Vercel.

## بوابة النشر
لا تنشر الفرع على Production قبل backup/restore ومصالحة مخطط Supabase ونشر العامل وضبط أسراره واختبار الوظائف الفعلية على Preview. بعد الترقية تحقق من target=production وDeployment ID وCommit SHA وalias.