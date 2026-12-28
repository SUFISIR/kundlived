# KundliVed — Redesign Baseline (Phase 1: Audit, No Changes)

**Date:** 2026-12-07 · **Git HEAD:** `00a0dde011110ea6f10495c32d766aec90dcf89d`
**Live service worker:** `kundlived-v23-auditfix` · **Live site:** https://kundlived.pages.dev

This document is the Phase 1 deliverable of the redesign master brief:
a verified inventory of what exists, the DOM contracts the UI depends
on, and the recorded test baseline. **No site file was changed to
produce it.** Every later redesign stage is measured against this
baseline: a stage counts as done only when the full battery below is
green, the golden-chart hash is identical, CI is green, and the
Cloudflare Pages deployment succeeds.

---

## 1. Baseline test results (recorded 2026-12-07, HEAD `00a0dde`)

### Node verification battery (exact CI list, run locally from `site/`)

37 suite invocations, **4,484 checks passed, 0 failed.**

| Suite | Passed | Failed | Suite | Passed | Failed |
|---|---|---|---|---|---|
| verify | 58 | 0 | verify-kp249 | 74 | 0 |
| verify-phase2 | 70 | 0 | verify-yogas | 32 | 0 |
| verify-phase3-6 | 57 | 0 | verify-worker | 48 | 0 |
| verify-stageA | 56 | 0 | verify-themes | 94 | 0 |
| verify-stageB | 84 | 0 | verify-batch2 | 170 | 0 |
| verify-stageC | 17 | 0 | verify-batch3 | 80 | 0 |
| verify-stageD | 560 | 0 | verify-phaseB | 64 | 0 |
| verify-stageE | 17 | 0 | verify-phaseB2 | 81 | 0 |
| verify-stageF | 183 | 0 | verify-phaseC | 59 | 0 |
| verify-stageG | 165 | 0 | verify-phaseD | 49 | 0 |
| verify-stageH | 38 | 0 | verify-phaseE | 31 | 0 |
| verify-stageI | 55 | 0 | verify-seo | 156 | 0 |
| verify-stageJ | 9 | 0 | verify-combined | 1266 | 0 |
| verify-benchmark | **103** | 0 | verify-shellfix | 20 | 0 |
| verify-btr | 4 | 0 | verify-phaseF | 42 | 0 |
| verify-tz | 17 | 0 | verify-phaseA | 326 | 0 |
| verify-review2 | 16 | 0 | i18n-coverage | 305 | 0 |
| verify-plain | 26 | 0 | verify-profiles | 31 | 0 |
| verify-sangam | 21 | 0 | | | |

- **Benchmark: 103/103** (verify-benchmark), tolerances unchanged.
- **Oracle ladder** (Skyfield + JPL DE440, `tests/oracle_ladder.py`):
  **PASS** locally and in CI. Largest Moon difference 0.00706° on the
  1900 Paris case — the documented DE431-vs-DE440 lunar-generation
  divergence, printed as a NOTE by design; it is not a failure and the
  tolerance is never loosened to hide it.
- **API verify** (`api/verify_api.py` against a locally booted
  `uvicorn api.main:app`): **32 passed, 0 failed** (golden chart, Milan
  pairs, 422/413/429 hardening checks). CI agrees: 32/32.
- **Browser e2e** (`tests/e2e-tabs.mjs`):
  - *Local (this VM):* partial — **109 passed, 1 failed**, the failure
    being the known harness `waitFor` timeout at the "amanta festival
    note restored" step, which aborts the remaining sections. This is
    the documented local-environment flake (worker latency on a
    1.5-vCPU shared VM); it reproduces identically on pristine HEAD
    and is not a code regression. The harness process then hung on
    browser cleanup and was stopped manually.
  - *CI (same HEAD `00a0dde`, verify run 47859392996):*
    **295 passed, 0 failed.** CI is the arbiter for e2e.
  - CI run 47859392996 overall: **success** (verify + verify-api jobs,
    oracle ladder PASS, Pages check-run success).

### Frozen reference hashes (must remain identical through the redesign)

- Golden chart (`qa/golden-chart.json`):
  `5d6dececab554f7f9042326ff6499319098f5cb0fa08fe301f4fa0c6b80ac66a`
- Benchmark results (`site/data/benchmark-results.json`):
  `c97996ae2637652ec7ad0fbb753ab360e66a5e917ea02f832eb859e639234d35`

### Exact test commands

```bash
cd site
# Node battery (the CI list, in CI order)
for t in verify verify-phase2 verify-phase3-6 \
         verify-stageA verify-stageB verify-stageC verify-stageD \
         verify-stageE verify-stageF verify-stageG verify-stageH \
         verify-stageI verify-stageJ \
         verify-benchmark verify-btr verify-tz verify-review2 \
         verify-plain verify-sangam verify-profiles i18n-coverage \
         verify-phaseA verify-kp249 verify-yogas \
         verify-worker verify-themes verify-batch2 verify-batch3 \
         verify-phaseB verify-phaseB2 verify-phaseC verify-phaseD \
         verify-phaseE verify-seo verify-combined verify-shellfix \
         verify-phaseF; do node "tests/$t.mjs"; done
# Oracle ladder (needs skyfield + a DE440s kernel)
node tests/dump_tropical.mjs
SKYFIELD_EPH=$HOME/skyfield-data/de440s.bsp python3 tests/oracle_ladder.py
# Browser e2e (needs chrome-headless-shell in the Playwright cache path)
node tests/e2e-tabs.mjs
# Backend (from repo root; install api/requirements.txt first)
uvicorn api.main:app --port 8937 --no-access-log &
python3 api/verify_api.py http://127.0.0.1:8937
```

