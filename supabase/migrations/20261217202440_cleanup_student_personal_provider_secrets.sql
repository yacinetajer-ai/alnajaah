-- Extend the deletion preview with the number of user-owned provider keys.
CREATE OR REPLACE FUNCTION public.admin_student_deletion_data(p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'storage'
AS $function$
DECLARE
  v_profile record;
  v_voice_paths text[];
BEGIN
  SELECT p.id,p.username,p.full_name,p.role INTO v_profile
  FROM public.profiles p WHERE p.id=p_user_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'student not found'; END IF;
  IF v_profile.role <> 'student' THEN RAISE EXCEPTION 'student account required'; END IF;
  SELECT coalesce(array_agg(o.name ORDER BY o.name),ARRAY[]::text[]) INTO v_voice_paths
  FROM storage.objects o
  WHERE o.bucket_id='ai-voice-notes' AND o.owner_id=p_user_id::text;
  RETURN jsonb_build_object(
    'username',v_profile.username,
    'full_name',v_profile.full_name,
    'ai_conversations',(SELECT count(*) FROM public.ai_conversations WHERE user_id=p_user_id),
    'ai_messages',(SELECT count(*) FROM public.ai_conversation_messages WHERE user_id=p_user_id),
    'class_messages',(SELECT count(*) FROM public.class_messages WHERE sender_id=p_user_id),
    'group_memberships',(SELECT count(*) FROM public.class_group_members WHERE user_id=p_user_id),
    'owned_groups',(SELECT count(*) FROM public.class_groups WHERE teacher_id=p_user_id),
    'lesson_progress',(SELECT count(*) FROM public.lesson_progress WHERE student_id=p_user_id),
    'favorites',(SELECT count(*) FROM public.favorites WHERE student_id=p_user_id),
    'enrollments',(SELECT count(*) FROM public.enrollments WHERE student_id=p_user_id),
    'notifications',(SELECT count(*) FROM public.user_notifications WHERE user_id=p_user_id),
    'personal_keys',(SELECT count(*) FROM public.ai_user_provider_keys WHERE user_id=p_user_id),
    'voice_notes',cardinality(v_voice_paths),
    'voice_note_paths',to_jsonb(v_voice_paths),
    'class_files',(SELECT count(*) FROM storage.objects WHERE bucket_id='class-chat-files' AND owner_id=p_user_id::text)
  );
END;
$function$;

-- Delete only the personal Vault secrets referenced by a user's personal-key
-- rows. The function is service-role-only and is called after super-admin
-- authorization in the account-deletion Edge Function.
CREATE OR REPLACE FUNCTION public.admin_delete_student_personal_keys(p_user_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'vault'
AS $function$
DECLARE
  v_secret_ids uuid[];
  v_deleted integer:=0;
BEGIN
  SELECT coalesce(array_agg(secret_id),ARRAY[]::uuid[]) INTO v_secret_ids
  FROM public.ai_user_provider_keys WHERE user_id=p_user_id;
  IF cardinality(v_secret_ids)>0 THEN
    DELETE FROM vault.secrets WHERE id=ANY(v_secret_ids);
    GET DIAGNOSTICS v_deleted=ROW_COUNT;
  END IF;
  DELETE FROM public.ai_user_provider_keys WHERE user_id=p_user_id;
  RETURN v_deleted;
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_delete_student_personal_keys(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_student_personal_keys(uuid) TO service_role;

-- Rollback: restore the previous deletion-preview function and drop
-- admin_delete_student_personal_keys(uuid).
