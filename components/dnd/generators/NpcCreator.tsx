"use client";

import clsx from "clsx";
import {
  Copy,
  Dices,
  FilePlus2,
  Lock,
  LockOpen,
  Shuffle,
  Sparkles,
  Swords,
  Trash2,
  UserRound,
  X,
} from "lucide-react";
import { type ReactNode, useEffect, useEffectEvent, useMemo, useState } from "react";
import { confirmAction } from "@/components/ui/Dialog";
import { toast } from "@/components/ui/toast";
import { DOC_LABELS, LEAN_LABELS, ageLabel, uiLang, yearsLabel } from "@/lib/gen/i18n";
import {
  generateNpc,
  getPack,
  type NpcField,
  occupationCategoriesFor,
  originsFor,
  renameNpc,
  rerollField,
  rerollUnlocked,
  setNpcAge,
  setNpcOrigin,
} from "@/lib/gen/npc";
import { signed } from "@/lib/gen/random";
import { ABILITY_LABELS, abilityMod, buildStats, roleCr, roleLabel, rolesForSetting } from "@/lib/gen/statblocks";
import { actionsText, npcToDoc, npcToText } from "@/lib/gen/to-doc";
import { ABILITY_KEYS, type Gender, type GenSetting, type Npc, type NpcAction, type NpcRole, type NpcStats, settingLang } from "@/lib/gen/types";
import { tr } from "@/lib/i18n";
import { DiceChip, DiceText } from "./DiceText";
import { AddToEncounterDialog, SavePageDialog } from "./SaveDialogs";
import { copyText, forgetNpc, readKey, RECENT_KEY, rememberNpc, useRecentNpcs } from "./storage";

// ------------------------------------------------------------------ small pieces

