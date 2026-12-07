/**
 * Czech 14th-century Bohemia name generators (persons, taverns, shops, villages, towns).
 * Noble predicates are invented or generic village names — no real famous families.
 */
import { chance, pick, pickWeighted, rollRange } from "../random";

/** 0..1 from the shared (possibly seeded) random source. */
const rnd = () => rollRange(0, 9999) / 10000;
import type { BohemiaShopKind, Gender } from "../types";

// ------------------------------------------------------------------ first names

const M_FIRST = [
  "Ješek", "Hašek", "Bušek", "Mikuláš", "Václav", "Ondřej", "Petr", "Jakub", "Mikeš", "Zbyněk",
  "Oldřich", "Bohuslav", "Přibík", "Ctibor", "Smil", "Hynek", "Jan", "Prokop", "Matěj", "Vavřinec",
  "Beneš", "Pešek", "Mareš", "Ješko", "Štěpán", "Kunrát", "Bohuněk", "Vítek", "Mach", "Bartoš",
  "Havel", "Jíra", "Martin", "Řehoř", "Šimon", "Tomáš", "Vojtěch", "Zdeněk", "Heřman", "Jindřich",
  "Albrecht", "Pavel", "Bořek", "Dobeš", "Drslav", "Habart", "Jaroš", "Lipolt", "Mrakeš", "Ratibor",
  "Sezema", "Sulek", "Kuneš", "Domaslav", "Vilém", "Ojíř", "Hroch", "Janek", "Blažek", "Dětřich",
  "Kříž", "Michal", "Filip", "Bohunek", "Vacek", "Litold", "Načerat", "Hostislav", "Zachař", "Ješík",
];

const F_FIRST = [
  "Anna", "Kateřina", "Dorota", "Markéta", "Anežka", "Ludmila", "Eliška", "Johanka", "Machna", "Ofka",
  "Bětka", "Dobrava", "Zdena", "Kunka", "Jitka", "Mlada", "Běta", "Mandalena", "Klára", "Barbora",
  "Hedvika", "Perchta", "Ženka", "Mařka", "Dorotka", "Kačka", "Bohunka", "Svatava", "Bolka", "Dobroslava",
  "Markyta", "Linka", "Elška", "Hana", "Pavla", "Vratislava", "Jana", "Adlička", "Bohuslava", "Kristina",
  "Mikulka", "Agnežka", "Helena", "Apolena", "Juta", "Zbyňka", "Radoslava",
];

// ------------------------------------------------------------------ surnames / přídomky

/** [masculine, feminine] appellative by trade. */
const TRADE: [string, string][] = [
  ["Kovář", "Kovářka"], ["Švec", "Ševcová"], ["Řezník", "Řezníková"], ["Mlynář", "Mlynářka"],
  ["Tesař", "Tesařka"], ["Kolář", "Kolářka"], ["Krejčí", "Krejčová"], ["Pekař", "Pekařka"],
  ["Sladovník", "Sladovnice"], ["Bednář", "Bednářka"], ["Hrnčíř", "Hrnčířka"], ["Rybář", "Rybářka"],
  ["Tkadlec", "Tkadlena"], ["Kožešník", "Kožešnice"], ["Uhlíř", "Uhlířka"], ["Sedlář", "Sedlářka"],
  ["Provazník", "Provaznice"], ["Kramář", "Kramářka"], ["Voskář", "Voskářka"], ["Zedník", "Zedníková"],
  ["Sládek", "Sládková"], ["Ovčák", "Ovčačka"], ["Bečvář", "Bečvářka"], ["Koželuh", "Koželužka"],
];

/** [masculine, feminine] appellative by look or temper. */
const TRAIT: [string, string][] = [
  ["Malý", "Malá"], ["Kulhavý", "Kulhavá"], ["Ryšavý", "Ryšavá"], ["Černý", "Černá"], ["Bílý", "Bílá"],
  ["Dlouhý", "Dlouhá"], ["Hrbatý", "Hrbatá"], ["Veselý", "Veselá"], ["Tlustý", "Tlustá"], ["Starý", "Stará"],
  ["Mladý", "Mladá"], ["Chromý", "Chromá"], ["Šilhavý", "Šilhavá"], ["Hlučný", "Hlučná"], ["Kudrnatý", "Kudrnatá"],
  ["Bradatý", "Bradatá"], ["Lysý", "Lysá"], ["Krátký", "Krátká"], ["Smutný", "Smutná"], ["Pobožný", "Pobožná"],
];

