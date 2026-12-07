"use client";

import type { Editor as TiptapEditor } from "@tiptap/react";
import clsx from "clsx";
import {
  AlertTriangle,
  Check,
  CloudOff,
  Copy,
  FileDown,
  FilePlus2,
  FolderInput,
  History,
  Link2,
  Loader2,
  Pin,
  PinOff,
  RotateCcw,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Editor from "@/components/editor/Editor";
import HistoryPanel from "@/components/views/HistoryPanel";
import { Dialog, confirmAction } from "@/components/ui/Dialog";
import { Menu } from "@/components/ui/Menu";
import { toast } from "@/components/ui/toast";
import { analyzeDoc, EMPTY_DOC } from "@/lib/doc-utils";
import { href } from "@/lib/nav";
import { PAGE_META_COLUMNS, pageTitle, useTree } from "@/lib/store";
import { supabase } from "@/lib/supabase";
import type { JSONContent, Page, PageMeta } from "@/lib/types";
import { relTime } from "./colors";
import { consumeJustCreated } from "./justCreated";
import { MoveSectionList, moveToSection, useCreatePage } from "./PageList";
import { tr } from "@/lib/i18n";

const SAVE_DELAY = 900;
const draftKey = (id: string) => `wolf.draft.${id}`;

interface Draft {
  title: string;
  content: JSONContent;
  at: number;
}

function readDraft(id: string): Draft | null {
  try {
    const raw = localStorage.getItem(draftKey(id));
    return raw ? (JSON.parse(raw) as Draft) : null;
  } catch {
    return null;
  }
}
function writeDraft(id: string, d: Draft) {
  try {
    localStorage.setItem(draftKey(id), JSON.stringify(d));
  } catch {}
}
function clearDraft(id: string) {
  try {
    localStorage.removeItem(draftKey(id));
  } catch {}
}

type Status = "saved" | "dirty" | "saving" | "error" | "offline";

/** Debounced, conflict-aware autosave for one page (kept outside React state on purpose). */
class PageSaver {
  private latest: { title: string; content: JSONContent } = { title: "", content: EMPTY_DOC };
  private base = "";
  private dirty = false;
  private saving = false;
  private ready = false;
  private alive = true;
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private id: string,
    private onStatus: (s: Status | ((p: Status) => Status)) => void,
  ) {}

  attach() {
    this.alive = true;
  }
  detach() {
    this.alive = false;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    if (this.dirty) void this.save();
  }
  init(base: string, start: { title: string; content: JSONContent }, dirty: boolean) {
    this.base = base;
    this.latest = start;
    this.ready = true;
    if (dirty) {
      this.dirty = true;
      this.onStatus("dirty");
      this.schedule(200);
    }
  }
  current() {
    return this.latest;
  }
  update(patch: Partial<{ title: string; content: JSONContent }>) {
    if (!this.ready) return;
    this.latest = { ...this.latest, ...patch };
    this.dirty = true;
    this.onStatus((s) => (s === "error" || s === "offline" ? s : "dirty"));
    writeDraft(this.id, { ...this.latest, at: Date.now() });
    this.schedule();
  }
  /** Forget unsaved changes (page is being deleted). */
  discard() {
    this.dirty = false;
    if (this.timer) clearTimeout(this.timer);
    clearDraft(this.id);
  }
  private schedule(ms = SAVE_DELAY) {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.save(), ms);
  }
  private status(s: Status) {
    if (this.alive) this.onStatus(s);
  }

  async save(): Promise<void> {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    if (!this.dirty) return;
    if (this.saving) {
      this.schedule(400);
      return;
    }
    this.saving = true;
    this.dirty = false;
    this.status("saving");
    const snap = this.latest;
    const info = analyzeDoc(snap.content);
    const payload = {
      title: snap.title,
      content: snap.content,
      content_text: info.text,
      link_ids: info.linkIds,
      tags: info.tags,
      image_paths: info.imagePaths,
    };
    const sb = supabase();
    try {
      let res = await sb.from("pages").update(payload).eq("id", this.id).eq("updated_at", this.base).select(PAGE_META_COLUMNS);
      if (res.error) throw new Error(res.error.message);
      if (!res.data?.length) {
        // Another device saved in between: keep their version in history, then save ours.
        const cur = await sb.from("pages").select("title,content,updated_at").eq("id", this.id).maybeSingle();
        if (cur.error) throw new Error(cur.error.message);
        if (!cur.data) throw new Error(tr("Page no longer exists", "Stránka už neexistuje"));
        await sb.from("page_versions").insert({ page_id: this.id, title: cur.data.title, content: cur.data.content, reason: "conflict" });
        toast(tr("This page was also changed on another device — that version is kept in History.", "Tato stránka byla mezitím změněna i na jiném zařízení — ta verze je uložena v historii."), "info", 6000);
        res = await sb.from("pages").update(payload).eq("id", this.id).select(PAGE_META_COLUMNS);
        if (res.error) throw new Error(res.error.message);
      }
      const row = res.data?.[0] as PageMeta | undefined;
      if (row) {
        this.base = row.updated_at;
        useTree.getState().mergePageMeta(row);
      }
      if (!this.dirty) {
        clearDraft(this.id);
        this.status("saved");
      }
    } catch (e) {
      this.dirty = true;
      const offline = typeof navigator !== "undefined" && !navigator.onLine;
      this.status(offline ? "offline" : "error");
      console.warn("save failed", e);
      this.saving = false;
      this.schedule(offline ? 4000 : 5000);
      return;
    }
    this.saving = false;
    if (this.dirty) this.schedule();
  }
}

