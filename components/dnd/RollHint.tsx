"use client";

import clsx from "clsx";
import { Dices } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ROLL_HINT_EVENT, type RollHintDetail } from "@/lib/dice";
import { tr } from "@/lib/i18n";

const OFFSET = "calc(env(safe-area-inset-bottom) + var(--dice-offset, 0px) + var(--player-h, 0px))";

/**
 * "What to roll" popup for real dice (see askRoll in lib/dice.ts). Closes on a tap anywhere outside it
 * (or Esc), or is replaced by the next roll, so it can be read while rolling. Optionally asks for the rolled total.
 */
export default function RollHint() {
  const [hint, setHint] = useState<(RollHintDetail & { k: number }) | null>(null);
  const [value, setValue] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const on = (ev: Event) => {
      const d = (ev as CustomEvent<RollHintDetail>).detail;
      if (!d) return;
      setValue("");
      setHint({ ...d, k: Date.now() });
    };
    window.addEventListener(ROLL_HINT_EVENT, on);
    return () => window.removeEventListener(ROLL_HINT_EVENT, on);
  }, []);

  useEffect(() => {
    if (!hint) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setHint(null);
    };
    // a tap / click anywhere outside the popup closes it (another roll button then opens its own hint)
    const onDown = (e: PointerEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setHint(null);
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown, true);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown, true);
    };
  }, [hint]);

  if (!hint) return null;
  const { plan } = hint;

  const submit = () => {
    const n = parseInt(value, 10);
    if (!Number.isFinite(n)) {
      inputRef.current?.focus();
      return;
    }
    hint.onResult?.(n);
    setHint(null);
  };

  return (
    <div
      key={hint.k}
      ref={boxRef}
      role="status"
      aria-live="polite"
      className={clsx(
        "fixed inset-x-3 z-40 mx-auto max-w-sm rounded-2xl border border-line bg-surface p-3 shadow-pop sm:left-auto sm:right-4 sm:mx-0 sm:w-80",
        "animate-[wolf-dice-in_160ms_ease-out] print:hidden",
      )}
      style={{ bottom: `calc(5rem + ${OFFSET})` }}
    >
      <div className="flex items-start gap-2">
        <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
          <Dices size={18} />
        </span>
        <div className="min-w-0 flex-1">
          {hint.label && <div className="truncate text-xs font-medium text-muted">{hint.label}</div>}
          <div className="font-mono text-2xl font-bold leading-tight text-fg">{plan.notation}</div>
        </div>
      </div>
      <ul className="mt-2 space-y-0.5 pl-11 text-sm text-fg">
        {plan.steps.map((s, i) => (
          <li key={i}>{s}</li>
        ))}
      </ul>
      {hint.onResult && (
        <form
          className="mt-3 flex items-center gap-2 pl-11"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <input
            ref={inputRef}
            className="input h-10 w-24 text-center text-lg font-bold tabular-nums"
            inputMode="numeric"
            value={value}
            placeholder={tr("Total", "Celkem")}
            aria-label={hint.resultLabel ?? tr("Rolled total", "Celkový výsledek")}
            onChange={(e) => setValue(e.target.value.replace(/[^\d-]/g, "").slice(0, 4))}
          />
          <button type="submit" className="btn-primary h-10 flex-1">
            {hint.resultLabel ?? tr("Save result", "Uložit výsledek")}
          </button>
        </form>
      )}
    </div>
  );
}
