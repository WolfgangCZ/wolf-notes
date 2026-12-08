"use client";

import { Node } from "@tiptap/core";
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from "@tiptap/react";
import clsx from "clsx";
import { Map as MapIcon, Maximize2, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { MapCanvas } from "@/components/maps/MapCanvas";
import { MapEditor } from "@/components/maps/MapEditor";
import { toast } from "@/components/ui/toast";
import { plural, tr } from "@/lib/i18n";
import { imageUrl, uploadImage } from "@/lib/images";
import { cleanPins, cleanView, defaultGeoMap, geoLayer, newId, type MapAttrs } from "@/lib/maps";
import { useBridge, useEditorUI } from "../bridge";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    map: {
      insertMap: (attrs: Partial<MapAttrs>) => ReturnType;
    };
  }
}

/** Map ids inserted in this tab: their node view opens the full-screen editor right away. */
const openOnMount = new Set<string>();

const readBlob = (el: HTMLElement): Record<string, unknown> => {
  try {
    return JSON.parse(el.getAttribute("data-map") || "{}") as Record<string, unknown>;
  } catch {
    return {};
  }
};

/**
 * Map with pins: `{ type: "map", attrs: { id, kind: "image"|"geo", title, path, aspect, layer, opacity, pins, view } }`
 * (see lib/maps.ts). Shown as a static preview in the page; tapping it opens the full-screen map.
 */
export const MapBlock = Node.create({
  name: "map",
  group: "block",
  atom: true,
  selectable: true,
  draggable: false,

  addAttributes() {
    const a = <T,>(key: keyof MapAttrs, def: T, parse: (v: unknown) => T) => ({
      default: def,
      rendered: false,
      parseHTML: (el: HTMLElement) => parse(readBlob(el)[key]),
    });
    return {
      id: a("id", "", (v) => (typeof v === "string" && v ? v : newId())),
      kind: a("kind", "geo", (v) => (v === "image" ? "image" : "geo")),
      title: a("title", "", (v) => (typeof v === "string" ? v : "")),
      path: a("path", null as string | null, (v) => (typeof v === "string" && v ? v : null)),
      aspect: a("aspect", 1, (v) => (typeof v === "number" && v > 0 ? v : 1)),
      layer: a("layer", "cadastre", (v) => (typeof v === "string" && v ? v : "cadastre")),
      opacity: a("opacity", 1, (v) => (typeof v === "number" ? Math.min(1, Math.max(0.2, v)) : 1)),
      pins: a("pins", [] as MapAttrs["pins"], cleanPins),
      view: a("view", null as MapAttrs["view"], cleanView),
    };
  },

  parseHTML() {
    return [{ tag: "div[data-wolf-map]" }];
  },

  renderHTML({ node }) {
    return ["div", { "data-wolf-map": "", "data-map": JSON.stringify(node.attrs) }, `🗺 ${node.attrs.title || "Map"}`];
  },

  renderText({ node }) {
    const pins = (node.attrs.pins as MapAttrs["pins"]).map((p) => p.label).filter(Boolean);
    return `🗺 ${node.attrs.title || ""}${pins.length ? `: ${pins.join(", ")}` : ""}`;
  },

  addCommands() {
    return {
      insertMap:
        (attrs) =>
        ({ commands }) =>
          commands.insertContent({ type: this.name, attrs: { ...attrs, id: attrs.id || newId() } }),
    };
  },

  addNodeView() {
    return ReactNodeViewRenderer(MapView);
  },
});

// ------------------------------------------------------------------ insert helpers

/** A historical / real-world map centred on Vyšší Brod; opens the full-screen editor. */
export function insertGeoMap(editor: import("@tiptap/core").Editor) {
  const a = defaultGeoMap();
  openOnMount.add(a.id);
  editor.chain().focus().insertMap(a).run();
}

