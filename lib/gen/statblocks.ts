/**
 * D&D 5e-compatible stat blocks for generic NPC roles (approximations in our own format; names of the
 * generic SRD roles only). Numbers are computed from ability scores + proficiency, so jittered scores and
 * origin bonuses always produce consistent to-hit / damage / DC values.
 *
 * In the "bohemia" setting magic is replaced by mundane features (prayers, herbalism, alchemy powders)
 * and the archmage role is not offered.
 */
import { uiLang } from "./i18n";
import { formula, pick, rollRange, signed, type Rng } from "./random";
import {
  ABILITY_KEYS,
  type AbilityKey,
  type Abilities,
  type GenSetting,
  type Lang,
  type NpcAction,
  type NpcRole,
  type NpcStats,
  type OriginDef,
  settingLang,
} from "./types";

export type L = { en: string; cs: string };

export const ABILITY_LABELS: Record<Lang, Record<AbilityKey, string>> = {
  en: { str: "STR", dex: "DEX", con: "CON", int: "INT", wis: "WIS", cha: "CHA" },
  cs: { str: "SÍL", dex: "OBR", con: "ODL", int: "INT", wis: "MDR", cha: "CHA" },
};

export const abilityMod = (score: number) => Math.floor((score - 10) / 2);

export const DMG: Record<string, L> = {
  slashing: { en: "slashing", cs: "sečné" },
  piercing: { en: "piercing", cs: "bodné" },
  bludgeoning: { en: "bludgeoning", cs: "drtivé" },
  fire: { en: "fire", cs: "ohnivé" },
  poison: { en: "poison", cs: "jedové" },
  radiant: { en: "radiant", cs: "zářivé" },
  cold: { en: "cold", cs: "chladné" },
  lightning: { en: "lightning", cs: "bleskové" },
  force: { en: "force", cs: "silové" },
};

export const reach: L = { en: "reach 5 ft.", cs: "dosah 1,5 m" };
export const rng = (a: number, b: number): L => ({
  en: `range ${a}/${b} ft.`,
  cs: `dostřel ${fmtM(a * 0.3)}/${fmtM(b * 0.3)} m`,
});
export const fmtM = (m: number) => (Number.isInteger(m) ? String(m) : m.toFixed(1).replace(".", ","));

export interface ActionDef {
  name: L;
  kind: NpcAction["kind"];
  /** attack / damage ability (melee & ranged) */
  ability?: AbilityKey;
  dice?: string;
  dmg?: keyof typeof DMG;
  /** spell attacks / spell damage don't add the ability modifier to damage */
  noDmgMod?: boolean;
  range?: L;
  /** "save" actions: ability that sets the DC and the ability the target saves with */
  dcAbility?: AbilityKey;
  save?: AbilityKey;
  text?: L;
}

export interface SkillDef {
  name: L;
  ability: AbilityKey;
  expertise?: boolean;
}

interface RoleVariant {
  label: L;
  acNote?: L;
  cr?: string;
  multiattack?: L;
  actions?: ActionDef[];
  features?: L[];
  reactions?: L[];
  spellcasting?: L;
}

interface RoleDef extends RoleVariant {
  ac: number;
  acNote: L;
  hd: number;
  abilities: Abilities;
  cr: string;
  skills?: SkillDef[];
  perceptive?: boolean;
  actions: ActionDef[];
  /** Overrides for the low-magic Bohemia setting. */
  bohemia?: RoleVariant;
}

const A = (str: number, dex: number, con: number, int: number, wis: number, cha: number): Abilities => ({
  str,
  dex,
  con,
  int,
  wis,
  cha,
});

export const SK = {
  perception: { name: { en: "Perception", cs: "Vnímání" }, ability: "wis" },
  stealth: { name: { en: "Stealth", cs: "Nenápadnost" }, ability: "dex" },
  athletics: { name: { en: "Athletics", cs: "Atletika" }, ability: "str" },
  deception: { name: { en: "Deception", cs: "Klamání" }, ability: "cha" },
  insight: { name: { en: "Insight", cs: "Vhled" }, ability: "wis" },
  persuasion: { name: { en: "Persuasion", cs: "Přesvědčování" }, ability: "cha" },
  intimidation: { name: { en: "Intimidation", cs: "Zastrašování" }, ability: "cha" },
  medicine: { name: { en: "Medicine", cs: "Lékařství" }, ability: "wis" },
  religion: { name: { en: "Religion", cs: "Náboženství" }, ability: "int" },
  history: { name: { en: "History", cs: "Historie" }, ability: "int" },
  arcana: { name: { en: "Arcana", cs: "Učenost" }, ability: "int" },
  investigation: { name: { en: "Investigation", cs: "Pátrání" }, ability: "int" },
  survival: { name: { en: "Survival", cs: "Přežití" }, ability: "wis" },
  nature: { name: { en: "Nature", cs: "Příroda" }, ability: "int" },
  sleight: { name: { en: "Sleight of Hand", cs: "Čachry" }, ability: "dex" },
  acrobatics: { name: { en: "Acrobatics", cs: "Akrobacie" }, ability: "dex" },
  performance: { name: { en: "Performance", cs: "Vystupování" }, ability: "cha" },
} satisfies Record<string, SkillDef>;

export const parry = (n: number): L => ({
  en: `Parry. Adds +${n} to AC against one melee attack that would hit; needs a weapon in hand and must see the attacker.`,
  cs: `Kryt. Přičte +${n} k OČ proti jednomu útoku na blízko, který by zasáhl; musí držet zbraň a vidět útočníka.`,
});

