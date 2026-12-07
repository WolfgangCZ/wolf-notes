"use client";

import type { Editor } from "@tiptap/core";
import type { Node as PMNode } from "@tiptap/pm/model";
import { toast } from "@/components/ui/toast";
import { tr } from "@/lib/i18n";
import { uploadImage } from "@/lib/images";

const isImage = (f: File) => f.type.startsWith("image/");

export function imageFiles(list: FileList | File[] | null | undefined): File[] {
  return Array.from(list ?? []).filter(isImage);
}

function findImageBySrc(editor: Editor, src: string): { pos: number; node: PMNode } | null {
  let found: { pos: number; node: PMNode } | null = null;
  editor.state.doc.descendants((node, pos) => {
    if (found) return false;
    if (node.type.name === "image" && node.attrs.src === src && !node.attrs.path) {
      found = { pos, node };
      return false;
    }
    return true;
  });
  return found;
}

/** Upload `file` and swap the placeholder image node (identified by its temporary `src`) to the storage path. */
export function uploadForPlaceholder(editor: Editor, file: File | Blob, src: string) {
  const f = file instanceof File ? file : new File([file], "pasted", { type: file.type || "image/png" });
  uploadImage(f)
    .then((path) => {
      if (editor.isDestroyed) return;
      const hit = findImageBySrc(editor, src);
      if (!hit) return;
      editor.view.dispatch(
        editor.state.tr
          .setNodeMarkup(hit.pos, undefined, { ...hit.node.attrs, path, src: null })
          .setMeta("addToHistory", false),
      );
      if (src.startsWith("blob:")) setTimeout(() => URL.revokeObjectURL(src), 60_000);
    })
    .catch((e: unknown) => {
      toast(`${tr("Image upload failed", "Nahrání obrázku selhalo")}: ${(e as Error)?.message ?? e}`, "error");
      // embedded data: images still display, keep them; blob placeholders die with the tab -> remove
      if (editor.isDestroyed || src.startsWith("data:")) return;
      const hit = findImageBySrc(editor, src);
      if (hit)
        editor.view.dispatch(
          editor.state.tr.delete(hit.pos, hit.pos + hit.node.nodeSize).setMeta("addToHistory", false),
        );
      if (src.startsWith("blob:")) URL.revokeObjectURL(src);
    });
}

/** Insert placeholder image nodes for `files` (at `pos` or the selection) and upload them. */
export function insertImageFiles(editor: Editor, files: File[], pos?: number): boolean {
  const imgs = files.filter(isImage);
  if (!imgs.length || !editor.isEditable) return false;
  const srcs = imgs.map((f) => URL.createObjectURL(f));
  const nodes = srcs.map((src) => ({
    type: "image",
    attrs: { src, path: null, alt: "", width: null, align: "center" },
  }));
  const ok =
    pos != null
      ? editor.chain().focus().insertContentAt(pos, nodes).run()
      : editor.chain().focus().insertContent(nodes).run();
  if (!ok) {
    srcs.forEach((s) => URL.revokeObjectURL(s));
    toast(tr("Can't insert an image here", "Sem nelze vložit obrázek"), "error");
    return false;
  }
  imgs.forEach((f, i) => uploadForPlaceholder(editor, f, srcs[i]));
  return true;
}

/** Pasted HTML with embedded data: images -> upload them in the background. */
export function uploadDataUrlImages(editor: Editor, dataUrls: string[]) {
  for (const src of new Set(dataUrls)) {
    fetch(src)
      .then((r) => r.blob())
      .then((blob) => uploadForPlaceholder(editor, blob, src))
      .catch(() => {});
  }
}
