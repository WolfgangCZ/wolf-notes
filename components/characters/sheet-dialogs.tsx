"use client";

import clsx from "clsx";
import { Minus, Plus, Swords, Trash2 } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { Dialog, confirmAction } from "@/components/ui/Dialog";
import {
  ABILITY_KEYS,
  type AbilityKey,
  type CharacterData,
  type Counter,
  type CustomAttack,
  type CustomSkill,
  type Feature,
  type ItemKind,
  type Mod,
  type ProfLevel,
  type SheetItem,
  type WeaponAbility,
  COINS,
  COIN_VALUE,
  type Coin,
  abilityMod,
  abilityName,
  abilityShort,
  coinName,
  coinShort,
  formatCoins,
  isValidModValue,
  splitCoins,
  modTargets,
  uid,
} from "@/lib/character";
import { tr } from "@/lib/i18n";

// ------------------------------------------------------------------ small inputs

export function Field({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={clsx("block min-w-0", className)}>
      <span className="mb-1 block text-xs font-medium text-muted">{label}</span>
      {children}
    </label>
  );
}

/** Integer input that allows typing "-" / empty while editing; commits valid numbers. */
export function NumField({
  value,
  onChange,
  min = -99,
  max = 999,
  label,
  className,
  nullable,
  placeholder,
}: {
  value: number | null;
  onChange: (v: number | null) => void;
  min?: number;
  max?: number;
  label: string;
  className?: string;
  nullable?: boolean;
  placeholder?: string;
}) {
  const [draft, setDraft] = useState(value === null ? "" : String(value));
  const [prev, setPrev] = useState(value);
  if (prev !== value) {
    setPrev(value);
    if (draft !== (value === null ? "" : String(value)) && parseInt(draft, 10) !== value) setDraft(value === null ? "" : String(value));
  }
  return (
    <input
      className={clsx("input tabular-nums", className)}
      inputMode="numeric"
      aria-label={label}
      placeholder={placeholder}
      value={draft}
      onChange={(e) => {
        const t = e.target.value.replace(/[^\d-]/g, "").slice(0, 4);
        setDraft(t);
        if (t === "" && nullable) onChange(null);
        const n = parseInt(t, 10);
        if (Number.isFinite(n)) onChange(Math.max(min, Math.min(max, n)));
      }}
      onBlur={() => setDraft(value === null ? "" : String(value))}
    />
  );
}

export function Check({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode }) {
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
      <span className={clsx("size-3 shrink-0 rounded-full border-2", checked ? "border-accent bg-accent" : "border-faint")} />
      {children}
    </button>
  );
}

function AbilitySelect<T extends string>({ value, onChange, extra, label }: { value: T; onChange: (v: T) => void; extra?: { value: T; label: string }[]; label: string }) {
  return (
    <select className="input" value={value} aria-label={label} onChange={(e) => onChange(e.target.value as T)}>
      {ABILITY_KEYS.map((a) => (
        <option key={a} value={a}>
          {abilityShort(a)}
        </option>
      ))}
      {extra?.map((x) => (
        <option key={x.value} value={x.value}>
          {x.label}
        </option>
      ))}
    </select>
  );
}

export function profLabel(p: ProfLevel) {
  return [tr("Not proficient", "Bez zdatnosti"), tr("Proficient", "Zdatnost"), tr("Expertise (double)", "Odbornost (dvojnásobek)")][p];
}

function ProfSelect({ value, onChange }: { value: ProfLevel; onChange: (v: ProfLevel) => void }) {
  return (
    <select className="input" value={value} aria-label={tr("Proficiency", "Zdatnost")} onChange={(e) => onChange(Number(e.target.value) as ProfLevel)}>
      {([0, 1, 2] as ProfLevel[]).map((p) => (
        <option key={p} value={p}>
          {profLabel(p)}
        </option>
      ))}
    </select>
  );
}

// ------------------------------------------------------------------ modifiers

export const MOD_HELP = () =>
  tr(
    "Value: +2, -1, 1d4, +prof (proficiency bonus), +wis (ability modifier), adv / dis (advantage / disadvantage). With a situation it isn't added automatically – it's offered next to the roll.",
    "Hodnota: +2, -1, 1d4, +zdat (zdatnostní bonus), +mdr (oprava vlastnosti), výh / nevýh (výhoda / nevýhoda). Se situací se nepřičítá sama – nabídne se vedle hodu.",
  );

