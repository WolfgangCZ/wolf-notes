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
  ImagePlus,
  Info,
  List,
  ListOrdered,
  ListTodo,
  type LucideIcon,
  Minus,
  OctagonAlert,
  Pilcrow,
  Quote,
  StickyNote,
  Table,
  TriangleAlert,
} from "lucide-react";
import { promptText } from "@/components/ui/Dialog";
import { toast } from "@/components/ui/toast";
import { pagePath, pageTitle, useTree } from "@/lib/store";
import type { EditorBridge } from "./bridge";
import { askDiceFormula } from "./nodes/DiceRoll";
import { PENDING_PREFIX } from "./nodes/PageLink";

// ------------------------------------------------------------------ shared actions

export const todayText = () =>
  new Date().toLocaleDateString(undefined, { weekday: "short", year: "numeric", month: "short", day: "numeric" });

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
  const v = await promptText(current ? "Edit link" : "Insert link", current, {
    placeholder: "https://… (empty = remove)",
    okLabel: current ? "Save" : "Insert",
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

export const SLASH_ITEMS: SlashItem[] = [
  { id: "text", title: "Text", keywords: "paragraph plain p", icon: Pilcrow, run: ({ editor, range }) => editor.chain().focus().deleteRange(range).setParagraph().run() },
  { id: "h1", title: "Heading 1", keywords: "h1 title big", icon: Heading1, run: ({ editor, range }) => editor.chain().focus().deleteRange(range).setHeading({ level: 1 }).run() },
  { id: "h2", title: "Heading 2", keywords: "h2 subtitle", icon: Heading2, run: ({ editor, range }) => editor.chain().focus().deleteRange(range).setHeading({ level: 2 }).run() },
  { id: "h3", title: "Heading 3", keywords: "h3", icon: Heading3, run: ({ editor, range }) => editor.chain().focus().deleteRange(range).setHeading({ level: 3 }).run() },
  { id: "bullet", title: "Bullet list", keywords: "ul unordered bullets", icon: List, run: ({ editor, range }) => editor.chain().focus().deleteRange(range).toggleBulletList().run() },
  { id: "ordered", title: "Numbered list", keywords: "ol ordered numbers", icon: ListOrdered, run: ({ editor, range }) => editor.chain().focus().deleteRange(range).toggleOrderedList().run() },
  { id: "task", title: "Checklist", hint: "To-do list", keywords: "todo task checkbox check", icon: ListTodo, run: ({ editor, range }) => editor.chain().focus().deleteRange(range).toggleTaskList().run() },
  { id: "quote", title: "Quote", keywords: "blockquote citation", icon: Quote, run: ({ editor, range }) => editor.chain().focus().deleteRange(range).setBlockquote().run() },
  { id: "code", title: "Code block", keywords: "pre monospace snippet", icon: Code, run: ({ editor, range }) => editor.chain().focus().deleteRange(range).setCodeBlock().run() },
  { id: "hr", title: "Divider", keywords: "hr horizontal rule line separator", icon: Minus, run: ({ editor, range }) => editor.chain().focus().deleteRange(range).setHorizontalRule().run() },
  { id: "table", title: "Table", keywords: "grid columns rows", icon: Table, run: ({ editor, range }) => editor.chain().focus().deleteRange(range).insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run() },
  {
    id: "image",
    title: "Image",
    hint: "Upload a picture",
    keywords: "picture photo upload img",
    icon: ImagePlus,
    run: ({ editor, range, bridge }) => {
      editor.chain().focus().deleteRange(range).run();
      bridge.pickImage(false);
    },
  },
  {
    id: "camera",
    title: "Camera",
    hint: "Take a photo",
    keywords: "photo picture capture",
    icon: Camera,
    run: ({ editor, range, bridge }) => {
      editor.chain().focus().deleteRange(range).run();
      bridge.pickImage(true);
    },
  },
  { id: "callout-info", title: "Callout: Info", keywords: "callout info note box", icon: Info, run: callout("info") },
  { id: "callout-warning", title: "Callout: Warning", keywords: "callout warning caution box", icon: TriangleAlert, run: callout("warning") },
  { id: "callout-danger", title: "Callout: Danger", keywords: "callout danger error box", icon: OctagonAlert, run: callout("danger") },
  { id: "callout-success", title: "Callout: Success", keywords: "callout success tip box", icon: CircleCheck, run: callout("success") },
  { id: "callout-note", title: "Callout: Note", keywords: "callout note aside box", icon: StickyNote, run: callout("note") },
  {
    id: "dice",
    title: "Dice roll",
    hint: "e.g. 2d6+3",
    keywords: "dice roll d20 dnd",
    icon: Dices,
    run: ({ editor, range }) => {
      editor.chain().focus().deleteRange(range).run();
      void insertDice(editor);
    },
  },
  {
    id: "pagelink",
    title: "Link to page",
    hint: "or type [[",
    keywords: "page link reference cross wiki",
    icon: FileText,
    run: ({ editor, range }) => editor.chain().focus().deleteRange(range).insertContent("[[").run(),
  },
  {
    id: "date",
    title: "Date",
    hint: "Today",
    keywords: "today date time now",
    icon: Calendar,
    run: ({ editor, range }) => editor.chain().focus().deleteRange(range).insertContent(todayText() + " ").run(),
  },
];

export function filterSlash(query: string): SlashItem[] {
  const q = query.trim().toLowerCase();
  const coarse = typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches;
  const all = SLASH_ITEMS.filter((i) => i.id !== "camera" || coarse);
  if (!q) return all;
  const scored = all
    .map((i) => {
      const t = i.title.toLowerCase();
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

const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();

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
    toast("Can't create a page here", "error");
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
      toast(`Created page “${pageTitle(page)}”`, "success");
    })
    .catch((e: unknown) => {
      toast(`Could not create page: ${(e as Error)?.message ?? e}`, "error");
      if (editor.isDestroyed) return;
      const pos = findPending(editor, tmp);
      if (pos == null) return;
      editor.view.dispatch(
        editor.state.tr.replaceWith(pos, pos + 1, editor.schema.text(item.title)).setMeta("addToHistory", false),
      );
    });
}
