"use client";

import clsx from "clsx";
import { Copy, Loader2, Pencil, Plus, RotateCcw, Shield, Skull, Swords, Trash2, User, Users } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Dialog, confirmAction, promptText } from "@/components/ui/Dialog";
import { Menu } from "@/components/ui/Menu";
import { toast } from "@/components/ui/toast";
import { locale, plural, tr } from "@/lib/i18n";
import { href } from "@/lib/nav";
import { supabase } from "@/lib/supabase";
import type { Combatant, CombatantPreset, Encounter } from "@/lib/types";
import { COMBATANT_COLORS } from "./encounter-logic";
import { Field, Stepper } from "./tracker-dialogs";

type EncounterRow = Pick<Encounter, "id" | "title" | "round" | "started" | "combatants" | "updated_at">;

function relTime(iso: string): string {
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (diff < 60) return tr("just now", "právě teď");
  if (diff < 3600) return tr(`${Math.floor(diff / 60)} min ago`, `před ${Math.floor(diff / 60)} min`);
  if (diff < 86400) return tr(`${Math.floor(diff / 3600)} h ago`, `před ${Math.floor(diff / 3600)} h`);
  if (diff < 86400 * 7) {
    const d = Math.floor(diff / 86400);
    return tr(`${d} d ago`, `před ${d} ${d === 1 ? "dnem" : "dny"}`);
  }
  return new Date(iso).toLocaleDateString(locale());
}

// ------------------------------------------------------------------ preset editor

