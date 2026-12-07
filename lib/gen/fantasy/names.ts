/**
 * Fantasy name generators (English). All lists are original inventions; curated names are mixed with
 * syllable combinations so the output stays varied but pronounceable.
 */
import { cap, chance, pick, pickWeighted } from "@/lib/gen/random";
import type { FantasyShopKind, Gender } from "@/lib/gen/types";

type Lists = { m: string[]; f: string[]; n?: string[] };

/** Curated first name for a gender; "n" mixes neutral + both lists. */
function first(lists: Lists, gender: Gender): string {
  if (gender === "m") return pick(lists.m);
  if (gender === "f") return pick(lists.f);
  const pool = [...(lists.n ?? []), ...(lists.n ?? []), ...lists.m, ...lists.f];
  return pick(pool);
}

/** Syllable name: start + (middle) + end for a gender. */
function syll(start: string[], mid: string[], end: { m: string[]; f: string[]; n: string[] }, gender: Gender, midChance = 0.35): string {
  const e = gender === "m" ? end.m : gender === "f" ? end.f : end.n;
  let s = pick(start) + (chance(midChance) ? pick(mid) : "") + pick(e);
  s = s.replace(/(.)\1\1+/g, "$1$1");
  return cap(s.toLowerCase());
}

const mixed = (lists: Lists, gen: () => string, gender: Gender, curatedChance = 0.6) =>
  chance(curatedChance) ? first(lists, gender) : gen();

// ------------------------------------------------------------------ humans

type Culture = "northern" | "southern" | "imperial" | "steppe" | "coastal";

