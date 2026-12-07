"use client";

import clsx from "clsx";
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useEditorUI } from "./bridge";

/**
 * Fixed-position popup anchored to a rect (desktop) or docked above the keyboard/toolbar
 * on phones. Stays inside the viewport, closes on outside pointerdown / Escape (if onClose given).
 */
export function Floating({
  anchor,
  onClose,
  children,
  className,
  dock,
  ignore,
  align = "start",
  keepFocus = true,
  label,
}: {
  anchor: () => DOMRect | null;
  onClose?: () => void;
  children: ReactNode;
  className?: string;
  /** Force docked (sheet) mode on/off. Default: docked on phones. */
  dock?: boolean;
  /** Elements whose pointerdown should not close the popup (e.g. the trigger button). */
  ignore?: (HTMLElement | null | undefined)[];
  align?: "start" | "end" | "center";
  /** Prevent mousedown from stealing focus from the editor (default true). */
  keepFocus?: boolean;
  label?: string;
}) {
  const ui = useEditorUI();
  const docked = dock ?? ui.isPhone;
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number; maxH: number } | null>(null);
  const anchorRef = useRef(anchor);
  const closeRef = useRef(onClose);
  const ignoreRef = useRef(ignore);
  const placeRef = useRef<() => void>(() => {});
  useLayoutEffect(() => {
    anchorRef.current = anchor;
    closeRef.current = onClose;
    ignoreRef.current = ignore;
    // the anchor may have moved (caret moved, items changed) -> re-place after every render
    placeRef.current();
  });

  useLayoutEffect(() => {
    if (docked) return;
    let raf = 0;
    const place = () => {
      const el = ref.current;
      const r = anchorRef.current();
      if (!el) return;
      if (!r) {
        setPos((p) => (p && p.top === -9999 ? p : { top: -9999, left: -9999, maxH: 300 }));
        return;
      }
      const vw = document.documentElement.clientWidth || window.innerWidth;
      const vh = window.visualViewport?.height ?? window.innerHeight;
      const w = el.offsetWidth;
      const h = el.scrollHeight;
      let left = align === "end" ? r.right - w : align === "center" ? r.left + r.width / 2 - w / 2 : r.left;
      left = Math.max(8, Math.min(left, vw - w - 8));
      const below = vh - r.bottom - 12;
      const above = r.top - 12;
      let top: number;
      let maxH: number;
      if (h <= below || below >= above) {
        top = r.bottom + 6;
        maxH = Math.max(120, below);
      } else {
        maxH = Math.max(120, above);
        top = Math.max(8, r.top - 6 - Math.min(h, maxH));
      }
      setPos((p) =>
        p && Math.abs(p.top - top) < 0.5 && Math.abs(p.left - left) < 0.5 && Math.abs(p.maxH - maxH) < 0.5
          ? p
          : { top, left, maxH },
      );
    };
    const schedule = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(place);
    };
    place();
    placeRef.current = place;
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(schedule) : null;
    if (ref.current) ro?.observe(ref.current);
    window.addEventListener("scroll", schedule, true);
    window.addEventListener("resize", schedule);
    window.visualViewport?.addEventListener("resize", schedule);
    window.visualViewport?.addEventListener("scroll", schedule);
    return () => {
      placeRef.current = () => {};
      cancelAnimationFrame(raf);
      ro?.disconnect();
      window.removeEventListener("scroll", schedule, true);
      window.removeEventListener("resize", schedule);
      window.visualViewport?.removeEventListener("resize", schedule);
      window.visualViewport?.removeEventListener("scroll", schedule);
    };
  }, [docked, align]);

  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!closeRef.current || ref.current?.contains(t)) return;
      if (ignoreRef.current?.some((el) => el?.contains(t))) return;
      closeRef.current();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && closeRef.current) {
        e.preventDefault();
        e.stopPropagation();
        closeRef.current();
      }
    };
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("keydown", onKey, true);
    };
  }, []);

  if (typeof document === "undefined") return null;
  return createPortal(
    <div
      ref={ref}
      role="dialog"
      aria-label={label}
      className={clsx("wolf-pop", docked ? "wolf-pop-docked" : "wolf-pop-floating", className)}
      style={
        docked
          ? { bottom: ui.dockBottom }
          : { top: pos?.top ?? -9999, left: pos?.left ?? -9999, maxHeight: pos?.maxH ?? 320 }
      }
      onMouseDown={(e) => {
        if (!keepFocus) return;
        const tag = (e.target as HTMLElement).tagName;
        if (tag !== "INPUT" && tag !== "TEXTAREA") e.preventDefault();
      }}
    >
      {children}
    </div>,
    document.body,
  );
}
