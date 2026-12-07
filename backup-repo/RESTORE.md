# Disaster recovery

Pick the case that fits:

- **(a)** The Supabase project is gone / broken → restore everything into a fresh project. *(recommended)*
- **(b)** Same, but from the SQL dump `db/public.sql.gz` (second independent copy, for when (a) fails).
- **(c)** Only one page was ruined or deleted → put back the version from an older day.

Before (c), check the app first: every page has its own **history** (last 90 days) and deleted things stay
in the **trash** for 30 days.

You need: [Node.js 20+](https://nodejs.org), [git](https://git-scm.com), and this repo cloned:

```bash
git clone https://github.com/WolfgangCZ/wolf-notes-backup.git
cd wolf-notes-backup
```

The commands below are for **Git Bash** (installed with git on Windows) or macOS/Linux. In PowerShell set
variables like this instead: `$env:SUPABASE_URL = "https://xxxx.supabase.co"`.

---

## (a) Restore everything into a fresh Supabase project

1. **Create a project** on [supabase.com](https://supabase.com) (region EU West / Ireland as before).
2. **Create the tables.** In the new project open **SQL Editor** and run every file from
   [`supabase/migrations/`](https://github.com/WolfgangCZ/wolf-notes/tree/main/supabase/migrations) of the app
   repo, in order (`0001_…`, `0002_…`, …). This creates the tables, security rules, the `images` bucket and the
   nightly trash cleanup.
3. **Create your user.** **Authentication → Users → Add user** (same e-mail as before). Copy its **User UID**.
   (Login accounts are not part of the backup, so all your data gets assigned to this new user.)
4. **Get the keys.** **Project Settings → API keys**: the project URL and the **service_role / secret** key.
5. **Dry run** (changes nothing, shows what would happen):

   ```bash
   export SUPABASE_URL="https://<new-ref>.supabase.co"
   export SUPABASE_SERVICE_KEY="<service role key>"
   node restore/restore.mjs --user <new-user-uid> --dry-run
   ```

6. **Restore** (data + images; safe to run again if it stops halfway):

   ```bash
   node restore/restore.mjs --user <new-user-uid>
   ```

7. **Point the app to the new project:** update `NEXT_PUBLIC_SUPABASE_URL` and
   `NEXT_PUBLIC_SUPABASE_ANON_KEY` where the app is hosted (and in `.env.local`), redeploy, sign in.
8. **Point the backup to the new project:** update the secrets `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`,
   `SUPABASE_DB_URL` of this repo (see README), then run the workflow once with *force*.

Variants:

- **Restore an older day instead of the latest:** add `--rev <commit>` (find the commit under *Commits* on
  GitHub or with `git log --oneline`), e.g. `node restore/restore.mjs --user <uid> --rev a1b2c3d`.
- **Restore from a ZIP made in the app** (*Export all*): unzip it, then
  `node restore/restore.mjs --user <uid> --data <unzipped>/data/wolf-notes.json --images <unzipped>/images`.
- **Same project, the user still exists** (e.g. tables were emptied by mistake): use `--keep-user` instead of
  `--user …`. Rows are upserted: existing ones are overwritten with the backup, others are left alone.
- Other options: `--tables notebooks,sections`, `--skip-images`, `--images-only`. See the top of
  `restore/restore.mjs`.

## (b) Restore from the SQL dump

`db/public.sql.gz` is a plain `pg_dump` of the `public` schema (tables, functions, policies and data).
Use it on a **fresh project before running the migrations** (it creates the tables itself). You need `psql`
version 17 or newer (or Docker: `docker run --rm -i postgres:17-alpine psql …`).

1. Create the project and the user (steps a1, a3). Copy the **session pooler** connection string from
   **Connect** (top of the dashboard) – `postgresql://postgres.<ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres`.
2. Load the dump. `session_replication_role = replica` temporarily switches off foreign-key checks, because the
   old user id does not exist in the new project yet:

   ```bash
   gunzip -k db/public.sql.gz
   psql "<connection string>" -c "SET session_replication_role = replica" -f db/public.sql
   ```

   Errors like `schema "public" already exists` or `extension … already exists` are harmless.
3. Give the data to the new user (old id = `user_id` in `data/notebooks.json`). In **SQL Editor**:

   ```sql
   do $$
   declare
     old_id text := '<old-user-uid>';
     new_id text := '<new-user-uid>';
   begin
     update public.notebooks         set user_id = new_id::uuid where user_id = old_id::uuid;
     update public.sections          set user_id = new_id::uuid where user_id = old_id::uuid;
     update public.pages             set user_id = new_id::uuid,
                                         content = replace(content::text, old_id, new_id)::jsonb,
                                         image_paths = array(select replace(x, old_id, new_id) from unnest(image_paths) x)
                                     where user_id = old_id::uuid;
     update public.page_versions     set user_id = new_id::uuid,
                                         content = replace(content::text, old_id, new_id)::jsonb
                                     where user_id = old_id::uuid;
     update public.encounters        set user_id = new_id::uuid where user_id = old_id::uuid;
     update public.combatant_presets set user_id = new_id::uuid where user_id = old_id::uuid;
     update public.user_settings     set user_id = new_id::uuid where user_id = old_id::uuid;
   end $$;
   ```

4. Run the migration files (step a2) – they are safe to re-run and add the `images` bucket, its security rules
   and the nightly cleanup job, which are not in the dump.
5. Upload the images: `node restore/restore.mjs --user <new-user-uid> --images-only` (with `SUPABASE_URL` and
   `SUPABASE_SERVICE_KEY` set as in a5).
6. Continue with steps a7 and a8.

## (c) Restore a single page from an old day

**Just need the text?** Open the page's file in `notes/` on GitHub → **History** → pick the day → copy the text.

**Put the old version back into the app** (with formatting, images, links):

1. Find the page id: it's the `id:` line at the top of the page's `.md` file.
2. Find the commit (day) you want: the file's **History** on GitHub, or
   `git log --oneline -- "notes/<Notebook>/<Section>/<Page>.md"`.
3. Restore just that page (it overwrites the page's current content; the app normally saves the current
   content into the page history first, so this is undoable there):

   ```bash
   git pull
   export SUPABASE_URL="https://<ref>.supabase.co"
   export SUPABASE_SERVICE_KEY="<service role key>"
   node restore/restore.mjs --keep-user --rev <commit> --page <page-id> --dry-run
   node restore/restore.mjs --keep-user --rev <commit> --page <page-id>
   ```

   This also works for a page that has been deleted for good, as long as its section still exists.
   (If its parent page no longer exists, restore the parent first the same way.)

Prefer to look at the raw data? `git show <commit>:data/pages.json` prints all pages of that day;
`data/page_versions.json` contains the app's page history as it was on that day.
