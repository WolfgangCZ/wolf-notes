"use client";

import clsx from "clsx";
import { Loader2, Pause, Play, SkipBack, SkipForward, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { tr } from "@/lib/i18n";
import { fmtDuration } from "@/lib/music/library";
import { useCurrentTrack, usePlayer, usePlayerTime } from "@/lib/music/player";
import { href } from "@/lib/nav";

/** Is the user typing on a phone (editor / input focused)? Then the bar gets out of the way. */
function useTypingOnPhone() {
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    const check = () => {
      const a = document.activeElement as HTMLElement | null;
      const editable = !!a && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName));
      setTyping(editable && window.matchMedia("(max-width: 767px)").matches);
    };
    const later = () => setTimeout(check, 0);
    document.addEventListener("focusin", check);
    document.addEventListener("focusout", later);
    return () => {
      document.removeEventListener("focusin", check);
      document.removeEventListener("focusout", later);
    };
  }, []);
  return typing;
}

/** Compact "now playing" bar at the bottom of the main column. Hidden on the music page (it has the full player). */
export default function MiniPlayer({ hidden }: { hidden?: boolean }) {
  const track = useCurrentTrack();
  const playing = usePlayer((s) => s.playing);
  const loading = usePlayer((s) => s.loading);
  const error = usePlayer((s) => s.error);
  const queueLen = usePlayer((s) => s.queue.length);
  const typing = useTypingOnPhone();
  const visible = !!track && !hidden && !typing;

  // lift the floating dice button above the bar
  const ro = useRef<ResizeObserver | null>(null);
  const measure = useCallback((node: HTMLDivElement | null) => {
    ro.current?.disconnect();
    ro.current = null;
    const root = document.documentElement;
    if (!node) {
      root.style.removeProperty("--player-h");
      return;
    }
    const apply = () => root.style.setProperty("--player-h", `${node.offsetHeight}px`);
    apply();
    if (typeof ResizeObserver !== "undefined") {
      ro.current = new ResizeObserver(apply);
      ro.current.observe(node);
    }
  }, []);

  if (!visible) return null;
  const p = usePlayer.getState();

  return (
    <div className="shrink-0 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] print:hidden">
      <div ref={measure} className="relative">
        <Progress />
        <div className="flex h-14 items-center gap-1 pl-3 pr-1">
          <Link href={href.music()} className="min-w-0 flex-1 py-1" title={tr("Open music", "Otevřít hudbu")}>
            <span className="block truncate text-sm font-medium text-fg">{track.title || tr("Untitled", "Bez názvu")}</span>
            <span className={clsx("block truncate text-xs", error ? "text-danger" : "text-muted")}>
              {error ?? (loading !== null ? `${tr("Downloading", "Stahuji")} ${Math.round(loading * 100)} %` : <TimeLabel />)}
            </span>
          </Link>
          {queueLen > 1 && (
            <button className="icon-btn hidden size-10 sm:inline-flex" onClick={() => p.prev()} aria-label={tr("Previous", "Předchozí")}>
              <SkipBack size={18} />
            </button>
          )}
          <button
            className="icon-btn size-11 text-accent"
            onClick={() => p.toggle()}
            aria-label={playing ? tr("Pause", "Pozastavit") : tr("Play", "Přehrát")}
          >
            {loading !== null ? <Loader2 size={22} className="animate-spin" /> : playing ? <Pause size={22} /> : <Play size={22} />}
          </button>
          {queueLen > 1 && (
            <button className="icon-btn size-10" onClick={() => p.next()} aria-label={tr("Next", "Další")}>
              <SkipForward size={18} />
            </button>
          )}
          <button className="icon-btn size-10 text-muted" onClick={() => p.stop()} aria-label={tr("Stop and close", "Zastavit a zavřít")}>
            <X size={18} />
          </button>
        </div>
      </div>
    </div>
  );
}

function TimeLabel() {
  const [t, d] = usePlayerTime();
  return (
    <>
      {fmtDuration(t)} / {fmtDuration(d || null)}
    </>
  );
}

function Progress() {
  const [t, d] = usePlayerTime();
  const pct = d ? Math.min(100, (t / d) * 100) : 0;
  return (
    <div className="absolute inset-x-0 top-0 h-0.5 bg-line">
      <div className="h-full bg-accent transition-[width] duration-200" style={{ width: `${pct}%` }} />
    </div>
  );
}
