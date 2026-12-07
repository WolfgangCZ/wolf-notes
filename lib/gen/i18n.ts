/**
 * Labels for NPC fields, stat blocks and documents in both languages.
 * Labels (chrome) follow the app language (`uiLang()`); generated CONTENT stays in the setting's language
 * (Bohemia → Czech, Fantasy → English).
 */
import { getLang, tr } from "@/lib/i18n";
import type { AgeCategory, Gender, GenKind, GenSetting, Lang, Lean } from "./types";

/** Current app language (Settings → Language). */
export const uiLang = (): Lang => getLang();

export const LEAN_LABELS: Record<Lang, Record<Lean, string>> = {
  en: { good: "good", evil: "evil", lawful: "lawful", chaotic: "chaotic", neutral: "neutral", any: "any" },
  cs: { good: "dobro", evil: "zlo", lawful: "zákon", chaotic: "chaos", neutral: "neutralita", any: "cokoli" },
};

const AGE_EN: Record<AgeCategory, string> = {
  young: "young",
  adult: "adult",
  middle: "middle-aged",
  old: "old",
  venerable: "venerable",
};

export function ageLabel(lang: Lang, cat: AgeCategory, gender: Gender): string {
  if (lang === "en") return AGE_EN[cat];
  const f = gender === "f";
  switch (cat) {
    case "young":
      return f ? "mladá" : "mladý";
    case "adult":
      return "v nejlepších letech";
    case "middle":
      return "ve středních letech";
    case "old":
      return f ? "stará" : "starý";
    case "venerable":
      return f ? "stařena" : "kmet";
  }
}

export const yearsLabel = (lang: Lang, years: number) => {
  if (lang === "en") return `${years} years`;
  const m10 = years % 10;
  const m100 = years % 100;
  if (years === 1) return "1 rok";
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return `${years} roky`;
  return `${years} let`;
};

export interface DocLabels {
  ageOrigin: string;
  occupation: string;
  role: string;
  pronouns: string;
  atAGlance: string;
  appearance: string;
  voice: string;
  mannerism: string;
  talent: string;
  personality: string;
  interaction: string;
  ideal: string;
  bond: string;
  flaw: string;
  wants: string;
  goal: string;
  hook: string;
  secret: string;
  stats: string;
  ac: string;
  hp: string;
  speed: string;
  init: string;
  cr: string;
  prof: string;
  score: string;
  mod: string;
  skills: string;
  senses: string;
  languages: string;
  traits: string;
  actions: string;
  reactions: string;
  multiattack: string;
  spellcasting: string;
  melee: string;
  ranged: string;
  toHit: string;
  hit: string;
  damage: string;
  save: string;
  dc: string;
  onSave: string;
  notes: string;
  interactions: string;
  sessionPlaceholder: string;
  xp: string;
  origin: string;
  age: string;
  name: string;
  lean: string;
  tip: string;
}

export const DOC_LABELS: Record<Lang, DocLabels> = {
  en: {
    ageOrigin: "Ancestry / age",
    occupation: "Occupation",
    role: "Stat role",
    pronouns: "Pronouns",
    atAGlance: "At a glance",
    appearance: "Look",
    voice: "Voice",
    mannerism: "Mannerism",
    talent: "Talent",
    personality: "Personality",
    interaction: "With others",
    ideal: "Ideal",
    bond: "Bond",
    flaw: "Flaw",
    wants: "Wants",
    goal: "Goal",
    hook: "Hook",
    secret: "Secrets (DM only)",
    stats: "Stats",
    ac: "Armor Class",
    hp: "Hit Points",
    speed: "Speed",
    init: "Initiative",
    cr: "Challenge",
    prof: "Prof. bonus",
    score: "Score",
    mod: "Mod",
    skills: "Skills",
    senses: "Senses",
    languages: "Languages",
    traits: "Traits",
    actions: "Actions",
    reactions: "Reactions",
    multiattack: "Multiattack",
    spellcasting: "Spellcasting",
    melee: "Melee Weapon Attack",
    ranged: "Ranged Attack",
    toHit: "to hit",
    hit: "Hit",
    damage: "damage",
    save: "saving throw",
    dc: "DC",
    onSave: "save",
    notes: "Notes",
    interactions: "Interactions",
    sessionPlaceholder: "Session — what happened.",
    xp: "XP",
    origin: "Ancestry",
    age: "Age",
    name: "Name",
    lean: "lean",
    tip: "Tip",
  },
  cs: {
    ageOrigin: "Původ / věk",
    occupation: "Povolání",
    role: "Herní role",
    pronouns: "Rod",
    atAGlance: "Na první pohled",
    appearance: "Vzhled",
    voice: "Hlas",
    mannerism: "Zvyk",
    talent: "Nadání",
    personality: "Povaha",
    interaction: "Jedná s lidmi",
    ideal: "Ideál",
    bond: "Pouto",
    flaw: "Slabost",
    wants: "Co chce",
    goal: "Cíl",
    hook: "Háček pro družinu",
    secret: "Tajemství (jen pro PJ)",
    stats: "Herní hodnoty",
    ac: "OČ",
    hp: "Životy",
    speed: "Rychlost",
    init: "Iniciativa",
    cr: "Nebezpečnost",
    prof: "Zdatnostní bonus",
    score: "Hodnota",
    mod: "Oprava",
    skills: "Dovednosti",
    senses: "Smysly",
    languages: "Jazyky",
    traits: "Vlastnosti",
    actions: "Útoky a akce",
    reactions: "Reakce",
    multiattack: "Vícenásobný útok",
    spellcasting: "Kouzla",
    melee: "Útok zbraní na blízko",
    ranged: "Útok na dálku",
    toHit: "na zásah",
    hit: "Zásah",
    damage: "zranění",
    save: "záchranný hod",
    dc: "SO",
    onSave: "záchranný hod",
    notes: "Poznámky",
    interactions: "Setkání",
    sessionPlaceholder: "Sezení — co se stalo.",
    xp: "ZK",
    origin: "Stav / původ",
    age: "Věk",
    name: "Jméno",
    lean: "sklon",
    tip: "Tip",
  },
};

