"use client";

import clsx from "clsx";
import {
  ArrowDown,
  ArrowUp,
  ChevronRight,
  CornerDownRight,
  CornerUpLeft,
  FilePlus2,
  FileText,
  FolderInput,
  LayoutTemplate,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Trash2,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { getTemplates } from "@/lib/templates";
import { href } from "@/lib/nav";
import { pageTitle, useTree } from "@/lib/store";
import type { PageMeta } from "@/lib/types";
import { Dialog, confirmAction, promptText } from "@/components/ui/Dialog";
import { Menu, type MenuEntry } from "@/components/ui/Menu";
import { toast } from "@/components/ui/toast";
import { colorFor, moveInList, relTime } from "./colors";
import { markJustCreated } from "./justCreated";
import { tr } from "@/lib/i18n";

export function useCreatePage() {
  const router = useRouter();
  return async (sectionId: string, opts: { parentId?: string | null; templateId?: string } = {}) => {
    // Don't leave focus on the "+" button: a typed space/Enter would create another page.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    try {
      const t = opts.templateId ? getTemplates().find((x) => x.id === opts.templateId) : undefined;
      const page = await useTree.getState().createPage(sectionId, {
        parentId: opts.parentId ?? null,
        title: t && t.id !== "blank" ? t.title : "",
        content: t?.content,
      });
      markJustCreated(page.id);
      router.push(href.page(page.id));
      return page;
    } catch (e) {
      toast((e as Error).message, "error");
      return null;
    }
  };
}

export function TemplatePicker({
  open,
  onClose,
  onPick,
}: {
  open: boolean;
  onClose: () => void;
  onPick: (templateId: string) => void;
}) {
  return (
    <Dialog open={open} onClose={onClose} title={tr("New page from template", "Nová stránka ze šablony")} wide>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {getTemplates().map((t) => (
          <button
            key={t.id}
            onClick={() => {
              onClose();
              onPick(t.id);
            }}
            className="flex items-start gap-3 rounded-xl border border-line p-3 text-left hover:border-accent hover:bg-accent-soft"
          >
            <LayoutTemplate size={18} className="mt-0.5 shrink-0 text-accent" />
            <span>
              <span className="block text-sm font-medium">{t.name}</span>
              <span className="block text-xs text-muted">{t.description}</span>
            </span>
          </button>
        ))}
      </div>
    </Dialog>
  );
}

