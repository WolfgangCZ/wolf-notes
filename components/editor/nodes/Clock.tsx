"use client";

import { Node } from "@tiptap/core";
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from "@tiptap/react";
import clsx from "clsx";
import { Hourglass, Minus, Pencil, Plus } from "lucide-react";
import { promptText } from "@/components/ui/Dialog";
import { tr } from "@/lib/i18n";
import { useEditorUI } from "../bridge";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    clock: {
      insertClock: (attrs?: { title?: string; size?: number; filled?: number }) => ReturnType;
    };
  }
}

const clampSize = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.max(2, Math.min(12, Math.round(v))) : 6);
const num = (el: HTMLElement, name: string) => Number(el.getAttribute(name));

/**
 * Countdown / progress clock for the game master:
 * `{ type: "clock", attrs: { title, size (2–12 segments), filled } }` (block atom).
 * "Until vespers", "The reeve is on your trail" – tap a segment to fill up to it.
 */
export const Clock = Node.create({
  name: "clock",
  group: "block",
  atom: true,
  selectable: true,

  addAttributes() {
    return {
      title: { default: "", parseHTML: (el) => el.getAttribute("data-title") ?? "", renderHTML: (a) => ({ "data-title": a.title }) },
      size: { default: 6, parseHTML: (el) => clampSize(num(el, "data-size")), renderHTML: (a) => ({ "data-size": a.size }) },
      filled: { default: 0, parseHTML: (el) => Math.max(0, num(el, "data-filled") || 0), renderHTML: (a) => ({ "data-filled": a.filled }) },
    };
  },

  parseHTML() {
    return [{ tag: "div[data-wolf-clock]" }];
  },

  renderHTML({ node, HTMLAttributes }) {
    return ["div", { "data-wolf-clock": "", ...HTMLAttributes }, `⏳ ${node.attrs.title} ${node.attrs.filled}/${node.attrs.size}`];
  },

  renderText({ node }) {
    return `⏳ ${node.attrs.title} ${node.attrs.filled}/${node.attrs.size}`;
  },

  addCommands() {
    return {
      insertClock:
        (attrs = {}) =>
        ({ commands }) =>
          commands.insertContent({ type: this.name, attrs: { title: attrs.title ?? "", size: clampSize(attrs.size), filled: attrs.filled ?? 0 } }),
    };
  },

  addNodeView() {
    return ReactNodeViewRenderer(ClockView);
  },
});

/** Ask for the name and insert a 6-segment clock. */
export async function insertClock(editor: import("@tiptap/core").Editor) {
  const title = await promptText(tr("What does the clock count?", "Co hodiny počítají?"), "", {
    placeholder: tr("e.g. Until vespers, The reeve is on your trail", "např. Do nešpor, Rychtář je vám na stopě"),
    okLabel: tr("Insert", "Vložit"),
  });
  if (title === null) return;
  editor.chain().focus().insertClock({ title: title.trim() }).run();
}

function ClockView({ node, selected, updateAttributes }: NodeViewProps) {
  const { editable } = useEditorUI();
  const size = clampSize(node.attrs.size);
  const filled = Math.max(0, Math.min(size, Number(node.attrs.filled) || 0));
  const title = String(node.attrs.title ?? "");
  const full = filled >= size;
  const stop = (e: React.MouseEvent) => e.preventDefault();

  const rename = async () => {
    const t = await promptText(tr("Clock name", "Název hodin"), title, { okLabel: tr("Save", "Uložit") });
    if (t !== null) updateAttributes({ title: t.trim() });
  };

  return (
    <NodeViewWrapper className={clsx("wolf-clock", selected && editable && "is-selected", full && "is-full")} contentEditable={false}>
      <div className="wolf-clock-head">
        <Hourglass size={16} className="wolf-clock-icon" />
        <span className="wolf-clock-title">{title || tr("Clock", "Hodiny")}</span>
        <span className="wolf-clock-count">
          {filled}/{size}
        </span>
        {editable && (
          <button type="button" className="icon-btn" onMouseDown={stop} onClick={() => void rename()} aria-label={tr("Rename the clock", "Přejmenovat hodiny")}>
            <Pencil size={15} />
          </button>
        )}
      </div>
      <div className="wolf-clock-row">
        <div className="wolf-clock-segments" role="group" aria-label={`${title}: ${filled}/${size}`}>
          {Array.from({ length: size }, (_, i) => (
            <button
              key={i}
              type="button"
              className={clsx("wolf-clock-seg", i < filled && "is-on")}
              disabled={!editable}
              aria-pressed={i < filled}
              aria-label={tr(`Segment ${i + 1} of ${size}`, `Dílek ${i + 1} z ${size}`)}
              onMouseDown={stop}
              onClick={() => updateAttributes({ filled: i < filled ? i : i + 1 })}
            />
          ))}
        </div>
        {editable && (
          <div className="wolf-clock-size">
            <button type="button" className="icon-btn" disabled={size <= 2} onMouseDown={stop} onClick={() => updateAttributes({ size: size - 1, filled: Math.min(filled, size - 1) })} aria-label={tr("Fewer segments", "Méně dílků")}>
              <Minus size={15} />
            </button>
            <button type="button" className="icon-btn" disabled={size >= 12} onMouseDown={stop} onClick={() => updateAttributes({ size: size + 1 })} aria-label={tr("More segments", "Více dílků")}>
              <Plus size={15} />
            </button>
          </div>
        )}
      </div>
    </NodeViewWrapper>
  );
}
