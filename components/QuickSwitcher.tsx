"use client";

import clsx from "clsx";
import { ArrowLeft, CornerDownLeft, FileText, Search, Settings, Swords, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { Fragment, type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { href } from "@/lib/nav";
import { pageTitle, useTree } from "@/lib/store";
import { Highlighted, SEARCH_EVENT, fuzzyScore, pageCrumb, recentPages } from "./views/view-utils";

interface Item {
  key: string;
  icon: ReactNode;
  title: ReactNode;
  subtitle?: string;
  hint?: string;
  group: string;
  run: () => void;
}

const MAX_PAGES = 40;

/** Command palette / page switcher. The shell owns the Ctrl/Cmd+K shortcut and `open`. */
export default function QuickSwitcher({ open, onClose }: { open: boolean; onClose: () => void }) {
  if (!open || typeof document === "undefined") return null;
  return createPortal(<Palette onClose={onClose} />, document.body);
}

function Palette({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const pages = useTree((s) => s.pages);
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const term = q.trim();

  const items = useMemo<Item[]>(() => {
    const go = (to: string) => {
      onClose();
      router.push(to);
    };
    const searchAll: Item = {
      key: "cmd:search",
      icon: <Search size={18} />,
      title: term ? (
        <>
          Search all text for <span className="font-semibold">“{term}”</span>
        </>
      ) : (
        "Search all text…"
      ),
      hint: "Full-text",
      group: "Commands",
      run: () => {
        onClose();
        const to = term ? `${href.search()}?q=${encodeURIComponent(term)}` : href.search();
        router.push(to);
        // If the search view is already mounted it won't re-read the URL – push the query directly.
        if (term) setTimeout(() => window.dispatchEvent(new CustomEvent(SEARCH_EVENT, { detail: term })), 0);
      },
    };
    const commands: (Item & { label: string })[] = [
      {
        key: "cmd:encounters",
        label: "New encounter / Encounters",
        icon: <Swords size={18} />,
        title: "New encounter / Encounters",
        hint: "D&D",
        group: "Commands",
        run: () => go(href.encounters()),
      },
      { key: "cmd:trash", label: "Trash", icon: <Trash2 size={18} />, title: "Trash", group: "Commands", run: () => go(href.trash()) },
      {
        key: "cmd:settings",
        label: "Settings",
        icon: <Settings size={18} />,
        title: "Settings",
        group: "Commands",
        run: () => go(href.settings()),
      },
    ];

    const pageItem = (p: (typeof pages)[number], indices: number[] = []): Item => ({
      key: `page:${p.id}`,
      icon: p.icon ? <span className="text-base leading-none">{p.icon}</span> : <FileText size={18} />,
      title: <Highlighted text={pageTitle(p)} indices={indices} />,
      subtitle: pageCrumb(p.id),
      group: term ? "Pages" : "Recent pages",
      run: () => go(href.page(p.id)),
    });

    if (!term) {
      return [...recentPages(pages, 8).map((p) => pageItem(p)), searchAll, ...commands];
    }

    const pageHits = pages
      .map((p) => {
        const title = pageTitle(p);
        const m = fuzzyScore(term, title);
        if (m) return { p, m, score: m.score };
        // Fall back to matching against the breadcrumb (lower score, no highlight).
        const c = fuzzyScore(term, `${pageCrumb(p.id)} ${title}`);
        return c && c.score > term.length * 2 ? { p, m: { score: c.score, indices: [] }, score: c.score - 8 } : null;
      })
      .filter((x): x is NonNullable<typeof x> => !!x)
      .sort((a, b) => b.score - a.score || b.p.updated_at.localeCompare(a.p.updated_at))
      .slice(0, MAX_PAGES)
      .map(({ p, m }) => pageItem(p, m.indices));

    const cmdHits = commands
      .map((c) => ({ c, m: fuzzyScore(term, c.label) }))
      .filter((x) => x.m)
      .sort((a, b) => b.m!.score - a.m!.score)
      .map(({ c, m }) => ({ ...c, title: <Highlighted text={c.label} indices={m!.indices} /> }));

    return pageHits.length ? [...pageHits, searchAll, ...cmdHits] : [searchAll, ...cmdHits];
  }, [pages, term, router, onClose]);

  const active = Math.min(sel, Math.max(items.length - 1, 0));

  useEffect(() => {
    listRef.current?.querySelector(`[data-idx="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  // Lock background scroll while open.
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSel((active + 1) % Math.max(items.length, 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSel((active - 1 + items.length) % Math.max(items.length, 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      items[active]?.run();
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      onClose();
    } else if (e.key === "Tab") {
      e.preventDefault();
    }
  };

  return (
    <div className="fixed inset-0 z-[75] flex items-start justify-center sm:px-4 sm:pt-[12vh]" onKeyDown={onKeyDown}>
      <div className="absolute inset-0 hidden bg-black/45 sm:block" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Quick switcher"
        className={clsx(
          "relative flex w-full flex-col overflow-hidden bg-surface shadow-pop",
          "safe-top h-dvh sm:h-auto sm:max-h-[70vh] sm:max-w-xl sm:rounded-2xl sm:border sm:border-line",
        )}
      >
        <div className="flex shrink-0 items-center gap-1 border-b border-line px-2 sm:px-3">
          <button className="icon-btn sm:hidden" onClick={onClose} aria-label="Close">
            <ArrowLeft size={20} />
          </button>
          <Search size={18} className="hidden shrink-0 text-faint sm:block" />
          <input
            ref={inputRef}
            autoFocus
            type="text"
            enterKeyHint="go"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            role="combobox"
            aria-expanded="true"
            aria-controls="quick-switcher-list"
            aria-activedescendant={items[active] ? `qs-${active}` : undefined}
            className="h-14 min-w-0 flex-1 bg-transparent px-2 text-fg outline-none placeholder:text-faint"
            placeholder="Jump to page or command…"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setSel(0);
            }}
          />
          <kbd className="hidden rounded border border-line px-1.5 py-0.5 font-sans text-[11px] text-faint sm:inline">Esc</kbd>
        </div>

        <div
          ref={listRef}
          id="quick-switcher-list"
          role="listbox"
          className="safe-bottom min-h-0 flex-1 overflow-y-auto overscroll-contain p-2"
        >
          {items.map((it, i) => (
            <Fragment key={it.key}>
              {(i === 0 || items[i - 1].group !== it.group) && (
                <p className="px-3 pb-1 pt-2 text-xs font-semibold uppercase tracking-wide text-muted">{it.group}</p>
              )}
            <button
              id={`qs-${i}`}
              data-idx={i}
              role="option"
              aria-selected={i === active}
              tabIndex={-1}
              onMouseMove={() => i !== active && setSel(i)}
              onClick={() => it.run()}
              className={clsx(
                "flex min-h-14 w-full items-center gap-3 rounded-xl px-3 py-2 text-left sm:min-h-11",
                i === active ? "bg-accent-soft" : "active:bg-surface-3",
              )}
            >
              <span className={clsx("flex h-6 w-6 shrink-0 items-center justify-center", i === active ? "text-accent" : "text-muted")}>
                {it.icon}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-fg">{it.title}</span>
                {it.subtitle && <span className="block truncate text-xs text-muted">{it.subtitle}</span>}
              </span>
              {it.hint && <span className="chip shrink-0">{it.hint}</span>}
              {i === active && <CornerDownLeft size={14} className="hidden shrink-0 text-faint sm:block" />}
            </button>
            </Fragment>
          ))}
        </div>
      </div>
    </div>
  );
}
