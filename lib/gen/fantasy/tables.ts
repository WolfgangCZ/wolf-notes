/**
 * Fantasy quick tables (English). All entries are original wording; prices and stat references
 * are loose approximations in the spirit of the 5e SRD.
 */
import { cap, chance, dice, pick, pickN, pickWeighted, rollRange, uid } from "@/lib/gen/random";
import { pickFor, resolveText } from "@/lib/gen/text";
import { FANTASY_SHOP_KINDS, type FantasyShopKind, type GenKind, type GenLine, type GenResult, type GeneratorDef, type Gender } from "@/lib/gen/types";
import { fantasyName, shopName, tavernName, townName } from "./names";
import { fantasyNpcPack as pack } from "./npc-data";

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

// ------------------------------------------------------------------ rumors

type Truth = "true" | "false" | "half-true";
const RUMORS: [string, Truth][] = [
  ["The miller's new wife is a witch — the flour has been glowing at night.", "false"],
  ["A dragon was seen circling the Grey Hills three nights ago.", "half-true"],
  ["{faction} is hiring swords for a job nobody will talk about.", "true"],
  ["The old well behind the temple leads to a smugglers' tunnel.", "true"],
  ["The Duke is dying and his heirs are already sharpening knives.", "half-true"],
  ["Someone has been digging up graves outside {place}, but nothing is missing.", "true"],
  ["A merchant pays double for wolf pelts — but only black ones.", "true"],
  ["The lighthouse keeper hasn't been seen in a month; the light still burns.", "true"],
  ["{rival} cheats at cards using a marked deck from the capital.", "half-true"],
  ["Goblins have learned to ride giant boars and are raiding farms.", "false"],
  ["A treasure ship sank off the coast and its gold washes up after storms.", "half-true"],
  ["The town's founder is buried with a crown under the market square.", "false"],
  ["The bridge troll was paid off by the toll collectors to stay away.", "true"],
  ["A child in {place} speaks in a dead language while asleep.", "true"],
  ["The priest of {deity} hasn't cast a shadow since spring.", "half-true"],
  ["Ale prices are going up because the brewers' guild is being blackmailed.", "true"],
  ["An elf wizard is buying every mirror in town.", "true"],
  ["{creature} have been seen near {place} — closer every night.", "true"],
  ["The baron's missing daughter ran off with a traveling bard.", "half-true"],
  ["A hidden door in the library opens only on the solstice.", "false"],
  ["Iron coins from the mint are cursed; spend them quickly.", "false"],
  ["The ferryman refuses to cross after dark since he saw lights under the water.", "true"],
  ["Someone poisoned the horses at the coaching inn.", "true"],
  ["A famous adventurer is hiding in town under a false name.", "true"],
  ["The forest has started moving — the edge is closer to the farms each week.", "half-true"],
  ["The thieves' guild has a new master, and nobody knows who.", "true"],
  ["Silver is being smuggled out of the mines inside hollowed turnips.", "true"],
  ["The bell tower rings by itself at midnight, once a week.", "half-true"],
  ["Wolves have learned to open gates — someone must be training them.", "false"],
  ["A strange comet means the end of the old king's line.", "false"],
  ["{item} was stolen from the temple and sold in the lower market.", "true"],
  ["The innkeeper waters the ale, but the stew is honestly the best for miles.", "true"],
  ["A sea hag has been bargaining with fishermen's wives.", "half-true"],
  ["The magistrate's seal was forged on dozens of land deeds.", "true"],
  ["A hermit in the hills can cure any disease — for a price.", "half-true"],
  ["The fog that rolls in from the marsh makes people forget their names.", "half-true"],
  ["The new tax collector is a disguised devil.", "false"],
  ["Mercenaries are gathering at the border; war is coming by harvest.", "half-true"],
  ["The cheese from {place} gives people prophetic dreams.", "false"],
  ["A ghost ship docks at the old pier every new moon.", "true"],
  ["The guild of cartographers is hiding the location of a whole valley.", "true"],
  ["An owlbear cub was sold to a noble as a pet; its mother is looking for it.", "true"],
  ["The town's water tastes of copper because something died in the reservoir.", "half-true"],
  ["A circus arrived, and since then three children have gone missing.", "half-true"],
  ["Whoever drinks from the shrine spring at dawn won't age for a year.", "false"],
  ["The city watch captain takes bribes in the form of rare teas.", "true"],
  ["An ancient golem was unearthed in the quarry and nobody dares move it.", "true"],
  ["The old battlefield sings on windy nights.", "half-true"],
];

function rumorGen(): GenResult {
  const items = pickN(RUMORS, 3).map(([t, truth]) => `${fillText(t)} — (${truth})`);
  return result("rumor", "Rumors", [{ items }], "What the locals are whispering");
}

// ------------------------------------------------------------------ trinkets

const TRINKETS: string[] = [
  "A glass eye that slowly rolls to look at whoever holds it",
  "A child's wooden sword with a name carved in an unknown script",
  "A tiny brass key on a chain of braided hair",
  "A tin whistle that only plays a single sad note",
  "A pressed flower that never wilts",
  "A dice set where every die shows only sixes",
  "A locket containing a portrait of you, slightly older",
  "A thimble engraved with a coat of arms nobody recognizes",
  "A pouch of teeth, each one labeled with a date",
  "A snow globe containing a miniature castle under siege",
  "A wax seal stamp in the shape of a closed eye",
  "A single silver spur, still warm",
  "A clay figurine of a frog wearing a crown",
  "A spoon bent into a perfect spiral",
  "A feather that falls upward when dropped",
  "A deck of cards missing all the queens",
  "A broken compass that points toward the nearest graveyard",
  "A wooden puzzle box that has no visible seams",
  "A letter of apology, never sent, addressed to a dragon",
  "A small bell with no clapper that rings anyway at dusk",
  "A pair of spectacles with smoky quartz lenses",
  "A jar of buttons from a hundred different coats",
  "A copper coin with a hole punched through a king's face",
  "A doll's shoe made of real leather and tiny nails",
  "A crystal vial holding a single tear",
  "A ribbon that changes color with the weather",
  "A stone with a hole in it, said to show spirits when looked through",
  "A scrap of sail painted with a star chart",
  "A wedding ring inscribed 'Never again'",
  "A rusted iron nail from a famous ship",
  "A small mirror that reflects the room as it was yesterday",
  "A chess piece carved from bone — the black queen",
  "A sketchbook full of drawings of doors",
  "A tiny cage holding a cricket made of brass",
  "A walnut shell containing a folded map of a town that doesn't exist",
  "A lock of hair tied with a blue ribbon",
  "A hand-written recipe for a soup that tastes like nostalgia",
  "An hourglass filled with black sand that runs sideways",
  "A wolf's fang on a leather cord",
  "A miniature portrait of a goblin in noble finery",
  "A cork from a bottle of wine older than the kingdom",
  "A copper bracelet that leaves no green mark",
  "A scroll case containing nothing but a single eyelash",
  "A tarnished medal for 'Bravery in Retreat'",
  "A candle stub that smells of the sea when lit",
  "A pebble that is always slightly cold",
  "A list of names, all crossed out except one",
  "A knitted mitten for a hand with six fingers",
  "A ceramic mask of a smiling moon",
  "A tiny book of poems, every one about cheese",
  "A whetstone worn into the shape of a crescent",
  "A deed to one square foot of land in the capital",
  "A dried seahorse wrapped in silk",
  "A small wooden horse that rocks by itself when no one watches",
  "A key carved from a single piece of amber",
  "A beetle trapped in a glass marble",
  "A love letter signed by three different people",
  "A pewter mug with a frog sculpted at the bottom",
  "A ticket to a theater performance fifty years ago",
  "An arrowhead made of black glass",
  "A wooden spoon that has been gnawed by something large",
  "A silk handkerchief embroidered with a stranger's initials",
  "A tin soldier with its face painted over",
  "A chunk of meteorite that hums near metal",
  "A brass button bearing the crest of a disbanded regiment",
  "A strand of pearls with one black pearl in the middle",
];

