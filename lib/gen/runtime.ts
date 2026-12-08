/**
 * Per-setting runtime built from the loaded JSON data: name generators, the NPC data pack and the
 * quick-table generators. Generation is synchronous once `ensureSetting()` has resolved.
 */
import { createBohemiaNames } from "./bohemia/names";
import { createBohemiaNpcPack } from "./bohemia/npc-data";
import { createBohemiaGenerators } from "./bohemia/tables";
import { clearGenDataCache, type GenData, type JsonFetcher, loadGenData } from "./data";
import { createFantasyNames } from "./fantasy/names";
import { createFantasyNpcPack } from "./fantasy/npc-data";
import { createFantasyGenerators } from "./fantasy/tables";
import type { GeneratorDef, GenSetting, NpcPack } from "./types";

export interface SettingRuntime {
  setting: GenSetting;
  data: GenData;
  pack: NpcPack;
  generators: GeneratorDef[];
  /** A random village / town name. */
  placeName: () => string;
  /** A random tavern name. */
  innName: () => string;
  /** Town name (Bohemia: invented, not a real town, when `invented`). */
  townName: (invented?: boolean) => string;
  villageName: () => string;
  shopName: (kind: string) => string;
}

const runtimes: Partial<Record<GenSetting, SettingRuntime>> = {};

export function buildRuntime(data: GenData): SettingRuntime {
  if (data.setting === "bohemia") {
    const names = createBohemiaNames(data);
    const pack = createBohemiaNpcPack(data, names);
    return {
      setting: "bohemia",
      data,
      pack,
      generators: createBohemiaGenerators(data, names, pack),
      placeName: () => (Math.random() < 0.6 ? names.bohemiaVillageName() : names.bohemiaTownName()),
      innName: names.bohemiaTavernName,
      townName: (invented) => (invented ? names.bohemiaInventedTownName() : names.bohemiaTownName()),
      villageName: names.bohemiaVillageName,
      shopName: names.bohemiaShopName,
    };
  }
  const names = createFantasyNames(data);
  const pack = createFantasyNpcPack(data, names);
  return {
    setting: "fantasy",
    data,
    pack,
    generators: createFantasyGenerators(data, names, pack),
    placeName: names.townName,
    innName: names.tavernName,
    townName: () => names.townName(),
    villageName: () => names.townName(),
    shopName: names.shopName,
  };
}

export function hasRuntime(setting: GenSetting): boolean {
  return !!runtimes[setting];
}

/** The loaded runtime; throws when `ensureSetting(setting)` has not finished yet. */
export function getRuntime(setting: GenSetting): SettingRuntime {
  const rt = runtimes[setting];
  if (!rt) throw new Error(`Generator data for "${setting}" is not loaded yet`);
  return rt;
}

/** Load the JSON tables of a setting (memoized) and build its runtime. */
export async function ensureSetting(setting: GenSetting, fetcher?: JsonFetcher): Promise<SettingRuntime> {
  const have = runtimes[setting];
  if (have) return have;
  const data = await loadGenData(setting, fetcher);
  const rt = runtimes[setting] ?? buildRuntime(data);
  runtimes[setting] = rt;
  return rt;
}

/** Drop a loaded setting so the next `ensureSetting` fetches the JSON again. */
export function reloadSetting(setting: GenSetting) {
  delete runtimes[setting];
  clearGenDataCache(setting);
}
