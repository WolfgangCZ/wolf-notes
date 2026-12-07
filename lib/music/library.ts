"use client";

import { create } from "zustand";
import { tr } from "../i18n";
import { currentUserId, supabase } from "../supabase";
import type { Playlist, Track } from "../types";
import { fetchYouTubeTitle, parseYouTubeId, youtubeFallbackTitle } from "./youtube";

/**
 * Music library: user-uploaded audio files (bucket "audio") + playlists.
 *
 * Played files are kept on the device in the Cache Storage ("wolf-audio"), so every track is downloaded from
 * Supabase only once per device (the free plan has a monthly download limit) and works offline afterwards.
 */
export const AUDIO_BUCKET = "audio";
const CACHE_NAME = "wolf-audio";
/** Supabase free plan: 50 MB per uploaded file. */
export const MAX_AUDIO_BYTES = 50 * 1024 * 1024;

// ------------------------------------------------------------------ formats

const EXT_MIME: Record<string, string> = {
  mp3: "audio/mpeg",
  m4a: "audio/mp4",
  m4b: "audio/mp4",
  mp4: "audio/mp4",
  aac: "audio/aac",
  ogg: "audio/ogg",
  oga: "audio/ogg",
  opus: "audio/ogg",
  wav: "audio/wav",
  flac: "audio/flac",
  webm: "audio/webm",
  weba: "audio/webm",
};
const TYPE_MIME: Record<string, string> = {
  "audio/mpeg": "audio/mpeg",
  "audio/mp3": "audio/mpeg",
  "audio/mp4": "audio/mp4",
  "audio/x-m4a": "audio/mp4",
  "audio/m4a": "audio/mp4",
  "audio/aac": "audio/aac",
  "audio/x-aac": "audio/aac",
  "audio/ogg": "audio/ogg",
  "audio/opus": "audio/ogg",
  "audio/wav": "audio/wav",
  "audio/x-wav": "audio/wav",
  "audio/wave": "audio/wav",
  "audio/vnd.wave": "audio/wav",
  "audio/flac": "audio/flac",
  "audio/x-flac": "audio/flac",
  "audio/webm": "audio/webm",
};
const MIME_EXT: Record<string, string> = {
  "audio/mpeg": "mp3",
  "audio/mp4": "m4a",
  "audio/aac": "aac",
  "audio/ogg": "ogg",
  "audio/wav": "wav",
  "audio/flac": "flac",
  "audio/webm": "webm",
};

/** For <input accept>. */
export const AUDIO_ACCEPT = "audio/*," + Object.keys(EXT_MIME).map((e) => "." + e).join(",");
export const FORMAT_LIST = "MP3, M4A/AAC, OGG, Opus, WAV, FLAC, WebM";

/** Normalized MIME type of an audio file, or null if it isn't a supported format. */
export function audioMime(file: File): string | null {
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  return EXT_MIME[ext] ?? TYPE_MIME[file.type.toLowerCase()] ?? null;
}

/** "03 - Dark_Forest.mp3" -> "Dark Forest" */
export function titleFromFile(name: string): string {
  const base = name.replace(/\.[^.]+$/, "").replace(/_+/g, " ").replace(/\s+/g, " ").trim();
  return base.replace(/^\d{1,3}\s*[-.)]\s*/, "").trim() || base || name;
}

/** Duration in seconds (null if this browser can't read the file). */
function readDuration(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const a = new Audio();
    const done = (v: number | null) => {
      clearTimeout(timer);
      URL.revokeObjectURL(url);
      a.removeAttribute("src");
      resolve(v);
    };
    const timer = setTimeout(() => done(null), 8000);
    a.preload = "metadata";
    a.onloadedmetadata = () => done(Number.isFinite(a.duration) ? a.duration : null);
    a.onerror = () => done(null);
    a.src = url;
  });
}

export function canPlay(mime: string | null | undefined): boolean {
  if (typeof document === "undefined" || !mime) return true;
  return document.createElement("audio").canPlayType(mime) !== "";
}

// ------------------------------------------------------------------ device cache

const cacheKey = (path: string) => `/__wolf-audio/${path}`;
const hasCaches = () => typeof caches !== "undefined";

