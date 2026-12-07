"use client";

import { type Editor, useEditorState } from "@tiptap/react";
import { ExternalLink, Hash, Pencil, Unlink } from "lucide-react";
import { href } from "@/lib/nav";
import { tr } from "@/lib/i18n";
import type { EditorBridge } from "./bridge";
import { editLink } from "./commands";
import { Floating } from "./Floating";
import { tagAtCursor } from "./plugins/tags";

/** Small bubble under the caret when it sits in a link (Open / Edit / Remove) or a #tag (Open). */
export function LinkBubble({ editor, bridge, focused }: { editor: Editor; bridge: EditorBridge; focused: boolean }) {
  const info = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      if (!e.isEditable || !e.state.selection.empty) return null;
      const pos = e.state.selection.from;
      if (e.isActive("link")) {
        const h = e.getAttributes("link").href as string | undefined;
        return h ? { kind: "link" as const, value: h, pos } : null;
      }
      const t = tagAtCursor(e.state);
      return t ? { kind: "tag" as const, value: t.tag, pos: t.from } : null;
    },
    equalityFn: (a, b) => a?.kind === b?.kind && a?.value === b?.value && a?.pos === b?.pos,
  });

  if (!info || !focused) return null;
  const anchor = () => {
    try {
      const c = editor.view.coordsAtPos(Math.min(info.pos, editor.state.doc.content.size));
      return new DOMRect(c.left, c.top, 0, c.bottom - c.top);
    } catch {
      return null;
    }
  };

  return (
    <Floating anchor={anchor} dock={false} className="wolf-bubble" label={info.kind === "link" ? tr("Link", "Odkaz") : tr("Tag", "Štítek")}>
      {info.kind === "link" ? (
        <>
          <a
            className="wolf-bubble-btn wolf-bubble-url"
            href={info.value}
            target="_blank"
            rel="noopener noreferrer"
            title={info.value}
          >
            <ExternalLink size={15} />
            <span>{info.value.replace(/^https?:\/\/(www\.)?/, "")}</span>
          </a>
          <button type="button" className="wolf-bubble-btn" title={tr("Edit link", "Upravit odkaz")} aria-label={tr("Edit link", "Upravit odkaz")} onClick={() => void editLink(editor)}>
            <Pencil size={15} />
          </button>
          <button
            type="button"
            className="wolf-bubble-btn"
            title={tr("Remove link", "Odebrat odkaz")}
            aria-label={tr("Remove link", "Odebrat odkaz")}
            onClick={() => editor.chain().focus().extendMarkRange("link").unsetLink().run()}
          >
            <Unlink size={15} />
          </button>
        </>
      ) : (
        <button type="button" className="wolf-bubble-btn" onClick={() => bridge.navigate(href.tag(info.value))}>
          <Hash size={15} />
          <span>{tr("Open", "Otevřít")} #{info.value}</span>
        </button>
      )}
    </Floating>
  );
}
