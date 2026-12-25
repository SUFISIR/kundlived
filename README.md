# KundliVed — Kundli Software Website

> **Final site name (owner decision, 2026-12-06): "KundliVed"** —
> replaces the earlier working name "Kundli" everywhere (page title,
> header/brand, footer, printed/PDF header).

A public website where anyone enters date, time and place of birth and gets
an accurate Vedic kundli, calculated in the visitor's own browser.
Full plan: `~/workspace/your_files/kundli-website-roadmap-all-in-one/kundli-website-roadmap-all-in-one.txt`

## Locked decisions (owner-approved 2026-12-06 — do not re-open)

- **Engine:** Swiss Ephemeris 3.02.00 (JPL DE441) in the browser/API; PyJHora 5.0.8.5 conventions as the reference implementation.
- **Ayanamsa:** Lahiri.
- **Rahu–Ketu:** MEAN node is the default convention (true node only as a
  labelled switch; never mixed in one chart).
- **Chart style:** North Indian (diamond) default, South Indian as a switch.
- **TRANSPARENCY RULE:** every chart and PDF prints its ayanamsa + value,
  node convention, and engine + version. The big sites hide these; we print
  them on the chart itself.
- **Hosting:** Cloudflare Pages (live at https://kundlived.pages.dev,
  auto-deploys on every push to `main`); code on GitHub —
  https://github.com/SUFISIR/kundlived (public).
- **Compute route:** Browser-WASM is the primary and default route —
  charts are calculated on the visitor's own device. The Python API
  (Render) is NOT a fallback: it is an optional, strictly opt-in cloud
  cross-check (Advanced settings, default OFF) that recomputes the same
  chart server-side and only flags disagreement; the on-device result
  is always the one shown.
- **Privacy:** visitor birth data is never stored anywhere. It is sent
  nowhere either, unless the visitor switches the cross-check on —
  then the birth date, time and coordinates go to the verification API
  for that one check, and the API stores nothing.
- **Hard exclusion:** NO death / longevity predictions anywhere, ever.
- **Accuracy basis (verified 2026-12-06):** our PyJHora numbers match
  Prokerala, AstroSage and GrahAI within 0.01–0.05°; a 5-engine benchmark
  (PyJHora, vedaksha, vedic-astrology-toolkit, dashaflow, jyotipy) agrees
  on all D1 longitudes within 0.006°.

## Phase plan (0–5) — a phase ships when its gate passes

| Phase | Name | Gate |
|---|---|---|
| 0 | Foundation | The engine answers correctly — golden chart reproduces the 6 Dec 2026 computed values exactly; compute route decided by the WASM spike |
| 1 | Core Kundli (Tier 1) | A stranger can use it unaided — form, D1+D9, planet table, Panchanga, Vimshottari, transparency strip, PDF; golden chart passes on the live Cloudflare address |
| 2 | Advanced Kundli (Tier 2) | Advanced numbers verified — Shadbala, Ashtakavarga, D2/D3/D4/D7/D10/D12/D60, Vimsopaka, Bhava Bala, karakas/arudhas, Ashtottari + Narayana, yoga scan |
| 3 | Polish & Trust | Ready for strangers — plain-language explanations, accuracy page, disclaimer, privacy note, unsure-time handling |
| 4 | Hindi + Public Launch | Live and indexed — Hindi/Hinglish complete, own address, works on Android + iPhone browsers |
| 5 | Growth (Tier 3, optional) | Only on real demand — matching, KP, saved charts, rashifal, transits, muhurta; each item needs its own owner approval |

## Workspace layout

- `docs/` — project documents and notes
- `engine-test/` — compute-route experiments (WASM feasibility spike)
- `qa/` — golden-chart QA pack: `golden-chart.json` (frozen reference
  values), `check_golden_chart.py` (runnable check), `RESULTS.md`
- `site/` — the website itself (the full production site, deployed as-is)

## Reference data

