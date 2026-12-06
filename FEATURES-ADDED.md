# KundliVed — Features Added (Stages A–J + Owner Additions 1 & 2)

Build completed 2026-12-06. Every stage was committed and pushed to
`origin main` (Cloudflare Pages auto-deploys) only after its own verify
suite passed with all previous suites still green. Final regression:
**1,678 automated checks + 61 browser e2e checks, all passing**
(58 + 70 + 57 baseline; 56 A; 80 B; 17 C; 560 D; 17 E; 183 F; 165 G;
38 H; 55 I; 9 J; 4 BTR; 34 benchmark cases; 61 e2e).

## Per-stage summary

**A. Quick wins + Daily build-out** (`1202abd`) — Hora, Gauri
Choghadiya, Rahu Kaal/Gulika/Yamaganda (Trikalam), Tara Bala, Chandra
Bala, Bhadra (Vishti), Panchaka + Panchaka Rahitha, monthly
sunrise/sunset/moonrise table, Sankranti calendar, Prastara
Ashtakavarga + Sodhya Pinda, Muhurta Shuddhi filters (Addition 2.3),
profile pill + header relabel (Addition 1), "Show Math & Source"
toggles. Verified 56/56 vs PyJHora.

**B. Full vargas + Bhava Chalit** (`0760a99`) — D2–D45 (all 18 extra
factors, Traditional Parasara per PyJHora defaults), varga explorer,
KN Rao Bhava Chalit with the method declared. Verified 80/80.

**C. BNN + Midpoints + Synastry/Composite** (`d30dfa6`) — 4-pill system
switcher; Bhrigu Nandi Nadi clusters/degree order/slow-transit triggers
(data only, labelled modern Nadi revival); Ebertin midpoints (labelled
Western; harmonics = vargas note); Matching mode toggle with full
synastry (published orb table) + midpoint composite. Verified 17/17.

**D. Dasha pack + Jaimini + Bhanga** (`a24e1f5`) — Yogini, Chara
(KN Rao), Kalachakra (Raghavacharya), Sudarshana (BPHS Ch. 74), Argala
(BPHS Ch. 31), Karakamsha/UL line; Neecha Bhanga + Kemadruma
cancellation audit panel beside the doshas (Addition 2.1/2.2).
Verified 560/560 vs PyJHora exact JD bounds on 4 charts.

**E. KP deep** (`e36f833`) — Ruling Planets (7 roles), 4-tier
significators (kpastro published definitions), Khullar Cuspal
Interlinks (sub-sub lords + shared-SSL groups). Verified 17/17 by
independent recomputation (kpastro is not installed locally; the page
already states this).

**F. Varshaphal** (`8631ada`) — Solar-return chart, Muntha, Varshesha
(full Tajika Neelakanthi selection incl. Panchavargiya Bala), Mudda,
Tithi Pravesha. Verified 183/183 with 7 documented divergences, all
traced to PyJHora defects (below).