/** [masculine, feminine] nickname nouns. */
const NOUN: [string, string][] = [
  ["Kohout", "Kohoutová"], ["Vrabec", "Vrabcová"], ["Sýkora", "Sýkorová"], ["Zajíc", "Zajícová"],
  ["Vlk", "Vlková"], ["Kos", "Kosová"], ["Beran", "Beranová"], ["Kozel", "Kozlová"], ["Holub", "Holubová"],
  ["Brabec", "Brabcová"], ["Liška", "Lišková"], ["Medvěd", "Medvědová"], ["Hrách", "Hrachová"],
  ["Kotrba", "Kotrbová"], ["Bouda", "Boudová"], ["Pecka", "Pecková"], ["Vodička", "Vodičková"],
  ["Kubíček", "Kubíčková"], ["Šafář", "Šafářka"], ["Kalous", "Kalousová"],
];

/** Patronymic possessives ("Ješek Petrův", "Anna Petrova"). */
const PATRONYM: [string, string][] = [
  ["Petrův", "Petrova"], ["Marešův", "Marešova"], ["Ondřejův", "Ondřejova"], ["Havlův", "Havlova"],
  ["Martinův", "Martinova"], ["Pavlův", "Pavlova"], ["Jakubův", "Jakubova"], ["Bartošův", "Bartošova"],
  ["Vavřincův", "Vavřincova"], ["Štěpánův", "Štěpánova"], ["Benešův", "Benešova"], ["Kunešův", "Kunešova"],
  ["Machův", "Machova"], ["Mikulášův", "Mikulášova"],
];

const FROM_TOWN = [
  "z Chrudimi", "z Kouřimi", "z Čáslavi", "z Hradce", "z Kolína", "z Berouna", "z Rakovníka", "z Písku",
  "z Loun", "ze Žatce", "z Litoměřic", "z Klatov", "z Domažlic", "z Jihlavy", "z Brna", "z Plzně",
  "z Budějovic", "z Prachatic", "z Kutné Hory", "ze Slaného", "z Mělníka", "z Nymburka", "z Mostu",
  "z Vysokého Mýta", "z Kladska", "z Říčan", "z Prahy", "ze Znojma", "z Olomouce", "z Lipníka",
];

const FROM_VILLAGE = [
  "z Horní Lhoty", "z Dolní Lhoty", "z Újezda", "ze Lhotky", "z Bukovce", "z Hájku", "z Podhradí",
  "z Doubravky", "z Mokrého", "z Býkovic", "z Ostrovan", "z Chlumu", "z Kamenice", "z Bořkova",
  "z Radkovic", "z Lipan", "z Nové Vsi", "ze Zahrádky", "z Dvorců", "z Boru",
];

const HOUSE_SIGN = [
  "od Zlatého kola", "od Bílého lva", "od Černé růže", "od Tří lilií", "od Kamenného zvonu",
  "od Zlaté hvězdy", "od Modré štiky", "od Zeleného stromu", "od Dvou slunců", "od Červeného jelena",
  "od Zlatého kříže", "od Černého orla", "od Bílé labutě", "od Tří kaprů", "od Zlaté konvice",
];

// ------------------------------------------------------------------ nobility predicates (invented)

const ADJ_GEN: [string, string][] = [
  ["Černého", "Černé"], ["Bílého", "Bílé"], ["Vysokého", "Vysoké"], ["Zeleného", "Zelené"],
  ["Kamenného", "Kamenné"], ["Starého", "Staré"], ["Nového", "Nové"], ["Vlčího", "Vlčí"],
  ["Orlího", "Orlí"], ["Sokolího", "Sokolí"], ["Medvědího", "Medvědí"], ["Jeleního", "Jelení"],
  ["Krkavčího", "Krkavčí"], ["Liščího", "Liščí"], ["Dubového", "Dubové"], ["Červeného", "Červené"],
];
const NOUN_GEN_M = ["Hrádku", "Kamene", "Vrchu", "Potoka", "Brodu", "Hradu", "Chlumu", "Dvora", "Týna", "Újezda"];
const NOUN_GEN_F = ["Hory", "Skály", "Lhoty", "Lípy", "Vody", "Hůrky", "Doubravy", "Věže", "Stráně", "Studánky"];

