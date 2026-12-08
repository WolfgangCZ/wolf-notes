/**
 * Logic only — the content lives in the JSON files under public/gen/bohemia/ (see public/gen/README.md).
 * Czech 14th-century Bohemia name generators (persons, taverns, shops, villages, towns).
 * Noble predicates are invented or generic village names — no real famous families.
 */
import { chance, pick, pickWeighted, rollRange } from "../random";
import type { BohemiaShopKind, Gender } from "../types";
import { type GenData, nonEmpty, pairsOf } from "../data";

/** Built from the JSON tables in public/gen/bohemia/ (see lib/gen/data.ts). */
export function createBohemiaNames(d: GenData) {
  const surnamePairs = (type: string): [string, string][] => {
    const xs = pairsOf(d.r<{ type: string; m: string; f: string }>("names.surnamePairs").filter((x) => x.type === type));
    return xs.length ? xs : [["—", "—"]];
  };

  /** 0..1 from the shared (possibly seeded) random source. */
  const rnd = () => rollRange(0, 9999) / 10000;

  // ------------------------------------------------------------------ first names

  const M_FIRST = d.l("names.first", "m");
  const F_FIRST = d.l("names.first", "f");

  // ------------------------------------------------------------------ surnames / přídomky

  /** [masculine, feminine] appellative by trade. */
  const TRADE: [string, string][] = surnamePairs("trade");
  /** [masculine, feminine] appellative by look or temper. */
  const TRAIT: [string, string][] = surnamePairs("trait");
  /** [masculine, feminine] nickname nouns. */
  const NOUN: [string, string][] = surnamePairs("noun");
  /** Patronymic possessives ("Ješek Petrův", "Anna Petrova"). */
  const PATRONYM: [string, string][] = surnamePairs("patronym");
  const FROM_TOWN = d.l("names.origin", "fromTown");
  const FROM_VILLAGE = d.l("names.origin", "fromVillage");
  const HOUSE_SIGN = d.l("names.origin", "houseSign");

  // ------------------------------------------------------------------ nobility predicates (invented)

  const ADJ_GEN: [string, string][] = pairsOf(d.r<{ m: string; f: string }>("names.nobleAdj", { m: "Černého", f: "Černé" }));
  const NOUN_GEN_M = d.l("names.noble", "nounGenM");
  const NOUN_GEN_F = d.l("names.noble", "nounGenF");
  const SIMPLE_PREDICATE = d.l("names.noble", "simplePredicate");

  const zPrep = (word: string) => (/^(s|z|š|ž|lh|vš|mst|sv|sm|st|sk|šk|zl|zd|kř)/i.test(word) ? "ze" : "z");

  /** Castle-like predicate ("z Černého Hrádku") – lords (panstvo). */
  function castlePredicate(): string {
    const [am, af] = pick(ADJ_GEN);
    const fem = chance(0.5);
    const adj = fem ? af : am;
    const noun = pick(fem ? NOUN_GEN_F : NOUN_GEN_M);
    return `${zPrep(adj)} ${adj} ${noun}`;
  }

  /** Knights / vladykové (rytirstvo): mostly a village or small-seat predicate ("ze Lhoty"). */
  function noblePredicate(kind: "high" | "low" | "any" = "any"): string {
    if (kind === "high") return chance(0.85) ? castlePredicate() : pick(SIMPLE_PREDICATE);
    if (kind === "low") return chance(0.8) ? pick(SIMPLE_PREDICATE) : castlePredicate();
    return chance(0.55) ? pick(SIMPLE_PREDICATE) : castlePredicate();
  }

  // ------------------------------------------------------------------ other groups

  const GERMAN_M = d.l("names.german", "m");
  const GERMAN_F = d.l("names.german", "f");
  const GERMAN_SURNAME = d.l("names.german", "surname");
  /** Period feminine form: "Kathrein Ebnerin". */
  const germanFem = (s: string) => s.replace(/e$/, "") + "in";
  const JEW_M = d.l("names.jewish", "m");
  const JEW_F = d.l("names.jewish", "f");
  const JEW_FATHER = d.l("names.jewish", "father");
  const IT_M = d.l("names.foreign", "itM");
  const IT_F = d.l("names.foreign", "itF");
  const IT_CITY = d.l("names.origin", "itCity");
  const HU_M = d.l("names.foreign", "huM");
  const HU_F = d.l("names.foreign", "huF");
  const PL_M = d.l("names.foreign", "plM");
  const PL_F = d.l("names.foreign", "plF");
  const OTHER_FOREIGN_M = d.l("names.foreign", "otherM");
  const OTHER_FOREIGN_F = d.l("names.foreign", "otherF");
  const OUTLAW_NICK_M = d.l("names.nicknames", "outlawM");
  const OUTLAW_NICK_F = d.l("names.nicknames", "outlawF");
  const MERC_FROM = d.l("names.origin", "mercFrom");
  const MINER_NICK = d.l("names.nicknames", "miner");
  const VAGRANT_M = d.l("names.nicknames", "vagrantM");
  const VAGRANT_F = d.l("names.nicknames", "vagrantF");
  const NUN_HOUSE = d.l("names.origin", "nunHouse");
  const FRIAR_HOUSE = d.l("names.origin", "friarHouse");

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
  function bohemiaName(originId: string, gender: Gender): string {
    const g: "m" | "f" = gender === "f" ? "f" : "m";
    switch (originId) {
      case "panstvo":
      case "rytirstvo":
      case "slechta": {
        const elder = g === "m" && chance(0.15) ? ` ${pick(d.l("names.noble", "elder"))}` : "";
        const kind = originId === "panstvo" ? "high" : originId === "rytirstvo" ? "low" : "any";
        return `${first(g)}${elder} ${noblePredicate(kind)}`;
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

  const SIGN_ADJ: [string, string][] = pairsOf(d.r<{ m: string; f: string }>("names.signAdj", { m: "Zlatého", f: "Zlaté" }));
  const SIGN_NOUN_M = d.l("names.tavern", "signNounM");
  const SIGN_NOUN_F = d.l("names.tavern", "signNounF");
  const SIGN_PLURAL = d.l("names.tavern", "signPlural");
  const TAVERN_PLACE = d.l("names.tavern", "tavernPlace");

  function sign(): string {
    const r = rnd();
    if (r < 0.2) return pick(SIGN_PLURAL);
    const [am, af] = pick(SIGN_ADJ);
    return r < 0.6 ? `${am} ${pick(SIGN_NOUN_M)}` : `${af} ${pick(SIGN_NOUN_F)}`;
  }

  function bohemiaTavernName(): string {
    return chance(0.7) ? `U ${sign()}` : pick(TAVERN_PLACE);
  }

  // ------------------------------------------------------------------ shops

  const SHOP: Record<BohemiaShopKind, { prefix: string[]; signs: string[] }> = Object.fromEntries(d.r<{ kind: string; prefix: string[]; signs: string[] }>("names.shops").map((x) => [x.kind, { prefix: nonEmpty(x.prefix), signs: nonEmpty(x.signs) }]));

  function bohemiaShopName(kind: BohemiaShopKind): string {
    const s = SHOP[kind] ?? SHOP.kupec ?? Object.values(SHOP)[0] ?? { prefix: ["—"], signs: ["—"] };
    if (kind === "trh") return `${pick(s.prefix)} u ${pick(s.signs)}`;
    return `${pick(s.prefix)} U ${pick(s.signs)}`;
  }

  // ------------------------------------------------------------------ villages & towns

  const LHOTA_PRE = d.l("names.villages", "lhotaPre");
  const LHOTA_POST = d.l("names.villages", "lhotaPost");
  const ICE_ROOTS = d.l("names.villages", "iceRoots");
  const OV_ROOTS = d.l("names.villages", "ovRoots");
  const ANY = d.l("names.villages", "any");
  const PLAIN_VILLAGE = d.l("names.villages", "plain");

  function bohemiaVillageName(): string {
    const r = rnd();
    if (r < 0.25) {
      const base = chance(0.25) ? "Lhotka" : "Lhota";
      if (base === "Lhotka") return chance(0.5) ? `${base} ${pick(LHOTA_POST)}` : base;
      return chance(0.6) ? `${pick(LHOTA_PRE)} ${base}` : `${base} ${pick(LHOTA_POST)}`;
    }
    let name: string;
    if (r < 0.5) name = `${pick(ICE_ROOTS)}ice`;
    else if (r < 0.7) name = `${pick(OV_ROOTS)}ov`;
    else if (r < 0.8) name = pick(ANY);
    else name = pick(PLAIN_VILLAGE);
    // "Horní / Dolní" are invariant adjectives, so they fit every gender and number
    return chance(0.2) ? `${pick(d.l("names.villages", "updown"))} ${name}` : name;
  }
  const REAL_TOWNS = d.l("names.towns", "real");
  const INV_M_ADJ = d.l("names.towns", "invMAdj");
  const INV_M_NOUN = d.l("names.towns", "invMNoun");
  const INV_F = d.l("names.towns", "invF");
  const INV_ROOT = d.l("names.towns", "invRoot");
  const RIVER_INSTR = d.l("names.towns", "riverInstr");

  function bohemiaTownName(): string {
    if (chance(0.6)) return pick(REAL_TOWNS);
    return bohemiaInventedTownName();
  }

  /** Invented town name (never a real town) – for generated towns. */
  function bohemiaInventedTownName(): string {
    const r = rnd();
    if (r < 0.4) return `${pick(INV_M_ADJ)} ${pick(INV_M_NOUN)}`;
    if (r < 0.6) return pick(INV_F);
    return `${pick(INV_ROOT)} nad ${pick(RIVER_INSTR)}`;
  }

  return { bohemiaName, bohemiaTavernName, bohemiaShopName, bohemiaVillageName, bohemiaTownName, bohemiaInventedTownName };
}

export type BohemiaNames = ReturnType<typeof createBohemiaNames>;
