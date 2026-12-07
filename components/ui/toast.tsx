"use client";

import clsx from "clsx";
import { create } from "zustand";

interface Toast {
  id: number;
  text: string;
  kind: "info" | "error" | "success";
}

const useToasts = create<{ toasts: Toast[] }>(() => ({ toasts: [] }));
let n = 0;

export function toast(text: string, kind: Toast["kind"] = "info", ms = 3500) {
  const id = ++n;
  useToasts.setState((s) => ({ toasts: [...s.toasts, { id, text, kind }] }));
  setTimeout(() => useToasts.setState((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), ms);
}

export function ToastHost() {
  const toasts = useToasts((s) => s.toasts);
  return (
    <div className="pointer-events-none fixed inset-x-0 top-[calc(0.75rem+env(safe-area-inset-top))] z-[90] flex flex-col items-center gap-2 px-4">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={clsx(
            "pointer-events-auto max-w-md rounded-xl border px-4 py-2.5 text-sm shadow-pop",
            t.kind === "error"
              ? "border-danger/30 bg-danger-soft text-danger"
              : t.kind === "success"
                ? "border-success/30 bg-success-soft text-success"
                : "border-line bg-surface text-fg",
          )}
          onClick={() => useToasts.setState((s) => ({ toasts: s.toasts.filter((x) => x.id !== t.id) }))}
        >
          {t.text}
        </div>
      ))}
    </div>
  );
}
