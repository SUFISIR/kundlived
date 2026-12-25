# KundliVed — Licence Notes

*Project working understanding, recorded 2026-12-06 and rewritten
2026-12-25 for the swisseph-wasm 1.1.0 upgrade (Stage 3). This is a
plain summary of the licences of the components KundliVed uses, so the
project stays honest and compliant. It is not legal advice.*

## 1. The calculation engine shipped to visitors: swisseph-wasm / Swiss Ephemeris — AGPL-3.0-or-later

- KundliVed's charts are calculated in the visitor's browser by
  `swisseph-wasm` **1.1.0** (vendored in `site/lib/swisseph-1.1.0/`),
  a JavaScript/WebAssembly wrapper (© prolaxu) around the **Swiss
  Ephemeris 2.10.03** (© Astrodienst AG, JPL DE431 basis).
- Upstream: https://github.com/prolaxu/swisseph-wasm at gitHead
  `83d3d059930810c80c9e458652e1ae11086e6482`; npm integrity
  `sha512-ijprnOijzPsE0K72XNDC/yLYeLE1EuswWfwS5vms+alTMNsLgalwAQO23jrKNHn5awqgETYnvT+PU8O8CWY7Ng==`
  (verified against the downloaded tarball on 2026-12-25). The notice
  beside the shipped files, `site/lib/swisseph-1.1.0/NOTICE.md`,
  records all of this plus the one local modification (below).
- The licence is **AGPL-3.0-or-later**: the full GNU Affero General
  Public License v3 text ships at `site/lib/swisseph-1.1.0/LICENSE`
  and at the repository root (`LICENSE`). The wrapper's source header
  states `@license AGPL-3.0-or-later`.

  *Correction of the earlier record:* the previously vendored
  swisseph-wasm 0.1.0 carried a short licence stub claiming
  GPL-3.0-or-later (with an "additional terms" note saying commercial
  use required a commercial licence). That stub was wrong about the
  Swiss Ephemeris terms, and every "GPL-3.0 engine" string on the site
  inherited the error. Upstream 1.1.0 states the position correctly —
  AGPL-3.0-or-later or a Professional Licence — and the site copy was
  corrected to AGPL everywhere in the same change.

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
  the full AGPL-3.0 text ships at `site/lib/swisseph-1.1.0/LICENSE`
  and at the repository root.
- **Copyright and licence notices must be kept intact** — the notices
  in the bundled files (© prolaxu for the wrapper, © Astrodienst AG
  for the Swiss Ephemeris) are not removed or altered; they are
  restated in `site/lib/swisseph-1.1.0/NOTICE.md` and in the site's
  Licences panel.
- **Local modifications must be stated.** One modification is applied
  (2026-12-25, re-applied at the 1.1.0 upgrade): the Emscripten data
  package is repacked without `seas_18.se1`, the asteroid ephemeris
  file no KundliVed code path reads, and the `loadPackage` metadata
  in the glue is rewritten to match. The WASM binary and every kept
  data file are byte-identical to the pristine npm package; no
  calculation or ephemeris value changes. The tool
  (`tools/swisseph-diet/repack_data.py`), the pristine package
  (`tools/swisseph-package-orig/`) and the statement in `NOTICE.md`
  make the modification re-derivable and undoable.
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

## Summary

| Component | Licence | Shipped to visitors? | Source duty |
|---|---|---|---|
| KundliVed site code | AGPL-3.0 | Yes | Public GitHub repo, linked as "Source code" in the footer |
| swisseph-wasm 1.1.0 / Swiss Ephemeris 2.10.03 | AGPL-3.0-or-later (or Astrodienst Professional Licence for closed-source use); files in `site/lib/swisseph-1.1.0/` | Yes (WASM binary) | Same public repo; licence text + NOTICE.md beside the shipped files; upstream source linked at the exact revision |
| PyJHora 5.0.8.5 | Offline reference implementation | No | None for the website (not distributed) |
| vedaksha | BSL | No — local benchmark only | Not used in the site |

*Working understanding only. If KundliVed ever ships a closed-source
product containing the engine, or any other licence question becomes
material, get qualified advice before acting on this summary.*
