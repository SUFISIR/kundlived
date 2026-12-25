# KundliVed — website (Phase 1–2)

A static site that calculates a Vedic birth chart **entirely in the
visitor's browser** (Swiss Ephemeris compiled to WebAssembly). No
server, no database, no tracking of birth data.

## Run locally

```bash
cd site
python3 -m http.server 8931
# open http://127.0.0.1:8931/
```

ES modules + WASM require serving over HTTP (opening the file directly
with file:// will not work).

## Verify (Phase 1 gate)

```bash
cd site
node tests/verify.mjs
```

Golden chart + 3 sanity charts against PyJHora — see `VERIFY.md`.

## Layout

- `index.html`, `css/style.css` — the page
- `js/kundli.js` — calculation layer (Lahiri, mean node, whole-sign
  houses, D9, Panchanga, Vimshottari mirrored from PyJHora 5.0.8)
- `js/charts.js` — North & South Indian SVG charts
- `js/places.js` — starter places list (India first; grows over time)
- `js/app.js` — UI wiring
- `lib/swe3-3.2.0/` — vendored official `swe3wasm` 3.2.0 / Swiss
  Ephemeris 3.02.00 (AGPL-3.0-or-later; see its LICENSE and NOTICE.md),
  adapted by `js/swe3-adapter.js`

## Deploy (owner account steps, pending)

Push to the project GitHub repo and connect it to a Cloudflare Pages
project (static output = this folder, no build command). Nothing here
needs a server or environment variables.