export function ModsEditor({ mods, onChange, sheet }: { mods: Mod[]; onChange: (m: Mod[]) => void; sheet: Pick<CharacterData, "customSkills"> }) {
  const targets = modTargets(sheet);
  const groups = [...new Set(targets.map((t) => t.group))];
  const set = (id: string, p: Partial<Mod>) => onChange(mods.map((m) => (m.id === id ? { ...m, ...p } : m)));
  return (
    <div className="space-y-2">
      <div className="text-xs font-medium text-muted">{tr("Effects on rolls", "Účinky na hody")}</div>
      {mods.map((m) => {
        const bad = !isValidModValue(m.v) || !m.v.trim();
        return (
          <div key={m.id} className="rounded-xl border border-line bg-surface-2 p-2">
            <div className="flex gap-2">
              <select className="input min-w-0 flex-1" value={m.on} aria-label={tr("Applies to", "Platí pro")} onChange={(e) => set(m.id, { on: e.target.value })}>
                {groups.map((g) => (
                  <optgroup key={g} label={g}>
                    {targets
                      .filter((t) => t.group === g)
                      .map((t) => (
                        <option key={t.value} value={t.value}>
                          {t.label}
                        </option>
                      ))}
                  </optgroup>
                ))}
                {!targets.some((t) => t.value === m.on) && <option value={m.on}>{m.on}</option>}
              </select>
              <input
                className={clsx("input w-24 shrink-0 text-center font-mono", bad && "border-danger text-danger")}
                value={m.v}
                placeholder="+1"
                aria-label={tr("Value", "Hodnota")}
                aria-invalid={bad}
                onChange={(e) => set(m.id, { v: e.target.value })}
              />
              <button type="button" className="icon-btn shrink-0 text-danger" onClick={() => onChange(mods.filter((x) => x.id !== m.id))} aria-label={tr("Remove effect", "Odebrat účinek")}>
                <Trash2 size={16} />
              </button>
            </div>
            <input
              className="input mt-2"
              value={m.when ?? ""}
              placeholder={tr("Only when… (optional, e.g. vs nobles)", "Jen když… (nepovinné, např. vůči šlechtě)")}
              aria-label={tr("Situation", "Situace")}
              onChange={(e) => set(m.id, { when: e.target.value || undefined })}
            />
          </div>
        );
      })}
      <button type="button" className="btn-outline h-10 w-full" onClick={() => onChange([...mods, { id: uid(), on: "check", v: "+1" }])}>
        <Plus size={16} /> {tr("Add effect", "Přidat účinek")}
      </button>
      <p className="text-xs text-muted">{MOD_HELP()}</p>
    </div>
  );
}

// ------------------------------------------------------------------ dialog shell

function EditDialog({
  title,
  onClose,
  onSave,
  onDelete,
  children,
  canSave = true,
}: {
  title: string;
  onClose: () => void;
  onSave: () => void;
  onDelete?: () => void;
  children: ReactNode;
  canSave?: boolean;
}) {
  return (
    <Dialog
      open
      wide
      onClose={onClose}
      title={title}
      footer={
        <>
          {onDelete && (
            <button
              type="button"
              className="btn-ghost mr-auto text-danger"
              onClick={async () => {
                if (await confirmAction(tr("Delete?", "Smazat?"), { okLabel: tr("Delete", "Smazat"), danger: true })) {
                  onDelete();
                  onClose();
                }
              }}
            >
              <Trash2 size={16} /> {tr("Delete", "Smazat")}
            </button>
          )}
          <button type="button" className="btn-ghost" onClick={onClose}>
            {tr("Cancel", "Zrušit")}
          </button>
          <button
            type="button"
            className="btn-primary"
            disabled={!canSave}
            onClick={() => {
              onSave();
              onClose();
            }}
          >
            {tr("Save", "Uložit")}
          </button>
        </>
      }
    >
      <div className="space-y-3">{children}</div>
    </Dialog>
  );
}

// ------------------------------------------------------------------ item

export const KIND_LABEL = (): Record<ItemKind, string> => ({
  weapon: tr("Weapon", "Zbraň"),
  armor: tr("Armor", "Zbroj"),
  shield: tr("Shield", "Štít"),
  gear: tr("Other", "Ostatní"),
});

