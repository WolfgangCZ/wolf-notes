/**
 * Starting templates for new character sheets ("Nová postava" → template).
 * The 14th-century (Bohemia) classes follow the group's own class sheets: features with the level they
 * are gained at (shown greyed out until then), skills without Arcana / Investigation (no magic, no
 * investigators in the setting). Texts are game content in Czech, not UI strings.
 */
import { type CharacterData, type Feature, type Mod, newCharacterData, uid } from "./character";
import { tr } from "./i18n";

export interface CharacterTemplate {
  id: string;
  label: () => string;
  description: () => string;
  build: () => Partial<CharacterData>;
}

const mod = (on: string, v: string, when?: string): Mod => ({ id: uid(), on, v, ...(when ? { when } : {}) });
const feat = (name: string, text: string, opts: Partial<Feature> = {}): Feature => ({
  id: uid(),
  name,
  text,
  mods: [],
  active: true,
  uses: null,
  ...opts,
});

/** 14th c.: no magic → no Arcana; the group plays without Investigation too. */
const BOHEMIA_HIDDEN: CharacterData["hiddenSkills"] = ["arcana", "investigation"];

const BOHEMIA_BASE = (): Partial<CharacterData> => ({
  ...newCharacterData(),
  hiddenSkills: BOHEMIA_HIDDEN,
  speed: "9 m",
});

function warrior(): Partial<CharacterData> {
  const style = "Bojový styl – vyber jeden (zaškrtni ho).";
  return {
    ...BOHEMIA_BASE(),
    klass: "Válečník",
    hitDice: "1d10",
    hp: 10,
    maxHp: 10,
    saves: ["str", "con"],
    profs: "Všechny zbroje a štíty, jednoduché i válečné zbraně.",
    features: [
      feat("Bojový styl: Boj se dvěma zbraněmi", style, { active: false }),
      feat("Bojový styl: Boj s obouruční zbraní", `${style}\nKdyž při zranění obouruční zbraní padne 1 nebo 2, házej tou kostkou znovu.`, { active: false }),
      feat("Bojový styl: Obrana", `${style}\n+1 OČ, když máš na sobě zbroj.`, { active: false, mods: [mod("ac", "+1")] }),
      feat("Bojový styl: Ochrana", `${style}\nŠtítem můžeš krýt spojence.`, { active: false }),
      feat("Bojový styl: Šerm", `${style}\n+2 k zásahu jednoruční zbraní.`, { active: false, mods: [mod("attack", "+2", "jednoruční zbraní")] }),
      feat("Druhý dech", "Ve svém tahu se můžeš vyléčit hodem 1k10 + úroveň. Lze použít jednou za den.", { uses: { max: 1, used: 0 }, roll: "1d10+level" }),
      feat("Akční vlna", "Ve svém tahu můžeš použít akci navíc. Lze použít jednou za odpočinek.", { level: 2, uses: { max: 1, used: 0 } }),
      feat("Zlepšený kritický zásah", "Útoky zbraní působí kritický zásah i když hodíš 19.", { level: 3 }),
      feat("Útok navíc", "Můžeš jako akci zaútočit dvakrát (od 11. úrovně třikrát, od 20. úrovně čtyřikrát).", { level: 5 }),
      feat(
        "Mimořádný atlet",
        "Při hodu na sílu, obratnost nebo odolnost u dovedností, ve kterých nejsi zdatný, si můžeš přidat polovinu zdatnostního bonusu (zaokr. nahoru).",
        { level: 7 },
      ),
      feat("Nezdolný", "Jednou za den můžeš zopakovat neúspěšný záchranný hod a použít nový hod (od 13. úrovně dvakrát, od 17. úrovně třikrát).", {
        level: 9,
        uses: { max: 1, used: 0 },
      }),
      feat("Dokonalý kritický zásah", "Útoky zbraní působí kritický zásah i když hodíš 18–19.", { level: 15 }),
      feat("Přeživší", "Na začátku každého svého tahu si obnovíš 5 + odolnost, pokud máš méně než polovinu životů.", { level: 18, roll: "5+con" }),
    ],
  };
}

function rogue(): Partial<CharacterData> {
  return {
    ...BOHEMIA_BASE(),
    klass: "Tulák",
    hitDice: "1d8",
    hp: 8,
    maxHp: 8,
    saves: ["dex", "int"],
    profs: "Lehká zbroj; jednoduché zbraně; zlodějské náčiní.",
    features: [
      feat(
        "Zákeřný útok",
        "Pokud zaútočíš na někoho na dálku a máš přitom výhodu na útok, nebo pokud je cíl zaneprázdněný bojem s někým jiným, přidáš si bonus k útoku.\nKostky zákeřného útoku upravte podle úrovně (v Upravit → účinek).",
        { mods: [mod("damage", "1d6", "zákeřný útok – výhoda, nebo cíl bojuje s jiným")] },
      ),
      feat("Mazaná akce", "Můžeš použít jako bonusovou akci Odpoutání, Schování nebo Sprint každé kolo.", { level: 2 }),
      feat("Dokonalý střelec", "Při střelbě zbraní na dálku nemáš postih k zásahu, pokud je protivník těsně u tebe.", { level: 3 }),
      feat("Neuvěřitelné uhýbání", "Když tě zasáhne protivník, můžeš použít svoji reakci ke snížení zranění na polovinu.", { level: 5 }),
      feat("Vyváznutí", "Při neúspěšném záchranném hodu na obratnost utrpíš jen poloviční zranění, při úspěchu žádné.", { level: 7 }),
      feat("Spolehlivý talent", "Kdykoli používáš nějakou schopnost, ve které jsi zdatný, a hodíš na k20 9 a méně, můžeš to brát, jako že jsi hodil 10.", {
        level: 11,
      }),
      feat("Nepolapitelnost", "Pokud nejsi omráčený, žádný hod na útok proti tobě nebude mít výhodu.", { level: 18 }),
      feat(
        "Eso v rukávu",
        "Mine-li tvůj útok cíl v dosahu, můžeš změnit minutí na zásah. Nebo pokud neuspěješ v hodu na ověření vlastnosti, můžeš považovat hod k20 za 20. Jakmile použiješ tuto schopnost, můžeš ji použít znovu, až si krátce nebo důkladně odpočineš.",
        { level: 18, uses: { max: 1, used: 0 } },
      ),
    ],
  };
}

export function characterTemplates(): CharacterTemplate[] {
  return [
    {
      id: "blank",
      label: () => tr("Blank sheet", "Prázdný deník"),
      description: () => tr("All skills, no features.", "Všechny dovednosti, bez schopností."),
      build: () => newCharacterData(),
    },
    {
      id: "bohemia-warrior",
      label: () => tr("Warrior (14th c.)", "Válečník (14. stol.)"),
      description: () => tr("Fighting style, Second Wind, Action Surge, Extra Attack… d10 hit dice.", "Bojový styl, Druhý dech, Akční vlna, Útok navíc… kostka životů k10."),
      build: warrior,
    },
    {
      id: "bohemia-rogue",
      label: () => tr("Rogue (14th c.)", "Tulák (14. stol.)"),
      description: () => tr("Sneak Attack, Cunning Action, Uncanny Dodge… d8 hit dice.", "Zákeřný útok, Mazaná akce, Neuvěřitelné uhýbání… kostka životů k8."),
      build: rogue,
    },
  ];
}
