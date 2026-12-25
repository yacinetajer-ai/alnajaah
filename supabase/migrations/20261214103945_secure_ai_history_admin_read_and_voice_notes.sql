-- Preserve strict per-user isolation; grant read-only conversation oversight to the super-admin role.
create policy "Super admins can read AI conversations"
on public.ai_conversations
for select
to authenticated
using (public.is_super_admin());

create policy "Super admins can read AI conversation messages"
on public.ai_conversation_messages
for select
to authenticated
using (public.is_super_admin());

-- Private bucket for recorded voice notes. Object paths must begin with the owning user's UUID.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('ai-voice-notes','ai-voice-notes',false,10485760,array['audio/webm','audio/ogg','audio/mp4','audio/mpeg','audio/wav','audio/x-m4a'])
on conflict (id) do update set public=false, file_size_limit=10485760;

create policy "Users manage own AI voice notes"
on storage.objects
for all
to authenticated
using (bucket_id='ai-voice-notes' and (storage.foldername(name))[1]=(select auth.uid())::text)
with check (bucket_id='ai-voice-notes' and (storage.foldername(name))[1]=(select auth.uid())::text);

create policy "Super admins read AI voice notes"
on storage.objects
for select
to authenticated
using (bucket_id='ai-voice-notes' and public.is_super_admin());
