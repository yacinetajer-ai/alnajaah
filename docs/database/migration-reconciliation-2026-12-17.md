# سجل مطابقة ترحيلات Supabase — 2026-12-17

## نطاق الفحص
- المشروع: `znmlvcgtjnafnzditbhn` (alnajaah، eu-central-1).
- الفرع: `main`.
- فُحص سجل الترحيلات الحي في Supabase ومجلد `supabase/migrations` في المستودع.
- هذا الملف **جرد توثيقي فقط**؛ ليس خط أساس قابلاً لإعادة البناء، ولم تُنفذ أي أوامر `db push` أو reset أو تعديل يدوي لسجل الترحيلات. أُضيفت أحد عشر ترحيلاً جديداً عبر آلية تطبيق الترحيل الرسمية بعد اختبارها، وأُضيف ملف محلي مطابق لكل إصدار مسجل.

## النتيجة
- ترحيلات مطبقة في قاعدة البيانات: **51** (فحص حي بتاريخ 2026-12-19).
- ملفات ترحيل محلية: **24**.
- أسماء محلية لها مقابل في السجل الحي: **24**.
- تطابق الإصدار المحلي مع سجل Supabase: **20**.
- اختلاف رقم الإصدار مع تطابق الاسم: **4**.
- ترحيلات مطبقة لا يقابلها ملف محلي بالاسم: **27**.

## الملفات المحلية ومقابلها في قاعدة البيانات
- `20261207171000_fix_public_read_helpers_and_limit_curriculum_to_nine_subjects.sql` ← سجل Supabase: `20261207170848` / `fix_public_read_helpers_and_limit_curriculum_to_nine_subjects`
- `20261207174200_add_structured_lesson_details_and_video_links.sql` ← سجل Supabase: `20261207174407` / `add_structured_lesson_details_and_video_links`
- `20261210200319_ai_model_registry_and_vault_secrets.sql` ← سجل Supabase: `20261210200319` / `ai_model_registry_and_vault_secrets`
- `20261210204000_ai_personal_provider_account_id.sql` ← سجل Supabase: `20261210203820` / `ai_personal_provider_account_id`
- `20261211161000_add_nvidia_nim_provider.sql` ← سجل Supabase: `20261211160246` / `add_nvidia_nim_provider`

## منع الحسابات المعطلة من الوصول إلى الأقسام
- الملف: `supabase/migrations/20261217202555_require_active_profile_for_class_group_access.sql`.
- أُعيد ضبط `can_manage_class_group` و`is_class_group_member` ليتحققا من أن ملف المستخدم نشط، ومن دوره الفعلي، ومن نطاق المؤسسة/العضوية.
- اختُبر داخل معاملة متراجَع عنها: العضو النشط يستطيع الوصول؛ تعطيل حسابه يمنع الوصول والإدارة؛ إعادة تنشيطه تعيد الوصول؛ وتعطيل القسم يمنع العضو العادي مع إبقاء إشراف المسؤول الأعلى.

## حذف حساب التلميذ بأمان
- `20261217202134_safe_student_account_deletion_support.sql`: يجعل `class_messages.sender_id` قابلاً لـNULL مع `ON DELETE SET NULL` حتى تبقى رسائل القسم بعد حذف صاحب الحساب، مع إظهار المرسل «مستخدم محذوف».
- `20261217202440_cleanup_student_personal_provider_secrets.sql` و`20261217202518_delete_orphaned_student_vault_secrets.sql`: يوفران معاينة خاصة بالخادم لبيانات الحساب، ثم حذف مفاتيح المستخدم الشخصية من Vault دون كشف قيمها.
- عملية الحذف النهائية محصورة في المسؤول الأعلى عبر Edge Function `username-login`، وتتحقق من أن الهدف تلميذ، وتمنع حذف حساب يملك أقساماً، وتطلب مطابقة اسم المستخدم. تُحذف المحادثات والتقدم والعضويات والمفاتيح، وتُحذف الملاحظات الصوتية الخاصة؛ تبقى رسائل القسم مجهولة المرسل وتبقى مرفقات القسم المشتركة.
- اختُبر حذف مستخدم فعلي داخل معاملة متراجَع عنها: حُذفت عضويته وملفه الشخصي وفق العلاقات، وبقيت رسالة القسم مع `sender_id=NULL`. لم يُحذف أي حساب حقيقي في الاختبار.

