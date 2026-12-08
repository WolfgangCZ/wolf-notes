"use client";

import { create } from "zustand";
import { supabase } from "./supabase";
import type { JSONContent, Notebook, PageMeta, Section } from "./types";
import { tr } from "./i18n";

export const PAGE_META_COLUMNS =
  "id,user_id,section_id,parent_id,title,icon,tags,link_ids,position,pinned,created_at,updated_at,deleted_at";

export type SaveState = "idle" | "saving" | "saved" | "error" | "offline";

interface TreeState {
  loaded: boolean;
  loadError: string | null;
  notebooks: Notebook[];
  sections: Section[];
  pages: PageMeta[];
  saveState: SaveState;

  loadTree: () => Promise<void>;
  setSaveState: (s: SaveState) => void;

  createNotebook: (title?: string, extra?: Partial<Pick<Notebook, "kind" | "color">>) => Promise<Notebook>;
  createSection: (notebookId: string, title?: string, extra?: Partial<Pick<Section, "role" | "color">>) => Promise<Section>;
  createPage: (
    sectionId: string,
    opts?: { title?: string; parentId?: string | null; content?: JSONContent; icon?: string | null },
  ) => Promise<PageMeta>;

  updateNotebook: (id: string, patch: Partial<Notebook>) => Promise<void>;
  updateSection: (id: string, patch: Partial<Section>) => Promise<void>;
  updatePageMeta: (id: string, patch: Partial<PageMeta>) => Promise<void>;
  /** Merge server-returned page meta into the tree without a DB write (used after content saves). */
  mergePageMeta: (meta: Partial<PageMeta> & { id: string }) => void;

  trashNotebook: (id: string) => Promise<void>;
  trashSection: (id: string) => Promise<void>;
  trashPage: (id: string) => Promise<void>;
}

const byPos = <T extends { position: number; created_at: string }>(a: T, b: T) =>
  a.position - b.position || a.created_at.localeCompare(b.created_at);

const nextPos = (items: { position: number }[]) =>
  items.length ? Math.max(...items.map((i) => i.position)) + 1 : 0;

function check<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data as T;
}

