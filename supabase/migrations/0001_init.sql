-- Wolf Notes: initial schema
-- Hierarchy: notebooks > sections > pages (pages can nest via parent_id)
-- Everything is soft-deleted (deleted_at) and purged after 30 days by pg_cron.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- helpers
create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------- notebooks
create table if not exists public.notebooks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null default 'Untitled notebook',
  color text,
  icon text,
  position double precision not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index if not exists notebooks_user_idx on public.notebooks(user_id);

-- ---------------------------------------------------------------- sections
create table if not exists public.sections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  notebook_id uuid not null references public.notebooks(id) on delete cascade,
  title text not null default 'Untitled section',
  color text,
  position double precision not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index if not exists sections_notebook_idx on public.sections(notebook_id);

-- ---------------------------------------------------------------- pages
create table if not exists public.pages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  section_id uuid not null references public.sections(id) on delete cascade,
  parent_id uuid references public.pages(id) on delete set null,
  title text not null default '',
  icon text,
  content jsonb not null default '{"type":"doc","content":[]}'::jsonb,
  content_text text not null default '',
  tags text[] not null default '{}',
  link_ids uuid[] not null default '{}',
  image_paths text[] not null default '{}',
  position double precision not null default 0,
  pinned boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  fts tsvector generated always as (
    setweight(to_tsvector('simple', coalesce(title, '')), 'A') ||
    setweight(to_tsvector('simple', coalesce(content_text, '')), 'B')
  ) stored
);
create index if not exists pages_section_idx on public.pages(section_id);
create index if not exists pages_parent_idx on public.pages(parent_id);
create index if not exists pages_fts_idx on public.pages using gin(fts);
create index if not exists pages_links_idx on public.pages using gin(link_ids);
create index if not exists pages_tags_idx on public.pages using gin(tags);
create index if not exists pages_updated_idx on public.pages(updated_at desc);