// ------------------------------------------------------------------ role definitions

const ROLES: Record<NpcRole, RoleDef> = {
  commoner: {
    label: { en: "Commoner", cs: "Prostý člověk" },
    ac: 10,
    acNote: { en: "no armor", cs: "bez zbroje" },
    hd: 1,
    abilities: A(10, 10, 10, 10, 10, 10),
    cr: "0",
    actions: [{ name: { en: "Club", cs: "Kyj" }, kind: "melee", ability: "str", dice: "1d4", dmg: "bludgeoning", range: reach }],
    bohemia: {
      label: { en: "Commoner", cs: "Prostý člověk" },
      actions: [{ name: { en: "Flail", cs: "Cep nebo hůl" }, kind: "melee", ability: "str", dice: "1d4", dmg: "bludgeoning", range: reach }],
    },
  },
  guard: {
    label: { en: "Guard", cs: "Strážný" },
    ac: 16,
    acNote: { en: "chain shirt, shield", cs: "kroužková košile, štít" },
    hd: 2,
    abilities: A(13, 12, 12, 10, 11, 10),
    cr: "1/8",
    skills: [SK.perception],
    perceptive: true,
    actions: [
      {
        name: { en: "Spear", cs: "Kopí" },
        kind: "melee",
        ability: "str",
        dice: "1d6",
        dmg: "piercing",
        range: { en: "reach 5 ft. or thrown 20/60 ft.", cs: "dosah 1,5 m nebo vrh 6/18 m" },
      },
    ],
    bohemia: {
      label: { en: "Guard", cs: "Zbrojnoš / ponocný" },
      actions: [{ name: { en: "Halberd", cs: "Sudlice" }, kind: "melee", ability: "str", dice: "1d8", dmg: "slashing", range: reach }],
    },
  },
  bandit: {
    label: { en: "Bandit", cs: "Bandita" },
    ac: 12,
    acNote: { en: "leather armor", cs: "kožená zbroj" },
    hd: 2,
    abilities: A(11, 12, 12, 10, 10, 10),
    cr: "1/8",
    actions: [
      { name: { en: "Scimitar", cs: "Šavle" }, kind: "melee", ability: "dex", dice: "1d6", dmg: "slashing", range: reach },
      { name: { en: "Light crossbow", cs: "Lehká kuše" }, kind: "ranged", ability: "dex", dice: "1d8", dmg: "piercing", range: rng(80, 320) },
    ],
    bohemia: {
      label: { en: "Bandit", cs: "Lapka" },
      acNote: { en: "padded jack", cs: "prošívanice" },
      actions: [
        { name: { en: "Falchion", cs: "Tesák" }, kind: "melee", ability: "dex", dice: "1d6", dmg: "slashing", range: reach },
        { name: { en: "Light crossbow", cs: "Lehká kuše" }, kind: "ranged", ability: "dex", dice: "1d8", dmg: "piercing", range: rng(80, 320) },
      ],
    },
  },
  thug: {
    label: { en: "Thug", cs: "Hrdlořez" },
    ac: 11,
    acNote: { en: "leather armor", cs: "kožená zbroj" },
    hd: 5,
    abilities: A(15, 11, 14, 10, 10, 11),
    cr: "1/2",
    skills: [SK.intimidation],
    multiattack: { en: "Makes two melee attacks.", cs: "Provede dva útoky na blízko." },
    features: [
      {
        en: "Gang Up. Has advantage on an attack roll when an ally that isn't incapacitated stands within 5 ft. of the target.",
        cs: "Ve smečce. Má výhodu na hod na útok, pokud je do 1,5 m od cíle jeho spojenec, který není neschopný.",
      },
    ],
    actions: [
      { name: { en: "Mace", cs: "Palcát" }, kind: "melee", ability: "str", dice: "1d6", dmg: "bludgeoning", range: reach },
      { name: { en: "Heavy crossbow", cs: "Těžká kuše" }, kind: "ranged", ability: "dex", dice: "1d10", dmg: "piercing", range: rng(100, 400) },
    ],
  },
  cultist: {
    label: { en: "Cultist", cs: "Kultista" },
    ac: 12,
    acNote: { en: "leather armor", cs: "kožená zbroj" },
    hd: 2,
    abilities: A(11, 12, 10, 10, 11, 10),
    cr: "1/8",
    skills: [SK.deception, SK.religion],
    features: [
      {
        en: "Zealot. Advantage on saving throws against being charmed or frightened.",
        cs: "Zélota. Výhoda na záchranné hody proti zmámení a vystrašení.",
      },
    ],
    actions: [{ name: { en: "Sickle-knife", cs: "Srp" }, kind: "melee", ability: "dex", dice: "1d6", dmg: "slashing", range: reach }],
    bohemia: {
      label: { en: "Zealot", cs: "Sektář / flagelant" },
      acNote: { en: "rough habit", cs: "hrubá kutna" },
      actions: [{ name: { en: "Weighted scourge", cs: "Důtky s olůvky" }, kind: "melee", ability: "dex", dice: "1d6", dmg: "bludgeoning", range: reach }],
    },
  },
  acolyte: {
    label: { en: "Acolyte", cs: "Akolyta" },
    ac: 10,
    acNote: { en: "no armor", cs: "bez zbroje" },
    hd: 2,
    abilities: A(10, 10, 10, 10, 14, 11),
    cr: "1/4",
    skills: [SK.medicine, SK.religion],
    actions: [
      { name: { en: "Club", cs: "Kyj" }, kind: "melee", ability: "str", dice: "1d4", dmg: "bludgeoning", range: reach },
      {
        name: { en: "Sacred Flame (cantrip)", cs: "Posvátný plamen" },
        kind: "save",
        dcAbility: "wis",
        save: "dex",
        dice: "1d8",
        dmg: "radiant",
        text: { en: "One creature it can see within 60 ft.", cs: "Jeden tvor do 18 m, kterého vidí." },
      },
    ],
    spellcasting: {
      en: "Spellcasting (WIS, save DC {dc}, +{atk} to hit). Cantrips: light, sacred flame, thaumaturgy. 1st level (3 slots): bless, cure wounds, sanctuary.",
      cs: "Sesílání kouzel (MDR, SO {dc}, +{atk} na zásah). Triky: světlo, posvátný plamen, divotvorství. 1. úroveň (3 pozice): požehnání, léčení zranění, útočiště.",
    },
    bohemia: {
      label: { en: "Acolyte", cs: "Nižší klerik / ministrant" },
      acNote: { en: "habit", cs: "kutna" },
      actions: [{ name: { en: "Staff", cs: "Hůl" }, kind: "melee", ability: "str", dice: "1d6", dmg: "bludgeoning", range: reach }],
      features: [
        {
          en: "Prayer (1/day). Up to three allies within 30 ft. add 1d4 to one attack roll or saving throw within the next minute.",
          cs: "Modlitba (1×/den). Až tři spojenci do 9 m si během příští minuty přičtou 1d4 k jednomu hodu na útok nebo záchrannému hodu.",
        },
        {
          en: "Tending (3/day). Spends 1 minute dressing wounds; the creature regains 1d4+2 hit points.",
          cs: "Ošetření (3×/den). Minutu ošetřuje rány; tvor si obnoví 1d4+2 životů.",
        },
      ],
      spellcasting: { en: "", cs: "" },
    },
  },
  priest: {
    label: { en: "Priest", cs: "Kněz" },
    ac: 13,
    acNote: { en: "chain shirt", cs: "kroužková košile" },
    hd: 5,
    abilities: A(10, 10, 12, 13, 16, 13),
    cr: "2",
    skills: [SK.medicine, SK.persuasion, SK.religion],
    actions: [
      { name: { en: "Mace", cs: "Palcát" }, kind: "melee", ability: "str", dice: "1d6", dmg: "bludgeoning", range: reach },
      {
        name: { en: "Sacred Flame (cantrip)", cs: "Posvátný plamen" },
        kind: "save",
        dcAbility: "wis",
        save: "dex",
        dice: "2d8",
        dmg: "radiant",
        text: { en: "One creature it can see within 60 ft.", cs: "Jeden tvor do 18 m, kterého vidí." },
      },
    ],
    features: [
      {
        en: "Holy Strike (1/turn). When it hits with a melee weapon it can expend a spell slot to add 3d6 radiant damage.",
        cs: "Svatý úder (1×/tah). Při zásahu zbraní na blízko může obětovat pozici kouzla a přidat 3d6 zářivého zranění.",
      },
    ],
    spellcasting: {
      en: "Spellcasting (WIS, save DC {dc}, +{atk} to hit). Cantrips: light, sacred flame, thaumaturgy. 1st (4 slots): cure wounds, guiding bolt, sanctuary. 2nd (3): lesser restoration, spiritual weapon. 3rd (2): dispel magic, spirit guardians.",
      cs: "Sesílání kouzel (MDR, SO {dc}, +{atk} na zásah). Triky: světlo, posvátný plamen, divotvorství. 1. úr. (4): léčení zranění, vůdčí střela, útočiště. 2. úr. (3): menší navrácení, duchovní zbraň. 3. úr. (2): rozptýlení magie, ochranní duchové.",
    },
    bohemia: {
      label: { en: "Priest", cs: "Kněz / farář" },
      acNote: { en: "padded jack under the robe", cs: "prošívanice pod rouchem" },
      actions: [{ name: { en: "Mace", cs: "Palcát" }, kind: "melee", ability: "str", dice: "1d6", dmg: "bludgeoning", range: reach }],
      features: [
        {
          en: "Sermon (3/day, bonus action). Allies within 30 ft. who can hear it have advantage on saves against being frightened until the end of its next turn.",
          cs: "Kázání (3×/den, bonusová akce). Spojenci do 9 m, kteří ho slyší, mají do konce jeho příštího tahu výhodu na záchranné hody proti vystrašení.",
        },
        {
          en: "Healer (3/day). 1 minute of care restores 1d8+3 hit points to one creature.",
          cs: "Ranhojič (3×/den). Minuta péče obnoví jednomu tvoru 1d8+3 životů.",
        },
        {
          en: "Authority of the Church. Commoners who share its faith have disadvantage on attack rolls against it until it attacks them.",
          cs: "Autorita církve. Prostí věřící mají nevýhodu na útoky proti němu, dokud je sám nenapadne.",
        },
      ],
      spellcasting: { en: "", cs: "" },
    },
  },
  scout: {
    label: { en: "Scout", cs: "Zvěd" },
    ac: 13,
    acNote: { en: "leather armor", cs: "kožená zbroj" },
    hd: 3,
    abilities: A(11, 14, 12, 11, 13, 11),
    cr: "1/2",
    skills: [SK.nature, SK.perception, SK.stealth, SK.survival],
    perceptive: true,
    multiattack: { en: "Makes two melee or two ranged attacks.", cs: "Provede dva útoky na blízko nebo dva na dálku." },
    features: [
      {
        en: "Sharp Senses. Advantage on Wisdom (Perception) checks that rely on hearing or sight.",
        cs: "Bystré smysly. Výhoda na ověření Moudrosti (Vnímání) založená na sluchu nebo zraku.",
      },
    ],
    actions: [
      { name: { en: "Shortsword", cs: "Krátký meč" }, kind: "melee", ability: "dex", dice: "1d6", dmg: "piercing", range: reach },
      { name: { en: "Longbow", cs: "Dlouhý luk" }, kind: "ranged", ability: "dex", dice: "1d8", dmg: "piercing", range: rng(150, 600) },
    ],
    bohemia: {
      label: { en: "Scout", cs: "Zvěd / myslivec" },
      actions: [
        { name: { en: "Hunting knife", cs: "Lovecký tesák" }, kind: "melee", ability: "dex", dice: "1d6", dmg: "piercing", range: reach },
        { name: { en: "Hunting bow", cs: "Lovecký luk" }, kind: "ranged", ability: "dex", dice: "1d8", dmg: "piercing", range: rng(150, 600) },
      ],
    },
  },
  spy: {
    label: { en: "Spy", cs: "Vyzvědač" },
    ac: 12,
    acNote: { en: "no armor", cs: "bez zbroje" },
    hd: 6,
    abilities: A(10, 15, 10, 12, 14, 16),
    cr: "1",
    skills: [SK.deception, SK.insight, SK.investigation, SK.perception, SK.persuasion, SK.sleight, SK.stealth],
    perceptive: true,
    multiattack: { en: "Makes two melee attacks.", cs: "Provede dva útoky na blízko." },
    features: [
      {
        en: "Quick Wits. Can Dash, Disengage or Hide as a bonus action.",
        cs: "Mrštnost. Může jako bonusovou akci Sprintovat, Odpoutat se nebo Schovat se.",
      },
      {
        en: "Sneak Attack (1/turn). +2d6 damage when it has advantage, or an ally is within 5 ft. of the target.",
        cs: "Zákeřný útok (1×/tah). +2d6 zranění, má-li výhodu nebo je-li do 1,5 m od cíle jeho spojenec.",
      },
    ],
    actions: [
      { name: { en: "Shortsword", cs: "Krátký meč" }, kind: "melee", ability: "dex", dice: "1d6", dmg: "piercing", range: reach },
      { name: { en: "Hand crossbow", cs: "Ruční kuše" }, kind: "ranged", ability: "dex", dice: "1d6", dmg: "piercing", range: rng(30, 120) },
    ],
    bohemia: {
      label: { en: "Spy", cs: "Vyzvědač / posel" },
      actions: [
        { name: { en: "Dagger", cs: "Dýka" }, kind: "melee", ability: "dex", dice: "1d6", dmg: "piercing", range: reach },
        { name: { en: "Throwing knife", cs: "Vrhací nůž" }, kind: "ranged", ability: "dex", dice: "1d4", dmg: "piercing", range: rng(20, 60) },
      ],
    },
  },
  noble: {
    label: { en: "Noble", cs: "Šlechtic" },
    ac: 15,
    acNote: { en: "breastplate", cs: "kyrys" },
    hd: 2,
    abilities: A(11, 12, 11, 12, 14, 16),
    cr: "1/8",
    skills: [SK.deception, SK.insight, SK.persuasion],
    actions: [{ name: { en: "Rapier", cs: "Rapír" }, kind: "melee", ability: "dex", dice: "1d8", dmg: "piercing", range: reach }],
    reactions: [parry(2)],
    bohemia: {
      label: { en: "Noble", cs: "Šlechtic / šlechtična" },
      acNote: { en: "brigandine", cs: "brigantina" },
      actions: [{ name: { en: "Arming sword", cs: "Jednoruční meč" }, kind: "melee", ability: "dex", dice: "1d8", dmg: "slashing", range: reach }],
    },
  },
  veteran: {
    label: { en: "Veteran", cs: "Veterán" },
    ac: 17,
    acNote: { en: "splint", cs: "pásová zbroj" },
    hd: 9,
    abilities: A(16, 13, 14, 10, 11, 10),
    cr: "3",
    skills: [SK.athletics, SK.perception],
    perceptive: true,
    multiattack: {
      en: "Makes two longsword attacks; if it has a shortsword drawn, it can make a shortsword attack too.",
      cs: "Provede dva útoky dlouhým mečem; má-li tasený i krátký meč, může jím ještě jednou zaútočit.",
    },
    actions: [
      { name: { en: "Longsword", cs: "Dlouhý meč" }, kind: "melee", ability: "str", dice: "1d8", dmg: "slashing", range: reach },
      { name: { en: "Shortsword", cs: "Krátký meč" }, kind: "melee", ability: "str", dice: "1d6", dmg: "piercing", range: reach },
      { name: { en: "Heavy crossbow", cs: "Těžká kuše" }, kind: "ranged", ability: "dex", dice: "1d10", dmg: "piercing", range: rng(100, 400) },
    ],
    bohemia: {
      label: { en: "Veteran", cs: "Žoldnéř / vysloužilec" },
      acNote: { en: "plates over mail", cs: "plátky přes kroužkovou zbroj" },
    },
  },
  knight: {
    label: { en: "Knight", cs: "Rytíř" },
    ac: 18,
    acNote: { en: "plate", cs: "plátová zbroj" },
    hd: 8,
    abilities: A(16, 11, 14, 11, 11, 15),
    cr: "3",
    skills: [SK.athletics, SK.intimidation],
    multiattack: { en: "Makes two melee attacks.", cs: "Provede dva útoky na blízko." },
    features: [
      { en: "Steadfast. Advantage on saving throws against being frightened.", cs: "Neochvějný. Výhoda na záchranné hody proti vystrašení." },
      {
        en: "Rally (1/day). For 1 minute, allies within 30 ft. that can hear it add 1d4 to attack rolls and saving throws.",
        cs: "Vůdce (1×/den). Na 1 minutu si spojenci do 9 m, kteří ho slyší, přičítají 1d4 k hodům na útok a záchranným hodům.",
      },
    ],
    actions: [
      { name: { en: "Greatsword", cs: "Obouruční meč" }, kind: "melee", ability: "str", dice: "2d6", dmg: "slashing", range: reach },
      { name: { en: "Heavy crossbow", cs: "Těžká kuše" }, kind: "ranged", ability: "dex", dice: "1d10", dmg: "piercing", range: rng(100, 400) },
    ],
    reactions: [parry(2)],
    bohemia: {
      label: { en: "Knight", cs: "Rytíř / vladyka" },
      actions: [
        { name: { en: "Longsword (two hands)", cs: "Dlouhý meč (obouruč)" }, kind: "melee", ability: "str", dice: "1d10", dmg: "slashing", range: reach },
        { name: { en: "Lance (mounted)", cs: "Kopí (v sedle)" }, kind: "melee", ability: "str", dice: "1d12", dmg: "piercing", range: { en: "reach 10 ft.", cs: "dosah 3 m" } },
      ],
    },
  },
  mage: {
    label: { en: "Mage", cs: "Mág" },
    ac: 12,
    acNote: { en: "15 with mage armor", cs: "15 s mágovou zbrojí" },
    hd: 9,
    abilities: A(9, 14, 11, 17, 12, 11),
    cr: "6",
    skills: [SK.arcana, SK.history],
    actions: [
      { name: { en: "Dagger", cs: "Dýka" }, kind: "melee", ability: "dex", dice: "1d4", dmg: "piercing", range: reach },
      { name: { en: "Fire Bolt (cantrip)", cs: "Ohnivá střela" }, kind: "ranged", ability: "int", dice: "2d10", dmg: "fire", noDmgMod: true, range: { en: "range 120 ft.", cs: "dostřel 36 m" } },
      {
        name: { en: "Fireball (3rd level)", cs: "Ohnivá koule (3. úr.)" },
        kind: "save",
        dcAbility: "int",
        save: "dex",
        dice: "8d6",
        dmg: "fire",
        text: { en: "20-ft. radius within 150 ft.; half on a success.", cs: "Poloměr 6 m do 45 m; při úspěchu poloviční." },
      },
    ],
    spellcasting: {
      en: "Spellcasting (INT, save DC {dc}, +{atk} to hit). Cantrips: fire bolt, light, mage hand, prestidigitation. 1st (4): detect magic, mage armor, magic missile, shield. 2nd (3): misty step, suggestion. 3rd (3): counterspell, fireball, fly. 4th (3): greater invisibility, ice storm. 5th (1): cone of cold.",
      cs: "Sesílání kouzel (INT, SO {dc}, +{atk} na zásah). Triky: ohnivá střela, světlo, mágova ruka, kejkle. 1. úr. (4): odhal magii, mágova zbroj, magická střela, štít. 2. úr. (3): mlžný krok, sugesce. 3. úr. (3): protikouzlo, ohnivá koule, let. 4. úr. (3): větší neviditelnost, ledová bouře. 5. úr. (1): kužel chladu.",
    },
    bohemia: {
      label: { en: "Scholar-alchemist", cs: "Alchymista / učenec" },
      acNote: { en: "scholar's gown", cs: "učenecký talár" },
      cr: "2",
      actions: [
        { name: { en: "Dagger", cs: "Dýka" }, kind: "melee", ability: "dex", dice: "1d4", dmg: "piercing", range: reach },
        { name: { en: "Flask of burning oil", cs: "Baňka s hořlavinou" }, kind: "ranged", ability: "dex", dice: "2d6", dmg: "fire", range: rng(20, 60) },
        {
          name: { en: "Blinding powder (recharge 5–6)", cs: "Oslepující prášek (obnovení 5–6)" },
          kind: "save",
          dcAbility: "int",
          save: "con",
          dice: "1d6",
          dmg: "poison",
          text: {
            en: "5-ft. cloud within 10 ft.; on a failure also blinded until the end of its next turn.",
            cs: "Oblak 1,5 m do 3 m; při neúspěchu je cíl navíc oslepen do konce svého příštího tahu.",
          },
        },
      ],
      features: [
        {
          en: "Learned. Advantage on Intelligence checks about history, medicine, stars and metals.",
          cs: "Učenost. Výhoda na ověření Inteligence o dějinách, lékařství, hvězdách a kovech.",
        },
        {
          en: "Poisons and Antidotes. Knows how to brew a sleeping draught or a remedy in 1 hour with the right herbs.",
          cs: "Jedy a protijedy. Se správnými bylinami za hodinu připraví uspávací nápoj nebo lék.",
        },
      ],
      spellcasting: { en: "", cs: "" },
    },
  },
  gladiator: {
    label: { en: "Gladiator", cs: "Gladiátor" },
    ac: 16,
    acNote: { en: "studded leather, shield", cs: "pobíjená kožená zbroj, štít" },
    hd: 15,
    abilities: A(18, 15, 16, 10, 12, 15),
    cr: "5",
    skills: [SK.athletics, SK.intimidation, SK.performance],
    multiattack: { en: "Makes three melee attacks or two ranged attacks.", cs: "Provede tři útoky na blízko nebo dva na dálku." },
    features: [
      { en: "Steadfast. Advantage on saving throws against being frightened.", cs: "Neochvějný. Výhoda na záchranné hody proti vystrašení." },
    ],
    actions: [
      { name: { en: "Heavy spear", cs: "Těžké kopí" }, kind: "melee", ability: "str", dice: "2d6", dmg: "piercing", range: reach },
      {
        name: { en: "Shield bash", cs: "Úder štítem" },
        kind: "melee",
        ability: "str",
        dice: "2d4",
        dmg: "bludgeoning",
        range: reach,
        text: { en: "Target must succeed on a DC 15 STR save or fall prone.", cs: "Cíl musí uspět v záchranném hodu na Sílu SO 15, jinak upadne." },
      },
    ],
    reactions: [parry(3)],
    bohemia: {
      label: { en: "Master of the sword", cs: "Mistr šermu / zápasník" },
      actions: [
        { name: { en: "Longsword", cs: "Dlouhý meč" }, kind: "melee", ability: "str", dice: "2d6", dmg: "slashing", range: reach },
        {
          name: { en: "Wrestling throw", cs: "Zápasnický chvat" },
          kind: "melee",
          ability: "str",
          dice: "2d4",
          dmg: "bludgeoning",
          range: reach,
          text: { en: "Target must succeed on a DC 15 STR save or fall prone.", cs: "Cíl musí uspět v záchranném hodu na Sílu SO 15, jinak upadne." },
        },
      ],
    },
  },
  assassin: {
    label: { en: "Assassin", cs: "Asasín" },
    ac: 15,
    acNote: { en: "studded leather", cs: "pobíjená kožená zbroj" },
    hd: 12,
    abilities: A(11, 16, 14, 13, 11, 10),
    cr: "8",
    skills: [SK.acrobatics, SK.deception, SK.perception, { ...SK.stealth, expertise: true }],
    perceptive: true,
    multiattack: { en: "Makes two shortsword attacks.", cs: "Provede dva útoky krátkým mečem." },
    features: [
      {
        en: "Ambusher. Advantage on attacks against creatures that haven't acted yet; hits against surprised creatures are critical hits.",
        cs: "Ze zálohy. Výhoda na útoky proti tvorům, kteří ještě nejednali; zásahy proti překvapeným tvorům jsou kritické.",
      },
      {
        en: "Slippery. On a DEX save for half damage it takes none on a success and half on a failure.",
        cs: "Úhyb. Při záchranném hodu na Obratnost na poloviční zranění neutrpí při úspěchu nic a při neúspěchu polovinu.",
      },
      {
        en: "Sneak Attack (1/turn). +4d6 damage when it has advantage or an ally is within 5 ft. of the target.",
        cs: "Zákeřný útok (1×/tah). +4d6 zranění, má-li výhodu nebo je-li do 1,5 m od cíle jeho spojenec.",
      },
    ],
    actions: [
      {
        name: { en: "Shortsword", cs: "Krátký meč" },
        kind: "melee",
        ability: "dex",
        dice: "1d6",
        dmg: "piercing",
        range: reach,
        text: { en: "plus 7d6 poison (DC 15 CON save for half)", cs: "plus 7d6 jedového (záchranný hod na Odolnost SO 15 na polovinu)" },
      },
      { name: { en: "Light crossbow", cs: "Lehká kuše" }, kind: "ranged", ability: "dex", dice: "1d8", dmg: "piercing", range: rng(80, 320) },
    ],
    bohemia: {
      label: { en: "Hired killer", cs: "Nájemný vrah" },
      acNote: { en: "dark padded jack", cs: "tmavá prošívanice" },
    },
  },
  archmage: {
    label: { en: "Archmage", cs: "Arcimág" },
    ac: 12,
    acNote: { en: "15 with mage armor", cs: "15 s mágovou zbrojí" },
    hd: 18,
    abilities: A(10, 14, 12, 20, 15, 16),
    cr: "12",
    skills: [SK.arcana, SK.history],
    features: [{ en: "Spell Ward. Advantage on saving throws against spells and other magical effects.", cs: "Odolnost vůči kouzlům. Výhoda na záchranné hody proti kouzlům a magickým účinkům." }],
    actions: [
      { name: { en: "Dagger", cs: "Dýka" }, kind: "melee", ability: "dex", dice: "1d4", dmg: "piercing", range: reach },
      {
        name: { en: "Cone of Cold (5th level)", cs: "Kužel chladu (5. úr.)" },
        kind: "save",
        dcAbility: "int",
        save: "con",
        dice: "8d8",
        dmg: "cold",
        text: { en: "60-ft. cone; half on a success.", cs: "Kužel 18 m; při úspěchu poloviční." },
      },
      {
        name: { en: "Lightning Bolt (3rd level)", cs: "Blesk (3. úr.)" },
        kind: "save",
        dcAbility: "int",
        save: "dex",
        dice: "8d6",
        dmg: "lightning",
        text: { en: "100-ft. line; half on a success.", cs: "Čára 30 m; při úspěchu poloviční." },
      },
    ],
    spellcasting: {
      en: "Spellcasting (INT, save DC {dc}, +{atk} to hit). Cantrips: fire bolt, light, mage hand, shocking grasp. 1st (4): detect magic, identify, mage armor, magic missile. 2nd (3): detect thoughts, mirror image, misty step. 3rd (3): counterspell, fly, lightning bolt. 4th (3): banishment, fire shield, stoneskin. 5th (3): cone of cold, scrying, wall of force. 6th (1): globe of invulnerability. 7th (1): teleport. 8th (1): mind blank. 9th (1): time stop.",
      cs: "Sesílání kouzel (INT, SO {dc}, +{atk} na zásah). Triky: ohnivá střela, světlo, mágova ruka, šokující sevření. 1. úr. (4): odhal magii, identifikace, mágova zbroj, magická střela. 2. úr. (3): odhal myšlenky, zrcadlový obraz, mlžný krok. 3. úr. (3): protikouzlo, let, blesk. 4. úr. (3): vypovězení, ohnivý štít, kamenná kůže. 5. úr. (3): kužel chladu, věštění, silová stěna. 6. úr. (1): koule nezranitelnosti. 7. úr. (1): teleport. 8. úr. (1): prázdná mysl. 9. úr. (1): zastavení času.",
    },
  },
  berserker: {
    label: { en: "Berserker", cs: "Berserkr" },
    ac: 13,
    acNote: { en: "hide armor", cs: "zbroj z kůží" },
    hd: 9,
    abilities: A(16, 12, 17, 9, 11, 9),
    cr: "2",
    skills: [SK.athletics, SK.intimidation],
    features: [
      {
        en: "Reckless. At the start of its turn it can gain advantage on all melee attacks this turn, but attacks against it have advantage until its next turn.",
        cs: "Bezhlavý. Na začátku tahu může získat výhodu na všechny útoky na blízko v tomto tahu, ale útoky proti němu mají výhodu do jeho příštího tahu.",
      },
    ],
    actions: [{ name: { en: "Greataxe", cs: "Obouruční sekera" }, kind: "melee", ability: "str", dice: "1d12", dmg: "slashing", range: reach }],
    bohemia: {
      label: { en: "Brawler", cs: "Zuřivý rváč" },
      acNote: { en: "thick leather coat", cs: "tlustý kožený kabátec" },
      actions: [{ name: { en: "Woodcutter's axe", cs: "Dřevorubecká sekera" }, kind: "melee", ability: "str", dice: "1d12", dmg: "slashing", range: reach }],
    },
  },
  "bandit-captain": {
    label: { en: "Bandit captain", cs: "Kapitán banditů" },
    ac: 15,
    acNote: { en: "studded leather", cs: "pobíjená kožená zbroj" },
    hd: 10,
    abilities: A(15, 16, 14, 14, 11, 14),
    cr: "2",
    skills: [SK.athletics, SK.deception],
    multiattack: { en: "Makes three melee attacks: two with its scimitar and one with its dagger.", cs: "Provede tři útoky na blízko: dva šavlí a jeden dýkou." },
    actions: [
      { name: { en: "Scimitar", cs: "Šavle" }, kind: "melee", ability: "dex", dice: "1d6", dmg: "slashing", range: reach },
      { name: { en: "Dagger", cs: "Dýka" }, kind: "melee", ability: "dex", dice: "1d4", dmg: "piercing", range: { en: "reach 5 ft. or thrown 20/60 ft.", cs: "dosah 1,5 m nebo vrh 6/18 m" } },
    ],
    reactions: [parry(2)],
    bohemia: {
      label: { en: "Robber captain", cs: "Hejtman lapků" },
      multiattack: { en: "Makes three melee attacks: two with its falchion and one with its dagger.", cs: "Provede tři útoky na blízko: dva tesákem a jeden dýkou." },
      actions: [
        { name: { en: "Falchion", cs: "Tesák" }, kind: "melee", ability: "dex", dice: "1d6", dmg: "slashing", range: reach },
        { name: { en: "Dagger", cs: "Dýka" }, kind: "melee", ability: "dex", dice: "1d4", dmg: "piercing", range: { en: "reach 5 ft. or thrown 20/60 ft.", cs: "dosah 1,5 m nebo vrh 6/18 m" } },
      ],
    },
  },
};

