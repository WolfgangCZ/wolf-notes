-- Guest users = Supabase anonymous sign-ins. Each guest gets an isolated sandbox via the existing RLS
-- (user_id = auth.uid()). Email/password sign-ups stay blocked by this "before user created" auth hook.
create or replace function public.hook_before_user_created(event jsonb) returns jsonb
language plpgsql as $$
begin
  if coalesce((event -> 'user' ->> 'is_anonymous')::boolean, false) then
    return '{}'::jsonb;
  end if;
  return jsonb_build_object('error', jsonb_build_object(
    'http_code', 403,
    'message', 'Sign-ups are disabled. Use "Continue as guest" or ask the owner.'));
end $$;

grant execute on function public.hook_before_user_created(jsonb) to supabase_auth_admin;
revoke execute on function public.hook_before_user_created(jsonb) from public, anon, authenticated;

-- Remove guest accounts (and, via ON DELETE CASCADE, all their notes) after 30 days of inactivity.
-- Activity = latest session refresh (anonymous users never "sign in" again, they only refresh tokens).
create or replace function public.purge_stale_guests() returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from auth.users u
  where u.is_anonymous
    and coalesce(
      (select max(s.updated_at) from auth.sessions s where s.user_id = u.id),
      u.last_sign_in_at,
      u.created_at
    ) < now() - interval '30 days';
end $$;
revoke all on function public.purge_stale_guests() from public, anon, authenticated;

-- "Sign out" of a guest account deletes it right away (the client removes its images first).
create or replace function public.delete_guest_self() returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from auth.users where id = auth.uid() and is_anonymous;
end $$;
revoke all on function public.delete_guest_self() from public, anon;
grant execute on function public.delete_guest_self() to authenticated;

select cron.unschedule(jobid) from cron.job where jobname = 'wolf-notes-purge-guests';
select cron.schedule('wolf-notes-purge-guests', '45 2 * * *', 'select public.purge_stale_guests()');

-- Guests are not part of the nightly backup: their activity doesn't count as a change (saves GitHub Actions
-- minutes) and the backup script only exports rows/images of real (non-anonymous) accounts.
create or replace function public.backup_user_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select id from auth.users where not coalesce(is_anonymous, false);
$$;
revoke all on function public.backup_user_ids() from public, anon, authenticated;
grant execute on function public.backup_user_ids() to service_role;

create or replace function public.last_change() returns timestamptz
language sql stable security definer set search_path = public as $$
  with owners as (select public.backup_user_ids() as id)
  select greatest(
    (select max(greatest(updated_at, coalesce(deleted_at, updated_at))) from public.notebooks where user_id in (select id from owners)),
    (select max(greatest(updated_at, coalesce(deleted_at, updated_at))) from public.sections where user_id in (select id from owners)),
    (select max(greatest(updated_at, coalesce(deleted_at, updated_at))) from public.pages where user_id in (select id from owners)),
    (select max(greatest(updated_at, coalesce(deleted_at, updated_at))) from public.encounters where user_id in (select id from owners)),
    (select max(updated_at) from public.combatant_presets where user_id in (select id from owners)),
    (select max(updated_at) from public.user_settings where user_id in (select id from owners)),
    (select max(created_at) from public.page_versions where user_id in (select id from owners)),
    (select max(created_at) from storage.objects
      where bucket_id = 'images' and split_part(name, '/', 1) in (select id::text from owners))
  );
$$;
revoke all on function public.last_change() from public, anon, authenticated;
grant execute on function public.last_change() to service_role;
