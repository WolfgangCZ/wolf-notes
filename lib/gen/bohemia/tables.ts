/**
 * Rychlé tabulky pro Čechy 14. století (doba Jana Lucemburského, Karla IV. a Václava IV.).
 * Veškerý text je původní. Magie žádná nebo jen v pověrách a klepech.
 * Peníze (herní zjednodušení): 1 pražský groš (gr.) = 12 haléřů, 1 kopa = 60 gr., 1 hřivna stříbra ≈ 64 gr.
 */
import { chance, dice, pick, pickN, pickWeighted, rollRange, uid } from "@/lib/gen/random";
import { resolveText } from "@/lib/gen/text";
import {
  BOHEMIA_SHOP_KINDS,
  type BohemiaShopKind,
  type GenKind,
  type GenLine,
  type GenResult,
  type GeneratorDef,
  type OccupationDef,
} from "@/lib/gen/types";
import { bohemiaName, bohemiaShopName, bohemiaTavernName, bohemiaTownName, bohemiaVillageName } from "./names";
import { bohemiaNpcPack } from "./npc-data";

type G = "m" | "f";

// ------------------------------------------------------------------ helpers

const result = (kind: GenKind, title: string, lines: GenLine[], subtitle?: string): GenResult => ({
  id: uid(),
  kind,
  setting: "bohemia",
  title,
  ...(subtitle ? { subtitle } : {}),
  lines,
});

/** Czech plural: 1 groš, 2–4 groše, 5+ grošů. */
function plural(n: number, one: string, few: string, many: string): string {
  const a = Math.abs(n);
  return a === 1 ? one : a >= 2 && a <= 4 ? few : many;
}

/** Amount in groše → "2 kopy 15 gr." / "45 gr." */
function money(gr: number): string {
  const g = Math.max(0, Math.round(gr));
  if (g < 60) return `${g} gr.`;
  const k = Math.floor(g / 60);
  const rest = g % 60;
  return `${k} ${plural(k, "kopa", "kopy", "kop")}${rest ? ` ${rest} gr.` : ""}`;
}

/** Roll a plain "XdY+Z" / "N" formula. */
function rollFormula(f: string): number {
  const m = f.replace(/\s+/g, "").match(/^(\d+)d(\d+)([+-]\d+)?$/);
  if (!m) return parseInt(f, 10) || 1;
  return Math.max(1, dice(parseInt(m[1], 10), parseInt(m[2], 10)) + (m[3] ? parseInt(m[3], 10) : 0));
}

const ORIGIN_SINGULAR: Record<string, [string, string]> = {
  slechta: ["šlechtic", "šlechtična"],
  duchovenstvo: ["duchovní", "řeholnice"],
  mestane: ["měšťan", "měšťka"],
  poddani: ["poddaný", "poddaná"],
  haviri: ["z hornické rodiny", "z hornické rodiny"],
  nemci: ["Němec", "Němka"],
  zide: ["Žid", "Židovka"],
  cizinci: ["cizinec", "cizinka"],
  lapkove: ["lapka", "z lapkovské tlupy"],
  potulni: ["tulák", "tulačka"],
};

function originSingular(id: string, g: G): string {
  const s = ORIGIN_SINGULAR[id];
  if (s) return g === "f" ? s[1] : s[0];
  return bohemiaNpcPack.origins.find((o) => o.id === id)?.label ?? "neznámého původu";
}

function canHold(o: OccupationDef, g: G): boolean {
  if (o.gender && o.gender !== g) return false;
  if (g === "f") return !!o.f || o.gender === "f";
  return true;
}
const occLabel = (o: OccupationDef, g: G) => (g === "f" && o.f ? o.f : o.name);

function occupationFor(originId: string, g: G, cats?: string[]): string {
  const all = bohemiaNpcPack.occupations.filter((o) => canHold(o, g) && (!cats || cats.includes(o.cat)));
  const fit = all.filter((o) => !o.origins || o.origins.includes(originId));
  const list = fit.length ? fit : all;
  return list.length ? occLabel(pick(list), g) : "bez řemesla";
}

function pickOrigin(allowed?: string[]): { id: string; g: G } {
  const origins = bohemiaNpcPack.origins.filter((o) => !allowed || allowed.includes(o.id));
  const list = origins.length ? origins : bohemiaNpcPack.origins;
  const o = pickWeighted(list.map((x) => [x, x.weight] as const));
  const genders = o.genders.filter((x): x is G => x === "m" || x === "f");
  return { id: o.id, g: genders.length ? pick(genders) : pick<G>(["m", "f"]) };
}

interface Mini {
  name: string;
  g: G;
  origin: string;
  occupation: string;
}

function mini(allowedOrigins?: string[], cats?: string[]): Mini {
  const { id, g } = pickOrigin(allowedOrigins);
  return { name: bohemiaName(id, g), g, origin: originSingular(id, g), occupation: occupationFor(id, g, cats) };
}

/** Resolve a pack text (gender alternations, placeholders) for a mini NPC. */
function say(text: string, m: { name: string; g: G; occupation?: string }): string {
  return resolveText(text, {
    gender: m.g,
    vars: { name: m.name, first: m.name.split(" ")[0], occupation: m.occupation ?? "" },
    fillers: bohemiaNpcPack.fillers,
  });
}

function mannerismOf(m: Mini): string {
  const ok = bohemiaNpcPack.mannerism.filter((e) => !(e.startsWith("M:") && m.g !== "m") && !(e.startsWith("F:") && m.g !== "f"));
  return say(pick(ok.length ? ok : bohemiaNpcPack.mannerism), m);
}

// ------------------------------------------------------------------ jména

function genNames(): GenResult {
  const items = Array.from({ length: 10 }, () => {
    const m = mini();
    return `${m.name} — ${m.origin}, ${m.occupation}`;
  });
  return result("names", "Deset jmen", [{ label: "Jména", items }], "Náhodný mix stavů a původů");
}

// ------------------------------------------------------------------ krčma

const TAVERN_TYPES = [
  "vesnická krčma s doškovou střechou",
  "městská hospoda na rohu rynku",
  "šenk v přízemí měšťanského domu",
  "pivnice v podloubí s klenutým stropem",
  "zájezdní hostinec u brodu se stájí pro formany",
  "krčma u mýta na zemské stezce",
  "výčep při pivovaru, kde se točí přímo ze sudu",
  "vinárna ve sklepě pod domem zlatníka",
  "hornická krčma u šachty, otevřená i v noci",
  "klášterní pivnice pro poutníky za hradbou",
];

const TAVERN_ATMOS = [
  "Nakouřeno od krbu, u stropu visí sušené klobásy a svazky česneku.",
  "Hlučno a těsno — formani se přou o cenu ovsa a pes pod stolem žebrá o kůrky.",
  "Ticho jako v kostele; hosté si šeptají a po každém příchozím se otáčejí.",
  "Hraje dudák a dvě děvečky tančí mezi stoly, krčmář se mračí na rozlité pivo.",
  "Podlaha je vystlaná čerstvým rákosím, voní to tu po mátě a pečeném chlebu.",
  "U okna sedí skupina studentů z Prahy a hlasitě se hádá latinsky i česky.",
  "Všichni pijí potichu — ráno tu prý někoho našli pobodaného.",
  "Je zima, oheň skomírá a hosté se tlačí co nejblíž k peci.",
  "Svatba! Půl vsi je opilé, nevěsta pláče a ženich spí pod lavicí.",
  "Hostinec je plný poutníků s mušlemi na kloboucích, zpívají žalmy.",
  "Rychtář tu právě drží soud nad zlodějem slepic; krčma slouží jako soudnice.",
  "Je trh, šenk praská ve švech a krčmářka nestíhá nosit.",
  "Do šera tu sedí jen tři staří sedláci a hrají vrhcáby o fazole.",
  "Pod oknem čekají koně ozbrojenců — uvnitř popíjí družina nějakého pána.",
];

const TAVERN_FOOD: [string, number][] = [
  ["kaše z jáhel se škvarky", 6],
  ["kapr pečený na másle s chlebem", 18],
  ["hrachová polévka s uzeným", 8],
  ["vepřová pečeně se zelím", 24],
  ["placky se švestkovými povidly", 4],
  ["husí kýta s knedlíkem z bílé mouky", 30],
  ["zelňačka s kmínem a krajícem chleba", 5],
  ["pečený pstruh z potoka", 14],
  ["sýr s cibulí a černý chléb", 4],
  ["kroupy s houbami (postní jídlo)", 5],
  ["klobása z jelita s křenem", 7],
  ["vařené maso s křenovou omáčkou", 16],
  ["perník s medem a pepřem", 3],
  ["slanečci v octě (o pátcích)", 6],
];

const TAVERN_DRINK: [string, number][] = [
  ["žejdlík pšeničného piva", 1],
  ["žejdlík tmavého ječného piva", 2],
  ["korbel piva z města (dražší, ale čisté)", 3],
  ["mělnické víno, číše", 6],
  ["rakouské víno, džbánek", 18],
  ["medovina s hřebíčkem", 8],
  ["kořalka z bylin (prý na žaludek)", 4],
  ["kozí mléko", 1],
  ["kyselé víno z vlastní vinice", 3],
  ["svařené pivo s vejcem a medem", 3],
  ["vlašské víno s kořením", 24],
];

const PATRON_DOING = [
  "hraje kostky a prohrává poslední groš",
  "vypráví o tom, jak viděl krále v Praze",
  "hledá společníky na cestu do Kutné Hory",
  "spí s hlavou na stole, ale pevně svírá měšec",
  "nenápadně sleduje vchod",
  "dluží krčmáři a vymlouvá se na nemoc ženy",
  "prodává zaručeně pravé třísky ze svatého kříže",
  "hledá písaře, který by mu přečetl dopis",
  "potichu pláče nad prázdným korbelem",
  "vyzývá každého k přetahování na lokty",
  "chválí svého pána tak hlasitě, až je to podezřelé",
  "kreslí uhlem na stůl plánek nějakého domu",
  "si stěžuje na nové clo na mostě",
  "zpívá oplzlou píseň o jedné abatyši",
  "zaplatil za všechny — a nikdo neví proč",
  "se vyptává na cestu k hradu, kam nikdo nechodí",
  "nabízí práci za dobrou mzdu, ale nechce říct jakou",
  "se modlí růženec a každou chvíli se ohlíží",
  "má na sobě drahý plášť, který mu je zjevně velký",
  "hádá se s kamarádem o dědictví po strýci",
  "krmí pod stolem ochočenou kavku",
  "tvrdí, že slyšel v lese hejkala",
];

function rumorLine(): string {
  const r = pick(RUMORS);
  return formatRumor(r);
}