- Computed values: `~/workspace/research_notes/kundli-github-upgrade-20261206/computed-values.md`
- Benchmark: `~/workspace/research_notes/kundli-github-upgrade-20261206/benchmark-results.md`
- PyJHora venv: `~/workspace/research_notes/kundli-github-upgrade-20261206/venv`

## Status (2026-12-06, after the owner's "Do all now")

- GitHub repo: **https://github.com/SUFISIR/kundlived** (public, pushed).
- Cloudflare Pages project `kundlived` is connected to the repo and
  LIVE at https://kundlived.pages.dev — every push to `main` deploys
  automatically (the `verify` workflow must be green; see `DEPLOY.md`
  for the current deployment picture).
- Phases 0–5 complete (gates: 21/21, 58/58, 70/70, plus 57 Phase 3/5/6
  checks and 26 headless-browser checks). See `FINAL-REPORT.md`.

## Phase 6 — Power features (owner-added 2026-12-06, all built)

1. Ayanamsa options: Lahiri (default), Raman, KP, True Chitra — the
   transparency strip shows the chosen ayanamsa + value.
2. Kundli comparison tool (other software's degrees vs ours, with the
   likely cause per difference).
3. Birth-time sensitivity explorer (±30 min table + ±15 min slider).
4. Daily Panchanga page (sunrise-based, with Rahu Kaal).
5. Dosha checks: Manglik (with cancellations), Kaal Sarp (typed),
   Pitra Dosha (definition printed).
6. Sade Sati / Dhaiya calculator from Saturn's actual transits.
7. Daily rashifal for all 12 Moon signs from the day's transits.
8. Baby-name pada syllables (27×4, two-source verified).
9. Share link (`#chart=` hash, inputs only; name only if typed).
10. PWA (manifest + service worker; fully offline after first load).
11. Deep dasha: pratyantardasha level + plain-language note per
    Mahadasha lord.
12. Long printable report (all sections in the print folio layout).
13. Classical remedies per the chart's weakest Shadbala graha
    (mantra/dana/vrat only — no gemstones, no products).
14. Two-chart deep comparison beyond the Gun Milan score.

## Upgrade package — Phase 2 & 3 spec (applied 2026-12-06)

- Live Backend: `api/` FastAPI service (POST /api/kundli scoped to core
  ephemeris + SAV + Panchang + 3-level Vimshottari; POST /api/milan as
  a cross-check mirror only), `render.yaml` for Render free tier,
  verified 18/18 against `qa/golden-chart.json` and both Milan pairs.
- Frontend: instant on-device result + async cloud cross-check with a
  hard 0.01° reconciliation tolerance and three audit-note states
  (matched ✓ / unavailable-or-sleeping / real delta flagged);
  Open-Meteo geocoding appended to the built-in city list; badges for
  combust (with Sun distance), graha yuddha and vargottama; chart
  switcher D1 | D9 | Moon | Sun; SAV Bindus overlay; dasha progress
  bar. `KUNDLI_API_URL` in `site/js/app.js` points at the live Render
  service (https://kundlived-api.onrender.com); since the Dec 2026
  audit round the cross-check it powers is strictly opt-in (default
  OFF — see the Privacy bullet above).
- Left out (judgment rule): Muhurta (could not be verified) — see
  FINAL-REPORT.md "Left out — and why".

## Licence

KundliVed's own code is open source under **AGPL-3.0** (full text in
[`LICENSE`](LICENSE)). The calculation engine shipped to visitors is
**Swiss Ephemeris 3.02.00** (© Astrodienst AG, JPL DE441 basis) via the
official **swe3wasm 3.2.0** WebAssembly build (vendored in
`site/lib/swe3-3.2.0/`, byte-identical to the npm package), used under
**AGPL-3.0-or-later** — the
alternative is a paid Swiss Ephemeris Professional Licence from
Astrodienst, which is the route for closed-source use; commercial use
under the AGPL is permitted as long as the corresponding source stays
published, as it is here. The engine and this site are provided
without warranty. See `site/lib/swe3-3.2.0/NOTICE.md` for the
upstream revision and integrity hash (no local modification), and
`docs/LICENCE-NOTES.md` for the full working analysis.
