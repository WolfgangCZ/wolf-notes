import type { Schema } from "@tiptap/pm/model";
import { EMPTY_DOC } from "@/lib/doc-utils";
import { tr } from "@/lib/i18n";
import type { JSONContent } from "@/lib/types";
import { PENDING_PREFIX } from "./nodes/PageLink";

/**
 * Make stored JSON loadable by our schema: unknown nodes are unwrapped (their children kept) or
 * turned into a paragraph note; unknown marks are dropped. Prevents TipTap from silently
 * replacing an "invalid" document with an empty one (which would then be saved).
 */
export function prepareContent(content: JSONContent | null | undefined, schema: Schema): JSONContent {
  if (!content || typeof content !== "object" || content.type !== "doc") return EMPTY_DOC;
  const fix = (n: JSONContent, inline: boolean): JSONContent[] => {
    if (!n || typeof n !== "object") return [];
    if (n.type === "text") {
      if (!n.text) return [];
      const marks = n.marks?.filter((m) => !!schema.marks[m.type]);
      return [{ ...n, marks: marks?.length ? marks : undefined }];
    }
    const type = n.type ? schema.nodes[n.type] : undefined;
    const kids = (n.content ?? []).flatMap((c) => fix(c, !!type?.inlineContent));
    if (!type) {
      if (kids.length) return kids;
      const note = tr(`[unsupported ${n.type ?? "node"}]`, `[nepodporovaný prvek${n.type ? ` ${n.type}` : ""}]`);
      return inline ? [{ type: "text", text: note }] : [{ type: "paragraph", content: [{ type: "text", text: note }] }];
    }
    const out: JSONContent = { ...n };
    if (n.content) out.content = kids;
    if (n.marks) out.marks = n.marks.filter((m) => !!schema.marks[m.type]);
    return [out];
  };
  const [doc] = fix(content, false);
  if (!doc?.content?.length) return EMPTY_DOC;
  return doc;
}

const BLOCK_CONTAINERS = new Set(["doc", "callout", "blockquote", "listItem", "taskItem", "tableCell", "tableHeader"]);

/**
 * Strip transient editor state before handing the doc to the caller:
 *  - images still uploading (blob: src, no path) are dropped (they can't survive a reload)
 *  - page links whose page is still being created become plain text
 */
export function sanitizeForSave(doc: JSONContent): JSONContent {
  let dirty = false;
  const walk = (n: JSONContent): JSONContent | null => {
    if (n.type === "image" && !n.attrs?.path && typeof n.attrs?.src === "string" && n.attrs.src.startsWith("blob:")) {
      dirty = true;
      return null;
    }
    if (n.type === "pageLink" && String(n.attrs?.pageId ?? "").startsWith(PENDING_PREFIX)) {
      dirty = true;
      return { type: "text", text: String(n.attrs?.label || tr("Untitled", "Bez názvu")) };
    }
    if (!n.content) return n;
    const content = n.content.map(walk).filter((c): c is JSONContent => !!c);
    return { ...n, content };
  };
  const out = walk(doc);
  if (!dirty) return doc;
  // an emptied block container must keep valid content
  const fixEmpty = (n: JSONContent): JSONContent => {
    if (!n.content) return n;
    const content = n.content.map(fixEmpty);
    if (content.length === 0 && BLOCK_CONTAINERS.has(n.type ?? "")) return { ...n, content: [{ type: "paragraph" }] };
    return { ...n, content };
  };
  return fixEmpty(out ?? EMPTY_DOC);
}
