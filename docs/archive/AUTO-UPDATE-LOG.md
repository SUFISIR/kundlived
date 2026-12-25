# KundliVed Auto-Update Log

Watermark per cycle: date, trusted sources checked (with versions seen), findings, outcome.
Rule: primary-source calculation corrections may auto-apply ONLY with the full
verification battery 100% green; interpretation/licence/privacy/limits changes
never auto-apply (see AUTO-UPDATE-REVIEW-QUEUE.md).

## 2026-12-20 (first logged cycle)

Safety gate: working tree clean at 9ae562f — cycle ran.

Sources checked:
- PyJHora — PyPI latest **5.0.8** (site mirrors 5.0.6; local venv confirmed
  pyjhora 5.0.6, pyswisseph 2.10.3.2). PyPI changelog "Changes since 5.0.6":
  Lagna added to ashtakavarga; fix in `dosha._get_ganda_moola_results`;
  `house.planets_in_the_house` exclude_lagna default now True; fixed
  `strength.planet_aspect_relationship_table_pvr` (now matches JHora V8.0);
  new Paapa/Dosha Samsyam in match; chakra birth-star fix with Abhijit after
  Dhanishta; Chathuraaseethi sama / Karana Chathuraaseethi sama dasha display
  lords corrected; Rasi Bhukthi Vimshottari display corrected; Argala tab
  house numbers one-off fixed; Prasna Lagna boundary one-off fixed; yoga UI
  messages still inconsistent (author-declared OPEN, calculations correct).
- Swiss Ephemeris — **2.10.04** released Nov 2026 (last SE2 release; Delta T
  default now Stephenson/Morrison/Hohenkerk 2016 + 2020 addendum; Nov 2026
  .se1 files; DE441-based data since Apr 2026) and **Swiss Ephemeris 3**
  (github.com/aloistr/swisseph3, README last update 7 Dec 2026, 3.02.00
  mentioned; DE441, built-in .se3 ephemeris 1200–2400 CE, AGPL/professional
  dual licence). Site ships SE 2.10.03 / DE431 via swisseph-wasm 0.1.0.
- swisseph-wasm (prolaxu) — npm **1.1.0** (~3 days before this cycle; stable
  API since 1.0.0), still vendoring Swiss Ephemeris **2.10.03** per its
  README; repo licence now **AGPL-3.0** (site's vendored 0.1.0 is noted
  GPL-3.0 in site/VERIFY.md). Site vendors 0.1.0.
- kpastro — PyPI **0.1.5**. Site does not use kpastro (stated on the page);
  no changelog basis found to change the site's KP definitions.
- IANA tz database — latest **2026f** (27 Oct 2026; Cuba stays UTC-04;
  earlier 2026b–e: BC/Alberta/NWT/Manitoba permanent offsets). Site bundles
  no tzdata — offsets come from the visitor's browser Intl/ICU
  (`TZDB_SOURCE_LABEL` in site/js/tz.js), so there is nothing in-repo to
  update; no historical-offset change affecting the site's data.
- Classical-source errata — no primary/publisher-level errata for a text the
  site cites surfaced in this scan.

Outcome: **nothing auto-applied.** PyJHora 5.0.8 touches modules the site
mirrors (Ashtakavarga, Argala, Prasna, dosha, strength) but a changelog alone
cannot prove a faithful mirror — e.g. the site already shows a Lagna BAV row
with classical SAV total 337, so "Lagna added to ashtakavarga" may already be
correct here or may double-count if copied blindly; the Argala/Prasna items
are described as PyJHora UI/display fixes. Faithful adoption needs a source
diff 5.0.6→5.0.8, regenerated oracle fixtures from a 5.0.8 venv, and the full
battery — held in the review queue instead of applied unverified. Swiss
Ephemeris 2.10.04/SE3 and swisseph-wasm 1.x involve a Delta T model change,
DE431→DE441 data, a new major engine, and a GPL→AGPL licence change —
licence changes are never auto-applied. All items queued for the owner in
AUTO-UPDATE-REVIEW-QUEUE.md.

## 2026-12-24/25 — owner approved all 3 queued items ("Apply all 3"); applied in stages on main

1. **PyJHora 5.0.6 → 5.0.8.5 parity** (a00d4a49): source diff showed exactly one
   site-relevant calculation change — Lagna now included in trikona sodhana
   and as 8th sodhya-pinda row. BAV/SAV unchanged (337, no double-count).
   Oracle fixtures regenerated with a PyJHora 5.0.8.5 venv: only pinda arrays
   gained the Lagna entry; every other fixture 0 value diffs; golden 21/21.
   Ganda Moola and Paapa/Dosha Samsyam remain unbuilt new features (owner
   decision, still queued below). Other 5.0.8 fixes are absent features or
   already matched (Argala labels, pinda column order).
2. **Swiss Ephemeris 2.10.03/DE431 → SE3/DE441** (af8b60da API, ec982005
   browser): official bindings now exist, so no self-built WASM.
   API: pyswisseph → pyswisseph3 0.1.1 (SE 3.00.01). This also fixed a silent
   defect: the old API computed with Moshier (no .se1 files shipped).
   Browser: swisseph-wasm → official swe3wasm 3.2.0 (SE 3.02.00) behind an
   adapter; built-in ephemeris 1200–2400, no Moshier, Delta T
   Stephenson/Morrison/Hohenkerk 2016+2020. Benchmark 102 pass + 1 explicit
   skip (athens-1000, out of range), max diff 0.0164° (beijing-1200 Moon,
   Delta T model). Payload 2.62 MB → 5.54 MB raw / 4.59 MB brotli,
   lazy-loaded. Births outside 1200–2399 now refused with a stated reason.
3. **swisseph-wasm 0.1.0 → 1.1.0 + AGPL corrections** (079fa14e): applied
   first as its own stage (byte-identical engine, 47 ayanamsa modes, root
   LICENSE, NOTICE, source links, GPL→AGPL text corrections everywhere —
   the 0.1.0 GPL label was always wrong; SE is AGPL-or-professional), then
   superseded in the browser by swe3wasm in item 2. Licence posture final:
   site + engine AGPL-3.0-or-later, public repo, footer source link.

Also same night: hard-check bug fixes (623b111), daily-generation pipeline
deadlock fix + regeneration to 2026-12-25 (72a142e, 009ee238 — bot PR +
dispatched verify; ruleset bypass for Actions is rejected on personal
repos), design polish (665aa584). Full battery 37 suites green at each
stage; e2e 312.
