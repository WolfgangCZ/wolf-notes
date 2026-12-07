"use client";

import clsx from "clsx";
import { MoreHorizontal } from "lucide-react";
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { tr } from "@/lib/i18n";

export interface MenuItem {
  label: string;
  icon?: ReactNode;
  onSelect: () => void;
  danger?: boolean;
  disabled?: boolean;
  hidden?: boolean;
}
export type MenuEntry = MenuItem | "separator";

/** Dropdown menu that works with mouse and touch. On phones it renders as a bottom sheet. */
export function Menu({
  items,
  trigger,
  label,
  className,
  align = "end",
}: {
  items: MenuEntry[];
  trigger?: ReactNode;
  label?: string;
  className?: string;
  align?: "start" | "end";
}) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  label ??= tr("More actions", "Další akce");
  return (
    <>
      <button
        type="button"
        aria-label={label}
        title={label}
        className={clsx(trigger ? "" : "icon-btn", className)}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          const el = e.currentTarget;
          setAnchor((a) => (a ? null : el));
        }}
      >
        {trigger ?? <MoreHorizontal size={18} />}
      </button>
      {anchor && <MenuPopover anchor={anchor} items={items} align={align} onClose={() => setAnchor(null)} />}
    </>
  );
}

export function MenuPopover({
  anchor,
  point,
  items,
  onClose,
  align = "end",
}: {
  anchor?: HTMLElement | null;
  point?: { x: number; y: number };
  items: MenuEntry[];
  onClose: () => void;
  align?: "start" | "end";
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const [isPhone] = useState(() => typeof window !== "undefined" && window.innerWidth < 640);

  useLayoutEffect(() => {
    if (isPhone || !ref.current) return;
    const r = anchor?.getBoundingClientRect() ?? (point ? new DOMRect(point.x, point.y, 0, 0) : new DOMRect(0, 0, 0, 0));
    const m = ref.current.getBoundingClientRect();
    let left = align === "end" ? r.right - m.width : r.left;
    let top = r.bottom + 4;
    if (top + m.height > window.innerHeight - 8) top = Math.max(8, r.top - m.height - 4);
    left = Math.min(Math.max(8, left), window.innerWidth - m.width - 8);
    setPos({ top, left });
  }, [anchor, point, align, isPhone]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const visible = items.filter((i) => i === "separator" || !i.hidden);

  return createPortal(
    <div className="fixed inset-0 z-[70]" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      {isPhone && <div className="absolute inset-0 bg-black/40" onClick={onClose} />}
      <div
        ref={ref}
        role="menu"
        className={clsx(
          "bg-surface border border-line shadow-pop py-1 overflow-y-auto",
          isPhone
            ? "absolute inset-x-0 bottom-0 rounded-t-2xl max-h-[70vh] pb-[calc(0.5rem+env(safe-area-inset-bottom))] pt-2"
            : "fixed rounded-xl min-w-[200px] max-w-[280px] max-h-[70vh]",
        )}
        style={isPhone ? undefined : { top: pos?.top ?? -9999, left: pos?.left ?? -9999 }}
      >
        {isPhone && <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-surface-3" />}
        {visible.map((it, i) =>
          it === "separator" ? (
            <div key={i} className="my-1 border-t border-line" />
          ) : (
            <button
              key={i}
              role="menuitem"
              type="button"
              disabled={it.disabled}
              onClick={(e) => {
                e.stopPropagation();
                onClose();
                it.onSelect();
              }}
              className={clsx(
                "flex w-full items-center gap-3 px-4 text-left text-sm hover:bg-surface-2 active:bg-surface-3 disabled:opacity-40",
                isPhone ? "h-12 text-base" : "h-9",
                it.danger ? "text-danger" : "text-fg",
              )}
            >
              <span className="flex w-5 justify-center text-muted [&>svg]:size-4">{it.icon}</span>
              <span className="truncate">{it.label}</span>
            </button>
          ),
        )}
      </div>
    </div>,
    document.body,
  );
}