async function openCache(): Promise<Cache | null> {
  if (!hasCaches()) return null;
  try {
    return await caches.open(CACHE_NAME);
  } catch {
    return null;
  }
}

/** Paths of tracks stored on this device. */
export async function cachedPaths(): Promise<Set<string>> {
  const c = await openCache();
  if (!c) return new Set();
  const keys = await c.keys();
  const prefix = "/__wolf-audio/";
  return new Set(
    keys
      .map((r) => decodeURIComponent(new URL(r.url).pathname))
      .filter((p) => p.startsWith(prefix))
      .map((p) => p.slice(prefix.length)),
  );
}

export async function clearAudioCache() {
  if (hasCaches()) await caches.delete(CACHE_NAME).catch(() => {});
}

const inflight = new Map<string, Promise<Blob>>();

/**
 * The audio file as a Blob: from the device cache, otherwise downloaded once (with progress 0..1) and cached.
 */
export function getAudioBlob(track: Track, onProgress?: (p: number) => void): Promise<Blob> {
  if (!track.path) return Promise.reject(new Error("Not a file track"));
  const path = track.path;
  const running = inflight.get(path);
  if (running) return running;
  const job = (async () => {
    const c = await openCache();
    const hit = await c?.match(cacheKey(path));
    if (hit) return hit.blob();
    const { data, error } = await supabase().storage.from(AUDIO_BUCKET).createSignedUrl(path, 60 * 60);
    if (error || !data) throw new Error(error?.message ?? tr("File not found", "Soubor nenalezen"));
    const res = await fetch(data.signedUrl);
    if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
    const total = Number(res.headers.get("content-length")) || track.size || 0;
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let got = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      got += value.length;
      if (total) onProgress?.(Math.min(1, got / total));
    }
    const type = track.mime || res.headers.get("content-type") || "audio/mpeg";
    const blob = new Blob(chunks as BlobPart[], { type });
    try {
      await c?.put(cacheKey(path), new Response(blob, { headers: { "Content-Type": type } }));
      useMusic.setState((s) => ({ cached: new Set(s.cached).add(path) }));
    } catch {
      /* quota exceeded – still playable */
    }
    return blob;
  })();
  inflight.set(path, job);
  job.finally(() => inflight.delete(path)).catch(() => {});
  return job;
}

// ------------------------------------------------------------------ upload (XHR for progress)

function uploadWithProgress(path: string, file: File, mime: string, onProgress: (p: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    supabase()
      .auth.getSession()
      .then(({ data }) => {
        const token = data.session?.access_token;
        if (!token) return reject(new Error("Not signed in"));
        const base = process.env.NEXT_PUBLIC_SUPABASE_URL!;
        const xhr = new XMLHttpRequest();
        xhr.open("POST", `${base}/storage/v1/object/${AUDIO_BUCKET}/${path}`);
        xhr.setRequestHeader("Authorization", `Bearer ${token}`);
        xhr.setRequestHeader("apikey", process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);
        xhr.setRequestHeader("Content-Type", mime);
        xhr.setRequestHeader("cache-control", "max-age=31536000");
        xhr.setRequestHeader("x-upsert", "false");
        xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) return resolve();
          let msg = `HTTP ${xhr.status}`;
          try {
            const j = JSON.parse(xhr.responseText);
            msg = j.message || j.error || msg;
          } catch {}
          if (xhr.status === 413 || /exceeded the maximum allowed size/i.test(msg))
            msg = tr("The file is larger than 50 MB.", "Soubor je větší než 50 MB.");
          else if (xhr.status === 403 || /row-level security/i.test(msg))
            msg = tr("Uploading isn’t allowed for this account.", "Tento účet nemůže nahrávat.");
          reject(new Error(msg));
        };
        xhr.onerror = () => reject(new Error(tr("Network error", "Chyba sítě")));
        xhr.send(file);
      }, reject);
  });
}

// ------------------------------------------------------------------ store

export interface UploadJob {
  id: string;
  name: string;
  progress: number;
  error?: string;
}

export interface AddOpts {
  playlistId?: string | null;
  tags?: string[];
}

