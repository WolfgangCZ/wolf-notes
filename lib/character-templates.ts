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

/** Ability score improvements at these levels: two +1 picks chosen on the sheet, counted automatically. */
const asi = (...levels: number[]): Feature[] =>
  levels.map((level) =>
    feat(
      "Zvýšení vlastností",
      "Zvyš jednu vlastnost o 2, nebo dvě vlastnosti o 1 (nejvýš na 20). Vyber je níže – do deníku se započítají samy.",
      { level, asi: ["", ""] },
    ),
  );

/** Features in level order (stable: same-level features keep their order). */
const byLevel = (fs: Feature[]): Feature[] => [...fs].sort((a, b) => (a.level ?? 1) - (b.level ?? 1));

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
    features: byLevel([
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
      // the group's additions – all training, nothing magical
      feat("Odhad soka", "Chvíli sleduješ postoj, úchop a nohy protivníka. Bonusovou akcí poznáš, jestli je v boji silnější, slabší, nebo zhruba stejný jako ty, a jakou zbraň umí nejlíp."),
      feat("Sekáč", "Když útokem na blízko srazíš tvora na 0 životů, můžeš hned zaútočit na jiného tvora v dosahu (jednou za tah).", { level: 4 }),
      feat("Štítová zeď", "Reakcí kryješ spojence vedle sebe, na kterého míří útok: dostane +2 OČ proti tomuto útoku. Musíš držet štít.", { level: 6 }),
      feat("Železná kůže", "V těžké zbroji si od každého sečného, bodného a drtivého zranění odečteš 3.", { level: 8 }),
      feat("Veterán", "Viděl jsi příliš mnoho bitev: nemůžeš být Vystrašený. Spojenci do 3 m od tebe mají +2 k záchranám proti strachu.", { level: 10 }),
      feat("Odzbrojení a podražení", "Když zasáhneš útokem na blízko, můžeš místo části zranění (−1d6) cíl odzbrojit, nebo podrazit: cíl si hází záchranu SÍL nebo OBR (SO 8 + zdatnost + SÍL), jinak upustí zbraň, nebo je Ležící.", { level: 12 }),
      feat("Tvrdá hlava", "Když tě zasáhne kritický zásah, můžeš z něj udělat obyčejný zásah. Jednou za den.", { level: 14, uses: { max: 1, used: 0 } }),
      feat("Neúnavný", "Pochod ani noc beze spánku tě nevyčerpají. Při krátkém odpočinku si navíc vyléčíš životy podle hodu.", { level: 16, roll: "level" }),
      feat("Pán bojiště", "Akční vlnu můžeš použít dvakrát za odpočinek (uprav maximum u Akční vlny).", { level: 19 }),
      ...asi(4, 6, 8, 12, 14, 16, 19),
    ]),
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
    features: byLevel([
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
      // the group's additions – all training, nothing magical
      feat("Odbornost", "Vyber si dvě dovednosti, ve kterých jsi zdatný: přičítáš si u nich dvojnásobek zdatnosti (v Upravit klepni na tečku dvakrát)."),
      feat("Zlodějská hantýrka", "Znáš tajnou řeč městských zlodějů a jejich značky křídou na zdech (tady se dá krást, tady kouše pes, tady udávají)."),
      feat("Rychlé prsty", "Kapsářství, otevírání zámků a zneškodnění pasti zvládneš jako bonusovou akci.", { level: 4 }),
      feat("Tisíc tváří", "Za minutu se převlékneš a změníš chůzi i řeč: poutník, kněz, kupec, pacholek.", {
        level: 6,
        mods: [mod("skill.deception", "adv", "v převleku za jiný stav")],
      }),
      feat("Kočičí krok", "Šplháš stejně rychle, jako chodíš, a skočíš dvakrát dál. Pád do 6 m ti nic neudělá.", { level: 8 }),
      feat("Vrhač nožů", "Jedním útokem můžeš hodit dva nože (dýky) – každý hází na zásah zvlášť. Tasení nože tě nestojí nic.", { level: 10 }),
      feat("Zahlazené stopy", "Kdo tě stopuje, má nevýhodu. V davu na trhu se ztratíš jako bonusovou akcí.", { level: 12 }),
      feat("Bystrý sluch", "Víš, kde je každý schovaný nebo neviditelný tvor do 3 m od tebe, pokud neslyšíš jen ticho (nejsi Ohlušený).", { level: 14 }),
      feat("Jed na čepeli", "Z bylin od kořenářky namícháš jed. Jednou za odpočinek přidá zásah čepelí jedové zranění.", {
        level: 16,
        uses: { max: 1, used: 0 },
        mods: [mod("damage", "2d6", "jed na čepeli")],
      }),
      feat("Ve stínu města", "V každém větším městě najdeš překupníka a donašeče: prodá kořist, sežene zprávy i úkryt (za peníze nebo za službu).", { level: 19 }),
      ...asi(4, 8, 10, 12, 16, 19),
    ]),
  };
}

