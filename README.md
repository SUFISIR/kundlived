# KundliVed — Kundli Software Website

> **Final site name (owner decision, 2026-12-06): "KundliVed"** —
> replaces the earlier working name "Kundli" everywhere (page title,
> header/brand, footer, printed/PDF header).

A public website where anyone enters date, time and place of birth and gets
an accurate Vedic kundli, calculated in the visitor's own browser.
Full plan: `~/workspace/your_files/kundli-website-roadmap-all-in-one/kundli-website-roadmap-all-in-one.txt`

## Locked decisions (owner-approved 2026-12-06 — do not re-open)

- **Engine:** PyJHora 5.0.6 / Swiss Ephemeris (reference implementation).
- **Ayanamsa:** Lahiri.
- **Rahu–Ketu:** MEAN node is the default convention (true node only as a
  labelled switch; never mixed in one chart).
- **Chart style:** North Indian (diamond) default, South Indian as a switch.
- **TRANSPARENCY RULE:** every chart and PDF prints its ayanamsa + value,
  node convention, and engine + version. The big sites hide these; we print
  them on the chart itself.
- **Hosting:** Cloudflare Pages; code on GitHub (repo creation is an owner
  account step — not yet done).
- **Compute route:** Route 1 Browser-WASM is primary (birth data never
  leaves the visitor's device); Route 2 Python API behind Cloudflare is
  the fallback if the WASM port fails the golden-chart gate.
- **Privacy:** visitor birth data is never stored by default.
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
- `site/` — the website itself (Phase 1; placeholder for now)

## Reference data

- Computed values: `~/workspace/research_notes/kundli-github-upgrade-20261206/computed-values.md`
- Benchmark: `~/workspace/research_notes/kundli-github-upgrade-20261206/benchmark-results.md`
- PyJHora venv: `~/workspace/research_notes/kundli-github-upgrade-20261206/venv`

## Next steps (owner account actions, not done here)

1. Create the GitHub repo and push this workspace.
2. Create the Cloudflare Pages project linked to the repo.
3. ~~Give the final site name (Decision 1)~~ — DONE 2026-12-06: **KundliVed**. Free Cloudflare subdomain first.
