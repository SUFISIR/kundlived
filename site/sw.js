// KundliVed service worker — Phase 6.10 PWA (v2 strategy), Batch 1:
// the precache now covers the full app shell — every first-party JS
// module (incl. the ephemeris worker + client), the data JSON files,
// the guides and the icons — so a cold offline load boots the whole
// app, not just the shell page. Strategy unchanged (see below).
// HTML/CSS/JS are network-first, so a pushed fix shows on the first
// reload and the cache only serves when offline. The Swiss Ephemeris
// engine files under lib/swe3-3.2.0/ are cache-first AND written into the
// cache on first fetch, so after the first load the whole site —
// engine included — works fully offline.
// The service worker itself never sends birth data anywhere; it only
// caches the app's own static files. (The app's one optional network
// exception — the opt-in cloud cross-check — is the app's doing, off
// by default, and never routed through this worker's cache.)
// Phase E: the GeoNames place shards under data/places/ are NOT in
// the precache — they are large and prefix-sharded; the network-first
// handler below runtime-caches each shard on first use, so a place
// searched once stays searchable offline.
// EN+HI round: bumped so returning visitors drop the retired
// Marathi/Tamil assets and get the English+Hindi shell.
// 2035 terminal Phase D: bumped for chart-3d.js (2D/3D dashboard).
// 2035 terminal Phase A+B: bumped for terminal.css/celestial.js/
// zodiac-wheel.js in the precache; Three.js is runtime cache-first.
// GA round (Dec 2026): cache name bumped for the GA-tagged shell.
// Stage 6 (Dec 2026): bumped again for the design-polish shell
// (redesign.css §6, skeleton markup, app.js motion helpers).
// The Google Analytics script itself is cross-origin: the fetch
// handler below ignores cross-origin requests entirely, so gtag.js
// is never precached or runtime-cached by this worker.
const CACHE = "kundlived-v39-en-hi";
const SHELL = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./css/tokens.css",
  "./css/styles.css",
  "./kundlived-theme.css",
  "./css/redesign.css",
  "./css/terminal.css",
  "./yogas.json",
  "./js/advanced.js",
  "./js/app.js",
  "./js/aspects.js",
  "./js/charts.js",
  "./js/daily.js",
  "./js/dailyplus.js",
  "./js/dasha-notes.json",
  "./js/dasha-notes-data.js",
  "./js/remedies-data.js",
  "./js/dasha-tree.js",
  "./js/dashas.js",
  "./js/ephemeris-client.js",
  "./js/ephemeris-jobs.js",
  "./js/ephemeris.worker.js",
  "./js/features.js",
  "./js/gazetteer.js",
  "./js/i18n.js",
  "./js/kp.js",
  "./js/kp249.js",
  "./js/kpdeep.js",
  "./js/kundli.js",
  "./js/swe3-adapter.js",
  "./js/lalkitab.js",
  "./js/acg-near.js",
  "./js/matching.js",
  "./js/matchdeep.js",
  "./js/muhurta-scan.js",
  "./js/names-data.js",
  "./js/rashifal-period.js",
  "./js/festivals.js",
  "./js/numerology.js",
  "./js/phasea.js",
  "./js/places.js",
  "./js/plainreading.js",
  "./js/profiles.js",
  "./js/reconcile.js",
  "./js/remedies.json",
  "./js/skypack.js",
  "./js/systems.js",
  "./js/threelenses.js",
  "./js/tz.js",
  "./js/varga-matrix.js",
  "./js/varshaphal.js",
  "./js/visuals.js",
  "./js/yogas-eval.js",
  "./js/vastu.js",
  "./js/summary16.js",
  "./js/axis-nakshatra.js",
  "./js/phase2a.js",
  "./js/remedies-modern.js",
  "./js/nadi.js",
  "./js/phase2b.js",
  "./js/deep-panels.js",
  "./js/analytics-consent.js",
  "./js/celestial.js",
  "./js/zodiac-wheel.js",
  "./js/terminal-ui.js",
  "./js/chart-3d.js",
  "./guides/accuracy.html",
  "./guides/corrections.html",
  "./guides/how-to-read-your-chart.html",
  "./guides/what-is-sade-sati.html",
  "./guides/why-numbers-differ.html",
  "./guides/what-is-shadbala.html",
  "./guides/reading-north-indian-chart.html",
  "./guides/ayanamsa-why-lahiri.html",
  "./guides/nakshatra-basics.html",
  "./guides/vimshottari-dasha-basics.html",
  "./guides/what-is-rahu-kaal.html",
  "./guides/what-is-choghadiya.html",
  "./guides/tara-bala-chandra-bala.html",
  "./guides/mean-node-vs-true-node.html",
  "./guides/what-is-gun-milan.html",
  "./guides/what-is-panchang.html",
  "./icons/icon-192.png",
  "./icons/icon-512.png"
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

  // Engine files + vendored Three.js (2035 hero, lazy): cache-first,
  // stored on first successful fetch, never precached.
  if (url.pathname.includes("/lib/swe3-3.2.0/") || url.pathname.includes("/lib/three-0.188.0/")) {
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
  // cache:"no-cache" (audit round): the fetch must revalidate with
  // the server instead of being satisfied from the browser's HTTP
  // cache — /js/* and /css/* are unhashed filenames and are served
  // no-cache for the same reason (see _headers).
  event.respondWith(
    fetch(event.request, { cache: "no-cache" }).then((res) => {
      if (res && res.status === 200) {
        const copy = res.clone();
        caches.open(CACHE).then((cache) => cache.put(event.request, copy));
      }
      return res;
    }).catch(() => caches.match(event.request, { ignoreSearch: true }))
  );
});
