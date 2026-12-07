/** Text templating for generator tables (see conventions in ./types.ts). */
import { pick, type Rng } from "./random";
import type { Gender } from "./types";

/** Does a table entry fit this gender? ("M:" / "F:" prefixed entries are gender-specific.) */
export function fitsGender(entry: string, gender: Gender): boolean {
  if (entry.startsWith("M:")) return gender === "m";
  if (entry.startsWith("F:")) return gender === "f";
  return true;
}

export const stripGenderPrefix = (s: string) => (/^[MF]:/.test(s) ? s.slice(2).trimStart() : s);

/** Pick an entry that fits the gender (falls back to any entry). Prefix is stripped. */
export function pickFor(list: readonly string[], gender: Gender, rng?: Rng): string {
  const ok = list.filter((e) => fitsGender(e, gender));
  return stripGenderPrefix(pick(ok.length ? ok : list, rng));
}

const EN_PRONOUNS: Record<Gender, Record<string, string>> = {
  m: { they: "he", them: "him", their: "his", theirs: "his", themself: "himself" },
  f: { they: "she", them: "her", their: "her", theirs: "hers", themself: "herself" },
  n: { they: "they", them: "them", their: "their", theirs: "theirs", themself: "themself" },
};

export interface TextContext {
  gender: Gender;
  /** Explicit values ({name}, {first}, {occupation}, ...). */
  vars?: Record<string, string>;
  /** Random fillers for any other {key}. */
  fillers?: Record<string, string[]>;
  rng?: Rng;
}

/**
 * Resolve gender alternations `{a|b}` / `{a|b|c}`, then `{key}` placeholders.
 * Unknown keys are left as-is (so they are easy to spot in tests).
 */
export function resolveText(text: string, ctx: TextContext): string {
  const g = ctx.gender;
  let out = stripGenderPrefix(text).replace(/\{([^{}|]*)\|([^{}|]*)(?:\|([^{}|]*))?\}/g, (_m, a: string, b: string, c?: string) =>
    g === "m" ? a : g === "f" ? b : (c ?? b),
  );
  out = out.replace(/\{(\w+)\}/g, (m, key: string) => {
    const v = ctx.vars?.[key];
    if (v !== undefined) return v;
    const lower = key.toLowerCase();
    const pron = EN_PRONOUNS[g][lower];
    if (pron) return key[0] === key[0].toUpperCase() ? pron[0].toUpperCase() + pron.slice(1) : pron;
    const list = ctx.fillers?.[key];
    if (list?.length) return resolveText(pick(list, ctx.rng), { ...ctx, fillers: ctx.fillers });
    return m;
  });
  // English verb agreement for singular they is the author's job; just tidy whitespace.
  return out.replace(/\s{2,}/g, " ").trim();
}

/** Matches plain dice formulas inside text: "2d6", "1d20+4", "3d8 + 2". */
export const DICE_IN_TEXT = /\b\d{1,3}d(?:\d{1,4}|%)(?:\s?[+-]\s?\d{1,4}(?!d))?\b/g;

export type TextPart = { text: string } | { formula: string };

/** Split text into plain text and dice formulas (only formulas accepted by `isValid`). */
export function splitDice(text: string, isValid: (f: string) => boolean): TextPart[] {
  const parts: TextPart[] = [];
  let last = 0;
  for (const m of text.matchAll(DICE_IN_TEXT)) {
    const f = m[0];
    const idx = m.index ?? 0;
    const compact = f.replace(/\s+/g, "");
    if (!isValid(compact)) continue;
    if (idx > last) parts.push({ text: text.slice(last, idx) });
    parts.push({ formula: compact });
    last = idx + f.length;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return parts;
}
