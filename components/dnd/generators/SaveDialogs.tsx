"use client";

import clsx from "clsx";
import { Check, ExternalLink, FilePlus2, FolderPlus, Loader2, Minus, Plus, Swords } from "lucide-react";
import { useRouter } from "next/navigation";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import { Dialog, promptText } from "@/components/ui/Dialog";
import { toast } from "@/components/ui/toast";
import { analyzeDoc } from "@/lib/doc-utils";
import { href } from "@/lib/nav";
import { useTree } from "@/lib/store";
import { supabase } from "@/lib/supabase";
import type { Encounter, JSONContent } from "@/lib/types";
import { addCombatants, makeCombatant, normalizeEncounter, numberedNames } from "../encounter-logic";
import { readKey, SECTION_KEY, writeKey } from "./storage";

function Label({ children }: { children: ReactNode }) {
  return <span className="mb-1 block text-xs font-medium text-muted">{children}</span>;
}

// ------------------------------------------------------------------ save as page

/**
 * Pick notebook + section, then create a page with the given content and open it.
 * Defaults to the last used section ("wolf.gen.section").
 */
export function SavePageDialog({
  initialTitle,
  build,
  onClose,
  onSaved,
}: {
  initialTitle: string;
  build: () => JSONContent;
  onClose: () => void;
  onSaved?: (pageId: string) => void;
}) {
  const router = useRouter();
  const notebooks = useTree((s) => s.notebooks);
  const sections = useTree((s) => s.sections);
  const [title, setTitle] = useState(initialTitle);
  const [busy, setBusy] = useState(false);
  const [sectionId, setSectionId] = useState<string>(() => {
    const last = readKey(SECTION_KEY);
    const all = useTree.getState().sections;
    return all.some((s) => s.id === last) ? (last as string) : (all[0]?.id ?? "");
  });
  const section = sections.find((s) => s.id === sectionId);
  const [notebookId, setNotebookId] = useState<string>(() => section?.notebook_id ?? notebooks[0]?.id ?? "");
  const nbSections = useMemo(() => sections.filter((s) => s.notebook_id === notebookId), [sections, notebookId]);

  const chooseNotebook = (id: string) => {
    setNotebookId(id);
    const first = sections.find((s) => s.notebook_id === id);
    setSectionId(first?.id ?? "");
  };

  const newSection = async () => {
    let nbId = notebookId;
    try {
      if (!nbId) {
        const nbTitle = await promptText("Nový sešit", "Kampaň", { okLabel: "Vytvořit" });
        if (!nbTitle) return;
        nbId = (await useTree.getState().createNotebook(nbTitle)).id;
        setNotebookId(nbId);
      }
      const t = await promptText("Nová sekce", "Postavy", { okLabel: "Vytvořit" });
      if (!t) return;
      const s = await useTree.getState().createSection(nbId, t);
      setSectionId(s.id);
    } catch (e) {
      toast(`Nepodařilo se vytvořit: ${(e as Error).message}`, "error");
    }
  };

  const save = async () => {
    if (!sectionId || busy) return;
    setBusy(true);
    try {
      const content = build();
      const page = await useTree.getState().createPage(sectionId, { title: title.trim() || initialTitle, content });
      // fill the derived columns right away so the page is searchable / tagged before its first edit
      const info = analyzeDoc(content);
      await supabase()
        .from("pages")
        .update({ content_text: info.text, link_ids: info.linkIds, tags: info.tags, image_paths: info.imagePaths })
        .eq("id", page.id);
      writeKey(SECTION_KEY, sectionId);
      onSaved?.(page.id);
      toast("Uloženo jako stránka", "success");
      onClose();
      router.push(href.page(page.id));
    } catch (e) {
      toast(`Uložení selhalo: ${(e as Error).message}`, "error");
      setBusy(false);
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title="Uložit jako stránku"
      footer={
        <>
          <button className="btn-ghost h-10" onClick={onClose}>
            Zrušit
          </button>
          <button className="btn-primary h-10" onClick={() => void save()} disabled={!sectionId || busy}>
            {busy ? <Loader2 size={16} className="animate-spin" /> : <FilePlus2 size={16} />} Uložit
          </button>
        </>
      }
    >
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <label className="block">
          <Label>Název stránky</Label>
          <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} />
        </label>
        {notebooks.length > 0 && (
          <label className="block">
            <Label>Sešit</Label>
            <select className="input" value={notebookId} onChange={(e) => chooseNotebook(e.target.value)}>
              {notebooks.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.title || "Bez názvu"}
                </option>
              ))}
            </select>
          </label>
        )}
        <div>
          <Label>Sekce</Label>
          {nbSections.length > 0 ? (
            <ul className="max-h-56 space-y-1 overflow-y-auto">
              {nbSections.map((s) => (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => setSectionId(s.id)}
                    className={clsx(
                      "flex min-h-11 w-full items-center gap-2 rounded-lg border px-3 text-left text-sm",
                      s.id === sectionId ? "border-accent bg-accent-soft text-accent" : "border-line hover:bg-surface-2",
                    )}
                  >
                    <span className="size-2.5 shrink-0 rounded-full" style={{ background: s.color ?? "var(--surface-3)" }} />
                    <span className="min-w-0 flex-1 truncate">{s.title || "Bez názvu"}</span>
                    {s.id === sectionId && <Check size={16} />}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-faint">{notebooks.length ? "Tento sešit nemá žádnou sekci." : "Zatím nemáš žádný sešit."}</p>
          )}
          <button type="button" className="btn-ghost mt-2 h-10" onClick={() => void newSection()}>
            <FolderPlus size={16} /> {notebooks.length ? "Nová sekce…" : "Nový sešit a sekce…"}
          </button>
        </div>
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}

// ------------------------------------------------------------------ add to encounter

type EncRow = Pick<Encounter, "id" | "title" | "combatants" | "started" | "round" | "updated_at">;

export interface CombatantSeed {
  name: string;
  initMod: number;
  maxHp: number;
  ac: number;
  notes?: string;
  pageId?: string | null;
}

/** Append combatant(s) built from an NPC to an existing or a new encounter. */
export function AddToEncounterDialog({ seed, onClose }: { seed: CombatantSeed; onClose: () => void }) {
  const router = useRouter();
  const [list, setList] = useState<EncRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [target, setTarget] = useState<string>("new");
  const [newTitle, setNewTitle] = useState(`Střetnutí – ${seed.name}`);
  const [qty, setQty] = useState(1);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ id: string; title: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const { data, error: err } = await supabase()
        .from("encounters")
        .select("id,title,combatants,started,round,updated_at")
        .is("deleted_at", null)
        .order("updated_at", { ascending: false })
        .limit(50);
      if (cancelled) return;
      if (err) {
        setError(err.message);
        setList([]);
        return;
      }
      const rows = (data ?? []) as EncRow[];
      setList(rows);
      if (rows.length) setTarget(rows[0].id);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const build = (existing: Encounter["combatants"]) =>
    numberedNames(existing, seed.name, qty).map((name) =>
      makeCombatant({
        name,
        initMod: seed.initMod,
        hp: seed.maxHp,
        maxHp: seed.maxHp,
        ac: seed.ac,
        isPlayer: false,
        notes: seed.notes,
        pageId: seed.pageId ?? null,
      }),
    );

  const add = async () => {
    if (busy) return;
    setBusy(true);
    const sb = supabase();
    try {
      if (target === "new") {
        const title = newTitle.trim() || `Střetnutí – ${seed.name}`;
        const { data, error: err } = await sb.from("encounters").insert({ title, combatants: build([]) }).select("id").single();
        if (err || !data) throw new Error(err?.message ?? "neznámá chyba");
        setDone({ id: (data as { id: string }).id, title });
      } else {
        // re-read the latest state so we don't overwrite changes made meanwhile
        const { data, error: err } = await sb.from("encounters").select("*").eq("id", target).maybeSingle();
        if (err || !data) throw new Error(err?.message ?? "střetnutí nenalezeno");
        const enc = normalizeEncounter(data as Encounter);
        const next = addCombatants(enc, build(enc.combatants));
        const { error: e2 } = await sb.from("encounters").update({ combatants: next.combatants, turn: next.turn }).eq("id", target);
        if (e2) throw new Error(e2.message);
        setDone({ id: target, title: enc.title });
      }
      toast(qty > 1 ? `Přidáno ${qty}× do střetnutí` : "Přidáno do střetnutí", "success");
    } catch (e) {
      toast(`Přidání selhalo: ${(e as Error).message}`, "error");
    } finally {
      setBusy(false);
    }
  };

  if (done)
    return (
      <Dialog
        open
        onClose={onClose}
        title="Přidáno do střetnutí"
        footer={
          <>
            <button className="btn-ghost h-10" onClick={onClose}>
              Zavřít
            </button>
            <button
              className="btn-primary h-10"
              onClick={() => {
                onClose();
                router.push(href.encounter(done.id));
              }}
            >
              <ExternalLink size={16} /> Otevřít střetnutí
            </button>
          </>
        }
      >
        <p className="text-sm">
          <b>{seed.name}</b>
          {qty > 1 ? ` (${qty}×)` : ""} je ve střetnutí „{done.title}“.
        </p>
      </Dialog>
    );

  return (
    <Dialog
      open
      onClose={onClose}
      title="Přidat do střetnutí"
      footer={
        <>
          <button className="btn-ghost h-10" onClick={onClose}>
            Zrušit
          </button>
          <button className="btn-primary h-10" onClick={() => void add()} disabled={busy || list === null}>
            {busy ? <Loader2 size={16} className="animate-spin" /> : <Swords size={16} />} Přidat
          </button>
        </>
      }
    >
      <div className="space-y-3">
        <div className="flex items-center gap-3 rounded-xl bg-surface-2 px-3 py-2 text-sm">
          <span className="min-w-0 flex-1 truncate font-medium">{seed.name}</span>
          <span className="shrink-0 tabular-nums text-muted">
            OČ {seed.ac} · Životy {seed.maxHp} · Init {seed.initMod >= 0 ? "+" : ""}
            {seed.initMod}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="flex-1 text-sm text-muted">Počet</span>
          <button type="button" className="icon-btn size-10 border border-line" onClick={() => setQty((q) => Math.max(1, q - 1))} aria-label="Méně">
            <Minus size={16} />
          </button>
          <span className="w-8 text-center font-semibold tabular-nums">{qty}</span>
          <button type="button" className="icon-btn size-10 border border-line" onClick={() => setQty((q) => Math.min(12, q + 1))} aria-label="Více">
            <Plus size={16} />
          </button>
        </div>
        {error && <p className="text-sm text-danger">Nepodařilo se načíst střetnutí: {error}</p>}
        <div>
          <Label>Kam</Label>
          <ul className="max-h-64 space-y-1 overflow-y-auto">
            <li>
              <button
                type="button"
                onClick={() => setTarget("new")}
                className={clsx(
                  "flex min-h-11 w-full items-center gap-2 rounded-lg border px-3 text-left text-sm",
                  target === "new" ? "border-accent bg-accent-soft text-accent" : "border-line hover:bg-surface-2",
                )}
              >
                <Plus size={16} className="shrink-0" />
                <span className="flex-1">Nové střetnutí</span>
                {target === "new" && <Check size={16} />}
              </button>
            </li>
            {list === null ? (
              <li className="h-11 animate-pulse rounded-lg bg-surface-2" />
            ) : (
              list.map((e) => (
                <li key={e.id}>
                  <button
                    type="button"
                    onClick={() => setTarget(e.id)}
                    className={clsx(
                      "flex min-h-11 w-full items-center gap-2 rounded-lg border px-3 text-left text-sm",
                      target === e.id ? "border-accent bg-accent-soft text-accent" : "border-line hover:bg-surface-2",
                    )}
                  >
                    <Swords size={16} className="shrink-0" />
                    <span className="min-w-0 flex-1 truncate">{e.title}</span>
                    <span className="shrink-0 text-xs text-muted">
                      {Array.isArray(e.combatants) ? e.combatants.length : 0} · {e.started ? `kolo ${e.round}` : "nezačalo"}
                    </span>
                    {target === e.id && <Check size={16} className="shrink-0" />}
                  </button>
                </li>
              ))
            )}
          </ul>
        </div>
        {target === "new" && (
          <label className="block">
            <Label>Název nového střetnutí</Label>
            <input className="input" value={newTitle} onChange={(e) => setNewTitle(e.target.value)} maxLength={80} />
          </label>
        )}
      </div>
    </Dialog>
  );
}