**G. Sky pack** (`d976cf4`) — Eclipse finder (Swiss search, verified
against NASA's Five Millennium Canon), solar + time upagrahas, special
lagnas, 24 sahams, combustion/yuddha deep data, Baladi/Jagradadi
avasthas, Prasna chart-of-the-moment (chart only, no-judgement note).
Verified 165/165.

**H. Lal Kitab** (`2f5bcbf`) — Fixed Aries-house chart, Pakka Ghar,
Soya Grah/Ghar, Andha/Ratandha teva patterns, six Rin indicators,
35-year cycle, upays as information only. Page declares the 1952 Urdu
edition and the "20th-century system — not classical BPHS" label.
Verified 38/38 against the printed tables (sourced from convergent
published summaries of the 1952 edition).

**I. Big visuals** (`53d9e31`) — Astrocartography in its own view
(ACG lines from Swiss equatorial coordinates; RA/Dec re-derived
independently and horizon altitudes brute-forced to ~0° in the suite);
Life Weather 1–5-year index with the exact formula printed and the
"KundliVed modern index — not a classical method" label.
Verified 55/55.

**J. Guides** (`0a59ed1`) — Palmistry self-reading guide (Samudrika;
explicitly not computable from birth data; no photo analysis; life
line ≠ lifespan) and Numerology (Moolank/Bhagyank/Lo Shu with the
arithmetic shown; labelled modern/Chinese, not classical Jyotish).
Verified 9/9 (arithmetic).

**Addition 2 completion** (`bdf2f64`) — BTR helper (±30-minute scan
marking D1/D9 Lagna, Moon-nakshatra and KP Asc sub-lord changes;
labelled a matching aid) and the mandatory 34-case benchmark suite,
published as a table on the Methodology page. **The benchmark caught
a real engine defect: birth seconds were dropped from the Julian Day
conversion (up to ~0.25° of Lagna) — fixed in `kundli.js` and
re-verified across every suite.**

## Defects found in the reference (PyJHora 5.0.6) — site follows the classical/docstring rule, each proven in its suite

1. `pancha_vargeeya_bala`: the Drekkana/Navamsa helpers return the
   dict instead of its values, so PyJHora's totals add the planet
   indices 0–6 in place of those two balas. Proven exactly:
   pyjhora = (kshetra + uchcha + hadda + index + index)/4.
2. `lord_of_the_year`: crashes (KeyError) when a Varshesha candidate
   is Rahu, and its bala tie-break returns a list index as the planet.
   Site divergences occur only on that bala path and are asserted so.
3. `mudda` seed: the code contradicts its own docstring (uses the
   lord ID as a list index). Site follows the docstring/classical
   progression; the two agree for Sun/Moon/Mars/Jupiter natal lords.
4. Night upagrahas: PyJHora bases night parts at the *next* sunrise
   with a float-hour "night length" of |sunset − next sunrise|
   (~15.5h for London in July vs the true 8.5h). Site uses the
   classical sunset-based division; the suite asserts the defining
   property (moments inside the actual birth night).
5. `panchaka_rahitha` wrapper adds +1 to the already 1-based tithi;
   site applies the classical formula to PyJHora's raw components.
6. `bhrigu_bindhu` internally uses the TRUE node while the site (and
   PyJHora's own chart default here) declares the mean node — a
   documented ~0.7° convention difference, not an error on either side.
7. PyJHora's `ascendant` errors outright on the Tromsø midnight-sun
   benchmark case (Swiss houses_ex at 69.6°N); grahas matched and the
   site computes that Lagna normally. Reported on the Methodology page.

## Skipped, with reasons

- **Lal Kitab Varshphal house-rotation grid** (120-year permutation):
  the full grid could not be verified against a citable source in
  this build — omitted rather than approximated (noted on the page).
- **Three of the nine Rin**: formulations in the commonly circulated
  1952 summaries conflict; only the six consistently sourced Rin are
  shown (noted on the page).
- **Mrityu and Apamrityu sahams**: excluded under the site's
  no-death-output rule (noted on the page).
- **Deeptadi avasthas**: not implemented; Baladi + Jagradadi are
  shown (the two verifiable state systems).
- **Muhurta** beyond the Shuddhi filters: still no full muhurta
  election engine (unchanged from the Phase-1 honest omission).

## Deviations from the wireframe / checklist (kept IDs & tests green)

- **Sunrise precision (Addition 2.4)**: the checklist asked for
  apparent sunrise (refraction + semi-diameter). PyJHora — the
  mandated oracle — uses disc-centre, no-refraction (its own
  docstring: "Sunrise when centre of disc is at horizon"), and every
  Stage A timing verifies to the minute against it. Parity with the
  oracle won; the convention is printed on the Daily and Method
  pages. High-latitude degradation is handled (null rise/set →
  on-page note, never NaN) and covered by the benchmark's Tromsø
  polar cases.
- **Guides placement**: Palmistry and Numerology live in the
  More/Guides (Method) view rather than separate top-level views;
  the nav gained only the Astrocartography item, preserving the
  existing view IDs and e2e structure.
- **System switcher**: implemented as a filter over the result
  sub-tab groups (KP routes to the KP group, BNN/Lal Kitab to the
  systems group) rather than a full Zone-B rebuild, so every
  existing element ID and passing structural test stayed intact.
- **KP-deep panels** sit inside the KP section (the KP pill's
  route), not the systems group, for the same reason.
