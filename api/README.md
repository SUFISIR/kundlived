# KundliVed API (optional live backend)

A stateless FastAPI service that computes the same chart as the site's
in-browser engine, with the same verified conventions (PyJHora-mirrored,
Lahiri default, mean node default).

Engine (Stage 5a, Dec 2026; bumped 2026-12-27): **Swiss Ephemeris
3.02.00** via `pyswisseph3` 3.2.1 (Astrodienst's official Python wrapper). The
ephemeris for 1200–2400 is compiled into the library (JPL DE441 basis,
Delta T Stephenson/Morrison/Hohenkerk 2016+2020), so no data files are
needed. This corrects the previous setup: the old `pyswisseph`
2.10.3.2 wheel shipped no `.se1` ephemeris files and the service never
set an ephemeris path, so the deployed API silently computed with the
Moshier approximation (its retflag carried the Moshier bit) while this
README implied full Swiss Ephemeris. There is no Moshier fallback now:
dates outside the built-in range raise an error instead of quietly
degrading, and the API maps that to HTTP 422. Supported birth years
are 1200–2399; for `/api/kundli` the full 120-year Vimshottari span
must also lie inside 1200–2400, so very late births (roughly after
2280, depending on dasha balance) likewise answer 422.

Since Stage 5b the in-browser engine also runs Swiss Ephemeris 3
(3.02.00 / DE441 via the official swe3wasm build), so the cloud
cross-check compares two independent implementations of the same
Swiss Ephemeris version (3.02.00 on both sides) at the site's 0.01°
tolerance. One range
difference remains: the browser computes births to 2399 (dasha
boundaries beyond 2399 use the mean tropical year), while this API
answers 422 when the full dasha span leaves 1200–2400.

The website works fully without it —
this backend exists for one job: the calculator's **optional cloud
cross-check**. That check is strictly opt-in (Advanced settings in the
calculator, default OFF): the site calls this API only for visitors who
switch it on, sending the birth date, time and coordinates for that one
comparison. The API stores nothing.

Hardening (Dec 2026 audit round): strict input validation — malformed
dates/times, out-of-range coordinates, unknown IANA timezones and
unsupported ayanamsa/node values are rejected with HTTP 422, never a
500; request bodies are capped at 16 KB (413); a per-IP rate limit
answers 429 with `Retry-After` (default 60 requests/minute, override
with `KV_RATE_LIMIT_PER_MIN`); and the Swiss Ephemeris lock is taken
with a 5-second timeout (503 when the queue is backed up).

## Run locally

```bash
python3 -m venv .venv && . .venv/bin/activate
pip install -r api/requirements.txt
uvicorn api.main:app --host 127.0.0.1 --port 8000 --no-access-log
```

`--no-access-log` matters: the service itself logs nothing, and the
access log is disabled so birth details in requests are never written
anywhere. There is no database and no storage of any kind.

## Endpoint

`POST /api/kundli` with JSON:

```json
{ "dob": "1996-05-29", "tob": "16:59", "approximateTime": false,
  "lat": 29.1492, "lon": 75.7217, "tz": "Asia/Kolkata",
  "ayanamsa": "Lahiri", "node": "Mean" }
```

Returns the contract fields (`panchang`, `D1`, `D9`, `dashas`,
`ayanamsaValue`, `sandhiAlert`) plus a full `chart` object in the same
shape the in-browser engine produces (its `chart.settings.engine`
names the exact Swiss Ephemeris version). `GET /health` returns
`{"status": "ok", "engine": ..., "version": "3.02.00", "ephemeris":
..., "probeRetflag": ...}` — the probe retflag of a real `FLG_SWIEPH`
computation, so a silent ephemeris downgrade would be visible — and
no birth data.

## Hosting note

Cloudflare Pages cannot run Python. Host this on any Python host — the
project's chosen host is **Render** (free tier): see `render.yaml` at
the repo root and the owner steps in `DEPLOY.md`. The free tier sleeps
after ~15 minutes idle; the site's in-browser engine covers visitors
meanwhile, so this is acceptable by design.
