# Phase 1 Verification — Kundli site calculation layer & page

**Date:** 2026-12-06
**How to re-run:** `cd site && node tests/verify.mjs` (needs the PyJHora
venv at `~/workspace/research_notes/kundli-github-upgrade-20261206/venv`
for the sanity-chart reference).

## Result: 58 / 58 checks PASS (exit code 0)

### Golden chart (29 May 1996, 16:59 IST, Hisar) vs `qa/golden-chart.json`

| Group | Checks | Result |
|---|---|---|
| Ayanamsa (Lahiri) | 1 | PASS — 23.806915 vs golden 23.806924 (diff 0.000009°) |
| D1 positions (Lagna + 9 grahas, tol 0.01°) | 10 | PASS — worst diff 0.0011° (Lagna); Moon diff 0.0005° |
| D9 signs (vs PyJHora computed-values.md) | 10 | PASS — all exact |
| Birth Panchanga | 5 | PASS — Shukla Dwadashi, Vyatipata yoga, Bava karana, Wednesday, Chitra pada 2 |
| Moon-boundary flag | 1 | PASS — flag ON; Moon Virgo 29.9945°, 0.0055° from the sign edge |
| Vimshottari mahadasha starts (vs PyJHora 5.0.6 dump) | 9 | PASS — all 9 dates exact |
| Vimshottari antardasha starts, Rahu + Jupiter MDs | 18 | PASS — all 18 dates exact |
| Jupiter–Venus AD window (QA pack) | 1 | PASS — 2025-10-14 → 2028-06-12 exact |

### Sanity charts vs the PyJHora venv (pyswisseph reference, tol 0.05°)

| Chart | Result |
|---|---|
| 1950-01-26 10:18 IST, Delhi | PASS — worst diff 0.0001° (Venus) |
| 2000-01-01 12:00 UTC, London | PASS — worst diff 0.0001° (Jupiter) |
| 1985-04-14 06:45 IST, Chennai | PASS — worst diff 0.0001° (Jupiter) |

All 11 points (Lagna + 9 grahas + Ketu) compared per chart.

### Serve / browser test

- Served with `python3 -m http.server`; all 10 assets (HTML, CSS, 4 JS
  modules, WASM glue/binary/data) returned HTTP 200.
