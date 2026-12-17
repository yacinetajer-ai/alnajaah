ALTER POLICY "Users manage own AI conversations" ON public.ai_conversations
USING (user_id = (select auth.uid()) AND (select public.current_profile_role()) IS NOT NULL)
WITH CHECK (user_id = (select auth.uid()) AND (select public.current_profile_role()) IS NOT NULL);

ALTER POLICY "Users manage own AI conversation messages" ON public.ai_conversation_messages
USING (
  user_id = (select auth.uid())
  AND (select public.current_profile_role()) IS NOT NULL
  AND EXISTS (
    SELECT 1 FROM public.ai_conversations c
    WHERE c.id = ai_conversation_messages.conversation_id
      AND c.user_id = (select auth.uid())
  )
)
WITH CHECK (
  user_id = (select auth.uid())
  AND (select public.current_profile_role()) IS NOT NULL
  AND EXISTS (
    SELECT 1 FROM public.ai_conversations c
    WHERE c.id = ai_conversation_messages.conversation_id
      AND c.user_id = (select auth.uid())
  )
);

ALTER POLICY platform_usage_events_insert_own_lesson_view ON public.platform_usage_events
WITH CHECK (
  user_id = (select auth.uid())
  AND event_type = 'lesson_view'
  AND lesson_id IS NOT NULL
  AND (select public.current_profile_role()) IS NOT NULL
);

ALTER POLICY profiles_update_own_name ON public.profiles
USING (id = (select auth.uid()) AND (select public.current_profile_role()) IS NOT NULL)
WITH CHECK (id = (select auth.uid()) AND (select public.current_profile_role()) IS NOT NULL);

ALTER POLICY notifications_read_own ON public.user_notifications
USING (user_id = (select auth.uid()) AND (select public.current_profile_role()) IS NOT NULL);

ALTER POLICY notifications_update_own ON public.user_notifications
USING (user_id = (select auth.uid()) AND (select public.current_profile_role()) IS NOT NULL)
WITH CHECK (user_id = (select auth.uid()) AND (select public.current_profile_role()) IS NOT NULL);
