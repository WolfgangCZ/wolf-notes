"use client";

import clsx from "clsx";
import { Dices, ImageIcon, Map as MapIcon, Music } from "lucide-react";
import Link from "next/link";
import { type CSSProperties, type ReactNode, useEffect, useState } from "react";
import { imageUrl } from "@/lib/images";
import { href } from "@/lib/nav";
import type { JSONContent } from "@/lib/types";
import { tr } from "@/lib/i18n";

/** Read-only renderer for TipTap JSON (used by the history preview). */
export function DocPreview({ doc, className }: { doc: JSONContent | null | undefined; className?: string }) {
  if (!doc) return null;
  const body = doc.type === "doc" ? doc.content : [doc];
  if (!body?.length) return <p className={clsx("text-sm italic text-faint", className)}>{tr("Empty page", "Prázdná stránka")}</p>;
  return <div className={clsx("text-[15px] leading-relaxed text-fg", className)}>{renderNodes(body)}</div>;
}

function renderNodes(nodes: JSONContent[] | undefined): ReactNode {
  return nodes?.map((n, i) => <Node key={i} node={n} />);
}

const str = (v: unknown) => (typeof v === "string" ? v : v == null ? "" : String(v));

function alignStyle(n: JSONContent): CSSProperties | undefined {
  const a = n.attrs?.textAlign;
  return typeof a === "string" && a !== "left" ? { textAlign: a as CSSProperties["textAlign"] } : undefined;
}

function safeHref(url: string): string | undefined {
  const u = url.trim();
  return /^(https?:|mailto:|tel:|\/|#)/i.test(u) ? u : undefined;
}

function Node({ node: n }: { node: JSONContent }): ReactNode {
  const kids = renderNodes(n.content);
  switch (n.type) {
    case "text":
      return renderText(n);
    case "paragraph":
      return (
        <p className="my-1.5 min-h-[1em]" style={alignStyle(n)}>
          {kids}
        </p>
      );
    case "heading": {
      const level = Math.min(Math.max(Number(n.attrs?.level) || 1, 1), 6);
      const cls = ["mt-5 mb-2 text-2xl font-bold", "mt-4 mb-2 text-xl font-semibold", "mt-3 mb-1.5 text-lg font-semibold"][
        Math.min(level - 1, 2)
      ];
      const Tag = `h${level}` as "h1";
      return (
        <Tag className={cls} style={alignStyle(n)}>
          {kids}
        </Tag>
      );
    }
    case "bulletList":
      return <ul className="my-1.5 list-disc pl-6">{kids}</ul>;
    case "orderedList":
      return (
        <ol className="my-1.5 list-decimal pl-6" start={Number(n.attrs?.start) || undefined}>
          {kids}
        </ol>
      );
    case "listItem":
      return <li className="[&>p]:my-0.5">{kids}</li>;
    case "taskList":
      return <ul className="my-1.5 flex flex-col gap-0.5 pl-1">{kids}</ul>;
    case "taskItem":
      return (
        <li className="flex items-start gap-2">
          <input type="checkbox" checked={!!n.attrs?.checked} readOnly disabled className="mt-1.5 accent-accent" />
          <div className={clsx("min-w-0 flex-1 [&>p]:my-0.5", !!n.attrs?.checked && "text-muted line-through")}>{kids}</div>
        </li>
      );
    case "blockquote":
      return <blockquote className="my-2 border-l-4 border-line pl-4 text-muted">{kids}</blockquote>;
    case "codeBlock":
      return (
        <pre className="my-2 overflow-x-auto rounded-lg bg-surface-2 p-3 font-mono text-sm">
          <code>{n.content?.map((c) => c.text ?? "").join("")}</code>
        </pre>
      );
    case "horizontalRule":
      return <hr className="my-4 border-line" />;
    case "hardBreak":
      return <br />;
    case "image":
      return <PreviewImage path={str(n.attrs?.path)} src={str(n.attrs?.src)} alt={str(n.attrs?.alt)} />;
    case "table":
      return (
        <div className="my-2 overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <tbody>{kids}</tbody>
          </table>
        </div>
      );
    case "tableRow":
      return <tr>{kids}</tr>;
    case "tableHeader":
    case "tableCell": {
      const Cell = n.type === "tableHeader" ? "th" : "td";
      return (
        <Cell
          colSpan={Number(n.attrs?.colspan) || undefined}
          rowSpan={Number(n.attrs?.rowspan) || undefined}
          className={clsx(
            "border border-line px-2 py-1 align-top [&>p]:my-0.5",
            n.type === "tableHeader" && "bg-surface-2 text-left font-semibold",
          )}
        >
          {kids}
        </Cell>
      );
    }
    case "pageLink": {
      const id = str(n.attrs?.pageId);
      const label = str(n.attrs?.label) || tr("Untitled", "Bez názvu");
      return id ? (
        <Link href={href.page(id)} className="font-medium text-accent underline-offset-2 hover:underline">
          {label}
        </Link>
      ) : (
        <span className="text-accent">{label}</span>
      );
    }
    case "musicChip":
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2 text-sm text-accent">
          <Music size={13} />
          {str(n.attrs?.label)}
        </span>
      );
    case "diceRoll":
      return (
        <span className="inline-flex items-center gap-1 rounded-md bg-accent-soft px-1.5 font-mono text-sm text-accent">
          <Dices size={13} />
          {str(n.attrs?.formula)}
        </span>
      );
    case "callout":
      return (
        <div className="my-2 rounded-lg border border-line bg-surface-2 px-3 py-2 [&>p]:my-0.5">
          {n.attrs?.icon ? <span className="mr-1.5">{str(n.attrs.icon)}</span> : null}
          {kids}
        </div>
      );
    case "statBlock":
      return <StatBlockPreview attrs={n.attrs ?? {}}>{kids}</StatBlockPreview>;
    case "map": {
      const pins = Array.isArray(n.attrs?.pins) ? (n.attrs.pins as { label?: string }[]) : [];
      return (
        <div className="my-2 rounded-lg border border-line bg-surface-2 px-3 py-2">
          <div className="flex items-center gap-1.5 text-sm font-semibold">
            <MapIcon size={15} className="text-muted" />
            {str(n.attrs?.title) || tr("Map", "Mapa")}
          </div>
          {n.attrs?.kind === "image" && n.attrs?.path ? <PreviewImage path={str(n.attrs.path)} src="" alt={str(n.attrs?.title)} /> : null}
          {pins.length > 0 && <p className="mt-1 text-sm text-muted">📍 {pins.map((p) => p.label || "?").join(" · ")}</p>}
        </div>
      );
    }
    case "mention":
      return <span className="text-accent">@{str(n.attrs?.label ?? n.attrs?.id)}</span>;
    case "doc":
      return <>{kids}</>;
    default:
      if (n.text) return renderText(n);
      return n.content ? <div>{kids}</div> : null;
  }
}