/** Doc / stat-block labels in the app language. */
export const docLabels = (): DocLabels => DOC_LABELS[uiLang()];

export interface GeneratorChrome {
  title: string;
  description: string;
  /** Label of the card's option select (kind, challenge, terrain, …). */
  optionLabel?: string;
}

/** Quick-table card title / description in the app language. */
export function generatorChrome(setting: GenSetting, kind: GenKind): GeneratorChrome | undefined {
  const bohemia = setting === "bohemia";
  switch (kind) {
    case "names":
      return bohemia
        ? { title: tr("Names", "Jména"), description: tr("Ten names across estates and origins.", "Deset jmen napříč stavy a původem.") }
        : { title: tr("Names", "Jména"), description: tr("10 random names with ancestry and trade.", "10 náhodných jmen s rasou a řemeslem.") };
    case "tavern":
      return bohemia
        ? { title: tr("Inn", "Krčma"), description: tr("Inn, innkeeper, house special, guests and a rumor.", "Krčma, krčmář, specialita, hosté a klep.") }
        : {
            title: tr("Tavern", "Hostinec"),
            description: tr("Name, mood, owner, food & drink, patrons, a rumor.", "Název, nálada, hostinský, jídlo a pití, hosté, klep."),
          };
    case "shop":
      return bohemia
        ? {
            title: tr("Shop & craftsman", "Krám a řemeslník"),
            description: tr("Master, guild, wares with prices and a quirk.", "Mistr, cech, zboží s cenami a zvláštnost."),
            optionLabel: tr("Kind", "Druh"),
          }
        : {
            title: tr("Shop", "Obchod"),
            description: tr("Shop name, owner, wares with prices, a quirk.", "Název, majitel, zboží s cenami, zvláštnost."),
            optionLabel: tr("Kind", "Druh"),
          };
    case "rumor":
      return bohemia
        ? { title: tr("Rumors & tales", "Klepy a pověsti"), description: tr("Three rumors — true, false and half-true.", "Tři klepy — pravdivé, lživé i napůl.") }
        : { title: tr("Rumors", "Klepy"), description: tr("Three rumors, marked true or false.", "Tři klepy s vyznačením, zda jsou pravdivé.") };
    case "trinket":
      return bohemia
        ? {
            title: tr("Trinkets & finds", "Drobnosti a nálezy"),
            description: tr("Three small things from a pocket, a chest or the dust.", "Tři drobnosti z kapsy, truhly či prachu."),
          }
        : { title: tr("Trinkets", "Drobnosti"), description: tr("Three odd little items.", "Tři podivné drobnosti.") };
    case "loot":
      return bohemia
        ? {
            title: tr("Loot & finds", "Kořist a nálezy"),
            description: tr("Coins, valuables and rarely something special.", "Mince, cennosti a vzácně něco zvláštního."),
            optionLabel: tr("Challenge", "Nebezpečnost"),
          }
        : {
            title: tr("Loot", "Kořist"),
            description: tr("Coins, gems, art and maybe a magic item.", "Mince, drahokamy, umělecké předměty a možná kouzelný předmět."),
            optionLabel: tr("Challenge", "Nebezpečnost"),
          };
    case "encounter":
      return bohemia
        ? {
            title: tr("Road encounter", "Setkání na cestách"),
            description: tr("Who, how many, what they are doing and a twist.", "Kdo, kolik, co dělají a jaký je zvrat."),
            optionLabel: tr("Terrain", "Krajina"),
          }
        : {
            title: tr("Encounter", "Setkání"),
            description: tr("Creatures, what they're doing and a twist.", "Tvorové, co dělají, a zvrat."),
            optionLabel: tr("Terrain", "Krajina"),
          };
    case "weather":
      return bohemia
        ? {
            title: tr("Weather", "Počasí"),
            description: tr("Weather by season with a game effect.", "Počasí podle ročního období s herním dopadem."),
            optionLabel: tr("Season", "Roční období"),
          }
        : {
            title: tr("Weather", "Počasí"),
            description: tr("Today's weather with a mechanical note.", "Dnešní počasí s herním dopadem."),
            optionLabel: tr("Season", "Roční období"),
          };
    case "quest":
      return bohemia
        ? { title: tr("Job / hook", "Zakázka / háček"), description: tr("Patron, task, complication and reward.", "Zadavatel, úkol, komplikace a odměna.") }
        : { title: tr("Quest hook", "Háček pro výpravu"), description: tr("Patron, task, complication and reward.", "Zadavatel, úkol, komplikace a odměna.") };
    case "room":
      return bohemia
        ? {
            title: tr("Place description", "Popis místa"),
            description: tr("What you see, hear and smell, and what is odd.", "Co je vidět, slyšet, cítit a co je divné."),
            optionLabel: tr("Place", "Místo"),
          }
        : {
            title: tr("Room dressing", "Popis místnosti"),
            description: tr("Sight, sound, smell, feature and maybe a hazard.", "Co je vidět, slyšet, cítit, zvláštnost a možná nebezpečí."),
            optionLabel: tr("Place", "Místo"),
          };
    default:
      return undefined;
  }
}
