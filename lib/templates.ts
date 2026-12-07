import { getLang } from "./i18n";
import type { JSONContent } from "./types";

/**
 * Page templates (TipTap JSON). Uses only: doc, paragraph, heading(1-3), text (bold, italic, underline,
 * highlight{color}, textStyle{color}), bullet/ordered lists, taskList/taskItem, blockquote,
 * horizontalRule, table/tableRow/tableHeader/tableCell, callout{variant}, diceRoll{formula}.
 *
 * Use `getTemplates()` / `templateById()`: they return the English or Czech set for the current UI language.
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

const ABILITIES_EN = ["STR", "DEX", "CON", "INT", "WIS", "CHA"];
const ABILITIES_CS = ["SÍL", "OBR", "ODL", "INT", "MDR", "CHA"];

/** [English, Czech, ability index] — Czech list is sorted alphabetically when built. */
const SKILLS: [string, string, number][] = [
  ["Acrobatics", "Akrobacie", 1],
  ["Animal Handling", "Ovládání zvířat", 4],
  ["Arcana", "Arkána", 3],
  ["Athletics", "Atletika", 0],
  ["Deception", "Klamání", 5],
  ["History", "Historie", 3],
  ["Insight", "Vhled", 4],
  ["Intimidation", "Zastrašování", 5],
  ["Investigation", "Pátrání", 3],
  ["Medicine", "Lékařství", 4],
  ["Nature", "Příroda", 3],
  ["Perception", "Postřeh", 4],
  ["Performance", "Vystupování", 5],
  ["Persuasion", "Přesvědčování", 5],
  ["Religion", "Náboženství", 3],
  ["Sleight of Hand", "Čachry", 1],
  ["Stealth", "Nenápadnost", 1],
  ["Survival", "Přežití", 4],
];

// ------------------------------------------------------------------ templates

/**
 * All page templates in the current UI language (templates are page content, so each language has its own
 * full text; structure and dice chips are identical).
 */