const HUMAN: Record<Culture, { first: Lists; last: string[]; syl: [string[], string[], { m: string[]; f: string[]; n: string[] }] }> = {
  northern: {
    first: {
      m: ["Halvard", "Torvik", "Ebbe", "Gunnolf", "Askel", "Brandur", "Sten", "Ragnald", "Orvar", "Kettil", "Hjalmo", "Vidar", "Ulfrik", "Bjarnolf", "Eirik", "Haskel"],
      f: ["Sigrun", "Hallveig", "Astrid", "Brynja", "Ingrith", "Ylva", "Thordis", "Ragna", "Solvei", "Gudra", "Hilde", "Embla", "Saga", "Ketta", "Ronja", "Ase"],
      n: ["Rune", "Frost", "Eyvi", "Skjold", "Alvi", "Tove"],
    },
    last: ["Ashgrove", "Frostmantle", "Hallbjorn", "Kettleson", "Wolfsdottir", "Stormvane", "Ironhollow", "Grimsby", "Ravenmark", "Elkhorn", "Snowfell", "Tidewolf", "Birchmoor", "Holmgard", "Skarsson", "Bearsdale"],
    syl: [
      ["Hal", "Tor", "Sig", "Bjor", "Ulf", "Ing", "Ask", "Rag", "Thor", "Ey", "Gun", "Hrol", "Sva", "Kel"],
      ["e", "a", "ri", "ul", "ve"],
      { m: ["var", "nar", "ulf", "geir", "mund", "ric", "stein", "bran"], f: ["rid", "hild", "dis", "veig", "unn", "a", "ja", "frid"], n: ["vi", "e", "rin", "ke", "lo"] },
    ],
  },
  southern: {
    first: {
      m: ["Amadou", "Kofen", "Tariq", "Zuberi", "Idrissa", "Malik", "Oren", "Sefu", "Kasimir", "Nuru", "Jabari", "Ousmen", "Rashan", "Tenzo", "Hamadi", "Faraj"],
      f: ["Amara", "Zahra", "Nailah", "Imani", "Safiya", "Kesi", "Layla", "Femi", "Ayasha", "Nyeri", "Thandie", "Yasmeen", "Zawadi", "Halima", "Neema", "Sauda"],
      n: ["Ashe", "Kamari", "Nuri", "Sade", "Jahi", "Remy"],
    },
    last: ["Benhadi", "Okonvar", "al-Sabri", "Duromme", "Kassavi", "Mbeleko", "Saffronhand", "Tamarind", "Zaheer", "Oyelan", "Haddadi", "Sunwell", "Abenaro", "Qadiri", "Ndovu", "Marrakan"],
    syl: [
      ["Ka", "Za", "Ma", "Na", "Ta", "Sa", "Ja", "Ya", "Ha", "Ke", "Ni", "Ru"],
      ["ri", "lu", "ba", "si", "di"],
      { m: ["d", "rik", "mir", "san", "bar", "fu", "ro", "dan"], f: ["ra", "la", "ni", "ya", "sha", "ma", "dia", "ssa"], n: ["ri", "ne", "ki", "ye", "lo"] },
    ],
  },
  imperial: {
    first: {
      m: ["Aurelan", "Cassio", "Decimar", "Lucan", "Maximo", "Octavin", "Severo", "Tiberan", "Valerio", "Quintel", "Adriel", "Cornelan", "Fabrice", "Marcellin", "Lucius", "Draco"],
      f: ["Aureliana", "Cassia", "Livienne", "Octavia", "Severa", "Valeria", "Corisande", "Flavina", "Lucilla", "Marcia", "Petronel", "Seraphine", "Domitia", "Junia", "Aemilie", "Vespera"],
      n: ["Aurel", "Casimiro", "Laurel", "Sabin", "Celian", "Noctis"],
    },
    last: ["Valcorvo", "Aurentis", "Brandimar", "Castellane", "Dellacroce", "Ferrante", "Leontius", "Marivaux", "Novacio", "Orsanne", "Quillamar", "Sabinus", "Tessaro", "Varrenus", "Vellacort", "Corvinius"],
    syl: [
      ["Au", "Cae", "Fla", "Lu", "Ma", "Octa", "Se", "Ti", "Va", "Qui", "Cor", "Dru"],
      ["re", "vi", "la", "ce", "ri"],
      { m: ["lian", "rus", "tius", "cio", "nus", "rio", "len", "vius"], f: ["lia", "na", "tia", "ssa", "rine", "lla", "via", "ra"], n: ["el", "an", "is", "ian", "o"] },
    ],
  },
  steppe: {
    first: {
      m: ["Batu", "Khasar", "Temur", "Arslan", "Bortai", "Chagan", "Jochi", "Nergui", "Sartak", "Tolu", "Ogedin", "Kuyuk", "Aybek", "Jamuga", "Dorgan", "Bayan"],
      f: ["Altani", "Borte", "Checheg", "Khulan", "Sarnai", "Odval", "Narantu", "Tsetse", "Yesui", "Anu", "Sorkha", "Gerel", "Tuya", "Saruul", "Oyuna", "Khongor"],
      n: ["Tengri", "Sukh", "Erdene", "Altan", "Nomin", "Bolor"],
    },
    last: ["of the Nine Horses", "Khanzadi", "Blue-Sky", "Swiftmane", "of the Red Felt", "Tolugai", "Windrider", "Arrowborn", "Gerkhan", "of the Long Grass", "Ironstirrup", "Badmaev", "Duskhorse", "Sarkhai", "Hawkcaller", "of the White Yurt"],
    syl: [
      ["Ba", "Kha", "Te", "Ar", "Bo", "Cha", "Jo", "Ne", "Sa", "To", "O", "Ku"],
      ["ru", "ga", "si", "lu"],
      { m: ["tu", "sar", "mur", "lan", "tai", "gan", "chi", "dei"], f: ["ani", "te", "leg", "lan", "nai", "val", "tu", "ya"], n: ["gri", "kh", "ne", "tan", "min"] },
    ],
  },
  coastal: {
    first: {
      m: ["Corran", "Bram", "Ewan", "Tamsin", "Kenver", "Jory", "Morwen", "Peder", "Ruan", "Silas", "Tobin", "Wenna", "Arlo", "Denzel", "Gawen", "Merrick"],
      f: ["Branwen", "Delyth", "Elowen", "Kerra", "Loveday", "Meraud", "Nessa", "Rosen", "Senara", "Tegen", "Wenna", "Ysolde", "Marigold", "Pearl", "Coralie", "Morvah"],
      n: ["Tamsin", "Jory", "Lowen", "Sky", "Rook", "Wren"],
    },
    last: ["Saltmarsh", "Penhallow", "Tidewell", "Gullsby", "Netmender", "Crabbe", "Brinewater", "Kettlecove", "Seaborne", "Trevenna", "Shellbright", "Polwhele", "Dunmorrow", "Anchorlee", "Gwynfor", "Wavecrest"],
    syl: [
      ["Cor", "Bra", "Ke", "Jo", "Mor", "Pe", "Ru", "Te", "Lo", "Se", "Gwe", "Tre"],
      ["ve", "na", "lo", "ri"],
      { m: ["ran", "ver", "dan", "rick", "wen", "ry", "nor", "gan"], f: ["wen", "ra", "lyth", "na", "sa", "gen", "lle", "dy"], n: ["wen", "ry", "lo", "sin", "n"] },
    ],
  },
};

