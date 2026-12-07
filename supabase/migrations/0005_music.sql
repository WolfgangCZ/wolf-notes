-- Music: user-uploaded audio files and YouTube links + playlists + tags (combat, tavern, forest, ...).
-- Files live in the private bucket "audio" (<uid>/<uuid>.<ext>); YouTube tracks only store the video id.
-- Not part of the nightly Markdown/images backup (only the pg_dump has the metadata) – the user keeps the originals.
create table if not exists public.tracks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null default '',
  path text not null,
  mime text,
  size bigint,
  duration real,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.tracks add column if not exists kind text not null default 'file';
alter table public.tracks add column if not exists youtube_id text;
alter table public.tracks add column if not exists tags text[] not null default '{}';
alter table public.tracks alter column path drop not null;
alter table public.tracks drop constraint if exists tracks_kind_check;
alter table public.tracks add constraint tracks_kind_check check (
  (kind = 'file' and path is not null) or (kind = 'youtube' and youtube_id ~ '^[A-Za-z0-9_-]{11}$'));
create index if not exists tracks_user_idx on public.tracks (user_id, created_at);

create table if not exists public.playlists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null default '',
  track_ids uuid[] not null default '{}',
  position double precision not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists playlists_user_idx on public.playlists (user_id, position);

do $$
declare t text;
begin
  foreach t in array array['tracks', 'playlists'] loop
    execute format('drop trigger if exists %I_touch on public.%I', t, t);
    execute format('create trigger %I_touch before update on public.%I for each row execute function public.touch_updated_at()', t, t);
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists own_rows on public.%I', t);
    execute format('create policy own_rows on public.%I for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('revoke all on public.%I from anon', t);
  end loop;
end $$;

-- 50 MB = the project's global upload limit (Supabase free plan).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('audio', 'audio', false, 52428800,
  array['audio/mpeg', 'audio/mp4', 'audio/aac', 'audio/ogg', 'audio/wav', 'audio/flac', 'audio/webm'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "audio own select" on storage.objects;
drop policy if exists "audio own insert" on storage.objects;
drop policy if exists "audio own update" on storage.objects;
drop policy if exists "audio own delete" on storage.objects;
create policy "audio own select" on storage.objects for select to authenticated
  using (bucket_id = 'audio' and (storage.foldername(name))[1] = auth.uid()::text);
-- Guests (anonymous users) can't upload music – it would eat the owner's storage quota.
create policy "audio own insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'audio' and (storage.foldername(name))[1] = auth.uid()::text
    and not coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false));
create policy "audio own update" on storage.objects for update to authenticated
  using (bucket_id = 'audio' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "audio own delete" on storage.objects for delete to authenticated
  using (bucket_id = 'audio' and (storage.foldername(name))[1] = auth.uid()::text);
