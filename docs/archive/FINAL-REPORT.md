# KundliVed — Final Completion Report

Date: 2026-12-06. Scope: everything after Phase 2 in the owner's
"Do all now" order — deployment first, then Phases 3, 5, 4, 6, and the
Phase 2 & 3 upgrade package (Live Backend Wiring + reconciliation).

## Deployment outcome

- ✅ **GitHub repo (public): https://github.com/SUFISIR/kundlived** —
  full project pushed (site in `site/`, QA packs, docs, api/).
- ✅ Cloudflare Pages project **kundlived** created; subdomain
  **kundlived.pages.dev** reserved.
- ⏳ **Not yet live** — the Pages↔Git connection fails with Cloudflare
  error 8000011 because the Cloudflare Pages GitHub App is not
  installed on the owner's GitHub account. That install is an
  owner-only dashboard action; exact clicks are in `DEPLOY.md`
  (Option A: connect Git, ~2 minutes; Option B: one-time manual
  upload). No URL is claimed live because no deployment exists yet.
- Per the owner's standing rule, no direct Cloudflare connector calls
  were retried after the complaint; the GitHub route is the path.

## Design applied

**v2 + v3 merged** (owner clarification): v3 is the base
(`css/styles.css` = v3 styles verbatim + marked extension blocks),
v2-only guidance kept where v3 is silent, v3 wins on conflicts.
North/South/East charts, D1/D9 switcher, copy-ephemeris-summary,
dynamic folio header, print folio stylesheet — all live with the real
engine. One design-package conflict was resolved in favour of the
owner's later orders: the package offered Lahiri-only, but the owner's
Phase 6 order adds Raman/KP/True Chitra, so all four are offered and
labelled.

## Phase gates and verification numbers

| Phase | Gate | Result |
|---|---|---|
| 0 Foundation | Golden-chart QA | 21/21 PASS (earlier) |
| 1 Core | `site/tests/verify.mjs` | **58/58 PASS** (re-run at the end) |
| 2 Advanced | `site/tests/verify-phase2.mjs` | **70/70 PASS** (`site/VERIFY-PHASE2.md`) |
| 3 Polish & trust | licence notes + method section + mobile | done; 360px overflow check PASS in headless Chromium |
| 5 Growth | matching / KP / gochar | verified (below) |
| 4 Hindi + launch prep | Hindi toggle + repo | Hindi toggle done; repo pushed; Pages blocked on owner step (above) |
| 6 Power features | per-feature | table below |
| Upgrade package | API + reconciliation | API **18/18 PASS**; reconciliation logic + all 3 audit states verified |

Additional suites: `site/tests/verify-phase3-6.mjs` **57/57 PASS**;
headless-Chromium end-to-end suite **26/26 PASS** (form → golden
chart, advanced sections, matching Pair A in the UI, daily section,
Hindi toggle, Moon chart, SAV overlay, sensitivity slider, share
hash, 360px layout, zero page errors — the only console noise is the
sandbox blocking Google Fonts).

## Phase 3 — done items

- `docs/LICENCE-NOTES.md`: GPL-3.0 position for swisseph-wasm stated
  plainly (source published with the site, as the licence requires);
  footer line reconciled — site code AGPL-3.0, engine GPL-3.0, both
  printed in the footer with the repo link.
- "Our method / accuracy" section on the page (from
  `docs/METHOD-PAGE-DRAFT.md`): calculation method, transparency rule,
  golden-chart QA, boundary warnings, honest limits.
- Sunrise-vs-birth-moment Panchanga note and the historical-timezone
  caveat are displayed on the page (method section + form note).
- Mobile polish: three real overflow bugs found at 360px and fixed
  (grid min-width, header nav wrap, orrery clipping) — verified by
  the browser suite.

## Phase 5 — features and verification

- **Gun Milan (Ashtakoota 36):** implemented from the classical
  tables; cross-checked three ways (this implementation vs PyJHora
  North-mode vs jyotipy). Pair A (girl 15 Aug 1995 Delhi × golden
  native): **19.5/36** (reversed 21.5); Pair B: **26.5/36**. Table
  variants are documented in `engine-test/phase5-6-research.md` and
  the variant set used is printed on the matching page.
- **KP basics:** KP ayanamsa (23.710063° at the golden moment),
  Placidus cusps, star/sub lords for 9 planets + 12 cusps —
  cross-checked **21/21** against two PyJHora KP mechanisms. kpastro
  was not installed locally and is honestly noted as not used on the
  page. The KP section shows the KP ayanamsa openly (transparency
  rule). Note shown by the data: under KP, the golden Moon falls in
  Libra — the boundary case flips, exactly as the research recorded.