`verify.mjs` also needs the PyJHora reference venv at
`~/workspace/research_notes/kundli-github-upgrade-20261206/venv`
(CI provisions an equivalent venv at the same path; `PYTHON` env
override is supported).

---

## 2. Architecture and module map

Static site, no build step, no framework. `site/index.html` (1,850
lines) is the single-page application shell; `site/js/app.js` (3,959
lines) is the controller; computation runs in a Web Worker
(`ephemeris.worker.js` → `ephemeris-jobs.js`) over the vendored Swiss
Epheremis WASM build in `site/lib/swisseph/`, loaded lazily on first
use. 529 HTML pages total under `site/` (11,101 files), of which
`index.html` is the only hand-written application page — the rest are
committed generator output and static content pages (§6, §7).

### `site/js/` — 44 files, 13,390 lines

| Module | Lines | Role |
|---|---|---|
| app.js | 3,959 | Controller: form, rendering, event wiring, router, drawer, export/print |
| i18n.js | 1,719 | Dictionaries + per-language name tables (EN/HI/MR/TA) |
| advanced.js | 1,199 | Vargas, Shadbala, Ashtakavarga, Bhava Bala, karakas/arudhas data |
| phasea.js | 450 | Phase-A advanced computations (worker-side) |
| dailyplus.js | 394 | Tara/Chandra Bala, Hora, Choghadiya, Rahu Kaal |
| kundli.js | 374 | **Core calculation layer (OFF-LIMITS, §9)** |
| features.js | 363 | Dosha/bhanga checks, combustion, yuddha, vargottama, syllables |
| festivals.js | 339 | Festival/vrat calendar computation |
| ephemeris-jobs.js | 329 | Worker job implementations |
| threelenses.js | 312 | Lal Kitab + numerology + Sangam reading builders |
| plainreading.js | 287 | Parashari plain-language reading builder |
| daily.js | 254 | Daily transits + Moon-transit themes |
| charts.js | 238 | North/South/East Indian SVG chart rendering |
| dashas.js | 214 | Yogini/Chara/Kalachakra/Sudarshana, Argala, dasha data |
| rashifal-period.js | 212 | Weekly/monthly/yearly rashifal |
| names-data.js | 211 | Baby-name dataset |
| varshaphal.js | 208 | Varshaphal + Mudda |
| skypack.js | 183 | Upagrahas, sahams, avasthas, sky calendar data |
| ephemeris-client.js | 162 | **Engine client (OFF-LIMITS, §9)** |
| matching.js | 145 | Ashtakoota Gun Milan + deep compare |
| places.js | 145 | Built-in places database |
| muhurta-scan.js | 143 | 30-day muhurta scanner + presets |
| yogas-eval.js | 128 | Yoga evaluation |
| systems.js | 117 | BNN, midpoints, synastry, composite |
| gazetteer.js | 107 | GeoNames shard search |
| matchdeep.js | 101 | D9 synastry, dasha-sandhi overlaps |
| visuals.js | 92 | ACG coastline path data (COAST) |
| varga-matrix.js | 91 | Shodashvarga strength matrix |
| profiles.js | 90 | Saved profiles (localStorage `kv-profiles`) |
| lalkitab.js | 90 | Lal Kitab placements, Rin, 35-year cycle |
| acg-near.js | 89 | ACG nearby-line analysis |
| kpdeep.js | 81 | KP significators, cuspal interlinks |
| kp249.js | 81 | KP 249 sub-lord table |
| reconcile.js | 80 | Cloud cross-check note text (opt-in, §8) |
| kp.js | 72 | KP ruling planets |
| tz.js | 67 | IANA tz offsets incl. historical/DST (rules OFF-LIMITS) |
| remedies-data.js | 65 | Generated remedies data module |
| ephemeris.worker.js | 46 | **Worker entry (OFF-LIMITS, §9)** |
| aspects.js | 45 | Aspect helpers |
| dasha-tree.js | 38 | MD→AD→PD tree helpers |
| numerology.js | 27 | Lo Shu grid |
| dasha-notes-data.js | 20 | Generated dasha-notes data module |

Import graph (condensed): `app.js` imports from 34 modules (every
feature module above). `ephemeris.worker.js` imports `kundli.js` +
`ephemeris-jobs.js`; `ephemeris-jobs.js` fans out to kundli/advanced/
kp/kpdeep/features/dashas/skypack/daily/dailyplus/muhurta-scan/phasea/
varshaphal/visuals/festivals/rashifal-period. Nearly every feature
module imports constants from `kundli.js`. **The redesign must not
rename, remove, relocate or replace any of these modules** (brief
Part 1 + Rule 3).

---

## 3. Critical DOM contracts

### Element IDs — the true count

`site/index.html` carries **417 unique `id` attributes** (brief said
"approximately 416" — the true count is 417, with zero duplicates).
`app.js` reaches them through a `$("id")` helper: **364 unique IDs**
are referenced from `app.js` alone; the rest are reached from other
modules, the inline fallback script, CSS, or anchor/deep-link targets.
More IDs are created at render time inside generated markup (chart
SVG zones, dasha rows, festival grid cells) and are equally
contractual. **No ID may be renamed or deleted without updating every
reference and proving it in e2e.** The full grouped ID map is
Appendix A.

