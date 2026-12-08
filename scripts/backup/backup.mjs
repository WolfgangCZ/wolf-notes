#!/usr/bin/env node
// @ts-check
/**
 * Wolf Notes – nightly off-site backup (runs in GitHub Actions of the private backup repo).
 *
 * Zero npm dependencies: Node 20+ global fetch + plain Supabase REST (PostgREST + Storage).
 *
 * Env:
 *   SUPABASE_URL          https://<ref>.supabase.co
 *   SUPABASE_SERVICE_KEY  service_role / secret key (bypasses RLS – never expose)
 *   OUT_DIR               working tree of the backup repo (default: cwd)
 *   FORCE=1               back up even if nothing changed since the last run
 *   GITHUB_OUTPUT         (set by Actions) receives `skip=true|false`
 *
 * Usage:
 *   node backup.mjs           check for changes, back up if there are any (default)
 *   node backup.mjs check     only check; prints result and writes skip=… to $GITHUB_OUTPUT
 *
 * Writes into OUT_DIR:
 *   data/<table>.json         all rows (incl. trash + history), sorted by id, pretty printed
 *   data/storage_images.json  list of image objects (name, size, mimetype, created_at)
 *   notes/…/*.md              every page as Markdown (regenerated from scratch each run)
 *   notes/README.md           table of contents
 *   images/<uid>/<file>       image files, incremental; never deleted
 *   state.json                { lastChange, lastRun, counts }
 */

import { mkdir, readFile, writeFile, rm, rename, stat, appendFile } from "node:fs/promises";
import path from "node:path";
import { exportNotes } from "../../lib/export/tiptap-to-md.mjs";

/** Tables to back up, in restore (dependency) order, with their primary key. */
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
/** Columns dropped from the dump (generated, can't be inserted on restore, noisy in diffs). */
const DROP_COLUMNS = new Set(["fts"]);
const BUCKET = "images";
const PAGE_SIZE = 1000;
const DOWNLOAD_CONCURRENCY = 8;

const major = Number(process.versions.node.split(".")[0]);
if (major < 20) fail(`Node 20+ required (found ${process.versions.node})`);

const SUPABASE_URL = (process.env.SUPABASE_URL ?? "").replace(/\/+$/, "");
const KEY = process.env.SUPABASE_SERVICE_KEY ?? "";
const OUT_DIR = path.resolve(process.env.OUT_DIR || process.cwd());
const FORCE = /^(1|true|yes)$/i.test(process.env.FORCE ?? "");
const MODE = process.argv[2] ?? "run";

if (!SUPABASE_URL || !KEY) fail("SUPABASE_URL and SUPABASE_SERVICE_KEY must be set");
if (!["run", "check"].includes(MODE)) fail(`Unknown mode "${MODE}" (use "check" or nothing)`);

/** @param {string} msg @returns {never} */
function fail(msg) {
  console.error(`ERROR: ${msg}`);
  process.exit(1);
}

// ------------------------------------------------------------------ http

const HEADERS = { apikey: KEY, Authorization: `Bearer ${KEY}` };

/**
 * fetch with retries for network errors / 5xx / 429.
 * @param {string} urlPath path below SUPABASE_URL
 * @param {RequestInit} [init]
 * @returns {Promise<Response>}
 */
async function request(urlPath, init = {}) {
  const url = SUPABASE_URL + urlPath;
  let lastErr;
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const res = await fetch(url, {
        ...init,
        headers: { ...HEADERS, ...(init.headers ?? {}) },
        signal: AbortSignal.timeout(120_000),
      });
      if (res.ok) return res;
      const body = await res.text().catch(() => "");
      const err = new Error(`${init.method ?? "GET"} ${urlPath} -> HTTP ${res.status}: ${body.slice(0, 500)}`);
      if (res.status < 500 && res.status !== 429) throw Object.assign(err, { fatal: true });
      lastErr = err;
    } catch (e) {
      if (/** @type {any} */ (e).fatal) throw e;
      lastErr = e;
    }
    if (attempt < 4) await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
  }
  throw lastErr;
}

/** @param {string} urlPath @param {RequestInit} [init] */
const json = async (urlPath, init) => (await request(urlPath, init)).json();

