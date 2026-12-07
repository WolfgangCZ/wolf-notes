/**
 * Shared types for the NPC creator and random tables.
 *
 * Two settings:
 *  - "bohemia": 14th-century Bohemia (Czech content, low/no magic, D&D 5e-compatible stats)
 *  - "fantasy": generic high fantasy (English content)
 *
 * Text conventions used in every data table (resolved by `resolveText` in ./text.ts):
 *  - `{key}` placeholders: {name} {first} {occupation} and, for English, {they} {them} {their} {They} {Their};
 *    any other key must exist in the pack's `fillers` (e.g. {place}, {faction}, {item}) — a random entry is used.
 *  - `{masc|fem}` gender alternation (Czech past tense / adjectives): "{byl|byla}", "{starý|stará}".
 *    Neutral gender (fantasy only) uses the second form when there is a third one: "{he|she|they}".
 *  - Entries starting with "M:" or "F:" are only picked for that gender (prefix is stripped).
 *  - Dice formulas are written plainly in text ("2d6+1", "1d20+4") and become tappable / diceRoll nodes.
 */

export type GenSetting = "bohemia" | "fantasy";
export type Lang = "cs" | "en";
export const settingLang = (s: GenSetting): Lang => (s === "bohemia" ? "cs" : "en");

/** m = masculine, f = feminine, n = neutral/they (fantasy only). */
export type Gender = "m" | "f" | "n";

export type Lean = "good" | "evil" | "lawful" | "chaotic" | "neutral" | "any";

export type NpcRole =
  | "commoner"
  | "guard"
  | "bandit"
  | "thug"
  | "cultist"
  | "acolyte"
  | "priest"
  | "scout"
  | "spy"
  | "noble"
  | "veteran"
  | "knight"
  | "mage"
  | "gladiator"
  | "assassin"
  | "archmage"
  | "berserker"
  | "bandit-captain";

export type AbilityKey = "str" | "dex" | "con" | "int" | "wis" | "cha";
export type Abilities = Record<AbilityKey, number>;
export const ABILITY_KEYS: AbilityKey[] = ["str", "dex", "con", "int", "wis", "cha"];

export type AgeCategory = "young" | "adult" | "middle" | "old" | "venerable";

// ------------------------------------------------------------------ data packs

/** Ancestry (fantasy) or social estate / origin (bohemia: "stav / původ"). */
export interface OriginDef {
  id: string;
  /** Display label in the pack language ("Dwarf", "Měšťané"). */
  label: string;
  /** Relative pick weight when the origin is random. */
  weight: number;
  genders: Gender[];
  /** Age ranges in years per category. */
  ages: Record<AgeCategory, [number, number]>;
  abilityBonus?: Partial<Abilities>;
  /** Walking speed in feet (default 30). */
  speed?: number;
  /** Stat-block type line, e.g. "Medium humanoid (dwarf)" / "Střední humanoid (člověk)". */
  creatureType: string;
  /** Extra stat-block traits, e.g. "Darkvision 60 ft." / "Zná podzemí: výhoda na ověření Moudrosti (Přežití) v dolech." */
  features?: string[];
  /** Senses line WITHOUT passive Perception (added automatically), e.g. "darkvision 60 ft." or "". */
  senses?: string;
  languages: string;
  /** Optional occupation-category weights for random occupations of this origin. */
  occupationBias?: Record<string, number>;
}

export interface OccupationDef {
  /** Default label (masculine in Czech). */
  name: string;
  /** Feminine label (Czech). In the Czech pack an occupation without `f` is male-only unless gender === "f". */
  f?: string;
  /** Only for this gender. */
  gender?: "m" | "f";
  /** Category id (one of the pack's occupationCategories). */
  cat: string;
  /** Plausible stat roles; first = most likely. */
  roles: NpcRole[];
  /** If set, only NPCs of these origins get this occupation at random. */
  origins?: string[];
}

export interface InteractionDef {
  trait: string;
  /** One-line "at the table" tip for the DM. */
  tip: string;
}

export interface IdealDef {
  text: string;
  lean: Lean;
}

