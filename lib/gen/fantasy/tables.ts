/**
 * Logic only — the content lives in the JSON files under public/gen/fantasy/ (see public/gen/README.md).
 * Fantasy quick tables (English). All entries are original wording; prices and stat references
 * are loose approximations in the spirit of the 5e SRD.
 */
import { cap, chance, dice, pick, pickN, pickWeighted, rollRange, uid } from "@/lib/gen/random";
import { pickFor, resolveText } from "@/lib/gen/text";
import { type FantasyShopKind, type GenKind, type GenLine, type GenResult, type GeneratorDef, type Gender, type NpcPack } from "@/lib/gen/types";
import { type GenData, groupBy, nonEmpty } from "../data";
import type { FantasyNames } from "./names";

// ------------------------------------------------------------------ rumors

type Truth = "true" | "false" | "half-true";

interface CoinRoll {
  count: number;
  sides: number;
  mult: number;
  unit: string;
}

/** Built from the JSON tables in public/gen/fantasy/ (see lib/gen/data.ts). */
export function createFantasyGenerators(d: GenData, names: FantasyNames, pack: NpcPack): GeneratorDef[] {
  const { fantasyName, shopName, tavernName, townName } = names;
  const SHOP_KINDS = d.r<{ id: string; label: string; ownerJob: string }>("tables.shopKinds", { id: "general", label: "General store", ownerJob: "shopkeeper" });
  const LOOT_BANDS = d.r<{ id: string; label: string; magicChance: number }>("tables.lootBands", { id: "cr0-4", label: "CR 0–4", magicChance: 0 });

  const result = (kind: GenKind, title: string, lines: GenLine[], subtitle?: string): GenResult => ({
    id: uid(),
    kind,
    setting: "fantasy",
    title,
    ...(subtitle ? { subtitle } : {}),
    lines,
  });

  const randomOrigin = () => pickWeighted(pack.origins.map((o) => [o, o.weight] as const));
  const fillText = (t: string, gender: Gender = "n") => resolveText(t, { gender, fillers: pack.fillers });

  /** "Name (ancestry), mannerism" */
  function miniNpc(occupation?: string): { name: string; line: string } {
    const o = randomOrigin();
    const g = pick(o.genders);
    const name = fantasyName(o.id, g);
    const trait = fillText(pickFor(pack.mannerism, g), g).toLowerCase();
    const voice = fillText(pickFor(pack.voice, g), g).toLowerCase();
    return {
      name,
      line: `${name} — ${o.label.toLowerCase()}${occupation ? ` ${occupation}` : ""}; ${trait}; voice: ${voice}.`,
    };
  }

  const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

  // ------------------------------------------------------------------ names

  function namesGen(): GenResult {
    const items = Array.from({ length: 10 }, () => {
      const o = randomOrigin();
      const g = pick(o.genders);
      const occ = pick(pack.occupations).name;
      return `${fantasyName(o.id, g)} — ${o.label.toLowerCase()}, ${occ}`;
    });
    return result("names", "Names", [{ items }], "10 random NPC names");
  }
  const RUMORS: [string, Truth][] = d.r<{ text: string; truth: Truth }>("tables.rumors", { text: "—", truth: "half-true" }).map((x) => [x.text, x.truth] as [string, Truth]);

  function rumorGen(): GenResult {
    const items = pickN(RUMORS, 3).map(([t, truth]) => `${fillText(t)} — (${truth})`);
    return result("rumor", "Rumors", [{ items }], "What the locals are whispering");
  }

  // ------------------------------------------------------------------ trinkets

  const TRINKETS: string[] = d.s("tables.trinkets");

  function trinketGen(): GenResult {
    return result("trinket", "Trinkets", [{ items: pickN(TRINKETS, 3) }], "Odd things in pockets and drawers");
  }

  // ------------------------------------------------------------------ tavern

  const ATMOSPHERE = d.s("tables.tavernAtmosphere");

  const DISHES: [string, string][] = d.r<{ text: string; price: string }>("tables.tavernDishes", { text: "—", price: "—" }).map((x) => [x.text, x.price] as [string, string]);
  const DRINKS: [string, string][] = d.r<{ text: string; price: string }>("tables.tavernDrinks", { text: "—", price: "—" }).map((x) => [x.text, x.price] as [string, string]);
  const PATRONS = d.s("tables.tavernPatrons");

  function tavernGen(): GenResult {
    const name = tavernName();
    const owner = miniNpc("innkeeper");
    const [dish, dishPrice] = pick(DISHES);
    const [drink, drinkPrice] = pick(DRINKS);
    const [rumor, truth] = pick(RUMORS);
    const room = pick(d.s("tables.tavernLodging"));
    return result(
      "tavern",
      name,
      [
        { label: "Atmosphere", text: pick(ATMOSPHERE) },
        { label: "Owner", text: owner.line },
        { label: "Signature dish", text: `${dish} — ${dishPrice}` },
        { label: "Signature drink", text: `${drink} — ${drinkPrice}` },
        { label: "Lodging", text: room },
        { label: "Patrons", items: pickN(PATRONS, 3).map(cap) },
        { label: "Rumor", text: `${fillText(rumor)} (${truth})`, tone: "info" },
      ],
      `Tavern in ${townName()}`,
    );
  }

  // ------------------------------------------------------------------ shop

  const SHOP_LABELS: Record<FantasyShopKind, string> = Object.fromEntries(SHOP_KINDS.map((k) => [k.id, k.label]));

  const SHOP_OWNER_JOB: Record<FantasyShopKind, string> = Object.fromEntries(SHOP_KINDS.map((k) => [k.id, k.ownerJob]));

  const WARES: Record<FantasyShopKind, string[]> = groupBy(d.r<{ kind: string; text: string }>("tables.shopWares"), (x) => x.kind, (x) => x.text);

  const SHOP_QUIRKS = d.s("tables.shopQuirks");

  function shopGen(option?: string): GenResult {
    const kind: FantasyShopKind = SHOP_KINDS.some((k) => k.id === option) ? option! : pick(SHOP_KINDS).id;
    const owner = miniNpc(SHOP_OWNER_JOB[kind]);
    const items = pickN(WARES[kind] ?? [], rollRange(5, 8));
    return result(
      "shop",
      shopName(kind),
      [
        { label: "Owner", text: owner.line },
        { label: "Wares", items },
        { label: "Quirk", text: pick(SHOP_QUIRKS), tone: "note" },
      ],
      `${SHOP_LABELS[kind]} in ${townName()}`,
    );
  }

  // ------------------------------------------------------------------ loot

  const BANDS = LOOT_BANDS.map((b) => ({ id: b.id, label: b.label }));
  const COINS: Record<string, CoinRoll[]> = groupBy(d.r<CoinRoll & { band: string }>("tables.lootCoins"), (x) => x.band, (x) => ({ count: x.count, sides: x.sides, mult: x.mult, unit: x.unit }));

  const GEMS: Record<number, string[]> = groupBy(d.r<{ value: number; text: string }>("tables.lootGems"), (x) => x.value, (x) => x.text);

  const ART: Record<number, string[]> = groupBy(d.r<{ value: number; text: string }>("tables.lootArt"), (x) => x.value, (x) => x.text);

  const MAGIC: Record<string, { chance: number; items: string[] }> = Object.fromEntries(LOOT_BANDS.map((b) => [b.id, { chance: b.magicChance, items: d.r<{ band: string; text: string }>("tables.lootMagic").filter((x) => x.band === b.id).map((x) => x.text) }]));

  const GEM_TIERS: Record<string, { value: number; count: [number, number] }[]> = groupBy(d.r<{ band: string; value: number; min: number; max: number }>("tables.lootGemTiers"), (x) => x.band, (x) => ({ value: x.value, count: [x.min, x.max] as [number, number] }));
  const ART_TIERS: Record<string, number[]> = groupBy(d.r<{ band: string; value: number }>("tables.lootArtTiers"), (x) => x.band, (x) => x.value);

  function lootGen(option?: string): GenResult {
    const band = BANDS.find((b) => b.id === option) ?? pick(BANDS);
    const coinLines = pickN(COINS[band.id] ?? [], 2).map((c) => {
      const amount = dice(c.count, c.sides) * c.mult;
      return `${c.count}d${c.sides}${c.mult > 1 ? ` × ${c.mult}` : ""} ${c.unit} → ${amount.toLocaleString("en")} ${c.unit}`;
    });
    const lines: GenLine[] = [{ label: "Coins", items: coinLines }];

    const valuables: string[] = [];
    const gemTiers = GEM_TIERS[band.id];
    if (chance(0.7) && gemTiers?.length) {
      const tier = pick(gemTiers);
      const n = rollRange(tier.count[0], tier.count[1]);
      const names = Array.from({ length: n }, () => pick(nonEmpty(GEMS[tier.value])));
      valuables.push(`${n} ${plural(n, "gem", "gems")} (${tier.value} gp each): ${names.join(", ")}`);
    }
    const artTiers = ART_TIERS[band.id];
    if (chance(0.5) && artTiers?.length) {
      const value = pick(artTiers);
      valuables.push(`Art object (${value} gp): ${pick(nonEmpty(ART[value]))}`);
    }
    if (valuables.length) lines.push({ label: "Valuables", items: valuables });

    const magic = MAGIC[band.id] ?? { chance: 0, items: [] };
    if (chance(magic.chance)) lines.push({ label: "Magic item", text: pick(nonEmpty(magic.items)), tone: "info" });
    else lines.push({ label: "Magic item", text: "None this time." });

    lines.push({ label: "Container", text: pick(d.s("tables.lootContainers")) });
    return result("loot", `Treasure (${band.label})`, lines, "Roll or use the rolled amounts");
  }

  // ------------------------------------------------------------------ encounters

  const TERRAINS = d.r<{ id: string; label: string }>("tables.encounterTerrains", { id: "forest", label: "—" });

  const GROUPS: Record<string, string[]> = d.lists("tables.encounterGroups");

  const ACTIVITIES = d.s("tables.encounterActivities");

  const TWISTS = d.s("tables.encounterTwists");

  function encounterGen(option?: string): GenResult {
    const terrain = TERRAINS.find((t) => t.id === option) ?? pick(TERRAINS);
    return result(
      "encounter",
      `${terrain.label} encounter`,
      [
        { label: "Creatures", text: pick(nonEmpty(GROUPS[terrain.id])) },
        { label: "Doing", text: cap(pick(ACTIVITIES)) },
        { label: "Distance", text: `${dice(2, 6) * 10} ft.` },
        { label: "Twist", text: pick(TWISTS), tone: "warning" },
      ],
      "Count dice are tappable",
    );
  }

  // ------------------------------------------------------------------ weather

  const SEASONS = d.r<{ id: string; label: string }>("tables.weatherSeasons", { id: "spring", label: "—" });

  const WEATHER: Record<string, [string, string][]> = groupBy(d.r<{ season: string; text: string; note: string }>("tables.weather"), (x) => x.season, (x) => [x.text, x.note] as [string, string]);

  const TEMPS: Record<string, string[]> = d.lists("tables.weatherTemps");
  const WINDS = d.s("tables.weatherWinds");

  function weatherGen(option?: string): GenResult {
    const s = SEASONS.find((x) => x.id === option) ?? pick(SEASONS);
    const [w, note] = pick(WEATHER[s.id] ?? [["—", "—"]]);
    return result(
      "weather",
      `${s.label} weather`,
      [
        { label: "Weather", text: w },
        { label: "Temperature", text: cap(pick(nonEmpty(TEMPS[s.id]))) },
        { label: "Wind", text: cap(pick(WINDS)) },
        { label: "Effect", text: note, tone: "note" },
        { label: "Tomorrow", text: pick(d.s("tables.weatherTomorrow")) },
      ],
      "Mechanical notes are suggestions",
    );
  }

  // ------------------------------------------------------------------ quest

  const PATRONS_Q = d.s("tables.questPatrons");
  const TASKS = d.s("tables.questTasks");
  const COMPLICATIONS = d.s("tables.questComplications");
  const REWARDS = d.s("tables.questRewards");
  const QUEST_A = d.l("tables.questNames", "a");
  const QUEST_B = d.l("tables.questNames", "b");

  function questGen(): GenResult {
    const gold = String(rollRange(5, 40) * 10);
    const f = (t: string) => resolveText(t, { gender: "n", vars: { gold }, fillers: pack.fillers });
    return result(
      "quest",
      `The ${pick(QUEST_A)} ${pick(QUEST_B)}`,
      [
        { label: "Patron", text: cap(f(pick(PATRONS_Q))) },
        { label: "Task", text: cap(f(pick(TASKS))) },
        { label: "Complication", text: f(pick(COMPLICATIONS)), tone: "warning" },
        { label: "Reward", text: cap(f(pick(REWARDS))) },
      ],
      "Quest hook",
    );
  }

  // ------------------------------------------------------------------ room dressing

  const ROOM_KINDS = d.r<{ id: string; label: string }>("tables.roomKinds", { id: "dungeon", label: "—" });

  const SOUNDS = d.s("tables.roomSounds");
  const SMELLS = d.s("tables.roomSmells");

  const ROOM: Record<string, { sights: string[]; features: string[]; hazards: string[] }> = Object.fromEntries(ROOM_KINDS.map((r) => [r.id, { sights: d.l("tables.roomDetails", `${r.id}.sights`), features: d.l("tables.roomDetails", `${r.id}.features`), hazards: d.lOpt("tables.roomDetails", `${r.id}.hazards`) }]));

  function roomGen(option?: string): GenResult {
    const k = ROOM_KINDS.find((x) => x.id === option) ?? ROOM_KINDS[0];
    const r = ROOM[k.id];
    const lines: GenLine[] = [
      { label: "Sight", text: fillText(pick(r.sights)) },
      { label: "Sound", text: pick(SOUNDS) },
      { label: "Smell", text: pick(SMELLS) },
      { label: "Feature", text: fillText(pick(r.features)) },
    ];
    if (chance(0.45)) lines.push({ label: "Hazard", text: pick(nonEmpty(r.hazards)), tone: "danger" });
    return result("room", `${k.label} room`, lines, "Room dressing");
  }

  // ------------------------------------------------------------------ registry

  const fantasyGenerators: GeneratorDef[] = [
    { kind: "names", title: "Names", description: "10 random names with ancestry and trade.", run: namesGen },
    { kind: "tavern", title: "Tavern", description: "Name, mood, owner, food & drink, patrons, a rumor.", run: tavernGen },
    {
      kind: "shop",
      title: "Shop",
      description: "Shop name, owner, wares with prices, a quirk.",
      option: { label: "Kind", values: SHOP_KINDS.map((k) => ({ id: k.id, label: k.label })) },
      run: shopGen,
    },
    { kind: "rumor", title: "Rumors", description: "Three rumors, marked true or false.", run: rumorGen },
    { kind: "trinket", title: "Trinkets", description: "Three odd little items.", run: trinketGen },
    { kind: "loot", title: "Loot", description: "Coins, gems, art and maybe a magic item.", option: { label: "Challenge", values: BANDS }, run: lootGen },
    { kind: "encounter", title: "Encounter", description: "Creatures, what they're doing and a twist.", option: { label: "Terrain", values: TERRAINS }, run: encounterGen },
    { kind: "weather", title: "Weather", description: "Today's weather with a mechanical note.", option: { label: "Season", values: SEASONS }, run: weatherGen },
    { kind: "quest", title: "Quest hook", description: "Patron, task, complication and reward.", run: questGen },
    { kind: "room", title: "Room dressing", description: "Sight, sound, smell, feature and maybe a hazard.", option: { label: "Place", values: ROOM_KINDS }, run: roomGen },
  ];

  return fantasyGenerators;
}
