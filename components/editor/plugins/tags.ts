"use client";

import { Extension } from "@tiptap/core";
import type { Node as PMNode } from "@tiptap/pm/model";
import { Plugin, PluginKey, type EditorState } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { href } from "@/lib/nav";
import type { EditorBridge } from "../bridge";

/** Same pattern as lib/doc-utils TAG_RE. */
const TAG_SRC = String.raw`(?:^|[\s(])#([\p{L}\p{N}][\p{L}\p{N}_-]{0,40})`;
const LEAF = "￼";

export interface TagHit {
  tag: string;
  from: number;
  to: number;
}

/** Find all #tags inside a textblock starting at document position `start` (= pos of the block + 1). */
function tagsInBlock(block: PMNode, start: number): TagHit[] {
  const text = block.textBetween(0, block.content.size, undefined, (n) => (n.type.name === "hardBreak" ? "\n" : LEAF));
  const out: TagHit[] = [];
  const re = new RegExp(TAG_SRC, "gu");
  for (const m of text.matchAll(re)) {
    const hashAt = (m.index ?? 0) + m[0].length - m[1].length - 1;
    out.push({ tag: m[1].toLowerCase(), from: start + hashAt, to: start + hashAt + 1 + m[1].length });
  }
  return out;
}

function build(doc: PMNode): DecorationSet {
  const decos: Decoration[] = [];
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true;
    if (node.type.spec.code) return false;
    if (node.textContent.includes("#"))
      for (const t of tagsInBlock(node, pos + 1))
        decos.push(Decoration.inline(t.from, t.to, { class: "wolf-tag", "data-tag": t.tag }));
    return false;
  });
  return DecorationSet.create(doc, decos);
}

/** The #tag at the cursor (empty selection), if any. */
export function tagAtCursor(state: EditorState): TagHit | null {
  const { selection } = state;
  if (!selection.empty) return null;
  const $p = selection.$from;
  if (!$p.parent.isTextblock || $p.parent.type.spec.code) return null;
  const start = $p.start();
  return tagsInBlock($p.parent, start).find((t) => $p.pos >= t.from && $p.pos <= t.to) ?? null;
}

const key = new PluginKey<DecorationSet>("wolfTags");

/** Highlights #tags; clicking one navigates (read-only mode, or Ctrl/Cmd-click while editing). */
export const Tags = Extension.create<{ bridge: EditorBridge | null }>({
  name: "wolfTags",
  addOptions() {
    return { bridge: null };
  },
  addProseMirrorPlugins() {
    const bridge = this.options.bridge;
    return [
      new Plugin<DecorationSet>({
        key,
        state: {
          init: (_, state) => build(state.doc),
          apply: (tr, old) => (tr.docChanged ? build(tr.doc) : old),
        },
        props: {
          decorations: (state) => key.getState(state),
          handleDOMEvents: {
            click: (view, event) => {
              const el = (event.target as HTMLElement | null)?.closest?.(".wolf-tag") as HTMLElement | null;
              if (!el) return false;
              if (view.editable && !(event.ctrlKey || event.metaKey)) return false;
              const tag = el.getAttribute("data-tag");
              if (!tag) return false;
              event.preventDefault();
              const url = href.tag(tag);
              if (bridge) bridge.navigate(url);
              else window.location.href = url;
              return true;
            },
          },
        },
      }),
    ];
  },
});
