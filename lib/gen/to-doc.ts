/**
 * Convert generated NPCs / table results to TipTap documents (same node conventions as lib/templates.ts)
 * and to plain text for the clipboard. Dice formulas found in text become `diceRoll` nodes.
 * Labels / headings use the app language; the generated content stays in the setting's language.
 */
import { isValidFormula } from "@/lib/dice";
import type { JSONContent } from "@/lib/types";
import { ageLabel, DOC_LABELS, LEAN_LABELS, uiLang, yearsLabel } from "./i18n";
import { getPack } from "./npc";
import { signed } from "./random";
import { ABILITY_LABELS, abilityMod, roleLabel } from "./statblocks";
import { splitDice } from "./text";
import { ABILITY_KEYS, type GenLine, type GenResult, type GenSetting, type Npc, type NpcAction, type NpcStats, settingLang } from "./types";
import type { Enemy } from "./enemies";
import { craftBonusText, formatValue, formatWeight, type Item } from "./items";
import { placeTitle, type Town } from "./towns";
import { tr } from "@/lib/i18n";

// ------------------------------------------------------------------ tiny builders

type Inline = string | JSONContent;

const txt = (text: string, marks?: JSONContent["marks"]): JSONContent => (marks ? { type: "text", text, marks } : { type: "text", text });
const b = (text: string) => txt(text, [{ type: "bold" }]);
const i = (text: string) => txt(text, [{ type: "italic" }]);
const bi = (text: string) => txt(text, [{ type: "bold" }, { type: "italic" }]);
const dice = (formula: string): JSONContent => ({ type: "diceRoll", attrs: { formula } });

/** Plain string → text + diceRoll nodes. */
const rich = (s: string): JSONContent[] =>
  splitDice(s, isValidFormula).map((part) => ("formula" in part ? dice(part.formula) : txt(part.text)));

const inl = (parts: Inline[]): JSONContent[] =>
  parts.filter((x) => x !== "").flatMap((x) => (typeof x === "string" ? rich(x) : [x]));

const p = (...parts: Inline[]): JSONContent => {
  const content = inl(parts);
  return content.length ? { type: "paragraph", content } : { type: "paragraph" };
};
const h = (level: 1 | 2 | 3, text: string): JSONContent => ({ type: "heading", attrs: { level }, content: [txt(text)] });
const field = (label: string, ...value: Inline[]) => p(b(`${label}:`), " ", ...value);
const bullets = (...items: Inline[][]): JSONContent => ({
  type: "bulletList",
  content: items.map((it) => ({ type: "listItem", content: [p(...it)] })),
});
type CalloutVariant = "info" | "warning" | "danger" | "success" | "note";
const callout = (variant: CalloutVariant, ...content: JSONContent[]): JSONContent => ({ type: "callout", attrs: { variant }, content });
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

/** "Name. Rest of the text" → bold-italic name + text. */
const namedPara = (s: string): JSONContent => {
  const m = s.match(/^([^.]{1,60}\.)\s+([\s\S]*)$/);
  return m ? p(bi(m[1] + " "), m[2]) : p(s);
};

// ------------------------------------------------------------------ NPC

/** Attack lines are sentences built around content (damage types, ranges), so they use the content language. */
function actionInline(a: NpcAction, lang: "cs" | "en"): Inline[] {
  const L = DOC_LABELS[lang];
  const out: Inline[] = [bi(`${a.name}. `)];
  if (a.kind === "melee" || a.kind === "ranged") {
    out.push(i(`${a.kind === "melee" ? L.melee : L.ranged}: `));
    if (a.toHit) out.push(dice(a.toHit), ` ${L.toHit}`);
    if (a.range) out.push(`, ${a.range}`);
    out.push(". ", i(`${L.hit}: `));
    if (a.damage) out.push(dice(a.damage));
    if (a.damageType) out.push(lang === "cs" ? ` ${a.damageType} ${L.damage}` : ` ${a.damageType} ${L.damage}`);
    out.push(a.text ? `, ${a.text}.` : ".");
  } else if (a.kind === "save") {
    out.push(`${L.dc} ${a.saveDc} (${a.saveAbility}) — `);
    if (a.damage) out.push(dice(a.damage), a.damageType ? ` ${a.damageType} ${L.damage}` : "", ". ");
    if (a.text) out.push(a.text);
  } else if (a.text) out.push(a.text);
  return out;
}

