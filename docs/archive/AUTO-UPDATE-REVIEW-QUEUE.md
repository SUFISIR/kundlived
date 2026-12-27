# KundliVed Auto-Update Review Queue

Items the auto-updater found but did NOT apply — owner decides. Interpretation,
new techniques, and any licence/privacy/transparency/limits change always land
here, as do calculation changes that could not be fully verified in-cycle.

## Applied 2026-12-24/25 (owner approved all 3)

All three 2026-12-20 items are applied and live; see AUTO-UPDATE-LOG.md
2026-12-24/25 entry for commits and evidence:
1. PyJHora 5.0.8 parity — Lagna trikona/pinda only; fixtures regenerated
   under PyJHora 5.0.8.5, no other values moved.
2. Swiss Ephemeris 3 / DE441 — API pyswisseph3 (SE 3.00.01), browser
   swe3wasm 3.2.0 (SE 3.02.00). Version skew browser/API until pyswisseph3
   catches up; natal longitudes unaffected at printed precision.
3. swisseph-wasm 1.1.0 + AGPL text corrections — applied, then browser
   engine superseded by swe3wasm (item 2). AGPL posture final.

## Applied 2026-12-27 (auto-updater, full battery green)

- **pyswisseph3 catch-up** — done: 3.2.1 (SE 3.02.00) shipped on
  PyPI 18 Dec 2026; api/requirements.txt + lock bumped from 0.1.1,
  verify_api 41/41, full battery green. Browser/API skew closed.

## Still queued (owner decision)

- **Ganda Moola dosha** (PyJHora 5.0.8 fix exposed it): site has no Ganda
  Moola section. Adding it is a new feature; convention choice needed
  (panchanga nakshatra vs Moon longitude).
- **Paapa/Dosha Samsyam matching** (new in PyJHora 5.0.8): large composite
  with partly PyJHora-invented thresholds and a longevity component that
  conflicts with the site's no-longevity rule. Not built.
- **kpastro 0.4.0** (PyPI, 27 Dec 2026; was 0.1.5 at the Dec 20
  scan): site does not use kpastro — only its published 4-tier
  significator definitions are cited (kpdeep.js) and the page says
  kpastro was not available for cross-checking. The 0.4.0 release has
  no changelog on PyPI, so whether the cited definitions changed
  cannot be verified from a primary source. Owner decision: leave
  as-is, or have the definitions re-checked against 0.4.0 source.
