"use client";

import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { tr } from "../i18n";
import type { Track } from "../types";
import { getAudioBlob, useMusic } from "./library";
import { type Engine, type EngineCallbacks, createYouTubeEngine } from "./youtube";

/**
 * Global music player with one queue and two engines:
 *  - "audio": an <audio> element (module singleton) playing uploaded files from the device cache
 *    (see getAudioBlob – downloaded once, then free & offline),
 *  - "yt": the YouTube IFrame player shown in <YouTubeDock>.
 * Lives outside React, so it survives navigation and the language re-mount.
 */
export type LoopMode = "off" | "all" | "one";
export type EngineKind = "audio" | "yt";

interface PlayerState {
  /** track ids in play order */
  queue: string[];
  /** queue before shuffling (to restore the order) */
  baseQueue: string[];
  index: number;
  /** where the queue came from (music view tab) */
  source: string | null;
  engine: EngineKind | null;
  playing: boolean;
  /** 0..1 while downloading the current file, null when ready */
  loading: number | null;
  /** error or hint shown in the player */
  error: string | null;
  loop: LoopMode;
  shuffle: boolean;
  volume: number;

  /** `shuffle` overrides the shuffle preference for building this queue only */
  play: (trackIds: string[], startIndex?: number, source?: string | null, shuffle?: boolean) => void;
  toggle: () => void;
  next: (auto?: boolean) => void;
  prev: () => void;
  seek: (sec: number) => void;
  setVolume: (v: number) => void;
  cycleLoop: () => void;
  toggleShuffle: () => void;
  stop: () => void;
  /** drop a deleted track from the queue */
  forget: (trackId: string) => void;
}

const PREFS_KEY = "wolf.player";
function loadPrefs(): { loop: LoopMode; shuffle: boolean; volume: number } {
  const d = { loop: "all" as LoopMode, shuffle: false, volume: 0.8 };
  if (typeof window === "undefined") return d;
  try {
    return { ...d, ...JSON.parse(localStorage.getItem(PREFS_KEY) ?? "{}") };
  } catch {
    return d;
  }
}
function savePrefs() {
  const { loop, shuffle, volume } = usePlayer.getState();
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify({ loop, shuffle, volume }));
  } catch {}
}

// ------------------------------------------------------------------ time listeners (high frequency, outside zustand)

const timeListeners = new Set<() => void>();
const emitTime = () => timeListeners.forEach((f) => f());

// ------------------------------------------------------------------ engines

function callbacks(kind: EngineKind): EngineCallbacks {
  const mine = () => usePlayer.getState().engine === kind;
  return {
    onPlay: () => mine() && usePlayer.setState({ playing: true, error: null }),
    onPause: () => mine() && usePlayer.setState({ playing: false }),
    onEnded: () => {
      if (!mine()) return;
      if (usePlayer.getState().loop === "one") {
        engines[kind].seek(0);
        engines[kind].play();
      } else usePlayer.getState().next(true);
    },
    onError: (message, skip) => {
      if (!mine()) return;
      usePlayer.setState({ error: message });
      const { index, queue } = usePlayer.getState();
      if (skip && queue.length > 1)
        setTimeout(() => usePlayer.getState().index === index && usePlayer.getState().next(true), 2500);
    },
    onTime: emitTime,
    onLoading: (p) => mine() && usePlayer.setState({ loading: p }),
    onMeta: (meta) => {
      const t = currentTrack();
      if (t) void useMusic.getState().fillMeta(t.id, meta);
    },
  };
}

/** Tiny silent WAV – played synchronously inside the tap handler to unlock audio on iOS. */
const SILENCE = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=";