export function npcSubtitle(npc: Npc): string {
  const lang = uiLang();
  return `${npc.occupation} · ${npc.originLabel} · ${ageLabel(lang, npc.age.category, npc.gender)} (${yearsLabel(lang, npc.age.years)})`;
}

export function npcToDoc(npc: Npc): JSONContent {
  const lang = uiLang();
  const L = DOC_LABELS[lang];
  const s = npc.stats;
  const origin = getPack(npc.setting).origins.find((o) => o.id === npc.origin);
  const lean = LEAN_LABELS[lang][npc.ideal.lean];

  const content: JSONContent[] = [
    p(i(`${origin?.creatureType ?? npc.originLabel} · ${roleLabel(npc.role, npc.setting)} · ${L.lean}: ${lean}`)),
    callout(
      "note",
      p(b(npc.occupation), ` · ${npc.originLabel} · ${ageLabel(lang, npc.age.category, npc.gender)} (${yearsLabel(lang, npc.age.years)}) · ${npc.pronouns}`),
      p(npc.appearance),
    ),
    h(2, L.atAGlance),
    bullets(
      [b(`${L.appearance}:`), " ", npc.appearance],
      [b(`${L.voice}:`), " ", npc.voice],
      [b(`${L.mannerism}:`), " ", npc.mannerism],
      [b(`${L.talent}:`), " ", npc.talent],
    ),
    h(2, L.personality),
    bullets(
      [b(`${L.interaction}:`), " ", npc.interaction.trait, " — ", i(npc.interaction.tip)],
      [b(`${L.ideal}:`), " ", npc.ideal.text, ` (${lean})`],
      [b(`${L.bond}:`), " ", npc.bond],
      [b(`${L.flaw}:`), " ", npc.flaw],
    ),
    h(2, L.wants),
    p(npc.goal),
    callout("info", p(b(`${L.hook}: `), npc.hook)),
    callout("danger", p(b(`${L.secret}: `), npc.secret)),
    h(2, L.stats),
    ...statsToDoc(s, npc.setting),
  ];
  content.push(h(2, L.notes), p(npc.notes ?? ""), h(2, L.interactions), p(i(L.sessionPlaceholder)));
  return doc(...content);
}

/** Stat block as document blocks (shared by NPCs and enemies). */
export function statsToDoc(s: NpcStats, setting: GenSetting): JSONContent[] {
  const lang = uiLang();
  const L = DOC_LABELS[lang];
  const abl = ABILITY_LABELS[lang];
  const content: JSONContent[] = [
    table([
      [L.ac, L.hp, L.speed, L.init, L.cr, L.prof],
      [
        `${s.ac} (${s.acNote})`,
        [`${s.hp} (`, dice(s.hitDice), ")"],
        s.speed,
        [dice(`1d20${signed(s.initMod)}`)],
        `${s.cr} (${s.xp} ${L.xp})`,
        `+${s.proficiency}`,
      ],
    ]),
    table([
      ["", ...ABILITY_KEYS.map((k) => abl[k])],
      [[b(L.score)], ...ABILITY_KEYS.map((k) => String(s.abilities[k]))],
      [[b(L.mod)], ...ABILITY_KEYS.map((k) => [dice(`1d20${signed(abilityMod(s.abilities[k]))}`)])],
    ]),
  ];
  if (s.skills) content.push(field(L.skills, s.skills));
  content.push(field(L.senses, s.senses), field(L.languages, s.languages));
  if (s.features.length) content.push(h(3, L.traits), ...s.features.map(namedPara));
  if (s.spellcasting) content.push(namedPara(s.spellcasting));
  content.push(h(3, L.actions));
  if (s.multiattack) content.push(p(bi(`${L.multiattack}. `), s.multiattack));
  content.push(...s.actions.map((a) => p(...actionInline(a, settingLang(setting)))));
  if (s.reactions?.length) content.push(h(3, L.reactions), ...s.reactions.map(namedPara));
  return content;
}

