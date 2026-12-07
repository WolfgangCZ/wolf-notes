/** Name generators for both settings (thin dispatch over the loaded setting runtime, see ./runtime). */
import { getRuntime } from "./runtime";
import type { Gender, GenSetting } from "./types";

/** Full name for an origin (fantasy ancestry id or Bohemian estate id). */
export function generateName(setting: GenSetting, originId: string, gender: Gender): string {
  return getRuntime(setting).pack.makeName(originId, setting === "bohemia" && gender === "n" ? "m" : gender);
}

export function placeName(setting: GenSetting): string {
  return getRuntime(setting).placeName();
}

export function innName(setting: GenSetting): string {
  return getRuntime(setting).innName();
}
