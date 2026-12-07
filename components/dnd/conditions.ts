/** D&D 5e conditions with short paraphrased reference text (for quick lookup at the table). */

export interface ConditionInfo {
  name: string;
  summary: string;
}

export const CONDITIONS: ConditionInfo[] = [
  { name: "Blinded", summary: "Can't see and auto-fails sight checks; its attacks have disadvantage and attacks against it have advantage." },
  { name: "Charmed", summary: "Can't attack or target the charmer with harmful effects; the charmer has advantage on social checks against it." },
  { name: "Deafened", summary: "Can't hear and automatically fails any ability check that relies on hearing." },
  {
    name: "Exhaustion",
    summary:
      "Cumulative levels: 1 disadv. on checks, 2 speed halved, 3 disadv. on attacks & saves, 4 HP max halved, 5 speed 0, 6 death. A long rest removes one level.",
  },
  { name: "Frightened", summary: "Disadvantage on checks and attacks while the source of fear is in sight; can't willingly move closer to it." },
  { name: "Grappled", summary: "Speed becomes 0; ends if the grappler is incapacitated or the creature is moved out of reach." },
  { name: "Incapacitated", summary: "Can't take actions or reactions." },
  { name: "Invisible", summary: "Can't be seen without special senses; its attacks have advantage and attacks against it have disadvantage." },
  { name: "Paralyzed", summary: "Incapacitated, can't move or speak; fails STR/DEX saves, attacks against it have advantage and hits within 5 ft are crits." },
  { name: "Petrified", summary: "Turned to stone: incapacitated, resistant to all damage, immune to poison and disease, fails STR/DEX saves." },
  { name: "Poisoned", summary: "Disadvantage on attack rolls and ability checks." },
  { name: "Prone", summary: "Can only crawl or stand up (half movement); disadv. on attacks; melee attacks within 5 ft have advantage, ranged have disadvantage." },
  { name: "Restrained", summary: "Speed 0; its attacks and DEX saves have disadvantage and attacks against it have advantage." },
  { name: "Stunned", summary: "Incapacitated, can't move, speaks falteringly; fails STR/DEX saves and attacks against it have advantage." },
  { name: "Unconscious", summary: "Incapacitated, prone and unaware; drops what it holds, fails STR/DEX saves, attacks have advantage and hits within 5 ft are crits." },
];

export const CONCENTRATION_INFO =
  "Taking damage forces a Constitution save (DC 10 or half the damage, whichever is higher) or the spell ends. Also ends if incapacitated or casting another concentration spell.";

/** Look up a condition by name; tolerates suffixes like "Exhaustion 2". */
export function conditionInfo(name: string): ConditionInfo | undefined {
  const base = name.trim().toLowerCase().replace(/\s+\d+$/, "");
  return CONDITIONS.find((c) => c.name.toLowerCase() === base);
}

/** Concentration save DC for a given amount of damage. */
export const concentrationDc = (damage: number) => Math.max(10, Math.floor(damage / 2));
