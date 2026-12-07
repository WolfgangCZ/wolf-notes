"use client";

import { Clock, Hash, LoaderCircle, Search, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { href } from "@/lib/nav";
import { pageTitle } from "@/lib/store";
import { supabase } from "@/lib/supabase";
import {
  Highlighted,
  PageRow,
  SEARCH_EVENT,
  SectionTitle,
  ViewContainer,
  TagCloud,
  ViewHeader,
  fuzzyScore,
  pageCrumb,
  recentPages,
  relTime,
  sanitizeSnippet,
  tagCounts,
  useLivePages,
} from "./view-utils";
import { plural, tr } from "@/lib/i18n";

interface SearchRow {
  id: string;
  title: string;
  section_id: string;
  snippet: string | null;
  rank: number;
  updated_at: string;
}

interface SearchResult {
  term: string;
  rows: SearchRow[];
  error: string | null;
}

function initialQuery(): string {
  if (typeof window === "undefined") return "";
  return new URLSearchParams(window.location.search).get("q") ?? "";
}

/** Keep ?q= in the URL (without a navigation) so back/forward and reloads restore the search. */
function syncUrl(q: string) {
  try {
    const url = new URL(window.location.href);
    if (q.trim()) url.searchParams.set("q", q.trim());
    else url.searchParams.delete("q");
    if (url.href !== window.location.href) window.history.replaceState(window.history.state, "", url.href);
  } catch {
    /* ignore */
  }
}

export default function SearchView() {
  const router = useRouter();
  const pages = useLivePages();
  const [q, setQ] = useState(initialQuery);
  const [result, setResult] = useState<SearchResult | null>(null);
  const [sel, setSel] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const term = q.trim();

  // On client-side navigation the URL is committed after this component's first render,
  // so re-read ?q= once mounted (external system -> state).
  useEffect(() => {
    const fromUrl = initialQuery();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (fromUrl) setQ((cur) => (cur ? cur : fromUrl));
  }, []);

  // Another component (QuickSwitcher) can push a query while this view is mounted.
  useEffect(() => {
    const onSearch = (e: Event) => {
      const next = (e as CustomEvent<string>).detail ?? "";
      setQ(next);
      syncUrl(next);
      setSel(0);
      inputRef.current?.focus();
    };
    window.addEventListener(SEARCH_EVENT, onSearch);
    return () => window.removeEventListener(SEARCH_EVENT, onSearch);
  }, []);

  // Debounced full-text search.
  useEffect(() => {
    const t = q.trim();
    if (!t) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const { data, error } = await supabase().rpc("search_pages", { q: t, max_results: 50 });
        if (!cancelled) setResult({ term: t, rows: (data as SearchRow[] | null) ?? [], error: error?.message ?? null });
      } catch (e) {
        if (!cancelled) setResult({ term: t, rows: [], error: (e as Error).message });
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [q]);

  const pending = !!term && result?.term !== term;

  // Instant client-side title matches while the RPC is in flight.
  const titleMatches = useMemo(() => {
    if (!term) return [];
    return pages
      .map((p) => ({ p, m: fuzzyScore(term, pageTitle(p)) }))
      .filter((x): x is { p: (typeof pages)[number]; m: NonNullable<typeof x.m> } => !!x.m && x.m.score > term.length)
      .sort((a, b) => b.m.score - a.m.score)
      .slice(0, 20);
  }, [pages, term]);

  // Only show results for pages that still exist in the tree (RPC already filters trash).
  const pageById = useMemo(() => new Map(pages.map((p) => [p.id, p])), [pages]);
  const rows = result && result.term === term ? result.rows : null;

  const recent = useMemo(() => recentPages(pages, 15), [pages]);
  const tags = useMemo(() => tagCounts(pages), [pages]);

  const visibleIds: string[] = term ? (rows ? rows.map((r) => r.id) : titleMatches.map((x) => x.p.id)) : [];

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!visibleIds.length) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSel((s) => Math.min(s + 1, visibleIds.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSel((s) => Math.max(s - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const id = visibleIds[Math.min(sel, visibleIds.length - 1)];
      if (id) router.push(href.page(id));
    }
  };

  return (
    <ViewContainer>
      <ViewHeader title={tr("Search", "Hledat")} icon={<Search size={22} />} />

      <form
        role="search"
        className="relative"
        onSubmit={(e) => {
          e.preventDefault();
          inputRef.current?.blur();
        }}
      >
        <Search size={20} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-faint" />
        <input
          ref={inputRef}
          type="text"
          inputMode="search"
          enterKeyHint="search"
          autoFocus
          autoComplete="off"
          spellCheck={false}
          className="input h-12 pl-11 pr-11 text-base! md:text-lg!"
          placeholder={tr("Search all pages…", "Hledat ve všech stránkách…")}
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            syncUrl(e.target.value);
            setSel(0);
          }}
          onKeyDown={onKeyDown}
          aria-label={tr("Search all pages", "Hledat ve všech stránkách")}
        />
        {q && (
          <button
            type="button"
            className="icon-btn absolute right-1.5 top-1/2 -translate-y-1/2"
            aria-label={tr("Clear search", "Vymazat hledání")}
            onClick={() => {
              setQ("");
              syncUrl("");
              setSel(0);
              inputRef.current?.focus();
            }}
          >
            {pending ? <LoaderCircle size={18} className="animate-spin" /> : <X size={18} />}
          </button>
        )}
      </form>

      {term ? (
        <div className="mt-4">
          {rows ? (
            <>
              <SectionTitle>
                {rows.length === 0
                  ? tr("No results", "Žádné výsledky")
                  : `${rows.length}${rows.length >= 50 ? "+" : ""} ${plural(rows.length, ["result", "results"], ["výsledek", "výsledky", "výsledků"], false)}`}
              </SectionTitle>
              {result?.error && (
                <p className="mb-3 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">{tr("Search failed:", "Hledání selhalo:")} {result.error}</p>
              )}
              {rows.length === 0 && !result?.error && (
                <p className="px-3 py-6 text-center text-sm text-muted">
                  {tr(`Nothing matches “${term}”. Try fewer or shorter words.`, `Nic neodpovídá „${term}“. Zkuste méně nebo kratší slova.`)}
                </p>
              )}
              <div className="flex flex-col gap-0.5">
                {rows.map((r, i) => {
                  const p = pageById.get(r.id);
                  return (
                    <PageRow
                      key={r.id}
                      href={href.page(r.id)}
                      icon={p?.icon}
                      title={r.title?.trim() || tr("Untitled", "Bez názvu")}
                      breadcrumb={pageCrumb(r.id)}
                      date={relTime(r.updated_at)}
                      snippetHtml={sanitizeSnippet(r.snippet)}
                      active={i === sel}
                    />
                  );
                })}
              </div>
            </>
          ) : (
            <>
              <SectionTitle right={<LoaderCircle size={14} className="animate-spin text-faint" />}>
                {tr("Title matches", "Shody v názvech")}
              </SectionTitle>
              {titleMatches.length === 0 && <p className="px-3 py-4 text-sm text-muted">{tr("Searching…", "Hledám…")}</p>}
              <div className="flex flex-col gap-0.5">
                {titleMatches.map(({ p, m }, i) => (
                  <PageRow
                    key={p.id}
                    href={href.page(p.id)}
                    icon={p.icon}
                    title={<Highlighted text={pageTitle(p)} indices={m.indices} />}
                    breadcrumb={pageCrumb(p.id)}
                    date={relTime(p.updated_at)}
                    active={i === sel}
                  />
                ))}
              </div>
            </>
          )}
        </div>
      ) : (
        <>
          <SectionTitle>
            <span className="inline-flex items-center gap-1.5">
              <Clock size={13} /> {tr("Recent pages", "Nedávné stránky")}
            </span>
          </SectionTitle>
          {recent.length === 0 ? (
            <p className="px-3 py-4 text-sm text-muted">{tr("No pages yet.", "Zatím žádné stránky.")}</p>
          ) : (
            <div className="flex flex-col gap-0.5">
              {recent.map((p) => (
                <PageRow
                  key={p.id}
                  href={href.page(p.id)}
                  icon={p.icon}
                  title={pageTitle(p)}
                  breadcrumb={pageCrumb(p.id)}
                  date={relTime(p.updated_at)}
                />
              ))}
            </div>
          )}

          <SectionTitle>
            <span className="inline-flex items-center gap-1.5">
              <Hash size={13} /> {tr("Tags", "Štítky")}
            </span>
          </SectionTitle>
          {tags.length === 0 ? (
            <p className="px-3 py-2 text-sm text-muted">
              {tr("No tags yet. Type", "Zatím žádné štítky. Napište")} <span className="font-mono text-fg">{tr("#something", "#něco")}</span>{" "}
              {tr("in a page to tag it.", "do stránky a označíte ji štítkem.")}
            </p>
          ) : (
            <TagCloud tags={tags} />
          )}
        </>
      )}
    </ViewContainer>
  );
}
