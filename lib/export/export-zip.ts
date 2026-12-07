"use client";

import { supabase, currentUserId } from "../supabase";
import { downloadImage, IMAGE_BUCKET } from "../images";
import { exportNotes } from "./tiptap-to-md.mjs";
import { getLang, tr } from "../i18n";

/** Tables included in data/wolf-notes.json, with the column used for stable ordering. */
const TABLES = [
  ["notebooks", "id"],
  ["sections", "id"],
  ["pages", "id"],
  ["page_versions", "id"],
  ["encounters", "id"],
  ["combatant_presets", "id"],
  ["user_settings", "user_id"],
] as const;

type Row = Record<string, unknown>;
const PAGE_SIZE = 1000; // Supabase's default max rows per request

async function loadAll(table: string, orderBy: string): Promise<Row[]> {
  const rows: Row[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase()
      .from(table)
      .select("*")
      .order(orderBy, { ascending: true })
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw new Error(`${table}: ${error.message}`);
    for (const r of (data ?? []) as Row[]) {
      delete r.fts; // generated search column: noise, and can't be inserted on restore
      rows.push(r);
    }
    if (!data || data.length < PAGE_SIZE) return rows;
  }
}

/** All object paths in the user's image folder (falls back to [] if listing fails). */
async function listImages(uid: string): Promise<string[]> {
  const out: string[] = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const { data, error } = await supabase()
      .storage.from(IMAGE_BUCKET)
      .list(uid, { limit: PAGE_SIZE, offset, sortBy: { column: "name", order: "asc" } });
    if (error || !data) return out;
    for (const o of data) if (o.id) out.push(`${uid}/${o.name}`);
    if (data.length < PAGE_SIZE) return out;
  }
}

async function mapLimit<T>(items: T[], limit: number, fn: (item: T) => Promise<void>) {
  let i = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) await fn(items[i++]);
  });
  await Promise.all(workers);
}

