/** Labels for NPC fields, stat blocks and documents in both languages. */
import type { AgeCategory, Gender, Lang, Lean } from "./types";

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

/** Labels for the NPC card rows in the UI (always Czech chrome; field names also used for fantasy). */
export const FIELD_LABELS_CS = {
  name: "Jméno",
  origin: "Stav / původ",
  age: "Věk",
  occupation: "Povolání",
  appearance: "Vzhled",
  voice: "Hlas",
  mannerism: "Zvyk",
  interaction: "Jedná s lidmi",
  talent: "Nadání",
  ideal: "Ideál",
  bond: "Pouto",
  flaw: "Slabost",
  secret: "Tajemství",
  goal: "Cíl",
  hook: "Háček",
  role: "Herní role",
  stats: "Hodnoty",
  notes: "Poznámky",
} as const;
