"use client";

import { FileText, Search, X } from "lucide-react";
import { useMemo, useState } from "react";
import { tr } from "@/lib/i18n";
import { pagePath, pageTitle, useTree } from "@/lib/store";

/** Pick one page by searching its title (or show the picked one with an "unlink" button). */
export function PagePicker({ value, onChange }: { value: string | null; onChange: (id: string | null) => void }) {
  const pages = useTree((s) => s.pages);
  const [q, setQ] = useState("");
  const selected = value ? pages.find((p) => p.id === value) : undefined;
  const matches = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return [];
    return pages.filter((p) => pageTitle(p).toLowerCase().includes(t)).slice(0, 8);
  }, [pages, q]);

  if (value)
    return (
      <div className="flex h-10 items-center gap-2 rounded-lg border border-line bg-surface-2 pl-3">
        <FileText size={15} className="shrink-0 text-muted" />
        <span className="min-w-0 flex-1 truncate text-sm">{selected ? pageTitle(selected) : tr("Missing page", "Chybějící stránka")}</span>
        <button type="button" className="icon-btn" onClick={() => onChange(null)} aria-label={tr("Unlink page", "Zrušit propojení stránky")}>
          <X size={16} />
        </button>
      </div>
    );

  return (
    <div>
      <div className="relative">
        <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
        <input className="input pl-9" placeholder={tr("Search pages…", "Hledat stránky…")} value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {matches.length > 0 && (
        <ul className="mt-1 max-h-48 overflow-y-auto rounded-lg border border-line">
          {matches.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                className="flex min-h-10 w-full flex-col justify-center px-3 py-1 text-left hover:bg-surface-2"
                onClick={() => {
                  onChange(p.id);
                  setQ("");
                }}
              >
                <span className="truncate text-sm">{pageTitle(p)}</span>
                <span className="truncate text-xs text-faint">{pagePath(p.id)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
