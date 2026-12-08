#!/usr/bin/env node
// @ts-check
/**
 * Wolf Notes – restore a backup into a Supabase project (zero npm dependencies, Node 20+).
 *
 * Env (of the TARGET project):
 *   SUPABASE_URL          https://<ref>.supabase.co
 *   SUPABASE_SERVICE_KEY  service_role / secret key
 *
 * Usage (run from the root of the backup repo):
 *   node restore/restore.mjs --user <new-user-uuid>            restore everything
 *   node restore/restore.mjs --keep-user                       same project, same user (no id remapping)
 *
 * Options:
 *   --user <uuid>     auth user id in the target project that will own everything. All old user ids
 *                     (in user_id columns AND inside image paths) are replaced by this one.
 *   --keep-user       don't remap user ids (the original auth user still exists in the target project)
 *   --data <path>     folder with <table>.json files (default: data/) or a wolf-notes.json from the
 *                     in-app ZIP export
 *   --rev <commit>    read data/*.json as it was in that git commit of the backup repo
 *                     (e.g. a sha from "git log", or "HEAD~3"); images always come from images/
 *   --images <dir>    folder mirroring the bucket (default: images/)
 *   --tables a,b      only these tables (default: all)
 *   --page <id>       only this page (+ its images); implies --tables pages
 *   --skip-images     don't upload images
 *   --images-only     only upload images
 *   --dry-run         show what would be done, change nothing
 *
 * Rows are UPSERTED (insert or overwrite by primary key), so running it twice is safe.
 */

import { readFile, readdir, stat } from "node:fs/promises";
import path from "node:path";
import { execFileSync } from "node:child_process";

/** Restore order (foreign keys) and primary keys. */
const TABLES = [
  ["notebooks", "id"],
  ["sections", "id"],
  ["pages", "id"],
  ["page_versions", "id"],
  ["encounters", "id"],
  ["characters", "id"],
  ["combatant_presets", "id"],
  ["user_settings", "user_id"],
];
const GENERATED = ["fts"];
const BUCKET = "images";
const BATCH_ROWS = 200;
const BATCH_BYTES = 4 * 1024 * 1024;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MIME = /** @type {Record<string, string>} */ ({
  webp: "image/webp", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png",
  gif: "image/gif", svg: "image/svg+xml", avif: "image/avif",
});

// ------------------------------------------------------------------ args

/** @param {string} msg @returns {never} */
function fail(msg) {
  console.error(`ERROR: ${msg}`);
  process.exit(1);
}

const argv = process.argv.slice(2);
/** @param {string} name */
const flag = (name) => argv.includes(name);
/** @param {string} name */
const opt = (name) => {
  const i = argv.indexOf(name);
  if (i < 0) return undefined;
  const v = argv[i + 1];
  if (!v || v.startsWith("--")) fail(`${name} needs a value`);
  return v;
};

if (flag("--help") || flag("-h")) {
  console.log("See the header of restore/restore.mjs and RESTORE.md for usage.");
  process.exit(0);
}

const NEW_USER = opt("--user");
const KEEP_USER = flag("--keep-user");
const DATA = path.resolve(opt("--data") ?? "data");
const REV = opt("--rev");
const IMAGES = path.resolve(opt("--images") ?? "images");
const PAGE = opt("--page");
const ONLY_TABLES = PAGE ? ["pages"] : opt("--tables")?.split(",").map((s) => s.trim());
const SKIP_IMAGES = flag("--skip-images");
const IMAGES_ONLY = flag("--images-only");
const DRY = flag("--dry-run");

if (!KEEP_USER && !NEW_USER) fail("pass --user <new-user-uuid> (or --keep-user for the same project/user)");
if (NEW_USER && !UUID_RE.test(NEW_USER)) fail(`--user must be a uuid, got "${NEW_USER}"`);
if (ONLY_TABLES) for (const t of ONLY_TABLES) if (!TABLES.some(([n]) => n === t)) fail(`unknown table "${t}"`);

