# Production status — 2026-12-07

## Deployment
- GitHub repository: yacinetajer-ai/alnajaah
- Branch: main
- Vercel project: alnajaah-git
- Production deployment is linked to the GitHub main branch and auto-deploys on pushes.
- Stable project hostname: https://alnajaah-git.vercel.app
- The latest production deployment is verified READY. See Vercel deployment history for the current commit and deployment ID.
- The separate hostname https://alnajaah.vercel.app belongs to an older Vercel project and is not the recommended production hostname.

## Supabase database
Project ref: znmlvcgtjnafnzditbhn

| Resource | Current records |
|---|---:|
| Active curriculum subjects | 9 |
| Published lessons attached to active subjects | 79 (73 readable anonymously; remaining records are tenant-scoped) |
| Published exam papers | 0 |
| Institutions | 1 |
| Profiles | 1 (super_admin) |
| Class groups | 0 |
| Class group members | 0 |
| Class messages | 0 |
| Storage objects | 0 |
| Announcements | 1 |

The active fourth-year middle-school curriculum is restricted to nine subjects: Arabic, mathematics, French, English, natural and life sciences, physical sciences and technology, history and geography, Islamic education, and civic education. Amazigh, IT, arts, and music remain in the database but are inactive in this platform's curriculum, preserving their existing lesson records.

The lesson entries are concise study notes, not a verified complete transcription of every lesson in the official annual progression. Coverage depth differs by subject.

## Public data loading incident — fixed
- Root cause: public RLS policies called SECURITY DEFINER helper functions, but EXECUTE had been revoked from the Supabase anon role. Anonymous reads of subjects failed, causing the frontend's initial data load to abort and leave the lesson/exam placeholders visible.
- Applied migration `20261207171000_fix_public_read_helpers_and_limit_curriculum_to_nine_subjects` to grant anon execution only on the identity-scoped helpers `is_super_admin()`, `current_profile_role()`, and `current_institution_id()`. Anonymous callers receive false/null for identity checks; authenticated role grants remain in place.
- Deactivated four non-core subject rows without deleting their records.
- Updated `loadPublic()` to validate all four public queries, filter lessons/exams to active subjects, and show actionable error text instead of an endless loading placeholder.
- Verified the database under the Supabase `anon` role: 9 active subjects, 73 publicly readable published lessons, 0 published exams.
- GitHub Actions inline JavaScript syntax validation passed for the frontend repair commit.
- Vercel production deployment for the frontend repair is READY.

## Auth and storage
- username-login: ACTIVE, version 6
- username-register: ACTIVE, version 6
- Auth remains username/password based; the UI does not require the user to type an email address.
- learning-assets bucket: public read, 20 MiB per file, allowed JPEG/PNG/WebP/PDF.
- class-chat-files bucket: private, 10 MiB per file, allowed JPEG/PNG/WebP/PDF.
- Realtime publication includes class_messages, announcements, exam_papers, lessons, and user_notifications.
- RLS is enabled on the public application tables. Group membership policies scope group messages and private chat files.

## Code repairs and verification
- Corrected invalid escaped property access in the frontend's asset and realtime handlers.
- Enabled role-specific admin access: super_admin manages platform institutions and users; institution_admin manages scoped users and content; teacher can manage class groups and add lessons.
- Updated auth Edge Function CORS allowlist for both Vercel hostnames.
- Version-controlled both Edge Function sources and Supabase config in the repository.
- GitHub Actions JavaScript syntax validation: SUCCESS for the public-loader repair commit.
- Vercel production deployment: READY.
- Vercel runtime error query for the recent 30-minute window returned no errors. This is not a substitute for a real interactive browser test.

## Not yet verified / incomplete
1. Exam archive is not populated: no exam paper images, correction scans, or storage objects exist yet.
2. No teacher or student accounts exist, so role-based end-to-end login tests have not been completed.
3. No class groups or messages exist, so live chat cannot yet be demonstrated with real participants.
4. A live interactive browser/console test was not available through the connected deployment API.
5. The branded alias alnajaah.vercel.app is separate from the Git-connected Vercel project; use https://alnajaah-git.vercel.app.

Do not announce this platform as a complete exam archive until exam images and correction files are uploaded and verified, and teacher/student and chat flows have been exercised with real accounts.


## تحديثات 7 ديسمبر 2026
- أضيف بناء Vite وتقسيم حزمة Supabase، وملفات PWA للتثبيت والتخزين المؤقت لهيكل التطبيق وبعض قراءات المحتوى العامة بعد الاتصال.
- أضيف فلتر وتجميع حسب الفصل الدراسي، وترتيب يدوي للدروس، وروابط مباشرة قابلة للمشاركة.
- أضيف حذف الدروس للمسؤول الأعلى فقط، مع حذف سجلات التقدم والمفضلة التابعة عند حذف الدرس.
- آخر فحص CI: فحص الصياغة والاختبارات الآلية وبناء Vite والتحقق من ملفات `dist` وتوليد أرشيف المصدر.
- لا تزال حقول الشرح المفصل والأمثلة والتمرينات فارغة للدروس القديمة، كما أن أرشيف الامتحانات المصورة لم يُرفع إلى Storage بعد. روابط الأرشيف الخارجي في الواجهة مساعدة مؤقتة وليست بديلاً عن استضافة الصور والملفات داخل المنصة.
- الفصل الدراسي للدروس القديمة «غير محدد» إلى أن يراجع التوزيع السنوي ويُدخل الفصل الصحيح؛ لم تُسنَد الفصول بالتخمين.
