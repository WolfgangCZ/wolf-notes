"use client";

import clsx from "clsx";
import { Check as CheckIcon, Dices, Sparkles } from "lucide-react";
import { useMemo, useState } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { type AbilityKey, type CharacterData, type SkillId, ABILITY_KEYS, abilityMod, abilityName, abilityShort, armorClass, formatCoins, hitDie, signed, skillAbility, skillName, sortedSkills } from "@/lib/character";
import { ABILITY_ROLL, BACKGROUND_SKILLS, MONEY_ROLL, STANDARD_ARRAY, VICES, applyTemplate, buildCharacter, choiceGroups, classGuides, guideFor } from "@/lib/character-creation";
import { characterTemplates } from "@/lib/character-templates";
import { askRoll } from "@/lib/dice";
import { tr } from "@/lib/i18n";
import { Field, NumField } from "./sheet-dialogs";

const STEPS = ["class", "abilities", "features", "skills", "gear", "who", "confirm"] as const;
type Step = (typeof STEPS)[number];

/**
 * Character creation guide: class → ability rolls (real dice) → level-1 features → skills → hit points,
 * gear and money → who you are → summary. Nothing on the sheet changes before the final confirm;
 * confirming makes a fresh level-1 character.
 */
export function CreateCharacterDialog({
  sheet: d,
  name: name0,
  onClose,
  onConfirm,
}: {
  sheet: CharacterData;
  name: string;
  onClose: () => void;
  onConfirm: (next: CharacterData, name: string) => void;
}) {
  const [step, setStep] = useState<Step>("class");
  const current = guideFor(d.klass);
  /** "" = keep the sheet as it is (its class and features). */
  const [tpl, setTpl] = useState(d.klass.trim() || d.features.length ? "" : "bohemia-warrior");
  const base = useMemo(() => (tpl ? applyTemplate(d, tpl) : d), [d, tpl]);
  const guide = guideFor(base.klass);

  const [rolls, setRolls] = useState<(number | null)[]>(() => Array(6).fill(null));
  /** Which roll (index) each ability gets. */
  const [slot, setSlot] = useState<Record<AbilityKey, number | null>>({ str: null, dex: null, con: null, int: null, wis: null, cha: null });
  const [picked, setPicked] = useState<string[]>([]);
  const [skills, setSkills] = useState<SkillId[]>([]);
  const [pack, setPack] = useState<number | null>(0);
  const [silver, setSilver] = useState<number | null>(null);
  const [name, setName] = useState(name0);
  const [background, setBackground] = useState(d.background);
  const [vice, setVice] = useState("");

  const groups = choiceGroups(base.features);
  const firstLevel = base.features.filter((f) => (f.level ?? 1) <= 1 && !f.asi && !groups.some((g) => g.options.some((o) => o.id === f.id)));
  const abilities = Object.fromEntries(ABILITY_KEYS.map((a) => [a, slot[a] !== null ? (rolls[slot[a]!] ?? 10) : 10])) as Record<AbilityKey, number>;
  const allRolled = rolls.every((r) => r !== null);
  const allAssigned = allRolled && ABILITY_KEYS.every((a) => slot[a] !== null);
  const skillMax = guide.skills + BACKGROUND_SKILLS;
  const packs = guide.packs;

  const next = buildCharacter(base, {
    name,
    abilities,
    skills,
    picked,
    items: pack === null ? null : packs[pack].items(),
    coins: silver === null ? null : silver * 10,
    background,
    vice,
  });

  const setRoll = (i: number, v: number | null) => setRolls((cur) => cur.map((r, j) => (j === i ? v : r)));
  /** Give roll `i` to ability `a`; whoever had it gets the roll `a` had before (swap). */
  const assign = (a: AbilityKey, i: number | null) =>
    setSlot((cur) => {
      const out = { ...cur };
      const other = i === null ? undefined : ABILITY_KEYS.find((x) => cur[x] === i);
      if (other) out[other] = cur[a];
      out[a] = i;
      return out;
    });
  /** Best rolls to the key abilities of the class, the rest in order. */
  const autoAssign = () => {
    const order = rolls.map((r, i) => [r ?? 0, i] as const).sort((x, y) => y[0] - x[0]).map(([, i]) => i);
    const abs = [...guide.key, ...ABILITY_KEYS.filter((a) => !guide.key.includes(a))];
    setSlot(Object.fromEntries(abs.map((a, n) => [a, order[n]])) as Record<AbilityKey, number | null>);
  };

  const idx = STEPS.indexOf(step);
  const canNext = step === "abilities" ? allAssigned : step === "features" ? groups.every((g) => g.options.some((o) => picked.includes(o.id))) : true;
  const labels = [tr("Class", "Povolání"), tr("Abilities", "Vlastnosti"), tr("Features", "Schopnosti"), tr("Skills", "Dovednosti"), tr("Gear", "Výbava"), tr("Who", "Kdo jsi"), tr("Done", "Hotovo")];
  const total = rolls.reduce<number>((s, r) => s + (r ?? 0), 0);

  return (
    <Dialog
      open
      wide
      onClose={onClose}
      title={tr("Create your character", "Tvorba postavy")}
      footer={
        <>
          <button type="button" className="btn-ghost" onClick={idx === 0 ? onClose : () => setStep(STEPS[idx - 1])}>
            {idx === 0 ? tr("Cancel", "Zrušit") : tr("Back", "Zpět")}
          </button>
          {step === "confirm" ? (
            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                onConfirm(next, name.trim());
                onClose();
              }}
            >
              <Sparkles size={16} /> {tr("Write to the sheet", "Zapsat do deníku")}
            </button>
          ) : (
            <button type="button" className="btn-primary" disabled={!canNext} onClick={() => setStep(STEPS[idx + 1])}>
              {tr("Next", "Další")}
            </button>
          )}
        </>
      }
    >
      <ol className="mb-4 flex gap-1" aria-label={tr("Steps", "Kroky")}>
        {labels.map((label, i) => (
          <li
            key={i}
            aria-current={i === idx ? "step" : undefined}
            className={clsx("flex-1 truncate rounded-full px-1 py-1 text-center text-[11px] font-medium", i === idx ? "bg-accent text-accent-fg" : i < idx ? "bg-accent-soft text-accent" : "bg-surface-2 text-muted")}
          >
            <span className="sm:hidden">{i + 1}</span>
            <span className="hidden sm:inline">{label}</span>
          </li>
        ))}
      </ol>
      <h3 className="mb-2 text-sm font-semibold sm:hidden">
        {idx + 1}. {labels[idx]}
      </h3>

      {step === "class" && (
        <div className="space-y-3">
          <p className="text-sm text-muted">
            {tr(
              "We'll build a fresh level-1 character step by step. Have real dice ready. Nothing is written to the sheet until the last step.",
              "Krok za krokem postavíme novou postavu na 1. úrovni. Připrav si skutečné kostky. Do deníku se nic nezapíše až do posledního kroku.",
            )}
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            {(d.klass.trim() || d.features.length > 0) && (
              <Choice on={tpl === ""} onClick={() => setTpl("")} title={tr(`Keep: ${d.klass || "current sheet"}`, `Nechat: ${d.klass || "současný deník"}`)} text={tr("Class, features and saves stay as they are on the sheet.", "Povolání, schopnosti a záchrany zůstanou, jak jsou v deníku.")} />
            )}
            {classGuides().map((g) => {
              const t = characterTemplates().find((x) => x.id === g.template);
              if (!t || (tpl === "" && g === current && d.klass.trim())) return null;
              return <Choice key={g.template} on={tpl === g.template} onClick={() => setTpl(g.template)} title={t.label()} text={t.description()} />;
            })}
          </div>
          {tpl !== "" && (d.features.length > 0 || d.attacks.length > 0) && (
            <p className="rounded-lg bg-warn-soft px-3 py-2 text-sm text-warn">
              {tr("Choosing a class replaces the features and attacks that are on the sheet now.", "Výběr povolání nahradí schopnosti a útoky, které jsou teď v deníku.")}
            </p>
          )}
        </div>
      )}

      {step === "abilities" && (
        <div className="space-y-3">
          <p className="text-sm">
            {tr(
              "Six times: roll 4d6 and add up the three highest dice. Write each total down, then give the numbers to the abilities.",
              "Šestkrát: hoď 4k6 a sečti tři nejvyšší kostky. Každý součet zapiš a potom čísla rozděl mezi vlastnosti.",
            )}
          </p>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {rolls.map((r, i) => (
              <div key={i} className="flex flex-col gap-1">
                <NumField value={r} nullable min={3} max={18} placeholder="–" className="h-11 text-center text-lg font-semibold" label={tr(`Roll ${i + 1}`, `${i + 1}. hod`)} onChange={(v) => setRoll(i, v)} />
                <button
                  type="button"
                  className="btn-outline h-9 px-1 text-xs"
                  onClick={() => askRoll(ABILITY_ROLL, tr(`Ability roll ${i + 1} of 6`, `Hod na vlastnost ${i + 1} ze 6`), { onResult: (n) => setRoll(i, Math.max(3, Math.min(18, n))), resultLabel: tr("Use this roll", "Použít hod") })}
                >
                  <Dices size={14} /> {tr("Roll", "Hodit")}
                </button>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
            {allRolled && <span>{tr(`Total ${total}.`, `Součet ${total}.`)}</span>}
            {allRolled && total < 70 && <span className="text-warn">{tr("Under 70 – you may roll the whole set again.", "Méně než 70 – můžeš hodit celou sadu znovu.")}</span>}
            <button
              type="button"
              className="btn-ghost ml-auto h-9 text-xs"
              onClick={() => {
                setRolls([...STANDARD_ARRAY]);
                setSlot({ str: null, dex: null, con: null, int: null, wis: null, cha: null });
              }}
            >
              {tr("No dice: 15, 14, 13, 12, 10, 8", "Bez kostek: 15, 14, 13, 12, 10, 8")}
            </button>
          </div>
          {allRolled && (
            <>
              <div className="flex items-start gap-2 rounded-lg bg-accent-soft px-3 py-2 text-sm text-accent">
                <span className="flex-1">{guide.advice}</span>
                <button type="button" className="btn-outline h-9 shrink-0 bg-surface text-xs" onClick={autoAssign}>
                  {tr("Assign for me", "Rozdělit za mě")}
                </button>
              </div>
              <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {ABILITY_KEYS.map((a) => (
                  <li key={a} className={clsx("rounded-lg border p-2", guide.key.includes(a) ? "border-accent" : "border-line")}>
                    <div className="flex items-baseline justify-between text-xs">
                      <span className="font-semibold">{abilityName(a)}</span>
                      <span className="tabular-nums text-muted">{slot[a] !== null ? signed(abilityMod(abilities[a])) : ""}</span>
                    </div>
                    <select
                      className="input mt-1 h-10 text-center font-semibold"
                      value={slot[a] ?? ""}
                      aria-label={abilityName(a)}
                      onChange={(e) => assign(a, e.target.value === "" ? null : Number(e.target.value))}
                    >
                      <option value="">–</option>
                      {rolls.map((r, i) => {
                        const owner = ABILITY_KEYS.find((x) => slot[x] === i);
                        return (
                          <option key={i} value={i}>
                            {r}
                            {owner && owner !== a ? ` (${abilityShort(owner)})` : ""}
                          </option>
                        );
                      })}
                    </select>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}

      {step === "features" && (
        <div className="space-y-3">
          {groups.map((g) => (
            <div key={g.label}>
              <p className="mb-1 text-sm font-semibold">
                {g.label} – {tr("choose one", "vyber jeden")}
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                {g.options.map((o) => (
                  <Choice
                    key={o.id}
                    on={picked.includes(o.id)}
                    onClick={() => setPicked((cur) => [...cur.filter((id) => !g.options.some((x) => x.id === id)), o.id])}
                    title={o.name.slice(o.name.indexOf(":") + 1).trim()}
                    text={o.text.split("\n").slice(1).join(" ")}
                  />
                ))}
              </div>
            </div>
          ))}
          {firstLevel.length === 0 && groups.length === 0 ? (
            <p className="text-sm text-muted">{tr("This sheet has no level-1 features – add them later on the sheet.", "Tento deník nemá žádné schopnosti 1. úrovně – přidáš je později v deníku.")}</p>
          ) : (
            firstLevel.length > 0 && (
              <>
                <p className="text-sm font-semibold">{tr("What you can do from level 1", "Co umíš od 1. úrovně")}</p>
                <ul className="space-y-2">
                  {firstLevel.map((f) => (
                    <li key={f.id} className="rounded-lg border border-line p-2">
                      <div className="text-sm font-semibold">{f.name}</div>
                      {f.text && <p className="whitespace-pre-line text-xs text-muted">{f.text}</p>}
                    </li>
                  ))}
                </ul>
              </>
            )
          )}
          <p className="text-xs text-muted">
            {tr("Saving throws you are proficient in:", "Záchranné hody, ve kterých jsi zdatný:")}{" "}
            <b>{base.saves.map((a) => abilityName(a)).join(", ") || "–"}</b>
          </p>
        </div>
      )}

      {step === "skills" && (
        <div className="space-y-3">
          <p className="text-sm">
            {tr(
              `Pick ${skillMax} skills you are proficient in: ${guide.skills} from your class and ${BACKGROUND_SKILLS} from what you did before (your background).`,
              `Vyber ${skillMax} dovedností, ve kterých jsi zdatný: ${guide.skills} za povolání a ${BACKGROUND_SKILLS} za to, čím ses živil dřív (zázemí).`,
            )}
          </p>
          <p className={clsx("text-xs font-medium", skills.length > skillMax ? "text-danger" : "text-muted")}>
            {tr(`Chosen ${skills.length} of ${skillMax}`, `Vybráno ${skills.length} z ${skillMax}`)}
          </p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {sortedSkills()
              .filter(([id]) => !base.hiddenSkills.includes(id))
              .map(([id]) => {
                const on = skills.includes(id);
                const bonus = abilityMod(abilities[skillAbility(id)]) + (on ? 2 : 0);
                return (
                  <button
                    key={id}
                    type="button"
                    role="switch"
                    aria-checked={on}
                    disabled={!on && skills.length >= skillMax}
                    onClick={() => setSkills((cur) => (on ? cur.filter((x) => x !== id) : [...cur, id]))}
                    className={clsx("flex min-h-11 items-center gap-2 rounded-lg border px-2 text-left text-sm disabled:opacity-40", on ? "border-accent bg-accent-soft text-accent" : "border-line")}
                  >
                    <span className="min-w-0 flex-1 truncate">
                      {skillName(id)} <span className="text-[11px] opacity-70">{abilityShort(skillAbility(id))}</span>
                    </span>
                    <span className="shrink-0 font-semibold tabular-nums">{signed(bonus)}</span>
                  </button>
                );
              })}
          </div>
        </div>
      )}

      {step === "gear" && (
        <div className="space-y-3">
          <p className="rounded-lg bg-success-soft px-3 py-2 text-sm">
            {tr("Hit points at level 1", "Životy na 1. úrovni")}: {tr("full hit die", "plná kostka životů")} ({hitDie(base)}) {signed(abilityMod(abilities.con))} {abilityShort("con")} = <b>{next.maxHp}</b>
          </p>
          <p className="text-sm font-semibold">{tr("Starting gear", "Počáteční výbava")}</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {packs.map((p, i) => (
              <Choice key={p.name} on={pack === i} onClick={() => setPack(i)} title={p.name} text={p.items().map((it) => (it.qty > 1 ? `${it.name} ×${it.qty}` : it.name)).join(", ")} />
            ))}
            {d.items.length > 0 && <Choice on={pack === null} onClick={() => setPack(null)} title={tr("Keep my inventory", "Nechat mou výbavu")} text={d.items.map((it) => it.name).join(", ")} />}
          </div>
          {pack !== null && d.items.length > 0 && <p className="text-xs text-warn">{tr("The pack replaces the items on the sheet.", "Balíček nahradí předměty, které jsou teď v deníku.")}</p>}
          <p className="text-sm font-semibold">{tr("Money", "Peníze")}</p>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <button
              type="button"
              className="btn-outline h-10"
              onClick={() => askRoll(MONEY_ROLL, tr("Starting money (silver)", "Počáteční peníze (stříbrné)"), { onResult: (n) => setSilver(Math.max(0, n)), resultLabel: tr("Use this roll", "Použít hod") })}
            >
              <Dices size={15} /> {tr("Roll 2d6 silver", "Hodit 2k6 stříbrných")}
            </button>
            <NumField value={silver} nullable min={0} max={999} placeholder="–" className="h-10 w-20 text-center" label={tr("Silver coins", "Stříbrné")} onChange={setSilver} />
            <span className="text-muted">{silver === null ? tr("(empty = keep what is on the sheet)", "(prázdné = nechat, co je v deníku)") : formatCoins(silver * 10)}</span>
          </div>
        </div>
      )}

      {step === "who" && (
        <div className="space-y-3">
          <Field label={tr("Character name", "Jméno postavy")}>
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label={tr("Background – what you did before", "Zázemí – čím ses živil dřív")}>
            <input className="input" value={background} onChange={(e) => setBackground(e.target.value)} placeholder={tr("squire, miller's son, runaway novice…", "panoš, mlynářský synek, uprchlý novic…")} />
          </Field>
          <Field label={tr("Vice (roll a d8 or write your own)", "Neřest (hoď k8, nebo napiš vlastní)")}>
            <div className="flex gap-2">
              <input className="input min-w-0 flex-1" value={vice} onChange={(e) => setVice(e.target.value)} />
              <button
                type="button"
                className="btn-outline h-10 shrink-0"
                aria-label={tr("Roll a d8 for the vice", "Hodit k8 na neřest")}
                onClick={() => askRoll("1d8", tr("Vice", "Neřest"), { onResult: (n) => setVice(VICES[Math.max(1, Math.min(VICES.length, n)) - 1]), resultLabel: tr("Use this roll", "Použít hod") })}
              >
                <Dices size={15} /> {tr("d8", "k8")}
              </button>
            </div>
          </Field>
          <ol className="list-decimal space-y-0.5 pl-5 text-xs text-muted">
            {VICES.map((v) => (
              <li key={v}>
                <button type="button" className="min-h-9 text-left hover:text-accent" onClick={() => setVice(v)}>
                  {v}
                </button>
              </li>
            ))}
          </ol>
        </div>
      )}

      {step === "confirm" && (
        <div className="space-y-2 text-sm">
          <p className="font-semibold">
            {name.trim() || tr("Unnamed", "Bez jména")} – {next.klass || tr("no class", "bez povolání")}, {tr("level 1", "1. úroveň")}
          </p>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {ABILITY_KEYS.map((a) => (
              <div key={a} className="rounded-lg bg-surface-2 p-2 text-center">
                <div className="text-[11px] font-bold text-muted">{abilityShort(a)}</div>
                <div className="text-lg font-bold tabular-nums">{abilities[a]}</div>
                <div className="text-xs tabular-nums text-muted">{signed(abilityMod(abilities[a]))}</div>
              </div>
            ))}
          </div>
          <Line label={tr("Hit points", "Životy")} value={String(next.maxHp)} />
          <Line label={tr("Armor Class", "Obranné číslo")} value={String(armorClass(next).total)} />
          <Line label={tr("Skills", "Dovednosti")} value={skills.map((s) => skillName(s)).join(", ") || "–"} />
          {groups.map((g) => (
            <Line key={g.label} label={g.label} value={g.options.find((o) => picked.includes(o.id))?.name.split(":")[1]?.trim() ?? "–"} />
          ))}
          <Line label={tr("Gear", "Výbava")} value={next.items.map((it) => it.name).join(", ") || "–"} />
          <Line label={tr("Money", "Peníze")} value={formatCoins(next.coins)} />
          {skills.length < skillMax && <p className="rounded-lg bg-warn-soft px-3 py-2 text-warn">{tr(`You can still pick ${skillMax - skills.length} more skills.`, `Ještě si můžeš vybrat dovednosti: ${skillMax - skills.length}.`)}</p>}
          {d.level > 1 && <p className="rounded-lg bg-warn-soft px-3 py-2 text-warn">{tr(`The character goes back from level ${d.level} to level 1.`, `Postava se vrátí z ${d.level}. úrovně na 1. úroveň.`)}</p>}
          <p className="text-xs text-muted">{tr("Abilities, skills, hit points, gear and money on the sheet will be replaced.", "Vlastnosti, dovednosti, životy, výbava a peníze v deníku se přepíšou.")}</p>
        </div>
      )}
    </Dialog>
  );
}

function Choice({ on, onClick, title, text }: { on: boolean; onClick: () => void; title: string; text?: string }) {
  return (
    <button type="button" role="radio" aria-checked={on} onClick={onClick} className={clsx("flex min-h-11 items-start gap-2 rounded-lg border p-2 text-left", on ? "border-accent bg-accent-soft" : "border-line hover:bg-surface-2")}>
      <span className={clsx("mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border-2", on ? "border-accent bg-accent text-accent-fg" : "border-faint")}>{on && <CheckIcon size={10} strokeWidth={4} />}</span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold">{title}</span>
        {text && <span className="block text-xs text-muted">{text}</span>}
      </span>
    </button>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 rounded-lg bg-surface-2 px-3 py-2">
      <span className="shrink-0 text-muted">{label}</span>
      <span className="text-right">{value}</span>
    </div>
  );
}
