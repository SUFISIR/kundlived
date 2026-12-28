# KundliVed — Phase 2 (Advanced) Verification Record

Date: 2026-12-06. Reference engine: PyJHora 5.0.6 (research venv,
pyswisseph 2.10.3.2, Lahiri, TRUEPOS flag set) — the same reference
Phase 1 was verified against. Site default node convention: MEAN.

## Gate result: PASS — 70/70 checks (`tests/verify-phase2.mjs`)

Oracle: `tests/gen_reference_phase2.py` → `tests/reference-phase2.json`
(PyJHora dump for the golden chart + the 3 Phase 1 sanity charts;
mean-node and true-node variants dumped separately where they differ).

### Per-feature results (golden chart: 29 May 1996, 16:59 IST, Hisar)

| Feature | Result | Detail |
|---|---|---|
| Shadbala components (6 × 7) | PASS | Every component within 3 virupas (0.05 rupa) of PyJHora |
| Shadbala totals / rupas / ratios | PASS | Rupas [7.51, 5.79, 7.72, 9.39/9.40, 7.39, 7.36, 7.15/7.14]; Mercury strongest, Moon weakest (0.96 ratio, below BPHS minimum) — matches computed-values.md |
| Ishta Phala | PASS | Exact: [8, 22, 45, 15, 45, 22, 2]. Kashta shown only as "derived: 60 − Ishta" |
| Bhava Bala | PASS | Totals within 0.61 virupas worst house; rupas within 0.01. 12th strongest (10.22), 10th weakest (6.15) |
| Ashtakavarga BAV (8 rows incl. Lagna) | PASS | All 8 rows exact |
| SAV | PASS | Exact [23,25,24,34,27,24,31,29,28,32,32,28]; total 337. Page withholds the table + shows an internal-error note if a total ≠ 337 ever occurs |
| Vargas D2/D3/D4/D7/D9/D10/D12/D30 signs | PASS | Exact for every planet + Lagna (mean node) |
| D2 traditional (hora, saptavargaja variant) | PASS | Exact |
| Vimsopaka Shadvarga + Saptavarga | PASS | Scores within 0.001 after port fix (see bugs below); vaiseshikamsa counts exact |
| Chara karakas (8-karaka scheme, stated on page) | PASS | Virgo calculation frame: AK Moon, AmK Mars, BK Mercury, MK Jupiter, PiK Sun, PuK Saturn, GK Rahu, DK Venus |
| Karakamsa | PASS | Virgo |
| Arudhas A1–A12 | PASS | Exact; AL Aquarius, A2 Cancer, A7 Capricorn, A10 Scorpio |
| Ashtottari | PASS | Applicable = true; all 8 MD start dates exact (Mars 1993-05-30 → Moon 2086-05-29) |
| Narayana (Chara) | PASS | Seed Aries; all 24 MD rows (sign, start date, years) exact across both cycles |
| Sunrise / sunset | PASS | Within 0.0004 h of PyJHora |
| Combustion | PASS | None in the golden chart (matches PyJHora) |
| Yoga scan | PASS | Found: Ruchaka, Gajakesari, Kemadruma formed-but-cancelled, Amala, Vesi, Vosi, Ubhayachara, Dhana combinations — consistent with PyJHora's 33-yoga scan for the checked subset. Section labelled "Major Yogas Checked" with the full checked list printed; never claims all yogas |

### Sanity charts (1950 Delhi / 2000 London / 1985 Chennai)
SAV = 337 each, SAV rows exact, Shadbala rupas within 0.05, D9 signs
exact — all PASS.

### Phase 1 regression
`tests/verify.mjs` re-run after all Phase 2 changes: **58/58 PASS**.

### Browser check
Headless Chromium (Playwright shell) against the served site:
- Module harness (`tests/browser-check.html`) importing the real
  kundli.js + advanced.js + charts.js: **12/12 PASS, zero console
  errors** — engine loads, golden values reproduce in-browser, all
  three chart styles render.
- Integrated page loads with no uncaught JS errors; hero screenshot confirmed the v3 design live (duplicate file removed
  2026-12-28; identical copy kept at `images/press-homepage.png`).

