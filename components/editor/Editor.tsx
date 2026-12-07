"use client";

import "./editor.css";

import { getSchema } from "@tiptap/core";
import { EditorContent, type Editor as TiptapEditor, useEditor } from "@tiptap/react";
import clsx from "clsx";
import { TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { EMPTY_DOC } from "@/lib/doc-utils";
import { tr } from "@/lib/i18n";
import type { JSONContent } from "@/lib/types";
import { BridgeContext, EditorBridge, type EditorUI, EditorUIContext, useStore } from "./bridge";
import { prepareContent, sanitizeForSave } from "./content";
import { editorExtensions } from "./extensions";
import { Lightbox } from "./Lightbox";
import { LinkBubble } from "./LinkBubble";
import { SuggestMenus } from "./SuggestMenus";
import { Toolbar } from "./Toolbar";
import { imageFiles, insertImageFiles } from "./uploads";

export { editorExtensions } from "./extensions";
export { sanitizeForSave } from "./content";

export interface EditorProps {
  pageId: string; // the parent keys <Editor key={pageId}>, so we init once
  content: JSONContent;
  onChange: (doc: JSONContent) => void; // called on every doc change; caller debounces & saves
  editable?: boolean; // default true
  onReady?: (editor: TiptapEditor) => void;
}

function useMedia(query: string): boolean {
  const subscribe = useCallback(
    (cb: () => void) => {
      const m = window.matchMedia(query);
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/** Height of the on-screen keyboard (distance from the layout viewport bottom to the visual viewport bottom). */
function useKeyboardInset(enabled: boolean): number {
  const [inset, setInset] = useState(0);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!enabled || !vv) return;
    let raf = 0;
    const update = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const v = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
        setInset(v < 2 ? 0 : v);
      });
    };
    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    window.addEventListener("resize", update);
    return () => {
      cancelAnimationFrame(raf);
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [enabled]);
  return enabled ? inset : 0;
}

