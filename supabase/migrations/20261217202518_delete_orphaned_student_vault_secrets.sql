-- Return only the IDs of a student's personal Vault secrets to the
-- service-role-only deletion workflow; never return decrypted values.
CREATE OR REPLACE FUNCTION public.admin_student_deletion_data(p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'storage'
AS $function$
DECLARE
  v_profile record;
  v_voice_paths text[];
  v_secret_ids uuid[];
BEGIN
  SELECT p.id,p.username,p.full_name,p.role INTO v_profile
  FROM public.profiles p WHERE p.id=p_user_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'student not found'; END IF;
  IF v_profile.role <> 'student' THEN RAISE EXCEPTION 'student account required'; END IF;
  SELECT coalesce(array_agg(o.name ORDER BY o.name),ARRAY[]::text[]) INTO v_voice_paths
  FROM storage.objects o WHERE o.bucket_id='ai-voice-notes' AND o.owner_id=p_user_id::text;
  SELECT coalesce(array_agg(k.secret_id),ARRAY[]::uuid[]) INTO v_secret_ids
  FROM public.ai_user_provider_keys k WHERE k.user_id=p_user_id;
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
    'personal_keys',cardinality(v_secret_ids),
    'personal_secret_ids',to_jsonb(v_secret_ids),
    'voice_notes',cardinality(v_voice_paths),
    'voice_note_paths',to_jsonb(v_voice_paths),
    'class_files',(SELECT count(*) FROM storage.objects WHERE bucket_id='class-chat-files' AND owner_id=p_user_id::text)
  );
END;
$function$;

-- Called only after the Edge Function authenticates the super-admin and
-- deletes the auth user. The IDs come from the service-role-only preview RPC.
CREATE OR REPLACE FUNCTION public.admin_delete_vault_secrets(p_secret_ids uuid[])
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'vault'
AS $function$
DECLARE v_deleted integer:=0;
BEGIN
  IF coalesce(cardinality(p_secret_ids),0)=0 THEN RETURN 0; END IF;
  DELETE FROM vault.secrets WHERE id=ANY(p_secret_ids);
  GET DIAGNOSTICS v_deleted=ROW_COUNT;
  RETURN v_deleted;
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_delete_vault_secrets(uuid[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_vault_secrets(uuid[]) TO service_role;
DROP FUNCTION IF EXISTS public.admin_delete_student_personal_keys(uuid);

-- Rollback: restore the previous deletion preview and recreate the
-- service-role-only admin_delete_student_personal_keys function if needed.
