#!/usr/bin/env node
/**
 * Validates the generator tables in public/gen/<setting>/ (zero dependencies, Node 20+).
 *
 *   npm run check:gen            (also runs automatically before `npm run build`)
 *   node scripts/check-gen.mjs [--quiet]
 *
 * For every setting folder with an index.json manifest it checks: valid JSON, an `items` array,
 * the item shape required by the manifest (`schema` + `fields`), known {placeholders}, well-formed
 * {m|f} gender alternations, valid dice formulas, and warns about duplicates / ignored keys.
 * Prints a summary (file → item count) and exits with 1 when there is any error.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const GEN = join(ROOT, "public", "gen");
const quiet = process.argv.includes("--quiet");

/** Placeholders the code always provides (pronouns are case-insensitive: {They}, {their}, ...). */
const BUILTIN = new Set(["name", "first", "occupation"]);
const PRONOUNS = new Set(["they", "them", "their", "theirs", "themself"]);
const SCHEMAS = new Set(["strings", "lists", "records"]);
const FIELD_TYPES = new Set(["string", "number", "boolean", "dice", "enum", "object", "ages", "string[]", "number[]", "enum[]", "object[]"]);
const AGE_KEYS = ["young", "adult", "middle", "old", "venerable"];
/** Same as DICE_IN_TEXT in lib/gen/text.ts. */
const DICE_IN_TEXT = /\b\d{1,3}d(?:\d{1,4}|%)(?:\s?[+-]\s?\d{1,4}(?!d))?\b/g;

let errors = 0;
let warnings = 0;
const rel = (p) => relative(ROOT, p).replace(/\\/g, "/");
const error = (where, msg) => {
  errors++;
  console.error(`ERROR  ${where}: ${msg}`);
};
const warn = (where, msg) => {
  warnings++;
  if (!quiet) console.warn(`warn   ${where}: ${msg}`);
};

// ------------------------------------------------------------------ dice (mirror of lib/dice.ts `roll` parsing)

const TERM_RE = /^(\d*)d(\d+|%)((?:k[hl]?|d[hl]?)\d+)?(!)?$/;
const ADV_RE = /(^|[^a-z0-9áčďéěíňóřšťúůýž])(advantage|adv|výhodou|výhoda|výh|vyhodou|vyhoda|vyh|disadvantage|dis|nevýhodou|nevýhoda|nevýh|nevyhodou|nevyhoda|nevyh)(?![a-z0-9áčďéěíňóřšťúůýž])/;

function diceProblem(raw) {
  let f = String(raw).trim().toLowerCase();
  if (ADV_RE.test(f)) f = f.replace(ADV_RE, "$1").trim() || "1d20";
  const compact = f.replace(/\s+/g, "");
  if (!compact) return "empty formula";
  const tokens = compact.match(/[+-]?[^+-]+/g);
  if (!tokens || tokens.join("") !== compact) return "can't parse";
  if (tokens.length > 50) return "too many terms";
  for (const tok of tokens) {
    const body = tok.replace(/^[+-]/, "");
    if (/^\d+$/.test(body)) {
      if (body.length > 7) return "number too big";
      continue;
    }
    const m = body.match(TERM_RE);
    if (!m) return `bad term "${body}"`;
    const count = m[1] ? parseInt(m[1], 10) : 1;
    const sides = m[2] === "%" ? 100 : parseInt(m[2], 10);
    if (count < 1 || count > 200) return "1–200 dice";
    if (sides < 2 || sides > 1000) return "dice need 2–1000 sides";
  }
  return null;
}

// ------------------------------------------------------------------ text checks

function checkText(text, where, known) {
  // braces must be balanced and not nested
  let depth = 0;
  for (const ch of text) {
    if (ch === "{") depth++;
    else if (ch === "}") depth--;
    if (depth < 0 || depth > 1) return error(where, `unbalanced or nested braces in "${text}"`);
  }
  if (depth !== 0) return error(where, `unclosed "{" in "${text}"`);
  for (const m of text.matchAll(/\{([^{}]*)\}/g)) {
    const inner = m[1];
    if (inner.includes("|")) {
      const parts = inner.split("|");
      if (parts.length > 3) error(where, `gender alternation ${m[0]} has more than 3 forms`);
      continue;
    }
    if (!/^\w+$/.test(inner)) {
      error(where, `bad placeholder ${m[0]} (use {key} or {masculine|feminine})`);
      continue;
    }
    if (!BUILTIN.has(inner) && !PRONOUNS.has(inner.toLowerCase()) && !known.has(inner))
      error(where, `unknown placeholder ${m[0]} (known: name, first, occupation, they/them/their…, fillers: ${[...known].join(", ") || "—"})`);
  }
  for (const m of text.matchAll(DICE_IN_TEXT)) {
    const p = diceProblem(m[0]);
    if (p) error(where, `invalid dice "${m[0]}" (${p})`);
  }
}

