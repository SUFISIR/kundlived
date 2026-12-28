# KundliVed — Licence Notes

*Project working understanding, recorded 2026-12-06, rewritten
2026-12-25 for the swisseph-wasm 1.1.0 upgrade (Stage 3) and updated
2026-12-25 for the swe3wasm 3.2.0 / Swiss Ephemeris 3.02.00 engine
(Stage 5b). This is a plain summary of the licences of the components
KundliVed uses, so the project stays honest and compliant. It is not
legal advice.*

## 1. The calculation engine shipped to visitors: swe3wasm / Swiss Ephemeris 3 — AGPL-3.0-or-later

- KundliVed's charts are calculated in the visitor's browser by
  `swe3wasm` **3.2.0** (vendored in `site/lib/swe3-3.2.0/`), the
  official JavaScript/WebAssembly build of **Swiss Ephemeris 3.02.00**
  (© Astrodienst AG, JPL DE441 basis, built-in ephemeris 1200–2400).
  (npm does not allow leading zeros, so swe3wasm 3.2.0 is the package
  containing Swiss Ephemeris 3.02.00.)
- Upstream: https://github.com/aloistr/swe3wasm at gitHead
  `00eaf64f349e76e74d49fb6abb88e730be440ffa`; npm integrity
  `sha512-B0ff43pAsL003eSABlfBtWk3JvjlHEEqv5b4RZgaYSOBVSdu+R4Qk8qOXdDchjvPoe8ynv7W9irkdgFHvG6/Mg==`
  (verified against the downloaded tarball on 2026-12-25). Swiss
  Ephemeris source: https://github.com/aloistr/swisseph3 (tag
  v3.02.00). The notice beside the shipped files,
  `site/lib/swe3-3.2.0/NOTICE.md`, records all of this.
- The licence is the Swiss Ephemeris dual licence, stated in the
  upstream `LICENSE` shipped at `site/lib/swe3-3.2.0/LICENSE`:
  **AGPL-3.0-or-later** (full text at
  `site/lib/swe3-3.2.0/AGPL-3.0.txt` and the repository root) or a
  paid Professional Licence.

  *History:* before Stage 5b the engine was swisseph-wasm 1.1.0
  (Swiss Ephemeris 2.10.03, © prolaxu wrapper) under the same dual
  licence; its one local modification (asteroid data file removed
  from the shipped data package, with the diet tooling in
  `tools/swisseph-diet/`) went away with that engine — the swe3wasm
  files ship byte-identical to the pristine npm package.

### The dual licence, stated plainly

Astrodienst offers the Swiss Ephemeris under two alternatives:

1. **AGPL-3.0-or-later** — free of charge, including for **commercial
   use**, provided the AGPL conditions are met (below). Commercial
   use as such is *not* what triggers a payment duty: charging money
   for a service built on AGPL code is permitted. What the AGPL does
   not permit is keeping the corresponding source closed.
2. **Swiss Ephemeris Professional Licence** (paid, from Astrodienst
   AG) — the route for **proprietary / closed-source** use, where the
   source of the combined work is not published under the AGPL.

KundliVed uses option 1. It would only need option 2 if it ever
wanted to ship a closed-source product containing the engine.

### What AGPL-3.0 requires of this website

Because the site sends the WASM binary to every visitor's browser,
that is distribution; and because visitors interact with the software
over a network, AGPL §13 applies as well. In plain terms:

- **The corresponding source code must be offered** to everyone who
  receives the binary or uses the site over the network.
  KundliVed's route: the public GitHub repository
  https://github.com/SUFISIR/kundlived contains the site and engine
  files together with their source, and the site footer carries a
  clickable **"Source code"** link to it (the Method → Licences panel
  links the same repository and the exact upstream revision). This
  duty stays discharged only while the repo remains public, the links
  stay live, and the published source matches the code that is
  running.
- **The licence text must be included** with the distribution. It is:
  upstream's dual-licence notice ships at
  `site/lib/swe3-3.2.0/LICENSE`, the full AGPL-3.0 text at
  `site/lib/swe3-3.2.0/AGPL-3.0.txt` and at the repository root.