const SIMPLE_PREDICATE = [
  "ze Lhoty", "z Doubravice", "z Chlumce", "z Bukovan", "z Lešan", "z Radkovic", "z Mezilesí",
  "z Ostrova", "z Kamenice", "z Vrchoviště", "ze Smilkova", "z Hrádku", "z Bořetic", "z Hostivic",
  "z Mstiboře", "ze Zbyslavi", "z Lukova", "z Jesenice", "z Kralovic", "z Mokré", "z Vlčkova",
  "z Hořan", "z Chotěbuzi", "ze Stránky", "z Pecinova", "z Ratiboře",
];

const zPrep = (word: string) => (/^(s|z|š|ž|lh|vš|mst|sv|sm|st|sk|šk|zl|zd|kř)/i.test(word) ? "ze" : "z");

function noblePredicate(): string {
  if (chance(0.55)) return pick(SIMPLE_PREDICATE);
  const [am, af] = pick(ADJ_GEN);
  const fem = chance(0.5);
  const adj = fem ? af : am;
  const noun = pick(fem ? NOUN_GEN_F : NOUN_GEN_M);
  return `${zPrep(adj)} ${adj} ${noun}`;
}

// ------------------------------------------------------------------ other groups

const GERMAN_M = [
  "Nikl", "Hensl", "Kunc", "Konrád", "Hainrich", "Ulrich", "Walther", "Ott", "Lorenc", "Fridrich",
  "Merklin", "Petrlin", "Jekl", "Hanuš", "Lutolt", "Wernher", "Rudlin", "Lienhart", "Seidl", "Frenzl",
];
const GERMAN_F = ["Elsel", "Gerdrut", "Kathrein", "Margret", "Agnes", "Adelheid", "Kunigunda", "Diemut", "Gutta", "Irmel", "Mechtild", "Hedwig"];
const GERMAN_SURNAME = [
  "Ebner", "Frenczl", "Kamerer", "Weidner", "Pfaff", "Rothe", "Schreiber", "Zeidler", "Pilgram", "Mulner",
  "Smid", "Kraus", "Hofer", "Stolcz", "Glaser", "Wolfel", "Peczold", "Hübner", "Ledrer", "Mautner",
];
/** Period feminine form: "Kathrein Ebnerin". */
const germanFem = (s: string) => s.replace(/e$/, "") + "in";

const JEW_M = [
  "Abraham", "Izák", "Lazar", "Mojžíš", "Aron", "Šalamoun", "Josef", "Eliáš", "Natan", "Samuel",
  "Baruch", "Jonáš", "David", "Efraim", "Menachem", "Jekl", "Jakub", "Chaim",
];
const JEW_F = ["Sára", "Rebeka", "Lea", "Ráchel", "Dina", "Ester", "Judita", "Mirjam", "Chana", "Cipora", "Bela", "Hendl", "Gutl", "Frumet"];
const JEW_FATHER = ["Abraham", "Izák", "Lazar", "Mojžíš", "Aron", "Šalamoun", "Josef", "Eliáš", "Natan", "Samuel", "Baruch", "Jonáš", "David"];

const IT_M = ["Renier", "Lapo", "Tommaso", "Bernardo", "Vanni", "Niccolò", "Bonaccorso", "Ruggero", "Cino", "Guido", "Filippo", "Andrea", "Matteo", "Bindo"];
const IT_F = ["Giovanna", "Bice", "Lapa", "Tessa", "Caterina", "Margherita", "Nanna"];
const IT_CITY = ["z Florencie", "ze Sieny", "z Benátek", "z Janova", "z Lukky", "z Milána", "z Pisy", "z Boloně"];
const HU_M = ["Mikloš", "Pál", "Laczko", "Ištvan", "Jánoš", "Bálint", "Benedek"];
const HU_F = ["Ilona", "Katalin", "Ágota", "Piroška"];
const PL_M = ["Stanko", "Mikolaj", "Jaśko", "Wojciech", "Przecław", "Bolko"];
const PL_F = ["Jadwiga", "Małgorzata", "Dobrochna", "Świętosława"];
const OTHER_FOREIGN_M = ["Gerhard z Kolína nad Rýnem", "Jean Francouz", "Hanuš Sas", "Rudolf Rakušan", "Hainrich Bavor", "Arnošt z Míšně"];
const OTHER_FOREIGN_F = ["Isabela Francouzka", "Gertruda ze Saska", "Klára Rakušanka", "Adéla z Míšně"];

