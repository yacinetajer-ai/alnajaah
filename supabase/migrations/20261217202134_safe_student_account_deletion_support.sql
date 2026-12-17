-- Allow classroom messages to survive account deletion without retaining
-- a direct sender reference. The UI renders NULL sender_id as "مستخدم محذوف".
ALTER TABLE public.class_messages ALTER COLUMN sender_id DROP NOT NULL;
ALTER TABLE public.class_messages DROP CONSTRAINT class_messages_sender_id_fkey;
ALTER TABLE public.class_messages ADD CONSTRAINT class_messages_sender_id_fkey
  FOREIGN KEY (sender_id) REFERENCES auth.users(id) ON DELETE SET NULL;

-- Service-role-only preview used by the super-admin deletion Edge Function.
-- It returns counts and private voice-note paths, never exposed to browser roles.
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
  SELECT p.id,p.username,p.full_name,p.role
  INTO v_profile
  FROM public.profiles p
  WHERE p.id=p_user_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'student not found'; END IF;
  IF v_profile.role <> 'student' THEN RAISE EXCEPTION 'student account required'; END IF;

  SELECT coalesce(array_agg(o.name ORDER BY o.name),ARRAY[]::text[])
  INTO v_voice_paths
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
    'voice_notes',cardinality(v_voice_paths),
    'voice_note_paths',to_jsonb(v_voice_paths),
    'class_files',(SELECT count(*) FROM storage.objects WHERE bucket_id='class-chat-files' AND owner_id=p_user_id::text)
  );
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_student_deletion_data(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_student_deletion_data(uuid) TO service_role;

-- Rollback: restore the previous NOT NULL / ON DELETE RESTRICT constraint
-- only after confirming no NULL sender_id records exist; then drop the preview RPC.
