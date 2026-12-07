/**
 * Dice engine. Supports:  d20, 2d6+3, 1d20+5 adv, 1d20 dis, 4d6kh3, 4d6dl1, 2d20kl1,
 * 3d8 + 1d6 + 2, d%, 1d6! (exploding), plain numbers and +/- between terms.
 * Advantage / disadvantage also accept the Czech "výh" / "výhoda" and "nevýh" / "nevýhoda".
 */
import { tr } from "./i18n";

export interface DieTerm {
  kind: "dice";
  sign: 1 | -1;
  count: number;
  sides: number;
  /** keep highest / keep lowest N (after rolling) */
  keep?: { mode: "h" | "l"; n: number };
  explode?: boolean;
  rolls: number[];
  /** indices into rolls that count */
  kept: number[];
  subtotal: number;
  label: string;
}
export interface NumTerm {
  kind: "num";
  sign: 1 | -1;
  value: number;
  label: string;
}
export type Term = DieTerm | NumTerm;

export interface RollResult {
  formula: string;
  label?: string;
  total: number;
  terms: Term[];
  /** "nat20" / "nat1" when the expression contains exactly one (kept) d20, with or without adv/dis */
  crit?: "nat20" | "nat1";
  /** e.g. "2d6+3 → [4, 2] + 3 = 9" */
  text: string;
  at: string;
}

const TERM_RE = /^(\d*)d(\d+|%)((?:k[hl]?|d[hl]?)\d+)?(!)?$/;
/** a lone d20 (optionally "1d20") without keep/drop/explode modifiers */
const SINGLE_D20 = /(^|[^\d])1?d20(?![\dkdhl!%])/;

export class DiceError extends Error {}

/** Letters/digits for word boundaries (JS `\b` doesn't know Czech diacritics). */
const W = "a-z0-9áčďéěíňóřšťúůýž";
const ADV_RE = new RegExp(`(^|[^${W}])(advantage|adv|výhodou|výhoda|výh|vyhodou|vyhoda|vyh)(?![${W}])`);
const DIS_RE = new RegExp(`(^|[^${W}])(disadvantage|dis|nevýhodou|nevýhoda|nevýh|nevyhodou|nevyhoda|nevyh)(?![${W}])`);

