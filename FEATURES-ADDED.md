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

---

# Review Round 2 + Parchment & Kumkum theme (Dec 6, 2026)

External-review fix/enrichment round (19 items) plus the owner's new
"Parchment and kumkum" UI theme. All pre-existing suites stayed green;
new suites: verify-tz (17), verify-review2 (16), i18n-coverage (145);
e2e grew 61 → 106 checks.

Highlights:
- **Historical timezones (item 7)**: new `js/tz.js` derives the UTC
  offset for the exact birth date from the place's IANA zone (Intl
  fixed-point iteration) on every path — built-in list (all 95 places
  now carry `iana`), web geocoding, and all four forms. A 1943 India
  birth correctly computes at wartime UTC+6:30 (verified against
  Python zoneinfo + an e2e folio check). Manual coordinates keep the
  selected fixed offset, with the caveat printed in the form + Method.
- **D60 Shashtiamsa** was genuinely missing from the varga explorer —
  added (PyJHora method 1, counted from the sign), stageB 80 → 84.
- Matching: Partner A/B labels everywhere, one-line explanation per
  koota, explicit Nadi/Bhakoota cancellation flags (scores unchanged).
- Per-planet insight cards (dignity tables in the Math panel), dasha
  signification notes, Daily personal transit strip, Guides area with
  glossary + "read your chart in 5 steps", classical references in
  Method, empty-place form (no silent Hisar chart), astro empty state
  + drag-pan map, 1200×630 OG card, i18n sweep (145 keyed elements,
  17 documented allowlist, 0 uncovered).
- Already-correct items proven in e2e rather than changed: Daily
  auto-run on load, Sankranti year (dash existed only in pre-JS HTML;
  heading now hidden until filled), ayanamsa badge (already dynamic;
  now also updates on picker change before generation).
- **Theme**: `site/kundlived-theme.css` = owner's Parchment & Kumkum
  base (verbatim) + integration layer + the owner's legacy-alias
  snippet (verbatim, at the end of the file). Light/Dark/Auto toggle
  in the header (data-theme + localStorage, applied pre-paint).
  charts.js draws entirely from the --chart-* tokens; ACG map has
  light/dark planet palettes + --map-* tokens; print forces the light
  palette. sw.js cache bumped to kundlived-v3-parchment with the
  theme in precache; manifest colours → #FBF5E6.
- Consolidated theme spec applied: dark --chart-asc #E3B04B, quiet
  toggles extended to .lang-toggle/.theme-toggle/.result-tabs, 20px
  checkbox/radio bridge fix, min-width:0 guards, ACG light palette
  (#F3E9D0 bg / #E0D1AB grid / coast #E9DCB8·#BFAE82 + the spec's
  planet hues; dark = lightened variants), orrery + palm-diagram
  colours set to the spec hexes, renderAstro caption rebuilt with
  filter(Boolean).join(" · ").

## Addition 3 — Method view accordion
- #method rebuilt as an accordion (site CSS only, no Tailwind): 4
  summary cards jump + expand their section; search (auto-opens
  matches) + 6 category pills + "Showing X of Y topics" count +
  empty state with Reset; Expand/Collapse-all keyed to visible
  items; 10 items (calculation, transparency, accuracy, sandhi,
  benchmark with the FULL 34-row table + "34/34 Pass" badge,
  privacy, licences, learn, palmistry, numerology) with category
  badges, rotating chevrons, grid-rows 0fr→1fr animation,
  aria-expanded. All pre-existing element IDs preserved; #sec-…
  deep links switch to Method + open + scroll (router still ignores
  #chart=). Print: when Method is the active view it prints with all
  items force-open (#method:not(.tab-hidden) display block +
  .acc-body 1fr; folio prints from other views unchanged). Full
  Hindi chrome via i18n.

## Addition 4 — Mobile polish (chart view)
- ≤62rem: compact ~56px sticky header (logo + हिंदी toggle +
  hamburger only); the 5 view tabs live in a slide-down drawer
  (closes on selection / outside tap); the birth-profile pill moves
  into the page flow (prepended to <main>) and scrolls away;
  scroll-margin-top 68px mobile / 96px desktop.
- Folio actions become one compact nowrap scroll row; the system
  switcher becomes a "System:" <select> on mobile (pill row hidden,
  both directions synced); summary cards become a compact 2×2 grid.
  Desktop header/layout unchanged.

## Addition 5 — Footer cleanup
- Raw "github.com/SUFISIR/kundlived" URL text removed; footer now
  links the words "Licences & Source" to #sec-licences (deep link
  opens Method + the licences item). AGPL-3.0 / GPL-3.0 notice
  intact; the old "design v2+v3 merged" dev line is gone (asserted
  in e2e).