// ------------------------------------------------------------------ field specs

function parseSpec(spec, where) {
  if (spec && typeof spec === "object" && !Array.isArray(spec)) {
    const p = parseSpec(spec.type, where);
    if (p && p.type === "object[]" && (typeof spec.fields !== "object" || !spec.fields)) error(where, `"object[]" needs "fields"`);
    return p && { ...p, fields: spec.fields };
  }
  const m = typeof spec === "string" ? spec.match(/^([a-z]+(?:\[\])?)(\?)?(?::(.*))?$/i) : null;
  if (!m || !FIELD_TYPES.has(m[1])) {
    error(where, `unknown field type ${JSON.stringify(spec)}`);
    return null;
  }
  return { type: m[1], optional: !!m[2], values: m[3]?.split("|").map((s) => s.trim()) };
}

const isObj = (v) => !!v && typeof v === "object" && !Array.isArray(v);

/** Check one value; returns an error message or null. Strings are collected for text checks. */
function checkValue(spec, v, where, texts) {
  const t = spec.type;
  if (t === "string") {
    if (typeof v !== "string" && typeof v !== "number") return "should be a text";
    if (typeof v === "string") {
      if (!v.trim()) return "is empty";
      texts.push([v, where]);
    }
    return null;
  }
  if (t === "dice") {
    if (typeof v !== "string" && typeof v !== "number") return "should be a dice formula like \"1d6+1\"";
    const p = diceProblem(v);
    return p ? `invalid dice "${v}" (${p})` : null;
  }
  if (t === "number") return typeof v === "number" && Number.isFinite(v) ? null : "should be a number";
  if (t === "boolean") return typeof v === "boolean" ? null : "should be true/false";
  if (t === "enum") {
    if (typeof v !== "string") return "should be a text";
    return !spec.values || spec.values.includes(v.trim()) ? null : `"${v}" is not one of ${spec.values.join(", ")}`;
  }
  if (t === "object") return isObj(v) ? null : "should be an object { … }";
  if (t === "ages") {
    if (!isObj(v)) return `should be { ${AGE_KEYS.map((k) => `"${k}": [min, max]`).join(", ")} }`;
    for (const k of AGE_KEYS) {
      const r = v[k];
      if (!Array.isArray(r) || r.length !== 2 || !r.every((x) => typeof x === "number")) return `"${k}" should be [min, max]`;
    }
    return null;
  }
  if (t.endsWith("[]")) {
    if (!Array.isArray(v)) return "should be a list [ … ]";
    if (!v.length) return "is an empty list";
    const inner = { type: t.slice(0, -2), values: spec.values, fields: spec.fields };
    v.forEach((x, i) => {
      if (inner.type === "object") {
        if (!isObj(x)) return error(`${where}[${i}]`, "should be an object");
        checkRecord(spec.fields ?? {}, x, `${where}[${i}]`, texts);
        return;
      }
      const p = checkValue(inner, x, `${where}[${i}]`, texts);
      if (p) error(`${where}[${i}]`, p);
    });
    return null;
  }
  return null;
}

function checkRecord(fields, item, where, texts) {
  const specs = Object.entries(fields).map(([k, s]) => [k, parseSpec(s, `${where}.${k}`)]);
  for (const [key, spec] of specs) {
    if (!spec) continue;
    const v = item[key];
    if (v === undefined || v === null || v === "") {
      if (!spec.optional) error(where, `missing "${key}"`);
      continue;
    }
    const p = checkValue(spec, v, `${where}.${key}`, texts);
    if (p) error(`${where}.${key}`, p);
  }
  for (const k of Object.keys(item)) {
    if (k in fields || k === "weight" || k.startsWith("$") || k.startsWith("_")) continue;
    warn(where, `unknown key "${k}" is ignored`);
  }
  if ("weight" in item && !("weight" in fields) && (typeof item.weight !== "number" || item.weight < 0))
    error(`${where}.weight`, "should be a number ≥ 0");
}