export function newItem(): SheetItem {
  return { id: uid(), name: "", qty: 1, equipped: true, kind: "gear", text: "", mods: [] };
}

export function ItemDialog({
  item,
  sheet,
  onClose,
  onSave,
  onDelete,
  onAddAttack,
}: {
  item: SheetItem;
  sheet: CharacterData;
  onClose: () => void;
  onSave: (i: SheetItem) => void;
  onDelete?: () => void;
  /** Save the item and open a new attack done with it (existing items only). */
  onAddAttack?: (i: SheetItem) => void;
}) {
  const [it, setIt] = useState(item);
  const linked = sheet.attacks.filter((a) => a.itemId === item.id);
  const p = (x: Partial<SheetItem>) => setIt((cur) => ({ ...cur, ...x }));
  const setKind = (kind: ItemKind) =>
    setIt((cur) => ({
      ...cur,
      kind,
      weapon: kind === "weapon" ? (cur.weapon ?? { damage: "1d6", type: "", ability: "str", prof: true }) : undefined,
      armor: kind === "armor" ? (cur.armor ?? { base: 11, dexMax: null }) : undefined,
      shield: kind === "shield" ? (cur.shield ?? 2) : undefined,
    }));
  const w = it.weapon;
  return (
    <EditDialog
      title={item.name ? item.name : tr("New item", "Nový předmět")}
      onClose={onClose}
      onDelete={onDelete}
      onSave={() => onSave({ ...it, name: it.name.trim() || tr("Item", "Předmět") })}
      canSave={it.mods.every((m) => isValidModValue(m.v) && m.v.trim())}
    >
      <div className="grid grid-cols-[1fr_5rem] gap-2">
        <Field label={tr("Name", "Název")}>
          <input className="input" value={it.name} onChange={(e) => p({ name: e.target.value })} autoFocus={!item.name} />
        </Field>
        <Field label={tr("Qty", "Počet")}>
          <NumField value={it.qty} min={0} max={9999} label={tr("Qty", "Počet")} onChange={(v) => p({ qty: v ?? 1 })} />
        </Field>
      </div>
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={tr("Kind", "Druh")}>
        {(Object.keys(KIND_LABEL()) as ItemKind[]).map((k) => (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={it.kind === k}
            className={clsx("chip h-9 px-3", it.kind === k && "bg-accent text-accent-fg")}
            onClick={() => setKind(k)}
          >
            {KIND_LABEL()[k]}
          </button>
        ))}
      </div>
      <Check checked={it.equipped} onChange={(v) => p({ equipped: v })}>
        {tr("Equipped / in use (its effects count)", "Nosí / používá (účinky platí)")}
      </Check>

      {w && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <Field label={tr("Damage", "Zranění")}>
            <input className="input font-mono" value={w.damage} onChange={(e) => p({ weapon: { ...w, damage: e.target.value } })} placeholder="1d8" />
          </Field>
          <Field label={tr("Two-handed (optional)", "Obouručně (nepovinné)")}>
            <input className="input font-mono" value={w.damage2 ?? ""} onChange={(e) => p({ weapon: { ...w, damage2: e.target.value || undefined } })} placeholder="1d10" />
          </Field>
          <Field label={tr("Damage type", "Druh zranění")}>
            <input className="input" value={w.type} onChange={(e) => p({ weapon: { ...w, type: e.target.value } })} placeholder={tr("slashing", "sečné")} />
          </Field>
          <Field label={tr("Ability", "Vlastnost")}>
            <AbilitySelect<WeaponAbility>
              label={tr("Ability", "Vlastnost")}
              value={w.ability}
              onChange={(v) => p({ weapon: { ...w, ability: v } })}
              extra={[{ value: "finesse", label: tr("Finesse (STR or DEX)", "Finesní (SÍL nebo OBR)") }]}
            />
          </Field>
          <Field label={tr("Range (optional)", "Dostřel (nepovinné)")}>
            <input className="input" value={w.range ?? ""} onChange={(e) => p({ weapon: { ...w, range: e.target.value || undefined } })} />
          </Field>
          <div className="flex items-end">
            <Check checked={w.prof} onChange={(v) => p({ weapon: { ...w, prof: v } })}>
              {tr("Proficient", "Zdatnost")}
            </Check>
          </div>
        </div>
      )}
      {it.kind === "armor" && it.armor && (
        <div className="grid grid-cols-2 gap-2">
          <Field label={tr("Base AC", "Základní OČ")}>
            <NumField value={it.armor.base} min={0} max={30} label={tr("Base AC", "Základní OČ")} onChange={(v) => p({ armor: { ...it.armor!, base: v ?? 10 } })} />
          </Field>
          <Field label={tr("DEX bonus", "Oprava OBR")}>
            <select
              className="input"
              value={it.armor.dexMax === null ? "full" : String(it.armor.dexMax)}
              onChange={(e) => p({ armor: { ...it.armor!, dexMax: e.target.value === "full" ? null : Number(e.target.value) } })}
            >
              <option value="full">{tr("Full (light armor)", "Celá (lehká zbroj)")}</option>
              <option value="2">{tr("Max +2 (medium armor)", "Max. +2 (střední zbroj)")}</option>
              <option value="0">{tr("None (heavy armor)", "Žádná (těžká zbroj)")}</option>
            </select>
          </Field>
        </div>
      )}
      {it.kind === "shield" && (
        <Field label={tr("AC bonus", "Bonus k OČ")} className="w-32">
          <NumField value={it.shield ?? 2} min={-10} max={10} label={tr("AC bonus", "Bonus k OČ")} onChange={(v) => p({ shield: v ?? 2 })} />
        </Field>
      )}

      <Field label={tr("Description", "Popis")}>
        <textarea className="input min-h-24 py-2" value={it.text} onChange={(e) => p({ text: e.target.value })} />
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label={tr("Value", "Cena")}>
          <input className="input" value={it.value ?? ""} onChange={(e) => p({ value: e.target.value || undefined })} />
        </Field>
        <Field label={tr("Weight", "Váha")}>
          <input className="input" value={it.weight ?? ""} onChange={(e) => p({ weight: e.target.value || undefined })} />
        </Field>
      </div>
      <ModsEditor mods={it.mods} onChange={(mods) => p({ mods })} sheet={sheet} />
      {onAddAttack && (
        <div className="space-y-1.5 border-t border-line pt-3">
          <div className="text-xs font-medium text-muted">{tr("Attacks with this item", "Útoky tímto předmětem")}</div>
          {linked.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {linked.map((a) => (
                <span key={a.id} className="chip">
                  <Swords size={12} /> {a.name}
                </span>
              ))}
            </div>
          )}
          <button
            type="button"
            className="btn-outline h-10 text-sm"
            disabled={!it.mods.every((m) => isValidModValue(m.v) && m.v.trim())}
            onClick={() => onAddAttack({ ...it, name: it.name.trim() || tr("Item", "Předmět") })}
          >
            <Plus size={15} /> {tr("Add an attack with it", "Přidat útok tímto předmětem")}
          </button>
        </div>
      )}
    </EditDialog>
  );
}

