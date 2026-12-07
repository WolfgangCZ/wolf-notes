/** Quick random tables for both settings. */
import { getRuntime } from "./runtime";
import type { GenKind, GenResult, GeneratorDef, GenSetting } from "./types";

export type { GenKind, GenLine, GenResult, GeneratorDef } from "./types";

export const generatorsFor = (setting: GenSetting): GeneratorDef[] => getRuntime(setting).generators;

export function getGenerator(setting: GenSetting, kind: GenKind): GeneratorDef | undefined {
  return getRuntime(setting).generators.find((g) => g.kind === kind);
}

/** Run a generator; unknown kinds throw. */
export function runGenerator(setting: GenSetting, kind: GenKind, option?: string): GenResult {
  const g = getGenerator(setting, kind);
  if (!g) throw new Error(`Unknown generator ${setting}/${kind}`);
  return g.run(option);
}
