"use client";

import clsx from "clsx";
import { Dices, History, Minus, Plus, RotateCcw, Trash2, X } from "lucide-react";
import { type CSSProperties, Fragment, useCallback, useEffect, useRef, useState } from "react";
import { DiceError, type RollEventDetail, type RollResult, ROLL_EVENT, roll } from "@/lib/dice";
import { tr } from "@/lib/i18n";

const HISTORY_KEY = "wolf.diceHistory";
const HISTORY_MAX = 50;
const DICE = [4, 6, 8, 10, 12, 20, 100];
const TOAST_MS = 4000;

/** Bottom offset shared by the button, the toast and the desktop popover (honours --dice-offset on :root). */
const OFFSET = "calc(env(safe-area-inset-bottom) + var(--dice-offset, 0px) + var(--player-h, 0px))";

function loadHistory(): RollResult[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(HISTORY_KEY);
    const arr = raw ? (JSON.parse(raw) as RollResult[]) : [];
    return Array.isArray(arr) ? arr.filter((r) => r && typeof r.total === "number").slice(0, HISTORY_MAX) : [];
  } catch {
    return [];
  }
}

function saveHistory(h: RollResult[]) {
  try {
    window.localStorage.setItem(HISTORY_KEY, JSON.stringify(h));
  } catch {
    /* storage full / disabled */
  }
}

type Pool = { sides: number; count: number }[];

function poolFormula(pool: Pool, mod: number, adv: "adv" | "dis" | null): string {
  let f = pool.map((p) => `${p.count}d${p.sides}`).join("+");
  if (mod) f += f ? (mod > 0 ? `+${mod}` : `${mod}`) : String(mod);
  // "adv"/"dis" (EN) or "výh"/"nevýh" (CS): the parser accepts both in any language
  if (adv) f = (f || "1d20") + ` ${adv === "adv" ? tr("adv", "výh") : tr("dis", "nevýh")}`;
  return f;
}

/** Individual dice of a roll; dropped dice struck through, max / 1 highlighted. */
export function DiceBreakdown({ r, className }: { r: RollResult; className?: string }) {
  return (
    <div className={clsx("flex flex-wrap items-center gap-x-1.5 gap-y-1", className)}>
      {r.terms.map((t, i) => (
        <Fragment key={i}>
          {(i > 0 || t.sign < 0) && <span className="text-muted">{t.sign < 0 ? "−" : "+"}</span>}
          {t.kind === "num" ? (
            <span className="tabular-nums font-medium">{t.value}</span>
          ) : (
            <span className="inline-flex flex-wrap items-center gap-1" title={t.label}>
              {t.rolls.map((v, j) => {
                const dropped = !t.kept.includes(j);
                return (
                  <span
                    key={j}
                    className={clsx(
                      "inline-flex h-7 min-w-7 items-center justify-center rounded-md border px-1 text-sm tabular-nums",
                      dropped
                        ? "border-line text-faint line-through"
                        : v === t.sides
                          ? "border-success/40 bg-success-soft font-semibold text-success"
                          : v === 1
                            ? "border-danger/40 bg-danger-soft text-danger"
                            : "border-line bg-surface text-fg",
                    )}
                  >
                    {v}
                  </span>
                );
              })}
              <span className="text-[11px] text-muted">{t.label}</span>
            </span>
          )}
        </Fragment>
      ))}
    </div>
  );
}

function CritBadge({ crit }: { crit?: RollResult["crit"] }) {
  if (!crit) return null;
  return (
    <span
      className={clsx(
        "rounded-full px-2 py-0.5 text-xs font-bold uppercase tracking-wide",
        crit === "nat20" ? "bg-success text-white" : "bg-danger text-white",
      )}
    >
      {crit === "nat20" ? tr("Nat 20!", "Přirozená 20!") : tr("Nat 1", "Přirozená 1")}
    </span>
  );
}

/** "[4, ~~2~~] + 3 = 9" → React nodes with struck-through dropped dice. */
function RollText({ text }: { text: string }) {
  const parts = text.split(/~~(\d+)~~/);
  return (
    <>
      {parts.map((p, i) => (i % 2 ? <s key={i} className="opacity-60">{p}</s> : <Fragment key={i}>{p}</Fragment>))}
    </>
  );
}