// ------------------------------------------------------------------ supabase

/** @returns {Promise<string | null>} */
async function lastChange() {
  const v = await json("/rest/v1/rpc/last_change", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}",
  });
  return v == null ? null : String(v);
}

/** Ids of real (non-guest) accounts – guest sandboxes are not backed up. @returns {Promise<string[]>} */
async function ownerIds() {
  const v = await json("/rest/v1/rpc/backup_user_ids", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}",
  });
  if (!Array.isArray(v)) throw new Error("backup_user_ids: unexpected response");
  return v.map((x) => String(typeof x === "object" && x ? Object.values(x)[0] : x));
}

/** @param {string} table @param {string} pk @param {string[]} owners @returns {Promise<Record<string, any>[]>} */
async function fetchTable(table, pk, owners) {
  const filter = `&user_id=in.(${owners.join(",")})`;
  /** @type {Record<string, any>[]} */
  const rows = [];
  // keep paging until an empty page (works whatever the server's max-rows setting is)
  for (;;) {
    const page = await json(`/rest/v1/${table}?select=*${filter}&order=${pk}.asc&limit=${PAGE_SIZE}&offset=${rows.length}`);
    if (!Array.isArray(page)) throw new Error(`${table}: unexpected response`);
    if (!page.length) break;
    for (const r of page) {
      for (const c of DROP_COLUMNS) delete r[c];
      rows.push(r);
    }
  }
  rows.sort((a, b) => (String(a[pk]) < String(b[pk]) ? -1 : String(a[pk]) > String(b[pk]) ? 1 : 0));
  return rows;
}

/**
 * Recursively list all objects in the bucket.
 * @param {string} prefix
 * @returns {Promise<{ name: string, size: number | null, mimetype: string | null, created_at: string | null }[]>}
 */
async function listObjects(prefix = "") {
  /** @type {{ name: string, size: number | null, mimetype: string | null, created_at: string | null }[]} */
  const out = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const items = await json(`/storage/v1/object/list/${BUCKET}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prefix, limit: PAGE_SIZE, offset, sortBy: { column: "name", order: "asc" } }),
    });
    if (!Array.isArray(items)) throw new Error("storage list: unexpected response");
    for (const it of items) {
      const full = prefix ? `${prefix}/${it.name}` : it.name;
      if (it.id == null) out.push(...(await listObjects(full))); // folder
      else if (it.name !== ".emptyFolderPlaceholder")
        out.push({
          name: full,
          size: it.metadata?.size ?? null,
          mimetype: it.metadata?.mimetype ?? null,
          created_at: it.created_at ?? null,
        });
    }
    if (items.length < PAGE_SIZE) break;
  }
  return out;
}

/** @param {string} objectPath @returns {Promise<Buffer>} */
async function downloadObject(objectPath) {
  const enc = objectPath.split("/").map(encodeURIComponent).join("/");
  const res = await request(`/storage/v1/object/authenticated/${BUCKET}/${enc}`);
  return Buffer.from(await res.arrayBuffer());
}

// ------------------------------------------------------------------ fs helpers

/** @param {string} rel */
const out = (rel) => path.join(OUT_DIR, ...rel.split("/"));

/** @param {string} rel @param {string | Buffer} content */
async function writeOut(rel, content) {
  const file = out(rel);
  await mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp-${process.pid}`;
  await writeFile(tmp, content);
  await rename(tmp, file);
}

/** @param {string} file */
async function exists(file) {
  try {
    return (await stat(file)).size > 0;
  } catch {
    return false;
  }
}

/**
 * @template T
 * @param {T[]} items @param {number} limit @param {(item: T) => Promise<void>} fn
 */
async function mapLimit(items, limit, fn) {
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (i < items.length) await fn(items[i++]);
    }),
  );
}

/** @param {string} key @param {string} value */
async function ghOutput(key, value) {
  if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, `${key}=${value}\n`);
}

// ------------------------------------------------------------------ main

async function readState() {
  try {
    return JSON.parse(await readFile(out("state.json"), "utf8"));
  } catch {
    return {};
  }
}

