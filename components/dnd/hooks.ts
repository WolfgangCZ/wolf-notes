"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

// ------------------------------------------------------------------ per-device boolean preference

const memory = new Map<string, boolean>();
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

function readBool(key: string, def: boolean): boolean {
  if (memory.has(key)) return memory.get(key)!;
  try {
    const v = window.localStorage.getItem(key);
    return v === null ? def : v === "1";
  } catch {
    return def;
  }
}

/** Boolean stored in localStorage (falls back to memory if storage is unavailable). SSR-safe. */
export function useLocalBool(key: string, def: boolean): [boolean, (v: boolean) => void] {
  const value = useSyncExternalStore(
    subscribe,
    () => readBool(key, def),
    () => def,
  );
  const set = useCallback(
    (v: boolean) => {
      memory.set(key, v);
      try {
        window.localStorage.setItem(key, v ? "1" : "0");
      } catch {
        /* ignore */
      }
      listeners.forEach((l) => l());
    },
    [key],
  );
  return [value, set];
}

// ------------------------------------------------------------------ real-time turn timer

/** Seconds since `key` (e.g. "round:turn") last changed, while `running`. */
export function useTurnTimer(key: string, running: boolean): number {
  const startRef = useRef<{ key: string; t: number } | null>(null);
  const [secs, setSecs] = useState(0);
  useEffect(() => {
    if (!running) {
      startRef.current = null;
      return;
    }
    if (!startRef.current || startRef.current.key !== key) startRef.current = { key, t: Date.now() };
    const start = startRef.current.t;
    const tick = () => setSecs(Math.max(0, Math.floor((Date.now() - start) / 1000)));
    const first = setTimeout(tick, 0);
    const iv = setInterval(tick, 500);
    return () => {
      clearTimeout(first);
      clearInterval(iv);
    };
  }, [key, running]);
  return secs;
}

// ------------------------------------------------------------------ screen wake lock

/** Keep the screen on while `active` (re-acquired when the tab becomes visible again). */
export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || typeof navigator === "undefined" || !("wakeLock" in navigator)) return;
    let sentinel: WakeLockSentinel | null = null;
    let cancelled = false;
    const acquire = async () => {
      if (cancelled || document.visibilityState !== "visible") return;
      try {
        const s = await navigator.wakeLock.request("screen");
        if (cancelled) void s.release().catch(() => {});
        else sentinel = s;
      } catch {
        /* denied (battery saver, iframe, …) */
      }
    };
    const onVisible = () => {
      if (document.visibilityState === "visible" && (!sentinel || sentinel.released)) void acquire();
    };
    void acquire();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
      if (sentinel && !sentinel.released) void sentinel.release().catch(() => {});
    };
  }, [active]);
}

// ------------------------------------------------------------------ dice button offset

/** Lift the global dice button (DiceRoller reads --dice-offset) while a bottom bar is shown. */
export function useDiceOffset(offset: string) {
  useEffect(() => {
    const root = document.documentElement;
    const prev = root.style.getPropertyValue("--dice-offset");
    root.style.setProperty("--dice-offset", offset);
    return () => {
      if (prev) root.style.setProperty("--dice-offset", prev);
      else root.style.removeProperty("--dice-offset");
    };
  }, [offset]);
}
