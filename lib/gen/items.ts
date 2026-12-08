/**
 * Item generator / creator. Content lives in public/gen/<setting>/items/*.json:
 *  - categories (id, label, weight), types (noun, gender, category, base price, materials, stats, tags),
 *  - materials (adjective in 3 genders "{ocelový|ocelová|ocelové}"), qualities, properties (rule effects),
 *  - looks and histories (sentences; "{m|f|n}" alternations agree with the item's gender).
 * Bohemia has no magic: properties are mundane (bleeding, balance, looks that help Persuasion /
 * Intimidation…). Fantasy adds "magic" properties. Prices: groše (Bohemia) / gold pieces (fantasy).
 */
import { getRuntime } from "./runtime";
import { cap, chance, pick, pickWeighted, uid, type Rng } from "./random";
import type { GenSetting } from "./types";

export type ItemGender = "m" | "f" | "n";
export type PropertyTone = "good" | "bad" | "social" | "magic";

interface CategoryDef {
  id: string;
  label: string;
  weight: number;
}
interface TypeDef {
  name: string;
  g: ItemGender;
  cat: string;
  price: number;
  materials: string[];
  stats?: string;
  weight?: number;
  tags?: string[];
}
interface MaterialDef {
  id: string;
  adj: string;
  label: string;
  priceMult: number;
}
interface QualityDef {
  id: string;
  adj?: string;
  label: string;
  priceMult: number;
  weight: number;
  tone: "good" | "bad" | "neutral";
  /** Weapons: craftsmanship bonus to attack and damage rolls (−1 … +3). */
  bonus?: number;
}
/** Rule effect of a property on a character sheet (see lib/character.ts `Mod`). */
export interface PropertyMod {
  on: string;
  v: string;
  when?: string;
}

interface PropertyDef {
  name: string;
  text: string;
  tone: PropertyTone;
  priceMult: number;
  mods?: PropertyMod[];
  cats?: string[];
  tags?: string[];
  qualities?: string[];
}
interface TextDef {
  text: string;
  cats?: string[];
}

export interface ItemProperty {
  name: string;
  text: string;
  tone: PropertyTone;
  /** Modifiers it gives on a character sheet. */
  mods?: PropertyMod[];
}

export interface Item {
  id: string;
  setting: GenSetting;
  createdAt: string;
  name: string;
  /** true once the user typed their own name (rerolls then keep it). */
  customName?: boolean;
  category: string;
  categoryLabel: string;
  /** Base noun ("dýka"). */
  type: string;
  gender: ItemGender;
  material: string;
  materialLabel: string;
  quality: string;
  qualityLabel: string;
  property: ItemProperty | null;
  look: string;
  history: string;
  stats: string;
  /** In groše (Bohemia) / gold pieces (fantasy). */
  value: number;
  /** kg (Bohemia) / lb (fantasy). */
  weight: number | null;
  /** Weapons: craftsmanship bonus to attack and damage rolls (from the quality, −1 … +3). */
  bonus?: number;
  notes?: string;
}

export type ItemField = "type" | "material" | "quality" | "property" | "look" | "history";
export const ITEM_FIELDS: ItemField[] = ["type", "material", "quality", "property", "look", "history"];

export interface ItemOptions {
  setting: GenSetting;
  /** category id or "any" */
  category?: string;
  /** quality id or "any" */
  quality?: string;
  /** "any" | "none" | a tone: what kind of special property to prefer */
  property?: "any" | "none" | PropertyTone;
  rng?: Rng;
}

// ------------------------------------------------------------------ data access

function tables(setting: GenSetting) {
  const d = getRuntime(setting).data;
  return {
    categories: d.r<CategoryDef>("items.categories"),
    types: d.r<TypeDef>("items.types"),
    materials: d.r<MaterialDef>("items.materials"),
    qualities: d.r<QualityDef>("items.qualities"),
    properties: d.r<PropertyDef>("items.properties"),
    looks: d.r<TextDef>("items.looks"),
    histories: d.r<TextDef>("items.histories"),
  };
}

