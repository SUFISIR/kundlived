# NOTICE — vendored calculation engine

This directory ships **swe3wasm 3.2.0**, the official JavaScript/WebAssembly
build of **Swiss Ephemeris 3.02.00** (Astrodienst AG) that KundliVed runs in
the visitor's browser. (npm does not allow leading zeros, so swe3wasm 3.2.0
is the package containing Swiss Ephemeris 3.02.00.)

- Upstream package: `swe3wasm@3.2.0` (npm)
  - Repository: https://github.com/aloistr/swe3wasm
  - npm gitHead: `00eaf64f349e76e74d49fb6abb88e730be440ffa`
  - npm integrity:
    `sha512-B0ff43pAsL003eSABlfBtWk3JvjlHEEqv5b4RZgaYSOBVSdu+R4Qk8qOXdDchjvPoe8ynv7W9irkdgFHvG6/Mg==`
  - Swiss Ephemeris source: https://github.com/aloistr/swisseph3 (tag v3.02.00)
- Swiss Ephemeris 3.02.00 © Astrodienst AG (Zollikon, Switzerland) —
  https://www.astro.com/swisseph/
- The ephemeris for the years 1200–2400 (JPL DE441 basis) is built into
  the WASM binary; there are no separate data files and no Moshier
  fallback — dates outside the built-in range are an error, and the site
  says so instead of computing them.

## Licence

Swiss Ephemeris is available under a dual licence (see `LICENSE` beside
this file, the upstream licence notice): the **GNU Affero General Public
License, version 3 or later (AGPL-3.0-or-later)** — full text in
`AGPL-3.0.txt` beside this file — **or**, alternatively, a paid **Swiss
Ephemeris Professional Licence** from Astrodienst AG, which is the route
for proprietary / closed-source use. KundliVed uses the AGPL-3.0-or-later
option: the complete corresponding source of this site, including this
engine build, is published at https://github.com/SUFISIR/kundlived

The software is provided **without warranty** of any kind; see the
AGPL-3.0 text in `AGPL-3.0.txt` (sections 15–17).

## Local modification

No local modification. The shipped files (`swe3wasm.mjs`, `constants.mjs`,
`signatures.mjs`, `wasm/swe3.mjs`, `wasm/swe3.wasm`, `LICENSE`) are
byte-identical to the pristine npm package `swe3wasm@3.2.0`; only this
notice and the AGPL-3.0 text are added beside them. KundliVed's own
adapter (`site/js/swe3-adapter.js`, outside this directory) maps the
package's API onto the call shapes the site already used; it changes no
ephemeris value.