// ------------------------------------------------------------------ files

function readJson(path, where) {
  let text;
  try {
    text = readFileSync(path, "utf8");
  } catch (e) {
    error(where, `cannot read file (${e.code ?? e.message})`);
    return undefined;
  }
  try {
    return JSON.parse(text.replace(/^﻿/, ""));
  } catch (e) {
    // turn "position 123" into line:column
    let pos = Number(/position (\d+)/.exec(e.message)?.[1]);
    if (!Number.isFinite(pos)) {
      // V8: `Unexpected token ',', ..."context"... is not valid JSON` → find the quoted context
      const ctx = /, (?:\.\.\.)?"([\s\S]+?)"(?:\.\.\.)? is not valid JSON$/.exec(e.message)?.[1];
      const at = ctx ? text.indexOf(ctx) : -1;
      if (at >= 0) pos = at + Math.floor(ctx.length / 2);
    }
    let loc = "";
    if (Number.isFinite(pos)) {
      const before = text.slice(0, pos).split("\n");
      loc = ` at line ${before.length}, column ${before[before.length - 1].length + 1}`;
    }
    error(where, `invalid JSON${loc}: ${e.message}`);
    return undefined;
  }
}

function checkFile(entry, json, file, fillers) {
  const known = new Set([...fillers, ...(Array.isArray(entry.placeholders) ? entry.placeholders : [])]);
  if (!isObj(json) || !Array.isArray(json.items)) {
    error(file, 'expected { "$doc": "...", "items": [ ... ] }');
    return 0;
  }
  if (typeof json.$doc !== "string" || !json.$doc.trim()) warn(file, 'missing "$doc" description');
  for (const k of Object.keys(json)) if (k !== "items" && !k.startsWith("$")) warn(file, `unknown top-level key "${k}" is ignored`);
  const seen = new Map();
  const dup = (key, where) => {
    if (seen.has(key)) warn(where, `duplicate of item ${seen.get(key)}`);
    else seen.set(key, where.replace(/^.* item /, ""));
  };
  let count = 0;
  json.items.forEach((it, i) => {
    const where = `${file} item ${i}`;
    const texts = [];
    if (entry.schema === "strings") {
      const text = typeof it === "string" ? it : isObj(it) ? it.text : undefined;
      if (typeof text !== "string") return error(where, 'should be a text or { "text": "...", "weight": 2 }');
      if (!text.trim()) return warn(where, "empty text (skipped)");
      if (isObj(it)) {
        if ("weight" in it && (typeof it.weight !== "number" || it.weight < 0)) error(`${where}.weight`, "should be a number ≥ 0");
        for (const k of Object.keys(it)) if (k !== "text" && k !== "weight" && !k.startsWith("$")) warn(where, `unknown key "${k}" is ignored`);
      }
      texts.push([text, where]);
      dup(text.trim(), where);
      count++;
    } else if (entry.schema === "lists") {
      if (!isObj(it)) return error(where, 'should be { "key": "...", "values": [ ... ] }');
      if (typeof it.key !== "string" || !it.key.trim()) return error(where, 'missing "key"');
      if (!Array.isArray(it.values)) return error(`${where} (${it.key})`, '"values" should be a list [ ... ]');
      if (!it.values.length) warn(`${where} (${it.key})`, "empty list");
      dup(`key:${it.key.trim()}`, `${where} (${it.key})`);
      const vals = new Map();
      it.values.forEach((v, j) => {
        const w = `${where} (${it.key}) value ${j}`;
        if (typeof v !== "string") return error(w, "should be a text");
        if (!v.trim()) return warn(w, "empty text (skipped)");
        if (vals.has(v.trim())) warn(w, `duplicate of value ${vals.get(v.trim())}`);
        else vals.set(v.trim(), j);
        texts.push([v, w]);
        count++;
      });
    } else {
      const fields = isObj(entry.fields) ? entry.fields : {};
      const obj = typeof it === "string" && "text" in fields ? { text: it } : it;
      if (!isObj(obj)) return error(where, `should be an object { ${Object.keys(fields).join(", ")} }`);
      const before = errors;
      checkRecord(fields, obj, where, texts);
      if (errors === before) dup(JSON.stringify(obj), where);
      count++;
    }
    for (const [text, w] of texts) checkText(text, w, known);
  });
  if (!count) warn(file, "no items (the generator will show “—”)");
  return count;
}