export const itemCategoriesFor = (setting: GenSetting) => tables(setting).categories.map((c) => ({ id: c.id, label: c.label }));
export const itemQualitiesFor = (setting: GenSetting) => tables(setting).qualities.map((q) => ({ id: q.id, label: q.label }));
export const itemMaterialsFor = (setting: GenSetting, item: Item) => {
  const t = tables(setting);
  const type = t.types.find((x) => x.name === item.type);
  const ids = type?.materials ?? t.materials.map((m) => m.id);
  return t.materials.filter((m) => ids.includes(m.id)).map((m) => ({ id: m.id, label: m.label }));
};

/** "{ocelový|ocelová|ocelové}" → the form for the gender (two forms: neuter uses the first). */
export function agree(text: string, g: ItemGender): string {
  return text.replace(/\{([^{}]*\|[^{}]*)\}/g, (_m, inner: string) => {
    const parts = inner.split("|");
    const idx = g === "m" ? 0 : g === "f" ? 1 : parts.length > 2 ? 2 : 0;
    return parts[idx] ?? parts[0];
  });
}

const fits = (def: { cats?: string[] }, cat: string) => !def.cats?.length || def.cats.includes(cat);

// ------------------------------------------------------------------ pieces

const propOf = (p: PropertyDef): ItemProperty => ({ name: p.name, text: p.text, tone: p.tone, ...(p.mods?.length ? { mods: p.mods } : {}) });

function propertyFor(t: ReturnType<typeof tables>, type: TypeDef, quality: QualityDef, want: ItemOptions["property"], avoid?: string, rng?: Rng): PropertyDef | null {
  if (want === "none") return null;
  const ok = t.properties.filter(
    (p) =>
      p.name !== avoid &&
      fits(p, type.cat) &&
      (!p.tags?.length || p.tags.some((x) => type.tags?.includes(x))) &&
      (!p.qualities?.length || p.qualities.includes(quality.id)),
  );
  if (!ok.length) return null;
  if (want && want !== "any") {
    const same = ok.filter((p) => p.tone === want);
    return same.length ? pick(same, rng) : null;
  }
  // how likely an item is special at all depends on its quality
  const p = quality.tone === "good" ? 0.7 : quality.tone === "bad" ? 0.5 : 0.35;
  if (!avoid && !chance(p, rng)) return null;
  const weighted = ok.map((x) => {
    let w = 1;
    if (quality.tone === "bad") w = x.tone === "bad" ? 4 : x.tone === "social" ? 2 : 0.3;
    else if (quality.tone === "good") w = x.tone === "bad" ? 0.2 : x.tone === "magic" ? 0.6 : 2;
    else w = x.tone === "magic" ? 0.4 : 1;
    return [x, w] as const;
  });
  return pickWeighted(weighted, rng);
}

function textFor(list: TextDef[], cat: string, g: ItemGender, avoid?: string, rng?: Rng): string {
  const ok = list.filter((x) => fits(x, cat));
  const src = ok.length ? ok : list;
  if (!src.length) return "—";
  for (let i = 0; i < 6; i++) {
    const v = agree(pick(src, rng).text, g);
    if (v !== avoid) return v;
  }
  return agree(pick(src, rng).text, g);
}

function priceOf(type: TypeDef | undefined, m: MaterialDef | undefined, q: QualityDef | undefined, p: { priceMult: number } | null | undefined): number {
  const v = (type?.price ?? 1) * (m?.priceMult ?? 1) * (q?.priceMult ?? 1) * (p?.priceMult ?? 1);
  return v >= 10 ? Math.round(v) : Math.round(v * 10) / 10;
}

