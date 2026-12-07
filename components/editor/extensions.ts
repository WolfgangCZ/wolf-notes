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
import type { EditorBridge } from "./bridge";
import { editLink } from "./commands";
import { Callout } from "./nodes/Callout";
import { DiceRoll } from "./nodes/DiceRoll";
import { WolfImage } from "./nodes/Image";
import { PageLink } from "./nodes/PageLink";
import { PageSuggest, SlashCommand } from "./plugins/suggestions";
import { Tags } from "./plugins/tags";

export const PLACEHOLDER = "Type / for commands, [[ to link a page…";

/** Ctrl/Cmd-click opens links while editing; Mod-K edits the link. */
const LinkHelpers = Extension.create({
  name: "wolfLinkHelpers",
  addKeyboardShortcuts() {
    return {
      "Mod-k": () => {
        void editLink(this.editor);
        return true;
      },
    };
  },
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey("wolfLinkClick"),
        props: {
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
    Link.configure({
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
        if (node.type.name === "heading") return `Heading ${node.attrs.level ?? ""}`.trim();
        if (node.type.name !== "paragraph") return "";
        // only top-level paragraphs get the hint (not table cells, list items, callouts)
        try {
          if (editor.state.doc.resolve(pos).depth > 0) return "";
        } catch {
          return "";
        }
        return opts.placeholder ?? PLACEHOLDER;
      },
    }),
    PageLink,
    DiceRoll,
    Callout,
    WolfImage,
    Tags.configure({ bridge }),
    SlashCommand.configure({ bridge }),
    PageSuggest.configure({ bridge }),
    LinkHelpers,
  ];
}
