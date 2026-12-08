/**
 * Enemy generator: stat blocks only (no background). Two sources:
 *  - beasts and believable 14th-century fighters defined here (own numbers and texts, 5e-compatible math),
 *  - the generic NPC roles from statblocks.ts (guard, bandit, knight …) with a plain origin.
 * To-hit, damage and HP are computed from the ability scores like the NPC roles; DCs in the texts are
 * written out for the listed scores.
 */
import { getPack } from "./npc";
import { formula, pick, signed, uid } from "./random";
import {
  type ActionDef,
  type L,
  type SkillDef,
  SK,
  XP,
  abilityMod,
  buildAction,
  buildStats,
  fmtM,
  parry,
  proficiencyForCr,
  reach,
  rng,
  roleCr,
  roleLabel,
  rolesForSetting,
} from "./statblocks";
import { type Abilities, type GenSetting, type NpcRole, type NpcStats, settingLang } from "./types";

export type EnemyKind = "beast" | "human";

interface EnemyDef {
  id: string;
  kind: EnemyKind;
  /** Only in these settings (default: all). */
  settings?: GenSetting[];
  label: L;
  /** Size and type line. */
  type: L;
  cr: string;
  ac: number;
  acNote: L;
  hd: number;
  hdSize: 6 | 8 | 10 | 12;
  /** Walking speed in feet + optional extra movement text. */
  speed: number;
  speedExtra?: L;
  abilities: Abilities;
  skills?: SkillDef[];
  perceptive?: boolean;
  languages?: L;
  multiattack?: L;
  actions: ActionDef[];
  features?: L[];
  reactions?: L[];
  /** How they usually come ("smečka 3–8"). */
  group?: L;
}

const A = (str: number, dex: number, con: number, int: number, wis: number, cha: number): Abilities => ({ str, dex, con, int, wis, cha });
const beast = (size: "m" | "l" | "s"): L =>
  ({ m: { en: "Medium beast", cs: "Střední zvíře" }, l: { en: "Large beast", cs: "Velké zvíře" }, s: { en: "Small beast", cs: "Malé zvíře" } })[size];
const human: L = { en: "Medium humanoid (human)", cs: "Střední humanoid (člověk)" };
const keenSmell: L = { en: "Keen Smell. Advantage on Perception checks that rely on smell.", cs: "Bystrý čich. Výhoda na ověření Vnímání po čichu." };
const packTactics: L = {
  en: "Pack Tactics. Advantage on an attack roll against a creature if an ally of it stands within 5 ft. of that creature.",
  cs: "Smečka. Výhoda na útok proti tvoru, vedle kterého stojí další člen smečky.",
};
const noArmor: L = { en: "natural armor", cs: "přirozená zbroj" };
const commonTongue: L = { en: "Common", cs: "čeština, němčina (lámaně)" };