## تحسين أداء RLS والفهارس
- الملف: `supabase/migrations/20261217201523_optimize_rls_policies_and_fk_indexes.sql`.
- حُوّلت استدعاءات `auth.uid()` ومساعدات الدور/المؤسسة الثابتة في 15 سياسة إلى scalar subqueries لتقييمها مرة واحدة لكل عبارة، بدلاً من إعادة تقييمها لكل صف.
- أزيلت سياسة قراءة مكررة في `profiles` بعد إثبات تطابق شرطها مع سياسة أوسع موجودة.
- أُنشئت خمسة فهارس لأعمدة مفاتيح أجنبية كانت غير مفهرسة. بعد التطبيق اختفت تحذيرات `auth_rls_initplan` و`unindexed_foreign_keys` من Performance Advisor.
- ارتفع عدد تحذيرات `unused_index` مؤقتاً إلى 12 لأن الفهارس الجديدة لم تستخدم بعد في عبء العمل الحالي؛ لا نحذفها قبل قياس الاستعلامات.

## دورة حياة الأقسام
- `20261217201055_safe_class_group_lifecycle_and_audit.sql`: RPC ذري لإنشاء القسم وعضوية المنشئ مع سجل تدقيق، وتعطيل القسم دون حذف الرسائل أو العضويات أو الملفات. أعضاء القسم المعطل يفقدون الوصول إلى الرسائل والملفات، ويظل المسؤول الأعلى قادراً على الإشراف.
- `20261217201148_add_class_group_reactivation.sql`: RPC لإعادة تفعيل القسم مع تسجيل الحدث، واستعادة وصول العضويات السابقة.
- اختُبرت الدورة كاملة داخل معاملة متراجَع عنها: إنشاء، انضمام تلميذ، تعطيل، منع الوصول، إعادة تفعيل، استعادة الوصول، والتحقق من بقاء العضويات وسجل الأحداث.

## ترحيل حماية سجل التدقيق
- الملف: `supabase/migrations/20261217200708_protect_audit_log_integrity.sql`.
- سحب صلاحيات الكتابة والحذف والاقتطاع من الأدوار العامة والمصادق عليها، مع إبقاء قراءة سجل التدقيق للمسؤول الأعلى وفق RLS.
- حذف سياسة الإدراج المباشر من المستخدمين؛ تظل RPCs الإدارية ذات `SECURITY DEFINER` مسؤولة عن تسجيل التغييرات بعد التحقق من صلاحية المنفذ.
- اختُبر رفض الإدراج المباشر للتلميذ، واختُبر أن RPC المسؤول الأعلى تسجل حدثاً واحداً داخل معاملة متراجَع عنها.

## الترحيل الجديد المطبّق بعد الفحص
- الملف: `supabase/migrations/20261217194932_enforce_class_group_uniqueness.sql`.
- يضيف فهرساً فريداً لاسم القسم بعد تطبيع Unicode والمسافات وحالة الأحرف ضمن المؤسسة والسنة الدراسية، وفهرساً فريداً لرمز الدعوة بعد إزالة المسافات وتوحيد حالة الأحرف.
- اختُبر تعبيرا الفهرسين على جدول مؤقت داخل معاملة متراجَع عنها، وأثبت الاختبار رفض الاسم المكرر بعد التطبيع ورمز الدعوة المكرر دون حساسية لحالة الأحرف.
- طُبّق هذا الترحيل عبر أداة تطبيق ترحيل واحدة بعد اختبار التعبيرين داخل معاملات متراجَع عنها على جدول مؤقت وعلى الجدول الفعلي؛ كما اختُبر رفض الاسم ورمز الدعوة المكررين داخل معاملة متراجَع عنها. رقم الترحيل في Supabase هو `20261217194932` ويطابق اسم الملف المحلي. لم أستخدم `db push`؛ ما زال غير آمن بسبب 27 ترحيلاً مطبقاً لا يقابلها ملف محلي.