const CULTURES: Culture[] = ["northern", "southern", "imperial", "steppe", "coastal"];

function humanName(gender: Gender, culture: Culture = pick(CULTURES)): string {
  const c = HUMAN[culture];
  const f = mixed(c.first, () => syll(c.syl[0], c.syl[1], c.syl[2], gender), gender);
  if (culture === "steppe" && chance(0.4)) {
    const rel = gender === "m" ? "son of" : gender === "f" ? "daughter of" : "child of";
    return `${f}, ${rel} ${pick(c.first.m)}`;
  }
  return `${f} ${pick(c.last)}`;
}

// ------------------------------------------------------------------ elves

const ELF_FIRST: Lists = {
  m: ["Aelorin", "Caelith", "Eravion", "Faelar", "Ilthorin", "Lyrandar", "Nimrelion", "Quessar", "Sylvaren", "Thalanor", "Varethil", "Elandor", "Ithrien", "Saelith"],
  f: ["Aerith", "Caelora", "Elaris", "Faeryl", "Ilyana", "Lirael", "Mirethe", "Naelira", "Sarivane", "Thessaly", "Valith", "Ysmira", "Lunara", "Shaelis"],
  n: ["Aeris", "Ilen", "Seren", "Lath", "Vael", "Rhys", "Ilmarë", "Teryn"],
};
const ELF_SYL: [string[], string[], { m: string[]; f: string[]; n: string[] }] = [
  ["Ae", "Cae", "Ela", "Fae", "Ith", "Lae", "Mi", "Nae", "Sae", "Tha", "Va", "Yl", "Lu", "Sy"],
  ["la", "ri", "the", "ly", "ra", "ne"],
  { m: ["rin", "lith", "van", "lor", "ndor", "thil", "ren", "las"], f: ["thia", "lynn", "ris", "ra", "wen", "lys", "nae", "ssa"], n: ["ris", "len", "rien", "el", "an"] },
];
const ELF_FAMILY_A = ["Moon", "Star", "Silver", "Dawn", "Mist", "Leaf", "Wind", "Ever", "Night", "Gold", "Amber", "Willow", "Frost", "Song", "Rain"];
const ELF_FAMILY_B = ["whisper", "bough", "brook", "petal", "shade", "song", "glade", "thorn", "fall", "light", "veil", "wing", "dew", "spire", "bloom"];
const ELF_FAMILY_SYL = ["Aravessil", "Iloranthe", "Naelora", "Sylvanthe", "Thal'ennor", "Xylvaneth", "Vaelistra", "Oloranth", "Iarethiel", "Melisarre"];