export default function Editor({ pageId, content, onChange, editable = true, onReady }: EditorProps) {
  const router = useRouter();
  const [bridge] = useState(() => new EditorBridge(pageId));
  const onChangeRef = useRef(onChange);
  const onReadyRef = useRef(onReady);
  useLayoutEffect(() => {
    onChangeRef.current = onChange;
    onReadyRef.current = onReady;
    bridge.connect({ navigate: (url) => router.push(url) });
  });

  const [extensions] = useState(() => editorExtensions({ bridge }));
  const [init] = useState<{ content: JSONContent; error: string | null }>(() => {
    try {
      const schema = getSchema(extensions);
      const prepared = prepareContent(content, schema);
      schema.nodeFromJSON(prepared); // throws if still not loadable
      return { content: prepared, error: null };
    } catch (e) {
      return { content: EMPTY_DOC, error: (e as Error)?.message ?? String(e) };
    }
  });
  const canEdit = editable && !init.error;

  const editor = useEditor({
    extensions,
    content: init.content,
    editable: canEdit,
    immediatelyRender: false,
    shouldRerenderOnTransaction: false,
    editorProps: {
      attributes: { class: "wolf-prose", spellcheck: "true", "aria-label": tr("Page content", "Obsah stránky") },
      scrollThreshold: { top: 90, bottom: 24, left: 0, right: 0 },
      scrollMargin: { top: 90, bottom: 24, left: 0, right: 0 },
    },
    onUpdate: ({ editor: ed }) => {
      if (init.error) return; // never overwrite a document we could not load
      onChangeRef.current(sanitizeForSave(ed.getJSON() as JSONContent));
    },
  });

  useEffect(() => {
    if (editor) onReadyRef.current?.(editor);
  }, [editor]);

  useEffect(() => {
    if (editor && !editor.isDestroyed && editor.isEditable !== canEdit) editor.setEditable(canEdit, false);
  }, [editor, canEdit]);

  // ---------------------------------------------------------------- focus / layout state
  const [focused, setFocused] = useState(false);
  const [popupOpen, setPopupOpen] = useState(false);
  useEffect(() => {
    if (!editor) return;
    let t: ReturnType<typeof setTimeout> | undefined;
    const onFocus = () => {
      clearTimeout(t);
      setFocused(true);
    };
    const onBlur = () => {
      clearTimeout(t);
      t = setTimeout(() => setFocused(false), 150);
    };
    editor.on("focus", onFocus);
    editor.on("blur", onBlur);
    return () => {
      clearTimeout(t);
      editor.off("focus", onFocus);
      editor.off("blur", onBlur);
    };
  }, [editor]);

  const isPhone = useMedia("(max-width: 767px)");
  const coarse = useMedia("(pointer: coarse)");
  const mobileBar = !!editor && canEdit && isPhone && (focused || popupOpen);
  const inset = useKeyboardInset(isPhone && canEdit);
  const [barH, setBarH] = useState(52);
  const barObserver = useRef<ResizeObserver | null>(null);
  const barRef = useCallback((el: HTMLDivElement | null) => {
    barObserver.current?.disconnect();
    barObserver.current = null;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => setBarH(el.offsetHeight || 52));
    ro.observe(el);
    barObserver.current = ro;
  }, []);

  useEffect(() => {
    if (!mobileBar) return;
    const root = document.documentElement;
    root.style.setProperty("--dice-offset", `${barH + inset}px`);
    return () => {
      root.style.setProperty("--dice-offset", "0px");
    };
  }, [mobileBar, barH, inset]);

  // keep the caret clear of the sticky toolbar (desktop) / docked toolbar + keyboard (phone)
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    const bottom = isPhone ? 110 : 24;
    const m = { top: isPhone ? 24 : 90, bottom, left: 0, right: 0 };
    editor.setOptions({ editorProps: { ...editor.options.editorProps, scrollMargin: m, scrollThreshold: m } });
  }, [editor, isPhone]);

  const ui: EditorUI = useMemo(
    () => ({ isPhone, dockBottom: inset + (mobileBar ? barH : 0), editable: canEdit }),
    [isPhone, inset, mobileBar, barH, canEdit],
  );

  // ---------------------------------------------------------------- image pickers
  const fileRef = useRef<HTMLInputElement>(null);
  const camRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    bridge.connect({ pickImage: (camera) => (camera ? camRef.current : fileRef.current)?.click() });
  }, [bridge]);
  const onFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = imageFiles(e.target.files);
    e.target.value = "";
    if (editor && files.length) insertImageFiles(editor, files);
  };

  const lightbox = useStore(bridge.lightbox);
  const closeLightbox = useCallback(() => bridge.lightbox.set(null), [bridge]);

  return (
    <EditorUIContext.Provider value={ui}>
      <BridgeContext.Provider value={bridge}>
        <div className={clsx("wolf-editor", !canEdit && "is-readonly", isPhone && "is-phone")}>
          {init.error && (
            <div className="wolf-editor-error" role="alert">
              <TriangleAlert size={16} />
              <span>
                {tr(
                  "This page contains content the editor can't read, so editing is disabled to protect it.",
                  "Tato stránka obsahuje data, která editor neumí přečíst, proto je její úprava kvůli ochraně vypnutá.",
                )}
              </span>
            </div>
          )}
          {editor && canEdit && !isPhone && (
            <Toolbar editor={editor} bridge={bridge} isPhone={false} coarse={coarse} onPopupChange={setPopupOpen} />
          )}
          {!editor && <div className="wolf-editor-loading" aria-hidden />}
          <EditorContent editor={editor} className="wolf-content" />
          {editor &&
            mobileBar &&
            createPortal(
              <div ref={barRef} className="wolf-mobile-bar" style={{ bottom: inset }}>
                <Toolbar editor={editor} bridge={bridge} isPhone coarse={coarse} onPopupChange={setPopupOpen} />
              </div>,
              document.body,
            )}
          {editor && canEdit && focused && <SuggestMenus bridge={bridge} />}
          {editor && canEdit && <LinkBubble editor={editor} bridge={bridge} focused={focused} />}
          <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={onFiles} />
          <input ref={camRef} type="file" accept="image/*" capture="environment" hidden onChange={onFiles} />
          {lightbox && <Lightbox url={lightbox} onClose={closeLightbox} />}
        </div>
      </BridgeContext.Provider>
    </EditorUIContext.Provider>
  );
}
