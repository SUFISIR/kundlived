// KundliVed service worker — Phase 6.10 PWA (v2 strategy).
// HTML/CSS/JS are network-first, so a pushed fix shows on the first
// reload and the cache only serves when offline. The Swiss Ephemeris
// engine files under lib/swisseph/ are cache-first AND written into the
// cache on first fetch, so after the first load the whole site —
// engine included — works fully offline.
// Birth data is never sent anywhere by the app itself.
const CACHE = "kundlived-v8-phaseA-folio";
const SHELL = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./css/tokens.css",
  "./css/styles.css",
  "./kundlived-theme.css",
  "./js/app.js",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== self.location.origin) return;

  // Engine files: cache-first, and stored on first successful fetch.
  if (url.pathname.includes("/lib/swisseph/")) {
    event.respondWith(
      caches.match(event.request).then((cached) => {
        if (cached) return cached;
        return fetch(event.request).then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE).then((cache) => cache.put(event.request, copy));
          }
          return res;
        });
      })
    );
    return;
  }

  // Everything else (HTML/CSS/JS): network-first; only successful
  // responses are cached, so a 404/500 can never poison the cache.
  event.respondWith(
    fetch(event.request).then((res) => {
      if (res && res.status === 200) {
        const copy = res.clone();
        caches.open(CACHE).then((cache) => cache.put(event.request, copy));
      }
      return res;
    }).catch(() => caches.match(event.request, { ignoreSearch: true }))
  );
});