- Headless Chromium (Playwright shell) loaded the page with the golden
  chart as query parameters: **zero JavaScript errors**, and the DOM
  contained the computed results — transparency strip
  ("Ayanamsa: Lahiri (23.8069°) · Rahu–Ketu: Mean node · Engine: Swiss
  Ephemeris"), the Moon sign-border warning, Moon row
  "Virgo ⚠ 29°59′40″", both SVG charts, "Shukla Dwadashi (12)", and
  current period "Jupiter Mahadasha — Venus Antardasha".
- South/North renderers also exercised directly in Node (pure
  functions) — valid SVG for D1 and D9 in both styles.

## Key finding during verification (read this before touching kundli.js)

The first run **failed Mars by 0.0102°** (and Sun by 0.0057°) against
the golden values. Root cause, found by comparing raw pyswisseph with
PyJHora's chart API: PyJHora 5.0.6 computes chart positions with
`PLANET_FLAGS = SWIEPH | SIDEREAL | TRUEPOS | NOGDEFL | NONUT | SPEED`
(`utils.set_flags_for_planet_positions` defaults) — i.e. **true
(geometric) positions**, without the apparent-position light-time /
aberration shift. Plain apparent positions differ by up to ~0.01°,
exactly what the gate caught. `kundli.js` now uses the identical flag
set, and all positions agree with PyJHora to ≤0.0011°. The dasha
solar-arc functions in PyJHora use plain `FLG_SWIEPH` tropical Sun —
mirrored as such (see `tropicalSun` in kundli.js).

## Vimshottari convention (mirrored from PyJHora 5.0.6 source)

PyJHora's default dasha year is the **true tropical year**: every
boundary is the moment the tropical Sun completes the corresponding
arc, found with `swe_solcross_ut` — the balance at birth steps back
whole years by repeated Sun crossings, then the fractional arc;
mahadasha/antardasha ends chain the same way forward; the last
antardasha of a mahadasha clamps to the mahadasha end. `kundli.js`
replicates this step for step (including PyJHora's seed placement and
the proportional fallback), which is why all 27 tested dasha dates
match PyJHora to the day.

## Simplifications / known limits (honest list)

- **Panchanga is for the birth moment** (tithi/yoga/karana from the
  Moon/Sun longitudes at birth; vara is the local calendar weekday).
  Classical janma-panchanga sometimes uses the sunrise-based tithi —
  a Phase 3 explanation/refinement item, not hidden.
- **Historical timezones:** the gazetteer uses today's IST (+5:30) for
  all Indian places. Correct for the modern era; pre-1906 local mean
  time and the 1942/1962 wartime offsets are not modelled yet
  (roadmap Phase 3 / data workstream).
- **Places list** is a starter set of ~75 Indian cities/towns;
  everywhere else works via manual latitude/longitude/timezone.
- **PDF** is the browser's print-to-PDF of the result page
  (print stylesheet included); a designed PDF report is a later phase.
- The roadmap's Phase 1 gate also mentions 10 charts vs Jagannatha
  Hora and a live Cloudflare address — JHora is desktop software the
  owner runs separately, and Cloudflare deployment waits on the
  owner's GitHub/Cloudflare account steps (see project README).
  Within this workspace, the gate equivalent — golden chart exact +
  independent-engine cross-checks — passes in full.

## Files

- `index.html`, `css/style.css` — page (simple, no heavy theme)
- `js/kundli.js` — calculation layer (positions, D9, Panchanga, Vimshottari)
- `js/charts.js` — North/South SVG chart renderers (D1 + D9)
- `js/places.js` — starter gazetteer (India, incl. Hisar)
- `js/app.js` — form, rendering, style toggle, print/PDF, query-param auto-run
- `lib/swe3-3.2.0/` — vendored official `swe3wasm` 3.2.0 / Swiss Ephemeris 3.02.00 (AGPL-3.0-or-later; LICENSE + NOTICE.md included), via `js/swe3-adapter.js`
- `tests/verify.mjs`, `tests/pyjhora_ref.py` — this gate

## Feature expansion (Stages A–J + owner additions, 2026-12-06)

Each stage shipped with its own suite; all suites run green together
with the original gates. Oracles are PyJHora 5.0.6 reference JSON
generated by the `tests/gen_reference_stage*.py` scripts.

| Suite | Checks | What it proves |
|---|---|---|
| verify-stageA | 56 | Hora/Choghadiya/Trikalam, Tara/Chandra Bala, Bhadra, Panchaka + Rahitha, monthly rise/set, Sankranti, Prastara + Sodhya Pinda vs PyJHora |
| verify-stageB | 80 | All varga factors D2–D45 (Parasara) + KN Rao Bhava Chalit, 4 charts |
| verify-stageC | 17 | Midpoints/BNN/synastry/composite by independent recomputation |
| verify-stageD | 560 | Yogini, Chara (KN Rao), Kalachakra, Sudarshana, Argala vs PyJHora exact JD bounds, 4 charts |
| verify-stageE | 17 | KP sub-sub lords vs a global segment table; significators + Ruling Planets re-derived |
| verify-stageF | 183 | Varshaphal: solar return, Muntha, Varshesha, Mudda, Tithi Pravesha vs PyJHora (3 documented PyJHora defects — see FEATURES-ADDED.md) |
| verify-stageG | 165 | Eclipses vs NASA canon; upagrahas/special lagnas/sahams vs PyJHora (night-upagraha + Bhrigu Bindu node notes) |
| verify-stageH | 38 | Lal Kitab rule engine vs the printed 1952-edition tables |
| verify-stageI | 55 | Astrocartography RA/Dec re-derived + horizon altitudes brute-forced; Life Weather recomputed |
| verify-stageJ | 9 | Numerology arithmetic (roots, Lo Shu counts, magic constant) |
| verify-btr | 4 | BTR boundary scan vs independent per-minute recomputation |
| verify-benchmark | 34 cases | Edge-case lock: midnight/sunrise/sunset-exact/eclipse/high-latitude/DST/pre-1970/LMT/far dates vs PyJHora at 0.02° (results published on the Methodology page; caught and fixed a dropped-seconds defect in the JD conversion) |
| e2e-tabs | 61 | Full browser run: views, sub-tabs, system switcher, profile pill, every stage's UI, 360px layout, print, zero page errors |

## Mega Round 2 (Phase A + items 9–16, 2026-12-06)

| Suite | Checks | What it proves |
|---|---|---|
| verify-phaseA | 330 | Unique-data engines vs pyswisseph/PyJHora fixtures (`tests/gen_reference_phaseA.py`) + NASA Five Millennium Canon literals: gochar trigger dates (0.02 d), lifetime eclipse hits + Saros, all 47 ayanamsa modes (0.001°), Behenian fixed stars, multi-dasha life map, stations/combustion/yuddha calendar, true declinations, Masa Pravesha vs PyJHora (nodes: PyJHora true vs site mean — disclosed), ephemeris CSV, lifetime Sade Sati |
| verify-kp249 | 74 | KP 249 table: exactly 249 rows, contiguous, 360° (integer arc-second construction); sub/star lords agree with kp.js `starSub` for the golden chart's 12 cusps + 9 grahas and a 0.01° full-circle sweep |
| verify-yogas | 32 | Auditable yogas: evaluator reproduces legacy yogaScan outcomes on the golden chart for every migrated rule; one synthetic triggering chart per starter rule; Kemadruma bhanga case; Gajakesari combust/debilitated exclusion cases |
| e2e-tabs | 198 | Full browser run incl. Round 2: yoga cards, KP 249 tables, tap-to-inspect, toolbar convention switcher, transit overlay vs Daily Gochar, Folio shell (56px header, bottom dock, profile card, Tradition Lens, 4 tabs), zero-overlap assertions at 360/390px, print emulation |

## Batch 1 (Web Worker, PWA shell, 3-mode themes, 2026-12-06)

| Suite | Checks | What it proves |
|---|---|---|
| verify-worker | 48 | Worker parity: COMPUTE_CHART deep-equality vs the direct modules (chart/advanced/KP, 3 inputs) after a structured-clone round-trip; **all 103 benchmark cases through the job path** (0.02°, Moon nakshatra + tithi exact); revjulCalc == swe.revjul 1900–2100; preview/sensitivity fan-out shapes; COMPUTE_DAILY bundle parity; SCAN_MUHURTA through the job path equals the direct call (Batch 3); unknown types fail cleanly |
| verify-themes | 94 | WCAG contrast for all 5 effective modes (Auto-light, Auto-dark, Paper, Light, Dark): text pairs ≥ 4.5:1, chart graphical pairs ≥ 3:1; the 3 explicit `data-theme` blocks carry the right palettes; print forces white from every mode; the 4-step theme cycle + pre-paint script (incl. the legacy "light"→Paper migration) are wired |
| e2e-tabs | 207 | Full browser run incl. Batch 1: ephemeris runs in the worker (`kundliEphem.mode === "worker"`), SW registered + manifest maskable icon, all 3 modes at 390px keep the 56px header with no overflow, Workers-blocked fallback renders the same chart in-page (mode "local") with no error UI |

## Batch 2 (Interactive Kundli Depth, 2026-12-06)

| Suite | Checks | What it proves |
|---|---|---|
| verify-batch2 | 170 | Drishti rules vs an independent ordinal table (every graha × house + wrap cases); Dasha Tree Jump-to-Date chain (2026-12-06 → Jupiter → Venus → Rahu) + half-open boundary probes; Shodashvarga matrix cells == vargasFull, Vargottama == features.js, Pushkara vs hand-derived golden expectations + published worked examples; Drishti lines render identically in North/South/East |
| e2e-tabs | 222 | Full browser run incl. Batch 2: tap-to-inspect Drishti lines in all 3 styles, Aspects toggle, overlay coexistence, Jump-to-Date highlights, matrix highlights |

## Batch 3 (Daily Muhurta, Deep Compatibility & Astrocartography, 2026-12-06)

| Suite | Checks | What it proves |
|---|---|---|
| verify-batch3 | 80 | Abhijit = 8th of 15 day-muhurtas (centre exactly at midday, polar undefined, bundle parity); SCAN_MUHURTA (all 4 declared presets) equals an independent per-day recomputation from the single-day Daily modules over 30 days, no listed window touches Rahu Kaal/Bhadra, bad inputs fail cleanly, polar spans return unpassed rows; D9 synastry hand expectations (golden D9 Lagna Aquarius/Saturn, Venus Libra, Moon vargottama) + full inline re-derivation; Dasha-Sandhi synthetic flag proofs (10 days flagged, 40 not, 5-day window not) + real-chart boundary completeness and brute-force pair equality; ACG proximity ~0 km on-line/on-curve, meridian distances vs brute-force haversine minimisation, ASC vs a finely re-derived curve, Hisar–Delhi ≈ 158 km, Ranchi regression (Mercury DSC ≈ 26 km, Mars DSC ≈ 37 km) |
| e2e-tabs | 232 | Full browser run incl. Batch 3: Abhijit row, live now-card bars at the place-local today, scanner results in the UI with the no-ranking wording, D9 synastry + Dasha-Sandhi panels in the Milan result, Ranchi city readout + map-tap readout, Batch 3 headings in Hindi |

## Final QA audit (2026-12-06)

Independent audit round over the Batch 1–3 build (see the audit
section in FEATURES-ADDED.md for the full record). One defect class
found and fixed: Hindi mode left dynamic UI strings in English
(Daily render path, dosha verdicts, toolbar/summary labels) and the
language toggle only re-rendered the main chart. The i18n-coverage
sweep now also covers `<summary>` and `.setting-label` elements:
**308 static elements, 285 keyed, 0 uncovered**. An English ordinal
bug in the Daily personal strip ("1th/2th/3th") was fixed in the
same pass. Final totals: Node **2,696 / 2,696**, e2e **232/232**,
benchmark **103/103** (through the worker), oracle ladder **PASS**,
independent audit harness **59/59** (layout at 360/375/390px, Sandhi
slider stress, console/network capture, offline reload, print from
every theme). SW cache: `kundlived-v12-final-qa`.

## Mega Phase E (Strength: gazetteer, WASM diet, robustness, 2026-12-07)

| Suite | Checks | What it proves |
|---|---|---|
| verify-phaseE | 33 | GeoNames gazetteer integrity (index counts == shard sums, CC BY 4.0 header in every shard, in-range coordinates/indices); search through the real `js/gazetteer.js` (Solapur→Sholapur, Banaras→Varanasi, Bombay→Mumbai, Panaji→Panjim, Fatehabad→Haryana + Asia/Kolkata, Toronto→America/Toronto, dedupe, nonsense → []); gazetteer Hisar zone → wartime +6:30 for 1943 via tz.js; curated 95 intact and un-shadowable by the session registry; `TZDB_SOURCE_LABEL` single-source guard; WASM diet package guards (no seas_18, contiguous, size matches); SW guards (gazetteer.js precached, shards not) |
| e2e-tabs | 252 | Full browser run incl. Phase E: GeoNames suggestion appears for a non-curated town, picking it fills coordinates and generates a chart; Render API blocked → chart renders + audit note shows the unavailable state; edge births render (polar Tromsø, year 1000, year 2300, antimeridian 179.9); zero page errors |