// ------------------------------------------------------------------ feature

export const newFeature = (): Feature => ({ id: uid(), name: "", text: "", mods: [], active: true, uses: null });

export function FeatureDialog({
  feature,
  sheet,
  onClose,
  onSave,
  onDelete,
}: {
  feature: Feature;
  sheet: CharacterData;
  onClose: () => void;
  onSave: (f: Feature) => void;
  onDelete?: () => void;
}) {
  const [f, setF] = useState(feature);
  const p = (x: Partial<Feature>) => setF((cur) => ({ ...cur, ...x }));
  return (
    <EditDialog
      title={feature.name || tr("New feature", "Nová schopnost")}
      onClose={onClose}
      onDelete={onDelete}
      onSave={() => onSave({ ...f, name: f.name.trim() || tr("Feature", "Schopnost") })}
      canSave={f.mods.every((m) => isValidModValue(m.v) && m.v.trim()) && (!f.roll?.trim() || isValidModValue(f.roll))}
    >
      <Field label={tr("Name", "Název")}>
        <input className="input" value={f.name} onChange={(e) => p({ name: e.target.value })} autoFocus={!feature.name} />
      </Field>
      <Field label={tr("Description", "Popis")}>
        <textarea className="input min-h-28 py-2" value={f.text} onChange={(e) => p({ text: e.target.value })} />
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label={tr("From level", "Od úrovně")}>
          <NumField value={f.level ?? 1} min={1} max={20} label={tr("From level", "Od úrovně")} onChange={(v) => p({ level: v && v > 1 ? v : undefined })} />
        </Field>
        <Field label={tr("Roll (optional)", "Hod (nepovinné)")}>
          <input
            className={clsx("input font-mono", f.roll?.trim() && !isValidModValue(f.roll) && "border-danger text-danger")}
            value={f.roll ?? ""}
            placeholder={tr("e.g. 1d10+level", "např. 1d10+úroveň")}
            onChange={(e) => p({ roll: e.target.value || undefined })}
          />
        </Field>
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <Check checked={f.active} onChange={(v) => p({ active: v })}>
          {tr("Active (effects count)", "Aktivní (účinky platí)")}
        </Check>
        <Check checked={!!f.uses} onChange={(v) => p({ uses: v ? { max: 1, used: 0 } : null })}>
          {tr("Limited uses", "Omezený počet použití")}
        </Check>
        <Check checked={!!f.asi} onChange={(v) => p({ asi: v ? (f.asi ?? ["", ""]) : undefined })}>
          {tr("Ability score improvement (2× +1)", "Zvýšení vlastností (2× +1)")}
        </Check>
        {f.uses && (
          <Field label={tr("Uses", "Použití")} className="w-24">
            <NumField value={f.uses.max} min={1} max={99} label={tr("Uses", "Použití")} onChange={(v) => p({ uses: { max: v ?? 1, used: Math.min(f.uses!.used, v ?? 1) } })} />
          </Field>
        )}
      </div>
      <ModsEditor mods={f.mods} onChange={(mods) => p({ mods })} sheet={sheet} />
    </EditDialog>
  );
}

