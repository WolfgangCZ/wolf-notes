"use client";

import clsx from "clsx";
import {
  Beer,
  Check,
  CloudSun,
  Copy,
  Dices,
  DoorOpen,
  FilePlus2,
  Gem,
  type LucideIcon,
  MessagesSquare,
  Pencil,
  Plus,
  Map as MapIcon,
  ScrollText,
  Store,
  Trash2,
  Trees,
  Users,
  X,
} from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "@/components/ui/toast";
import { generatorChrome } from "@/lib/gen/i18n";
import { pick } from "@/lib/gen/random";
import { generatorsFor } from "@/lib/gen/tables";
import { generatorToDoc, generatorToText } from "@/lib/gen/to-doc";
import type { GeneratorDef, GenKind, GenLine, GenResult, GenSetting } from "@/lib/gen/types";
import { DiceText } from "./DiceText";
import { SavePageDialog } from "./SaveDialogs";
import { tr } from "@/lib/i18n";
import type { SectionRole } from "@/lib/types";
import { copyText } from "./storage";

const ICONS: Record<GenKind, LucideIcon> = {
  names: Users,
  tavern: Beer,
  shop: Store,
  rumor: MessagesSquare,
  trinket: Gem,
  loot: Gem,
  encounter: Trees,
  weather: CloudSun,
  quest: ScrollText,
  room: DoorOpen,
};

const RANDOM = "";

/** Campaign section a quick-table result is filed into. */
function roleForKind(kind: GenKind): SectionRole {
  if (kind === "tavern" || kind === "shop" || kind === "room") return "locations";
  if (kind === "loot" || kind === "trinket") return "items";
  return "info";
}

function runWith(def: GeneratorDef, option: string): GenResult {
  const values = def.option?.values ?? [];
  const opt = option === RANDOM ? (values.length ? pick(values).id : undefined) : option;
  return def.run(opt);
}

const TONE_CLASS: Record<NonNullable<GenLine["tone"]>, string> = {
  info: "bg-accent-soft/60 border-accent/20",
  danger: "bg-danger-soft border-danger/25",
  warning: "bg-warn-soft border-warn/25",
  note: "bg-surface-2 border-line",
};