function renderText(n: JSONContent): ReactNode {
  let out: ReactNode = n.text ?? "";
  for (const m of n.marks ?? []) {
    switch (m.type) {
      case "bold":
        out = <strong>{out}</strong>;
        break;
      case "italic":
        out = <em>{out}</em>;
        break;
      case "underline":
        out = <u>{out}</u>;
        break;
      case "strike":
        out = <s>{out}</s>;
        break;
      case "code":
        out = <code className="rounded bg-surface-2 px-1 font-mono text-[0.9em]">{out}</code>;
        break;
      case "subscript":
        out = <sub>{out}</sub>;
        break;
      case "superscript":
        out = <sup>{out}</sup>;
        break;
      case "highlight": {
        const c = str(m.attrs?.color);
        out = (
          <mark className={clsx("rounded-sm px-0.5 text-fg", !c && "bg-accent-soft")} style={c ? { backgroundColor: c } : undefined}>
            {out}
          </mark>
        );
        break;
      }
      case "textStyle": {
        const color = str(m.attrs?.color);
        const font = str(m.attrs?.fontFamily);
        if (color || font) out = <span style={{ color: color || undefined, fontFamily: font || undefined }}>{out}</span>;
        break;
      }
      case "link": {
        const url = safeHref(str(m.attrs?.href));
        out = url ? (
          <a href={url} target="_blank" rel="noopener noreferrer" className="text-accent underline underline-offset-2">
            {out}
          </a>
        ) : (
          out
        );
        break;
      }
    }
  }
  return out;
}

function StatBlockPreview({ attrs, children }: { attrs: Record<string, unknown>; children: ReactNode }) {
  const entries = Object.entries(attrs).filter(([, v]) => (typeof v === "string" && v) || typeof v === "number");
  const name = str(attrs.name ?? attrs.title);
  return (
    <div className="my-2 rounded-lg border border-line bg-surface-2 p-3 text-sm">
      {name && <p className="mb-1 text-base font-bold">{name}</p>}
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
        {entries
          .filter(([k]) => k !== "name" && k !== "title")
          .map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="font-medium text-muted">{k}</dt>
              <dd className="whitespace-pre-wrap">{str(v)}</dd>
            </div>
          ))}
      </dl>
      {children}
    </div>
  );
}

function PreviewImage({ path, src, alt }: { path: string; src: string; alt: string }) {
  const [resolved, setResolved] = useState<{ path: string; url: string | null } | null>(null);
  useEffect(() => {
    if (!path) return;
    let cancelled = false;
    imageUrl(path)
      .then((url) => !cancelled && setResolved({ path, url }))
      .catch(() => !cancelled && setResolved({ path, url: null }));
    return () => {
      cancelled = true;
    };
  }, [path]);

  const url = path ? (resolved?.path === path ? resolved.url : undefined) : safeHref(src) ?? null;
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt={alt} className="my-2 max-h-80 max-w-full rounded-lg border border-line" loading="lazy" />;
  }
  return (
    <span className="my-2 inline-flex items-center gap-1.5 rounded-lg border border-dashed border-line px-3 py-2 text-sm text-faint">
      <ImageIcon size={16} />
      {url === undefined ? tr("Loading image…", "Načítám obrázek…") : tr("[image]", "[obrázek]")}
      {alt && <span className="text-muted">– {alt}</span>}
    </span>
  );
}
