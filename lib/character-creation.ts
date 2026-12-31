/**
 * Rules for the "Create character" guide on the sheet (components/characters/CreateCharacterDialog.tsx):
 * what each class of the 14th-century game needs at level 1 – key abilities, number of skills, starting gear.
 * Texts are game content in Czech (like lib/character-templates.ts), not UI strings.
 */
import { type AbilityKey, type CharacterData, type Counter, type Feature, type SheetItem, type SkillId, ABILITY_KEYS, abilityMod, hitDie, uid } from "./character";
import { characterTemplates } from "./character-templates";

export interface GearPack {
  name: string;
  items: () => SheetItem[];
}

export interface ClassGuide {
  /** Template id in characterTemplates(). */
  template: string;
  /** Lower-case class names this guide is for. */
  names: string[];
  /** Abilities worth the best rolls, most important first. */
  key: AbilityKey[];
  advice: string;
  /** Skill proficiencies from the class (the background adds BACKGROUND_SKILLS). */
  skills: number;
  packs: GearPack[];
}

export const BACKGROUND_SKILLS = 2;
/** Six rolls of 4d6, the lowest die dropped. */
export const ABILITY_ROLL = "4d6kh3";
export const STANDARD_ARRAY = [15, 14, 13, 12, 10, 8];
/** Starting money: this many silver coins. */
export const MONEY_ROLL = "2d6";

const gear = (name: string, text = "", qty = 1): SheetItem => ({ id: uid(), name, qty, equipped: false, kind: "gear", text, mods: [] });
const weapon = (name: string, damage: string, type: string, ability: "str" | "dex" | "finesse", extra: { damage2?: string; range?: string; qty?: number; equipped?: boolean; text?: string } = {}): SheetItem => ({
  id: uid(),
  name,
  qty: extra.qty ?? 1,
  equipped: extra.equipped ?? true,
  kind: "weapon",
  text: extra.text ?? "",
  weapon: { damage, type, ability, prof: true, ...(extra.damage2 ? { damage2: extra.damage2 } : {}), ...(extra.range ? { range: extra.range } : {}) },
  mods: [],
});
const armor = (name: string, base: number, dexMax: number | null, stealthDis = false): SheetItem => ({
  id: uid(),
  name,
  qty: 1,
  equipped: true,
  kind: "armor",
  text: "",
  armor: { base, dexMax },
  mods: stealthDis ? [{ id: uid(), on: "skill.stealth", v: "dis" }] : [],
});
const shield = (name = "Štít"): SheetItem => ({ id: uid(), name, qty: 1, equipped: true, kind: "shield", text: "", shield: 2, mods: [] });

const travel = (): SheetItem[] => [gear("Tlumok", "Deka, křesadlo, měch na vodu, kus provazu."), gear("Jídlo na cestu", "Chléb, sýr, uzené.", 3)];

