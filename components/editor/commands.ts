"use client";

import type { Editor, Range } from "@tiptap/core";
import {
  Calendar,
  Camera,
  CircleCheck,
  Code,
  Dices,
  FileText,
  Heading1,
  Heading2,
  Heading3,
  Grid3x3,
  Hourglass,
  ImagePlus,
  Info,
  List,
  ListOrdered,
  ListTodo,
  type LucideIcon,
  Map as MapIcon,
  MapPinned,
  Minus,
  Music,
  OctagonAlert,
  Pilcrow,
  Quote,
  StickyNote,
  Table,
  TriangleAlert,
} from "lucide-react";
import { promptText } from "@/components/ui/Dialog";
import { toast } from "@/components/ui/toast";
import { locale, tr } from "@/lib/i18n";
import { pagePath, pageTitle, useTree } from "@/lib/store";
import type { EditorBridge } from "./bridge";
import { insertBattleMap } from "./nodes/BattleMap";
import { insertClock } from "./nodes/Clock";
import { askDiceFormula } from "./nodes/DiceRoll";
import { insertGeoMap, insertImageMap } from "./nodes/MapBlock";
import { insertMusic } from "./nodes/MusicChip";
import { PENDING_PREFIX } from "./nodes/PageLink";

// ------------------------------------------------------------------ shared actions

/** Lower-case, accent-free form used for matching ("cislo" finds "Číslovaný seznam"). */
const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();

export const todayText = () =>
  new Date().toLocaleDateString(locale(), { weekday: "short", year: "numeric", month: "short", day: "numeric" });

export async function insertDice(editor: Editor) {
  const f = await askDiceFormula("1d20");
  if (f && !editor.isDestroyed) editor.chain().focus().insertDiceRoll(f).run();
  else if (!editor.isDestroyed) editor.commands.focus();
}

/** Open the page picker at the cursor (types "[[" which triggers the page suggestion). */
export function openPagePicker(editor: Editor) {
  editor.chain().focus().insertContent("[[").run();
}

export function normalizeUrl(raw: string): string {
  const v = raw.trim();
  if (!v) return "";
  if (/^[a-z][\w+.-]*:/i.test(v) || v.startsWith("/") || v.startsWith("#")) return v;
  if (/^[^\s@/]+@[^\s@]+\.[^\s@]+$/.test(v)) return `mailto:${v}`;
  return `https://${v}`;
}

/** Insert / edit / remove a link at the selection. Empty input removes the link. */
export async function editLink(editor: Editor) {
  const current = (editor.getAttributes("link").href as string | undefined) ?? "";
  const v = await promptText(current ? tr("Edit link", "Upravit odkaz") : tr("Insert link", "Vložit odkaz"), current, {
    placeholder: tr("https://… (empty = remove)", "https://… (prázdné = odebrat)"),
    okLabel: current ? tr("Save", "Uložit") : tr("Insert", "Vložit"),
  });
  if (editor.isDestroyed) return;
  if (v === null) {
    editor.commands.focus();
    return;
  }
  const url = normalizeUrl(v);
  const chain = editor.chain().focus().extendMarkRange("link");
  if (!url) {
    chain.unsetLink().run();
    return;
  }
  if (editor.state.selection.empty && !editor.isActive("link")) {
    editor
      .chain()
      .focus()
      .insertContent({ type: "text", text: v.trim(), marks: [{ type: "link", attrs: { href: url } }] })
      .insertContent(" ")
      .run();
  } else chain.setLink({ href: url }).run();
}

// ------------------------------------------------------------------ slash menu

export interface SlashItem {
  id: string;
  title: string;
  hint?: string;
  keywords: string;
  icon: LucideIcon;
  run: (ctx: { editor: Editor; range: Range; bridge: EditorBridge }) => void;
}

const callout =
  (variant: "info" | "warning" | "danger" | "success" | "note") =>
  ({ editor, range }: { editor: Editor; range: Range }) =>
    editor.chain().focus().deleteRange(range).setCallout(variant).run();

/** Build a slash item; search keywords always contain both languages (titles + extra words). */
const item = (
  id: string,
  title: [en: string, cs: string],
  keywords: string,
  icon: LucideIcon,
  run: SlashItem["run"],
  hint?: [en: string, cs: string],
): SlashItem => ({
  id,
  title: tr(title[0], title[1]),
  hint: hint && tr(hint[0], hint[1]),
  keywords: norm(`${title[0]} ${title[1]} ${keywords}`),
  icon,
  run,
});

