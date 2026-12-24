drop policy if exists "signed in upload learning assets" on storage.objects;
create policy "authorized educators upload learning assets"
on storage.objects for insert to authenticated
with check (
 bucket_id='learning-assets'
 and public.current_profile_role() in ('super_admin','institution_admin','teacher')
);
