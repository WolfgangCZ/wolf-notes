/**
 * Town / village generator for the DM (not for players or combat): size, ruler, atmosphere, economy,
 * numbered places (shown on a sketch map, see ./town-map.ts), notable people and trouble.
 * Content: public/gen/<setting>/towns/*.json.
 */
import { getPack } from "./npc";
import { getRuntime } from "./runtime";
import { chance, pick, pickWeighted, rollRange, uid, type Rng } from "./random";
import { townMapSvg, type TownMapSpec } from "./town-map";
import type { GenSetting } from "./types";

interface SizeDef {
  id: string;
  label: string;
  pop: [number, number];
  houses: [number, number];
  walls: number;
  castle: number;
  monastery: number;
  river: number;
  places: [number, number];
  village?: boolean;
  mining?: boolean;
  weight: number;
}
interface TextDef {
  text: string;
  sizes?: string[];
}
interface PlaceDef {
  kind: string;
  label: string;
  where: string;
  texts: string[];
  sizes?: string[];
  name?: string;
  weight?: number;
  unique?: boolean;
}
interface PersonDef {
  role: string;
  origin: string;
  gender: "m" | "f" | "any";
  sizes?: string[];
}

export interface TownPlace {
  n: number;
  kind: string;
  label: string;
  /** Own name (tavern / shop) or "". */
  name: string;
  text: string;
  where: string;
}
export interface TownPerson {
  role: string;
  name: string;
}
export interface Town {
  id: string;
  setting: GenSetting;
  createdAt: string;
  seed: number;
  name: string;
  size: string;
  sizeLabel: string;
  population: number;
  village: boolean;
  houses: number;
  features: { walls: boolean; castle: boolean; monastery: boolean; river: boolean; mining: boolean };
  lord: string;
  character: string;
  economy: string;
  places: TownPlace[];
  people: TownPerson[];
  problems: string[];
  notes?: string;
}

export type TownField = "name" | "lord" | "character" | "economy" | "places" | "people" | "problems" | "map";
export const TOWN_FIELDS: TownField[] = ["name", "lord", "character", "economy", "places", "people", "problems", "map"];

export interface TownOptions {
  setting: GenSetting;
  size?: string;
  river?: "any" | "yes" | "no";
  rng?: Rng;
}

function tables(setting: GenSetting) {
  const d = getRuntime(setting).data;
  return {
    sizes: d.r<SizeDef>("towns.sizes"),
    lords: d.r<TextDef>("towns.lords"),
    character: d.r<TextDef>("towns.character"),
    economy: d.r<TextDef>("towns.economy"),
    places: d.r<PlaceDef>("towns.places"),
    people: d.r<PersonDef>("towns.people"),
    problems: d.s("towns.problems"),
  };
}

export const townSizesFor = (setting: GenSetting) => tables(setting).sizes.map((s) => ({ id: s.id, label: s.label }));

const forSize = <T extends { sizes?: string[] }>(list: T[], size: string) => {
  const ok = list.filter((x) => !x.sizes?.length || x.sizes.includes(size));
  return ok.length ? ok : list;
};

function personName(setting: GenSetting, origin: string, g: "m" | "f"): string {
  const pack = getPack(setting);
  const o = origin === "any" || !pack.origins.some((x) => x.id === origin) ? pick(pack.origins).id : origin;
  return pack.makeName(o, g);
}

function fillLord(setting: GenSetting, text: string): string {
  const hi = setting === "bohemia" ? "panstvo" : "human";
  const lo = setting === "bohemia" ? "rytirstvo" : "human";
  return text
    .replace(/\{lord\}/g, () => personName(setting, hi, "m"))
    .replace(/\{lady\}/g, () => personName(setting, hi, "f"))
    .replace(/\{knight\}/g, () => personName(setting, lo, "m"))
    .replace(/\{abbot\}/g, () => personName(setting, setting === "bohemia" ? "duchovenstvo" : "human", "m"));
}

const pickText = (list: TextDef[], size: string, avoid?: string, rng?: Rng) => {
  const src = forSize(list, size);
  if (!src.length) return "—";
  for (let i = 0; i < 6; i++) {
    const t = pick(src, rng).text;
    if (t !== avoid) return t;
  }
  return pick(src, rng).text;
};

function makePlaces(setting: GenSetting, size: SizeDef, f: Town["features"], rng?: Rng): TownPlace[] {
  const t = tables(setting);
  const rt = getRuntime(setting);
  const all = forSize(t.places, size.id).filter((p) => {
    if (p.kind === "castle") return f.castle;
    if (p.kind === "monastery") return f.monastery;
    if (p.kind === "gate") return f.walls;
    if (p.kind === "mine") return f.mining;
    if (p.where === "river" && p.kind !== "mill") return f.river;
    return true;
  });
  const count = rollRange(size.places[0], size.places[1], rng);
  const chosen: PlaceDef[] = [];
  // "must have" places (weight ≥ 50: square / green, church, castle, monastery, mine)
  for (const p of all.filter((x) => (x.weight ?? 1) >= 50)) chosen.push(p);
  let guard = 0;
  while (chosen.length < count && guard++ < 200) {
    const pool = all.filter((p) => (p.weight ?? 1) < 50 && ((p.unique === false && !size.village) || !chosen.includes(p)));
    if (!pool.length) break;
    chosen.push(pickWeighted(pool.map((p) => [p, p.weight ?? 1] as const), rng));
  }
  const order = ["square", "green", "townhall", "rychta", "church", "castle", "monastery"];
  chosen.sort((a, b) => (order.indexOf(a.kind) + 1 || 99) - (order.indexOf(b.kind) + 1 || 99));
  return chosen.map((p, i) => {
    let name = "";
    if (p.name === "tavern") name = rt.innName();
    else if (p.name?.startsWith("shop:")) name = rt.shopName(p.name.slice(5));
    return { n: i + 1, kind: p.kind, label: p.label, name, text: pick(p.texts, rng), where: p.where === "river" && !f.river ? "edge" : p.where };
  });
}