// ------------------------------------------------------------------ counter

export const newCounter = (): Counter => ({ id: uid(), name: "", value: 0, max: 5, text: "", mods: [] });

export function CounterDialog({
  counter,
  sheet,
  onClose,
  onSave,
  onDelete,
}: {
  counter: Counter;
  sheet: CharacterData;
  onClose: () => void;
  onSave: (c: Counter) => void;
  onDelete?: () => void;
}) {
  const [c, setC] = useState(counter);
  const p = (x: Partial<Counter>) => setC((cur) => ({ ...cur, ...x }));
  return (
    <EditDialog
      title={counter.name || tr("New counter", "Nové počítadlo")}
      onClose={onClose}
      onDelete={onDelete}
      onSave={() => onSave({ ...c, name: c.name.trim() || tr("Counter", "Počítadlo"), value: Math.min(c.value, c.max) })}
      canSave={c.mods.every((m) => isValidModValue(m.v) && m.v.trim())}
    >
      <div className="grid grid-cols-3 gap-2">
        <Field label={tr("Name", "Název")} className="col-span-2">
          <input className="input" value={c.name} onChange={(e) => p({ name: e.target.value })} placeholder={tr("Drunkenness, Hangover, Reputation…", "Opilost, Kocovina, Pověst…")} autoFocus={!counter.name} />
        </Field>
        <Field label={tr("Maximum", "Maximum")}>
          <NumField value={c.max} min={1} max={99} label={tr("Maximum", "Maximum")} onChange={(v) => p({ max: v ?? 1 })} />
        </Field>
      </div>
      <Field label={tr("Description", "Popis")}>
        <textarea className="input min-h-20 py-2" value={c.text} onChange={(e) => p({ text: e.target.value })} />
      </Field>
      <p className="text-xs text-muted">
        {tr("The effects below count once for every point of the counter (2 points of “−1 to checks” = −2).", "Účinky níže se počítají za každý bod počítadla (2 body s „−1 k ověřením“ = −2).")}
      </p>
      <ModsEditor mods={c.mods} onChange={(mods) => p({ mods })} sheet={sheet} />
    </EditDialog>
  );
}

// ------------------------------------------------------------------ custom skill

export const newSkill = (): CustomSkill => ({ id: uid(), name: "", ability: "dex", prof: 1, bonus: "" });

