"use client";

import { mergeAttributes, Node } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import type { Fragment, Slice } from "@tiptap/pm/model";
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from "@tiptap/react";
import clsx from "clsx";
import { AlignCenter, AlignLeft, AlignRight, ImageOff, LoaderCircle, Maximize2, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { imageUrl } from "@/lib/images";
import { tr } from "@/lib/i18n";
import { useBridge, useEditorUI } from "../bridge";
import { imageFiles, insertImageFiles, uploadDataUrlImages } from "../uploads";

export type ImageAlign = "left" | "center" | "right";

/**
 * Block image `{ type: "image", attrs: { path, src, alt, width, align } }`.
 *  - `path`: storage path in bucket "images" (preferred, resolved via imageUrl()).
 *  - `src`: remote URL (pasted HTML), data: URL, or a temporary blob: URL while uploading (`path` null).
 *  - `width`: percentage of the content width (10–100), null = natural size (capped at 100%).
 *  - `align`: "left" | "center" | "right" (default center).
 */
export const WolfImage = Node.create({
  name: "image",
  group: "block",
  atom: true,
  draggable: true,
  selectable: true,

  addAttributes() {
    return {
      path: {
        default: null,
        parseHTML: (el) => el.getAttribute("data-path") || null,
        renderHTML: (a) => (a.path ? { "data-path": a.path } : {}),
      },
      src: {
        default: null,
        parseHTML: (el) => {
          if (el.getAttribute("data-path")) return null;
          const s = el.getAttribute("src");
          return s && /^(https?:|data:image\/)/i.test(s) ? s : null;
        },
        renderHTML: (a) => (a.src ? { src: a.src } : {}),
      },
      alt: {
        default: "",
        parseHTML: (el) => el.getAttribute("alt") ?? "",
        renderHTML: (a) => (a.alt ? { alt: a.alt } : {}),
      },
      width: {
        default: null,
        parseHTML: (el) => {
          const raw = el.getAttribute("data-width") ?? (/(\d+(?:\.\d+)?)%/.exec(el.style?.width ?? "")?.[1] || null);
          const n = raw == null ? NaN : parseFloat(raw);
          return Number.isFinite(n) ? Math.min(100, Math.max(10, Math.round(n))) : null;
        },
        renderHTML: (a) => (a.width ? { "data-width": a.width, style: `width:${a.width}%` } : {}),
      },
      align: {
        default: "center",
        parseHTML: (el) => {
          const v = el.getAttribute("data-align");
          return v === "left" || v === "right" ? v : "center";
        },
        renderHTML: (a) => ({ "data-align": a.align }),
      },
    };
  },

  parseHTML() {
    return [
      {
        tag: "img",
        getAttrs: (el) => {
          const e = el as HTMLElement;
          const s = e.getAttribute("src");
          return e.getAttribute("data-path") || (s && /^(https?:|data:image\/)/i.test(s)) ? null : false;
        },
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    return ["img", mergeAttributes({ class: "wolf-image" }, HTMLAttributes)];
  },

  addNodeView() {
    return ReactNodeViewRenderer(ImageView);
  },

  addProseMirrorPlugins() {
    const editor = this.editor;
    return [
      new Plugin({
        key: new PluginKey("wolfImageInput"),
        props: {
          handlePaste: (_view, event) => {
            if (!editor.isEditable) return false;
            const files = imageFiles(event.clipboardData?.files);
            if (!files.length) return false;
            const html = event.clipboardData?.getData("text/html") ?? "";
            const text = html
              .replace(/<img[^>]*>/gi, "")
              .replace(/<[^>]+>/g, "")
              .replace(/&nbsp;|\s/g, "");
            // Rich HTML with text (e.g. part of a web page) -> normal paste keeps remote <img src>
            if (text) return false;
            event.preventDefault();
            insertImageFiles(editor, files);
            return true;
          },
          handleDrop: (view, event, _slice, moved) => {
            if (moved || !editor.isEditable) return false;
            const files = imageFiles(event.dataTransfer?.files);
            if (!files.length) return false;
            event.preventDefault();
            const pos = view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos ?? view.state.selection.from;
            insertImageFiles(editor, files, pos);
            return true;
          },
          transformPasted: (slice: Slice) => {
            const dataUrls: string[] = [];
            const walk = (f: Fragment) =>
              f.forEach((n) => {
                if (n.type.name === "image" && !n.attrs.path && typeof n.attrs.src === "string" && n.attrs.src.startsWith("data:"))
                  dataUrls.push(n.attrs.src);
                walk(n.content);
              });
            walk(slice.content);
            if (dataUrls.length) setTimeout(() => uploadDataUrlImages(editor, dataUrls), 0);
            return slice;
          },
        },
      }),
    ];
  },
});

const SIZES = [25, 50, 75, 100];

function ImageView({ node, selected, updateAttributes, deleteNode }: NodeViewProps) {
  const path = (node.attrs.path as string | null) || null;
  const src = (node.attrs.src as string | null) || null;
  const alt = String(node.attrs.alt ?? "");
  const width = typeof node.attrs.width === "number" ? (node.attrs.width as number) : null;
  const align: ImageAlign = node.attrs.align === "left" || node.attrs.align === "right" ? node.attrs.align : "center";
  const bridge = useBridge();
  const { editable } = useEditorUI();

  const [resolved, setResolved] = useState<{ path: string; url: string } | null>(null);
  const [resolveErr, setResolveErr] = useState<string | null>(null);
  const [loadedUrl, setLoadedUrl] = useState<string | null>(null);
  const [errUrl, setErrUrl] = useState<string | null>(null);
  const [dragW, setDragW] = useState<number | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!path) return;
    let alive = true;
    imageUrl(path)
      .then((url) => alive && setResolved({ path, url }))
      .catch(() => alive && setResolveErr(path));
    return () => {
      alive = false;
    };
  }, [path]);

  const target = path ? (resolved?.path === path ? resolved.url : null) : src;
  const ready = !!target && loadedUrl === target;
  const fallback = !ready && loadedUrl ? loadedUrl : null; // keep showing the previous image while swapping
  const failed = (path && resolveErr === path) || (!!target && errUrl === target) || (!path && !src);
  const uploading = !path && !!src && (src.startsWith("blob:") || src.startsWith("data:"));
  const shownUrl = ready ? target : fallback;
  const w = dragW ?? width;

  const openViewer = () => {
    if (shownUrl) bridge?.lightbox.set(shownUrl);
  };

  const onResizeDown = (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const box = boxRef.current;
    const wrap = wrapRef.current;
    if (!box || !wrap) return;
    const startX = e.clientX;
    const startW = box.getBoundingClientRect().width;
    const cw = wrap.getBoundingClientRect().width || 1;
    const factor = align === "center" ? 2 : align === "right" ? -1 : 1;
    let latest = width ?? Math.round((startW / cw) * 100);
    const move = (ev: PointerEvent) => {
      latest = Math.round(Math.min(100, Math.max(10, ((startW + (ev.clientX - startX) * factor) / cw) * 100)));
      setDragW(latest);
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      setDragW(null);
      updateAttributes({ width: latest });
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };

  return (
    <NodeViewWrapper className={clsx("wolf-image-node", `align-${align}`, selected && editable && "is-selected")}>
      <div ref={wrapRef} className="wolf-image-row" contentEditable={false}>
        <div
          ref={boxRef}
          className={clsx("wolf-image-box", w && "has-width")}
          style={w ? { width: `${w}%` } : undefined}
          data-drag-handle={editable ? "" : undefined}
          draggable={editable}
          onClick={() => {
            if (!editable) openViewer();
          }}
          onDoubleClick={openViewer}
        >
          {failed && !shownUrl ? (
            <div className="wolf-image-error">
              <ImageOff size={22} />
              <span>{tr("Image unavailable", "Obrázek není k dispozici")}</span>
            </div>
          ) : (
            <>
              {shownUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={shownUrl} alt={alt} className="wolf-image-img" draggable={false} />
              )}
              {target && !ready && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={target}
                  alt=""
                  aria-hidden
                  className="wolf-image-preload"
                  draggable={false}
                  onLoad={() => setLoadedUrl(target)}
                  onError={() => setErrUrl(target)}
                />
              )}
              {!shownUrl && <div className="wolf-image-skeleton" />}
            </>
          )}
          {uploading && (
            <div className="wolf-image-uploading">
              <LoaderCircle size={16} className="animate-spin" />
              <span>{tr("Uploading…", "Nahrávám…")}</span>
            </div>
          )}
          {selected && editable && (
            <span className="wolf-image-handle" onPointerDown={onResizeDown} title={tr("Drag to resize", "Tažením změníte velikost")} aria-hidden />
          )}
          {dragW != null && <span className="wolf-image-size">{dragW}%</span>}
        </div>
      </div>
      {selected && editable && (
        <div className="wolf-image-tools" contentEditable={false} onMouseDown={(e) => e.preventDefault()}>
          {SIZES.map((s) => (
            <button
              key={s}
              type="button"
              className={clsx("wolf-chip-btn", width === s && "is-active")}
              onClick={() => updateAttributes({ width: s })}
            >
              {s}%
            </button>
          ))}
          <span className="wolf-sep" />
          {(
            [
              ["left", AlignLeft, tr("Align left", "Zarovnat doleva")],
              ["center", AlignCenter, tr("Align center", "Zarovnat na střed")],
              ["right", AlignRight, tr("Align right", "Zarovnat doprava")],
            ] as const
          ).map(([a, Icon, label]) => (
            <button
              key={a}
              type="button"
              className={clsx("wolf-chip-btn", align === a && "is-active")}
              title={label}
              aria-label={label}
              onClick={() => updateAttributes({ align: a })}
            >
              <Icon size={16} />
            </button>
          ))}
          <span className="wolf-sep" />
          <button type="button" className="wolf-chip-btn" title={tr("View full size", "Zobrazit v plné velikosti")} aria-label={tr("View full size", "Zobrazit v plné velikosti")} onClick={openViewer}>
            <Maximize2 size={16} />
          </button>
          <button
            type="button"
            className="wolf-chip-btn is-danger"
            title={tr("Delete image", "Smazat obrázek")}
            aria-label={tr("Delete image", "Smazat obrázek")}
            onClick={() => deleteNode()}
          >
            <Trash2 size={16} />
          </button>
        </div>
      )}
    </NodeViewWrapper>
  );
}
