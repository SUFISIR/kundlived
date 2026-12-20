# KundliVed Auto-Update Review Queue

Items the auto-updater found but did NOT apply — owner decides. Interpretation,
new techniques, and any licence/privacy/transparency/limits change always land
here, as do calculation changes that could not be fully verified in-cycle.

## 2026-12-20

1. **PyJHora 5.0.6 → 5.0.8 calculation fixes** (source: PyPI PyJHora 5.0.8,
   "Changes since 5.0.6"). Relevant to site modules: Lagna added to
   ashtakavarga (site already shows Lagna BAV + SAV 337 — check for
   double-count before mirroring); `dosha._get_ganda_moola_results` fix;
   `strength.planet_aspect_relationship_table_pvr` fix (now matches JHora
   V8.0); chakra birth-star/Abhijit fix; Argala house-number one-off (PyJHora
   tab display); Prasna Lagna boundary one-off; Chathuraaseethi/Karana
   Chathuraaseethi and Rasi Bhukthi Vimshottari display-lord corrections;
   new Paapa/Dosha Samsyam matching feature (new content — owner decision).
   Why held: changelog alone cannot prove which of these the site already
   has right (site already diverges from known PyJHora 5.0.6 defects by
   design). Needs: source diff 5.0.6→5.0.8, oracle fixtures regenerated from
   a 5.0.8 venv, affected suites + full battery green, then apply as one
   verified change. Not applied blind.
2. **Swiss Ephemeris 2.10.04 / Swiss Ephemeris 3** (sources:
   github.com/aloistr/swisseph — 2.10.04 Nov 2026, last SE2; Delta T default
   model changed to Stephenson/Morrison/Hohenkerk 2016+2020; DE441 data;
   github.com/aloistr/swisseph3 — SE3, README 7 Dec 2026, built-in .se3
   1200–2400 CE). Site ships 2.10.03/DE431. Why held: engine + Delta T +
   ephemeris-basis change alters printed Chart Receipt conventions and every
   golden/benchmark value must be re-proven; SE3 is a new major version with
   AGPL/professional dual licensing. Owner decision + full re-verification
   project, never an auto-apply.
3. **swisseph-wasm 0.1.0 → 1.1.0** (source: github.com/prolaxu/swisseph-wasm,
   npm 1.1.0; still Swiss Ephemeris 2.10.03 inside). Why held: repo licence
   is now AGPL-3.0 while the site's vendored 0.1.0 is documented GPL-3.0 —
   licence changes never auto-apply; also API/packaging changed since 0.x
   (stable-API promise starts at 1.0.0), so adoption needs the full battery
   incl. browser e2e and a licence-text review by the owner.