function createAudioEngine(cb: EngineCallbacks): Engine & { unlock: () => void } {
  let a: HTMLAudioElement | null = null;
  let url: string | null = null;
  let token = 0;
  const real = () => !!a?.src && a.src !== SILENCE;
  const el = () => {
    if (a) return a;
    const x = new Audio();
    a = x;
    x.preload = "auto";
    x.volume = usePlayer.getState().volume;
    x.addEventListener("play", () => real() && cb.onPlay());
    x.addEventListener("pause", () => real() && cb.onPause());
    x.addEventListener("ended", () => real() && cb.onEnded());
    x.addEventListener("error", () => {
      if (real()) cb.onError(tr("This device can’t play this file format.", "Toto zařízení neumí přehrát tento formát."), true);
    });
    for (const ev of ["timeupdate", "durationchange", "loadedmetadata", "seeked", "emptied"]) x.addEventListener(ev, cb.onTime);
    setupMediaSession();
    return x;
  };
  return {
    unlock: () => {
      const x = el();
      if (real()) return;
      x.src = SILENCE;
      x.play().catch(() => {});
    },
    async load(track, autoplay) {
      const x = el();
      const my = ++token;
      if (!track.path) throw new Error("Missing file");
      cb.onLoading(0);
      updateMediaMeta(track);
      const blob = await getAudioBlob(track, (p) => my === token && cb.onLoading(p));
      if (my !== token) return;
      if (url) URL.revokeObjectURL(url);
      url = URL.createObjectURL(blob);
      x.src = url;
      cb.onLoading(null);
      if (autoplay)
        await x.play().catch((e: Error) => {
          if (e.name !== "AbortError") cb.onPause();
        });
    },
    play: () => void el().play().catch(() => {}),
    pause: () => a?.pause(),
    stop: () => {
      token++;
      if (!a) return;
      a.pause();
      a.removeAttribute("src");
      a.load();
      if (url) URL.revokeObjectURL(url);
      url = null;
    },
    seek: (sec) => {
      if (a && Number.isFinite(sec)) a.currentTime = Math.max(0, Math.min(sec, a.duration || sec));
    },
    time: () => (real() ? a!.currentTime : 0),
    duration: () => (real() && Number.isFinite(a!.duration) ? a!.duration : 0),
    isPaused: () => !a || a.paused,
    hasMedia: real,
    setVolume: (v) => {
      if (a) a.volume = v;
    },
  };
}

const audioEngine = createAudioEngine(callbacks("audio"));
const ytEngine = createYouTubeEngine(callbacks("yt"));
const engines: Record<EngineKind, Engine> = { audio: audioEngine, yt: ytEngine };
const kindOf = (t: Track | undefined): EngineKind => (t?.kind === "youtube" ? "yt" : "audio");

/** Load the YouTube player in advance so the first tap can start sound immediately (mobile browsers). */
export const prepareYouTube = () => ytEngine.prepare();
/** Unlock audio inside a tap handler before awaiting anything (iOS). */
export const primeAudio = () => audioEngine.unlock();

// ------------------------------------------------------------------ music references (note chips)

/** What a "musicChip" in a note points at. */
export interface MusicRef {
  kind: "playlist" | "tag" | "track";
  /** playlist id, tag text or track id */
  ref: string;
  label: string;
}

/** Track ids + queue source for a reference; null if it no longer exists / is empty. */
export function resolveMusicRef(r: Pick<MusicRef, "kind" | "ref">): { ids: string[]; source: string; shuffle?: boolean } | null {
  const { tracks, playlists } = useMusic.getState();
  if (r.kind === "playlist") {
    const pl = playlists.find((p) => p.id === r.ref);
    const ids = pl?.track_ids.filter((id) => tracks.some((t) => t.id === id)) ?? [];
    return ids.length ? { ids, source: r.ref } : null;
  }
  if (r.kind === "tag") {
    const ids = tracks
      .filter((t) => t.tags.includes(r.ref))
      .sort((a, b) => a.title.localeCompare(b.title))
      .map((t) => t.id);
    return ids.length ? { ids, source: `tag:${r.ref}`, shuffle: true } : null;
  }
  return tracks.some((t) => t.id === r.ref) ? { ids: [r.ref], source: `track:${r.ref}` } : null;
}

