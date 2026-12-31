"use client";

import clsx from "clsx";
import { ArrowUpCircle, Check as CheckIcon, ChevronDown, Dices, Eye, Gauge, Minus, Moon, EyeOff, Heart, Pencil, Plus, Shield, Skull, Sparkles, Star, Swords, Trash2, Wand2 } from "lucide-react";
import { confirmAction } from "@/components/ui/Dialog";
import { CreateCharacterDialog } from "./CreateCharacterDialog";
import { LevelUpDialog } from "./LevelUpDialog";
import { type ReactNode, useState } from "react";
import { HpSheet } from "@/components/dnd/tracker-dialogs";
import { makeCombatant } from "@/components/dnd/encounter-logic";
import {
  ABILITY_KEYS,
  type AbilityKey,
  type CharacterData,
  type Counter,
  type CustomAttack,
  type CustomSkill,
  type Feature,
  type Mod,
  type ProfLevel,
  type RollInfo,
  type SheetItem,
  abilityCheck,
  abilityName,
  abilityScores,
  hitDiceLeft,
  hitDie,
  longRest,
  pendingAsi,
  abilityShort,
  applyHp,
  armorClass,
  attacks,
  bonusFormula,
  bonusText,
  characterSubtitle,
  context,
  formatCoins,
  customSkillCheck,
  featureOn,
  featureRoll,
  passivePerception,
  initiative,
  maxHp,
  modTargetLabel,
  savingThrow,
  signed,
  situationalRoll,
  skillCheck,
  sortedSkills,
  uid,
} from "@/lib/character";
import { counterPresets } from "@/lib/character-creation";
import { askRoll } from "@/lib/dice";
import { plural, tr } from "@/lib/i18n";
import {
  AsiPicker,
  AttackDialog,
  CoinChips,
  CounterDialog,
  MoneyDialog,
  FeatureDialog,
  Field,
  ItemDialog,
  KIND_LABEL,
  NumField,
  SkillDialog,
  attackFromItem,
  newAttack,
  newCounter,
  newFeature,
  newItem,
  newSkill,
  profLabel,
} from "./sheet-dialogs";

type Dlg =
  | { kind: "item"; item: SheetItem; isNew: boolean }
  | { kind: "feature"; feature: Feature; isNew: boolean }
  | { kind: "skill"; skill: CustomSkill; isNew: boolean }
  | { kind: "attack"; attack: CustomAttack; isNew: boolean }
  | { kind: "hp" }
  | { kind: "money" }
  | { kind: "levelup" }
  | { kind: "create" }
  | { kind: "counter"; counter: Counter; isNew: boolean }
  | null;

const upsert = <T extends { id: string }>(list: T[], x: T) => (list.some((y) => y.id === x.id) ? list.map((y) => (y.id === x.id ? x : y)) : [...list, x]);

// ------------------------------------------------------------------ small pieces

function Card({
  title,
  icon,
  action,
  children,
  className,
  collapsed,
  onToggle,
  summary,
}: {
  title: string;
  icon?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  /** With onToggle the header folds the card; summary is shown while folded. */
  collapsed?: boolean;
  onToggle?: () => void;
  summary?: string;
}) {
  const head = (
    <>
      {icon && <span className="shrink-0 text-muted [&>svg]:size-4">{icon}</span>}
      <h2 className={clsx("shrink-0 text-sm font-semibold", !onToggle && "flex-1")}>{title}</h2>
    </>
  );
  return (
    <section className={clsx("card overflow-hidden", className)}>
      <div className={clsx("flex min-h-11 items-center gap-2 px-3 py-1", !collapsed && "border-b border-line")}>
        {onToggle ? (
          <button type="button" className="flex min-h-9 min-w-0 flex-1 items-center gap-2 text-left" onClick={onToggle} aria-expanded={!collapsed}>
            {head}
            {collapsed && summary && <span className="min-w-0 truncate text-xs text-muted">{summary}</span>}
            <ChevronDown size={16} className={clsx("ml-auto shrink-0 text-muted transition-transform", !collapsed && "rotate-180")} />
          </button>
        ) : (
          head
        )}
        {action}
      </div>
      {!collapsed && children}
    </section>
  );
}

const FOLD_KEY = "wolf.sheet.folded";
type Fold = { skills: boolean; features: boolean; higher: boolean };

/** Folded cards, remembered on this device; phones start with the long cards folded. */
function useFold(): [Fold, (k: keyof Fold, v?: boolean) => void] {
  const [fold, setFold] = useState<Fold>(() => {
    const phone = typeof window !== "undefined" && window.innerWidth < 768;
    const def: Fold = { skills: phone, features: phone, higher: true };
    try {
      const raw = window.localStorage.getItem(FOLD_KEY);
      return raw ? { ...def, ...(JSON.parse(raw) as Partial<Fold>) } : def;
    } catch {
      return def;
    }
  });
  const toggle = (k: keyof Fold, v?: boolean) =>
    setFold((cur) => {
      const next = { ...cur, [k]: v ?? !cur[k] };
      try {
        window.localStorage.setItem(FOLD_KEY, JSON.stringify(next));
      } catch {
        /* private mode – just not remembered */
      }
      return next;
    });
  return [fold, toggle];
}

function advText(info: RollInfo) {
  if (info.bonus.adv && !info.bonus.dis) return tr("adv.", "výh.");
  if (info.bonus.dis && !info.bonus.adv) return tr("dis.", "nevýh.");
  return "";
}

/** The bonus of a roll as a button: tap = "what to roll" (or a digital roll). */
function RollBtn({ info, className, children }: { info: RollInfo; className?: string; children?: ReactNode }) {
  const adv = advText(info);
  return (
    <button
      type="button"
      className={clsx(
        "inline-flex min-h-9 min-w-12 items-center justify-center gap-1 rounded-lg border border-line bg-surface-2 px-2 font-semibold tabular-nums hover:border-accent hover:text-accent active:bg-surface-3",
        className,
      )}
      onClick={() => askRoll(info.formula, info.label)}
      aria-label={`${info.label}: ${bonusText(info.bonus)}${adv ? ` ${adv}` : ""}`}
    >
      {children ?? (
        <>
          {bonusText(info.bonus)}
          {adv && <span className={clsx("text-[11px] font-bold uppercase", info.bonus.adv ? "text-success" : "text-danger")}>{adv}</span>}
        </>
      )}
    </button>
  );
}