export default function PageView({ id }: { id: string }) {
  const router = useRouter();
  const [page, setPage] = useState<Page | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "missing" | "trashed" | "parentTrashed" | "error">("loading");
  const [loadErr, setLoadErr] = useState("");
  const [initial, setInitial] = useState<{ title: string; content: JSONContent } | null>(null);
  const [title, setTitle] = useState("");
  const [status, setStatus] = useState<Status>("saved");
  const [historyOpen, setHistoryOpen] = useState(false);
  const [moveOpen, setMoveOpen] = useState(false);
  const [editorKey, setEditorKey] = useState(0);
  const [focusTitle, setFocusTitle] = useState(false);

  const editorRef = useRef<TiptapEditor | null>(null);
  const titleRef = useRef<HTMLTextAreaElement>(null);
  const [saver] = useState(() => new PageSaver(id, setStatus));

  const meta = useTree((s) => s.pages.find((p) => p.id === id));
  const section = useTree((s) => s.sections.find((x) => x.id === (meta?.section_id ?? page?.section_id)));
  const notebook = useTree((s) => s.notebooks.find((x) => x.id === section?.notebook_id));
  const allPages = useTree((s) => s.pages);
  const createPage = useCreatePage();

  // ---------------------------------------------------------------- load
  useEffect(() => {
    let cancelled = false;
    saver.attach();
    (async () => {
      const { data, error } = await supabase().from("pages").select("*").eq("id", id).maybeSingle();
      if (cancelled) return;
      if (error) {
        setLoadErr(error.message);
        setState("error");
        return;
      }
      if (!data) {
        setState("missing");
        return;
      }
      const row = data as Page;
      setPage(row);
      if (row.deleted_at) {
        setState("trashed");
        return;
      }
      const tree = useTree.getState();
      if (tree.loaded && !tree.loadError && !tree.sections.some((x) => x.id === row.section_id)) {
        setState("parentTrashed");
        return;
      }
      const draft = readDraft(id);
      const start = draft ? { title: draft.title, content: draft.content } : { title: row.title, content: row.content };
      saver.init(row.updated_at, start, !!draft);
      setInitial(start);
      setTitle(start.title);
      setState("ready");
      if (draft) toast(tr("Recovered unsaved changes from this device.", "Obnoveny neuložené změny z tohoto zařízení."), "info");
      if (consumeJustCreated(id) || !row.title) setFocusTitle(true);
    })();
    return () => {
      cancelled = true;
      saver.detach();
    };
  }, [id, saver]);

  // Flush when the tab is hidden / closed / back online; Ctrl+S saves now
  useEffect(() => {
    const flush = () => {
      if (document.visibilityState === "hidden") void saver.save();
    };
    const online = () => void saver.save();
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void saver.save();
      }
    };
    document.addEventListener("visibilitychange", flush);
    window.addEventListener("pagehide", flush);
    window.addEventListener("online", online);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("visibilitychange", flush);
      window.removeEventListener("pagehide", flush);
      window.removeEventListener("online", online);
      window.removeEventListener("keydown", onKey);
    };
  }, [saver]);

  const onDocChange = useCallback((doc: JSONContent) => saver.update({ content: doc }), [saver]);

  const onTitleChange = (t: string) => {
    setTitle(t);
    useTree.getState().mergePageMeta({ id, title: t });
    saver.update({ title: t });
  };

  useLayoutEffect(() => {
    if (state === "ready" && focusTitle) titleRef.current?.focus();
  }, [state, focusTitle]);

  // auto-grow title
  useEffect(() => {
    const el = titleRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = el.scrollHeight + "px";
  }, [title, state]);

  // ---------------------------------------------------------------- derived
  const backlinks = useMemo(
    () => allPages.filter((p) => p.id !== id && p.link_ids?.includes(id)).sort((a, b) => b.updated_at.localeCompare(a.updated_at)),
    [allPages, id],
  );
  const subPages = useMemo(() => allPages.filter((p) => p.parent_id === id).sort((a, b) => a.position - b.position), [allPages, id]);
  const parent = useMemo(() => (meta?.parent_id ? allPages.find((p) => p.id === meta.parent_id) : undefined), [allPages, meta]);

  // ---------------------------------------------------------------- actions
  async function restoreVersion(v: { title: string; content: JSONContent }) {
    const cur = saver.current();
    await supabase().from("page_versions").insert({ page_id: id, title: cur.title, content: cur.content, reason: "restore" });
    setTitle(v.title);
    setInitial({ title: v.title, content: v.content });
    setEditorKey((k) => k + 1);
    useTree.getState().mergePageMeta({ id, title: v.title });
    saver.update({ title: v.title, content: v.content });
    await saver.save();
    toast(tr("Version restored. The previous state was saved to History.", "Verze obnovena. Předchozí stav byl uložen do historie."), "success");
  }

  async function exportMarkdown() {
    try {
      const { docToMarkdown, slugify } = await import("@/lib/export/tiptap-to-md.mjs");
      const pages = useTree.getState().pages;
      const cur = saver.current();
      const md = `# ${pageTitle({ title: cur.title })}\n\n` + docToMarkdown(cur.content, {
        pageTitle: (pid: string) => pages.find((p) => p.id === pid)?.title,
        pageHref: (pid: string) => `${location.origin}${href.page(pid)}`,
        imageHref: (path?: string, src?: string) => src || path || "",
      });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([md], { type: "text/markdown" }));
      a.download = `${slugify(cur.title || "page")}.md`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    } catch (e) {
      toast((e as Error).message, "error");
    }
  }

  async function restoreFromTrash() {
    const { error } = await supabase().from("pages").update({ deleted_at: null }).eq("id", id);
    if (error) return toast(error.message, "error");
    await useTree.getState().loadTree();
    location.reload();
  }

  // ---------------------------------------------------------------- render
  if (state === "loading")
    return (
      <div className="mx-auto max-w-3xl animate-pulse px-4 py-8 md:px-10">
        <div className="mb-3 h-3 w-40 rounded bg-surface-2" />
        <div className="mb-8 h-9 w-2/3 rounded bg-surface-2" />
        <div className="space-y-3">
          {[90, 75, 85, 60].map((w) => (
            <div key={w} className="h-4 rounded bg-surface-2" style={{ width: `${w}%` }} />
          ))}
        </div>
      </div>
    );

  if (state === "missing" || state === "error")
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <AlertTriangle className="mx-auto mb-3 text-warn" />
        <p className="font-medium">{state === "missing" ? tr("This page doesn't exist (anymore).", "Tato stránka (už) neexistuje.") : tr("Couldn't load the page.", "Stránku se nepodařilo načíst.")}</p>
        {loadErr && <p className="mt-1 text-sm text-muted">{loadErr}</p>}
        <Link href={href.home()} className="btn-outline mt-4">
          {tr("Go home", "Domů")}
        </Link>
      </div>
    );

  if (state === "parentTrashed")
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <Trash2 className="mx-auto mb-3 text-muted" />
        <p className="font-medium">{tr(`“${pageTitle(page)}” is inside a deleted section or notebook.`, `„${pageTitle(page)}“ je ve smazaném oddílu nebo sešitu.`)}</p>
        <Link href={href.trash()} className="btn-primary mt-4">
          <RotateCcw size={16} /> {tr("Open trash to restore it", "Obnovit ji v koši")}
        </Link>
      </div>
    );

  if (state === "trashed")
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <Trash2 className="mx-auto mb-3 text-muted" />
        <p className="font-medium">{tr(`“${pageTitle(page)}” is in the trash.`, `„${pageTitle(page)}“ je v koši.`)}</p>
        <button className="btn-primary mt-4" onClick={restoreFromTrash}>
          <RotateCcw size={16} /> {tr("Restore page", "Obnovit stránku")}
        </button>
      </div>
    );

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pb-32 pt-4 md:px-10 md:pt-8">
      {/* breadcrumb + actions */}
      <div className="mb-1 flex items-center gap-1 text-xs text-muted">
        <div className="flex min-w-0 flex-1 items-center gap-1 overflow-hidden">
          {notebook && (
            <Link href={href.notebook(notebook.id)} className="truncate hover:text-fg">
              {notebook.title}
            </Link>
          )}
          {section && (
            <>
              <span className="text-faint">›</span>
              <Link href={href.section(section.id)} className="truncate hover:text-fg">
                {section.title}
              </Link>
            </>
          )}
          {parent && (
            <>
              <span className="text-faint">›</span>
              <Link href={href.page(parent.id)} className="truncate hover:text-fg">
                {pageTitle(parent)}
              </Link>
            </>
          )}
        </div>
        <SaveBadge status={status} onRetry={() => void saver.save()} />
        <button className="icon-btn size-8" title={tr("Page history", "Historie stránky")} aria-label={tr("Page history", "Historie stránky")} onClick={() => setHistoryOpen(true)}>
          <History size={17} />
        </button>
        <Menu
          className="size-8"
          items={[
            { label: meta?.pinned ? tr("Unpin", "Odepnout") : tr("Pin to top of section", "Připnout nahoru v oddílu"), icon: meta?.pinned ? <PinOff /> : <Pin />, onSelect: () => useTree.getState().updatePageMeta(id, { pinned: !meta?.pinned }) },
            { label: tr("Add sub-page", "Přidat podstránku"), icon: <FilePlus2 />, onSelect: () => section && createPage(section.id, { parentId: id }) },
            { label: tr("Move to section…", "Přesunout do oddílu…"), icon: <FolderInput />, onSelect: () => setMoveOpen(true) },
            {
              label: tr("Copy link", "Kopírovat odkaz"),
              icon: <Copy />,
              onSelect: () => navigator.clipboard?.writeText(location.origin + href.page(id)).then(() => toast(tr("Link copied", "Odkaz zkopírován"), "success")),
            },
            { label: tr("Page history", "Historie stránky"), icon: <History />, onSelect: () => setHistoryOpen(true) },
            { label: tr("Download as Markdown", "Stáhnout jako Markdown"), icon: <FileDown />, onSelect: exportMarkdown },
            "separator",
            {
              label: tr("Delete page", "Smazat stránku"),
              icon: <Trash2 />,
              danger: true,
              onSelect: async () => {
                if (await confirmAction(tr(`Delete “${pageTitle({ title })}”?`, `Smazat „${pageTitle({ title })}“?`), { message: tr("You can restore it from the trash for 30 days.", "Po dobu 30 dnů ji můžete obnovit z koše."), okLabel: tr("Delete", "Smazat"), danger: true })) {
                  saver.discard();
                  await useTree.getState().trashPage(id).catch((e) => toast(e.message, "error"));
                  router.push(section ? href.section(section.id) : href.home());
                }
              },
            },
          ]}
        />
      </div>

      <textarea
        ref={titleRef}
        rows={1}
        value={title}
        placeholder={tr("Untitled", "Bez názvu")}
        onChange={(e) => onTitleChange(e.target.value.replace(/\n/g, ""))}
        onKeyDown={(e) => {
          if (e.key === "Enter" || (e.key === "ArrowDown" && !e.shiftKey)) {
            e.preventDefault();
            editorRef.current?.commands.focus("start");
          }
        }}
        className="block w-full resize-none overflow-hidden bg-transparent text-[1.75rem] font-bold leading-tight tracking-tight text-fg outline-none placeholder:text-faint md:text-[2rem]"
      />
      <div className="mb-4 mt-1 flex flex-wrap items-center gap-1.5 text-xs text-faint">
        {meta && <span>{tr("Edited", "Upraveno")} {relTime(meta.updated_at)}</span>}
        {meta?.tags?.map((t) => (
          <Link key={t} href={href.tag(t)} className="chip hover:text-accent">
            #{t}
          </Link>
        ))}
      </div>

      {initial && (
        <Editor
          key={`${id}:${editorKey}`}
          pageId={id}
          content={initial.content}
          onChange={onDocChange}
          onReady={(ed) => (editorRef.current = ed)}
        />
      )}

      {(subPages.length > 0 || backlinks.length > 0) && (
        <div className="mt-12 space-y-6 border-t border-line pt-6">
          {subPages.length > 0 && (
            <LinkList title={tr("Sub-pages", "Podstránky")} icon={<FilePlus2 size={14} />} pages={subPages} />
          )}
          {backlinks.length > 0 && (
            <LinkList title={tr(`Linked from ${backlinks.length} page${backlinks.length > 1 ? "s" : ""}`, `Zpětné odkazy (${backlinks.length})`)} icon={<Link2 size={14} />} pages={backlinks} />
          )}
        </div>
      )}

      <HistoryPanel pageId={id} open={historyOpen} onClose={() => setHistoryOpen(false)} onRestore={restoreVersion} />

      <Dialog open={moveOpen} onClose={() => setMoveOpen(false)} title={tr("Move page to…", "Přesunout stránku do…")}>
        {section && (
          <MoveSectionList
            currentSectionId={section.id}
            onPick={(secId) => {
              setMoveOpen(false);
              moveToSection(id, secId).then(() => toast(tr("Page moved", "Stránka přesunuta"), "success"));
            }}
          />
        )}
      </Dialog>
    </div>
  );
}