function genTavern(): GenResult {
  const name = bohemiaTavernName();
  const host = mini(["mestane", "poddani", "nemci"]);
  const hostRole = host.g === "f" ? "krčmářka" : "krčmář";
  const [food, foodPrice] = pick(TAVERN_FOOD);
  const [drink, drinkPrice] = pick(TAVERN_DRINK);
  const patrons = Array.from({ length: 3 }, () => {
    const p = mini();
    return `${p.name} (${p.occupation}) — ${pick(PATRON_DOING)}`;
  });
  const bed = rollRange(1, 3);
  return result(
    "tavern",
    name,
    [
      { label: "Druh", text: pick(TAVERN_TYPES) },
      { label: "Atmosféra", text: pick(TAVERN_ATMOS) },
      { label: hostRole[0].toUpperCase() + hostRole.slice(1), text: `${host.name}, ${host.origin} — ${mannerismOf(host)}` },
      { label: "Specialita", text: `${food} — ${foodPrice} ${plural(foodPrice, "haléř", "haléře", "haléřů")}` },
      { label: "K pití", text: `${drink} — ${drinkPrice} ${plural(drinkPrice, "haléř", "haléře", "haléřů")}` },
      { label: "Nocleh", text: `na slámě v síni ${bed} ${plural(bed, "haléř", "haléře", "haléřů")}, lůžko v komoře 1 gr., ustájení koně 4 haléře` },
      { label: "Hosté", items: patrons },
      { label: "Klep", text: rumorLine(), tone: "info" },
    ],
    "Ceny jsou přibližné, herní (1 gr. = 12 haléřů).",
  );
}

// ------------------------------------------------------------------ krámy

const SHOP_LABEL: Record<BohemiaShopKind, string> = {
  kupec: "Kupec (smíšené zboží)",
  kovar: "Kovář",
  korenar: "Kořenář / lékárník",
  soukenik: "Soukeník",
  zlatnik: "Zlatník",
  sedlar: "Sedlář",
  zbrojir: "Zbrojíř / platnéř",
  pisar: "Písař / knihař",
  pekar: "Pekař",
  trh: "Trh (stánky)",
};

const SHOP_MASTER: Record<BohemiaShopKind, [string, string]> = {
  kupec: ["kupec", "kupcova vdova"],
  kovar: ["mistr kovář", "kovářova vdova, vede dílnu s tovaryši"],
  korenar: ["lékárník", "kořenářka"],
  soukenik: ["mistr soukeník", "soukenice"],
  zlatnik: ["mistr zlatník", "zlatníkova vdova"],
  sedlar: ["mistr sedlář", "sedlářova vdova"],
  zbrojir: ["mistr platnéř", "platnéřova vdova"],
  pisar: ["písař", "písařova dcera, píše lépe než otec"],
  pekar: ["mistr pekař", "pekařka"],
  trh: ["trhovec", "trhovkyně"],
};

const SHOP_ORIGINS: Record<BohemiaShopKind, string[]> = {
  kupec: ["mestane", "nemci", "zide", "cizinci"],
  kovar: ["mestane", "poddani", "nemci"],
  korenar: ["mestane", "zide", "cizinci", "poddani"],
  soukenik: ["mestane", "nemci"],
  zlatnik: ["mestane", "nemci", "cizinci"],
  sedlar: ["mestane", "nemci"],
  zbrojir: ["mestane", "nemci"],
  pisar: ["mestane", "duchovenstvo", "nemci"],
  pekar: ["mestane", "nemci", "poddani"],
  trh: ["poddani", "mestane", "potulni", "cizinci"],
};

const SHOP_ITEMS: Record<BohemiaShopKind, [string, string][]> = {
  kupec: [
    ["konopný provaz (10 sáhů)", "3 gr."],
    ["svíce z loje, svazek 6 ks", "2 gr."],
    ["vosková svíce (do kostela)", "1 gr."],
    ["sůl, měřice", "8 gr."],
    ["pepř, lot (malý váček)", "6 gr."],
    ["šafrán, špetka v papírku", "10 gr."],
    ["křesadlo, kámen a troud", "4 haléře"],
    ["kožený měch na vodu", "5 gr."],
    ["hliněná lucerna", "4 gr."],
    ["vlněná deka", "12 gr."],
    ["olej do lampy, džbánek", "3 gr."],
    ["jehly a nitě, sada", "2 gr."],
    ["mýdlo z Benátek, kostka", "8 gr."],
  ],
  kovar: [
    ["podkovy, sada čtyř i s okováním", "8 gr."],
    ["sekera na dřevo", "10 gr."],
    ["nůž s rukojetí z parohu", "4 gr."],
    ["železný hřeb, sto kusů", "3 gr."],
    ["řetěz, sáh", "6 gr."],
    ["zámek s klíčem", "15 gr."],
    ["kotlík", "12 gr."],
    ["srp", "5 gr."],
    ["kladivo", "4 gr."],
    ["kopí (hrot s ratištěm)", "20 gr."],
    ["okutí kola", "1 kopa"],
    ["páčidlo", "6 gr."],
  ],
  korenar: [
    ["mast z měsíčku na rány", "3 gr."],
    ["odvar z vrbové kůry (na horečku)", "2 gr."],
    ["theriak, malá lahvička (lék na všechno)", "30 gr."],
    ["obvazy z plátna", "1 gr."],
    ["pijavice, tucet", "4 gr."],
    ["sušený pelyněk proti molům a červům", "1 gr."],
    ["vonný sáček proti moru (myrha a rozmarýn)", "5 gr."],
    ["kořen kozlíku na spaní", "2 gr."],
    ["sirup z jitrocele na kašel", "3 gr."],
    ["oměj — prodá jen pod rukou", "20 gr."],
    ["lékařská kniha s obrázky bylin (opis)", "4 kopy"],
  ],
  soukenik: [
    ["hrubé domácí sukno, loket", "2 gr."],
    ["jemné flanderské sukno, loket", "12 gr."],
    ["šarlatové sukno, loket", "30 gr."],
    ["plátno lněné, loket", "1 gr."],
    ["vlněný plášť s kapucí", "40 gr."],
    ["kukla s dlouhým cípem (podle módy)", "10 gr."],
    ["punčochy, pár", "4 gr."],
    ["barvené hedvábí z Benátek, loket", "1 kopa"],
    ["kožich z lišky", "2 kopy"],
    ["vlněné rukavice", "3 gr."],
  ],
  zlatnik: [
    ["stříbrný prsten s rytinou", "40 gr."],
    ["zlatý prsten s granátem", "3 kopy"],
    ["stříbrná spona na plášť", "1 kopa"],
    ["pozlacený pás se sponami", "5 kop"],
    ["stříbrný kalich (na objednávku pro kostel)", "12 kop"],
    ["korálky z jantaru, šňůra", "25 gr."],
    ["pečetní prsten s erbem (zhotovení)", "2 kopy"],
    ["relikviář — malá stříbrná schránka", "4 kopy"],
    ["oprava rozbitého řetízku", "3 gr."],
    ["české granáty, hrst neopracovaných", "30 gr."],
  ],
  sedlar: [
    ["jezdecké sedlo", "1 kopa"],
    ["uzda s udidlem", "12 gr."],
    ["sedlové brašny", "15 gr."],
    ["postroj pro tažného koně", "40 gr."],
    ["kožený opasek", "3 gr."],
    ["pochva na meč", "10 gr."],
    ["kožená torna na záda", "8 gr."],
    ["ostruhy (železné)", "6 gr."],
    ["kožené boty", "12 gr."],
    ["čabraka s barvami pána (na zakázku)", "2 kopy"],
  ],
  zbrojir: [
    ["meč", "1 kopa"],
    ["tesák (falchion)", "40 gr."],
    ["dýka (baselard)", "12 gr."],
    ["sudlice", "30 gr."],
    ["kuše s navijákem", "2 kopy"],
    ["šipky do kuše, tucet", "6 gr."],
    ["kroužková košile", "4 kopy"],
    ["prošívanice (gambeson)", "40 gr."],
    ["železný klobouk", "45 gr."],
    ["pavéza s malovaným znakem", "1 kopa"],
    ["plátová zbroj na míru", "20 kop"],
    ["broušení a oprava zbraně", "2 gr."],
  ],
  pisar: [
    ["sepsání dopisu", "2 gr."],
    ["opis listiny s pečetí rychtáře", "10 gr."],
    ["arch pergamenu", "3 gr."],
    ["papír z Itálie, složka", "8 gr."],
    ["inkoust z duběnek, lahvička", "2 gr."],
    ["husí brk", "2 haléře"],
    ["voskové tabulky s rydlem", "5 gr."],
    ["modlitební kniha (hodinky) bez maleb", "3 kopy"],
    ["žaltář s iluminacemi", "15 kop"],
    ["vazba knihy do desek s koží", "30 gr."],
    ["přečtení latinské listiny nahlas", "1 gr."],
  ],
  pekar: [
    ["bochník žitného chleba", "1 haléř"],
    ["bílá houska", "1 haléř"],
    ["koláč s tvarohem", "2 haléře"],
    ["perník s kořením", "4 haléře"],
    ["sucháry na cestu (týden)", "2 gr."],
    ["svatební koláč na zakázku", "20 gr."],
    ["preclík", "1 haléř"],
    ["mazanec na Velikonoce", "6 haléřů"],
    ["chléb s kmínem, velký", "3 haléře"],
  ],
  trh: [
    ["kuře živé", "2 gr."],
    ["vejce, kopa (60 ks)", "3 gr."],
    ["hrnec z hlíny", "4 haléře"],
    ["dřevěná lžíce", "1 haléř"],
    ["kozí sýr", "1 gr."],
    ["koza", "20 gr."],
    ["jezdecký kůň", "2 kopy"],
    ["tažný vůl", "2 kopy"],
    ["poutní odznak z olova", "2 haléře"],
    ["proutěný koš", "3 haléře"],
    ["kapr z panského rybníka", "3 gr."],
    ["med, hrnek", "4 gr."],
  ],
};

const GUILD_NOTES = [
  "Člen cechu, který přísně hlídá ceny i počet tovaryšů.",
  "Cech mu nedávno udělil pokutu za práci v neděli.",
  "Nepatří do cechu — pracuje na předměstí za hradbami, kam cechovní právo nesahá.",
  "Je starším cechu a zasedá v jeho truhlici s privilegii.",
  "Spor s cechem o to, zda smí prodávat i na výročním trhu.",
  "Cech platí za svou korouhev v procesí Božího těla — a mistr na ni dluží.",
  "Vyučil se v Norimberku a ostatní mu to závidí.",
  "Královské privilegium visí zarámované nad pultem.",
  "Na krámě je cejch cechovní značky — dílo prošlo kontrolou.",
  "Tovaryš chce odejít na vandr a mistr ho nechce pustit.",
];

