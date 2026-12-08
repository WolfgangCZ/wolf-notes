-- Character sheets (player characters). `data` holds the whole sheet (lib/character.ts).
-- A sheet can be shared with its player through a secret link (/share#<token>): the player can read and
-- edit that one sheet without signing in. Access goes only through the two SECURITY DEFINER functions
-- below (anon has no table access at all), so the link never reveals anything else.
create table if not exists public.characters (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  notebook_id uuid references public.notebooks(id) on delete set null,
  name text not null default '',
  data jsonb not null default '{}'::jsonb,
  share_token text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
alter table public.characters drop constraint if exists characters_token_check;
alter table public.characters add constraint characters_token_check
  check (share_token is null or share_token ~ '^[A-Za-z0-9_-]{32,64}$');
create index if not exists characters_user_idx on public.characters (user_id, name);

drop trigger if exists characters_touch on public.characters;
create trigger characters_touch before update on public.characters
  for each row execute function public.touch_updated_at();

alter table public.characters enable row level security;
drop policy if exists own_rows on public.characters;
create policy own_rows on public.characters for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on public.characters to authenticated;
grant all on public.characters to service_role;
revoke all on public.characters from anon;

-- Merge a patch into the sheet (top-level keys), so the owner, the player and the combat tracker can edit
-- different parts at the same time without overwriting each other. RLS applies (security invoker).
create or replace function public.patch_character(p_id uuid, p_patch jsonb, p_name text default null)
returns timestamptz language plpgsql security invoker set search_path = public as $$
declare t timestamptz;
begin
  if jsonb_typeof(p_patch) <> 'object' then raise exception 'patch must be an object'; end if;
  update public.characters
     set data = data || p_patch, name = coalesce(left(p_name, 200), name)
   where id = p_id
  returning updated_at into t;
  return t;
end $$;
revoke all on function public.patch_character(uuid, jsonb, text) from public, anon;
grant execute on function public.patch_character(uuid, jsonb, text) to authenticated;

-- Shared link: read one sheet by its token.
create or replace function public.shared_character(p_token text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', c.id, 'name', c.name, 'data', c.data, 'updated_at', c.updated_at)
    from public.characters c
   where p_token ~ '^[A-Za-z0-9_-]{32,64}$' and c.share_token = p_token and c.deleted_at is null;
$$;

-- Shared link: edit that sheet (merge patch, size-limited). Returns the new updated_at, null = no access.
create or replace function public.shared_character_patch(p_token text, p_patch jsonb, p_name text default null)
returns timestamptz language plpgsql security definer set search_path = public as $$
declare t timestamptz;
begin
  if p_token !~ '^[A-Za-z0-9_-]{32,64}$' then return null; end if;
  if jsonb_typeof(p_patch) <> 'object' or octet_length(p_patch::text) > 262144 then
    raise exception 'invalid patch';
  end if;
  update public.characters c
     set data = c.data || p_patch, name = coalesce(left(p_name, 200), c.name)
   where c.share_token = p_token and c.deleted_at is null
     and octet_length((c.data || p_patch)::text) <= 524288
  returning c.updated_at into t;
  return t;
end $$;
revoke all on function public.shared_character(text) from public;
revoke all on function public.shared_character_patch(text, jsonb, text) from public;
grant execute on function public.shared_character(text) to anon, authenticated;
grant execute on function public.shared_character_patch(text, jsonb, text) to anon, authenticated;

-- Nightly backup: character changes count as changes.
create or replace function public.last_change() returns timestamptz
language sql stable security definer set search_path = public as $$
  with owners as (select public.backup_user_ids() as id)
  select greatest(
    (select max(greatest(updated_at, coalesce(deleted_at, updated_at))) from public.notebooks where user_id in (select id from owners)),
    (select max(greatest(updated_at, coalesce(deleted_at, updated_at))) from public.sections where user_id in (select id from owners)),
    (select max(greatest(updated_at, coalesce(deleted_at, updated_at))) from public.pages where user_id in (select id from owners)),
    (select max(greatest(updated_at, coalesce(deleted_at, updated_at))) from public.encounters where user_id in (select id from owners)),
    (select max(greatest(updated_at, coalesce(deleted_at, updated_at))) from public.characters where user_id in (select id from owners)),
    (select max(updated_at) from public.combatant_presets where user_id in (select id from owners)),
    (select max(updated_at) from public.user_settings where user_id in (select id from owners)),
    (select max(created_at) from public.page_versions where user_id in (select id from owners)),
    (select max(created_at) from storage.objects
      where bucket_id = 'images' and split_part(name, '/', 1) in (select id::text from owners))
  );
$$;
revoke all on function public.last_change() from public, anon, authenticated;
grant execute on function public.last_change() to service_role;