const elfFirst = (g: Gender) => mixed(ELF_FIRST, () => syll(...ELF_SYL, g, 0.5), g, 0.5);
const elfFamily = () => (chance(0.6) ? pick(ELF_FAMILY_A) + pick(ELF_FAMILY_B) : pick(ELF_FAMILY_SYL));

// ------------------------------------------------------------------ dwarves

const DWARF_FIRST: Lists = {
  m: ["Bardrin", "Dolgar", "Durnik", "Gorrim", "Harnek", "Korgun", "Morduin", "Ruvak", "Thorbek", "Ulgrim", "Vondrel", "Brokk", "Dagnir", "Orsgar"],
  f: ["Bryndis", "Dagna", "Gunnhild", "Helgra", "Kethra", "Mardis", "Ragnhild", "Thorga", "Vistrid", "Yrsa", "Edda", "Hlenna", "Orlagh", "Torvella"],
  n: ["Brakk", "Durr", "Hask", "Orrin", "Tamm", "Grudd"],
};
const DWARF_SYL: [string[], string[], { m: string[]; f: string[]; n: string[] }] = [
  ["Bar", "Dol", "Dur", "Gor", "Har", "Kor", "Mor", "Ru", "Thor", "Ul", "Von", "Bro", "Dag", "Ors"],
  ["in", "a", "u", "e"],
  { m: ["din", "gar", "nik", "rim", "nek", "gun", "dain", "bek"], f: ["dis", "na", "hild", "ra", "tha", "dred", "gra", "vi"], n: ["rr", "k", "dd", "im", "ak"] },
];
const DWARF_CLAN_A = ["Iron", "Stone", "Granite", "Coal", "Copper", "Deep", "Anvil", "Flint", "Silver", "Ember", "Hammer", "Gold", "Basalt", "Bronze", "Black"];
const DWARF_CLAN_B = ["mantle", "beard", "fist", "forge", "delve", "shield", "helm", "brow", "vein", "hearth", "axe", "tongs", "crown", "shaft", "boot"];

const dwarfName = (g: Gender) => `${mixed(DWARF_FIRST, () => syll(...DWARF_SYL, g), g)} ${pick(DWARF_CLAN_A)}${pick(DWARF_CLAN_B)}`;

// ------------------------------------------------------------------ halflings

const HALFLING_FIRST: Lists = {
  m: ["Bilbur", "Cobb", "Dandry", "Fenwick", "Halbert", "Wilkin", "Pip", "Rufus", "Tobias", "Wendel", "Barnaby", "Ferdy", "Odo", "Samwell"],
  f: ["Brindle", "Clover", "Daisy", "Hazel", "Lavender", "Marigold", "Poppy", "Rosie", "Tansy", "Wila", "Bluebell", "Myrtle", "Peony", "Primrose"],
  n: ["Pip", "Bramble", "Robin", "Sorrel", "Juniper", "Tuck", "Penny", "Bean"],
};
const HALFLING_LAST_A = ["Tea", "Under", "Thistle", "Good", "Honey", "Apple", "Brush", "Green", "Hill", "Copper", "Mug", "Bramble", "Warm", "Quick", "Fern"];
const HALFLING_LAST_B = ["leaf", "bough", "down", "barrel", "foot", "kettle", "gather", "bottom", "pot", "whistle", "berry", "hearth", "toes", "meadow", "cake"];

const halflingName = (g: Gender) => `${first(HALFLING_FIRST, g)} ${pick(HALFLING_LAST_A)}${pick(HALFLING_LAST_B)}`;

// ------------------------------------------------------------------ gnomes