function ResultLine({ line, label }: { line: GenLine; label: string }) {
  const body = (
    <>
      {line.text !== undefined && (
        <p className="leading-relaxed [overflow-wrap:anywhere]">
          {line.label && <b>{line.label}: </b>}
          <DiceText text={line.text} label={line.label ? `${label}: ${line.label}` : label} />
        </p>
      )}
      {line.text === undefined && line.label && line.items?.length ? <p className="font-semibold">{line.label}</p> : null}
      {!!line.items?.length && (
        <ul className="mt-1 list-disc space-y-1 pl-5 leading-relaxed [overflow-wrap:anywhere]">
          {line.items.map((it, i) => (
            <li key={i}>
              <DiceText text={it} label={line.label ? `${label}: ${line.label}` : label} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
  if (line.tone) return <div className={clsx("rounded-lg border px-3 py-2", TONE_CLASS[line.tone])}>{body}</div>;
  return <div>{body}</div>;
}

/** Textarea that grows with its text (field-sizing where supported, rows estimate elsewhere). */
function GrowText({ value, onChange, label, className, placeholder }: { value: string; onChange: (v: string) => void; label: string; className?: string; placeholder?: string }) {
  const rows = Math.max(1, value.split("\n").reduce((n, l) => n + Math.max(1, Math.ceil(l.length / 42)), 0));
  return (
    <textarea
      className={clsx("input h-auto min-h-10 resize-none py-2 leading-relaxed [field-sizing:content]", className)}
      rows={rows}
      value={value}
      aria-label={label}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

function LineEditor({ line, onChange, onRemove }: { line: GenLine; onChange: (l: GenLine) => void; onRemove: () => void }) {
  const items = line.items ?? [];
  const setItem = (i: number, v: string) => onChange({ ...line, items: items.map((x, j) => (j === i ? v : x)) });
  return (
    <div className={clsx("space-y-1.5 rounded-lg border p-2", line.tone ? TONE_CLASS[line.tone] : "border-line")}>
      <div className="flex items-center gap-1.5">
        <input
          className="input h-9 min-w-0 flex-1 font-semibold"
          value={line.label ?? ""}
          placeholder={tr("Label (optional)", "Nadpis (nepovinné)")}
          aria-label={tr("Label", "Nadpis")}
          onChange={(e) => onChange({ ...line, label: e.target.value || undefined })}
        />
        <button type="button" className="icon-btn shrink-0 text-danger" onClick={onRemove} aria-label={tr("Remove line", "Odebrat řádek")}>
          <Trash2 size={16} />
        </button>
      </div>
      {line.text !== undefined && <GrowText value={line.text} label={line.label || tr("Text", "Text")} onChange={(text) => onChange({ ...line, text })} />}
      {items.map((it, i) => (
        <div key={i} className="flex items-start gap-1.5">
          <span className="mt-2.5 size-1.5 shrink-0 rounded-full bg-muted" />
          <GrowText value={it} label={`${line.label ?? ""} ${i + 1}`} onChange={(v) => setItem(i, v)} className="flex-1" />
          <button type="button" className="icon-btn mt-0.5 shrink-0" onClick={() => onChange({ ...line, items: items.filter((_, j) => j !== i) })} aria-label={tr("Remove item", "Odebrat položku")}>
            <X size={15} />
          </button>
        </div>
      ))}
      {line.items !== undefined && (
        <button type="button" className="btn-ghost h-9 text-sm" onClick={() => onChange({ ...line, items: [...items, ""] })}>
          <Plus size={15} /> {tr("Add item", "Přidat položku")}
        </button>
      )}
    </div>
  );
}

function ResultPanel({
  result,
  onChange,
  onReroll,
  onSave,
  onClose,
}: {
  result: GenResult;
  onChange: (r: GenResult) => void;
  onReroll: () => void;
  onSave: () => void;
  onClose: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const copy = async () =>
    toast((await copyText(generatorToText(result))) ? tr("Copied to clipboard", "Zkopírováno do schránky") : tr("Copy failed", "Kopírování se nepodařilo"), "info");
  const setLine = (i: number, l: GenLine) => onChange({ ...result, lines: result.lines.map((x, j) => (j === i ? l : x)) });
  return (
    <section className="card overflow-hidden" aria-live="polite">
      <div className="border-b border-line px-3 py-2.5">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            {editing ? (
              <div className="space-y-1.5">
                <input className="input h-10 text-lg font-bold" value={result.title} aria-label={tr("Title", "Název")} onChange={(e) => onChange({ ...result, title: e.target.value })} />
                <input
                  className="input h-9 text-sm"
                  value={result.subtitle ?? ""}
                  placeholder={tr("Subtitle (optional)", "Podtitul (nepovinné)")}
                  aria-label={tr("Subtitle", "Podtitul")}
                  onChange={(e) => onChange({ ...result, subtitle: e.target.value || undefined })}
                />
              </div>
            ) : (
              <>
                <h2 className="text-lg font-bold leading-tight [overflow-wrap:anywhere]">{result.title}</h2>
                {result.subtitle && <p className="mt-0.5 text-sm text-muted">{result.subtitle}</p>}
              </>
            )}
          </div>
          <button type="button" className={clsx("h-10 shrink-0", editing ? "btn-primary" : "btn-outline")} onClick={() => setEditing(!editing)} aria-pressed={editing}>
            {editing ? <Check size={16} /> : <Pencil size={16} />} {editing ? tr("Done", "Hotovo") : tr("Edit", "Upravit")}
          </button>
          {!editing && (
            <button type="button" className="btn-ghost h-10 shrink-0 text-muted lg:hidden" onClick={onClose}>
              {tr("Close", "Zavřít")}
            </button>
          )}
        </div>
      </div>
      <div className="space-y-2.5 p-3 text-sm">
        {editing ? (
          <>
            {result.lines.map((l, i) => (
              <LineEditor key={i} line={l} onChange={(nl) => setLine(i, nl)} onRemove={() => onChange({ ...result, lines: result.lines.filter((_, j) => j !== i) })} />
            ))}
            <button type="button" className="btn-outline h-10 w-full" onClick={() => onChange({ ...result, lines: [...result.lines, { label: tr("Note", "Poznámka"), text: "" }] })}>
              <Plus size={16} /> {tr("Add line", "Přidat řádek")}
            </button>
          </>
        ) : (
          result.lines.map((l, i) => <ResultLine key={i} line={l} label={result.title} />)
        )}
      </div>
      <div className="grid grid-cols-3 gap-2 border-t border-line p-3">
        <button
          className="btn-primary h-11 px-1"
          onClick={() => {
            setEditing(false);
            onReroll();
          }}
        >
          <Dices size={17} /> {tr("Reroll", "Přehodit")}
        </button>
        <button className="btn-outline h-11 px-1" onClick={() => void copy()}>
          <Copy size={16} /> {tr("Copy", "Kopírovat")}
        </button>
        <button className="btn-outline h-11 px-1" onClick={onSave}>
          <FilePlus2 size={16} /> <span className="truncate">{tr("Save", "Uložit")}</span>
        </button>
      </div>
    </section>
  );
}

export default function QuickTables({ setting }: { setting: GenSetting }) {
  const defs = generatorsFor(setting);
  const [options, setOptions] = useState<Partial<Record<GenKind, string>>>({});
  const [current, setCurrent] = useState<{ def: GeneratorDef; option: string; result: GenResult } | null>(null);
  const [saving, setSaving] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);

  /** Run a generator; a broken table must not crash the page. */
  const attempt = (def: GeneratorDef, option: string): boolean => {
    try {
      setCurrent({ def, option, result: runWith(def, option) });
      return true;
    } catch (e) {
      console.error("[gen] generator failed", def.kind, e);
      toast(tr(`Generator failed: ${(e as Error).message}`, `Generátor selhal: ${(e as Error).message}`), "error");
      return false;
    }
  };

  const run = (def: GeneratorDef) => {
    if (!attempt(def, options[def.kind] ?? RANDOM)) return;
    // phones: the panel sits above the grid – bring it into view
    requestAnimationFrame(() => {
      if (window.innerWidth < 1024) panelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)] lg:items-start">
      <div ref={panelRef} className={clsx("min-w-0 scroll-mt-4 lg:order-2 lg:sticky lg:top-4", !current && "hidden lg:block")}>
        {current ? (
          <ResultPanel
            key={current.result.id}
            result={current.result}
            onChange={(result) => setCurrent((c) => (c ? { ...c, result } : c))}
            onReroll={() => attempt(current.def, current.option)}
            onSave={() => setSaving(true)}
            onClose={() => setCurrent(null)}
          />
        ) : (
          <div className="card flex flex-col items-center gap-2 p-8 text-center text-sm text-muted">
            <MapIcon size={36} className="text-faint" />
            {tr("Pick a table on the left and tap it. The result shows up here.", "Vyber tabulku vlevo a klepni na ni. Výsledek se objeví tady.")}
          </div>
        )}
      </div>

      <ul className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2 lg:order-1">
        {defs.map((def) => {
          const Icon = ICONS[def.kind] ?? Dices;
          const ui = generatorChrome(setting, def.kind);
          const active = current?.def.kind === def.kind;
          return (
            <li key={def.kind} className={clsx("card flex flex-col overflow-hidden", active && "border-accent")}>
              <button type="button" onClick={() => run(def)} className="flex min-h-16 flex-1 items-start gap-3 px-3 py-2.5 text-left hover:bg-surface-2 active:bg-surface-3">
                <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">
                  <Icon size={18} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{ui?.title ?? def.title}</span>
                  <span className="block text-xs leading-snug text-muted">{ui?.description ?? def.description}</span>
                </span>
                <Dices size={18} className="mt-1 shrink-0 text-faint" />
              </button>
              {def.option && (
                <div className="border-t border-line px-3 py-2">
                  <label className="flex items-center gap-2">
                    <span className="shrink-0 text-xs font-medium text-muted">{ui?.optionLabel ?? def.option.label}</span>
                    <select
                      className="input h-10 min-w-0 flex-1"
                      value={options[def.kind] ?? RANDOM}
                      onChange={(e) => setOptions((o) => ({ ...o, [def.kind]: e.target.value }))}
                    >
                      <option value={RANDOM}>{tr("Random", "Náhodně")}</option>
                      {def.option.values.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {saving && current && (
        <SavePageDialog role={roleForKind(current.result.kind)} initialTitle={current.result.title} build={() => generatorToDoc(current.result)} onClose={() => setSaving(false)} />
      )}
    </div>
  );
}
