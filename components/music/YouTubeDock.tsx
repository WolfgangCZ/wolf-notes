"use client";

import clsx from "clsx";
import { Maximize2, Minimize2, X } from "lucide-react";
import { useCallback, useState } from "react";
import { tr, useLang } from "@/lib/i18n";
import { useCurrentTrack, usePlayer } from "@/lib/music/player";
import { setYouTubeMount } from "@/lib/music/youtube";

/**
 * Floating window holding the YouTube player iframe. Rendered once in the app layout, OUTSIDE the language
 * re-mount, and never unmounted – so YouTube keeps playing across navigation. YouTube's terms require the
 * player to stay visible, so it can be made small but not hidden while a YouTube track is active.
 */
export default function YouTubeDock() {
  useLang(); // re-render labels on language change
  const active = usePlayer((s) => s.engine === "yt" && s.queue.length > 0);
  const track = useCurrentTrack();
  const [small, setSmall] = useState(false);
  // React must not manage the mount's children: YouTube replaces them with its iframe.
  const mount = useCallback((el: HTMLDivElement | null) => setYouTubeMount(el), []);

  return (
    <div
      className={clsx(
        "fixed right-4 z-30 overflow-hidden rounded-xl border border-line bg-surface shadow-pop print:hidden",
        small ? "w-40" : "w-64 max-w-[calc(100vw-2rem)] md:w-80",
        !active && "invisible pointer-events-none",
      )}
      style={{ bottom: "calc(5rem + env(safe-area-inset-bottom) + var(--dice-offset, 0px) + var(--player-h, 0px))" }}
      aria-hidden={!active}
    >
      <div className="flex h-9 items-center gap-1 pl-2.5 text-xs">
        <span className="min-w-0 flex-1 truncate font-medium text-fg">{track?.kind === "youtube" ? track.title : "YouTube"}</span>
        <button
          className="flex size-9 items-center justify-center text-muted hover:text-fg"
          onClick={() => setSmall((s) => !s)}
          aria-label={small ? tr("Larger video", "Větší video") : tr("Smaller video", "Menší video")}
        >
          {small ? <Maximize2 size={14} /> : <Minimize2 size={14} />}
        </button>
        <button
          className="flex size-9 items-center justify-center text-muted hover:text-fg"
          onClick={() => usePlayer.getState().stop()}
          aria-label={tr("Stop and close", "Zastavit a zavřít")}
        >
          <X size={15} />
        </button>
      </div>
      <div ref={mount} className="aspect-video w-full bg-black [&>iframe]:size-full" />
    </div>
  );
}
