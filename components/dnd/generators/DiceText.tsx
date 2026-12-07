"use client";

import clsx from "clsx";
import { Dices } from "lucide-react";
import { Fragment } from "react";
import { isValidFormula, rollAndAnnounce } from "@/lib/dice";
import { splitDice } from "@/lib/gen/text";
import { tr } from "@/lib/i18n";

/** A tappable dice chip that rolls via the global DiceRoller. */
export function DiceChip({ formula, label, className }: { formula: string; label?: string; className?: string }) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        rollAndAnnounce(formula, label);
      }}
      title={tr(`Roll ${formula}`, `Hodit ${formula}`)}
      className={clsx(
        "mx-0.5 inline-flex min-h-8 items-center gap-1 rounded-md bg-accent-soft px-1.5 align-baseline font-mono text-[0.9em] font-semibold text-accent hover:opacity-80 active:opacity-70",
        className,
      )}
    >
      <Dices size={13} className="shrink-0" />
      {formula}
    </button>
  );
}

/** Text with dice formulas turned into tappable chips. */
export function DiceText({ text, label }: { text: string; label?: string }) {
  const parts = splitDice(text, isValidFormula);
  return (
    <>
      {parts.map((p, i) => (
        <Fragment key={i}>{"formula" in p ? <DiceChip formula={p.formula} label={label} /> : p.text}</Fragment>
      ))}
    </>
  );
}