const OUTLAW_NICK_M = [
  "Sekyra", "Oko", "Kudla", "Krkavec", "Zubatý", "Rezatý", "Pazour", "Sršeň", "Klacek", "Smola",
  "Bezucho", "Kosa", "Medvěd", "Jednooký", "Černý", "Kopáč", "Švihák", "Mlátek", "Ohař", "Vlčák",
];
const OUTLAW_NICK_F = ["Vrána", "Kudla", "Liška", "Straka", "Jehla", "Kosa", "Sekyrka", "Zubatá", "Kočka"];
const MERC_FROM = ["z Míšně", "z Lužice", "ze Slezska", "z Bavor", "z Rakous", "z Uher", "z Polska", "z Kladska"];

const MINER_NICK = ["Krtek", "Kahan", "Želízko", "Kladivo", "Perlík", "Šachta", "Rumpál", "Čakan", "Hlubina", "Klín"];

const VAGRANT_M = ["Píšťala", "Kotrmelec", "Loutna", "Tulák", "Šumař", "Bubeník", "Medvědář", "Žák", "Poutník", "Vandrák", "Mastičkář", "Bosák", "Dudák"];
const VAGRANT_F = ["Kejklířka", "Tanečnice", "Poutnice", "Bosá", "Zpěvačka", "Písnička", "Věštkyně", "Tulačka"];

const NUN_HOUSE = ["od svatého Jiří", "od svaté Kláry", "od svaté Anny", "od svaté Markéty", "z Doksan", "z Teplé"];
const FRIAR_HOUSE = ["od svatého Jakuba", "od svatého Klimenta", "od Matky Boží Sněžné", "od svatého Jiljí", "ze Zbraslavi", "z Břevnova"];

// ------------------------------------------------------------------ people

const first = (g: "m" | "f") => pick(g === "f" ? F_FIRST : M_FIRST);

function commonSurname(g: "m" | "f"): string {
  const table = pickWeighted<[string, string][]>([
    [TRADE, 4],
    [TRAIT, 3],
    [NOUN, 3],
    [PATRONYM, 2],
  ]);
  const [m, f] = pick(table);
  return g === "f" ? f : m;
}

