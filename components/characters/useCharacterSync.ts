"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { type CharacterData, diffPatch } from "@/lib/character";

export interface SheetBackend {
  load: () => Promise<{ name: string; data: CharacterData; updated_at: string } | null>;
  save: (patch: Partial<CharacterData>, name?: string) => Promise<string>;
}

export type SheetStatus = "loading" | "notfound" | "loaderror" | "saved" | "saving" | "error";

const SAVE_DELAY = 700;
const POLL_MS = 15_000;

/**
 * Local copy of a sheet that saves changed top-level keys (debounced) and picks up changes made elsewhere
 * (the DM, the player's link, the combat tracker) by polling while the page is visible and nothing is pending.
 */
export function useCharacterSync(backend: SheetBackend) {
  const [status, setStatus] = useState<SheetStatus>("loading");
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<CharacterData | null>(null);
  const [name, setNameState] = useState("");

  const base = useRef<{ data: CharacterData; name: string } | null>(null);
  const local = useRef<{ data: CharacterData; name: string } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saving = useRef(false);
  const backendRef = useRef(backend);
  useEffect(() => {
    backendRef.current = backend;
  });

  const pending = () => {
    const b = base.current;
    const l = local.current;
    if (!b || !l) return false;
    return l.name !== b.name || Object.keys(diffPatch(b.data, l.data)).length > 0;
  };

  const flushRef = useRef<() => Promise<void>>(async () => undefined);
  const flush = useCallback(async () => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    if (saving.current || !pending()) return;
    saving.current = true;
    setStatus("saving");
    try {
      // keep saving until nothing is left (edits made while a save was running)
      for (;;) {
        const b = base.current!;
        const l = local.current!;
        const patch = diffPatch(b.data, l.data);
        const nameChanged = l.name !== b.name;
        if (!Object.keys(patch).length && !nameChanged) break;
        await backendRef.current.save(patch, nameChanged ? l.name : undefined);
        base.current = { data: { ...b.data, ...patch }, name: l.name };
      }
      setError(null);
      setStatus("saved");
    } catch (e) {
      setError((e as Error).message);
      setStatus("error");
      timer.current = setTimeout(() => void flushRef.current(), 5000);
    } finally {
      saving.current = false;
    }
  }, []);
  useEffect(() => {
    flushRef.current = flush;
  }, [flush]);

  const schedule = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), SAVE_DELAY);
  }, [flush]);

  const refresh = useCallback(async (initial = false) => {
    if (!initial && (saving.current || pending())) return;
    try {
      const r = await backendRef.current.load();
      if (!r) {
        if (initial) setStatus("notfound");
        return;
      }
      if (!initial && (saving.current || pending())) return;
      base.current = { data: r.data, name: r.name };
      local.current = { data: r.data, name: r.name };
      setData(r.data);
      setNameState(r.name);
      if (initial) setStatus("saved");
    } catch (e) {
      if (initial) {
        setError((e as Error).message);
        setStatus("loaderror");
      }
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial load from the server
    void refresh(true);
    const onVis = () => {
      if (document.visibilityState === "visible") void refresh();
      else void flush();
    };
    const iv = setInterval(() => document.visibilityState === "visible" && void refresh(), POLL_MS);
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("pagehide", flush);
    return () => {
      clearInterval(iv);
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("pagehide", flush);
      void flush();
    };
  }, [refresh, flush]);

  const update = useCallback(
    (fn: (d: CharacterData) => CharacterData) => {
      const l = local.current;
      if (!l) return;
      const next = fn(l.data);
      local.current = { ...l, data: next };
      setData(next);
      schedule();
    },
    [schedule],
  );

  const setName = useCallback(
    (n: string) => {
      const l = local.current;
      if (!l) return;
      local.current = { ...l, name: n };
      setNameState(n);
      schedule();
    },
    [schedule],
  );

  return { status, error, data, name, update, setName, retry: flush, reload: () => refresh(true) };
}