export interface NpcPack {
  setting: GenSetting;
  lang: Lang;
  origins: OriginDef[];
  /** Full name ("Ješek Kulhavý z Chrudimi", "Thorga Ironmantle"). */
  makeName: (originId: string, gender: Gender) => string;
  pronouns: Record<Gender, string>;
  occupationCategories: { id: string; label: string }[];
  occupations: OccupationDef[];
  appearance: string[];
  voice: string[];
  mannerism: string[];
  interaction: InteractionDef[];
  talent: string[];
  ideals: IdealDef[];
  bonds: string[];
  flaws: string[];
  secrets: string[];
  goals: string[];
  hooks: string[];
  /** Random fillers for `{key}` placeholders: place, faction, item, relative, rival, ... */
  fillers: Record<string, string[]>;
}

// ------------------------------------------------------------------ NPC

export interface NpcAction {
  name: string;
  /** "melee" | "ranged" attack rolls, "save" = target saves vs DC, "special" = text only */
  kind: "melee" | "ranged" | "save" | "special";
  /** e.g. "1d20+4" */
  toHit?: string;
  /** e.g. "1d6+2" */
  damage?: string;
  damageType?: string;
  /** "reach 5 ft." / "range 80/320 ft." / "dosah 1,5 m" */
  range?: string;
  /** For kind "save": DC and the ability label ("DEX", "OBR"). */
  saveDc?: number;
  saveAbility?: string;
  /** Extra text after the hit, e.g. "plus 2d6 poison" / effect of a special action. */
  text?: string;
}

export interface NpcStats {
  ac: number;
  acNote: string;
  hp: number;
  /** e.g. "2d8+2" */
  hitDice: string;
  /** Display text, e.g. "30 ft." / "9 m (30 stop)" */
  speed: string;
  abilities: Abilities;
  /** "1/8", "2", ... */
  cr: string;
  xp: number;
  proficiency: number;
  initMod: number;
  skills?: string;
  senses: string;
  languages: string;
  multiattack?: string;
  actions: NpcAction[];
  reactions?: string[];
  /** Traits / features lines ("Pack Tactics. ...") */
  features: string[];
  /** Optional spellcasting / special abilities paragraph. */
  spellcasting?: string;
}

export interface Npc {
  id: string;
  setting: GenSetting;
  createdAt: string;
  name: string;
  origin: string;
  originLabel: string;
  gender: Gender;
  pronouns: string;
  age: { category: AgeCategory; years: number };
  occupation: string;
  occupationCategory: string;
  appearance: string;
  voice: string;
  mannerism: string;
  interaction: InteractionDef;
  talent: string;
  ideal: IdealDef;
  bond: string;
  flaw: string;
  secret: string;
  goal: string;
  hook: string;
  role: NpcRole;
  stats: NpcStats;
  notes?: string;
}

// ------------------------------------------------------------------ quick tables

export type GenKind =
  | "names"
  | "tavern"
  | "shop"
  | "rumor"
  | "trinket"
  | "loot"
  | "encounter"
  | "weather"
  | "quest"
  | "room";

export const GEN_KINDS: GenKind[] = ["names", "tavern", "shop", "rumor", "trinket", "loot", "encounter", "weather", "quest", "room"];

export interface GenLine {
  /** Bold label ("Owner", "Krčmář"). */
  label?: string;
  text?: string;
  /** Bulleted sub-items (wares, patrons, names...). */
  items?: string[];
  /** Highlight as a callout when saved / shown. */
  tone?: "info" | "danger" | "note" | "warning";
}

export interface GenResult {
  id: string;
  kind: GenKind;
  setting: GenSetting;
  /** Title of the result (used as the page title on save). */
  title: string;
  subtitle?: string;
  lines: GenLine[];
}

export interface GenOption {
  id: string;
  label: string;
}

export interface GeneratorDef {
  kind: GenKind;
  /** Card title in the pack language. */
  title: string;
  description: string;
  /** Optional select shown on the card (shop kind, CR band, terrain, season, room kind). */
  option?: { label: string; values: GenOption[] };
  run: (option?: string) => GenResult;
}

export const FANTASY_SHOP_KINDS = [
  "general",
  "smith",
  "alchemist",
  "magic",
  "tailor",
  "books",
  "fletcher",
  "jeweler",
  "stable",
  "curio",
] as const;
export type FantasyShopKind = (typeof FANTASY_SHOP_KINDS)[number];

export const BOHEMIA_SHOP_KINDS = [
  "kupec",
  "kovar",
  "korenar",
  "soukenik",
  "zlatnik",
  "sedlar",
  "zbrojir",
  "pisar",
  "pekar",
  "trh",
] as const;
export type BohemiaShopKind = (typeof BOHEMIA_SHOP_KINDS)[number];