- **Copyright and licence notices must be kept intact** — the notices
  in the bundled files (© Astrodienst AG for the Swiss Ephemeris) are
  not removed or altered; they are restated in
  `site/lib/swe3-3.2.0/NOTICE.md` and in the site's Licences panel.
- **Local modifications must be stated.** There are none: the shipped
  engine files are byte-identical to the pristine npm package
  `swe3wasm@3.2.0` (only `NOTICE.md` and `AGPL-3.0.txt` are added
  beside them). KundliVed's own adapter (`site/js/swe3-adapter.js`)
  maps the package API onto the site's existing call shapes and
  changes no ephemeris value.
- **No warranty.** The engine and the site are provided without
  warranty of any kind (AGPL §§15–17); the Licences panel says so.
- Anyone who receives the code may use, study, share and modify it —
  commercially or not — under the same AGPL-3.0-or-later terms.

## 2. The site's own code: AGPL-3.0

- KundliVed's own code — pages, styles, and the calculation/rendering
  code written for this site — is licensed **AGPL-3.0** (owner's
  design; full text in the root `LICENSE`).
- Site code and engine are therefore under the **same licence
  family**: AGPL-3.0 site code combined with an AGPL-3.0-or-later
  engine, the combination offered under AGPL-3.0-or-later terms.
  There is no licence conflict in shipping them together, and the
  single footer sentence covers both:

> "For study and guidance only. KundliVed is open source under
> AGPL-3.0 (calculation engine: Swiss Ephemeris, AGPL-3.0-or-later) —
> Source code: [link to the public GitHub repository] · Licences &
> Source."

## 3. PyJHora — offline reference only, not shipped

- **PyJHora 5.0.8.5** is the project's offline reference implementation:
  5.0.6 produced the frozen golden-chart values, and the reference
  numbers the browser engine is tested against were re-verified (Stage A
  Ashtakavarga pindas regenerated) under 5.0.8.5 (see `site/VERIFY.md`).
- It runs only on the project's own machines during development and
  QA. **No PyJHora code is sent to visitors' browsers**, so it is not
  part of the website's distribution. Its role is recorded here for
  completeness and for the transparency strip's "reference" credit.

## 4. vedaksha — benchmark only, NOT used in the site

- vedaksha (Business Source License, BSL) was used **only as a local
  cross-check in the December 2026 engine benchmark**; it is **not**
  part of the website and none of its code is shipped or planned to be
  shipped.

## 5. Three.js — 3D rendering only, MIT (2035 redesign)

- **Three.js 0.188.0** (vendored unmodified in `site/lib/three-0.188.0/`,
  MIT licence text shipped beside it) renders the decorative hero scene
  (`site/js/celestial.js`) and the results-dashboard 3D zodiac ring
  (`site/js/chart-3d.js`). It is lazy-loaded only when those views are
  shown and performs no calculation: dashboard marker angles are the
  engine's own sidereal longitudes, passed read-only from `app.js`.
- It is the **only new runtime dependency** of the 2035 redesign. No
  other library, framework or external origin was added (Google Fonts
  was already in use). MIT is compatible with the site's AGPL-3.0; the
  copyright/licence notice ships in `site/lib/three-0.188.0/LICENSE`
  and provenance/hashes in that directory's `README.md`.

## Summary

| Component | Licence | Shipped to visitors? | Source duty |
|---|---|---|---|
| KundliVed site code | AGPL-3.0 | Yes | Public GitHub repo, linked as "Source code" in the footer |
| swe3wasm 3.2.0 / Swiss Ephemeris 3.02.00 | AGPL-3.0-or-later (or Astrodienst Professional Licence for closed-source use); files in `site/lib/swe3-3.2.0/` | Yes (WASM binary) | Same public repo; licence texts + NOTICE.md beside the shipped files; upstream source linked |
| PyJHora 5.0.8.5 | Offline reference implementation | No | None for the website (not distributed) |
| vedaksha | BSL | No — local benchmark only | Not used in the site |
| Three.js 0.188.0 | MIT; files in `site/lib/three-0.188.0/` | Yes (lazy-loaded 3D rendering) | Licence text + provenance README beside the shipped files |

*Working understanding only. If KundliVed ever ships a closed-source
product containing the engine, or any other licence question becomes
material, get qualified advice before acting on this summary.*