/** Tap on a music chip: start it, or pause/resume if it is what's already playing. Returns false if not found. */
export async function playMusicRef(r: Pick<MusicRef, "kind" | "ref">): Promise<boolean> {
  primeAudio();
  await useMusic.getState().load();
  const res = resolveMusicRef(r);
  if (!res) return false;
  const p = usePlayer.getState();
  if (p.source === res.source && p.queue.length) p.toggle();
  else p.play(res.ids, 0, res.source, res.shuffle);
  return true;
}

const trackById = (id: string | undefined) => (id ? useMusic.getState().tracks.find((t) => t.id === id) : undefined);
const currentTrack = (): Track | undefined => {
  const { queue, index } = usePlayer.getState();
  return trackById(queue[index]);
};
/** Must run synchronously in the tap handler before anything async (iOS). */
const prime = (t: Track | undefined) => {
  if (kindOf(t) === "audio") audioEngine.unlock();
};

let loadToken = 0;
async function loadCurrent(autoplay: boolean) {
  const token = ++loadToken;
  const track = currentTrack();
  if (!track) return;
  const kind = kindOf(track);
  const prev = usePlayer.getState().engine;
  if (prev && prev !== kind) engines[prev].stop();
  usePlayer.setState({ engine: kind, error: null, loading: null, playing: autoplay ? usePlayer.getState().playing : false });
  engines[kind].setVolume(usePlayer.getState().volume);
  try {
    await engines[kind].load(track, autoplay);
  } catch (e) {
    if (token !== loadToken) return;
    usePlayer.setState({ loading: null, playing: false, error: (e as Error).message });
  }
}

// ------------------------------------------------------------------ store

function shuffled<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export const usePlayer = create<PlayerState>((set, get) => ({
  queue: [],
  baseQueue: [],
  index: 0,
  source: null,
  engine: null,
  playing: false,
  loading: null,
  error: null,
  ...loadPrefs(),

  play: (trackIds, startIndex = 0, source = null, shuffle) => {
    if (!trackIds.length) return;
    const doShuffle = shuffle ?? get().shuffle;
    const start = doShuffle && shuffle ? Math.floor(Math.random() * trackIds.length) : Math.min(Math.max(0, startIndex), trackIds.length - 1);
    const first = trackIds[start];
    prime(trackById(first));
    const queue = doShuffle ? [first, ...shuffled(trackIds.filter((_, i) => i !== start))] : [...trackIds];
    set({ queue, baseQueue: [...trackIds], index: queue.indexOf(first), source });
    void loadCurrent(true);
  },

  toggle: () => {
    const { queue, engine, loading } = get();
    if (!queue.length || loading !== null) return;
    const e = engine ? engines[engine] : null;
    if (!e || !e.hasMedia()) {
      prime(currentTrack());
      void loadCurrent(true);
    } else if (e.isPaused()) e.play();
    else e.pause();
  },

  next: (auto = false) => {
    const { queue, index, loop, engine } = get();
    if (!queue.length) return;
    let i = index + 1;
    if (i >= queue.length) {
      if (loop === "off" && auto) {
        if (engine) {
          engines[engine].pause();
          engines[engine].seek(0);
        }
        set({ playing: false });
        return;
      }
      i = 0;
    }
    if (!auto) prime(trackById(queue[i]));
    set({ index: i });
    void loadCurrent(true);
  },

  prev: () => {
    const { queue, index, engine } = get();
    if (!queue.length) return;
    const e = engine ? engines[engine] : null;
    if (e && (e.time() > 3 || queue.length === 1)) {
      e.seek(0);
      return;
    }
    const i = (index - 1 + queue.length) % queue.length;
    prime(trackById(queue[i]));
    set({ index: i });
    void loadCurrent(true);
  },

  seek: (sec) => {
    const { engine } = get();
    if (engine && Number.isFinite(sec)) engines[engine].seek(sec);
  },

  setVolume: (v) => {
    const volume = Math.max(0, Math.min(1, v));
    audioEngine.setVolume(volume);
    ytEngine.setVolume(volume);
    set({ volume });
    savePrefs();
  },

  cycleLoop: () => {
    const order: LoopMode[] = ["all", "one", "off"];
    set({ loop: order[(order.indexOf(get().loop) + 1) % order.length] });
    savePrefs();
  },

  toggleShuffle: () => {
    const { shuffle, queue, baseQueue, index } = get();
    const cur = queue[index];
    if (!shuffle) {
      const rest = shuffled(queue.filter((_, i) => i !== index));
      set({ shuffle: true, queue: cur ? [cur, ...rest] : rest, index: 0 });
    } else {
      const i = cur ? baseQueue.indexOf(cur) : 0;
      set({ shuffle: false, queue: [...baseQueue], index: Math.max(0, i) });
    }
    savePrefs();
  },

  stop: () => {
    loadToken++;
    audioEngine.stop();
    ytEngine.stop();
    set({ queue: [], baseQueue: [], index: 0, source: null, engine: null, playing: false, loading: null, error: null });
    if (typeof navigator !== "undefined" && "mediaSession" in navigator) navigator.mediaSession.metadata = null;
    emitTime();
  },

  forget: (trackId) => {
    const { queue, baseQueue, index, playing } = get();
    if (!queue.includes(trackId)) return;
    const isCurrent = queue[index] === trackId;
    const q = queue.filter((id) => id !== trackId);
    if (!q.length) return get().stop();
    const newIndex = Math.min(isCurrent ? index : q.indexOf(queue[index]), q.length - 1);
    set({ queue: q, baseQueue: baseQueue.filter((id) => id !== trackId), index: newIndex });
    if (isCurrent) void loadCurrent(playing);
  },
}));

