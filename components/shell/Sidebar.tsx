"use client";

import clsx from "clsx";
import {
  BookPlus,
  ChevronRight,
  Home,
  Palette,
  Pencil,
  Plus,
  Search,
  Settings,
  Swords,
  Trash2,
  ArrowUp,
  ArrowDown,
  FolderPlus,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { href, type Route } from "@/lib/nav";
import { useTree } from "@/lib/store";
import type { Notebook, Section } from "@/lib/types";
import { confirmAction, promptText } from "@/components/ui/Dialog";
import { Menu, type MenuEntry } from "@/components/ui/Menu";
import { toast } from "@/components/ui/toast";
import { ITEM_COLORS, colorFor, moveInList } from "./colors";

const EXPANDED_KEY = "wolf.expandedNotebooks";

function loadExpanded(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(EXPANDED_KEY) || "[]"));
  } catch {
    return new Set();
  }
}

export default function Sidebar({
  route,
  activeNotebookId,
  activeSectionId,
  onNavigate,
  onOpenSwitcher,
}: {
  route: Route;
  activeNotebookId: string | null;
  activeSectionId: string | null;
  onNavigate?: () => void;
  onOpenSwitcher: () => void;
}) {
  const router = useRouter();
  const notebooks = useTree((s) => s.notebooks);
  const sections = useTree((s) => s.sections);
  const pages = useTree((s) => s.pages);
  const [expanded, setExpanded] = useState<Set<string>>(() => (typeof window === "undefined" ? new Set() : loadExpanded()));

  // Auto-expand the active notebook
  const [prevActive, setPrevActive] = useState<string | null>(null);
  if (activeNotebookId !== prevActive) {
    setPrevActive(activeNotebookId);
    if (activeNotebookId && !expanded.has(activeNotebookId)) setExpanded(new Set(expanded).add(activeNotebookId));
  }
  useEffect(() => {
    try {
      localStorage.setItem(EXPANDED_KEY, JSON.stringify([...expanded]));
    } catch {}
  }, [expanded]);

  const toggle = (id: string) => {
    const n = new Set(expanded);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    setExpanded(n);
  };

  const go = (url: string) => {
    router.push(url);
    onNavigate?.();
  };

  async function newNotebook() {
    const title = await promptText("New notebook", "", { placeholder: "e.g. Curse of Strahd", okLabel: "Create" });
    if (!title) return;
    try {
      const nb = await useTree.getState().createNotebook(title);
      const sec = await useTree.getState().createSection(nb.id, "General");
      setExpanded(new Set(expanded).add(nb.id));
      go(href.section(sec.id));
    } catch (e) {
      toast((e as Error).message, "error");
    }
  }

  async function newSection(nb: Notebook) {
    const title = await promptText(`New section in ${nb.title}`, "", { placeholder: "e.g. NPCs", okLabel: "Create" });
    if (!title) return;
    try {
      const sec = await useTree.getState().createSection(nb.id, title);
      setExpanded(new Set(expanded).add(nb.id));
      go(href.section(sec.id));
    } catch (e) {
      toast((e as Error).message, "error");
    }
  }

  const swap = <T extends { id: string; position: number }>(
    list: T[],
    item: T,
    dir: -1 | 1,
    update: (id: string, p: { position: number }) => Promise<void>,
  ) => moveInList(list, item.id, dir, update).catch((e) => toast((e as Error).message, "error"));

  const notebookMenu = (nb: Notebook, i: number): MenuEntry[] => [
    { label: "New section", icon: <FolderPlus />, onSelect: () => newSection(nb) },
    {
      label: "Rename",
      icon: <Pencil />,
      onSelect: async () => {
        const t = await promptText("Rename notebook", nb.title);
        if (t) useTree.getState().updateNotebook(nb.id, { title: t }).catch((e) => toast(e.message, "error"));
      },
    },
    { label: "Color…", icon: <Palette />, onSelect: () => pickColor((c) => useTree.getState().updateNotebook(nb.id, { color: c })) },
    { label: "Move up", icon: <ArrowUp />, disabled: i === 0, onSelect: () => swap(notebooks, nb, -1, useTree.getState().updateNotebook) },
    { label: "Move down", icon: <ArrowDown />, disabled: i === notebooks.length - 1, onSelect: () => swap(notebooks, nb, 1, useTree.getState().updateNotebook) },
    "separator",
    {
      label: "Delete notebook",
      icon: <Trash2 />,
      danger: true,
      onSelect: async () => {
        if (await confirmAction(`Delete “${nb.title}”?`, { message: "It goes to the trash with all sections and pages. You can restore it for 30 days.", okLabel: "Delete", danger: true })) {
          await useTree.getState().trashNotebook(nb.id).catch((e) => toast(e.message, "error"));
          if (activeNotebookId === nb.id) go(href.home());
        }
      },
    },
  ];

  const sectionMenu = (sec: Section, list: Section[], i: number): MenuEntry[] => [
    {
      label: "Rename",
      icon: <Pencil />,
      onSelect: async () => {
        const t = await promptText("Rename section", sec.title);
        if (t) useTree.getState().updateSection(sec.id, { title: t }).catch((e) => toast(e.message, "error"));
      },
    },
    { label: "Color…", icon: <Palette />, onSelect: () => pickColor((c) => useTree.getState().updateSection(sec.id, { color: c })) },
    { label: "Move up", icon: <ArrowUp />, disabled: i === 0, onSelect: () => swap(list, sec, -1, useTree.getState().updateSection) },
    { label: "Move down", icon: <ArrowDown />, disabled: i === list.length - 1, onSelect: () => swap(list, sec, 1, useTree.getState().updateSection) },
    ...notebooks
      .filter((n) => n.id !== sec.notebook_id)
      .slice(0, 8)
      .map<MenuEntry>((n) => ({
        label: `Move to ${n.title}`,
        icon: <ChevronRight />,
        onSelect: () => useTree.getState().updateSection(sec.id, { notebook_id: n.id }).catch((e) => toast(e.message, "error")),
      })),
    "separator",
    {
      label: "Delete section",
      icon: <Trash2 />,
      danger: true,
      onSelect: async () => {
        if (await confirmAction(`Delete “${sec.title}”?`, { message: "It goes to the trash with all its pages. You can restore it for 30 days.", okLabel: "Delete", danger: true })) {
          await useTree.getState().trashSection(sec.id).catch((e) => toast(e.message, "error"));
          if (activeSectionId === sec.id) go(href.notebook(sec.notebook_id));
        }
      },
    },
  ];

  const [colorPicker, setColorPicker] = useState<((c: string) => Promise<void>) | null>(null);
  const pickColor = (apply: (c: string) => Promise<void>) => setColorPicker(() => apply);

  const navItem = (to: string, icon: React.ReactNode, label: string, active: boolean) => (
    <Link
      href={to}
      onClick={onNavigate}
      className={clsx(
        "flex h-10 items-center gap-3 rounded-lg px-3 text-sm lg:h-9",
        active ? "bg-accent-soft text-accent font-medium" : "text-fg hover:bg-surface-2",
      )}
    >
      <span className="[&>svg]:size-[18px]">{icon}</span>
      {label}
    </Link>
  );

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 px-3 pt-3 pb-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icon.svg" alt="" className="size-7 rounded-lg" />
        <span className="flex-1 font-semibold">Wolf Notes</span>
      </div>
      <button
        onClick={() => {
          onNavigate?.();
          onOpenSwitcher();
        }}
        className="mx-3 mb-2 flex h-10 items-center gap-2 rounded-lg border border-line bg-surface-2 px-3 text-sm text-faint hover:text-muted lg:h-9"
      >
        <Search size={16} /> <span className="flex-1 text-left">Jump to page…</span>
        <kbd className="hidden text-xs lg:inline">Ctrl K</kbd>
      </button>

      <nav className="space-y-0.5 px-2">
        {navItem(href.home(), <Home />, "Home", route.kind === "home")}
        {navItem(href.search(), <Search />, "Search", route.kind === "search" || route.kind === "tag")}
        {navItem(href.encounters(), <Swords />, "Combat tracker", route.kind === "encounters" || route.kind === "encounter")}
      </nav>

      <div className="mt-4 flex items-center px-4 pb-1">
        <span className="flex-1 text-xs font-semibold uppercase tracking-wide text-faint">Notebooks</span>
        <button className="icon-btn size-8" onClick={newNotebook} title="New notebook" aria-label="New notebook">
          <BookPlus size={16} />
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-4">
        {notebooks.length === 0 && (
          <button onClick={newNotebook} className="btn-outline mt-2 w-full">
            <Plus size={16} /> Create your first notebook
          </button>
        )}
        {notebooks.map((nb, i) => {
          const secs = sections.filter((s) => s.notebook_id === nb.id);
          const open = expanded.has(nb.id);
          return (
            <div key={nb.id} className="mb-0.5">
              <div
                className={clsx(
                  "group flex h-10 items-center rounded-lg pr-1 lg:h-9",
                  route.kind === "notebook" && route.id === nb.id ? "bg-surface-3" : "hover:bg-surface-2",
                )}
              >
                <button
                  className="flex h-full w-8 shrink-0 items-center justify-center text-faint"
                  onClick={() => toggle(nb.id)}
                  aria-label={open ? "Collapse" : "Expand"}
                >
                  <ChevronRight size={16} className={clsx("transition-transform", open && "rotate-90")} />
                </button>
                <button className="flex h-full min-w-0 flex-1 items-center gap-2 text-left text-sm font-medium" onClick={() => { toggle(nb.id); if (!open) go(href.notebook(nb.id)); }}>
                  <span className="size-3 shrink-0 rounded-sm" style={{ background: colorFor(nb.color, "#8b5cf6") }} />
                  <span className="truncate">{nb.title}</span>
                </button>
                <Menu items={notebookMenu(nb, i)} className="size-8 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 lg:focus:opacity-100" />
              </div>
              {open && (
                <div className="ml-4 border-l border-line pl-2">
                  {secs.map((sec, j) => {
                    const count = pages.filter((p) => p.section_id === sec.id).length;
                    const active = activeSectionId === sec.id;
                    return (
                      <div
                        key={sec.id}
                        className={clsx(
                          "group flex h-10 items-center rounded-lg pr-1 lg:h-8",
                          active ? "bg-accent-soft text-accent" : "hover:bg-surface-2",
                        )}
                      >
                        <button className="flex h-full min-w-0 flex-1 items-center gap-2 pl-2 text-left text-sm" onClick={() => go(href.section(sec.id))}>
                          <span className="h-4 w-1 shrink-0 rounded-full" style={{ background: colorFor(sec.color, colorFor(nb.color, "#8b5cf6")) }} />
                          <span className={clsx("truncate", active && "font-medium")}>{sec.title}</span>
                          <span className="ml-auto pr-1 text-xs text-faint">{count || ""}</span>
                        </button>
                        <Menu items={sectionMenu(sec, secs, j)} className="size-8 lg:opacity-0 lg:group-hover:opacity-100 lg:focus:opacity-100" />
                      </div>
                    );
                  })}
                  <button
                    onClick={() => newSection(nb)}
                    className="flex h-9 w-full items-center gap-2 rounded-lg pl-2 text-sm text-faint hover:bg-surface-2 hover:text-muted lg:h-8"
                  >
                    <Plus size={14} /> Add section
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="space-y-0.5 border-t border-line px-2 py-2 safe-bottom">
        {navItem(href.trash(), <Trash2 />, "Trash", route.kind === "trash")}
        {navItem(href.settings(), <Settings />, "Settings & backup", route.kind === "settings")}
      </div>

      {colorPicker && (
        <ColorPickerSheet
          onPick={(c) => {
            colorPicker(c).catch((e) => toast(e.message, "error"));
            setColorPicker(null);
          }}
          onClose={() => setColorPicker(null)}
        />
      )}
    </div>
  );
}

function ColorPickerSheet({ onPick, onClose }: { onPick: (c: string) => void; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/40 sm:items-center" onClick={onClose}>
      <div className="card w-full p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:w-auto sm:pb-4" onClick={(e) => e.stopPropagation()}>
        <p className="mb-3 text-sm font-medium">Pick a color</p>
        <div className="grid grid-cols-5 gap-3">
          {ITEM_COLORS.map((c) => (
            <button
              key={c.value}
              title={c.name}
              aria-label={c.name}
              onClick={() => onPick(c.value)}
              className="size-11 rounded-full border-2 border-surface ring-1 ring-line"
              style={{ background: c.value }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