## سجل Supabase كما أُعيد وقت الفحص
| Version | Migration |
|---|---|
| `20261206142903` | `foundation_multitenant_platform` |
| `20261206142944` | `owner_bootstrap_and_tenant_boundaries` |
| `20261206143004` | `admin_profile_management_rpc` |
| `20261206143327` | `security_function_privileges_and_indexes` |
| `20261206144602` | `protect_root_super_admin_identity` |
| `20261206144721` | `restrict_learning_asset_uploads` |
| `20261206145303` | `class_groups_realtime_messaging` |
| `20261206145328` | `harden_profile_self_service_permissions` |
| `20261206145530` | `allow_scoped_admin_moderation_of_class_chats` |
| `20261206150001` | `username_only_authentication_and_superadmin_bootstrap` |
| `20261206150026` | `username_auth_rate_limiting` |
| `20261206150441` | `profile_self_and_scoped_admin_read_access` |
| `20261206150636` | `lock_down_profile_table_privileges` |
| `20261206150707` | `revoke_anonymous_security_definer_execution` |
| `20261206150711` | `grant_authenticated_role_helpers` |
| `20261207170848` | `fix_public_read_helpers_and_limit_curriculum_to_nine_subjects` |
| `20261207174407` | `add_structured_lesson_details_and_video_links` |
| `20261207181824` | `curriculum_terms_and_superadmin_lesson_deletion` |
| `20261207182328` | `cascade_lesson_dependents_on_superadmin_delete` |
| `20261210200319` | `ai_model_registry_and_vault_secrets` |
| `20261210203419` | `ai_personal_keys_and_permissions` |
| `20261210203820` | `ai_personal_provider_account_id` |
| `20261211160246` | `add_nvidia_nim_provider` |
| `20261211190007` | `enable_pg_net_for_secure_provider_validation` |
| `20261211190130` | `add_admin_usage_metrics_and_ai_events` |
| `20261213205229` | `ai_conversation_history` |
| `20261214103945` | `secure_ai_history_admin_read_and_voice_notes` |
| `20261214104406` | `align_admin_ai_metrics_and_restrict_metrics_rpc` |
| `20261214104834` | `replace_generic_lesson_examples_with_subject_specific_tasks` |
| `20261214104850` | `replace_generic_lesson_exercises_with_applied_practice` |
| `20261214104854` | `disable_openrouter_provider_without_available_credits` |
| `20261217115852` | `add_admin_managed_contact_channels` |
| `20261217194932` | `enforce_class_group_uniqueness` |
| `20261217200708` | `protect_audit_log_integrity` |
| `20261217201055` | `safe_class_group_lifecycle_and_audit` |
| `20261217201148` | `add_class_group_reactivation` |
| `20261217201523` | `optimize_rls_policies_and_fk_indexes` |
| `20261217202134` | `safe_student_account_deletion_support` |
| `20261217202440` | `cleanup_student_personal_provider_secrets` |
| `20261217202518` | `delete_orphaned_student_vault_secrets` |
| `20261217202555` | `require_active_profile_for_class_group_access` |
| `20261217203333` | `bem_exam_verification_workflow` |
| `20261217204052` | `require_active_profiles_for_personal_data_policies` |
| `20261217204423` | `optimize_active_profile_rls_initplans` |
| `20261217204423` | `optimize_active_profile_rls_initplans` |

