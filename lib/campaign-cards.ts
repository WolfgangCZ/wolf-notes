/**
 * Campaign cards (column `pages.card`, supabase/migrations/0011_page_cards.sql).
 *
 * NPCs and items of a campaign are ordinary pages in its "characters" / "items" sections – so page links,
 * search and the editor work as everywhere else. The card is the structured part next to the page text:
 *  - NPC:  { kind: "npc", sub, combat: { ac, hp, init, note } }           → "add to encounter" in one tap
 *  - item: { kind: "item", sub, stats, value, dm, sheet, owner, sheetItemId } → who owns it, hand it over
 * `dm` is the game master's note: it never goes to a character sheet. `sheet` is what a player gets into
 * the inventory (rules, description); `owner` is the character id and `sheetItemId` the id of the copy
 * in that character's inventory.
 */
import { type CharacterRow, type SheetItem, normalizeSheetItem, uid } from "./character";
import { analyzeDoc } from "./doc-utils";
import { useTree } from "./store";
import { supabase } from "./supabase";
import type { JSONContent, PageMeta, SectionRole } from "./types";

export interface NpcCombat {
  ac: number;
  hp: number;
  /** Initiative modifier. */
  init: number;
  /** Attacks and tricks in one or two lines; dice formulas become tappable. */
  note?: string;
}

export interface NpcCard {
  kind: "npc";
  /** One line under the name: who it is ("lazebnice · U Tří kaprů"). */
  sub?: string;
  combat?: NpcCombat;
}

export type ItemSheet = Partial<Omit<SheetItem, "id" | "name">>;

export interface ItemCard {
  kind: "item";
  /** One line under the name ("zbraň · mistrovská práce"). */
  sub?: string;
  /** Rules in one line ("1d8 sečné, všestranná (1d10)"). */
  stats?: string;
  value?: string;
  /** Only the game master sees this; never copied to a sheet. */
  dm?: string;
  /** What the owner gets into the inventory. */
  sheet?: ItemSheet;
  /** Character id of the owner. */
  owner?: string | null;
  /** Id of the copy in the owner's inventory. */
  sheetItemId?: string | null;
}

export type Card = NpcCard | ItemCard;
export type CardKind = Card["kind"];

export const cardRole = (kind: CardKind): SectionRole => (kind === "npc" ? "characters" : "items");

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const str = (v: unknown) => (typeof v === "string" ? v : "");
const num = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? Math.round(v) : d);

/** Card of a page in a section with `kind`; a page without one (written by hand) gets an empty card. */
export function normalizeCard(raw: unknown, kind: CardKind): Card {
  const r = isObj(raw) ? raw : {};
  if (kind === "npc") {
    const c = isObj(r.combat) ? r.combat : null;
    return {
      kind: "npc",
      sub: str(r.sub),
      ...(c ? { combat: { ac: num(c.ac, 10), hp: Math.max(1, num(c.hp, 4)), init: num(c.init, 0), note: str(c.note) } } : {}),
    };
  }
  return {
    kind: "item",
    sub: str(r.sub),
    stats: str(r.stats),
    value: str(r.value),
    dm: str(r.dm),
    ...(isObj(r.sheet) ? { sheet: r.sheet as ItemSheet } : {}),
    owner: str(r.owner) || null,
    sheetItemId: str(r.sheetItemId) || null,
  };
}

export interface Entry {
  id: string;
  title: string;
  card: Card;
  content: JSONContent;
  /** Plain text of the page (search). */
  text: string;
  updated_at: string;
}

/** All pages of a campaign section with their cards and content. */
export async function loadEntries(sectionId: string, kind: CardKind): Promise<Entry[]> {
  const { data, error } = await supabase()
    .from("pages")
    .select("id,title,card,content,content_text,position,updated_at")
    .eq("section_id", sectionId)
    .is("deleted_at", null)
    .order("position");
  if (error) throw new Error(error.message);
  return ((data ?? []) as { id: string; title: string; card: unknown; content: JSONContent; content_text: string | null; updated_at: string }[]).map((r) => ({
    id: r.id,
    title: r.title,
    card: normalizeCard(r.card, kind),
    content: r.content,
    text: r.content_text ?? "",
    updated_at: r.updated_at,
  }));
}

export async function saveCard(pageId: string, card: Card): Promise<void> {
  const { error } = await supabase().from("pages").update({ card }).eq("id", pageId);
  if (error) throw new Error(error.message);
}

/** New page with a card (and content) in a section; fills the derived columns like `createFilledPage`. */
export async function createEntry(sectionId: string, title: string, card: Card, content?: JSONContent): Promise<PageMeta> {
  const page = await useTree.getState().createPage(sectionId, { title, ...(content ? { content } : {}) });
  const info = content ? analyzeDoc(content) : null;
  const { error } = await supabase()
    .from("pages")
    .update({ card, ...(info ? { content_text: info.text, link_ids: info.linkIds, tags: info.tags, image_paths: info.imagePaths } : {}) })
    .eq("id", page.id);
  if (error) throw new Error(error.message);
  return page;
}

/** The inventory item a character gets for this card. Neither the page text nor the game master's note is part of it. */
export function sheetItemFor(title: string, card: ItemCard): SheetItem {
  const s = card.sheet ?? {};
  const item = normalizeSheetItem({
    ...s,
    id: uid(),
    name: title,
    qty: s.qty ?? 1,
    text: s.text ?? card.stats ?? "",
    value: s.value ?? card.value ?? "",
  });
  return { ...item, equipped: s.equipped ?? (item.kind !== "gear" || item.mods.length > 0) };
}

/** Is the copy of the item still in its owner's inventory? (The player may have dropped or renamed it.) */
export function ownerHasItem(card: ItemCard, chars: CharacterRow[]): boolean | null {
  if (!card.owner) return null;
  const c = chars.find((x) => x.id === card.owner);
  if (!c) return null;
  return c.data.items.some((i) => i.id === card.sheetItemId);
}