/** Built at call time so titles follow the current UI language. */
export function slashItems(): SlashItem[] {
  return [
    item("text", ["Text", "Text"], "paragraph plain p odstavec prosty", Pilcrow, ({ editor, range }) => editor.chain().focus().deleteRange(range).setParagraph().run()),
    item("h1", ["Heading 1", "Nadpis 1"], "h1 title big nazev velky", Heading1, ({ editor, range }) => editor.chain().focus().deleteRange(range).setHeading({ level: 1 }).run()),
    item("h2", ["Heading 2", "Nadpis 2"], "h2 subtitle podnadpis", Heading2, ({ editor, range }) => editor.chain().focus().deleteRange(range).setHeading({ level: 2 }).run()),
    item("h3", ["Heading 3", "Nadpis 3"], "h3", Heading3, ({ editor, range }) => editor.chain().focus().deleteRange(range).setHeading({ level: 3 }).run()),
    item("bullet", ["Bullet list", "Odrážky"], "ul unordered bullets seznam odrazkovy", List, ({ editor, range }) => editor.chain().focus().deleteRange(range).toggleBulletList().run()),
    item("ordered", ["Numbered list", "Číslovaný seznam"], "ol ordered numbers cisla", ListOrdered, ({ editor, range }) => editor.chain().focus().deleteRange(range).toggleOrderedList().run()),
    item("task", ["Checklist", "Zaškrtávací seznam"], "todo to-do task checkbox check ukoly ukol", ListTodo, ({ editor, range }) => editor.chain().focus().deleteRange(range).toggleTaskList().run(), ["To-do list", "Seznam úkolů"]),
    item("quote", ["Quote", "Citace"], "blockquote citation citat", Quote, ({ editor, range }) => editor.chain().focus().deleteRange(range).setBlockquote().run()),
    item("code", ["Code block", "Blok kódu"], "pre monospace snippet", Code, ({ editor, range }) => editor.chain().focus().deleteRange(range).setCodeBlock().run()),
    item("hr", ["Divider", "Oddělovač"], "hr horizontal rule line separator cara vodorovna", Minus, ({ editor, range }) => editor.chain().focus().deleteRange(range).setHorizontalRule().run()),
    item("table", ["Table", "Tabulka"], "grid columns rows mrizka sloupce radky", Table, ({ editor, range }) => editor.chain().focus().deleteRange(range).insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()),
    item(
      "image",
      ["Image", "Obrázek"],
      "picture photo upload img fotka foto nahrat",
      ImagePlus,
      ({ editor, range, bridge }) => {
        editor.chain().focus().deleteRange(range).run();
        bridge.pickImage(false);
      },
      ["Upload a picture", "Nahrát obrázek"],
    ),
    item(
      "camera",
      ["Camera", "Fotoaparát"],
      "photo picture capture fotka foto vyfotit kamera",
      Camera,
      ({ editor, range, bridge }) => {
        editor.chain().focus().deleteRange(range).run();
        bridge.pickImage(true);
      },
      ["Take a photo", "Vyfotit"],
    ),
    item("callout-info", ["Callout: Info", "Poznámkový box: Info"], "callout info note box informace", Info, callout("info")),
    item("callout-warning", ["Callout: Warning", "Poznámkový box: Varování"], "callout warning caution box upozorneni pozor", TriangleAlert, callout("warning")),
    item("callout-danger", ["Callout: Danger", "Poznámkový box: Nebezpečí"], "callout danger error box chyba", OctagonAlert, callout("danger")),
    item("callout-success", ["Callout: Success", "Poznámkový box: Úspěch"], "callout success tip box rada", CircleCheck, callout("success")),
    item("callout-note", ["Callout: Note", "Poznámkový box: Poznámka"], "callout note aside box", StickyNote, callout("note")),
    item(
      "dice",
      ["Dice roll", "Hod kostkou"],
      "dice roll d20 dnd kostka kostky",
      Dices,
      ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).run();
        void insertDice(editor);
      },
      ["e.g. 2d6+3", "např. 2d6+3"],
    ),
    item(
      "music",
      ["Music", "Hudba"],
      "music song playlist ambience sound play hudba pisen zvuk atmosfera prehrat",
      Music,
      ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).run();
        void insertMusic(editor);
      },
      ["Play button for a playlist or tag", "Tlačítko pro playlist nebo štítek"],
    ),
    item(
      "map-image",
      ["Map from a picture", "Mapa z obrázku"],
      "map pins own picture upload mapa spendliky vlastni obrazek",
      MapIcon,
      ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).run();
        insertImageMap(editor);
      },
      ["Your own map with pins", "Vlastní mapa se špendlíky"],
    ),
    item(
      "map-geo",
      ["Historical map", "Historická mapa"],
      "map pins historical old cadastre relief vysi brod mapa spendliky historicka stara katastr",
      MapPinned,
      ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).run();
        insertGeoMap(editor);
      },
      ["Old maps of the area, with pins", "Staré mapy okolí se špendlíky"],
    ),
    item(
      "clock",
      ["Clock", "Hodiny"],
      "clock countdown progress timer tracker hodiny odpocet postup ukazatel",
      Hourglass,
      ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).run();
        void insertClock(editor);
      },
      ["Countdown or progress in segments", "Odpočet nebo postup po dílcích"],
    ),
    item(
      "battlemap",
      ["Battle sketch", "Bojový plánek"],
      "battle map sketch grid squares room tavern fight bojovy planek mapka ctverecky mistnost hospoda souboj",
      Grid3x3,
      ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).run();
        void insertBattleMap(editor);
      },
      ["A room on a square grid, easy to redraw", "Místnost na čtverečkové síti, snadno se překreslí"],
    ),
    item(
      "pagelink",
      ["Link to page", "Odkaz na stránku"],
      "page link reference cross wiki",
      FileText,
      ({ editor, range }) => editor.chain().focus().deleteRange(range).insertContent("[[").run(),
      ["or type [[", "nebo napište [["],
    ),
    item(
      "date",
      ["Date", "Datum"],
      "today date time now dnes dnesni cas ted",
      Calendar,
      ({ editor, range }) => editor.chain().focus().deleteRange(range).insertContent(todayText() + " ").run(),
      ["Today", "Dnes"],
    ),
  ];
}