-- ---------------------------------------------------------------- page versions (history)
create table if not exists public.page_versions (
  id uuid primary key default gen_random_uuid(),
  page_id uuid not null references public.pages(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default '',
  content jsonb not null,
  reason text not null default 'auto', -- auto | conflict | restore | manual
  created_at timestamptz not null default now()
);
create index if not exists page_versions_page_idx on public.page_versions(page_id, created_at desc);

-- Snapshot the OLD state at most once per 10 minutes of editing.
create or replace function public.pages_snapshot() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (old.content is distinct from new.content or old.title is distinct from new.title)
     and old.content_text <> ''
     and not exists (
       select 1 from public.page_versions v
       where v.page_id = old.id and v.created_at > now() - interval '10 minutes'
     ) then
    insert into public.page_versions(page_id, user_id, title, content, reason)
    values (old.id, old.user_id, old.title, old.content, 'auto');
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------- D&D: encounters (initiative / turn tracker)
create table if not exists public.encounters (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  page_id uuid references public.pages(id) on delete set null,
  title text not null default 'Encounter',
  round integer not null default 1,
  turn integer not null default 0,
  started boolean not null default false,
  combatants jsonb not null default '[]'::jsonb,
  log jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index if not exists encounters_user_idx on public.encounters(user_id, updated_at desc);

-- Saved party members / monsters for quick-adding into encounters
create table if not exists public.combatant_presets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  is_player boolean not null default false,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Per-user settings blob (theme, last opened page, dice history, ...)
create table if not exists public.user_settings (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- triggers
do $$
declare t text;
begin
  foreach t in array array['notebooks','sections','pages','encounters','combatant_presets','user_settings'] loop
    execute format('drop trigger if exists %I_touch on public.%I', t, t);
    execute format('create trigger %I_touch before update on public.%I for each row execute function public.touch_updated_at()', t, t);
  end loop;
end $$;

drop trigger if exists pages_snapshot on public.pages;
create trigger pages_snapshot before update on public.pages
  for each row execute function public.pages_snapshot();

-- ---------------------------------------------------------------- RLS
do $$
declare t text;
begin
  foreach t in array array['notebooks','sections','pages','page_versions','encounters','combatant_presets','user_settings'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists own_rows on public.%I', t);
    execute format('create policy own_rows on public.%I for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
  end loop;
end $$;

-- page_versions.user_id must default too (inserted by the client on conflicts)
alter table public.page_versions alter column user_id set default auth.uid();

-- ---------------------------------------------------------------- search
create or replace function public.search_pages(q text, max_results int default 30)
returns table(id uuid, title text, section_id uuid, snippet text, rank real, updated_at timestamptz)
language sql stable security invoker set search_path = public as $$
  with terms as (
    select string_agg(quote_literal(w) || ':*', ' & ') as tsq
    from regexp_split_to_table(lower(trim(q)), '\s+') w
    where w <> ''
  ), query as (
    select to_tsquery('simple', tsq) as tq from terms where tsq is not null
  )
  select p.id, p.title, p.section_id,
         ts_headline('simple', p.content_text, query.tq,
           'MaxWords=18, MinWords=6, StartSel=<mark>, StopSel=</mark>, MaxFragments=1') as snippet,
         ts_rank(p.fts, query.tq) as rank,
         p.updated_at
  from public.pages p
  join public.sections s on s.id = p.section_id
  join public.notebooks n on n.id = s.notebook_id
  cross join query
  where p.deleted_at is null and s.deleted_at is null and n.deleted_at is null
    and (p.fts @@ query.tq or p.title ilike '%' || trim(q) || '%')
  order by rank desc, p.updated_at desc
  limit max_results;
$$;

-- Latest change across all user data (used by the nightly backup to skip unchanged days)
create or replace function public.last_change() returns timestamptz
language sql stable security definer set search_path = public as $$
  select greatest(
    (select max(greatest(updated_at, coalesce(deleted_at, updated_at))) from public.notebooks),
    (select max(greatest(updated_at, coalesce(deleted_at, updated_at))) from public.sections),
    (select max(greatest(updated_at, coalesce(deleted_at, updated_at))) from public.pages),
    (select max(updated_at) from public.encounters),
    (select max(updated_at) from public.combatant_presets),
    (select max(created_at) from storage.objects where bucket_id = 'images'),
    (select max(deleted_at) from public.pages)
  );
$$;
revoke all on function public.last_change() from public, anon, authenticated;

-- ---------------------------------------------------------------- storage (images)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('images', 'images', false, 20971520, array['image/png','image/jpeg','image/webp','image/gif','image/svg+xml','image/avif'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "images own select" on storage.objects;
drop policy if exists "images own insert" on storage.objects;
drop policy if exists "images own update" on storage.objects;
drop policy if exists "images own delete" on storage.objects;
create policy "images own select" on storage.objects for select to authenticated
  using (bucket_id = 'images' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "images own insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'images' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "images own update" on storage.objects for update to authenticated
  using (bucket_id = 'images' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "images own delete" on storage.objects for delete to authenticated
  using (bucket_id = 'images' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------------------------------------------------------------- realtime (live turn tracker across devices)
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'encounters') then
    alter publication supabase_realtime add table public.encounters;
  end if;
end $$;

-- ---------------------------------------------------------------- daily purge of trash (30 days) and old versions
create extension if not exists pg_cron;

create or replace function public.purge_trash() returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from public.notebooks where deleted_at < now() - interval '30 days';
  delete from public.sections  where deleted_at < now() - interval '30 days';
  delete from public.pages     where deleted_at < now() - interval '30 days';
  delete from public.encounters where deleted_at < now() - interval '30 days';
  -- keep all versions from the last 90 days, plus the newest 30 per page forever
  delete from public.page_versions v
  where v.created_at < now() - interval '90 days'
    and v.id not in (
      select id from (
        select id, row_number() over (partition by page_id order by created_at desc) rn
        from public.page_versions
      ) x where rn <= 30
    );
end $$;
revoke all on function public.purge_trash() from public, anon, authenticated;

select cron.unschedule(jobid) from cron.job where jobname = 'wolf-notes-purge';
select cron.schedule('wolf-notes-purge', '15 2 * * *', 'select public.purge_trash()');
