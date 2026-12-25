# KundliVed — website

KundliVed is a browser-first Vedic astrology application. The Swiss
Ephemeris WebAssembly engine calculates charts on the visitor's device.
There is no account or server-side birth-profile database.

## Privacy and data flow

- Chart calculations run locally in the browser.
- Saved profiles are stored in that browser's local storage.
- The optional cloud cross-check in Advanced settings is **off by
  default**. If a visitor enables it, birth date, time and coordinates
  are sent to the KundliVed verification API for a one-time comparison.
- The verification API is stateless and does not persist request bodies.
- Aggregate visit analytics are provided by Cloudflare Web Analytics
  and Google Analytics. Google Analytics uses cookies. Neither receives
  the birth details used by the calculator.

See [the privacy page](privacy/index.html) for the complete explanation.

## Run locally

```bash
cd site
python3 -m http.server 8931
# open http://127.0.0.1:8931/
```

ES modules and WASM require HTTP; opening the file directly with
`file://` will not work.

## Verification

Run the Node verification suites from this directory:

```bash
node tests/verify.mjs
node tests/verify-seo.mjs
```

The full CI workflow runs the complete suite, browser end-to-end checks,
the independent ephemeris oracle, and API verification. See
[VERIFY.md](VERIFY.md) and [VERIFY-PHASE2.md](VERIFY-PHASE2.md).

## Architecture

- `index.html` — application shell and stable DOM hooks
- `css/` — layout, design tokens and presentation-only redesign layer
- `js/kundli.js` — core calculation layer
- `js/ephemeris-client.js` / `js/ephemeris.worker.js` — local engine worker
- `js/app.js` — interface wiring and rendering
- `js/profiles.js` — local-only saved profile store
- `lib/swisseph/` — vendored Swiss Ephemeris WASM; see its licence
- `../api/` — optional verification API

## Deployment

The static application is served from this directory through Cloudflare
Pages. The optional verification API is deployed separately. Preserve
the existing API contract, security headers, service-worker cache
strategy and generated static content when making presentation changes.