const ENEMIES: EnemyDef[] = [
  // ------------------------------------------------------------------ beasts
  {
    id: "wolf",
    kind: "beast",
    label: { en: "Wolf", cs: "Vlk" },
    type: beast("m"),
    cr: "1/4",
    ac: 13,
    acNote: { en: "thick fur", cs: "hustá srst" },
    hd: 2,
    hdSize: 8,
    speed: 40,
    abilities: A(12, 15, 12, 3, 12, 6),
    skills: [SK.perception, SK.stealth],
    perceptive: true,
    features: [keenSmell, packTactics],
    actions: [
      {
        name: { en: "Bite", cs: "Kousnutí" },
        kind: "melee",
        ability: "dex",
        dice: "2d4",
        dmg: "piercing",
        range: reach,
        text: { en: "the target makes a DC 11 STR save or is knocked prone", cs: "cíl si hází záchranu SÍL SO 11, jinak je Ležící" },
      },
    ],
    group: { en: "pack of 3–8; in winter bolder and hungrier", cs: "smečka 3–8; v zimě odvážnější a hladovější" },
  },
  {
    id: "wolf-leader",
    kind: "beast",
    label: { en: "Pack leader wolf", cs: "Vůdce smečky" },
    type: beast("m"),
    cr: "1",
    ac: 14,
    acNote: { en: "thick fur, scars", cs: "hustá srst, jizvy" },
    hd: 5,
    hdSize: 8,
    speed: 40,
    abilities: A(16, 15, 14, 4, 13, 8),
    skills: [SK.perception, SK.stealth],
    perceptive: true,
    features: [
      keenSmell,
      packTactics,
      {
        en: "Howl (bonus action, recharge 5–6). Wolves within 60 ft. that hear it may use their reaction to move up to half their speed.",
        cs: "Vytí (bonusová akce, obnovení 5–6). Vlci do 18 m, kteří ho slyší, se mohou reakcí přesunout o polovinu rychlosti.",
      },
    ],
    actions: [
      {
        name: { en: "Bite", cs: "Kousnutí" },
        kind: "melee",
        ability: "str",
        dice: "2d6",
        dmg: "piercing",
        range: reach,
        text: { en: "the target makes a DC 13 STR save or is knocked prone", cs: "cíl si hází záchranu SÍL SO 13, jinak je Ležící" },
      },
    ],
    group: { en: "leads 4–10 wolves", cs: "vede 4–10 vlků" },
  },
  {
    id: "rabid-dog",
    kind: "beast",
    label: { en: "Rabid dog", cs: "Vzteklý pes" },
    type: beast("m"),
    cr: "1/4",
    ac: 12,
    acNote: { en: "matted fur", cs: "slepená srst" },
    hd: 3,
    hdSize: 8,
    speed: 40,
    abilities: A(13, 14, 12, 3, 8, 5),
    features: [
      {
        en: "Fearless Madness. Can't be frightened or charmed; never flees.",
        cs: "Šílenství. Nemůže být Vystrašený ani Zmámený, nikdy neuteče.",
      },
    ],
    actions: [
      {
        name: { en: "Bite", cs: "Kousnutí" },
        kind: "melee",
        ability: "dex",
        dice: "1d6",
        dmg: "piercing",
        range: reach,
        text: {
          en: "the target makes a DC 11 CON save or catches rabies: fever in 1d4 weeks, terror of water, death without treatment. Burning the wound out right after the bite (Medicine DC 15) stops it.",
          cs: "cíl si hází záchranu ODL SO 11, jinak se nakazí vzteklinou: za 1d4 týdnů horečka, děs z vody, bez léčby smrt. Vypálení rány hned po kousnutí (Lékařství SO 15) nákazu zastaví.",
        },
      },
    ],
    group: { en: "alone, or a village pack of 2–4", cs: "sám, nebo vesnická smečka 2–4" },
  },
  {
    id: "war-dog",
    kind: "beast",
    label: { en: "War hound", cs: "Bojový pes (alan)" },
    type: beast("m"),
    cr: "1/2",
    ac: 13,
    acNote: { en: "spiked leather collar and coat", cs: "kožený obojek a krunýřek s hroty" },
    hd: 4,
    hdSize: 8,
    speed: 40,
    abilities: A(15, 14, 14, 3, 12, 7),
    skills: [SK.perception],
    perceptive: true,
    features: [keenSmell, packTactics],
    actions: [
      {
        name: { en: "Bite", cs: "Kousnutí" },
        kind: "melee",
        ability: "str",
        dice: "1d8",
        dmg: "piercing",
        range: reach,
        text: { en: "the target makes a DC 12 STR save or is knocked prone", cs: "cíl si hází záchranu SÍL SO 12, jinak je Ležící" },
      },
    ],
    group: { en: "2–4 with a houndsman", cs: "2–4 s psovodem" },
  },
  {
    id: "boar",
    kind: "beast",
    label: { en: "Wild boar", cs: "Divočák" },
    type: beast("m"),
    cr: "1/4",
    ac: 11,
    acNote: noArmor,
    hd: 2,
    hdSize: 8,
    speed: 40,
    abilities: A(13, 11, 12, 2, 9, 5),
    features: [
      {
        en: "Charge. If it moves at least 20 ft. straight before hitting, +1d6 damage and the target makes a DC 11 STR save or is knocked prone.",
        cs: "Nájezd. Když se před zásahem rozběhne aspoň 6 m přímo, +1d6 zranění a cíl si hází záchranu SÍL SO 11, jinak je Ležící.",
      },
      {
        en: "Relentless (1/day). If 7 damage or less would drop it to 0 HP, it drops to 1 HP instead.",
        cs: "Neústupný (1× za den). Když by ho zranění 7 a méně srazilo na 0 životů, zůstane na 1.",
      },
    ],
    actions: [{ name: { en: "Tusks", cs: "Kly" }, kind: "melee", ability: "str", dice: "1d6", dmg: "slashing", range: reach }],
    group: { en: "a sounder of 2–6 (sows with young are the angriest)", cs: "tlupa 2–6 (nejzuřivější je bachyně se selaty)" },
  },
  {
    id: "old-boar",
    kind: "beast",
    label: { en: "Old tusker", cs: "Starý kňour" },
    type: beast("l"),
    cr: "2",
    ac: 12,
    acNote: { en: "hide like a saddle", cs: "kůže jako sedlo" },
    hd: 6,
    hdSize: 10,
    speed: 40,
    abilities: A(17, 10, 16, 2, 10, 6),
    features: [
      {
        en: "Charge. If it moves at least 20 ft. straight before hitting, +2d6 damage and the target makes a DC 13 STR save or is knocked prone.",
        cs: "Nájezd. Když se před zásahem rozběhne aspoň 6 m přímo, +2d6 zranění a cíl si hází záchranu SÍL SO 13, jinak je Ležící.",
      },
      {
        en: "Relentless (recharges on a short rest). If 10 damage or less would drop it to 0 HP, it drops to 1 HP instead.",
        cs: "Neústupný (obnoví se krátkým odpočinkem). Když by ho zranění 10 a méně srazilo na 0 životů, zůstane na 1.",
      },
    ],
    actions: [{ name: { en: "Tusks", cs: "Kly" }, kind: "melee", ability: "str", dice: "2d6", dmg: "slashing", range: reach }],
    group: { en: "alone; the lord's huntsmen have hunted it for years", cs: "samotář; panští myslivci ho honí léta" },
  },
  {
    id: "lynx",
    kind: "beast",
    label: { en: "Lynx", cs: "Rys" },
    type: beast("m"),
    cr: "1/2",
    ac: 13,
    acNote: noArmor,
    hd: 3,
    hdSize: 8,
    speed: 40,
    speedExtra: { en: "climb 30 ft.", cs: "šplhání 9 m" },
    abilities: A(12, 17, 10, 3, 14, 8),
    skills: [SK.perception, { ...SK.stealth, expertise: true }],
    perceptive: true,
    features: [
      {
        en: "Pounce from Above. Leaping from a tree onto a creature that didn't notice it: the target makes a DC 11 STR save or is knocked prone, and the lynx bites as a bonus action.",
        cs: "Skok ze zálohy. Když skočí ze stromu na tvora, který ho nezpozoroval: cíl si hází záchranu SÍL SO 11, jinak je Ležící, a rys bonusovou akcí kousne.",
      },
    ],
    multiattack: { en: "One bite and one claw attack.", cs: "Jednou kousne a jednou sekne drápy." },
    actions: [
      { name: { en: "Bite", cs: "Kousnutí" }, kind: "melee", ability: "dex", dice: "1d6", dmg: "piercing", range: reach },
      { name: { en: "Claws", cs: "Drápy" }, kind: "melee", ability: "dex", dice: "1d4", dmg: "slashing", range: reach },
    ],
    group: { en: "alone", cs: "samotář" },
  },
  {
    id: "warhorse",
    kind: "beast",
    label: { en: "Destrier (warhorse)", cs: "Válečný oř" },
    type: beast("l"),
    cr: "1/2",
    ac: 11,
    acNote: { en: "15 with barding", cs: "15 v koňské zbroji" },
    hd: 3,
    hdSize: 10,
    speed: 60,
    abilities: A(18, 12, 14, 2, 12, 7),
    features: [
      {
        en: "Trampling Charge. If it moves at least 20 ft. straight and hits with hooves, the target makes a DC 14 STR save or is knocked prone; the horse may then strike it with hooves again as a bonus action.",
        cs: "Ušlapání. Když se rozběhne aspoň 6 m přímo a zasáhne kopyty, cíl si hází záchranu SÍL SO 14, jinak je Ležící; kůň ho pak může bonusovou akcí znovu kopnout.",
      },
    ],
    actions: [{ name: { en: "Hooves", cs: "Kopyta" }, kind: "melee", ability: "str", dice: "2d6", dmg: "bludgeoning", range: reach }],
    group: { en: "under a knight, or loose and panicked", cs: "pod rytířem, nebo splašený bez jezdce" },
  },
  {
    id: "brown-bear",
    kind: "beast",
    label: { en: "Brown bear", cs: "Medvěd" },
    type: beast("l"),
    cr: "1",
    ac: 11,
    acNote: noArmor,
    hd: 4,
    hdSize: 10,
    speed: 40,
    speedExtra: { en: "climb 30 ft.", cs: "šplhání 9 m" },
    abilities: A(19, 10, 16, 2, 13, 7),
    skills: [SK.perception],
    perceptive: true,
    features: [keenSmell],
    multiattack: { en: "One bite and one claw attack.", cs: "Jednou kousne a jednou sekne tlapou." },
    actions: [
      { name: { en: "Bite", cs: "Kousnutí" }, kind: "melee", ability: "str", dice: "1d8", dmg: "piercing", range: reach },
      { name: { en: "Claws", cs: "Tlapa" }, kind: "melee", ability: "str", dice: "2d6", dmg: "slashing", range: reach },
    ],
    group: { en: "alone, or a she-bear with 1–2 cubs", cs: "samotář, nebo medvědice s 1–2 mláďaty" },
  },
  {
    id: "aurochs",
    kind: "beast",
    label: { en: "Aurochs", cs: "Pratur" },
    type: beast("l"),
    cr: "2",
    ac: 11,
    acNote: noArmor,
    hd: 5,
    hdSize: 10,
    speed: 40,
    abilities: A(20, 10, 16, 2, 10, 4),
    features: [
      {
        en: "Charge. If it moves at least 20 ft. straight before hitting, +2d6 damage and the target makes a DC 15 STR save or is knocked prone.",
        cs: "Nájezd. Když se před zásahem rozběhne aspoň 6 m přímo, +2d6 zranění a cíl si hází záchranu SÍL SO 15, jinak je Ležící.",
      },
    ],
    actions: [{ name: { en: "Horns", cs: "Rohy" }, kind: "melee", ability: "str", dice: "2d6", dmg: "piercing", range: reach }],
    group: { en: "the last ones live in the royal forests and on the Polish border", cs: "poslední žijí v královských hvozdech a na polském pomezí" },
  },
  {
    id: "maneater-bear",
    kind: "beast",
    label: { en: "Man-eating bear", cs: "Medvěd lidožrout" },
    type: beast("l"),
    cr: "3",
    ac: 12,
    acNote: { en: "matted fur, old arrowheads in the hide", cs: "slepená srst, v kůži staré hroty šípů" },
    hd: 8,
    hdSize: 10,
    speed: 40,
    speedExtra: { en: "climb 30 ft.", cs: "šplhání 9 m" },
    abilities: A(20, 10, 17, 3, 13, 8),
    skills: [SK.perception, SK.stealth],
    perceptive: true,
    features: [
      keenSmell,
      {
        en: "Wounded Fury. While at half HP or less, it has advantage on attack rolls.",
        cs: "Zuřivost raněného. Když má polovinu životů nebo méně, má výhodu na útoky.",
      },
    ],
    multiattack: { en: "One bite and two claw attacks.", cs: "Jednou kousne a dvakrát sekne tlapou." },
    actions: [
      { name: { en: "Bite", cs: "Kousnutí" }, kind: "melee", ability: "str", dice: "1d10", dmg: "piercing", range: reach },
      {
        name: { en: "Claws", cs: "Tlapa" },
        kind: "melee",
        ability: "str",
        dice: "2d6",
        dmg: "slashing",
        range: reach,
        text: { en: "if both claws hit the same target, it is grappled (escape DC 15)", cs: "zasáhnou-li obě tlapy stejný cíl, je Uchopený (vyproštění SO 15)" },
      },
    ],
    group: { en: "alone; the villages have stopped going to the woods", cs: "samotář; vesnice přestaly chodit do lesa" },
  },

  // ------------------------------------------------------------------ people
  {
    id: "flagellant",
    kind: "human",
    settings: ["bohemia"],
    label: { en: "Flagellant", cs: "Flagelant v extázi" },
    type: human,
    cr: "1",
    ac: 10,
    acNote: { en: "bare back, rough habit", cs: "holá záda, hrubá kutna" },
    hd: 6,
    hdSize: 8,
    speed: 30,
    abilities: A(14, 10, 14, 8, 9, 12),
    languages: { en: "Czech, German", cs: "čeština, němčina" },
    features: [
      { en: "Self-Scourged. Can't be frightened; ignores the first level of exhaustion.", cs: "Sebetrýznitel. Nemůže být Vystrašený; ignoruje první stupeň vyčerpání." },
      {
        en: "Ecstasy of Pain. After it takes damage, its next attack before the end of its next turn has advantage.",
        cs: "Extáze bolesti. Když utrpí zranění, má jeho příští útok do konce jeho dalšího tahu výhodu.",
      },
    ],
    multiattack: { en: "Two scourge attacks.", cs: "Dvakrát udeří důtkami." },
    actions: [{ name: { en: "Weighted scourge", cs: "Důtky s olůvky" }, kind: "melee", ability: "str", dice: "1d6", dmg: "slashing", range: reach }],
    group: { en: "a procession of 10–40 in plague years; a crowd follows them", cs: "průvod 10–40 v morových letech; za nimi dav" },
  },
  {
    id: "crossbowman",
    kind: "human",
    label: { en: "Crossbowman with pavise", cs: "Kušiník s pavézou" },
    type: human,
    cr: "1",
    ac: 15,
    acNote: { en: "brigandine", cs: "brigantina" },
    hd: 5,
    hdSize: 8,
    speed: 30,
    abilities: A(12, 14, 12, 10, 12, 10),
    skills: [SK.perception],
    perceptive: true,
    languages: commonTongue,
    features: [
      {
        en: "Pavise. Planting it takes an action; while behind it he has half cover (+2 AC and DEX saves).",
        cs: "Pavéza. Postavit ji stojí akci; dokud stojí za ní, má poloviční kryt (+2 OČ a záchrany OBR).",
      },
      { en: "Heavy Crossbow. One shot per turn (loading).", cs: "Těžká kuše. Jeden výstřel za tah (napínání)." },
    ],
    actions: [
      { name: { en: "Heavy crossbow", cs: "Těžká kuše" }, kind: "ranged", ability: "dex", dice: "1d10", dmg: "piercing", range: rng(100, 400) },
      { name: { en: "Dagger", cs: "Dýka" }, kind: "melee", ability: "dex", dice: "1d4", dmg: "piercing", range: reach },
    ],
    group: { en: "a line of 4–12 behind pavises", cs: "šik 4–12 za pavézami" },
  },
  {
    id: "poacher",
    kind: "human",
    label: { en: "Poacher archer", cs: "Pytlák lučištník" },
    type: human,
    cr: "1",
    ac: 13,
    acNote: { en: "leather jerkin", cs: "kožený kabátec" },
    hd: 5,
    hdSize: 8,
    speed: 30,
    abilities: A(11, 16, 12, 10, 14, 9),
    skills: [SK.perception, { ...SK.stealth, expertise: true }, SK.survival],
    perceptive: true,
    languages: commonTongue,
    features: [
      {
        en: "Knows the Woods. In forest he has advantage on Stealth and can't be tracked by normal means.",
        cs: "Zná les. V lese má výhodu na Nenápadnost a běžně se nedá stopovat.",
      },
    ],
    multiattack: { en: "Two longbow shots.", cs: "Dvakrát vystřelí z luku." },
    actions: [
      { name: { en: "Longbow", cs: "Dlouhý luk" }, kind: "ranged", ability: "dex", dice: "1d8", dmg: "piercing", range: rng(150, 600) },
      { name: { en: "Hunting knife", cs: "Lovecký tesák" }, kind: "melee", ability: "dex", dice: "1d6", dmg: "slashing", range: reach },
    ],
    group: { en: "1–4, shooting from cover", cs: "1–4, střílí z úkrytu" },
  },
  {
    id: "executioner",
    kind: "human",
    label: { en: "Executioner", cs: "Kat" },
    type: human,
    cr: "2",
    ac: 12,
    acNote: { en: "thick leather coat", cs: "silný kožený kabátec" },
    hd: 8,
    hdSize: 8,
    speed: 30,
    abilities: A(17, 10, 14, 9, 11, 8),
    skills: [SK.intimidation, SK.medicine],
    languages: commonTongue,
    features: [
      {
        en: "Sure Stroke. Against a prone, grappled or restrained creature his attacks score a critical hit on 19–20.",
        cs: "Rána jistá. Proti Ležícímu, Uchopenému nebo Zadrženému tvoru dává kritický zásah na 19–20.",
      },
      { en: "Untouchable. Ordinary people avoid touching him; nobody in a crowd will help him or stop him.", cs: "Nečistý. Lidé se ho štítí; nikdo z davu mu nepomůže, ale ani ho nezastaví." },
    ],
    multiattack: { en: "Two attacks with the sword or the chain.", cs: "Dvakrát zaútočí mečem nebo řetězem." },
    actions: [
      { name: { en: "Executioner's sword", cs: "Popravčí meč" }, kind: "melee", ability: "str", dice: "2d6", dmg: "slashing", range: reach },
      {
        name: { en: "Chain", cs: "Řetěz" },
        kind: "melee",
        ability: "str",
        dice: "1d6",
        dmg: "bludgeoning",
        range: { en: "reach 10 ft.", cs: "dosah 3 m" },
        text: { en: "the target is grappled (escape DC 13)", cs: "cíl je Uchopený (vyproštění SO 13)" },
      },
    ],
    group: { en: "with 1–2 servants", cs: "s 1–2 pacholky" },
  },
  {
    id: "cuman-rider",
    kind: "human",
    settings: ["bohemia"],
    label: { en: "Cuman horse archer", cs: "Kumánský jezdec" },
    type: human,
    cr: "2",
    ac: 13,
    acNote: { en: "leather lamellar", cs: "kožený šupinový pancíř" },
    hd: 6,
    hdSize: 8,
    speed: 30,
    speedExtra: { en: "60 ft. on horseback", cs: "18 m na koni" },
    abilities: A(12, 16, 12, 10, 13, 10),
    skills: [SK.perception, SK.survival],
    perceptive: true,
    languages: { en: "Cuman, Hungarian", cs: "kumánština, maďarština" },
    features: [
      {
        en: "Born in the Saddle. Mounted, he shoots without penalty while moving, and opportunity attacks against him have disadvantage.",
        cs: "Zrozen v sedle. Na koni střílí v pohybu bez postihu a příležitostné útoky proti němu mají nevýhodu.",
      },
      { en: "Feigned Flight. If he moves away and then turns to shoot in the same turn, that shot has advantage.", cs: "Předstíraný útěk. Když v tahu ustoupí a pak se otočí ke střelbě, má tento výstřel výhodu." },
    ],
    multiattack: { en: "Two bow shots, or two sabre attacks.", cs: "Dvakrát vystřelí, nebo dvakrát sekne šavlí." },
    actions: [
      { name: { en: "Recurve bow", cs: "Reflexní luk" }, kind: "ranged", ability: "dex", dice: "1d6", dmg: "piercing", range: rng(80, 320) },
      { name: { en: "Sabre", cs: "Šavle" }, kind: "melee", ability: "dex", dice: "1d8", dmg: "slashing", range: reach },
    ],
    group: { en: "a raiding band of 5–20 in the Hungarian king's service", cs: "nájezdná tlupa 5–20 ve službách uherského krále" },
  },
  {
    id: "lithuanian",
    kind: "human",
    settings: ["bohemia"],
    label: { en: "Lithuanian pagan warrior", cs: "Litevský pohanský válečník" },
    type: human,
    cr: "2",
    ac: 14,
    acNote: { en: "fur and hide, round shield", cs: "kožich a kůže, kulatý štít" },
    hd: 7,
    hdSize: 8,
    speed: 30,
    abilities: A(16, 12, 15, 9, 12, 9),
    skills: [SK.athletics, SK.survival],
    languages: { en: "Lithuanian", cs: "litevština" },
    features: [
      { en: "Forest Warrior. Forest and swamp are not difficult terrain for him.", cs: "Lesní válečník. Les a bažina pro něj nejsou obtížný terén." },
      { en: "Ancestors Watch. Advantage on saves against being frightened.", cs: "Předkové hledí. Výhoda na záchrany proti vystrašení." },
    ],
    multiattack: { en: "Two axe attacks, or two javelins.", cs: "Dvakrát sekne sekerou, nebo hodí dva oštěpy." },
    actions: [
      { name: { en: "Bearded axe", cs: "Bradatice" }, kind: "melee", ability: "str", dice: "1d8", dmg: "slashing", range: reach },
      { name: { en: "Javelin", cs: "Sulice" }, kind: "ranged", ability: "str", dice: "1d6", dmg: "piercing", range: rng(30, 120) },
    ],
    group: { en: "an ambush of 6–15 in the forest (crusades in the north)", cs: "léčka 6–15 v lese (křížové výpravy na severu)" },
  },
  {
    id: "bandit-chief",
    kind: "human",
    label: { en: "Bandit chief", cs: "Náčelník lapků" },
    type: human,
    cr: "3",
    ac: 15,
    acNote: { en: "brigandine", cs: "brigantina" },
    hd: 10,
    hdSize: 8,
    speed: 30,
    abilities: A(15, 16, 14, 13, 11, 14),
    skills: [SK.athletics, SK.deception, SK.intimidation],
    languages: commonTongue,
    features: [
      {
        en: "Fear of the Chief. While he stands, bandits within 30 ft. of him can't be frightened.",
        cs: "Strach z náčelníka. Dokud stojí, lapkové do 9 m od něj nemohou být Vystrašení.",
      },
    ],
    multiattack: { en: "Two falchion attacks and one dagger attack.", cs: "Dvakrát sekne tesákem a jednou bodne dýkou." },
    actions: [
      { name: { en: "Falchion", cs: "Tesák" }, kind: "melee", ability: "dex", dice: "1d8", dmg: "slashing", range: reach },
      { name: { en: "Dagger", cs: "Dýka" }, kind: "melee", ability: "dex", dice: "1d4", dmg: "piercing", range: { en: "reach 5 ft. or thrown 20/60 ft.", cs: "dosah 1,5 m nebo vrh 6/18 m" } },
    ],
    reactions: [parry(2)],
    group: { en: "with 5–15 bandits", cs: "s 5–15 lapky" },
  },
  {
    id: "robber-knight",
    kind: "human",
    label: { en: "Robber knight", cs: "Loupeživý rytíř" },
    type: human,
    cr: "4",
    ac: 18,
    acNote: { en: "plate and mail", cs: "plát a kroužky" },
    hd: 10,
    hdSize: 8,
    speed: 30,
    speedExtra: { en: "60 ft. on horseback", cs: "18 m na koni" },
    abilities: A(17, 11, 16, 11, 12, 15),
    skills: [SK.athletics, SK.intimidation],
    languages: { en: "Common, German", cs: "čeština, němčina" },
    features: [
      {
        en: "Mounted Charge. If he rides at least 20 ft. straight and hits with the lance, +2d8 damage and the target makes a DC 13 STR save or is knocked prone.",
        cs: "Nájezd s kopím. Když se na koni rozjede aspoň 6 m přímo a zasáhne kopím, +2d8 zranění a cíl si hází záchranu SÍL SO 13, jinak je Ležící.",
      },
      {
        en: "Retinue (bonus action). One of his men within 30 ft. may use its reaction to make one attack.",
        cs: "Družina (bonusová akce). Jeden z jeho pacholků do 9 m může reakcí jednou zaútočit.",
      },
    ],
    multiattack: { en: "Two longsword attacks, or one lance attack on horseback.", cs: "Dvakrát sekne mečem, nebo jednou udeří kopím z koně." },
    actions: [
      {
        name: { en: "Longsword", cs: "Dlouhý meč" },
        kind: "melee",
        ability: "str",
        dice: "1d8",
        dmg: "slashing",
        range: reach,
        text: { en: "or 1d10+3 two-handed", cs: "nebo 1d10+3 obouručně" },
      },
      { name: { en: "Lance (mounted)", cs: "Kopí (z koně)" }, kind: "melee", ability: "str", dice: "1d12", dmg: "piercing", range: { en: "reach 10 ft.", cs: "dosah 3 m" } },
    ],
    reactions: [parry(2)],
    group: { en: "from his castle with 4–10 men and a war hound or two", cs: "ze svého hradu se 4–10 pacholky a psy" },
  },
  {
    id: "mercenary-captain",
    kind: "human",
    label: { en: "Mercenary captain", cs: "Žoldnéřský hejtman" },
    type: human,
    cr: "5",
    ac: 17,
    acNote: { en: "brigandine, plate arms, shield", cs: "brigantina, plátové rukávy, štít" },
    hd: 12,
    hdSize: 8,
    speed: 30,
    abilities: A(18, 13, 16, 12, 14, 15),
    skills: [SK.athletics, SK.intimidation, SK.insight],
    languages: { en: "Common, German, Italian", cs: "čeština, němčina, vlašsky" },
    features: [
      { en: "Old Campaigner. Advantage on saves against being frightened; can't be surprised while awake.", cs: "Starý voják. Výhoda na záchrany proti vystrašení; vzhůru ho nelze zaskočit." },
    ],
    multiattack: { en: "Three attacks with the war axe or the halberd.", cs: "Třikrát zaútočí válečnou sekerou nebo sudlicí." },
    actions: [
      { name: { en: "War axe", cs: "Válečná sekera" }, kind: "melee", ability: "str", dice: "1d8", dmg: "slashing", range: reach },
      { name: { en: "Halberd", cs: "Sudlice" }, kind: "melee", ability: "str", dice: "1d10", dmg: "slashing", range: { en: "reach 10 ft.", cs: "dosah 3 m" } },
    ],
    reactions: [
      parry(3),
      {
        en: "Command. When an ally within 30 ft. misses, he shouts: the ally adds 1d6 to that roll.",
        cs: "Povel. Když spojenec do 9 m mine, zařve na něj: spojenec si k hodu přičte 1d6.",
      },
    ],
    group: { en: "leads a company of 20–100; on campaign with 5–10 veterans", cs: "vede rotu 20–100; na výpravě s 5–10 veterány" },
  },
  {
    id: "sword-master",
    kind: "human",
    label: { en: "Master of the long sword", cs: "Mistr dlouhého meče" },
    type: human,
    cr: "6",
    ac: 16,
    acNote: { en: "gambeson, quick feet", cs: "prošívanice, rychlé nohy" },
    hd: 13,
    hdSize: 8,
    speed: 30,
    abilities: A(15, 18, 14, 13, 15, 12),
    skills: [SK.acrobatics, SK.athletics, SK.insight],
    languages: { en: "Common, German", cs: "čeština, němčina" },
    features: [
      {
        en: "Guards. At the start of his turn he picks one: Roof (+2 to hit, −2 AC) or Plough (+2 AC, −2 to hit).",
        cs: "Střehy. Na začátku tahu zvolí: Vom Tag (+2 k zásahu, −2 OČ), nebo Pflug (+2 OČ, −2 k zásahu).",
      },
      { en: "Reads the Blade. Opportunity attacks against him have disadvantage.", cs: "Čte čepel. Příležitostné útoky proti němu mají nevýhodu." },
    ],
    multiattack: { en: "Three long sword attacks.", cs: "Třikrát zaútočí dlouhým mečem." },
    actions: [
      {
        name: { en: "Long sword (two-handed)", cs: "Dlouhý meč (obouručně)" },
        kind: "melee",
        ability: "dex",
        dice: "1d10",
        dmg: "slashing",
        range: reach,
        text: { en: "on a critical hit the target is also disarmed", cs: "při kritickém zásahu je cíl navíc odzbrojený" },
      },
    ],
    reactions: [
      parry(3),
      {
        en: "Strike of Wrath. When a creature within reach misses him with a melee attack, he attacks it once.",
        cs: "Zornhau. Když ho tvor v dosahu mine útokem na blízko, jednou na něj zaútočí.",
      },
    ],
    group: { en: "alone, or with 2–4 students", cs: "sám, nebo s 2–4 žáky" },
  },
  {
    id: "order-knight",
    kind: "human",
    label: { en: "Knight of a military order", cs: "Řádový rytíř" },
    type: human,
    cr: "7",
    ac: 20,
    acNote: { en: "full plate, shield with the cross", cs: "plná zbroj, štít s křížem" },
    hd: 15,
    hdSize: 8,
    speed: 30,
    abilities: A(18, 10, 16, 11, 14, 16),
    skills: [SK.athletics, SK.religion, SK.intimidation],
    languages: { en: "Common, German, Latin", cs: "němčina, latina, čeština" },
    features: [
      { en: "Unshakeable Faith. Advantage on saves against being frightened or charmed.", cs: "Neochvějná víra. Výhoda na záchrany proti vystrašení a zmámení." },
      { en: "Banner. Allies within 30 ft. that can see him get +1 to saving throws.", cs: "Korouhev. Spojenci do 9 m, kteří ho vidí, mají +1 k záchranným hodům." },
    ],
    multiattack: { en: "Three attacks with the sword or the war hammer.", cs: "Třikrát zaútočí mečem nebo válečným kladivem." },
    actions: [
      { name: { en: "Longsword", cs: "Meč" }, kind: "melee", ability: "str", dice: "1d8", dmg: "slashing", range: reach },
      {
        name: { en: "War hammer", cs: "Válečné kladivo" },
        kind: "melee",
        ability: "str",
        dice: "1d8",
        dmg: "bludgeoning",
        range: reach,
        text: { en: "against a target in plate armor +1d8", cs: "proti cíli v plátové zbroji +1d8" },
      },
    ],
    reactions: [parry(3)],
    group: { en: "with 2–6 sergeants and a squire", cs: "se 2–6 řádovými bratry a panošem" },
  },
  {
    id: "tourney-champion",
    kind: "human",
    label: { en: "Tournament champion", cs: "Turnajový šampion" },
    type: human,
    cr: "8",
    ac: 19,
    acNote: { en: "jousting plate", cs: "kolbová zbroj" },
    hd: 16,
    hdSize: 8,
    speed: 30,
    speedExtra: { en: "60 ft. on horseback", cs: "18 m na koni" },
    abilities: A(20, 12, 17, 11, 13, 16),
    skills: [SK.athletics, SK.performance, SK.intimidation],
    languages: { en: "Common, German, French", cs: "čeština, němčina, francouzština" },
    features: [
      {
        en: "Mounted Charge. If he rides at least 20 ft. straight and hits with the lance, +3d8 damage and the target makes a DC 16 STR save or is unhorsed and knocked prone.",
        cs: "Nájezd s kopím. Když se na koni rozjede aspoň 6 m přímo a zasáhne kopím, +3d8 zranění a cíl si hází záchranu SÍL SO 16, jinak je sražený z koně a Ležící.",
      },
      {
        en: "Darling of the Crowd. When he knocks a foe prone or to 0 HP, he gains 10 temporary HP.",
        cs: "Miláček davu. Když srazí soka na zem nebo na 0 životů, získá 10 dočasných životů.",
      },
    ],
    multiattack: { en: "Three greatsword attacks, or one lance attack on horseback.", cs: "Třikrát sekne obouručním mečem, nebo jednou udeří kopím z koně." },
    actions: [
      { name: { en: "Greatsword", cs: "Obouruční meč" }, kind: "melee", ability: "str", dice: "2d6", dmg: "slashing", range: reach },
      { name: { en: "Lance (mounted)", cs: "Kopí (z koně)" }, kind: "melee", ability: "str", dice: "1d12", dmg: "piercing", range: { en: "reach 10 ft.", cs: "dosah 3 m" } },
    ],
    reactions: [parry(3)],
    group: { en: "with a herald, two squires and admirers", cs: "s heroldem, dvěma panoši a obdivovateli" },
  },
  {
    id: "war-captain",
    kind: "human",
    label: { en: "Royal war captain", cs: "Zemský hejtman" },
    type: human,
    cr: "9",
    ac: 20,
    acNote: { en: "full plate, shield", cs: "plná zbroj, štít" },
    hd: 18,
    hdSize: 8,
    speed: 30,
    abilities: A(19, 13, 17, 14, 15, 18),
    skills: [SK.athletics, SK.insight, SK.intimidation, SK.persuasion],
    languages: { en: "Common, German, Latin", cs: "čeština, němčina, latina" },
    features: [
      { en: "Indomitable (2/day). Rerolls a failed saving throw.", cs: "Nezdolný (2× za den). Přehodí neúspěšný záchranný hod." },
      {
        en: "Battle Order (bonus action, recharge 5–6). Up to three allies within 60 ft. may use their reaction to attack once or move half their speed.",
        cs: "Bitevní rozkaz (bonusová akce, obnovení 5–6). Až tři spojenci do 18 m mohou reakcí jednou zaútočit nebo se přesunout o polovinu rychlosti.",
      },
    ],
    multiattack: { en: "Three longsword attacks.", cs: "Třikrát sekne mečem." },
    actions: [
      { name: { en: "Longsword", cs: "Meč" }, kind: "melee", ability: "str", dice: "1d8", dmg: "slashing", range: reach, text: { en: "+1d8 on a critical hit", cs: "+1d8 při kritickém zásahu" } },
      { name: { en: "Mace (thrown back at a fleeing foe)", cs: "Palcát (hozený po prchajícím)" }, kind: "ranged", ability: "str", dice: "1d6", dmg: "bludgeoning", range: rng(20, 60) },
    ],
    reactions: [parry(4)],
    group: { en: "with a banner of 20–60 men-at-arms", cs: "s korouhví 20–60 zbrojnošů" },
  },
  {
    id: "kings-champion",
    kind: "human",
    label: { en: "The king's champion", cs: "Proslulý rytíř (královský šampion)" },
    type: human,
    cr: "10",
    ac: 21,
    acNote: { en: "masterwork plate, shield", cs: "mistrovská plátová zbroj, štít" },
    hd: 20,
    hdSize: 8,
    speed: 30,
    abilities: A(20, 14, 18, 12, 15, 17),
    skills: [SK.athletics, SK.intimidation, SK.perception],
    perceptive: true,
    languages: { en: "Common, German, French, Latin", cs: "čeština, němčina, francouzština, latina" },
    features: [
      { en: "Indomitable (3/day). Rerolls a failed saving throw.", cs: "Nezdolný (3× za den). Přehodí neúspěšný záchranný hod." },
      { en: "Second Wind (1/rest, bonus action). Regains 2d10+20 HP.", cs: "Druhý dech (1× za odpočinek, bonusová akce). Vyléčí si 2d10+20 životů." },
      { en: "Fame. Commoners who recognise him must make a DC 15 WIS save to raise a hand against him.", cs: "Sláva. Prostí lidé, kteří ho poznají, si musí hodit záchranu MDR SO 15, aby proti němu zvedli ruku." },
    ],
    multiattack: { en: "Four attacks with the longsword.", cs: "Čtyřikrát zaútočí mečem." },
    actions: [
      { name: { en: "Longsword", cs: "Meč" }, kind: "melee", ability: "str", dice: "1d8", dmg: "slashing", range: reach, text: { en: "+2d6 on a critical hit", cs: "+2d6 při kritickém zásahu" } },
      { name: { en: "Shield bash", cs: "Úder štítem" }, kind: "melee", ability: "str", dice: "1d4", dmg: "bludgeoning", range: reach, text: { en: "the target makes a DC 17 STR save or is knocked prone", cs: "cíl si hází záchranu SÍL SO 17, jinak je Ležící" } },
    ],
    reactions: [parry(4)],
    group: { en: "alone – he doesn't need more", cs: "sám – víc nepotřebuje" },
  },
];

