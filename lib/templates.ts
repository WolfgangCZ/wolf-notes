import type { JSONContent } from "./types";

/**
 * Page templates (TipTap JSON). Uses only: doc, paragraph, heading(1-3), text (bold, italic, underline,
 * highlight{color}, textStyle{color}), bullet/ordered lists, taskList/taskItem, blockquote,
 * horizontalRule, table/tableRow/tableHeader/tableCell, callout{variant}, diceRoll{formula}.
 */
export interface PageTemplate {
  id: string;
  name: string;
  description: string;
  /** lucide icon name, e.g. "User" */
  icon: string;
  title: string;
  content: JSONContent;
}

// ------------------------------------------------------------------ tiny builders

type Inline = string | JSONContent;

const txt = (text: string, marks?: JSONContent["marks"]): JSONContent => (marks ? { type: "text", text, marks } : { type: "text", text });
const b = (text: string) => txt(text, [{ type: "bold" }]);
const i = (text: string) => txt(text, [{ type: "italic" }]);
const bi = (text: string) => txt(text, [{ type: "bold" }, { type: "italic" }]);
const dice = (formula: string): JSONContent => ({ type: "diceRoll", attrs: { formula } });

const inl = (parts: Inline[]): JSONContent[] =>
  parts.filter((p) => p !== "").map((p) => (typeof p === "string" ? txt(p) : p));

const p = (...parts: Inline[]): JSONContent => {
  const content = inl(parts);
  return content.length ? { type: "paragraph", content } : { type: "paragraph" };
};
const h = (level: 1 | 2 | 3, text: string): JSONContent => ({ type: "heading", attrs: { level }, content: [txt(text)] });
/** "Label: " in bold followed by an (often empty) value */
const field = (label: string, ...value: Inline[]) => p(b(`${label}:`), " ", ...value);
const bullets = (...items: (Inline | Inline[])[]): JSONContent => ({
  type: "bulletList",
  content: items.map((it) => ({ type: "listItem", content: [p(...(Array.isArray(it) ? it : [it]))] })),
});
const numbered = (...items: Inline[]): JSONContent => ({
  type: "orderedList",
  attrs: { start: 1 },
  content: items.map((it) => ({ type: "listItem", content: [p(it)] })),
});
const tasks = (...items: (string | [string, boolean])[]): JSONContent => ({
  type: "taskList",
  content: items.map((it) => {
    const [text, checked] = typeof it === "string" ? [it, false] : it;
    return { type: "taskItem", attrs: { checked }, content: [p(text)] };
  }),
});
const callout = (variant: "info" | "warning" | "danger" | "success" | "note", ...content: JSONContent[]): JSONContent => ({
  type: "callout",
  attrs: { variant },
  content,
});
const quote = (...content: JSONContent[]): JSONContent => ({ type: "blockquote", content });
const hr = (): JSONContent => ({ type: "horizontalRule" });

/** First row = header cells. A cell is a string or an array of inline parts. */
const table = (rows: (Inline | Inline[])[][], headerRow = true): JSONContent => ({
  type: "table",
  content: rows.map((row, r) => ({
    type: "tableRow",
    content: row.map((cell) => ({
      type: headerRow && r === 0 ? "tableHeader" : "tableCell",
      attrs: { colspan: 1, rowspan: 1, colwidth: null },
      content: [p(...(Array.isArray(cell) ? cell : [cell]))],
    })),
  })),
});

const doc = (...content: JSONContent[]): JSONContent => ({ type: "doc", content });

const ABILITIES = ["STR", "DEX", "CON", "INT", "WIS", "CHA"];

// ------------------------------------------------------------------ templates

