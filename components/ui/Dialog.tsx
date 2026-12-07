"use client";

import clsx from "clsx";
import { X } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { create } from "zustand";
import { tr } from "@/lib/i18n";

/** Modal dialog; full-width sheet on phones. */
export function Dialog({
  open,
  onClose,
  title,
  children,
  footer,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open || typeof document === "undefined") return null;
  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center">
      <div className="absolute inset-0 bg-black/45" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        className={clsx(
          "relative w-full bg-surface border border-line shadow-pop flex flex-col max-h-[90dvh]",
          "rounded-t-2xl sm:rounded-2xl sm:mx-4",
          wide ? "sm:max-w-2xl" : "sm:max-w-md",
        )}
      >
        {title !== undefined && (
          <div className="flex items-center gap-2 border-b border-line px-4 h-14 shrink-0">
            <h2 className="flex-1 truncate font-semibold">{title}</h2>
            <button className="icon-btn" onClick={onClose} aria-label={tr("Close", "Zavřít")}>
              <X size={18} />
            </button>
          </div>
        )}
        <div className="overflow-y-auto p-4">{children}</div>
        {footer && (
          <div className="flex justify-end gap-2 border-t border-line px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:pb-3 shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

// ------------------------------------------------------------------ imperative prompt / confirm

type Req =
  | { kind: "prompt"; title: string; value: string; placeholder?: string; okLabel?: string; resolve: (v: string | null) => void }
  | { kind: "confirm"; title: string; message?: string; okLabel?: string; danger?: boolean; resolve: (v: boolean) => void };

const useDialogs = create<{ req: Req | null; set: (r: Req | null) => void }>((set) => ({
  req: null,
  set: (req) => set({ req }),
}));

export function promptText(title: string, value = "", opts: { placeholder?: string; okLabel?: string } = {}) {
  return new Promise<string | null>((resolve) =>
    useDialogs.getState().set({ kind: "prompt", title, value, ...opts, resolve }),
  );
}

export function confirmAction(title: string, opts: { message?: string; okLabel?: string; danger?: boolean } = {}) {
  return new Promise<boolean>((resolve) => useDialogs.getState().set({ kind: "confirm", title, ...opts, resolve }));
}

export function DialogHost() {
  const req = useDialogs((s) => s.req);
  const [value, setValue] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const [prevReq, setPrevReq] = useState<Req | null>(null);
  if (req !== prevReq) {
    setPrevReq(req);
    if (req?.kind === "prompt") setValue(req.value);
  }
  useEffect(() => {
    if (req?.kind === "prompt") setTimeout(() => inputRef.current?.select(), 30);
  }, [req]);
  if (!req) return null;
  const close = (ok: boolean) => {
    useDialogs.getState().set(null);
    if (req.kind === "prompt") req.resolve(ok ? value.trim() : null);
    else req.resolve(ok);
  };
  return (
    <Dialog
      open
      onClose={() => close(false)}
      title={req.title}
      footer={
        <>
          <button className="btn-ghost" onClick={() => close(false)}>
            {tr("Cancel", "Zrušit")}
          </button>
          <button className={req.kind === "confirm" && req.danger ? "btn-danger" : "btn-primary"} onClick={() => close(true)}>
            {req.okLabel ?? (req.kind === "prompt" ? tr("Save", "Uložit") : "OK")}
          </button>
        </>
      }
    >
      {req.kind === "prompt" ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            close(true);
          }}
        >
          <input
            ref={inputRef}
            className="input"
            value={value}
            placeholder={req.placeholder}
            onChange={(e) => setValue(e.target.value)}
          />
        </form>
      ) : (
        <p className="text-sm text-muted">{req.message ?? tr("Are you sure?", "Opravdu?")}</p>
      )}
    </Dialog>
  );
}
