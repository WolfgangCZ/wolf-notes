"use client";

import { type CharacterData, type CharacterRow, type SheetItem, newCharacterData, normalizeCharacter } from "@/lib/character";
import { tr } from "@/lib/i18n";
import { supabase } from "@/lib/supabase";

/** Columns for lists (whole sheets are small enough to load at once). */
const COLS = "id,user_id,notebook_id,name,data,share_token,created_at,updated_at,deleted_at";

const norm = (r: CharacterRow): CharacterRow => ({ ...r, data: normalizeCharacter(r.data) });

export async function listCharacters(): Promise<CharacterRow[]> {
  const { data, error } = await supabase().from("characters").select(COLS).is("deleted_at", null).order("name");
  if (error) throw new Error(error.message);
  return ((data ?? []) as CharacterRow[]).map(norm);
}

export async function getCharacter(id: string): Promise<CharacterRow | null> {
  const { data, error } = await supabase().from("characters").select(COLS).eq("id", id).is("deleted_at", null).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? norm(data as CharacterRow) : null;
}

export async function createCharacter(name: string, notebookId: string | null, data?: Partial<CharacterData>): Promise<string> {
  const { data: row, error } = await supabase()
    .from("characters")
    .insert({ name, notebook_id: notebookId, data: { ...newCharacterData(), ...data } })
    .select("id")
    .single();
  if (error || !row) throw new Error(error?.message ?? tr("unknown error", "neznámá chyba"));
  return (row as { id: string }).id;
}

/** Merge a patch into the sheet (only the given top-level keys change). Returns the new updated_at. */
export async function patchCharacter(id: string, patch: Partial<CharacterData>, name?: string): Promise<string> {
  const { data, error } = await supabase().rpc("patch_character", { p_id: id, p_patch: patch, p_name: name ?? null });
  if (error) throw new Error(error.message);
  if (!data) throw new Error(tr("Character not found", "Postava nenalezena"));
  return data as string;
}

export async function updateCharacterRow(id: string, values: Partial<Pick<CharacterRow, "notebook_id" | "share_token" | "deleted_at">>) {
  const { error } = await supabase().from("characters").update(values).eq("id", id);
  if (error) throw new Error(error.message);
}

/** 32 random url-safe characters (≈190 bits). */
export function newShareToken(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export const shareUrl = (token: string) => `${location.origin}/share#${token}`;

/** Append items to a sheet (reads the current inventory first so nothing is lost). */
export async function giveItems(id: string, items: SheetItem[]): Promise<void> {
  const row = await getCharacter(id);
  if (!row) throw new Error(tr("Character not found", "Postava nenalezena"));
  await patchCharacter(id, { items: [...row.data.items, ...items] });
}

// ------------------------------------------------------------------ shared link (no sign-in)

export interface SharedSheet {
  id: string;
  name: string;
  data: CharacterData;
  updated_at: string;
}

export async function getShared(token: string): Promise<SharedSheet | null> {
  const { data, error } = await supabase().rpc("shared_character", { p_token: token });
  if (error) throw new Error(error.message);
  if (!data) return null;
  const r = data as SharedSheet;
  return { ...r, data: normalizeCharacter(r.data) };
}

export async function patchShared(token: string, patch: Partial<CharacterData>, name?: string): Promise<string> {
  const { data, error } = await supabase().rpc("shared_character_patch", { p_token: token, p_patch: patch, p_name: name ?? null });
  if (error) throw new Error(error.message);
  if (!data) throw new Error(tr("This link no longer works.", "Tento odkaz už neplatí."));
  return data as string;
}