- `20261219101644_guard_written_answer_review_submission.sql` ← سجل Supabase: `20261219101644` / `guard_written_answer_review_submission` (تمت مطابقة رقم الملف مع الإصدار الحي؛ لا تُعد إعادة تطبيقه على قاعدة الإنتاج).

## قرار السلامة
1. لا تشغّل `supabase db push` على الإنتاج في هذه الحالة.
2. لا تعدّل جدول `supabase_migrations.schema_migrations` ولا تحذف أي سجل.
3. لا تعِد تسمية ملفات الترحيل الأربعة ذات الإصدارات المختلفة بصورة تلقائية؛ يلزم استرجاع ملفاتها الأصلية أو إثبات تطابق محتواها مع التغييرات المطبقة.
4. لا يمكن اعتبار هذا الجرد baseline؛ إذ لا توجد في المستودع ملفات 27 ترحيلاً مطبقاً، كما لم يتوفر فرع تطوير منفصل لاختبار إعادة بناء قاعدة البيانات.
5. الخطوة الآمنة التالية هي الحصول على نسخة schema-only موثوقة من PostgreSQL، واستعادة ملفات الترحيلات الأصلية من نسخة احتياطية أو سجل CI، ثم إعادة البناء على قاعدة منفصلة ومقارنة المخطط والبيانات المرجعية قبل أي تغيير إنتاجي.

## منع الحسابات المعطلة من الوصول إلى الأقسام
- الملف: `supabase/migrations/20261217202555_require_active_profile_for_class_group_access.sql`.
- كشف الاختبار أن دالتي `can_manage_class_group` و`is_class_group_member` كانتا تسمحان للمعلم المعطل بالاحتفاظ بصلاحيات إدارة القسم وقراءة عضويته ما دام رمز JWT صالحاً، بسبب غياب فحص `profiles.is_active` في فرعي ملكية القسم والعضوية.
- أُصلحت الدالتان بحيث تتطلبان ملفاً نشطاً، وتُقيّدان ملكية القسم بالأدوار المناسبة، مع سحب التنفيذ من `PUBLIC` و`anon` والإبقاء على `authenticated` و`service_role`.
- اختُبر السلوك داخل معاملة متراجَع عنها بإنشاء مؤسسة وقسم وعضوية اختبار مؤقتة: قبل التعطيل كانت النتيجة `can_manage=true` و`is_member=true`، وبعد جعل الملف غير نشط أصبحت القيمتان `false`. أُعيد الاختبار بعد تطبيق الترحيل الحي وحصلنا على النتيجة نفسها؛ لم تبق بيانات الاختبار.
- عدد ترحيلات Supabase الحي أصبح 41، وعدد الملفات المحلية 14؛ لا يزال 27 ترحيلاً تاريخياً بلا ملف محلي مطابق بالاسم. لا يزال `db push` غير آمن.
- تحذيرات `SECURITY DEFINER` للزوار الثلاثة ما زالت ظاهرة لأن سياسات القراءة العامة الحالية تستدعي هذه الدوال؛ سحب صلاحية `anon` دون إعادة تصميم السياسات سيكسر الوصول العام. أجسام الدوال تقصر النتائج على `auth.uid()` وتعيد قيماً فارغة/false للزائر. تحذيرات الدوال الـ12 للمستخدمين المسجلين تحتاج اختباراً وظيفياً لكل RPC؛ فليست كل صلاحية تنفيذ ثغرة بحد ذاتها.
- تحذير حماية كلمات المرور المسربة ما زال إعداداً خارجياً في Supabase Auth، ولم يُغيّر من قاعدة البيانات.

## ملاحظات تحقق مرتبطة بالمخطط الحي
- جدول `class_groups` لا يحتوي سجلات وقت الفحص.
- يوجد فهرس فريد على `invite_code`، وأضيف فهرس فريد يمنع تكرار اسم القسم بعد تطبيع Unicode والمسافات وحالة الأحرف ضمن المؤسسة والسنة الدراسية.
- دالة `join_class_group` تتحقق من الحساب النشط، والدور المسموح، ونشاط القسم، ومطابقة المؤسسة؛ وتمنع المعلم من الانضمام إلا إلى قسمه.
- طُبقت تغييرات DDL صغيرة عبر ترحيلات رسمية موثقة بعد اختبارها داخل معاملات متراجَع عنها؛ لم تُستخدم `db push` أو reset أو تعديلات يدوية لسجل الترحيلات.


