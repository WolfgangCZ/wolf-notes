"use client";

import { mergeAttributes, Node } from "@tiptap/core";
import { NodeViewContent, NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from "@tiptap/react";
import { CircleCheck, Info, OctagonAlert, StickyNote, TriangleAlert, X } from "lucide-react";
import { useState } from "react";
import { MenuPopover } from "@/components/ui/Menu";
import { tr } from "@/lib/i18n";
import { useEditorUI } from "../bridge";

export type CalloutVariant = "info" | "warning" | "danger" | "success" | "note";

/** Built at call time so labels follow the current UI language. */
export const calloutVariants = (): { value: CalloutVariant; label: string; Icon: typeof Info }[] => [
  { value: "info", label: tr("Info", "Info"), Icon: Info },
  { value: "warning", label: tr("Warning", "Varování"), Icon: TriangleAlert },
  { value: "danger", label: tr("Danger", "Nebezpečí"), Icon: OctagonAlert },
  { value: "success", label: tr("Success", "Úspěch"), Icon: CircleCheck },
  { value: "note", label: tr("Note", "Poznámka"), Icon: StickyNote },
];

const VARIANT_IDS: readonly string[] = ["info", "warning", "danger", "success", "note"];
const isVariant = (v: unknown): v is CalloutVariant => typeof v === "string" && VARIANT_IDS.includes(v);

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    callout: {
      /** Wrap the current block(s) in a callout. */
      setCallout: (variant?: CalloutVariant) => ReturnType;
      /** Remove the callout around the selection (keeps its content). */
      unsetCallout: () => ReturnType;
    };
  }
}

/** Callout block `{ type: "callout", attrs: { variant }, content: block+ }`. */
export const Callout = Node.create({
  name: "callout",
  group: "block",
  content: "block+",
  defining: true,

  addAttributes() {
    return {
      variant: {
        default: "info",
        parseHTML: (el) => {
          const v = el.getAttribute("data-variant");
          return isVariant(v) ? v : "info";
        },
        renderHTML: (a) => ({ "data-variant": a.variant }),
      },
    };
  },

  parseHTML() {
    return [{ tag: "div[data-callout]" }, { tag: "aside[data-callout]" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes({ "data-callout": "", class: "callout" }, HTMLAttributes), 0];
  },

  addCommands() {
    return {
      setCallout:
        (variant = "info") =>
        ({ commands }) =>
          commands.wrapIn(this.name, { variant }),
      unsetCallout:
        () =>
        ({ commands }) =>
          commands.lift(this.name),
    };
  },

  addKeyboardShortcuts() {
    return {
      // Backspace at the very start of a callout unwraps it.
      Backspace: ({ editor }) => {
        const { selection } = editor.state;
        if (!selection.empty) return false;
        const { $from } = selection;
        if ($from.parentOffset !== 0 || $from.depth < 2) return false;
        // cursor at the start of the first textblock directly inside a callout
        if ($from.node($from.depth - 1).type.name !== this.name || $from.index($from.depth - 1) !== 0) return false;
        return editor.commands.lift(this.name);
      },
    };
  },

  addNodeView() {
    return ReactNodeViewRenderer(CalloutView);
  },
});

function CalloutView({ node, editor, updateAttributes, getPos }: NodeViewProps) {
  const variant: CalloutVariant = isVariant(node.attrs.variant) ? node.attrs.variant : "info";
  const variants = calloutVariants();
  const v = variants.find((x) => x.value === variant)!;
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const { editable } = useEditorUI();

  const unwrap = () => {
    const pos = getPos();
    if (typeof pos !== "number") return;
    const { state, view } = editor;
    const n = state.doc.nodeAt(pos);
    if (!n) return;
    view.dispatch(state.tr.replaceWith(pos, pos + n.nodeSize, n.content));
    editor.commands.focus();
  };

  return (
    <NodeViewWrapper className="callout" data-variant={variant}>
      <button
        type="button"
        contentEditable={false}
        className="callout-icon"
        title={editable ? tr("Change callout style", "Změnit styl poznámkového boxu") : v.label}
        aria-label={editable ? tr("Change callout style", "Změnit styl poznámkového boxu") : v.label}
        disabled={!editable}
        onMouseDown={(e) => e.preventDefault()}
        onClick={(e) => {
          if (!editable) return;
          if (window.innerWidth < 640) editor.commands.blur();
          setAnchor(e.currentTarget);
        }}
      >
        <v.Icon size={18} />
      </button>
      <NodeViewContent className="callout-content" />
      {anchor && (
        <MenuPopover
          anchor={anchor}
          align="start"
          onClose={() => setAnchor(null)}
          items={[
            ...variants.map((x) => ({
              label: x.label + (x.value === variant ? "  ✓" : ""),
              icon: <x.Icon />,
              onSelect: () => {
                updateAttributes({ variant: x.value });
                editor.commands.focus();
              },
            })),
            "separator" as const,
            { label: tr("Remove callout", "Zrušit poznámkový box"), icon: <X />, danger: true, onSelect: unwrap },
          ]}
        />
      )}
    </NodeViewWrapper>
  );
}
