/**
 * Battle sketch on a square grid (TipTap node `battlemap`, components/editor/nodes/BattleMap.tsx).
 * Meant to be redrawn by hand on a squared mat: one character per square, one row per line.
 *   "#" wall   "." floor   " " nothing (outside)   "D" door   "W" window   "T" table   "c" stool / bench
 *   "B" counter   "b" barrel / tub   "F" fire   "S" stairs / ladder / footbridge   "~" water   "t" tree / bush
 *   "x" crate / chest   "h" bed / straw   "=" fence / railing   "P" pillar   "V" wagon   "1"–"9" numbered spot
 * Numbered spots are explained in the node's `note` ("1 = the tub with the body").
 */
import { tr } from "./i18n";

export const BATTLEMAP_MAX = 40;

export const TILE_CHARS = ["#", ".", " ", "D", "W", "T", "c", "B", "b", "F", "S", "~", "t", "x", "h", "=", "P", "V", "1", "2", "3", "4", "5", "6", "7", "8", "9"] as const;

export function tileName(ch: string): string {
  switch (ch) {
    case "#":
      return tr("Wall", "Zeď");
    case ".":
      return tr("Floor", "Podlaha");
    case " ":
      return tr("Nothing", "Nic");
    case "D":
      return tr("Door", "Dveře");
    case "W":
      return tr("Window", "Okno");
    case "T":
      return tr("Table", "Stůl");
    case "c":
      return tr("Stool / bench", "Stolička / lavice");
    case "B":
      return tr("Counter", "Pult");
    case "b":
      return tr("Barrel / tub", "Sud / káď");
    case "F":
      return tr("Fire", "Oheň");
    case "S":
      return tr("Stairs / ladder / footbridge", "Schody / žebřík / lávka");
    case "~":
      return tr("Water", "Voda");
    case "t":
      return tr("Tree / bush", "Strom / keř");
    case "x":
      return tr("Crate / chest", "Bedna / truhla");
    case "h":
      return tr("Bed / straw", "Lůžko / sláma");
    case "=":
      return tr("Fence / railing", "Plot / zábradlí");
    case "P":
      return tr("Pillar", "Sloup");
    case "V":
      return tr("Wagon", "Vůz");
    default:
      return /^[1-9]$/.test(ch) ? tr("Numbered spot", "Očíslované místo") : ch;
  }
}

const VALID = new Set<string>(TILE_CHARS);

/** Rows of equal length (padded with "nothing"); unknown characters become floor. */
export function parseRows(raw: unknown): string[] {
  const lines = String(raw ?? "")
    .replace(/\r/g, "")
    .split("\n")
    .slice(0, BATTLEMAP_MAX)
    .map((l) => [...l.slice(0, BATTLEMAP_MAX)].map((c) => (VALID.has(c) ? c : ".")).join(""));
  const w = Math.max(1, ...lines.map((l) => l.length));
  return (lines.length ? lines : ["."]).map((l) => l.padEnd(w, " "));
}

/** An empty room with walls around. */
export function emptyRoom(cols = 12, rows = 8): string {
  return Array.from({ length: rows }, (_, y) => (y === 0 || y === rows - 1 ? "#".repeat(cols) : `#${".".repeat(cols - 2)}#`)).join("\n");
}

/** Tile characters used in the sketch, in legend order (without floor and nothing). */
export function usedTiles(rows: string[]): string[] {
  const all = new Set(rows.join(""));
  const out = TILE_CHARS.filter((c) => all.has(c) && c !== "." && c !== " " && !/[1-9]/.test(c)) as string[];
  if ([...all].some((c) => /[1-9]/.test(c))) out.push("1");
  return out;
}