function LinkList({ title, icon, pages }: { title: string; icon: React.ReactNode; pages: PageMeta[] }) {
  const sections = useTree((s) => s.sections);
  return (
    <div>
      <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-faint">
        {icon} {title}
      </div>
      <div className="grid gap-1.5 sm:grid-cols-2">
        {pages.map((p) => (
          <Link key={p.id} href={href.page(p.id)} className="rounded-lg border border-line px-3 py-2 hover:border-accent hover:bg-accent-soft">
            <div className="truncate text-sm font-medium">{pageTitle(p)}</div>
            <div className="truncate text-xs text-muted">{sections.find((s) => s.id === p.section_id)?.title}</div>
          </Link>
        ))}
      </div>
    </div>
  );
}

function SaveBadge({ status, onRetry }: { status: Status; onRetry: () => void }) {
  const map: Record<Status, { icon: React.ReactNode; text: string; cls: string }> = {
    saved: { icon: <Check size={13} />, text: tr("Saved", "Uloženo"), cls: "text-faint" },
    dirty: { icon: <span className="size-1.5 rounded-full bg-warn" />, text: tr("Editing", "Upravuje se"), cls: "text-faint" },
    saving: { icon: <Loader2 size={13} className="animate-spin" />, text: tr("Saving", "Ukládá se"), cls: "text-faint" },
    error: { icon: <AlertTriangle size={13} />, text: tr("Not saved – retrying", "Neuloženo – zkouším znovu"), cls: "text-danger" },
    offline: { icon: <CloudOff size={13} />, text: tr("Offline – kept on device", "Offline – uloženo v zařízení"), cls: "text-warn" },
  };
  const m = map[status];
  return (
    <button
      onClick={status === "error" || status === "offline" ? onRetry : undefined}
      className={clsx("mr-1 flex shrink-0 items-center gap-1 whitespace-nowrap px-1", m.cls)}
      title={status === "error" ? tr("Tap to retry", "Klepnutím zkusit znovu") : undefined}
    >
      {m.icon}
      <span className="hidden sm:inline">{m.text}</span>
    </button>
  );
}
