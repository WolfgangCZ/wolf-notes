"use client";

import clsx from "clsx";
import { ArrowUpCircle, Dices } from "lucide-react";
import { useState } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { type AbilityKey, type CharacterData, ABILITY_KEYS, abilityMod, abilityName, abilityScores, hitDie, maxHp, profForLevel, signed } from "@/lib/character";
import { askRoll } from "@/lib/dice";
import { tr } from "@/lib/i18n";
import { AsiPicker, NumField } from "./sheet-dialogs";

type Step = "hp" | "features" | "confirm";

/**
 * Level-up wizard: 1) hit points (roll the hit die for real, or take the average), 2) what the new level
 * brings (features, ability score improvement), 3) summary → confirm. Nothing changes before the confirm.
 */
export function LevelUpDialog({ sheet: d, onClose, onConfirm }: { sheet: CharacterData; onClose: () => void; onConfirm: (next: CharacterData) => void }) {
  const level = d.level + 1;
  const die = hitDie(d);
  const avg = Math.floor(die / 2) + 1;
  const [step, setStep] = useState<Step>("hp");
  const [roll, setRoll] = useState<number | null>(null);
  const [asi, setAsi] = useState<Record<string, (AbilityKey | "")[]>>(() =>
    Object.fromEntries(d.features.filter((f) => f.asi && (f.level ?? 1) === level).map((f) => [f.id, f.asi ?? ["", ""]])),
  );

  const conMod = abilityMod(d.abilities.con); // stored max HP counts the base CON; improvements are added on top automatically
  const gain = roll === null ? null : Math.max(1, roll + conMod);
  const newFeatures = d.features.filter((f) => (f.level ?? 1) === level);
  const next: CharacterData = {
    ...d,
    level,
    maxHp: d.maxHp + (gain ?? 0),
    features: d.features.map((f) => (asi[f.id] ? { ...f, asi: asi[f.id] } : f)),
  };
  const maxBefore = maxHp(d);
  const maxAfter = maxHp(next);
  const next2 = { ...next, hp: d.hp + (maxAfter - maxBefore) };
  const profBefore = d.profBonus ?? profForLevel(d.level);
  const profAfter = d.profBonus ?? profForLevel(level);
  const before = abilityScores(d);
  const after = abilityScores(next);
  const changed = ABILITY_KEYS.filter((a) => after[a] !== before[a]);
  const asiOpen = Object.values(asi).some((p) => p.some((a) => !a));

  const steps: Step[] = ["hp", "features", "confirm"];
  const idx = steps.indexOf(step);
  const canNext = step === "hp" ? gain !== null : true;

  return (
    <Dialog
      open
      onClose={onClose}
      title={tr(`Level up: ${d.level} → ${level}`, `Postup na ${level}. úroveň`)}
      footer={
        <>
          <button type="button" className="btn-ghost" onClick={idx === 0 ? onClose : () => setStep(steps[idx - 1])}>
            {idx === 0 ? tr("Cancel", "Zrušit") : tr("Back", "Zpět")}
          </button>
          {step === "confirm" ? (
            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                onConfirm(next2);
                onClose();
              }}
            >
              <ArrowUpCircle size={16} /> {tr("Confirm level up", "Potvrdit postup")}
            </button>
          ) : (
            <button type="button" className="btn-primary" disabled={!canNext} onClick={() => setStep(steps[idx + 1])}>
              {tr("Next", "Další")}
            </button>
          )}
        </>
      }
    >
      <ol className="mb-4 flex gap-1" aria-label={tr("Steps", "Kroky")}>
        {[tr("Hit points", "Životy"), tr("New level", "Co přináší"), tr("Confirm", "Potvrzení")].map((label, i) => (
          <li key={i} className={clsx("flex-1 rounded-full py-1 text-center text-xs font-medium", i === idx ? "bg-accent text-accent-fg" : i < idx ? "bg-accent-soft text-accent" : "bg-surface-2 text-muted")}>
            {i + 1}. {label}
          </li>
        ))}
      </ol>

      {step === "hp" && (
        <div className="space-y-3">
          <p className="text-sm">
            {tr(
              `Roll your hit die (d${die}) and add CON (${signed(conMod)}), or take the average.`,
              `Hoď kostkou životů (k${die}) a přičti ODL (${signed(conMod)}), nebo vezmi průměr.`,
            )}
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              className={clsx("btn-outline h-14 flex-col gap-0", roll !== null && roll !== avg && "border-accent")}
              onClick={() => askRoll(`1d${die}`, tr("Hit die (level up)", "Kostka životů (nová úroveň)"), { onResult: (n) => setRoll(Math.max(1, Math.min(die, n))), resultLabel: tr("Use this roll", "Použít hod") })}
            >
              <span className="flex items-center gap-1.5 font-semibold">
                <Dices size={17} /> {tr(`Roll d${die}`, `Hodit k${die}`)}
              </span>
              <span className="text-xs text-muted">{tr("real dice", "skutečnou kostkou")}</span>
            </button>
            <button type="button" className={clsx("btn-outline h-14 flex-col gap-0", roll === avg && "border-accent")} onClick={() => setRoll(avg)}>
              <span className="font-semibold">{tr(`Average ${avg}`, `Průměr ${avg}`)}</span>
              <span className="text-xs text-muted">{tr("no roll", "bez hodu")}</span>
            </button>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <span className="text-muted">{tr("The die shows", "Na kostce padlo")}</span>
            <NumField value={roll ?? 0} min={1} max={die} className="h-10 w-20 text-center" label={tr("Hit die result", "Výsledek kostky životů")} onChange={(v) => setRoll(v ? Math.max(1, Math.min(die, v)) : null)} />
          </label>
          {gain !== null && (
            <p className="rounded-lg bg-success-soft px-3 py-2 text-sm">
              {tr("Max HP", "Max. životy")} <b>{maxBefore}</b> → <b>{maxAfter}</b> ({signed(maxAfter - maxBefore)})
            </p>
          )}
        </div>
      )}

      {step === "features" && (
        <div className="space-y-3">
          {profAfter !== profBefore && (
            <p className="rounded-lg bg-accent-soft px-3 py-2 text-sm text-accent">
              {tr(`Proficiency bonus ${signed(profBefore)} → ${signed(profAfter)} (all proficient rolls go up).`, `Zdatnostní bonus ${signed(profBefore)} → ${signed(profAfter)} (všechny hody se zdatností rostou).`)}
            </p>
          )}
          {newFeatures.length === 0 ? (
            <p className="text-sm text-muted">{tr("No new features on the sheet for this level.", "Pro tuto úroveň nejsou v deníku žádné nové schopnosti.")}</p>
          ) : (
            <ul className="space-y-2">
              {newFeatures.map((f) => (
                <li key={f.id} className="rounded-lg border border-line p-2">
                  <div className="text-sm font-semibold">{f.name}</div>
                  {f.text && <p className="whitespace-pre-line text-xs text-muted">{f.text}</p>}
                  {asi[f.id] && (
                    <div className="-ml-10 mt-1">
                      <AsiPicker picks={asi[f.id]} pending={asi[f.id].some((a) => !a)} onChange={(p) => setAsi((cur) => ({ ...cur, [f.id]: p }))} />
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
          <p className="text-xs text-muted">
            {tr(
              "Check features that grow with level (Sneak Attack dice, uses per day, unarmed die…) – edit them on the sheet.",
              "Zkontroluj schopnosti, které rostou s úrovní (kostky zákeřného útoku, počet použití, kostka úderu…) – upravíš je v deníku.",
            )}
          </p>
        </div>
      )}

      {step === "confirm" && (
        <div className="space-y-2 text-sm">
          <Row label={tr("Level", "Úroveň")} from={String(d.level)} to={String(level)} />
          <Row label={tr("Max HP", "Max. životy")} from={String(maxBefore)} to={String(maxAfter)} />
          <Row label={tr("Current HP", "Aktuální životy")} from={String(d.hp)} to={String(next2.hp)} />
          {profAfter !== profBefore && <Row label={tr("Proficiency", "Zdatnost")} from={signed(profBefore)} to={signed(profAfter)} />}
          {changed.map((a) => (
            <Row key={a} label={abilityName(a)} from={String(before[a])} to={String(after[a])} />
          ))}
          {newFeatures.filter((f) => !f.asi).length > 0 && (
            <p>
              <span className="text-muted">{tr("New", "Nově")}:</span> {newFeatures.filter((f) => !f.asi).map((f) => f.name).join(", ")}
            </p>
          )}
          {asiOpen && (
            <p className="rounded-lg bg-warn-soft px-3 py-2 text-warn">
              {tr("The ability score improvement isn't chosen yet – you can pick it later on the sheet.", "Zvýšení vlastností není vybrané – můžeš ho zvolit později v deníku.")}
            </p>
          )}
        </div>
      )}
    </Dialog>
  );
}

function Row({ label, from, to }: { label: string; from: string; to: string }) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-lg bg-surface-2 px-3 py-2">
      <span className="text-muted">{label}</span>
      <span className="tabular-nums">
        {from} → <b>{to}</b>
      </span>
    </div>
  );
}