const SUPABASE_URL = (process.env.SUPABASE_URL ?? "").replace(/\/+$/, "");
const KEY = process.env.SUPABASE_SERVICE_KEY ?? "";
if (!SUPABASE_URL || !KEY) fail("set SUPABASE_URL and SUPABASE_SERVICE_KEY of the target project");

// ------------------------------------------------------------------ http

/** @param {string} urlPath @param {RequestInit} init */
async function request(urlPath, init) {
  let lastErr;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(SUPABASE_URL + urlPath, {
        ...init,
        headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, ...(init.headers ?? {}) },
        signal: AbortSignal.timeout(120_000),
      });
      if (res.ok) return res;
      const body = await res.text().catch(() => "");
      const err = new Error(`${init.method ?? "GET"} ${urlPath} -> HTTP ${res.status}: ${body.slice(0, 800)}`);
      if (res.status < 500 && res.status !== 429) throw Object.assign(err, { fatal: true });
      lastErr = err;
    } catch (e) {
      if (/** @type {any} */ (e).fatal) throw e;
      lastErr = e;
    }
    await new Promise((r) => setTimeout(r, 1500 * attempt));
  }
  throw lastErr;
}

// ------------------------------------------------------------------ data

/** @returns {Promise<Record<string, Record<string, any>[]>>} */
async function loadData() {
  if (REV) {
    /** @type {Record<string, Record<string, any>[]>} */
    const out = {};
    for (const [t] of TABLES) {
      try {
        const txt = execFileSync("git", ["show", `${REV}:data/${t}.json`], { maxBuffer: 1 << 30, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
        out[t] = JSON.parse(txt);
      } catch {
        console.warn(`  (no data/${t}.json in ${REV} – skipped)`);
      }
    }
    if (!Object.keys(out).length) fail(`nothing found in git revision "${REV}" (run this from the backup repo folder)`);
    return out;
  }
  const st = await stat(DATA).catch(() => fail(`data not found: ${DATA}`));
  if (st.isFile()) {
    const j = JSON.parse(await readFile(DATA, "utf8"));
    if (!j.tables) fail(`${DATA} is not a wolf-notes export (no "tables" key)`);
    return j.tables;
  }
  /** @type {Record<string, Record<string, any>[]>} */
  const out = {};
  for (const [t] of TABLES) {
    try {
      out[t] = JSON.parse(await readFile(path.join(DATA, `${t}.json`), "utf8"));
    } catch (e) {
      if (/** @type {any} */ (e).code !== "ENOENT") throw e;
      console.warn(`  (no ${t}.json – skipped)`);
    }
  }
  return out;
}

/** Replace every old user id (also inside image paths in page content) with the new one. */
function makeRemap(/** @type {Record<string, Record<string, any>[]>} */ data) {
  const old = new Set();
  for (const rows of Object.values(data)) for (const r of rows ?? []) if (r.user_id) old.add(String(r.user_id));
  old.delete(String(NEW_USER));
  if (KEEP_USER || !old.size) return { old, row: (/** @type {any} */ r) => r, path: (/** @type {string} */ p) => p };
  if (old.size > 1) console.warn(`  NOTE: backup contains ${old.size} users; all are mapped to ${NEW_USER}`);
  const re = new RegExp([...old].join("|"), "g");
  return {
    old,
    row: (/** @type {any} */ r) => JSON.parse(JSON.stringify(r).replace(re, /** @type {string} */ (NEW_USER))),
    path: (/** @type {string} */ p) => p.replace(re, /** @type {string} */ (NEW_USER)),
  };
}

/** Parents before children so the pages.parent_id foreign key is always satisfied. */
function sortPages(/** @type {Record<string, any>[]} */ pages) {
  const byId = new Map(pages.map((p) => [p.id, p]));
  /** @type {Record<string, any>[]} */
  const out = [];
  const done = new Set();
  const visit = (/** @type {any} */ p, depth = 0) => {
    if (done.has(p.id)) return;
    done.add(p.id);
    const parent = p.parent_id && byId.get(p.parent_id);
    if (parent && depth < 1000) visit(parent, depth + 1);
    out.push(p);
  };
  pages.forEach((p) => visit(p));
  return out;
}

/** @param {string} table @param {string} pk @param {Record<string, any>[]} rows */
async function upsert(table, pk, rows) {
  /** @type {Record<string, any>[]} */
  let batch = [];
  let bytes = 0;
  let n = 0;
  const flush = async () => {
    if (!batch.length) return;
    const body = JSON.stringify(batch);
    if (!DRY)
      await request(`/rest/v1/${table}?on_conflict=${pk}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=minimal" },
        body,
      });
    n += batch.length;
    batch = [];
    bytes = 0;
  };
  for (const r of rows) {
    const s = JSON.stringify(r).length;
    if (batch.length && (batch.length >= BATCH_ROWS || bytes + s > BATCH_BYTES)) await flush();
    batch.push(r);
    bytes += s;
  }
  await flush();
  return n;
}

/** @param {string} dir @param {string} [prefix] @returns {Promise<string[]>} */
async function walk(dir, prefix = "") {
  /** @type {string[]} */
  const out = [];
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of entries) {
    const rel = prefix ? `${prefix}/${e.name}` : e.name;
    if (e.isDirectory()) out.push(...(await walk(path.join(dir, e.name), rel)));
    else if (e.isFile() && !e.name.startsWith(".")) out.push(rel);
  }
  return out;
}

// ------------------------------------------------------------------ main

async function main() {
  console.log(`${DRY ? "[DRY RUN] " : ""}Restoring ${REV ? `backup from commit ${REV}` : "backup"} into ${SUPABASE_URL}`);
  const data = await loadData();
  const remap = makeRemap(data);
  if (remap.old.size && !KEEP_USER) console.log(`  user id ${[...remap.old].join(", ")} -> ${NEW_USER}`);

  /** @type {Set<string> | null} images to upload (null = all) */
  let wantImages = null;

  if (!IMAGES_ONLY) {
    for (const [table, pk] of TABLES) {
      if (ONLY_TABLES && !ONLY_TABLES.includes(table)) continue;
      let rows = data[table];
      if (!rows) continue;
      if (PAGE) {
        rows = rows.filter((r) => r.id === PAGE);
        if (!rows.length) fail(`page ${PAGE} not found in the backup`);
        wantImages = new Set(rows.flatMap((r) => r.image_paths ?? []));
        console.log(`  page "${rows[0].title}" (last edited ${rows[0].updated_at})`);
      }
      rows = rows.map((r) => {
        const c = remap.row({ ...r });
        for (const g of GENERATED) delete c[g];
        return c;
      });
      if (table === "pages") rows = sortPages(rows);
      // duplicates after remapping (e.g. user_settings of 2 old users) -> keep the last
      rows = [...new Map(rows.map((r) => [r[pk], r])).values()];
      const n = await upsert(table, pk, rows);
      console.log(`  ${table}: ${n} rows ${DRY ? "would be " : ""}upserted`);
    }
  }

  if (!SKIP_IMAGES && (!ONLY_TABLES || PAGE || IMAGES_ONLY)) {
    let files = await walk(IMAGES);
    if (wantImages) {
      const want = wantImages;
      files = files.filter((f) => want.has(f));
    }
    let i = 0;
    for (const rel of files) {
      const target = remap.path(rel);
      const ext = rel.split(".").pop()?.toLowerCase() ?? "";
      if (!DRY) {
        const body = await readFile(path.join(IMAGES, ...rel.split("/")));
        await request(`/storage/v1/object/${BUCKET}/${target.split("/").map(encodeURIComponent).join("/")}`, {
          method: "POST",
          headers: { "Content-Type": MIME[ext] ?? "application/octet-stream", "x-upsert": "true", "cache-control": "max-age=31536000" },
          body,
        });
      }
      i++;
      if (i % 25 === 0 || i === files.length) console.log(`  images: ${i}/${files.length}`);
    }
    if (!files.length) console.log("  images: none found");
  }
  console.log(DRY ? "Dry run finished – nothing was changed." : "Restore finished.");
}

main().catch((e) => {
  console.error(`ERROR: ${e?.message ?? e}`);
  process.exit(1);
});
