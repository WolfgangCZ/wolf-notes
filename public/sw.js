/* Wolf Notes service worker.
 * - cache-first: /_next/static/* (immutable, hashed) and icons
 * - network-first: navigations (HTML), falling back to the cached page or the cached "/" shell offline
 * - everything cross-origin (Supabase API, storage, auth) is never touched or cached.
 * Bump VERSION to drop old caches.
 */
const VERSION = "wolf-v1";
const STATIC_CACHE = `${VERSION}-static`;
const PAGE_CACHE = `${VERSION}-pages`;
const SHELL_URLS = ["/", "/login"];
const MAX_PAGES = 40;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(PAGE_CACHE)
      .then((cache) =>
        Promise.all(
          SHELL_URLS.map((u) =>
            fetch(u, { credentials: "same-origin" })
              .then((res) => (res.ok ? cache.put(u, res) : undefined))
              .catch(() => undefined),
          ),
        ),
      )
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      // "wolf-audio" = music downloaded by the app (lib/music/library.ts) – never wipe it on updates
      .then((keys) => Promise.all(keys.filter((k) => !k.startsWith(`${VERSION}-`) && k !== "wolf-audio").map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

function isStaticAsset(url) {
  return (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/") ||
    /^\/(icon|apple-icon)[^/]*$/.test(url.pathname) ||
    url.pathname === "/favicon.ico"
  );
}

async function cacheFirst(request) {
  const cache = await caches.open(STATIC_CACHE);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok && res.type === "basic") cache.put(request, res.clone());
  return res;
}

async function trimPages(cache) {
  const keys = await cache.keys();
  const extra = keys.length - MAX_PAGES;
  for (let i = 0; i < extra; i++) {
    const path = new URL(keys[i].url).pathname;
    if (!SHELL_URLS.includes(path)) await cache.delete(keys[i]);
  }
}

async function networkFirstPage(request) {
  const cache = await caches.open(PAGE_CACHE);
  try {
    const res = await fetch(request);
    if (res.ok && res.type === "basic" && !res.redirected) {
      const url = new URL(request.url);
      await cache.put(url.pathname, res.clone());
      trimPages(cache);
    }
    return res;
  } catch (err) {
    const url = new URL(request.url);
    const hit = (await cache.match(url.pathname)) || (await cache.match("/"));
    if (hit) return hit;
    throw err;
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  // Never handle cross-origin requests (Supabase etc.).
  if (url.origin !== self.location.origin) return;
  // Next.js RSC / prefetch payloads: leave to the network.
  if (url.searchParams.has("_rsc") || request.headers.get("RSC") === "1") return;

  if (request.mode === "navigate") {
    event.respondWith(networkFirstPage(request));
    return;
  }
  if (isStaticAsset(url)) {
    event.respondWith(cacheFirst(request));
  }
});
