# KundliVed API (optional live backend)

A stateless FastAPI service that computes the same chart as the site's
in-browser engine, with the same verified conventions (PyJHora-mirrored,
Lahiri default, mean node default). The website works fully without it —
this backend is the first tier of the fallback order in
`docs/live-backend-task.md` when `KUNDLI_API_URL` is set in
`site/js/app.js`.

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
shape the in-browser engine produces. `GET /health` returns
`{"status": "ok"}` and no birth data.

## Hosting note

Cloudflare Pages cannot run Python. Host this on any Python host — the
project's chosen host is **Render** (free tier): see `render.yaml` at
the repo root and the owner steps in `DEPLOY.md`. The free tier sleeps
after ~15 minutes idle; the site's in-browser engine covers visitors
meanwhile, so this is acceptable by design.
