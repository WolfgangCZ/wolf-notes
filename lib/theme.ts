// Theme preference (System / Light / Dark). Dark mode = `.dark` class on <html>.
// THEME_INIT_SCRIPT runs inline in <head> before paint; applyTheme() re-applies at runtime.

export type ThemePref = "system" | "light" | "dark";

export const THEME_KEY = "wolf.theme";
export const THEME_COLORS = { light: "#f7f5f2", dark: "#121113" } as const;
/** Window event fired after setThemePref() (same tab). */
export const THEME_EVENT = "wolf:themepref";

declare global {
  interface Window {
    __wolfThemeListening?: boolean;
  }
}

function isPref(v: unknown): v is ThemePref {
  return v === "system" || v === "light" || v === "dark";
}

export function getThemePref(): ThemePref {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return isPref(v) ? v : "system";
  } catch {
    return "system";
  }
}

export function setThemePref(p: ThemePref): void {
  try {
    if (p === "system") localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, p);
  } catch {
    /* storage unavailable – still apply for this session */
  }
  applyTheme(p);
  window.dispatchEvent(new Event(THEME_EVENT));
}

/** Subscribe to preference changes (this tab + other tabs). For useSyncExternalStore. */
export function subscribeThemePref(cb: () => void): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key === THEME_KEY || e.key === null) cb();
  };
  window.addEventListener(THEME_EVENT, cb);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(THEME_EVENT, cb);
    window.removeEventListener("storage", onStorage);
  };
}

function systemDark(): boolean {
  return typeof window !== "undefined" && !!window.matchMedia?.("(prefers-color-scheme: dark)").matches;
}

function setThemeColor(color: string) {
  const metas = document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]');
  if (metas.length === 0) {
    const m = document.createElement("meta");
    m.name = "theme-color";
    m.content = color;
    document.head.appendChild(m);
  } else metas.forEach((m) => (m.content = color));
}

/** Apply the stored (or given) preference to <html>; also starts following system changes. */
export function applyTheme(pref: ThemePref = getThemePref()): void {
  if (typeof document === "undefined") return;
  const dark = pref === "dark" || (pref === "system" && systemDark());
  const root = document.documentElement;
  root.classList.toggle("dark", dark);
  root.style.colorScheme = dark ? "dark" : "light";
  setThemeColor(dark ? THEME_COLORS.dark : THEME_COLORS.light);

  if (!window.__wolfThemeListening) {
    window.__wolfThemeListening = true;
    window.matchMedia?.("(prefers-color-scheme: dark)").addEventListener?.("change", () => {
      if (getThemePref() === "system") applyTheme("system");
    });
    window.addEventListener("storage", (e) => {
      if (e.key === THEME_KEY || e.key === null) applyTheme();
    });
  }
}

/**
 * Inline script for the root layout <head> (before paint). Sets `.dark` on <html>, color-scheme and
 * <meta name="theme-color">, and follows system changes while the preference is "system".
 */
export const THEME_INIT_SCRIPT = `(function(){try{
var K=${JSON.stringify(THEME_KEY)},L=${JSON.stringify(THEME_COLORS.light)},D=${JSON.stringify(THEME_COLORS.dark)};
var mq=window.matchMedia?window.matchMedia("(prefers-color-scheme: dark)"):null;
function pref(){try{var v=localStorage.getItem(K);return v==="light"||v==="dark"?v:"system"}catch(e){return "system"}}
function apply(){var p=pref(),d=p==="dark"||(p==="system"&&!!(mq&&mq.matches)),r=document.documentElement;
r.classList.toggle("dark",d);r.style.colorScheme=d?"dark":"light";
var ms=document.querySelectorAll('meta[name="theme-color"]');
if(!ms.length){var m=document.createElement("meta");m.name="theme-color";m.content=d?D:L;document.head.appendChild(m)}
else for(var i=0;i<ms.length;i++)ms[i].content=d?D:L}
apply();
window.__wolfThemeListening=true;
if(mq&&mq.addEventListener)mq.addEventListener("change",function(){if(pref()==="system")apply()});
window.addEventListener("storage",function(e){if(e.key===K||e.key===null)apply()});
}catch(e){}})();`;
