# KundliVed API — Verification Record

## Auto-update: pyswisseph3 0.1.1 → 3.2.1, Swiss Ephemeris 3.00.01 → 3.02.00 (2026-12-27)

Server: FastAPI (api/main.py) run locally with `pyswisseph3==3.2.1`
installed from `api/requirements.lock` (Swiss Ephemeris 3.02.00 — the
same SE version as the browser's swe3wasm 3.2.0, closing the
browser/API version skew queued 2026-12-24). Script:
`api/verify_api.py`.

### Gate result: PASS — 41/41

`GET /health` → `{"status":"ok","engine":"Swiss Ephemeris (pyswisseph3)","version":"3.02.00","ephemeris":"built-in ephemeris 1200–2400, JPL DE441 basis, no data files, no Moshier fallback","probeRetflag":258}`.
Golden chart: all D1 positions within 0.01°, SAV exact, Jupiter–Venus
dates exact, Milan 19.5 / 26.5, out-of-range years → 422, hardening
(422/413/429) unchanged. Full site battery the same cycle: 45 Node
suites green (benchmark 102 pass + 1 explicit skip), Skyfield/DE440
oracle ladder PASS, browser e2e 318/318.

## Stage 5a: Swiss Ephemeris 3 (2026-12-24)

Server: FastAPI (api/main.py) run locally with `pyswisseph3==0.1.1`
(Swiss Ephemeris 3.00.01, built-in DE441 ephemeris 1200–2400, no data
files). Script: `api/verify_api.py` (40 checks).

### Gate result: PASS — 40/40

| Check | Result |
|---|---|
| `GET /health` | `{"status":"ok","engine":"Swiss Ephemeris (pyswisseph3)","version":"3.00.01","ephemeris":"built-in ephemeris 1200–2400, JPL DE441 basis, no data files, no Moshier fallback","probeRetflag":258}` — SWIEPH bit set, old Moshier bit (4) clear |
| Golden chart vs qa/golden-chart.json | all 10 D1 positions within 0.01° (unchanged gate); ayanamsa 23.806915; SAV exact, total 337; Jupiter–Venus 2025-10-14 → 2028-06-12 exact; Milan pairs 19.5 / 26.5 unchanged |
| Old-vs-new position shift (golden moment, old = pyswisseph 2.10.03 silently on Moshier, retflag 67412; new = SE3, retflag 67410) | max 0.000083° (Moon); Venus 0.000071°, Saturn 0.000074°, Jupiter 0.000042°, Sun 0.000005°, Mercury 0.000004°, Mars ~0; ayanamsa, Lagna and mean node identical |
| Out-of-range years | 1000 / 1199 / 2400 / 2401 and 2350 (dasha span past 2399) → HTTP 422, never 500 |
| Hardening (malformed → 422, oversized → 413, burst → 429) | unchanged, all pass |

Notes:

- Correction of the record below: the Dec 6 verification ran on
  `pyswisseph` 2.10.3.2, whose wheel ships no `.se1` files; with no
  ephemeris path set, those computations (and the deployed API's)
  silently used the Moshier approximation. The numbers still passed
  because Moshier is accurate to ~0.0001° here, but the ephemeris
  claim was wrong. SE3 has no such fallback: outside 1200–2400 it
  errors, which the API maps to 422 (supported birth years 1200–2399;
  a kundli's 120-year Vimshottari span must also fit).
- The browser engine still runs Swiss Ephemeris 2.10.03 / DE431, so
  the cloud cross-check compares two ephemeris generations at the
  existing 0.01° tolerance — two orders of magnitude above the
  measured shift.

## Original record (2026-12-06, superseded engine)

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
