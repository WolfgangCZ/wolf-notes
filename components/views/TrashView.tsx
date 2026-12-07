"use client";

import clsx from "clsx";
import { BookOpen, FileText, Layers, LoaderCircle, RefreshCw, RotateCcw, Swords, Trash2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { confirmAction } from "@/components/ui/Dialog";
import { toast } from "@/components/ui/toast";
import { PAGE_META_COLUMNS, pageTitle, useTree } from "@/lib/store";
import { supabase } from "@/lib/supabase";
import type { Notebook, PageMeta, Section } from "@/lib/types";
import { SectionTitle, ViewContainer, ViewHeader, daysSince, fmtDateTime } from "./view-utils";
import { plural, tr } from "@/lib/i18n";

const RETENTION_DAYS = 30;
const SAME_BATCH_MS = 5000;

interface TrashedEncounter {
  id: string;
  title: string;
  deleted_at: string;
  combatants: unknown[] | null;
}

interface TrashData {
  notebooks: Notebook[];
  sections: Section[];
  pages: PageMeta[];
  encounters: TrashedEncounter[];
}

type Kind = "notebook" | "section" | "page" | "encounter";

const TABLE: Record<Kind, string> = {
  notebook: "notebooks",
  section: "sections",
  page: "pages",
  encounter: "encounters",
};

function check<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data as T;
}

const sameBatch = (a: string | null, b: string | null) =>
  !!a && !!b && Math.abs(new Date(a).getTime() - new Date(b).getTime()) <= SAME_BATCH_MS;

/** Deleted descendants of `root` that were trashed together with it (±5 s). */
function batchDescendants(root: PageMeta, trashed: PageMeta[]): PageMeta[] {
  const out: PageMeta[] = [];
  const ids = new Set([root.id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const p of trashed)
      if (p.parent_id && ids.has(p.parent_id) && !ids.has(p.id) && sameBatch(p.deleted_at, root.deleted_at)) {
        ids.add(p.id);
        out.push(p);
        grew = true;
      }
  }
  return out;
}

async function loadTrash(): Promise<TrashData> {
  const sb = supabase();
  const [nb, sc, pg, en] = await Promise.all([
    sb.from("notebooks").select("*").not("deleted_at", "is", null).order("deleted_at", { ascending: false }),
    sb.from("sections").select("*").not("deleted_at", "is", null).order("deleted_at", { ascending: false }),
    sb.from("pages").select(PAGE_META_COLUMNS).not("deleted_at", "is", null).order("deleted_at", { ascending: false }),
    sb
      .from("encounters")
      .select("id,title,deleted_at,combatants")
      .not("deleted_at", "is", null)
      .order("deleted_at", { ascending: false }),
  ]);
  return {
    notebooks: check(nb) as Notebook[],
    sections: check(sc) as Section[],
    pages: check(pg) as unknown as PageMeta[],
    encounters: check(en) as TrashedEncounter[],
  };
}

