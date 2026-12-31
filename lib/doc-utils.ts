import type { JSONContent } from "./types";

/**
 * Analyse a TipTap document. Used on every save to fill the derived columns
 * pages.content_text / link_ids / tags / image_paths.
 *
 * Node conventions (the editor MUST produce these):
 *  - page link (cross reference): { type: "pageLink", attrs: { pageId, label, text? } }   (inline atom);
 *                                   `text` = the word shown in the sentence instead of the page title
 *  - image:                       { type: "image", attrs: { path, src?, alt, width? } }
 *                                   `path` = storage path in bucket "images" ("<uid>/<uuid>.webp")
 *  - dice roll:                   { type: "diceRoll", attrs: { formula } }        (inline atom)
 *  - music button:                { type: "musicChip", attrs: { kind: "playlist"|"tag"|"track", ref, label } } (inline atom)
 *  - map with pins:               { type: "map", attrs: { kind, title, path, pins: [{ label, note, pageId }], … } } (block atom,
 *                                   see lib/maps.ts); `path` counts as an image, pin pages as links, title + pins as text
 *  - battlemap (battle sketch on a square grid): { type: "battlemap", attrs: { title, rows, note } }  (block atom, lib/battlemap.ts)
 *  - clock (countdown / progress): { type: "clock", attrs: { title, size, filled } }  (block atom); the title is searchable
 *  - tags are plain text "#word" (letters, digits, - and _), detected from text.
 */
export interface DocInfo {
  text: string;
  linkIds: string[];
  tags: string[];
  imagePaths: string[];
}

const BLOCK_TYPES = new Set([
  "paragraph",
  "heading",
  "listItem",
  "taskItem",
  "blockquote",
  "codeBlock",
  "tableCell",
  "tableHeader",
  "callout",
  "statBlock",
  "map",
  "clock",
  "battlemap",
]);

const TAG_RE = /(?:^|[\s(])#([\p{L}\p{N}][\p{L}\p{N}_-]{0,40})/gu;

export function analyzeDoc(doc: JSONContent | null | undefined): DocInfo {
  const parts: string[] = [];
  const links = new Set<string>();
  const images = new Set<string>();

  const walk = (n: JSONContent) => {
    if (n.type === "text" && n.text) parts.push(n.text);
    else if (n.type === "pageLink") {
      const id = n.attrs?.pageId as string | undefined;
      if (id) links.add(id);
      parts.push(String(n.attrs?.text || n.attrs?.label || ""));
    } else if (n.type === "image") {
      const p = n.attrs?.path as string | undefined;
      if (p) images.add(p);
    } else if (n.type === "map" && n.attrs) {
      const a = n.attrs as { kind?: string; title?: string; path?: string | null; pins?: { label?: string; note?: string; pageId?: string | null }[] };
      if (a.kind === "image" && a.path) images.add(a.path);
      parts.push(String(a.title ?? ""));
      for (const p of Array.isArray(a.pins) ? a.pins : []) {
        parts.push("\n", String(p.label ?? ""));
        if (p.note) parts.push(" ", String(p.note));
        if (p.pageId) links.add(p.pageId);
      }
    } else if (n.type === "battlemap") {
      parts.push([n.attrs?.title, n.attrs?.note].filter(Boolean).join("\n"));
    } else if (n.type === "clock") {
      parts.push(`${String(n.attrs?.title ?? "")} ${Number(n.attrs?.filled) || 0}/${Number(n.attrs?.size) || 0}`);
    } else if (n.type === "musicChip") {
      // searchable, but a "#tag" chip must not become a page tag
      parts.push(`♪ ${String(n.attrs?.label ?? "").replace(/^#/, "")}`);
    } else if (n.type === "diceRoll") {
      parts.push(String(n.attrs?.formula ?? ""));
    } else if (n.type === "statBlock" && n.attrs) {
      parts.push(Object.values(n.attrs).filter((v) => typeof v === "string").join(" "));
    } else if (n.type === "hardBreak") parts.push("\n");
    n.content?.forEach(walk);
    if (n.type && BLOCK_TYPES.has(n.type)) parts.push("\n");
  };
  if (doc) walk(doc);

  const text = parts.join("").replace(/\n{3,}/g, "\n\n").trim();
  const tags = new Set<string>();
  for (const m of text.matchAll(TAG_RE)) tags.add(m[1].toLowerCase());
  return { text, linkIds: [...links], tags: [...tags], imagePaths: [...images] };
}

export const EMPTY_DOC: JSONContent = { type: "doc", content: [{ type: "paragraph" }] };
