"use client";

import type { Range } from "@tiptap/core";
import { createContext, useContext, useSyncExternalStore } from "react";

/* Small per-editor UI controller shared by the (non-React) TipTap extensions and the React UI. */

export interface Store<T> {
  get: () => T;
  set: (v: T) => void;
  subscribe: (fn: () => void) => () => void;
}

export function createStore<T>(initial: T): Store<T> {
  let value = initial;
  const subs = new Set<() => void>();
  return {
    get: () => value,
    set: (v) => {
      if (Object.is(v, value)) return;
      value = v;
      subs.forEach((f) => f());
    },
    subscribe: (fn) => {
      subs.add(fn);
      return () => subs.delete(fn);
    },
  };
}

export function useStore<T>(s: Store<T>): T {
  return useSyncExternalStore(s.subscribe, s.get, s.get);
}

export interface SuggestState<I> {
  items: I[];
  query: string;
  range: Range;
  rect: (() => DOMRect | null) | null;
  command: (item: I) => void;
}

export type SuggestKind = "slash" | "pages";

export class EditorBridge {
  pageId: string;
  slash = createStore<SuggestState<unknown> | null>(null);
  pages = createStore<SuggestState<unknown> | null>(null);
  /** Keyboard handlers registered by the mounted suggestion menus. */
  keyHandlers: Partial<Record<SuggestKind, (e: KeyboardEvent) => boolean>> = {};
  /** range.from of a suggestion the user dismissed with Escape (stays hidden until it ends). */
  dismissed: Partial<Record<SuggestKind, number>> = {};
  /** URL shown in the full-screen image viewer. */
  lightbox = createStore<string | null>(null);
  /** Navigate inside the app (set by the React component to router.push). */
  navigate: (url: string) => void = (url) => {
    window.location.href = url;
  };
  /** Open the image file picker (camera = `capture="environment"`). Set by the React component. */
  pickImage: (camera: boolean) => void = () => {};

  constructor(pageId: string) {
    this.pageId = pageId;
  }

  setKeyHandler(kind: SuggestKind, fn: ((e: KeyboardEvent) => boolean) | null) {
    if (fn) this.keyHandlers[kind] = fn;
    else delete this.keyHandlers[kind];
  }

  /** Wire app-level callbacks (router navigation, file pickers). */
  connect(handlers: { navigate?: (url: string) => void; pickImage?: (camera: boolean) => void }) {
    if (handlers.navigate) this.navigate = handlers.navigate;
    if (handlers.pickImage) this.pickImage = handlers.pickImage;
  }

  store(kind: SuggestKind) {
    return kind === "slash" ? this.slash : this.pages;
  }
}

export const BridgeContext = createContext<EditorBridge | null>(null);

export function useBridge(): EditorBridge | null {
  return useContext(BridgeContext);
}

/** Phone layout (< 768px) and dock offset for popups, provided by the Editor component. */
export interface EditorUI {
  isPhone: boolean;
  /** px from the bottom of the layout viewport where docked sheets should sit (keyboard + toolbar). */
  dockBottom: number;
  /** Editable state (NodeViews don't re-render on setEditable, so they read it from here). */
  editable: boolean;
}

export const EditorUIContext = createContext<EditorUI>({ isPhone: false, dockBottom: 0, editable: true });

export const useEditorUI = () => useContext(EditorUIContext);