function actionText(a: NpcAction, lang: "cs" | "en"): string {
  const L = DOC_LABELS[lang];
  if (a.kind === "melee" || a.kind === "ranged")
    return `${a.name}: ${a.toHit} ${L.toHit}${a.range ? `, ${a.range}` : ""}; ${L.hit}: ${a.damage}${a.damageType ? ` ${a.damageType}` : ""}${a.text ? `, ${a.text}` : ""}`;
  if (a.kind === "save") return `${a.name}: ${L.dc} ${a.saveDc} (${a.saveAbility})${a.damage ? `, ${a.damage}${a.damageType ? ` ${a.damageType}` : ""}` : ""}${a.text ? `. ${a.text}` : ""}`;
  return `${a.name}: ${a.text ?? ""}`;
}

/** Attacks as plain lines (campaign card of an NPC). */
export const actionsText = (s: NpcStats, setting: GenSetting): string =>
  [...(s.multiattack ? [`${DOC_LABELS[uiLang()].multiattack}: ${s.multiattack}`] : []), ...s.actions.map((a) => actionText(a, settingLang(setting)))].join("\n");

export function npcToText(npc: Npc): string {
  const lang = uiLang();
  const L = DOC_LABELS[lang];
  const s = npc.stats;
  const lines = [
    npc.name,
    npcSubtitle(npc),
    "",
    `${L.appearance}: ${npc.appearance}`,
    `${L.voice}: ${npc.voice}`,
    `${L.mannerism}: ${npc.mannerism}`,
    `${L.talent}: ${npc.talent}`,
    `${L.interaction}: ${npc.interaction.trait} (${npc.interaction.tip})`,
    `${L.ideal}: ${npc.ideal.text} (${LEAN_LABELS[lang][npc.ideal.lean]})`,
    `${L.bond}: ${npc.bond}`,
    `${L.flaw}: ${npc.flaw}`,
    `${L.goal}: ${npc.goal}`,
    `${L.hook}: ${npc.hook}`,
    `${L.secret}: ${npc.secret}`,
    "",
    `${roleLabel(npc.role, npc.setting)} — ${statsText(s, npc.setting)}`,
  ];
  if (npc.notes) lines.push("", npc.notes);
  return lines.join("\n");
}

/** Stat block as plain text (shared by NPCs and enemies); starts with "AC …, HP …". */
export function statsText(s: NpcStats, setting: GenSetting): string {
  const lang = uiLang();
  const L = DOC_LABELS[lang];
  const abl = ABILITY_LABELS[lang];
  const lines = [
    `${L.ac} ${s.ac} (${s.acNote}), ${L.hp} ${s.hp} (${s.hitDice}), ${L.speed} ${s.speed}, ${L.cr} ${s.cr} (${s.xp} ${L.xp})`,
    ABILITY_KEYS.map((k) => `${abl[k]} ${s.abilities[k]} (${signed(abilityMod(s.abilities[k]))})`).join("  "),
  ];
  if (s.skills) lines.push(`${L.skills}: ${s.skills}`);
  lines.push(`${L.senses}: ${s.senses}`, `${L.languages}: ${s.languages}`);
  for (const f of s.features) lines.push(f);
  if (s.spellcasting) lines.push(s.spellcasting);
  if (s.multiattack) lines.push(`${L.multiattack}: ${s.multiattack}`);
  for (const a of s.actions) lines.push(actionText(a, settingLang(setting)));
  for (const r of s.reactions ?? []) lines.push(r);
  return lines.join("\n");
}

