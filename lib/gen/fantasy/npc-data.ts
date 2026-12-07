/**
 * Logic only — the content lives in the JSON files under public/gen/fantasy/ (see public/gen/README.md).
 * Fantasy NPC tables (English). Structure inspired by classic NPC-building advice
 * (look, talent, mannerism, interaction, ideal, bond, flaw, secret); every entry is original wording.
 */
import type { IdealDef, InteractionDef, NpcPack, OccupationDef, OriginDef } from "@/lib/gen/types";
import { type GenData } from "../data";
import type { FantasyNames } from "./names";

/** Built from the JSON tables in public/gen/fantasy/ (see lib/gen/data.ts). */
export function createFantasyNpcPack(d: GenData, names: FantasyNames): NpcPack {
  const { fantasyName } = names;
  const FALLBACK_ORIGIN: OriginDef = {
    id: "human",
    label: "Human",
    weight: 1,
    genders: ["m", "f", "n"],
    ages: { young: [15, 19], adult: [20, 39], middle: [40, 59], old: [60, 79], venerable: [80, 95] },
    creatureType: "Medium humanoid (human)",
    languages: "Common",
  };

  const origins: OriginDef[] = d.r<OriginDef>("npc.origins", FALLBACK_ORIGIN);
  const occupationCategories = d.r<{ id: string; label: string }>("npc.occupationCategories");
  const occupations: OccupationDef[] = d.r<OccupationDef>("npc.occupations", { name: "—", cat: "any", roles: ["commoner"] });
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
  const fillers: Record<string, string[]> = d.lists("npc.fillers");

  const fantasyNpcPack: NpcPack = {
    setting: "fantasy",
    lang: "en",
    origins,
    makeName: fantasyName,
    pronouns: { m: "he/him", f: "she/her", n: "they/them" },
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

  return fantasyNpcPack;
}
