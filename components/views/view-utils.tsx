"use client";

import clsx from "clsx";
import { FileText } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useMemo } from "react";
import { href } from "@/lib/nav";
import { pagePath, pageTitle, useTree } from "@/lib/store";
import type { PageMeta } from "@/lib/types";
import { getLang, locale, tr } from "@/lib/i18n";

/** Standard page wrapper for secondary views (the main column already scrolls). */
export function ViewContainer({ children }: { children: ReactNode }) {
  return <div className="mx-auto w-full max-w-3xl px-4 pb-24 pt-4 md:px-8 md:pt-8">{children}</div>;
}

/**
 * Simple header row: icon + title (+ subtitle) on the left, actions on the right.
 * Below `lg` the shell's top bar already shows the title, so only subtitle + actions are rendered there.
 */
export function ViewHeader({
  title,
  icon,
  subtitle,
  actions,
}: {
  title: ReactNode;
  icon?: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className={clsx("mb-5 flex flex-wrap items-center gap-x-3 gap-y-2", !subtitle && !actions && "hidden lg:flex")}>
      <div className="flex min-w-0 flex-1 items-center gap-2.5">
        {icon && <span className="hidden shrink-0 text-accent lg:inline">{icon}</span>}
        <div className="min-w-0">
          <h1 className="hidden truncate text-2xl font-semibold text-fg lg:block">{title}</h1>
          {subtitle && <p className="text-sm text-muted lg:truncate">{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-2 mt-6 flex items-center gap-2">
      <h2 className="flex-1 text-xs font-semibold uppercase tracking-wide text-muted">{children}</h2>
      {right}
    </div>
  );
}

// ------------------------------------------------------------------ dates

const DAY = 24 * 60 * 60 * 1000;
const rtf = () => (typeof Intl !== "undefined" ? new Intl.RelativeTimeFormat(getLang(), { numeric: "auto" }) : null);

/** "just now", "5 minutes ago", "yesterday", "3 days ago", then a plain date. */
export function relTime(iso: string | null | undefined): string {
  if (!iso) return "";
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return "";
  const diff = t - Date.now();
  const abs = Math.abs(diff);
  if (abs < 45 * 1000) return tr("just now", "právě teď");
  const fmt = rtf();
  if (!fmt) return fmtDate(iso);
  if (abs < 60 * 60 * 1000) return fmt.format(Math.round(diff / 60000), "minute");
  if (abs < DAY) return fmt.format(Math.round(diff / 3600000), "hour");
  if (abs < 7 * DAY) return fmt.format(Math.round(diff / DAY), "day");
  return fmtDate(iso);
}

export function fmtDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString(locale(), { day: "numeric", month: "short", ...(sameYear ? {} : { year: "numeric" }) });
}

export function fmtDateTime(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString(locale(), {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Whole days elapsed since `iso`. */
export function daysSince(iso: string): number {
  return Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / DAY));
}

// ------------------------------------------------------------------ text helpers

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** ts_headline output: escape everything, then re-allow only <mark> / </mark>. */
export function sanitizeSnippet(html: string | null | undefined): string {
  if (!html) return "";
  return escapeHtml(html).replace(/&lt;(\/?)mark&gt;/g, "<$1mark>");
}

export interface FuzzyMatch {
  score: number;
  /** Indices of matched characters in the candidate. */
  indices: number[];
}

/**
 * Fuzzy subsequence match (case-insensitive). Returns null when `query` is not a subsequence of `text`.
 * Rewards consecutive runs, word starts and an early first match; penalises long candidates.
 */
export function fuzzyScore(query: string, text: string): FuzzyMatch | null {
  const q = query.toLowerCase().replace(/\s+/g, "");
  if (!q) return { score: 0, indices: [] };
  const t = text.toLowerCase();
  // Exact substring gets a strong bonus.
  const sub = t.indexOf(query.toLowerCase().trim());
  const indices: number[] = [];
  let score = 0;
  let ti = 0;
  let prev = -2;
  for (const ch of q) {
    const found = t.indexOf(ch, ti);
    if (found < 0) return null;
    const wordStart = found === 0 || /[\s\-_./›(]/.test(t[found - 1]);
    score += 1;
    if (found === prev + 1) score += 3;
    if (wordStart) score += 2;
    indices.push(found);
    prev = found;
    ti = found + 1;
  }
  if (sub >= 0) {
    score += 6 + (sub === 0 ? 6 : 0);
    // Prefer the contiguous indices for highlighting.
    const len = query.trim().length;
    indices.splice(0, indices.length, ...Array.from({ length: len }, (_, i) => sub + i));
  }
  score -= indices[0] * 0.15;
  score -= t.length * 0.02;
  return { score, indices };
}

/** Render `text` with the given character indices wrapped in <mark>. */
export function Highlighted({ text, indices }: { text: string; indices: number[] }) {
  if (!indices.length) return <>{text}</>;
  const set = new Set(indices);
  const out: ReactNode[] = [];
  let buf = "";
  let inMark = false;
  const flush = (key: number) => {
    if (!buf) return;
    out.push(
      inMark ? (
        <mark key={key} className="rounded-sm bg-accent/20 text-fg">
          {buf}
        </mark>
      ) : (
        <span key={key}>{buf}</span>
      ),
    );
    buf = "";
  };
  for (let i = 0; i < text.length; i++) {
    const m = set.has(i);
    if (m !== inMark) {
      flush(i);
      inMark = m;
    }
    buf += text[i];
  }
  flush(text.length);
  return <>{out}</>;
}

// ------------------------------------------------------------------ tree helpers

export function recentPages(pages: PageMeta[], n: number): PageMeta[] {
  return [...pages].sort((a, b) => b.updated_at.localeCompare(a.updated_at)).slice(0, n);
}

/** All tags with page counts, most used first. */
export function tagCounts(pages: PageMeta[]): { tag: string; count: number }[] {
  const m = new Map<string, number>();
  for (const p of pages) for (const t of p.tags ?? []) m.set(t, (m.get(t) ?? 0) + 1);
  return [...m.entries()]
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}

/** Tailwind classes for <mark> inside dangerouslySetInnerHTML snippets. */
export const MARK_CLASSES = "[&_mark]:rounded-sm [&_mark]:bg-accent/20 [&_mark]:text-fg";

/** Tappable page row: icon, title, breadcrumb, optional snippet + date. */
export function PageRow({
  href: to,
  icon,
  title,
  breadcrumb,
  date,
  snippetHtml,
  active,
  onNavigate,
}: {
  href: string;
  icon?: string | null;
  title: ReactNode;
  breadcrumb?: string;
  date?: string;
  snippetHtml?: string;
  active?: boolean;
  onNavigate?: () => void;
}) {
  return (
    <Link
      href={to}
      onClick={onNavigate}
      className={clsx(
        "flex min-h-12 items-start gap-3 rounded-xl px-3 py-2.5 transition-colors hover:bg-surface-2 active:bg-surface-3",
        active && "bg-surface-2",
      )}
    >
      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center text-muted">
        {icon ? <span className="text-base leading-none">{icon}</span> : <FileText size={17} />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-2">
          <span className="min-w-0 flex-1 truncate font-medium text-fg">{title}</span>
          {date && <span className="shrink-0 text-xs text-faint">{date}</span>}
        </span>
        {breadcrumb && <span className="block truncate text-xs text-muted">{breadcrumb}</span>}
        {snippetHtml && (
          <span
            className={clsx("mt-1 line-clamp-2 block text-sm text-muted", MARK_CLASSES)}
            dangerouslySetInnerHTML={{ __html: snippetHtml }}
          />
        )}
      </span>
    </Link>
  );
}

/** "Notebook › Section (› Parent page)" breadcrumb. */
export function pageCrumb(id: string): string {
  const base = pagePath(id);
  const { pages } = useTree.getState();
  const p = pages.find((x) => x.id === id);
  const parent = p?.parent_id ? pages.find((x) => x.id === p.parent_id) : undefined;
  return parent ? `${base} › ${pageTitle(parent)}` : base;
}

/** Window event used to push a new query into an already mounted SearchView. */
export const SEARCH_EVENT = "wolf:search";

/** Tag chips linking to the tag view. */
export function TagCloud({ tags, current }: { tags: { tag: string; count: number }[]; current?: string }) {
  return (
    <div className="flex flex-wrap gap-2">
      {tags.map(({ tag, count }) => (
        <Link
          key={tag}
          href={href.tag(tag)}
          className={clsx(
            "inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-sm transition-colors",
            tag === current
              ? "border-accent bg-accent-soft text-accent"
              : "border-line bg-surface text-fg hover:bg-surface-2 active:bg-surface-3",
          )}
        >
          <span className="text-accent">#</span>
          {tag}
          <span className="text-xs text-faint">{count}</span>
        </Link>
      ))}
    </div>
  );
}

/**
 * Pages whose section and notebook are live. The tree can still contain pages/sections of a trashed
 * notebook or section (only the trashed row itself gets deleted_at), so views listing pages use this.
 */
export function useLivePages(): PageMeta[] {
  const pages = useTree((s) => s.pages);
  const sections = useTree((s) => s.sections);
  const notebooks = useTree((s) => s.notebooks);
  return useMemo(() => {
    const nb = new Set(notebooks.map((n) => n.id));
    const sec = new Set(sections.filter((s) => nb.has(s.notebook_id)).map((s) => s.id));
    return pages.filter((p) => sec.has(p.section_id));
  }, [pages, sections, notebooks]);
}