export default function PageList({
  sectionId,
  activePageId,
  onNavigate,
  className,
}: {
  sectionId: string;
  activePageId: string | null;
  onNavigate?: () => void;
  className?: string;
}) {
  const router = useRouter();
  const section = useTree((s) => s.sections.find((x) => x.id === sectionId));
  const notebook = useTree((s) => s.notebooks.find((x) => x.id === section?.notebook_id));
  const allPages = useTree((s) => s.pages);
  const sections = useTree((s) => s.sections);
  const createPage = useCreatePage();
  const [templatesFor, setTemplatesFor] = useState<{ parentId: string | null } | null>(null);
  const [moveTarget, setMoveTarget] = useState<PageMeta | null>(null);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());

  const pages = useMemo(() => allPages.filter((p) => p.section_id === sectionId), [allPages, sectionId]);
  const { roots, children } = useMemo(() => {
    const ids = new Set(pages.map((p) => p.id));
    const children = new Map<string, PageMeta[]>();
    const roots: PageMeta[] = [];
    for (const p of pages) {
      if (p.parent_id && ids.has(p.parent_id)) {
        const arr = children.get(p.parent_id) ?? [];
        arr.push(p);
        children.set(p.parent_id, arr);
      } else roots.push(p);
    }
    const sort = (a: PageMeta, b: PageMeta) => Number(b.pinned) - Number(a.pinned) || a.position - b.position;
    roots.sort(sort);
    children.forEach((arr) => arr.sort(sort));
    return { roots, children };
  }, [pages]);

  if (!section) return null;

  const update = (id: string, patch: Partial<PageMeta>) =>
    useTree.getState().updatePageMeta(id, patch).catch((e) => toast((e as Error).message, "error"));

  const siblingsOf = (p: PageMeta) => (p.parent_id && children.has(p.parent_id) ? children.get(p.parent_id)! : roots);

  const menuFor = (p: PageMeta): MenuEntry[] => {
    const sibs = siblingsOf(p);
    const i = sibs.findIndex((x) => x.id === p.id);
    const prev = i > 0 ? sibs[i - 1] : null;
    const parent = p.parent_id ? pages.find((x) => x.id === p.parent_id) : null;
    return [
      { label: tr("Add sub-page", "Přidat podstránku"), icon: <FilePlus2 />, onSelect: () => createPage(sectionId, { parentId: p.id }) },
      { label: p.pinned ? tr("Unpin", "Odepnout") : tr("Pin to top", "Připnout nahoru"), icon: p.pinned ? <PinOff /> : <Pin />, onSelect: () => update(p.id, { pinned: !p.pinned }) },
      { label: tr("Move up", "Posunout nahoru"), icon: <ArrowUp />, disabled: i <= 0, onSelect: () => moveInList(sibs, p.id, -1, (id, patch) => update(id, patch)) },
      { label: tr("Move down", "Posunout dolů"), icon: <ArrowDown />, disabled: i >= sibs.length - 1, onSelect: () => moveInList(sibs, p.id, 1, (id, patch) => update(id, patch)) },
      {
        label: prev
          ? tr(`Make sub-page of “${pageTitle(prev)}”`, `Udělat podstránkou „${pageTitle(prev)}“`)
          : tr("Make sub-page", "Udělat podstránkou"),
        icon: <CornerDownRight />,
        disabled: !prev,
        onSelect: () => prev && update(p.id, { parent_id: prev.id, position: (children.get(prev.id)?.length ?? 0) + 1 }),
      },
      {
        label: tr("Move out of sub-pages", "Vyjmout z podstránek"),
        icon: <CornerUpLeft />,
        hidden: !parent,
        onSelect: () => parent && update(p.id, { parent_id: parent.parent_id, position: parent.position + 0.5 }),
      },
      { label: tr("Move to section…", "Přesunout do oddílu…"), icon: <FolderInput />, onSelect: () => setMoveTarget(p) },
      "separator",
      {
        label: tr("Delete page", "Smazat stránku"),
        icon: <Trash2 />,
        danger: true,
        onSelect: async () => {
          const subs = children.get(p.id)?.length ?? 0;
          if (
            await confirmAction(tr(`Delete “${pageTitle(p)}”?`, `Smazat „${pageTitle(p)}“?`), {
              message: tr(
                `${subs ? `Its ${subs} sub-page(s) will be deleted too. ` : ""}You can restore it from the trash for 30 days.`,
                `${subs ? `Smažou se i její podstránky (${subs}). ` : ""}Po dobu 30 dnů ji můžete obnovit z koše.`,
              ),
              okLabel: tr("Delete", "Smazat"),
              danger: true,
            })
          ) {
            await useTree.getState().trashPage(p.id).catch((e) => toast(e.message, "error"));
            if (activePageId === p.id) router.push(href.section(sectionId));
          }
        },
      },
    ];
  };

  const renderRow = (p: PageMeta, depth: number): React.ReactNode => {
    const kids = children.get(p.id);
    const isCollapsed = collapsed.has(p.id);
    const active = p.id === activePageId;
    return (
      <div key={p.id}>
        <div
          className={clsx(
            "group flex items-center rounded-lg pr-1",
            active ? "bg-accent-soft" : "hover:bg-surface-2",
          )}
          style={{ paddingLeft: depth * 14 }}
        >
          {kids ? (
            <button
              className="flex h-11 w-6 shrink-0 items-center justify-center text-faint lg:h-10"
              onClick={() => {
                const n = new Set(collapsed);
                if (n.has(p.id)) n.delete(p.id);
                else n.add(p.id);
                setCollapsed(n);
              }}
              aria-label={tr("Toggle sub-pages", "Sbalit/rozbalit podstránky")}
            >
              <ChevronRight size={14} className={clsx("transition-transform", !isCollapsed && "rotate-90")} />
            </button>
          ) : (
            <span className="w-6 shrink-0" />
          )}
          <button
            className="flex min-w-0 flex-1 flex-col items-start py-2 text-left"
            onClick={() => {
              router.push(href.page(p.id));
              onNavigate?.();
            }}
          >
            <span className={clsx("flex w-full items-center gap-1.5 truncate text-sm", active ? "font-semibold text-accent" : "text-fg", !p.title && "italic text-muted")}>
              {p.pinned && <Pin size={12} className="shrink-0 text-faint" />}
              <span className="truncate">{pageTitle(p)}</span>
            </span>
            <span className="text-xs text-faint">{relTime(p.updated_at)}</span>
          </button>
          <Menu items={menuFor(p)} className="size-9 shrink-0 lg:pointer-fine:size-8 lg:pointer-fine:opacity-0 lg:pointer-fine:group-hover:opacity-100 lg:pointer-fine:focus:opacity-100" />
        </div>
        {kids && !isCollapsed && kids.map((k) => renderRow(k, depth + 1))}
      </div>
    );
  };

  return (
    <div className={clsx("flex h-full flex-col", className)}>
      <div className="flex items-center gap-2 px-3 pt-3 pb-2">
        <span className="h-5 w-1.5 shrink-0 rounded-full" style={{ background: colorFor(section.color, colorFor(notebook?.color, "#8b5cf6")) }} />
        <button
          type="button"
          className="group/title -my-1 min-w-0 flex-1 rounded-lg px-1 py-1 text-left hover:bg-surface-2"
          title={tr("Rename section", "Přejmenovat oddíl")}
          onClick={async () => {
            const t = await promptText(tr("Rename section", "Přejmenovat oddíl"), section.title);
            if (t && t !== section.title) useTree.getState().updateSection(section.id, { title: t }).catch((e) => toast((e as Error).message, "error"));
          }}
        >
          <div className="truncate text-xs text-muted">{notebook?.title}</div>
          <div className="flex items-center gap-1.5 font-semibold">
            <span className="truncate">{section.title}</span>
            <Pencil size={13} className="shrink-0 text-faint group-hover/title:text-muted" />
          </div>
        </button>
        <button className="icon-btn" title={tr("New page from template", "Nová stránka ze šablony")} aria-label={tr("New page from template", "Nová stránka ze šablony")} onClick={() => setTemplatesFor({ parentId: null })}>
          <LayoutTemplate size={18} />
        </button>
        <button className="icon-btn bg-accent text-accent-fg hover:bg-accent hover:text-accent-fg hover:opacity-90" title={tr("New page", "Nová stránka")} aria-label={tr("New page", "Nová stránka")} onClick={() => createPage(sectionId)}>
          <Plus size={18} />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-24 md:pb-4">
        {roots.length === 0 ? (
          <div className="px-3 py-8 text-center text-sm text-muted">
            <FileText className="mx-auto mb-2 text-faint" />
            {tr("No pages yet.", "Zatím žádné stránky.")}
            <div className="mt-3 flex flex-col gap-2">
              <button className="btn-primary" onClick={() => createPage(sectionId)}>
                <Plus size={16} /> {tr("New page", "Nová stránka")}
              </button>
              <button className="btn-outline" onClick={() => setTemplatesFor({ parentId: null })}>
                <LayoutTemplate size={16} /> {tr("From template", "Ze šablony")}
              </button>
            </div>
          </div>
        ) : (
          roots.map((p) => renderRow(p, 0))
        )}
      </div>

      <TemplatePicker
        open={!!templatesFor}
        onClose={() => setTemplatesFor(null)}
        onPick={(templateId) => createPage(sectionId, { parentId: templatesFor?.parentId ?? null, templateId })}
      />

      <Dialog open={!!moveTarget} onClose={() => setMoveTarget(null)} title={tr("Move page to…", "Přesunout stránku do…")}>
        <MoveSectionList
          currentSectionId={sectionId}
          onPick={(secId) => {
            const p = moveTarget!;
            setMoveTarget(null);
            moveToSection(p.id, secId).then(() => toast(tr(`Moved to ${sections.find((s) => s.id === secId)?.title}`, `Přesunuto do ${sections.find((s) => s.id === secId)?.title}`), "success"));
          }}
        />
      </Dialog>
    </div>
  );
}

