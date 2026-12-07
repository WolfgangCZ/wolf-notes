/** Notebook / section colors (readable in light & dark). */
export const ITEM_COLORS = [
  { name: "Purple", value: "#8b5cf6" },
  { name: "Red", value: "#e5484d" },
  { name: "Orange", value: "#f76b15" },
  { name: "Amber", value: "#e2a336" },
  { name: "Green", value: "#30a46c" },
  { name: "Teal", value: "#12a594" },
  { name: "Blue", value: "#0090ff" },
  { name: "Indigo", value: "#3e63dd" },
  { name: "Pink", value: "#d6409f" },
  { name: "Gray", value: "#8d8d86" },
];

export const colorFor = (c: string | null | undefined, fallback = "#8d8d86") => c || fallback;

export function relTime(iso: string): string {
  const d = new Date(iso);
  const s = (Date.now() - d.getTime()) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)} d ago`;
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: d.getFullYear() === new Date().getFullYear() ? undefined : "numeric" });
}

/** Move an item up/down within an ordered list, renumbering positions 0..n-1 (only changed rows are written). */
export function moveInList<T extends { id: string; position: number }>(
  list: T[],
  id: string,
  dir: -1 | 1,
  update: (id: string, patch: { position: number }) => Promise<void>,
): Promise<unknown> {
  const order = [...list];
  const i = order.findIndex((x) => x.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= order.length) return Promise.resolve();
  [order[i], order[j]] = [order[j], order[i]];
  return Promise.all(order.map((x, idx) => (x.position !== idx ? update(x.id, { position: idx }) : null)));
}
