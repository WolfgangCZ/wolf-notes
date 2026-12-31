/**
 * Character sheets (table `characters`, see supabase/migrations/0007_characters.sql).
 *
 * The whole sheet is one JSON object (`CharacterData`). Saves send only the top-level keys that changed
 * (`patch_character` / `shared_character_patch` merge them), so the DM, the player (shared link) and the
 * combat tracker (HP) can edit different parts at the same time.
 *
 * Modifiers (`Mod`) come from equipped items and active features and change the offered rolls:
 *  - `on`:   what it changes – see MOD_TARGETS ("attack", "damage", "ac", "init", "save", "save.dex",
 *            "check", "check.cha", "skill.persuasion", "skill.<custom id>", "hpmax")
 *  - `v`:    "+2", "-1", "1d4", "+prof", "+wis", "adv" / "dis" (advantage / disadvantage), combinable
 *  - `when`: optional situation ("vs nobles") – then it is not added automatically but offered as a chip
 * Attack / damage modifiers of a weapon apply only to that weapon; from other items and features to all attacks.
 */
import { tr } from "./i18n";
import { formatValue, formatWeight, type Item } from "./gen/items";
import { ABILITY_KEYS, type AbilityKey } from "./gen/types";

export { ABILITY_KEYS };
export type { AbilityKey };

// ------------------------------------------------------------------ types

/** 0 = none, 1 = proficient, 2 = expertise (double proficiency). */
export type ProfLevel = 0 | 1 | 2;

export interface Mod {
  id: string;
  on: string;
  v: string;
  when?: string;
}

export type ItemKind = "weapon" | "armor" | "shield" | "gear";
export type WeaponAbility = "str" | "dex" | "finesse";

export interface SheetItem {
  id: string;
  name: string;
  qty: number;
  /** Worn / held / in use – only then its modifiers count. */
  equipped: boolean;
  kind: ItemKind;
  /** Description, rules text. */
  text: string;
  weapon?: { damage: string; damage2?: string; type: string; ability: WeaponAbility; prof: boolean; range?: string };
  /** Armor: base AC and the max DEX bonus (null = full DEX, 0 = none). */
  armor?: { base: number; dexMax: number | null };
  /** Shield: AC bonus. */
  shield?: number;
  mods: Mod[];
  value?: string;
  weight?: string;
}

export interface Feature {
  id: string;
  name: string;
  text: string;
  mods: Mod[];
  /** Switched off = its modifiers don't count (e.g. Rage, a temporary blessing). */
  active: boolean;
  /** Limited uses (per rest); null = unlimited. */
  uses: { max: number; used: number } | null;
  /** Gained at this level – below it the feature is shown greyed out and its effects don't count. */
  level?: number;
  /** Optional roll of the feature (modifier syntax, may use "+level"): "1d10+level" for Second Wind. */
  roll?: string;
  /** Ability Score Improvement: two picks, each +1 ("" = not chosen yet; the same ability twice = +2).
   *  Counts automatically once the level is reached (scores capped at 20). */
  asi?: (AbilityKey | "")[];
}

export interface CustomSkill {
  id: string;
  name: string;
  ability: AbilityKey;
  prof: ProfLevel;
  /** Extra bonus, same syntax as a modifier value ("+1", "1d4"). */
  bonus: string;
}

export interface CustomAttack {
  id: string;
  name: string;
  /** Ability for to-hit and damage; "none" = only the bonus. */
  ability: AbilityKey | "none";
  prof: boolean;
  /** Extra to-hit bonus (modifier syntax). */
  bonus: string;
  /** Damage dice, e.g. "1d8" or "2d6+1". */
  damage: string;
  /** Add the ability modifier to the damage. */
  addMod: boolean;
  type: string;
  text: string;
  /** Done with this inventory item (set by the player): the item's attack / damage modifiers apply to it,
   *  and only while the item is equipped. A weapon with a linked attack no longer gets its automatic one. */
  itemId?: string;
}

/**
 * A counter the player ticks up and down (Drunkenness, Hangover, Exhaustion, Reputation…).
 * Its modifiers count once per point: "Hangover 2" with "check −1" gives −2 to all checks.
 */
export interface Counter {
  id: string;
  name: string;
  value: number;
  max: number;
  text: string;
  mods: Mod[];
}

export interface CharacterData {
  v: 1;
  player: string;
  klass: string;
  level: number;
  ancestry: string;
  background: string;
  abilities: Record<AbilityKey, number>;
  saves: AbilityKey[];
  skills: Partial<Record<SkillId, ProfLevel>>;
  /** Skills not used in this game (e.g. Arcana in 14th-c. Bohemia). */
  hiddenSkills: SkillId[];
  customSkills: CustomSkill[];
  /** null = from the level. */
  profBonus: number | null;
  hp: number;
  maxHp: number;
  tempHp: number;
  /** Hit die per level, e.g. "1d10". */
  hitDice: string;
  /** Hit dice spent since the last long rest (pool = level). */
  hitDiceUsed: number;
  speed: string;
  /** Fixed AC; null = computed from armor, shield, DEX and modifiers. */
  acOverride: number | null;
  deathSaves: { success: number; fail: number };
  inspiration: boolean;
  items: SheetItem[];
  features: Feature[];
  attacks: CustomAttack[];
  /** Money in bronze coins (1 gold = 10 silver = 100 bronze); shown split into the largest coins. */
  coins: number;
  /** Other valuables (gems, promissory notes …). */
  money: string;
  /** Proficiencies (armor, weapons, tools) and languages. */
  profs: string;
  notes: string;
  /** The player's own text panels (next to Proficiencies and Notes). */
  panels: NotePanel[];
  /** Counters with effects per point (drunkenness, hangover…). */
  counters: Counter[];
}