## Bugs found by the gate and fixed (reported, not hidden)
1. **Abda/Masa bala for pre-1951 births** — JS `%` is a remainder, not
   Python's modulo; a negative ahargana (1950 chart) produced a
   negative array index and silently zeroed the 15-point Abda bala
   (Jupiter was 0.25 rupas low). Fixed with a true-modulo helper.
2. **Vimsopaka indexing** — the first port read varga occupants by
   array position (entry 0 is the Lagna), shifting every planet to its
   neighbour's sign; and varga fractional longitudes (d_long) were the
   D1 degrees instead of PyJHora's (deg × factor) % 30, which flips
   Scorpio/Aquarius owners in some vargas. Both fixed; scores now
   match to 0.001.
3. **Missing exports** — kundli.js now also exports VIM_ORDER /
   VIM_YEARS (purely additive) for the integrated app layer.

Residual deviation: Cheshta bala components differ from PyJHora by at
most 0.6 virupas (0.01 rupa) on the 1950 chart — inside the ±0.05 rupa
gate tolerance; totals and rupas match.

## Node-convention difference (documented, not a bug)
D7 Rahu: with the site's MEAN node default, Rahu falls in **Cancer**
(D7); PyJHora's published values in computed-values.md used its TRUE
node default, giving Leo. Karakas, arudhas, Narayana and Vimsopaka are
node-insensitive for the golden chart. The page's Mean/True toggle
recomputes everything and the transparency strip updates its text.

## Design application (merged v2 + v3 packages)
- Applied design: **v3 as base** (`kundlived-v3`), merged with v2 per
  the owner's clarification. A file-by-file diff of v2 vs v3 was
  performed: v3 is a structural superset (better East-chart hover
  polygons, dynamic orrery caption, folio binding, wording and print
  fixes); **no v2-only elements were dropped** — the only v2 items not
  carried are superseded sample-data strings.
- css/style.css = v3 styles.css verbatim + a clearly-marked Phase 2
  extension block (advanced-section tables, varga grid, badges for
  combust/vargottama/debilitated, dasha-explorer progress, print
  brand line + engraved print rules).
- js/charts.js implements North + South + **East** renderers in the
  v3 geometry with house-zone cross-highlighting for any varga.
- v3 features honoured with the real engine: one-click plain-text
  ephemeris copy, dynamic folio header/colophon/Panchang binding,
  Sandhi (<1°) and combust (Astangata) badges, Whole-Sign house label
  in the transparency strip, D1/D9 side-by-side-or-switch workspace
  (extended to D4/D7/D10/D12), expandable dasha explorer with a
  "today" progress indicator, city autocomplete with Lat/Lon/TZ
  verification pill, approximate-time mode with Chandra/Surya
  semantics note, engraved white print stylesheet.
- Owner locked decisions override the design package where they
  conflict: **Lahiri only** (the package's KP/Raman ayanamsa options
  are NOT offered), mean node default, no sample-data banner (the
  engine is real), dasha hint corrected to the true-tropical-year
  method actually used. Footer keeps the AGPL-3.0 line with a "#"
  placeholder source link (no URL invented) plus the swisseph-wasm
  GPL-3.0 note.
- Event-based birth-time rectification: NOT implemented (out of
  scope); the approximate-time mode is the honest labelled version.

## Concurrency note (for the parent agent)
While this Phase 2 work was being finalised, a parallel Phases 3–6
integration (owner's "Do all now" go-ahead) began writing into the
same site directory: it replaced index.html (~15:19 UTC) and app.js
(~15:21 UTC) with integrated versions that import this Phase 2 layer
(`computeAdvanced` from js/advanced.js, `renderChartSvg` from
js/charts.js) and expose the Phase 2 sections (advancedSection,
ashtakavargaTable, bhavaBalaTable, extraDashaBlock, boundary alert,
colophon). My own Phase 2 index.html/app.js were therefore superseded
by that integration before my UI-level browser check ran; the
calculation layer, charts.js and style.css in the directory are the
Phase 2 deliverables and are what the integrated page runs on. The
integrated page's own end-to-end UI verification belongs to that
workstream; at last check (15:22 UTC) it loaded with zero uncaught
errors and the v3 hero rendered correctly (screenshot on file).

## Not done (by design of the brief)
- No GitHub/Cloudflare resources created.
- No Phase 3+ work in this deliverable (the parallel integration is
  separate). GPL licence note for swisseph-wasm unchanged.
- No death/longevity content anywhere.