const today = () => {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const README_EN = (date: string, stats: string, failed: string[]) => `Wolf Notes export (${date})
================================

Contents
--------
INDEX.md                  Table of contents with links to every page.
<Notebook>/<Section>/<Page>.md
                          Every page as Markdown (readable in any editor, Obsidian, GitHub, ...).
                          Sub-pages are in a folder named after their parent page.
                          Links between pages and to images are relative links.
                          The block at the top of each file (between ---) holds title, id, tags, dates.
images/<user id>/<file>   All uploaded images, same paths as in the storage bucket.
data/wolf-notes.json      Raw rows of all database tables (including trash and page history).
                          This is the authoritative copy used for a full restore.

${stats}
${failed.length ? `\nWARNING: ${failed.length} image(s) could not be downloaded:\n${failed.map((f) => "  " + f).join("\n")}\n` : ""}
Restore
-------
The Markdown files are for reading. To restore everything into the app use data/wolf-notes.json
and the images/ folder with the restore script from the backup repository
(restore/restore.mjs --data data/wolf-notes.json --images images --user <new user id>),
see RESTORE.md there.
`;

const README_CS = (date: string, stats: string, failed: string[]) => `Export Wolf Notes (${date})
===========================

Obsah
-----
INDEX.md                  Obsah s odkazy na všechny stránky.
<Sešit>/<Oddíl>/<Stránka>.md
                          Každá stránka jako Markdown (čitelné v libovolném editoru, Obsidianu, na GitHubu, ...).
                          Podstránky jsou ve složce pojmenované podle nadřazené stránky.
                          Odkazy mezi stránkami a na obrázky jsou relativní.
                          Blok na začátku každého souboru (mezi ---) obsahuje název, id, štítky a data.
images/<id uživatele>/<soubor>
                          Všechny nahrané obrázky, se stejnými cestami jako v úložišti.
data/wolf-notes.json      Surové řádky všech databázových tabulek (včetně koše a historie stránek).
                          Toto je závazná kopie pro úplnou obnovu.

${stats}
${failed.length ? `\nUPOZORNĚNÍ: některé obrázky (${failed.length}) se nepodařilo stáhnout:\n${failed.map((f) => "  " + f).join("\n")}\n` : ""}
Obnova
------
Soubory Markdown slouží ke čtení. Pro úplnou obnovu do aplikace použijte data/wolf-notes.json
a složku images/ se skriptem pro obnovu z repozitáře se zálohami
(restore/restore.mjs --data data/wolf-notes.json --images images --user <id nového uživatele>),
viz tamní RESTORE.md.
`;

const README = (date: string, stats: string, failed: string[]) =>
  getLang() === "cs" ? README_CS(date, stats, failed) : README_EN(date, stats, failed);

const TABLE_LABELS: Record<string, [string, string]> = {
  notebooks: ["notebooks", "sešity"],
  sections: ["sections", "oddíly"],
  pages: ["pages", "stránky"],
  page_versions: ["page versions", "historii stránek"],
  encounters: ["encounters", "střetnutí"],
  combatant_presets: ["combatant presets", "šablony bojovníků"],
  user_settings: ["user settings", "nastavení"],
};

/**
 * Export everything (Markdown notes, images, raw JSON) as a ZIP and trigger a browser download
 * `wolf-notes-YYYY-MM-DD.zip`.
 */
export async function exportAllAsZip(onProgress?: (msg: string) => void): Promise<void> {
  const progress = (m: string) => onProgress?.(m);
  const { default: JSZip } = await import("jszip");

  // ---------------------------------------------------------------- data
  const tables: Record<string, Row[]> = {};
  for (const [table, orderBy] of TABLES) {
    const [en, cs] = TABLE_LABELS[table] ?? [table.replace(/_/g, " "), table.replace(/_/g, " ")];
    progress(tr(`Loading ${en}…`, `Načítám ${cs}…`));
    tables[table] = await loadAll(table, orderBy);
  }

  const zip = new JSZip();
  const date = today();

  // ---------------------------------------------------------------- notes
  progress(tr("Converting pages…", "Převádím stránky…"));
  const { files } = exportNotes(
    {
      notebooks: tables.notebooks as never,
      sections: tables.sections as never,
      pages: tables.pages as never,
    },
    { notesRoot: "", imagesRoot: "images", indexFile: "INDEX.md", reserved: ["images", "data"] },
  );
  for (const f of files) zip.file(f.path, f.content);

  // ---------------------------------------------------------------- images
  const uid = await currentUserId();
  const paths = new Set<string>(uid ? await listImages(uid) : []);
  // also anything referenced by pages (in case listing was incomplete)
  for (const p of tables.pages) for (const ip of (p.image_paths as string[] | null) ?? []) paths.add(ip);
  const imageList = [...paths].sort();
  const failed: string[] = [];
  let done = 0;
  await mapLimit(imageList, 4, async (path) => {
    try {
      const blob = await downloadImage(path);
      zip.file(`images/${path}`, blob, { binary: true, compression: "STORE" }); // already compressed
    } catch {
      failed.push(path);
    }
    done++;
    progress(tr(`Images ${done}/${imageList.length}`, `Obrázky ${done}/${imageList.length}`));
  });

  // ---------------------------------------------------------------- raw json + readme
  zip.file(
    "data/wolf-notes.json",
    JSON.stringify({ format: "wolf-notes-export", version: 1, exported_at: new Date().toISOString(), tables }, null, 2),
  );
  const nPages = files.filter((f) => f.pageId).length;
  const nNotebooks = tables.notebooks.filter((n) => !n.deleted_at).length;
  const nSections = tables.sections.filter((s) => !s.deleted_at).length;
  const nImages = imageList.length - failed.length;
  const stats = tr(
    `Exported: ${nPages} pages, ${nNotebooks} notebooks, ${nSections} sections, ${nImages} images.`,
    `Exportováno: stránky ${nPages}, sešity ${nNotebooks}, oddíly ${nSections}, obrázky ${nImages}.`,
  );
  zip.file("README.txt", README(date, stats, failed));

  // ---------------------------------------------------------------- pack + download
  const blob = await zip.generateAsync(
    { type: "blob", compression: "DEFLATE", compressionOptions: { level: 6 } },
    (meta) => progress(tr(`Packing ${Math.round(meta.percent)} %`, `Balím ${Math.round(meta.percent)} %`)),
  );
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `wolf-notes-${date}.zip`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  progress(
    failed.length
      ? tr(`Done – ${failed.length} image(s) failed, see README.txt`, `Hotovo – obrázky, které selhaly: ${failed.length}, viz README.txt`)
      : tr("Done", "Hotovo"),
  );
}
