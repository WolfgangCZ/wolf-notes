/**
 * Logic only — the content lives in the JSON files under public/gen/bohemia/ (see public/gen/README.md).
 * Rychlé tabulky pro Čechy 14. století (doba Jana Lucemburského, Karla IV. a Václava IV.).
 * Veškerý text je původní. Magie žádná nebo jen v pověrách a klepech.
 * Peníze (herní zjednodušení): 1 pražský groš (gr.) = 12 haléřů, 1 kopa = 60 gr., 1 hřivna stříbra ≈ 64 gr.
 * Kořist počítá v mincích deníku postavy: 1 zl = 10 st = 100 br (1 gr. ≈ 1 st, hřivna = 6 zl).
 */
import { chance, dice, pick, pickN, pickWeighted, rollRange, uid } from "@/lib/gen/random";
import { resolveText } from "@/lib/gen/text";
import {
  type BohemiaShopKind,
  type GenKind,
  type GenLine,
  type GenResult,
  type GeneratorDef,
  type NpcPack,
  type OccupationDef,
} from "@/lib/gen/types";
import { type GenData, groupBy } from "../data";
import type { BohemiaNames } from "./names";

type G = "m" | "f";

interface Mini {
  name: string;
  g: G;
  origin: string;
  occupation: string;
}

// ------------------------------------------------------------------ klepy

type Truth = "pravda" | "lež" | "napůl";

interface Rumor {
  t: string;
  v: Truth;
  note?: string;
}

// ------------------------------------------------------------------ kořist

interface Valuable {
  t: string;
  min: number;
  max: number;
}

interface Band {
  label: string;
  coins: [count: number, sides: number, mult: number, unit: "br" | "st" | "zl" | "hrivna"][];
  vals: Valuable[];
  valCount: [number, number];
  wonder: number;
  extra: Valuable[];
}

// ------------------------------------------------------------------ setkání

/** [count formula or "1", noun phrase, stat note] */
type Who = [string, string, string];

// ------------------------------------------------------------------ počasí

interface Weather {
  t: string;
  temp: string;
  note: string;
}

// ------------------------------------------------------------------ popis místa

interface RoomKind {
  label: string;
  see: string[];
  hear: string[];
  smell: string[];
  odd: string[];
}

