"use client";

import clsx from "clsx";
import {
  BookPlus,
  Crown,
  ChevronRight,
  Home,
  Palette,
  Pencil,
  Plus,
  Search,
  Settings,
  Sparkles,
  Swords,
  Trash2,
  ArrowUp,
  ArrowDown,
  FolderPlus,
  UserRound,
  Music,
  NotebookText,
  Dices,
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
import { itemColors, colorFor, moveInList } from "./colors";
import { tr } from "@/lib/i18n";
import { useAccount } from "@/lib/supabase";
import { convertToCampaign, createCampaign, endCampaign, isCampaign } from "@/lib/campaign";

const EXPANDED_KEY = "wolf.expandedNotebooks";
const PANEL_KEY = "wolf.sidebarPanel";
type Panel = "notes" | "dnd";

/** Routes that belong to one panel; the rest (home, search, trash, settings) keep the last chosen panel. */
function panelFor(route: Route, activeNotebook: Notebook | undefined): Panel | null {
  switch (route.kind) {
    case "campaign":
    case "encounters":
    case "encounter":
    case "generators":
    case "characters":
    case "character":
    case "music":
      return "dnd";
    case "notebook":
    case "section":
    case "page":
      return activeNotebook ? (isCampaign(activeNotebook) ? "dnd" : "notes") : null;
    default:
      return null;
  }
}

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
  const [panel, setPanelState] = useState<Panel>(() => {
    try {
      return localStorage.getItem(PANEL_KEY) === "dnd" ? "dnd" : "notes";
    } catch {
      return "notes";
    }
  });
  const setPanel = (p: Panel) => {
    setPanelState(p);
    try {
      localStorage.setItem(PANEL_KEY, p);
    } catch {}
  };
  // Follow the route: opening a campaign page or a D&D tool switches to the D&D panel, a plain notebook to Notes.
  const routePanel = panelFor(route, notebooks.find((n) => n.id === activeNotebookId));
  const [prevRoutePanel, setPrevRoutePanel] = useState<Panel | null>(null);
  if (routePanel !== prevRoutePanel) {
    setPrevRoutePanel(routePanel);
    if (routePanel && routePanel !== panel) setPanel(routePanel);
  }
  const plain = notebooks.filter((n) => !isCampaign(n));
  const campaigns = notebooks.filter((n) => isCampaign(n));
  const shown = panel === "dnd" ? campaigns : plain;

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

  async function newCampaign() {
    const title = await promptText(tr("New campaign", "Nová kampaň"), "", {
      placeholder: tr("e.g. The Rosenberg Inheritance", "např. Dědictví pánů z Rožmberka"),
      okLabel: tr("Create", "Vytvořit"),
    });
    if (!title) return;
    try {
      const { notebookId, pageId } = await createCampaign(title);
      setExpanded(new Set(expanded).add(notebookId));
      go(href.page(pageId));
    } catch (e) {
      toast((e as Error).message, "error");
    }
  }

  async function newNotebook() {
    const title = await promptText(tr("New notebook", "Nový sešit"), "", { placeholder: tr("e.g. Curse of Strahd", "např. Prokletí Strahdovo"), okLabel: tr("Create", "Vytvořit") });
    if (!title) return;
    try {
      const nb = await useTree.getState().createNotebook(title);
      const sec = await useTree.getState().createSection(nb.id, tr("General", "Obecné"));
      setExpanded(new Set(expanded).add(nb.id));
      go(href.section(sec.id));
    } catch (e) {
      toast((e as Error).message, "error");
    }
  }

  async function newSection(nb: Notebook) {
    const title = await promptText(tr(`New section in ${nb.title}`, `Nový oddíl v sešitu ${nb.title}`), "", { placeholder: tr("e.g. NPCs", "např. Postavy"), okLabel: tr("Create", "Vytvořit") });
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

  const notebookMenu = (nb: Notebook, i: number, list: Notebook[]): MenuEntry[] => [
    { label: tr("New section", "Nový oddíl"), icon: <FolderPlus />, onSelect: () => newSection(nb) },
    {
      label: tr("Rename", "Přejmenovat"),
      icon: <Pencil />,
      onSelect: async () => {
        const t = await promptText(tr("Rename notebook", "Přejmenovat sešit"), nb.title);
        if (t) useTree.getState().updateNotebook(nb.id, { title: t }).catch((e) => toast(e.message, "error"));
      },
    },
    { label: tr("Color…", "Barva…"), icon: <Palette />, onSelect: () => pickColor((c) => useTree.getState().updateNotebook(nb.id, { color: c })) },
    isCampaign(nb)
      ? {
          label: tr("Turn into a plain notebook", "Změnit na obyčejný sešit"),
          icon: <BookPlus />,
          onSelect: () =>
            endCampaign(nb)
              .then(() => setPanel("notes"))
              .catch((e) => toast(e.message, "error")),
        }
      : {
          label: tr("Make it a campaign", "Udělat z něj kampaň"),
          icon: <Crown />,
          onSelect: () =>
            convertToCampaign(nb)
              .then(() => {
                setExpanded(new Set(expanded).add(nb.id));
                setPanel("dnd");
                toast(tr("It's a campaign now – sections for characters, locations, items… were added.", "Teď je to kampaň – přibyly oddíly pro postavy, lokace, předměty…"), "success");
              })
              .catch((e) => toast(e.message, "error")),
        },
    { label: tr("Move up", "Posunout nahoru"), icon: <ArrowUp />, disabled: i === 0, onSelect: () => swap(list, nb, -1, useTree.getState().updateNotebook) },
    { label: tr("Move down", "Posunout dolů"), icon: <ArrowDown />, disabled: i === list.length - 1, onSelect: () => swap(list, nb, 1, useTree.getState().updateNotebook) },
    "separator",
    {
      label: tr("Delete notebook", "Smazat sešit"),
      icon: <Trash2 />,
      danger: true,
      onSelect: async () => {
        if (await confirmAction(tr(`Delete “${nb.title}”?`, `Smazat „${nb.title}“?`), { message: tr("It goes to the trash with all sections and pages. You can restore it for 30 days.", "Přesune se do koše se všemi oddíly a stránkami. Po dobu 30 dnů ho můžete obnovit."), okLabel: tr("Delete", "Smazat"), danger: true })) {
          await useTree.getState().trashNotebook(nb.id).catch((e) => toast(e.message, "error"));
          if (activeNotebookId === nb.id) go(href.home());
        }
      },
    },
  ];

  const sectionMenu = (sec: Section, list: Section[], i: number): MenuEntry[] => [
    {
      label: tr("Rename", "Přejmenovat"),
      icon: <Pencil />,
      onSelect: async () => {
        const t = await promptText(tr("Rename section", "Přejmenovat oddíl"), sec.title);
        if (t) useTree.getState().updateSection(sec.id, { title: t }).catch((e) => toast(e.message, "error"));
      },
    },
    { label: tr("Color…", "Barva…"), icon: <Palette />, onSelect: () => pickColor((c) => useTree.getState().updateSection(sec.id, { color: c })) },
    { label: tr("Move up", "Posunout nahoru"), icon: <ArrowUp />, disabled: i === 0, onSelect: () => swap(list, sec, -1, useTree.getState().updateSection) },
    { label: tr("Move down", "Posunout dolů"), icon: <ArrowDown />, disabled: i === list.length - 1, onSelect: () => swap(list, sec, 1, useTree.getState().updateSection) },
    ...notebooks
      .filter((n) => n.id !== sec.notebook_id)
      .slice(0, 8)
      .map<MenuEntry>((n) => ({
        label: tr(`Move to ${n.title}`, `Přesunout do sešitu ${n.title}`),
        icon: <ChevronRight />,
        onSelect: () => useTree.getState().updateSection(sec.id, { notebook_id: n.id }).catch((e) => toast(e.message, "error")),
      })),
    "separator",
    {
      label: tr("Delete section", "Smazat oddíl"),
      icon: <Trash2 />,
      danger: true,
      onSelect: async () => {
        if (await confirmAction(tr(`Delete “${sec.title}”?`, `Smazat „${sec.title}“?`), { message: tr("It goes to the trash with all its pages. You can restore it for 30 days.", "Přesune se do koše se všemi stránkami. Po dobu 30 dnů ho můžete obnovit."), okLabel: tr("Delete", "Smazat"), danger: true })) {
          await useTree.getState().trashSection(sec.id).catch((e) => toast(e.message, "error"));
          if (activeSectionId === sec.id) go(href.notebook(sec.notebook_id));
        }
      },
    },
  ];

  const guest = useAccount((s) => s.guest);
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
        {guest && (
          <Link
            href={href.settings()}
            onClick={onNavigate}
            title={tr("Guest sandbox – not backed up", "Sandbox hosta – nezálohuje se")}
            className="chip flex h-9 items-center gap-1 text-xs"
          >
            <UserRound size={13} /> {tr("Guest", "Host")}
          </Link>
        )}
      </div>
      <button
        onClick={() => {
          onNavigate?.();
          onOpenSwitcher();
        }}
        className="mx-3 mb-2 flex h-10 items-center gap-2 rounded-lg border border-line bg-surface-2 px-3 text-sm text-faint hover:text-muted lg:h-9"
      >
        <Search size={16} /> <span className="flex-1 text-left">{tr("Jump to page…", "Přejít na stránku…")}</span>
        <kbd className="hidden text-xs lg:inline">Ctrl K</kbd>
      </button>

      <div role="tablist" aria-label={tr("Panel", "Panel")} className="mx-3 mb-2 grid grid-cols-2 gap-1 rounded-lg bg-surface-2 p-1">
        {(
          [
            ["notes", <NotebookText key="i" size={16} />, tr("Notes", "Poznámky")],
            ["dnd", <Dices key="i" size={16} />, "D&D"],
          ] as const
        ).map(([id, icon, label]) => (
          <button
            key={id}
            role="tab"
            aria-selected={panel === id}
            onClick={() => setPanel(id)}
            className={clsx(
              "flex h-9 items-center justify-center gap-1.5 rounded-md text-sm font-medium",
              panel === id ? "bg-surface text-fg shadow-sm" : "text-muted hover:text-fg",
            )}
          >
            {icon} {label}
          </button>
        ))}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-4">
        {panel === "notes" ? (
          <nav className="space-y-0.5">
            {navItem(href.home(), <Home />, tr("Home", "Domů"), route.kind === "home")}
            {navItem(href.search(), <Search />, tr("Search", "Hledat"), route.kind === "search" || route.kind === "tag")}
          </nav>
        ) : (
          <nav className="space-y-0.5">
            {navItem(href.campaign(), <Crown />, tr("Campaign", "Kampaň"), route.kind === "campaign")}
            {navItem(href.encounters(), <Swords />, tr("Combat tracker", "Boj (iniciativa)"), route.kind === "encounters" || route.kind === "encounter")}
            {navItem(href.generators(), <Sparkles />, tr("NPCs & generators", "Postavy a generátory"), route.kind === "generators")}
            {navItem(href.characters(), <UserRound />, tr("Character sheets", "Deníky postav"), route.kind === "characters" || route.kind === "character")}
            {navItem(href.music(), <Music />, tr("Music", "Hudba"), route.kind === "music")}
          </nav>
        )}

        <div className="mt-4 flex items-center pl-2 pb-1">
          <span className="flex-1 text-xs font-semibold uppercase tracking-wide text-faint">{panel === "dnd" ? tr("Campaigns", "Kampaně") : tr("Notebooks", "Sešity")}</span>
          {panel === "dnd" ? (
            <button className="icon-btn size-9" onClick={newCampaign} title={tr("New campaign", "Nová kampaň")} aria-label={tr("New campaign", "Nová kampaň")}>
              <Plus size={16} />
            </button>
          ) : (
            <button className="icon-btn size-9" onClick={newNotebook} title={tr("New notebook", "Nový sešit")} aria-label={tr("New notebook", "Nový sešit")}>
              <BookPlus size={16} />
            </button>
          )}
        </div>

        {shown.length === 0 &&
          (panel === "dnd" ? (
            <button onClick={newCampaign} className="btn-outline mt-2 w-full">
              <Crown size={16} /> {tr("Start a campaign", "Založit kampaň")}
            </button>
          ) : (
            <button onClick={newNotebook} className="btn-outline mt-2 w-full">
              <Plus size={16} /> {plain.length === notebooks.length ? tr("Create your first notebook", "Vytvořte svůj první sešit") : tr("New notebook", "Nový sešit")}
            </button>
          ))}
        {shown.map((nb, i) => {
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
                  aria-label={open ? tr("Collapse", "Sbalit") : tr("Expand", "Rozbalit")}
                >
                  <ChevronRight size={16} className={clsx("transition-transform", open && "rotate-90")} />
                </button>
                <button className="flex h-full min-w-0 flex-1 items-center gap-2 text-left text-sm font-medium" onClick={() => { toggle(nb.id); if (!open) go(href.notebook(nb.id)); }}>
                  {isCampaign(nb) ? (
                    <Crown size={14} className="shrink-0" style={{ color: colorFor(nb.color, "#8b5cf6") }} aria-label={tr("Campaign", "Kampaň")} />
                  ) : (
                    <span className="size-3 shrink-0 rounded-sm" style={{ background: colorFor(nb.color, "#8b5cf6") }} />
                  )}
                  <span className="truncate">{nb.title}</span>
                </button>
                <Menu items={notebookMenu(nb, i, shown)} className="size-9 lg:pointer-fine:size-8 lg:pointer-fine:opacity-0 lg:pointer-fine:group-hover:opacity-100 lg:pointer-fine:focus:opacity-100" />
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
                        <Menu items={sectionMenu(sec, secs, j)} className="size-9 lg:pointer-fine:size-8 lg:pointer-fine:opacity-0 lg:pointer-fine:group-hover:opacity-100 lg:pointer-fine:focus:opacity-100" />
                      </div>
                    );
                  })}
                  <button
                    onClick={() => newSection(nb)}
                    className="flex h-9 w-full items-center gap-2 rounded-lg pl-2 text-sm text-faint hover:bg-surface-2 hover:text-muted lg:h-8"
                  >
                    <Plus size={14} /> {tr("Add section", "Přidat oddíl")}
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="space-y-0.5 border-t border-line px-2 py-2 safe-bottom">
        {navItem(href.trash(), <Trash2 />, tr("Trash", "Koš"), route.kind === "trash")}
        {navItem(href.settings(), <Settings />, tr("Settings & backup", "Nastavení a zálohy"), route.kind === "settings")}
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
        <p className="mb-3 text-sm font-medium">{tr("Pick a color", "Vyberte barvu")}</p>
        <div className="grid grid-cols-5 gap-3">
          {itemColors().map((c) => (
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
