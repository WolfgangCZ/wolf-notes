"use client";

import clsx from "clsx";
import { Maximize, Minus, Plus } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { tr } from "@/lib/i18n";
import { geoLayer, OSM_ID, PIN_HEX, tileInBounds, type GeoLayer, type MapAttrs, type MapPin, type MapView } from "@/lib/maps";

type Pt = { x: number; y: number };
type Live = { u: number; v: number; zoom: number };

const TILE = 256;
const scaleOf = (zoom: number) => TILE * 2 ** zoom;

/** Zoom range for the map in a W×H viewport. */
function zoomLimits(map: Pick<MapAttrs, "kind" | "aspect">, W: number, H: number): [number, number] {
  if (map.kind === "image") {
    const fit = Math.log2(Math.max(1, Math.min(W, H / map.aspect)) / TILE);
    return [fit - 1, fit + 4];
  }
  return [3, 20];
}

/** Whole picture in view (image) / Vyšší Brod (geo fallback). */
export function fitView(map: Pick<MapAttrs, "kind" | "aspect">, W: number, H: number): MapView {
  if (map.kind === "image") {
    const fit = Math.log2(Math.max(1, Math.min(W, H / map.aspect)) / TILE);
    return { u: 0.5, v: map.aspect / 2, zoom: fit, w: W };
  }
  return { u: 0.5, v: 0.5, zoom: 3, w: W };
}

function clampLive(map: Pick<MapAttrs, "kind" | "aspect">, v: Live, W: number, H: number): Live {
  const [lo, hi] = zoomLimits(map, W, H);
  const zoom = Math.min(hi, Math.max(lo, v.zoom));
  const maxV = map.kind === "image" ? map.aspect : 1;
  return { zoom, u: Math.min(1, Math.max(0, v.u)), v: Math.min(maxV, Math.max(0, v.v)) };
}

/** Saved view → live view for this viewport width (the same area stays visible on any screen). */
const toLive = (view: MapView, W: number): Live => ({ u: view.u, v: view.v, zoom: view.zoom + Math.log2(Math.max(1, W) / view.w) });

export interface MapCanvasProps {
  map: Pick<MapAttrs, "kind" | "aspect" | "layer" | "opacity">;
  pins: MapPin[];
  /** Signed URL of the picture (kind "image"). */
  imageSrc?: string | null;
  view: MapView | null;
  onView?: (v: MapView) => void;
  /** Pan / zoom / tap. Off = static preview. */
  interactive?: boolean;
  selectedId?: string | null;
  /** The selected pin can be dragged to a new place. */
  movablePins?: boolean;
  onPinTap?: (pin: MapPin) => void;
  onPinMove?: (id: string, u: number, v: number) => void;
  onMapTap?: (u: number, v: number) => void;
  showLabels?: boolean;
  className?: string;
  style?: CSSProperties;
}