/** Situational modifiers next to a roll: tap = roll including it. */
function SitChips({ info, standalone }: { info: { situational: RollInfo["situational"] } & Partial<RollInfo>; standalone?: boolean }) {
  if (!info.situational.length) return null;
  return (
    <div className="mt-1 flex flex-wrap gap-1">
      {info.situational.map((s) => (
        <button
          key={s.id}
          type="button"
          className="inline-flex min-h-9 max-w-full items-center gap-1 rounded-full border border-dashed border-line px-2.5 text-left text-xs text-muted hover:border-accent hover:text-accent"
          onClick={() => {
            if (standalone || !info.formula) askRoll(bonusFormula(s.bonus), `${s.source} – ${s.when}`);
            else {
              const r = situationalRoll(info as RollInfo, s);
              askRoll(r.formula, r.label);
            }
          }}
          title={s.source}
        >
          <span className="font-semibold text-fg">{s.text}</span>
          <span className="truncate">{s.when}</span>
        </button>
      ))}
    </div>
  );
}

function ProfDot({ level, onClick, label }: { level: ProfLevel; onClick?: () => void; label: string }) {
  const dot = (
    <span
      className={clsx(
        "flex size-3.5 items-center justify-center rounded-full border-2",
        level ? "border-accent bg-accent" : "border-faint",
        level === 2 && "ring-2 ring-accent/40 ring-offset-1 ring-offset-surface",
      )}
    />
  );
  if (!onClick)
    return (
      <span className="flex size-6 shrink-0 items-center justify-center" title={profLabel(level)} aria-label={profLabel(level)}>
        {dot}
      </span>
    );
  return (
    <button type="button" className="icon-btn shrink-0" onClick={onClick} aria-label={`${label}: ${profLabel(level)}`} title={profLabel(level)}>
      {dot}
    </button>
  );
}

const AB_WORD: Record<string, AbilityKey> = { str: "str", síl: "str", sil: "str", dex: "dex", obr: "dex", con: "con", odl: "con", int: "int", wis: "wis", mdr: "wis", cha: "cha" };

/** "adv" → "výhoda", "+wis" → "+MDR", "level" → "úroveň" for display. */
const modValueText = (v: string) =>
  v
    .replace(/(^|\s|\+)(adv|výh|vyh)(?=\s|$)/giu, `$1${tr("advantage", "výhoda")}`)
    .replace(/(^|\s|\+)(dis|nevýh|nevyh)(?=\s|$)/giu, `$1${tr("disadvantage", "nevýhoda")}`)
    .replace(/(^|\s|\+|-)prof(?=\s|$|[+-])/gi, `$1${tr("prof.", "zdat.")}`)
    .replace(/(^|\s|\+|-)(level|lvl)(?=\s|$|[+-])/gi, `$1${tr("level", "úroveň")}`)
    .replace(/(^|\s|\+|-)(str|síl|sil|dex|obr|con|odl|int|wis|mdr|cha)(?=\s|$|[+-])/giu, (_, pre: string, w: string) => `${pre}${abilityShort(AB_WORD[w.toLowerCase()])}`);

function ModChips({ mods, sheet }: { mods: Mod[]; sheet: CharacterData }) {
  if (!mods.length) return null;
  return (
    <div className="mt-1 flex flex-wrap gap-1">
      {mods.map((m) => (
        <span key={m.id} className={clsx("chip h-auto min-h-6 py-0.5", m.when ? "border border-dashed border-line bg-transparent" : "bg-accent-soft text-accent")}>
          {modTargetLabel(m.on, sheet)} {modValueText(m.v)}
          {m.when ? ` (${m.when})` : ""}
        </span>
      ))}
    </div>
  );
}

function Pips({ n, max, onChange, label }: { n: number; max: number; onChange: (v: number) => void; label: string }) {
  return (
    <div className="flex items-center" aria-label={label}>
      {Array.from({ length: max }, (_, i) => (
        <button
          key={i}
          type="button"
          className="flex size-9 items-center justify-center"
          onClick={() => onChange(i < n ? i : i + 1)}
          aria-label={`${label} ${i + 1}`}
          aria-pressed={i < n}
        >
          <span className={clsx("size-4 rounded-full border-2", i < n ? "border-accent bg-accent" : "border-faint")} />
        </button>
      ))}
    </div>
  );
}

// ------------------------------------------------------------------ sheet

