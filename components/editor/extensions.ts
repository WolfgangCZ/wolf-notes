"use client";

import { Extension, type AnyExtension } from "@tiptap/core";
import { Color } from "@tiptap/extension-color";
import { Highlight } from "@tiptap/extension-highlight";
import { Link } from "@tiptap/extension-link";
import { Placeholder } from "@tiptap/extension-placeholder";
import { Subscript } from "@tiptap/extension-subscript";
import { Superscript } from "@tiptap/extension-superscript";
import { Table } from "@tiptap/extension-table";
import { TableCell } from "@tiptap/extension-table-cell";
import { TableHeader } from "@tiptap/extension-table-header";
import { TableRow } from "@tiptap/extension-table-row";
import { TaskItem } from "@tiptap/extension-task-item";
import { TaskList } from "@tiptap/extension-task-list";
import { TextAlign } from "@tiptap/extension-text-align";
import { TextStyle } from "@tiptap/extension-text-style";
import { Typography } from "@tiptap/extension-typography";
import { Underline } from "@tiptap/extension-underline";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { StarterKit } from "@tiptap/starter-kit";
import { tr } from "@/lib/i18n";
import type { EditorBridge } from "./bridge";
import { editLink } from "./commands";
import { BattleMap } from "./nodes/BattleMap";
import { Callout } from "./nodes/Callout";
import { Clock } from "./nodes/Clock";
import { DiceRoll } from "./nodes/DiceRoll";
import { MapBlock } from "./nodes/MapBlock";
import { MusicChip } from "./nodes/MusicChip";
import { WolfImage } from "./nodes/Image";
import { PageLink } from "./nodes/PageLink";
import { PageSuggest, SlashCommand } from "./plugins/suggestions";
import { Tags } from "./plugins/tags";

/** Default hint in an empty top-level paragraph (a function: the UI language can change at runtime). */
export const placeholderText = () =>
  tr("Type / for commands, [[ to link a page…", "Napište / pro příkazy, [[ pro odkaz na stránku…");

/** Ctrl/Cmd-click opens links while editing; Mod-K edits the link. */
const LinkHelpers = Extension.create({
  name: "wolfLinkHelpers",
  addProseMirrorPlugins() {
    const editor = this.editor;
    return [
      new Plugin({
        key: new PluginKey("wolfLinkClick"),
        props: {
          handleKeyDown: (view, event) => {
            if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === "k") {
              // keep the app-wide Ctrl+K (quick switcher) from also firing
              event.preventDefault();
              event.stopPropagation();
              if (view.editable) void editLink(editor);
              return true;
            }
            return false;
          },
          handleDOMEvents: {
            click: (view, event) => {
              const a = (event.target as HTMLElement | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
              if (!a || a.hasAttribute("data-page-link") || a.closest(".page-link-wrap")) return false;
              if (!view.editable) return false; // read-only: native <a target=_blank>
              if (event.ctrlKey || event.metaKey) {
                event.preventDefault();
                window.open(a.href, "_blank", "noopener");
                return true;
              }
              return false;
            },
          },
        },
      }),
    ];
  },
});

/** Keeps an empty paragraph at the end of the doc so the caret can always get below a table/image/callout. */
const TrailingParagraph = Extension.create({
  name: "wolfTrailingParagraph",
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey("wolfTrailingParagraph"),
        appendTransaction: (_trs, _old, state) => {
          const last = state.doc.lastChild;
          if (!last || (last.isTextblock && last.type.name !== "codeBlock")) return null;
          const para = state.schema.nodes.paragraph;
          if (!para) return null;
          return state.tr.insert(state.doc.content.size, para.create()).setMeta("addToHistory", false);
        },
      }),
    ];
  },
});

/**
 * All TipTap extensions of the Wolf Notes editor. `bridge` connects the slash menu / page picker /
 * tag clicks to the React UI; pass null for a headless (e.g. schema-only) instance.
 */
export function editorExtensions(opts: { bridge: EditorBridge | null; placeholder?: string }): AnyExtension[] {
  const { bridge } = opts;
  return [
    StarterKit.configure({
      heading: { levels: [1, 2, 3] },
      dropcursor: { color: "var(--accent)", width: 2 },
    }),
    Underline,
    TextStyle,
    Color,
    Highlight.configure({ multicolor: true }),
    Subscript,
    Superscript,
    TextAlign.configure({ types: ["heading", "paragraph"] }),
    // not inclusive: typing right after a link must not extend it (TipTap makes it inclusive with autolink)
    Link.extend({ inclusive: () => false }).configure({
      openOnClick: false,
      autolink: true,
      linkOnPaste: true,
      defaultProtocol: "https",
      HTMLAttributes: { target: "_blank", rel: "noopener noreferrer nofollow" },
    }),
    TaskList,
    TaskItem.configure({ nested: true }),
    Table.configure({ resizable: true, renderWrapper: true, cellMinWidth: 60, lastColumnResizable: false }),
    TableRow,
    TableHeader,
    TableCell,
    Typography,
    Placeholder.configure({
      placeholder: ({ editor, node, pos }) => {
        if (node.type.name === "heading") return `${tr("Heading", "Nadpis")} ${node.attrs.level ?? ""}`.trim();
        if (node.type.name !== "paragraph") return "";
        // only top-level paragraphs get the hint (not table cells, list items, callouts)
        try {
          if (editor.state.doc.resolve(pos).depth > 0) return "";
        } catch {
          return "";
        }
        return opts.placeholder ?? placeholderText();
      },
    }),
    PageLink,
    DiceRoll,
    MusicChip,
    Callout,
    WolfImage,
    MapBlock,
    Clock,
    BattleMap,
    Tags.configure({ bridge }),
    SlashCommand.configure({ bridge }),
    PageSuggest.configure({ bridge }),
    LinkHelpers,
    TrailingParagraph,
  ];
}
