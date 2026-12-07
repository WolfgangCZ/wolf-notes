/** Name generators for both settings (thin dispatch over the setting packs). */
import { bohemiaName, bohemiaShopName, bohemiaTavernName, bohemiaTownName, bohemiaVillageName } from "./bohemia/names";
import { fantasyName, shipName, shopName, tavernName, townName } from "./fantasy/names";
import type { Gender, GenSetting } from "./types";

export { bohemiaName, bohemiaShopName, bohemiaTavernName, bohemiaTownName, bohemiaVillageName };
export { fantasyName, shipName, shopName, tavernName, townName };

/** Full name for an origin (fantasy ancestry id or Bohemian estate id). */
export function generateName(setting: GenSetting, originId: string, gender: Gender): string {
  return setting === "bohemia" ? bohemiaName(originId, gender === "n" ? "m" : gender) : fantasyName(originId, gender);
}

export function placeName(setting: GenSetting): string {
  return setting === "bohemia" ? (Math.random() < 0.6 ? bohemiaVillageName() : bohemiaTownName()) : townName();
}

export function innName(setting: GenSetting): string {
  return setting === "bohemia" ? bohemiaTavernName() : tavernName();
}
