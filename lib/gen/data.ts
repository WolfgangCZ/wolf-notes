/**
 * Runtime loader for the generator content in public/gen/<setting>/*.json.
 *
 * Each setting has a manifest `public/gen/<setting>/index.json` listing its table files:
 *   { "files": [{ "id": "npc.appearance", "file": "npc/appearance.json", "schema": "strings" }, ...] }
 * Every table file is `{ "$doc": "...", "items": [...] }`. Schemas:
 *   - "strings":  items are strings, or { "text": "...", "weight": 2 }        → string[]
 *   - "lists":    items are { "key": "m", "values": ["...", ...] }            → Record<key, string[]>
 *   - "records":  items are objects; the manifest's `fields` describe them     → object[]
 *                 (a bare string is accepted as { "text": "..." } when the table has a text field).
 * User edits may be sloppy: strings are trimmed, empty items skipped, unknown keys ignored and a
 * malformed item is skipped with a console.warn instead of breaking generation. `weight` (on strings
 * and on records that don't define their own weight field) repeats an item to make it more likely.
 */
import type { GenSetting } from "./types";

export type Schema = "strings" | "lists" | "records";
/** "string" | "string?" | "number" | "string[]" | "enum:a|b" | "enum[]:a|b" | "enum?:a|b" | "object" | "ages" | "dice" | { type: "object[]", fields } */
export type FieldSpec = string | { type: string; fields?: Record<string, FieldSpec> };

export interface ManifestFile {
  id: string;
  file: string;
  schema: Schema;
  fields?: Record<string, FieldSpec>;
  /** Extra {placeholders} allowed in this table (besides {name}, fillers, ...). */
  placeholders?: string[];
}

export interface Manifest {
  setting: string;
  files: ManifestFile[];
}

type Table =
  | { schema: "strings"; items: string[] }
  | { schema: "lists"; lists: Record<string, string[]> }
  | { schema: "records"; items: Record<string, unknown>[] };

export class GenDataError extends Error {
  constructor(
    message: string,
    readonly file: string,
  ) {
    super(`${file}: ${message}`);
    this.name = "GenDataError";
  }
}

const DASH = "—";

// ------------------------------------------------------------------ normalization

interface ParsedSpec {
  type: string;
  optional: boolean;
  values?: string[];
  fields?: Record<string, FieldSpec>;
}