/** Full name for a Bohemian NPC of the given origin ("n" is treated as "m"). */
export function bohemiaName(originId: string, gender: Gender): string {
  const g: "m" | "f" = gender === "f" ? "f" : "m";
  switch (originId) {
    case "slechta": {
      const elder = g === "m" && chance(0.15) ? ` ${pick(["starší", "mladší"])}` : "";
      return `${first(g)}${elder} ${noblePredicate()}`;
    }
    case "duchovenstvo": {
      if (g === "f") {
        return chance(0.7) ? `Sestra ${first("f")} ${pick(NUN_HOUSE)}` : `${first("f")} ${pick(FROM_TOWN)}`;
      }
      return pickWeighted<() => string>([
        [() => `Bratr ${first("m")}${chance(0.5) ? ` ${pick(FRIAR_HOUSE)}` : ""}`, 4],
        [() => `${first("m")} ${pick(FROM_TOWN)}`, 4],
        [() => `Mistr ${first("m")} ${pick(FROM_TOWN)}`, 2],
      ])();
    }
    case "mestane":
      return pickWeighted<() => string>([
        [() => `${first(g)} ${commonSurname(g)}`, 5],
        [() => `${first(g)} ${pick(FROM_TOWN)}`, 2],
        [() => `${first(g)} ${pick(HOUSE_SIGN)}`, 3],
      ])();
    case "poddani":
      return pickWeighted<() => string>([
        [() => `${first(g)} ${commonSurname(g)}`, 6],
        [() => `${first(g)} ${pick(FROM_VILLAGE)}`, 3],
        [() => first(g), 1],
      ])();
    case "haviri":
      if (g === "f") return chance(0.5) ? `${first("f")} Havířka` : `${first("f")} řečená ${pick(MINER_NICK)}`;
      return pickWeighted<() => string>([
        [() => `${first("m")} řečený ${pick(MINER_NICK)}`, 4],
        [() => `${first("m")} z Hory`, 2],
        [() => `${pick([...M_FIRST, ...GERMAN_M])} ${commonSurname("m")}`, 3],
      ])();
    case "nemci": {
      const s = pick(GERMAN_SURNAME);
      return g === "f" ? `${pick(GERMAN_F)} ${germanFem(s)}` : `${pick(GERMAN_M)} ${s}`;
    }
    case "zide": {
      const father = pick(JEW_FATHER);
      if (g === "f") return chance(0.8) ? `${pick(JEW_F)} dcera ${father}ova` : `${pick(JEW_F)} ze Židovského města`;
      return pickWeighted<() => string>([
        [() => `${pick(JEW_M)} syn ${father}ův`, 6],
        [() => `${pick(JEW_M)} ze Židovského města`, 2],
        [() => `${pick(JEW_M)} od Staré školy`, 1],
      ])();
    }
    case "cizinci":
      return pickWeighted<() => string>([
        [() => (g === "f" ? `${pick(IT_F)} ${pick(IT_CITY)}` : `${chance(0.4) ? "Mistr " : ""}${pick(IT_M)} ${pick(IT_CITY)}`), 5],
        [() => (g === "f" ? `${pick(HU_F)} Uherka` : `${pick(HU_M)} Uher`), 2],
        [() => (g === "f" ? `${pick(PL_F)} Polka` : `${pick(PL_M)} ${chance(0.5) ? "Polák" : "z Krakova"}`), 2],
        [() => pick(g === "f" ? OTHER_FOREIGN_F : OTHER_FOREIGN_M), 1],
      ])();
    case "lapkove":
      if (g === "f") return `${first("f")} řečená ${pick(OUTLAW_NICK_F)}`;
      return pickWeighted<() => string>([
        [() => `${first("m")} řečený ${pick(OUTLAW_NICK_M)}`, 6],
        [() => `${first("m")} ${commonSurname("m")}`, 2],
        [() => `${pick([...M_FIRST, ...GERMAN_M])} ${pick(MERC_FROM)}`, 2],
      ])();
    case "potulni":
      if (g === "f") return chance(0.75) ? `${first("f")} ${pick(VAGRANT_F)}` : `${first("f")} ${pick(FROM_TOWN)}`;
      return chance(0.7) ? `${first("m")} ${pick(VAGRANT_M)}` : `${first("m")} ${pick(FROM_TOWN)}`;
    default:
      return `${first(g)} ${commonSurname(g)}`;
  }
}

// ------------------------------------------------------------------ taverns

const SIGN_ADJ: [string, string][] = [
  ["Zlatého", "Zlaté"], ["Černého", "Černé"], ["Bílého", "Bílé"], ["Červeného", "Červené"],
  ["Zeleného", "Zelené"], ["Modrého", "Modré"], ["Starého", "Staré"], ["Divokého", "Divoké"],
  ["Opilého", "Opilé"], ["Veselého", "Veselé"], ["Kulhavého", "Kulhavé"], ["Stříbrného", "Stříbrné"],
];
const SIGN_NOUN_M = ["kohouta", "lva", "jelena", "koně", "beránka", "kapra", "hada", "medvěda", "vola", "orla", "meče", "prstenu", "kola", "klíče", "džbánu", "soudku", "zvonu", "srpu", "kříže", "kance"];
const SIGN_NOUN_F = ["husy", "hvězdy", "lilie", "růže", "labutě", "štiky", "konvice", "korouhve", "podkovy", "vrány", "ovce", "lípy", "koruny", "kozy"];
const SIGN_PLURAL = [
  "Tří kaprů", "Tří kohoutů", "Dvou koček", "Tří lilií", "Dvou medvědů", "Sedmi havranů", "Tří korun",
  "Dvou mečů", "Pěti kostek", "Tří pštrosů", "Dvou slunců", "Tří housliček", "Dvanácti apoštolů",
];
const TAVERN_PLACE = [
  "Krčma pod Lipou", "Šenk na Rozcestí", "Hospoda Na Hrázi", "Krčma u Brodu", "Šenk u Mlýna",
  "Krčma Na Kopečku", "Hospoda pod Hradem", "Krčma u Božích muk", "Šenk za Branou", "Krčma Na Spáleništi",
  "Hospoda u Převozu", "Krčma v Podskalí", "Šenk u Šibenice", "Krčma na Zlaté stezce", "Hospoda Na Bahně",
];