const GUIDES: ClassGuide[] = [
  {
    template: "bohemia-warrior",
    names: ["válečník", "valecnik", "bojovník", "fighter", "warrior"],
    key: ["str", "con", "dex"],
    advice: "Nejlepší hod dej do Síly (nebo do Obratnosti, chceš-li střílet či šermovat lehkou zbraní), druhý do Odolnosti.",
    skills: 2,
    packs: [
      { name: "Meč a štít", items: () => [weapon("Meč", "1d8", "sečné", "str", { damage2: "1d10" }), shield(), armor("Kroužková košile", 16, 0, true), weapon("Dýka", "1d4", "bodné", "finesse", { range: "dostřel 6/18 m", equipped: false }), ...travel()] },
      { name: "Obouruční zbraň", items: () => [weapon("Obouruční sekera", "1d12", "sečné", "str"), armor("Kroužková košile", 16, 0, true), weapon("Dýka", "1d4", "bodné", "finesse", { range: "dostřel 6/18 m", equipped: false }), ...travel()] },
      { name: "Střelec", items: () => [weapon("Kuše", "1d8", "bodné", "dex", { range: "dostřel 24/96 m" }), gear("Šipky do kuše", "", 20), weapon("Tesák", "1d6", "sečné", "finesse"), armor("Prošívanice s koženým kabátcem", 12, null), ...travel()] },
    ],
  },
  {
    template: "bohemia-rogue",
    names: ["tulák", "tulak", "zloděj", "rogue"],
    key: ["dex", "cha", "int"],
    advice: "Nejlepší hod dej do Obratnosti. Druhý podle toho, jestli chceš lidi oblbovat (Charisma), nebo všechno prokouknout (Moudrost).",
    skills: 4,
    packs: [
      { name: "Nože a paklíče", items: () => [weapon("Tesák", "1d6", "sečné", "finesse"), weapon("Dýka", "1d4", "bodné", "finesse", { range: "dostřel 6/18 m", qty: 2 }), armor("Kožený kabátec", 11, null), gear("Zlodějské náčiní", "Paklíče, pilník, drát, zrcátko."), ...travel()] },
      { name: "Kuše ze zálohy", items: () => [weapon("Lehká kuše", "1d8", "bodné", "dex", { range: "dostřel 24/96 m" }), gear("Šipky do kuše", "", 20), weapon("Dýka", "1d4", "bodné", "finesse", { range: "dostřel 6/18 m" }), armor("Kožený kabátec", 11, null), gear("Zlodějské náčiní", "Paklíče, pilník, drát, zrcátko."), ...travel()] },
    ],
  },
  {
    template: "bohemia-monk",
    names: ["mnich", "monk"],
    key: ["dex", "wis", "con"],
    advice: "Nejlepší hody dej do Obratnosti a Moudrosti – obě ti zvedají obranné číslo, protože nenosíš zbroj.",
    skills: 2,
    packs: [
      { name: "Hůl a kutna", items: () => [weapon("Hůl", "1d6", "drtivé", "finesse", { damage2: "1d8" }), gear("Kutna a růženec"), gear("Bylinkářské náčiní", "Hmoždíř, plátno, sušené byliny."), ...travel()] },
      { name: "Krátký meč pod kutnou", items: () => [weapon("Krátký meč", "1d6", "bodné", "finesse"), gear("Kutna a růženec"), gear("Bylinkářské náčiní", "Hmoždíř, plátno, sušené byliny."), ...travel()] },
    ],
  },
  {
    template: "bohemia-barbarian",
    names: ["barbar", "barbarian"],
    key: ["str", "con", "dex"],
    advice: "Nejlepší hod dej do Síly, druhý do Odolnosti – bez zbroje ti Odolnost zvedá i obranné číslo.",
    skills: 2,
    packs: [
      { name: "Velká sekera", items: () => [weapon("Obouruční sekera", "1d12", "sečné", "str"), weapon("Vrhací sekerka", "1d6", "sečné", "str", { range: "dostřel 6/18 m", qty: 2, equipped: false }), ...travel()] },
      { name: "Kopí a štít", items: () => [weapon("Kopí", "1d6", "bodné", "str", { damage2: "1d8", range: "dostřel 6/18 m" }), shield("Dřevěný štít"), weapon("Vrhací sekerka", "1d6", "sečné", "str", { range: "dostřel 6/18 m", qty: 2, equipped: false }), ...travel()] },
    ],
  },
];

const FALLBACK: ClassGuide = {
  template: "",
  names: [],
  key: [],
  advice: "Nejlepší hod dej do vlastnosti, kterou bude tvoje postava používat nejčastěji.",
  skills: 2,
  packs: [{ name: "Poutník", items: () => [weapon("Dýka", "1d4", "bodné", "finesse", { range: "dostřel 6/18 m" }), weapon("Hůl", "1d6", "drtivé", "str", { damage2: "1d8", equipped: false }), ...travel()] }],
};

export const classGuides = () => GUIDES;

export function guideFor(klass: string): ClassGuide {
  const k = klass.trim().toLowerCase();
  return GUIDES.find((g) => g.names.some((n) => k.startsWith(n))) ?? FALLBACK;
}

/** The sheet with a class template applied; who plays it, notes and counters stay. */
export function applyTemplate(d: CharacterData, templateId: string): CharacterData {
  const t = characterTemplates().find((x) => x.id === templateId);
  if (!t) return d;
  return { ...d, ...t.build(), player: d.player, notes: d.notes, panels: d.panels, counters: d.counters, background: d.background, ancestry: d.ancestry };
}

