/**
 * Random helpers for the generators. Every helper takes an optional `rng` (a function returning
 * [0, 1)); without one it uses the module-wide source, which is Math.random unless `setRandomSource`
 * installed a seeded generator (handy for tests / reproducible results).
 */

export type Rng = () => number;

let source: Rng = Math.random;

/** Install a random source for all helpers (pass null to go back to Math.random). */
export function setRandomSource(rng: Rng | null) {
  source = rng ?? Math.random;
}

/** Small, fast seeded PRNG (mulberry32). Strings are hashed to a 32-bit seed. */
export function seededRng(seed: number | string): Rng {
  let a = typeof seed === "number" ? seed >>> 0 : hashString(seed);
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const r = (rng?: Rng) => (rng ?? source)();

/** Integer in [min, max] (inclusive). */
export function rollRange(min: number, max: number, rng?: Rng): number {
  if (max < min) [min, max] = [max, min];
  return min + Math.floor(r(rng) * (max - min + 1));
}

/** Roll one die with `n` sides (1..n). */
export function d(n: number, rng?: Rng): number {
  return rollRange(1, Math.max(1, n), rng);
}

/** Sum of `count` dice with `sides` sides. */
export function dice(count: number, sides: number, rng?: Rng): number {
  let s = 0;
  for (let i = 0; i < count; i++) s += d(sides, rng);
  return s;
}

/** true with probability `p` (0..1). */
export function chance(p: number, rng?: Rng): boolean {
  return r(rng) < p;
}

export function pick<T>(arr: readonly T[], rng?: Rng): T {
  if (!arr.length) throw new Error("pick() from an empty list");
  return arr[Math.floor(r(rng) * arr.length)];
}

/** Pick, avoiding `avoid` when the list has anything else to offer (used for rerolls). */
export function pickOther<T>(arr: readonly T[], avoid: T | undefined, rng?: Rng): T {
  if (arr.length < 2 || avoid === undefined) return pick(arr, rng);
  for (let i = 0; i < 8; i++) {
    const v = pick(arr, rng);
    if (v !== avoid) return v;
  }
  return arr.find((x) => x !== avoid) ?? arr[0];
}

export type Weighted<T> = readonly [T, number];

export function pickWeighted<T>(items: readonly Weighted<T>[], rng?: Rng): T {
  const total = items.reduce((s, [, w]) => s + Math.max(0, w), 0);
  if (total <= 0) return pick(items, rng)[0];
  let x = r(rng) * total;
  for (const [v, w] of items) {
    x -= Math.max(0, w);
    if (x < 0) return v;
  }
  return items[items.length - 1][0];
}

/** Fisher–Yates; returns a new array. */
export function shuffle<T>(arr: readonly T[], rng?: Rng): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r(rng) * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** `n` distinct entries (fewer if the list is shorter). */
export function pickN<T>(arr: readonly T[], n: number, rng?: Rng): T[] {
  return shuffle(arr, rng).slice(0, Math.max(0, n));
}

export const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

/** Replace `{key}` placeholders; values may be strings or thunks (evaluated per occurrence). */
export function fill(template: string, vars: Record<string, string | (() => string)>): string {
  return template.replace(/\{(\w+)\}/g, (m, k: string) => {
    const v = vars[k];
    if (v === undefined) return m;
    return typeof v === "function" ? v() : v;
  });
}

export function uid(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

/** "+3" / "−1" style modifier text (ASCII minus so it also works inside dice formulas). */
export const signed = (n: number) => (n >= 0 ? `+${n}` : `${n}`);

/** Dice formula "XdY+Z" with the modifier omitted when 0. */
export const formula = (count: number, sides: number, mod = 0) =>
  `${count}d${sides}${mod === 0 ? "" : signed(mod)}`;
