"use client";

import { tr } from "../i18n";
import type { Track } from "../types";

/**
 * YouTube playback via the official IFrame Player API (no npm dependency, loaded on demand).
 *
 * YouTube requires its player to be visible, so the iframe lives in <YouTubeDock> – a small floating window that
 * is mounted outside the page tree and keeps playing across navigation. On phones/tablets YouTube stops when
 * the screen locks or the browser goes to the background (that's a YouTube restriction for embedded players).
 */

/** Video id from any common YouTube URL (watch, youtu.be, shorts, embed, live, music.youtube.com) or a bare id. */
export function parseYouTubeId(input: string): string | null {
  const s = input.trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s;
  let u: URL;
  try {
    u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
  } catch {
    return null;
  }
  const host = u.hostname.toLowerCase().replace(/^(www|m|music)\./, "");
  let id: string | null = null;
  if (host === "youtu.be") id = u.pathname.split("/")[1] ?? null;
  else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    id = u.searchParams.get("v");
    if (!id) id = u.pathname.match(/^\/(?:shorts|embed|live|v)\/([^/?#]+)/)?.[1] ?? null;
  }
  return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
}

export const youtubeFallbackTitle = (id: string) => `YouTube ${id}`;

/** Title via YouTube oEmbed (CORS-enabled, no API key). */
export async function fetchYouTubeTitle(id: string): Promise<string | null> {
  try {
    const res = await fetch(
      `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}`,
    );
    if (!res.ok) return null;
    const j = (await res.json()) as { title?: string };
    return j.title?.trim() || null;
  } catch {
    return null;
  }
}

// ------------------------------------------------------------------ minimal IFrame API types

interface YTPlayer {
  loadVideoById(id: string): void;
  cueVideoById(id: string): void;
  playVideo(): void;
  pauseVideo(): void;
  stopVideo(): void;
  seekTo(sec: number, allowSeekAhead: boolean): void;
  getCurrentTime(): number;
  getDuration(): number;
  getPlayerState(): number;
  setVolume(v: number): void;
  getVideoData(): { title?: string; video_id?: string };
}
interface YTNamespace {
  Player: new (
    el: HTMLElement,
    opts: {
      width?: string;
      height?: string;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: () => void;
        onStateChange?: (e: { data: number }) => void;
        onError?: (e: { data: number }) => void;
      };
    },
  ) => YTPlayer;
}
declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

const S = { UNSTARTED: -1, ENDED: 0, PLAYING: 1, PAUSED: 2, BUFFERING: 3, CUED: 5 };

let apiPromise: Promise<YTNamespace> | null = null;
function loadApi(): Promise<YTNamespace> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  apiPromise ??= new Promise<YTNamespace>((resolve, reject) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prev?.();
      resolve(window.YT!);
    };
    const s = document.createElement("script");
    s.src = "https://www.youtube.com/iframe_api";
    s.async = true;
    s.onerror = () => {
      apiPromise = null;
      reject(new Error(tr("Couldn’t load YouTube. Are you online?", "YouTube se nepodařilo načíst. Jste online?")));
    };
    document.head.appendChild(s);
  });
  return apiPromise;
}

// ------------------------------------------------------------------ mount point (set by <YouTubeDock>)

let mountEl: HTMLElement | null = null;
const mountWaiters: ((el: HTMLElement) => void)[] = [];
export function setYouTubeMount(el: HTMLElement | null) {
  mountEl = el;
  if (el) mountWaiters.splice(0).forEach((w) => w(el));
}
const waitForMount = () =>
  mountEl ? Promise.resolve(mountEl) : new Promise<HTMLElement>((r) => mountWaiters.push(r));

// ------------------------------------------------------------------ engine

export interface EngineCallbacks {
  onPlay: () => void;
  onPause: () => void;
  onEnded: () => void;
  /** skip = move on to the next track */
  onError: (message: string, skip?: boolean) => void;
  onTime: () => void;
  onLoading: (p: number | null) => void;
  onMeta: (meta: { title?: string; duration?: number }) => void;
}

export interface Engine {
  load(track: Track, autoplay: boolean): Promise<void>;
  play(): void;
  pause(): void;
  stop(): void;
  seek(sec: number): void;
  time(): number;
  duration(): number;
  isPaused(): boolean;
  /** has a track loaded (as opposed to idle) */
  hasMedia(): boolean;
  setVolume(v: number): void;
}