export default function TrashView() {
  const liveNotebooks = useTree((s) => s.notebooks);
  const liveSections = useTree((s) => s.sections);
  const [data, setData] = useState<TrashData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    loadTrash()
      .then((d) => {
        if (cancelled) return;
        setData(d);
        setError(null);
      })
      .catch((e: Error) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const reload = useCallback(() => setReloadKey((k) => k + 1), []);

  // Lookup tables for breadcrumbs (live tree + trashed parents).
  const lookup = useMemo(() => {
    const notebooks = new Map<string, Notebook>();
    const sections = new Map<string, Section>();
    for (const n of [...liveNotebooks, ...(data?.notebooks ?? [])]) notebooks.set(n.id, n);
    for (const s of [...liveSections, ...(data?.sections ?? [])]) sections.set(s.id, s);
    return { notebooks, sections };
  }, [liveNotebooks, liveSections, data]);

  // Top-level trashed pages (sub-pages trashed in the same batch are folded into their parent).
  const pageGroups = useMemo(() => {
    if (!data) return [];
    const folded = new Set<string>();
    const groups: { page: PageMeta; children: PageMeta[] }[] = [];
    // Oldest ancestors first so children get folded into them.
    const byDepthHint = [...data.pages].sort((a, b) => (a.parent_id ? 1 : 0) - (b.parent_id ? 1 : 0));
    for (const p of byDepthHint) {
      if (folded.has(p.id)) continue;
      const parent = p.parent_id ? data.pages.find((x) => x.id === p.parent_id) : undefined;
      if (parent && sameBatch(parent.deleted_at, p.deleted_at)) continue; // handled by its parent
      const children = batchDescendants(p, data.pages);
      children.forEach((c) => folded.add(c.id));
      groups.push({ page: p, children });
    }
    return groups.sort((a, b) => (b.page.deleted_at ?? "").localeCompare(a.page.deleted_at ?? ""));
  }, [data]);

  const total = data
    ? data.notebooks.length + data.sections.length + pageGroups.length + data.encounters.length
    : 0;

  const run = async (key: string, fn: () => Promise<void>, ok?: string) => {
    setBusy(key);
    try {
      await fn();
      if (ok) toast(ok, "success");
    } catch (e) {
      toast((e as Error).message || tr("Something went wrong", "Něco se pokazilo"), "error");
    } finally {
      setBusy(null);
      reload();
    }
  };

  const undelete = async (kind: Kind, ids: string[], extra: Record<string, unknown> = {}) => {
    if (!ids.length) return;
    check(
      await supabase()
        .from(TABLE[kind])
        .update({ deleted_at: null, ...extra })
        .in("id", ids),
    );
  };

  /** Restore a section's notebook if that is in the trash. */
  const restoreNotebookOf = async (sectionId: string) => {
    const sec = lookup.sections.get(sectionId);
    if (sec?.deleted_at) await undelete("section", [sec.id]);
    if (sec && data?.notebooks.some((n) => n.id === sec.notebook_id)) await undelete("notebook", [sec.notebook_id]);
  };

  const restore = (kind: Kind, id: string) =>
    run(
      `restore:${id}`,
      async () => {
        if (!data) return;
        if (kind === "notebook") await undelete("notebook", [id]);
        else if (kind === "section") {
          await undelete("section", [id]);
          const sec = data.sections.find((s) => s.id === id);
          if (sec && data.notebooks.some((n) => n.id === sec.notebook_id)) await undelete("notebook", [sec.notebook_id]);
        } else if (kind === "page") {
          const page = data.pages.find((p) => p.id === id);
          if (!page) return;
          await restoreNotebookOf(page.section_id);
          // If the parent page stays in the trash, move the page to the section's top level.
          const parentTrashed = !!page.parent_id && data.pages.some((p) => p.id === page.parent_id);
          await undelete("page", [page.id], parentTrashed ? { parent_id: null } : {});
          await undelete(
            "page",
            batchDescendants(page, data.pages).map((p) => p.id),
          );
        } else await undelete("encounter", [id]);
        await useTree.getState().loadTree();
      },
      tr("Restored", "Obnoveno"),
    );

  const deleteForever = async (kind: Kind, id: string, label: string) => {
    const ok = await confirmAction(tr(`Delete “${label}” forever?`, `Smazat „${label}“ natrvalo?`), {
      message:
        kind === "notebook"
          ? tr(
              "The notebook with all its sections and pages will be permanently deleted. This cannot be undone.",
              "Sešit se všemi oddíly a stránkami bude trvale smazán. Tuto akci nelze vrátit.",
            )
          : kind === "section"
            ? tr(
                "The section with all its pages will be permanently deleted. This cannot be undone.",
                "Oddíl se všemi stránkami bude trvale smazán. Tuto akci nelze vrátit.",
              )
            : tr("This cannot be undone.", "Tuto akci nelze vrátit."),
      okLabel: tr("Delete forever", "Smazat natrvalo"),
      danger: true,
    });
    if (!ok) return;
    await run(
      `delete:${id}`,
      async () => {
        let ids = [id];
        if (kind === "page" && data) {
          const page = data.pages.find((p) => p.id === id);
          if (page) ids = [id, ...batchDescendants(page, data.pages).map((p) => p.id)];
        }
        check(await supabase().from(TABLE[kind]).delete().in("id", ids));
      },
      tr("Deleted forever", "Natrvalo smazáno"),
    );
  };

  const emptyTrash = async () => {
    const ok = await confirmAction(tr("Empty trash?", "Vysypat koš?"), {
      message: tr(
        `All ${total} item${total === 1 ? "" : "s"} in the trash will be permanently deleted. This cannot be undone.`,
        `Všechny položky v koši (${total}) budou trvale smazány. Tuto akci nelze vrátit.`,
      ),
      okLabel: tr("Empty trash", "Vysypat koš"),
      danger: true,
    });
    if (!ok) return;
    await run(
      "empty",
      async () => {
        const sb = supabase();
        // Children first, so nothing is left dangling if a later step fails.
        for (const t of ["encounters", "pages", "sections", "notebooks"])
          check(await sb.from(t).delete().not("deleted_at", "is", null));
      },
      tr("Trash emptied", "Koš vysypán"),
    );
  };

  const notebookTitle = (id: string | undefined) => (id && lookup.notebooks.get(id)?.title) || tr("Unknown notebook", "Neznámý sešit");
  const sectionCrumb = (sectionId: string) => {
    const s = lookup.sections.get(sectionId);
    return s ? `${notebookTitle(s.notebook_id)} › ${s.title}` : tr("Unknown section", "Neznámý oddíl");
  };

  return (
    <ViewContainer>
      <ViewHeader
        title={tr("Trash", "Koš")}
        icon={<Trash2 size={22} />}
        subtitle={tr(
          `Items are permanently deleted ${RETENTION_DAYS} days after being moved here.`,
          `Položky se trvale smažou ${RETENTION_DAYS} dní po přesunutí sem.`,
        )}
        actions={
          <>
            <button className="icon-btn" onClick={reload} aria-label={tr("Refresh", "Obnovit")} title={tr("Refresh", "Obnovit")}>
              <RefreshCw size={18} />
            </button>
            <button className="btn-outline text-danger" disabled={!total || busy !== null} onClick={emptyTrash}>
              {busy === "empty" ? <LoaderCircle size={16} className="animate-spin" /> : <Trash2 size={16} />}
              {tr("Empty trash", "Vysypat koš")}
            </button>
          </>
        }
      />

      {error && <p className="mb-4 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">{tr("Could not load trash:", "Koš se nepodařilo načíst:")} {error}</p>}

      {!data && !error && (
        <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted">
          <LoaderCircle size={18} className="animate-spin" /> {tr("Loading…", "Načítání…")}
        </div>
      )}

      {data && total === 0 && (
        <div className="card flex flex-col items-center gap-2 px-4 py-12 text-center">
          <Trash2 size={32} className="text-faint" />
          <p className="font-medium text-fg">{tr("Trash is empty", "Koš je prázdný")}</p>
          <p className="text-sm text-muted">
            {tr(
              "Deleted notebooks, sections, pages and encounters show up here.",
              "Zde se zobrazí smazané sešity, oddíly, stránky a střetnutí.",
            )}
          </p>
        </div>
      )}

      {data && data.notebooks.length > 0 && (
        <Group title={tr("Notebooks", "Sešity")} count={data.notebooks.length}>
          {data.notebooks.map((n) => (
            <TrashRow
              key={n.id}
              icon={<BookOpen size={18} />}
              title={n.title || tr("Untitled notebook", "Sešit bez názvu")}
              detail={plural(
                liveSections.filter((s) => s.notebook_id === n.id).length +
                  data.sections.filter((s) => s.notebook_id === n.id).length,
                ["section", "sections"],
                ["oddíl", "oddíly", "oddílů"],
              )}
              deletedAt={n.deleted_at!}
              busy={busy}
              id={n.id}
              onRestore={() => restore("notebook", n.id)}
              onDelete={() => deleteForever("notebook", n.id, n.title || tr("Untitled notebook", "Sešit bez názvu"))}
            />
          ))}
        </Group>
      )}

      {data && data.sections.length > 0 && (
        <Group title={tr("Sections", "Oddíly")} count={data.sections.length}>
          {data.sections.map((s) => {
            const nbTrashed = data.notebooks.some((n) => n.id === s.notebook_id);
            return (
              <TrashRow
                key={s.id}
                icon={<Layers size={18} />}
                title={s.title || tr("Untitled section", "Oddíl bez názvu")}
                detail={tr(
                  `in ${notebookTitle(s.notebook_id)}${nbTrashed ? " (also in trash – restored with it)" : ""}`,
                  `v sešitu ${notebookTitle(s.notebook_id)}${nbTrashed ? " (také v koši – obnoví se s ním)" : ""}`,
                )}
                deletedAt={s.deleted_at!}
                busy={busy}
                id={s.id}
                onRestore={() => restore("section", s.id)}
                onDelete={() => deleteForever("section", s.id, s.title || tr("Untitled section", "Oddíl bez názvu"))}
              />
            );
          })}
        </Group>
      )}

      {data && pageGroups.length > 0 && (
        <Group title={tr("Pages", "Stránky")} count={pageGroups.length}>
          {pageGroups.map(({ page, children }) => {
            const sec = lookup.sections.get(page.section_id);
            const parentTrashed = sec?.deleted_at || (sec && data.notebooks.some((n) => n.id === sec.notebook_id));
            return (
              <TrashRow
                key={page.id}
                icon={page.icon ? <span className="text-base leading-none">{page.icon}</span> : <FileText size={18} />}
                title={pageTitle(page)}
                detail={
                  `${sectionCrumb(page.section_id)}` +
                  (children.length
                    ? tr(
                        ` · +${children.length} sub-page${children.length === 1 ? "" : "s"}`,
                        ` · +${plural(children.length, ["", ""], ["podstránka", "podstránky", "podstránek"])}`,
                      )
                    : "") +
                  (parentTrashed ? tr(" · section/notebook restored too", " · obnoví se i oddíl/sešit") : "")
                }
                deletedAt={page.deleted_at!}
                busy={busy}
                id={page.id}
                onRestore={() => restore("page", page.id)}
                onDelete={() => deleteForever("page", page.id, pageTitle(page))}
              />
            );
          })}
        </Group>
      )}

      {data && data.encounters.length > 0 && (
        <Group title={tr("Encounters", "Střetnutí")} count={data.encounters.length}>
          {data.encounters.map((e) => (
            <TrashRow
              key={e.id}
              icon={<Swords size={18} />}
              title={e.title || tr("Encounter", "Střetnutí")}
              detail={plural(
                Array.isArray(e.combatants) ? e.combatants.length : 0,
                ["combatant", "combatants"],
                ["bojovník", "bojovníci", "bojovníků"],
              )}
              deletedAt={e.deleted_at}
              busy={busy}
              id={e.id}
              onRestore={() => restore("encounter", e.id)}
              onDelete={() => deleteForever("encounter", e.id, e.title || tr("Encounter", "Střetnutí"))}
            />
          ))}
        </Group>
      )}
    </ViewContainer>
  );
}

function Group({ title, count, children }: { title: string; count: number; children: React.ReactNode }) {
  return (
    <section>
      <SectionTitle right={<span className="chip">{count}</span>}>{title}</SectionTitle>
      <div className="card divide-y divide-line overflow-hidden">{children}</div>
    </section>
  );
}

function TrashRow({
  id,
  icon,
  title,
  detail,
  deletedAt,
  busy,
  onRestore,
  onDelete,
}: {
  id: string;
  icon: React.ReactNode;
  title: string;
  detail?: string;
  deletedAt: string;
  busy: string | null;
  onRestore: () => void;
  onDelete: () => void;
}) {
  const ago = daysSince(deletedAt);
  const left = Math.max(0, RETENTION_DAYS - ago);
  const restoring = busy === `restore:${id}`;
  const deleting = busy === `delete:${id}`;
  return (
    <div className="flex flex-col gap-2 px-3 py-3 sm:flex-row sm:items-center sm:gap-3">
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center text-muted">{icon}</span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium text-fg">{title}</p>
          {detail && <p className="truncate text-xs text-muted">{detail}</p>}
          <p className="mt-0.5 text-xs text-faint" title={fmtDateTime(deletedAt)}>
            {tr(
              `Deleted ${ago === 0 ? "today" : ago === 1 ? "yesterday" : `${ago} days ago`}`,
              `Smazáno ${ago === 0 ? "dnes" : ago === 1 ? "včera" : `před ${ago} dny`}`,
            )}{" "}
            ·{" "}
            <span className={clsx(left <= 3 && "text-danger")}>
              {left === 0
                ? tr("purged tonight", "odstraní se dnes v noci")
                : tr(
                    `purged in ${left} day${left === 1 ? "" : "s"}`,
                    `odstraní se za ${plural(left, ["day", "days"], ["den", "dny", "dní"])}`,
                  )}
            </span>
          </p>
        </div>
      </div>
      <div className="flex shrink-0 gap-2 pl-8 sm:pl-0">
        <button className="btn-outline" disabled={busy !== null} onClick={onRestore}>
          {restoring ? <LoaderCircle size={16} className="animate-spin" /> : <RotateCcw size={16} />}
          {tr("Restore", "Obnovit")}
        </button>
        <button className="btn-ghost text-danger" disabled={busy !== null} onClick={onDelete} aria-label={tr(`Delete ${title} forever`, `Smazat ${title} natrvalo`)}>
          {deleting ? <LoaderCircle size={16} className="animate-spin" /> : <Trash2 size={16} />}
          <span className="hidden sm:inline">{tr("Delete forever", "Smazat natrvalo")}</span>
          <span className="sm:hidden">{tr("Delete", "Smazat")}</span>
        </button>
      </div>
    </div>
  );
}