export default function CharacterSheet({
  data: d,
  name,
  onName,
  update,
  toolbar,
}: {
  data: CharacterData;
  name: string;
  onName: (n: string) => void;
  update: (fn: (d: CharacterData) => CharacterData) => void;
  /** Extra buttons in the header (share, delete …). */
  toolbar?: ReactNode;
}) {
  const [editing, setEditing] = useState(false);
  const [fold, setFold] = useFold();
  const [dlg, setDlg] = useState<Dlg>(null);
  const set = (p: Partial<CharacterData>) => update((cur) => ({ ...cur, ...p }));
  const ctx = context(d);
  const ac = armorClass(d);
  const max = maxHp(d);
  const init = initiative(d);
  const atks = attacks(d);
  const higher = d.features.filter((f) => (f.level ?? 1) > d.level).length;
  const reached = d.features.length - higher;
  const featureSummary = [plural(reached, ["feature", "features"], ["schopnost", "schopnosti", "schopností"]), higher ? tr(`+${higher} at higher levels`, `+${higher} na vyšších úrovních`) : ""]
    .filter(Boolean)
    .join(" · ");
  const skillSummary =
    sortedSkills()
      .filter(([id]) => (d.skills[id] ?? 0) > 0 && !d.hiddenSkills.includes(id))
      .map(([id]) => {
        const info = skillCheck(d, id);
        return `${info.label.replace(/ \(.*\)$/, "")} ${bonusText(info.bonus)}`;
      })
      .join(", ") || tr("no proficient skills yet", "zatím bez zdatností");
  const hdLeft = hitDiceLeft(d);
  const scores = abilityScores(d);
  const pending = pendingAsi(d);

  return (
    <div className="mx-auto w-full max-w-5xl space-y-3 px-3 py-3 sm:px-4">
      {/* ------------------------------------------------ header */}
      <section className="card p-3">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            {editing ? (
              <input className="input h-11 text-lg font-bold" value={name} onChange={(e) => onName(e.target.value)} placeholder={tr("Character name", "Jméno postavy")} aria-label={tr("Character name", "Jméno postavy")} />
            ) : (
              <>
                <h1 className="truncate text-xl font-bold">{name || tr("Unnamed", "Bez jména")}</h1>
                <div className="flex flex-wrap items-center gap-x-2">
                  <p className="text-sm text-muted">{characterSubtitle(d)}</p>
                  {d.level < 20 && (
                    <button type="button" className="inline-flex h-9 items-center gap-1 rounded-lg px-1 text-xs font-medium text-accent hover:bg-accent-soft" onClick={() => setDlg({ kind: "levelup" })}>
                      <ArrowUpCircle size={15} /> {tr("Level up", "Nová úroveň")}
                    </button>
                  )}
                  <button type="button" className="inline-flex h-9 items-center gap-1 rounded-lg px-1 text-xs font-medium text-accent hover:bg-accent-soft" onClick={() => setDlg({ kind: "create" })}>
                    <Wand2 size={15} /> {tr("Create character", "Tvorba postavy")}
                  </button>
                </div>
                {d.player && <p className="text-xs text-faint">{tr("Player", "Hráč")}: {d.player}</p>}
              </>
            )}
          </div>
          {toolbar}
          <button type="button" className={clsx("h-10 shrink-0", editing ? "btn-primary" : "btn-outline")} onClick={() => setEditing(!editing)} aria-pressed={editing}>
            {editing ? <CheckIcon size={16} /> : <Pencil size={16} />}
            <span className="hidden sm:inline">{editing ? tr("Done", "Hotovo") : tr("Edit", "Upravit")}</span>
          </button>
        </div>
        {editing && (
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Field label={tr("Class", "Povolání")}>
              <input className="input" value={d.klass} onChange={(e) => set({ klass: e.target.value })} />
            </Field>
            <Field label={tr("Level", "Úroveň")}>
              <NumField value={d.level} min={1} max={20} label={tr("Level", "Úroveň")} onChange={(v) => set({ level: v ?? 1 })} />
            </Field>
            <Field label={tr("Ancestry", "Rasa / původ")}>
              <input className="input" value={d.ancestry} onChange={(e) => set({ ancestry: e.target.value })} />
            </Field>
            <Field label={tr("Background", "Zázemí")}>
              <input className="input" value={d.background} onChange={(e) => set({ background: e.target.value })} />
            </Field>
            <Field label={tr("Player", "Hráč")} className="col-span-2">
              <input className="input" value={d.player} onChange={(e) => set({ player: e.target.value })} />
            </Field>
          </div>
        )}
      </section>

      {/* ------------------------------------------------ vitals */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <section className="card col-span-2 p-3">
          <div className="flex items-center gap-2 text-xs font-medium text-muted">
            <Heart size={14} /> {tr("Hit points", "Životy")}
            {d.tempHp > 0 && <span className="chip ml-auto bg-accent-soft text-accent">+{d.tempHp} {tr("temp", "dočasné")}</span>}
          </div>
          <button type="button" className="mt-1 flex w-full items-baseline gap-1 rounded-lg text-left" onClick={() => setDlg({ kind: "hp" })} aria-label={tr("Change hit points", "Změnit životy")}>
            <span className={clsx("text-4xl font-bold tabular-nums", d.hp <= 0 ? "text-danger" : d.hp <= max / 2 ? "text-warn" : "text-fg")}>{d.hp}</span>
            <span className="text-lg text-muted tabular-nums">/ {max}</span>
            <span className="ml-auto self-center text-xs text-accent">{tr("Damage / heal", "Zranění / léčení")}</span>
          </button>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-surface-3">
            <div className={clsx("h-full rounded-full", d.hp <= max / 2 ? "bg-warn" : "bg-success")} style={{ width: `${Math.max(0, Math.min(100, (d.hp / Math.max(1, max)) * 100))}%` }} />
          </div>
          {editing && (
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Field label={tr("Max HP", "Max. životy")}>
                <NumField value={d.maxHp} min={0} max={999} label={tr("Max HP", "Max. životy")} onChange={(v) => set({ maxHp: v ?? 1 })} />
              </Field>
              <Field label={tr("Hit dice", "Kostky životů")}>
                <input className="input font-mono" value={d.hitDice} onChange={(e) => set({ hitDice: e.target.value })} />
              </Field>
            </div>
          )}
          {!editing && (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span className="text-xs text-muted">
                {tr("Hit dice", "Kostky životů")}:{" "}
                <span className={clsx("font-semibold tabular-nums", hdLeft ? "text-fg" : "text-danger")}>
                  {hdLeft}/{d.level}
                </span>{" "}
                <span className="font-mono">
                  × {tr("d", "k")}
                  {hitDie(d)}
                </span>
              </span>
              <button
                type="button"
                className="btn-outline h-9 px-2.5 text-xs"
                disabled={!hdLeft || d.hp >= max}
                title={tr("Short rest: spend a hit die and heal", "Krátký odpočinek: utratit kostku a vyléčit se")}
                onClick={() => {
                  const con = context(d).mods.con;
                  askRoll(`1d${hitDie(d)}${con ? signed(con) : ""}`, tr("Hit die (short rest)", "Kostka životů (krátký odpočinek)"), {
                    resultLabel: tr("Heal by this", "Vyléčit o tolik"),
                    onResult: (n) =>
                      update((cur) => (cur.hitDiceUsed >= cur.level ? cur : { ...cur, ...applyHp(cur, "heal", Math.max(1, n)), hitDiceUsed: cur.hitDiceUsed + 1 })),
                  });
                }}
              >
                <Dices size={14} /> {tr("Spend a die", "Utratit kostku")}
              </button>
              <button
                type="button"
                className="btn-ghost ml-auto h-9 px-2.5 text-xs"
                onClick={async () => {
                  const ok = await confirmAction(tr("Long rest?", "Dlouhý odpočinek?"), {
                    message: tr(
                      "Full hit points, half of the hit dice back, all feature uses restored, death saves cleared.",
                      "Plné životy, polovina kostek životů zpět, obnovená všechna použití schopností, vynulované záchrany před smrtí.",
                    ),
                    okLabel: tr("Rest", "Odpočinout si"),
                  });
                  if (ok) update((cur) => ({ ...cur, ...longRest(cur) }));
                }}
              >
                <Moon size={14} /> {tr("Long rest", "Dlouhý odpočinek")}
              </button>
            </div>
          )}
          {d.hp <= 0 && (
            <div className="mt-2 flex flex-wrap items-center gap-x-3 rounded-lg bg-danger-soft px-2 py-1 text-sm">
              <Skull size={15} className="text-danger" />
              <span className="text-xs font-medium">{tr("Death saves", "Záchrana před smrtí")}</span>
              <span className="flex items-center text-xs text-success">
                ✓ <Pips n={d.deathSaves.success} max={3} label={tr("Successes", "Úspěchy")} onChange={(v) => set({ deathSaves: { ...d.deathSaves, success: v } })} />
              </span>
              <span className="flex items-center text-xs text-danger">
                ✗ <Pips n={d.deathSaves.fail} max={3} label={tr("Failures", "Neúspěchy")} onChange={(v) => set({ deathSaves: { ...d.deathSaves, fail: v } })} />
              </span>
            </div>
          )}
        </section>

        <section className="card p-3">
          <div className="flex items-center gap-1 text-xs font-medium text-muted">
            <Shield size={14} /> {tr("Armor Class", "Obranné číslo")}
          </div>
          <div className="mt-1 text-4xl font-bold tabular-nums">{ac.total}</div>
          <p className="mt-1 text-[11px] leading-tight text-muted">{ac.parts.join(" · ")}</p>
          {editing && (
            <Field label={tr("Fixed AC (empty = auto)", "Pevné OČ (prázdné = auto)")} className="mt-2">
              <NumField value={d.acOverride} nullable min={0} max={40} placeholder="auto" label={tr("Fixed AC", "Pevné OČ")} onChange={(v) => set({ acOverride: v })} />
            </Field>
          )}
        </section>

        <section className="card space-y-2 p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted">{tr("Initiative", "Iniciativa")}</span>
            <RollBtn info={init} />
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted">{tr("Proficiency", "Zdatnost")}</span>
            {editing ? (
              <NumField value={d.profBonus} nullable min={0} max={10} placeholder={String(ctx.prof)} className="h-9 w-16 text-center" label={tr("Proficiency bonus", "Zdatnostní bonus")} onChange={(v) => set({ profBonus: v })} />
            ) : (
              <span className="font-semibold tabular-nums">{signed(ctx.prof)}</span>
            )}
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted">{tr("Speed", "Rychlost")}</span>
            {editing ? (
              <input className="input h-9 w-20 text-center" value={d.speed} aria-label={tr("Speed", "Rychlost")} onChange={(e) => set({ speed: e.target.value })} />
            ) : (
              <span className="font-semibold">{d.speed}</span>
            )}
          </div>
          <button
            type="button"
            className={clsx("flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border text-xs font-medium", d.inspiration ? "border-accent bg-accent-soft text-accent" : "border-line text-muted")}
            onClick={() => set({ inspiration: !d.inspiration })}
            aria-pressed={d.inspiration}
          >
            <Star size={14} className={d.inspiration ? "fill-current" : ""} /> {tr("Inspiration", "Inspirace")}
          </button>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted">{tr("Passive Perception", "Pasivní vnímání")}</span>
            <span className="font-semibold tabular-nums">{passivePerception(d)}</span>
          </div>
          <SitChips info={init} />
        </section>
      </div>

      {/* ------------------------------------------------ abilities */}
      {pending.length > 0 && (
        <button
          type="button"
          className="flex min-h-11 w-full items-center gap-2 rounded-xl border border-warn bg-warn-soft px-3 py-2 text-left text-sm text-warn"
          onClick={() => {
            setFold("features", false);
            setTimeout(() => document.getElementById(`feat-${pending[0].id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 50);
          }}
        >
          <ArrowUpCircle size={18} className="shrink-0" />
          <span className="flex-1">
            {tr(
              `Ability score improvement (level ${pending[0].level ?? 1}) – choose which abilities go up.`,
              `Zvýšení vlastností (${pending[0].level ?? 1}. úroveň) – vyber, které vlastnosti se zvýší.`,
            )}
          </span>
          <span className="shrink-0 font-semibold">{tr("Choose", "Vybrat")}</span>
        </button>
      )}
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        {ABILITY_KEYS.map((a) => {
          const chk = abilityCheck(d, a);
          const sv = savingThrow(d, a);
          const prof = d.saves.includes(a);
          return (
            <section key={a} className="card flex flex-col items-center gap-1 p-2 text-center">
              <div className="text-xs font-bold tracking-wide text-muted" title={abilityName(a)}>
                {abilityShort(a)}
              </div>
              <RollBtn info={chk} className="h-12 w-full text-2xl" />
              {editing ? (
                <>
                  <NumField value={d.abilities[a]} min={1} max={30} className="h-9 w-16 text-center" label={abilityName(a)} onChange={(v) => set({ abilities: { ...d.abilities, [a]: v ?? 10 } })} />
                  {scores[a] !== d.abilities[a] && <div className="text-[11px] text-accent">{tr(`→ ${scores[a]} with improvements`, `→ ${scores[a]} se zvýšením`)}</div>}
                </>
              ) : (
                <div className="text-sm tabular-nums text-muted">
                  {scores[a]}
                  {scores[a] !== d.abilities[a] && (
                    <span className="ml-1 text-[11px] font-semibold text-accent" title={tr("from ability score improvements", "ze zvýšení vlastností")}>
                      ({signed(scores[a] - d.abilities[a])})
                    </span>
                  )}
                </div>
              )}
              <div className="mt-1 flex w-full items-center justify-center gap-1 border-t border-line pt-1.5">
                <ProfDot
                  level={prof ? 1 : 0}
                  label={`${tr("Save", "Záchrana")} ${abilityShort(a)}`}
                  onClick={editing ? () => set({ saves: prof ? d.saves.filter((x) => x !== a) : [...d.saves, a] }) : undefined}
                />
                <RollBtn info={sv} className="min-w-0 flex-1 text-sm">
                  <span className="text-[10px] font-medium uppercase text-muted">{tr("save", "záchr.")}</span> {bonusText(sv.bonus)}
                  {advText(sv) && <span className={clsx("text-[10px] font-bold", sv.bonus.adv ? "text-success" : "text-danger")}>{advText(sv)}</span>}
                </RollBtn>
              </div>
              <SitChips info={sv} />
              <SitChips info={chk} />
            </section>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 lg:items-start">
        {/* ------------------------------------------------ skills */}
        <Card
          title={tr("Skills", "Dovednosti")}
          icon={<Sparkles />}
          collapsed={fold.skills}
          onToggle={() => setFold("skills")}
          summary={skillSummary}
          action={
            <button type="button" className="btn-ghost h-9 text-sm" onClick={() => setDlg({ kind: "skill", skill: newSkill(), isNew: true })}>
              <Plus size={15} /> {tr("Own skill", "Vlastní")}
            </button>
          }
        >
          {editing && (
            <p className="border-b border-line px-3 py-2 text-xs text-muted">
              {tr("Tap the dot to switch: none → proficient → expertise.", "Klepnutím na tečku přepnete: nic → zdatnost → odbornost.")}
            </p>
          )}
          <ul className="divide-y divide-line">
            {sortedSkills().map(([id, ab]) => {
              const hidden = d.hiddenSkills.includes(id);
              if (hidden && !editing) return null;
              const info = skillCheck(d, id);
              const lvl = d.skills[id] ?? 0;
              return (
                <li key={id} className={clsx("px-2 py-1", hidden && "opacity-50")}>
                  <div className="flex items-center gap-1">
                    <ProfDot
                      level={lvl}
                      label={info.label}
                      onClick={editing ? () => set({ skills: { ...d.skills, [id]: ((lvl + 1) % 3) as ProfLevel } }) : undefined}
                    />
                    <span className="min-w-0 flex-1 truncate text-sm">
                      {info.label.replace(/ \(.*\)$/, "")} <span className="text-xs text-faint">{abilityShort(ab)}</span>
                    </span>
                    {editing ? (
                      <button
                        type="button"
                        className="icon-btn shrink-0"
                        onClick={() => set({ hiddenSkills: hidden ? d.hiddenSkills.filter((x) => x !== id) : [...d.hiddenSkills, id] })}
                        aria-label={hidden ? tr(`Show ${info.label}`, `Zobrazit ${info.label}`) : tr(`Hide ${info.label}`, `Skrýt ${info.label}`)}
                        title={hidden ? tr("Not used in this game – tap to show", "V této hře se nepoužívá – klepnutím zobrazit") : tr("Hide (not used in this game)", "Skrýt (v této hře se nepoužívá)")}
                      >
                        {hidden ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    ) : (
                      <RollBtn info={info} className="text-sm" />
                    )}
                  </div>
                  <div className="pl-7">
                    <SitChips info={info} />
                  </div>
                </li>
              );
            })}
            {d.customSkills.map((s) => {
              const info = customSkillCheck(d, s);
              return (
                <li key={s.id} className="bg-surface-2/50 px-2 py-1">
                  <div className="flex items-center gap-1">
                    <ProfDot level={s.prof} label={info.label} />
                    <button type="button" className="flex min-h-9 min-w-0 flex-1 items-center gap-1 truncate text-left text-sm" onClick={() => setDlg({ kind: "skill", skill: s, isNew: false })}>
                      <span className="truncate">{s.name}</span> <span className="text-xs text-faint">{abilityShort(s.ability)}</span>
                      <Pencil size={12} className="shrink-0 text-faint" />
                    </button>
                    <RollBtn info={info} className="text-sm" />
                  </div>
                  <div className="pl-7">
                    <SitChips info={info} />
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>

        <div className="min-w-0 space-y-3">
          {/* ------------------------------------------------ attacks */}
          <Card
            title={tr("Attacks", "Útoky")}
            icon={<Swords />}
            action={
              <button type="button" className="btn-ghost h-9 text-sm" onClick={() => setDlg({ kind: "attack", attack: newAttack(), isNew: true })}>
                <Plus size={15} /> {tr("Attack", "Útok")}
              </button>
            }
          >
            {atks.length === 0 ? (
              <p className="px-3 py-4 text-sm text-muted">
                {tr("Equip a weapon in the inventory or add your own attack.", "Vezměte do ruky zbraň v inventáři nebo přidejte vlastní útok.")}
              </p>
            ) : (
              <ul className="divide-y divide-line">
                {atks.map((at) => (
                  <li key={at.id} className="px-3 py-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        className="flex min-h-9 min-w-0 flex-1 basis-32 flex-col justify-center text-left"
                        onClick={() => {
                          if (at.customId) {
                            const a = d.attacks.find((x) => x.id === at.customId);
                            if (a) setDlg({ kind: "attack", attack: a, isNew: false });
                          } else if (at.itemId) {
                            const it = d.items.find((i) => i.id === at.itemId);
                            if (it) setDlg({ kind: "item", item: it, isNew: false });
                          }
                        }}
                      >
                        <span className={clsx("truncate text-sm font-medium", at.unequipped && "text-muted")}>{at.name}</span>
                        {(() => {
                          const it = at.customId && at.itemId ? d.items.find((i) => i.id === at.itemId) : undefined;
                          const sub = [it && it.name !== at.name ? `${tr("item:", "předmět:")} ${it.name}` : "", at.type, at.text].filter(Boolean).join(" · ");
                          return sub && <span className="truncate text-xs text-muted">{sub}</span>;
                        })()}
                      </button>
                      <RollBtn info={at.toHit} className="text-sm">
                        <span className="text-[10px] font-medium uppercase text-muted">{tr("hit", "útok")}</span> {bonusText(at.toHit.bonus)}
                        {advText(at.toHit) && <span className="text-[10px] font-bold">{advText(at.toHit)}</span>}
                      </RollBtn>
                      {at.damage && (
                        <RollBtn info={at.damage} className="text-sm">
                          <span className="font-mono">{at.damage.formula.replace(/\+-/g, "-")}</span>
                        </RollBtn>
                      )}
                      {at.damage2 && (
                        <RollBtn info={at.damage2} className="text-sm">
                          <span className="text-[10px] text-muted">2×✋</span> <span className="font-mono">{at.damage2.formula}</span>
                        </RollBtn>
                      )}
                    </div>
                    {at.unequipped && at.itemId && (
                      <button
                        type="button"
                        className="chip mt-1 h-auto min-h-9 whitespace-normal border border-warn bg-warn-soft px-3 py-1 text-left text-warn"
                        onClick={() => set({ items: d.items.map((x) => (x.id === at.itemId ? { ...x, equipped: true } : x)) })}
                      >
                        {tr("Item not equipped – its bonuses don't count. Take it in hand", "Předmět nenosí – jeho úpravy neplatí. Vzít do ruky")}
                      </button>
                    )}
                    <SitChips info={at.toHit} />
                    <SitChips info={{ situational: at.extraDamage }} standalone />
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {/* ------------------------------------------------ features */}
          <Card
            title={tr("Features & traits", "Schopnosti a rysy")}
            icon={<Star />}
            collapsed={fold.features}
            onToggle={() => setFold("features")}
            summary={featureSummary}
            action={
              <button type="button" className="btn-ghost h-9 text-sm" onClick={() => setDlg({ kind: "feature", feature: newFeature(), isNew: true })}>
                <Plus size={15} /> {tr("Feature", "Schopnost")}
              </button>
            }
          >
            {d.features.length === 0 ? (
              <p className="px-3 py-4 text-sm text-muted">
                {tr(
                  "Class features, feats, blessings… A feature can add to any roll (e.g. +1d4 to saves).",
                  "Schopnosti povolání, odbornosti, požehnání… Schopnost může přidávat k libovolným hodům (např. +1d4 k záchranám).",
                )}
              </p>
            ) : (
              <ul className="divide-y divide-line">
                {(fold.higher ? d.features.filter((f) => (f.level ?? 1) <= d.level) : d.features).map((f) => {
                  const locked = (f.level ?? 1) > d.level;
                  const on = featureOn(d, f);
                  const roll = featureRoll(d, f);
                  return (
                  <li key={f.id} id={`feat-${f.id}`} className={clsx("flex scroll-mt-20 flex-wrap items-start gap-1 px-2 py-1.5", locked && "opacity-60")}>
                    <button
                        type="button"
                        role="switch"
                        aria-checked={f.active}
                        className="icon-btn shrink-0"
                        onClick={() => set({ features: d.features.map((x) => (x.id === f.id ? { ...x, active: !x.active } : x)) })}
                        aria-label={`${f.name}: ${f.active ? tr("active", "aktivní") : tr("inactive", "neaktivní")}`}
                        title={f.active ? tr("Active – effects count", "Aktivní – účinky platí") : tr("Inactive", "Neaktivní")}
                      >
                        <span className={clsx("flex size-4 items-center justify-center rounded border-2", f.active ? "border-accent bg-accent text-accent-fg" : "border-faint")}>
                          {f.active && <CheckIcon size={11} strokeWidth={3} />}
                        </span>
                      </button>
                    <button type="button" className="min-h-9 min-w-0 flex-1 py-1 text-left" onClick={() => setDlg({ kind: "feature", feature: f, isNew: false })}>
                      <div className={clsx("text-sm font-medium", !on && "text-muted")}>
                        {f.name}
                        {f.level && f.level > 1 && (
                          <span className={clsx("chip ml-1.5 h-5 align-middle", locked ? "" : "bg-accent-soft text-accent")}>
                            {tr(`level ${f.level}`, `${f.level}. úroveň`)}
                          </span>
                        )}
                      </div>
                      {f.text && <div className="line-clamp-2 whitespace-pre-line text-xs text-muted">{f.text}</div>}
                      <ModChips mods={f.mods} sheet={d} />
                    </button>
                    {roll && !locked && (
                      <button
                        type="button"
                        className="mt-0.5 inline-flex min-h-9 shrink-0 items-center rounded-lg border border-line bg-surface-2 px-2 font-mono text-sm font-semibold hover:border-accent hover:text-accent"
                        onClick={() => askRoll(roll, f.name)}
                        aria-label={`${f.name}: ${roll}`}
                      >
                        {roll}
                      </button>
                    )}
                    {f.uses && !locked && (
                      <Pips
                        n={f.uses.max - f.uses.used}
                        max={Math.min(f.uses.max, 6)}
                        label={tr("Uses left", "Zbývá použití")}
                        onChange={(left) => set({ features: d.features.map((x) => (x.id === f.id && x.uses ? { ...x, uses: { ...x.uses, used: x.uses.max - left } } : x)) })}
                      />
                    )}
                    {f.asi && (
                      <AsiPicker
                        picks={f.asi}
                        pending={!locked && f.active && f.asi.some((a) => !a)}
                        onChange={(asi) => set({ features: d.features.map((x) => (x.id === f.id ? { ...x, asi } : x)) })}
                      />
                    )}
                  </li>
                  );
                })}
              </ul>
            )}
            {higher > 0 && (
              <button type="button" className="flex min-h-10 w-full items-center justify-center gap-1 border-t border-line text-sm text-muted hover:bg-surface-2" onClick={() => setFold("higher")} aria-expanded={!fold.higher}>
                {fold.higher
                  ? tr(`Show higher levels (${higher})`, `Zobrazit vyšší úrovně (${higher})`)
                  : tr("Hide higher levels", "Skrýt vyšší úrovně")}
                <ChevronDown size={15} className={clsx("transition-transform", !fold.higher && "rotate-180")} />
              </button>
            )}
            {d.features.some((f) => f.uses && f.uses.used > 0) && (
              <div className="border-t border-line p-2">
                <button
                  type="button"
                  className="btn-ghost h-9 w-full text-sm"
                  onClick={() => set({ features: d.features.map((f) => (f.uses ? { ...f, uses: { ...f.uses, used: 0 } } : f)) })}
                >
                  {tr("Rest: restore all uses", "Odpočinek: obnovit všechna použití")}
                </button>
              </div>
            )}
          </Card>
        </div>
      </div>

      {/* ------------------------------------------------ counters */}
      <Card
        title={tr("Counters", "Počítadla")}
        icon={<Gauge />}
        action={
          <button type="button" className="btn-ghost h-9 text-sm" onClick={() => setDlg({ kind: "counter", counter: newCounter(), isNew: true })}>
            <Plus size={15} /> {tr("Counter", "Počítadlo")}
          </button>
        }
      >
        {d.counters.length === 0 ? (
          <div className="space-y-2 px-3 py-3">
            <p className="text-sm text-muted">
              {tr(
                "Things that go up and down and change your rolls for every point: drunkenness, hangover, exhaustion…",
                "Věci, které stoupají a klesají a za každý bod mění tvoje hody: opilost, kocovina, vyčerpání…",
              )}
            </p>
            <div className="flex flex-wrap gap-2">
              {counterPresets().map((c) => (
                <button key={c.name} type="button" className="btn-outline h-9 text-sm" onClick={() => update((cur) => ({ ...cur, counters: [...cur.counters, { ...c, id: uid() }] }))}>
                  <Plus size={14} /> {c.name}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <ul className="divide-y divide-line">
            {d.counters.map((c) => {
              const step = (by: number) => update((cur) => ({ ...cur, counters: cur.counters.map((x) => (x.id === c.id ? { ...x, value: Math.max(0, Math.min(x.max, x.value + by)) } : x)) }));
              return (
                <li key={c.id} className="flex flex-wrap items-center gap-1 px-2 py-1.5">
                  <button type="button" className="min-h-9 min-w-0 flex-1 basis-40 py-1 text-left" onClick={() => setDlg({ kind: "counter", counter: c, isNew: false })}>
                    <div className={clsx("text-sm font-medium", !c.value && "text-muted")}>{c.name}</div>
                    {c.text && <div className="line-clamp-2 text-xs text-muted">{c.text}</div>}
                    {c.mods.length > 0 && <div className="text-[11px] text-faint">{tr("for every point:", "za každý bod:")}</div>}
                    <ModChips mods={c.mods} sheet={d} />
                  </button>
                  <div className="flex shrink-0 items-center gap-1">
                    <button type="button" className="icon-btn border border-line" disabled={c.value <= 0} onClick={() => step(-1)} aria-label={tr(`${c.name}: one less`, `${c.name}: ubrat`)}>
                      <Minus size={16} />
                    </button>
                    <span className={clsx("w-12 text-center text-lg font-bold tabular-nums", c.value >= c.max ? "text-danger" : c.value ? "text-warn" : "text-muted")}>
                      {c.value}
                      <span className="text-xs font-normal text-muted">/{c.max}</span>
                    </span>
                    <button type="button" className="icon-btn border border-line" disabled={c.value >= c.max} onClick={() => step(1)} aria-label={tr(`${c.name}: one more`, `${c.name}: přidat`)}>
                      <Plus size={16} />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {/* ------------------------------------------------ inventory */}
      <Card
        title={tr("Inventory", "Výbava")}
        icon={<Shield />}
        action={
          <button type="button" className="btn-ghost h-9 text-sm" onClick={() => setDlg({ kind: "item", item: newItem(), isNew: true })}>
            <Plus size={15} /> {tr("Item", "Předmět")}
          </button>
        }
      >
        {d.items.length === 0 ? (
          <p className="px-3 py-4 text-sm text-muted">
            {tr(
              "No items yet. Add one here or give one from the item generator. Equipped weapons appear in Attacks, item effects change the rolls.",
              "Zatím žádné předměty. Přidejte je tady nebo z generátoru předmětů. Zbraně v ruce se objeví v Útocích, účinky předmětů mění hody.",
            )}
          </p>
        ) : (
          <ul className="divide-y divide-line">
            {d.items.map((it) => (
              <li key={it.id} className="flex items-start gap-1 px-2 py-1.5">
                <button
                  type="button"
                  role="switch"
                  aria-checked={it.equipped}
                  className="icon-btn shrink-0"
                  onClick={() => set({ items: d.items.map((x) => (x.id === it.id ? { ...x, equipped: !x.equipped } : x)) })}
                  aria-label={`${it.name}: ${it.equipped ? tr("equipped", "nosí") : tr("not equipped", "nenosí")}`}
                  title={it.equipped ? tr("Equipped – effects count", "Nosí – účinky platí") : tr("Not equipped", "Nenosí")}
                >
                  <span className={clsx("flex size-4 items-center justify-center rounded border-2", it.equipped ? "border-accent bg-accent text-accent-fg" : "border-faint")}>
                    {it.equipped && <CheckIcon size={11} strokeWidth={3} />}
                  </span>
                </button>
                <button type="button" className="min-h-9 min-w-0 flex-1 py-1 text-left" onClick={() => setDlg({ kind: "item", item: it, isNew: false })}>
                  <div className="flex items-baseline gap-1.5">
                    <span className={clsx("truncate text-sm font-medium", !it.equipped && "text-muted")}>{it.name}</span>
                    {it.qty !== 1 && <span className="text-xs text-muted">×{it.qty}</span>}
                    <span className="ml-auto shrink-0 text-[11px] text-faint">{KIND_LABEL()[it.kind]}</span>
                  </div>
                  <div className="truncate text-xs text-muted">
                    {[
                      it.weapon ? `${it.weapon.damage} ${it.weapon.type}` : "",
                      it.armor ? `${tr("AC", "OČ")} ${it.armor.base}` : "",
                      it.kind === "shield" ? `${signed(it.shield ?? 2)} ${tr("AC", "OČ")}` : "",
                      it.weapon || it.armor || it.kind === "shield" ? "" : it.text.split("\n")[0],
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </div>
                  <ModChips mods={it.mods} sheet={d} />
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="space-y-2 border-t border-line p-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-muted">{tr("Money", "Peníze")}</span>
            <button
              type="button"
              className="flex min-h-10 flex-1 flex-wrap items-center gap-2 rounded-lg px-1 text-left hover:bg-surface-2"
              onClick={() => setDlg({ kind: "money" })}
              aria-label={`${tr("Money", "Peníze")}: ${formatCoins(d.coins)}. ${tr("Tap to add or pay.", "Klepnutím přidáte nebo zaplatíte.")}`}
            >
              <CoinChips total={d.coins} />
              <span className="ml-auto text-xs text-accent">{tr("Add / pay", "Přidat / zaplatit")}</span>
            </button>
          </div>
          <Field label={tr("Other valuables", "Jiné cennosti")}>
            <input className="input" value={d.money} onChange={(e) => set({ money: e.target.value })} placeholder={tr("gems, promissory notes…", "drahokamy, dlužní úpisy…")} />
          </Field>
        </div>
      </Card>

      {/* ------------------------------------------------ notes */}
      <div className="grid gap-3 md:grid-cols-2">
        <Card title={tr("Proficiencies & languages", "Zdatnosti a jazyky")}>
          <textarea
            className="block min-h-28 w-full resize-y bg-transparent p-3 text-sm outline-none"
            value={d.profs}
            onChange={(e) => set({ profs: e.target.value })}
            placeholder={tr("Armor, weapons, tools, languages…", "Zbroje, zbraně, nástroje, jazyky…")}
            aria-label={tr("Proficiencies & languages", "Zdatnosti a jazyky")}
          />
        </Card>
        <Card title={tr("Notes", "Poznámky")}>
          <textarea
            className="block min-h-28 w-full resize-y bg-transparent p-3 text-sm outline-none"
            value={d.notes}
            onChange={(e) => set({ notes: e.target.value })}
            placeholder={tr("Backstory, goals, people you met…", "Příběh, cíle, koho jste potkali…")}
            aria-label={tr("Notes", "Poznámky")}
          />
        </Card>
        {d.panels.map((pn) => {
          const setPanel = (x: Partial<typeof pn>) => set({ panels: d.panels.map((p) => (p.id === pn.id ? { ...p, ...x } : p)) });
          return (
            <section key={pn.id} className="card overflow-hidden">
              <div className="flex min-h-11 items-center gap-1 border-b border-line py-1 pl-3 pr-1">
                <input
                  className="min-h-9 min-w-0 flex-1 bg-transparent text-sm font-semibold outline-none placeholder:font-normal placeholder:text-faint"
                  value={pn.title}
                  onChange={(e) => setPanel({ title: e.target.value })}
                  placeholder={tr("Panel name", "Název panelu")}
                  aria-label={tr("Panel name", "Název panelu")}
                  autoFocus={!pn.title && !pn.text}
                />
                <button
                  type="button"
                  className="icon-btn shrink-0 text-muted"
                  aria-label={tr(`Delete panel ${pn.title}`, `Smazat panel ${pn.title}`)}
                  onClick={async () => {
                    if (pn.text.trim() && !(await confirmAction(tr("Delete this panel?", "Smazat tento panel?"), { message: pn.title, okLabel: tr("Delete", "Smazat"), danger: true }))) return;
                    update((cur) => ({ ...cur, panels: cur.panels.filter((p) => p.id !== pn.id) }));
                  }}
                >
                  <Trash2 size={16} />
                </button>
              </div>
              <textarea
                className="block min-h-28 w-full resize-y bg-transparent p-3 text-sm outline-none"
                value={pn.text}
                onChange={(e) => setPanel({ text: e.target.value })}
                aria-label={pn.title || tr("Panel", "Panel")}
              />
            </section>
          );
        })}
      </div>
      <button
        type="button"
        className="btn-outline h-10 w-full"
        onClick={() => update((cur) => ({ ...cur, panels: [...cur.panels, { id: uid(), title: "", text: "" }] }))}
      >
        <Plus size={16} /> {tr("Own panel (allies, horse, debts…)", "Vlastní panel (spojenci, kůň, dluhy…)")}
      </button>

      {/* ------------------------------------------------ dialogs */}
      {dlg?.kind === "hp" && (
        <HpSheet
          c={makeCombatant({ name: name || tr("Hit points", "Životy"), hp: d.hp, maxHp: max, tempHp: d.tempHp, ac: ac.total })}
          onClose={() => setDlg(null)}
          onApply={(kind, n) => update((cur) => ({ ...cur, ...applyHp(cur, kind, n) }))}
        />
      )}
      {dlg?.kind === "levelup" && <LevelUpDialog sheet={d} onClose={() => setDlg(null)} onConfirm={(next) => update(() => next)} />}
      {dlg?.kind === "create" && (
        <CreateCharacterDialog
          sheet={d}
          name={name}
          onClose={() => setDlg(null)}
          onConfirm={(next, n) => {
            update(() => next);
            if (n && n !== name) onName(n);
          }}
        />
      )}
      {dlg?.kind === "counter" && (
        <CounterDialog
          counter={dlg.counter}
          sheet={d}
          onClose={() => setDlg(null)}
          onSave={(c) => update((cur) => ({ ...cur, counters: upsert(cur.counters, c) }))}
          onDelete={dlg.isNew ? undefined : () => update((cur) => ({ ...cur, counters: cur.counters.filter((x) => x.id !== dlg.counter.id) }))}
        />
      )}
      {dlg?.kind === "money" && <MoneyDialog total={d.coins} onClose={() => setDlg(null)} onApply={(coins) => update((cur) => ({ ...cur, coins: Math.max(0, coins) }))} />}
      {dlg?.kind === "item" && (
        <ItemDialog
          item={dlg.item}
          sheet={d}
          onClose={() => setDlg(null)}
          onSave={(it) => update((cur) => ({ ...cur, items: upsert(cur.items, it) }))}
          onDelete={
            dlg.isNew
              ? undefined
              : () =>
                  update((cur) => ({
                    ...cur,
                    items: cur.items.filter((x) => x.id !== dlg.item.id),
                    attacks: cur.attacks.map((a) => (a.itemId === dlg.item.id ? { ...a, itemId: undefined } : a)),
                  }))
          }
          onAddAttack={
            dlg.isNew
              ? undefined
              : (it) => {
                  update((cur) => ({ ...cur, items: upsert(cur.items, it) }));
                  setDlg({ kind: "attack", attack: attackFromItem(it, d), isNew: true });
                }
          }
        />
      )}
      {dlg?.kind === "feature" && (
        <FeatureDialog
          feature={dlg.feature}
          sheet={d}
          onClose={() => setDlg(null)}
          onSave={(f) => update((cur) => ({ ...cur, features: upsert(cur.features, f) }))}
          onDelete={dlg.isNew ? undefined : () => update((cur) => ({ ...cur, features: cur.features.filter((x) => x.id !== dlg.feature.id) }))}
        />
      )}
      {dlg?.kind === "skill" && (
        <SkillDialog
          skill={dlg.skill}
          onClose={() => setDlg(null)}
          onSave={(s) => update((cur) => ({ ...cur, customSkills: upsert(cur.customSkills, s) }))}
          onDelete={dlg.isNew ? undefined : () => update((cur) => ({ ...cur, customSkills: cur.customSkills.filter((x) => x.id !== dlg.skill.id) }))}
        />
      )}
      {dlg?.kind === "attack" && (
        <AttackDialog
          attack={dlg.attack}
          sheet={d}
          onClose={() => setDlg(null)}
          onSave={(a) => update((cur) => ({ ...cur, attacks: upsert(cur.attacks, a) }))}
          onDelete={dlg.isNew ? undefined : () => update((cur) => ({ ...cur, attacks: cur.attacks.filter((x) => x.id !== dlg.attack.id) }))}
        />
      )}
    </div>
  );
}