function trinketGen(): GenResult {
  return result("trinket", "Trinkets", [{ items: pickN(TRINKETS, 3) }], "Odd things in pockets and drawers");
}

// ------------------------------------------------------------------ tavern

const ATMOSPHERE = [
  "Low beams, smoky fireplace and a dog asleep in front of it",
  "Rowdy and loud — a wedding party has taken over half the room",
  "Quiet and dim; regulars glare at newcomers",
  "Clean, bright and a little too expensive",
  "A former chapel; pews serve as benches",
  "Sea shanties, spilled ale and a parrot that swears",
  "Half-flooded cellar bar reached by a ladder",
  "Packed with off-duty guards playing dice",
  "Elegant: velvet curtains, a harpist and suspicious nobles",
  "Built around an enormous old oak growing through the roof",
  "Tiny and cramped, everyone shares a single long table",
  "Run-down but warm, with a mural of a forgotten battle",
  "A floating barge-tavern moored on the river",
  "Hunting trophies on every wall, some still twitching",
];

const DISHES: [string, string][] = [
  ["Mutton stew with barley and black bread", "4 cp"],
  ["Roast boar with honey-glazed turnips", "6 sp"],
  ["Eel pie with too much pepper", "8 cp"],
  ["Mushroom and leek pottage", "3 cp"],
  ["Smoked trout on rye", "5 cp"],
  ["Venison sausages with mustard", "1 sp"],
  ["Cheese wheel slices with pickled onions", "4 cp"],
  ["Spiced lentil soup from the southern road", "3 cp"],
  ["Whole roast chicken stuffed with apples", "8 sp"],
  ["Dwarven stone-baked flatbread with lard", "2 cp"],
  ["Crab boil with garlic butter", "5 sp"],
  ["Halfling seven-layer pie", "1 sp"],
];
const DRINKS: [string, string][] = [
  ["Dark ale brewed in the cellar", "4 cp per mug"],
  ["Golden mead with a hint of clove", "5 cp per mug"],
  ["Sour cider from the local orchard", "2 cp per mug"],
  ["Dwarven firewater (CON save DC 12 or poisoned for 1 hour)", "2 sp per shot"],
  ["Elven moonwine, pale and floral", "1 gp per glass"],
  ["Spiced mulled wine", "3 sp per jug"],
  ["Goat's milk punch with rum", "1 sp per cup"],
  ["Bitter herbal tea 'for the nerves'", "1 cp per cup"],
  ["Black stout thick enough to stand a spoon in", "6 cp per mug"],
  ["Imported brandy from the capital", "5 sp per glass"],
];
const PATRONS = [
  "a tired caravan guard nursing a broken wrist",
  "two farmers arguing loudly about a boundary stone",
  "a hooded figure who pays in old coins",
  "a bard tuning a lute with one missing string",
  "a merchant counting coins with a nervous eye on the door",
  "a dwarf asleep face-down in a stew bowl",
  "three off-duty soldiers singing badly",
  "a young noble slumming it in borrowed clothes",
  "an old fisherman who tells everyone about the one that got away",
  "a gnome tinkerer with a smoking contraption on the table",
  "a pilgrim who keeps praying over each mug",
  "a half-orc arm-wrestling champion taking all comers",
  "a priestess drinking alone, very determinedly",
  "a fortune teller reading tea leaves for coppers",
  "a nervous scholar with a map rolled under one arm",
  "a pair of newlyweds, already quarreling",
  "a bounty hunter studying a wanted poster",
  "a mud-spattered messenger asleep in the corner",
  "a retired adventurer with one leg, generous with advice",
  "a cat that clearly owns the place",
];