export function filterSlash(query: string): SlashItem[] {
  const q = norm(query);
  const coarse = typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches;
  const all = slashItems().filter((i) => i.id !== "camera" || coarse);
  if (!q) return all;
  const scored = all
    .map((i) => {
      const t = norm(i.title);
      const score = t.startsWith(q) ? 0 : t.includes(q) ? 1 : i.keywords.includes(q) ? 2 : -1;
      return { i, score };
    })
    .filter((x) => x.score >= 0);
  return scored.sort((a, b) => a.score - b.score).map((x) => x.i);
}

// ------------------------------------------------------------------ page picker

export type PagePickItem =
  | { kind: "page"; id: string; title: string; path: string }
  | { kind: "create"; title: string };

export function pageItems(query: string, currentPageId: string): PagePickItem[] {
  const { pages } = useTree.getState();
  const q = norm(query);
  const matches = pages
    .filter((p) => p.id !== currentPageId && !p.deleted_at)
    .map((p) => ({ p, t: norm(pageTitle(p)) }))
    .filter((x) => !q || x.t.includes(q))
    .sort((a, b) => {
      if (q) {
        const ra = a.t === q ? 0 : a.t.startsWith(q) ? 1 : 2;
        const rb = b.t === q ? 0 : b.t.startsWith(q) ? 1 : 2;
        if (ra !== rb) return ra - rb;
      }
      return (b.p.updated_at ?? "").localeCompare(a.p.updated_at ?? "");
    })
    .slice(0, 40)
    .map(({ p }): PagePickItem => ({ kind: "page", id: p.id, title: pageTitle(p), path: pagePath(p.id) }));
  const canCreate = !!pages.find((p) => p.id === currentPageId)?.section_id;
  const title = query.trim();
  if (title && canCreate && !pages.some((p) => norm(p.title ?? "") === q)) matches.push({ kind: "create", title });
  return matches;
}

function findPending(editor: Editor, tmp: string): number | null {
  let at: number | null = null;
  editor.state.doc.descendants((n, pos) => {
    if (at != null) return false;
    if (n.type.name === "pageLink" && n.attrs.pageId === tmp) at = pos;
    return true;
  });
  return at;
}

export function choosePageItem(editor: Editor, range: Range, item: PagePickItem, bridge: EditorBridge) {
  if (item.kind === "page") {
    editor
      .chain()
      .focus()
      .insertContentAt(range, [
        { type: "pageLink", attrs: { pageId: item.id, label: item.title } },
        { type: "text", text: " " },
      ])
      .run();
    return;
  }
  const sectionId = useTree.getState().pages.find((p) => p.id === bridge.pageId)?.section_id;
  if (!sectionId) {
    toast(tr("Can't create a page here", "Tady nelze vytvořit stránku"), "error");
    return;
  }
  const tmp =
    PENDING_PREFIX + (typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2));
  editor
    .chain()
    .focus()
    .insertContentAt(range, [
      { type: "pageLink", attrs: { pageId: tmp, label: item.title } },
      { type: "text", text: " " },
    ])
    .run();
  useTree
    .getState()
    .createPage(sectionId, { title: item.title })
    .then((page) => {
      if (editor.isDestroyed) return;
      const pos = findPending(editor, tmp);
      if (pos == null) return;
      editor.view.dispatch(
        editor.state.tr
          .setNodeMarkup(pos, undefined, { pageId: page.id, label: pageTitle(page) })
          .setMeta("addToHistory", false),
      );
      toast(tr(`Created page “${pageTitle(page)}”`, `Stránka „${pageTitle(page)}“ byla vytvořena`), "success");
    })
    .catch((e: unknown) => {
      toast(`${tr("Could not create page", "Stránku se nepodařilo vytvořit")}: ${(e as Error)?.message ?? e}`, "error");
      if (editor.isDestroyed) return;
      const pos = findPending(editor, tmp);
      if (pos == null) return;
      editor.view.dispatch(
        editor.state.tr.replaceWith(pos, pos + 1, editor.schema.text(item.title)).setMeta("addToHistory", false),
      );
    });
}
