"use client";

import { useLayoutEffect, useRef } from "react";

type Mods = { ctrlKey: boolean; metaKey: boolean; shiftKey: boolean };

/**
 * Reliable "tap/click" for chips inside the editor. Focusing the editor on mousedown can scroll the
 * page (caret kept away from the docked toolbar), so the element under the pointer at mouseup may
 * differ and the browser fires `click` elsewhere. We detect press + release (< 10px, < 800ms)
 * ourselves and fall back to the native click (keyboard / assistive tech).
 */
export function useTap(onTap: (mods: Mods) => void, enabled = true) {
  const handled = useRef(false);
  const cb = useRef(onTap);
  useLayoutEffect(() => {
    cb.current = onTap;
  });
  return {
    onPointerDown: (e: React.PointerEvent) => {
      if (!enabled || e.button !== 0) return;
      const sx = e.clientX;
      const sy = e.clientY;
      const t0 = Date.now();
      const cleanup = () => {
        window.removeEventListener("pointerup", up, true);
        window.removeEventListener("pointercancel", cleanup, true);
      };
      const up = (ev: PointerEvent) => {
        cleanup();
        if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 10 && Date.now() - t0 < 800) {
          handled.current = true;
          setTimeout(() => (handled.current = false), 400);
          cb.current(ev);
        }
      };
      window.addEventListener("pointerup", up, true);
      window.addEventListener("pointercancel", cleanup, true);
    },
    onClick: (e: React.MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (!enabled) return;
      if (handled.current) {
        handled.current = false;
        return;
      }
      cb.current(e);
    },
  };
}
