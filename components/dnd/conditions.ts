/**
 * D&D 5e conditions with short paraphrased reference text (for quick lookup at the table).
 *
 * Encounters store the canonical English `key` (e.g. "Blinded", "Exhaustion 2") so data stays
 * language-neutral; the UI shows the localized `name` / `summary` for the current language.
 * Custom conditions are stored and shown exactly as typed.
 */
import { tr } from "@/lib/i18n";

export interface ConditionInfo {
  /** canonical English name, stored in encounters */
  key: string;
  /** localized display name */
  name: string;
  /** localized one-line summary */
  summary: string;
}

interface ConditionDef {
  key: string;
  cs: string;
  summaryEn: string;
  summaryCs: string;
}

const DEFS: ConditionDef[] = [
  {
    key: "Blinded",
    cs: "Oslepený",
    summaryEn: "Can't see and auto-fails sight checks; its attacks have disadvantage and attacks against it have advantage.",
    summaryCs: "Nevidí a automaticky neuspěje v ověřeních založených na zraku; jeho útoky mají nevýhodu, útoky proti němu výhodu.",
  },
  {
    key: "Charmed",
    cs: "Zmámený",
    summaryEn: "Can't attack or target the charmer with harmful effects; the charmer has advantage on social checks against it.",
    summaryCs: "Nemůže na toho, kdo ho zmámil, útočit ani na něj mířit škodlivými účinky; ten má proti němu výhodu při společenských ověřeních.",
  },
  {
    key: "Deafened",
    cs: "Ohlušený",
    summaryEn: "Can't hear and automatically fails any ability check that relies on hearing.",
    summaryCs: "Neslyší a automaticky neuspěje v každém ověření vlastnosti, které závisí na sluchu.",
  },
  {
    key: "Exhaustion",
    cs: "Vyčerpání",
    summaryEn:
      "Cumulative levels: 1 disadv. on checks, 2 speed halved, 3 disadv. on attacks & saves, 4 HP max halved, 5 speed 0, 6 death. A long rest removes one level.",
    summaryCs:
      "Úrovně se sčítají: 1 nevýhoda na ověření, 2 poloviční rychlost, 3 nevýhoda na útoky a záchranné hody, 4 poloviční maximum životů, 5 rychlost 0, 6 smrt. Dlouhý odpočinek odebere jednu úroveň.",
  },
  {
    key: "Frightened",
    cs: "Vystrašený",
    summaryEn: "Disadvantage on checks and attacks while the source of fear is in sight; can't willingly move closer to it.",
    summaryCs: "Nevýhoda na ověření a útoky, dokud vidí zdroj svého strachu; nemůže se k němu dobrovolně přiblížit.",
  },
  {
    key: "Grappled",
    cs: "Uchopený",
    summaryEn: "Speed becomes 0; ends if the grappler is incapacitated or the creature is moved out of reach.",
    summaryCs: "Rychlost klesne na 0; stav končí, když je ten, kdo ho drží, neschopný, nebo když se tvor dostane mimo jeho dosah.",
  },
  {
    key: "Incapacitated",
    cs: "Neschopný",
    summaryEn: "Can't take actions or reactions.",
    summaryCs: "Nemůže provádět akce ani reakce.",
  },
  {
    key: "Invisible",
    cs: "Neviditelný",
    summaryEn: "Can't be seen without special senses; its attacks have advantage and attacks against it have disadvantage.",
    summaryCs: "Bez zvláštních smyslů ho nelze spatřit; jeho útoky mají výhodu, útoky proti němu nevýhodu.",
  },
  {
    key: "Paralyzed",
    cs: "Paralyzovaný",
    summaryEn: "Incapacitated, can't move or speak; fails STR/DEX saves, attacks against it have advantage and hits within 5 ft are crits.",
    summaryCs:
      "Neschopný, nemůže se hýbat ani mluvit; automaticky neuspěje v záchranných hodech na SÍL/OBR, útoky proti němu mají výhodu a zásahy do 1,5 m jsou kritické.",
  },
  {
    key: "Petrified",
    cs: "Zkamenělý",
    summaryEn: "Turned to stone: incapacitated, resistant to all damage, immune to poison and disease, fails STR/DEX saves.",
    summaryCs:
      "Proměněn v kámen: neschopný, odolný vůči všem zraněním, imunní vůči jedu a nemocem, automaticky neuspěje v záchranných hodech na SÍL/OBR.",
  },
  {
    key: "Poisoned",
    cs: "Otrávený",
    summaryEn: "Disadvantage on attack rolls and ability checks.",
    summaryCs: "Nevýhoda na hody na útok a ověření vlastností.",
  },
  {
    key: "Prone",
    cs: "Ležící",
    summaryEn: "Can only crawl or stand up (half movement); disadv. on attacks; melee attacks within 5 ft have advantage, ranged have disadvantage.",
    summaryCs:
      "Může se jen plazit nebo vstát (za polovinu pohybu); nevýhoda na útoky; útoky na blízko do 1,5 m proti němu mají výhodu, útoky na dálku nevýhodu.",
  },
  {
    key: "Restrained",
    cs: "Zadržený",
    summaryEn: "Speed 0; its attacks and DEX saves have disadvantage and attacks against it have advantage.",
    summaryCs: "Rychlost 0; jeho útoky a záchranné hody na OBR mají nevýhodu, útoky proti němu výhodu.",
  },
  {
    key: "Stunned",
    cs: "Omráčený",
    summaryEn: "Incapacitated, can't move, speaks falteringly; fails STR/DEX saves and attacks against it have advantage.",
    summaryCs:
      "Neschopný, nemůže se hýbat a mluví jen zajíkavě; automaticky neuspěje v záchranných hodech na SÍL/OBR a útoky proti němu mají výhodu.",
  },
  {
    key: "Unconscious",
    cs: "Bezvědomý",
    summaryEn: "Incapacitated, prone and unaware; drops what it holds, fails STR/DEX saves, attacks have advantage and hits within 5 ft are crits.",
    summaryCs:
      "Neschopný, ležící a nevnímá okolí; upustí, co drží, automaticky neuspěje v záchranných hodech na SÍL/OBR, útoky proti němu mají výhodu a zásahy do 1,5 m jsou kritické.",
  },
];