// ------------------------------------------------------------------ public API

export interface EnemyOption {
  /** "beast:wolf" / "role:guard" */
  id: string;
  kind: EnemyKind;
  label: string;
  cr: string;
}

export interface Enemy {
  id: string;
  setting: GenSetting;
  optionId: string;
  name: string;
  kind: EnemyKind;
  /** "Large beast" / "Medium humanoid (human)" */
  type: string;
  group?: string;
  stats: NpcStats;
}

export const crValue = (cr: string) => (cr.includes("/") ? Number(cr.split("/")[0]) / Number(cr.split("/")[1]) : Number(cr));

/** Everything the generator offers in a setting, sorted by CR. */
export function enemyOptions(setting: GenSetting, lang = settingLang(setting)): EnemyOption[] {
  const own = ENEMIES.filter((e) => !e.settings || e.settings.includes(setting)).map((e) => ({
    id: `def:${e.id}`,
    kind: e.kind,
    label: e.label[lang],
    cr: e.cr,
  }));
  const roles = rolesForSetting(setting)
    .filter((r) => r !== "commoner")
    .map((r) => ({ id: `role:${r}`, kind: "human" as const, label: roleLabel(r, setting, lang), cr: roleCr(r, setting) }));
  return [...own, ...roles].sort((a, b) => crValue(a.cr) - crValue(b.cr) || a.label.localeCompare(b.label, lang));
}