const GNOME_FIRST: Lists = {
  m: ["Alvo", "Bimble", "Dimbo", "Fizzwick", "Glimmet", "Jebbeck", "Nackle", "Orrex", "Pockle", "Sibbo", "Wizzle", "Zanno", "Boddle", "Quenn"],
  f: ["Bimsy", "Carabell", "Ellisprock", "Fenni", "Lorpetta", "Nimmeline", "Oddalie", "Pippa", "Rossiwyn", "Tinkla", "Zandria", "Wrenna", "Sprocka", "Dabbi"],
  n: ["Fiddle", "Gimbit", "Nimble", "Tock", "Whirr", "Spindle"],
};
const GNOME_NICK = ["Soot", "Brassbadger", "Cogsworth", "Triplelatch", "Fizzlespark", "Gearwhistle", "Knotty", "Pebblepocket", "Puddlejump", "Sparkplug", "Tumblebolt", "Whirligig", "Twice-Burnt", "Oddsocks"];
const GNOME_CLAN = ["Bellowsby", "Dorrengate", "Fizzlewhite", "Gearhollow", "Nackleby", "Muddlemere", "Nackwhistle", "Quillcap", "Sprocketeer", "Tumblewood", "Wobblecog", "Bramblewick", "Tinkerton", "Copperpot"];
const GNOME_SYL: [string[], string[], { m: string[]; f: string[]; n: string[] }] = [
  ["Bim", "Fiz", "Gim", "Nim", "Pock", "Tin", "Wiz", "Zan", "Bod", "Quil", "Dab", "Spro"],
  ["ble", "le", "ni", "wi"],
  { m: ["bo", "wick", "kle", "o", "zle", "nock"], f: ["la", "wyn", "ni", "ka", "pa", "na"], n: ["ble", "dle", "m", "ck", "rr"] },
];

const gnomeName = (g: Gender) => {
  const f = mixed(GNOME_FIRST, () => syll(...GNOME_SYL, g), g);
  return chance(0.5) ? `${f} "${pick(GNOME_NICK)}" ${pick(GNOME_CLAN)}` : `${f} ${pick(GNOME_CLAN)}`;
};

// ------------------------------------------------------------------ orcs & half-orcs

const ORC_FIRST: Lists = {
  m: ["Durnk", "Grukk", "Hogar", "Krask", "Morkai", "Ruzgar", "Thogg", "Urzul", "Brug", "Garsh", "Mukka", "Volgrom", "Zarnak", "Ogrim"],
  f: ["Bagra", "Emmak", "Gharra", "Kansha", "Myrra", "Ovekka", "Shaurza", "Volka", "Yevra", "Uzza", "Grenna", "Sharka", "Morza", "Tuvaka"],
  n: ["Rakk", "Ghor", "Ulm", "Vosk", "Durza", "Krag"],
};
const ORC_SYL: [string[], string[], { m: string[]; f: string[]; n: string[] }] = [
  ["Gru", "Kru", "Mor", "Thok", "Ur", "Zar", "Ga", "Hog", "Bru", "Vol", "Sha", "Gha"],
  ["u", "a", "o"],
  { m: ["sk", "gar", "kk", "zul", "nak", "grom", "rsh"], f: ["ra", "ka", "tha", "zza", "na", "vi"], n: ["kk", "or", "ulm", "za", "g"] },
];
const ORC_EPITHET = ["Skullsplitter", "the Patient", "Ironjaw", "Tuskbreaker", "Bloodmoon", "the Quiet", "Ashwalker", "One-Ear", "Stormcaller", "Bonegnawer", "the Twice-Exiled", "Redhand", "Wolfsister", "Grimtusk", "the Unbowed", "Mudborn"];

const orcName = (g: Gender) => `${mixed(ORC_FIRST, () => syll(...ORC_SYL, g), g)} ${pick(ORC_EPITHET)}`;
const halfOrcName = (g: Gender) =>
  chance(0.5) ? orcName(g) : `${mixed(ORC_FIRST, () => syll(...ORC_SYL, g), g)} ${pick(HUMAN[pick(CULTURES)].last)}`;

// ------------------------------------------------------------------ tieflings

