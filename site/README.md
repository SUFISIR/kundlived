# KundliVed — website

KundliVed is a browser-first Vedic astrology application. Chart calculations run locally in the visitor's browser using the vendored Swiss Ephemeris 3 WebAssembly engine. There is no account or server-side birth-profile database.

## Privacy and data flow

- Chart calculations run locally in the browser.
- Saved profiles are stored in that browser's local storage.
- The optional cloud cross-check is off by default. If a visitor enables it, birth date, time and coordinates are sent to the verification API for a one-time comparison.
- The verification API is designed to be stateless and does not persist chart request bodies.
- Aggregate visit analytics are provided by Cloudflare Web Analytics and Google Analytics. Google Analytics is disabled until a visitor explicitly opts in through the cookie-choice banner; it uses cookies only after consent, and the choice can be changed later through Cookie settings. Neither analytics integration is intended to receive birth-chart inputs.

See [the privacy page](privacy/index.html) for the complete explanation.

## Run locally

From the repository root:

```bash
python3 -m http.server 8931 --directory site
# open http://127.0.0.1:8931/
```

ES modules and WebAssembly require HTTP; opening the file directly with `file://` will not work.

## Verification

The GitHub Actions workflow runs the Node calculation and feature suites, independent astronomy-oracle checks, browser end-to-end tests, and API verification. See [VERIFY.md](VERIFY.md), [VERIFY-PHASE2.md](VERIFY-PHASE2.md), and [api/README.md](../api/README.md).

## Architecture

- `index.html` — application shell and stable DOM hooks
- `css/` — layout, design tokens and presentation
- `js/kundli.js` — core calculation layer
- `js/ephemeris-client.js` and `js/ephemeris.worker.js` — local calculation worker
- `js/profiles.js` — local-only saved profile store
- `lib/swe3-3.2.0/` — vendored `swe3wasm` / Swiss Ephemeris 3; see its licence and notice files
- `../api/` — optional verification API, deployed separately from the static site

## Deployment

The static application is served from `site/` through Cloudflare Pages. The optional verification API is deployed separately. Preserve the API contract, security headers, service-worker cache strategy, generated static content, and published licence/source notices when changing the application.