export const XP: Record<string, number> = {
  "0": 10,
  "1/8": 25,
  "1/4": 50,
  "1/2": 100,
  "1": 200,
  "2": 450,
  "3": 700,
  "4": 1100,
  "5": 1800,
  "6": 2300,
  "7": 2900,
  "8": 3900,
  "9": 5000,
  "10": 5900,
  "11": 7200,
  "12": 8400,
};

const crValue = (cr: string) => (cr.includes("/") ? Number(cr.split("/")[0]) / Number(cr.split("/")[1]) : Number(cr));
export const proficiencyForCr = (cr: string) => 2 + Math.max(0, Math.floor((Math.max(1, crValue(cr)) - 1) / 4));

// ------------------------------------------------------------------ public API

export const ALL_ROLES = Object.keys(ROLES) as NpcRole[];

/** Roles offered in a setting (Bohemia has no archmage). */
export function rolesForSetting(setting: GenSetting): NpcRole[] {
  return setting === "bohemia" ? ALL_ROLES.filter((r) => r !== "archmage") : ALL_ROLES;
}

/** Role name ("Guard" / "Biřic"); a label, so it follows the app language by default. */
export function roleLabel(role: NpcRole, setting: GenSetting, lang: Lang = uiLang()): string {
  const def = ROLES[role];
  return (setting === "bohemia" ? def.bohemia?.label ?? def.label : def.label)[lang];
}