/** Level-1 features where the player picks one of several ("Bojový styl: …"). */
export function choiceGroups(features: Feature[]): { label: string; options: Feature[] }[] {
  const groups = new Map<string, Feature[]>();
  for (const f of features) {
    if ((f.level ?? 1) > 1 || f.asi) continue;
    const i = f.name.indexOf(":");
    if (i <= 0) continue;
    const label = f.name.slice(0, i).trim();
    groups.set(label, [...(groups.get(label) ?? []), f]);
  }
  return [...groups].filter(([, o]) => o.length > 1).map(([label, options]) => ({ label, options }));
}

/** Vices for the "who are you" step (roll a d8 or pick). */
export const VICES = [
  "Pije, dokud stojí – a pak ještě vsedě.",
  "Kostky a vrhcáby: prohraje i to, co mu nepatří.",
  "Neodolá ženské (nebo mužské) sukni.",
  "Žere za tři a platit nechává druhé.",
  "Chlubí se činy, které nikdy nevykonal.",
  "Půjčuje si a nevrací.",
  "Po třetím korbelu se pere s kýmkoli.",
  "Slíbí cokoli komukoli, hlavně když se pije.",
];

/** Ready-made counters offered on the sheet. */
export const counterPresets = (): Omit<Counter, "id">[] => [
  {
    name: "Opilost",
    value: 0,
    max: 5,
    text: "Každý korbel navíc = +1. Kuráž roste, nohy a rozum slábnou. Na 5 padáš pod stůl.",
    mods: [
      { id: uid(), on: "check.dex", v: "-1" },
      { id: uid(), on: "check.wis", v: "-1" },
      { id: uid(), on: "save.wis", v: "+1", when: "proti strachu" },
    ],
  },
  {
    name: "Kocovina",
    value: 0,
    max: 3,
    text: "Hlava jako škopek. Uber 1 po pořádném jídle, po koupeli, po spánku – nebo po dalším korbelu (pak ale přičti Opilost).",
    mods: [
      { id: uid(), on: "check", v: "-1" },
      { id: uid(), on: "init", v: "-1" },
    ],
  },
];

export interface CreationChoices {
  name: string;
  abilities: Record<AbilityKey, number>;
  skills: SkillId[];
  /** Ids of the chosen "pick one" features. */
  picked: string[];
  items: SheetItem[] | null;
  coins: number | null;
  background: string;
  vice: string;
}

/** The finished level-1 character. `base` = the sheet with the class template already applied. */
export function buildCharacter(base: CharacterData, c: CreationChoices): CharacterData {
  const groups = choiceGroups(base.features);
  const inGroup = new Set(groups.flatMap((g) => g.options.map((o) => o.id)));
  const hp = Math.max(1, hitDie(base) + abilityMod(c.abilities.con));
  const viceLine = c.vice.trim() ? `Neřest: ${c.vice.trim()}` : "";
  const notes = viceLine && !base.notes.includes(viceLine) ? [base.notes.trim(), viceLine].filter(Boolean).join("\n") : base.notes;
  return {
    ...base,
    level: 1,
    abilities: Object.fromEntries(ABILITY_KEYS.map((a) => [a, c.abilities[a]])) as Record<AbilityKey, number>,
    skills: Object.fromEntries(c.skills.map((s) => [s, 1])) as CharacterData["skills"],
    hp,
    maxHp: hp,
    tempHp: 0,
    hitDiceUsed: 0,
    deathSaves: { success: 0, fail: 0 },
    features: base.features.map((f) => ({
      ...f,
      ...(inGroup.has(f.id) ? { active: c.picked.includes(f.id) } : {}),
      ...(f.uses ? { uses: { ...f.uses, used: 0 } } : {}),
      ...(f.asi ? { asi: ["", ""] as (AbilityKey | "")[] } : {}),
    })),
    items: c.items ?? base.items,
    coins: c.coins ?? base.coins,
    background: c.background.trim(),
    notes,
  };
}