// ------------------------------------------------------------------ hooks

function subscribeTime(cb: () => void) {
  timeListeners.add(cb);
  return () => {
    timeListeners.delete(cb);
  };
}
const activeEngine = () => {
  const k = usePlayer.getState().engine;
  return k ? engines[k] : null;
};

/** [currentTime, duration] of the playing track (re-renders ~4×/s while playing). */
export function usePlayerTime(): [number, number] {
  const t = useSyncExternalStore(
    subscribeTime,
    () => Math.floor((activeEngine()?.time() ?? 0) * 4) / 4,
    () => 0,
  );
  const d = useSyncExternalStore(
    subscribeTime,
    () => Math.round(activeEngine()?.duration() ?? 0),
    () => 0,
  );
  return [t, d];
}

export function useCurrentTrack(): Track | undefined {
  const id = usePlayer((s) => s.queue[s.index]);
  return useMusic((s) => (id ? s.tracks.find((t) => t.id === id) : undefined));
}

// ------------------------------------------------------------------ lock screen / headset controls (files)

function setupMediaSession() {
  if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
  const ms = navigator.mediaSession;
  const p = () => usePlayer.getState();
  const on = (a: MediaSessionAction, h: MediaSessionActionHandler) => {
    try {
      ms.setActionHandler(a, h);
    } catch {}
  };
  on("play", () => p().toggle());
  on("pause", () => activeEngine()?.pause());
  on("nexttrack", () => p().next());
  on("previoustrack", () => p().prev());
  on("seekto", (d) => d.seekTime != null && p().seek(d.seekTime));
  on("seekbackward", (d) => p().seek((activeEngine()?.time() ?? 0) - (d.seekOffset ?? 10)));
  on("seekforward", (d) => p().seek((activeEngine()?.time() ?? 0) + (d.seekOffset ?? 10)));
  on("stop", () => p().stop());
}

function updateMediaMeta(track: Track) {
  if (typeof navigator === "undefined" || !("mediaSession" in navigator) || typeof MediaMetadata === "undefined") return;
  navigator.mediaSession.metadata = new MediaMetadata({
    title: track.title,
    artist: "Wolf Notes",
    artwork: [{ src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" }],
  });
}