## محاولة استعادة ملفات الترحيل القديمة
- فُحص تاريخ GitHub للمسار `supabase/migrations` عبر سجل commits؛ لم تُستعد منه ملفات SQL تطابق الإصدارات الـ27 المفقودة. بقيت 4 ملفات محلية بأسماء موجودة في Supabase لكن بإصدارات مختلفة.
- لم تُنشأ قاعدة فرعية للاختبار؛ عرض Supabase تكلفة فرع قدرها **0.01344 دولار لكل ساعة**. يلزم أخذ موافقة صريحة على هذه التكلفة قبل إنشاء الفرع. لم تُفرض أي تكلفة ولم يتغير المشروع.
- إلى حين استعادة ملفات SQL أو إعداد baseline موثوق واختباره على بيئة منفصلة، يظل `db push` وreset وتعديل تاريخ الترحيلات محظوراً.


## قائمة الترحيلات الـ27 التي لم تُستعد من GitHub
جرى الاستعلام عن تاريخ commits لكل مسار بالاسم الكامل في المستودع، وكانت النتيجة صفر commits لكل ملف. كما لم يظهر أي ملف مطابق في شجرة أي فرع من الفروع الثمانية التي فُحصت.

| الإصدار | اسم الترحيل |
|---|---|
| 20261206142903 | foundation_multitenant_platform |
| 20261206142944 | owner_bootstrap_and_tenant_boundaries |
| 20261206143004 | admin_profile_management_rpc |
| 20261206143327 | security_function_privileges_and_indexes |
| 20261206144602 | protect_root_super_admin_identity |
| 20261206144721 | restrict_learning_asset_uploads |
| 20261206145303 | class_groups_realtime_messaging |
| 20261206145328 | harden_profile_self_service_permissions |
| 20261206145530 | allow_scoped_admin_moderation_of_class_chats |
| 20261206150001 | username_only_authentication_and_superadmin_bootstrap |
| 20261206150026 | username_auth_rate_limiting |
| 20261206150441 | profile_self_and_scoped_admin_read_access |
| 20261206150636 | lock_down_profile_table_privileges |
| 20261206150707 | revoke_anonymous_security_definer_execution |
| 20261206150711 | grant_authenticated_role_helpers |
| 20261207181824 | curriculum_terms_and_superadmin_lesson_deletion |
| 20261207182328 | cascade_lesson_dependents_on_superadmin_delete |
| 20261210203419 | ai_personal_keys_and_permissions |
| 20261211190007 | enable_pg_net_for_secure_provider_validation |
| 20261211190130 | add_admin_usage_metrics_and_ai_events |
| 20261213205229 | ai_conversation_history |
| 20261214103945 | secure_ai_history_admin_read_and_voice_notes |
| 20261214104406 | align_admin_ai_metrics_and_restrict_metrics_rpc |
| 20261214104834 | replace_generic_lesson_examples_with_subject_specific_tasks |
| 20261214104850 | replace_generic_lesson_exercises_with_applied_practice |
| 20261214104854 | disable_openrouter_provider_without_available_credits |
| 20261217115852 | add_admin_managed_contact_channels |

**القرار:** لم يُنشأ أي SQL تخميني لهذه الإصدارات. المصدر المطلوب للاستعادة هو نسخة احتياطية أصلية، سجل CI/نشر قديم يحوي ملفات SQL، أو تصدير schema موثوق مع بيانات migration metadata؛ ولا يكفي استخراج تعريفات الجداول الحالية لإعادة إنشاء ترتيب الترحيلات التاريخي.