export const useTree = create<TreeState>((set, get) => ({
  loaded: false,
  loadError: null,
  notebooks: [],
  sections: [],
  pages: [],
  saveState: "idle",

  setSaveState: (saveState) => set({ saveState }),

  loadTree: async () => {
    try {
      const sb = supabase();
      const [nb, sc, pg] = await Promise.all([
        sb.from("notebooks").select("*").is("deleted_at", null),
        sb.from("sections").select("*").is("deleted_at", null),
        sb.from("pages").select(PAGE_META_COLUMNS).is("deleted_at", null),
      ]);
      // Hide children of trashed parents (sections of a trashed notebook, pages of a trashed section).
      const notebooks = (check(nb) as Notebook[]).sort(byPos);
      const nbIds = new Set(notebooks.map((n) => n.id));
      const sections = (check(sc) as Section[]).filter((s) => nbIds.has(s.notebook_id)).sort(byPos);
      const secIds = new Set(sections.map((s) => s.id));
      const pages = (check(pg) as PageMeta[]).filter((p) => secIds.has(p.section_id)).sort(byPos);
      set({
        notebooks,
        sections,
        pages,
        loaded: true,
        loadError: null,
      });
    } catch (e) {
      set({ loadError: (e as Error).message, loaded: true });
    }
  },

  createNotebook: async (title = tr("New notebook", "Nový sešit"), extra = {}) => {
    const row = check(
      await supabase()
        .from("notebooks")
        .insert({ title, position: nextPos(get().notebooks), ...extra })
        .select("*")
        .single(),
    ) as Notebook;
    set({ notebooks: [...get().notebooks, row].sort(byPos) });
    return row;
  },

  createSection: async (notebookId, title = tr("New section", "Nový oddíl"), extra = {}) => {
    const siblings = get().sections.filter((s) => s.notebook_id === notebookId);
    const row = check(
      await supabase()
        .from("sections")
        .insert({ notebook_id: notebookId, title, position: nextPos(siblings), ...extra })
        .select("*")
        .single(),
    ) as Section;
    set({ sections: [...get().sections, row].sort(byPos) });
    return row;
  },

  createPage: async (sectionId, opts = {}) => {
    const siblings = get().pages.filter(
      (p) => p.section_id === sectionId && (p.parent_id ?? null) === (opts.parentId ?? null),
    );
    const insert: Record<string, unknown> = {
      section_id: sectionId,
      parent_id: opts.parentId ?? null,
      title: opts.title ?? "",
      icon: opts.icon ?? null,
      position: nextPos(siblings),
    };
    if (opts.content) insert.content = opts.content;
    const row = check(
      await supabase().from("pages").insert(insert).select(PAGE_META_COLUMNS).single(),
    ) as PageMeta;
    set({ pages: [...get().pages, row].sort(byPos) });
    return row;
  },

  updateNotebook: async (id, patch) => {
    set({ notebooks: get().notebooks.map((n) => (n.id === id ? { ...n, ...patch } : n)).sort(byPos) });
    check(await supabase().from("notebooks").update(patch).eq("id", id));
  },

  updateSection: async (id, patch) => {
    set({ sections: get().sections.map((s) => (s.id === id ? { ...s, ...patch } : s)).sort(byPos) });
    check(await supabase().from("sections").update(patch).eq("id", id));
  },

  updatePageMeta: async (id, patch) => {
    set({ pages: get().pages.map((p) => (p.id === id ? { ...p, ...patch } : p)).sort(byPos) });
    check(await supabase().from("pages").update(patch).eq("id", id));
  },

  mergePageMeta: (meta) => {
    set({ pages: get().pages.map((p) => (p.id === meta.id ? { ...p, ...meta } : p)) });
  },

  trashNotebook: async (id) => {
    const deleted_at = new Date().toISOString();
    check(await supabase().from("notebooks").update({ deleted_at }).eq("id", id));
    const secIds = new Set(get().sections.filter((s) => s.notebook_id === id).map((s) => s.id));
    set({
      notebooks: get().notebooks.filter((n) => n.id !== id),
      sections: get().sections.filter((s) => s.notebook_id !== id),
      pages: get().pages.filter((p) => !secIds.has(p.section_id)),
    });
  },

  trashSection: async (id) => {
    const deleted_at = new Date().toISOString();
    check(await supabase().from("sections").update({ deleted_at }).eq("id", id));
    set({
      sections: get().sections.filter((s) => s.id !== id),
      pages: get().pages.filter((p) => p.section_id !== id),
    });
  },

  trashPage: async (id) => {
    // Trash the page and all of its sub-pages.
    const all = get().pages;
    const ids = new Set([id]);
    let grew = true;
    while (grew) {
      grew = false;
      for (const p of all)
        if (p.parent_id && ids.has(p.parent_id) && !ids.has(p.id)) {
          ids.add(p.id);
          grew = true;
        }
    }
    const deleted_at = new Date().toISOString();
    check(await supabase().from("pages").update({ deleted_at }).in("id", [...ids]));
    set({ pages: all.filter((p) => !ids.has(p.id)) });
  },
}));

// ------------------------------------------------------------------ selectors / helpers

export const pageTitle = (p: Pick<PageMeta, "title"> | undefined | null) =>
  p?.title?.trim() || tr("Untitled", "Bez názvu");

export function usePage(id: string | null | undefined) {
  return useTree((s) => (id ? s.pages.find((p) => p.id === id) : undefined));
}

/** "Notebook › Section" breadcrumb text for a page. */
export function pagePath(pageId: string): string {
  const { pages, sections, notebooks } = useTree.getState();
  const p = pages.find((x) => x.id === pageId);
  const s = p && sections.find((x) => x.id === p.section_id);
  const n = s && notebooks.find((x) => x.id === s.notebook_id);
  return [n?.title, s?.title].filter(Boolean).join(" › ");
}