export function Select({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { id: string; label: string }[];
}) {
  return (
    <label className="block min-w-0">
      <span className="mb-1 block text-xs font-medium text-muted">{label}</span>
      <select className="input" value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function LockButton({ locked, onToggle, label }: { locked: boolean; onToggle: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={locked}
      aria-label={locked ? tr(`Unlock: ${label}`, `Odemknout: ${label}`) : tr(`Lock: ${label}`, `Zamknout: ${label}`)}
      title={locked ? tr("Unlock", "Odemknout") : tr("Lock", "Zamknout")}
      className={clsx("icon-btn size-10 shrink-0", locked && "bg-accent-soft text-accent hover:text-accent")}
    >
      {locked ? <Lock size={16} /> : <LockOpen size={16} />}
    </button>
  );
}

export function RerollButton({ onClick, label, disabled }: { onClick: () => void; label: string; disabled?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-label={tr(`Reroll: ${label}`, `Přehodit: ${label}`)} title={tr("Reroll", "Přehodit")} className="icon-btn size-10 shrink-0">
      <Dices size={17} />
    </button>
  );
}

/** One NPC field: label, tappable value (inline edit), reroll + lock. */
export function FieldRow({
  label,
  value,
  sub,
  chip,
  multiline = true,
  editable = true,
  locked,
  onLock,
  onReroll,
  onCommit,
  tone,
  editValue,
  numeric,
  choices,
}: {
  label: string;
  value: string;
  /** Text put in the editor (default: `value`). */
  editValue?: string;
  /** Edit as a number (age). */
  numeric?: boolean;
  /** Edit by picking one of these (commits the id). */
  choices?: { id: string; label: string }[];
  sub?: ReactNode;
  chip?: ReactNode;
  multiline?: boolean;
  editable?: boolean;
  locked?: boolean;
  onLock?: () => void;
  onReroll?: () => void;
  onCommit?: (v: string) => void;
  tone?: "danger" | "info";
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const editing = draft !== null;
  const commit = () => {
    if (draft === null) return;
    const v = draft.trim();
    setDraft(null);
    if (v && v !== (editValue ?? value)) onCommit?.(v);
  };
  return (
    <div
      className={clsx(
        "flex items-start gap-1 border-b border-line px-3 py-2 last:border-b-0",
        tone === "danger" && "bg-danger-soft/60",
        tone === "info" && "bg-accent-soft/50",
      )}
    >
      <div className="min-w-0 flex-1 py-0.5">
        <div className={clsx("flex items-center gap-1.5 text-xs font-medium", tone === "danger" ? "text-danger" : "text-muted")}>
          {label}
          {chip}
        </div>
        {editing ? (
          choices ? (
            <select
              className="input mt-1"
              value={draft}
              autoFocus
              onChange={(e) => {
                setDraft(null);
                if (e.target.value !== editValue) onCommit?.(e.target.value);
              }}
              onBlur={() => setDraft(null)}
            >
              {choices.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          ) : numeric ? (
            <input
              className="input mt-1 w-28"
              value={draft}
              autoFocus
              inputMode="numeric"
              onChange={(e) => setDraft(e.target.value.replace(/\D/g, "").slice(0, 3))}
              onFocus={(e) => e.target.select()}
              onBlur={commit}
              onKeyDown={(e) => {
                if (e.key === "Escape") setDraft(null);
                if (e.key === "Enter") commit();
              }}
            />
          ) : multiline ? (
            <textarea
              className="input mt-1 h-auto min-h-20 py-2 leading-snug"
              value={draft}
              autoFocus
              onChange={(e) => setDraft(e.target.value)}
              onBlur={commit}
              onKeyDown={(e) => {
                if (e.key === "Escape") setDraft(null);
                if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) commit();
              }}
            />
          ) : (
            <input
              className="input mt-1"
              value={draft}
              autoFocus
              onChange={(e) => setDraft(e.target.value)}
              onBlur={commit}
              onKeyDown={(e) => {
                if (e.key === "Escape") setDraft(null);
                if (e.key === "Enter") commit();
              }}
            />
          )
        ) : (
          <button
            type="button"
            disabled={!editable}
            onClick={() => setDraft(editValue ?? value)}
            className={clsx(
              "block w-full rounded-md text-left leading-snug text-fg [overflow-wrap:anywhere] disabled:cursor-default",
              editable && "-mx-1 px-1 hover:bg-surface-2",
            )}
            title={editable ? tr("Tap to edit", "Klepni pro úpravu") : undefined}
          >
            {value || <span className="text-faint">—</span>}
          </button>
        )}
        {sub && !editing && <div className="mt-0.5 text-sm italic text-muted">{sub}</div>}
      </div>
      {onReroll && <RerollButton onClick={onReroll} label={label} disabled={locked} />}
      {onLock && <LockButton locked={!!locked} onToggle={onLock} label={label} />}
    </div>
  );
}

/** Attack lines are sentences built around content (damage types, ranges) → content language. */
function ActionLine({ a, lang, who }: { a: NpcAction; lang: "cs" | "en"; who: string }) {
  const L = DOC_LABELS[lang];
  return (
    <li className="leading-relaxed">
      <b className="italic">{a.name}.</b>{" "}
      {(a.kind === "melee" || a.kind === "ranged") && (
        <>
          {a.toHit && <DiceChip formula={a.toHit} label={`${who}: ${a.name} (${L.toHit})`} />} {L.toHit}
          {a.range ? `, ${a.range}` : ""}. <i>{L.hit}:</i> {a.damage && <DiceChip formula={a.damage} label={`${who}: ${a.name}`} />}
          {a.damageType ? ` ${a.damageType}` : ""}
          {a.text ? (
            <>
              , <DiceText text={a.text} label={`${who}: ${a.name}`} />
            </>
          ) : null}
        </>
      )}
      {a.kind === "save" && (
        <>
          {L.dc} {a.saveDc} ({a.saveAbility}) — {a.damage && <DiceChip formula={a.damage} label={`${who}: ${a.name}`} />}
          {a.damageType ? ` ${a.damageType}. ` : " "}
          {a.text && <DiceText text={a.text} label={`${who}: ${a.name}`} />}
        </>
      )}
      {a.kind === "special" && a.text && <DiceText text={a.text} label={who} />}
    </li>
  );
}

function StatBlock({
  npc,
  locked,
  onLock,
  onReroll,
  onRole,
  onStats,
}: {
  npc: Npc;
  locked: boolean;
  onLock: () => void;
  onReroll: () => void;
  onRole: (r: NpcRole) => void;
  onStats: (p: Partial<NpcStats>) => void;
}) {
  const lang = uiLang();
  const L = DOC_LABELS[lang];
  const cr = tr("CR", "ND");
  const who = npc.name;
  const roles = rolesForSetting(npc.setting);
  return (
    <section className="card overflow-hidden">
      <div className="flex items-center gap-1 border-b border-line py-1 pl-3 pr-1">
        <h3 className="flex-1 text-sm font-semibold">{L.stats}</h3>
        <RerollButton onClick={onReroll} label={L.stats} disabled={locked} />
        <LockButton locked={locked} onToggle={onLock} label={L.stats} />
      </div>
      <div className="space-y-3 p-3 text-sm">
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-muted">{tr("Stat role", "Herní role (statistiky)")}</span>
          <select className="input" value={npc.role} disabled={locked} onChange={(e) => onRole(e.target.value as NpcRole)}>
            {roles.map((r) => (
              <option key={r} value={r}>
                {roleLabel(r, npc.setting)} — {cr} {roleCr(r, npc.setting)}
              </option>
            ))}
          </select>
        </label>
        <StatBody stats={npc.stats} setting={npc.setting} who={who} onStats={onStats} />
      </div>
    </section>
  );
}

/** The stat block itself (numbers editable by tap); shared with the enemy generator. */
export function StatBody({ stats: s, setting, who, onStats }: { stats: NpcStats; setting: GenSetting; who: string; onStats: (p: Partial<NpcStats>) => void }) {
  const lang = uiLang();
  const L = DOC_LABELS[lang];
  const abl = ABILITY_LABELS[lang];
  return (
    <>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {[
            [L.ac, <NumEdit key="ac" value={s.ac} label={L.ac} onCommit={(v) => onStats({ ac: v })} />, s.acNote],
            [L.hp, <NumEdit key="hp" value={s.hp} label={L.hp} onCommit={(v) => onStats({ hp: v })} />, <DiceChip key="hd" formula={s.hitDice} label={`${who}: ${L.hp}`} className="mx-0" />],
            [L.speed, <span key="sp" className="text-sm">{s.speed}</span>, null],
            [L.init, <DiceChip key="init" formula={`1d20${signed(s.initMod)}`} label={`${who}: ${L.init}`} className="mx-0" />, null],
            [L.cr, <span key="cr">{s.cr}</span>, `${s.xp} ${L.xp}`],
            [tr("Prof. bonus", "Zdatnost"), <span key="pb">+{s.proficiency}</span>, null],
          ].map(([label, val, sub], idx) => (
            <div key={idx} className="min-w-0 rounded-lg bg-surface-2 px-2 py-1.5 text-center">
              <div className="truncate text-[11px] font-medium uppercase tracking-wide text-muted">{label}</div>
              <div className="text-lg font-bold tabular-nums">{val}</div>
              {sub && <div className="truncate text-[11px] text-muted">{sub}</div>}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {ABILITY_KEYS.map((k) => {
            const m = abilityMod(s.abilities[k]);
            return (
              <div key={k} className="flex flex-col items-center rounded-lg border border-line py-1.5">
                <span className="text-[11px] font-semibold text-muted">{abl[k]}</span>
                <NumEdit
                  value={s.abilities[k]}
                  label={abl[k]}
                  max={30}
                  className="text-base"
                  onCommit={(v) => onStats({ abilities: { ...s.abilities, [k]: v }, ...(k === "dex" ? { initMod: abilityMod(v) } : {}) })}
                />
                <DiceChip formula={`1d20${signed(m)}`} label={`${who}: ${abl[k]}`} className="mx-0 min-h-9" />
              </div>
            );
          })}
        </div>
        <div className="space-y-1 text-[13px] leading-relaxed">
          {s.skills && (
            <p>
              <b>{L.skills}:</b> {s.skills}
            </p>
          )}
          <p>
            <b>{L.senses}:</b> {s.senses}
          </p>
          <p>
            <b>{L.languages}:</b> {s.languages}
          </p>
        </div>
        {s.features.length > 0 && (
          <div>
            <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">{L.traits}</h4>
            <ul className="space-y-1 leading-relaxed">
              {s.features.map((f, i) => (
                <li key={i}>
                  <DiceText text={f} label={who} />
                </li>
              ))}
            </ul>
          </div>
        )}
        {s.spellcasting && (
          <p className="leading-relaxed">
            <DiceText text={s.spellcasting} label={who} />
          </p>
        )}
        <div>
          <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">{L.actions}</h4>
          <ul className="space-y-1.5">
            {s.multiattack && (
              <li>
                <b className="italic">{L.multiattack}.</b> {s.multiattack}
              </li>
            )}
            {s.actions.map((a, i) => (
              <ActionLine key={i} a={a} lang={settingLang(setting)} who={who} />
            ))}
          </ul>
        </div>
        {!!s.reactions?.length && (
          <div>
            <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">{L.reactions}</h4>
            <ul className="space-y-1 leading-relaxed">
              {s.reactions.map((r, i) => (
                <li key={i}>
                  <DiceText text={r} label={who} />
                </li>
              ))}
            </ul>
          </div>
        )}
    </>
  );
}

// ------------------------------------------------------------------ main

function initialNpc(setting: GenSetting): Npc | null {
  try {
    const raw = readKey(RECENT_KEY);
    const list = raw ? (JSON.parse(raw) as Npc[]) : [];
    return (Array.isArray(list) && list.find((n) => n?.setting === setting && n.stats)) || null;
  } catch {
    return null;
  }
}

export default function NpcCreator({ setting }: { setting: GenSetting }) {
  const lang = uiLang();
  const pack = getPack(setting);
  const [npc, setNpc] = useState<Npc | null>(() => initialNpc(setting));
  const [locked, setLocked] = useState<Set<NpcField>>(() => new Set());
  const [origin, setOrigin] = useState("any");
  const [role, setRole] = useState<NpcRole | "auto">("auto");
  const [category, setCategory] = useState("any");
  const [gender, setGender] = useState<Gender | "any">("any");
  const [dialog, setDialog] = useState<"save" | "encounter" | null>(null);
  const [pageIds, setPageIds] = useState<Record<string, string>>({});
  const recent = useRecentNpcs();
  const recentHere = useMemo(() => recent.filter((n) => n.setting === setting), [recent, setting]);

  const update = (n: Npc) => {
    setNpc(n);
    rememberNpc(n);
  };

  const opts = { setting, origin, role, occupationCategory: category, gender };

  /** Run a generator step; a broken table must not crash the page. */
  const safely = (fn: () => Npc) => {
    try {
      update(fn());
    } catch (e) {
      console.error("[gen] NPC generation failed", e);
      toast(tr(`Generation failed: ${(e as Error).message}`, `Generování selhalo: ${(e as Error).message}`), "error");
    }
  };

  const generate = () => {
    setLocked(new Set());
    safely(() => generateNpc(opts));
  };
  const onGenerateKey = useEffectEvent(() => generate());

  const rerollAll = () => {
    if (!npc) return generate();
    safely(() => rerollUnlocked(npc, locked, opts));
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "g" && e.key !== "G") return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if (document.querySelector('[role="dialog"],[role="menu"]')) return;
      e.preventDefault();
      onGenerateKey();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const toggle = (f: NpcField) =>
    setLocked((cur) => {
      const next = new Set(cur);
      if (next.has(f)) next.delete(f);
      else next.add(f);
      return next;
    });

  const reroll = (f: NpcField) => npc && safely(() => rerollField(npc, f, { occupationCategory: category, role, keepRole: locked.has("role") || locked.has("stats") }));
  const patch = (p: Partial<Npc>) => npc && update({ ...npc, ...p });

  const setRoleOf = (r: NpcRole) => {
    if (!npc) return;
    const o = pack.origins.find((x) => x.id === npc.origin) ?? pack.origins[0];
    safely(() => ({ ...npc, role: r, stats: buildStats(r, o, npc.setting) }));
  };

  const copy = async () => {
    if (!npc) return;
    toast((await copyText(npcToText(npc))) ? tr("Copied to clipboard", "Zkopírováno do schránky") : tr("Copy failed", "Kopírování se nepodařilo"), "info");
  };

  const originLabelUi = setting === "bohemia" ? tr("Estate / origin", "Stav / původ") : tr("Ancestry", "Rasa");
  const L = DOC_LABELS[lang];
  const row = (f: NpcField, label: string, value: string, extra: Partial<Parameters<typeof FieldRow>[0]> = {}) => (
    <FieldRow
      key={f}
      label={label}
      value={value}
      locked={locked.has(f)}
      onLock={() => toggle(f)}
      onReroll={() => reroll(f)}
      {...extra}
    />
  );

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start">
      <div className="min-w-0 space-y-3">
        {/* options */}
        <section className="card space-y-3 p-3">
          <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
            <Select
              label={originLabelUi}
              value={origin}
              onChange={setOrigin}
              options={[{ id: "any", label: tr("Any", "Libovolný") }, ...originsFor(setting)]}
            />
            <Select
              label={L.occupation}
              value={category}
              onChange={setCategory}
              options={[{ id: "any", label: tr("Any", "Libovolné") }, ...occupationCategoriesFor(setting)]}
            />
            <Select
              label={L.role}
              value={role}
              onChange={(v) => setRole(v as NpcRole | "auto")}
              options={[
                { id: "auto", label: tr("Automatic", "Automaticky") },
                ...rolesForSetting(setting).map((r) => ({ id: r, label: `${roleLabel(r, setting)} (${tr("CR", "ND")} ${roleCr(r, setting)})` })),
              ]}
            />
            <Select
              label={tr("Gender", "Pohlaví")}
              value={gender}
              onChange={(v) => setGender(v as Gender | "any")}
              options={[
                { id: "any", label: tr("Any", "Libovolné") },
                { id: "m", label: tr("Male", "Muž") },
                { id: "f", label: tr("Female", "Žena") },
                ...(setting === "fantasy" ? [{ id: "n", label: tr("Neutral (they)", "Neutrální (they)") }] : []),
              ]}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <button className="btn-primary h-12 flex-1 basis-full text-base sm:basis-auto" onClick={generate}>
              <Sparkles size={18} /> {tr("Generate character", "Generovat postavu")}
              <kbd className="ml-1 hidden rounded border border-white/40 px-1.5 text-xs font-normal opacity-80 sm:inline">G</kbd>
            </button>
            {npc && (
              <button className="btn-outline h-12 flex-1 sm:flex-none" onClick={rerollAll} title={tr("Rerolls every unlocked field", "Přehodí všechna nezamčená pole")}>
                <Shuffle size={17} /> {tr("Reroll unlocked", "Přehodit nezamčené")}
                {locked.size ? ` (${locked.size} 🔒)` : ""}
              </button>
            )}
          </div>
        </section>

        {!npc ? (
          <div className="card flex flex-col items-center gap-3 p-8 text-center">
            <UserRound size={40} className="text-faint" />
            <p className="max-w-sm text-sm text-muted">
              {tr("Tap", "Klepni na")} <b>{tr("Generate character", "Generovat postavu")}</b> ({tr("or press", "nebo stiskni")}{" "}
              <kbd className="rounded border border-line px-1">G</kbd>).{" "}
              {tr("Then reroll 🎲, lock 🔒 or tap to edit any field.", "Každé pole pak můžeš přehodit 🎲, zamknout 🔒 nebo klepnutím upravit.")}
            </p>
          </div>
        ) : (
          <>
            {/* header + actions */}
            <section className="card p-3">
              <div className="flex items-start gap-1">
                <div className="min-w-0 flex-1">
                  <FieldRowName npc={npc} onCommit={(v) => update(renameNpc(npc, v))} />
                  <p className="mt-0.5 text-sm text-muted">
                    {npc.occupation} · {npc.originLabel} · {ageLabel(lang, npc.age.category, npc.gender)} ({yearsLabel(lang, npc.age.years)})
                    {setting === "fantasy" ? ` · ${npc.pronouns}` : ""}
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    <span className="chip">{roleLabel(npc.role, setting)}</span>
                    <span className="chip">
                      {L.ac} {npc.stats.ac}
                    </span>
                    <span className="chip">
                      {L.hp} {npc.stats.hp}
                    </span>
                    <span className="chip">
                      {tr("CR", "ND")} {npc.stats.cr}
                    </span>
                  </div>
                </div>
                <RerollButton onClick={() => reroll("name")} label={L.name} disabled={locked.has("name")} />
                <LockButton locked={locked.has("name")} onToggle={() => toggle("name")} label={L.name} />
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2">
                <button className="btn-outline h-11 flex-col gap-0 px-1 text-xs sm:flex-row sm:gap-1.5 sm:text-sm" onClick={() => setDialog("save")}>
                  <FilePlus2 size={17} /> <span className="truncate">{tr("Save to campaign", "Uložit do kampaně")}</span>
                </button>
                <button className="btn-outline h-11 flex-col gap-0 px-1 text-xs sm:flex-row sm:gap-1.5 sm:text-sm" onClick={() => setDialog("encounter")}>
                  <Swords size={17} /> <span className="truncate">{tr("Add to encounter", "Přidat do střetnutí")}</span>
                </button>
                <button className="btn-outline h-11 flex-col gap-0 px-1 text-xs sm:flex-row sm:gap-1.5 sm:text-sm" onClick={() => void copy()}>
                  <Copy size={17} /> <span className="truncate">{tr("Copy", "Kopírovat")}</span>
                </button>
              </div>
            </section>

            <div className="grid gap-3 xl:grid-cols-2 xl:items-start">
              <section className="card overflow-hidden">
                {row("origin", originLabelUi, npc.originLabel, {
                  editValue: npc.origin,
                  choices: originsFor(setting),
                  onCommit: (v) => update(setNpcOrigin(npc, v)),
                })}
                {row("age", L.age, `${ageLabel(lang, npc.age.category, npc.gender)} (${yearsLabel(lang, npc.age.years)})`, {
                  editValue: String(npc.age.years),
                  numeric: true,
                  onCommit: (v) => {
                    const n = parseInt(v, 10);
                    if (n > 0) update(setNpcAge(npc, n));
                  },
                })}
                {row("occupation", L.occupation, npc.occupation, { multiline: false, onCommit: (v) => patch({ occupation: v }) })}
                {row("appearance", L.appearance, npc.appearance, { onCommit: (v) => patch({ appearance: v }) })}
                {row("voice", L.voice, npc.voice, { onCommit: (v) => patch({ voice: v }) })}
                {row("mannerism", L.mannerism, npc.mannerism, { onCommit: (v) => patch({ mannerism: v }) })}
                {row("talent", L.talent, npc.talent, { onCommit: (v) => patch({ talent: v }) })}
                {row("interaction", L.interaction, npc.interaction.trait, {
                  sub: <>💡 {npc.interaction.tip}</>,
                  onCommit: (v) => patch({ interaction: { ...npc.interaction, trait: v } }),
                })}
              </section>
              <section className="card overflow-hidden">
                {row("ideal", L.ideal, npc.ideal.text, {
                  chip: <span className="chip h-5">{LEAN_LABELS[lang][npc.ideal.lean]}</span>,
                  onCommit: (v) => patch({ ideal: { ...npc.ideal, text: v } }),
                })}
                {row("bond", L.bond, npc.bond, { onCommit: (v) => patch({ bond: v }) })}
                {row("flaw", L.flaw, npc.flaw, { onCommit: (v) => patch({ flaw: v }) })}
                {row("goal", L.goal, npc.goal, { onCommit: (v) => patch({ goal: v }) })}
                {row("hook", L.hook, npc.hook, { tone: "info", onCommit: (v) => patch({ hook: v }) })}
                {row("secret", L.secret, npc.secret, { tone: "danger", onCommit: (v) => patch({ secret: v }) })}
                <FieldRow
                  label={L.notes}
                  value={npc.notes ?? ""}
                  onCommit={(v) => patch({ notes: v })}
                />
              </section>
            </div>

            <StatBlock
              npc={npc}
              locked={locked.has("stats")}
              onLock={() => toggle("stats")}
              onReroll={() => reroll("stats")}
              onRole={setRoleOf}
              onStats={(p) => patch({ stats: { ...npc.stats, ...p } })}
            />
          </>
        )}
      </div>

      {/* recent */}
      <aside className="card min-w-0 overflow-hidden lg:sticky lg:top-4">
        <div className="flex items-center gap-2 border-b border-line py-1 pl-3 pr-1">
          <h3 className="flex-1 text-sm font-semibold">{tr("Recent characters", "Nedávné postavy")}</h3>
          {recentHere.length > 0 && (
            <button
              className="btn-ghost h-10 text-xs text-muted"
              onClick={async () => {
                if (await confirmAction(tr("Clear recent characters?", "Vymazat nedávné postavy?"), { okLabel: tr("Clear", "Vymazat"), danger: true })) {
                  for (const n of recentHere) forgetNpc(n.id);
                }
              }}
            >
              <Trash2 size={14} /> {tr("Clear", "Vymazat")}
            </button>
          )}
        </div>
        {recentHere.length === 0 ? (
          <p className="px-3 py-3 text-sm text-faint">
            {tr("Generated characters are kept here (last 20, on this device only).", "Vygenerované postavy se tu uloží (posledních 20, jen v tomto zařízení).")}
          </p>
        ) : (
          <ul className="max-h-[60vh] divide-y divide-line overflow-y-auto">
            {recentHere.map((n) => (
              <li key={n.id} className={clsx("flex items-center gap-1 pr-1", npc?.id === n.id && "bg-accent-soft")}>
                <button
                  type="button"
                  className="flex min-h-12 min-w-0 flex-1 flex-col justify-center px-3 py-1 text-left"
                  onClick={() => {
                    setLocked(new Set());
                    setNpc(n);
                  }}
                >
                  <span className="truncate text-sm font-medium">{n.name}</span>
                  <span className="truncate text-xs text-muted">
                    {n.occupation} · {n.originLabel}
                  </span>
                </button>
                <button type="button" className="icon-btn size-10 shrink-0" aria-label={tr(`Remove ${n.name}`, `Odebrat ${n.name}`)} onClick={() => forgetNpc(n.id)}>
                  <X size={15} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </aside>

      {npc && dialog === "save" && (
        <SavePageDialog
          role="characters"
          initialTitle={npc.name}
          build={() => npcToDoc(npc)}
          card={() => ({ kind: "npc", sub: `${npc.occupation} · ${roleLabel(npc.role, setting)}`, combat: { ac: npc.stats.ac, hp: npc.stats.hp, init: npc.stats.initMod, note: actionsText(npc.stats, setting) } })}
          onClose={() => setDialog(null)}
          onSaved={(id) => setPageIds((m) => ({ ...m, [npc.id]: id }))}
        />
      )}
      {npc && dialog === "encounter" && (
        <AddToEncounterDialog
          seed={{
            name: npc.name,
            initMod: npc.stats.initMod,
            maxHp: npc.stats.hp,
            ac: npc.stats.ac,
            notes: `${roleLabel(npc.role, setting)} · ${npc.occupation}`,
            pageId: pageIds[npc.id] ?? null,
          }}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  );
}

/** Small tap-to-edit number (stat block values). */
function NumEdit({ value, label, onCommit, max = 999, className }: { value: number; label: string; onCommit: (v: number) => void; max?: number; className?: string }) {
  const [draft, setDraft] = useState<string | null>(null);
  if (draft !== null)
    return (
      <input
        className={clsx("w-14 rounded-md border border-accent bg-surface text-center font-bold tabular-nums outline-none", className)}
        value={draft}
        autoFocus
        inputMode="numeric"
        aria-label={label}
        onChange={(e) => setDraft(e.target.value.replace(/\D/g, "").slice(0, 3))}
        onFocus={(e) => e.target.select()}
        onBlur={() => {
          const n = parseInt(draft, 10);
          setDraft(null);
          if (Number.isFinite(n) && n !== value) onCommit(Math.max(0, Math.min(max, n)));
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") (e.target as HTMLInputElement).blur();
          if (e.key === "Escape") setDraft(null);
        }}
      />
    );
  return (
    <button
      type="button"
      onClick={() => setDraft(String(value))}
      className={clsx("rounded-md px-1.5 font-bold tabular-nums hover:bg-surface-3", className)}
      title={tr(`Tap to edit: ${label}`, `Klepni pro úpravu: ${label}`)}
    >
      {value}
    </button>
  );
}

/** Big editable name (tap to edit). */
function FieldRowName({ npc, onCommit }: { npc: Npc; onCommit: (v: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  if (draft !== null)
    return (
      <input
        className="input text-lg font-bold"
        value={draft}
        autoFocus
        aria-label={tr("Name", "Jméno")}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          const v = draft.trim();
          setDraft(null);
          if (v && v !== npc.name) onCommit(v);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") (e.target as HTMLInputElement).blur();
          if (e.key === "Escape") setDraft(null);
        }}
      />
    );
  return (
    <button
      type="button"
      onClick={() => setDraft(npc.name)}
      className="-mx-1 block max-w-full rounded-md px-1 text-left text-xl font-bold leading-tight [overflow-wrap:anywhere] hover:bg-surface-2"
      title={tr("Tap to edit the name", "Klepni pro úpravu jména")}
    >
      {npc.name}
    </button>
  );
}