/** Move a page (and its sub-pages) to another section. */
export async function moveToSection(pageId: string, sectionId: string) {
  const { pages, updatePageMeta } = useTree.getState();
  const ids = [pageId];
  for (let i = 0; i < ids.length; i++) for (const p of pages) if (p.parent_id === ids[i]) ids.push(p.id);
  try {
    const pos = Math.max(-1, ...pages.filter((p) => p.section_id === sectionId && !p.parent_id).map((p) => p.position)) + 1;
    await updatePageMeta(pageId, { section_id: sectionId, parent_id: null, position: pos });
    await Promise.all(ids.slice(1).map((id) => updatePageMeta(id, { section_id: sectionId })));
  } catch (e) {
    toast((e as Error).message, "error");
  }
}

export function MoveSectionList({ currentSectionId, onPick }: { currentSectionId: string; onPick: (sectionId: string) => void }) {
  const notebooks = useTree((s) => s.notebooks);
  const sections = useTree((s) => s.sections);
  return (
    <div className="space-y-3">
      {notebooks.map((nb) => (
        <div key={nb.id}>
          <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-faint">{nb.title}</div>
          {sections
            .filter((s) => s.notebook_id === nb.id)
            .map((s) => (
              <button
                key={s.id}
                disabled={s.id === currentSectionId}
                onClick={() => onPick(s.id)}
                className="flex h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-sm hover:bg-surface-2 disabled:opacity-40"
              >
                <span className="h-4 w-1 rounded-full" style={{ background: colorFor(s.color, colorFor(nb.color, "#8b5cf6")) }} />
                {s.title}
                {s.id === currentSectionId && <span className="ml-auto text-xs text-faint">{tr("current", "aktuální")}</span>}
              </button>
            ))}
        </div>
      ))}
    </div>
  );
}
