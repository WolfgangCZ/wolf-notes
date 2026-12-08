"use client";

import { currentUserId, supabase } from "./supabase";

export const IMAGE_BUCKET = "images";
const MAX_DIM = 2000;
const QUALITY = 0.85;

/** Downscale big photos and convert to WebP (keeps GIF/SVG as-is). */
async function compress(file: File, maxDim = MAX_DIM): Promise<Blob> {
  if (/image\/(gif|svg\+xml)/.test(file.type)) return file;
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, maxDim / Math.max(bmp.width, bmp.height));
    const w = Math.round(bmp.width * scale);
    const h = Math.round(bmp.height * scale);
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, w, h);
    bmp.close?.();
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/webp", QUALITY));
    // Some browsers (old Safari) can't encode WebP -> fall back to JPEG
    if (blob && blob.type === "image/webp") return blob.size < file.size ? blob : file;
    const jpg = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", QUALITY));
    return jpg && jpg.size < file.size ? jpg : file;
  } catch {
    return file;
  }
}

const extFor = (type: string) =>
  ({ "image/webp": "webp", "image/jpeg": "jpg", "image/png": "png", "image/gif": "gif", "image/svg+xml": "svg", "image/avif": "avif" })[
    type
  ] ?? "bin";

/** Upload an image file; returns its storage path ("<uid>/<uuid>.<ext>"). `maxDim`: longest side (maps use more). */
export async function uploadImage(file: File, opts: { maxDim?: number } = {}): Promise<string> {
  const uid = await currentUserId();
  if (!uid) throw new Error("Not signed in");
  const blob = await compress(file, opts.maxDim);
  const type = blob.type || file.type || "image/png";
  const path = `${uid}/${crypto.randomUUID()}.${extFor(type)}`;
  const { error } = await supabase().storage.from(IMAGE_BUCKET).upload(path, blob, {
    contentType: type,
    cacheControl: "31536000",
    upsert: false,
  });
  if (error) throw new Error(error.message);
  return path;
}

// ------------------------------------------------------------------ signed URL cache
const TTL_SEC = 60 * 60 * 24; // 24h
const cache = new Map<string, { url: string; exp: number }>();
const pending = new Map<string, Promise<string>>();
let batch: { path: string; resolve: (u: string) => void; reject: (e: unknown) => void }[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;

function flush() {
  const items = batch;
  batch = [];
  timer = null;
  const paths = [...new Set(items.map((i) => i.path))];
  supabase()
    .storage.from(IMAGE_BUCKET)
    .createSignedUrls(paths, TTL_SEC)
    .then(({ data, error }) => {
      if (error) throw error;
      const map = new Map<string, string>();
      data?.forEach((d) => d.signedUrl && d.path && map.set(d.path, d.signedUrl));
      for (const it of items) {
        const url = map.get(it.path);
        if (url) {
          cache.set(it.path, { url, exp: Date.now() + (TTL_SEC - 600) * 1000 });
          it.resolve(url);
        } else it.reject(new Error("Image not found"));
        pending.delete(it.path);
      }
    })
    .catch((e) => {
      for (const it of items) {
        pending.delete(it.path);
        it.reject(e);
      }
    });
}

/** Resolve a storage path to a (cached, batched) signed URL. */
export function imageUrl(path: string): Promise<string> {
  const hit = cache.get(path);
  if (hit && hit.exp > Date.now()) return Promise.resolve(hit.url);
  const p = pending.get(path);
  if (p) return p;
  const prom = new Promise<string>((resolve, reject) => {
    batch.push({ path, resolve, reject });
    if (!timer) timer = setTimeout(flush, 15);
  });
  pending.set(path, prom);
  return prom;
}

/** Download image bytes (used by the ZIP export). */
export async function downloadImage(path: string): Promise<Blob> {
  const { data, error } = await supabase().storage.from(IMAGE_BUCKET).download(path);
  if (error || !data) throw new Error(error?.message ?? "download failed");
  return data;
}