### Forms (8) and their contracts

| Form id | Purpose | Notes |
|---|---|---|
| kundliForm | Main birth-data intake | `novalidate`; fields by ID; named fields: `name`, `dob`, `tob`, `place`, `ayanamsa` |
| compareForm | Software-comparison inputs | mini-form |
| girlForm / boyForm | Matching Partner A / B | field IDs prefixed `g-` / `b-` |
| dailyForm | Daily view date/place | field IDs prefixed `d-` |
| balaForm | Tara/Chandra Bala inputs | mini-form |
| scanForm | Muhurta scanner | activity select + status |
| acgCityForm | Astrocartography city search | |

### Data attributes (the JS hook layer)

In `index.html`: `data-i18n` ×463 (every translatable node),
`data-goto` ×11 (drawer tools-index deep links), `data-view` ×10
(5 views × tab + drawer link), `data-category`/`data-keywords` ×11
(tools-index search), `data-system` ×8, `data-acc-cat` ×6,
`data-lang` ×4, `data-rtab` ×4, `data-div` ×4, `data-acc-target` ×4,
`data-style` ×3, `data-node` ×2.
Created/consumed at render time in JS: `data-house`, `data-acgline`,
`data-pd-row`, `data-ad(-row)`, `data-cmp-sign`, `data-cmp-deg`,
`data-sign`, `data-abbr`, `data-acc-cat`. Changing any of these
breaks wiring exactly like renaming an ID.

### Views and routing

Five views, switched by `setView()` in app.js (~lines 3508–3650):
**calculator** (`#top`), **daily** (`#daily`), **matching**
(`#matching`), **astro** (`#astro`), **method** (`#method`). Each has
a header tab and a drawer link carrying `data-view`. Routing rules
that must survive any redesign:

- `#chart=<urlencoded JSON>` is a **share payload, not a view** — the
  router explicitly ignores it as a view and applies it as form input.
- Section deep links (`#sec-*`, panel hashes) are handled by a second
  `hashchange` listener (`handleSecHash`, ~line 3832) that switches
  view and opens the target accordion item.
- Drawer tools-index links use `data-goto="view:target"` and must
  close the drawer, switch view, open the section and scroll.
- Query presets: `?muhurta=…` and other query params are read at boot
  (~lines 3707–3712).
- Result tabs: **4** — `data-rtab` = `overview`, `dasha`, `yogas`,
  `audit`. (The brief's Part 4 list of seven tabs is a redesign
  proposal, not the current state; Advanced/KP/More content currently
  lives in accordion sections inside these tabs.)
- Chart controls: `data-div` = D1 / D9 / MOON / SUN;
  `data-style` = **north / south / east** (three styles — see §5);
  `data-node` = mean / true.

### Event wiring (app.js)

132 `addEventListener` calls in app.js (135 across all modules):
click ×71, change ×31, input ×9, keydown ×4, submit ×3,
pointerdown ×2, mouseenter ×2, mouseleave ×2, hashchange ×2,
afterprint ×2, pointerup/move/cancel ×1 each. Hotspots: shell/drawer
block (~lines 3867–3890), view router (~3508–3650), form submit and
compute flow (~1250–1340), chart pointer interactions (~480–580).
An inline classic-script fallback in index.html (~lines 1765–1788)
independently wires the drawer, Saved pill and profiles modal if the
module graph fails, and stands down when `window.__kvShellLive` is
set — **this safety layer must survive the redesign**.

### Print / export contracts

Export (drawer group) has exactly four actions: Copy Data, Share
Link, Print chart (`printBtn`), Print full report (`printReportBtn`).
Print CSS isolates `#result` (chart) or `#janmaReport` (full report);
with no chart generated both show a generate-first toast. Share links
contain only Lagna + Moon sign names — never birth data.

---

## 4. CSS system map

Three stylesheets load in order — a redesign changes values inside
this system, it does not add a parallel one:

1. `site/css/tokens.css` (96 lines) — 3-layer tokens: primitives
   (Parchment & Kumkum scales, spacing, radii), semantic aliases onto
   the theme variables, component tokens (pod/rail/table/receipt).
2. `site/css/styles.css` (1,893 lines, ~514 rule blocks) — layout and
   components (`.site-header`, `.hero`, `.intake-card`, pods, tables).
3. `site/kundlived-theme.css` (693 lines, 174 custom properties) —
   the live theme variables: `:root` (light/paper values),
   `prefers-color-scheme: dark`, and `[data-theme="dark"]`,
   `[data-theme="paper"]`, `[data-theme="light"]`. Four modes total:
   Auto (no attribute), Paper, Light, Dark.

The brief's Part 3 palette was checked value-by-value against
`kundlived-theme.css` and **matches the live variables exactly**
(light `--bg #FAF6EC`, dark `--bg #0B0A14`, surfaces, ink, borders,
gold). Fonts are already the brief's system: Cormorant Garamond
headings, Inter body, Noto Sans/Serif Devanagari, Noto Sans Tamil.

`site/_headers` (post-audit state, must be preserved): CSP +
nosniff/Referrer-Policy/Permissions-Policy/X-Frame-Options on `/*`;
`no-cache` for `/css/*`, `/js/*`, `/`, `/index.html`, `/sw.js`;
1-year immutable only for `/lib/*`, `/icons/*`, `/*.wasm`;
`/api/*` CORS `*`; `/widget/embed/*` overrides CSP with
`frame-ancestors *`. `site/sw.js`: cache name = the SW version
(currently `kundlived-v23-auditfix`), precaches the full app shell
(44 JS modules, 3 CSS files, 16 guides, icons); engine files are
cache-first on first fetch; everything else network-first with
`cache:"no-cache"`; place shards runtime-cache on first use.