## Addition 6 — Tooling
- CI: .github/workflows/verify.yml runs the full Node battery +
  the CDP e2e (chrome-headless-shell from Chrome for Testing placed
  at the harness's expected path) on every push/PR to main; any
  suite failure fails the run.
- Lighthouse (mobile, local build): Performance 58 → 90,
  Accessibility 96 → 100. Fixes: --gold-as-text contrast (#7D550A
  for .logo span / h1 em / .coord-pill in light; dark keeps --gold),
  logo aria-label removed (label-content-name-mismatch). Remaining
  perf weight is the Swiss Ephemeris WASM payload; compression and
  cache headers are provided by Cloudflare Pages in production.
- Cloudflare Web Analytics beacon added verbatim before </body>
  (cookieless; aggregate counts only) + a matching EN+Hindi line in
  the Limits & Privacy accordion text. sw.js already ignores all
  cross-origin requests, so the beacon is never cached.

## Addition 7 — "Your Kundli in Plain Words"
- New first Core-tab section directly under the summary cards:
  js/plainreading.js generates 8 blocks (Rashi, Swabhav, Soch aur
  Mann, Kaam-Kaaj aur Paisa, Rishte aur Parivaar, Sehat — caution
  language only, Abhi ka Samay, Taqat/Dhyan) entirely from the
  chart's own facts — sign/house/lord/dignity/Shadbala/dasha —
  each with a "Why does it say this?" fact line. First-use glosses
  for technical terms; Sandhi honesty notes when Moon/Lagna sit
  within 1° of an edge; classical mantra/dana/vrat remedy line for
  the weakest graha; framing is classical-association only (no
  predictions or promises). Full EN + Hindi parity; re-renders on
  the language toggle. verify-plain.mjs: golden-chart facts, a
  3-chart difference test (Virgo/Jupiter, Sagittarius/Rahu,
  Cancer/Moon), banned promise-word scan in both languages.
- Note: Addition 7's placement supersedes Addition 4's
  chart-within-1.5-scrolls geometry; the e2e now asserts the
  reading starts within 1 viewport of the result opening and the
  chart follows it directly.

## Final counts for this round
- Node suites: verify 58, phase2 70, phase3-6 57, stageA 56,
  stageB 84, stageC 17, stageD 560, stageE 17, stageF 183,
  stageG 165, stageH 38, stageI 55, stageJ 9, benchmark 34,
  btr 4, tz 17, review2 16, plain 26, i18n-coverage 177.
- e2e-tabs: 133 checks, all passing (desktop + 360px + 390×844,
  light + dark, print, accordion, drawer, plain reading).

## Addition 8 — Three Lenses, One Kundli
- The Plain Words section is now the full Three Lenses reading:
  Hissa 1 Vedic (Addition 7, unchanged), Hissa 2 Lal Kitab in plain
  words (js/threelenses.js on the Stage H module: khana-by-khana
  lines, Pakka Ghar, Soya houses/planets with the aspect reason,
  Teva patterns, the 6 implemented Rin with plain meanings, the
  current 35-year cycle period, Moon Sandhi note; labelled
  "20th-century system — not classical BPHS"), Hissa 3 Numerology
  in plain words (Moolank + Bhagyank with sums printed, Lo Shu grid
  visual + present/missing meanings; labelled a modern system),
  Hissa 4 Teeno ka Sangam.
- Sangam hard rule: a convergence card exists ONLY when a graha's
  computed points span >= 2 lens families (Vedic Shadbala/dasha/
  dignity · Numerology Moolank/Bhagyank/Lo Shu dominant · LK
  pakka/exalted/cycle/soya); plus an honest period-difference card
  and missing-number cards only where a real computed pairing
  exists (missing 8 also pairs with the 10th-house Bhava Bala
  rank). Few matches -> few cards + a plain note. The graha-number
  mapping (1 Sun … 9 Mars) is printed in the Numerology Math line.
- Golden chart reproduces the owner's own convergences exactly:
  Mercury (strongest + Bhagyank 5 + LK khana 1/soya), Moon
  (weakest + Moolank 2 + khana 6), Jupiter (MD + Pakka Ghar 9),
  Mars (LK cycle + Lo Shu 9×3), plus the Guru–Shukra vs Mangal
  difference card. verify-sangam.mjs (21 checks) recomputes the
  card set independently from the raw modules and asserts
  equality on two charts; chart B shows no Mercury card.
- Lens switcher chips anchor the four hissas; print includes all
  four (same Core section). Full EN + Hindi parity.

## Post-round urgent fix (owner screenshot, live site)
- .ac-list (place autocomplete) was still hardcoded #171233 navy —
  re-skinned fully from theme tokens; checkboxes/radios hard-reset
  in the theme bridge (native appearance, 20px, accent) after the
  birth-time checkbox rendered as a black square on iOS; SW cache
  bumped to v4. e2e gained a computed-style navy sweep over the
  main views (zero old-navy backgrounds in light theme) and
  dropdown colour assertions in both themes at 390px.
- CI is green end-to-end (GitHub Actions run 47726795529): the
  oracle venv provisioning + whole-directory chrome-headless-shell
  copy (icudtl.dat) fixed the two environment failures.

## Collapsible reading cards (owner order)
- The Three Lenses reading blocks (Plain Words ×8, Lal Kitab,
  Numerology), the Sangam cards and the 10 per-planet insight cards
  now render as collapsible .rc-item cards: title row + chevron
  (CSS ::after, so heading text stays exact), body in a grid-rows
  0fr→1fr animation — the same technique/visual language as the
  Method accordion. Toggles are independent (one delegated listener);
  only the first Plain Words block (Rashi) starts open.
- Print forces every .rc-body fully open (chevrons hidden), so the
  PDF/report stays complete. SW cache bumped to
  kundlived-v5-collapsible-cards.
- e2e +10 checks (defaults, expand/collapse, independence, Hindi
  titles, print force-open, Sangam card set unchanged): 151/151.
  Full Node battery green, 0 failures in every suite.
- Caught in passing: `.map(blockHtml)` passed the array index as
  blockHtml's new `open` argument, opening every Lal Kitab /
  Numerology block — fixed with explicit arrow wrappers; the new
  default-collapsed e2e check is what caught it.

## Gemini-review fix round (owner order: "Fix everything")
Applied from the external Gemini deep review (gemini-review.md),
under the owner's standing rule — solid items applied, doubtful ones
skipped and reported. SW cache bumped to kundlived-v6-gemini-fixes.

1. **Multi-profile library** — new `js/profiles.js`: multiple named
   birth profiles in localStorage ONLY. The module has no network or
   DOM code at all (locked by tests/verify-profiles.mjs source scans:
   no fetch/XHR/sendBeacon/WebSocket). Header pill is now a switcher
   (select + Change); the form carries Save / Load / Rename / Delete
   with the privacy stated beside the controls; every successful
   generation becomes the active profile and is restored (form +
   regenerated chart) on the next visit; deleting the active profile
   falls back to the most recent remaining one; Matching Partner A/B
   can each be filled from a saved profile. New suite
   verify-profiles 31/31 (round-trips, persistence, corrupt-storage
   degradation, privacy scans, wiring locks) + e2e profile flows
   incl. a zero-network-request delta assertion for rename/delete.
2. **Hero slimmed** — lead cut to one promise line + one transparency
   line ("No sign-up · nothing stored · every setting printed on
   your chart — details in Method"), EN + Hindi; the form is the
   first substantial block (mobile already hid the lead/orrery).
3. **SEO pack** — robots.txt + sitemap.xml; canonical; JSON-LD
   WebApplication + FAQPage in the head; three static crawlable
   guide pages under site/guides/ (how-to-read-your-chart,
   what-is-sade-sati, why-numbers-differ) built from the site's own
   guide content in the Parchment theme, linked from the Guides view
   and the sitemap. No framework migration.
4. **"Why do other sites show different numbers?"** — new Method
   accordion item #sec-why-differ (EN + Hindi): ayanamsa variants,
   mean vs true node, sunrise conventions, and the Drik Panchang
   +0.17° lagna offset stated honestly; one-line link from the
   chart's transparency colophon. Accordion is now 11 items (e2e
   counts updated to match — content grew, no assertion weakened).
5. **Sunrise-convention line** on the Daily Hora/Choghadiya panel
   (EN + Hindi): printed panchangas use apparent (refraction-
   adjusted, upper-limb) sunrise; KundliVed prints PyJHora's
   disc-centre convention; a few minutes' difference is expected.
6. **Audit note reworded** as a "drift alarm" between two
   independent implementations of the same ephemeris (EN + Hindi);
   the on-device chart is always the one shown and the server only
   flags disagreement — never a second opinion on the astrology.
   The three states and the test-locked substrings ("may be
   asleep", "matched ✓", "real difference") are unchanged.
7. **Performance / low-end** — visible "Preparing the ephemeris…"
   status in the form (form fully typable meanwhile; clears when
   the engine is in, honest failure text if it cannot load);
   <link rel="preload"> for swisseph.wasm + swisseph.data. All
   first-party JS was already deferred ES modules. Initial payload
   (index.html + both CSS + all JS/JSON + ephemeris glue/WASM/data):
   3,484,459 → 3,519,285 bytes (+1.0%, the new features; the 2.79 MB
   ephemeris is unchanged and now preloaded). The guide pages
   (+17,218 bytes total) are separate documents, not app payload.
8. **Chart accessibility** — charts.js now builds a full text
   summary per chart (Lagna, Moon sign, every graha's sign + house
   in words, retrograde marked) used as the SVG's aria-label AND an
   in-SVG <desc>, plus a visually-hidden .chart-summary sibling;
   the main chart's SVG is aria-describedby-linked to its summary
   and to the graha table's caption (#grahaCaption). E2E asserts
   the labels on the main + varga charts.
9. **Plain-reading intro line** (EN + Hindi) above the Plain Words
   blocks: the blocks describe different facets of one chart and
   can pull in different directions — the tension is normal, and
   the last block (Taqat/Dhyan) shows where the chart balances.
   Block contents unchanged.
10. **Guides grouping** — Palmistry + Numerology now sit under a
    separated "Traditional Arts — separate from the calculated
    chart" heading (EN + Hindi) with their honest labels untouched;
    nothing moved domains, nothing deleted.

**Skipped, by the owner's standing rule (considered, not done):**
Lal Kitab 120-year grid (unverifiable against a citable source);
changing the sunrise convention itself (PyJHora parity — item 5
adds the explanation only); framework/SSR migration (item 3 is the
pragmatic substitute); additional languages (out of scope this
round); custom domain (owner's purchase decision).

**Final regression: Node battery 1,710 checks, 0 failed** (58 + 70
+ 57 + 56 + 84 + 17 + 560 + 17 + 183 + 165 + 38 + 55 + 9 + 34
benchmark + 4 BTR + 17 tz + 16 review2 + 26 plain + 21 sangam + 31
profiles + 192 i18n-coverage) **and e2e 175/175** (was 151; +24 new
checks, accordion counts updated 10 → 11 for the new Method item).

## Mega Round 1 — Phase 0 (Accuracy spine) + Phase L (Folio Pods)

**Phase 0.1 — Chart Receipt.** Every generated chart now carries a
receipt pod (result page + one line in the print footer + a block in
Copy Data): engine "Swiss Ephemeris 2.10.03 (swisseph-wasm 0.1.0)"
(read from the runtime, verified fallback), ephemeris basis **JPL
DE431** — verified from the shipped files (sepl_18/semo_18/seas_18 +
`de431.eph` strings in the wasm), *not* DE441: the Swiss DE441 move
does not apply to the shipped 2.10.03 build. Plus the Lahiri-variant
ayanamsa value used, node convention, house system, the ΔT model and
the ΔT value at birth (swe.deltat), the timezone actually applied
(IANA zone + offset, or the manual-offset wording), place + coordinates
as entered, and the Julian Day. EN + Hindi labels.

**Phase 0.2 — Golden dataset 34 → 103 cases, 103/103 pass**
(tolerance 0.02°, Lagna + 9 grahas; Moon nakshatra + tithi exact).
Composition, each case with a `source` string: 34 KundliVed wave-1
edge cases (incl. Hisar sunrise/sunset-exact), 40 chart inputs from
PyJHora 5.0.6's own test corpus (`book_chart_data.py` + `pvr_tests.py`
inline triples — labelled "JHora-agreement", never correctness proof),
29 wave-2 edge cases (Calcutta Time +5:53:20 in 1935, Bombay Time
+4:51 in 1952, wartime +6:30, LMT offsets, Rome on the 1582 Gregorian
cutover, years 1000 and 2300, Svalbard 78°N, McMurdo, the antimeridian,
UTC+14, a DST-gap birth, the 16:59:37 Moon-crossing second, the 2027
Luxor eclipse, Delhi sunrise/sunset-exact). Largest per-chart
difference 0.0051°, median 0.0034°. The Method page renders the full
table with a Source column and a dynamically built intro. Five
extreme-latitude cases (Tromsø ×2, Svalbard, McMurdo, Barrow) compare
grahas only because PyJHora's own ascendant errors there — documented
in the table's note. **Astro-Databank AA cases: not taken** —
astro.com is behind a bot-check from this environment, so provenance
could not be verified; zero unverified cases rather than many badly.
First-run diagnosis worth recording: 7 pre-1900/LMT cases failed at
0.02–0.1° because the *harness* rounded fractional tz offsets to whole
minutes (≈30 s of time ≈ 0.1° of Lagna) — not an engine bug; fixtures
now use the whole-minute offsets that are the site's actual input
contract, and the limitation is published on the accuracy page.

**Phase 0.3 — Oracle ladder in CI.** New rung between the agreement
benchmark and the browser suites: `tests/dump_tropical.mjs` (15
sampled golden charts, 1900–2050 + the golden control) →
`tests/oracle_ladder.py` (Skyfield reading JPL DE440 directly;
geometric barycentric vectors matching the site's TRUEPOS flags).
Convention finding: Skyfield's ecliptic frame is the *true* ecliptic;
subtracting IAU 2000B nutation in longitude yields the mean frame the
site prints. After that correction every planet agrees within
0.0011° (max: Mercury 0.00102°). **Documented divergence:** the Moon
before ~1945 — DE431 (site) vs DE440 (ladder) lunar generations differ
by ~9″ in the 1920s–40s and 25.4″ by 1900; JPL Horizons (DE441) sides
with DE440 to ~1″, so the site's DE431 Moon is the outlier there — a
real, published finding, not a pipeline bug. The ladder prints
pre-1945 Moon differences beyond tolerance as NOTEs and fails hard on
everything else; tolerances were not loosened. CI caches the DE440s
file (actions/cache, key skyfield-de440s-v1). **astronomy-engine
browser fence: SKIPPED** — a second 116 KB engine in the bundle is a
destabilisation risk; the Skyfield rung plus the PyJHora rung already
fence the browser engine from two independent directions.

**Phase 0.4/0.5 — Accuracy page + corrections log.** Two new static
guides in the existing guide style, each with a Hindi summary:
`guides/accuracy.html` (the honest promise, the four-rung ladder,
measured statistics, conventions, and Known Limitations: birth-time
error as the real ceiling, ΔT model uncertainty, tzdb pre-1970
disclaimer, **Calcutta Time (official to 1948) and Bombay Time (into
the 1950s) survivals tzdb does not model**, the whole-minute offset
limitation found this round, the DE431↔DE440 Moon divergence, the
~53 mas Swiss↔Horizons convention constant, and PyJHora's own seven
documented defects) and `guides/corrections.html` (first entries,
dated 2026-12-06 with before/after + guarding test: the birth-seconds
JD bug, the True Chitra cross-check false alarm, the manual-timezone
cross-check fall-back, the cross-check race). "Report a wrong number"
is a prefilled GitHub Issues link — no form backend, no user data
collected — linked from the footer, the Method guides list, the tools
menu and both new pages. Sitemap extended.

**Phase L — Folio Pods (Option A).** `css/tokens.css`: a hand-kept
3-layer token source (primitives → semantic aliases onto the live
theme variables → component tokens for pods/rail/tables/receipt/menu);
no build dependency. Result/Daily/Matching/Astrocartography panels
take the pod treatment (token surface, border, radius, shadow);
collapsible `.rc-item` cards unchanged. **Summary rail**: Lagna, Moon,
nakshatra, tithi, yoga, karana, running MD/AD, ayanamsa, node
convention and Sade Sati status — on desktop (≥1240px) it is a sticky
side column of the result grid; on phones it becomes a one-row swipe
strip of chips and is moved below the chart block in the DOM by JS
(`placeRail`, same matchMedia pattern as the profile pill), so the
plain-language reading keeps the first viewport. **Grouped header
tools menu** ("All tools" button, Lucide-style inline SVG, no CDN):
Kundli · Daily · Library · Method · More — every entry routes through
the existing tab router / deep links; nothing removed, `#chart=` links
untouched; icon-only under 700px (the labelled button overflowed the
360px header by 20px). **My Sky Today**: the Daily personal pod now
opens with a summary strip — running dasha, today's panchanga
highlights, and today's Saturn vs the natal Moon (Sade Sati / Dhaiya
status) — above the existing transit-vs-natal detail. **Print folio**:
folio header/footer with the one-line chart receipt, `@page` margins,
rail and tools menu suppressed, pods avoid page-break splits.

**Two app fixes the new e2e checks exposed:** (1) the on-load profile
restore no longer scrolls the page to the result (`computeFromForm`
gained an opts.scroll preference, consumed by renderAll) — a returning
visitor starts at the top; explicit generations still scroll.
(2) Fresh loads without a deep link set `history.scrollRestoration =
"manual"` + scrollTo(0,0); deep links keep default behaviour.

**Final regression: Node battery 1,787 checks, 0 failed** (58 + 70 +
57 + 56 + 84 + 17 + 560 + 17 + 183 + 165 + 38 + 55 + 9 + **103
benchmark** + 4 BTR + 17 tz + 16 review2 + 26 plain + 21 sangam + 31
profiles + **200 i18n-coverage**) **and e2e 180/180** (was 175; +5:
chart receipt, print-footer receipt line, summary rail, tools menu,
My Sky Today; benchmark counts 34 → 103 in two places). Oracle ladder
PASS locally and wired into CI. SW cache: `kundlived-v7-phase0-pods`
(+ tokens.css in the shell precache). Payload (all files under site/
excl. tests/, like-for-like vs 8750022): 3,763,301 → 3,841,447 bytes
(**+78,146, +2.1%**).

**Skipped / held, confirmed:** XALEN adoption (audit gate stays);
Lal Kitab 120-year grid (no citable primary formulation); framework
migration; new languages; Phase A/B/C feature builds (next rounds);
astronomy-engine browser fence (above); Astro-Databank cases
(unverifiable provenance from this environment). One known
intermittent e2e flake, pre-existing: the "zero network requests"
privacy check can catch the cloud cross-check fetch of a preceding
profile selection in the resource log (passed 4 of 5 local runs this
round; the check itself is unchanged).