export function roleCr(role: NpcRole, setting: GenSetting): string {
  const def = ROLES[role];
  return (setting === "bohemia" ? def.bohemia?.cr : undefined) ?? def.cr;
}

/** One action line: to-hit and damage from the ability scores + proficiency. */
export function buildAction(a: ActionDef, abilities: Abilities, prof: number, lang: Lang): NpcAction {
  const mod = (k: AbilityKey) => abilityMod(abilities[k]);
  const name = a.name[lang];
  if (a.kind === "save") {
    const dc = 8 + prof + mod(a.dcAbility ?? "wis");
    return {
      name,
      kind: "save",
      saveDc: dc,
      saveAbility: ABILITY_LABELS[lang][a.save ?? "dex"],
      damage: a.dice,
      damageType: a.dmg ? DMG[a.dmg][lang] : undefined,
      text: a.text?.[lang],
    };
  }
  if (a.kind === "special") return { name, kind: "special", text: a.text?.[lang] ?? "" };
  const m = mod(a.ability ?? "str");
  const [cnt, sides] = (a.dice ?? "1d4").split("d").map(Number);
  return {
    name,
    kind: a.kind,
    toHit: `1d20${signed(prof + m)}`,
    damage: formula(cnt, sides, a.noDmgMod ? 0 : m),
    damageType: a.dmg ? DMG[a.dmg][lang] : undefined,
    range: a.range?.[lang],
    text: a.text?.[lang],
  };
}

