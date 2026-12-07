# Production status — 2026-12-07

## Deployment
- GitHub repository: yacinetajer-ai/alnajaah
- Branch: main
- Vercel project: alnajaah-git
- Latest verified Git deployment: READY, commit c165e8a34e926afbf63402164a178786c85330ec
- Auto-deploy from main: enabled by the Git integration.
- Public project hostname: https://alnajaah-git.vercel.app
- https://alnajaah.vercel.app currently aliases the verified deployment, but is not attached as a project domain to alnajaah-git because it remains assigned to the older Vercel project. Transfer the domain in Vercel project settings to make it follow future deployments automatically.

## Supabase database
Project ref: znmlvcgtjnafnzditbhn

| Resource | Current records |
|---|---:|
| Subjects | 13 |
| Published lessons | 94 |
| Exam papers | 0 |
| Institutions | 1 |
| Profiles | 1 (super_admin) |
| Class groups | 0 |
| Class group members | 0 |
| Class messages | 0 |
| Storage objects | 0 |
| Announcements | 1 |

The 94 lessons are original concise study notes, not a verified complete transcription of every lesson in the official annual progression. Every subject has at least three entries, but coverage depth differs substantially by subject.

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
- GitHub Actions JavaScript syntax check: SUCCESS on the latest successful run observed before the last documentation-only commits.
- Vercel production deployment: READY.

## Not yet verified / incomplete
1. Exam archive is not populated: no exam paper images, correction scans, or storage objects exist yet.
2. No teacher or student accounts exist, so role-based end-to-end login tests have not been completed.
3. No class groups or messages exist, so live chat cannot yet be demonstrated with real participants.
4. A live browser/console test was not available through the connected deployment API; READY confirms deployment state, not absence of all client-side runtime errors.
5. The branded alias needs to be attached to the Git-connected Vercel project to follow future pushes automatically.

Do not announce this platform as a complete exam archive until the exam image and correction files are uploaded and verified, and teacher/student and chat flows have been exercised with real accounts.