const TIEFLING_FIRST: Lists = {
  m: ["Azmorath", "Belkaris", "Draxenos", "Ekrion", "Kaelvos", "Lucarion", "Malphion", "Morrakai", "Skarios", "Thessarak", "Zevrith", "Azrakel", "Valdrius", "Orvoth"],
  f: ["Akrisha", "Brymora", "Calyxa", "Damorra", "Elyssia", "Kalvessa", "Lazrith", "Maelvira", "Nyrissa", "Orphaxa", "Phyrene", "Rhiveth", "Zethra", "Velyra"],
  n: ["Azra", "Kael", "Nyx", "Sable", "Vex", "Ash"],
};
const TIEFLING_VIRTUE = ["Dawn", "Ember", "Penance", "Reverie", "Vigil", "Mercy", "Solace", "Lament", "Candor", "Tempest", "Wander", "Quietude", "Resolve", "Riddle", "Ruin", "Ashes", "Whimsy", "Vow", "Patience", "Wrath", "Gladness", "Seldom", "Midnight", "Promise"];
const TIEFLING_LAST = ["Ashveil", "Cindermourn", "Duskthorn", "Hellbright", "Nightbrand", "Smoulder", "Vanthross", "Brimward", "Coalheart", "Graves"];

const tieflingName = (g: Gender) => {
  if (chance(0.4)) return pick(TIEFLING_VIRTUE);
  return `${first(TIEFLING_FIRST, g)} ${pick(TIEFLING_LAST)}`;
};

// ------------------------------------------------------------------ dragonborn

const DB_FIRST: Lists = {
  m: ["Arkhasz", "Balthrek", "Dorvaan", "Gheshar", "Kravix", "Medrothar", "Nazhar", "Pendrak", "Rhovash", "Torzhan", "Varkesh", "Zorvath", "Bharash", "Tarhun"],
  f: ["Akrisza", "Birixa", "Dasharra", "Haroveth", "Jhessa", "Kavrix", "Mizhann", "Nalvex", "Sorinth", "Thazira", "Uzhadri", "Zhyra", "Vezira", "Korvessa"],
  n: ["Hesk", "Rhyx", "Sarth", "Vorr", "Kesh", "Thrax"],
};
const DB_CLAN_START = ["Vurr", "Askh", "Vrak", "Zeth", "Irv", "Thar", "Qalm", "Thrys", "Bor", "Gral", "Esk", "Haz", "Drav", "Ulth"];
const DB_CLAN_MID = ["a", "e", "i", "ath", "en", "ar"];
const DB_CLAN_END = ["akthar", "ondrix", "eshvar", "imoth", "uzzan", "orath", "ilexis", "androk", "yssar", "ethrin", "azhul", "ovrin"];

const dragonbornName = (g: Gender) => {
  const clan = cap((pick(DB_CLAN_START) + pick(DB_CLAN_MID) + pick(DB_CLAN_END)).toLowerCase());
  return `${clan} ${first(DB_FIRST, g)}`;
};

// ------------------------------------------------------------------ goliaths

const GOL_FIRST: Lists = {
  m: ["Akaru", "Elonak", "Gavakthi", "Ithrakan", "Kelothu", "Lo-Vash", "Manuko", "Mavari", "Thoruki", "Vemaku", "Pakethi", "Thaluk"],
  f: ["Gaela-Ru", "Kaoni", "Nelaku", "Oruma", "Pavaki", "Thurivi", "Vaniku", "Kalluva", "Ilavu", "Uthiri", "Sefaku", "Ma-Lani"],
  n: ["Kavak", "Tarun", "Ulaki", "Naro", "Eskel", "Ruva"],
};
const GOL_NICK = ["Avalanche-Grin", "Cloudclimber", "Snowstrider", "Stonereader", "Ridgebreaker", "Goatfriend", "Highcall", "Icebiter", "Thunderstep", "Cairnbuilder", "Eaglespeaker", "Rockhewer", "Peakwalker", "Windlistener", "Boulderhug", "Frostblink", "Tallshadow", "Starcounter"];
const GOL_CLAN = ["Akalavanu", "Eruthigala", "Kathunaro", "Molavethi", "Nuvakai-Lo", "Ogathuli", "Seluvaga", "Thalakani", "Uvelothi", "Vaanu-Keth"];