function tavernGen(): GenResult {
  const name = tavernName();
  const owner = miniNpc("innkeeper");
  const [dish, dishPrice] = pick(DISHES);
  const [drink, drinkPrice] = pick(DRINKS);
  const [rumor, truth] = pick(RUMORS);
  const room = pick(["2 sp a night (common room)", "5 sp a night (private room)", "1 gp a night (room with a view and a lock)", "8 cp a night (hay in the loft)"]);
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

const SHOP_LABELS: Record<FantasyShopKind, string> = {
  general: "General store",
  smith: "Blacksmith",
  alchemist: "Alchemist",
  magic: "Magic shop",
  tailor: "Tailor",
  books: "Bookseller",
  fletcher: "Bowyer & fletcher",
  jeweler: "Jeweler",
  stable: "Stable",
  curio: "Curio shop",
};

const SHOP_OWNER_JOB: Record<FantasyShopKind, string> = {
  general: "shopkeeper",
  smith: "blacksmith",
  alchemist: "alchemist",
  magic: "enchanter",
  tailor: "tailor",
  books: "bookseller",
  fletcher: "bowyer",
  jeweler: "jeweler",
  stable: "stablemaster",
  curio: "curio dealer",
};

const WARES: Record<FantasyShopKind, string[]> = {
  general: [
    "Hempen rope, 50 ft. — 1 gp",
    "Torch — 1 cp",
    "Bedroll — 1 gp",
    "Rations, 1 day — 5 sp",
    "Waterskin — 2 sp",
    "Tinderbox — 5 sp",
    "Lantern, hooded — 5 gp",
    "Oil flask — 1 sp",
    "Crowbar — 2 gp",
    "Backpack — 2 gp",
    "Chalk, 10 pieces — 1 cp",
    "Iron pot — 2 gp",
    "Soap — 2 cp",
  ],
  smith: [
    "Longsword — 15 gp",
    "Shortsword — 10 gp",
    "Handaxe — 5 gp",
    "Warhammer — 15 gp",
    "Chain shirt — 50 gp",
    "Shield — 10 gp",
    "Horseshoes, set of 4 — 1 gp",
    "Iron spikes, 10 — 1 gp",
    "Greataxe — 30 gp",
    "Mace — 5 gp",
    "Scale mail — 50 gp",
    "Weapon sharpening — 1 sp",
    "Dent repair on armor — 5 sp",
  ],
  alchemist: [
    "Potion of healing (heals 2d4+2) — 50 gp",
    "Antitoxin — 50 gp",
    "Alchemist's fire (1d4 fire per turn) — 50 gp",
    "Acid vial (2d6 acid) — 25 gp",
    "Healer's kit — 5 gp",
    "Smelling salts — 2 sp",
    "Sleeping draught (WIS save DC 12) — 10 gp",
    "Herbal poultice — 1 gp",
    "Perfume, vial — 5 gp",
    "Basic poison, vial (1d4 poison) — 100 gp (under the counter)",
    "Tincture against seasickness — 2 sp",
    "Glowing moss lamp — 3 gp",
  ],
  magic: [
    "Potion of climbing — 75 gp",
    "Spell scroll (cantrip) — 30 gp",
    "Spell scroll (1st level) — 75 gp",
    "+1 ammunition, 5 arrows — 150 gp",
    "Driftglobe — 350 gp",
    "Bag of holding — 500 gp",
    "Cloak of protection — 900 gp",
    "Wand of magic missiles (1d4+1 per dart) — 800 gp",
    "Arcane focus crystal — 10 gp",
    "Component pouch — 25 gp",
    "Everburning candle — 60 gp",
    "Potion of water breathing — 180 gp",
  ],
  tailor: [
    "Common clothes — 5 sp",
    "Traveler's clothes — 2 gp",
    "Fine clothes — 15 gp",
    "Costume — 5 gp",
    "Fur-lined cloak — 4 gp",
    "Silk scarf — 1 gp",
    "Leather gloves — 3 sp",
    "Wide-brimmed hat — 8 sp",
    "Mending a torn coat — 1 sp",
    "Embroidered noble doublet — 25 gp",
    "Oiled rain cape — 1 gp",
  ],
  books: [
    "Blank journal — 2 gp",
    "Ink, 1 ounce bottle — 10 gp",
    "Ink pen — 2 cp",
    "Parchment, 10 sheets — 1 gp",
    "Regional map — 5 gp",
    "Bestiary of the northern woods — 25 gp",
    "Book of children's tales — 3 gp",
    "Treatise on planar geography — 50 gp",
    "Scroll case — 1 gp",
    "Sealing wax — 5 sp",
    "Copy of local laws — 2 gp",
    "Cracked spellbook, half the pages missing — 40 gp",
  ],
  fletcher: [
    "Shortbow — 25 gp",
    "Longbow — 50 gp",
    "Arrows, 20 — 1 gp",
    "Quiver — 1 gp",
    "Light crossbow — 25 gp",
    "Crossbow bolts, 20 — 1 gp",
    "Bowstring, spare — 1 sp",
    "Hunting trap — 5 gp",
    "Sling — 1 sp",
    "Sling bullets, 20 — 4 cp",
    "Whistling arrows, 5 — 5 sp",
  ],
  jeweler: [
    "Silver ring — 10 gp",
    "Gold signet ring, unengraved — 25 gp",
    "Pearl (spell component) — 100 gp",
    "Diamond dust pouch — 50 gp",
    "Garnet earrings — 75 gp",
    "Jade hairpin — 40 gp",
    "Silver holy symbol — 25 gp",
    "Engraving service — 1 gp",
    "Amethyst pendant — 100 gp",
    "Copper bracelet — 2 gp",
    "Jeweler's loupe — 5 gp",
  ],
  stable: [
    "Riding horse — 75 gp",
    "Draft horse — 50 gp",
    "Pony — 30 gp",
    "Mule — 8 gp",
    "Warhorse — 400 gp",
    "Saddle, riding — 10 gp",
    "Saddlebags — 4 gp",
    "Feed, per day — 5 cp",
    "Stabling, per day — 5 sp",
    "Cart — 15 gp",
    "Bit and bridle — 2 gp",
  ],
  curio: [
    "Stuffed two-headed weasel — 3 gp",
    "Bottled fog from a haunted moor — 5 gp",
    "Ship in a bottle — 4 gp",
    "Music box with a dancing skeleton — 8 gp",
    "Mummified hand (probably not cursed) — 15 gp",
    "Crystal ball (cracked, non-magical) — 10 gp",
    "Old helmet with a hole in it — 2 gp",
    "Map of a treasure 'definitely real' — 1 gp",
    "Dragon scale (actually painted fish scale) — 20 gp",
    "Carved bone dice — 5 sp",
    "Hourglass with red sand — 6 gp",
    "Mechanical singing bird — 25 gp",
  ],
};

const SHOP_QUIRKS = [
  "Everything is priced in a foreign currency; conversions are 'creative'.",
  "The owner refuses to sell to anyone who hasn't told a joke first.",
  "A cat sleeps on the most expensive item and bites anyone who reaches for it.",
  "The shop is closed every hour on the hour for a short prayer.",
  "Half the stock is secretly second-hand from dead adventurers.",
  "The owner's apprentice keeps undercutting the prices when the boss isn't looking.",
  "Haggling is considered rude; asking for a discount doubles the price.",
  "There's a back room for 'special customers' — the password changes daily.",
  "The shop is moving tomorrow and everything is 20% off.",
  "A parrot repeats the last price anyone mentioned, loudly.",
  "The owner only accepts payment in coins minted before the current king.",
  "Every purchase comes with a free, unsolicited fortune.",
  "The floor creaks in a pattern — the owner says it's a code.",
  "The owner is in debt to the thieves' guild; a thug lounges by the door.",
  "Items are arranged by color, not by type.",
  "A suit of armor in the corner occasionally turns its head.",
];

function shopGen(option?: string): GenResult {
  const kind = (FANTASY_SHOP_KINDS as readonly string[]).includes(option ?? "") ? (option as FantasyShopKind) : pick(FANTASY_SHOP_KINDS);
  const owner = miniNpc(SHOP_OWNER_JOB[kind]);
  const items = pickN(WARES[kind], rollRange(5, 8));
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

const BANDS = [
  { id: "cr0-4", label: "CR 0–4" },
  { id: "cr5-10", label: "CR 5–10" },
  { id: "cr11-16", label: "CR 11–16" },
  { id: "cr17+", label: "CR 17+" },
];

interface CoinRoll {
  count: number;
  sides: number;
  mult: number;
  unit: string;
}
const COINS: Record<string, CoinRoll[]> = {
  "cr0-4": [
    { count: 5, sides: 6, mult: 1, unit: "cp" },
    { count: 4, sides: 6, mult: 1, unit: "sp" },
    { count: 3, sides: 6, mult: 1, unit: "gp" },
  ],
  "cr5-10": [
    { count: 4, sides: 6, mult: 100, unit: "cp" },
    { count: 6, sides: 6, mult: 10, unit: "sp" },
    { count: 3, sides: 6, mult: 10, unit: "gp" },
  ],
  "cr11-16": [
    { count: 4, sides: 6, mult: 100, unit: "sp" },
    { count: 2, sides: 6, mult: 100, unit: "gp" },
    { count: 1, sides: 6, mult: 10, unit: "pp" },
  ],
  "cr17+": [
    { count: 8, sides: 6, mult: 100, unit: "gp" },
    { count: 2, sides: 6, mult: 100, unit: "pp" },
    { count: 6, sides: 6, mult: 1000, unit: "gp" },
  ],
};

const GEMS: Record<number, string[]> = {
  10: ["a chip of blue quartz", "a banded agate pebble", "a polished bit of obsidian", "a hematite bead", "a speckled azurite"],
  50: ["a blood-red carnelian", "a milky moonstone", "a striped onyx", "a green bloodstone", "a smoky zircon"],
  100: ["a honey-colored amber with a fly inside", "a deep purple amethyst", "a rose-pink pearl", "a carved jade disc", "a cut garnet"],
  500: ["an aquamarine the color of shallow sea", "a black pearl", "a golden topaz", "a color-shifting alexandrite"],
  1000: ["an emerald with a hairline flaw", "a fire opal that seems to flicker", "a cornflower-blue sapphire", "a star ruby"],
  5000: ["a flawless diamond the size of a thumbnail", "a black sapphire with a white star", "a blood ruby set in old gold"],
};

const ART: Record<number, string[]> = {
  25: ["a silver hair comb shaped like a heron", "a carved bone flute", "a small brass icon of a saint", "a painted wooden mask", "an embroidered silk purse"],
  250: ["a gold bracelet set with river pearls", "a bronze statuette of a rearing horse", "a silver chalice with vine engravings", "a tapestry of a hunting scene", "a jeweled dagger sheath (no dagger)"],
  750: ["a gilded music box playing a court dance", "a silver crown fit for a minor lord", "an obsidian chess set with gold inlay", "a portrait of a forgotten queen in a gilt frame"],
  2500: ["a gold ceremonial mask with sapphire eyes", "a dragon-shaped censer of platinum", "a jeweled reliquary holding a saint's finger bone"],
  7500: ["a crown of the old empire, set with rubies", "a platinum orrery with gem planets", "a solid gold idol of a forgotten god"],
};

const MAGIC: Record<string, { chance: number; items: string[] }> = {
  "cr0-4": { chance: 0.3, items: ["Potion of healing (2d4+2)", "Potion of climbing", "Spell scroll (cantrip)", "+1 ammunition (10)", "Driftglobe", "Potion of animal friendship"] },
  "cr5-10": { chance: 0.5, items: ["Potion of greater healing (4d4+4)", "+1 weapon", "Bag of holding", "Cloak of protection", "Boots of elvenkind", "Wand of magic missiles", "+1 shield", "Gloves of thievery"] },
  "cr11-16": { chance: 0.65, items: ["Potion of superior healing (8d4+8)", "+2 weapon", "Ring of protection", "Flame tongue", "Cloak of displacement", "+1 armor", "Wand of fireballs", "Boots of speed"] },
  "cr17+": { chance: 0.8, items: ["Potion of supreme healing (10d4+20)", "+3 weapon", "Ring of spell storing", "Staff of power", "Belt of giant strength", "+2 armor", "Cloak of invisibility", "Manual of bodily health"] },
};

const GEM_TIERS: Record<string, { value: number; count: [number, number] }[]> = {
  "cr0-4": [{ value: 10, count: [1, 4] }, { value: 50, count: [1, 2] }],
  "cr5-10": [{ value: 50, count: [1, 6] }, { value: 100, count: [1, 4] }],
  "cr11-16": [{ value: 500, count: [1, 4] }, { value: 1000, count: [1, 3] }],
  "cr17+": [{ value: 1000, count: [1, 6] }, { value: 5000, count: [1, 3] }],
};
const ART_TIERS: Record<string, number[]> = {
  "cr0-4": [25],
  "cr5-10": [25, 250],
  "cr11-16": [250, 750],
  "cr17+": [2500, 7500],
};

function lootGen(option?: string): GenResult {
  const band = BANDS.find((b) => b.id === option) ?? pick(BANDS);
  const coinLines = pickN(COINS[band.id], 2).map((c) => {
    const amount = dice(c.count, c.sides) * c.mult;
    return `${c.count}d${c.sides}${c.mult > 1 ? ` × ${c.mult}` : ""} ${c.unit} → ${amount.toLocaleString("en")} ${c.unit}`;
  });
  const lines: GenLine[] = [{ label: "Coins", items: coinLines }];

  const valuables: string[] = [];
  if (chance(0.7)) {
    const tier = pick(GEM_TIERS[band.id]);
    const n = rollRange(tier.count[0], tier.count[1]);
    const names = Array.from({ length: n }, () => pick(GEMS[tier.value]));
    valuables.push(`${n} ${plural(n, "gem", "gems")} (${tier.value} gp each): ${names.join(", ")}`);
  }
  if (chance(0.5)) {
    const value = pick(ART_TIERS[band.id]);
    valuables.push(`Art object (${value} gp): ${pick(ART[value])}`);
  }
  if (valuables.length) lines.push({ label: "Valuables", items: valuables });

  const magic = MAGIC[band.id];
  if (chance(magic.chance)) lines.push({ label: "Magic item", text: pick(magic.items), tone: "info" });
  else lines.push({ label: "Magic item", text: "None this time." });

  lines.push({ label: "Container", text: pick(["a moldy leather sack", "an iron-banded chest (locked, DC 15)", "a hollow in a rotten log", "a skull used as a bowl", "a waterproof oilcloth bundle", "a false bottom in a drawer", "a cracked urn", "a dead adventurer's backpack"]) });
  return result("loot", `Treasure (${band.label})`, lines, "Roll or use the rolled amounts");
}

// ------------------------------------------------------------------ encounters

const TERRAINS = [
  { id: "forest", label: "Forest" },
  { id: "mountains", label: "Mountains" },
  { id: "swamp", label: "Swamp" },
  { id: "desert", label: "Desert" },
  { id: "coast", label: "Coast" },
  { id: "underdark", label: "Underdark" },
  { id: "urban", label: "Urban" },
  { id: "arctic", label: "Arctic" },
  { id: "grassland", label: "Grassland" },
  { id: "road", label: "Road" },
];

const GROUPS: Record<string, string[]> = {
  forest: [
    "2d4 wolves (CR 1/4)",
    "1d6+2 goblins (CR 1/4) with a worg (CR 1/2)",
    "1 owlbear (CR 3)",
    "1d4 giant spiders (CR 1)",
    "1d3 dryad-charmed woodcutters (commoners) and 1 dryad (CR 1)",
    "2d4 bandits (CR 1/8) led by a bandit captain (CR 2)",
    "1 brown bear (CR 1)",
    "1d4 elk (CR 1/4) fleeing something",
    "1d6 blights (twig blights, CR 1/8)",
    "1 green hag (CR 3) disguised as a lost grandmother",
    "1d4+1 pixies (CR 1/4)",
    "1d2 ettercaps (CR 2) with 1d4 giant wolf spiders",
  ],
  mountains: [
    "1d4 giant goats (CR 1/2)",
    "1 hill giant (CR 5)",
    "2d4 orcs (CR 1/2) on a war band",
    "1d3 griffons (CR 2)",
    "1 young red dragon (CR 10) — very rare",
    "1d4 harpies (CR 1)",
    "1d6 dwarf prospectors (commoners) and 1 veteran (CR 3)",
    "1 manticore (CR 3)",
    "1d4 ogres (CR 2)",
    "2d6 kobolds (CR 1/8) guarding a pass",
    "1 roc (CR 11) circling high above",
    "1d3 perytons (CR 2)",
  ],
  swamp: [
    "1d4 lizardfolk (CR 1/2) hunting",
    "2d6 stirges (CR 1/8)",
    "1 giant crocodile (CR 5)",
    "1d4 bullywugs (CR 1/4) and a giant frog",
    "1 black dragon wyrmling (CR 2)",
    "1d3 will-o'-wisps (CR 2)",
    "1 hag coven's servant: 1d4 ghouls (CR 1)",
    "1d6 giant frogs (CR 1/4)",
    "1 shambling mound (CR 5)",
    "1d4 swarms of insects (CR 1/2)",
    "1d2 trolls (CR 5)",
    "1d6 bandits (CR 1/8) poling a flat boat",
  ],
  desert: [
    "1d6 gnolls (CR 1/2)",
    "1 giant scorpion (CR 3)",
    "2d4 jackals (CR 0) and a jackalwere (CR 1/2)",
    "1d4 dust mephits (CR 1/2)",
    "1 mummy (CR 3) roused by a storm",
    "1d6 nomad riders (scouts, CR 1/2)",
    "1 lamia (CR 4)",
    "1d3 giant vultures (CR 1)",
    "1 blue dragon wyrmling (CR 3)",
    "1d4 giant lizards (CR 1/4)",
    "1d8 skeletons (CR 1/4) marching in formation",
    "1 sphinx's riddling guardian — a gynosphinx (CR 11), very rare",
  ],
  coast: [
    "1d6 merfolk (CR 1/8)",
    "2d4 sahuagin (CR 1/2)",
    "1d4 giant crabs (CR 1/8)",
    "1 sea hag (CR 2)",
    "1d6+2 pirates (bandits, CR 1/8) and a bandit captain",
    "1d4 harpies (CR 1)",
    "1 giant octopus (CR 1) in a tide pool",
    "1d3 reef sharks (CR 1/2) near a wreck",
    "1d4 smugglers (thugs, CR 1/2)",
    "1 water elemental (CR 5) disturbed by a ritual",
    "2d6 seagulls (harmless) and a pseudodragon (CR 1/4)",
    "1d4 ghouls (CR 1) from a drowned ship",
  ],
  underdark: [
    "1d6 drow (CR 1/4) on patrol",
    "2d4 duergar (CR 1)",
    "1 hook horror (CR 3)",
    "1d4 grimlocks (CR 1/4)",
    "1 carrion crawler (CR 2)",
    "1d4 myconid sprouts (CR 0) and a myconid adult (CR 1/2)",
    "1 gelatinous cube (CR 2)",
    "1d6 troglodytes (CR 1/4)",
    "1 umber hulk (CR 5)",
    "1d4 quaggoths (CR 2)",
    "1d3 gricks (CR 2)",
    "1 mind flayer (CR 7) with 1d4 thralls — very rare",
  ],
  urban: [
    "1d6 thugs (CR 1/2) collecting 'protection'",
    "1d4+1 guards (CR 1/8) chasing a thief",
    "2d4 commoners rioting over bread prices",
    "1 spy (CR 1) tailing the party",
    "1d4 cultists (CR 1/8) and an acolyte",
    "1d8 giant rats (CR 1/8) in an alley",
    "1 noble (CR 1/8) and 1d4 bodyguards (guards)",
    "1 assassin (CR 8) — not here for the party… probably",
    "1d6 street urchins (commoners) picking pockets",
    "1 veteran (CR 3) drunk and looking for a fight",
    "1d3 wererats (CR 2) disguised as beggars",
    "1 mage (CR 6) whose experiment just escaped",
  ],
  arctic: [
    "1d4 winter wolves (CR 3)",
    "1 yeti (CR 3)",
    "2d4 tribal hunters (scouts, CR 1/2)",
    "1 polar bear (CR 2)",
    "1d6 ice mephits (CR 1/2)",
    "1 white dragon wyrmling (CR 2)",
    "1d3 saber-toothed tigers (CR 2)",
    "1 frost giant (CR 8) — rare",
    "1d4 ghouls (CR 1) frozen in the ice, thawing",
    "1d6 seals (harmless) and a killer whale offshore",
    "1d4 berserkers (CR 2) from a raiding longship",
    "1 remorhaz (CR 11) — very rare",
  ],
  grassland: [
    "2d6 gnolls (CR 1/2) hunting",
    "1d4 lions (CR 1)",
    "1d6 centaurs (CR 2) on migration",
    "1d4 hobgoblins (CR 1/2) scouting",
    "1 bulette (CR 5)",
    "1d8 riding horses (CR 1/4), wild",
    "1d4 hyenas (CR 0) and a giant hyena (CR 1)",
    "1d6 orc raiders (CR 1/2) on boars",
    "1 ankheg (CR 2)",
    "1d4 wereboars (CR 4) disguised as herders",
    "1d6 cultists (CR 1/8) at a standing stone",
    "1 chimera (CR 6) — rare",
  ],
  road: [
    "1d6+2 bandits (CR 1/8) at a fallen tree",
    "1 merchant caravan: 1d4 guards (CR 1/8) and 1d3 merchants (commoners)",
    "1d4 pilgrims (acolytes, CR 1/4)",
    "1 knight (CR 3) and a squire, demanding a toll",
    "1d4 thugs (CR 1/2) posing as tax collectors",
    "1 ogre (CR 2) blocking a bridge",
    "1d6 goblins (CR 1/4) stealing from a broken cart",
    "1 noble's carriage with 1d4 guards (CR 1/8)",
    "1 bounty hunter (veteran, CR 3) asking questions",
    "1d4 wolves (CR 1/4) following a wounded traveler",
    "1d4 traveling performers (commoners) and a bard",
    "1 hidden scout (CR 1/2) watching the road for 1d6 bandits",
  ],
};

const ACTIVITIES = [
  "eating a fresh kill",
  "arguing among themselves",
  "setting up an ambush",
  "fleeing from something worse",
  "sleeping, poorly guarded",
  "hunting the same quarry as the party",
  "lost and confused",
  "guarding a captive",
  "searching for a lost item",
  "performing a strange ritual",
  "tending their wounded",
  "trading with a traveler",
  "building a crude shelter",
  "burying their dead",
  "following the party's tracks",
  "drinking from a stream",
  "waiting for a signal",
  "marking territory",
  "squabbling over loot",
  "moving camp",
  "trying to cross an obstacle",
  "watching from a distance, curious",
];

const TWISTS = [
  "One of them is wounded and pleads for help.",
  "They carry a message meant for one of the party.",
  "A third group arrives halfway through.",
  "They are being controlled by something hidden nearby.",
  "They mistake the party for someone else.",
  "Their leader wants to defect.",
  "The weather turns suddenly (see the weather table).",
  "They are guarding something valuable they don't understand.",
  "They're under a curse that makes them flee at dusk.",
  "One of them knows a party member's past.",
  "They offer a trade instead of a fight.",
  "They're already at half HP from an earlier fight.",
  "The ground is unstable — a sinkhole opens on round 2.",
  "They have a hostage the party recognizes.",
  "A rival adventuring party is also stalking them.",
  "They're bait — the real threat is watching.",
  "They surrender at the first sign of magic.",
  "Their tracks lead back to a hidden lair.",
  "They drop a map when defeated.",
  "Someone nearby is recording everything for a bard's ballad.",
  "It's a misunderstanding — they're protecting their young.",
  "A strange fog rolls in and splits everyone up.",
];

function encounterGen(option?: string): GenResult {
  const terrain = TERRAINS.find((t) => t.id === option) ?? pick(TERRAINS);
  return result(
    "encounter",
    `${terrain.label} encounter`,
    [
      { label: "Creatures", text: pick(GROUPS[terrain.id]) },
      { label: "Doing", text: cap(pick(ACTIVITIES)) },
      { label: "Distance", text: `${dice(2, 6) * 10} ft.` },
      { label: "Twist", text: pick(TWISTS), tone: "warning" },
    ],
    "Count dice are tappable",
  );
}

// ------------------------------------------------------------------ weather

const SEASONS = [
  { id: "spring", label: "Spring" },
  { id: "summer", label: "Summer" },
  { id: "autumn", label: "Autumn" },
  { id: "winter", label: "Winter" },
];

const WEATHER: Record<string, [string, string][]> = {
  spring: [
    ["Soft drizzle all day", "Lightly obscured beyond 100 ft.; tracks are easy to follow (+2 Survival)."],
    ["Bright and breezy, cherry blossoms in the air", "No effect; good day for travel at a fast pace without fatigue."],
    ["Thunderstorm in the afternoon", "Heavy rain: disadvantage on sight/hearing Perception; open flames go out."],
    ["Thick morning fog", "Heavily obscured beyond 30 ft. until midday."],
    ["Muddy thaw, rivers swollen", "Roads are difficult terrain; fords need a DC 13 Athletics check."],
    ["Sudden late frost", "Night is cold: CON save DC 10 without shelter or gain 1 exhaustion."],
    ["Gusty winds from the west", "Ranged weapon attacks have disadvantage beyond normal range."],
    ["Warm sunshine after rain", "Insects swarm near water; short rests outdoors are interrupted on a 1d6 roll of 1."],
    ["Overcast and still", "No effect; sounds carry far (+2 Perception to hear)."],
  ],
  summer: [
    ["Blistering heat", "Extreme heat: CON save DC 5 (+1 per hour) without water or gain 1 exhaustion."],
    ["Clear skies, warm night", "Sleeping outdoors is pleasant; starlight provides dim light."],
    ["Dry thunderstorm", "Lightning: 1 in 20 chance per hour of a strike nearby; wildfires possible."],
    ["Muggy and humid", "Heavy armor wearers have disadvantage on CON saves against heat."],
    ["Light warm rain", "No real effect; cools the day."],
    ["Hazy smoke from a distant fire", "Lightly obscured; long rests outdoors require a DC 10 CON save to be fully restful."],
    ["Strong hot wind", "Dust: disadvantage on Perception relying on sight; fires spread fast."],
    ["Perfect summer day", "Advantage on CHA checks with cheerful locals."],
    ["Evening hailstorm", "1d4 bludgeoning per round to unsheltered creatures for 1d4 rounds."],
  ],
  autumn: [
    ["Cold steady rain", "Heavy rain; fire-making needs a DC 12 Survival check."],
    ["Crisp and clear", "No effect; distant landmarks visible for miles."],
    ["Morning mist in the valleys", "Heavily obscured in low ground until mid-morning."],
    ["Howling gale", "Strong wind: ranged attacks have disadvantage; flying creatures must land or fall."],
    ["Grey drizzle and falling leaves", "Stealth checks in woods have advantage (rustling covers sound)."],
    ["First frost overnight", "Cold night: CON save DC 10 without warm gear."],
    ["Thunder and sleet", "Difficult terrain on slopes; disadvantage on Perception."],
    ["Golden sunny afternoon", "No effect; good foraging (+2 Survival to find food)."],
    ["Fog at dusk that lingers all night", "Heavily obscured beyond 20 ft. after sunset."],
  ],
  winter: [
    ["Heavy snowfall", "Lightly obscured; snow is difficult terrain; travel pace halved."],
    ["Bitter cold and clear", "Extreme cold: DC 10 CON save each hour without cold gear or gain 1 exhaustion."],
    ["Blizzard", "Heavily obscured beyond 10 ft.; strong wind; travel is nearly impossible."],
    ["Freezing rain", "Ice: DEX save DC 10 when dashing or fall prone."],
    ["Grey overcast, light flurries", "No real effect; tracks fill in within an hour."],
    ["Thaw and slush", "Difficult terrain on roads; thin ice on ponds (DC 10 Perception to notice)."],
    ["Still, silent frost", "Sounds carry; disadvantage on Stealth checks involving noise."],
    ["Biting wind from the north", "Ranged attacks have disadvantage; fires need shelter to stay lit."],
    ["Sunny cold day, glittering snow", "Snow glare: disadvantage on sight-based Perception without eye cover."],
  ],
};

const TEMPS: Record<string, string[]> = {
  spring: ["cool", "mild", "fresh", "chilly at night"],
  summer: ["warm", "hot", "sweltering", "pleasant"],
  autumn: ["cool", "brisk", "damp and cold", "mild"],
  winter: ["cold", "freezing", "bitter", "cold but bearable"],
};
const WINDS = ["calm", "light breeze", "gusty", "steady wind", "strong wind"];

function weatherGen(option?: string): GenResult {
  const s = SEASONS.find((x) => x.id === option) ?? pick(SEASONS);
  const [w, note] = pick(WEATHER[s.id]);
  return result(
    "weather",
    `${s.label} weather`,
    [
      { label: "Weather", text: w },
      { label: "Temperature", text: cap(pick(TEMPS[s.id])) },
      { label: "Wind", text: cap(pick(WINDS)) },
      { label: "Effect", text: note, tone: "note" },
      { label: "Tomorrow", text: pick(["Same again", "Improving", "Getting worse", "Changing completely — roll again"]) },
    ],
    "Mechanical notes are suggestions",
  );
}

// ------------------------------------------------------------------ quest

const PATRONS_Q = [
  "a nervous town mayor",
  "a dying wizard",
  "the high priest of {deity}",
  "a merchant prince with a sweet tooth",
  "a child holding a pouch of coppers",
  "a retired adventurer with regrets",
  "{faction}",
  "a ghost who can't rest",
  "a disguised member of the royal family",
  "a guild master under pressure",
  "a farmer whose sheep keep disappearing",
  "a scholar from the academy",
  "a mysterious hooded stranger",
  "the captain of the city watch",
  "a dragon in human form",
  "a widow seeking the truth",
];
const TASKS = [
  "retrieve {item} from {place}",
  "escort a caravan through bandit country",
  "rescue {relative} of the patron from {creature}",
  "investigate disappearances near {place}",
  "deliver a sealed message to {faction}",
  "clear {creature} out of {place}",
  "find proof that {rival} is a traitor",
  "guard a festival from saboteurs",
  "track down a stolen prize horse",
  "map the caves beneath {place}",
  "negotiate a truce between two feuding villages",
  "steal back a stolen relic from a noble's vault",
  "destroy a cursed object in a volcanic forge",
  "find a missing shipment of medicine",
  "protect a witness until trial",
  "hunt the beast that has been killing cattle",
];
const COMPLICATIONS = [
  "The patron is lying about why they want it.",
  "A rival party has been hired for the same job.",
  "The target is innocent — or at least sympathetic.",
  "The road there is washed out; a long detour is needed.",
  "{faction} wants it to fail and will interfere.",
  "The item is cursed.",
  "The patron dies before paying.",
  "Someone in the party is recognized and blamed for an old crime.",
  "There's a deadline: three days.",
  "The monster is actually guarding something worse.",
  "The local lord forbids anyone to go there.",
  "The patron's enemies follow the party.",
  "A storm traps everyone at the destination.",
  "A fellow traveler is a spy.",
  "The reward has already been promised to someone else.",
  "The thing they seek has been split into three pieces.",
];
const REWARDS = [
  "{gold} gp",
  "{gold} gp and a favor from {faction}",
  "a deed to a small house in town",
  "{item}",
  "a horse for each party member",
  "free lodging for life at the patron's inn",
  "a minor magic item (roll on the loot table)",
  "membership in {faction}",
  "a map to a forgotten treasure",
  "training from a master swordsman",
  "a noble title (minor, mostly ceremonial)",
  "information about a party member's past",
  "{gold} gp, half up front",
  "a ship passage anywhere",
  "an introduction to the royal court",
  "a blessing from {deity}",
];
const QUEST_A = ["Silent", "Broken", "Lost", "Crimson", "Hollow", "Drowned", "Burning", "Forgotten", "Gilded", "Last", "Midnight", "Crooked"];
const QUEST_B = ["Crown", "Bell", "Bridge", "Lantern", "Oath", "Harvest", "Mask", "Road", "Key", "Banner", "Song", "Well"];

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

const ROOM_KINDS = [
  { id: "dungeon", label: "Dungeon" },
  { id: "crypt", label: "Crypt" },
  { id: "cave", label: "Cave" },
  { id: "tower", label: "Wizard's tower" },
  { id: "sewer", label: "Sewer" },
];

const SOUNDS = [
  "Dripping water echoing from somewhere unseen",
  "A faint scratching inside the walls",
  "Distant chanting, rising and falling",
  "Wind moaning through a crack",
  "Chains clinking softly",
  "Complete, unnerving silence",
  "Something heavy being dragged far away",
  "A low hum that you feel in your teeth",
  "Squeaking of many small creatures",
  "Muffled sobbing that stops when approached",
  "A slow, steady knocking",
  "Bubbling, as of a pot left on the boil",
];
const SMELLS = [
  "Damp earth and mildew",
  "Rotting meat",
  "Smoke and old ashes",
  "Sweet incense, recently burned",
  "Sharp ammonia — something nests here",
  "Stale sweat and old leather",
  "Sulfur",
  "Wet dog",
  "Fresh bread, inexplicably",
  "Copper tang of blood",
  "Lamp oil",
  "Flowers, faint and funereal",
];

const ROOM: Record<string, { sights: string[]; features: string[]; hazards: string[] }> = {
  dungeon: {
    sights: [
      "Faded murals of a forgotten war cover the walls",
      "A collapsed section of ceiling half-blocks the room",
      "Bones arranged in a careful spiral on the floor",
      "Rusty manacles hang from the walls, one still locked around a wrist bone",
      "Scorch marks radiate from the center of the room",
      "A broken statue whose head lies at its feet, face down",
      "Cobwebs so thick they form curtains",
      "Claw marks gouged deep into a wooden door",
      "A table set for a feast, the food long turned to dust",
      "Graffiti in Common: 'Don't trust the left door'",
      "Puddles of black, oily water",
      "Torn banners of a goblin tribe",
    ],
    features: [
      "A well in the corner with a rope going down into darkness",
      "A lever set in the wall, rusted in the 'up' position",
      "An iron portcullis, half raised and stuck",
      "A shrine with a dented offering bowl",
      "A bookshelf with one book that won't come out",
      "A pit covered with rotten planks",
      "A fountain, dry, with coins in the basin",
      "A heavy wardrobe blocking a second door",
      "A brazier with embers still warm",
      "Stone sarcophagus with its lid slightly ajar",
      "A rack of broken weapons",
      "A narrow chimney leading up",
    ],
    hazards: [
      "Pressure plate fires darts: DEX save DC 13, 2d4 piercing",
      "Ceiling dripping acid: 1d4 acid to anyone standing in the center",
      "Rotten floor: DC 12 DEX save or fall 10 ft. (1d6 bludgeoning)",
      "Glyph on the door: WIS save DC 13 or frightened for 1 minute",
      "Spore cloud when disturbed: CON save DC 12 or poisoned for 1 hour",
      "Swinging blade trap: +5 to hit, 2d10 slashing",
      "Slippery slime: DC 10 Acrobatics or fall prone",
      "A swarm of rats nests here (CR 1/4)",
    ],
  },
  crypt: {
    sights: ["Rows of niches with wrapped bodies", "Carved faces of the dead on every lid", "Withered flowers on a recent grave", "A skeleton seated upright on a throne", "Candles burned down to stubs"],
    features: ["An altar to {deity} with a cracked bowl", "A locked iron gate to a family vault", "An empty coffin, lid on the floor", "A stone tablet listing names — one freshly added", "A sealed ossuary"],
    hazards: ["Restless dead: 1d4 skeletons (CR 1/4) rise", "Grave dust: CON save DC 11 or coughing (disadvantage on Stealth)", "Collapsing niche: DEX save DC 12, 2d6 bludgeoning"],
  },
  cave: {
    sights: ["Glowing fungi on the ceiling", "Stalactites dripping into a still pool", "Ancient handprints painted on the wall", "Bones of a large beast", "A narrow crack of daylight far above"],
    features: ["An underground stream", "A natural chimney", "A ledge 15 ft. up with a nest", "A tunnel too narrow for Medium creatures", "A crystal formation that rings when touched"],
    hazards: ["Loose rocks: DEX save DC 12 or 1d10 bludgeoning", "Bad air: CON save DC 12 or 1 exhaustion", "Slick stone: DC 12 Acrobatics or slide 10 ft."],
  },
  tower: {
    sights: ["Star charts pinned to every wall", "Shelves of jars holding pickled oddities", "A stuffed owl with real, blinking eyes", "Scorch marks from a failed experiment", "Books stacked to the ceiling"],
    features: ["A telescope pointing at a blank wall", "A summoning circle drawn in chalk", "A cauldron still bubbling", "A mirror covered with a cloth", "A spiral staircase with one missing step"],
    hazards: ["Animated broom attacks (as flying sword, CR 1/4)", "Unstable potion: 2d6 fire when knocked over", "Arcane ward: INT save DC 13 or 1d8 force"],
  },
  sewer: {
    sights: ["Murky water flowing knee-deep", "A drowned rat-catcher's hat floating by", "Old smuggler marks chalked on bricks", "A grate leading up to a noble's garden", "Phosphorescent slime on the walls"],
    features: ["A sluice gate with a wheel", "A dry ledge with a beggar's camp", "A collapsed tunnel with a hidden passage", "An ancient brick vault older than the city", "A ladder to a tavern cellar"],
    hazards: ["Filth fever: CON save DC 11 after wading", "Sudden surge of water: STR save DC 12 or swept 20 ft.", "1d4 giant rats (CR 1/8) attack"],
  },
};

function roomGen(option?: string): GenResult {
  const k = ROOM_KINDS.find((x) => x.id === option) ?? ROOM_KINDS[0];
  const r = ROOM[k.id];
  const lines: GenLine[] = [
    { label: "Sight", text: fillText(pick(r.sights)) },
    { label: "Sound", text: pick(SOUNDS) },
    { label: "Smell", text: pick(SMELLS) },
    { label: "Feature", text: fillText(pick(r.features)) },
  ];
  if (chance(0.45)) lines.push({ label: "Hazard", text: pick(r.hazards), tone: "danger" });
  return result("room", `${k.label} room`, lines, "Room dressing");
}

// ------------------------------------------------------------------ registry

export const fantasyGenerators: GeneratorDef[] = [
  { kind: "names", title: "Names", description: "10 random names with ancestry and trade.", run: namesGen },
  { kind: "tavern", title: "Tavern", description: "Name, mood, owner, food & drink, patrons, a rumor.", run: tavernGen },
  {
    kind: "shop",
    title: "Shop",
    description: "Shop name, owner, wares with prices, a quirk.",
    option: { label: "Kind", values: FANTASY_SHOP_KINDS.map((id) => ({ id, label: SHOP_LABELS[id] })) },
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