export function roll(formulaRaw: string, label?: string, rng: () => number = Math.random): RollResult {
  let formula = formulaRaw.trim().toLowerCase().replace(/\s+/g, " ");
  if (!formula) throw new DiceError(tr("Empty formula", "Prázdný vzorec"));

  // adv / dis shorthands (also Czech výh / nevýh) apply to the first plain d20
  let mode: "adv" | "dis" | null = null;
  if (ADV_RE.test(formula)) {
    mode = "adv";
    formula = formula.replace(ADV_RE, "$1");
  } else if (DIS_RE.test(formula)) {
    mode = "dis";
    formula = formula.replace(DIS_RE, "$1");
  }
  formula = formula.trim();
  if (mode) {
    if (!SINGLE_D20.test(formula))
      formula = "1d20" + (formula ? (/^[+-]/.test(formula) ? formula : "+" + formula) : "");
    const k = mode === "adv" ? "kh1" : "kl1";
    formula = formula.replace(SINGLE_D20, (_m, p: string) => `${p}2d20${k}`);
  }

  const compact = formula.replace(/\s+/g, "");
  if (!compact) throw new DiceError(tr("Empty formula", "Prázdný vzorec"));
  const tokens = compact.match(/[+-]?[^+-]+/g);
  // every character must belong to a token (rejects "2d6+", "1d8++2", "+-3")
  if (!tokens || tokens.join("") !== compact) throw new DiceError(tr("Can't parse", "Vzorci nerozumím"));
  if (tokens.length > 50) throw new DiceError(tr("Too many terms", "Příliš mnoho členů"));

  const terms: Term[] = [];
  for (const tok of tokens) {
    const sign: 1 | -1 = tok.startsWith("-") ? -1 : 1;
    const body = tok.replace(/^[+-]/, "");
    if (/^\d+$/.test(body)) {
      if (body.length > 7) throw new DiceError(tr("Number too big", "Příliš velké číslo"));
      terms.push({ kind: "num", sign, value: parseInt(body, 10), label: body });
      continue;
    }
    const m = body.match(TERM_RE);
    if (!m) throw new DiceError(tr(`Bad term "${body}"`, `Neplatný člen „${body}“`));
    const count = m[1] ? parseInt(m[1], 10) : 1;
    const sides = m[2] === "%" ? 100 : parseInt(m[2], 10);
    if (count < 1 || count > 200) throw new DiceError(tr("1–200 dice please", "Zadejte 1–200 kostek"));
    if (sides < 2 || sides > 1000) throw new DiceError(tr("Dice need 2–1000 sides", "Kostka musí mít 2–1000 stěn"));
    const explode = !!m[4];
    const rolls: number[] = [];
    const rollOne = () => 1 + Math.floor(rng() * sides);
    for (let i = 0; i < count; i++) {
      let r = rollOne();
      rolls.push(r);
      let guard = 0;
      while (explode && r === sides && guard++ < 50) {
        r = rollOne();
        rolls.push(r);
      }
    }
    let keep: DieTerm["keep"];
    if (m[3]) {
      const km = m[3].match(/^(k|d)([hl]?)(\d+)$/)!;
      const n = parseInt(km[3], 10);
      const hl = (km[2] || (km[1] === "k" ? "h" : "l")) as "h" | "l";
      // drop-lowest N == keep-highest (rolls-N); based on actual rolls so exploded dice count too
      keep = km[1] === "k" ? { mode: hl, n } : { mode: hl === "l" ? "h" : "l", n: Math.max(0, rolls.length - n) };
    }
    let kept = rolls.map((_, i) => i);
    if (keep) {
      const k = keep;
      const order = [...kept].sort((a, b) => (k.mode === "h" ? rolls[b] - rolls[a] : rolls[a] - rolls[b]));
      kept = order.slice(0, k.n).sort((a, b) => a - b);
    }
    const subtotal = kept.reduce((s, i) => s + rolls[i], 0);
    terms.push({ kind: "dice", sign, count, sides, keep, explode, rolls, kept, subtotal, label: body });
  }

  const total = terms.reduce((s, t) => s + t.sign * (t.kind === "num" ? t.value : t.subtotal), 0);

  // A single d20 (e.g. attack / save, also with adv/dis or + a Bless d4) can crit.
  let crit: RollResult["crit"];
  const d20s = terms.filter((t): t is DieTerm => t.kind === "dice" && t.sides === 20);
  if (d20s.length === 1 && d20s[0].kept.length === 1 && d20s[0].sign > 0 && !d20s[0].explode) {
    const v = d20s[0].rolls[d20s[0].kept[0]];
    if (v === 20) crit = "nat20";
    else if (v === 1) crit = "nat1";
  }

  const text =
    terms
      .map((t, i) => {
        const op = i === 0 ? (t.sign < 0 ? "-" : "") : t.sign < 0 ? " - " : " + ";
        if (t.kind === "num") return op + t.value;
        const shown = t.rolls.map((r, idx) => (t.kept.includes(idx) ? String(r) : `~~${r}~~`)).join(", ");
        return `${op}[${shown}]`;
      })
      .join("") + ` = ${total}`;

  return { formula: formulaRaw.trim(), label, total, terms, crit, text, at: new Date().toISOString() };
}

export function isValidFormula(f: string): boolean {
  try {
    roll(f, undefined, () => 0.5);
    return true;
  } catch {
    return false;
  }
}

/** Global roll event so any component (editor dice chips, tracker) can show results in the DiceRoller UI. */
export const ROLL_EVENT = "wolf:roll";

/** `detail` of a ROLL_EVENT CustomEvent. */
export type RollEventDetail = RollResult | { error: string; formula: string };

export function rollAndAnnounce(formula: string, label?: string): RollResult | null {
  try {
    const r = roll(formula, label);
    if (typeof window !== "undefined")
      window.dispatchEvent(new CustomEvent<RollEventDetail>(ROLL_EVENT, { detail: r }));
    return r;
  } catch (e) {
    if (typeof window !== "undefined")
      window.dispatchEvent(
        new CustomEvent<RollEventDetail>(ROLL_EVENT, { detail: { error: (e as Error).message, formula } }),
      );
    return null;
  }
}

/** d20 + mod helper for initiative */
export const d20 = (mod = 0) => 1 + Math.floor(Math.random() * 20) + mod;
