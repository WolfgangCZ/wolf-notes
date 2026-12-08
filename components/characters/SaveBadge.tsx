"use client";

import clsx from "clsx";
import { AlertTriangle, Check, Loader2 } from "lucide-react";
import { tr } from "@/lib/i18n";
import type { SheetStatus } from "./useCharacterSync";

export function SaveBadge({ status, error, onRetry }: { status: SheetStatus; error: string | null; onRetry: () => void }) {
  if (status === "error")
    return (
      <button type="button" className="inline-flex h-9 items-center gap-1 rounded-lg px-2 text-xs font-medium text-danger" onClick={onRetry} title={error ?? ""}>
        <AlertTriangle size={14} /> {tr("Not saved – retry", "Neuloženo – zkusit znovu")}
      </button>
    );
  return (
    <span className={clsx("inline-flex h-9 items-center gap-1 px-1 text-xs", status === "saving" ? "text-muted" : "text-faint")} aria-live="polite">
      {status === "saving" ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
      {status === "saving" ? tr("Saving…", "Ukládám…") : tr("Saved", "Uloženo")}
    </span>
  );
}