/**
 * Monk without magic: a lay brother drilled in wrestling, staff and breath. Everything comes from training,
 * pushed to the edge of the believable (catching arrows, falling from towers). Unarmed damage grows by level.
 */
function monk(): Partial<CharacterData> {
  const noArmor = "Platí jen bez zbroje a bez štítu – když si zbroj oblékneš, schopnost vypni.";
  return {
    ...BOHEMIA_BASE(),
    klass: "Mnich",
    hitDice: "1d8",
    hp: 8,
    maxHp: 8,
    saves: ["dex", "wis"],
    profs: "Žádná zbroj ani štít; jednoduché zbraně, hůl, krátký meč, cep. Bylinkářské náčiní nebo jedno řemeslo z klášterní dílny.",
    attacks: [
      {
        id: uid(),
        name: "Úder pěstí, loktem, kolenem",
        ability: "dex",
        prof: true,
        bonus: "",
        damage: "1d6",
        addMod: true,
        type: "drtivé",
        text: "Kostka roste s úrovní: 1k6 → 1k8 (4.) → 1k10 (8.) → 2k6 (12.) → 2k8 (16.) → 2k10 (20.). Uprav ji v útoku.",
      },
    ],
    features: byLevel([
      feat("Obrana bez zbroje", `K obrannému číslu si přičítáš opravu moudrosti – uhýbáš dřív, než protivník dokončí nápřah.\n${noArmor}`, {
        mods: [mod("ac", "+wis")],
      }),
      feat(
        "Klášterní zápas",
        "Neozbrojené údery a mnišské zbraně (hůl, krátký meč, cep, dýka) můžeš vést obratností místo síly. Když v tahu zaútočíš, můžeš jako bonusovou akci přidat jeden neozbrojený úder navíc.",
      ),
      feat(
        "Smršť úderů",
        "Místo jednoho bonusového úderu jich zasadíš dva. Všechny tvé útoky v tomto tahu mají −2 (od 5. úrovně −1, od 9. úrovně žádný postih – pak účinek smaž).",
        { mods: [mod("attack", "-2", "smršť úderů")] },
      ),
      feat(
        "Úder do nervu",
        "Po zásahu neozbrojeným úderem mířeným na krk, spánek nebo pod žebra: cíl si hází záchranný hod na odolnost (SO 8 + zdatnost + MDR), jinak je do konce tvého příštího tahu Omráčený. Použití za den = polovina úrovně, nejméně 1 (uprav maximum).",
        { uses: { max: 1, used: 0 } },
      ),
      feat("Vyhýbání", "Při úspěšném záchranném hodu na obratnost proti plošnému zranění (pád trámů, salva šípů, výbuch prachu) neutrpíš žádné zranění.", { level: 2 }),
      feat(
        "Rychlé nohy",
        "Bez zbroje se pohybuješ o 3 m rychleji (od 6. úrovně o 4,5 m, od 10. o 6 m, od 14. o 7,5 m, od 18. o 9 m). Uprav si rychlost.",
        { level: 2 },
      ),
      feat(
        "Chytání šípů",
        "Reakcí srazíš nebo chytíš střelu, která tě zasáhla: zranění se sníží o hod níže. Klesne-li na 0, střelu držíš v ruce a můžeš ji hned hodit zpátky (jako útok, dostřel 6/18 m).",
        { level: 3, roll: "1d10+dex+level" },
      ),
      feat("Klidná mysl", "Roky modliteb a mlčení: strach a zastrašování na tebe skoro neplatí.", {
        level: 3,
        mods: [mod("save", "+2", "proti strachu a zastrašení"), mod("save.wis", "adv", "proti strachu a zastrašení")],
      }),
      feat(
        "Pomalý pád",
        "Když padáš a máš na dosah stěnu, lano nebo větve, reakcí zbrzdíš pád: zranění z pádu se sníží o 5 × úroveň. Na 20. úrovni přežiješ seskok z věže katedrály bez škrábnutí.",
        { level: 4 },
      ),
      feat("Útok navíc", "Můžeš jako akci zaútočit dvakrát.", { level: 5 }),
      feat("Zocelené tělo", "Půsty, studená voda a byliny: nemoci tě neberou – ani mor. Proti jedům máš výhodu.", {
        level: 5,
        mods: [mod("save", "adv", "proti jedu a nemoci")],
      }),
      feat(`Výcvik těla I`, `+1 OČ. ${noArmor}`, { level: 5, mods: [mod("ac", "+1")] }),
      feat(
        "Hojení dechem",
        "Minutu klidného dýchání a stažení svalů nad ranou: vyléčíš si životy podle hodu (2 × úroveň). Jednou za důkladný odpočinek.",
        { level: 7, uses: { max: 1, used: 0 }, roll: "level+level" },
      ),
      feat("Dokonalé vyhýbání", "Vyhýbání platí i při neúspěchu: utrpíš jen poloviční zranění.", { level: 9 }),
      feat(`Výcvik těla II`, `Další +1 OČ. ${noArmor}`, { level: 10, mods: [mod("ac", "+1")] }),
      feat("Mithridatium", "Léta drobných dávek jedu: jedy ti už neublíží a nemůžeš být Otrávený.", { level: 11 }),
      feat("Neochvějná duše", "Jsi zdatný ve všech záchranných hodech (zaškrtni je v Upravit). Jednou za den můžeš neúspěšný záchranný hod zopakovat.", {
        level: 13,
        uses: { max: 1, used: 0 },
      }),
      feat(
        "Smrtící dotek",
        "Úder přesně do srdce nebo šíje. Po zásahu neozbrojeným úderem si cíl hází záchranný hod na odolnost (SO 8 + zdatnost + MDR): při neúspěchu klesne na 0 životů, při úspěchu utrpí 5k10 drtivého zranění. Jen na tvory s tělem, jaké znáš. Jednou za důkladný odpočinek.",
        { level: 15, uses: { max: 1, used: 0 } },
      ),
      feat(`Výcvik těla III`, `Další +1 OČ. ${noArmor}`, { level: 15, mods: [mod("ac", "+1")] }),
      feat("Nestárnoucí tělo", "Stárneš pomalu a stáří ti nebere sílu ani obratnost. Lidé ti hádají o dvacet let méně.", { level: 17 }),
      feat(`Výcvik těla IV`, `Další +1 OČ. ${noArmor}`, { level: 20, mods: [mod("ac", "+1")] }),
      feat("Mistr řádu", "Zvyš si obratnost a moudrost o 4 (nejvýš na 24). Když hodíš iniciativu a nemáš žádné použití Úderu do nervu, jedno se ti vrátí.", {
        level: 20,
      }),
      ...asi(4, 8, 12, 16, 19),
    ]),
  };
}