---

## 5. Feature inventory — verified against the brief (Part 2, A–K)

Every item below was confirmed present in the current tree (markup in
index.html, logic in the module named). ✅ = present as the brief
describes. Notes flag every place reality differs from the brief.

- **A. Main calculator** ✅ — kundliForm with name/dob/tob/place,
  autocomplete from three sources (built-in `places.js`, GeoNames
  shards via `gazetteer.js`, Open-Meteo geocoding), lat/lon + IANA
  timezone select with historical/DST offsets (`tz.js`), uncertain-
  time option, Advanced settings (ayanamsa: Lahiri default, Raman,
  KP, True Chitra; mean/true node; sunrise convention selector —
  disc-centre vs upper-limb, an option the brief does not list),
  lazy engine + status line, sample-chart fallback, validation +
  status messages.
- **B. Result dashboard** ✅ — chart switcher D1/D9/Moon/Sun,
  **three** chart styles (North, South, **East**), interactive house
  highlighting + planet detail card, positions/degrees/sign/house,
  retrograde/combustion/yuddha/vargottama indicators, boundary
  warnings, summary rail (rail* IDs: Lagna, Moon, Nakshatra, Tithi,
  Yoga, Karana, MD, AD, Ayanamsa, Nodes, Sade), Chart Receipt
  (rc* IDs: engine, basis, ayanamsa+value, nodes, houses, ΔT, tz,
  place, Julian day), Panchanga, current dasha, transit + aspect
  overlays, planet cards.
- **C. Plain-language readings** ✅ — four areas as separate
  "hissa" blocks (`hissaVedic`, `hissaLalKitab`, `hissaNumerology`,
  `hissaSangam`): Parashari (`plainreading.js`), Lal Kitab +
  numerology + Sangam (`threelenses.js`); facts and interpretation
  kept separate; numerology labelled as birth-date arithmetic.
- **D. Advanced astrology** ✅ — divisional charts + Varga explorer
  + strength matrix (`varga-matrix.js`), Bhava Chalit, Shadbala,
  Bhava Bala, Ashtakavarga + Prastara + Sodhya Pinda, Vimsopaka,
  Chara Karakas, Arudhas, yoga detection, dasha extensions, dosha +
  bhanga audits, Sade Sati + Dhaiya, classical remedies, baby-name
  syllables + name finder, birth-time sensitivity (ovSens* slider
  block) + rectification helper (verify-btr), full KP suite
  (`kp.js`, `kp249.js`, `kpdeep.js`).
- **E. Comparison & research** ✅ — compareForm software comparison
  + difference analysis, ayanamsa comparison page, birth-time
  sensitivity, Jump-to-Date dasha explorer (jump* IDs), trigger
  dates, eclipse hits, fixed stars, multi-dasha life map, sky
  calendar, stations, combustion windows, planetary war,
  declinations, Masa Pravesha (masa* IDs), sidereal ephemeris CSV,
  lifetime Sade Sati timeline.
- **F. BNN & advanced systems** ✅ — BNN trinal/adjacent clusters,
  degree order, transit triggers (bnn* IDs); midpoints + harmonics
  (`systems.js`; "harmonics" is a labelled system inside the
  systems section, not a standalone module); Lal Kitab fixed-house
  chart, sleeping houses/planets, Rin table, 35-year cycle
  (`lalkitab.js` — note: 6 of 9 Rin are computed; 3 are deliberately
  held, no citable primary formulation exists); upagrahas (solar +
  time), special Lagnas, sahams (Mrityu sahams excluded by the
  no-death rule), avasthas (`skypack.js`); Yogini/Chara/Kalachakra/
  Sudarshana (`dashas.js`); Varshaphal + Mudda (`varshaphal.js`);
  Jaimini, Argala, Karakamsha, Upapada.
- **G. Matching** ✅ — girlForm/boyForm with profile pickers,
  autocomplete, tz/coords; Ashtakoota 36-point score + 8 kootas +
  dosha cancellation flags (`matching.js`); deep comparison, D9
  synastry, Dasha-Sandhi overlap (`matchdeep.js`); Western synastry
  + composite chart (`systems.js`). Formulas are off-limits (§9).
- **H. Daily & Panchanga** ✅ — dailyForm, personal transits,
  Panchanga (tithi/vara/nakshatra/yoga/karana), Gochar, Hora,
  Choghadiya, Rahu Kaal, Tara/Chandra Bala (`dailyplus.js`), Bhadra,
  Panchaka, Muhurta Shuddhi, 30-day scanner (scanForm), monthly
  rise/set, Sankranti, Grahan + **Prasna chart of the moment**
  (`#prasnaBlock`, rendered with the Grahan bundle — it exists, but
  as a Daily-view block, not a standalone tool), daily/weekly/
  monthly/yearly rashifal (`rashifal-period.js`), festival calendar
  (fest* IDs), ICS downloads.
- **I. Astrocartography** ✅ — astro view with `#acgMap` rendered
  from the built-in COAST coastline paths (`visuals.js`) — a custom
  SVG map engine, not tiles; planetary lines, filters, place
  search, nearby-line analysis (`acg-near.js`), line interpretation.