function checkSetting(dir) {
  const setting = rel(dir).split("/").pop();
  const manifestPath = join(dir, "index.json");
  const where = rel(manifestPath);
  const manifest = readJson(manifestPath, where);
  if (!manifest) return [];
  if (!isObj(manifest) || !Array.isArray(manifest.files)) {
    error(where, 'expected { "setting": "...", "files": [ ... ] }');
    return [];
  }
  if (manifest.setting !== undefined && manifest.setting !== setting) warn(where, `"setting" is "${manifest.setting}" but the folder is "${setting}"`);
  const ids = new Set();
  const paths = new Set();
  const entries = [];
  manifest.files.forEach((e, i) => {
    const w = `${where} files[${i}]`;
    if (!isObj(e)) return error(w, "should be an object");
    if (typeof e.id !== "string" || !e.id.trim()) return error(w, 'missing "id"');
    if (typeof e.file !== "string" || !e.file.trim()) return error(`${w} (${e.id})`, 'missing "file"');
    if (!SCHEMAS.has(e.schema)) return error(`${w} (${e.id})`, `"schema" must be one of ${[...SCHEMAS].join(", ")}`);
    if (e.schema === "records" && !isObj(e.fields)) return error(`${w} (${e.id})`, '"records" tables need "fields"');
    if (/[^\x20-\x7e]/.test(e.file)) error(`${w} (${e.id})`, `file name "${e.file}" should be ASCII only`);
    if (ids.has(e.id)) return error(`${w}`, `duplicate id "${e.id}"`);
    if (paths.has(e.file)) error(`${w}`, `file "${e.file}" is listed twice`);
    ids.add(e.id);
    paths.add(e.file);
    if (e.fields) for (const [k, s] of Object.entries(e.fields)) parseSpec(s, `${w}.fields.${k}`);
    entries.push(e);
  });
  // JSON files present on disk but not listed in the manifest
  const listed = new Set(entries.map((e) => join(dir, e.file)));
  const walk = (d) => {
    for (const f of readdirSync(d)) {
      const p = join(d, f);
      if (statSync(p).isDirectory()) walk(p);
      else if (f.endsWith(".json") && p !== manifestPath && !listed.has(p)) warn(rel(p), "not listed in index.json (not loaded)");
    }
  };
  walk(dir);

  // filler keys (npc.fillers) are valid {placeholders} in every table of the setting
  const jsons = new Map(entries.map((e) => [e.id, readJson(join(dir, e.file), rel(join(dir, e.file)))]));
  const fillerJson = jsons.get("npc.fillers");
  const fillers = isObj(fillerJson) && Array.isArray(fillerJson.items) ? fillerJson.items.filter((x) => isObj(x) && typeof x.key === "string").map((x) => x.key.trim()) : [];
  if (!ids.has("npc.fillers")) warn(where, 'no "npc.fillers" table – only built-in placeholders are allowed');

  return entries.map((e) => {
    const file = rel(join(dir, e.file));
    const json = jsons.get(e.id);
    const before = errors;
    const count = json === undefined ? 0 : checkFile(e, json, file, fillers);
    return { file, id: e.id, schema: e.schema, count, ok: errors === before };
  });
}

// ------------------------------------------------------------------ main

if (!existsSync(GEN)) {
  console.error(`ERROR  ${rel(GEN)} does not exist`);
  process.exit(1);
}
const settings = readdirSync(GEN)
  .map((f) => join(GEN, f))
  .filter((p) => statSync(p).isDirectory() && existsSync(join(p, "index.json")));
if (!settings.length) error(rel(GEN), "no <setting>/index.json found");

const rows = settings.flatMap(checkSetting);
if (!quiet) {
  const w = Math.max(4, ...rows.map((r) => r.file.length));
  console.log(`\n${"file".padEnd(w)}  schema    items`);
  console.log(`${"-".repeat(w)}  -------  ------`);
  for (const r of rows) console.log(`${r.file.padEnd(w)}  ${r.schema.padEnd(7)}  ${String(r.count).padStart(6)}${r.ok ? "" : "  ✗"}`);
}
const total = rows.reduce((s, r) => s + r.count, 0);
console.log(
  `\ncheck:gen — ${settings.length} settings, ${rows.length} files, ${total} entries, ${errors} error(s), ${warnings} warning(s)`,
);
if (errors) {
  console.error("Fix the errors above (file + item index) and run `npm run check:gen` again.");
  process.exit(1);
}
