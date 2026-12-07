"use client";

import { create } from "zustand";

/**
 * Two-language UI (English / Czech).
 *
 * Usage everywhere (components, menus, toasts, helpers):
 *    tr("New page", "Nová stránka")
 *    plural(n, ["page", "pages"], ["stránka", "stránky", "stránek"])   // -> "3 stránky"
 *
 * The AppShell re-mounts its tree when the language changes (key={lang}), so plain `tr()` calls in render
 * always show the current language. Components that must react without a remount can use `useLang()`.
 */
export type Lang = "en" | "cs";
const KEY = "wolf.lang";

function initialLang(): Lang {
  if (typeof window === "undefined") return "en";
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === "en" || saved === "cs") return saved;
  } catch {}
  const nav = (navigator.languages?.[0] || navigator.language || "en").toLowerCase();
  return nav.startsWith("cs") || nav.startsWith("sk") ? "cs" : "en";
}

export const useLangStore = create<{ lang: Lang; setLang: (l: Lang) => void }>((set) => ({
  lang: initialLang(),
  setLang: (lang) => {
    try {
      localStorage.setItem(KEY, lang);
    } catch {}
    if (typeof document !== "undefined") document.documentElement.lang = lang;
    set({ lang });
  },
}));

export const useLang = () => useLangStore((s) => s.lang);
export const getLang = (): Lang => useLangStore.getState().lang;

/** Translate: pass the English and Czech text. */
export function tr(en: string, cs: string): string {
  return getLang() === "cs" ? cs : en;
}

/**
 * Pluralize with the count prefixed.
 * en: [one, other]; cs: [1, 2–4, 0 & 5+]  e.g. ["stránka", "stránky", "stránek"]
 */
export function plural(n: number, en: [string, string], cs: [string, string, string], withCount = true): string {
  let word: string;
  if (getLang() === "cs") word = n === 1 ? cs[0] : n >= 2 && n <= 4 ? cs[1] : cs[2];
  else word = n === 1 ? en[0] : en[1];
  return withCount ? `${n} ${word}` : word;
}

/** BCP-47 locale for dates/numbers. */
export const locale = () => (getLang() === "cs" ? "cs-CZ" : "en-GB");