function sign(): string {
  const r = rnd();
  if (r < 0.2) return pick(SIGN_PLURAL);
  const [am, af] = pick(SIGN_ADJ);
  return r < 0.6 ? `${am} ${pick(SIGN_NOUN_M)}` : `${af} ${pick(SIGN_NOUN_F)}`;
}

export function bohemiaTavernName(): string {
  return chance(0.7) ? `U ${sign()}` : pick(TAVERN_PLACE);
}

// ------------------------------------------------------------------ shops

const SHOP: Record<BohemiaShopKind, { prefix: string[]; signs: string[] }> = {
  kupec: {
    prefix: ["Krám", "Kupecký dům", "Sklad"],
    signs: ["Zlaté váhy", "Černého orla", "Tří korun", "Zlatého beránka", "Bílého koně", "Stříbrné lodi"],
  },
  kovar: {
    prefix: ["Kovárna"],
    signs: ["Kladiva", "Podkovy", "Kovadliny", "Železné ruky", "Tří hřebů", "Rudé výhně"],
  },
  korenar: {
    prefix: ["Apatyka", "Krám s kořením", "Kořenářský krám"],
    signs: ["Bílého jednorožce", "Zlatého hada", "Tří šafránů", "Černého mouřenína", "Zlaté moždíře", "Zelené šalvěje"],
  },
  soukenik: {
    prefix: ["Soukenický krám", "Postřihačská dílna", "Krám se suknem"],
    signs: ["Zlatého beránka", "Tří nůžek", "Modrého pruhu", "Bílé ovce", "Zlatého rouna", "Červené role"],
  },
  zlatnik: {
    prefix: ["Zlatnická dílna", "Zlatnický krám"],
    signs: ["Zlatého prstenu", "Stříbrné číše", "Zlaté hvězdy", "Perlové koruny", "Zlatého kalichu", "Tří granátů"],
  },
  sedlar: {
    prefix: ["Sedlářská dílna", "Řemenářský krám"],
    signs: ["Bílého koně", "Zlaté uzdy", "Černého hřebce", "Stříbrné ostruhy", "Dvou podkov"],
  },
  zbrojir: {
    prefix: ["Platnéřská dílna", "Zbrojířská dílna", "Mečířský krám"],
    signs: ["Železného rytíře", "Zlaté přilby", "Meče", "Kroužkové košile", "Černé kuše", "Tří šípů"],
  },
  pisar: {
    prefix: ["Písařská světnice", "Knihařská dílna", "Iluminátorská dílna"],
    signs: ["Zlatého pera", "Kalamáře", "Svatého Lukáše", "Zlaté knihy", "Modré pečeti", "Tří brků"],
  },
  pekar: {
    prefix: ["Pekařský krám", "Pekárna", "Chlebný krám"],
    signs: ["Zlatého preclíku", "Tří housek", "Bílého pecnu", "Medového perníku", "Zlatého klasu"],
  },
  trh: {
    prefix: ["Stánek", "Bouda", "Kotec"],
    signs: ["kašny", "Masných krámů", "Týnského kostela", "Rynku", "Koňského trhu", "Uhelného trhu"],
  },
};

export function bohemiaShopName(kind: BohemiaShopKind): string {
  const s = SHOP[kind] ?? SHOP.kupec;
  if (kind === "trh") return `${pick(s.prefix)} u ${pick(s.signs)}`;
  return `${pick(s.prefix)} U ${pick(s.signs)}`;
}

// ------------------------------------------------------------------ villages & towns