function makePeople(setting: GenSetting, size: string, rng?: Rng): TownPerson[] {
  const defs = forSize(tables(setting).people, size);
  const n = Math.min(defs.length, size === "ves" || size === "hamlet" ? 3 : 4);
  const picked = [...defs].sort(() => (rng ?? Math.random)() - 0.5).slice(0, n);
  return picked.map((p) => {
    const g: "m" | "f" = p.gender === "any" ? (chance(0.5, rng) ? "m" : "f") : p.gender;
    const [m, fem] = p.role.split("/");
    return { role: g === "f" && fem ? fem : m, name: personName(setting, p.origin, g) };
  });
}

function makeProblems(setting: GenSetting, rng?: Rng): string[] {
  const list = tables(setting).problems;
  return [...list].sort(() => (rng ?? Math.random)() - 0.5).slice(0, 3);
}

export function generateTown(opts: TownOptions): Town {
  const { setting, rng } = opts;
  const t = tables(setting);
  const size = opts.size && opts.size !== "any" ? (t.sizes.find((s) => s.id === opts.size) ?? t.sizes[0]) : pickWeighted(t.sizes.map((s) => [s, s.weight] as const), rng);
  const features = {
    walls: chance(size.walls, rng),
    castle: chance(size.castle, rng),
    monastery: chance(size.monastery, rng),
    river: opts.river === "yes" ? true : opts.river === "no" ? false : chance(size.river, rng),
    mining: !!size.mining,
  };
  const rt = getRuntime(setting);
  return {
    id: uid(),
    setting,
    createdAt: new Date().toISOString(),
    seed: Math.floor((rng ?? Math.random)() * 1e9),
    name: size.village ? rt.villageName() : rt.townName(true),
    size: size.id,
    sizeLabel: size.label,
    population: Math.round(rollRange(size.pop[0], size.pop[1], rng) / 10) * 10,
    village: !!size.village,
    houses: rollRange(size.houses[0], size.houses[1], rng),
    features,
    lord: fillLord(setting, pickText(t.lords, size.id, undefined, rng)),
    character: pickText(t.character, size.id, undefined, rng),
    economy: pickText(t.economy, size.id, undefined, rng),
    places: makePlaces(setting, size, features, rng),
    people: makePeople(setting, size.id, rng),
    problems: makeProblems(setting, rng),
  };
}

export function rerollTownField(town: Town, field: TownField, rng?: Rng): Town {
  const t = tables(town.setting);
  const size = t.sizes.find((s) => s.id === town.size) ?? t.sizes[0];
  const rt = getRuntime(town.setting);
  switch (field) {
    case "name":
      return { ...town, name: town.village ? rt.villageName() : rt.townName(true) };
    case "lord":
      return { ...town, lord: fillLord(town.setting, pickText(t.lords, town.size, undefined, rng)) };
    case "character":
      return { ...town, character: pickText(t.character, town.size, town.character, rng) };
    case "economy":
      return { ...town, economy: pickText(t.economy, town.size, town.economy, rng) };
    case "places":
      return { ...town, places: makePlaces(town.setting, size, town.features, rng) };
    case "people":
      return { ...town, people: makePeople(town.setting, town.size, rng) };
    case "problems":
      return { ...town, problems: makeProblems(town.setting, rng) };
    case "map":
      return { ...town, seed: Math.floor((rng ?? Math.random)() * 1e9) };
  }
}

export function rerollTownUnlocked(town: Town, locked: ReadonlySet<TownField>, rng?: Rng): Town {
  let next = town;
  for (const f of TOWN_FIELDS) if (!locked.has(f)) next = rerollTownField(next, f, rng);
  return next;
}

export function townMap(town: Town): string {
  const spec: TownMapSpec = {
    seed: town.seed,
    village: town.village,
    houses: town.houses,
    ...town.features,
    places: town.places.map((p) => ({ n: p.n, where: p.where, kind: p.kind })),
    north: town.setting === "bohemia" ? "S" : "N",
  };
  return townMapSvg(spec);
}

/** "Krčma U Zlatého kohouta" / "Tavern: The Gilded Goose". */
export const placeTitle = (p: TownPlace, setting: GenSetting) => (p.name ? (setting === "bohemia" ? p.name : `${p.label}: ${p.name}`) : p.label);
