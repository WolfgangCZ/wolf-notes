// @ts-check
/**
 * TipTap JSON -> Markdown converter + note tree layout.
 *
 * Dependency-free plain ESM so it can be used both by the Next app (browser ZIP export,
 * `lib/export/export-zip.ts`) and by the nightly backup script running on bare Node 20+
 * (`scripts/backup/backup.mjs`). Keep it that way: no imports.
 *
 * Node conventions: see lib/doc-utils.ts.
 */

/**
 * @typedef {{ type: string, attrs?: Record<string, any> }} JSONMark
 * @typedef {{ type?: string, attrs?: Record<string, any>, content?: JSONNode[], marks?: JSONMark[], text?: string }} JSONNode
 * @typedef {{
 *   pageTitle?: (id: string) => string | undefined,
 *   pageHref?: (id: string) => string | undefined,
 *   imageHref?: (path: string | undefined, src: string | undefined) => string | undefined,
 * }} MdOptions
 * @typedef {MdOptions & { inTable?: boolean, inHeading?: boolean }} Ctx
 */

// ------------------------------------------------------------------ helpers

const INLINE_TYPES = new Set(["text", "hardBreak", "pageLink", "diceRoll", "musicChip", "mention", "image", "emoji"]);

/** Escape characters that would otherwise be interpreted as Markdown inside plain text. @param {string} s */
function escapeText(s) {
  return s
    .replace(/[\\`*[\]<~]/g, "\\$&")
    .replace(/_/g, (/** @type {string} */ m, /** @type {number} */ i, /** @type {string} */ str) =>
      /[\p{L}\p{N}]/u.test(str[i - 1] ?? "") && /[\p{L}\p{N}]/u.test(str[i + 1] ?? "") ? m : "\\_",
    );
}

/** Escape Markdown block syntax at the start of each line of rendered inline text. @param {string} s */
function escapeLineStarts(s) {
  return s
    .split("\n")
    .map((line) =>
      line
        .replace(/^(\s*)(#{1,6}(?=\s|$)|>|[-+](?=\s|$|-))/, "$1\\$2")
        .replace(/^(\s*\d+)([.)])(?=\s|$)/, "$1\\$2"),
    )
    .join("\n");
}

/** Wrap a link destination in <...> when it contains characters that would break `(...)`. */
/** @param {unknown} href */
function dest(href) {
  const h = String(href);
  return /[\s()<>]/.test(h) ? `<${h.replace(/[<>]/g, (c) => encodeURIComponent(c))}>` : h;
}

/** @param {string} text */
function codeSpan(text) {
  const runs = text.match(/`+/g) ?? [];
  const fence = "`".repeat(Math.max(0, ...runs.map((r) => r.length)) + 1);
  const pad = /^`|`$/.test(text) || /^ .* $/.test(text) ? " " : "";
  return fence + pad + text + pad + fence;
}

/** @param {string} text @param {string} first @param {string} rest */
function indent(text, first, rest) {
  return text
    .split("\n")
    .map((l, i) => (i === 0 ? first + l : l ? rest + l : ""))
    .join("\n");
}

// ------------------------------------------------------------------ inline rendering

/** Stack marks, outermost first. `code` is rendered atomically and not part of the stack. */
const MARK_ORDER = ["link", "bold", "italic", "underline", "strike", "highlight", "subscript", "superscript"];
/** @type {Record<string, [string, string]>} */
const DELIMS = {
  bold: ["**", "**"],
  italic: ["*", "*"],
  underline: ["<u>", "</u>"],
  strike: ["~~", "~~"],
  highlight: ["==", "=="],
  subscript: ["<sub>", "</sub>"],
  superscript: ["<sup>", "</sup>"],
};

/** @param {JSONMark} m */
const markKey = (m) => (m.type === "link" ? `link:${m.attrs?.href ?? ""}` : m.type);
/** @param {JSONMark} m */
const openMark = (m) => (m.type === "link" ? "[" : DELIMS[m.type][0]);
/** @param {JSONMark} m */
const closeMark = (m) => (m.type === "link" ? `](${dest(m.attrs?.href ?? "")})` : DELIMS[m.type][1]);

/** @param {JSONNode} n */
function stackMarks(n) {
  return (n.marks ?? [])
    .filter((m) => MARK_ORDER.includes(m.type))
    .sort((a, b) => MARK_ORDER.indexOf(a.type) - MARK_ORDER.indexOf(b.type));
}

/**
 * Render one inline atom (no marks applied). Returns markdown.
 * @param {JSONNode} n @param {Ctx} ctx
 */
function inlineAtom(n, ctx) {
  const a = n.attrs ?? {};
  switch (n.type) {
    case "text": {
      const t = n.text ?? "";
      if ((n.marks ?? []).some((m) => m.type === "code")) return codeSpan(t);
      return escapeText(t);
    }
    case "hardBreak":
      return ctx.inTable ? "<br>" : ctx.inHeading ? " " : "\\\n";
    case "pageLink": {
      const id = a.pageId ? String(a.pageId) : "";
      const label = a.text || (id && ctx.pageTitle?.(id)) || a.label || "Untitled page";
      const href = id ? ctx.pageHref?.(id) : undefined;
      return href ? `[${escapeText(String(label))}](${dest(href)})` : escapeText(String(label));
    }
    case "mention":
      return escapeText(`@${a.label ?? a.id ?? ""}`);
    case "diceRoll":
      return codeSpan(`🎲 ${a.formula ?? ""}`);
    case "musicChip":
      return codeSpan(`♪ ${a.label ?? ""}`);
    case "emoji":
      return escapeText(String(a.emoji ?? (a.name ? `:${a.name}:` : "")));
    case "image": {
      const path = a.path ? String(a.path) : undefined;
      const src = a.src ? String(a.src) : undefined;
      const href = ctx.imageHref?.(path, src) ?? path ?? src;
      if (!href) return "";
      const alt = String(a.alt ?? a.title ?? "").replace(/[\[\]\\]/g, "\\$&").replace(/\n/g, " ");
      return `![${alt}](${dest(href)})`;
    }
    default:
      // unknown inline node: recurse into its content, else fall back to a textual attr
      if (n.content?.length) return inline(n.content, ctx);
      if (typeof a.label === "string") return escapeText(a.label);
      if (typeof a.text === "string") return escapeText(a.text);
      return "";
  }
}

/**
 * Render a list of inline nodes with proper mark nesting (marks shared by adjacent
 * nodes stay open; whitespace is moved outside delimiters so `** x**` never happens).
 * @param {JSONNode[]} nodes @param {Ctx} ctx
 */
function inline(nodes, ctx) {
  let out = "";
  /** @type {JSONMark[]} */
  let active = [];
  let pendingWs = "";

  /** @param {JSONMark[]} target @param {string} lead */
  const transition = (target, lead) => {
    let common = 0;
    while (common < active.length && common < target.length && markKey(active[common]) === markKey(target[common]))
      common++;
    for (let i = active.length - 1; i >= common; i--) out += closeMark(active[i]);
    out += pendingWs + lead;
    pendingWs = "";
    for (let i = common; i < target.length; i++) out += openMark(target[i]);
    active = target.slice();
  };

  for (const n of nodes) {
    if (n.type === "text") {
      const t = n.text ?? "";
      if (!t) continue;
      const isCode = (n.marks ?? []).some((m) => m.type === "code");
      if (!isCode && !t.trim()) {
        pendingWs += t; // whitespace-only: don't change mark state
        continue;
      }
      const lead = isCode ? "" : (t.match(/^\s+/)?.[0] ?? "");
      const trail = isCode ? "" : (t.match(/\s+$/)?.[0] ?? "");
      const core = isCode ? t : t.slice(lead.length, t.length - trail.length);
      transition(stackMarks(n), lead);
      out += inlineAtom({ ...n, text: core }, ctx);
      pendingWs = trail;
    } else {
      // atoms (links to pages, images, dice ...) may carry marks too (e.g. bold)
      transition(stackMarks(n), "");
      out += inlineAtom(n, ctx);
    }
  }
  transition([], "");
  return out;
}

// ------------------------------------------------------------------ block rendering

/** @param {JSONNode[] | undefined} nodes @param {Ctx} ctx @returns {string} */
function blocks(nodes, ctx) {
  /** @type {string[]} */
  const parts = [];
  /** @type {JSONNode[]} */
  let run = [];
  const flush = () => {
    if (run.length) {
      const p = block({ type: "paragraph", content: run }, ctx);
      if (p) parts.push(p);
      run = [];
    }
  };
  for (const n of nodes ?? []) {
    if (n.type && INLINE_TYPES.has(n.type)) {
      run.push(n); // stray inline nodes (e.g. a block-level image) -> wrap in a paragraph
      continue;
    }
    flush();
    const b = block(n, ctx);
    if (b) parts.push(b);
  }
  flush();
  return parts.join("\n\n");
}

/** @param {string} raw */
function calloutKind(raw) {
  const k = String(raw || "info").toLowerCase();
  /** @type {Record<string, string>} */
  const map = {
    info: "NOTE", note: "NOTE", tip: "TIP", hint: "TIP", success: "TIP",
    important: "IMPORTANT", warning: "WARNING", warn: "WARNING",
    danger: "CAUTION", error: "CAUTION", caution: "CAUTION",
  };
  return map[k] ?? k.toUpperCase().replace(/[^A-Z0-9_-]/g, "") ?? "NOTE";
}

/** @param {any} v */
function attrValue(v) {
  if (v == null || v === "") return "";
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}

/** @param {JSONNode} n @param {Ctx} ctx @param {(item: JSONNode, i: number) => string} marker @returns {string} */
function listItems(n, ctx, marker) {
  return (n.content ?? [])
    .map((item, i) => {
      const m = marker(item, i);
      const children = item.content ?? [];
      /** @type {string[]} */
      const rendered = [];
      children.forEach((c) => {
        const r = c.type && INLINE_TYPES.has(c.type) ? inline([c], ctx) : block(c, ctx);
        if (r == null) return;
        const isList = /List$/.test(c.type ?? "");
        if (rendered.length) rendered.push(isList ? "\n" : "\n\n");
        rendered.push(r);
      });
      const body = rendered.join("") || "";
      // task items: continuation aligns with the text after "- " (not after "[ ] ")
      return indent(body, m, " ".repeat(m.startsWith("- [") ? 2 : m.length)).replace(/\s+$/, "") || m.trimEnd();
    })
    .join("\n");
}

/** @param {JSONNode} n @param {Ctx} ctx @returns {string | null} */
function tableToMd(n, ctx) {
  const cellCtx = { ...ctx, inTable: true };
  const rows = (n.content ?? []).map((row) =>
    (row.content ?? []).flatMap((cell) => {
      const md = blocks(cell.content, cellCtx)
        .replace(/\n+/g, "<br>")
        .replace(/\|/g, "\\|")
        .trim();
      const span = Math.max(1, Number(cell.attrs?.colspan) || 1);
      return [md || " ", ...Array(span - 1).fill(" ")];
    }),
  );
  if (!rows.length) return null;
  const cols = Math.max(1, ...rows.map((r) => r.length));
  const line = (/** @type {string[]} */ cells) => `| ${[...cells, ...Array(cols - cells.length).fill(" ")].join(" | ")} |`;
  const [head, ...body] = rows;
  return [line(head), `| ${Array(cols).fill("---").join(" | ")} |`, ...body.map(line)].join("\n");
}

/** @param {JSONNode} n @param {Ctx} ctx @returns {string | null} */
function block(n, ctx) {
  const a = n.attrs ?? {};
  switch (n.type) {
    case "doc":
      return blocks(n.content, ctx);
    case "paragraph": {
      const t = escapeLineStarts(inline(n.content ?? [], ctx))
        .split("\n")
        .map((l) => l.replace(/^[ \t]+/, ""))
        .join("\n")
        .trim();
      return t || null;
    }
    case "heading": {
      const level = Math.min(6, Math.max(1, Number(a.level) || 1));
      const t = inline(n.content ?? [], { ...ctx, inHeading: true }).trim();
      if (!t) return null;
      return ctx.inTable ? `**${t}**` : `${"#".repeat(level)} ${t}`;
    }
    case "bulletList":
      return listItems(n, ctx, () => "- ");
    case "orderedList": {
      const start = Number.isFinite(Number(a.start)) ? Number(a.start) : 1;
      return listItems(n, ctx, (_item, i) => `${start + i}. `);
    }
    case "taskList":
      return listItems(n, ctx, (item) => (item.attrs?.checked ? "- [x] " : "- [ ] "));
    case "listItem":
    case "taskItem":
      // a list item outside of a list: render as bullet
      return listItems({ content: [n] }, ctx, () => (n.type === "taskItem" ? (a.checked ? "- [x] " : "- [ ] ") : "- "));
    case "blockquote": {
      const inner = blocks(n.content, ctx);
      return inner ? indent(inner, "> ", "> ").replace(/^$/gm, ">") : null;
    }
    case "battlemap":
      return `**▦ ${escapeText(String(a.title || ""))}**\n\n\`\`\`\n${String(a.rows || "")}\n\`\`\`${a.note ? `\n\n${escapeText(String(a.note))}` : ""}`;
    case "clock":
      return `**⏳ ${escapeText(String(a.title || ""))}** ${Number(a.filled) || 0}/${Number(a.size) || 0}`;
    case "map": {
      // map with pins (lib/maps.ts): title, the picture (own map) and the pins as a list
      const title = `**🗺 ${escapeText(String(a.title || "Map"))}**`;
      const path = a.kind === "image" && a.path ? String(a.path) : undefined;
      const imgHref = path ? (ctx.imageHref?.(path, undefined) ?? path) : undefined;
      const img = imgHref ? `![${escapeText(String(a.title || "map"))}](${dest(imgHref)})` : "";
      const pins = (Array.isArray(a.pins) ? a.pins : []).map((/** @type {any} */ p) => {
        let label = escapeText(String(p.label || "?"));
        if (a.kind === "geo" && typeof p.u === "number" && typeof p.v === "number") {
          const lon = p.u * 360 - 180;
          const lat = (Math.atan(Math.sinh(Math.PI * (1 - 2 * p.v))) * 180) / Math.PI;
          label = `[${label}](${dest(`https://www.openstreetmap.org/?mlat=${lat.toFixed(5)}&mlon=${lon.toFixed(5)}#map=16/${lat.toFixed(5)}/${lon.toFixed(5)}`)})`;
        }
        const page = p.pageId ? ctx.pageHref?.(String(p.pageId)) : undefined;
        const pageTitle = p.pageId ? ctx.pageTitle?.(String(p.pageId)) : undefined;
        const link = page ? ` → [${escapeText(String(pageTitle || "page"))}](${dest(page)})` : "";
        const note = p.note ? ` – ${escapeText(String(p.note)).replace(/\n/g, " ")}` : "";
        return `- ${label}${note}${link}`;
      });
      return [title, img, pins.join("\n")].filter(Boolean).join("\n\n");
    }
    case "callout": {
      const kind = calloutKind(a.type ?? a.kind ?? a.variant ?? a.tone ?? a.calloutType);
      const title = [a.icon, a.title].filter((x) => typeof x === "string" && x).join(" ");
      const inner = [title ? `**${escapeText(title)}**` : "", blocks(n.content, ctx)].filter(Boolean).join("\n\n");
      const body = `[!${kind || "NOTE"}]` + (inner ? "\n" + inner : "");
      return indent(body, "> ", "> ").replace(/^$/gm, ">");
    }
    case "codeBlock": {
      const code = (n.content ?? []).map((c) => c.text ?? "").join("").replace(/\n$/, "");
      if (ctx.inTable) return codeSpan(code.replace(/\n/g, " "));
      const runs = code.match(/^`{3,}/gm) ?? [];
      const fence = "`".repeat(Math.max(3, ...runs.map((r) => r.length + 1)));
      const lang = String(a.language ?? "").replace(/[`\s]/g, "");
      return `${fence}${lang}\n${code}\n${fence}`;
    }
    case "horizontalRule":
      return "---";
    case "table":
      return ctx.inTable ? blocks(n.content, ctx) : tableToMd(n, ctx);
    case "tableRow":
    case "tableCell":
    case "tableHeader":
      return blocks(n.content, ctx) || null;
    case "statBlock": {
      const { name, title, ...rest } = a;
      const head = name || title ? `**${escapeText(String(name || title))}**` : "";
      const lines = Object.entries(rest)
        .filter(([k, v]) => k !== "id" && attrValue(v))
        .map(([k, v]) => `- **${escapeText(k)}:** ${escapeText(attrValue(v)).replace(/\n/g, " ")}`);
      const inner = [head, lines.join("\n"), blocks(n.content, ctx)].filter(Boolean).join("\n\n");
      if (!inner) return null;
      return ctx.inTable ? inner : indent(inner, "> ", "> ").replace(/^$/gm, ">");
    }
    default:
      if (n.type && INLINE_TYPES.has(n.type)) return block({ type: "paragraph", content: [n] }, ctx);
      return blocks(n.content, ctx) || null; // unknown node: recurse
  }
}

// ------------------------------------------------------------------ public API

/**
 * Convert a TipTap document to GitHub-flavoured Markdown.
 * @param {JSONNode | null | undefined} doc
 * @param {MdOptions} [opts]
 * @returns {string} markdown (ends with a newline unless empty)
 */
export function docToMarkdown(doc, opts = {}) {
  if (!doc || typeof doc !== "object") return "";
  const md = (block(doc, { ...opts }) ?? "").replace(/\n{3,}/g, "\n\n").trim();
  return md ? md + "\n" : "";
}

const WIN_RESERVED = /^(con|prn|aux|nul|com\d|lpt\d)$/i;

/**
 * Make a safe, readable file/folder name from a title (keeps unicode letters, digits and spaces).
 * Collisions are NOT handled here (see `uniqueName`).
 * @param {string | null | undefined} name
 * @param {number} [max]
 * @returns {string}
 */
export function slugify(name, max = 80) {
  let s = String(name ?? "")
    .normalize("NFC")
    .replace(/[\/\\|:]/g, "-")
    .replace(/[^\p{L}\p{N}\p{M} \-_.,()'&+!=@~;]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[.\-]+/, "")
    .trim();
  const chars = [...s];
  if (chars.length > max) s = chars.slice(0, max).join("");
  s = s.replace(/[. ]+$/, ""); // Windows: no trailing dots/spaces
  if (!s) s = "Untitled";
  if (WIN_RESERVED.test(s)) s = `_${s}`;
  return s;
}

/**
 * Return `base` or `base (2)`, `base (3)` ... so that `base + suffix` is unique (case-insensitive)
 * within `taken`; records the result.
 * @param {Set<string>} taken lower-cased names already used in the folder
 * @param {string} base @param {string} [suffix]
 */
export function uniqueName(taken, base, suffix = "") {
  let name = base;
  for (let i = 2; taken.has((name + suffix).toLowerCase()); i++) name = `${base} (${i})`;
  taken.add((name + suffix).toLowerCase());
  return name;
}

/**
 * Relative, URL-encoded href from one file to another (both relative to the same root, "/" separated).
 * @param {string} fromFile @param {string} toFile
 */
export function relativeHref(fromFile, toFile) {
  const from = fromFile.split("/").slice(0, -1).filter(Boolean);
  const to = toFile.split("/").filter(Boolean);
  let i = 0;
  while (i < from.length && i < to.length - 1 && from[i] === to[i]) i++;
  const segs = [...Array(from.length - i).fill(".."), ...to.slice(i)];
  return segs.map((s) => (s === ".." ? s : encodeURIComponent(s).replace(/\(/g, "%28").replace(/\)/g, "%29"))).join("/");
}

/** Quote a value for YAML front matter (JSON strings are valid YAML double-quoted scalars). @param {unknown} v */
function yaml(v) {
  if (Array.isArray(v)) return `[${v.map((x) => JSON.stringify(String(x))).join(", ")}]`;
  return JSON.stringify(String(v));
}

/** @param {any} a @param {any} b */
function byPosition(a, b) {
  return (
    (Number(a.position) || 0) - (Number(b.position) || 0) ||
    String(a.created_at ?? "").localeCompare(String(b.created_at ?? "")) ||
    String(a.id).localeCompare(String(b.id))
  );
}

/**
 * @typedef {{ id: string, title?: string|null, position?: number, created_at?: string, deleted_at?: string|null }} BaseRow
 * @typedef {BaseRow & { notebook_id: string }} SectionRow
 * @typedef {BaseRow & { section_id: string, parent_id?: string|null, content?: JSONNode|null, tags?: string[]|null,
 *   icon?: string|null, updated_at?: string }} PageRow
 * @typedef {{ path: string, content: string, pageId: string | null }} NoteFile
 */

/**
 * Lay out all non-deleted pages as Markdown files: `<notesRoot>/<Notebook>/<Section>/<Page>.md`.
 * Sub-pages go into a folder named like their parent page: `<Section>/<Parent>/<Child>.md`
 * (next to `<Section>/<Parent>.md`). Cross references become relative links between the files,
 * images become relative links into `<imagesRoot>/<storage path>`.
 *
 * @param {{ notebooks: BaseRow[], sections: SectionRow[], pages: PageRow[] }} data
 * @param {{
 *   notesRoot?: string,     // folder for the notes, relative to the output root ("" = root)
 *   imagesRoot?: string,    // folder that mirrors the storage bucket ("images")
 *   indexFile?: string,     // if set, also emit a table of contents at this path (e.g. "notes/README.md")
 *   reserved?: string[],    // names that notebook folders must not use (e.g. "images", "data")
 * }} [opts]
 * @returns {{ files: NoteFile[], pathById: Map<string, string> }}
 */
export function exportNotes(data, opts = {}) {
  const notesRoot = (opts.notesRoot ?? "notes").replace(/\/+$/, "");
  const imagesRoot = (opts.imagesRoot ?? "images").replace(/\/+$/, "");
  const join = (/** @type {string[]} */ ...p) => p.filter(Boolean).join("/");

  const notebooks = data.notebooks.filter((n) => !n.deleted_at).sort(byPosition);
  const nbIds = new Set(notebooks.map((n) => n.id));
  const sections = data.sections.filter((s) => !s.deleted_at && nbIds.has(s.notebook_id)).sort(byPosition);
  const secIds = new Set(sections.map((s) => s.id));
  const pages = data.pages.filter((p) => !p.deleted_at && secIds.has(p.section_id)).sort(byPosition);
  const pageById = new Map(pages.map((p) => [p.id, p]));

  // children per page / roots per section
  /** @type {Map<string, PageRow[]>} */
  const kids = new Map();
  /** @type {Map<string, PageRow[]>} */
  const roots = new Map();
  for (const p of pages) {
    const parent = p.parent_id ? pageById.get(p.parent_id) : undefined;
    const key = parent && parent.section_id === p.section_id ? parent.id : null;
    const map = key ? kids : roots;
    const k = key ?? p.section_id;
    if (!map.has(k)) map.set(k, []);
    /** @type {PageRow[]} */ (map.get(k)).push(p);
  }

  /** @type {Map<string, string>} */
  const pathById = new Map();
  /** @type {{ notebook: BaseRow, sections: { section: SectionRow, dir: string, tree: { page: PageRow, depth: number }[] }[] }[]} */
  const toc = [];
  const placed = new Set();

  /** @param {PageRow[]} list @param {string} dir @param {number} depth @param {{page: PageRow, depth: number}[]} out */
  const placePages = (list, dir, depth, out) => {
    const taken = new Set();
    for (const p of list) {
      if (placed.has(p.id)) continue;
      placed.add(p.id);
      const name = uniqueName(taken, slugify(p.title), ".md");
      pathById.set(p.id, join(dir, `${name}.md`));
      out.push({ page: p, depth });
      const children = kids.get(p.id);
      if (children?.length) placePages(children, join(dir, name), depth + 1, out);
    }
  };

  const nbTaken = new Set((opts.reserved ?? []).map((r) => r.toLowerCase()));
  for (const nb of notebooks) {
    const nbDir = join(notesRoot, uniqueName(nbTaken, slugify(nb.title)));
    const entry = { notebook: nb, sections: /** @type {any[]} */ ([]) };
    toc.push(entry);
    const secTaken = new Set();
    for (const s of sections.filter((x) => x.notebook_id === nb.id)) {
      const dir = join(nbDir, uniqueName(secTaken, slugify(s.title)));
      /** @type {{page: PageRow, depth: number}[]} */
      const tree = [];
      placePages(roots.get(s.id) ?? [], dir, 0, tree);
      // pages caught in a parent cycle never get reached from a root: put them at section level
      const orphans = pages.filter((p) => p.section_id === s.id && !placed.has(p.id));
      if (orphans.length) placePages(orphans, dir, 0, tree);
      entry.sections.push({ section: s, dir, tree });
    }
  }

  const sectionById = new Map(sections.map((s) => [s.id, s]));
  const notebookById = new Map(notebooks.map((n) => [n.id, n]));
  const titleOf = (/** @type {string} */ id) => {
    const p = pageById.get(id);
    return p ? p.title || "Untitled" : undefined;
  };

  /** @type {NoteFile[]} */
  const files = [];
  for (const p of pages) {
    const path = pathById.get(p.id);
    if (!path) continue;
    const sec = sectionById.get(p.section_id);
    const nb = sec ? notebookById.get(sec.notebook_id) : undefined;
    const parent = p.parent_id ? pageById.get(p.parent_id) : undefined;
    const fm = [
      `title: ${yaml(p.title || "Untitled")}`,
      `id: ${yaml(p.id)}`,
      nb ? `notebook: ${yaml(nb.title ?? "")}` : "",
      sec ? `section: ${yaml(sec.title ?? "")}` : "",
      parent ? `parent: ${yaml(parent.title || "Untitled")}` : "",
      p.icon ? `icon: ${yaml(p.icon)}` : "",
      `tags: ${yaml(p.tags ?? [])}`,
      p.created_at ? `created: ${yaml(p.created_at)}` : "",
      p.updated_at ? `updated: ${yaml(p.updated_at)}` : "",
    ].filter(Boolean);
    const body = docToMarkdown(p.content, {
      pageTitle: titleOf,
      pageHref: (id) => {
        const target = pathById.get(id);
        return target ? relativeHref(path, target) : undefined;
      },
      imageHref: (imgPath, src) => (imgPath ? relativeHref(path, join(imagesRoot, imgPath)) : src),
    });
    const heading = `# ${p.icon ? p.icon + " " : ""}${escapeText(p.title || "Untitled")}`;
    files.push({
      path,
      pageId: p.id,
      content: `---\n${fm.join("\n")}\n---\n\n${heading}\n\n${body}`.replace(/\n+$/, "\n"),
    });
  }

  if (opts.indexFile) {
    const idx = opts.indexFile;
    const lines = ["# Wolf Notes", ""];
    if (!toc.length) lines.push("_No notes yet._", "");
    for (const { notebook, sections: secs } of toc) {
      lines.push(`## ${escapeText(notebook.title || "Untitled")}`, "");
      if (!secs.length) lines.push("_Empty notebook._", "");
      for (const { section, tree } of secs) {
        lines.push(`### ${escapeText(section.title || "Untitled")}`, "");
        if (!tree.length) lines.push("_Empty section._");
        for (const { page, depth } of tree) {
          const href = relativeHref(idx, /** @type {string} */ (pathById.get(page.id)));
          lines.push(`${"  ".repeat(depth)}- [${escapeText(page.title || "Untitled")}](${href})`);
        }
        lines.push("");
      }
    }
    files.push({ path: idx, pageId: null, content: lines.join("\n").replace(/\n+$/, "\n") });
  }

  return { files, pathById };
}
