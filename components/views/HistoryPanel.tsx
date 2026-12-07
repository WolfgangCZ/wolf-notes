"use client";

import clsx from "clsx";
import { ArrowLeft, ChevronRight, History, LoaderCircle, RotateCcw, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { confirmAction } from "@/components/ui/Dialog";
import { supabase } from "@/lib/supabase";
import type { JSONContent, PageVersion } from "@/lib/types";
import { DocPreview } from "./DocPreview";
import { fmtDateTime, relTime } from "./view-utils";

type VersionMeta = Pick<PageVersion, "id" | "page_id" | "title" | "reason" | "created_at">;

const REASONS: Record<string, { label: string; cls: string }> = {
  auto: { label: "Auto", cls: "bg-surface-2 text-muted" },
  manual: { label: "Manual", cls: "bg-accent-soft text-accent" },
  restore: { label: "Before restore", cls: "bg-success-soft text-success" },
  conflict: { label: "Conflict", cls: "bg-warn-soft text-warn" },
};

export default function HistoryPanel({
  pageId,
  open,
  onClose,
  onRestore,
}: {
  pageId: string;
  open: boolean;
  onClose: () => void;
  onRestore: (v: { title: string; content: JSONContent }) => void;
}) {
  if (!open || typeof document === "undefined") return null;
  return createPortal(<Drawer key={pageId} pageId={pageId} onClose={onClose} onRestore={onRestore} />, document.body);
}

function Drawer({
  pageId,
  onClose,
  onRestore,
}: {
  pageId: string;
  onClose: () => void;
  onRestore: (v: { title: string; content: JSONContent }) => void;
}) {
  const [list, setList] = useState<VersionMeta[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selId, setSelId] = useState<string | null>(null);
  const [full, setFull] = useState<{ id: string; title: string; content: JSONContent } | null>(null);
  const [fullError, setFullError] = useState<string | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  // Version list (metadata only).
  useEffect(() => {
    let cancelled = false;
    supabase()
      .from("page_versions")
      .select("id,page_id,title,reason,created_at")
      .eq("page_id", pageId)
      .order("created_at", { ascending: false })
      .limit(300)
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) setError(error.message);
        else setList((data ?? []) as VersionMeta[]);
      });
    return () => {
      cancelled = true;
    };
  }, [pageId]);

  // Content of the selected version.
  useEffect(() => {
    if (!selId) return;
    let cancelled = false;
    supabase()
      .from("page_versions")
      .select("id,title,content")
      .eq("id", selId)
      .single()
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error || !data) setFullError(error?.message ?? "Version not found");
        else setFull(data as { id: string; title: string; content: JSONContent });
      });
    return () => {
      cancelled = true;
    };
  }, [selId]);

  // Escape: back from preview, else close (unless a confirm dialog is on top).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      const dialogs = document.querySelectorAll('[role="dialog"][aria-modal="true"]');
      if (dialogs.length && dialogs[dialogs.length - 1] !== panelRef.current) return;
      if (selId) setSelId(null);
      else onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selId, onClose]);

  const select = (id: string | null) => {
    setSelId(id);
    setFullError(null);
  };

  const selected = list?.find((v) => v.id === selId) ?? null;
  const preview = full && full.id === selId ? full : null;

  const restore = async () => {
    if (!preview || !selected) return;
    const ok = await confirmAction("Restore this version?", {
      message: `The page will be replaced with the version from ${fmtDateTime(selected.created_at)}. The current state is saved to history first, so you can undo this.`,
      okLabel: "Restore",
    });
    if (!ok) return;
    onRestore({ title: preview.title, content: preview.content });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[70] flex justify-end">
      <div className="absolute inset-0 hidden bg-black/30 md:block" onClick={onClose} />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Page history"
        className="safe-top relative flex h-full w-full flex-col border-line bg-surface shadow-pop md:w-[460px] md:border-l lg:w-[540px]"
      >
        {/* header */}
        <div className="flex h-14 shrink-0 items-center gap-1 border-b border-line px-2">
          {selId ? (
            <button className="icon-btn" onClick={() => select(null)} aria-label="Back to versions">
              <ArrowLeft size={18} />
            </button>
          ) : (
            <span className="flex h-9 w-9 items-center justify-center text-accent">
              <History size={18} />
            </span>
          )}
          <h2 className="min-w-0 flex-1 truncate px-1 font-semibold text-fg">
            {selected ? fmtDateTime(selected.created_at) : "Page history"}
          </h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close history">
            <X size={18} />
          </button>
        </div>

        {/* body */}
        {selId ? (
          <>
            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 md:px-6">
              {fullError ? (
                <p className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">{fullError}</p>
              ) : !preview ? (
                <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted">
                  <LoaderCircle size={18} className="animate-spin" /> Loading version…
                </div>
              ) : (
                <>
                  <h1 className="mb-3 text-2xl font-bold text-fg">{preview.title?.trim() || "Untitled"}</h1>
                  <DocPreview doc={preview.content} />
                </>
              )}
            </div>
            <div className="safe-bottom shrink-0 border-t border-line">
              <div className="flex items-center gap-2 px-4 py-3">
                <span className="hidden min-w-0 flex-1 truncate text-xs text-muted sm:block">
                  {selected ? `${relTime(selected.created_at)} · read-only preview` : ""}
                </span>
                <button className="btn-ghost hidden sm:inline-flex" onClick={() => select(null)}>
                  Back
                </button>
                <button className="btn-primary h-11 flex-1 sm:h-9 sm:flex-none" disabled={!preview} onClick={restore}>
                  <RotateCcw size={16} /> Restore this version
                </button>
              </div>
            </div>
          </>
        ) : (
          <div className="safe-bottom min-h-0 flex-1 overflow-y-auto">
            {error && <p className="m-4 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>}
            {!list && !error && (
              <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted">
                <LoaderCircle size={18} className="animate-spin" /> Loading history…
              </div>
            )}
            {list && list.length === 0 && (
              <div className="px-6 py-12 text-center text-sm text-muted">
                <History size={28} className="mx-auto mb-2 text-faint" />
                No saved versions yet. A version is kept about every 10 minutes while you edit.
              </div>
            )}
            {list && list.length > 0 && (
              <ul className="flex flex-col p-2">
                {list.map((v) => {
                  const r = REASONS[v.reason] ?? REASONS.auto;
                  return (
                    <li key={v.id}>
                      <button
                        className="flex min-h-14 w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-surface-2 active:bg-surface-3"
                        onClick={() => select(v.id)}
                      >
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-2">
                            <span className="truncate font-medium text-fg">{relTime(v.created_at)}</span>
                            <span className={clsx("inline-flex h-5 shrink-0 items-center rounded-full px-2 text-[11px] font-medium", r.cls)}>
                              {r.label}
                            </span>
                          </span>
                          <span className="block truncate text-xs text-muted">
                            {fmtDateTime(v.created_at)} · {v.title?.trim() || "Untitled"}
                          </span>
                        </span>
                        <ChevronRight size={16} className="shrink-0 text-faint" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
