/**
 * Enemy generator: stat blocks only (no background). Two sources:
 *  - beasts defined here (own numbers and texts, 5e-compatible math),
 *  - the NPC roles from statblocks.ts (guard, bandit, knight … and the 14th-century fighters like the robber
 *    knight or the Cuman rider, which the character generator offers too) with a plain human origin.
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
  proficiencyForCr,
  reach,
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
const keenSmell: L = { en: "Keen Smell. Advantage on Perception checks that rely on smell.", cs: "Bystrý čich. Výhoda na ověření Vnímání po čichu." };
const packTactics: L = {
  en: "Pack Tactics. Advantage on an attack roll against a creature if an ally of it stands within 5 ft. of that creature.",
  cs: "Smečka. Výhoda na útok proti tvoru, vedle kterého stojí další člen smečky.",
};
const noArmor: L = { en: "natural armor", cs: "přirozená zbroj" };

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
];

/** How the fighter roles usually turn up (shown in the enemy generator). */
const ROLE_GROUPS: Partial<Record<NpcRole, L>> = {
  "flagellant": { en: "a procession of 10–40 in plague years; a crowd follows them", cs: "průvod 10–40 v morových letech; za nimi dav" },
  "crossbowman": { en: "a line of 4–12 behind pavises", cs: "šik 4–12 za pavézami" },
  "poacher": { en: "1–4, shooting from cover", cs: "1–4, střílí z úkrytu" },
  "executioner": { en: "with 1–2 servants", cs: "s 1–2 pacholky" },
  "cuman-rider": { en: "a raiding band of 5–20 in the Hungarian king's service", cs: "nájezdná tlupa 5–20 ve službách uherského krále" },
  "lithuanian": { en: "an ambush of 6–15 in the forest (crusades in the north)", cs: "léčka 6–15 v lese (křížové výpravy na severu)" },
  "bandit-chief": { en: "with 5–15 bandits", cs: "s 5–15 lapky" },
  "robber-knight": { en: "from his castle with 4–10 men and a war hound or two", cs: "ze svého hradu se 4–10 pacholky a psy" },
  "mercenary-captain": { en: "leads a company of 20–100; on campaign with 5–10 veterans", cs: "vede rotu 20–100; na výpravě s 5–10 veterány" },
  "sword-master": { en: "alone, or with 2–4 students", cs: "sám, nebo s 2–4 žáky" },
  "order-knight": { en: "with 2–6 sergeants and a squire", cs: "se 2–6 řádovými bratry a panošem" },
  "tourney-champion": { en: "with a herald, two squires and admirers", cs: "s heroldem, dvěma panoši a obdivovateli" },
  "war-captain": { en: "with a banner of 20–60 men-at-arms", cs: "s korouhví 20–60 zbrojnošů" },
  "kings-champion": { en: "alone – he doesn't need more", cs: "sám – víc nepotřebuje" },
};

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
      group: ROLE_GROUPS[role]?.[lang],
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
