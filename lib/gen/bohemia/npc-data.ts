/**
 * Logic only — the content lives in the JSON files under public/gen/bohemia/ (see public/gen/README.md).
 * NPC tables for 14th-century Bohemia (Czech). All wording is original.
 * Conventions (see ../types.ts): {name} is always used in the nominative as a sentence subject,
 * "{byl|byla}" gender alternations, "M:" / "F:" gender-only entries, fillers (npc/fillers.json).
 */
import type { IdealDef, InteractionDef, NpcPack, OccupationDef, OriginDef } from "../types";
import { type GenData } from "../data";
import type { BohemiaNames } from "./names";

/** Built from the JSON tables in public/gen/bohemia/ (see lib/gen/data.ts). */
export function createBohemiaNpcPack(d: GenData, names: BohemiaNames): NpcPack {
  const { bohemiaName } = names;
  const FALLBACK_ORIGIN: OriginDef = {
    id: "poddani",
    label: "—",
    weight: 1,
    genders: ["m", "f"],
    ages: { young: [14, 19], adult: [20, 34], middle: [35, 49], old: [50, 64], venerable: [65, 80] },
    creatureType: "Střední humanoid (člověk)",
    languages: "čeština",
  };

  const origins: OriginDef[] = d.r<OriginDef>("npc.origins", FALLBACK_ORIGIN);
  const occupationCategories = d.r<{ id: string; label: string }>("npc.occupationCategories");
  const occupations: OccupationDef[] = d.r<OccupationDef>("npc.occupations", { name: "—", cat: "any", roles: ["commoner"] });

  // ------------------------------------------------------------------ tables

  const appearance: string[] = d.s("npc.appearance");
  const voice: string[] = d.s("npc.voice");
  const mannerism: string[] = d.s("npc.mannerisms");
  const interaction: InteractionDef[] = d.r<InteractionDef>("npc.interactions", { trait: "—", tip: "—" });
  const talent: string[] = d.s("npc.talents");
  const ideals: IdealDef[] = d.r<IdealDef>("npc.ideals", { text: "—", lean: "any" });
  const bonds: string[] = d.s("npc.bonds");
  const flaws: string[] = d.s("npc.flaws");
  const secrets: string[] = d.s("npc.secrets");
  const goals: string[] = d.s("npc.goals");
  const hooks: string[] = d.s("npc.hooks");

  // ------------------------------------------------------------------ fillers (case is part of the key)

  const fillers: Record<string, string[]> = d.lists("npc.fillers");

  const bohemiaNpcPack: NpcPack = {
    setting: "bohemia",
    lang: "cs",
    origins,
    makeName: bohemiaName,
    pronouns: { m: "on", f: "ona", n: "on" },
    occupationCategories,
    occupations,
    appearance,
    voice,
    mannerism,
    interaction,
    talent,
    ideals,
    bonds,
    flaws,
    secrets,
    goals,
    hooks,
    fillers,
  };

  return bohemiaNpcPack;
}
