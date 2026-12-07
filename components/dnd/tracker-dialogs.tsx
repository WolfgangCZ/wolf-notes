"use client";

import clsx from "clsx";
import { Delete, Dices, FileText, Minus, Plus, Search, Users, X } from "lucide-react";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { d20 } from "@/lib/dice";
import { pagePath, pageTitle, useTree } from "@/lib/store";
import type { Combatant, CombatantPreset, Condition } from "@/lib/types";
import { CONCENTRATION_INFO, CONDITIONS, conditionInfo } from "./conditions";
import { COMBATANT_COLORS, type HpAction } from "./encounter-logic";

// ------------------------------------------------------------------ small form helpers

const toInt = (s: string): number | null => {
  const t = s.trim();
  if (!t || !/^[+-]?\d+$/.test(t)) return null;
  return parseInt(t, 10);
};

export function Field({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={clsx("block min-w-0", className)}>
      <span className="mb-1 block text-xs font-medium text-muted">{label}</span>
      {children}
    </label>
  );
}

function NumInput({
  value,
  onChange,
  placeholder,
  label,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  label: string;
}) {
  return (
    <input
      className="input tabular-nums"
      inputMode="numeric"
      pattern="-?[0-9]*"
      value={value}
      placeholder={placeholder}
      aria-label={label}
      onChange={(e) => onChange(e.target.value.replace(/[^\d-]/g, ""))}
    />
  );
}

/** − value + stepper (phones often lack a minus key on numeric keyboards). */
export function Stepper({
  value,
  onChange,
  min = -99,
  max = 99,
  signed,
  label,
}: {
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  signed?: boolean;
  label: string;
}) {
  return (
    <div className="flex h-10 items-center rounded-lg border border-line bg-surface" aria-label={label}>
      <button type="button" className="icon-btn h-full w-10" onClick={() => onChange(Math.max(min, value - 1))} aria-label={`${label} minus`}>
        <Minus size={15} />
      </button>
      <span className="flex-1 text-center text-sm font-semibold tabular-nums">{signed && value > 0 ? `+${value}` : value}</span>
      <button type="button" className="icon-btn h-full w-10" onClick={() => onChange(Math.min(max, value + 1))} aria-label={`${label} plus`}>
        <Plus size={15} />
      </button>
    </div>
  );
}

function Toggle({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={clsx(
        "inline-flex h-10 items-center gap-2 rounded-lg border px-3 text-sm font-medium",
        checked ? "border-accent bg-accent-soft text-accent" : "border-line bg-surface text-muted",
      )}
    >
      <span className={clsx("size-3 rounded-full border-2", checked ? "border-accent bg-accent" : "border-faint")} />
      {children}
    </button>
  );
}

// ------------------------------------------------------------------ HP numpad