function fromDef(e: EnemyDef, setting: GenSetting): NpcStats {
  const lang = settingLang(setting);
  const prof = proficiencyForCr(e.cr);
  const mod = (k: keyof Abilities) => abilityMod(e.abilities[k]);
  const hp = Math.max(1, Math.floor(e.hd * ((e.hdSize + 1) / 2)) + e.hd * mod("con"));
  const hitDice = formula(e.hd, e.hdSize, e.hd * mod("con"));
  const walk = lang === "cs" ? `${fmtM(e.speed * 0.3)} m` : `${e.speed} ft.`;
  const pp = 10 + mod("wis") + (e.perceptive ? prof : 0);
  return {
    ac: e.ac,
    acNote: e.acNote[lang],
    hp,
    hitDice,
    speed: e.speedExtra ? `${walk}, ${e.speedExtra[lang]}` : walk,
    abilities: { ...e.abilities },
    cr: e.cr,
    xp: XP[e.cr] ?? 0,
    proficiency: prof,
    initMod: mod("dex"),
    skills: e.skills?.map((s) => `${s.name[lang]} ${signed(mod(s.ability) + prof * (s.expertise ? 2 : 1))}`).join(", ") || undefined,
    senses: lang === "cs" ? `pasivní Moudrost (Vnímání) ${pp}` : `passive Perception ${pp}`,
    languages: e.languages?.[lang] ?? "—",
    multiattack: e.multiattack?.[lang],
    actions: e.actions.map((a) => buildAction(a, e.abilities, prof, lang)),
    reactions: e.reactions?.map((r) => r[lang]),
    features: (e.features ?? []).map((f) => f[lang]),
  };
}

