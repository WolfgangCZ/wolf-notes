/** Quick random tables for both settings. */
import { bohemiaGenerators } from "./bohemia/tables";
import { fantasyGenerators } from "./fantasy/tables";
import type { GenKind, GenResult, GeneratorDef, GenSetting } from "./types";

export type { GenKind, GenLine, GenResult, GeneratorDef } from "./types";

export const GENERATORS: Record<GenSetting, GeneratorDef[]> = { bohemia: bohemiaGenerators, fantasy: fantasyGenerators };

export const generatorsFor = (setting: GenSetting): GeneratorDef[] => GENERATORS[setting];

export function getGenerator(setting: GenSetting, kind: GenKind): GeneratorDef | undefined {
  return GENERATORS[setting].find((g) => g.kind === kind);
}

/** Run a generator; unknown kinds throw. */
export function runGenerator(setting: GenSetting, kind: GenKind, option?: string): GenResult {
  const g = getGenerator(setting, kind);
  if (!g) throw new Error(`Unknown generator ${setting}/${kind}`);
  return g.run(option);
}