const goliathName = (g: Gender) => `${first(GOL_FIRST, g)} "${pick(GOL_NICK)}" ${pick(GOL_CLAN)}`;

// ------------------------------------------------------------------ public

export function fantasyName(originId: string, gender: Gender): string {
  switch (originId) {
    case "elf":
      return `${elfFirst(gender)} ${elfFamily()}`;
    case "half-elf":
      return chance(0.5) ? `${elfFirst(gender)} ${pick(HUMAN[pick(CULTURES)].last)}` : `${humanName(gender).split(" ")[0]} ${elfFamily()}`;
    case "dwarf":
      return dwarfName(gender);
    case "halfling":
      return halflingName(gender);
    case "gnome":
      return gnomeName(gender);
    case "orc":
      return orcName(gender);
    case "half-orc":
      return halfOrcName(gender);
    case "tiefling":
      return tieflingName(gender);
    case "dragonborn":
      return dragonbornName(gender);
    case "goliath":
      return goliathName(gender);
    default:
      return humanName(gender);
  }
}

// ------------------------------------------------------------------ places

const ADJ = ["Golden", "Rusty", "Drunken", "Laughing", "Sleeping", "Crooked", "Silver", "Prancing", "Wandering", "Howling", "Gilded", "Leaky", "Blind", "Merry", "Salty", "Lonely", "Jolly", "Wounded", "Painted", "Copper", "Brazen", "Hungry", "Thirsty", "Lucky", "Bashful"];
const NOUN = ["Griffon", "Tankard", "Wyvern", "Goose", "Lantern", "Badger", "Barrel", "Owl", "Hound", "Mermaid", "Anchor", "Stag", "Kettle", "Boar", "Raven", "Lute", "Dragon", "Cauldron", "Pony", "Crown", "Wheel", "Toad", "Candle", "Bard", "Ogre"];
const TAVERN_FORMS: (() => string)[] = [
  () => `The ${pick(ADJ)} ${pick(NOUN)}`,
  () => `The ${pick(NOUN)} & ${pick(NOUN)}`,
  () => `The ${pick(["Last", "First", "Third", "Seventh", "Only"])} ${pick(["Mug", "Stop", "Chance", "Candle", "Song", "Toast"])}`,
  () => `${pick(["Old", "Mother", "Uncle", "Granny", "Captain"])} ${pick(["Brannock", "Mabel", "Tusk", "Hessa", "Odo", "Velma", "Grub", "Pell"])}'s`,
  () => `The ${pick(NOUN)}'s ${pick(["Rest", "Head", "Tail", "Den", "Folly", "Hearth", "Promise"])}`,
];

export const tavernName = (): string => pick(TAVERN_FORMS)();

