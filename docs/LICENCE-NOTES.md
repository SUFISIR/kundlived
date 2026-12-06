# KundliVed — Licence Notes (Phase 3)

*Project working understanding, recorded 2026-12-06. This is a plain summary
of the licences of the components KundliVed uses, so the project stays
honest and compliant. It is not legal advice.*

## 1. The calculation engine shipped to visitors: swisseph-wasm / Swiss Ephemeris — GPL-3.0

- KundliVed's charts are calculated in the visitor's browser by
  `swisseph-wasm` (vendored version 0.1.0, in `site/lib/swisseph/`), a
  JavaScript/WebAssembly wrapper around the **Swiss Ephemeris**.
- The licence file bundled with it — `site/lib/swisseph/LICENSE` — is the
  **GNU General Public License, Version 3, 29 June 2007**. Its header
  states the wrapper is provided under **GPL-3.0-or-later**
  (copyright (C) 2024 prolaxu, per that file).

### What GPL-3.0 requires of this website

Because the site sends the WASM binary to every visitor's browser, that
is distribution of the program. Under GPL-3.0 that means, in plain terms:

- **The corresponding source code must be available** to anyone who
  receives the binary — as a download or a written offer alongside it.
  KundliVed's route to meeting this is its public GitHub repository,
  which will contain the engine files together with their source, with
  the site's footer linking to that source (see §2 for the exact footer
  wording). *Status note (2026-12-06): the GitHub repo is not created
  yet — it is an owner account step in the project README — so this
  duty is planned-for, not yet discharged. The site should not be
  treated as licence-complete for public distribution until the repo is
  public and the footer link is live.*
- **The licence text must be included** with the distribution. It is:
  the full GPL-3.0 text ships in the repo at
  `site/lib/swisseph/LICENSE`.
- **Copyright and licence notices must be kept intact** — the notices in
  the bundled files are not removed or altered.
- Anyone who receives the code may use, study, share and modify it under
  the same GPL-3.0 terms.

### One extra note inside the bundled licence file — flagged, not hidden

The bundled `LICENSE` file also contains an "Additional Terms for Swiss
Ephemeris" section stating that the underlying Swiss Ephemeris is free
under the GPL for non-commercial use and that commercial use requires a
commercial licence from Astrodienst AG (Zollikon, Switzerland). This
reflects Astrodienst's well-known dual-licensing of the Swiss Ephemeris
(GPL **or** a paid professional licence). KundliVed's working position
is that it uses the Swiss Ephemeris **under the GPL option**, with the
source-availability duties above — and this note is recorded here so the
point is visible, not buried. If KundliVed ever takes revenue in a way
that makes this question material, the owner should get the position
checked before relying on it.

## 2. The site's own code: AGPL-3.0 (owner's design)

- The owner's approved design for KundliVed declares in its footer:
  *"KundliVed is open source under AGPL-3.0"* (see the design's
  `index.html` footer).
- So the project's own code — pages, styles, and the KundliVed
  calculation/rendering code written for this site — is licensed
  **AGPL-3.0**.

### The reconciled position (site code + engine together)

- Site code: **AGPL-3.0**. Engine (swisseph-wasm / Swiss Ephemeris):
  **GPL-3.0 (GPL-3.0-or-later per its licence file)**.
- These two licences are **compatible**: GPLv3 code may be combined into
  an AGPLv3 work — the GNU licence family expressly permits combining a
  GPL-3.0 work with an AGPL-3.0 work, with the AGPL terms applying to
  the combination. There is no licence conflict in shipping them
  together.
- AGPL-3.0 adds one duty beyond GPL-3.0 that matters for a website:
  people who use the software **over a network** must also be offered
  its source. Once created, the public GitHub repository satisfies
  source-availability for **both** the AGPL-3.0 site code and the
  GPL-3.0 engine, as long as the footer link to the source stays live
  and points at the code that is actually running. Until that repo
  exists (see the status note in §1), this is the project's intended
  and required route, not a completed step.
- For consistency, every page footer (and the design) should use the
  same single sentence:

> **Recommended footer line:**
> "For study and guidance only. KundliVed is open source under AGPL-3.0 (calculation engine: Swiss Ephemeris, GPL-3.0) — source code: [link to the public GitHub repository]."

## 3. PyJHora — offline reference only, not shipped

- **PyJHora 5.0.6** is the project's offline reference implementation:
  it produced the frozen golden-chart values and the reference numbers
  the browser engine is tested against (see `site/VERIFY.md`).
- It runs only on the project's own machines during development and QA.
  **No PyJHora code is sent to visitors' browsers**, so it is not part
  of the website's distribution. Its role is recorded here for
  completeness and for the transparency strip's "reference" credit.

## 4. vedaksha — benchmark only, NOT used in the site

- vedaksha (Business Source License, BSL) was used **only as a local
  cross-check in the December 2026 engine benchmark**; it is **not**
  part of the website and none of its code is shipped or planned to be
  shipped.

## Summary

| Component | Licence | Shipped to visitors? | Source duty |
|---|---|---|---|
| KundliVed site code | AGPL-3.0 (owner's design) | Yes | Public GitHub repo (to be created), linked in footer |
| swisseph-wasm / Swiss Ephemeris 0.1.0 | GPL-3.0-or-later (file: `site/lib/swisseph/LICENSE`) | Yes (WASM binary) | Same public repo (to be created); licence text already included at `site/lib/swisseph/LICENSE` |
| PyJHora 5.0.6 | Offline reference implementation | No | None for the website (not distributed) |
| vedaksha | BSL | No — local benchmark only | Not used in the site |

*Working understanding only. If the site's use becomes commercial in a
way that raises the Astrodienst note in §1, or any other licence
question, get qualified advice before acting on this summary.*