/** Name from quality + material + noun: "Mistrovská ocelová dýka". */
function autoName(setting: GenSetting, type: string, g: ItemGender, m: MaterialDef | undefined, q: QualityDef | undefined): string {
  const words = [q?.adj ? agree(q.adj, g) : "", m ? agree(m.adj, g) : "", type].filter(Boolean);
  // English: "fine silk cloak"; Czech: same order works ("kvalitní hedvábná suknice")
  return cap(words.join(" ")) || (setting === "bohemia" ? "Předmět" : "Item");
}

/** Recompute derived fields (name unless custom, value) after a change. */
function finish(item: Item): Item {
  const t = tables(item.setting);
  const type = t.types.find((x) => x.name === item.type);
  const m = t.materials.find((x) => x.id === item.material);
  const q = t.qualities.find((x) => x.id === item.quality);
  const prop = item.property ? t.properties.find((p) => p.name === item.property!.name) : null;
  return {
    ...item,
    name: item.customName ? item.name : autoName(item.setting, item.type, item.gender, m, q),
    value: priceOf(type, m, q, prop ?? (item.property ? { priceMult: 1 } : null)),
    bonus: item.category === "weapon" ? (q?.bonus ?? 0) : 0,
  };
}

// ------------------------------------------------------------------ public API

export function generateItem(opts: ItemOptions): Item {
  const { setting, rng } = opts;
  const t = tables(setting);
  const cats = t.categories.filter((c) => t.types.some((x) => x.cat === c.id));
  const cat =
    opts.category && opts.category !== "any" ? (cats.find((c) => c.id === opts.category) ?? pick(cats, rng)) : pickWeighted(cats.map((c) => [c, c.weight] as const), rng);
  const type = pick(t.types.filter((x) => x.cat === cat.id), rng);
  const mats = t.materials.filter((m) => type.materials.includes(m.id));
  const m = mats.length ? pick(mats, rng) : undefined;
  const q =
    opts.quality && opts.quality !== "any"
      ? (t.qualities.find((x) => x.id === opts.quality) ?? t.qualities[0])
      : pickWeighted(t.qualities.map((x) => [x, x.weight] as const), rng);
  const prop = propertyFor(t, type, q, opts.property ?? "any", undefined, rng);
  return finish({
    id: uid(),
    setting,
    createdAt: new Date().toISOString(),
    name: "",
    category: cat.id,
    categoryLabel: cat.label,
    type: type.name,
    gender: type.g,
    material: m?.id ?? "",
    materialLabel: m?.label ?? "—",
    quality: q.id,
    qualityLabel: q.label,
    property: prop ? propOf(prop) : null,
    look: textFor(t.looks, cat.id, type.g, undefined, rng),
    history: textFor(t.histories, cat.id, type.g, undefined, rng),
    stats: type.stats ?? "",
    value: 0,
    weight: type.weight ?? null,
  });
}

export function rerollItemField(item: Item, field: ItemField, opts: Omit<ItemOptions, "setting"> = {}): Item {
  const t = tables(item.setting);
  const rng = opts.rng;
  const type = t.types.find((x) => x.name === item.type);
  const q = t.qualities.find((x) => x.id === item.quality) ?? t.qualities[0];
  switch (field) {
    case "type": {
      const pool = t.types.filter((x) => x.cat === item.category && x.name !== item.type);
      if (!pool.length) return item;
      const nt = pick(pool, rng);
      const mats = t.materials.filter((m) => nt.materials.includes(m.id));
      const m = mats.find((x) => x.id === item.material) ?? (mats.length ? pick(mats, rng) : undefined);
      // keep the property only when it still fits the new type
      const keep =
        item.property && t.properties.some((p) => p.name === item.property!.name && fits(p, nt.cat) && (!p.tags?.length || p.tags.some((x) => nt.tags?.includes(x))));
      return finish({
        ...item,
        type: nt.name,
        gender: nt.g,
        material: m?.id ?? "",
        materialLabel: m?.label ?? "—",
        stats: nt.stats ?? "",
        weight: nt.weight ?? null,
        property: keep ? item.property : null,
      });
    }
    case "material": {
      const mats = t.materials.filter((m) => (type?.materials ?? []).includes(m.id) && m.id !== item.material);
      if (!mats.length) return item;
      const m = pick(mats, rng);
      return finish({ ...item, material: m.id, materialLabel: m.label });
    }
    case "quality": {
      const others = t.qualities.filter((x) => x.id !== item.quality);
      const nq = pickWeighted(others.map((x) => [x, x.weight] as const), rng);
      return finish({ ...item, quality: nq.id, qualityLabel: nq.label });
    }
    case "property": {
      if (!type) return item;
      const p = propertyFor(t, type, q, opts.property && opts.property !== "none" ? opts.property : "any", item.property?.name ?? "\u0000", rng);
      return finish({ ...item, property: p ? propOf(p) : item.property });
    }
    case "look":
      return { ...item, look: textFor(t.looks, item.category, item.gender, item.look, rng) };
    case "history":
      return { ...item, history: textFor(t.histories, item.category, item.gender, item.history, rng) };
  }
}

