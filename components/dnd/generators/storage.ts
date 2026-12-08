"use client";

import { useCallback, useSyncExternalStore } from "react";
import type { GenSetting, Npc } from "@/lib/gen/types";

/** Tiny localStorage-backed stores (SSR-safe, memory fallback when storage is unavailable). */

const memory = new Map<string, string | null>();
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const emit = () => listeners.forEach((l) => l());

export function readKey(key: string): string | null {
  if (memory.has(key)) return memory.get(key) ?? null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeKey(key: string, value: string | null) {
  memory.set(key, value);
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    /* storage full / disabled – memory copy still works for this session */
  }
  emit();
}

/** String preference stored in localStorage. */
export function useLocalString<T extends string>(key: string, def: T, valid?: (v: string) => v is T): [T, (v: T) => void] {
  const value = useSyncExternalStore(
    subscribe,
    () => {
      const v = readKey(key);
      return v !== null && (!valid || valid(v)) ? (v as T) : def;
    },
    () => def,
  );
  const set = useCallback((v: T) => writeKey(key, v), [key]);
  return [value, set];
}

// ------------------------------------------------------------------ setting

export const SETTING_KEY = "wolf.gen.setting";
const isSetting = (v: string): v is GenSetting => v === "bohemia" || v === "fantasy";
export const useGenSetting = () => useLocalString<GenSetting>(SETTING_KEY, "bohemia", isSetting);

// ------------------------------------------------------------------ last used section

export const SECTION_KEY = "wolf.gen.section";
/** Last campaign notebook used for saving (or "other"). */
export const CAMPAIGN_KEY = "wolf.gen.campaign";

// ------------------------------------------------------------------ recent NPCs

export const RECENT_KEY = "wolf.gen.npcs";
const RECENT_MAX = 20;
const EMPTY: Npc[] = [];
let cache: { raw: string | null; list: Npc[] } = { raw: null, list: EMPTY };

function parseRecent(raw: string | null): Npc[] {
  if (raw === cache.raw) return cache.list;
  let list: Npc[] = EMPTY;
  try {
    const arr = raw ? (JSON.parse(raw) as Npc[]) : [];
    list = Array.isArray(arr) ? arr.filter((n) => n && typeof n.id === "string" && typeof n.name === "string" && n.stats && n.setting) : EMPTY;
  } catch {
    list = EMPTY;
  }
  cache = { raw, list };
  return list;
}

export function useRecentNpcs(): Npc[] {
  return useSyncExternalStore(
    subscribe,
    () => parseRecent(readKey(RECENT_KEY)),
    () => EMPTY,
  );
}

/** Insert / update an NPC at the top of the recent list. */
export function rememberNpc(npc: Npc) {
  const list = parseRecent(readKey(RECENT_KEY)).filter((n) => n.id !== npc.id);
  writeKey(RECENT_KEY, JSON.stringify([npc, ...list].slice(0, RECENT_MAX)));
}

export function forgetNpc(id: string) {
  const list = parseRecent(readKey(RECENT_KEY)).filter((n) => n.id !== id);
  writeKey(RECENT_KEY, JSON.stringify(list));
}

export function clearRecentNpcs() {
  writeKey(RECENT_KEY, JSON.stringify([]));
}

// ------------------------------------------------------------------ generic recent lists (items, towns)

/** A "last 20 on this device" list in localStorage, e.g. generated items or towns. */
export function recentStore<T extends { id: string; setting: GenSetting }>(key: string, valid: (x: T) => boolean, max = 20) {
  const empty: T[] = [];
  let memo: { raw: string | null; list: T[] } = { raw: null, list: empty };
  const parse = (raw: string | null): T[] => {
    if (raw === memo.raw) return memo.list;
    let list = empty;
    try {
      const arr = raw ? (JSON.parse(raw) as T[]) : [];
      list = Array.isArray(arr) ? arr.filter((x) => x && typeof x.id === "string" && valid(x)) : empty;
    } catch {
      list = empty;
    }
    memo = { raw, list };
    return list;
  };
  return {
    key,
    read: () => parse(readKey(key)),
    use: () => useSyncExternalStore(subscribe, () => parse(readKey(key)), () => empty),
    remember: (x: T) => writeKey(key, JSON.stringify([x, ...parse(readKey(key)).filter((y) => y.id !== x.id)].slice(0, max))),
    forget: (id: string) => writeKey(key, JSON.stringify(parse(readKey(key)).filter((y) => y.id !== id))),
  };
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Fallback for non-secure contexts (e.g. LAN dev server on a phone)
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }
}