/**
 * Barbarian without magic: a borderland fighter (Šumava woods, Lithuanian or Cuman mercenary) whose rage is
 * pure body and will. The Rage feature is switched off by default – tick it when the rage starts.
 */
function barbarian(): Partial<CharacterData> {
  const rage = "během zuřivosti";
  return {
    ...BOHEMIA_BASE(),
    klass: "Barbar",
    hitDice: "1d12",
    hp: 12,
    maxHp: 12,
    saves: ["str", "con"],
    profs: "Lehká a střední zbroj, štíty; jednoduché i válečné zbraně.",
    features: byLevel([
      feat(
        "Zuřivost",
        "Bonusovou akcí propadneš zuřivosti na 1 minutu (zaškrtni, ať platí účinky): +2 ke zranění útoky na blízko silou (u střelby si ho odečti) (od 9. úrovně +3, od 16. +4 – uprav), výhoda na ověření a záchrany síly, sečné, bodné a drtivé zranění se ti snižuje na polovinu. Na začátku získáš dočasné životy podle hodu. Za zuřivosti nemůžeš soustředit se na nic jemného (číst, smlouvat). Použití za den: 2 (od 3. úrovně 3, od 6. 4, od 12. 5, od 17. 6).",
        {
          active: false,
          uses: { max: 2, used: 0 },
          roll: "level+con",
          mods: [mod("damage", "+2"), mod("check.str", "adv"), mod("save.str", "adv")],
        },
      ),
      feat("Obrana bez zbroje", "K obrannému číslu si přičítáš opravu odolnosti – kůže jako dubová kůra. Platí jen bez zbroje (štít smíš). Když si zbroj oblékneš, schopnost vypni.", {
        mods: [mod("ac", "+con")],
      }),
      feat("Bezohledný útok", "První útok v tahu můžeš vést s výhodou. Do tvého příštího tahu ale mají výhodu i útoky proti tobě.", {
        level: 2,
        mods: [mod("attack", "adv", "bezohledný útok – útoky na tebe mají výhodu")],
      }),
      feat("Vycítění nebezpečí", "Tušíš propadlé prkno i kuši za oknem.", { level: 2, mods: [mod("save.dex", "adv", "proti nebezpečí, které vidíš")] }),
      feat(
        "Nikdy nezaskočen",
        "Spíš s rukou na sekyře. Na iniciativu máš výhodu, a když tě přepadnou, můžeš v prvním kole jednat, pokud hned propadneš zuřivosti.",
        { level: 3, mods: [mod("init", "adv")] },
      ),
      feat("Útok navíc", "Můžeš jako akci zaútočit dvakrát.", { level: 5 }),
      feat("Rychlé nohy", "Bez těžké zbroje se pohybuješ o 3 m rychleji. Uprav si rychlost.", { level: 5 }),
      feat(
        "Bojový řev",
        "Akcí zařveš tak, že se koně plaší: každý nepřítel do 9 m, který tě slyší, si hází záchranný hod na moudrost (SO 8 + zdatnost + CHA), jinak je do konce tvého příštího tahu Vystrašený. Jednou za krátký odpočinek.",
        { level: 7, uses: { max: 1, used: 0 } },
      ),
      feat("Drtivý kritický zásah", "Při kritickém zásahu na blízko hoď o jednu kostku zranění zbraně víc (od 13. úrovně o dvě, od 17. o tři).", {
        level: 9,
      }),
      feat(
        "Neústupná zuřivost",
        "Když za zuřivosti klesneš na 0 životů, hoď si záchranný hod na odolnost SO 10. Při úspěchu zůstaneš na 1 životě. Každé další použití před odpočinkem zvyšuje SO o 5.",
        { level: 11 },
      ),
      feat("Nezlomná vůle", "Za zuřivosti tě nic nezlomí ani nepřemluví.", { level: 14, mods: [mod("save.wis", "+4", rage)] }),
      feat("Neúnavná zuřivost", "Zuřivost končí jen tehdy, když chceš, nebo když upadneš do bezvědomí. Po ní nejsi vyčerpaný.", { level: 15 }),
      feat("Nezdolná síla", "Když je výsledek tvého ověření síly menší než tvoje hodnota síly, použij místo něj hodnotu síly.", { level: 18 }),
      feat("Živoucí legenda", "Zvyš si sílu a odolnost o 4 (nejvýš na 24). O tvých činech se zpívá od Šumavy po Krakov.", { level: 20 }),
      ...asi(4, 8, 12, 16, 19),
    ]),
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
    {
      id: "bohemia-monk",
      label: () => tr("Monk (14th c.)", "Mnich (14. stol.)"),
      description: () =>
        tr("No magic, only training: Flurry of Blows, nerve strike, catching arrows… d8 hit dice.", "Bez magie, jen výcvik: Smršť úderů, Úder do nervu, Chytání šípů… kostka životů k8."),
      build: monk,
    },
    {
      id: "bohemia-barbarian",
      label: () => tr("Barbarian (14th c.)", "Barbar (14. stol.)"),
      description: () => tr("Rage, Reckless Attack, War Cry, Relentless Rage… d12 hit dice.", "Zuřivost, Bezohledný útok, Bojový řev, Neústupná zuřivost… kostka životů k12."),
      build: barbarian,
    },
  ];
}