- **J. Method & guides** ✅ — method view with 11 accordion sections
  (sec-calculation, sec-transparency, sec-accuracy, sec-sandhi,
  sec-benchmark, sec-why-differ, sec-privacy, sec-licences,
  sec-learn, sec-palmistry, sec-numerology), searchable accordion
  (accSearch/accToggleAll), 17 guides in `site/guides/`, palmistry
  as a labelled self-reading guide (+ `hast-rekha/` page),
  numerology guide, baby-name tools, corrections log, benchmark
  results published.
- **K. UX & utilities** ✅ — saved profiles (create/load/rename/
  delete/switch; modal + `kv-profiles` localStorage), Copy Data,
  Share Link, native share, WhatsApp share, Print chart / Print
  full report, 4 languages (EN/HI/MR/TA), 4 themes (Auto/Paper/
  Light/Dark), toasts, drawer navigation with deep links, hash
  routing, query presets, back/forward behaviour, offline PWA.

### Discrepancies — brief vs reality

**In the brief but different in reality:**
1. "~416 element IDs" → **417** unique in index.html (plus
   render-time IDs).
2. Result tabs listed as 7 (Overview/Dasha/Yogas/Advanced/KP/More/
   Audit) → **4 exist** (overview, dasha, yogas, audit); the rest is
   accordion content. The 7-tab structure is a Phase 4 proposal.
3. Desktop header with inline nav links (Kundli, Daily &
   Muhurta, Compatibility, Astrocartography, Method & Guides,
   Saved, language, theme in a row) → current header is the 58px
   bar (hamburger + logo + language pill + Saved pill) + view tabs
   + drawer. The inline desktop nav is a Phase 3/5 proposal.
4. Hero headline "Your sky. Your story. Calculated with precision."
   → current H1 is "Your sky, the exact moment you arrived." The
   brief's headline is proposed copy, not current copy.
5. Rule 5's privacy issue (hardcoded API URL + automatic cloud
   cross-check) → **already resolved in v23**; see §8. The redesign
   must preserve the resolution, not re-fix it.
6. `redesign-reference.html` is a visual mockup with demo content —
   it is a design-direction reference only and must never ship
   (standing rule from its creation).

**In reality but missing from the brief:**
1. **East Indian chart style** (third style beside North/South).
2. Sunrise-convention selector (PyJHora disc-centre vs printed
   upper-limb) in Advanced settings.
3. The public widget + developer surface: `/widget/`,
   `/widget/embed/`, `/developers/`, the static JSON API under
   `/api/` and the embed framing exception in `_headers`.
4. 144 pre-generated `/share/{lagna}-{moon}/` pages + OG images.
5. Standalone micro-tools: `/sandhi-calculator/`,
   `/vargottama-checker/`, `/tara-bala/`, `/nakshatra-finder/`,
   `/hast-rekha/`, `/ayanamsa-comparison/`, `/kundli-matching/`,
   `/compatibility/`, `/free-kundli/` + privacy-positioning pages.
6. The inline fallback script (shell safety layer, §3).
7. Lal Kitab Rin is deliberately partial (6 of 9) and Mrityu
   sahams are excluded — both by standing product rules, not gaps.
8. `site/README.md` is stale (Phase 1–2 era: wrong CSS path,
   "deploy pending") — a documentation artefact, not product state;
   the repo-root `README.md` is current.

---

## 6. Routes and navigation map

- **App views (index.html):** calculator `#top` · daily `#daily` ·
  matching `#matching` · astro `#astro` · method `#method`;
  in-result sections `#result`, `#plainSection`, `#janmaReport`.
- **Static/content routes (single-page dirs):** about, contact,
  privacy, press, method, developers, follow, widget (+embed),
  astrocartography, compatibility, kundli-matching,
  ayanamsa-comparison, free-kundli, free-kundli-no-signup,
  kundli-without-ads, private-kundli, kundli-alternative,
  panchang, panchang-2026-2027, sade-sati-2026-2027,
  sandhi-calculator, vargottama-checker, tara-bala,
  nakshatra-finder, hast-rekha, hi/ (6 pages).
- **Generated families (committed output, §7):** api/ (9,586 JSON),
  share/ (288 = 144 pages + 144 OG PNGs), data/ (656: 655 GeoNames
  place shards + benchmark-results.json), calendar/ (89: ICS +
  pages), panchang-today/ (41), choghadiya-today/ (41),
  rahu-kaal-today/ (41), panchanga/ (27), rashifal/ (27), tithi/
  (31), daily/ (30 archive pages), nakshatra/ (28), rashi/ (13),
  guides/ (17), yogas/ (5), muhurta/ (5).
- **Feeds/sitemaps:** sitemap-index + 8 child sitemaps (383 URLs in
  sitemap.xml), feed.xml, robots.txt, IndexNow key file.
- Every page carries canonical + OG/Twitter metadata; internal
  links and hreflang are guarded by verify-seo (156 checks).

---

## 7. Generator template map (`tools/gen-pages/`)

| File | Role |
|---|---|
| generate.mjs (2,790 lines) | All static families: per-city/per-day panchanga API JSON (26 cities × 367 days under `site/api/v1/`), panchang/choghadiya/rahu-kaal-today city pages, panchanga/rashifal/tithi/nakshatra/rashi pages, daily posts + archive, festival pages, share pages, ICS calendars, sitemaps, feed; fails if `site/` exceeds 19,000 files |
| template.mjs | `pageShell()` — the shared HTML shell (head, canonical, JSON-LD, hreflang, related links) every generated page uses; SITE constant = https://kundlived.pages.dev |
| lib.mjs | Node-side engine bridge (imports `site/js/*` directly) + compute helpers (computeDay, computeFestivals, computeRashifal, computeMuhurta, eclipses, saturn runs) |
| make-share-images.py | 144 OG PNGs (1200×630) |
| make-daily-image.py | Daily 1080×1080 post image |
| indexnow.mjs | IndexNow submissions |

