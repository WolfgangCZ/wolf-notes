// Shared data types. Mirrors supabase/migrations/0001_init.sql.

export type JSONContent = {
  type?: string;
  attrs?: Record<string, unknown>;
  content?: JSONContent[];
  marks?: { type: string; attrs?: Record<string, unknown> }[];
  text?: string;
};

export interface Notebook {
  id: string;
  user_id: string;
  title: string;
  color: string | null;
  icon: string | null;
  /** "campaign" for campaign notebooks (lib/campaign.ts), else null. */
  kind?: "campaign" | null;
  position: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export type SectionRole = "info" | "characters" | "locations" | "items" | "sessions" | "maps";

export interface Section {
  id: string;
  user_id: string;
  notebook_id: string;
  title: string;
  color: string | null;
  /** Campaign section role (lib/campaign.ts): what the generators file here. */
  role?: SectionRole | null;
  position: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

/** Page without its (potentially large) content. Loaded for the whole tree at startup. */
export interface PageMeta {
  id: string;
  user_id: string;
  section_id: string;
  parent_id: string | null;
  title: string;
  icon: string | null;
  tags: string[];
  link_ids: string[];
  position: number;
  pinned: boolean;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface Page extends PageMeta {
  content: JSONContent;
  content_text: string;
  image_paths: string[];
}

export interface PageVersion {
  id: string;
  page_id: string;
  title: string;
  content: JSONContent;
  reason: "auto" | "conflict" | "restore" | "manual";
  created_at: string;
}

// ------------------------------------------------------------------ D&D

export interface Condition {
  id: string;
  name: string;
  /** Remaining rounds; null = indefinite. Decremented at the START of the combatant's turn. */
  rounds: number | null;
  note?: string;
}

export interface Combatant {
  id: string;
  name: string;
  initiative: number | null;
  /** Initiative modifier (usually DEX mod), used for rolling and tie-breaks. */
  initMod: number;
  hp: number | null;
  maxHp: number | null;
  tempHp: number;
  ac: number | null;
  isPlayer: boolean;
  /** Hidden from the "player view" (e.g. an ambush monster not revealed yet). */
  hidden: boolean;
  concentration: boolean;
  conditions: Condition[];
  deathSaves?: { success: number; fail: number };
  notes?: string;
  /** Optional link to a note page (NPC sheet, monster page). */
  pageId?: string | null;
  /** Player character sheet (table characters): HP changes are written back to the sheet. */
  characterId?: string | null;
  color?: string | null;
}

export interface EncounterLogEntry {
  at: string; // ISO time
  round: number;
  text: string;
}

export interface Encounter {
  id: string;
  user_id: string;
  page_id: string | null;
  /** Campaign notebook the encounter belongs to (optional). */
  notebook_id?: string | null;
  title: string;
  round: number;
  /** Index into the initiative-sorted combatant array whose turn it is. */
  turn: number;
  started: boolean;
  combatants: Combatant[];
  log: EncounterLogEntry[];
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface CombatantPreset {
  id: string;
  user_id: string;
  name: string;
  is_player: boolean;
  data: Partial<Combatant>;
  created_at: string;
  updated_at: string;
}

/**
 * Music track: an uploaded audio file (bucket "audio", path "<uid>/<uuid>.<ext>") or a YouTube video link.
 * See supabase/migrations/0005_music.sql.
 */
export interface Track {
  id: string;
  user_id: string;
  kind: "file" | "youtube";
  title: string;
  /** file tracks */
  path: string | null;
  /** youtube tracks (11-char video id) */
  youtube_id: string | null;
  /** mood / scene tags: combat, tavern, forest, ... (user content, not translated) */
  tags: string[];
  mime: string | null;
  size: number | null;
  /** seconds */
  duration: number | null;
  created_at: string;
  updated_at: string;
}

/** Ordered list of track ids (a track can be in several playlists). */
export interface Playlist {
  id: string;
  user_id: string;
  title: string;
  track_ids: string[];
  position: number;
  created_at: string;
  updated_at: string;
}
