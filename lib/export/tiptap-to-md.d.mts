// Type declarations for tiptap-to-md.mjs (plain JS so it also runs on bare Node in the backup job).
import type { JSONContent } from "../types";

export interface MdOptions {
  /** Current title of a page (cross references show the live title, not the stored label). */
  pageTitle?: (id: string) => string | undefined;
  /** Relative markdown link to a page; return undefined if the page isn't exported (rendered as plain text). */
  pageHref?: (id: string) => string | undefined;
  /** Link for an image; `path` = storage path in bucket "images". */
  imageHref?: (path: string | undefined, src: string | undefined) => string | undefined;
}

export function docToMarkdown(doc: JSONContent | null | undefined, opts?: MdOptions): string;

/** Safe, readable file/folder name (unicode letters kept, max `max` chars). Does not dedupe. */
export function slugify(name: string | null | undefined, max?: number): string;

/** `base`, `base (2)`, ... unique (case-insensitive) within `taken`; records the result. */
export function uniqueName(taken: Set<string>, base: string, suffix?: string): string;

/** Relative URL-encoded href between two root-relative "/"-separated file paths. */
export function relativeHref(fromFile: string, toFile: string): string;

interface BaseRow {
  id: string;
  title?: string | null;
  position?: number;
  created_at?: string;
  deleted_at?: string | null;
}

export interface NoteFile {
  /** path relative to the output root, "/" separated */
  path: string;
  content: string;
  /** null for the index file */
  pageId: string | null;
}

export interface ExportNotesOptions {
  /** folder for the notes relative to the output root ("" = root). Default "notes". */
  notesRoot?: string;
  /** folder mirroring the storage bucket. Default "images". */
  imagesRoot?: string;
  /** also emit a table of contents at this path */
  indexFile?: string;
  /** names notebook folders must not use */
  reserved?: string[];
}

export function exportNotes(
  data: {
    notebooks: BaseRow[];
    sections: (BaseRow & { notebook_id: string })[];
    pages: (BaseRow & {
      section_id: string;
      parent_id?: string | null;
      content?: JSONContent | null;
      tags?: string[] | null;
      icon?: string | null;
      updated_at?: string;
    })[];
  },
  opts?: ExportNotesOptions,
): { files: NoteFile[]; pathById: Map<string, string> };
