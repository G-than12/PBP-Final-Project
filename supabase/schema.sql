-- SimpanIn Supabase PostgreSQL Schema & Row Level Security (RLS)
-- Jalankan seluruh script ini di Supabase Dashboard -> SQL Editor -> New Query.

-- 1. Tabel Collections
create table if not exists public.collections (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  color text not null default '#8FC9FF',
  icon text not null default 'folder',
  is_system boolean not null default false,
  parent_id text null,
  created_at bigint not null,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz null,
  primary key (user_id, id)
);

-- 2. Tabel Saved Items
create table if not exists public.saved_items (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  url text not null,
  title text not null,
  description text not null default '',
  source text not null default 'Web',
  collection_id text not null,
  is_pinned boolean not null default false,
  is_reviewed boolean not null default false,
  tags text[] not null default '{}',
  notes text not null default '',
  image text null,
  author text null,
  deadline bigint null,
  reminder_timing text null,
  custom_reminder_time bigint null,
  created_at bigint not null,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz null,
  primary key (user_id, id)
);

-- 3. Tabel User Settings
create table if not exists public.user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  dark_mode boolean not null default false,
  home_title text[] not null default array['Simpan sekarang.', 'Temukan kapan saja.'],
  cloud_sync_enabled boolean not null default true,
  auto_extract_metadata boolean not null default true,
  notifications_enabled boolean not null default false,
  updated_at timestamptz not null default now()
);

-- Migrasi aman untuk database yang sudah ada (idempoten)
alter table public.collections add column if not exists updated_at timestamptz not null default now();
alter table public.collections add column if not exists deleted_at timestamptz null;
alter table public.saved_items add column if not exists updated_at timestamptz not null default now();
alter table public.saved_items add column if not exists deleted_at timestamptz null;

-- Index untuk query cepat per user & tombstone sync
create index if not exists idx_collections_user on public.collections(user_id);
create index if not exists idx_collections_deleted on public.collections(user_id, deleted_at);
create index if not exists idx_saved_items_user on public.saved_items(user_id);
create index if not exists idx_saved_items_collection on public.saved_items(user_id, collection_id);
create index if not exists idx_saved_items_deleted on public.saved_items(user_id, deleted_at);

-- Aktifkan Row Level Security (RLS)
alter table public.collections enable row level security;
alter table public.saved_items enable row level security;
alter table public.user_settings enable row level security;

-- Policy: setiap user hanya bisa membaca/menulis datanya sendiri
drop policy if exists "Users can manage own collections" on public.collections;
create policy "Users can manage own collections"
  on public.collections
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can manage own saved_items" on public.saved_items;
create policy "Users can manage own saved_items"
  on public.saved_items
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can manage own user_settings" on public.user_settings;
create policy "Users can manage own user_settings"
  on public.user_settings
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 4. Storage Bucket & Policy untuk Thumbnail Tautan (tahan kedaluwarsa CDN)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'thumbnails',
  'thumbnails',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Public can read thumbnails" on storage.objects;
create policy "Public can read thumbnails"
  on storage.objects
  for select
  using (bucket_id = 'thumbnails');

drop policy if exists "Users can upload own thumbnails" on storage.objects;
create policy "Users can upload own thumbnails"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'thumbnails'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Users can update own thumbnails" on storage.objects;
create policy "Users can update own thumbnails"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'thumbnails'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'thumbnails'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Users can delete own thumbnails" on storage.objects;
create policy "Users can delete own thumbnails"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'thumbnails'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