const SHOP_QUIRKS = [
  "Nad dveřmi visí vycpaný sumec a každý zákazník ho musí pohladit pro štěstí.",
  "Mistr smlouvá jen v latině, kterou neumí — a je to k smíchu.",
  "V krámě je ochočená straka, která krade drobné.",
  "Kdo zaplatí stříbrem, dostane k tomu požehnání od mistrovy matky.",
  "Za pultem sedí slepý dědeček a pozná každou minci po zvuku.",
  "Krám je otevřený jen dopoledne; odpoledne mistr chodí do lázně.",
  "Ceny jsou psané křídou na prkně, ale číst neumí nikdo z rodiny.",
  "Mistr věří, že první zákazník dne určí, jak dopadne obchod — a podle toho se chová.",
  "Pes za pultem štěká na každého, kdo nosí ostruhy.",
  "Dlužníky si mistr píše vruby na dveřní zárubeň.",
  "V koutě se suší bylinky a voní to tu jako v kostele.",
  "Každý pátek dává chudým zbytky — a ví díky tomu o všem, co se ve městě děje.",
  "Mistr se pře s farářem a nikoho od fary neobslouží.",
  "Zboží je skvělé, ale prodává jen tomu, kdo se představí i s otcovým jménem.",
  "Krámek sdílí s bratrem, se kterým nemluví; každý má svou polovinu pultu.",
  "Na pultu leží váhy, o kterých se šeptá, že jsou falešné.",
];

function genShop(option?: string): GenResult {
  const kind: BohemiaShopKind = (BOHEMIA_SHOP_KINDS as readonly string[]).includes(option ?? "")
    ? (option as BohemiaShopKind)
    : pick(BOHEMIA_SHOP_KINDS);
  const owner = mini(SHOP_ORIGINS[kind]);
  const role = SHOP_MASTER[kind][owner.g === "f" ? 1 : 0];
  const wares = pickN(SHOP_ITEMS[kind], rollRange(5, 8)).map(([item, price]) => `${item} — ${price}`);
  return result(
    "shop",
    bohemiaShopName(kind),
    [
      { label: "Druh", text: SHOP_LABEL[kind] },
      { label: owner.g === "f" ? "Mistrová" : "Mistr", text: `${owner.name} — ${role}, ${owner.origin}; ${mannerismOf(owner)}` },
      { label: "Cech", text: pick(GUILD_NOTES) },
      { label: "Zboží", items: wares },
      { label: "Zvláštnost", text: pick(SHOP_QUIRKS), tone: "note" },
      { label: "Smlouvání", text: "Přesvědčování SO 13: sleva 1d4 gr. z každé kopy (nebo pár haléřů z drobností)." },
    ],
    "Ceny jsou přibližné, herní (1 gr. = 12 haléřů, 1 kopa = 60 gr.).",
  );
}

// ------------------------------------------------------------------ klepy

type Truth = "pravda" | "lež" | "napůl";
interface Rumor {
  t: string;
  v: Truth;
  note?: string;
}

const RUMORS: Rumor[] = [
  { t: "Na Kutné Hoře prý narazili na žílu tak bohatou, že havíři nosí stříbro domů v čepicích.", v: "napůl", note: "žíla je bohatá, ale perkmistr hlídá každý kousek" },
  { t: "Král chystá novou jízdu do Říma a vybere zvláštní berni z každého lánu.", v: "napůl", note: "berně bude, jízda zatím ne" },
  { t: "Pán z blízkého hradu se vadí se sousedem o rybník a oba už najímají žoldnéře.", v: "pravda" },
  { t: "Ve mlýně pod jezem bydlí vodník a schovává dušičky utopenců pod hrnečky.", v: "lež", note: "mlynář si tak chrání pytle s moukou před zloději" },
  { t: "Kazatel na Starém Městě hřímá proti lichvě a nádheře; ženy po kázání pálí své drahé závoje.", v: "pravda" },
  { t: "Mor se vrátil do Vídně a kupci ze Rakous ho sem přinesou do dvou neděl.", v: "napůl", note: "ve Vídni řádí nemoc, ale kupci zatím nejedou" },
  { t: "Židovský věřitel z pražského města odpustil dluh vdově po královském zbrojnoši — ostatní věřitelé zuří.", v: "pravda" },
  { t: "Vlašský mincíř prý přimíchává do grošů víc mědi, než má.", v: "napůl", note: "mince jsou lehčí, ale vinu nese někdo jiný z mincovny" },
  { t: "Na rozcestí u Boží muky se o půlnoci zjevuje světlonoš a vodí pocestné do bažin.", v: "lež", note: "světlo nosí pašerák soli" },
  { t: "Polednice si vzala dítě, které matka nechala v poledne na poli.", v: "lež", note: "dítě odvedli kejklíři, kteří táhnou krajem" },
  { t: "Mistři pražského učení se hádají o hlasy národů; čeští žáci chystají rvačku s Bavory.", v: "pravda" },
  { t: "Hejtman lapků z hvozdů nosí rytířský plášť — je to vyhnaný panoš z dobrého rodu.", v: "pravda" },
  { t: "Opat zatajil před vizitátorem truhlu s penězi a schoval ji v kryptě.", v: "napůl", note: "truhla existuje, ale jsou v ní listiny, ne peníze" },
  { t: "O Velkém pátku se v rozvalinách tvrze otevírá skála a hoří v ní poklad.", v: "lež" },
  { t: "Celník na mostě bere dvojí clo a polovinu si strká do měšce.", v: "pravda" },
  { t: "Nová berně se bude vybírat i z kostelních zvonů.", v: "lež" },
  { t: "Biskup dá celou ves do klatby, protože sedláci odmítli platit desátek.", v: "napůl", note: "hrozí jim, ale farář se za ně přimlouvá" },
  { t: "Na stavbu mostu v Praze se vozí vejce do malty a kdo přiveze plný vůz, dostane odpustky.", v: "napůl", note: "vejce vozí, odpustky nikdo neslíbil" },
  { t: "Ve vsi za lesem se narodilo tele se dvěma hlavami — znamení, že přijde hlad.", v: "napůl", note: "tele je pravda, s úrodou nemá nic společného" },
  { t: "Kovář z městečka kuje v noci klíče pro lapky.", v: "pravda" },
  { t: "Purkmistr bere úplatky od soukeníků, aby zakázal prodej cizího sukna.", v: "pravda" },
  { t: "Mladá paní z hradu utekla s pištcem a pán to tají.", v: "napůl", note: "utekla, ale do kláštera ke své sestře" },
  { t: "Jeden z konšelů je ve skutečnosti uprchlý nevolník z Míšně.", v: "pravda" },
  { t: "V klášterním rybníce žije štika tak stará, že jí na hlavě roste mech.", v: "lež" },
  { t: "Hejkal v hvozdě se směje drvoštěpům a vábí je do roklí.", v: "lež", note: "v rokli se schovává zběhlý zbrojnoš a straší, aby ho nechali být" },
  { t: "Ve sklepě pod radnicí drží vězně, o kterém se nesmí mluvit — prý panského levobočka.", v: "napůl", note: "vězeň tam je, ale je to falešný posel" },
  { t: "Od Moravy táhnou flagelanti a kudy jdou, tam prý přijde mor.", v: "napůl", note: "flagelanti jdou, mor nesou spíš krysy na vozech" },
  { t: "Kupecká karavana s pepřem a šafránem čeká v Plzni na doprovod a platí dobře.", v: "pravda" },
  { t: "Farář ve vsi má ženu a tři děti — a biskup o tom ví.", v: "pravda" },
  { t: "Havíři chtějí složit práci, pokud jim perkmistr nezvýší mzdu.", v: "pravda" },
  { t: "K mladému mlynáři chodí v noci můra a dusí ho; proto chřadne.", v: "lež", note: "má souchotiny a potřebuje ranhojiče" },
  { t: "Rytíř, který se vrátil z tažení do Prus, nosí relikvii, co léčí horečku.", v: "napůl", note: "relikvii nosí, zda léčí, je otázka víry" },
  { t: "Na svatbě u rychtáře se host otrávil houbovou omáčkou — a někdo tomu pomohl.", v: "pravda" },
  { t: "Císař leží nemocen v Norimberku a knížata už se dohadují o nástupci.", v: "lež" },
  { t: "Ve starém dole se ozývá klepání — prý permoník ukazuje novou žílu.", v: "napůl", note: "klepe zavalený havíř, který ještě žije" },
  { t: "Klekánice odnáší děti, které nejsou po klekání doma.", v: "lež" },
  { t: "Bludičky nad rašeliništěm jsou duše nekřtěňátek.", v: "lež", note: "jsou to bahenní plyny, ale kdo jde za nimi, utone" },
  { t: "Židovské město zavřelo brány, protože se bojí výtržností po nedělním kázání.", v: "pravda" },
  { t: "Vladyka ze Lhoty prodává ves klášteru, aby zaplatil výkupné za syna.", v: "pravda" },
  { t: "Ve městě kolují falešné groše — jsou lehčí a při skousnutí se ohnou.", v: "pravda" },
  { t: "Kdo přespí v kapli svaté Markéty, uvidí ve snu svou budoucí ženu.", v: "lež" },
  { t: "Kat hledá pomocníka a platí groš denně.", v: "pravda" },
  { t: "Z kláštera prý utekla mladá jeptiška s kořenářkou a abatyše to vydává za nemoc.", v: "napůl", note: "utekla sama — a kořenářka ji schovává" },
  { t: "Kometa nad Prahou věstí smrt velkého pána.", v: "napůl", note: "kometu viděli všichni, co věstí, ví jen Bůh" },
  { t: "Lapkové nechávají na pokoji vozy se znamením pánů ze Skály — prý jim platí podíl.", v: "pravda" },
  { t: "Studna na náměstí je otrávená a lidé už ukazují na Židy.", v: "lež", note: "do studny spadla zdechlina; pomluva ale může vést k násilí, které lze zastavit" },
  { t: "Kdo umí zpaměti celý žaltář, toho přijme pražské učení zdarma.", v: "lež" },
  { t: "V krčmě U Tří kaprů se dá zaplatit za nocleh i dobrou historkou.", v: "pravda" },
  { t: "Purkrabí na hradě nechal zazdít okno, ze kterého prý vypadla jeho první žena.", v: "napůl", note: "okno zazdil, ale žena odjela živá k rodině do Uher" },
  { t: "Vodník z tůně pod mostem bere každý rok jednoho utopence — letos ještě nikoho.", v: "lež" },
];

function formatRumor(r: Rumor): string {
  const flag = r.v === "napůl" ? "napůl pravda" : r.v;
  return r.note ? `${r.t} — (${flag}: ${r.note})` : `${r.t} — (${flag})`;
}

function genRumor(): GenResult {
  const items = pickN(RUMORS, 3).map(formatRumor);
  return result("rumor", "Klepy z kraje", [{ label: "Co se povídá", items }], "Údaj v závorce je jen pro vypravěče.");
}

// ------------------------------------------------------------------ drobnosti