export function SkillDialog({ skill, onClose, onSave, onDelete }: { skill: CustomSkill; onClose: () => void; onSave: (s: CustomSkill) => void; onDelete?: () => void }) {
  const [s, setS] = useState(skill);
  const p = (x: Partial<CustomSkill>) => setS((cur) => ({ ...cur, ...x }));
  const bad = !!s.bonus.trim() && !isValidModValue(s.bonus);
  return (
    <EditDialog
      title={skill.name || tr("New skill", "Nová dovednost")}
      onClose={onClose}
      onDelete={onDelete}
      onSave={() => onSave({ ...s, name: s.name.trim() || tr("Skill", "Dovednost") })}
      canSave={!bad}
    >
      <Field label={tr("Name", "Název")}>
        <input className="input" value={s.name} onChange={(e) => p({ name: e.target.value })} placeholder={tr("e.g. Riding, Gambling", "např. Jízda na koni, Hazardní hry")} autoFocus={!skill.name} />
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label={tr("Ability", "Vlastnost")}>
          <AbilitySelect<AbilityKey> label={tr("Ability", "Vlastnost")} value={s.ability} onChange={(v) => p({ ability: v })} />
        </Field>
        <Field label={tr("Proficiency", "Zdatnost")}>
          <ProfSelect value={s.prof} onChange={(v) => p({ prof: v })} />
        </Field>
      </div>
      <Field label={tr("Extra bonus (optional)", "Bonus navíc (nepovinné)")}>
        <input className={clsx("input font-mono", bad && "border-danger text-danger")} value={s.bonus} placeholder="+1" onChange={(e) => p({ bonus: e.target.value })} />
      </Field>
      <p className="text-xs text-muted">
        {tr(
          "Items and features can add to this skill too (effect “Skills → this skill”).",
          "K této dovednosti mohou přidávat i předměty a schopnosti (účinek „Dovednosti → tato dovednost“).",
        )}
      </p>
    </EditDialog>
  );
}

// ------------------------------------------------------------------ custom attack

export const newAttack = (): CustomAttack => ({ id: uid(), name: "", ability: "str", prof: true, bonus: "", damage: "1d4", addMod: true, type: "", text: "" });

/** Attack values taken over from an item (a weapon's damage, ability, proficiency); for any other item just its name. */
export function attackFromItem(it: SheetItem, d: CharacterData, base: CustomAttack = newAttack()): CustomAttack {
  const w = it.weapon;
  const finesse = abilityMod(d.abilities.dex) > abilityMod(d.abilities.str) ? "dex" : "str";
  return {
    ...base,
    itemId: it.id,
    name: base.name.trim() || it.name,
    ...(w ? { damage: w.damage || base.damage, type: w.type || base.type, ability: w.ability === "finesse" ? finesse : w.ability, prof: w.prof } : {}),
  };
}

