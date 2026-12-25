create table if not exists public.contact_channels (
  id uuid primary key default gen_random_uuid(),
  channel_type text not null check (channel_type in ('phone','whatsapp','email','facebook','instagram','telegram','website','other')),
  label text not null,
  value text not null,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.contact_channels enable row level security;
grant select on public.contact_channels to anon, authenticated;
grant insert, update, delete on public.contact_channels to authenticated;
drop policy if exists "Public can view active contact channels" on public.contact_channels;
create policy "Public can view active contact channels" on public.contact_channels
for select to anon, authenticated using (is_active = true or exists (
  select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'super_admin'
));
drop policy if exists "Only super admins manage contact channels" on public.contact_channels;
create policy "Only super admins manage contact channels" on public.contact_channels
for all to authenticated using (
  exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'super_admin')
) with check (
  exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'super_admin')
);
create index if not exists contact_channels_active_sort_idx on public.contact_channels (is_active, sort_order, created_at);