/** Build the stat block of one option ("def:wolf" / "role:guard"). */
export function buildEnemy(optionId: string, setting: GenSetting): Enemy {
  const lang = settingLang(setting);
  const [src, key] = optionId.split(":") as ["def" | "role", string];
  if (src === "role") {
    const role = key as NpcRole;
    const pack = getPack(setting);
    const origin = pack.origins.find((o) => /human|člověk/i.test(o.creatureType)) ?? pack.origins[0];
    const stats = buildStats(role, origin, setting);
    return {
      id: uid(),
      setting,
      optionId,
      name: roleLabel(role, setting, lang),
      kind: "human",
      type: origin.creatureType,
      stats,
    };
  }
  const def = ENEMIES.find((e) => e.id === key) ?? ENEMIES[0];
  return {
    id: uid(),
    setting,
    optionId: `def:${def.id}`,
    name: def.label[lang],
    kind: def.kind,
    type: def.type[lang],
    group: def.group?.[lang],
    stats: fromDef(def, setting),
  };
}

/** A random enemy within a CR range and kind. */
export function randomEnemy(setting: GenSetting, opts: { kind?: EnemyKind | "any"; minCr?: string; maxCr?: string } = {}): Enemy {
  const a = opts.minCr ? crValue(opts.minCr) : 0;
  const b = opts.maxCr ? crValue(opts.maxCr) : 99;
  const [lo, hi] = [Math.min(a, b), Math.max(a, b)];
  const all = enemyOptions(setting);
  const fit = all.filter((o) => (!opts.kind || opts.kind === "any" || o.kind === opts.kind) && crValue(o.cr) >= lo && crValue(o.cr) <= hi);
  return buildEnemy(pick(fit.length ? fit : all).id, setting);
}