const TRINKETS = [
  "Olověný poutní odznak ze Staré Boleslavi, ohnutý tak, jako by ho někdo nosil v zubech.",
  "Kostěné kostky, jedna má na dvou stranách šestku.",
  "Hliněná píšťalka ve tvaru ptáčka, píská falešně.",
  "Ulomená půlka voskové pečeti s kusem lva.",
  "List vytržený ze žaltáře s malovaným iniciálním písmenem B.",
  "Svatý obrázek na dřevě — svatá Ludmila se šňůrkou kolem krku.",
  "Mušle svatého Jakuba s provrtanou dírkou.",
  "Dřevěný růženec, kterému chybí tři zrnka.",
  "Vruby na lískové holi — něčí dluh, nikdo neví čí.",
  "Bronzový náprstek s vyrytým jménem „Machna“.",
  "Sušená žabí nožka zabalená v hadříku (prý proti zimnici).",
  "Kus pergamenu se seznamem jmen, tři jsou přeškrtnutá.",
  "Malý zvoneček od sokolí nohy.",
  "Železný klíč, který nepasuje do žádného zámku ve vsi.",
  "Hřeben ze slonoviny s vyřezanými lovci a jelenem.",
  "Kousek jantaru s uvězněnou mouchou.",
  "Prázdná stříbrná schránka na relikvii, víčko se nedá zavřít.",
  "Uzlíček s hlínou z hrobu svatého — tak to aspoň tvrdí nápis.",
  "Dřevěná loutka rytíře bez jedné ruky.",
  "Kožený váček s pěti zuby (lidskými).",
  "Ostruha s ulomeným kolečkem.",
  "Malá olověná figurka koníčka, dětská hračka.",
  "Kostěná flétna s vyrytým nápisem v hebrejštině.",
  "Pečetidlo s erbem, který v kraji nikdo nezná.",
  "Uschlá svatební kytička svázaná červenou nití.",
  "Vosková tabulka se smazaným vzkazem — šikmo proti světlu jde přečíst „půlnoc“.",
  "Měděná mince z ciziny s hlavou krále s vousy.",
  "Šňůrka s uzly — každý uzel prý jedna modlitba.",
  "Kus lněného plátna s vyšitým jménem a datem křtu.",
  "Šachová figurka — královna z jeleního parohu.",
  "Rezavý hrot šípu, který někdo nosil jako přívěsek.",
  "Malé zrcátko v cínovém rámečku, napůl slepé.",
  "Dřevěná lžíce s vyřezaným znakem kříže a rybou.",
  "Hrnek s nápisem „pij a nepij“, ve dně díra.",
  "Kousek kroužkové zbroje, sedm spojených kroužků.",
  "Pramen dívčích vlasů v kožené tobolce.",
  "Psaníčko s modlitbou proti blesku, psané pozpátku.",
  "Kovaný hřebík z rakve, ohnutý do kroužku.",
  "Kousek modrého skla z kostelního okna.",
  "Malý zvonek z ovčího stáda s vyrytým jménem ovčáka.",
  "Kostka mýdla vonící levandulí, zabalená do lístku z misálu.",
  "Kořen mandragory ve tvaru človíčka (nebo spíš mrkev).",
  "Jehelníček ve tvaru srdce, vyšitý stříbrnou nití.",
  "Cínová píšťalka ponocného.",
  "Opis výsady pro trh, kterou nikdo neuznal.",
  "Kalamář z volího rohu, ještě s trochou inkoustu.",
  "Ulomený ukazatel ze slunečních hodin s vyrytým latinským heslem.",
  "Klubíčko z barvené vlny v barvách nějakého pána.",
  "Zmuchlaný odpustkový list na jméno, které někdo vyškrábal.",
  "Kousek koláče, ztvrdlý na kámen, s otiskem zubů.",
  "Mosazná přezka ve tvaru draka požírajícího vlastní ocas.",
  "Malý kamínek s dírkou — prý chrání před zlým okem.",
  "Kostěné jehlice do vlasů s vyrytými ptáčky.",
  "Uschlý čtyřlístek vlisovaný do kousku kůže.",
  "Dřevěná tabulka s abecedou pro děti, kterou někdo pokreslil.",
  "Hliněná kulička, se kterou si děti hrají na důlky.",
  "Smotek provázku s kouskem vosku — zbyly z pečetění dopisu.",
  "Kovová známka cechu řezníků.",
  "Zlomená struna z loutny stočená do kolečka.",
  "Ořechová skořápka s vloženým drobným obrázkem Panny Marie.",
  "Tkanice z kukly s rolničkami, jaké nosí šašci.",
  "Kousek uhlí, kterým někdo kreslil mapu na zeď.",
  "Prsten z koňské žíně spletený s vlasy.",
  "Malá dřevěná krabička s mrtvým cvrčkem uvnitř.",
  "Kostěná píšťala na volání koroptví.",
  "Ohořelý lístek z kroniky, čitelné je jen „…a roku Páně…“.",
  "Cínová lžička se znakem pražského města.",
  "Ozdobný hřebík z vrat kostela, kterého se dotýkali poutníci.",
];

function genTrinket(): GenResult {
  return result("trinket", "Drobnosti a nálezy", [{ label: "V kapse / v prachu", items: pickN(TRINKETS, 3) }]);
}

// ------------------------------------------------------------------ kořist

interface Valuable {
  t: string;
  min: number;
  max: number;
}

const VAL_LOW: Valuable[] = [
  { t: "stříbrný prsten bez kamene", min: 15, max: 30 },
  { t: "cínový kalíšek", min: 4, max: 8 },
  { t: "měděná přezka s pozlátkem", min: 3, max: 6 },
  { t: "šňůra jantarových korálků", min: 10, max: 25 },
  { t: "olověný relikviářek s třískou „ze svatého kříže“", min: 5, max: 12 },
  { t: "pár kvalitních kožených bot", min: 8, max: 14 },
  { t: "dýka s rukojetí z parohu", min: 8, max: 15 },
  { t: "vlněný plášť se sponou", min: 20, max: 40 },
  { t: "kus pepře v plátěném váčku", min: 6, max: 12 },
  { t: "dlužní úpis na pár grošů, podepsaný sedlákem", min: 5, max: 20 },
];
const VAL_MID: Valuable[] = [
  { t: "stříbrná spona na plášť", min: 40, max: 70 },
  { t: "české granáty v kožené tobolce", min: 30, max: 90 },
  { t: "kroužková košile (opravitelná)", min: 180, max: 240 },
  { t: "meč s mosaznou hruškou", min: 50, max: 70 },
  { t: "stříbrný pohár s rytinou svatého Jiří", min: 90, max: 150 },
  { t: "modlitební kniha s malovanými iniciálami", min: 120, max: 200 },
  { t: "listina potvrzující dluh měšťana — dá se vymáhat", min: 60, max: 180 },
  { t: "jezdecký kůň (pokud se ho podaří odvést)", min: 60, max: 180 },
  { t: "balík flanderského sukna", min: 100, max: 160 },
  { t: "pozlacený pás s kováním", min: 200, max: 300 },
];
const VAL_HIGH: Valuable[] = [
  { t: "stříbrný kalich z kostela (krádež ze svatyně!)", min: 600, max: 900 },
  { t: "relikviář s ostatky světce, zdobený kameny", min: 900, max: 1800 },
  { t: "zlatý řetěz s medailonem", min: 600, max: 1200 },
  { t: "plátová zbroj na míru s erbem", min: 1000, max: 1400 },
  { t: "listina s královskou pečetí udělující ves v léno", min: 1200, max: 3000 },
  { t: "žaltář s iluminacemi a stříbrnými sponami", min: 800, max: 1200 },
  { t: "truhlička se šafránem a muškátovým oříškem", min: 400, max: 700 },
  { t: "válečný kůň (kůň do zbroje)", min: 600, max: 1200 },
  { t: "zlatý prsten s velkým granátem", min: 300, max: 500 },
];
const VAL_ROYAL: Valuable[] = [
  { t: "korunka z relikviáře osázená perlami", min: 3000, max: 6000 },
  { t: "zlatá monstrance z kláštera", min: 5000, max: 9000 },
  { t: "listina s majestátní pečetí — privilegium pro celé město", min: 6000, max: 12000 },
  { t: "zlatý pohár z císařské kuchyně s rytým orlem", min: 3000, max: 5000 },
  { t: "rubín velký jako lískový oříšek", min: 4000, max: 8000 },
  { t: "šachová souprava z křišťálu a jaspisu", min: 2500, max: 4000 },
  { t: "plášť s hermelínem a zlatým vyšíváním", min: 2000, max: 3600 },
];

const WONDERS = [
  "Prý svěcený amulet ze Svaté země — kdo jej nosí, ten jednou za den hodí na záchranný hod proti strachu s výhodou (nebo si to aspoň myslí).",
  "Svíce posvěcená na Hromnice — dokud hoří, prý do domu neuhodí blesk.",
  "Kousek pláště poustevníka; nemocný, který jej drží přes noc, si hodí 1d4 navíc na léčení při dlouhém odpočinku (záleží na vypravěči).",
  "Lahvička vody z léčivého pramene — vypitá obnoví 1d4+1 životů (a pokud to nefunguje, byla to obyčejná voda).",
  "Kostka s vyrytými kříži; prý nikdy neukáže jedničku tomu, kdo se pomodlí.",
  "Kapradinový květ vylisovaný v knize — kdo ho najde o svatojánské noci, prý uvidí poklady v zemi.",
  "Prsten s kouskem hřebu ze svatého kříže — podle majitele chrání před utonutím.",
  "Hrudka soli posvěcená o Velikonocích, prý zahání můru.",
];

interface Band {
  label: string;
  coins: [count: number, sides: number, unit: "hal" | "gr" | "kopa" | "hrivna" | "zlaty"][];
  vals: Valuable[];
  valCount: [number, number];
  wonder: number;
  extra: Valuable[];
}

const BANDS: Record<string, Band> = {
  "nd0-4": { label: "Drobná (ND 0–4)", coins: [[4, 6, "hal"], [2, 6, "gr"]], vals: VAL_LOW, valCount: [1, 2], wonder: 0.05, extra: [] },
  "nd5-10": { label: "Střední (ND 5–10)", coins: [[4, 10, "gr"], [1, 4, "kopa"]], vals: VAL_MID, valCount: [1, 3], wonder: 0.1, extra: VAL_LOW },
  "nd11-16": { label: "Velká (ND 11–16)", coins: [[2, 6, "kopa"], [1, 4, "hrivna"], [2, 6, "zlaty"]], vals: VAL_HIGH, valCount: [1, 3], wonder: 0.15, extra: VAL_MID },
  nd17: { label: "Královská (ND 17+)", coins: [[4, 10, "kopa"], [2, 6, "hrivna"], [3, 6, "zlaty"]], vals: VAL_ROYAL, valCount: [1, 3], wonder: 0.2, extra: VAL_HIGH },
};

