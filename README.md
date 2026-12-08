# Wolf Notes

A OneNote replacement with D&D tools, hosted online with automatic backups.

**App:** https://wolf-notes.vercel.app (installable on phone/tablet: Share → *Add to Home Screen* on iOS, menu → *Install app* on Android)

## Features

- **Notebooks › Sections › Pages** (+ sub-pages), colors, pinning, move between sections.
- **Editor:** headings, bold/italic/underline/strike, text & highlight colors, checklists, bullet/numbered lists,
  tables, callouts, quotes, code, links, alignment. Type `/` for the command menu.
- **Cross references:** type `[[` to link a page (or create a new one). Links follow renames; every page shows
  *Linked from* backlinks.
- **Pictures:** paste, drag & drop, upload or take a photo with the phone camera. Big photos are shrunk automatically.
- **#tags** anywhere in text; tap a tag to see all pages with it.
- **Search** across all text (`Ctrl+K` quick switcher, Search page).
- **D&D:**
  - **Combat tracker** – initiative, round & turn counter, HP/temp HP with damage/heal pad, death saves,
    concentration DC, conditions with durations that tick down, hidden monsters + player view, undo, log,
    party presets, live sync between devices, keeps the screen awake.
  - **Real dice first:** every roll button (stats, attacks, initiative, dice chips) shows *what to roll and what to
    add* – the group rolls real dice; an optional field takes the result (e.g. initiative). Settings → Dice can
    switch to digital rolls.
  - **Dice roller** (floating button, `Alt+R`): `2d6+3`, `1d20+5 adv`, `4d6kh3`, `1d6!` (exploding), history.
    Type `{1d20+5}` in a note to make a clickable dice chip.
  - **Campaigns** – a notebook of kind "campaign" with sections Info, Characters, Locations, Items, Sessions, Maps.
    Generators save straight into the right section (*Save to campaign*). The **Campaign** panel shows the overview
    page, the last session, the campaign's characters (HP / AC), its encounters (a new one already has the
    characters in it) and all sections and pages.
  - **Character sheets** – abilities, saves, skills, HP, AC, attacks, inventory, features. Items and features carry
    effects (+1 to hit, +1d4 damage, advantage on Persuasion, +2 vs nobles…) that change the offered rolls;
    situational ones are offered as chips next to the roll. Custom skills and features. Templates: blank, Warrior and
    Rogue (14th c.). **Share link**: the player opens `/share#…` and sees and edits only that one sheet, without
    signing in. Characters join encounters with one tap; damage in the tracker is written back to the sheet.
    Generated items can be given to a character (weapons get −1 … +3 from craftsmanship).
  - **Generators** (14th-century Bohemia or fantasy): characters (editable age, origin, stats; higher / lower
    nobility), items (no magic in Bohemia – effects like bleeding or a look that helps persuasion / intimidation),
    settlements (village … royal or mining town with a sketch map, places, people, trouble) and quick tables.
  - **Maps with pins** – type `/map` in a note: *Map from a picture* (your own map, uploaded in high resolution) or
    *Historical map* (starts at Vyšší Brod): stable cadastre 1826–1843 and aerial photos 1950 for South Bohemia,
    terrain relief without buildings for all of Czechia, today's OpenStreetMap underneath, place search. Pins have a
    name, note, colour and an optional linked page; tap a map to open it full screen. (There are no real maps from
    the 14th century – the cadastre and the relief are the closest look at the old landscape.)
  - **Music** – upload your own files (MP3, M4A/AAC, OGG, Opus, WAV, FLAC, WebM; max 50 MB each) or add
    YouTube links (no storage used). Playlists, tags (`#combat`, `#tavern`, `#forest`…) with one-tap filtering,
    shuffle/repeat, a mini player that keeps playing while you move around the app. Uploaded files are downloaded
    once per device and then play offline (saves the free plan's monthly download limit). YouTube plays in a
    small visible video window and stops when a phone/tablet screen locks (YouTube's rule).
    In a note, type `/music` (or *+ → Music*) to insert a play button for a playlist, a tag or a track –
    tap it during the session to start/pause the music for that scene.
  - **Templates:** NPC, Location, Quest, Session log, Player character, Monster, Shop, Faction, Magic item.

## Guests

*Continue as guest* on the login screen gives anyone their own empty, private sandbox (Supabase anonymous
sign-in; the same row-level security keeps it apart from your notes). Guest data is **not** backed up, is deleted
when the guest signs out, and is purged after 30 days without use. Normal e-mail sign-ups stay blocked
(auth hook in `supabase/migrations/0004_guest_users.sql`).

## Backups (4 layers)

1. **Page history** – a snapshot every ~10 minutes of editing; *History* button on each page to view/restore.
2. **Trash** – deleted things stay restorable for 30 days.
3. **Nightly off-site backup** – GitHub Action in the private repo
   [`WolfgangCZ/wolf-notes-backup`](https://github.com/WolfgangCZ/wolf-notes-backup) at ~03:17 every night:
   database dump, every page as Markdown (readable on GitHub), all images. Every night is a git commit,
   so you can go back to any day. Skips in seconds when nothing changed (cheap on Actions minutes).
   See `RESTORE.md` there for disaster recovery.
4. **Export everything** – *Settings → Export everything (ZIP)*: Markdown + images + raw JSON.

Unsaved edits are also kept on the device (local draft) until the server confirms the save.

## Tech

Next.js 16 (client-side app) · React 19 · Tailwind 4 · TipTap 2 · Supabase (Auth, Postgres + RLS, Storage, Realtime) · Vercel.

- `supabase/migrations/` – database schema (applied to project `wsydtelgzlqnmadtiuze`).
- `scripts/backup/` + `lib/export/` – used by the nightly backup workflow (`backup-repo/` is the backup repo's content).
- Local dev: `npm install`, create `.env.local` with `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`, then `npm run dev`.