// ------------------------------------------------------------------ enemies

export const enemySubtitle = (e: Enemy) => `${e.type} · ${tr("CR", "ND")} ${e.stats.cr} (${e.stats.xp} ${DOC_LABELS[uiLang()].xp})`;

export function enemyToDoc(e: Enemy): JSONContent {
  const content: JSONContent[] = [p(i(enemySubtitle(e)))];
  if (e.group) content.push(callout("note", p(b(`${tr("Usually", "Obvykle")}: `), e.group)));
  content.push(...statsToDoc(e.stats, e.setting));
  return doc(...content);
}

export function enemyToText(e: Enemy): string {
  return [e.name, enemySubtitle(e), ...(e.group ? [`${tr("Usually", "Obvykle")}: ${e.group}`] : []), "", statsText(e.stats, e.setting)].join("\n");
}

// ------------------------------------------------------------------ generator results

const TONE: Record<NonNullable<GenLine["tone"]>, CalloutVariant> = { info: "info", danger: "danger", note: "note", warning: "warning" };

function lineBlocks(line: GenLine): JSONContent[] {
  const out: JSONContent[] = [];
  if (line.text !== undefined) out.push(line.label ? field(line.label, line.text) : p(line.text));
  else if (line.label && line.items?.length) out.push(p(b(line.label)));
  if (line.items?.length) out.push(bullets(...line.items.map((x) => [x])));
  if (line.tone && out.length) return [callout(TONE[line.tone], ...out)];
  return out;
}

export function generatorToDoc(result: GenResult): JSONContent {
  const content: JSONContent[] = [];
  if (result.subtitle) content.push(p(i(result.subtitle)));
  for (const line of result.lines) content.push(...lineBlocks(line));
  if (!content.length) content.push(p());
  return doc(...content);
}

export function generatorToText(result: GenResult): string {
  const lines: string[] = [result.title];
  if (result.subtitle) lines.push(result.subtitle);
  lines.push("");
  for (const l of result.lines) {
    if (l.text !== undefined) lines.push(l.label ? `${l.label}: ${l.text}` : l.text);
    else if (l.label) lines.push(`${l.label}:`);
    for (const it of l.items ?? []) lines.push(`• ${it}`);
  }
  return lines.join("\n").trim();
}

// ------------------------------------------------------------------ items

export const itemLabels = () => ({
  category: tr("Category", "Kategorie"),
  type: tr("Type", "Typ"),
  material: tr("Material", "Materiál"),
  quality: tr("Craftsmanship", "Zpracování"),
  property: tr("Special property", "Zvláštní vlastnost"),
  look: tr("Looks", "Vzhled"),
  history: tr("Story", "Původ"),
  stats: tr("Rules", "Herní hodnoty"),
  value: tr("Value", "Cena"),
  weight: tr("Weight", "Váha"),
  notes: tr("Notes", "Poznámky"),
});

export function itemSubtitle(item: Item): string {
  const L = itemLabels();
  return [item.categoryLabel, `${L.value} ${formatValue(item.setting, item.value)}`, formatWeight(item.setting, item.weight)].filter(Boolean).join(" · ");
}

export function itemToDoc(item: Item): JSONContent {
  const L = itemLabels();
  const out: JSONContent[] = [p(i(itemSubtitle(item)))];
  const stats = [item.stats, craftBonusText(item)].filter(Boolean).join("; ");
  if (stats) out.push(field(L.stats, stats));
  if (item.property)
    out.push(
      callout(item.property.tone === "bad" ? "warning" : item.property.tone === "magic" ? "note" : "info", p(bi(`${item.property.name}. `), item.property.text)),
    );
  out.push(
    field(L.material, item.materialLabel),
    field(L.quality, item.qualityLabel),
    field(L.look, item.look),
    field(L.history, item.history),
  );
  if (item.notes) out.push(field(L.notes, item.notes));
  return doc(...out);
}