export function rerollItemUnlocked(item: Item, locked: ReadonlySet<ItemField>, opts: Omit<ItemOptions, "setting"> = {}): Item {
  let next = item;
  for (const f of ITEM_FIELDS) if (!locked.has(f)) next = rerollItemField(next, f, opts);
  return next;
}

/** Manual edits. */
export function setItemMaterial(item: Item, materialId: string): Item {
  const m = tables(item.setting).materials.find((x) => x.id === materialId);
  return m ? finish({ ...item, material: m.id, materialLabel: m.label }) : item;
}
export function setItemQuality(item: Item, qualityId: string): Item {
  const q = tables(item.setting).qualities.find((x) => x.id === qualityId);
  return q ? finish({ ...item, quality: q.id, qualityLabel: q.label }) : item;
}
export function renameItem(item: Item, name: string): Item {
  return { ...item, name, customName: true };
}

// ------------------------------------------------------------------ display

/** "+2 k útoku a zranění" for weapons with a craftsmanship bonus, else "". */
export function craftBonusText(item: Item): string {
  const b = item.bonus ?? 0;
  if (!b || item.category !== "weapon") return "";
  const n = b > 0 ? `+${b}` : `−${-b}`;
  return item.setting === "bohemia" ? `${n} k útoku a zranění (zpracování)` : `${n} to attack and damage (craftsmanship)`;
}

/** 75 → "1 kopa 15 grošů"; 0.5 → "6 haléřů" (Bohemia); gold / silver / copper for fantasy. */
export function formatValue(setting: GenSetting, v: number): string {
  if (setting === "fantasy") {
    if (v >= 1) return `${Math.round(v * 10) / 10} gp`.replace(".0 ", " ");
    if (v >= 0.1) return `${Math.round(v * 10)} sp`;
    return `${Math.max(1, Math.round(v * 100))} cp`;
  }
  const czPlural = (n: number, forms: [string, string, string]) => (n === 1 ? forms[0] : n >= 2 && n <= 4 ? forms[1] : forms[2]);
  if (v < 1) {
    const h = Math.max(1, Math.round(v * 12));
    return `${h} ${czPlural(h, ["haléř", "haléře", "haléřů"])}`;
  }
  const g = Math.round(v);
  const kopy = Math.floor(g / 60);
  const rest = g % 60;
  const gs = rest ? `${rest} ${czPlural(rest, ["groš", "groše", "grošů"])}` : "";
  if (!kopy) return gs;
  return [`${kopy} ${czPlural(kopy, ["kopa", "kopy", "kop"])}`, gs].filter(Boolean).join(" ");
}

export const formatWeight = (setting: GenSetting, w: number | null) => (w === null ? "" : setting === "fantasy" ? `${w} lb` : `${String(w).replace(".", ",")} kg`);
