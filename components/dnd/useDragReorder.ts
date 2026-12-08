"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Finger / mouse drag & drop for a vertical list. Only the grip handle starts a drag (it has
 * `touch-action: none`), so swiping anywhere else on a row still scrolls the page. While dragging
 * near the top / bottom edge of the scroll container, it scrolls automatically.
 *
 * Rows must carry `data-drag-id={id}`; `scroller` is the scrolling ancestor (#main-scroll).
 */
export interface DragState {
  id: string;
  from: number;
  /** Target index in the list without the dragged row. */
  to: number;
  /** Current offset of the dragged row in px. */
  dy: number;
  /** Height of the dragged row + gap (how far the others move aside). */
  step: number;
}

const EDGE = 72;

export function useDragReorder(ids: string[], onDrop: (id: string, to: number) => void, scrollerId = "main-scroll") {
  const [drag, setDrag] = useState<DragState | null>(null);
  const ref = useRef<{
    id: string;
    from: number;
    startY: number;
    startScroll: number;
    lastY: number;
    centers: number[]; // content-space centers of all rows at drag start
    center: number; // content-space center of the dragged row
    step: number;
    raf: number;
  } | null>(null);
  const last = useRef<DragState | null>(null);
  const idsRef = useRef(ids);
  const dropRef = useRef(onDrop);
  useEffect(() => {
    idsRef.current = ids;
    dropRef.current = onDrop;
  });

  const scroller = () => document.getElementById(scrollerId);

  const compute = () => {
    const s = ref.current;
    if (!s) return;
    const sc = scroller();
    const dy = s.lastY - s.startY + ((sc?.scrollTop ?? 0) - s.startScroll);
    const c = s.center + dy;
    let to = 0;
    s.centers.forEach((y, i) => {
      if (i !== s.from && y < c) to++;
    });
    last.current = { id: s.id, from: s.from, to, dy, step: s.step };
    setDrag(last.current);
  };

  const tick = () => {
    const s = ref.current;
    const sc = scroller();
    if (!s || !sc) return;
    const r = sc.getBoundingClientRect();
    const bottom = Math.min(r.bottom, window.innerHeight);
    let v = 0;
    if (s.lastY < r.top + EDGE) v = -Math.ceil(((r.top + EDGE - s.lastY) / EDGE) * 14);
    else if (s.lastY > bottom - EDGE) v = Math.ceil(((s.lastY - (bottom - EDGE)) / EDGE) * 14);
    if (v) {
      sc.scrollTop += v;
      compute();
    }
    s.raf = requestAnimationFrame(tick);
  };

  const end = (commit: boolean) => {
    const s = ref.current;
    if (!s) return;
    cancelAnimationFrame(s.raf);
    ref.current = null;
    document.body.style.userSelect = "";
    const d = last.current;
    last.current = null;
    setDrag(null);
    if (commit && d && d.to !== d.from) dropRef.current(d.id, d.to);
  };

  useEffect(() => () => end(false), []);

  /** Spread on the grip handle of row `id`. */
  const handleProps = (id: string) => ({
    style: { touchAction: "none" } as React.CSSProperties,
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      const rows = idsRef.current.map((x) => document.querySelector<HTMLElement>(`[data-drag-id="${x}"]`));
      const from = idsRef.current.indexOf(id);
      const me = rows[from];
      if (from < 0 || !me || rows.some((r) => !r)) return;
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      const sc = scroller();
      const st = sc?.scrollTop ?? 0;
      const centers = rows.map((r) => {
        const b = r!.getBoundingClientRect();
        return b.top + st + b.height / 2;
      });
      const mb = me.getBoundingClientRect();
      const gap = parseFloat(getComputedStyle(me.parentElement!).rowGap) || 8;
      ref.current = {
        id,
        from,
        startY: e.clientY,
        startScroll: st,
        lastY: e.clientY,
        centers,
        center: centers[from],
        step: mb.height + gap,
        raf: requestAnimationFrame(tick),
      };
      document.body.style.userSelect = "none";
      navigator.vibrate?.(10);
      compute();
    },
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
      if (!ref.current) return;
      ref.current.lastY = e.clientY;
      compute();
    },
    onPointerUp: () => end(true),
    onPointerCancel: () => end(false),
    onLostPointerCapture: () => end(true),
  });

  /** Transform for row `index` (original index) while dragging. */
  const rowStyle = (id: string, index: number): React.CSSProperties | undefined => {
    if (!drag) return undefined;
    if (id === drag.id) return { transform: `translateY(${drag.dy}px)`, zIndex: 20, position: "relative", transition: "none" };
    const r = index < drag.from ? index : index - 1;
    let shift = 0;
    if (index < drag.from && r >= drag.to) shift = drag.step;
    else if (index > drag.from && r < drag.to) shift = -drag.step;
    return { transform: shift ? `translateY(${shift}px)` : undefined, transition: "transform 150ms ease" };
  };

  return { drag, handleProps, rowStyle };
}