/** Built from the JSON tables in public/gen/bohemia/ (see lib/gen/data.ts). */
export function createBohemiaGenerators(d: GenData, names: BohemiaNames, bohemiaNpcPack: NpcPack): GeneratorDef[] {
  const { bohemiaName, bohemiaShopName, bohemiaTavernName, bohemiaTownName, bohemiaVillageName } = names;
  const SHOP_KINDS = d.r<{ id: string; label: string; master: string; masterF: string; origins: string[] }>("tables.shopKinds", {
    id: "kupec",
    label: "Kupec",
    master: "kupec",
    masterF: "kupcová",
    origins: ["mestane"],
  });
  const valuables = (tier: string): Valuable[] =>
    d.r<{ tier: string; text: string; min: number; max: number }>("tables.lootValuables").filter((v) => v.tier === tier).map((v) => ({ t: v.text, min: v.min, max: v.max }));
  const lootBands = (): Record<string, Band> =>
    Object.fromEntries(
      d
        .r<{ id: string; label: string; tier: string; extraTier?: string; valMin: number; valMax: number; wonder: number }>("tables.lootBands", {
          id: "nd0-4",
          label: "—",
          tier: "low",
          valMin: 1,
          valMax: 1,
          wonder: 0,
        })
        .map((b) => {
          const vals = valuables(b.tier);
          const band: Band = {
            label: b.label,
            coins: d
              .r<{ band: string; count: number; sides: number; mult?: number; unit: Band["coins"][number][3] }>("tables.lootCoins")
              .filter((c) => c.band === b.id)
              .map((c) => [c.count, c.sides, c.mult || 1, c.unit]),
            vals: vals.length ? vals : [{ t: "—", min: 0, max: 0 }],
            valCount: [b.valMin, b.valMax],
            wonder: b.wonder,
            extra: b.extraTier ? valuables(b.extraTier) : [],
          };
          return [b.id, band];
        }),
    );
  const terrains = (): Record<string, { label: string; groups: Who[][]; doing: string[] }> =>
    Object.fromEntries(
      d.r<{ id: string; label: string }>("tables.encounterTerrains", { id: "les", label: "—" }).map((t) => {
        const groups = d
          .r<{ terrain: string; members: { count: string; name: string; stats: string }[] }>("tables.encounterGroups")
          .filter((g) => g.terrain === t.id && g.members.length)
          .map((g) => g.members.map((m): Who => [m.count, m.name, m.stats]));
        return [t.id, { label: t.label, groups: groups.length ? groups : [[["1", "—", "—"]]], doing: d.lOpt("tables.encounterDoing", t.id) }];
      }),
    );
  const seasons = (): Record<string, { label: string; w: Weather[]; wind: string[]; saying: string[] }> =>
    Object.fromEntries(
      d.r<{ id: string; label: string }>("tables.weatherSeasons", { id: "jaro", label: "—" }).map((s) => {
        const w = d
          .r<{ season: string; text: string; temp: string; note: string }>("tables.weather")
          .filter((x) => x.season === s.id)
          .map((x) => ({ t: x.text, temp: x.temp, note: x.note }));
        return [s.id, { label: s.label, w: w.length ? w : [{ t: "—", temp: "—", note: "—" }], wind: d.l("tables.weatherWind", s.id), saying: d.l("tables.weatherSayings", s.id) }];
      }),
    );
  const rooms = (): Record<string, RoomKind> =>
    Object.fromEntries(
      d.r<{ id: string; label: string }>("tables.roomKinds", { id: "hrad", label: "—" }).map((r) => [
        r.id,
        {
          label: r.label,
          see: d.l("tables.roomDetails", `${r.id}.see`),
          hear: d.l("tables.roomDetails", `${r.id}.hear`),
          smell: d.l("tables.roomDetails", `${r.id}.smell`),
          odd: d.l("tables.roomDetails", `${r.id}.odd`),
        },
      ]),
    );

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

  /** Roll a plain "XdY+Z" / "N" formula. */
  function rollFormula(f: string): number {
    const m = f.replace(/\s+/g, "").match(/^(\d+)d(\d+)([+-]\d+)?$/);
    if (!m) return parseInt(f, 10) || 1;
    return Math.max(1, dice(parseInt(m[1], 10), parseInt(m[2], 10)) + (m[3] ? parseInt(m[3], 10) : 0));
  }

  const ORIGIN_SINGULAR: Record<string, [string, string]> = Object.fromEntries(d.r<{ origin: string; m: string; f: string }>("tables.originSingular").map((x) => [x.origin, [x.m, x.f] as [string, string]]));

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

  const TAVERN_TYPES = d.s("tables.tavernTypes");

  const TAVERN_ATMOS = d.s("tables.tavernAtmosphere");

  const TAVERN_FOOD: [string, number][] = d.r<{ text: string; price: number }>("tables.tavernFood", { text: "—", price: 0 }).map((x) => [x.text, x.price] as [string, number]);

  const TAVERN_DRINK: [string, number][] = d.r<{ text: string; price: number }>("tables.tavernDrinks", { text: "—", price: 0 }).map((x) => [x.text, x.price] as [string, number]);

  const PATRON_DOING = d.s("tables.tavernPatrons");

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

  const SHOP_LABEL: Record<BohemiaShopKind, string> = Object.fromEntries(SHOP_KINDS.map((k) => [k.id, k.label]));

  const SHOP_MASTER: Record<BohemiaShopKind, [string, string]> = Object.fromEntries(SHOP_KINDS.map((k) => [k.id, [k.master, k.masterF] as [string, string]]));

  const SHOP_ORIGINS: Record<BohemiaShopKind, string[]> = Object.fromEntries(SHOP_KINDS.map((k) => [k.id, k.origins]));

  const SHOP_ITEMS: Record<BohemiaShopKind, [string, string][]> = groupBy(d.r<{ kind: string; text: string; price: string }>("tables.shopItems"), (x) => x.kind, (x) => [x.text, x.price] as [string, string]);

  const GUILD_NOTES = d.s("tables.shopGuildNotes");

  const SHOP_QUIRKS = d.s("tables.shopQuirks");

  function genShop(option?: string): GenResult {
    const kind: BohemiaShopKind = SHOP_KINDS.some((k) => k.id === option) ? option! : pick(SHOP_KINDS).id;
    const owner = mini(SHOP_ORIGINS[kind]);
    const role = SHOP_MASTER[kind][owner.g === "f" ? 1 : 0];
    const wares = pickN(SHOP_ITEMS[kind] ?? [], rollRange(5, 8)).map(([item, price]) => `${item} — ${price}`);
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

  const RUMORS: Rumor[] = d.r<{ text: string; truth: Truth; note?: string }>("tables.rumors", { text: "—", truth: "napůl" }).map((x) => ({ t: x.text, v: x.truth, note: x.note }));

  function formatRumor(r: Rumor): string {
    const flag = r.v === "napůl" ? "napůl pravda" : r.v;
    return r.note ? `${r.t} — (${flag}: ${r.note})` : `${r.t} — (${flag})`;
  }

  function genRumor(): GenResult {
    const items = pickN(RUMORS, 3).map(formatRumor);
    return result("rumor", "Klepy z kraje", [{ label: "Co se povídá", items }], "Údaj v závorce je jen pro vypravěče.");
  }

  // ------------------------------------------------------------------ drobnosti

  const TRINKETS = d.s("tables.trinkets");

  function genTrinket(): GenResult {
    return result("trinket", "Drobnosti a nálezy", [{ label: "V kapse / v prachu", items: pickN(TRINKETS, 3) }]);
  }

  const WONDERS = d.s("tables.lootWonders");

  const BANDS: Record<string, Band> = lootBands();

  /** Bronze total → "12 zl 3 st 5 br" (the character sheet's purse: 1 zl = 10 st = 100 br). */
  function coins(br: number): string {
    const t = Math.max(0, Math.round(br));
    const parts: [number, string][] = [
      [Math.floor(t / 100), "zl"],
      [Math.floor((t % 100) / 10), "st"],
      [t % 10, "br"],
    ];
    return parts.filter(([n]) => n).map(([n, u]) => `${n} ${u}`).join(" ") || "0 br";
  }

  function coinLine(count: number, sides: number, mult: number, unit: Band["coins"][number][3]): string {
    const n = dice(count, sides) * mult;
    const f = `${count}d${sides}${mult > 1 ? ` × ${mult}` : ""}`;
    switch (unit) {
      case "br":
        return `${f} bronzových → ${n} br`;
      case "st":
        return `${f} stříbrných → ${coins(n * 10)}`;
      case "zl":
        return `${f} zlatých → ${n} zl`;
      case "hrivna":
        return `${f} hřiven stříbra (prutů) → ${n} ${plural(n, "hřivna", "hřivny", "hřiven")} (= ${n * 6} zl)`;
    }
  }

  /** Valuables are priced in groše; the treasure counts 1 gr. ≈ 1 st. */
  const valText = (v: Valuable) => `${v.t} (≈ ${coins(rollRange(v.min, v.max) * 10)})`;

  function genLoot(option?: string): GenResult {
    const id = option && BANDS[option] ? option : "nd0-4";
    const band = BANDS[id] ?? Object.values(BANDS)[0];
    const coinLines = band.coins.map(([c, s, m, u]) => coinLine(c, s, m, u));
    const vals = pickN(band.vals, rollRange(band.valCount[0], band.valCount[1])).map(valText);
    if (band.extra.length && chance(0.5)) vals.push(valText(pick(band.extra)));
    const lines: GenLine[] = [
      { label: "Mince", items: coinLines },
      { label: "Cennosti", items: vals },
    ];
    if (chance(band.wonder)) lines.push({ label: "Něco zvláštního", text: pick(WONDERS), tone: "info" });
    lines.push({ label: "Poznámka", text: "1 zl = 10 st = 100 br, hřivna stříbra = 6 zl. Herní zjednodušení, stejné jako v deníku postavy." });
    return result("loot", `Kořist — ${band.label}`, lines);
  }

  const TERRAINS: Record<string, { label: string; groups: Who[][]; doing: string[] }> = terrains();

  const DOING_GENERIC = d.s("tables.encounterDoingGeneric");

  const TWISTS = d.s("tables.encounterTwists");

  function genEncounter(option?: string): GenResult {
    const id = option && TERRAINS[option] ? option : "les";
    const t = TERRAINS[id] ?? Object.values(TERRAINS)[0];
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

  const SEASONS: Record<string, { label: string; w: Weather[]; wind: string[]; saying: string[] }> = seasons();

  function genWeather(option?: string): GenResult {
    const id = option && SEASONS[option] ? option : "jaro";
    const s = SEASONS[id] ?? Object.values(SEASONS)[0];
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

  const PATRONS: { o: string; g?: G; t: string }[] = d.r<{ origin: string; gender?: G; text: string }>("tables.questPatrons", { origin: "poddani", text: "—" }).map((p) => ({ o: p.origin, g: p.gender, t: p.text }));

  const TASKS: { title: string; t: string }[] = d.r<{ title: string; text: string }>("tables.questTasks", { title: "—", text: "—" }).map((x) => ({ title: x.title, t: x.text }));

  const COMPLICATIONS = d.s("tables.questComplications");

  const REWARDS = d.s("tables.questRewards");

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

  const ROOMS: Record<string, RoomKind> = rooms();

  function genRoom(option?: string): GenResult {
    const id = option && ROOMS[option] ? option : "hrad";
    const r = ROOMS[id] ?? Object.values(ROOMS)[0];
    const lines: GenLine[] = [
      { label: "Vidíte", text: pick(r.see) },
      { label: "Slyšíte", text: pick(r.hear) },
      { label: "Cítíte", text: pick(r.smell) },
    ];
    if (chance(0.75)) lines.push({ label: "Zvláštnost", text: pick(r.odd), tone: "warning" });
    return result("room", `Popis místa — ${r.label}`, lines);
  }

  // ------------------------------------------------------------------ export

  const bohemiaGenerators: GeneratorDef[] = [
    { kind: "names", title: "Jména", description: "Deset jmen napříč stavy a původem.", run: genNames },
    { kind: "tavern", title: "Krčma", description: "Krčma, krčmář, specialita, hosté a klep.", run: genTavern },
    {
      kind: "shop",
      title: "Krám a řemeslník",
      description: "Mistr, cech, zboží s cenami a zvláštnost.",
      option: { label: "Druh", values: SHOP_KINDS.map((k) => ({ id: k.id, label: k.label })) },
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

  return bohemiaGenerators;
}
