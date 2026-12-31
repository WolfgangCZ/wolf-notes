@AGENTS.md

# Wolf Notes — conventions

OneNote-style notes app (notebooks › sections › pages) with D&D tools. Single user.
Next.js 16 (App Router) + React 19 + Tailwind 4 + TipTap **v2.27.3** + Supabase (auth, Postgres, Storage) + zustand.

## Architecture
- **Fully client-side app.** All data access goes through `supabase()` from `lib/supabase.ts` with RLS
  (every table has `user_id default auth.uid()` + policy `user_id = auth.uid()`). No API routes, no server actions.
- Routing: `app/(app)/layout.tsx` renders `<AppShell>` (client); `app/(app)/[[...slug]]/page.tsx` returns null.
  AppShell reads the URL via `useRoute()` (`lib/nav.ts`) and renders the right view. Build links with `href.*`.
- Global tree state (notebooks, sections, page metadata – no content) lives in `useTree` (`lib/store.ts`).
- Schema: `supabase/migrations/*.sql`. Types: `lib/types.ts`.
- Pages store TipTap JSON in `pages.content`; on save the client fills `content_text`, `link_ids`, `tags`,
  `image_paths` via `analyzeDoc()` (`lib/doc-utils.ts`). Node conventions are documented there.
- Images: private bucket `images`, path `<uid>/<uuid>.<ext>`. Upload with `uploadImage()`, display with
  `imageUrl(path)` (batched signed URLs) from `lib/images.ts`. Documents store the `path`, never a signed URL.
- Guests = Supabase anonymous users (own sandbox via the same RLS). `useAccount().guest` in `lib/supabase.ts`;
  sign out via `signOutAndLeave()` (deletes a guest's sandbox). E-mail sign-ups are rejected by the
  `hook_before_user_created` auth hook (`disable_signup` must stay **false**, or anonymous sign-in breaks too).
  Backups/`last_change()` cover only `backup_user_ids()` (non-guest accounts).
- Music: `lib/music/` – `library.ts` (`useMusic`: tracks/playlists/tags, uploads to private bucket `audio`, device
  cache "wolf-audio" via Cache Storage), `player.ts` (`usePlayer`: one queue, engines "audio" + "yt"),
  `youtube.ts` (IFrame API; iframe lives in `<YouTubeDock>` mounted in `app/(app)/layout.tsx` outside `LangRoot`).
  UI in `components/music/`. Audio files are not in the nightly file backup (only their rows in pg_dump).
- Maps: TipTap node `map` (`components/editor/nodes/MapBlock.tsx`, model + tile layers in `lib/maps.ts`, viewer
  `components/maps/`). Own picture (`kind: "image"`, path in bucket `images`) or real-world tiles (`kind: "geo"`);
  pins in shared unit coordinates. Historical layers = public ArcGIS export services (Jihočeský kraj, ČÚZK).
- Campaigns: `notebooks.kind = 'campaign'`, `sections.role` (`lib/campaign.ts`); generators save via `SavePageDialog`.
  Campaign panel `/campaign/<id>[/npc|/items]` (`components/campaign/`); `encounters.notebook_id` links an encounter to a campaign.
- Campaign cards (`pages.card`, `lib/campaign-cards.ts`, UI `components/campaign/CampaignEntries.tsx`): NPCs and items
  stay ordinary pages in the `characters` / `items` sections (links, search, editor keep working); the card is the
  structured part – NPC `{ sub, combat: { ac, hp, init, note } }` (one tap into an encounter), item
  `{ sub, stats, value, dm, sheet, owner, sheetItemId }`. Handing an item over moves a copy between the characters'
  inventories. **`dm` (game master's note) and the page text never go to a character sheet – only `sheet`.**
  Generators pass `card` to `SavePageDialog`.
- Battle sketch: TipTap node `battlemap` (`components/editor/nodes/BattleMap.tsx`, tiles in `lib/battlemap.ts`):
  one character per square (`#` wall, `.` floor, `D` door, `T` table, `1`–`9` numbered spots…), drawn as SVG.
- Character sheets: table `characters` (`data` = `CharacterData`, `lib/character.ts`: rules, modifiers, rolls;
  templates in `lib/character-templates.ts`). Saves send changed top-level keys only (`patch_character` merges).
  Share link `/share#<token>` (`app/share`, no login) goes only through the SECURITY DEFINER RPCs
  `shared_character` / `shared_character_patch` – anon never gets table access. Combatants link via `characterId`.
- Game master's log (`character_log`, `supabase/migrations/0010_character_log.sql`, `lib/character-log.ts`): a trigger on
  `characters` records every change of a sheet with who made it (`share` = player through the link, `owner`).
  Shown only to the signed-in owner (`components/characters/CharacterLog.tsx`) – never render it in the shared sheet.
- Personal agent API (`supabase/migrations/0009_agent_api.sql`, PC app plan `tools/wolf-agent/PLAN.md`): a program on
  the user's PC calls `agent_*` SECURITY DEFINER RPCs with a personal token (Settings → Personal agent, `lib/agent.ts`;
  only the sha256 hash is stored). **Insert-only by design: never add an RPC that updates or deletes user content.**
  Scopes `read` / `write`, write rate limit, every write logged in `agent_activity`.
- Dice: `lib/dice.ts` (`roll`, `rollAndAnnounce` → dispatches `wolf:roll` window event shown by the DiceRoller).
  **Rule: the group rolls real dice.** Every roll button (stats, attacks, dice chips, initiative) calls
  `askRoll(formula, label, { onResult? })`: it shows "what to roll + what to add" (`<RollHint>`), and only rolls
  digitally when Settings → Dice is "Digital". Never call `rollAndAnnounce` directly from a new roll button.

## Languages (EN + CS)
- Every user-visible UI string goes through `tr("English", "Česky")` from `lib/i18n.ts`
  (plurals: `plural(n, ["page","pages"], ["stránka","stránky","stránek"])`, dates: `locale()`).
- Language is switched in Settings (stored in localStorage `wolf.lang`, default from browser language);
  `<LangRoot>` re-mounts the app on change. User content (notes) is never translated.
- Czech D&D terms: OČ (AC), životy (HP), SÍL/OBR/ODL/INT/MDR/CHA, iniciativa, kolo, tah, záchranný hod,
  stavy: Oslepený, Zmámený, Ohlušený, Vyčerpání, Vystrašený, Uchopený, Neschopný, Neviditelný, Paralyzovaný,
  Zkamenělý, Otrávený, Ležící, Zadržený, Omráčený, Bezvědomý.

## UI rules
- Mobile first: must work on phones (≥360px) and tablets, touch targets ≥ 36px, no hover-only actions
  (hover actions must also be reachable via a tap / "⋯" menu).
- Colors: only semantic tokens from `app/globals.css` (`bg-surface`, `bg-surface-2`, `text-fg`, `text-muted`,
  `border-line`, `bg-accent`, `text-danger`, ...). Dark mode = `.dark` on `<html>`; never hardcode chrome colors.
- Shared classes: `btn-primary`, `btn-ghost`, `btn-outline`, `btn-danger`, `icon-btn`, `input`, `card`, `chip`.
- Icons: `lucide-react`. Class merging: `clsx`.
- No new npm dependencies without a strong reason.

## Commands
- `npm run dev`, `npm run build`, `npx tsc --noEmit`, `npm run lint`
- Secrets live in `secrets.env` / `.env.local` (gitignored). Never commit them.
