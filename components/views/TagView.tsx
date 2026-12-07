"use client";

import { Hash, Search } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import { href } from "@/lib/nav";
import { pageTitle, useTree } from "@/lib/store";
import {
  PageRow,
  SectionTitle,
  TagCloud,
  ViewContainer,
  ViewHeader,
  fmtDate,
  pageCrumb,
  relTime,
  tagCounts,
  useLivePages,
} from "./view-utils";
import { plural, tr } from "@/lib/i18n";

export default function TagView({ tag }: { tag: string }) {
  const pages = useLivePages();
  const loaded = useTree((s) => s.loaded);
  const norm = tag.replace(/^#/, "").toLowerCase();

  const tagged = useMemo(
    () =>
      pages
        .filter((p) => (p.tags ?? []).some((t) => t.toLowerCase() === norm))
        .sort((a, b) => b.updated_at.localeCompare(a.updated_at)),
    [pages, norm],
  );
  const related = useMemo(() => tagCounts(tagged).filter((t) => t.tag !== norm), [tagged, norm]);
  const others = useMemo(() => {
    const rel = new Set(related.map((t) => t.tag));
    return tagCounts(pages).filter((t) => t.tag !== norm && !rel.has(t.tag));
  }, [pages, related, norm]);

  return (
    <ViewContainer>
      <ViewHeader
        icon={<Hash size={22} />}
        title={norm}
        subtitle={loaded ? plural(tagged.length, ["page", "pages"], ["stránka", "stránky", "stránek"]) : tr("Loading…", "Načítání…")}
        actions={
          <Link href={`${href.search()}?q=${encodeURIComponent(norm)}`} className="btn-outline">
            <Search size={16} /> {tr("Search text", "Hledat v textu")}
          </Link>
        }
      />

      {loaded && tagged.length === 0 ? (
        <div className="card px-4 py-8 text-center text-sm text-muted">
          {tr("No pages are tagged", "Žádná stránka nemá štítek")} <span className="font-medium text-fg">#{norm}</span>.
        </div>
      ) : (
        <div className="flex flex-col gap-0.5">
          {tagged.map((p) => (
            <PageRow
              key={p.id}
              href={href.page(p.id)}
              icon={p.icon}
              title={pageTitle(p)}
              breadcrumb={pageCrumb(p.id)}
              date={relTime(p.updated_at) || fmtDate(p.updated_at)}
            />
          ))}
        </div>
      )}

      {related.length > 0 && (
        <>
          <SectionTitle>{tr("Used together", "Používané společně")}</SectionTitle>
          <TagCloud tags={related} />
        </>
      )}
      {others.length > 0 && (
        <>
          <SectionTitle>{tr("Other tags", "Další štítky")}</SectionTitle>
          <TagCloud tags={others} />
        </>
      )}
    </ViewContainer>
  );
}