export interface NotePanel {
  id: string;
  title: string;
  text: string;
}

/** Row of the `characters` table. */
export interface CharacterRow {
  id: string;
  user_id: string;
  notebook_id: string | null;
  name: string;
  data: CharacterData;
  share_token: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

// ------------------------------------------------------------------ rules data

export const SKILLS = [
  ["acrobatics", "dex", "Acrobatics", "Akrobacie"],
  ["animal", "wis", "Animal Handling", "Ovládání zvířat"],
  ["arcana", "int", "Arcana", "Arkána"],
  ["athletics", "str", "Athletics", "Atletika"],
  ["deception", "cha", "Deception", "Klamání"],
  ["history", "int", "History", "Historie"],
  ["insight", "wis", "Insight", "Vhled"],
  ["intimidation", "cha", "Intimidation", "Zastrašování"],
  ["investigation", "int", "Investigation", "Pátrání"],
  ["medicine", "wis", "Medicine", "Lékařství"],
  ["nature", "int", "Nature", "Příroda"],
  ["perception", "wis", "Perception", "Vnímání"],
  ["performance", "cha", "Performance", "Umění"],
  ["persuasion", "cha", "Persuasion", "Přesvědčování"],
  ["religion", "int", "Religion", "Náboženství"],
  ["sleight", "dex", "Sleight of Hand", "Kapsářství"],
  ["stealth", "dex", "Stealth", "Plížení"],
  ["survival", "wis", "Survival", "Přežití"],
] as const;
export type SkillId = (typeof SKILLS)[number][0];

export const skillName = (id: string) => {
  const s = SKILLS.find((x) => x[0] === id);
  return s ? tr(s[2], s[3]) : id;
};
export const skillAbility = (id: SkillId): AbilityKey => SKILLS.find((x) => x[0] === id)![1];

/** Skills sorted by their name in the current language. */
export const sortedSkills = () => [...SKILLS].sort((a, b) => skillName(a[0]).localeCompare(skillName(b[0]), tr("en", "cs")));

export const abilityShort = (a: AbilityKey) =>
  tr({ str: "STR", dex: "DEX", con: "CON", int: "INT", wis: "WIS", cha: "CHA" }[a], { str: "SÍL", dex: "OBR", con: "ODL", int: "INT", wis: "MDR", cha: "CHA" }[a]);
export const abilityName = (a: AbilityKey) =>
  tr(
    { str: "Strength", dex: "Dexterity", con: "Constitution", int: "Intelligence", wis: "Wisdom", cha: "Charisma" }[a],
    { str: "Síla", dex: "Obratnost", con: "Odolnost", int: "Inteligence", wis: "Moudrost", cha: "Charisma" }[a],
  );

export const abilityMod = (score: number) => Math.floor((score - 10) / 2);
export const signed = (n: number) => (n >= 0 ? `+${n}` : `${n}`);
export const profForLevel = (level: number) => 2 + Math.floor((Math.max(1, Math.min(20, level)) - 1) / 4);

/** All modifier targets for the picker (custom skills included). */
export function modTargets(d: Pick<CharacterData, "customSkills">): { value: string; label: string; group: string }[] {
  const g1 = tr("General", "Obecné");
  const g2 = tr("Saving throws", "Záchranné hody");
  const g3 = tr("Ability checks", "Ověření vlastností");
  const g4 = tr("Skills", "Dovednosti");
  return [
    { value: "attack", label: tr("Attack rolls", "Hody na útok"), group: g1 },
    { value: "damage", label: tr("Damage", "Zranění"), group: g1 },
    { value: "ac", label: tr("Armor Class", "Obranné číslo (OČ)"), group: g1 },
    { value: "init", label: tr("Initiative", "Iniciativa"), group: g1 },
    { value: "hpmax", label: tr("Max HP", "Max. životy"), group: g1 },
    { value: "save", label: tr("All saving throws", "Všechny záchranné hody"), group: g2 },
    ...ABILITY_KEYS.map((a) => ({ value: `save.${a}`, label: `${tr("Save", "Záchrana")} ${abilityShort(a)}`, group: g2 })),
    { value: "check", label: tr("All checks (incl. skills)", "Všechna ověření (i dovednosti)"), group: g3 },
    ...ABILITY_KEYS.map((a) => ({ value: `check.${a}`, label: `${abilityName(a)} (${tr("incl. its skills", "i její dovednosti")})`, group: g3 })),
    ...sortedSkills().map(([id]) => ({ value: `skill.${id}`, label: skillName(id), group: g4 })),
    ...d.customSkills.map((s) => ({ value: `skill.${s.id}`, label: s.name || tr("Custom skill", "Vlastní dovednost"), group: g4 })),
  ];
}

export function modTargetLabel(on: string, d: Pick<CharacterData, "customSkills">): string {
  return modTargets(d).find((t) => t.value === on)?.label ?? on;
}

// ------------------------------------------------------------------ defaults / normalisation

export const uid = () =>
  typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now().toString(36);

export function newCharacterData(): CharacterData {
  return {
    v: 1,
    player: "",
    klass: "",
    level: 1,
    ancestry: "",
    background: "",
    abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
    saves: [],
    skills: {},
    hiddenSkills: [],
    customSkills: [],
    profBonus: null,
    hp: 10,
    maxHp: 10,
    tempHp: 0,
    hitDice: "1d10",
    hitDiceUsed: 0,
    speed: tr("30 ft.", "9 m"),
    acOverride: null,
    deathSaves: { success: 0, fail: 0 },
    inspiration: false,
    items: [],
    features: [],
    attacks: [],
    coins: 0,
    money: "",
    profs: "",
    notes: "",
    panels: [],
    counters: [],
  };
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const str = (v: unknown, def = "") => (typeof v === "string" ? v : def);
const int = (v: unknown, def: number, min = -999, max = 9999) =>
  typeof v === "number" && Number.isFinite(v) ? Math.max(min, Math.min(max, Math.round(v))) : def;
const isAb = (v: unknown): v is AbilityKey => ABILITY_KEYS.includes(v as AbilityKey);
const prof = (v: unknown): ProfLevel => (v === 1 || v === 2 ? v : 0);
const arr = <T,>(v: unknown, f: (x: Record<string, unknown>) => T): T[] => (Array.isArray(v) ? v.filter(isObj).map(f) : []);

const cleanMod = (m: Record<string, unknown>): Mod => ({
  id: str(m.id) || uid(),
  on: str(m.on, "check"),
  v: str(m.v),
  ...(str(m.when) ? { when: str(m.when) } : {}),
});

/** Fill defaults of an inventory item (also used for items handed over from a campaign, lib/campaign-cards.ts). */
export const normalizeSheetItem = (x: Record<string, unknown>): SheetItem => cleanItem(x);

function cleanItem(x: Record<string, unknown>): SheetItem {
  const kind = (["weapon", "armor", "shield", "gear"] as const).includes(x.kind as ItemKind) ? (x.kind as ItemKind) : "gear";
  const w = isObj(x.weapon) ? x.weapon : null;
  const a = isObj(x.armor) ? x.armor : null;
  return {
    id: str(x.id) || uid(),
    name: str(x.name),
    qty: int(x.qty, 1, 0, 9999),
    equipped: !!x.equipped,
    kind,
    text: str(x.text),
    ...(w
      ? {
          weapon: {
            damage: str(w.damage, "1d6"),
            ...(str(w.damage2) ? { damage2: str(w.damage2) } : {}),
            type: str(w.type),
            ability: (["str", "dex", "finesse"] as const).includes(w.ability as WeaponAbility) ? (w.ability as WeaponAbility) : "str",
            prof: w.prof !== false,
            ...(str(w.range) ? { range: str(w.range) } : {}),
          },
        }
      : {}),
    ...(a ? { armor: { base: int(a.base, 10, 0, 40), dexMax: a.dexMax === null ? null : int(a.dexMax, 0, 0, 10) } } : {}),
    ...(typeof x.shield === "number" ? { shield: int(x.shield, 2, -10, 10) } : {}),
    mods: arr(x.mods, cleanMod),
    ...(str(x.value) ? { value: str(x.value) } : {}),
    ...(str(x.weight) ? { weight: str(x.weight) } : {}),
  };
}

/** Fill defaults for missing / malformed fields (old rows, other clients, hand edits). */
export function normalizeCharacter(raw: unknown): CharacterData {
  const d = newCharacterData();
  if (!isObj(raw)) return d;
  const ab = isObj(raw.abilities) ? raw.abilities : {};
  const skills: CharacterData["skills"] = {};
  if (isObj(raw.skills)) for (const [id] of SKILLS) if (raw.skills[id]) skills[id] = prof(raw.skills[id]);
  const ds = isObj(raw.deathSaves) ? raw.deathSaves : {};
  const uses = (u: unknown) => (isObj(u) ? { max: int(u.max, 1, 1, 99), used: int(u.used, 0, 0, 99) } : null);
  return {
    v: 1,
    player: str(raw.player),
    klass: str(raw.klass),
    level: int(raw.level, 1, 1, 30),
    ancestry: str(raw.ancestry),
    background: str(raw.background),
    abilities: Object.fromEntries(ABILITY_KEYS.map((a) => [a, int(ab[a], 10, 1, 30)])) as Record<AbilityKey, number>,
    saves: Array.isArray(raw.saves) ? raw.saves.filter(isAb) : [],
    skills,
    hiddenSkills: Array.isArray(raw.hiddenSkills) ? raw.hiddenSkills.filter((x): x is SkillId => SKILLS.some((s) => s[0] === x)) : [],
    customSkills: arr(raw.customSkills, (s) => ({
      id: str(s.id) || uid(),
      name: str(s.name),
      ability: isAb(s.ability) ? s.ability : "dex",
      prof: prof(s.prof),
      bonus: str(s.bonus),
    })),
    profBonus: raw.profBonus === null || raw.profBonus === undefined ? null : int(raw.profBonus, 2, 0, 10),
    hp: int(raw.hp, d.hp),
    maxHp: int(raw.maxHp, d.maxHp, 0),
    tempHp: int(raw.tempHp, 0, 0),
    hitDice: str(raw.hitDice, d.hitDice),
    hitDiceUsed: int(raw.hitDiceUsed, 0, 0, 20),
    speed: str(raw.speed, d.speed),
    acOverride: raw.acOverride === null || raw.acOverride === undefined ? null : int(raw.acOverride, 10, 0, 50),
    deathSaves: { success: int(ds.success, 0, 0, 3), fail: int(ds.fail, 0, 0, 3) },
    inspiration: !!raw.inspiration,
    items: arr(raw.items, cleanItem),
    features: arr(raw.features, (f) => ({
      id: str(f.id) || uid(),
      name: str(f.name),
      text: str(f.text),
      mods: arr(f.mods, cleanMod),
      active: f.active !== false,
      uses: uses(f.uses),
      ...(typeof f.level === "number" && f.level > 1 ? { level: int(f.level, 1, 1, 20) } : {}),
      ...(str(f.roll) ? { roll: str(f.roll) } : {}),
      ...(Array.isArray(f.asi) ? { asi: [0, 1].map((i) => (isAb((f.asi as unknown[])[i]) ? ((f.asi as unknown[])[i] as AbilityKey) : "")) } : {}),
    })),
    attacks: arr(raw.attacks, (a) => ({
      id: str(a.id) || uid(),
      name: str(a.name),
      ability: a.ability === "none" || isAb(a.ability) ? (a.ability as AbilityKey | "none") : "str",
      prof: a.prof !== false,
      bonus: str(a.bonus),
      damage: str(a.damage),
      addMod: a.addMod !== false,
      type: str(a.type),
      text: str(a.text),
      ...(str(a.itemId) ? { itemId: str(a.itemId) } : {}),
    })),
    coins: int(raw.coins, 0, 0, 999_999_999),
    money: str(raw.money),
    profs: str(raw.profs),
    notes: str(raw.notes),
    panels: arr(raw.panels, (p) => ({ id: str(p.id) || uid(), title: str(p.title), text: str(p.text) })),
    counters: arr(raw.counters, (c) => {
      const max = int(c.max, 5, 1, 99);
      return { id: str(c.id) || uid(), name: str(c.name), value: int(c.value, 0, 0, max), max, text: str(c.text), mods: arr(c.mods, cleanMod) };
    }),
  };
}

/** Top-level keys of `next` that differ from `base` (what a save sends). */
export function diffPatch(base: CharacterData, next: CharacterData): Partial<CharacterData> {
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(next) as (keyof CharacterData)[])
    if (JSON.stringify(next[k]) !== JSON.stringify(base[k])) out[k] = next[k];
  return out as Partial<CharacterData>;
}

// ------------------------------------------------------------------ modifier values

export interface Bonus {
  flat: number;
  /** Signed dice terms: "+1d4", "-1d6". */
  dice: string[];
  adv: boolean;
  dis: boolean;
}
export const emptyBonus = (): Bonus => ({ flat: 0, dice: [], adv: false, dis: false });

const ABILITY_WORDS: Record<string, AbilityKey> = {
  str: "str", síl: "str", sil: "str", dex: "dex", obr: "dex", con: "con", odl: "con",
  int: "int", wis: "wis", mdr: "wis", cha: "cha",
};
const TOKEN_RE = /([+-]?)\s*(\d+\s*[dk]\s*\d+|\d+|prof|zdat|level|lvl|úroveň|úroven|uroven|nevýhoda|nevýh|nevyh|výhoda|výh|vyh|adv|dis|str|síl|sil|dex|obr|con|odl|int|wis|mdr|cha)/giu;

interface Ctx {
  mods: Record<AbilityKey, number>;
  prof: number;
  level: number;
}

/** Parse a modifier value ("+2", "1d4", "+prof", "+wis", "adv"). Returns null when it can't be read. */
export function parseModValue(v: string, ctx: Ctx): Bonus | null {
  const src = v.toLowerCase().replace(/[−–]/g, "-").trim();
  if (!src) return emptyBonus();
  const b = emptyBonus();
  let used = "";
  for (const m of src.matchAll(TOKEN_RE)) {
    used += m[0];
    const sign = m[1] === "-" ? -1 : 1;
    const t = m[2].replace(/\s+/g, "");
    if (/^\d+[dk]\d+$/.test(t)) b.dice.push(`${sign < 0 ? "-" : "+"}${t.replace("k", "d")}`);
    else if (/^\d+$/.test(t)) b.flat += sign * parseInt(t, 10);
    else if (t === "prof" || t === "zdat") b.flat += sign * ctx.prof;
    else if (/^(level|lvl|úroveň|úroven|uroven)$/.test(t)) b.flat += sign * ctx.level;
    else if (/^(adv|výh|vyh|výhoda)$/.test(t)) b.adv = true;
    else if (/^(dis|nevýh|nevyh|nevýhoda)$/.test(t)) b.dis = true;
    else if (ABILITY_WORDS[t]) b.flat += sign * ctx.mods[ABILITY_WORDS[t]];
  }
  if (used.replace(/\s+/g, "") !== src.replace(/\s+/g, "")) return null;
  return b;
}

export const isValidModValue = (v: string) =>
  parseModValue(v, { mods: { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 }, prof: 2, level: 1 }) !== null;

const addBonus = (a: Bonus, b: Bonus): Bonus => ({ flat: a.flat + b.flat, dice: [...a.dice, ...b.dice], adv: a.adv || b.adv, dis: a.dis || b.dis });

/** "+5 +1d4" (adv / dis not included). */
export function bonusText(b: Bonus, always = true): string {
  const parts = [b.flat || always ? signed(b.flat) : "", ...b.dice].filter(Boolean);
  return parts.join(" ");
}

/** Dice formula for askRoll(): "1d20+1d4+5 adv". */
export function formulaOf(base: string, b: Bonus): string {
  let f = base;
  for (const d of b.dice) f += d;
  if (b.flat) f += signed(b.flat);
  if (b.adv && !b.dis) f += " adv";
  else if (b.dis && !b.adv) f += " dis";
  return f;
}

/** A modifier that only applies in some situation – offered as a chip next to the roll. */
export interface Situational {
  id: string;
  when: string;
  source: string;
  bonus: Bonus;
  text: string;
}

/** The roll including one situational modifier (tap on its chip). */
export const situationalRoll = (r: RollInfo, s: Situational) => ({
  formula: formulaOf("1d20", addBonus(r.bonus, s.bonus)),
  label: `${r.label} – ${s.when}`,
});
/** A situational bonus rolled on its own (bleeding 1d4). */
export const bonusFormula = (b: Bonus) => formulaOf("", { ...b, adv: false, dis: false }).replace(/^\+/, "") || "0";

// ------------------------------------------------------------------ computed values

/** +1 per chosen pick of the ability score improvements the character has reached. */
export function asiBonus(d: CharacterData): Record<AbilityKey, number> {
  const out = Object.fromEntries(ABILITY_KEYS.map((a) => [a, 0])) as Record<AbilityKey, number>;
  for (const f of d.features) if (f.asi && featureOn(d, f)) for (const a of f.asi) if (a) out[a] += 1;
  return out;
}

/** Ability scores with the improvements (an improvement never lifts a score above 20). */
export function abilityScores(d: CharacterData): Record<AbilityKey, number> {
  const bonus = asiBonus(d);
  return Object.fromEntries(ABILITY_KEYS.map((a) => [a, bonus[a] ? Math.max(d.abilities[a], Math.min(20, d.abilities[a] + bonus[a])) : d.abilities[a]])) as Record<
    AbilityKey,
    number
  >;
}

/** Improvements reached but not chosen yet (the sheet reminds about them). */
export const pendingAsi = (d: CharacterData) => d.features.filter((f) => f.asi && featureOn(d, f) && f.asi.some((a) => !a));

export function context(d: CharacterData): Ctx {
  const scores = abilityScores(d);
  return {
    mods: Object.fromEntries(ABILITY_KEYS.map((a) => [a, abilityMod(scores[a])])) as Record<AbilityKey, number>,
    prof: d.profBonus ?? profForLevel(d.level),
    level: d.level,
  };
}

/** Counts: switched on and the character has the level for it. */
export const featureOn = (d: CharacterData, f: Feature) => f.active && (f.level ?? 1) <= d.level;

interface ActiveMod {
  mod: Mod;
  source: string;
  /** Set for modifiers of a weapon item (its attack / damage modifiers only count for that weapon). */
  weaponId?: string;
  /** Counter modifiers count once per point. */
  times?: number;
}

function activeMods(d: CharacterData): ActiveMod[] {
  const out: ActiveMod[] = [];
  const linked = new Set(d.attacks.map((a) => a.itemId));
  for (const it of d.items)
    if (it.equipped) for (const mod of it.mods) out.push({ mod, source: it.name, weaponId: it.weapon || linked.has(it.id) ? it.id : undefined });
  for (const f of d.features) if (featureOn(d, f)) for (const mod of f.mods) out.push({ mod, source: f.name });
  for (const c of d.counters) if (c.value > 0) for (const mod of c.mods) out.push({ mod, source: `${c.name} ${c.value}`, times: c.value });
  return out;
}

/** Sum of the always-on modifiers for these targets + the situational ones. */
export function collect(d: CharacterData, targets: string[], weaponId?: string): { bonus: Bonus; situational: Situational[] } {
  const ctx = context(d);
  let bonus = emptyBonus();
  const situational: Situational[] = [];
  for (const am of activeMods(d)) {
    if (!targets.includes(am.mod.on)) continue;
    if ((am.mod.on === "attack" || am.mod.on === "damage") && am.weaponId && am.weaponId !== weaponId) continue;
    const one = parseModValue(am.mod.v, ctx);
    if (!one) continue;
    const n = am.times ?? 1;
    const b: Bonus = n === 1 ? one : { ...one, flat: one.flat * n, dice: Array.from({ length: n }, () => one.dice).flat() };
    if (am.mod.when?.trim()) {
      const parts = [bonusText(b, false), b.adv ? tr("adv.", "výhoda") : "", b.dis ? tr("dis.", "nevýhoda") : ""].filter(Boolean);
      situational.push({ id: am.mod.id, when: am.mod.when.trim(), source: am.source, bonus: b, text: parts.join(" ") });
    } else bonus = addBonus(bonus, b);
  }
  return { bonus, situational };
}

export interface RollInfo {
  /** Displayed bonus. */
  bonus: Bonus;
  /** Formula for askRoll. */
  formula: string;
  situational: Situational[];
  label: string;
}

const d20Roll = (bonus: Bonus, situational: Situational[], label: string): RollInfo => ({
  bonus,
  formula: formulaOf("1d20", bonus),
  situational,
  label,
});

export function abilityCheck(d: CharacterData, a: AbilityKey): RollInfo {
  const ctx = context(d);
  const { bonus, situational } = collect(d, ["check", `check.${a}`]);
  return d20Roll(addBonus({ ...emptyBonus(), flat: ctx.mods[a] }, bonus), situational, `${abilityName(a)} – ${tr("check", "ověření")}`);
}

export function savingThrow(d: CharacterData, a: AbilityKey): RollInfo {
  const ctx = context(d);
  const base = ctx.mods[a] + (d.saves.includes(a) ? ctx.prof : 0);
  const { bonus, situational } = collect(d, ["save", `save.${a}`]);
  return d20Roll(addBonus({ ...emptyBonus(), flat: base }, bonus), situational, `${tr("Saving throw", "Záchranný hod")} ${abilityShort(a)}`);
}

export function skillCheck(d: CharacterData, id: SkillId): RollInfo {
  const ctx = context(d);
  const a = skillAbility(id);
  const base = ctx.mods[a] + (d.skills[id] ?? 0) * ctx.prof;
  const { bonus, situational } = collect(d, ["check", `check.${a}`, `skill.${id}`]);
  return d20Roll(addBonus({ ...emptyBonus(), flat: base }, bonus), situational, `${skillName(id)} (${abilityShort(a)})`);
}

export function customSkillCheck(d: CharacterData, s: CustomSkill): RollInfo {
  const ctx = context(d);
  const own = parseModValue(s.bonus, ctx) ?? emptyBonus();
  const base = addBonus({ ...emptyBonus(), flat: ctx.mods[s.ability] + s.prof * ctx.prof }, own);
  const { bonus, situational } = collect(d, ["check", `check.${s.ability}`, `skill.${s.id}`]);
  return d20Roll(addBonus(base, bonus), situational, `${s.name || tr("Skill", "Dovednost")} (${abilityShort(s.ability)})`);
}

export function initiative(d: CharacterData): RollInfo {
  const ctx = context(d);
  const { bonus, situational } = collect(d, ["init"]);
  return d20Roll(addBonus({ ...emptyBonus(), flat: ctx.mods.dex }, bonus), situational, tr("Initiative", "Iniciativa"));
}

export function armorClass(d: CharacterData): { total: number; parts: string[] } {
  const ctx = context(d);
  const extra = collect(d, ["ac"]).bonus.flat;
  if (d.acOverride !== null) return { total: d.acOverride + extra, parts: [tr("fixed", "pevné")] };
  const dex = ctx.mods.dex;
  const armor = d.items.find((i) => i.equipped && i.kind === "armor" && i.armor);
  const parts: string[] = [];
  let total: number;
  if (armor?.armor) {
    const dx = armor.armor.dexMax === null ? dex : Math.min(dex, armor.armor.dexMax);
    total = armor.armor.base + dx;
    parts.push(`${armor.name} ${armor.armor.base}${dx ? ` ${signed(dx)} ${abilityShort("dex")}` : ""}`);
  } else {
    total = 10 + dex;
    parts.push(`10 ${signed(dex)} ${abilityShort("dex")}`);
  }
  for (const s of d.items.filter((i) => i.equipped && i.kind === "shield")) {
    total += s.shield ?? 2;
    parts.push(`${s.name} ${signed(s.shield ?? 2)}`);
  }
  if (extra) parts.push(`${tr("modifiers", "modifikátory")} ${signed(extra)}`);
  return { total: total + extra, parts };
}

/** Passive Wisdom (Perception) = 10 + the Perception bonus (advantage +5, disadvantage −5). */
export function passivePerception(d: CharacterData): number {
  const b = skillCheck(d, "perception").bonus;
  return 10 + b.flat + (b.adv && !b.dis ? 5 : b.dis && !b.adv ? -5 : 0);
}

/** Feature roll (Second Wind 1d10 + level) as a dice formula, or null. */
export function featureRoll(d: CharacterData, f: Feature): string | null {
  if (!f.roll?.trim()) return null;
  const b = parseModValue(f.roll, context(d));
  return b ? bonusFormula(b) : null;
}

/** Sides of the hit die ("1d10" → 10; default 8). */
export const hitDie = (d: CharacterData) => {
  const m = d.hitDice.match(/[dk]\s*(\d+)/i);
  return m ? Math.max(4, Math.min(20, parseInt(m[1], 10))) : 8;
};
export const hitDiceLeft = (d: CharacterData) => Math.max(0, d.level - d.hitDiceUsed);

/** Long rest: full HP, half the hit dice back (at least one), all feature uses restored, death saves cleared. */
export function longRest(d: CharacterData): Partial<CharacterData> {
  return {
    hp: maxHp(d),
    tempHp: 0,
    deathSaves: { success: 0, fail: 0 },
    hitDiceUsed: Math.max(0, d.hitDiceUsed - Math.max(1, Math.floor(d.level / 2))),
    features: d.features.map((f) => (f.uses ? { ...f, uses: { ...f.uses, used: 0 } } : f)),
  };
}

/** Max HP: the entered value + modifiers + level × the CON modifier gained from ability improvements. */
export const maxHp = (d: CharacterData) =>
  d.maxHp + collect(d, ["hpmax"]).bonus.flat + d.level * (abilityMod(abilityScores(d).con) - abilityMod(d.abilities.con));

export interface AttackInfo {
  id: string;
  name: string;
  /** The item it is done with (a weapon, or the item a custom attack is linked to). */
  itemId?: string;
  /** Id of the custom attack (absent for a weapon's automatic attack). */
  customId?: string;
  /** Linked item is not equipped – its modifiers don't count. */
  unequipped?: boolean;
  toHit: RollInfo;
  damage: RollInfo | null;
  damage2: RollInfo | null;
  type: string;
  text: string;
  /** Situational damage (bleeding, …). */
  extraDamage: Situational[];
}

function weaponAttack(d: CharacterData, it: SheetItem): AttackInfo {
  const ctx = context(d);
  const w = it.weapon!;
  const ab: AbilityKey = w.ability === "finesse" ? (ctx.mods.dex > ctx.mods.str ? "dex" : "str") : w.ability;
  const hit = collect(d, ["attack"], it.id);
  const dmg = collect(d, ["damage"], it.id);
  const toHitBonus = addBonus({ ...emptyBonus(), flat: ctx.mods[ab] + (w.prof ? ctx.prof : 0) }, hit.bonus);
  const dmgBonus = addBonus({ ...emptyBonus(), flat: ctx.mods[ab] }, dmg.bonus);
  const dmgRoll = (dice: string, two: boolean): RollInfo => ({
    bonus: dmgBonus,
    formula: formulaOf(dice.replace(/\s+/g, ""), { ...dmgBonus, adv: false, dis: false }),
    situational: [],
    label: `${it.name} – ${tr("damage", "zranění")}${two ? tr(" (two-handed)", " (obouručně)") : ""}`,
  });
  return {
    id: it.id,
    name: it.name,
    itemId: it.id,
    toHit: d20Roll(toHitBonus, hit.situational, `${it.name} – ${tr("attack", "útok")}`),
    damage: w.damage ? dmgRoll(w.damage, false) : null,
    damage2: w.damage2 ? dmgRoll(w.damage2, true) : null,
    type: w.type,
    text: [w.range ?? ""].filter(Boolean).join(" · "),
    extraDamage: dmg.situational,
  };
}

function customAttack(d: CharacterData, a: CustomAttack): AttackInfo {
  const ctx = context(d);
  const m = a.ability === "none" ? 0 : ctx.mods[a.ability];
  const own = parseModValue(a.bonus, ctx) ?? emptyBonus();
  const it = a.itemId ? d.items.find((i) => i.id === a.itemId) : undefined;
  const hit = collect(d, ["attack"], it?.id);
  const dmg = collect(d, ["damage"], it?.id);
  const toHitBonus = addBonus(addBonus({ ...emptyBonus(), flat: m + (a.prof ? ctx.prof : 0) }, own), hit.bonus);
  const dmgBonus = addBonus({ ...emptyBonus(), flat: a.addMod ? m : 0 }, dmg.bonus);
  const dice = a.damage.replace(/\s+/g, "");
  return {
    id: a.id,
    name: a.name,
    customId: a.id,
    ...(it ? { itemId: it.id, ...(it.equipped ? {} : { unequipped: true }) } : {}),
    toHit: d20Roll(toHitBonus, hit.situational, `${a.name} – ${tr("attack", "útok")}`),
    damage: dice
      ? { bonus: dmgBonus, formula: formulaOf(dice, { ...dmgBonus, adv: false, dis: false }), situational: [], label: `${a.name} – ${tr("damage", "zranění")}` }
      : null,
    damage2: null,
    type: a.type,
    text: a.text,
    extraDamage: dmg.situational,
  };
}

/** Attacks offered on the sheet: equipped weapons (unless the player linked own attacks to them), then custom attacks. */
export function attacks(d: CharacterData): AttackInfo[] {
  const linked = new Set(d.attacks.map((a) => a.itemId));
  return [
    ...d.items.filter((i) => i.equipped && i.kind === "weapon" && i.weapon && !linked.has(i.id)).map((i) => weaponAttack(d, i)),
    ...d.attacks.map((a) => customAttack(d, a)),
  ];
}

// ------------------------------------------------------------------ HP

export type HpChange = "damage" | "heal" | "temp" | "set";

export function applyHp(d: CharacterData, kind: HpChange, n: number): Pick<CharacterData, "hp" | "tempHp" | "deathSaves"> {
  const max = maxHp(d);
  let { hp, tempHp } = d;
  let deathSaves = d.deathSaves;
  if (kind === "damage") {
    const fromTemp = Math.min(tempHp, n);
    tempHp -= fromTemp;
    hp = Math.max(0, hp - (n - fromTemp));
  } else if (kind === "heal") {
    hp = Math.min(max, Math.max(0, hp) + n);
    if (hp > 0) deathSaves = { success: 0, fail: 0 };
  } else if (kind === "temp") tempHp = Math.max(tempHp, n);
  else hp = Math.max(0, Math.min(max, n));
  return { hp, tempHp, deathSaves };
}

// ------------------------------------------------------------------ items from the generator

/** Turn a generated item (lib/gen/items.ts) into an inventory item with weapon / armor values and modifiers. */
export function fromGenItem(it: Item): SheetItem {
  const s = it.stats || "";
  const propText = it.property?.text ?? "";
  const mods: Mod[] = (it.property?.mods ?? []).map((m) => ({ id: uid(), on: m.on, v: m.v, ...(m.when ? { when: m.when } : {}) }));
  // craftsmanship of a weapon: −1 (shoddy) … +3 (famed master) to attack and damage
  if (it.category === "weapon" && it.bonus) {
    const v = it.bonus > 0 ? `+${it.bonus}` : String(it.bonus);
    mods.unshift({ id: uid(), on: "attack", v }, { id: uid(), on: "damage", v });
  }
  let kind: ItemKind = "gear";
  const out: Partial<SheetItem> = {};
  if (it.category === "weapon") {
    const dm = s.match(/(\d+d\d+)\s+([\p{L}]+)/u);
    if (dm) {
      kind = "weapon";
      const two = s.match(/\((?:obouručně\s+)?(\d+d\d+)(?:\s+two-handed)?\)/);
      const finesse = /finesní|finesse/i.test(s);
      const ranged = /munice|ammunition/i.test(s);
      const range = s.match(/dostřel\s+([\d,/]+\s*m)/) ?? s.match(/\((\d+\/\d+)\)/);
      out.weapon = {
        damage: dm[1],
        ...(two ? { damage2: two[1] } : {}),
        type: dm[2],
        ability: finesse ? "finesse" : ranged ? "dex" : "str",
        prof: true,
        ...(range ? { range: /m$/.test(range[1]) ? `${tr("range", "dostřel")} ${range[1]}` : `${tr("range", "dostřel")} ${range[1]} ft.` } : {}),
      };
    }
  } else if (it.category === "armor") {
    const sh = s.match(/\+(\d+)\s*(?:OČ|AC)/);
    const base = s.match(/(?:OČ|AC)\s*(\d+)/);
    if (/štít|shield/i.test(s) && sh) {
      kind = "shield";
      out.shield = parseInt(sh[1], 10);
    } else if (base) {
      kind = "armor";
      const usesDex = /Obr|Dex/.test(s);
      const cap = s.match(/max\.?\s*(\d+)/);
      out.armor = { base: parseInt(base[1], 10), dexMax: usesDex ? (cap ? parseInt(cap[1], 10) : null) : 0 };
    }
    if (/nevýhoda na Nenápadnost|disadvantage on Stealth/i.test(s) && !/Nenápadnost|Stealth/i.test(propText))
      mods.push({ id: uid(), on: "skill.stealth", v: "dis" });
  }
  const text = [s, it.property ? `${it.property.name}: ${it.property.text}` : "", it.look].filter(Boolean).join("\n\n");
  return {
    id: uid(),
    name: it.name,
    qty: 1,
    equipped: kind !== "gear" || mods.length > 0,
    kind,
    text,
    ...out,
    mods,
    value: formatValue(it.setting, it.value),
    ...(it.weight !== null ? { weight: formatWeight(it.setting, it.weight) } : {}),
  };
}

/** Values the combat tracker takes from a sheet. */
export function combatValues(d: CharacterData) {
  const ctx = context(d);
  const init = collect(d, ["init"]).bonus.flat;
  return { ac: armorClass(d).total, hp: d.hp, maxHp: maxHp(d), tempHp: d.tempHp, initMod: ctx.mods.dex + init };
}

export const characterSubtitle = (d: CharacterData) =>
  [d.klass ? `${d.klass} ${d.level}` : `${tr("Level", "Úroveň")} ${d.level}`, d.ancestry, d.background].filter(Boolean).join(" · ");

// ------------------------------------------------------------------ money

export type Coin = "gold" | "silver" | "bronze";
/** Value of one coin in bronze. */
export const COIN_VALUE: Record<Coin, number> = { gold: 100, silver: 10, bronze: 1 };
export const COINS: Coin[] = ["gold", "silver", "bronze"];
export const coinShort = (c: Coin) => tr({ gold: "gp", silver: "sp", bronze: "bp" }[c], { gold: "zl", silver: "st", bronze: "br" }[c]);
export const coinName = (c: Coin) => tr({ gold: "Gold", silver: "Silver", bronze: "Bronze" }[c], { gold: "Zlaté", silver: "Stříbrné", bronze: "Bronzové" }[c]);

/** Total in bronze → the fewest coins (automatic exchange). */
export function splitCoins(total: number): Record<Coin, number> {
  const t = Math.max(0, Math.floor(total));
  return { gold: Math.floor(t / 100), silver: Math.floor((t % 100) / 10), bronze: t % 10 };
}

/** "12 zl 3 st 5 br" (zero coins left out; "0 br" when empty). */
export function formatCoins(total: number): string {
  const s = splitCoins(total);
  const parts = COINS.filter((c) => s[c]).map((c) => `${s[c]} ${coinShort(c)}`);
  return parts.length ? parts.join(" ") : `0 ${coinShort("bronze")}`;
}
