-- Campaign cards: a page in a campaign's "characters" / "items" section can carry structured data next to
-- its text (lib/campaign-cards.ts): an NPC's combat numbers, an item's rules, its owner and a note that
-- only the game master sees. The page stays an ordinary page (links, search, history), the card is the
-- part the campaign panel shows and works with. Covered by the existing RLS policy of `pages`.
alter table public.pages add column if not exists card jsonb;