function coinLine(count: number, sides: number, unit: Band["coins"][number][2]): string {
  const n = dice(count, sides);
  const f = `${count}d${sides}`;
  switch (unit) {
    case "hal":
      return `${f} haléřů → ${n} ${plural(n, "haléř", "haléře", "haléřů")}`;
    case "gr":
      return `${f} gr. → ${n} gr.`;
    case "kopa":
      return `${f} kop → ${n} ${plural(n, "kopa", "kopy", "kop")} (${n * 60} gr.)`;
    case "hrivna":
      return `${f} hřiven stříbra (prutů) → ${n} ${plural(n, "hřivna", "hřivny", "hřiven")} (≈ ${money(n * 64)})`;
    case "zlaty":
      return `${f} zlatých florénů → ${n} ${plural(n, "zlatý", "zlaté", "zlatých")} (≈ ${money(n * 15)})`;
  }
}

const valText = (v: Valuable) => `${v.t} (≈ ${money(rollRange(v.min, v.max))})`;

function genLoot(option?: string): GenResult {
  const id = option && BANDS[option] ? option : "nd0-4";
  const band = BANDS[id];
  const coins = band.coins.map(([c, s, u]) => coinLine(c, s, u));
  const vals = pickN(band.vals, rollRange(band.valCount[0], band.valCount[1])).map(valText);
  if (band.extra.length && chance(0.5)) vals.push(valText(pick(band.extra)));
  const lines: GenLine[] = [
    { label: "Mince", items: coins },
    { label: "Cennosti", items: vals },
  ];
  if (chance(band.wonder)) lines.push({ label: "Něco zvláštního", text: pick(WONDERS), tone: "info" });
  lines.push({ label: "Poznámka", text: "1 gr. = 12 haléřů, 1 kopa = 60 gr., hřivna ≈ 64 gr., zlatý ≈ 15 gr. Ceny jsou herní." });
  return result("loot", `Kořist — ${band.label}`, lines);
}

// ------------------------------------------------------------------ setkání

/** [count formula or "1", noun phrase, stat note] */
type Who = [string, string, string];

const TERRAINS: Record<string, { label: string; groups: Who[][]; doing: string[] }> = {
  les: {
    label: "Les a hvozd",
    groups: [
      [["1d6+2", "lapků", "lapka, ND 1/8"]],
      [["1", "hejtman lapků", "ND 2"], ["2d4", "lapků", "lapka, ND 1/8"]],
      [["2d4", "vlků", "vlk, ND 1/4"]],
      [["1", "medvěd hnědý", "ND 1"]],
      [["1d4", "divočáků", "divočák, ND 1/4"]],
      [["1d4+1", "uhlířů", "prostý člověk, ND 0"]],
      [["1", "šlechtic na honu", "šlechtic, ND 1/8"], ["2d4", "zbrojnošů a honců", "zbrojnoš, ND 1/8"], ["1d6", "loveckých psů", "mastif, ND 1/8"]],
      [["1", "poustevník", "nižší klerik, ND 1/4"]],
      [["1d4", "pytláků", "zvěd, ND 1/2"]],
      [["1d2", "rysů", "statistiky pantera, ND 1/4"]],
      [["1d4+2", "poutníků", "prostý člověk, ND 0"], ["1", "kněz", "ND 2"]],
      [["1d4", "drvoštěpů", "prostý člověk, ND 0"]],
      [["1", "kořenářka", "nižší klerik bez kouzel, ND 1/4"]],
    ],
    doing: [
      "dělí se o kořist pod velkým dubem",
      "honí jelena a v zápalu si nevšímají ničeho jiného",
      "ztratili cestu a tvrdí, že je les „vodí v kruhu“",
      "staví milíř a nechtějí cizí oči",
      "číhají u padlého stromu přes cestu",
    ],
  },
  hory: {
    label: "Hory (Krkonoše, Šumava)",
    groups: [
      [["1d4+1", "pašeráků soli", "lapka, ND 1/8"]],
      [["1d6", "pastevců s ovcemi", "prostý člověk, ND 0"], ["1d3", "ovčáckých psů", "mastif, ND 1/8"]],
      [["2d4", "vlků", "vlk, ND 1/4"]],
      [["1", "medvěd hnědý", "ND 1"]],
      [["1d4", "hledačů zlata a drahých kamenů (Vlaši)", "zvěd, ND 1/2"]],
      [["1d6+2", "zbrojnošů ze strážní tvrze", "zbrojnoš, ND 1/8"], ["1", "vysloužilec velí", "ND 3"]],
      [["1", "poustevník v jeskyni", "nižší klerik, ND 1/4"]],
      [["1d4", "sklářů hledajících dřevo", "prostý člověk, ND 0"]],
      [["1d4+2", "lapků z horské stezky", "lapka, ND 1/8"], ["1", "hrdlořez", "ND 1/2"]],
      [["1", "rys", "statistiky pantera, ND 1/4"]],
      [["1d3", "zbloudilých poutníků", "prostý člověk, ND 0"]],
      [["1d4", "nosičů se sklem na zádech", "prostý člověk, ND 0"]],
    ],
    doing: [
      "schovávají se před bouří pod převisem",
      "vybírají „mýto“ na úzké stezce, na které nemají právo",
      "ženou dobytek na horské louky",
      "zakopávají něco pod osamělou borovicí",
      "hledají kamaráda, kterého zasypala lavina",
    ],
  },
  bazina: {
    label: "Bažiny a rybníky",
    groups: [
      [["1d4+2", "rybníkářů s podběráky", "prostý člověk, ND 0"], ["1", "fišmistr", "zvěd, ND 1/2"]],
      [["1d6", "pytláků ryb", "lapka, ND 1/8"]],
      [["1", "hejno vran", "hejno havranů, ND 1/4"]],
      [["1d4", "jedovatých zmijí", "jedovatý had, ND 1/8"]],
      [["1d4", "divočáků v rákosí", "divočák, ND 1/4"]],
      [["1", "převozník a jeho pramice", "prostý člověk, ND 0"]],
      [["1d4", "rašeliníků", "prostý člověk, ND 0"]],
      [["1d6+1", "uprchlých nevolníků", "prostý člověk, ND 0"]],
      [["1", "kořenářka sbírající pijavice", "prostý člověk, ND 0"]],
      [["1d4+1", "zbrojnošů hledajících uprchlíka", "zbrojnoš, ND 1/8"]],
      [["1d2", "hejna krys", "hejno krys, ND 1/4"]],
    ],
    doing: [
      "vypouštějí rybník a v bahně se objevilo něco, co tam nemá být",
      "brodí se a jeden z nich uvízl po pás",
      "táhnou na voru mrtvé tělo",
      "loví v noci se smolnicemi — zdálky vypadají jako bludičky",
      "se hádají o hranici panského a klášterního rybníka",
    ],
  },
  cesta: {
    label: "Cesta a silnice",
    groups: [
      [["1d4+2", "formanů s vozy", "prostý člověk, ND 0"], ["1d4", "najatých stráží", "zbrojnoš, ND 1/8"]],
      [["1", "kupec z Norimberka", "šlechtic, ND 1/8"], ["1d6", "pacholků", "prostý člověk, ND 0"]],
      [["1", "výběrčí cla", "šlechtic, ND 1/8"], ["1d4+1", "biřiců", "zbrojnoš, ND 1/8"]],
      [["1d6+2", "lapků v záloze", "lapka, ND 1/8"]],
      [["1d6+4", "poutníků do Cách", "prostý člověk, ND 0"]],
      [["1d4+2", "kejklířů s medvědem", "prostý člověk, ND 0"], ["1", "cvičený medvěd", "medvěd černý, ND 1/2"]],
      [["1", "posel na koni", "zvěd, ND 1/2"]],
      [["1", "rytíř s družinou", "rytíř, ND 3"], ["1d4+1", "panošů a zbrojnošů", "zbrojnoš, ND 1/8"]],
      [["2d6", "flagelantů", "sektář, ND 1/8"]],
      [["1d4", "žoldnéřů vracejících se z války", "vysloužilec, ND 3"]],
      [["1d4+1", "potulných žáků", "prostý člověk, ND 0"]],
      [["1", "vyzvědač převlečený za mnicha", "vyzvědač, ND 1"]],
    ],
    doing: [
      "mají zlomenou nápravu a žádají o pomoc",
      "spí u ohně u cesty, jeden hlídá",
      "se přou o přednost na úzkém mostě",
      "vyptávají se každého na cestu, kterou už sami znají",
      "táhnou zajatce svázaného za vozem",
    ],
  },
  mesto: {
    label: "Město",
    groups: [
      [["1d4+2", "ponocných a biřiců", "zbrojnoš, ND 1/8"]],
      [["1d4", "opilých tovaryšů", "prostý člověk, ND 0"]],
      [["1d4", "hrdlořezů", "hrdlořez, ND 1/2"]],
      [["1", "kapsář", "vyzvědač, ND 1"]],
      [["1", "konšel s písařem", "šlechtic, ND 1/8"], ["1", "písař", "prostý člověk, ND 0"]],
      [["2d6", "žáků z učení", "prostý člověk, ND 0"]],
      [["1", "kazatel", "kněz, ND 2"], ["2d10", "posluchačů", "prostý člověk, ND 0"]],
      [["1", "kat a jeho pacholek", "hrdlořez, ND 1/2"]],
      [["1d6", "žebráků", "prostý člověk, ND 0"]],
      [["1", "vlašský bankéř", "šlechtic, ND 1/8"], ["1d2", "osobních stráží", "vysloužilec, ND 3"]],
      [["1d2", "hejna krys v kanále", "hejno krys, ND 1/4"]],
      [["1d4+1", "dvořanů na koních", "šlechtic, ND 1/8"]],
    ],
    doing: [
      "rozehnali trh a převrhli stánky",
      "dohadují se, kdo zaplatí škodu po požáru",
      "nesou nosítka s někým zahaleným",
      "se rvou o to, čí je řada u studny",
      "sledují jednoho z hráčů už od brány",
    ],
  },
  vesnice: {
    label: "Vesnice",
    groups: [
      [["1d6+2", "sedláků s cepy", "prostý člověk, ND 0"]],
      [["1", "rychtář", "prostý člověk, ND 0"], ["1d4", "konšelů ze vsi", "prostý člověk, ND 0"]],
      [["1", "farář", "kněz, ND 2"]],
      [["1d4+1", "výběrčích berně", "zbrojnoš, ND 1/8"], ["1", "purkrabí", "šlechtic, ND 1/8"]],
      [["1d4", "ovčáckých psů, co se utrhli", "mastif, ND 1/8"]],
      [["1", "bába kořenářka", "nižší klerik bez kouzel, ND 1/4"]],
      [["1d6", "dětí, co něco našly", "prostý člověk, ND 0"]],
      [["1d4", "zběhlých žoldnéřů", "lapka, ND 1/8"], ["1", "jejich vůdce", "hrdlořez, ND 1/2"]],
      [["1", "kovář", "hrdlořez, ND 1/2"]],
      [["1d4+2", "svatebčanů", "prostý člověk, ND 0"]],
      [["1", "potulný ranhojič", "nižší klerik bez kouzel, ND 1/4"]],
    ],
    doing: [
      "slaví posvícení a do všech nalévají",
      "hasí hořící stodolu",
      "chystají se zbít podezřelého cizince",
      "zakopávají uhynulý dobytek a mají strach z nákazy",
      "prosí o pomoc s vlkem, který bere ovce",
    ],
  },
  dul: {
    label: "Důl",
    groups: [
      [["1d6+2", "havířů", "prostý člověk, ND 0"]],
      [["1", "perkmistr", "šlechtic, ND 1/8"], ["1d4", "důlních strážců", "zbrojnoš, ND 1/8"]],
      [["1d4", "zlodějů rudy", "lapka, ND 1/8"]],
      [["1d2", "hejna krys", "hejno krys, ND 1/4"]],
      [["1", "hejno netopýrů", "hejno netopýrů, ND 1/4"]],
      [["1d4+1", "stávkujících havířů s kladivy", "hrdlořez, ND 1/2"]],
      [["1", "ztracený havíř", "prostý člověk, ND 0"]],
      [["1d4", "vozačů s kolečky", "prostý člověk, ND 0"]],
      [["1", "vlašský mincíř na kontrole", "šlechtic, ND 1/8"], ["1d2", "strážců", "vysloužilec, ND 3"]],
      [["1d4", "pašeráků stříbra", "zvěd, ND 1/2"]],
    ],
    doing: [
      "čerpají vodu, která stoupá",
      "slyší klepání a tvrdí, že je to permoník",
      "zavalila se štola a hledají cestu ven",
      "dělí se potají o kus ryzího stříbra",
      "modlí se ke svaté Barboře, protože zhasly kahany",
    ],
  },
  hrad: {
    label: "Hrad a tvrz",
    groups: [
      [["1d6+2", "zbrojnošů na hradbách", "zbrojnoš, ND 1/8"]],
      [["1", "purkrabí", "vysloužilec, ND 3"]],
      [["1", "rytíř", "ND 3"], ["1d2", "panošů", "zbrojnoš, ND 1/8"]],
      [["1d4", "čeledínů a děveček", "prostý člověk, ND 0"]],
      [["1", "hradní kaplan", "kněz, ND 2"]],
      [["1d4", "loveckých psů", "mastif, ND 1/8"]],
      [["1", "panna z dvora se služkou", "šlechtic, ND 1/8"]],
      [["1", "nájemný vrah převlečený za posla", "nájemný vrah, ND 8"]],
      [["1d4", "vězňů v hladomorně", "prostý člověk, ND 0"]],
      [["1", "mistr šermu cvičící panoše", "mistr šermu (gladiátor), ND 5"]],
      [["1d4+1", "hostů na hostině", "šlechtic, ND 1/8"]],
    ],
    doing: [
      "chystají hostinu a nikdo nemá čas",
      "zvedají most, protože se blíží cizí korouhev",
      "drží v síni soud nad poddaným",
      "cvičí střelbu z kuší na terče ze slámy",
      "potají vynášejí z hradu truhlu",
    ],
  },
};