export function AttackDialog({
  attack,
  sheet,
  onClose,
  onSave,
  onDelete,
}: {
  attack: CustomAttack;
  sheet: CharacterData;
  onClose: () => void;
  onSave: (a: CustomAttack) => void;
  onDelete?: () => void;
}) {
  const [a, setA] = useState(attack);
  const p = (x: Partial<CustomAttack>) => setA((cur) => ({ ...cur, ...x }));
  const bad = !!a.bonus.trim() && !isValidModValue(a.bonus);
  const item = a.itemId ? sheet.items.find((i) => i.id === a.itemId) : undefined;
  const pickItem = (id: string) => {
    const it = sheet.items.find((i) => i.id === id);
    setA((cur) => {
      if (!it) {
        const rest = { ...cur };
        delete rest.itemId;
        return rest;
      }
      // a fresh attack takes the item's values; an existing one keeps what the player typed
      if (attack.name || attack.itemId) return { ...cur, itemId: it.id };
      const prev = cur.itemId ? sheet.items.find((i) => i.id === cur.itemId) : undefined;
      return attackFromItem(it, sheet, { ...cur, name: prev && cur.name === prev.name ? "" : cur.name });
    });
  };
  return (
    <EditDialog
      title={onDelete ? attack.name || tr("Attack", "Útok") : tr("New attack", "Nový útok")}
      onClose={onClose}
      onDelete={onDelete}
      onSave={() => onSave({ ...a, name: a.name.trim() || tr("Attack", "Útok") })}
      canSave={!bad}
    >
      <Field label={tr("Name", "Název")}>
        <input className="input" value={a.name} onChange={(e) => p({ name: e.target.value })} placeholder={tr("e.g. Unarmed strike, Fire bolt", "např. Úder pěstí, Ohnivý šíp")} autoFocus={!attack.name} />
      </Field>
      <Field label={tr("Done with item", "Předmět, kterým útočí")}>
        <select className="input" value={item?.id ?? ""} onChange={(e) => pickItem(e.target.value)}>
          <option value="">{tr("— none (unarmed, spell…) —", "— žádný (beze zbraně, kouzlo…) —")}</option>
          {sheet.items.map((it) => (
            <option key={it.id} value={it.id}>
              {it.name}
              {it.weapon?.damage ? ` (${it.weapon.damage})` : ""}
            </option>
          ))}
        </select>
      </Field>
      {item && (
        <p className="-mt-1 text-xs text-muted">
          {item.equipped
            ? tr(
                `The item's attack and damage modifiers apply to this attack.${item.weapon ? " Its automatic attack is replaced by this one." : ""}`,
                `Úpravy útoku a zranění z předmětu platí pro tento útok.${item.weapon ? " Nahrazuje automatický útok zbraně." : ""}`,
              )
            : tr("The item is not equipped – its modifiers don't count until it is.", "Předmět postava nenosí – jeho úpravy platí, až ho vezme do ruky.")}
        </p>
      )}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        <Field label={tr("Ability", "Vlastnost")}>
          <AbilitySelect<AbilityKey | "none"> label={tr("Ability", "Vlastnost")} value={a.ability} onChange={(v) => p({ ability: v })} extra={[{ value: "none", label: tr("None", "Žádná") }]} />
        </Field>
        <Field label={tr("Extra to-hit", "Útok navíc")}>
          <input className={clsx("input font-mono", bad && "border-danger text-danger")} value={a.bonus} placeholder="+0" onChange={(e) => p({ bonus: e.target.value })} />
        </Field>
        <Field label={tr("Damage", "Zranění")}>
          <input className="input font-mono" value={a.damage} placeholder="1d6" onChange={(e) => p({ damage: e.target.value })} />
        </Field>
        <Field label={tr("Damage type", "Druh zranění")}>
          <input className="input" value={a.type} onChange={(e) => p({ type: e.target.value })} />
        </Field>
      </div>
      <div className="flex flex-wrap gap-2">
        <Check checked={a.prof} onChange={(v) => p({ prof: v })}>
          {tr("Proficient", "Zdatnost")}
        </Check>
        <Check checked={a.addMod} onChange={(v) => p({ addMod: v })}>
          {tr("Add ability to damage", "Přičíst vlastnost ke zranění")}
        </Check>
      </div>
      <Field label={tr("Notes", "Poznámky")}>
        <textarea className="input min-h-20 py-2" value={a.text} onChange={(e) => p({ text: e.target.value })} />
      </Field>
    </EditDialog>
  );
}

// ------------------------------------------------------------------ money

const COIN_STYLE: Record<Coin, string> = {
  gold: "border-warn bg-warn-soft text-warn",
  silver: "border-line bg-surface-3 text-fg",
  bronze: "border-danger/40 bg-danger-soft text-danger",
};