const localize = (d: ConditionDef): ConditionInfo => ({
  key: d.key,
  name: tr(d.key, d.cs),
  summary: tr(d.summaryEn, d.summaryCs),
});

/** All standard conditions, localized for the current language. */
export function getConditions(): ConditionInfo[] {
  return DEFS.map(localize);
}

/** Reference text for concentration (localized). */
export function concentrationInfo(): string {
  return tr(
    "Taking damage forces a Constitution save (DC 10 or half the damage, whichever is higher) or the spell ends. Also ends if incapacitated or casting another concentration spell.",
    "Při zranění musí uspět v záchranném hodu na ODL (SO 10, nebo polovina zranění, je-li vyšší), jinak kouzlo skončí. Skončí také, když se stane neschopným nebo sešle jiné kouzlo vyžadující soustředění.",
  );
}

const baseName = (name: string) => name.trim().toLowerCase().replace(/\s+\d+$/, "");

/**
 * Look up a condition by name; tolerates suffixes like "Exhaustion 2" and accepts the canonical English
 * key as well as the Czech name (so typed "Oslepený" is recognised too).
 */
export function conditionInfo(name: string): ConditionInfo | undefined {
  const base = baseName(name);
  const d = DEFS.find((c) => c.key.toLowerCase() === base || c.cs.toLowerCase() === base);
  return d ? localize(d) : undefined;
}

/** Display label for a stored condition name: "Exhaustion 2" → "Vyčerpání 2" in Czech; custom names as typed. */
export function conditionLabel(name: string): string {
  const info = conditionInfo(name);
  if (!info) return name;
  const level = name.trim().match(/\s+(\d+)$/);
  return level ? `${info.name} ${level[1]}` : info.name;
}

/** Concentration save DC for a given amount of damage. */
export const concentrationDc = (damage: number) => Math.max(10, Math.floor(damage / 2));