export function MapCanvas({
  map,
  pins,
  imageSrc,
  view,
  onView,
  interactive = false,
  selectedId,
  movablePins = false,
  onPinTap,
  onPinMove,
  onMapTap,
  showLabels = true,
  className,
  style,
}: MapCanvasProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [drag, setDrag] = useState<{ id: string; u: number; v: number } | null>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const W = size.w;
  const H = size.h;
  const live: Live = W ? clampLive(map, view ? toLive(view, W) : fitView(map, W, H), W, H) : { u: 0.5, v: 0.5, zoom: 0 };
  const S = scaleOf(live.zoom);

  // latest values for the native listeners / pointer handlers
  const st = useRef({ live, W, H, map, onView, pins, selectedId, movablePins, onPinTap, onPinMove, onMapTap });
  useLayoutEffect(() => {
    st.current = { live, W, H, map, onView, pins, selectedId, movablePins, onPinTap, onPinMove, onMapTap };
  });

  const emit = (next: Live) => {
    const s = st.current;
    const c = clampLive(s.map, next, s.W, s.H);
    s.onView?.({ ...c, w: s.W });
  };
  /** Zoom by `dz` keeping the point under screen position `at` fixed, then pan by `pan` px. */
  const zoomAround = (dz: number, at: Pt, pan: Pt = { x: 0, y: 0 }) => {
    const { live: l, W: w, H: h } = st.current;
    const s0 = scaleOf(l.zoom);
    const wu = l.u + (at.x - pan.x - w / 2) / s0;
    const wv = l.v + (at.y - pan.y - h / 2) / s0;
    const [lo, hi] = zoomLimits(st.current.map, w, h);
    const z1 = Math.min(hi, Math.max(lo, l.zoom + dz));
    const s1 = scaleOf(z1);
    emit({ zoom: z1, u: wu - (at.x - w / 2) / s1, v: wv - (at.y - h / 2) / s1 });
  };

  // wheel zoom (non-passive so the page does not scroll)
  useEffect(() => {
    const el = ref.current;
    if (!el || !interactive) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const px = e.deltaMode === 1 ? e.deltaY * 40 : e.deltaY;
      zoomAround(-px * 0.0022, { x: e.clientX - r.left, y: e.clientY - r.top });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [interactive]);

  // ---------------------------------------------------------------- pointer gestures
  const pts = useRef(new Map<number, Pt>());
  const gesture = useRef<{ start: Pt; t: number; moved: boolean; pinId: string | null; dragPin: boolean } | null>(null);
  const dragRef = useRef<{ id: string; u: number; v: number } | null>(null);

  const local = (e: React.PointerEvent): Pt => {
    const r = ref.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const toUnit = (p: Pt) => {
    const { live: l, W: w, H: h } = st.current;
    const s = scaleOf(l.zoom);
    return { u: l.u + (p.x - w / 2) / s, v: l.v + (p.y - h / 2) / s };
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (!interactive || (e.pointerType === "mouse" && e.button !== 0)) return;
    if ((e.target as HTMLElement).closest("[data-map-ui]")) return;
    ref.current?.setPointerCapture(e.pointerId);
    const p = local(e);
    pts.current.set(e.pointerId, p);
    if (pts.current.size === 1) {
      const pinId = (e.target as HTMLElement).closest<HTMLElement>("[data-pin-id]")?.dataset.pinId ?? null;
      const s = st.current;
      gesture.current = { start: p, t: Date.now(), moved: false, pinId, dragPin: !!pinId && s.movablePins && pinId === s.selectedId };
    } else if (gesture.current) {
      gesture.current.moved = true;
      gesture.current.dragPin = false;
      dragRef.current = null;
      setDrag(null);
    }
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const prev = pts.current.get(e.pointerId);
    if (!prev) return;
    const p = local(e);
    const g = gesture.current;
    if (pts.current.size === 1 && g) {
      if (!g.moved && Math.hypot(p.x - g.start.x, p.y - g.start.y) > 6) g.moved = true;
      if (g.moved) {
        if (g.dragPin && g.pinId) {
          const d = { id: g.pinId, ...toUnit(p) };
          dragRef.current = d;
          setDrag(d);
        } else {
          const { live: l } = st.current;
          const s = scaleOf(l.zoom);
          emit({ zoom: l.zoom, u: l.u - (p.x - prev.x) / s, v: l.v - (p.y - prev.y) / s });
        }
      }
    } else if (pts.current.size === 2) {
      const [a, b] = [...pts.current.entries()];
      const other = a[0] === e.pointerId ? b[1] : a[1];
      const d0 = Math.hypot(prev.x - other.x, prev.y - other.y);
      const d1 = Math.hypot(p.x - other.x, p.y - other.y);
      const m0 = { x: (prev.x + other.x) / 2, y: (prev.y + other.y) / 2 };
      const m1 = { x: (p.x + other.x) / 2, y: (p.y + other.y) / 2 };
      if (d0 > 0 && d1 > 0) zoomAround(Math.log2(d1 / d0), m1, { x: m1.x - m0.x, y: m1.y - m0.y });
    }
    pts.current.set(e.pointerId, p);
  };

  const onPointerUp = (e: React.PointerEvent) => {
    if (!pts.current.has(e.pointerId)) return;
    const p = local(e);
    pts.current.delete(e.pointerId);
    const g = gesture.current;
    if (pts.current.size > 0 || !g) return;
    gesture.current = null;
    const s = st.current;
    const d = dragRef.current;
    dragRef.current = null;
    if (d) {
      setDrag(null);
      s.onPinMove?.(d.id, d.u, d.v);
      return;
    }
    if (e.type === "pointercancel" || g.moved || Date.now() - g.t > 700) return;
    if (g.pinId) {
      const pin = s.pins.find((x) => x.id === g.pinId);
      if (pin) s.onPinTap?.(pin);
    } else {
      const u = toUnit(p);
      s.onMapTap?.(u.u, u.v);
    }
  };

  const zoomBtn = (dz: number) => zoomAround(dz, { x: W / 2, y: H / 2 });

  // ---------------------------------------------------------------- render
  const base = map.kind === "geo" ? geoLayer(OSM_ID) : null;
  const over = map.kind === "geo" && map.layer !== OSM_ID ? geoLayer(map.layer) : null;
  const maxV = map.kind === "image" ? map.aspect : 1;

  return (
    <div
      ref={ref}
      className={clsx("relative overflow-hidden bg-surface-3 select-none", interactive && "touch-none cursor-grab active:cursor-grabbing", className)}
      style={style}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onDoubleClick={(e) => {
        if (!interactive || (e.target as HTMLElement).closest("[data-pin-id],[data-map-ui]")) return;
        const r = ref.current!.getBoundingClientRect();
        zoomAround(1, { x: e.clientX - r.left, y: e.clientY - r.top });
      }}
    >
      {W > 0 && map.kind === "image" && imageSrc && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={imageSrc}
          alt=""
          draggable={false}
          className="pointer-events-none absolute max-w-none"
          style={{ left: (0 - live.u) * S + W / 2, top: (0 - live.v) * S + H / 2, width: S, height: S * maxV }}
        />
      )}
      {W > 0 && base && <Tiles layer={base} live={live} W={W} H={H} />}
      {W > 0 && over && <Tiles layer={over} live={live} W={W} H={H} opacity={map.opacity} />}

      {W > 0 &&
        pins.map((pin) => {
          const pos = drag?.id === pin.id ? drag : pin;
          const x = (pos.u - live.u) * S + W / 2;
          const y = (pos.v - live.v) * S + H / 2;
          if (x < -60 || y < -10 || x > W + 60 || y > H + 60) return null;
          const sel = pin.id === selectedId;
          return (
            <div
              key={pin.id}
              data-pin-id={pin.id}
              className={clsx("absolute flex items-end", interactive ? "cursor-pointer" : "pointer-events-none", sel && "z-10")}
              style={{ left: x, top: y, transform: "translate(-20px, -100%)" }}
            >
              <span className="flex h-11 w-10 items-end justify-center">
                <PinMarker color={PIN_HEX[pin.color ?? "red"]} selected={sel} />
              </span>
              {showLabels && pin.label && (
                <span
                  className={clsx(
                    "mb-5 -ml-2 max-w-40 truncate rounded px-1 text-xs font-semibold leading-5 text-fg shadow-sm",
                    sel ? "bg-accent text-accent-fg" : "bg-surface/90",
                  )}
                >
                  {pin.label}
                </span>
              )}
            </div>
          );
        })}

      {interactive && W > 0 && (
        <div data-map-ui className="absolute right-2 top-2 flex flex-col gap-1.5">
          <button type="button" className="icon-btn size-10 bg-surface shadow" onClick={() => zoomBtn(1)} aria-label={tr("Zoom in", "Přiblížit")}>
            <Plus size={18} />
          </button>
          <button type="button" className="icon-btn size-10 bg-surface shadow" onClick={() => zoomBtn(-1)} aria-label={tr("Zoom out", "Oddálit")}>
            <Minus size={18} />
          </button>
          {map.kind === "image" && (
            <button
              type="button"
              className="icon-btn size-10 bg-surface shadow"
              onClick={() => st.current.onView?.(fitView(map, W, H))}
              aria-label={tr("Whole map", "Celá mapa")}
              title={tr("Whole map", "Celá mapa")}
            >
              <Maximize size={17} />
            </button>
          )}
        </div>
      )}
      {map.kind === "geo" && (
        <div data-map-ui className="pointer-events-none absolute bottom-0 right-0 rounded-tl bg-surface/80 px-1 text-[10px] leading-4 text-muted">
          {(over ?? base)?.attribution}
        </div>
      )}
    </div>
  );
}

function PinMarker({ color, selected }: { color: string; selected: boolean }) {
  const s = selected ? 1.25 : 1;
  return (
    <svg width={24 * s} height={32 * s} viewBox="0 0 24 32" aria-hidden className="drop-shadow">
      <path d="M12 31C12 31 2 18.5 2 11.5a10 10 0 0 1 20 0C22 18.5 12 31 12 31Z" fill={color} stroke="#fff" strokeWidth="2" />
      <circle cx="12" cy="11.5" r="3.6" fill="#fff" />
    </svg>
  );
}

/** Tiles of one layer for the current view (plus a coarser level underneath so zooming has no holes). */
function Tiles({ layer, live, W, H, opacity = 1 }: { layer: GeoLayer; live: Live; W: number; H: number; opacity?: number }) {
  const z = Math.max(1, Math.min(layer.maxZoom, Math.round(live.zoom)));
  const levels = z - 2 >= 1 ? [z - 2, z] : [z];
  const out: React.ReactNode[] = [];
  for (const lz of levels) {
    const n = 2 ** lz;
    const T = TILE * 2 ** (live.zoom - lz);
    const cx = live.u * n;
    const cy = live.v * n;
    const x0 = Math.floor(cx - W / 2 / T);
    const x1 = Math.floor(cx + W / 2 / T);
    const y0 = Math.max(0, Math.floor(cy - H / 2 / T));
    const y1 = Math.min(n - 1, Math.floor(cy + H / 2 / T));
    for (let x = x0; x <= x1; x++) {
      if (x < 0 || x >= n) continue;
      for (let y = y0; y <= y1; y++) {
        if (!tileInBounds(layer, lz, x, y)) continue;
        out.push(
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={`${lz}/${x}/${y}`}
            src={layer.url(lz, x, y)}
            alt=""
            draggable={false}
            decoding="async"
            className="pointer-events-none absolute max-w-none"
            style={{ left: (x - cx) * T + W / 2, top: (y - cy) * T + H / 2, width: T + 0.5, height: T + 0.5 }}
            onError={(e) => (e.currentTarget.style.visibility = "hidden")}
          />,
        );
      }
    }
  }
  return (
    <div className="pointer-events-none absolute inset-0" style={{ opacity }}>
      {out}
    </div>
  );
}
