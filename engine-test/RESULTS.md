# WASM Feasibility Spike — Results (Phase 0)

**Run date:** 2026-12-06
**Question:** can the kundli be calculated in the visitor's browser
(Route 1), accurately enough to pass the golden-chart gate?
**Verdict: YES — Route 1 is viable.**

## Package tested

- **Name:** `swisseph-wasm` (npm), version **0.1.0**
- A WebAssembly build of the real **Swiss Ephemeris** (Emscripten),
  with its ephemeris data file bundled (`swisseph.wasm` 0.56 MB +
  `swisseph.data` 2.15 MB — small enough to ship on Cloudflare Pages).
- **Licence: GPL-3.0-or-later** (per the package's npm metadata).
  Note for the owner: GPL is open-source, but before public launch the
  site must comply with GPL terms (publish the site's source) — a
  licence review belongs in Phase 3. This is NOT the BSL-licensed
  vedaksha core, which the roadmap excludes from the public site.
- Test project: `engine-test/spike/` (`npm install swisseph-wasm`,
  script `spike.mjs`, run with Node 24 — the same WASM runs in browsers).

## Test

Birth moment of the golden chart: 29 May 1996, 16:59 IST = 11:29 UTC,
Hisar (29.1492 N, 75.7217 E), sidereal mode Lahiri.

| Value | Golden (PyJHora) | swisseph-wasm | Diff | Tolerance | Result |
|---|---|---|---|---|---|
| Ayanamsa (Lahiri) | 23.806924° | 23.806915° | 0.000009° | — | — |
| Moon | Virgo 29.995° (abs 179.995) | Virgo 29.9943° (abs 179.9943) | 0.0007° | ±0.01° | **PASS** |
| Lagna | Libra 15.483° (abs 195.483) | Libra 15.4841° (abs 195.4841) | 0.0011° | ±0.05° | **PASS** |

The WASM Moon also lands inside Virgo (29.9943°), agreeing with all
five benchmark engines — the browser engine sees the same sky.

## Conclusion

- **Route 1 (Browser-WASM on Cloudflare Pages) is confirmed as the
  primary route.** The calculation is a genuine Swiss Ephemeris, runs
  fully on the visitor's device, and birth data never leaves it —
  exactly the privacy rule.
- Route 2 (Python API) stays as the documented fallback only.
- The full Jyotish layer (vargas, dashas, Shadbala, Ashtakavarga) will
  be our own JavaScript code on top of these positions in Phase 1–2,
  gated by the QA pack in `qa/` after every change. PyJHora remains
  the reference implementation the JS layer is verified against.
