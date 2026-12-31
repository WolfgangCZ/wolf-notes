-- Game master's log of what changed on a character sheet and who did it (the player through the shared link,
-- or the owner). Written only by a trigger, so a player cannot skip or edit it: anon has no access to the
-- table at all and the shared link works only through SECURITY DEFINER functions.
create table if not exists public.character_log (
  id bigint generated always as identity primary key,
  character_id uuid not null references public.characters(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  -- 'share' = through the shared link (no signed-in user), 'owner' = the owner of the sheet
  via text not null check (via in ('share', 'owner')),
  -- { "<key>": { "old": …, "new": … } }; list keys (items, features, …) hold only the changed elements:
  -- { "<key>": [ { "old": <element | null>, "new": <element | null> }, … ] }
  changes jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists character_log_char_idx on public.character_log (character_id, id desc);
create index if not exists character_log_user_idx on public.character_log (user_id, id desc);

alter table public.character_log enable row level security;
drop policy if exists own_rows_read on public.character_log;
create policy own_rows_read on public.character_log for select to authenticated using (user_id = auth.uid());
drop policy if exists own_rows_delete on public.character_log;
create policy own_rows_delete on public.character_log for delete to authenticated using (user_id = auth.uid());
grant select, delete on public.character_log to authenticated;
grant all on public.character_log to service_role;
revoke all on public.character_log from anon;

-- What differs between two sheets (top-level keys; lists are compared element by element by their id).
create or replace function public.character_diff(o jsonb, n jsonb) returns jsonb
language sql immutable set search_path = public as $$
  select coalesce(jsonb_object_agg(k.key,
    case
      when k.key in ('items', 'features', 'attacks', 'counters', 'customSkills', 'panels')
           and jsonb_typeof(o -> k.key) = 'array' and jsonb_typeof(n -> k.key) = 'array'
      then (
        select coalesce(jsonb_agg(jsonb_build_object('old', a.e, 'new', b.e)), '[]'::jsonb)
          from (select e, e ->> 'id' as id from jsonb_array_elements(o -> k.key) e) a
          full join (select e, e ->> 'id' as id from jsonb_array_elements(n -> k.key) e) b on a.id = b.id
         where a.e is distinct from b.e
      )
      else jsonb_build_object('old', o -> k.key, 'new', n -> k.key)
    end), '{}'::jsonb)
  from (select jsonb_object_keys(coalesce(o, '{}'::jsonb) || coalesce(n, '{}'::jsonb)) as key) k
  where (o -> k.key) is distinct from (n -> k.key);
$$;

create or replace function public.characters_log_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare d jsonb;
begin
  if new.data is not distinct from old.data and new.name is not distinct from old.name then return new; end if;
  d := public.character_diff(old.data, new.data);
  if new.name is distinct from old.name then
    d := d || jsonb_build_object('_name', jsonb_build_object('old', old.name, 'new', new.name));
  end if;
  if d = '{}'::jsonb then return new; end if;
  -- a huge rewrite (new class template): keep only which keys changed
  if octet_length(d::text) > 100000 then
    d := jsonb_build_object('_big', (select jsonb_agg(key) from jsonb_object_keys(d) key));
  end if;
  insert into public.character_log (character_id, user_id, via, changes)
  values (new.id, new.user_id, case when auth.uid() is not null and auth.uid() = new.user_id then 'owner' else 'share' end, d);
  -- keep the last 500 entries of a sheet
  delete from public.character_log l
   where l.character_id = new.id
     and l.id < (select x.id from public.character_log x where x.character_id = new.id order by x.id desc offset 500 limit 1);
  return new;
end $$;
revoke all on function public.characters_log_change() from public, anon, authenticated;

drop trigger if exists characters_log on public.characters;
create trigger characters_log after update of data, name on public.characters
  for each row execute function public.characters_log_change();