- **Gochar:** today's positions + Moon-sign highlight, computed live
  in-browser. **Muhurta: skipped** (see Left out).

## Phase 6 — per-feature status

| # | Feature | Status |
|---|---|---|
| 1 | Ayanamsa options (Lahiri/Raman/KP/True Chitra) | built + verified (values vs pyswisseph: Raman 22.360614°, KP 23.710063°, True Chitra 23.795260°) |
| 2 | Kundli comparison tool | built (diff table + likely-cause text) |
| 3 | Birth-time sensitivity explorer | built + verified (golden chart flips Moon Virgo→Libra inside the window) |
| 4 | Daily Panchanga page | built + verified (2026-12-07 Hisar: Monday, sunrise 07:12, Rahu Kaal checked) |
| 5 | Dosha checks (Manglik + cancellations, Kaal Sarp typed, Pitra) | built + verified on golden chart (Manglik present by placement, cancelled — own sign + Jupiter aspect; Kaal Sarp absent; Pitra present by the printed definition) |
| 6 | Sade Sati calculator | built (Saturn sign-change scan; Virgo Moon correctly shows no current period, future Dhaiya periods listed) |
| 7 | Daily rashifal, 12 Moon signs | built (from the day's actual transits; classical themes only) |
| 8 | Baby-name pada syllables | built + verified (27×4 table vs two published sources, 107–108/108 sound agreement; variants footnoted) |
| 9 | Share link | built (`#chart=` hash, inputs only, name only if typed, auto-loads) |
| 10 | PWA | built (manifest + service worker + icons; offline after first load) |
| 11 | Deep dasha (pratyantar + MD notes) | built + verified (9 chained pratyantars, exactly one current) |
| 12 | Long printable report | built (all sections in the v3 print folio layout) |
| 13 | Classical remedies (weakest Shadbala graha) | built (mantra/dana/vrat only; no gemstones/products) |
| 14 | Two-chart deep comparison | built (Moon/Venus/Mars/7th-lord/Lagna notes) + Mangal Dosha comparison |

## Upgrade package (Phase 2 & 3 spec) — applied items

- `render.yaml` (Render free tier, uvicorn api.main:app, health
  check `/health`) + owner steps in `DEPLOY.md`.
- `api/main.py`: POST /api/kundli scoped to core ephemeris + SAV +
  Panchang + 3-level Vimshottari (Phase 2 modules stay on-device);
  POST /api/milan as cross-check mirror only; CORS for the Pages
  domain + localhost (one marked config line); zero logging/storage
  (`--no-access-log` in the start command). Verified **18/18**
  (`api/VERIFY-API.md`): positions within 0.01° of
  `qa/golden-chart.json`, SAV exact, Jupiter–Venus dates exact,
  Milan pairs 19.5 and 26.5.
- Frontend: instant on-device result, then async cloud cross-check;
  reconciliation tolerance is a hard **0.01°** on Lagna + grahas;
  three audit-note states with the specified wording (matched ✓ /
  unavailable-or-sleeping — not an error / real delta flagged). All
  three states verified: matched end-to-end against the local API in
  a browser; unavailable in the shipped build; delta in module tests.
- Open-Meteo geocoding appended to the built-in city list (300ms
  debounce, ≥2 chars, IANA timezone stored, offset computed for the
  birth date); `#coordPill` updates on selection.
- Badges: combust with Sun distance, graha yuddha (golden chart:
  Mars–Mercury 0.05° apart, flagged), vargottama (golden Moon) —
  beside retrograde/sandhi.
- Chart switcher D1 | D9 | Moon | Sun (client-side rotation); SAV
  Bindus overlay toggle in all three chart styles; dasha progress
  bar on the running Mahadasha; ±15-minute sensitivity slider
  (350ms debounce, on-device only, "flips within the next minute"
  wording for sub-minute flips).

## Left out — and why

- **Muhurta** (Phase 5): no verifiable reference implementation was
  available locally; per the owner's judgment rule it is left out
  rather than faked. Everything needed to add it later is in place
  (daily Panchanga + sunrise engine).
- **Render service itself**: creating it needs the owner's Render
  sign-in (dashboard step in `DEPLOY.md`). Until the owner supplies
  the Render URL, `KUNDLI_API_URL` in `site/js/app.js` stays empty
  and the site runs on the on-device tier — **the Render URL is the
  one remaining owner-supplied value.**
- **Cloudflare Pages go-live**: owner-only GitHub App install
  (DEPLOY.md Option A) or manual upload (Option B).

## Rules kept throughout

No death/longevity content anywhere; birth data never leaves the
device in the shipped build (matching, gochar, sensitivity included;
the share hash is client-side only); transparency strip on every
output; classical remedies only — no gemstones, no products.