export function createYouTubeEngine(cb: EngineCallbacks): Engine & { prepare: () => void } {
  let player: YTPlayer | null = null;
  let creating: Promise<YTPlayer> | null = null;
  let videoId: string | null = null;
  let volume = 0.8;
  let tick: ReturnType<typeof setInterval> | null = null;
  let metaSent: string | null = null;
  let tapTimer: ReturnType<typeof setTimeout> | null = null;

  const stopTick = () => {
    if (tick) clearInterval(tick);
    tick = null;
  };

  const ensure = (): Promise<YTPlayer> => {
    if (player) return Promise.resolve(player);
    creating ??= (async () => {
      const YT = await loadApi();
      const mount = await waitForMount();
      const inner = document.createElement("div");
      mount.replaceChildren(inner);
      return new Promise<YTPlayer>((resolve) => {
        const p = new YT.Player(inner, {
          width: "100%",
          height: "100%",
          playerVars: { playsinline: 1, rel: 0, modestbranding: 1, origin: location.origin },
          events: {
            onReady: () => {
              player = p;
              p.setVolume(Math.round(volume * 100));
              resolve(p);
            },
            onStateChange: (e) => {
              if (e.data === S.PLAYING) {
                if (tapTimer) clearTimeout(tapTimer);
                cb.onPlay();
                stopTick();
                tick = setInterval(cb.onTime, 250);
                if (videoId && metaSent !== videoId) {
                  metaSent = videoId;
                  const d = p.getDuration();
                  cb.onMeta({ title: p.getVideoData()?.title, duration: d > 0 ? d : undefined });
                }
              } else {
                stopTick();
                if (e.data === S.ENDED) cb.onEnded();
                else if (e.data === S.PAUSED) cb.onPause();
              }
              cb.onTime();
            },
            onError: (e) => {
              stopTick();
              cb.onPause();
              const msg =
                e.data === 101 || e.data === 150
                  ? tr("The owner of this video doesn’t allow playing it outside YouTube.", "Autor videa nepovoluje přehrávání mimo YouTube.")
                  : e.data === 100
                    ? tr("This video was removed or is private.", "Video bylo odstraněno nebo je soukromé.")
                    : tr("YouTube couldn’t play this video.", "YouTube toto video nedokázal přehrát.");
              cb.onError(msg, true);
            },
          },
        });
      });
    })();
    creating.catch(() => (creating = null));
    return creating;
  };

  const start = (p: YTPlayer, id: string, autoplay: boolean) => {
    videoId = id;
    if (autoplay) {
      p.loadVideoById(id);
      // Some mobile browsers only start YouTube after a tap on the video itself.
      if (tapTimer) clearTimeout(tapTimer);
      tapTimer = setTimeout(() => {
        const st = p.getPlayerState();
        if (videoId === id && st !== S.PLAYING && st !== S.BUFFERING)
          cb.onError(tr("Tap the video to start playback.", "Klepněte na video pro spuštění."));
      }, 4000);
    } else p.cueVideoById(id);
  };

  return {
    prepare: () => void ensure().catch(() => {}),
    async load(track, autoplay) {
      const id = track.youtube_id;
      if (!id) throw new Error("Missing YouTube id");
      cb.onLoading(null);
      // synchronous when the player exists -> still inside the tap (needed by iOS for sound)
      if (player) return start(player, id, autoplay);
      start(await ensure(), id, autoplay);
    },
    play: () => player?.playVideo(),
    pause: () => player?.pauseVideo(),
    stop: () => {
      stopTick();
      if (tapTimer) clearTimeout(tapTimer);
      videoId = null;
      player?.stopVideo();
    },
    seek: (sec) => player?.seekTo(Math.max(0, sec), true),
    time: () => (player && videoId ? player.getCurrentTime() || 0 : 0),
    duration: () => (player && videoId ? player.getDuration() || 0 : 0),
    isPaused: () => !player || player.getPlayerState() !== S.PLAYING,
    hasMedia: () => !!player && !!videoId,
    setVolume: (v) => {
      volume = v;
      player?.setVolume(Math.round(v * 100));
    },
  };
}