function PresetDialog({
  initial,
  defaultPlayer,
  onClose,
  onSave,
}: {
  initial?: CombatantPreset;
  defaultPlayer: boolean;
  onClose: () => void;
  onSave: (p: { name: string; is_player: boolean; data: Partial<Combatant> }) => void;
}) {
  const d = initial?.data ?? {};
  const [name, setName] = useState(initial?.name ?? "");
  const [isPlayer, setIsPlayer] = useState(initial?.is_player ?? defaultPlayer);
  const [initMod, setInitMod] = useState(d.initMod ?? 0);
  const [maxHp, setMaxHp] = useState(d.maxHp != null ? String(d.maxHp) : "");
  const [ac, setAc] = useState(d.ac != null ? String(d.ac) : "");
  const [color, setColor] = useState<string | null>(d.color ?? null);
  const [notes, setNotes] = useState(d.notes ?? "");

  const num = (s: string) => (/^\d+$/.test(s.trim()) ? parseInt(s, 10) : null);
  const submit = () => {
    if (!name.trim()) return;
    onSave({
      name: name.trim(),
      is_player: isPlayer,
      data: { ...d, initMod, maxHp: num(maxHp), ac: num(ac), color, notes: notes.trim() || undefined },
    });
    onClose();
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={
        initial
          ? tr(`Edit ${initial.name}`, `Upravit: ${initial.name}`)
          : isPlayer
            ? tr("New party member", "Nový člen družiny")
            : tr("New saved monster", "Nová uložená nestvůra")
      }
      footer={
        <>
          <button className="btn-ghost h-10" onClick={onClose}>
            {tr("Cancel", "Zrušit")}
          </button>
          <button className="btn-primary h-10" onClick={submit} disabled={!name.trim()}>
            {tr("Save", "Uložit")}
          </button>
        </>
      }
    >
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <Field label={tr("Name", "Jméno")}>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} autoFocus maxLength={60} />
        </Field>
        <div className="flex rounded-xl border border-line p-0.5">
          {[true, false].map((v) => (
            <button
              key={String(v)}
              type="button"
              onClick={() => setIsPlayer(v)}
              className={clsx(
                "flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg text-sm font-medium",
                isPlayer === v ? "bg-accent-soft text-accent" : "text-muted",
              )}
            >
              {v ? <User size={15} /> : <Skull size={15} />} {v ? tr("Player", "Hráč") : tr("Monster / NPC", "Nestvůra / NPC")}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-3 gap-2">
          <Field label={tr("Init mod", "Mod. iniciativy")}>
            <Stepper
              value={initMod}
              onChange={setInitMod}
              min={-10}
              max={20}
              signed
              label={tr("Initiative modifier", "Modifikátor iniciativy")}
            />
          </Field>
          <Field label={tr("Max HP", "Max. životy")}>
            <input className="input tabular-nums" inputMode="numeric" value={maxHp} onChange={(e) => setMaxHp(e.target.value.replace(/\D/g, ""))} placeholder="—" />
          </Field>
          <Field label={tr("AC", "OČ")}>
            <input className="input tabular-nums" inputMode="numeric" value={ac} onChange={(e) => setAc(e.target.value.replace(/\D/g, ""))} placeholder="—" />
          </Field>
        </div>
        <Field label={tr("Color", "Barva")}>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setColor(null)}
              className={clsx("size-10 rounded-full border-2 bg-surface-2", !color ? "border-fg" : "border-transparent")}
              aria-label={tr("No color", "Bez barvy")}
            />
            {COMBATANT_COLORS.map((col) => (
              <button
                key={col}
                type="button"
                onClick={() => setColor(col)}
                className={clsx("size-10 rounded-full border-2", color === col ? "border-fg" : "border-transparent")}
                style={{ background: col }}
                aria-label={`${tr("Color", "Barva")} ${col}`}
              />
            ))}
          </div>
        </Field>
        <Field label={tr("Notes", "Poznámky")}>
          <textarea className="input h-auto min-h-16 py-2" value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}

function PresetRow({ p, onEdit, onDelete }: { p: CombatantPreset; onEdit: () => void; onDelete: () => void }) {
  const d = p.data ?? {};
  return (
    <li className="flex items-center gap-2 py-1 pl-3 pr-1">
      <button type="button" onClick={onEdit} className="flex min-h-11 min-w-0 flex-1 items-center gap-2 text-left">
        <span className="size-3 shrink-0 rounded-full" style={{ background: d.color ?? "var(--surface-3)" }} />
        <span className="min-w-0 flex-1 truncate font-medium">{p.name}</span>
        <span className="flex shrink-0 items-center gap-3 text-xs text-muted tabular-nums">
          <span title={tr("Initiative modifier", "Modifikátor iniciativy")}>
            {tr("Init", "Inic.")} {(d.initMod ?? 0) >= 0 ? "+" : ""}
            {d.initMod ?? 0}
          </span>
          {d.maxHp != null && (
            <span title={tr("Max HP", "Maximum životů")}>
              {tr("HP", "Ž")} {d.maxHp}
            </span>
          )}
          {d.ac != null && (
            <span className="inline-flex items-center gap-0.5" title={tr("Armor class", "Obranné číslo")}>
              <Shield size={12} /> {d.ac}
            </span>
          )}
        </span>
      </button>
      <Menu
        className="icon-btn size-10"
        items={[
          { label: tr("Edit…", "Upravit…"), icon: <Pencil />, onSelect: onEdit },
          { label: tr("Delete", "Smazat"), icon: <Trash2 />, danger: true, onSelect: onDelete },
        ]}
      />
    </li>
  );
}

// ------------------------------------------------------------------ main

export default function EncountersView() {
  const router = useRouter();
  const [encounters, setEncounters] = useState<EncounterRow[] | null>(null);
  const [presets, setPresets] = useState<CombatantPreset[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [presetDlg, setPresetDlg] = useState<{ preset?: CombatantPreset; player: boolean } | null>(null);

  const load = useCallback(async () => {
    const sb = supabase();
    const [enc, pre] = await Promise.all([
      sb
        .from("encounters")
        .select("id,title,round,started,combatants,updated_at")
        .is("deleted_at", null)
        .order("updated_at", { ascending: false }),
      sb.from("combatant_presets").select("*").order("name"),
    ]);
    if (enc.error || pre.error) {
      setError((enc.error ?? pre.error)!.message);
      setEncounters((cur) => cur ?? []);
      return;
    }
    setError(null);
    setEncounters(enc.data as EncounterRow[]);
    setPresets(pre.data as CombatantPreset[]);
  }, []);

  useEffect(() => {
    let cancelled = false;
    // async: state is only set after the network round-trip
    void Promise.resolve().then(() => {
      if (!cancelled) void load();
    });
    return () => {
      cancelled = true;
    };
  }, [load]);

  const create = async () => {
    setCreating(true);
    const { data, error: err } = await supabase()
      .from("encounters")
      .insert({ title: `${tr("Encounter", "Střetnutí")} ${(encounters?.length ?? 0) + 1}` })
      .select("id")
      .single();
    setCreating(false);
    if (err || !data) {
      toast(
        tr(
          `Couldn't create encounter: ${err?.message ?? "unknown error"}`,
          `Střetnutí nelze vytvořit: ${err?.message ?? "neznámá chyba"}`,
        ),
        "error",
      );
      return;
    }
    router.push(href.encounter((data as { id: string }).id));
  };

  const rename = async (e: EncounterRow) => {
    const title = await promptText(tr("Rename encounter", "Přejmenovat střetnutí"), e.title);
    if (!title || title === e.title) return;
    setEncounters((list) => list?.map((x) => (x.id === e.id ? { ...x, title } : x)) ?? null);
    const { error: err } = await supabase().from("encounters").update({ title }).eq("id", e.id);
    if (err) toast(tr(`Rename failed: ${err.message}`, `Přejmenování selhalo: ${err.message}`), "error");
  };

  const duplicate = async (e: EncounterRow) => {
    const { data: full, error: e1 } = await supabase().from("encounters").select("*").eq("id", e.id).single();
    if (e1 || !full) {
      toast(tr(`Couldn't duplicate: ${e1?.message ?? "not found"}`, `Nelze duplikovat: ${e1?.message ?? "nenalezeno"}`), "error");
      return;
    }
    const src = full as Encounter;
    const combatants = (src.combatants ?? []).map((c) => ({ ...c, id: crypto.randomUUID() }));
    const { data, error: e2 } = await supabase()
      .from("encounters")
      .insert({
        title: `${src.title} ${tr("(copy)", "(kopie)")}`,
        page_id: src.page_id,
        notebook_id: src.notebook_id ?? null,
        combatants,
        round: 1,
        turn: 0,
        started: false,
        log: [],
      })
      .select("id,title,round,started,combatants,updated_at")
      .single();
    if (e2 || !data) {
      toast(tr(`Couldn't duplicate: ${e2?.message ?? "unknown error"}`, `Nelze duplikovat: ${e2?.message ?? "neznámá chyba"}`), "error");
      return;
    }
    setEncounters((list) => [data as EncounterRow, ...(list ?? [])]);
    toast(tr("Encounter duplicated", "Střetnutí zduplikováno"), "success");
  };

  const remove = async (e: EncounterRow) => {
    if (!(await confirmAction(tr(`Delete “${e.title}”?`, `Smazat „${e.title}“?`), { danger: true, okLabel: tr("Delete", "Smazat") })))
      return;
    const { error: err } = await supabase().from("encounters").update({ deleted_at: new Date().toISOString() }).eq("id", e.id);
    if (err) toast(tr(`Delete failed: ${err.message}`, `Smazání selhalo: ${err.message}`), "error");
    else setEncounters((list) => list?.filter((x) => x.id !== e.id) ?? null);
  };

  const savePreset = async (p: { name: string; is_player: boolean; data: Partial<Combatant> }, existing?: CombatantPreset) => {
    const sb = supabase().from("combatant_presets");
    const res = existing ? await sb.update(p).eq("id", existing.id).select("*").single() : await sb.insert(p).select("*").single();
    if (res.error || !res.data) {
      toast(tr(`Couldn't save: ${res.error?.message ?? "unknown error"}`, `Nelze uložit: ${res.error?.message ?? "neznámá chyba"}`), "error");
      return;
    }
    const row = res.data as CombatantPreset;
    setPresets((list) => [...list.filter((x) => x.id !== row.id), row].sort((a, b) => a.name.localeCompare(b.name)));
  };

  const deletePreset = async (p: CombatantPreset) => {
    if (!(await confirmAction(tr(`Delete “${p.name}”?`, `Smazat „${p.name}“?`), { danger: true, okLabel: tr("Delete", "Smazat") })))
      return;
    const { error: err } = await supabase().from("combatant_presets").delete().eq("id", p.id);
    if (err) toast(tr(`Delete failed: ${err.message}`, `Smazání selhalo: ${err.message}`), "error");
    else setPresets((list) => list.filter((x) => x.id !== p.id));
  };

  const players = presets.filter((p) => p.is_player);
  const monsters = presets.filter((p) => !p.is_player);

  return (
    <div className="mx-auto max-w-5xl px-3 py-4 pb-24 sm:px-4 sm:py-6">
      <div className="mb-4 flex items-center gap-2">
        <Swords size={22} className="text-accent" />
        <h1 className="flex-1 text-xl font-bold">{tr("Encounters", "Střetnutí")}</h1>
        <button className="btn-primary h-10" onClick={create} disabled={creating}>
          {creating ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />} {tr("New encounter", "Nové střetnutí")}
        </button>
      </div>

      {error && (
        <div className="mb-3 flex items-center gap-2 rounded-xl border border-danger/30 bg-danger-soft px-3 py-2 text-sm text-danger">
          <span className="min-w-0 flex-1">
            {tr("Couldn't load:", "Nelze načíst:")} {error}
          </span>
          <button className="btn-ghost h-9 text-danger" onClick={() => void load()}>
            <RotateCcw size={14} /> {tr("Retry", "Zkusit znovu")}
          </button>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start">
        {/* encounters */}
        <section className="min-w-0">
          {encounters === null ? (
            <div className="space-y-2">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-16 animate-pulse rounded-xl bg-surface-2" />
              ))}
            </div>
          ) : encounters.length === 0 ? (
            <div className="card flex flex-col items-center gap-3 p-8 text-center">
              <Swords size={36} className="text-faint" />
              <p className="text-sm text-muted">
                {tr(
                  "No encounters yet. Create one to track initiative, HP and conditions.",
                  "Zatím žádná střetnutí. Vytvořte si nové a sledujte iniciativu, životy a stavy.",
                )}
              </p>
              <button className="btn-primary h-10" onClick={create} disabled={creating}>
                <Plus size={16} /> {tr("New encounter", "Nové střetnutí")}
              </button>
            </div>
          ) : (
            <ul className="space-y-2">
              {encounters.map((e) => {
                const list = Array.isArray(e.combatants) ? e.combatants : [];
                const monsters = list.filter((c) => !c.isPlayer).length;
                return (
                  <li key={e.id} className="card flex items-center gap-2 py-1 pl-1 pr-1">
                    <Link href={href.encounter(e.id)} className="flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-lg px-2 hover:bg-surface-2">
                      <span
                        className={clsx(
                          "flex size-10 shrink-0 flex-col items-center justify-center rounded-lg text-xs font-bold leading-none",
                          e.started ? "bg-accent text-accent-fg" : "bg-surface-2 text-muted",
                        )}
                        title={e.started ? tr(`In combat, round ${e.round}`, `Probíhá boj, kolo ${e.round}`) : tr("Not started", "Nezačalo")}
                      >
                        {e.started ? (
                          <>
                            <span className="text-[9px] font-semibold uppercase opacity-80">{tr("Rnd", "Kolo")}</span>
                            <span className="text-base">{e.round}</span>
                          </>
                        ) : (
                          <Swords size={16} />
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{e.title}</span>
                        <span className="block truncate text-xs text-muted">
                          {plural(list.length, ["combatant", "combatants"], ["bojovník", "bojovníci", "bojovníků"])}
                          {monsters ? ` · ${plural(monsters, ["monster", "monsters"], ["nestvůra", "nestvůry", "nestvůr"])}` : ""}
                          {e.started ? ` · ${tr("round", "kolo")} ${e.round}` : ""} · {relTime(e.updated_at)}
                        </span>
                      </span>
                    </Link>
                    <Menu
                      className="icon-btn size-10 shrink-0"
                      items={[
                        { label: tr("Rename…", "Přejmenovat…"), icon: <Pencil />, onSelect: () => void rename(e) },
                        { label: tr("Duplicate", "Duplikovat"), icon: <Copy />, onSelect: () => void duplicate(e) },
                        "separator",
                        { label: tr("Delete", "Smazat"), icon: <Trash2 />, danger: true, onSelect: () => void remove(e) },
                      ]}
                    />
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* party & saved monsters */}
        <aside className="min-w-0 space-y-4">
          <section className="card overflow-hidden">
            <div className="flex items-center gap-2 border-b border-line py-1 pl-4 pr-1">
              <Users size={16} className="text-accent" />
              <h2 className="flex-1 text-sm font-semibold">{tr("Party", "Družina")}</h2>
              <button className="btn-ghost h-10" onClick={() => setPresetDlg({ player: true })}>
                <Plus size={16} /> {tr("Player", "Hráč")}
              </button>
            </div>
            {players.length === 0 ? (
              <p className="px-4 py-3 text-sm text-faint">
                {tr(
                  "Add your players once, then bring the whole party into any encounter with one tap.",
                  "Přidejte hráče jednou a pak celou družinu přivedete do libovolného střetnutí jedním klepnutím.",
                )}
              </p>
            ) : (
              <ul className="divide-y divide-line">
                {players.map((p) => (
                  <PresetRow key={p.id} p={p} onEdit={() => setPresetDlg({ preset: p, player: true })} onDelete={() => void deletePreset(p)} />
                ))}
              </ul>
            )}
          </section>

          <section className="card overflow-hidden">
            <div className="flex items-center gap-2 border-b border-line py-1 pl-4 pr-1">
              <Skull size={16} className="text-accent" />
              <h2 className="flex-1 text-sm font-semibold">{tr("Saved monsters", "Uložené nestvůry")}</h2>
              <button className="btn-ghost h-10" onClick={() => setPresetDlg({ player: false })}>
                <Plus size={16} /> {tr("Monster", "Nestvůra")}
              </button>
            </div>
            {monsters.length === 0 ? (
              <p className="px-4 py-3 text-sm text-faint">
                {tr(
                  "Monsters and NPCs you reuse often. Quick-add them from the tracker.",
                  "Nestvůry a NPC, které často používáte. V boji je přidáte jedním klepnutím.",
                )}
              </p>
            ) : (
              <ul className="divide-y divide-line">
                {monsters.map((p) => (
                  <PresetRow key={p.id} p={p} onEdit={() => setPresetDlg({ preset: p, player: false })} onDelete={() => void deletePreset(p)} />
                ))}
              </ul>
            )}
          </section>
        </aside>
      </div>

      {presetDlg && (
        <PresetDialog
          key={presetDlg.preset?.id ?? "new"}
          initial={presetDlg.preset}
          defaultPlayer={presetDlg.player}
          onClose={() => setPresetDlg(null)}
          onSave={(p) => void savePreset(p, presetDlg.preset)}
        />
      )}
    </div>
  );
}