interface MusicState {
  loaded: boolean;
  loading: boolean;
  error: string | null;
  tracks: Track[];
  playlists: Playlist[];
  uploads: UploadJob[];
  /** paths stored on this device */
  cached: Set<string>;

  load: (force?: boolean) => Promise<void>;
  /** new tracks get `tags` and are appended to playlist `playlistId` */
  upload: (files: File[], opts?: AddOpts) => Promise<void>;
  /** add YouTube links (one per line / any text with links); returns how many were added and which lines were invalid */
  addYouTube: (text: string, opts?: AddOpts) => Promise<{ added: number; invalid: string[] }>;
  setTags: (id: string, tags: string[]) => Promise<void>;
  /** fill in a missing title/duration (from the YouTube player) */
  fillMeta: (id: string, meta: { title?: string; duration?: number }) => Promise<void>;
  dismissUpload: (id: string) => void;
  renameTrack: (id: string, title: string) => Promise<void>;
  deleteTrack: (id: string) => Promise<void>;
  createPlaylist: (title: string) => Promise<Playlist>;
  renamePlaylist: (id: string, title: string) => Promise<void>;
  deletePlaylist: (id: string) => Promise<void>;
  setPlaylistTracks: (id: string, trackIds: string[]) => Promise<void>;
  saveOffline: (trackIds: string[], onProgress?: (done: number, total: number) => void) => Promise<number>;
  clearOffline: () => Promise<void>;
}

const byPos = (a: Playlist, b: Playlist) => a.position - b.position || a.created_at.localeCompare(b.created_at);