export function HpSheet({
  c,
  onClose,
  onApply,
}: {
  c: Combatant;
  onClose: () => void;
  onApply: (action: HpAction, amount: number) => void;
}) {
  const [val, setVal] = useState("");
  const n = val ? parseInt(val, 10) : 0;

  const press = (k: string) =>
    setVal((v) => (k === "C" ? "" : k === "⌫" ? v.slice(0, -1) : (v + k).replace(/^0+(?=\d)/, "").slice(0, 4)));

  // physical keyboard on tablets / desktop
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (/^\d$/.test(e.key)) setVal((v) => (v + e.key).replace(/^0+(?=\d)/, "").slice(0, 4));
      else if (e.key === "Backspace") setVal((v) => v.slice(0, -1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const apply = (a: HpAction) => {
    if (a !== "set" && !n) return;
    onApply(a, n);
    onClose();
  };

  return (
    <Dialog open onClose={onClose} title={c.name}>
      <div className="mb-3 flex items-center gap-3 text-sm text-muted">
        <span>
          HP{" "}
          <b className="text-fg tabular-nums">
            {c.hp ?? "—"} / {c.maxHp ?? "—"}
          </b>
        </span>
        {c.tempHp > 0 && (
          <span>
            Temp <b className="text-accent tabular-nums">{c.tempHp}</b>
          </span>
        )}
        {c.ac !== null && (
          <span>
            AC <b className="text-fg tabular-nums">{c.ac}</b>
          </span>
        )}
      </div>
      <div className="mb-3 flex h-16 items-center justify-end rounded-xl border border-line bg-surface-2 px-4 text-4xl font-bold tabular-nums">
        {val || <span className="text-faint">0</span>}
      </div>
      <div className="mb-3 grid grid-cols-3 gap-2">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9", "C", "0", "⌫"].map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => press(k)}
            className={clsx(
              "h-14 rounded-xl text-xl font-semibold active:scale-95 active:bg-surface-3",
              k === "C" || k === "⌫" ? "bg-surface-2 text-muted" : "bg-surface-2 text-fg",
            )}
            aria-label={k === "⌫" ? "Backspace" : k === "C" ? "Clear" : k}
          >
            {k === "⌫" ? <Delete size={20} className="mx-auto" /> : k}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className="btn-danger h-12 text-base" disabled={!n} onClick={() => apply("damage")}>
          Damage
        </button>
        <button type="button" className="btn h-12 bg-success text-base text-white hover:opacity-90" disabled={!n} onClick={() => apply("heal")}>
          Heal
        </button>
        <button type="button" className="btn-outline h-12" disabled={!n} onClick={() => apply("temp")}>
          Temp HP
        </button>
        <button type="button" className="btn-outline h-12" disabled={!val} onClick={() => apply("set")}>
          Set HP
        </button>
      </div>
      {c.tempHp > 0 && <p className="mt-2 text-xs text-muted">Damage is taken from temp HP first.</p>}
    </Dialog>
  );
}

// ------------------------------------------------------------------ conditions

const DURATIONS: (number | null)[] = [null, 1, 2, 3, 10];

function DurationPicker({ value, onChange }: { value: number | null; onChange: (v: number | null) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {DURATIONS.map((d) => (
        <button
          key={String(d)}
          type="button"
          onClick={() => onChange(d)}
          className={clsx(
            "h-10 min-w-10 rounded-lg border px-2 text-sm font-medium",
            value === d ? "border-accent bg-accent-soft text-accent" : "border-line bg-surface text-muted",
          )}
          title={d === null ? "Until removed" : d === 10 ? "1 minute" : `${d} round${d === 1 ? "" : "s"}`}
        >
          {d === null ? "∞" : d}
        </button>
      ))}
      <input
        className="input h-10 w-20 tabular-nums"
        inputMode="numeric"
        placeholder="rnds"
        aria-label="Rounds"
        value={value !== null && !DURATIONS.includes(value) ? String(value) : ""}
        onChange={(e) => {
          const v = toInt(e.target.value);
          onChange(v && v > 0 ? Math.min(v, 999) : null);
        }}
      />
    </div>
  );
}

export function ConditionPicker({
  c,
  onClose,
  onAdd,
  onConcentration,
}: {
  c: Combatant;
  onClose: () => void;
  onAdd: (cond: Condition) => void;
  onConcentration: (on: boolean) => void;
}) {
  const [name, setName] = useState<string | null>(null);
  const [custom, setCustom] = useState("");
  const [level, setLevel] = useState(1);
  const [rounds, setRounds] = useState<number | null>(null);

  const chosen = custom.trim() || name;
  const finalName = chosen === "Exhaustion" ? `Exhaustion ${level}` : chosen;
  const info = chosen ? conditionInfo(chosen) : undefined;
  const has = (n: string) => c.conditions.some((x) => x.name.replace(/\s+\d+$/, "") === n);

  return (
    <Dialog
      open
      onClose={onClose}
      title={`Condition · ${c.name}`}
      wide
      footer={
        <>
          <button className="btn-ghost h-10" onClick={onClose}>
            Cancel
          </button>
          <button
            className="btn-primary h-10"
            disabled={!finalName}
            onClick={() => {
              if (!finalName) return;
              onAdd({ id: crypto.randomUUID(), name: finalName, rounds });
              onClose();
            }}
          >
            Add {finalName ?? ""}
          </button>
        </>
      }
    >
      <button
        type="button"
        onClick={() => {
          onConcentration(!c.concentration);
          onClose();
        }}
        className={clsx(
          "mb-3 flex w-full items-center gap-3 rounded-xl border p-3 text-left",
          c.concentration ? "border-accent bg-accent-soft" : "border-line",
        )}
      >
        <span className="text-xl">◎</span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold">{c.concentration ? "End concentration" : "Concentrating"}</span>
          <span className="block text-xs text-muted">{CONCENTRATION_INFO}</span>
        </span>
      </button>

      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
        {CONDITIONS.map((x) => (
          <button
            key={x.name}
            type="button"
            onClick={() => {
              setName(x.name === name ? null : x.name);
              setCustom("");
            }}
            className={clsx(
              "flex h-11 items-center justify-between rounded-lg border px-3 text-left text-sm font-medium",
              name === x.name && !custom.trim()
                ? "border-accent bg-accent-soft text-accent"
                : "border-line bg-surface hover:bg-surface-2",
            )}
          >
            {x.name}
            {has(x.name) && <span className="size-2 rounded-full bg-warn" title="Already applied" />}
          </button>
        ))}
      </div>

      {info && <p className="mt-3 rounded-lg bg-surface-2 p-3 text-sm text-muted">{info.summary}</p>}

      {chosen === "Exhaustion" && (
        <Field label="Exhaustion level" className="mt-3 max-w-48">
          <Stepper value={level} onChange={setLevel} min={1} max={6} label="Exhaustion level" />
        </Field>
      )}

      <Field label="…or custom" className="mt-3">
        <input
          className="input"
          placeholder="e.g. Hexed, Bless, Hunter's Mark"
          value={custom}
          onChange={(e) => setCustom(e.target.value)}
          maxLength={40}
        />
      </Field>

      <Field label="Duration (rounds, ticks down at the start of its turn)" className="mt-3">
        <DurationPicker value={rounds} onChange={setRounds} />
      </Field>
    </Dialog>
  );
}

export function ConditionDialog({
  combatant,
  cond,
  onClose,
  onChange,
  onRemove,
}: {
  combatant: Combatant;
  cond: Condition;
  onClose: () => void;
  onChange?: (rounds: number | null) => void;
  onRemove?: () => void;
}) {
  const info = conditionInfo(cond.name);
  return (
    <Dialog
      open
      onClose={onClose}
      title={cond.name}
      footer={
        onRemove ? (
          <>
            <button className="btn-ghost h-10" onClick={onClose}>
              Close
            </button>
            <button
              className="btn-danger h-10"
              onClick={() => {
                onRemove();
                onClose();
              }}
            >
              <X size={16} /> Remove
            </button>
          </>
        ) : undefined
      }
    >
      <p className="text-sm">{info?.summary ?? "Custom condition."}</p>
      {cond.note && <p className="mt-2 text-sm text-muted">{cond.note}</p>}
      <p className="mt-3 text-xs text-muted">
        On <b className="text-fg">{combatant.name}</b> ·{" "}
        {cond.rounds === null ? "until removed" : `${cond.rounds} round${cond.rounds === 1 ? "" : "s"} left`}
      </p>
      {onChange && (
        <Field label="Rounds left" className="mt-3">
          <DurationPicker value={cond.rounds} onChange={onChange} />
        </Field>
      )}
    </Dialog>
  );
}

export function ConcentrationDialog({ c, onClose, onEnd }: { c: Combatant; onClose: () => void; onEnd?: () => void }) {
  return (
    <Dialog
      open
      onClose={onClose}
      title={`${c.name} · Concentrating`}
      footer={
        onEnd ? (
          <>
            <button className="btn-ghost h-10" onClick={onClose}>
              Close
            </button>
            <button
              className="btn-danger h-10"
              onClick={() => {
                onEnd();
                onClose();
              }}
            >
              End concentration
            </button>
          </>
        ) : undefined
      }
    >
      <p className="text-sm">{CONCENTRATION_INFO}</p>
    </Dialog>
  );
}

// ------------------------------------------------------------------ page picker

function PagePicker({ value, onChange }: { value: string | null; onChange: (id: string | null) => void }) {
  const pages = useTree((s) => s.pages);
  const [q, setQ] = useState("");
  const selected = value ? pages.find((p) => p.id === value) : undefined;
  const matches = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return [];
    return pages.filter((p) => pageTitle(p).toLowerCase().includes(t)).slice(0, 8);
  }, [pages, q]);

  if (value)
    return (
      <div className="flex h-10 items-center gap-2 rounded-lg border border-line bg-surface-2 pl-3">
        <FileText size={15} className="shrink-0 text-muted" />
        <span className="min-w-0 flex-1 truncate text-sm">{selected ? pageTitle(selected) : "Missing page"}</span>
        <button type="button" className="icon-btn" onClick={() => onChange(null)} aria-label="Unlink page">
          <X size={16} />
        </button>
      </div>
    );

  return (
    <div>
      <div className="relative">
        <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
        <input className="input pl-9" placeholder="Search pages…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {matches.length > 0 && (
        <ul className="mt-1 max-h-48 overflow-y-auto rounded-lg border border-line">
          {matches.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                className="flex min-h-10 w-full flex-col justify-center px-3 py-1 text-left hover:bg-surface-2"
                onClick={() => {
                  onChange(p.id);
                  setQ("");
                }}
              >
                <span className="truncate text-sm">{pageTitle(p)}</span>
                <span className="truncate text-xs text-faint">{pagePath(p.id)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ add / edit combatant

export interface CombatantDraft {
  base: Partial<Combatant>;
  quantity: number;
  /** roll d20+initMod for each created combatant */
  rollInit: boolean;
  saveAsPreset: boolean;
}

export function CombatantEditor({
  initial,
  presets = [],
  onClose,
  onSubmit,
  onAddParty,
}: {
  /** undefined = add mode */
  initial?: Combatant;
  presets?: CombatantPreset[];
  onClose: () => void;
  onSubmit: (d: CombatantDraft) => void;
  onAddParty?: (players: CombatantPreset[]) => void;
}) {
  const editing = !!initial;
  const [name, setName] = useState(initial?.name ?? "");
  const [isPlayer, setIsPlayer] = useState(initial?.isPlayer ?? false);
  const [init, setInit] = useState(initial?.initiative != null ? String(initial.initiative) : "");
  const [rollInit, setRollInit] = useState(!editing);
  const [initMod, setInitMod] = useState(initial?.initMod ?? 0);
  const [hp, setHp] = useState(initial?.hp != null ? String(initial.hp) : "");
  const [maxHp, setMaxHp] = useState(initial?.maxHp != null ? String(initial.maxHp) : "");
  const [tempHp, setTempHp] = useState(initial?.tempHp ? String(initial.tempHp) : "");
  const [ac, setAc] = useState(initial?.ac != null ? String(initial.ac) : "");
  const [qty, setQty] = useState(1);
  const [color, setColor] = useState<string | null>(initial?.color ?? null);
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [hidden, setHidden] = useState(initial?.hidden ?? false);
  const [pageId, setPageId] = useState<string | null>(initial?.pageId ?? null);
  const [saveAsPreset, setSaveAsPreset] = useState(false);

  const players = presets.filter((p) => p.is_player);
  const monsters = presets.filter((p) => !p.is_player);

  const fromPreset = (p: CombatantPreset) => {
    const d = p.data ?? {};
    setName(p.name);
    setIsPlayer(p.is_player);
    setRollInit(!p.is_player);
    setInit("");
    setInitMod(d.initMod ?? 0);
    setMaxHp(d.maxHp != null ? String(d.maxHp) : "");
    setHp(d.maxHp != null ? String(d.maxHp) : "");
    setAc(d.ac != null ? String(d.ac) : "");
    setColor(d.color ?? null);
    setNotes(d.notes ?? "");
    setPageId(d.pageId ?? null);
    setHidden(false);
  };

  const submit = () => {
    const mx = toInt(maxHp);
    const cur = toInt(hp);
    const base: Partial<Combatant> = {
      name: name.trim() || (isPlayer ? "Player" : "Monster"),
      isPlayer,
      initiative: rollInit && !editing ? null : toInt(init),
      initMod,
      maxHp: mx ?? (editing ? null : cur),
      hp: cur ?? (editing ? null : mx),
      tempHp: Math.max(0, toInt(tempHp) ?? 0),
      ac: toInt(ac),
      color,
      notes: notes.trim() || undefined,
      hidden,
      pageId,
    };
    onSubmit({ base, quantity: editing || isPlayer ? 1 : qty, rollInit: rollInit && !editing, saveAsPreset });
    onClose();
  };

  return (
    <Dialog
      open
      onClose={onClose}
      wide
      title={editing ? `Edit ${initial.name}` : "Add combatant"}
      footer={
        <>
          <button className="btn-ghost h-10" onClick={onClose}>
            Cancel
          </button>
          <button className="btn-primary h-10" onClick={submit}>
            {editing ? "Save" : qty > 1 && !isPlayer ? `Add ${qty}` : "Add"}
          </button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className="space-y-3"
      >
        {!editing && presets.length > 0 && (
          <div className="space-y-2 rounded-xl border border-line bg-surface-2 p-3">
            {players.length > 0 && onAddParty && (
              <button
                type="button"
                className="btn-outline h-10 w-full"
                onClick={() => {
                  onAddParty(players);
                  onClose();
                }}
              >
                <Users size={16} /> Add whole party ({players.length})
              </button>
            )}
            <div className="text-xs font-medium text-muted">Fill from preset</div>
            <div className="flex max-h-28 flex-wrap gap-1.5 overflow-y-auto">
              {[...players, ...monsters].map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => fromPreset(p)}
                  className={clsx(
                    "h-9 rounded-full border px-3 text-sm",
                    p.is_player ? "border-accent/40 text-accent" : "border-line text-fg",
                  )}
                >
                  {p.name}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="flex gap-2">
          <Field label="Name" className="flex-1">
            <input
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={isPlayer ? "Character name" : "e.g. Goblin"}
              autoFocus={!editing}
              maxLength={60}
            />
          </Field>
          {!editing && !isPlayer && (
            <Field label="Quantity" className="w-32 shrink-0">
              <Stepper value={qty} onChange={setQty} min={1} max={30} label="Quantity" />
            </Field>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <Toggle checked={isPlayer} onChange={(v) => {
            setIsPlayer(v);
            if (!editing) setRollInit(!v);
          }}>
            Player character
          </Toggle>
          <Toggle checked={hidden} onChange={setHidden}>
            Hidden from players
          </Toggle>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Field label="Initiative">
            {rollInit && !editing ? (
              <button type="button" className="btn-outline h-10 w-full" onClick={() => setRollInit(false)} title="Set a number instead">
                <Dices size={16} /> d20{initMod >= 0 ? "+" : ""}
                {initMod}
              </button>
            ) : (
              <div className="flex gap-1">
                <NumInput value={init} onChange={setInit} placeholder="—" label="Initiative" />
                <button
                  type="button"
                  className="icon-btn h-10 w-10 shrink-0 border border-line"
                  onClick={() => (editing ? setInit(String(d20(initMod))) : setRollInit(true))}
                  title={`Roll d20${initMod >= 0 ? "+" : ""}${initMod}`}
                  aria-label="Roll initiative"
                >
                  <Dices size={16} />
                </button>
              </div>
            )}
          </Field>
          <Field label="Init mod">
            <Stepper value={initMod} onChange={setInitMod} min={-10} max={20} signed label="Initiative modifier" />
          </Field>
          <Field label="AC">
            <NumInput value={ac} onChange={setAc} placeholder="—" label="Armor class" />
          </Field>
          <Field label="Max HP">
            <NumInput value={maxHp} onChange={setMaxHp} placeholder="—" label="Max HP" />
          </Field>
          {editing && (
            <>
              <Field label="Current HP">
                <NumInput value={hp} onChange={setHp} placeholder="—" label="Current HP" />
              </Field>
              <Field label="Temp HP">
                <NumInput value={tempHp} onChange={setTempHp} placeholder="0" label="Temp HP" />
              </Field>
            </>
          )}
        </div>

        <Field label="Color">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setColor(null)}
              className={clsx("size-10 rounded-full border-2 bg-surface-2", !color ? "border-fg" : "border-transparent")}
              aria-label="No color"
            />
            {COMBATANT_COLORS.map((col) => (
              <button
                key={col}
                type="button"
                onClick={() => setColor(col)}
                className={clsx("size-10 rounded-full border-2", color === col ? "border-fg" : "border-transparent")}
                style={{ background: col }}
                aria-label={`Color ${col}`}
              />
            ))}
          </div>
        </Field>

        <Field label="Linked page">
          <PagePicker value={pageId} onChange={setPageId} />
        </Field>

        <Field label="Notes">
          <textarea
            className="input h-auto min-h-20 py-2"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Resistances, tactics, spell slots…"
          />
        </Field>

        {!editing && (
          <Toggle checked={saveAsPreset} onChange={setSaveAsPreset}>
            Save to {isPlayer ? "party" : "saved monsters"}
          </Toggle>
        )}
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}