/** Calculator: amount + coin, then add or pay. Coins exchange automatically (1 zl = 10 st = 100 br). */
export function MoneyDialog({ total, onClose, onApply }: { total: number; onClose: () => void; onApply: (total: number) => void }) {
  const [val, setVal] = useState("");
  const [coin, setCoin] = useState<Coin>("silver");
  const n = val ? parseInt(val, 10) : 0;
  const delta = n * COIN_VALUE[coin];
  const short = delta > total;

  const press = (k: string) => setVal((v) => (k === "C" ? "" : k === "⌫" ? v.slice(0, -1) : (v + k).replace(/^0+(?=\d)/, "").slice(0, 6)));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (/^\d$/.test(e.key)) setVal((v) => (v + e.key).replace(/^0+(?=\d)/, "").slice(0, 6));
      else if (e.key === "Backspace") setVal((v) => v.slice(0, -1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const apply = (sign: 1 | -1) => {
    if (!n || (sign < 0 && short)) return;
    onApply(total + sign * delta);
    onClose();
  };

  return (
    <Dialog open onClose={onClose} title={tr("Money", "Peníze")}>
      <div className="mb-3 flex flex-wrap items-center gap-1.5">
        <span className="text-sm text-muted">{tr("Purse", "Měšec")}:</span>
        <CoinChips total={total} />
      </div>
      <div className="mb-2 flex h-16 items-center justify-end gap-2 rounded-xl border border-line bg-surface-2 px-4 text-4xl font-bold tabular-nums">
        {val || <span className="text-faint">0</span>}
        <span className="text-xl text-muted">{coinShort(coin)}</span>
      </div>
      <div className="mb-3 grid grid-cols-3 gap-1.5" role="radiogroup" aria-label={tr("Coin", "Mince")}>
        {COINS.map((c) => (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={coin === c}
            onClick={() => setCoin(c)}
            className={clsx("h-10 rounded-lg border text-sm font-semibold", coin === c ? COIN_STYLE[c] : "border-line text-muted")}
          >
            {coinName(c)}
          </button>
        ))}
      </div>
      <div className="mb-3 grid grid-cols-3 gap-2">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9", "C", "0", "⌫"].map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => press(k)}
            className={clsx("h-12 rounded-xl text-xl font-semibold active:scale-95 active:bg-surface-3", k === "C" || k === "⌫" ? "bg-surface-2 text-muted" : "bg-surface-2 text-fg")}
            aria-label={k === "⌫" ? tr("Backspace", "Smazat znak") : k === "C" ? tr("Clear", "Vymazat") : k}
          >
            {k}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className="btn h-12 bg-success text-base text-white hover:opacity-90" disabled={!n} onClick={() => apply(1)}>
          <Plus size={18} /> {tr("Add", "Přidat")}
        </button>
        <button type="button" className="btn-danger h-12 text-base" disabled={!n || short} onClick={() => apply(-1)}>
          <Minus size={18} /> {tr("Pay", "Zaplatit")}
        </button>
      </div>
      <p className={clsx("mt-2 text-xs", short && n ? "text-danger" : "text-muted")}>
        {short && n
          ? tr("Not enough money.", "Tolik peněz nemáš.")
          : n
            ? `${tr("After adding", "Po přidání")}: ${formatCoins(total + delta)} · ${tr("after paying", "po zaplacení")}: ${formatCoins(total - delta)}`
            : tr("1 gold = 10 silver = 100 bronze – coins are exchanged automatically.", "1 zlatý = 10 stříbrných = 100 bronzových – mince se rozmění samy.")}
      </p>
    </Dialog>
  );
}

export function CoinChips({ total, className }: { total: number; className?: string }) {
  const s = splitCoins(total);
  return (
    <span className={clsx("inline-flex flex-wrap items-center gap-1.5", className)}>
      {COINS.map((c) => (
        <span key={c} className={clsx("inline-flex h-8 items-center gap-1 rounded-full border px-2.5 text-sm font-bold tabular-nums", s[c] ? COIN_STYLE[c] : "border-line text-faint")}>
          {s[c]} <span className="text-xs font-medium">{coinShort(c)}</span>
        </span>
      ))}
    </span>
  );
}

// ------------------------------------------------------------------ ability score improvement

/** Two +1 picks of an ability score improvement (the same ability twice = +2). */
export function AsiPicker({ picks, pending, onChange }: { picks: (AbilityKey | "")[]; pending: boolean; onChange: (p: (AbilityKey | "")[]) => void }) {
  return (
    <div className="flex basis-full flex-wrap items-center gap-1.5 pb-1 pl-10">
      {[0, 1].map((i) => (
        <label key={i} className="flex items-center gap-1 text-sm">
          <span className="font-semibold text-muted">+1</span>
          <select
            className={clsx("input h-9 w-auto py-0 pr-8 text-sm", pending && !picks[i] && "border-warn")}
            value={picks[i] ?? ""}
            onChange={(e) => onChange([0, 1].map((j) => (j === i ? (e.target.value as AbilityKey | "") : (picks[j] ?? ""))))}
            aria-label={tr(`Improvement ${i + 1}`, `Zvýšení ${i + 1}`)}
          >
            <option value="">{tr("choose…", "vyber…")}</option>
            {ABILITY_KEYS.map((a) => (
              <option key={a} value={a}>
                {abilityName(a)}
              </option>
            ))}
          </select>
        </label>
      ))}
      {pending && <span className="chip h-6 border border-warn bg-warn-soft text-warn">{tr("not chosen", "nevybráno")}</span>}
    </div>
  );
}