export default function DiceRoller() {
  const [open, setOpen] = useState(false);
  // Panel is closed on first render, so reading localStorage here cannot cause a hydration mismatch.
  const [history, setHistory] = useState<RollResult[]>(loadHistory);
  const [result, setResult] = useState<RollResult | null>(null);
  const [toast, setToast] = useState<RollEventDetail | null>(null);
  const [pool, setPool] = useState<Pool>([]);
  const [mod, setMod] = useState(0);
  const [adv, setAdv] = useState<"adv" | "dis" | null>(null);
  const [text, setText] = useState("");
  const [textErr, setTextErr] = useState<string | null>(null);
  const [rollKey, setRollKey] = useState(0);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const record = useCallback((r: RollResult) => {
    setResult(r);
    setRollKey((k) => k + 1);
    setHistory((h) => {
      const next = [r, ...h].slice(0, HISTORY_MAX);
      saveHistory(next);
      return next;
    });
  }, []);

  // rolls from anywhere in the app (editor dice chips, encounter tracker)
  useEffect(() => {
    const onRoll = (ev: Event) => {
      const d = (ev as CustomEvent<RollEventDetail>).detail;
      if (!d) return;
      if (!("error" in d)) record(d);
      setToast(d);
      if (toastTimer.current) clearTimeout(toastTimer.current);
      toastTimer.current = setTimeout(() => setToast(null), TOAST_MS);
    };
    window.addEventListener(ROLL_EVENT, onRoll);
    return () => {
      window.removeEventListener(ROLL_EVENT, onRoll);
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, [record]);

  // Alt+R toggles, Escape closes
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey && !e.ctrlKey && !e.metaKey && (e.code === "KeyR" || e.key.toLowerCase() === "r")) {
        e.preventDefault();
        setOpen((o) => !o);
      } else if (e.key === "Escape" && open) {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const doRoll = (formula: string, label?: string): boolean => {
    try {
      record(roll(formula, label));
      return true;
    } catch (e) {
      setTextErr(e instanceof DiceError ? e.message : tr("Can't roll that", "Tohle hodit nejde"));
      return false;
    }
  };

  const addDie = (sides: number) =>
    setPool((p) =>
      p.some((x) => x.sides === sides)
        ? p.map((x) => (x.sides === sides ? { ...x, count: Math.min(99, x.count + 1) } : x))
        : [...p, { sides, count: 1 }],
    );
  const removeDie = (sides: number) =>
    setPool((p) => p.map((x) => (x.sides === sides ? { ...x, count: x.count - 1 } : x)).filter((x) => x.count > 0));

  const d20Count = pool.find((p) => p.sides === 20)?.count ?? 0;
  const advAllowed = d20Count <= 1;
  const effAdv = advAllowed ? adv : null;
  const formula = poolFormula(pool, mod, effAdv);
  const clearPool = () => {
    setPool([]);
    setMod(0);
    setAdv(null);
  };

  const openPanel = () => {
    setToast(null);
    setOpen(true);
  };

  const shown = result;
  const toastResult = toast && !("error" in toast) ? toast : null;

  return (
    <>
      {/* floating button */}
      <button
        type="button"
        onClick={() => (open ? setOpen(false) : openPanel())}
        aria-label={tr("Dice roller (Alt+R)", "Házení kostkou (Alt+R)")}
        title={tr("Dice roller (Alt+R)", "Házení kostkou (Alt+R)")}
        className={clsx(
          "fixed right-4 z-40 flex size-14 items-center justify-center rounded-full shadow-pop transition-transform active:scale-95 print:hidden",
          open ? "bg-surface-3 text-fg" : "bg-accent text-accent-fg",
        )}
        style={{ bottom: `calc(1rem + ${OFFSET})` }}
      >
        {open ? <X size={24} /> : <Dices size={26} />}
      </button>

      {/* toast for rolls dispatched from elsewhere */}
      {toast && !open && (
        <button
          type="button"
          onClick={openPanel}
          className={clsx(
            "fixed right-4 z-40 w-72 max-w-[calc(100vw-2rem)] rounded-2xl border p-3 text-left shadow-pop",
            "animate-[wolf-dice-in_160ms_ease-out] print:hidden",
            "error" in toast
              ? "border-danger/30 bg-danger-soft text-danger"
              : toast.crit === "nat20"
                ? "border-success/40 bg-success-soft"
                : toast.crit === "nat1"
                  ? "border-danger/40 bg-danger-soft"
                  : "border-line bg-surface",
          )}
          style={{ bottom: `calc(5rem + ${OFFSET})` }}
        >
          {"error" in toast ? (
            <>
              <div className="text-sm font-semibold">
                {tr(`Can't roll “${toast.formula}”`, `Nelze hodit „${toast.formula}“`)}
              </div>
              <div className="text-xs">{toast.error}</div>
            </>
          ) : (
            toastResult && (
              <>
                <div className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate text-sm text-muted">
                    {toastResult.label ? `${toastResult.label} · ` : ""}
                    {toastResult.formula}
                  </span>
                  <CritBadge crit={toastResult.crit} />
                </div>
                <div className="flex items-end justify-between gap-2">
                  <div className="min-w-0 flex-1 truncate text-xs text-muted">
                    <RollText text={toastResult.text} />
                  </div>
                  <div className="text-3xl font-bold tabular-nums text-fg">{toastResult.total}</div>
                </div>
              </>
            )
          )}
        </button>
      )}

      {open && (
        <>
          <div className="fixed inset-0 z-[55] bg-black/40 sm:bg-transparent" onClick={() => setOpen(false)} />
          <div
            ref={panelRef}
            role="dialog"
            aria-label={tr("Dice roller", "Házení kostkou")}
            className={clsx(
              "fixed z-[60] flex flex-col border border-line bg-surface text-fg shadow-pop",
              "inset-x-0 bottom-0 max-h-[88dvh] rounded-t-2xl pb-[env(safe-area-inset-bottom)]",
              "sm:inset-x-auto sm:right-4 sm:bottom-(--dice-panel-bottom) sm:w-[380px] sm:rounded-2xl sm:pb-0",
              "sm:max-h-[min(680px,calc(100dvh-7rem))]",
            )}
            style={{ "--dice-panel-bottom": `calc(5rem + ${OFFSET})` } as CSSProperties}
          >
            <div className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-surface-3 sm:hidden" />
            <div className="flex h-12 shrink-0 items-center gap-2 px-4">
              <Dices size={18} className="text-accent" />
              <h2 className="flex-1 font-semibold">{tr("Dice", "Kostky")}</h2>
              <span className="hidden text-xs text-faint sm:inline">Alt+R</span>
              <button className="icon-btn size-10" onClick={() => setOpen(false)} aria-label={tr("Close", "Zavřít")}>
                <X size={18} />
              </button>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 pb-4">
              {/* result */}
              <div
                key={rollKey}
                className={clsx(
                  "rounded-xl border p-3 animate-[wolf-dice-in_160ms_ease-out]",
                  shown?.crit === "nat20"
                    ? "border-success/40 bg-success-soft"
                    : shown?.crit === "nat1"
                      ? "border-danger/40 bg-danger-soft"
                      : "border-line bg-surface-2",
                )}
                aria-live="polite"
              >
                {shown ? (
                  <>
                    <div className="flex items-center gap-2">
                      <span className="min-w-0 flex-1 truncate text-sm text-muted">
                        {shown.label ? `${shown.label} · ` : ""}
                        {shown.formula}
                      </span>
                      <CritBadge crit={shown.crit} />
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="text-5xl font-bold leading-tight tabular-nums">{shown.total}</div>
                      <button
                        className="icon-btn ml-auto size-10"
                        onClick={() => doRoll(shown.formula, shown.label)}
                        aria-label={tr("Roll again", "Hodit znovu")}
                        title={tr("Roll again", "Hodit znovu")}
                      >
                        <RotateCcw size={18} />
                      </button>
                    </div>
                    <DiceBreakdown r={shown} className="mt-1" />
                  </>
                ) : (
                  <div className="py-3 text-center text-sm text-muted">
                    {tr("Tap dice to build a pool, then Roll.", "Klepnutím vyberte kostky a pak hoďte.")}
                  </div>
                )}
              </div>

              {/* dice pool builder */}
              <div className="grid grid-cols-7 gap-1.5">
                {DICE.map((s) => {
                  const count = pool.find((p) => p.sides === s)?.count ?? 0;
                  return (
                    <button
                      key={s}
                      type="button"
                      onClick={() => addDie(s)}
                      className={clsx(
                        "relative h-12 rounded-xl border text-sm font-semibold transition-colors active:scale-95",
                        count ? "border-accent bg-accent-soft text-accent" : "border-line bg-surface-2 hover:bg-surface-3",
                      )}
                      aria-label={tr(`Add d${s}`, `Přidat d${s}`)}
                    >
                      d{s}
                      {count > 0 && (
                        <span className="absolute -right-1 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1 text-[11px] text-accent-fg">
                          {count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex rounded-xl border border-line p-0.5">
                  {(["adv", "dis"] as const).map((a) => (
                    <button
                      key={a}
                      type="button"
                      disabled={!advAllowed}
                      onClick={() => setAdv((cur) => (cur === a ? null : a))}
                      className={clsx(
                        "h-10 rounded-lg px-3 text-sm font-medium disabled:opacity-40",
                        effAdv === a
                          ? a === "adv"
                            ? "bg-success-soft text-success"
                            : "bg-danger-soft text-danger"
                          : "text-muted hover:bg-surface-2",
                      )}
                      title={
                        a === "adv"
                          ? tr("Advantage: roll 2d20, keep highest", "Výhoda: hoď 2d20, platí vyšší")
                          : tr("Disadvantage: roll 2d20, keep lowest", "Nevýhoda: hoď 2d20, platí nižší")
                      }
                    >
                      {a === "adv" ? tr("Adv", "Výh") : tr("Dis", "Nevýh")}
                    </button>
                  ))}
                </div>
                <div className="ml-auto flex items-center rounded-xl border border-line p-0.5">
                  <button type="button" className="icon-btn size-10" onClick={() => setMod((m) => m - 1)} aria-label={tr("Modifier minus one", "Modifikátor −1")}>
                    <Minus size={16} />
                  </button>
                  <span className="w-10 text-center text-sm font-semibold tabular-nums" aria-label={tr("Modifier", "Modifikátor")}>
                    {mod > 0 ? `+${mod}` : mod}
                  </span>
                  <button type="button" className="icon-btn size-10" onClick={() => setMod((m) => m + 1)} aria-label={tr("Modifier plus one", "Modifikátor +1")}>
                    <Plus size={16} />
                  </button>
                </div>
              </div>

              {pool.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {pool.map((p) => (
                    <button
                      key={p.sides}
                      type="button"
                      onClick={() => removeDie(p.sides)}
                      className="inline-flex h-9 items-center gap-1 rounded-full bg-surface-2 pl-3 pr-2 text-sm font-medium"
                      title={tr("Tap to remove one", "Klepnutím jednu odeberete")}
                    >
                      {p.count}d{p.sides}
                      <Minus size={14} className="text-muted" />
                    </button>
                  ))}
                  <button type="button" className="btn-ghost ml-auto h-9 text-muted" onClick={clearPool}>
                    {tr("Clear", "Vymazat")}
                  </button>
                </div>
              )}

              <button
                type="button"
                className="btn-primary h-12 w-full text-base"
                disabled={!formula}
                onClick={() => formula && doRoll(formula)}
              >
                <Dices size={18} /> {tr("Roll", "Hodit")} {formula}
              </button>

              {/* free formula */}
              <form
                className="space-y-1"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (text.trim() && doRoll(text.trim())) setTextErr(null);
                }}
              >
                <div className="flex gap-2">
                  <input
                    className={clsx("input font-mono", textErr && "border-danger")}
                    placeholder={tr("e.g. 1d20+5 adv, 4d6kh3, 8d6", "např. 1d20+5 výh, 4d6kh3, 8d6")}
                    value={text}
                    onChange={(e) => {
                      setText(e.target.value);
                      setTextErr(null);
                    }}
                    autoCapitalize="off"
                    autoCorrect="off"
                    spellCheck={false}
                    enterKeyHint="go"
                    aria-label={tr("Dice formula", "Vzorec hodu")}
                  />
                  <button type="submit" className="btn-outline h-10 shrink-0" disabled={!text.trim()}>
                    {tr("Roll", "Hodit")}
                  </button>
                </div>
                {textErr && <p className="text-xs text-danger">{textErr}</p>}
              </form>

              {/* history */}
              <div>
                <div className="flex h-10 items-center gap-2">
                  <History size={15} className="text-muted" />
                  <h3 className="flex-1 text-sm font-semibold text-muted">{tr("History", "Historie")}</h3>
                  {history.length > 0 && (
                    <button
                      type="button"
                      className="btn-ghost h-9 text-muted"
                      onClick={() => {
                        setHistory([]);
                        saveHistory([]);
                      }}
                    >
                      <Trash2 size={14} /> {tr("Clear", "Vymazat")}
                    </button>
                  )}
                </div>
                {history.length === 0 ? (
                  <p className="py-2 text-sm text-faint">{tr("No rolls yet.", "Zatím žádné hody.")}</p>
                ) : (
                  <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line">
                    {history.map((h, i) => (
                      <li key={`${h.at}-${i}`}>
                        <button
                          type="button"
                          onClick={() => doRoll(h.formula, h.label)}
                          className="flex min-h-12 w-full items-center gap-3 px-3 py-1.5 text-left hover:bg-surface-2 active:bg-surface-3"
                          title={tr("Tap to roll again", "Klepnutím hodíte znovu")}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-sm font-medium">
                              {h.label ? `${h.label} · ` : ""}
                              {h.formula}
                            </div>
                            <div className="truncate text-xs text-muted">
                              <RollText text={h.text} />
                            </div>
                          </div>
                          <span
                            className={clsx(
                              "text-xl font-bold tabular-nums",
                              h.crit === "nat20" && "text-success",
                              h.crit === "nat1" && "text-danger",
                            )}
                          >
                            {h.total}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        </>
      )}
      <style>{`@keyframes wolf-dice-in{from{opacity:0;transform:translateY(6px) scale(.97)}to{opacity:1;transform:none}}`}</style>
    </>
  );
}