export function parseSpec(spec: FieldSpec): ParsedSpec {
  if (typeof spec !== "string") {
    const p = parseSpec(spec.type);
    return { ...p, fields: spec.fields };
  }
  const m = spec.match(/^([a-z]+(?:\[\])?)(\?)?(?::(.*))?$/i);
  if (!m) return { type: "string", optional: true };
  return { type: m[1], optional: !!m[2], values: m[3]?.split("|").map((s) => s.trim()) };
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const AGE_KEYS = ["young", "adult", "middle", "old", "venerable"];

/** Normalize one value; returns undefined when it is missing/invalid (the caller decides what that means). */
function normValue(spec: ParsedSpec, v: unknown, warn: (msg: string) => void, where: string): unknown {
  if (v === undefined || v === null) return undefined;
  const str = (x: unknown) => (typeof x === "string" ? x.trim() : typeof x === "number" ? String(x) : undefined);
  switch (spec.type) {
    case "string": {
      const s = str(v);
      return s ? s : undefined;
    }
    case "dice": {
      const s = str(v)?.replace(/\s+/g, "");
      return s ? s : undefined;
    }
    case "number": {
      const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
      return Number.isFinite(n) ? n : undefined;
    }
    case "boolean":
      return typeof v === "boolean" ? v : undefined;
    case "enum": {
      const s = str(v);
      return s && (!spec.values || spec.values.includes(s)) ? s : undefined;
    }
    case "string[]":
    case "enum[]":
    case "number[]": {
      const arr = Array.isArray(v) ? v : [v];
      const inner: ParsedSpec = { type: spec.type.slice(0, -2), optional: true, values: spec.values };
      const out: unknown[] = [];
      arr.forEach((x, i) => {
        const n = normValue(inner, x, warn, `${where}[${i}]`);
        if (n === undefined) {
          if (x !== "" && x !== null) warn(`${where}[${i}]: ignored invalid value ${JSON.stringify(x)}`);
        } else out.push(n);
      });
      return out.length ? out : undefined;
    }
    case "object":
      return isObj(v) ? v : undefined;
    case "ages": {
      if (!isObj(v)) return undefined;
      const out: Record<string, [number, number]> = {};
      for (const k of AGE_KEYS) {
        const r = v[k];
        if (!Array.isArray(r) || r.length !== 2 || !r.every((x) => typeof x === "number" && Number.isFinite(x))) return undefined;
        out[k] = [Math.min(r[0], r[1]), Math.max(r[0], r[1])];
      }
      return out;
    }
    case "object[]": {
      if (!Array.isArray(v)) return undefined;
      const out = v
        .map((x, i) => (isObj(x) ? normRecord(spec.fields ?? {}, x, warn, `${where}[${i}]`) : undefined))
        .filter((x): x is Record<string, unknown> => !!x);
      return out.length ? out : undefined;
    }
    default:
      return v;
  }
}

function normRecord(fields: Record<string, FieldSpec>, item: Record<string, unknown>, warn: (msg: string) => void, where: string) {
  const out: Record<string, unknown> = {};
  for (const [key, raw] of Object.entries(fields)) {
    const spec = parseSpec(raw);
    const v = normValue(spec, item[key], warn, `${where}.${key}`);
    if (v === undefined) {
      if (!spec.optional) {
        warn(`${where}: missing or invalid "${key}" – item skipped`);
        return undefined;
      }
      if (item[key] !== undefined && item[key] !== "" && item[key] !== null) warn(`${where}.${key}: invalid value ignored`);
      continue;
    }
    out[key] = v;
  }
  return out;
}

/** How many times an item is repeated for weighted picks (weight 0 = disabled). */
function repeats(w: unknown): number {
  if (w === undefined) return 1;
  const n = typeof w === "number" ? w : Number(w);
  if (!Number.isFinite(n) || n < 0) return 1;
  return Math.min(20, Math.round(n));
}

/** Normalize a table file according to its manifest entry. Throws only when the file shape is unusable. */
export function normalizeTable(entry: ManifestFile, json: unknown, warn: (msg: string) => void): Table {
  const items = isObj(json) ? json.items : Array.isArray(json) ? json : undefined;
  if (items === undefined) throw new GenDataError('expected { "items": [...] }', entry.file);
  if (entry.schema === "lists") {
    const lists: Record<string, string[]> = {};
    const add = (key: string, values: unknown, where: string) => {
      const vals = normValue({ type: "string[]", optional: true }, values, warn, where) as string[] | undefined;
      if (vals) lists[key] = [...(lists[key] ?? []), ...vals];
    };
    if (Array.isArray(items)) {
      items.forEach((it, i) => {
        const key = isObj(it) && typeof it.key === "string" ? it.key.trim() : "";
        if (!key) return warn(`${entry.file} item ${i}: missing "key" – skipped`);
        add(key, it.values, `${entry.file} item ${i}`);
      });
    } else if (isObj(items)) for (const [k, v] of Object.entries(items)) add(k.trim(), v, `${entry.file} ${k}`);
    else throw new GenDataError('"items" must be an array', entry.file);
    return { schema: "lists", lists };
  }
  if (!Array.isArray(items)) throw new GenDataError('"items" must be an array', entry.file);
  if (entry.schema === "strings") {
    const out: string[] = [];
    items.forEach((it, i) => {
      const text = typeof it === "string" ? it.trim() : isObj(it) && typeof it.text === "string" ? it.text.trim() : "";
      if (!text) {
        if (it !== "") warn(`${entry.file} item ${i}: not a string – skipped`);
        return;
      }
      for (let k = repeats(isObj(it) ? it.weight : undefined); k > 0; k--) out.push(text);
    });
    return { schema: "strings", items: out };
  }
  const fields = entry.fields ?? {};
  const ownWeight = "weight" in fields;
  const out: Record<string, unknown>[] = [];
  items.forEach((it, i) => {
    const obj = typeof it === "string" && "text" in fields ? { text: it } : it;
    if (!isObj(obj)) return warn(`${entry.file} item ${i}: not an object – skipped`);
    const rec = normRecord(fields, obj, warn, `${entry.file} item ${i}`);
    if (!rec) return;
    for (let k = ownWeight ? 1 : repeats(obj.weight); k > 0; k--) out.push(rec);
  });
  return { schema: "records", items: out };
}

// ------------------------------------------------------------------ data access

export class GenData {
  readonly warnings: string[] = [];
  private missing = new Set<string>();

  constructor(
    readonly setting: GenSetting,
    private tables: Map<string, Table>,
  ) {}

  private get(id: string, schema: Schema): Table | undefined {
    const t = this.tables.get(id);
    if (!t || t.schema !== schema) {
      if (!this.missing.has(id)) {
        this.missing.add(id);
        console.warn(`[gen] table "${id}" (${schema}) is missing in public/gen/${this.setting}/index.json`);
      }
      return undefined;
    }
    return t;
  }

  /** Strings table (never empty: falls back to ["—"]). */
  s(id: string): string[] {
    const t = this.get(id, "strings");
    return t && t.schema === "strings" && t.items.length ? t.items : [DASH];
  }

  /** All lists of a "lists" table. */
  lists(id: string): Record<string, string[]> {
    const t = this.get(id, "lists");
    return t && t.schema === "lists" ? t.lists : {};
  }

  /** One list (never empty: falls back to ["—"]). */
  l(id: string, key: string): string[] {
    const v = this.lists(id)[key];
    return v?.length ? v : [DASH];
  }

  /** One list, possibly empty. */
  lOpt(id: string, key: string): string[] {
    return this.lists(id)[key] ?? [];
  }

  /** Records; when empty and a fallback is given, [fallback]. */
  r<T>(id: string, fallback?: T): T[] {
    const t = this.get(id, "records");
    const items = (t && t.schema === "records" ? t.items : []) as T[];
    return items.length || fallback === undefined ? items : [fallback];
  }

  has(id: string): boolean {
    return this.tables.has(id);
  }
}

// ------------------------------------------------------------------ helpers for the data packs

export const nonEmpty = (xs: string[] | undefined): string[] => (xs?.length ? xs : [DASH]);
export const pairsOf = (xs: { m: string; f: string }[]): [string, string][] => xs.map((x) => [x.m, x.f]);
export function groupBy<T, K extends string | number, V>(xs: T[], key: (x: T) => K, val: (x: T) => V): Record<K, V[]> {
  const out = {} as Record<K, V[]>;
  for (const x of xs) (out[key(x)] ??= []).push(val(x));
  return out;
}

// ------------------------------------------------------------------ loading

export type JsonFetcher = (path: string) => Promise<unknown>;

/** Default fetcher: same-origin `/gen/...`, revalidated on every load so a new deploy is picked up. */
const httpFetcher: JsonFetcher = async (path) => {
  const res = await fetch(`/gen/${path}`, { cache: "no-cache" });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch (e) {
    throw new Error(`invalid JSON (${(e as Error).message})`);
  }
};

const cache = new Map<GenSetting, Promise<GenData>>();

async function fetchFile(fetcher: JsonFetcher, path: string): Promise<unknown> {
  try {
    return await fetcher(path);
  } catch (e) {
    throw new GenDataError((e as Error).message, path);
  }
}

/**
 * Load (and memoize per session) all tables of a setting. Rejects with a GenDataError naming the
 * file that could not be fetched / parsed; a failed load is not cached so it can be retried.
 */
export function loadGenData(setting: GenSetting, fetcher: JsonFetcher = httpFetcher): Promise<GenData> {
  const hit = cache.get(setting);
  if (hit) return hit;
  const p = (async () => {
    const manifestPath = `${setting}/index.json`;
    const manifest = (await fetchFile(fetcher, manifestPath)) as Manifest;
    if (!isObj(manifest) || !Array.isArray(manifest.files)) throw new GenDataError('expected { "files": [...] }', manifestPath);
    const entries = manifest.files.filter((f): f is ManifestFile => isObj(f) && typeof f.id === "string" && typeof f.file === "string");
    const warnings: string[] = [];
    const warn = (msg: string) => {
      warnings.push(msg);
      console.warn(`[gen] ${msg}`);
    };
    const tables = new Map<string, Table>();
    const jsons = await Promise.all(entries.map((e) => fetchFile(fetcher, `${setting}/${e.file}`)));
    entries.forEach((e, i) => {
      const schema: Schema = e.schema === "lists" || e.schema === "records" ? e.schema : "strings";
      tables.set(e.id, normalizeTable({ ...e, schema, file: `${setting}/${e.file}` }, jsons[i], warn));
    });
    const data = new GenData(setting, tables);
    data.warnings.push(...warnings);
    return data;
  })();
  cache.set(setting, p);
  p.catch(() => cache.delete(setting));
  return p;
}

/** Forget loaded data (e.g. for a "reload tables" button). */
export function clearGenDataCache(setting?: GenSetting) {
  if (setting) cache.delete(setting);
  else cache.clear();
}