const fill = (s: string, dc: number, atk: number) => s.replace("{dc}", String(dc)).replace("{atk}", String(atk));

/**
 * Build a stat block for `role`, adjusted by the origin (ability bonus, speed, features, senses,
 * languages). `jitter` nudges a couple of ability scores ±1 so two guards aren't identical.
 */
export function buildStats(role: NpcRole, origin: OriginDef, setting: GenSetting, opts: { jitter?: boolean; rng?: Rng } = {}): NpcStats {
  const lang = settingLang(setting);
  const base = ROLES[role] ?? ROLES.commoner;
  const v: RoleVariant = setting === "bohemia" && base.bohemia ? { ...base, ...base.bohemia } : base;
  const def: RoleDef = { ...base, ...v, actions: v.actions ?? base.actions };

  const abilities = { ...def.abilities };
  if (opts.jitter !== false) {
    for (let i = 0; i < 2; i++) {
      const k = pick(ABILITY_KEYS, opts.rng);
      abilities[k] = Math.max(3, abilities[k] + rollRange(-1, 1, opts.rng));
    }
  }
  for (const k of ABILITY_KEYS) abilities[k] = Math.min(22, abilities[k] + (origin.abilityBonus?.[k] ?? 0));
  const mod = (k: AbilityKey) => abilityMod(abilities[k]);

  const cr = def.cr;
  const prof = proficiencyForCr(cr);
  const small = /^(Small|Malý)/i.test(origin.creatureType);
  const hdSize = small ? 6 : 8;
  const conMod = mod("con");
  const hp = Math.max(1, Math.floor(def.hd * ((hdSize + 1) / 2)) + def.hd * conMod);
  const hitDice = formula(def.hd, hdSize, def.hd * conMod);

  const ft = origin.speed ?? 30;
  const speed = lang === "cs" ? `${fmtM(ft * 0.3)} m (${ft} stop)` : `${ft} ft.`;

  const actions: NpcAction[] = def.actions.map((a) => buildAction(a, abilities, prof, lang));

  const pp = 10 + mod("wis") + (def.perceptive ? prof : 0);
  const sensesPrefix = origin.senses ? `${origin.senses}, ` : "";
  const senses = lang === "cs" ? `${sensesPrefix}pasivní Moudrost (Vnímání) ${pp}` : `${sensesPrefix}passive Perception ${pp}`;

  const skills = def.skills
    ?.map((s) => `${s.name[lang]} ${signed(mod(s.ability) + prof * (s.expertise ? 2 : 1))}`)
    .join(", ");

  const castAbility: AbilityKey = role === "mage" || role === "archmage" ? "int" : "wis";
  const spellText = v.spellcasting?.[lang] || undefined;
  const spellcasting = spellText ? fill(spellText, 8 + prof + mod(castAbility), prof + mod(castAbility)) : undefined;

  return {
    ac: def.ac,
    acNote: (v.acNote ?? def.acNote)[lang],
    hp,
    hitDice,
    speed,
    abilities,
    cr,
    xp: XP[cr] ?? 0,
    proficiency: prof,
    initMod: mod("dex"),
    skills: skills || undefined,
    senses,
    languages: origin.languages,
    multiattack: v.multiattack?.[lang],
    actions,
    reactions: v.reactions?.map((r) => r[lang]),
    features: [...(origin.features ?? []), ...(v.features ?? []).map((f) => f[lang])],
    spellcasting,
  };
}