export function getTemplates(): PageTemplate[] {
  const cs = getLang() === "cs";
  const t = (en: string, csText: string) => (cs ? csText : en);
  const ABILITIES = cs ? ABILITIES_CS : ABILITIES_EN;
  const skills = SKILLS.map(([en, c, a]) => (cs ? `${c} (${ABILITIES_CS[a]})` : `${en} (${ABILITIES_EN[a]})`));
  if (cs) skills.sort((x, y) => x.localeCompare(y, "cs"));

  return [
    {
      id: "blank",
      name: t("Blank page", "Prázdná stránka"),
      description: t("An empty page.", "Prázdná stránka bez obsahu."),
      icon: "File",
      title: "",
      content: doc(p()),
    },
    {
      id: "npc",
      name: "NPC",
      description: t("Look, voice, motives, secrets and what the party knows.", "Vzhled, hlas, pohnutky, tajemství a co o něm družina ví."),
      icon: "User",
      title: t("New NPC", "Nová NPC"),
      content: doc(
        field(t("Role", "Role"), i(t("innkeeper, noble, cult leader…", "hostinský, šlechtic, vůdce kultu…"))),
        field(t("Race / age", "Rasa / věk")),
        field(t("Location", "Místo")),
        field(t("Attitude to party", "Postoj k družině"), i(t("friendly / indifferent / hostile", "přátelský / lhostejný / nepřátelský"))),
        h(2, t("At a glance", "Na první pohled")),
        bullets(
          [b(t("Look:", "Vzhled:")), " "],
          [b(t("Voice & mannerism:", "Hlas a zvyky:")), " "],
          [b(t("Catchphrase:", "Typická hláška:")), " "],
        ),
        h(2, t("Motivation", "Motivace")),
        bullets(
          [b(t("Wants:", "Chce:")), " "],
          [b(t("Fears:", "Bojí se:")), " "],
          [b(t("Will trade / offer:", "Nabídne / vymění:")), " "],
        ),
        callout(
          "danger",
          p(
            b(t("Secret: ", "Tajemství: ")),
            i(t("What they hide and what happens if it comes out.", "Co skrývá a co se stane, když to vyjde najevo.")),
          ),
        ),
        h(2, t("What the party knows", "Co ví družina")),
        bullets(""),
        h(2, t("Relationships", "Vztahy")),
        table([
          [t("Who", "Kdo"), t("Relation", "Vztah"), t("Notes", "Poznámky")],
          ["", "", ""],
          ["", "", ""],
        ]),
        h(2, t("Interactions", "Setkání")),
        p(i(t("Session — what happened.", "Sezení — co se stalo."))),
      ),
    },
    {
      id: "location",
      name: t("Location", "Lokace"),
      description: t("Read-aloud text, notable places, inhabitants, hooks.", "Text k předčítání, význačná místa, obyvatelé, háčky."),
      icon: "MapPin",
      title: t("New location", "Nová lokace"),
      content: doc(
        field(t("Region", "Oblast")),
        field(t("Type", "Typ"), i(t("city, dungeon, wilderness…", "město, podzemí, divočina…"))),
        field(t("Ruled by", "Vládce")),
        h(2, t("Read aloud", "K předčítání")),
        quote(p(i(t("Sights, sounds and smells the party notices first.", "Co družina jako první uvidí, uslyší a ucítí.")))),
        h(2, t("Notable places", "Význačná místa")),
        numbered(""),
        h(2, t("Who's here", "Kdo tu je")),
        bullets(""),
        h(2, t("Encounters & dangers", "Střetnutí a nebezpečí")),
        table([
          [dice("1d6"), t("Encounter", "Střetnutí")],
          ["1–2", ""],
          ["3–4", ""],
          ["5–6", ""],
        ]),
        h(2, t("Secrets & treasure", "Tajemství a poklady")),
        bullets(""),
        callout(
          "info",
          p(b(t("Hooks: ", "Háčky: ")), t("Rumors that lead the party here or onward.", "Zvěsti, které družinu přivedou sem nebo dál.")),
        ),
      ),
    },
    {
      id: "quest",
      name: t("Quest", "Úkol / výprava"),
      description: t("Quest giver, objectives checklist, stakes and rewards.", "Zadavatel, seznam cílů, v sázce a odměny."),
      icon: "ScrollText",
      title: t("New quest", "Nový úkol"),
      content: doc(
        field(t("Quest giver", "Zadavatel")),
        field(t("Status", "Stav"), txt(t("Active", "Aktivní"), [{ type: "highlight", attrs: { color: "#fde68a" } }])),
        field(t("Location", "Místo")),
        h(2, t("Summary", "Shrnutí")),
        p(i(t("One or two sentences: what's going on and why it matters.", "Jedna dvě věty: o co jde a proč na tom záleží."))),
        h(2, t("Objectives", "Cíle")),
        tasks(t("Objective 1", "Cíl 1"), t("Objective 2", "Cíl 2"), t("Optional: bonus objective", "Volitelně: bonusový cíl")),
        h(2, t("Stakes", "Co je v sázce")),
        bullets([b(t("If they succeed:", "Když uspějí:")), " "], [b(t("If they fail / ignore it:", "Když selžou / nevšímají si toho:")), " "]),
        h(2, t("Rewards", "Odměny")),
        bullets(
          [b(t("Gold:", "Zlato:")), " "],
          [b(t("Items:", "Předměty:")), " "],
          [b(t("Favors / reputation:", "Laskavosti / pověst:")), " "],
        ),
        callout(
          "warning",
          p(b(t("Twist: ", "Zvrat: ")), i(t("The complication the party doesn't see coming.", "Komplikace, kterou družina nečeká."))),
        ),
        h(2, t("Progress log", "Průběh")),
        bullets(""),
      ),
    },
    {
      id: "session",
      name: t("Session log", "Zápis ze sezení"),
      description: t(
        "Date, recap, events, loose threads checklist and loot table.",
        "Datum, shrnutí, události, nedořešené linky a tabulka kořisti.",
      ),
      icon: "CalendarDays",
      title: t("Session log", "Zápis ze sezení"),
      content: doc(
        field(t("Date", "Datum")),
        field(t("In-game date", "Herní datum")),
        field(t("Players present", "Přítomní hráči")),
        h(2, t("Recap", "Shrnutí")),
        callout(
          "note",
          p(
            i(
              t(
                "Read at the start of next session: the story so far in 3–4 sentences.",
                "Přečíst na začátku příštího sezení: dosavadní příběh ve 3–4 větách.",
              ),
            ),
          ),
        ),
        h(2, t("Plan / prep", "Plán / příprava")),
        tasks(
          t("Strong start", "Silný začátek"),
          t("Scenes", "Scény"),
          t("Secrets & clues to reveal", "Tajemství a stopy k odhalení"),
          t("NPCs & monsters ready", "NPC a nestvůry připravené"),
        ),
        h(2, t("What happened", "Co se stalo")),
        bullets(""),
        h(2, t("Loose threads", "Nedořešené linky")),
        tasks("", ""),
        h(2, t("Loot", "Kořist")),
        table([
          [t("Item", "Předmět"), t("Value", "Hodnota"), t("Who took it", "Kdo si ho vzal")],
          ["", "", ""],
          ["", "", ""],
        ]),
        field(t("XP / milestone", "ZK / milník")),
        hr(),
        h(3, t("Next time", "Příště")),
        p(""),
      ),
    },
    {
      id: "pc",
      name: t("Player character", "Hráčská postava"),
      description: t(
        "Ability scores with modifiers, saves, skills, spell slots and inventory.",
        "Vlastnosti s modifikátory, záchranné hody, dovednosti, pozice kouzel a vybavení.",
      ),
      icon: "Shield",
      title: t("New character", "Nová postava"),
      content: doc(
        field(t("Player", "Hráč")),
        field(t("Race · Class · Level", "Rasa · Povolání · Úroveň")),
        field(t("Background · Alignment", "Zázemí · Přesvědčení")),
        table([
          [
            t("AC", "OČ"),
            t("HP", "Životy"),
            t("Speed", "Rychlost"),
            t("Initiative", "Iniciativa"),
            t("Prof. bonus", "Zdatnostní bonus"),
            t("Passive Perception", "Pasivní Postřeh"),
          ],
          ["", "", t("30 ft", "9 m"), [dice("1d20+0")], "+2", ""],
        ]),
        h(2, t("Ability scores", "Vlastnosti")),
        table([
          ["", ...ABILITIES],
          [[b(t("Score", "Hodnota"))], "10", "10", "10", "10", "10", "10"],
          [[b(t("Mod", "Mod."))], "+0", "+0", "+0", "+0", "+0", "+0"],
          [[b(t("Save", "Záchrana"))], ...ABILITIES.map(() => [dice("1d20+0")])],
        ]),
        field(t("Proficient saves", "Zdatné záchranné hody")),
        h(2, t("Skills", "Dovednosti")),
        p(i(t("Mark proficient skills; ★ = expertise.", "Zaškrtněte zdatné dovednosti; ★ = expertíza."))),
        tasks(...skills),
        h(2, t("Attacks", "Útoky")),
        table([
          [t("Attack", "Útok"), t("To hit", "Na zásah"), t("Damage", "Zranění")],
          ["", [dice("1d20+0")], [dice("1d8+0")]],
        ]),
        h(2, t("Spell slots", "Pozice kouzel")),
        p(
          i(
            t(
              "Tick slots as they are used; untick on a long rest.",
              "Použité pozice zaškrtněte; po dlouhém odpočinku je odškrtněte.",
            ),
          ),
        ),
        tasks(
          t("1st level", "1. úroveň"),
          t("1st level", "1. úroveň"),
          t("1st level", "1. úroveň"),
          t("2nd level", "2. úroveň"),
          t("2nd level", "2. úroveň"),
        ),
        field(t("Spell save DC", "SO záchrany proti kouzlům")),
        field(t("Prepared spells", "Připravená kouzla")),
        h(2, t("Features & traits", "Schopnosti a rysy")),
        bullets(""),
        h(2, t("Inventory", "Vybavení")),
        table([
          [t("Item", "Předmět"), t("Qty", "Počet"), t("Notes", "Poznámky")],
          ["", "", ""],
        ]),
        field(t("Gold", "Zlaťáky")),
        h(2, t("Backstory & bonds", "Minulost a pouta")),
        p(""),
      ),
    },
    {
      id: "monster",
      name: t("Monster / stat block", "Nestvůra / statistiky"),
      description: t(
        "AC, HP, speed, ability scores and actions with rollable dice.",
        "OČ, životy, rychlost, vlastnosti a akce s kostkami k hodu.",
      ),
      icon: "Skull",
      title: t("New monster", "Nová nestvůra"),
      content: doc(
        p(i(t("Medium humanoid, neutral evil", "Střední humanoid, neutrálně zlý"))),
        table([
          [t("Armor Class", "Obranné číslo"), t("Hit Points", "Životy"), t("Speed", "Rychlost")],
          [t("13 (leather)", "13 (kožená zbroj)"), ["22 (", dice("4d8+4"), ")"], t("30 ft.", "9 m")],
        ]),
        table([ABILITIES, ["14 (+2)", "12 (+1)", "12 (+1)", "10 (+0)", "10 (+0)", "8 (−1)"]]),
        field(t("Saving throws", "Záchranné hody")),
        field(t("Skills", "Dovednosti")),
        field(t("Damage resistances / immunities", "Odolnosti / imunity vůči zranění")),
        field(t("Senses", "Smysly"), t("passive Perception 10", "pasivní Postřeh 10")),
        field(t("Languages", "Jazyky")),
        field(t("Challenge", "Nebezpečnost"), t("1 (200 XP)", "1 (200 ZK)")),
        h(3, t("Traits", "Rysy")),
        p(
          bi(t("Pack Tactics. ", "Taktika smečky. ")),
          t(
            "Advantage on an attack if an ally is within 5 ft. of the target.",
            "Výhoda na útok, pokud je do 1,5 m od cíle jeho spojenec.",
          ),
        ),
        h(3, t("Actions", "Akce")),
        p(bi(t("Multiattack. ", "Vícenásobný útok. ")), t("Two melee attacks.", "Dva útoky na blízko.")),
        p(
          bi(t("Scimitar. ", "Šavle. ")),
          i(t("Melee Weapon Attack: ", "Útok zbraní na blízko: ")),
          dice("1d20+4"),
          t(" to hit, reach 5 ft. ", " na zásah, dosah 1,5 m. "),
          i(t("Hit: ", "Zásah: ")),
          dice("1d6+2"),
          t(" slashing.", " sečné."),
        ),
        p(
          bi(t("Shortbow. ", "Krátký luk. ")),
          i(t("Ranged Weapon Attack: ", "Útok zbraní na dálku: ")),
          dice("1d20+3"),
          t(" to hit, range 80/320 ft. ", " na zásah, dostřel 24/96 m. "),
          i(t("Hit: ", "Zásah: ")),
          dice("1d6+1"),
          t(" piercing.", " bodné."),
        ),
        h(3, t("Reactions", "Reakce")),
        p(""),
        callout(
          "note",
          p(b(t("Tactics: ", "Taktika: ")), i(t("How it fights, when it flees, what it wants.", "Jak bojuje, kdy prchá, co chce."))),
        ),
      ),
    },
    {
      id: "shop",
      name: t("Shop / merchant", "Obchod / obchodník"),
      description: t("Shopkeeper, inventory with prices and haggling notes.", "Obchodník, zboží s cenami a poznámky ke smlouvání."),
      icon: "Store",
      title: t("New shop", "Nový obchod"),
      content: doc(
        field(t("Shopkeeper", "Obchodník")),
        field(t("Location", "Místo")),
        field(t("Specialty", "Specialita")),
        field(t("Haggling", "Smlouvání"), t("DC 15 Persuasion for 10% off ", "SO 15 Přesvědčování pro slevu 10 % "), dice("1d20+0")),
        h(2, t("Inventory", "Zboží")),
        table([
          [t("Item", "Předmět"), t("Price", "Cena"), t("Stock", "Zásoba"), t("Notes", "Poznámky")],
          [t("Potion of Healing", "Lektvar léčení"), t("50 gp", "50 zl"), "3", [t("Heals ", "Vyléčí "), dice("2d4+2")]],
          [t("Rope, hempen (50 ft.)", "Konopné lano (15 m)"), t("1 gp", "1 zl"), "5", ""],
          [t("Torch", "Pochodeň"), t("1 cp", "1 md"), "20", ""],
          ["", "", "", ""],
        ]),
        h(2, t("Buys", "Vykupuje")),
        bullets(""),
        callout("info", p(b(t("Rumor: ", "Zvěst: ")), i(t("What the shopkeeper has heard lately.", "Co obchodník v poslední době zaslechl.")))),
      ),
    },
    {
      id: "faction",
      name: t("Faction", "Frakce"),
      description: t(
        "Goals, leaders, resources, relations and the party's standing.",
        "Cíle, vůdci, zdroje, vztahy a postavení družiny.",
      ),
      icon: "Flag",
      title: t("New faction", "Nová frakce"),
      content: doc(
        field(t("Type", "Typ"), i(t("guild, cult, noble house, army…", "cech, kult, šlechtický rod, vojsko…"))),
        field(t("Headquarters", "Sídlo")),
        field(t("Symbol / colors", "Znak / barvy")),
        field(t("Party standing", "Postavení družiny"), txt(t("Neutral", "Neutrální"), [{ type: "highlight", attrs: { color: "#bfdbfe" } }])),
        h(2, t("Goals", "Cíle")),
        numbered(""),
        h(2, t("Leaders & key members", "Vůdci a klíčoví členové")),
        table([
          [t("Name", "Jméno"), t("Role", "Role"), t("Notes", "Poznámky")],
          ["", "", ""],
        ]),
        h(2, t("Resources", "Zdroje")),
        bullets(""),
        h(2, t("Relations", "Vztahy")),
        table([
          [t("Faction", "Frakce"), t("Attitude", "Postoj"), t("Why", "Proč")],
          ["", "", ""],
        ]),
        callout("danger", p(b(t("Secret plan: ", "Tajný plán: ")), i(t("What they are really up to.", "Co ve skutečnosti chystají.")))),
        h(2, t("Clocks / progress", "Hodiny / postup")),
        tasks(t("Step 1", "Krok 1"), t("Step 2", "Krok 2"), t("Step 3", "Krok 3"), t("Goal reached", "Cíl splněn")),
      ),
    },
    {
      id: "item",
      name: t("Item / magic item", "Předmět / kouzelný předmět"),
      description: t("Rarity, attunement, properties, charges and history.", "Vzácnost, sladění, vlastnosti, náboje a historie."),
      icon: "Gem",
      title: t("New item", "Nový předmět"),
      content: doc(
        p(i(t("Wondrous item, rare (requires attunement)", "Divotvorný předmět, vzácný (vyžaduje sladění)"))),
        table([
          [t("Rarity", "Vzácnost"), t("Attunement", "Sladění"), t("Value", "Hodnota"), t("Weight", "Váha")],
          [t("Rare", "Vzácný"), t("Yes", "Ano"), "", ""],
        ]),
        h(2, t("Description", "Popis")),
        p(i(t("What it looks like and how it feels to hold.", "Jak vypadá a jaký je pocit ho držet."))),
        h(2, t("Properties", "Vlastnosti")),
        bullets([t("While attuned, ", "Když je sladěný, "), i("…")], [t("Damage: ", "Zranění: "), dice("1d6")]),
        h(2, t("Charges", "Náboje")),
        p(t("Has 3 charges, regains ", "Má 3 náboje, každý den za úsvitu jich obnoví "), dice("1d3"), t(" daily at dawn.", ".")),
        tasks(t("Charge", "Náboj"), t("Charge", "Náboj"), t("Charge", "Náboj")),
        callout("warning", p(b(t("Curse / drawback: ", "Kletba / nevýhoda: ")), i(t("Optional.", "Volitelné.")))),
        h(2, t("History", "Historie")),
        p(""),
        field(t("Current owner", "Současný majitel")),
      ),
    },
  ];
}

/** Template by id, in the current UI language. */
export function templateById(id: string): PageTemplate | undefined {
  return getTemplates().find((x) => x.id === id);
}