## إعادة فحص مصادر الاستعادة — 2026-12-19

- أُعيد فحص الفروع الثمانية الحالية، وPull Requests #1–#6 وسجل commits لمسار supabase/migrations؛ لم يظهر ملف SQL مطابق لأي من الإصدارات السبعة والعشرين المفقودة.
- لم يُعثر على tags عبر واجهة Git refs المتاحة (أعادت 404 عند طلب git/refs/tags؛ لا أتعامل مع ذلك كدليل على غياب tags من كل واجهة GitHub).
- فُحصت حزم المصدر المحفوظة كـGitHub Actions artifacts. الحزمة الأحدث من التشغيل 50494647316 (commit 94ccf2922a0a3d9fedbf1fc614bf221b089ed95e) تحتوي 24 ملف ترحيل محلياً فقط. كما فُحصت حزمة مبكرة من 2026-12-07 (artifact 16086389388) واحتوت ملفي SQL فقط. لم تظهر ملفات الإصدارات السبعة والعشرين في هاتين الحزمتين.
- نتيجة إعادة الفحص: لا يوجد SQL أصلي مستعاد يمكن نسبته بأمان إلى الترحيلات السبعة والعشرين. لا تُنشأ ملفات تاريخية بأسمائها أو أرقامها اعتماداً على أسماء السجل فقط.
- جرد المخطط الحي الحالي محفوظ في docs/database/schema-inventory-2026-12-19.md؛ وهو جرد وصفي وليس baseline لإعادة البناء.

## 2026-12-24 — 7.2 migration version reconciliation evidence

The live Supabase migration registry contains the same nine migration names as the branch, but the registry versions were generated at application time rather than taken from the checked-in filenames. This is a migration-history key mismatch. No SQL was executed to alter the registry directly.

| Checked-in migration version | Name | Current remote registry version |
|---|---|---|
| 20261219153000 | add_resumable_learning_assessments | 20261224072652 |
| 20261219202000 | student_owned_class_groups | 20261224072654 |
| 20261219215000 | practice_question_generation_governance | 20261224072656 |
| 20261219221000 | practice_question_review_editor | 20261224072659 |
| 20261219223000 | resumable_bem_exam_sessions | 20261224072701 |
| 20261220190000 | secure_practice_sessions_inventory_families | 20261224072703 |
| 20261220230000 | ai_provider_free_qualification | 20261224072705 |
| 20261221090000 | practice_inventory_review_lifecycle | 20261224072707 |
| 20261224082500 | fix_practice_session_answer_initial_version | 20261224072848 |

### Safe CLI reconciliation procedure

The nine matching names and live schema inventory were inspected. The migration bodies are exercised by the isolated PostgreSQL 16/17 CI workflow. The appropriate Supabase CLI operation is migration repair (history-only; it does not execute migration SQL), not db push.

Do not run until the live schema preflight is repeated and the mapping above is still exact:

1. Run `supabase migration list --remote` and save its output.
2. Mark the nine operational surrogate versions as reverted with the Supabase CLI v3 command:
   `supabase migration repair 20261224072652 20261224072654 20261224072656 20261224072659 20261224072701 20261224072703 20261224072705 20261224072707 20261224072848 --status reverted --remote`.
3. Mark the nine checked-in versions as applied:
   `supabase migration repair 20261219153000 20261219202000 20261219215000 20261219221000 20261219223000 20261220190000 20261220230000 20261221090000 20261224082500 --status applied --remote`.
4. Run `supabase migration list --remote` again and confirm every local version matches one remote version, with no missing or extra rows.
5. Re-run read-only schema checks and CI migration tests. Do not run `db push` as part of this procedure.

This procedure was documented but not executed in this run because the connected Supabase tools expose SQL/migration application, not the authenticated Supabase CLI repair command; no Supabase CLI/db-password credentials are available in this execution surface. The production history table was intentionally left untouched rather than edited directly or repaired speculatively.