export const useMusic = create<MusicState>((set, get) => ({
  loaded: false,
  loading: false,
  error: null,
  tracks: [],
  playlists: [],
  uploads: [],
  cached: new Set(),

  load: async (force = false) => {
    if (get().loading || (get().loaded && !force)) return;
    set({ loading: true, error: null });
    try {
      const sb = supabase();
      const [t, p, cached] = await Promise.all([
        sb.from("tracks").select("*").order("created_at"),
        sb.from("playlists").select("*"),
        cachedPaths().catch(() => new Set<string>()),
      ]);
      if (t.error) throw t.error;
      if (p.error) throw p.error;
      set({ tracks: t.data as Track[], playlists: (p.data as Playlist[]).sort(byPos), cached, loaded: true });
    } catch (e) {
      set({ error: (e as Error).message });
    } finally {
      set({ loading: false });
    }
  },

  upload: async (files, { playlistId, tags = [] } = {}) => {
    const uid = await currentUserId();
    if (!uid) throw new Error("Not signed in");
    const jobs: (UploadJob & { file: File })[] = files.map((file) => ({
      id: crypto.randomUUID(),
      name: file.name,
      progress: 0,
      file,
    }));
    const patch = (id: string, p: Partial<UploadJob>) =>
      set((s) => ({ uploads: s.uploads.map((u) => (u.id === id ? { ...u, ...p } : u)) }));
    set((s) => ({ uploads: [...s.uploads, ...jobs.map((j) => ({ id: j.id, name: j.name, progress: 0 }))] }));
    const added: string[] = [];
    // two at a time: fast on good connections, doesn't choke phones
    const queue = [...jobs];
    const worker = async () => {
      for (let job = queue.shift(); job; job = queue.shift()) {
        const { file } = job;
        const mime = audioMime(file);
        if (!mime) {
          patch(job.id, { error: tr(`Unsupported format. Use ${FORMAT_LIST}.`, `Nepodporovaný formát. Použijte ${FORMAT_LIST}.`) });
          continue;
        }
        if (file.size > MAX_AUDIO_BYTES) {
          patch(job.id, { error: tr("The file is larger than 50 MB.", "Soubor je větší než 50 MB.") });
          continue;
        }
        try {
          const duration = await readDuration(file);
          const path = `${uid}/${crypto.randomUUID()}.${MIME_EXT[mime] ?? "bin"}`;
          await uploadWithProgress(path, file, mime, (p) => patch(job.id, { progress: p }));
          const { data, error } = await supabase()
            .from("tracks")
            .insert({ kind: "file", title: titleFromFile(file.name), path, mime, size: file.size, duration, tags })
            .select()
            .single();
          if (error) {
            await supabase().storage.from(AUDIO_BUCKET).remove([path]);
            throw error;
          }
          // the uploaded file is already here – keep it on the device so it never has to be downloaded
          try {
            const c = await openCache();
            await c?.put(cacheKey(path), new Response(file, { headers: { "Content-Type": mime } }));
            if (c) set((s) => ({ cached: new Set(s.cached).add(path) }));
          } catch {}
          set((s) => ({ tracks: [...s.tracks, data as Track], uploads: s.uploads.filter((u) => u.id !== job.id) }));
          added.push((data as Track).id);
        } catch (e) {
          patch(job.id, { error: (e as Error).message });
        }
      }
    };
    await Promise.all([worker(), worker()]);
    if (playlistId && added.length) {
      const pl = get().playlists.find((p) => p.id === playlistId);
      if (pl) await get().setPlaylistTracks(pl.id, [...pl.track_ids, ...added]);
    }
  },

  addYouTube: async (text, { playlistId, tags = [] } = {}) => {
    const lines = text
      .split(/[\s,]+/)
      .map((l) => l.trim())
      .filter(Boolean);
    const invalid: string[] = [];
    const ids: string[] = [];
    for (const l of lines) {
      const id = parseYouTubeId(l);
      if (!id) invalid.push(l);
      else if (!ids.includes(id)) ids.push(id);
    }
    const existing = new Map(get().tracks.filter((t) => t.youtube_id).map((t) => [t.youtube_id!, t]));
    const fresh = ids.filter((id) => !existing.has(id));
    const titles = await Promise.all(fresh.map(fetchYouTubeTitle));
    let inserted: Track[] = [];
    if (fresh.length) {
      const { data, error } = await supabase()
        .from("tracks")
        .insert(fresh.map((id, i) => ({ kind: "youtube", youtube_id: id, title: titles[i] ?? youtubeFallbackTitle(id), tags })))
        .select();
      if (error) throw error;
      inserted = data as Track[];
      set((s) => ({ tracks: [...s.tracks, ...inserted] }));
    }
    // links that were already in the library: just add the new tags
    for (const id of ids) {
      const t = existing.get(id);
      if (t && tags.some((g) => !t.tags.includes(g))) await get().setTags(t.id, [...new Set([...t.tags, ...tags])]);
    }
    const allIds = ids.map((id) => existing.get(id)?.id ?? inserted.find((t) => t.youtube_id === id)?.id).filter(Boolean) as string[];
    if (playlistId && allIds.length) {
      const pl = get().playlists.find((p) => p.id === playlistId);
      if (pl) await get().setPlaylistTracks(pl.id, [...pl.track_ids, ...allIds.filter((id) => !pl.track_ids.includes(id))]);
    }
    return { added: allIds.length, invalid };
  },

  setTags: async (id, tags) => {
    const clean = [...new Set(tags.map((t) => t.trim().toLowerCase()).filter(Boolean))];
    const prev = get().tracks;
    set((s) => ({ tracks: s.tracks.map((t) => (t.id === id ? { ...t, tags: clean } : t)) }));
    const { error } = await supabase().from("tracks").update({ tags: clean }).eq("id", id);
    if (error) {
      set({ tracks: prev });
      throw error;
    }
  },

  fillMeta: async (id, meta) => {
    const t = get().tracks.find((x) => x.id === id);
    if (!t) return;
    const patch: Partial<Track> = {};
    if (meta.duration && (!t.duration || Math.abs(t.duration - meta.duration) > 2)) patch.duration = meta.duration;
    if (meta.title && t.youtube_id && t.title === youtubeFallbackTitle(t.youtube_id)) patch.title = meta.title;
    if (!Object.keys(patch).length) return;
    set((s) => ({ tracks: s.tracks.map((x) => (x.id === id ? { ...x, ...patch } : x)) }));
    await supabase().from("tracks").update(patch).eq("id", id);
  },

  dismissUpload: (id) => set((s) => ({ uploads: s.uploads.filter((u) => u.id !== id) })),

  renameTrack: async (id, title) => {
    const { error } = await supabase().from("tracks").update({ title }).eq("id", id);
    if (error) throw error;
    set((s) => ({ tracks: s.tracks.map((t) => (t.id === id ? { ...t, title } : t)) }));
  },

  deleteTrack: async (id) => {
    const track = get().tracks.find((t) => t.id === id);
    if (!track) return;
    const sb = supabase();
    // remove it from playlists first (array column, no FK)
    for (const pl of get().playlists)
      if (pl.track_ids.includes(id)) await get().setPlaylistTracks(pl.id, pl.track_ids.filter((x) => x !== id));
    const { error } = await sb.from("tracks").delete().eq("id", id);
    if (error) throw error;
    const path = track.path;
    if (path) {
      await sb.storage.from(AUDIO_BUCKET).remove([path]);
      const c = await openCache();
      await c?.delete(cacheKey(path)).catch(() => {});
    }
    set((s) => {
      const cached = new Set(s.cached);
      if (path) cached.delete(path);
      return { tracks: s.tracks.filter((t) => t.id !== id), cached };
    });
  },

  createPlaylist: async (title) => {
    const position = get().playlists.reduce((m, p) => Math.max(m, p.position + 1), 0);
    const { data, error } = await supabase().from("playlists").insert({ title, position }).select().single();
    if (error) throw error;
    set((s) => ({ playlists: [...s.playlists, data as Playlist].sort(byPos) }));
    return data as Playlist;
  },

  renamePlaylist: async (id, title) => {
    const { error } = await supabase().from("playlists").update({ title }).eq("id", id);
    if (error) throw error;
    set((s) => ({ playlists: s.playlists.map((p) => (p.id === id ? { ...p, title } : p)) }));
  },

  deletePlaylist: async (id) => {
    const { error } = await supabase().from("playlists").delete().eq("id", id);
    if (error) throw error;
    set((s) => ({ playlists: s.playlists.filter((p) => p.id !== id) }));
  },

  setPlaylistTracks: async (id, trackIds) => {
    const prev = get().playlists;
    set((s) => ({ playlists: s.playlists.map((p) => (p.id === id ? { ...p, track_ids: trackIds } : p)) }));
    const { error } = await supabase().from("playlists").update({ track_ids: trackIds }).eq("id", id);
    if (error) {
      set({ playlists: prev });
      throw error;
    }
  },

  saveOffline: async (trackIds, onProgress) => {
    const tracks = trackIds.map((id) => get().tracks.find((t) => t.id === id)).filter((t): t is Track => !!t && !!t.path);
    let done = 0;
    let failed = 0;
    for (const t of tracks) {
      try {
        await getAudioBlob(t);
      } catch {
        failed++;
      }
      onProgress?.(++done, tracks.length);
    }
    return failed;
  },

  clearOffline: async () => {
    await clearAudioCache();
    set({ cached: new Set() });
  },
}));

// ------------------------------------------------------------------ formatting

export function fmtDuration(sec: number | null | undefined): string {
  if (sec == null || !Number.isFinite(sec)) return "–:––";
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${r}` : `${m}:${r}`;
}

export function fmtBytes(n: number): string {
  if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} kB`;
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(n < 10 * 1024 * 1024 ? 1 : 0)} MB`;
  return `${(n / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

// ------------------------------------------------------------------ tags

/** Scene / mood suggestions offered in the tag editor (stored as typed, lower-case). */
export function suggestedTags(): string[] {
  return tr(
    "combat,boss,tavern,town,forest,dungeon,travel,camp,night,mystery,horror,sad,epic,calm,celebration",
    "boj,boss,krčma,město,les,podzemí,cesta,tábor,noc,tajemství,horor,smutné,epické,klid,oslava",
  ).split(",");
}

/** All tags used in the library with counts, most used first. */
export function tagCounts(tracks: Track[]): { tag: string; count: number }[] {
  const m = new Map<string, number>();
  for (const t of tracks) for (const g of t.tags ?? []) m.set(g, (m.get(g) ?? 0) + 1);
  return [...m].map(([tag, count]) => ({ tag, count })).sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}