Run by `.github/workflows/generate-pages.yml` (weekly + on demand);
output is committed, so Pages deploys stay build-free. **A redesign
that changes the shell must change `template.mjs` and regenerate —
hand-editing generated pages is forbidden** (they would be
overwritten and would diverge from index.html).

---

## 8. Privacy status (brief Rule 5) — ALREADY RESOLVED in v23

The brief's Rule 5 describes the pre-audit state. It was fixed in
the Dec 7 audit round (commits `cd367ba` + `00a0dde`, SW
`kundlived-v23-auditfix`) and verified live. Evidence in the current
tree:

- `site/index.html:347` — `#cloudCheckToggle` checkbox inside
  Advanced settings, with the full disclosure label: only if switched
  on are birth date, time and coordinates sent to the verification
  API for that one check; the API stores nothing.
- `site/js/app.js:2261` — `CLOUD_CHECK_KEY = "kv-cloud-check"`;
  `cloudCheckEnabled()` reads localStorage and defaults to **false**.
- `site/js/app.js:2280` — `cloudCrossCheck()` returns **before any
  fetch** when the toggle is off (and aborts any in-flight check);
  the unconditional call at `app.js:1320` is therefore a no-op while
  off. The fetch itself is at `app.js:2302`, reachable only when on.
- The choice persists on-device only; the on-device result is always
  the one shown; all site copy was swept to be literally true in
  both modes (guarded by verify-shellfix + verify-seo).

**Redesign constraint:** the toggle, its disclosure copy, the
default-OFF behaviour and the audit-note states are part of the
product contract. Any redesign stage that touches Advanced settings
or the audit area must re-prove this behaviour in e2e.
(One copy surface to watch: `manifest.webmanifest`'s description
still says "Birth data never leaves your device" without the
opt-in qualification — noted for a future copy pass, not changed
in Phase 1.)

---

## 9. Off-limits files (brief Rule 1 + standing product rules)

Must not be modified by any redesign stage (a proven calculation
bug, separately approved, is the only exception):

- `site/js/kundli.js`, `site/js/ephemeris-client.js`,
  `site/js/ephemeris.worker.js`, `site/js/ephemeris-jobs.js`
- `site/lib/swisseph/` (vendored engine: wasm + data)
- `qa/golden-chart.json`, `site/data/benchmark-results.json`, and
  the reference fixtures under `site/tests/` (incl.
  `reference-benchmark.json`)
- Matching formulas (`site/js/matching.js`, `matchdeep.js`
  calculation paths) and timezone rules (`site/js/tz.js` logic)
- Benchmark tolerances anywhere in `site/tests/`
- Standing exclusions: no death/longevity output (Mrityu sahams),
  no gemstone sales, Lal Kitab 120-year grid + the 3 held Rin stay
  held until their primary sources exist.

Also protected in practice: `site/sw.js` cache strategy and
`site/_headers` (change only with the full CSP/header harness
green), `tools/gen-pages/template.mjs` shell contract (canonical/
JSON-LD/hreflang), and the `kv-profiles` localStorage format.

---

## 10. Stage plan (brief Part 10, Phases 2–7) with gates

**Gate for every stage (all must hold):** full Node battery green ·
benchmark 103/103 · golden + benchmark hashes identical to §1 ·
e2e green in CI · verify-api green · CI verify run success ·
Cloudflare Pages check-run success · SW version bumped. A stage
that fails its gate is reverted, not patched forward.

- **Phase 2 — Design system:** extend `css/tokens.css` layers and,
  if needed, a `site/css/redesign.css` loaded after the theme
  stylesheet; typography/spacing/component standardisation inside
  the existing token system (no second token system). Gate + visual
  screenshot comparison at 390px and 1280px.
- **Phase 3 — Homepage & calculator:** hero + intake card polish
  inside existing IDs/form contract; engine lazy-loading untouched.
  Gate + autocomplete/timezone/ayanamsa/node/unsure-time/generate
  golden-path e2e.
- **Phase 4 — Results workspace:** summary rail, chart workspace,
  tabs/accordions presentation; every existing section must still
  render (verify-combined + e2e section checks are the proof).
  Gate + print chart / print full report checks.
- **Phase 5 — Other views:** Daily & Muhurta, Compatibility,
  Astrocartography, Method & Guides, Saved Profiles, export —
  one view per sub-stage, each gated separately.
- **Phase 6 — Mobile & accessibility:** the brief's nine viewport
  widths (320–1920), 44px touch targets, focus visibility, reduced
  motion, all 4 languages × 4 themes matrix (verify-themes +
  i18n-coverage + e2e).
- **Phase 7 — Full regression + generated pages:** regenerate via
  `tools/gen-pages` if the shell changed; full battery + oracle
  ladder + API verify + live spot-checks; fresh repo ZIP + Drive
  update as the closing package.

---

## Appendix A — Element ID map (417 unique, grouped by prefix)

