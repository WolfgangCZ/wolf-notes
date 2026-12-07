"use client";

import { Extension } from "@tiptap/core";
import { PluginKey } from "@tiptap/pm/state";
import Suggestion, { findSuggestionMatch, type SuggestionOptions, type SuggestionProps } from "@tiptap/suggestion";
import type { EditorBridge, SuggestKind } from "../bridge";
import { choosePageItem, filterSlash, pageItems, type PagePickItem, type SlashItem } from "../commands";

/** Bridges suggestion lifecycle into the bridge store rendered by React (SuggestMenu). */
function makeRender<I>(bridge: EditorBridge, kind: SuggestKind): SuggestionOptions<I, I>["render"] {
  return () => {
    const store = bridge.store(kind);
    const push = (p: SuggestionProps<I, I>) =>
      store.set({
        items: p.items as unknown[],
        query: p.query,
        range: p.range,
        rect: p.clientRect ?? null,
        command: p.command as (item: unknown) => void,
      });
    return {
      onStart: (p) => {
        delete bridge.dismissed[kind];
        push(p);
      },
      onUpdate: (p) => {
        if (bridge.dismissed[kind] === p.range.from) return;
        push(p);
      },
      onExit: () => {
        store.set(null);
        delete bridge.dismissed[kind];
      },
      onKeyDown: ({ event, range }) => {
        if (!store.get()) return false;
        if (event.key === "Escape") {
          bridge.dismissed[kind] = range.from;
          store.set(null);
          return true;
        }
        return bridge.keyHandlers[kind]?.(event) ?? false;
      },
    };
  };
}

const notInCode: SuggestionOptions["allow"] = ({ state, range }) => {
  const $from = state.doc.resolve(range.from);
  if ($from.parent.type.spec.code) return false;
  return !$from.marks().some((m) => m.type.spec.code);
};

export const SlashCommand = Extension.create<{ bridge: EditorBridge | null }>({
  name: "wolfSlash",
  addOptions() {
    return { bridge: null };
  },
  addProseMirrorPlugins() {
    const bridge = this.options.bridge;
    if (!bridge) return [];
    return [
      Suggestion<SlashItem, SlashItem>({
        editor: this.editor,
        pluginKey: new PluginKey("wolfSlash"),
        char: "/",
        allowedPrefixes: [" ", "("],
        allow: notInCode,
        items: ({ query }) => filterSlash(query),
        command: ({ editor, range, props }) => props.run({ editor, range, bridge }),
        render: makeRender<SlashItem>(bridge, "slash"),
      }),
    ];
  },
});

/** `[[` opens the page picker (multi-char trigger works with @tiptap/suggestion 2.27). */
export const PageSuggest = Extension.create<{ bridge: EditorBridge | null }>({
  name: "wolfPageSuggest",
  addOptions() {
    return { bridge: null };
  },
  addProseMirrorPlugins() {
    const bridge = this.options.bridge;
    if (!bridge) return [];
    return [
      Suggestion<PagePickItem, PagePickItem>({
        editor: this.editor,
        pluginKey: new PluginKey("wolfPages"),
        char: "[[",
        allowSpaces: true,
        allowedPrefixes: null,
        allow: notInCode,
        findSuggestionMatch: (cfg) => {
          const m = findSuggestionMatch(cfg);
          if (!m) return null;
          if (m.query.includes("]") || m.query.includes("[") || m.query.length > 80 || /^\s/.test(m.query)) return null;
          return m;
        },
        items: ({ query }) => pageItems(query, bridge.pageId),
        command: ({ editor, range, props }) => choosePageItem(editor, range, props, bridge),
        render: makeRender<PagePickItem>(bridge, "pages"),
      }),
    ];
  },
});
