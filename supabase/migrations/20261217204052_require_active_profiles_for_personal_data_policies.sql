-- Revoke residual access from accounts whose profiles have been deactivated.
ALTER POLICY "Users manage own AI conversations" ON public.ai_conversations
USING (user_id = auth.uid() AND public.current_profile_role() IS NOT NULL)
WITH CHECK (user_id = auth.uid() AND public.current_profile_role() IS NOT NULL);

ALTER POLICY "Users manage own AI conversation messages" ON public.ai_conversation_messages
USING (
  user_id = auth.uid()
  AND public.current_profile_role() IS NOT NULL
  AND EXISTS (
    SELECT 1 FROM public.ai_conversations c
    WHERE c.id = ai_conversation_messages.conversation_id
      AND c.user_id = auth.uid()
  )
)
WITH CHECK (
  user_id = auth.uid()
  AND public.current_profile_role() IS NOT NULL
  AND EXISTS (
    SELECT 1 FROM public.ai_conversations c
    WHERE c.id = ai_conversation_messages.conversation_id
      AND c.user_id = auth.uid()
  )
);

ALTER POLICY platform_usage_events_insert_own_lesson_view ON public.platform_usage_events
WITH CHECK (
  user_id = auth.uid()
  AND event_type = 'lesson_view'
  AND lesson_id IS NOT NULL
  AND public.current_profile_role() IS NOT NULL
);

ALTER POLICY profiles_update_own_name ON public.profiles
USING (id = auth.uid() AND public.current_profile_role() IS NOT NULL)
WITH CHECK (id = auth.uid() AND public.current_profile_role() IS NOT NULL);

ALTER POLICY notifications_read_own ON public.user_notifications
USING (user_id = auth.uid() AND public.current_profile_role() IS NOT NULL);

ALTER POLICY notifications_update_own ON public.user_notifications
USING (user_id = auth.uid() AND public.current_profile_role() IS NOT NULL)
WITH CHECK (user_id = auth.uid() AND public.current_profile_role() IS NOT NULL);

ALTER POLICY "Only super admins manage contact channels" ON public.contact_channels
USING (public.is_super_admin())
WITH CHECK (public.is_super_admin());

ALTER POLICY "Public can view active contact channels" ON public.contact_channels
USING (is_active = true OR public.is_super_admin());

ALTER POLICY "Users manage own AI voice notes" ON storage.objects
USING (
  bucket_id = 'ai-voice-notes'
  AND (storage.foldername(name))[1] = auth.uid()::text
  AND public.current_profile_role() IS NOT NULL
)
WITH CHECK (
  bucket_id = 'ai-voice-notes'
  AND (storage.foldername(name))[1] = auth.uid()::text
  AND public.current_profile_role() IS NOT NULL
);