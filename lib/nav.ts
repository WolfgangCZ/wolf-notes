"use client";

import { usePathname, useRouter } from "next/navigation";
import { useMemo } from "react";

export type Route =
  | { kind: "home" }
  | { kind: "notebook"; id: string }
  | { kind: "section"; id: string }
  | { kind: "page"; id: string }
  | { kind: "search" }
  | { kind: "tag"; tag: string }
  | { kind: "trash" }
  | { kind: "settings" }
  | { kind: "encounters" }
  | { kind: "encounter"; id: string }
  | { kind: "generators" }
  | { kind: "music" };

export const href = {
  home: () => "/",
  notebook: (id: string) => `/n/${id}`,
  section: (id: string) => `/s/${id}`,
  page: (id: string) => `/p/${id}`,
  search: () => "/search",
  tag: (tag: string) => `/tag/${encodeURIComponent(tag)}`,
  trash: () => "/trash",
  settings: () => "/settings",
  encounters: () => "/encounters",
  encounter: (id: string) => `/encounters/${id}`,
  generators: () => "/generators",
  music: () => "/music",
};

export function parseRoute(pathname: string): Route {
  const [a, b] = pathname.split("/").filter(Boolean);
  switch (a) {
    case "n":
      return b ? { kind: "notebook", id: b } : { kind: "home" };
    case "s":
      return b ? { kind: "section", id: b } : { kind: "home" };
    case "p":
      return b ? { kind: "page", id: b } : { kind: "home" };
    case "search":
      return { kind: "search" };
    case "tag":
      return b ? { kind: "tag", tag: decodeURIComponent(b) } : { kind: "search" };
    case "trash":
      return { kind: "trash" };
    case "settings":
      return { kind: "settings" };
    case "generators":
      return { kind: "generators" };
    case "music":
      return { kind: "music" };
    case "encounters":
      return b ? { kind: "encounter", id: b } : { kind: "encounters" };
    default:
      return { kind: "home" };
  }
}

export function useRoute(): Route {
  const pathname = usePathname() ?? "/";
  return useMemo(() => parseRoute(pathname), [pathname]);
}

export function useNav() {
  return useRouter();
}
