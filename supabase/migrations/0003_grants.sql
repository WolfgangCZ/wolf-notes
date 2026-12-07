-- Newer Supabase projects don't auto-grant table access to API roles. RLS still restricts rows to the owner.
grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on
  public.notebooks, public.sections, public.pages, public.page_versions,
  public.encounters, public.combatant_presets, public.user_settings
to authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to authenticated, service_role;
grant execute on function public.search_pages(text, int) to authenticated;
grant execute on function public.last_change() to service_role;
grant execute on function public.purge_trash() to service_role;
-- anon gets nothing.
revoke all on all tables in schema public from anon;