const SHOP_WORDS: Record<FantasyShopKind, { nouns: string[]; titles: string[] }> = {
  general: { nouns: ["Sundries", "Provisions", "Goods & Gear", "Supply", "Mercantile"], titles: ["Crossroads", "Lantern", "Packmule", "Gatehouse", "Hearthside"] },
  smith: { nouns: ["Forge", "Smithy", "Anvil", "Ironworks", "Steelyard"], titles: ["Red Hammer", "Cinder", "Black Tongs", "Glowing Coal", "Bellows"] },
  alchemist: { nouns: ["Apothecary", "Remedies", "Tinctures", "Elixirs", "Distillery"], titles: ["Green Bottle", "Bubbling Flask", "Mortar & Pestle", "Nightshade", "Seven Herbs"] },
  magic: { nouns: ["Curios Arcane", "Wonders", "Enchantments", "Arcanum", "Emporium"], titles: ["Gilded Sigil", "Moonlit Orb", "Whispering Wand", "Starfall", "Twisted Rune"] },
  tailor: { nouns: ["Tailoring", "Threads", "Garments", "Outfitters", "Haberdashery"], titles: ["Silver Needle", "Velvet Spool", "Fine Stitch", "Peacock", "Bolt & Bobbin"] },
  books: { nouns: ["Books", "Scrolls & Maps", "Scriptorium", "Folios", "Booksellers"], titles: ["Dusty Quill", "Inkwell", "Lamplight", "Open Tome", "Owl's Library"] },
  fletcher: { nouns: ["Bows", "Fletchery", "Archery Supply", "Bowyer", "Arrows"], titles: ["Straight Shaft", "Grey Goose", "Yew Tree", "Hawkfeather", "True Aim"] },
  jeweler: { nouns: ["Jewels", "Gems & Settings", "Goldsmith", "Lapidary", "Fine Jewelry"], titles: ["Glittering Eye", "Opal", "Gilded Ring", "Diamond Dust", "Sapphire Swan"] },
  stable: { nouns: ["Stables", "Livery", "Mounts", "Carriage Yard", "Horse Trader"], titles: ["Spotted Mare", "Iron Shoe", "Hayloft", "Galloping Colt", "Old Saddle"] },
  curio: { nouns: ["Oddities", "Curiosities", "Bric-a-Brac", "Collectibles", "Peculiarities"], titles: ["Crooked Shelf", "Magpie", "Thousand Drawers", "Lost & Found", "Odd Duck"] },
};

export function shopName(kind: FantasyShopKind): string {
  const w = SHOP_WORDS[kind] ?? SHOP_WORDS.general;
  const owner = pick(["Hollis", "Brenna", "Tamsin", "Gorrim", "Pell", "Odessa", "Fenwick", "Zahra", "Corvin", "Maude", "Ilyana", "Barnaby"]);
  return pickWeighted<() => string>([
    [() => `The ${pick(w.titles)}`, 3],
    [() => `${owner}'s ${pick(w.nouns)}`, 3],
    [() => `${pick(w.titles)} ${pick(w.nouns)}`, 2],
  ])();
}

const TOWN_A = ["Ash", "Bram", "Cold", "Dun", "Elder", "Fair", "Glen", "Hollow", "Iron", "Kings", "Long", "Mill", "North", "Oak", "Raven", "Salt", "Thorn", "Wester", "Briar", "Stone"];
const TOWN_B = ["ford", "bury", "wick", "haven", "mere", "stead", "ton", "dale", "brook", "moor", "gate", "field", "holm", "crossing", "well", "fall", "watch", "barrow"];

export const townName = (): string => (chance(0.15) ? `${pick(["Upper", "Lower", "Old", "New", "Little", "Great"])} ${pick(TOWN_A)}${pick(TOWN_B)}` : `${pick(TOWN_A)}${pick(TOWN_B)}`);

const SHIP_ADJ = ["Restless", "Crimson", "Wayward", "Silent", "Laughing", "Stubborn", "Gilded", "Midnight", "Salty", "Brave", "Fickle", "Weeping", "Proud", "Lucky", "Iron"];
const SHIP_NOUN = ["Gull", "Maiden", "Serpent", "Tide", "Widow", "Albatross", "Star", "Kraken", "Promise", "Rose", "Dolphin", "Whisper", "Storm", "Fortune", "Lark"];

export const shipName = (): string =>
  pickWeighted<() => string>([
    [() => `The ${pick(SHIP_ADJ)} ${pick(SHIP_NOUN)}`, 4],
    [() => `${pick(["Lady", "Queen", "Old", "Saint", "Mother"])} ${pick(["Morwen", "Abigail", "Kettle", "Ysolde", "Marigold", "Brine"])}`, 2],
    [() => `${pick(SHIP_NOUN)}'s ${pick(["Revenge", "Luck", "Lament", "Dream", "Bargain"])}`, 2],
  ])();
