# NOTICE — vendored calculation engine

This directory ships **swisseph-wasm 1.1.0**, the JavaScript/WebAssembly
wrapper around the **Swiss Ephemeris 2.10.03** (JPL DE431 basis) that
KundliVed runs in the visitor's browser.

- Upstream package: `swisseph-wasm@1.1.0` (npm)
  - Repository: https://github.com/prolaxu/swisseph-wasm
  - Source at the published revision:
    https://github.com/prolaxu/swisseph-wasm/tree/83d3d059930810c80c9e458652e1ae11086e6482
  - npm gitHead: `83d3d059930810c80c9e458652e1ae11086e6482`
  - npm integrity:
    `sha512-ijprnOijzPsE0K72XNDC/yLYeLE1EuswWfwS5vms+alTMNsLgalwAQO23jrKNHn5awqgETYnvT+PU8O8CWY7Ng==`
- Swiss Ephemeris 2.10.03 © Astrodienst AG (Zollikon, Switzerland) —
  https://www.astro.com/swisseph/
- swisseph-wasm wrapper © prolaxu

## Licence

swisseph-wasm 1.1.0 and the Swiss Ephemeris code it contains are
available under the **GNU Affero General Public License, version 3 or
later (AGPL-3.0-or-later)** — the full text is in `LICENSE` beside this
file — **or**, alternatively, under a paid **Swiss Ephemeris
Professional Licence** from Astrodienst AG, which is the route for
proprietary / closed-source use. KundliVed uses the AGPL-3.0-or-later
option: the complete corresponding source of this site, including this
engine build, is published at https://github.com/SUFISIR/kundlived

The software is provided **without warranty** of any kind; see the
AGPL-3.0 text in `LICENSE` (sections 15–17).

## Local modification (2026-12-25)

One local modification is applied to the shipped files, as the AGPL
requires us to state: the Emscripten data package
(`wasm/swisseph.data`) is repacked without `seas_18.se1`, the asteroid
ephemeris file (223,002 bytes), which no KundliVed code path reads (no
asteroid body is ever computed), and the `loadPackage({...})` metadata
in `wasm/swisseph.js` is rewritten to match the repacked offsets. The
WASM binary itself and every kept data file are byte-identical to the
pristine npm package. The repack tool is
`tools/swisseph-diet/repack_data.py` in the KundliVed repository, and
the pristine 1.1.0 package files are preserved in
`tools/swisseph-package-orig/` so the modification can be re-derived
or undone. No calculation code, constant, or ephemeris value is
changed by this modification.