async function main() {
  const t0 = Date.now();
  const state = await readState();
  const change = await lastChange();
  const unchanged = state.lastChange !== undefined && state.lastChange === change;

  if (unchanged && !FORCE) {
    console.log(`No changes since ${change ?? "(empty database)"} (last backup run ${state.lastRun ?? "?"}).`);
    await ghOutput("skip", "true");
    return;
  }
  console.log(
    state.lastChange === undefined
      ? "No previous backup state – full backup."
      : unchanged
        ? "FORCE=1 – backing up although nothing changed."
        : `Changes detected: ${state.lastChange} -> ${change}`,
  );
  if (MODE === "check") {
    await ghOutput("skip", "false");
    return;
  }

  // ---- tables
  /** @type {Record<string, Record<string, any>[]>} */
  const data = {};
  const owners = await ownerIds();
  if (!owners.length) throw new Error("no owner accounts found");
  for (const [table, pk] of TABLES) {
    data[table] = await fetchTable(table, pk, owners);
    await writeOut(`data/${table}.json`, JSON.stringify(data[table], null, 2) + "\n");
    console.log(`  data/${table}.json: ${data[table].length} rows`);
  }

  // ---- notes (regenerated from scratch so renamed/deleted pages disappear)
  const { files } = exportNotes(/** @type {any} */ (data), {
    notesRoot: "notes",
    imagesRoot: "images",
    indexFile: "notes/README.md",
  });
  await rm(out("notes"), { recursive: true, force: true });
  for (const f of files) await writeOut(f.path, f.content);
  const pageCount = files.filter((f) => f.pageId).length;
  console.log(`  notes/: ${pageCount} pages`);

  // ---- images (incremental, never deleted)
  const objects = (await Promise.all(owners.map((uid) => listObjects(uid)))).flat();
  objects.sort((a, b) => (a.name < b.name ? -1 : 1));
  await writeOut("data/storage_images.json", JSON.stringify(objects, null, 2) + "\n");
  const missing = [];
  for (const o of objects) if (!(await exists(out(`images/${o.name}`)))) missing.push(o);
  let downloaded = 0;
  /** @type {string[]} */
  const failed = [];
  await mapLimit(missing, DOWNLOAD_CONCURRENCY, async (o) => {
    try {
      await writeOut(`images/${o.name}`, await downloadObject(o.name));
      downloaded++;
    } catch (e) {
      failed.push(`${o.name}: ${/** @type {Error} */ (e).message}`);
    }
  });
  console.log(`  images/: ${objects.length} in bucket, ${downloaded} new`);

  // images referenced by live pages but not in the bucket (informational)
  const inBucket = new Set(objects.map((o) => o.name));
  const dangling = new Set();
  for (const p of data.pages) if (!p.deleted_at) for (const ip of p.image_paths ?? []) if (!inBucket.has(ip)) dangling.add(ip);
  if (dangling.size) console.warn(`  WARNING: ${dangling.size} image(s) referenced by pages are missing in storage`);

  if (failed.length) {
    // don't record state: next night retries. Fail so GitHub e-mails the owner.
    throw new Error(`${failed.length} image download(s) failed:\n  ${failed.join("\n  ")}`);
  }

  // ---- state
  const counts = Object.fromEntries(Object.entries(data).map(([t, r]) => [t, r.length]));
  Object.assign(counts, { notes: pageCount, images: objects.length });
  await writeOut("state.json", JSON.stringify({ lastChange: change, lastRun: new Date().toISOString(), counts }, null, 2) + "\n");
  await ghOutput("skip", "false");

  const summary = [
    `Backup finished in ${((Date.now() - t0) / 1000).toFixed(1)} s`,
    ...Object.entries(counts).map(([k, v]) => `- ${k}: ${v}`),
    `- new images downloaded: ${downloaded}`,
    dangling.size ? `- WARNING: ${dangling.size} referenced image(s) missing in storage` : "",
  ].filter(Boolean);
  console.log(summary.join("\n"));
  if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, `### Wolf Notes backup\n\n${summary.join("\n")}\n`);
}

main().catch((e) => {
  console.error(`ERROR: ${e?.stack ?? e}`);
  process.exit(1);
});