export function itemToText(item: Item): string {
  const L = itemLabels();
  return [
    item.name,
    itemSubtitle(item),
    item.stats || craftBonusText(item) ? `${L.stats}: ${[item.stats, craftBonusText(item)].filter(Boolean).join("; ")}` : "",
    item.property ? `${item.property.name}. ${item.property.text}` : "",
    `${L.material}: ${item.materialLabel}`,
    `${L.quality}: ${item.qualityLabel}`,
    `${L.look}: ${item.look}`,
    `${L.history}: ${item.history}`,
    item.notes ? `${L.notes}: ${item.notes}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

// ------------------------------------------------------------------ towns

export const townLabels = () => ({
  size: tr("Size", "Velikost"),
  population: tr("Population", "Obyvatel"),
  lord: tr("Ruler", "Vrchnost"),
  character: tr("Atmosphere", "Ráz"),
  economy: tr("Livelihood", "Obživa"),
  places: tr("Places (numbers on the map)", "Místa (čísla na mapce)"),
  people: tr("Notable people", "Důležití lidé"),
  problems: tr("Trouble & hooks", "Potíže a háčky"),
  notes: tr("Notes", "Poznámky"),
  map: tr("Map", "Mapka"),
});

export function townFeatureLabels(town: Town): string[] {
  const f = town.features;
  return [
    f.walls ? tr("walls", "hradby") : "",
    f.castle ? tr("castle", "hrad / tvrz") : "",
    f.monastery ? tr("monastery", "klášter") : "",
    f.river ? tr("river", "řeka") : "",
    f.mining ? tr("mines", "doly") : "",
  ].filter(Boolean);
}

export function townSubtitle(town: Town): string {
  return [town.sizeLabel, `${town.population.toLocaleString(uiLang() === "cs" ? "cs-CZ" : "en-US")} ${tr("people", "obyvatel")}`, ...townFeatureLabels(town)].join(" · ");
}

/** `imagePath` = uploaded map image (bucket "images"). */
export function townToDoc(town: Town, imagePath?: string): JSONContent {
  const L = townLabels();
  const out: JSONContent[] = [p(i(townSubtitle(town)))];
  if (imagePath) out.push({ type: "image", attrs: { path: imagePath, alt: `${L.map}: ${town.name}` } });
  out.push(field(L.lord, town.lord), field(L.character, town.character), field(L.economy, town.economy));
  out.push(h(2, L.places), {
    type: "orderedList",
    attrs: { start: 1 },
    content: town.places.map((pl) => ({ type: "listItem", content: [p(b(placeTitle(pl, town.setting)), " – ", pl.text)] })),
  });
  if (town.people.length) out.push(h(2, L.people), bullets(...town.people.map((x) => [b(`${x.role}: `), x.name])));
  if (town.problems.length) out.push(h(2, L.problems), bullets(...town.problems.map((x) => [x])));
  if (town.notes) out.push(field(L.notes, town.notes));
  return doc(...out);
}

export function townToText(town: Town): string {
  const L = townLabels();
  return [
    town.name,
    townSubtitle(town),
    `${L.lord}: ${town.lord}`,
    `${L.character}: ${town.character}`,
    `${L.economy}: ${town.economy}`,
    "",
    `${L.places}:`,
    ...town.places.map((pl) => `${pl.n}. ${placeTitle(pl, town.setting)} – ${pl.text}`),
    "",
    `${L.people}:`,
    ...town.people.map((x) => `- ${x.role}: ${x.name}`),
    "",
    `${L.problems}:`,
    ...town.problems.map((x) => `- ${x}`),
    town.notes ? `\n${L.notes}: ${town.notes}` : "",
  ].join("\n");
}