export const TEMPLATES: PageTemplate[] = [
  {
    id: "blank",
    name: "Blank page",
    description: "An empty page.",
    icon: "File",
    title: "",
    content: doc(p()),
  },
  {
    id: "npc",
    name: "NPC",
    description: "Look, voice, motives, secrets and what the party knows.",
    icon: "User",
    title: "New NPC",
    content: doc(
      field("Role", i("innkeeper, noble, cult leader…")),
      field("Race / age"),
      field("Location"),
      field("Attitude to party", i("friendly / indifferent / hostile")),
      h(2, "At a glance"),
      bullets([b("Look:"), " "], [b("Voice & mannerism:"), " "], [b("Catchphrase:"), " "]),
      h(2, "Motivation"),
      bullets([b("Wants:"), " "], [b("Fears:"), " "], [b("Will trade / offer:"), " "]),
      callout("danger", p(b("Secret: "), i("What they hide and what happens if it comes out."))),
      h(2, "What the party knows"),
      bullets(""),
      h(2, "Relationships"),
      table([
        ["Who", "Relation", "Notes"],
        ["", "", ""],
        ["", "", ""],
      ]),
      h(2, "Interactions"),
      p(i("Session — what happened.")),
    ),
  },
  {
    id: "location",
    name: "Location",
    description: "Read-aloud text, notable places, inhabitants, hooks.",
    icon: "MapPin",
    title: "New location",
    content: doc(
      field("Region"),
      field("Type", i("city, dungeon, wilderness…")),
      field("Ruled by"),
      h(2, "Read aloud"),
      quote(p(i("Sights, sounds and smells the party notices first."))),
      h(2, "Notable places"),
      numbered(""),
      h(2, "Who's here"),
      bullets(""),
      h(2, "Encounters & dangers"),
      table([
        [dice("1d6"), "Encounter"],
        ["1–2", ""],
        ["3–4", ""],
        ["5–6", ""],
      ]),
      h(2, "Secrets & treasure"),
      bullets(""),
      callout("info", p(b("Hooks: "), "Rumors that lead the party here or onward.")),
    ),
  },
  {
    id: "quest",
    name: "Quest",
    description: "Quest giver, objectives checklist, stakes and rewards.",
    icon: "ScrollText",
    title: "New quest",
    content: doc(
      field("Quest giver"),
      field("Status", txt("Active", [{ type: "highlight", attrs: { color: "#fde68a" } }])),
      field("Location"),
      h(2, "Summary"),
      p(i("One or two sentences: what's going on and why it matters.")),
      h(2, "Objectives"),
      tasks("Objective 1", "Objective 2", "Optional: bonus objective"),
      h(2, "Stakes"),
      bullets([b("If they succeed:"), " "], [b("If they fail / ignore it:"), " "]),
      h(2, "Rewards"),
      bullets([b("Gold:"), " "], [b("Items:"), " "], [b("Favors / reputation:"), " "]),
      callout("warning", p(b("Twist: "), i("The complication the party doesn't see coming."))),
      h(2, "Progress log"),
      bullets(""),
    ),
  },
  {
    id: "session",
    name: "Session log",
    description: "Date, recap, events, loose threads checklist and loot table.",
    icon: "CalendarDays",
    title: "Session log",
    content: doc(
      field("Date"),
      field("In-game date"),
      field("Players present"),
      h(2, "Recap"),
      callout("note", p(i("Read at the start of next session: the story so far in 3–4 sentences."))),
      h(2, "Plan / prep"),
      tasks("Strong start", "Scenes", "Secrets & clues to reveal", "NPCs & monsters ready"),
      h(2, "What happened"),
      bullets(""),
      h(2, "Loose threads"),
      tasks("", ""),
      h(2, "Loot"),
      table([
        ["Item", "Value", "Who took it"],
        ["", "", ""],
        ["", "", ""],
      ]),
      field("XP / milestone"),
      hr(),
      h(3, "Next time"),
      p(""),
    ),
  },
  {
    id: "pc",
    name: "Player character",
    description: "Ability scores with modifiers, saves, skills, spell slots and inventory.",
    icon: "Shield",
    title: "New character",
    content: doc(
      field("Player"),
      field("Race · Class · Level"),
      field("Background · Alignment"),
      table([
        ["AC", "HP", "Speed", "Initiative", "Prof. bonus", "Passive Perception"],
        ["", "", "30 ft", [dice("1d20+0")], "+2", ""],
      ]),
      h(2, "Ability scores"),
      table([
        ["", ...ABILITIES],
        [[b("Score")], "10", "10", "10", "10", "10", "10"],
        [[b("Mod")], "+0", "+0", "+0", "+0", "+0", "+0"],
        [[b("Save")], ...ABILITIES.map(() => [dice("1d20+0")])],
      ]),
      field("Proficient saves"),
      h(2, "Skills"),
      p(i("Mark proficient skills; ★ = expertise.")),
      tasks(
        "Acrobatics (DEX)",
        "Animal Handling (WIS)",
        "Arcana (INT)",
        "Athletics (STR)",
        "Deception (CHA)",
        "History (INT)",
        "Insight (WIS)",
        "Intimidation (CHA)",
        "Investigation (INT)",
        "Medicine (WIS)",
        "Nature (INT)",
        "Perception (WIS)",
        "Performance (CHA)",
        "Persuasion (CHA)",
        "Religion (INT)",
        "Sleight of Hand (DEX)",
        "Stealth (DEX)",
        "Survival (WIS)",
      ),
      h(2, "Attacks"),
      table([
        ["Attack", "To hit", "Damage"],
        ["", [dice("1d20+0")], [dice("1d8+0")]],
      ]),
      h(2, "Spell slots"),
      p(i("Tick slots as they are used; untick on a long rest.")),
      tasks("1st level", "1st level", "1st level", "2nd level", "2nd level"),
      field("Spell save DC"),
      field("Prepared spells"),
      h(2, "Features & traits"),
      bullets(""),
      h(2, "Inventory"),
      table([
        ["Item", "Qty", "Notes"],
        ["", "", ""],
      ]),
      field("Gold"),
      h(2, "Backstory & bonds"),
      p(""),
    ),
  },
  {
    id: "monster",
    name: "Monster / stat block",
    description: "AC, HP, speed, ability scores and actions with rollable dice.",
    icon: "Skull",
    title: "New monster",
    content: doc(
      p(i("Medium humanoid, neutral evil")),
      table([
        ["Armor Class", "Hit Points", "Speed"],
        ["13 (leather)", ["22 (", dice("4d8+4"), ")"], "30 ft."],
      ]),
      table([
        ABILITIES,
        ["14 (+2)", "12 (+1)", "12 (+1)", "10 (+0)", "10 (+0)", "8 (−1)"],
      ]),
      field("Saving throws"),
      field("Skills"),
      field("Damage resistances / immunities"),
      field("Senses", "passive Perception 10"),
      field("Languages"),
      field("Challenge", "1 (200 XP)"),
      h(3, "Traits"),
      p(bi("Pack Tactics. "), "Advantage on an attack if an ally is within 5 ft. of the target."),
      h(3, "Actions"),
      p(bi("Multiattack. "), "Two melee attacks."),
      p(bi("Scimitar. "), i("Melee Weapon Attack: "), dice("1d20+4"), " to hit, reach 5 ft. ", i("Hit: "), dice("1d6+2"), " slashing."),
      p(bi("Shortbow. "), i("Ranged Weapon Attack: "), dice("1d20+3"), " to hit, range 80/320 ft. ", i("Hit: "), dice("1d6+1"), " piercing."),
      h(3, "Reactions"),
      p(""),
      callout("note", p(b("Tactics: "), i("How it fights, when it flees, what it wants."))),
    ),
  },
  {
    id: "shop",
    name: "Shop / merchant",
    description: "Shopkeeper, inventory with prices and haggling notes.",
    icon: "Store",
    title: "New shop",
    content: doc(
      field("Shopkeeper"),
      field("Location"),
      field("Specialty"),
      field("Haggling", "DC 15 Persuasion for 10% off ", dice("1d20+0")),
      h(2, "Inventory"),
      table([
        ["Item", "Price", "Stock", "Notes"],
        ["Potion of Healing", "50 gp", "3", ["Heals ", dice("2d4+2")]],
        ["Rope, hempen (50 ft.)", "1 gp", "5", ""],
        ["Torch", "1 cp", "20", ""],
        ["", "", "", ""],
      ]),
      h(2, "Buys"),
      bullets(""),
      callout("info", p(b("Rumor: "), i("What the shopkeeper has heard lately."))),
    ),
  },
  {
    id: "faction",
    name: "Faction",
    description: "Goals, leaders, resources, relations and the party's standing.",
    icon: "Flag",
    title: "New faction",
    content: doc(
      field("Type", i("guild, cult, noble house, army…")),
      field("Headquarters"),
      field("Symbol / colors"),
      field("Party standing", txt("Neutral", [{ type: "highlight", attrs: { color: "#bfdbfe" } }])),
      h(2, "Goals"),
      numbered(""),
      h(2, "Leaders & key members"),
      table([
        ["Name", "Role", "Notes"],
        ["", "", ""],
      ]),
      h(2, "Resources"),
      bullets(""),
      h(2, "Relations"),
      table([
        ["Faction", "Attitude", "Why"],
        ["", "", ""],
      ]),
      callout("danger", p(b("Secret plan: "), i("What they are really up to."))),
      h(2, "Clocks / progress"),
      tasks("Step 1", "Step 2", "Step 3", "Goal reached"),
    ),
  },
  {
    id: "item",
    name: "Item / magic item",
    description: "Rarity, attunement, properties, charges and history.",
    icon: "Gem",
    title: "New item",
    content: doc(
      p(i("Wondrous item, rare (requires attunement)")),
      table([
        ["Rarity", "Attunement", "Value", "Weight"],
        ["Rare", "Yes", "", ""],
      ]),
      h(2, "Description"),
      p(i("What it looks like and how it feels to hold.")),
      h(2, "Properties"),
      bullets(["While attuned, ", i("…")], ["Damage: ", dice("1d6")]),
      h(2, "Charges"),
      p("Has 3 charges, regains ", dice("1d3"), " daily at dawn."),
      tasks("Charge", "Charge", "Charge"),
      callout("warning", p(b("Curse / drawback: "), i("Optional."))),
      h(2, "History"),
      p(""),
      field("Current owner"),
    ),
  },
];

export function templateById(id: string): PageTemplate | undefined {
  return TEMPLATES.find((t) => t.id === id);
}
