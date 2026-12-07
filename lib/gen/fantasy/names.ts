/**
 * Logic only — the content lives in the JSON files under public/gen/fantasy/ (see public/gen/README.md).
 * Fantasy name generators (English). All lists are original inventions; curated names are mixed with
 * syllable combinations so the output stays varied but pronounceable.
 */
import { cap, chance, pick, pickWeighted } from "@/lib/gen/random";
import type { FantasyShopKind, Gender } from "@/lib/gen/types";
import { type GenData, nonEmpty } from "../data";

type Lists = { m: string[]; f: string[]; n?: string[] };

// ------------------------------------------------------------------ humans

type Culture = "northern" | "southern" | "imperial" | "steppe" | "coastal";

/** Built from the JSON tables in public/gen/fantasy/ (see lib/gen/data.ts). */
export function createFantasyNames(d: GenData) {
  const firstOf = (id: string): Lists => {
    const n = d.lOpt(id, "first.n");
    return { m: d.l(id, "first.m"), f: d.l(id, "first.f"), ...(n.length ? { n } : {}) };
  };
  const sylOf = (id: string): [string[], string[], { m: string[]; f: string[]; n: string[] }] => [
    d.l(id, "syl.start"),
    d.l(id, "syl.mid"),
    { m: d.l(id, "syl.end.m"), f: d.l(id, "syl.end.f"), n: d.l(id, "syl.end.n") },
  ];
  const humanOf = () => {
    const cultures = [...new Set(Object.keys(d.lists("names.human")).map((k) => k.split(".")[0]))];
    const H = (c: string, k: string) => d.l("names.human", `${c}.${k}`);
    return Object.fromEntries(
      (cultures.length ? cultures : ["northern"]).map((c) => {
        const n = d.lOpt("names.human", `${c}.first.n`);
        return [
          c,
          {
            first: { m: H(c, "first.m"), f: H(c, "first.f"), ...(n.length ? { n } : {}) },
            last: H(c, "last"),
            syl: [H(c, "syl.start"), H(c, "syl.mid"), { m: H(c, "syl.end.m"), f: H(c, "syl.end.f"), n: H(c, "syl.end.n") }],
          },
        ];
      }),
    ) as Record<Culture, { first: Lists; last: string[]; syl: [string[], string[], { m: string[]; f: string[]; n: string[] }] }>;
  };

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
  const HUMAN: Record<Culture, { first: Lists; last: string[]; syl: [string[], string[], { m: string[]; f: string[]; n: string[] }] }> = humanOf();
  const CULTURES: Culture[] = Object.keys(HUMAN) as Culture[];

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

  const ELF_FIRST: Lists = firstOf("names.elf");
  const ELF_SYL: [string[], string[], { m: string[]; f: string[]; n: string[] }] = sylOf("names.elf");
  const ELF_FAMILY_A = d.l("names.elf", "familyA");
  const ELF_FAMILY_B = d.l("names.elf", "familyB");
  const ELF_FAMILY_SYL = d.l("names.elf", "familySyl");

  const elfFirst = (g: Gender) => mixed(ELF_FIRST, () => syll(...ELF_SYL, g, 0.5), g, 0.5);
  const elfFamily = () => (chance(0.6) ? pick(ELF_FAMILY_A) + pick(ELF_FAMILY_B) : pick(ELF_FAMILY_SYL));

  // ------------------------------------------------------------------ dwarves

  const DWARF_FIRST: Lists = firstOf("names.dwarf");
  const DWARF_SYL: [string[], string[], { m: string[]; f: string[]; n: string[] }] = sylOf("names.dwarf");
  const DWARF_CLAN_A = d.l("names.dwarf", "clanA");
  const DWARF_CLAN_B = d.l("names.dwarf", "clanB");

  const dwarfName = (g: Gender) => `${mixed(DWARF_FIRST, () => syll(...DWARF_SYL, g), g)} ${pick(DWARF_CLAN_A)}${pick(DWARF_CLAN_B)}`;

  // ------------------------------------------------------------------ halflings

  const HALFLING_FIRST: Lists = firstOf("names.halfling");
  const HALFLING_LAST_A = d.l("names.halfling", "lastA");
  const HALFLING_LAST_B = d.l("names.halfling", "lastB");

  const halflingName = (g: Gender) => `${first(HALFLING_FIRST, g)} ${pick(HALFLING_LAST_A)}${pick(HALFLING_LAST_B)}`;

  // ------------------------------------------------------------------ gnomes

  const GNOME_FIRST: Lists = firstOf("names.gnome");
  const GNOME_NICK = d.l("names.gnome", "nick");
  const GNOME_CLAN = d.l("names.gnome", "clan");
  const GNOME_SYL: [string[], string[], { m: string[]; f: string[]; n: string[] }] = sylOf("names.gnome");

  const gnomeName = (g: Gender) => {
    const f = mixed(GNOME_FIRST, () => syll(...GNOME_SYL, g), g);
    return chance(0.5) ? `${f} "${pick(GNOME_NICK)}" ${pick(GNOME_CLAN)}` : `${f} ${pick(GNOME_CLAN)}`;
  };

  // ------------------------------------------------------------------ orcs & half-orcs

  const ORC_FIRST: Lists = firstOf("names.orc");
  const ORC_SYL: [string[], string[], { m: string[]; f: string[]; n: string[] }] = sylOf("names.orc");
  const ORC_EPITHET = d.l("names.orc", "epithet");

  const orcName = (g: Gender) => `${mixed(ORC_FIRST, () => syll(...ORC_SYL, g), g)} ${pick(ORC_EPITHET)}`;
  const halfOrcName = (g: Gender) =>
    chance(0.5) ? orcName(g) : `${mixed(ORC_FIRST, () => syll(...ORC_SYL, g), g)} ${pick(HUMAN[pick(CULTURES)].last)}`;

  // ------------------------------------------------------------------ tieflings

  const TIEFLING_FIRST: Lists = firstOf("names.tiefling");
  const TIEFLING_VIRTUE = d.l("names.tiefling", "virtue");
  const TIEFLING_LAST = d.l("names.tiefling", "last");

  const tieflingName = (g: Gender) => {
    if (chance(0.4)) return pick(TIEFLING_VIRTUE);
    return `${first(TIEFLING_FIRST, g)} ${pick(TIEFLING_LAST)}`;
  };

  // ------------------------------------------------------------------ dragonborn

  const DB_FIRST: Lists = firstOf("names.dragonborn");
  const DB_CLAN_START = d.l("names.dragonborn", "clanStart");
  const DB_CLAN_MID = d.l("names.dragonborn", "clanMid");
  const DB_CLAN_END = d.l("names.dragonborn", "clanEnd");

  const dragonbornName = (g: Gender) => {
    const clan = cap((pick(DB_CLAN_START) + pick(DB_CLAN_MID) + pick(DB_CLAN_END)).toLowerCase());
    return `${clan} ${first(DB_FIRST, g)}`;
  };

  // ------------------------------------------------------------------ goliaths

  const GOL_FIRST: Lists = firstOf("names.goliath");
  const GOL_NICK = d.l("names.goliath", "nick");
  const GOL_CLAN = d.l("names.goliath", "clan");

  const goliathName = (g: Gender) => `${first(GOL_FIRST, g)} "${pick(GOL_NICK)}" ${pick(GOL_CLAN)}`;

  // ------------------------------------------------------------------ public

  function fantasyName(originId: string, gender: Gender): string {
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

  const ADJ = d.l("names.places", "tavernAdj");
  const NOUN = d.l("names.places", "tavernNoun");
  const TAVERN_FORMS: (() => string)[] = [
    () => `The ${pick(ADJ)} ${pick(NOUN)}`,
    () => `The ${pick(NOUN)} & ${pick(NOUN)}`,
    () => `The ${pick(d.l("names.places", "tavernOrdinal"))} ${pick(d.l("names.places", "tavernThing"))}`,
    () => `${pick(d.l("names.places", "tavernHonorific"))} ${pick(d.l("names.places", "tavernOwner"))}'s`,
    () => `The ${pick(NOUN)}'s ${pick(d.l("names.places", "tavernPlace"))}`,
  ];

  const tavernName = (): string => pick(TAVERN_FORMS)();
  const SHOP_WORDS: Record<FantasyShopKind, { nouns: string[]; titles: string[] }> = Object.fromEntries(d.r<{ kind: string; nouns: string[]; titles: string[] }>("names.shops").map((x) => [x.kind, { nouns: nonEmpty(x.nouns), titles: nonEmpty(x.titles) }]));

  function shopName(kind: FantasyShopKind): string {
    const w = SHOP_WORDS[kind] ?? SHOP_WORDS.general ?? Object.values(SHOP_WORDS)[0] ?? { nouns: ["—"], titles: ["—"] };
    const owner = pick(d.l("names.places", "shopOwner"));
    return pickWeighted<() => string>([
      [() => `The ${pick(w.titles)}`, 3],
      [() => `${owner}'s ${pick(w.nouns)}`, 3],
      [() => `${pick(w.titles)} ${pick(w.nouns)}`, 2],
    ])();
  }
  const TOWN_A = d.l("names.places", "townA");
  const TOWN_B = d.l("names.places", "townB");

  const townName = (): string => (chance(0.15) ? `${pick(d.l("names.places", "townPrefix"))} ${pick(TOWN_A)}${pick(TOWN_B)}` : `${pick(TOWN_A)}${pick(TOWN_B)}`);
  const SHIP_ADJ = d.l("names.places", "shipAdj");
  const SHIP_NOUN = d.l("names.places", "shipNoun");

  const shipName = (): string =>
    pickWeighted<() => string>([
      [() => `The ${pick(SHIP_ADJ)} ${pick(SHIP_NOUN)}`, 4],
      [() => `${pick(d.l("names.places", "shipHonorific"))} ${pick(d.l("names.places", "shipNamesake"))}`, 2],
      [() => `${pick(SHIP_NOUN)}'s ${pick(d.l("names.places", "shipFate"))}`, 2],
    ])();

  return { fantasyName, tavernName, shopName, townName, shipName };
}

export type FantasyNames = ReturnType<typeof createFantasyNames>;
