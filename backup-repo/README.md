# Wolf Notes – backup

Automatic off-site backup of everything in Wolf Notes (notebooks, sections, pages, page history,
encounters, presets, settings and all images). **This repository is private – keep it that way.**

## What is in here

| Path | What it is |
|---|---|
| `notes/` | Every page as a Markdown file: `notes/<Notebook>/<Section>/<Page>.md`. Sub-pages are in a folder named after their parent page. Open [`notes/README.md`](notes/README.md) for a clickable table of contents. Links between pages and images work right here on GitHub. |
| `images/` | All uploaded images (same paths as in Supabase Storage: `images/<user id>/<file>`). Images are **never deleted** from here, even if you delete them in the app. |
| `data/*.json` | Raw rows of every database table, including the trash and page history. **This is what a full restore uses.** |
| `db/public.sql.gz` | A complete `pg_dump` of the database schema `public` (second, independent copy). |
| `state.json` | When the last backup ran and what it contained. |
| `restore/` | The restore script, see [RESTORE.md](RESTORE.md). |

## How often

Every night at about **03:17** (Czech time, 04:17 in summer) a GitHub Action
([`.github/workflows/backup.yml`](.github/workflows/backup.yml)) checks whether anything changed since the
last backup. If nothing changed it stops after a few seconds and nothing is committed. If something changed
it saves everything and makes one commit named `Backup YYYY-MM-DD HH:MM`.

If a backup fails, GitHub sends an e-mail to the repository owner.

## Run a backup now

GitHub → this repo → **Actions** → **Nightly backup** → **Run workflow**.
Tick **force** to back up even if nothing changed.

(Or from a terminal: `gh workflow run backup.yml -R WolfgangCZ/wolf-notes-backup -f force=true`)

## Read your notes

Just open the `notes/` folder on GitHub – Markdown is rendered, images are shown, links between pages work.
You can also clone/download the repo (green **Code** button → *Download ZIP*) and open the `notes/` folder
in any Markdown editor (e.g. Obsidian, VS Code).

## Go back in time

Every backup is a commit, so you have one snapshot per day on which something changed:

- **One page:** open the page's `.md` file in `notes/` and click **History** (top right) – you see every
  version of that page by date. Click a version to read it, or the `…` → *View file* to copy the old text.
- **Whole backup of a day:** **Commits** (clock icon on the main page) → pick the day → **Browse files**.
- **Restore an old page into the app:** see [RESTORE.md](RESTORE.md#c-restore-a-single-page-from-an-old-day).

Note: the app itself also keeps page history (last 90 days + 30 newest versions per page) and a 30-day trash.
Use those first – this backup is for when the app or the database is gone.

## Cost

This runs on GitHub Actions minutes (private repos: 2000 free minutes/month). Each run is billed as at least
1 minute: a night without changes costs **1 minute**, a night with changes about **1–3 minutes**,
so roughly 30–90 minutes a month.

## Setup (one-time, already done)

Repository secrets (**Settings → Secrets and variables → Actions**):

| Secret | Value |
|---|---|
| `SUPABASE_URL` | `https://<project-ref>.supabase.co` |
| `SUPABASE_SERVICE_KEY` | Supabase *service_role* / secret key (Project Settings → API keys) |
| `SUPABASE_DB_URL` | Session pooler connection string: `postgresql://postgres.<project-ref>:<db password>@aws-0-<region>.pooler.supabase.com:5432/postgres` (URL-encode special characters in the password) |

The backup script itself lives in the public app repo (`scripts/backup/backup.mjs` in WolfgangCZ/wolf-notes)
and is fetched on every run.

If Supabase ever upgrades the database to a newer Postgres major version, the `pg_dump` step will fail with a
"server version mismatch" – then change `postgres:17-alpine` in the workflow to the new version.
