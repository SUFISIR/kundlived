# KundliVed API — Verification Record

Date: 2026-12-06. Server: FastAPI (api/main.py) run locally with the
project's pinned stack (pyswisseph 2.10.3.2, PyJHora 5.0.6 conventions).
Script: `api/verify_api.py` (18 checks).

## Gate result: PASS — 18/18

| Check | Result |
|---|---|
| Ayanamsa (Lahiri) vs qa/golden-chart.json | 23.806915 vs 23.806924 — within 0.01° |
| All 10 D1 positions (Lagna + 9 grahas) | within 0.01° of golden (worst: Lagna 15.484 vs 15.483) |
| SAV row | exact [23,25,24,34,27,24,31,29,28,32,32,28], total 337 |
| Current period | Jupiter Mahadasha — Venus Antardasha |
| Jupiter–Venus Antardasha dates | exact: 2025-10-14 → 2028-06-12 |
| Pratyantardashas | 9 present in the current Antardasha (3-level Vimshottari) |
| Sandhi alert | fires for the golden Moon (Virgo 29.995°) |
| POST /api/milan Pair A | 19.5/36 — matches on-device + research implementation |
| POST /api/milan Pair B | 26.5/36 — matches |

## Notes

- The API mirrors the in-browser engine's conventions (PyJHora
  TRUEPOS flag set, true-tropical-year dasha boundaries), so the
  frontend's cloud cross-check tolerance of 0.01° on Lagna + graha
  longitudes is expected to pass whenever both engines run the same
  inputs.
- The service is stateless and was run with `--no-access-log` during
  verification; no request data was stored or logged.
- Hosting: Render free tier via `render.yaml` (owner creates the
  service — see DEPLOY.md). Until the owner supplies the Render URL,
  `KUNDLI_API_URL` in site/js/app.js stays empty and the site runs on
  the on-device engine tier.