/** Pick a picture (own map), upload it in high resolution and insert it as a map. */
export function insertImageMap(editor: import("@tiptap/core").Editor) {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = "image/*";
  input.onchange = async () => {
    const file = input.files?.[0];
    if (!file) return;
    toast(tr("Uploading the map…", "Nahrávám mapu…"));
    try {
      let aspect = 1;
      try {
        const bmp = await createImageBitmap(file);
        aspect = bmp.height / bmp.width || 1;
        bmp.close?.();
      } catch {
        /* SVG etc. – keep 1 */
      }
      const path = await uploadImage(file, { maxDim: 4096 });
      if (editor.isDestroyed) return;
      const id = newId();
      openOnMount.add(id);
      editor
        .chain()
        .focus()
        .insertMap({ id, kind: "image", path, aspect, title: file.name.replace(/\.[^.]+$/, "") || tr("Map", "Mapa"), pins: [], view: null })
        .run();
    } catch (e) {
      toast(`${tr("Map upload failed", "Nahrání mapy selhalo")}: ${(e as Error)?.message ?? e}`, "error");
    }
  };
  input.click();
}

// ------------------------------------------------------------------ node view

function MapView({ node, selected, updateAttributes, deleteNode }: NodeViewProps) {
  const attrs = node.attrs as MapAttrs;
  const { editable } = useEditorUI();
  const bridge = useBridge();
  // a freshly inserted map opens right away
  const [open, setOpen] = useState(() => openOnMount.has(attrs.id));
  const [img, setImg] = useState<{ path: string; url: string } | null>(null);

  useEffect(() => {
    openOnMount.delete(attrs.id);
  }, [attrs.id]);

  useEffect(() => {
    const path = attrs.path;
    if (attrs.kind !== "image" || !path) return;
    let alive = true;
    imageUrl(path)
      .then((url) => alive && setImg({ path, url }))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [attrs.kind, attrs.path]);
  const imageSrc = img && img.path === attrs.path ? img.url : null;

  const title = attrs.title || tr("Map", "Mapa");
  const sub =
    plural(attrs.pins.length, ["pin", "pins"], ["špendlík", "špendlíky", "špendlíků"]) +
    (attrs.kind === "geo" ? ` · ${geoLayer(attrs.layer).label}` : "");

  return (
    <NodeViewWrapper className="my-3">
      <div
        className={clsx("overflow-hidden rounded-xl border border-line bg-surface", selected && editable && "ring-2 ring-accent")}
        contentEditable={false}
      >
        <div className="flex items-center gap-2 border-b border-line px-2 py-1">
          <MapIcon size={16} className="ml-1 shrink-0 text-muted" />
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-semibold">{title}</div>
            <div className="truncate text-xs text-muted">{sub}</div>
          </div>
          <button type="button" className="icon-btn" onClick={() => setOpen(true)} aria-label={tr("Open map", "Otevřít mapu")} title={tr("Open map", "Otevřít mapu")}>
            <Maximize2 size={17} />
          </button>
          {editable && (
            <button type="button" className="icon-btn text-danger" onClick={() => deleteNode()} aria-label={tr("Remove map", "Odstranit mapu")} title={tr("Remove map", "Odstranit mapu")}>
              <Trash2 size={17} />
            </button>
          )}
        </div>
        <button type="button" className="block w-full cursor-zoom-in" onClick={() => setOpen(true)} aria-label={tr("Open map", "Otevřít mapu")}>
          <MapCanvas
            map={attrs}
            pins={attrs.pins}
            imageSrc={imageSrc}
            view={attrs.view}
            className={attrs.kind === "geo" ? "h-64 w-full sm:h-80" : "w-full"}
            style={attrs.kind === "image" ? { aspectRatio: String(1 / attrs.aspect), maxHeight: 460 } : undefined}
          />
        </button>
      </div>
      {open && (
        <MapEditor
          attrs={attrs}
          imageSrc={imageSrc}
          editable={editable}
          navigate={(url) => (bridge ? bridge.navigate(url) : (window.location.href = url))}
          onChange={(patch) => updateAttributes(patch)}
          onClose={(view) => {
            setOpen(false);
            if (editable && view && JSON.stringify(view) !== JSON.stringify(attrs.view)) updateAttributes({ view });
          }}
        />
      )}
    </NodeViewWrapper>
  );
}