const LHOTA_PRE = ["Horní ", "Dolní ", "Nová ", "Malá ", "Velká ", "Kamenná ", "Dlouhá ", "Pustá "];
const LHOTA_POST = [" pod Lesem", " u Brodu", " nad Potokem", " pod Hradem", " u Rybníka"];
const ICE_ROOTS = ["Bohuslav", "Radkov", "Hostiv", "Dobřej", "Mladějov", "Kojet", "Chot", "Lib", "Vojkov", "Domaslav", "Kunrat", "Zbraslav", "Sedl", "Jeníkov", "Pašov", "Mirot", "Heřman", "Ondřejov", "Bořet", "Ratibor"];
const OV_ROOTS = ["Bořk", "Radk", "Mstiš", "Pešk", "Jank", "Mík", "Drah", "Ješk", "Buš", "Smil", "Hynk", "Hašk", "Bušk", "Mareš"];
const ANY = ["Dubany", "Lužany", "Brodany", "Lipany", "Chlumany", "Vrbany", "Topolany", "Lesany", "Bukovany", "Ostrovany"];
const PLAIN_VILLAGE = [
  "Újezd", "Nová Ves", "Bílá Ves", "Podhradí", "Hájek", "Mokrá", "Kamenice", "Lipovec", "Doubravka", "Bukovec",
  "Chlum", "Zahrádka", "Ostrov", "Hrádek", "Dvorce", "Bor", "Žďár", "Lazce", "Paseky", "Rovná",
];

export function bohemiaVillageName(): string {
  const r = rnd();
  if (r < 0.25) {
    const base = chance(0.25) ? "Lhotka" : "Lhota";
    if (base === "Lhotka") return chance(0.5) ? `${base}${pick(LHOTA_POST)}` : base;
    return chance(0.6) ? `${pick(LHOTA_PRE)}${base}` : `${base}${pick(LHOTA_POST)}`;
  }
  let name: string;
  if (r < 0.5) name = `${pick(ICE_ROOTS)}ice`;
  else if (r < 0.7) name = `${pick(OV_ROOTS)}ov`;
  else if (r < 0.8) name = pick(ANY);
  else name = pick(PLAIN_VILLAGE);
  // "Horní / Dolní" are invariant adjectives, so they fit every gender and number
  return chance(0.2) ? `${pick(["Horní", "Dolní"])} ${name}` : name;
}

const REAL_TOWNS = [
  "Praha", "Staré Město pražské", "Nové Město pražské", "Malá Strana", "Kutná Hora", "Plzeň", "Brno", "Jihlava",
  "Hradec", "Písek", "Český Krumlov", "Domažlice", "Žatec", "Most", "Litoměřice", "Kouřim", "Čáslav", "Slaný",
  "Chrudim", "Kolín", "Beroun", "Louny", "Klatovy", "Budějovice", "Mělník", "Nymburk", "Prachatice", "Vysoké Mýto",
];
const INV_M_ADJ = ["Nový", "Starý", "Horní", "Dolní", "Český", "Kamenný", "Bílý", "Černý", "Vysoký", "Železný"];
const INV_M_NOUN = ["Brod", "Týn", "Hradec", "Újezd", "Kamenec", "Dvůr"];
const INV_F = ["Stříbrná Hora", "Nová Hora", "Rudná Hora", "Bílá Hora", "Kamenná Lhota", "Zlatá Stráň"];
const INV_ROOT = ["Kamenice", "Bystřice", "Lomnice", "Hradiště", "Bělá", "Mýto", "Libochov", "Smilov", "Radkov", "Ústí", "Týnec"];
const RIVER_INSTR = ["Vltavou", "Labem", "Ohří", "Sázavou", "Otavou", "Lužnicí", "Jizerou", "Berounkou", "Svratkou", "Úhlavou", "Moravou"];

export function bohemiaTownName(): string {
  if (chance(0.6)) return pick(REAL_TOWNS);
  const r = rnd();
  if (r < 0.4) return `${pick(INV_M_ADJ)} ${pick(INV_M_NOUN)}`;
  if (r < 0.6) return pick(INV_F);
  return `${pick(INV_ROOT)} nad ${pick(RIVER_INSTR)}`;
}
