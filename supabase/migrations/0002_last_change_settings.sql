-- Include user_settings and page history in the "anything changed?" check used by the nightly backup.
create or replace function public.last_change() returns timestamptz
language sql stable security definer set search_path = public as $$
  select greatest(
    (select max(greatest(updated_at, coalesce(deleted_at, updated_at))) from public.notebooks),
    (select max(greatest(updated_at, coalesce(deleted_at, updated_at))) from public.sections),
    (select max(greatest(updated_at, coalesce(deleted_at, updated_at))) from public.pages),
    (select max(greatest(updated_at, coalesce(deleted_at, updated_at))) from public.encounters),
    (select max(updated_at) from public.combatant_presets),
    (select max(updated_at) from public.user_settings),
    (select max(created_at) from public.page_versions),
    (select max(created_at) from storage.objects where bucket_id = 'images')
  );
$$;
revoke all on function public.last_change() from public, anon, authenticated;