const DOING_GENERIC = [
  "odpočívají a jedí, zbraně mají odložené",
  "hádají se mezi sebou, kdo za to může",
  "pronásledují někoho, kdo právě proběhl kolem",
  "něco hledají a ptají se, jestli to někdo neviděl",
  "jsou zranění a potřebují pomoc",
  "číhají na někoho jiného, ne na družinu",
  "táhnou náklad, který je pro ně příliš těžký",
  "modlí se u Boží muky",
  "jsou na útěku před něčím horším",
  "vyjednávají s někým, koho nevidíte",
  "zpívají a jsou slyšet zdaleka",
  "zrovna objevili něco cenného",
  "pohřbívají jednoho ze svých",
  "si všimli družiny dřív než ona jich",
  "jsou ztracení a hladoví",
  "nesou zprávu, kterou nesmí nikdo vidět",
  "se schovávají a doufají, že je nikdo nenajde",
  "obchodují s někým podezřelým",
  "slaví — mají důvod, o který se nechtějí dělit",
  "předstírají, že jsou někdo jiný",
];

const TWISTS = [
  "Jeden z nich zná jméno někoho z družiny.",
  "Mají u sebe dopis s pečetí, kterou družina zná.",
  "Ve skutečnosti utíkají a za nimi jde 1d4+2 pronásledovatelů.",
  "Jsou ochotní se přidat, ale jen za podíl.",
  "Mezi nimi je převlečená žena, která se vydává za muže.",
  "Jsou nemocní — kašlou a mají horečku.",
  "Jejich vůdce je dlužník někoho z družiny nebo jejich přítele.",
  "Začne pršet, oheň zhasne a všichni hledají úkryt na stejném místě.",
  "Mají zajatce, který prosí o pomoc.",
  "Tvrdí, že jsou ve službách pána, který tu nemá žádnou moc.",
  "Jeden z nich je zrádce a chce se jich zbavit.",
  "Jejich kůň/pes poznává někoho z družiny.",
  "Nesou relikvii a jsou ochotni za ni zemřít.",
  "Jsou to lidé, které družina dříve potkala — pod jinými jmény.",
  "Zvon z nedalekého kostela začne zvonit na poplach.",
  "Mají mapu se zakreslenou skrýší.",
  "Vědí o klepu, který se týká družiny.",
  "Nabídnou výměnu: informaci za jídlo.",
  "Jsou to jen děti v kradených šatech.",
  "Bojují jen do prvního zranění — pak se vzdají a prosí o milost.",
  "Ze stínu je sleduje třetí strana.",
  "Jsou pověrčiví a družinu považují za zlé znamení.",
];

function genEncounter(option?: string): GenResult {
  const id = option && TERRAINS[option] ? option : "les";
  const t = TERRAINS[id];
  const group = pick(t.groups).map(([count, noun, stat]) => {
    if (count === "1") return `${noun} (${stat})`;
    return `${count} ${noun} (${stat}) → ${rollFormula(count)}`;
  });
  const doing = pick([...t.doing, ...t.doing, ...DOING_GENERIC]);
  const dist = dice(2, 6);
  return result("encounter", `Setkání — ${t.label}`, [
    { label: "Kdo", items: group },
    { label: "Co dělají", text: doing },
    { label: "Zvrat", text: pick(TWISTS), tone: "warning" },
    { label: "Vzdálenost", text: `2d6 × 10 stop → ${dist * 10} stop (${dist * 3} m)` },
    { label: "Nálada", text: `Reakce: 2d6 → ${dice(2, 6)} (2–4 nepřátelští, 5–9 opatrní, 10–12 přátelští)` },
  ]);
}

// ------------------------------------------------------------------ počasí

interface Weather {
  t: string;
  temp: string;
  note: string;
}

const SEASONS: Record<string, { label: string; w: Weather[]; wind: string[]; saying: string[] }> = {
  jaro: {
    label: "Jaro",
    w: [
      { t: "Studený déšť s plískanicí", temp: "kolem 5 °C", note: "Cesty rozbahněné: těžký terén pro vozy, poloviční rychlost cestování s nákladem." },
      { t: "Jasno a slunečno, ráno jinovatka", temp: "ráno mráz, odpoledne 12 °C", note: "Bez postihu; noc venku bez ohně = záchranný hod na Odolnost SO 10, jinak 1 úroveň vyčerpání." },
      { t: "Mlha nad rybníky až do poledne", temp: "kolem 8 °C", note: "Silně zastřeno do vzdálenosti 30 stop; nevýhoda na ověření Moudrosti (Vnímání) založená na zraku." },
      { t: "Aprílové počasí — slunce, kroupy, slunce", temp: "10 °C", note: "Každou hodinu 1d6: na 1–2 kroupy (1 drtivé zranění bez úkrytu, útoky na dálku s nevýhodou)." },
      { t: "Tání a rozvodněné potoky", temp: "kolem 6 °C", note: "Brody nebezpečné: ověření Síly (Atletika) SO 12, při neúspěchu stržení proudem a 1d6 drtivého zranění." },
      { t: "Teplý jižní vítr, voní země", temp: "15 °C", note: "Bez postihu; zvířata jsou neklidná, ověření Moudrosti (Zacházení se zvířaty) s nevýhodou." },
      { t: "Celodenní mrholení", temp: "9 °C", note: "Lehce zastřeno; tětivy luků a kuší vlhnou — útoky na dálku -1, dokud se nevysuší." },
      { t: "Jarní bouřka s blesky", temp: "14 °C", note: "Silný déšť: nevýhoda na Vnímání sluchem i zrakem, otevřené ohně zhasnou." },
      { t: "Pozdní sníh na rozkvetlé stromy", temp: "kolem 0 °C", note: "Lehce zastřeno; sedláci zoufají — ceny jídla na trhu +1 gr." },
    ],
    wind: ["bezvětří", "mírný západní vítr", "nárazový vítr od hor", "studený severák", "teplý jižní vánek"],
    saying: [
      "Na svatého Řehoře čáp letí přes moře.",
      "Březen — za kamna vlezem.",
      "Duben — ještě tam budem.",
      "Studený máj — v stodole ráj.",
    ],
  },
  leto: {
    label: "Léto",
    w: [
      { t: "Úmorné vedro, prach na cestách", temp: "kolem 30 °C", note: "Pochod v těžké zbroji: každou hodinu záchranný hod na Odolnost SO 10, jinak 1 úroveň vyčerpání." },
      { t: "Letní bouře s krupobitím", temp: "22 °C, pak prudce dolů", note: "Silný déšť a vítr: útoky na dálku s nevýhodou, Vnímání sluchem s nevýhodou." },
      { t: "Jasno, příjemně", temp: "24 °C", note: "Bez postihu — ideální na cestu i na žně." },
      { t: "Dusno, nebe jako olovo", temp: "28 °C", note: "Krátký odpočinek obnoví o 1 životní kostku méně (min. 1), lidé jsou podráždění." },
      { t: "Ranní mlha, pak horko", temp: "18 → 29 °C", note: "Do devíti hodin silně zastřeno nad loukami a vodou." },
      { t: "Několik dní sucho", temp: "27 °C", note: "Potoky vyschly; hledání vody ověření Moudrosti (Přežití) SO 13." },
      { t: "Teplý letní déšť", temp: "20 °C", note: "Lehce zastřeno, stopy smyty: stopování s nevýhodou." },
      { t: "Polední žár na polích", temp: "32 °C", note: "Kdo pracuje nebo bojuje v poledne na slunci, hází záchranný hod na Odolnost SO 12. (A sedláci se bojí polednice.)" },
      { t: "Noční bouřka a vichr", temp: "19 °C", note: "Padající větve: v lese 1d4 hod, na 1 někoho zasáhne větev 1d6 drtivého zranění (Obratnost SO 12 bez zranění)." },
    ],
    wind: ["bezvětří", "horký suchý vítr", "svěží vánek od lesa", "prudké nárazy před bouří", "slabý východní vítr"],
    saying: [
      "Medardova kápě — čtyřicet dní kape.",
      "Svatá Markéta hodila srp do žita.",
      "Na svatého Vavřince zralé hrušky do hrnce.",
      "Jak je v létě horko, bude v zimě krutě.",
    ],
  },
  podzim: {
    label: "Podzim",
    w: [
      { t: "Babí léto, pavučiny ve vzduchu", temp: "16 °C", note: "Bez postihu; večery chladné." },
      { t: "Hustá mlha celý den", temp: "7 °C", note: "Silně zastřeno nad 60 stop; snadno se zabloudí — navigace ověření Moudrosti (Přežití) SO 13." },
      { t: "Studený vytrvalý déšť", temp: "6 °C", note: "Cesty rozbahněné (těžký terén pro vozy); bez suchého úkrytu záchranný hod na Odolnost SO 10 za noc." },
      { t: "Vichřice strhává listí", temp: "9 °C", note: "Útoky na dálku s nevýhodou; plameny pochodní zhasínají." },
      { t: "První mráz a jasné nebe", temp: "ráno −2 °C, přes den 8 °C", note: "Ranní stopy v jinovatce: stopování s výhodou." },
      { t: "Mrholení a šero celý den", temp: "8 °C", note: "Lehce zastřeno, slabé světlo — nevýhoda na Vnímání zrakem nad 100 stop." },
      { t: "Pálení listí a kouř nad vsí", temp: "11 °C", note: "Kouř: lehce zastřeno v okolí vsi; dobré krytí pro plížení." },
      { t: "Plískanice s prvním sněhem", temp: "kolem 1 °C", note: "Kluzká cesta: ověření Obratnosti (Akrobacie) SO 10 při běhu či boji na svahu." },
      { t: "Jasný větrný den", temp: "12 °C", note: "Bez postihu; mlýny melou naplno, kraj je rušný." },
    ],
    wind: ["bezvětří", "vlhký západní vítr", "silný vítr s poryvy", "studený vítr od hor", "mírný vánek"],
    saying: [
      "Svatý Václav — s pluhem do pole konec.",
      "Na svatého Havla zima už se valí.",
      "Svatý Martin přijíždí na bílém koni.",
      "Na svatého Ondřeje — kdo nemá peřinu, ten se nezahřeje.",
    ],
  },
  zima: {
    label: "Zima",
    w: [
      { t: "Krutý mráz, jasné nebe", temp: "−15 °C", note: "Bez teplého oblečení: každou hodinu záchranný hod na Odolnost SO 10, jinak 1 úroveň vyčerpání." },
      { t: "Hustá chumelenice", temp: "−4 °C", note: "Silně zastřeno nad 30 stop; sníh do kolen = těžký terén." },
      { t: "Obleva, všude rozbředlý sníh", temp: "2 °C", note: "Těžký terén na cestách; mokré nohy — za noc venku záchranný hod na Odolnost SO 10." },
      { t: "Zamrzlé rybníky a řeky", temp: "−8 °C", note: "Přejít led lze; každý obrněný tvor hází 1d6, na 1 led praská (Obratnost SO 12)." },
      { t: "Šedivá inverze a kouř z komínů", temp: "−3 °C", note: "Lehce zastřeno; zvuky se nesou daleko — Vnímání sluchem s výhodou." },
      { t: "Vánice s vichrem", temp: "−10 °C", note: "Silně zastřeno; cestovat lze polovinou rychlosti, útoky na dálku nemožné nad 30 stop." },
      { t: "Ledovka", temp: "0 °C", note: "Každý, kdo se pohybuje víc než polovinou rychlosti, hází Obratnost (Akrobacie) SO 10, jinak padá." },
      { t: "Klidný den s jinovatkou na stromech", temp: "−5 °C", note: "Bez postihu, pokud je oheň; stopy ve sněhu jsou zřetelné (stopování s výhodou)." },
      { t: "Sníh a mlha nad lesem", temp: "−2 °C", note: "Silně zastřeno v lese; snadné ztracení — Přežití SO 14." },
    ],
    wind: ["bezvětří", "ledový severák", "fičí vichr ve štítech", "slabý vítr s poletujícím sněhem", "nárazový vítr z hor"],
    saying: [
      "Na Nový rok o slepičí krok.",
      "Na Tři krále o skok dále.",
      "Na Hromnice o hodinu více.",
      "Svatý Matěj ledy láme, a nemá-li je, tak je udělá.",
    ],
  },
};

