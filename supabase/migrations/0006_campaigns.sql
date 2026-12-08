-- Campaigns = notebooks with kind 'campaign'. Their sections carry a role so the generators can file
-- characters / locations / items into the right section even after the user renames it.
alter table public.notebooks add column if not exists kind text;
alter table public.sections add column if not exists role text;

alter table public.notebooks drop constraint if exists notebooks_kind_check;
alter table public.notebooks add constraint notebooks_kind_check check (kind is null or kind in ('campaign'));
alter table public.sections drop constraint if exists sections_role_check;
alter table public.sections add constraint sections_role_check
  check (role is null or role in ('info', 'characters', 'locations', 'items', 'sessions', 'maps'));
