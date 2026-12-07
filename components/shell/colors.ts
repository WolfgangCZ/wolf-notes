import { locale, tr } from "@/lib/i18n";

/** Notebook / section colors (readable in light & dark). `name` is translated at call time. */
const COLORS = [
  { en: "Purple", cs: "Fialová", value: "#8b5cf6" },
  { en: "Red", cs: "Červená", value: "#e5484d" },
  { en: "Orange", cs: "Oranžová", value: "#f76b15" },
  { en: "Amber", cs: "Jantarová", value: "#e2a336" },
  { en: "Green", cs: "Zelená", value: "#30a46c" },
  { en: "Teal", cs: "Modrozelená", value: "#12a594" },
  { en: "Blue", cs: "Modrá", value: "#0090ff" },
  { en: "Indigo", cs: "Indigová", value: "#3e63dd" },
  { en: "Pink", cs: "Růžová", value: "#d6409f" },
  { en: "Gray", cs: "Šedá", value: "#8d8d86" },
];
export const itemColors = () => COLORS.map((c) => ({ name: tr(c.en, c.cs), value: c.value }));

export const colorFor = (c: string | null | undefined, fallback = "#8d8d86") => c || fallback;

export function relTime(iso: string): string {
  const d = new Date(iso);
  const s = (Date.now() - d.getTime()) / 1000;
  if (s < 60) return tr("just now", "právě teď");
  if (s < 3600) return tr(`${Math.floor(s / 60)} min ago`, `před ${Math.floor(s / 60)} min`);
  if (s < 86400) return tr(`${Math.floor(s / 3600)} h ago`, `před ${Math.floor(s / 3600)} h`);
  if (s < 86400 * 7) {
    const days = Math.floor(s / 86400);
    return tr(`${days} d ago`, days === 1 ? "před 1 dnem" : `před ${days} dny`);
  }
  return d.toLocaleDateString(locale(), { day: "numeric", month: "short", year: d.getFullYear() === new Date().getFullYear() ? undefined : "numeric" });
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