function genWeather(option?: string): GenResult {
  const id = option && SEASONS[option] ? option : "jaro";
  const s = SEASONS[id];
  const w = pick(s.w);
  return result("weather", `Počasí — ${s.label}`, [
    { label: "Počasí", text: w.t },
    { label: "Teplota", text: w.temp },
    { label: "Vítr", text: pick(s.wind) },
    { label: "Herní dopad", text: w.note, tone: "note" },
    { label: "Pranostika", text: pick(s.saying) },
  ]);
}

// ------------------------------------------------------------------ zakázky

const PATRONS: { o: string; g?: G; t: string }[] = [
  { o: "slechta", g: "m", t: "starý vladyka, kterému dluží půl kraje" },
  { o: "slechta", g: "f", t: "ovdovělá paní na tvrzi, která nedůvěřuje purkrabímu" },
  { o: "duchovenstvo", g: "m", t: "opat cisterciáckého kláštera" },
  { o: "duchovenstvo", g: "f", t: "abatyše, jejíž klášter přišel o vesnici" },
  { o: "mestane", t: "{konšel|konšelova žena} z Kutné Hory" },
  { o: "mestane", t: "{bohatý soukeník|bohatá soukenice}, {kterého|kterou} okradli" },
  { o: "zide", g: "m", t: "věřitel z pražského židovského města, kterému nikdo nesplácí" },
  { o: "cizinci", g: "m", t: "vlašský mincíř z Kutné Hory" },
  { o: "poddani", g: "m", t: "rychtář malé vsi, co se bojí pána" },
  { o: "poddani", g: "f", t: "vdova po mlynáři" },
  { o: "haviri", g: "m", t: "{starý havíř|stará havířka}, kterému zavalilo syna" },
  { o: "nemci", t: "{kupec|kupcová} z Norimberka" },
  { o: "duchovenstvo", g: "m", t: "farář, kterému zmizela relikvie z oltáře" },
  { o: "slechta", g: "m", t: "hejtman krajského hradu ve službách krále" },
  { o: "potulni", t: "{potulný žák|potulná zpěvačka}, {který|která} viděl{|a} něco, co neměl{|a}" },
  { o: "mestane", g: "m", t: "mistr stavitel z katedrální huti" },
];

const TASKS: { title: string; t: string }[] = [
  { title: "Doprovod", t: "Doprovodit vůz se stříbrem z Kutné Hory do Prahy." },
  { title: "Vymáhání dluhu", t: "Vymoci dluh od zemana, který se zavřel na své tvrzi." },
  { title: "Ztracený syn", t: "Najít syna, který odešel na studia do Prahy a přestal psát." },
  { title: "Lapkové", t: "Vypátrat skrýš lapků, kteří přepadají kupce na zemské stezce." },
  { title: "Relikvie", t: "Získat zpět ukradenou relikvii dřív, než ji zloději prodají do Říše." },
  { title: "Svědek", t: "Přivést svědka k zemskému soudu — živého a ochotného mluvit." },
  { title: "Falešné groše", t: "Zjistit, kdo razí falešné groše a kudy je dostává do oběhu." },
  { title: "Pověst", t: "Vyšetřit „polednici“, která straší sedláky při žních." },
  { title: "Zasypaná štola", t: "Dostat se do zavalené štoly a vynést, co tam zůstalo." },
  { title: "Dopis", t: "Doručit zapečetěný dopis na hrad za hranicemi a nečíst ho." },
  { title: "Hranice", t: "Vyměřit spornou hranici mezi panským a klášterním lesem — a přežít to." },
  { title: "Únos nevěsty", t: "Vrátit nevěstu, kterou unesl soused ještě před svatbou." },
  { title: "Nemoc", t: "Přivést ranhojiče do vsi, kde lidé umírají na horečku." },
  { title: "Zrada na hradě", t: "Odhalit, kdo z čeledi vynáší z hradu zprávy nepříteli." },
  { title: "Vodník", t: "Zjistit, proč se v tůni pod mlýnem topí lidé." },
  { title: "Most", t: "Ochránit stavbu mostu před sabotéry z konkurenční huti." },
  { title: "Kacíř", t: "Najít potulného kazatele, kterého hledá inkvizitor — a rozhodnout, komu ho vydat." },
];

const COMPLICATIONS = [
  "Zadavatel lže o tom, komu věc ve skutečnosti patří.",
  "Druhá strana má listinu s pečetí, která jí dává za pravdu.",
  "Na cestě řádí mor a města zavírají brány.",
  "O tutéž věc usiluje mocný pán a pošle za družinou své lidi.",
  "Hledaná osoba nechce být nalezena — a má k tomu dobrý důvod.",
  "Zadavatel nemá peníze, jen dlužní úpis.",
  "Je postní doba a krčmy jsou zavřené; nocleh je problém.",
  "Do věci se vloží církev a hrozí klatbou.",
  "Svědek zemře dřív, než stihne promluvit.",
  "Sníh nebo povodeň uzavřou jedinou cestu.",
  "Někdo z družiny je v kraji hledaný za starou věc.",
  "Lapkové jsou ve skutečnosti lidé místního pána.",
  "Věc je falešná — pravou má už dávno někdo jiný.",
  "Po družině jde nájemný vrah najatý třetí stranou.",
  "Zadavatel je zatčen a odměnu teď nikdo nezaplatí.",
  "Na místě se sešli i jiní hledači štěstí.",
];

const REWARDS = [
  "2d6 kop grošů",
  "1d4 kopy grošů a koně na cestu",
  "přímluva u purkmistra (otevře dveře v radnici)",
  "list od opata — nocleh a jídlo ve všech klášterech řádu",
  "dobrý meč z norimberské dílny",
  "odpuštění dluhu, který tíží jednoho z družiny",
  "hřivna stříbra a mlčení",
  "místo v družině pána na rok a den",
  "kus pole nebo dům ve městě (pokud se podaří vymoci)",
  "slib cechu, že družině vyrobí cokoli za poloviční cenu",
  "relikvie ze Svaté země — prý pravá",
  "4d10 gr. hned a stejně tolik po návratu",
  "glejt s pečetí — volný průchod mýtem v kraji",
  "jméno a místo, kde se skrývá nepřítel družiny",
  "pozvání ke dvoru do Prahy",
  "dlužní úpis na bohatého měšťana",
];

function genQuest(): GenResult {
  const p = pick(PATRONS);
  const g: G = p.g ?? pick<G>(["m", "f"]);
  const name = bohemiaName(p.o, g);
  const task = pick(TASKS);
  return result("quest", `Zakázka: ${task.title}`, [
    { label: "Zadavatel", text: `${name}, ${resolveText(p.t, { gender: g, fillers: bohemiaNpcPack.fillers })}` },
    { label: "Úkol", text: task.t },
    { label: "Komplikace", text: pick(COMPLICATIONS), tone: "warning" },
    { label: "Odměna", text: pick(REWARDS) },
    { label: "Kde", text: chance(0.5) ? bohemiaTownName() : bohemiaVillageName() },
  ]);
}

