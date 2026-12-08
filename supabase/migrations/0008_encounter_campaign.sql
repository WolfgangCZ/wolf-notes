-- Encounters can belong to a campaign (shown in the campaign overview, characters of that campaign are offered first).
alter table public.encounters add column if not exists notebook_id uuid references public.notebooks(id) on delete set null;
create index if not exists encounters_notebook_idx on public.encounters (notebook_id) where notebook_id is not null;
create index if not exists characters_notebook_idx on public.characters (notebook_id) where notebook_id is not null;