- **profile** (12): profilePill, profilePillText, profileSwitch, profileChangeBtn, profileCardDeleteBtn, profileLibSelect, profileNameInput, profileSaveBtn, profileLoadBtn, profileRenameBtn, profileDeleteBtn, profileStatus
- **rail** (11): railLagna, railMoon, railNak, railTithi, railYoga, railKarana, railMD, railAD, railAyanamsa, railNodes, railSade
- **daily** (11): daily, dailyPersonal, dailyPersonalBlock, dailyForm, dailyAdvanced, dailyStatus, dailyPanchangaBlock, dailyQuickCards, dailyHoraNow, dailyChogNow, dailyRahuCard
- **sec** (11): sec-calculation, sec-transparency, sec-accuracy, sec-sandhi, sec-benchmark, sec-why-differ, sec-privacy, sec-licences, sec-learn, sec-palmistry, sec-numerology
- **rc** (9): rcEngine, rcBasis, rcAyanamsa, rcNodes, rcHouses, rcDeltaT, rcTz, rcPlace, rcJd
- **match** (8): matchBtn, matchStatus, matchModeRow, matchResultPanel, matchScore, matchTable, matchVariantNote, matchFlags
- **lk** (7): lkBanner, lkBlocks, lkChartHolder, lkTable, lkSoyaBlock, lkRinTable, lkCycleTable
- **ov** (7): ovSensOffset, ovSensSlider, ovSensLagna, ovSensMoon, ovSensWarn, ovSensState, ovSensApply
- **g** (7): g-profilePick, g-date, g-time, g-place, g-lat, g-lon, g-tz
- **b** (7): b-profilePick, b-date, b-time, b-place, b-lat, b-lon, b-tz
- **d** (7): d-place, d-date, d-lat, d-lon, d-tz, d-sunMode, d-monthSystem
- **lang** (6): langToggle, langChoiceEn, langChoiceHi, langChoiceMr, langChoiceTa, langNote
- **share** (6): shareLinkBtn, shareBtnLabel, shareGroup, shareWhats, shareCopy, shareNative
- **masa** (6): masaYear, masaBtn, masaTable, masaMonth, masaChartHolder, masaGrahaTable
- **fest** (6): festYearBtn0, festYearBtn1, festMonthSel, festGrid, festList, festMath
- **acg** (6): acgFilters, acgMap, acgInfo, acgCityForm, acgCityPick, acgNearby
- **dasha** (5): dashaCurrent, dashaList, dashaNote, dashaPackSection, dashaSandhiBlock
- **varga** (5): vargaGrid, vargaPicker, vargaChartHolder, vargaFullTable, vargaMatrix
- **jump** (5): jumpSection, jumpTodayChain, jumpDate, jumpBtn, jumpResult
- **bnn** (5): bnnSection, bnnTrinal, bnnAdjacent, bnnDegreeOrder, bnnTriggers
- **varsha** (5): varshaYear, varshaBtn, varshaReturnLine, varshaChartHolder, varshaTable
- **scan** (5): scanForm, scanActivity, scanStatus, scanBlock, scanMathText
- **astro** (5): astro, astroProfileText, astroEmpty, astroGoBtn, astroPanel
- **acc** (5): accSearch, accToggleAll, accCount, accEmpty, accReset
- **drawer** (4): drawerBtn, drawerBackdrop, drawerCloseBtn, drawerSavedBtn
- **print** (4): printBtn, printReportBtn, printModeLine, printFooter
- **name** (4): nameInput, nameSearch, nameSylSel, nameGenderSel
- **stat** (4): statLagna, statMoon, statNakshatra, statTithi
- **hissa** (4): hissaVedic, hissaLalKitab, hissaNumerology, hissaSangam
- **num** (4): numBlocks, numDate, numBtn, numResult
- **tb** (4): tbAyanamsa, tbNode, tbBirthNak, tbBirthSign
- **kp** (4): kpSection, kpNote, kpPlanetTable, kpCuspTable
- **rf** (4): rfBtnDaily, rfBtnWeekly, rfBtnMonthly, rfBtnYearly
- **profiles** (4): profilesModal, profilesModalTitle, profilesModalClose, profilesBox
- **ayanamsa** (3): ayanamsaSelect, ayanamsaTable, ayanamsaFlips
- **transit** (3): transitOff, transitOn, transitBadges
- **planet** (3): planetDetail, planetCardsSection, planetCards
- **col** (3): colAyanamsa, colHouse, colEngine
- **graha** (3): grahaTable, grahaCaption, grahaRows
- **boundary** (3): boundaryAlert, boundaryTitle, boundaryText
- **sens** (3): sensSliderLabel, sensSlider, sensSliderResult
- **compare** (3): compareSection, compareForm, compareResult
- **life** (3): lifeMapBlock, lifeBandsTable, lifeWeatherSection
- **eph** (3): ephYear, ephAyanamsa, ephBtn
- **lw** (3): lwYears, lwChart, lwTable
- **month** (3): monthInput, monthBtn, monthTable
- **sankranti** (3): sankrantiHead, sankrantiYear, sankrantiTable
- **rashifal** (3): rashifalPanel, rashifalGrid, rashifalPeriod
- **names** (3): namesPanel, namesResults, namesSource
- **export** (2): exportBtn, exportMenu
- **copy** (2): copySummaryBtn, copyBtnLabel
- **kundli** (2): kundliForm, kundliAdvanced
- **unsure** (2): unsureCheck, unsureNote
- **source** (2): sourceBadge, sourceNote
- **folio** (2): folioTitle, folioMeta
- **plain** (2): plainSection, plainBlocks
- **aspect** (2): aspectOff, aspectOn
- **chart** (2): chartHolder, chartReceipt
- **sav** (2): savOff, savOn
- **why** (2): whyDifferLink, whyDifferDetail
- **prastara** (2): prastaraSelect, prastaraTable
- **dosha** (2): doshaSection, doshaBlock
- **sadesati** (2): sadesatiSection, sadesatiBlock
- **remedies** (2): remediesSection, remediesBlock
- **baby** (2): babySection, babyBlock
- **sensitivity** (2): sensitivitySection, sensitivityBlock
- **btr** (2): btrBtn, btrBlock
- **kp249** (2): kp249CuspTable, kp249GrahaTable
- **cal** (2): calYear, calBtn
- **midpoints** (2): midpointsSection, midpointsTable
- **deep** (2): deepSection, deepCompareBlock
- **jaimini** (2): jaiminiSection, jaiminiLine
- **mode** (2): modeAshtakoota, modeSynastry
- **synastry** (2): synastryPanel, synastryTable
- **overlay** (2): overlayAB, overlayBA
- **composite** (2): compositeHolder, compositeTable
- **gochar** (2): gocharTable, gocharTheme
- **grahan** (2): grahanPanel, grahanBlock
- **method** (2): method, methodDetail
- **privacy** (2): privacy, privacyDetail
- **view** (1): viewNav
- **saved** (1): savedPillBtn
- **site** (1): siteDrawer
- **theme** (1): themeToggle
- **top** (1): top
- **dob** (1): dobInput
- **tob** (1): tobInput
- **coord** (1): coordPill
- **place** (1): placeInput
- **city** (1): cityList
- **adv** (1): advCurrent
- **lat** (1): latInput
- **lon** (1): lonInput
- **tz** (1): tzSelect
- **cloud** (1): cloudCheckToggle
- **submit** (1): submitBtn
- **load** (1): loadSampleBtn
- **form** (1): formStatus
- **engine** (1): engineStatus
- **orrery** (1): orreryCaption
- **result** (1): result
- **sample** (1): sampleBanner
- **audit** (1): auditNote
- **system** (1): systemSelect
- **summary** (1): summaryRail
- **lo** (1): loShuGrid
- **sangam** (1): sangamBlocks
- **node** (1): nodeTxt
- **advanced** (1): advancedSection
- **chalit** (1): chalitTable
- **shadbala** (1): shadbalaTable
- **bhava** (1): bhavaBalaTable
- **ashtakavarga** (1): ashtakavargaTable
- **vimsopaka** (1): vimsopakaTable
- **karaka** (1): karakaBlock
- **pinda** (1): pindaTable
- **yoga** (1): yogaBlock
- **extra** (1): extraDashaBlock
- **bhanga** (1): bhangaBlock
- **rp** (1): rpTable
- **sig** (1): sigTable
- **interlink** (1): interlinkTable
- **ssl** (1): sslGroups
- **phase** (1): phaseASection
- **trig** (1): trigSpan
- **trigger** (1): triggerBlocks
- **eclipse** (1): eclipseHitsTable
- **stars** (1): starsBlock
- **stations** (1): stationsTable
- **combustion** (1): combustionTable
- **yuddha** (1): yuddhaTable
- **decl** (1): declTable
- **sade** (1): sadeLifeTable
- **sun** (1): sunMoonMidpoint
- **lalkitab** (1): lalkitabSection
- **solar** (1): solarUpaTable
- **time** (1): timeUpaTable
- **special** (1): specialLagnaTable
- **saham** (1): sahamTable
- **combust** (1): combustTable
- **avastha** (1): avasthaTable
- **yogini** (1): yoginiTable
- **chara** (1): charaTable
- **kalachakra** (1): kalachakraTable
- **sudarshana** (1): sudarshanaTable
- **varshaphal** (1): varshaphalSection
- **muntha** (1): munthaLine
- **varshesha** (1): varsheshaBlock
- **mudda** (1): muddaTable
- **tithi** (1): tithiLine
- **argala** (1): argalaTable
- **matching** (1): matching
- **girl** (1): girlForm
- **boy** (1): boyForm
- **places** (1): places-list
- **d9** (1): d9SynastryBlock
- **my** (1): mySkySummary
- **hora** (1): horaTable
- **choghadiya** (1): choghadiyaTable
- **trikalam** (1): trikalamBlock
- **bala** (1): balaForm
- **tara** (1): taraBlock
- **chandra** (1): chandraBlock
- **bhadra** (1): bhadraBlock
- **panchaka** (1): panchakaBlock
- **rahitha** (1): rahithaBlock
- **shuddhi** (1): shuddhiBlock
- **prasna** (1): prasnaBlock
- **festival** (1): festivalPanel
- **transparency** (1): transparencyDetail
- **accuracy** (1): accuracyDetail
- **sandhi** (1): sandhiDetail
- **benchmark** (1): benchmarkDetail
- **licences** (1): licencesDetail
- **guides** (1): guidesArea
- **learn** (1): learnGuide
- **glossary** (1): glossaryGuide
- **traditional** (1): traditionalArtsHead
- **palm** (1): palmGuide
- **numerology** (1): numerologyGuide
- **footer** (1): footerSourceLink
- **janma** (1): janmaReport
- **toast** (1): toastWrap

TOTAL: 417 unique IDs, 183 prefix groups

---

*End of baseline. Recorded by the Phase 1 audit run; no site file was modified. Next step is the owner reviewing this baseline before Phase 2 begins.*