// ------------------------------------------------------------------ popis místa

interface RoomKind {
  label: string;
  see: string[];
  hear: string[];
  smell: string[];
  odd: string[];
}

const ROOMS: Record<string, RoomKind> = {
  hrad: {
    label: "Hrad a tvrz",
    see: [
      "Klenutá síň s ohništěm, nad ním čerň od sazí a zrezivělý řetěz na kotel.",
      "Gobelín s lovem na jelena, roh je ohořelý.",
      "Úzká střílna, na parapetu někdo vyryl čárky — počítal dny.",
      "Točité schodiště, každý třetí schod je vyšlapaný do žlabu.",
      "Zbrojnice s kuší bez tětivy, třemi sudlicemi a rozbitou pavézou.",
      "Erb pána vytesaný nad dveřmi, někdo mu uťal hlavu lva.",
      "Dlouhý stůl s lavicemi, zbytky hostiny ještě neuklizené.",
      "Kaple s malovaným svatým Jiřím, na oltáři zhaslá svíce.",
      "Purkrabského komora: truhla s listinami, kalamář, vosk na pečetění.",
      "Hladomorna — jen otvor v podlaze a provaz uvázaný ke kruhu.",
      "Ochoz na hradbách s kamením nachystaným k shazování.",
      "Kuchyně s rožněm, na kterém se otáčí sele.",
      "Komnata paní s vyšívacím rámem a nedokončeným obrazem jednorožce.",
      "Stáj s pěti koňmi a jedním prázdným stáním s krví na slámě.",
      "Studna v nádvoří, rumpál vrže a provaz je nový.",
    ],
    hear: [
      "Vítr hvízdá střílnami jako píšťala.",
      "Odněkud zdola je slyšet tiché sténání.",
      "Řinčení zbroje — stráž se střídá.",
      "Psi vyjí v psinci, něco je znepokojuje.",
      "Kroky nad stropem, i když tam prý nikdo není.",
      "Z kaple se ozývá zpěv — jeden hlas, ženský.",
    ],
    smell: [
      "Kouř, mokrý kámen a koňský hnůj.",
      "Pečené maso a pivo z hostiny.",
      "Plíseň a stará sláma.",
      "Vosk a kadidlo z kaple.",
      "Smůla z pochodní a rez.",
    ],
    odd: [
      "Jeden kámen ve zdi je volný — za ním váček grošů a dopis.",
      "Na podlaze je čerstvě setřená krev, ale stopy vedou do zdi.",
      "Portrét bývalého pána má proškrábnuté oči.",
      "Dveře do věže jsou zamčené zvenčí.",
      "Na hradbách chybí jeden ze strážných — jeho kopí tu leží.",
      "V kapli je otevřená hrobka a v ní nikdo.",
      "Na stole leží šachovnice s nedohranou partií; tah je na černém.",
      "Padací mříž je spuštěná do půlky a zaseklá.",
    ],
  },
  klaster: {
    label: "Klášter",
    see: [
      "Křížová chodba se zahradou bylin uprostřed.",
      "Skriptorium: pulty, kalamáře, rozepsaný žaltář a mnich, který usnul nad prací.",
      "Refektář s dlouhým stolem, na stěně malovaná Poslední večeře.",
      "Kapitulní síň s lavicí podél stěn a křeslem opata.",
      "Cely mnichů — slamník, kříž, nic víc.",
      "Knihovna s knihami připoutanými řetězy k pultům.",
      "Infirmárium s několika lůžky a nádobami s mastmi.",
      "Klášterní pivovar s kádí a vůní sladu.",
    ],
    hear: [
      "Zvon svolává k nešporám.",
      "Gregoriánský chorál z kostela.",
      "Šepot ve zpovědnici.",
      "Škrábání brku o pergamen.",
      "Kvičení prasat z hospodářského dvora.",
    ],
    smell: ["Kadidlo a vosk.", "Bylinky ze zahrady — šalvěj a máta.", "Zatuchlé knihy a plíseň.", "Slad z pivovaru."],
    odd: [
      "Jeden list v kronice je vyříznutý.",
      "V kryptě je hrob bez jména, ale s čerstvými květinami.",
      "Mnich v kápi se vyhýbá pohledu — má pod kutnou zbroj.",
      "Z knihovny zmizela kniha s mapami a nikdo to nehlásí.",
      "Na oltáři leží dopis adresovaný někomu z družiny.",
    ],
  },
  krcma: {
    label: "Krčma",
    see: [
      "Lavice kolem dubového stolu se zářezy od nožů.",
      "Výčep se sudy, nad ním visí korbely na hácích.",
      "Krb s kotlem, ve kterém bublá zelňačka.",
      "Komora pro hosty — dva slamníky a zavšivená deka.",
      "Hrací kostky a rozlité pivo na stole v koutě.",
      "Okenice zavřená, prosvítá jen škvírou.",
      "Pes spící u krbu, okusuje kost.",
    ],
    hear: [
      "Hádka o zaplacení u výčepu.",
      "Někdo zpívá falešně a hlasitě.",
      "Kostky cinkají o hliněný talíř.",
      "Smích a pak náhle ticho.",
    ],
    smell: ["Pivo, cibule a kouř.", "Pot formanů a mokrá vlna.", "Pečený kapr a kmín.", "Kyselé víno a zvratky za domem."],
    odd: [
      "Pod stolem leží zapomenutý měšec — prázdný, ale s erbem.",
      "Krčmář si potají čte dopis a hned ho hodí do ohně.",
      "Jeden host nepije, jen pozoruje.",
      "Na trámu jsou vyřezaná jména — jedno z nich je přeškrtnuté čerstvě.",
    ],
  },
  sklep: {
    label: "Sklep",
    see: [
      "Klenutý sklep se sudy vína, jeden prosakuje.",
      "Bedny s jablky a soudek se zelím.",
      "Zazděný oblouk, malta je novější než zbytek zdi.",
      "Schody dolů, poslední tři jsou pod vodou.",
      "Řetězy ve zdi a rezavé okovy.",
      "Hromada starého nábytku a rozbitá kolébka.",
      "Komín, kterým proniká trocha světla.",
    ],
    hear: ["Kapání vody.", "Šramot krys.", "Vzdálené kroky nad hlavou.", "Duté zaklepání — za zdí je prázdno."],
    smell: ["Plíseň a vlhko.", "Kyselé víno a hnijící jablka.", "Zemina a kořeny.", "Něco mrtvého."],
    odd: [
      "Ve sudu není víno, ale ukryté zbraně.",
      "Na zdi je křídou nakreslená mapa chodby, která vede pod hradby.",
      "Pod podlahou je dutý zvuk a dřevěný poklop.",
      "Sudy jsou označené znakem kupce, který zmizel před rokem.",
    ],
  },
  dul: {
    label: "Důl",
    see: [
      "Úzká štola s výdřevou, jedna vzpěra je prasklá.",
      "Rumpál nad šachtou a vědro na řetězu.",
      "Kahany na hácích, polovina zhaslá.",
      "Žíla stříbrné rudy, lesknoucí se ve světle.",
      "Hromada hlušiny a rozbité kolečko.",
      "Zatopená část štoly s převrácenou lodičkou na čerpání.",
      "Malý výklenek se soškou svaté Barbory.",
    ],
    hear: [
      "Klepání kladiv z hloubky.",
      "Kapání a šumění podzemní vody.",
      "Praskání dřeva ve výdřevě.",
      "Píseň havířů, ozvěnou zkreslená.",
    ],
    smell: ["Mokrá hlína a kouř z kahanů.", "Síra a kovový pach rudy.", "Zatuchlý vzduch — špatně se dýchá.", "Lůj z kahanů."],
    odd: [
      "Na stěně jsou vyryté značky — nejsou to havířské.",
      "Ve štole leží kladivo a čepice, ale nikde nikdo.",
      "Zhasl kahan — vzduch je tu otrávený (záchranný hod na Odolnost SO 12, jinak 1d6 jedového zranění).",
      "Za hlušinou je zazděný vchod do starší štoly.",
      "Ruda je tu tak bohatá, že ji někdo potají vynáší.",
    ],
  },
};

function genRoom(option?: string): GenResult {
  const id = option && ROOMS[option] ? option : "hrad";
  const r = ROOMS[id];
  const lines: GenLine[] = [
    { label: "Vidíte", text: pick(r.see) },
    { label: "Slyšíte", text: pick(r.hear) },
    { label: "Cítíte", text: pick(r.smell) },
  ];
  if (chance(0.75)) lines.push({ label: "Zvláštnost", text: pick(r.odd), tone: "warning" });
  return result("room", `Popis místa — ${r.label}`, lines);
}

// ------------------------------------------------------------------ export

export const bohemiaGenerators: GeneratorDef[] = [
  { kind: "names", title: "Jména", description: "Deset jmen napříč stavy a původem.", run: genNames },
  { kind: "tavern", title: "Krčma", description: "Krčma, krčmář, specialita, hosté a klep.", run: genTavern },
  {
    kind: "shop",
    title: "Krám a řemeslník",
    description: "Mistr, cech, zboží s cenami a zvláštnost.",
    option: { label: "Druh", values: BOHEMIA_SHOP_KINDS.map((k) => ({ id: k, label: SHOP_LABEL[k] })) },
    run: genShop,
  },
  { kind: "rumor", title: "Klepy a pověsti", description: "Tři klepy — pravdivé, lživé i napůl.", run: genRumor },
  { kind: "trinket", title: "Drobnosti a nálezy", description: "Tři drobnosti z kapsy, truhly či prachu.", run: genTrinket },
  {
    kind: "loot",
    title: "Kořist a nálezy",
    description: "Mince, cennosti a vzácně něco zvláštního.",
    option: { label: "Nebezpečnost", values: Object.entries(BANDS).map(([id, b]) => ({ id, label: b.label })) },
    run: genLoot,
  },
  {
    kind: "encounter",
    title: "Setkání na cestách",
    description: "Kdo, kolik, co dělají a jaký je zvrat.",
    option: { label: "Krajina", values: Object.entries(TERRAINS).map(([id, t]) => ({ id, label: t.label })) },
    run: genEncounter,
  },
  {
    kind: "weather",
    title: "Počasí",
    description: "Počasí podle ročního období s herním dopadem.",
    option: { label: "Roční období", values: Object.entries(SEASONS).map(([id, s]) => ({ id, label: s.label })) },
    run: genWeather,
  },
  { kind: "quest", title: "Zakázka / háček", description: "Zadavatel, úkol, komplikace a odměna.", run: genQuest },
  {
    kind: "room",
    title: "Popis místa",
    description: "Co je vidět, slyšet, cítit a co je divné.",
    option: { label: "Místo", values: Object.entries(ROOMS).map(([id, r]) => ({ id, label: r.label })) },
    run: genRoom,
  },
];
