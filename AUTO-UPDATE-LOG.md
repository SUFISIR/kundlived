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
