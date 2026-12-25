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

---

## Mega Round 2 — Phase A unique-data engines + items 9–16 (2026-12-06)

New result tab **Deep Sky** (later folded into the Dasha Timeline tab by
the Folio redesign, item 11) with eight engines in `js/phasea.js`, all
verified by `tests/verify-phaseA.mjs` (326 checks) against fixtures from
`tests/gen_reference_phaseA.py` (pyswisseph with an independent driver +
PyJHora for Masa Pravesha) and NASA Five Millennium Canon literals:

1. **Gochar trigger dates** — degree-exact crossings of every natal
   point by every transiting graha (bisect on the site ephemeris;
   retrograde triple-passes shown; sample crossings vs fixture < 0.02 d).
2. **Lifetime eclipse hits** — birth→90, orb 3° declared on-page; the
   enumeration was verified row-for-row against NASA canon dates/types
   for 2024–2031 (37 eclipses) with Saros from the Swiss computation.
   FINDINGS during verification (test literals corrected, engine right):
   solar 2026-02-17 is Saros 121 (not 140); 2031-11-14 is Hybrid Saros
   143; a missed eclipse (2029-07-11 Partial, Saros 156) was added;
   lunar types 2030-06-15 Partial, 2030-12-09 Penumbral, 2031-06-05
   Penumbral follow the Swiss/Espenak computation.
3. **Ayanamsa explorer** — all 43 Swiss sidereal modes; values vs
   pyswisseph < 0.001°; J2000 anchors Lahiri 23.857 / KP 23.760 /
   Raman 22.411 / Fagan-Bradley 24.740; sign/nakshatra/dasha flips listed.
4. **Fixed stars** — Behenian 15 (Alkaid variant declared; Polaris is the
   other common variant), orb declared as our convention (mag < 1.5 →
   2°, else 1°; no classical orb exists). Spica/Regulus J2000 anchors ✓.
5. **Multi-dasha life map** — 7 lanes (Vimshottari, Yogini, Chara,
   Kalachakra, Narayana, Ashtottari, Sudarshana), birth→90; agreement
   bands (≥2 systems changing within a declared 183 days) labelled
   "KundliVed's own device — not a classical method".
6. **Stations / combustion / yuddha calendar + declinations** — per-year
   stations, combustion windows with the BPHS orb table printed
   (retrograde variants), yuddha pairs (winner = farther north in
   ecliptic latitude); true equatorial declinations with out-of-bounds
   flags vs the true obliquity. Fixture agreement: stations < 0.05 d,
   combustion edges < 0.1 d, declinations < 0.02°.
7. **Masa Pravesha** — monthly Tajika charts via PyJHora's convention
   (Sun at natal longitude + (month−1)·30°); Muntha = Lagna sign +
   completed years + month. FINDING (disclosed on-page): PyJHora's
   rasi_chart resolves the TRUE node; the site declares MEAN node —
   month 7's Rahu/Ketu signs legitimately differ; moments agree < 0.02 d
   and the node gap is < 2°.
8. **Sidereal ephemeris CSV download** (chosen year/ayanamsa, generated
   in-browser) + **lifetime Sade Sati timeline** (bisected Saturn
   ingresses; phases incl. Kantaka/Ashtama dhaiya).

**Item 9 — Auditable classical yogas.** `site/yogas.json` (13 rules) +
generic evaluator `js/yogas-eval.js`; the yoga display migrated to
expandable cards showing the rule text from the JSON, the chart facts
that satisfied it, and the classical source. Cancellations are
first-class (Kemadruma shows its bhanga evaluation; Gajakesari carries
the owner's `excludeCombustOrDebilitated` flag — on the golden chart the
flag does NOT fire: Jupiter is neither combust nor debilitated and the
Moon is not debilitated, so Gajakesari stands exactly as the legacy scan
found it). Migrated: 5 Mahapurusha, Gajakesari, Kemadruma, Amala, Vesi,
Vosi, Ubhayachara, Chandra-Mangala + new Budhaditya (absent on the
golden chart — Sun and Mercury in different signs). NOT migrated:
**Dhana combinations** — pairwise lordship logic (conjunctions,
exchanges, kendra/trikona placements of four house lords) that the
declarative schema cannot honestly express; it stays in the legacy
list, clearly separated on the page. Golden-chart invariant verified
(`tests/verify-yogas.mjs`, 32 checks): every migrated rule reproduces
the legacy scan's outcome; Ruchaka stands (Mars in Aries, 7th house).
NOTE: the owner's verbatim 8-rule JSON was not present in the workspace
(grep-verified); the starter ruleset was reconstructed faithfully from
his written spec (same rules, same flag name, BPHS attributions) —
flagged for his review.

**Item 10 — KP 249 sub-lord table.** `js/kp249.js` implements
`buildKP249Table()` with exact integer arc-second arithmetic
(nakshatra 48000″, sub width = Vimshottari years × 400″, split at 30°
sign boundaries): 243 unsplit subs + 6 genuine splits = **exactly 249
rows**, contiguous, 360°. (In Mrigashira, Chitra and Dhanishta a sub
edge lands exactly on the boundary, so those three add no split.)
Hard test (`tests/verify-kp249.mjs`, 74 checks): 249 rows + contiguity
+ full agreement with the existing KP module's sub-lords for the golden
chart's 12 Placidus cusps + 9 grahas, plus a 0.01° full-circle sweep.
Display added in the KP section: cusp and graha tables (longitude, Sign
Lord, Star Lord, Sub Lord, 249 row #), labelled as the reference table
applied to this chart. The owner's original function text was likewise
not in the workspace; the construction follows his written spec
(deterministic, Vimshottari proportions, sign-boundary splits) and the
hard tests pass as specified.

**Item 11 — "Astronomical Folio" shell.** Single-row sticky header,
exactly 56px: logo left; the 5 modules as a centre pill bar on desktop;
हिंदी toggle + one **Export ▾** dropdown on the right (Copy Data · Share
Link · Print / Save PDF · Theme · the grouped All-tools index). Mobile:
the 5 modules move to a **fixed bottom dock**; the hamburger **drawer
is removed**. The birth-profile bar is now a **profile card** in the
result flow (Name • Date • Time • Place • profile switcher • Edit Birth
Data • Delete) and also hosts the **Tradition Lens** — one dropdown
replacing the 4-pill system switcher (same filtering behaviour).
Result sub-tabs are now four, in one horizontally scrolling bar:
**Overview & Chart** (old Core) · **Dasha Timeline** (dasha pack +
Varshaphal + the Phase A engines) · **Yogas & Strengths** (old Vargas +
old Dosha + classical packs) · **Method & Audit** (sensitivity +
compare; transparency strip and Chart Receipt stay pinned in
Overview). KP remains reachable via the Tradition Lens. Overview gains
the **±30 min sensitivity slider** beside the chart (live preview of
Lagna/Moon/Sandhi, clearly labelled preview until Apply writes the
time into the form and regenerates). Dasha date ranges are
`white-space: nowrap` with a smaller step-down at ≤30rem. Method &
Guides accordion verified unchanged against the spec. Footer verified
(Licences & Source link, AGPL-3.0 / Swiss Ephemeris GPL-3.0 notices,
no raw GitHub URL text) and its top margin reduced. Zero-overlap e2e
assertions added at 360px and 390px (header = 56px single row, dock
clearance via body padding, tab bar scrolls without widening the page,
dasha dates single-line) — all pass.

**Item 12 — Local Profile Vault: already live (fix round), re-verified.**
Profiles suite (31) + the fix-1 e2e block (save/rename/delete, zero
network requests, active-profile fallback, revisit restore) all pass
unchanged; the new profile card keeps Delete explicit
(`#profileCardDeleteBtn`, same store path).

**Item 13 — Tap-to-inspect planets.** Planet glyphs in the D1/D9 main
chart carry focusable tap targets; tapping/Enter opens a compact card
(exact degree, nakshatra + pada, dignity from the same `dignityOf`
table as the insight cards, house lordships for the chart's Lagna) and
highlights the house cell; Esc closes. E2E: Mars on the golden chart →
Aries degree, own-sign dignity, rules Aries (house 7) + Scorpio
(house 2) for Libra Lagna. (The spec's parenthetical guessed
"Aries degree" — the data confirms it: golden Mars IS in Aries.)

**Item 14 — Live convention switcher in the chart toolbar.** Ayanamsa
(Lahiri · Raman · KP · True Chitra) and node mode (Mean · True) as
compact selects in the chart toolbar; changing either recalculates and
re-renders chart + tables + Chart Receipt in place, with the form
controls kept in sync (one state, two controls). E2E asserts the
receipt/colophon follows the switch both ways.

**Item 15 — Gochara overlay toggle.** "Show Live Transits" overlays
today's sidereal positions (from the Daily page's own `gocharToday` —
one source of truth; shifted into the chart's selected ayanamsa exactly
as the natal chart was) as a distinct green marker set on the natal D1,
with Sade Sati / Dhaiya badges computed from today's Saturn against the
natal Moon sign. Print states which mode was printed (print-only line).
E2E asserts the overlay's Saturn sign equals the Daily Gochar table's
Saturn sign for the same moment.

**Item 16 — Print/PDF stylesheet: verified + polished.** Print already
hid the header/nav/buttons and forced the light palette; added
explicit print hiding for the mobile dock, export menu, profile card,
planet-detail card and the sensitivity slider box, plus the
transit-mode print line. E2E print-emulation asserts header/dock/
profile card `display:none` and a white body under print media.

**Final regression: Node battery 2,242 checks, 0 failed** (58 + 70 +
57 + 56 + 84 + 17 + 560 + 17 + 183 + 165 + 38 + 55 + 9 + **103
benchmark** + 4 BTR + 17 tz + 16 review2 + 26 plain + 21 sangam + 31
profiles + 223 i18n-coverage + **326 phaseA + 74 kp249 + 32 yogas**)
**and e2e 198/198** (was 180; net +18 after replacing the drawer/pill/
sub-tab checks with dock/card/4-tab checks and adding the Round-2
block). Benchmark 103/103 unchanged. Oracle ladder PASS locally
(SKYFIELD_EPH pointed at the cached DE440s kernel; the documented
1900 Moon DE431-vs-DE440 note reproduced) and in CI.
SW cache: `kundlived-v8-phaseA-folio`. Payload (all files under site/
excl. tests/, like-for-like vs Round 1): 3,841,447 → 3,950,431 bytes
(**+108,984, +2.8%** — phasea.js, kp249.js, yogas-eval.js, yogas.json
plus app/index/CSS growth; no new WASM or data files).

---

## Batch 3 — Daily Muhurta, Deep Compatibility & Astrocartography (2026-12-06)

Owner's batch queue, Batch 3 of 3, on the verified Batch 2 base.
Final regression: **Node battery 2,645 checks, 0 failed** (Batch 2's
2,556 + verify-worker 46 → 48 + i18n-coverage 227 → 234 + the new
verify-batch3 suite, 80); **e2e 232/232** (was 222; +10 Batch 3
checks); benchmark 103/103; oracle ladder PASS locally (worst body
Mercury 0.00102°; the documented 1900 Moon DE431-vs-DE440 25.4″ note
reproduced). SW cache: `kundlived-v11-batch3` (the three new modules
added to the shell precache). Payload (site/ excl. tests/):
4,011,530 → 4,048,982 bytes (**+37,452, +0.9%**).

### 1. Live Panchanga + 30-day Muhurta scanner — DONE

**Abhijit Muhurta** (new `abhijitMuhurta` in dailyplus.js): the 8th
of the day's 15 muhurtas (one muhurta = day-length ÷ 15), centred
exactly on local midday; undefined on polar dates. It rides the
COMPUTE_DAILY bundle and renders as a row in the Daily Panchanga
table with the definition printed in the panel note. The suite
asserts centre == (sunrise + sunset)/2 and width == day-length/15
to 1e-9 on three place-days.

**Live remaining-time bars**: the Hora-now and Choghadiya-now cards
are now painted by one `paintNowCards()` from the last COMPUTE_DAILY
bundle (no new computation — the clock moving over the bundle's own
segments), each carrying a progress bar (role=progressbar) and a
"time left · ends HH:MM" line in EN/HI; a 60-second timer repaints
the three now-cards while the page sits open. The e2e pins the
Daily date to the place-local today (Hisar) before asserting the
bars, so the check is timezone-proof.

**SCAN_MUHURTA implemented** (new pure module `js/muhurta-scan.js`;
the Batch 1 stub is gone). The worker job loops the EXISTING
single-day functions (dailyPanchanga, dayTimings, bhadraWindows,
panchakaPeriod, taraBala, chandraBala) over 30 days from the Daily
form's date at the Daily location — it is a loop over the single-day
views, not a second implementation. Activities are DECLARED FILTER
PRESETS, printed in full in the panel's Math & Source note (the
note text is generated from the module's own MUHURTA_PRESETS, so
print and code cannot drift): segment filter for all presets =
daytime favourable Choghadiya overlapping neither Rahu Kaal nor
Bhadra (Business restricts segment names to Labha/Amrit/Shubha, as
the Shuddhi panel does); day filters — travel: Tara Bala favourable
+ Panchaka not running; business: Chandra Bala favourable; study:
Tara + Chandra; marriage: Tara + Chandra + Panchaka not running.
**Honesty rule kept**: the panel and results say "filter windows
only" in both languages; no day is ranked and none is called best
or auspicious (an e2e check asserts the wording). The scan requires
the active chart's birth Moon (nakshatra + sign) — with no chart it
refuses and says why, in EN/HI; it never invents a Moon.
Verification (verify-batch3): for the golden profile, Hisar, 30
days from 2026-12-07, all four presets — every day's pass flag and
window list equals an independent recomputation in the suite from
the single-day modules with the preset table restated; no listed
window touches Rahu Kaal or Bhadra; bad inputs throw cleanly; a
polar (Tromsø, June) span returns 30 unpassed polar rows.
verify-worker's old stub check was replaced (not weakened): the job
now returns results deep-equal to the direct module call.

### 2. Deep Compatibility — DONE

The pre-existing pieces were verified reachable and are surfaced in
the Milan result as before: saved-profile pickers on both forms,
Mangal Dosha with cancellations (in the deeper-comparison block),
and the Nadi/Bhakoota cancellation flags with reasons (matchFlags).
Added, both computed from the two charts the match already builds
(no new engine):

**Navamsa (D9) synastry** (new pure module `js/matchdeep.js`): for
each partner — D9 Lagna + its lord, Venus, Moon: D9 sign, house in
their own D9, house in the OTHER partner's D9, and the other's D9
grahas sharing that sign, as two factual tables; reading notes
follow, explicitly labelled as the classical tradition's. Suite:
golden hand expectations (D9 Lagna Aquarius, lord Saturn; Venus in
Libra D9 — own sign; Moon vargottama Virgo) plus every row
re-derived inline from the raw chart d9Sign data.

**Dasha-Sandhi overlap**: both partners' Mahadasha/Antardasha
change dates over the next 10 years (the charts' own preformatted
dates), with windows where BOTH change within 30 days flagged as a
"sandhi overlap — traditionally read as a sensitive transition
window", labelled a timing note, not a prediction. Suite: synthetic
trees prove the flag (10 days apart flagged; 40 days not; a 5-day
window flags nothing; the first MD start is not a change) and the
real pair proves the change lists are exactly the charts'
boundaries in the window (incl. the golden Jupiter Venus → Sun
change) and the flagged pairs equal a brute-force cross-product.

### 3. Clickable Astrocartography cities — DONE

New pure module `js/acg-near.js`: distances from a point to the
DRAWN line geometry — the pole-to-pole meridian segment for MC/IC
(when the perpendicular foot falls on the anti-meridian side, the
nearest segment point is a pole) and the rendered 2°-latitude
polyline for ASC/DSC (great-circle point-to-segment). UI: tapping
the map (a press that barely moves — drag-pan is untouched) sets an
inspected point with a marker, and a gazetteer picker (the same 95
places) sets it by city; the readout lists every line within
300 km, nearest first, with kind gloss (culminating / rising / …)
and the graha's traditional theme labelled as the tradition's
attribution; the view's "no place is lucky or unlucky" line is
repeated under the readout. Suite: a point on the Moon MC meridian
reports 0 km; a curve vertex reports 0 km; meridian distances match
a brute-force haversine minimisation over the meridian for all 9
grahas; ASC distance agrees with a finely (0.25°) re-derived true
curve within 6 km; Hisar–Delhi ≈ 158 km; antipodes = π·R; Ranchi
regression (Mercury DSC ≈ 25.9 km, Mars DSC ≈ 36.6 km); Hisar has
no line within 300 km for the golden chart. E2e: Ranchi pick lists
Mercury DSC + Mars DSC with the honesty line; a synthetic map tap
moves the readout to the tapped point.

**Placement note (judgment call, reported):** the scanner's start
date is the Daily form's selected date (which defaults to today),
so "the next 30 days" is counted from the day the user is looking
at — the results header states the span's basis (the birth Moon)
and the no-ranking rule in both languages.

---

## Batch 2 — Interactive Kundli Depth (2026-12-06)

Owner's batch queue, Batch 2 of 3, on the verified Batch 1 base.
Final regression: **Node battery 2,556 checks, 0 failed** (Batch 1's
2,382 + i18n-coverage 223 → 227 for the new keyed strings + the new
verify-batch2 suite, 170); **e2e 222/222** (was 207; +15 Batch 2
checks); benchmark 103/103; oracle ladder PASS locally (worst body
Mercury 0.00102°; the documented 1900 Moon DE431-vs-DE440 25.4″ note
reproduced). SW cache: `kundlived-v10-batch2-depth` (the three new
modules added to the shell precache). Payload (site/ excl. tests/):
3,982,622 → 4,011,530 bytes (**+28,908, +0.7%**).

### 1. Tap-to-Inspect + Drishti lines — DONE

New pure module `js/aspects.js` holds the owner's verified offset
table (7th for all; Mars +3/+7, Jupiter +4/+8, Saturn +2/+9) and the
declared node convention: **Rahu/Ketu are drawn with the 7th aspect
only** — printed in the chart panel's new aspect note and in the
node detail cards, since some traditions also give Rahu the 5th/9th
and the site does not mix rules silently. charts.js renders the
lines in all three styles (North/South/East): cell-centre to
cell-centre, dashed, in a per-graha colour, under the glyphs, with
the target house zones tinted (.asp-hl) — distinct from the green
gochara overlay glyphs, and e2e proves lines + overlay coexist.
Selection state lives in app.js (`state.selectedAbbr`): tapping a
planet re-renders with its lines, the Aspects seg toggle
(#aspectOn/#aspectOff, default on) hides/shows them without closing
the detail card, Esc clears both. The card gains a Drishti line
(houses + ordinals) from the same table the lines are drawn with.
Aspects are counted by whole-sign houses from the DISPLAYED chart's
Lagna, so D9 selections draw D9 aspects. verify-batch2 checks every
graha × every house against an independently written ordinal table
plus explicit wrap cases (Mars in 12 → 3/6/7; Saturn in 11 → 1/5/8;
Jupiter in 10 → 2/4/6); e2e asserts the golden chart's line targets
against hand-computed placements (Mars → signs 6/3/7, Jupiter →
0/2/4, Saturn → 5/1/8) in all three styles.

### 2. Dasha Tree + Jump to Date — DONE

The Vimshottari tree is now three levels: each Antardasha row has a
▸ toggle that expands its Pratyantardasha rows in place (one
COMPUTE_PRATYANTARS job call per AD, promise-cached per chart — no
new job type, no recomputation on re-expand). The running AD's row
auto-expands, as the old current-only slot did, and its rows also
fill the new Jump panel's today chain. New `js/dasha-tree.js`
(findActivePeriod / findActiveChain / localMidnightJd) implements
the stated boundary rule — **start ≤ date < end**, the engine's own
isCurrent convention — and a new panel at the top of the Dasha
Timeline tab (`#jumpSection`, added to the dasha tab group) carries
the date picker: the picked date is read as the start of that day
in the chart's timezone; jumping resolves the chain, switches to
Overview, opens the MD block, expands the AD's PD row, highlights
all three levels (.jump-hl) and scrolls to the block. Unit tests
probe exact period edges (jd == start → that period; jd == end →
the next; span ends → null) and the fixed date: **2026-12-06 →
Jupiter → Venus → Rahu**, the Pratyantar taken from the engine's
own pratyantarsOf rows (Jupiter–Venus itself is fixture-verified in
verify.mjs).

### 3. Shodashvarga Strength Matrix — DONE (Pushkara verified)

New panel under Yogas & Strengths (inside the Advanced section):
rows = Lagna + 9 grahas, columns = D1, D2, D3, D7, D9, D10, D12,
D30, D60, in a horizontally scrollable table. Cells come ONLY from
advanced.js's `vargasFull` — the same map the varga explorer
renders — and the unit suite asserts all 100 cells equal it.
Highlights (pure module `js/varga-matrix.js`): **Vargottama** (D1
sign = D9 sign; golden chart: Sun + Moon, cross-checked against
features.js vargottamaGrahas) and **Pushkara Navamsa**.
**Pushkara verification outcome:** the element table (fire padas
7 & 9, earth 3 & 5, air 6 & 8, water 1 & 3) was confirmed
pada-for-pada by four independent published sources before coding
(C. S. Patel's table via the Jataka Parijata tradition; Sithars
Astrology; LivePanditji; the IJATET survey of the 24 points) — no
conflict, so it shipped, with the table + sources printed in the
panel's Math note. **Pushkara Bhaga also shipped**: the
sign-specific Jataka Parijata Ch. 1 v. 58 list (Aries 21°, Taurus
14°, Gemini 18°, Cancer 8°, Leo 19°, Virgo 9°, Libra 24°, Scorpio
11°, Sagittarius 23°, Capricorn 14°, Aquarius 19°, Pisces 9°) is
published identically by two independent sources; a graha is
marked (● in its D9 cell) when its in-sign degree falls inside the
named degree. The Math note discloses that a simplified by-element
list (21/14/24/7) also circulates and differs. Golden-chart
expectations were hand-derived and are asserted in the suite: Sun
is Pushkara navamsa AND Bhaga; Jupiter Pushkara navamsa only; all
other points neither; published worked examples (Mars 12° Gemini
NOT Pushkara; Jupiter 21° Aries, Venus 14° Taurus, Mercury 18°10'
Gemini, Moon 7°15' Cancer ARE) are asserted as unit checks.

**Placement note (judgment call, reported):** the Jump-to-Date
panel sits at the top of the Dasha Timeline tab as specified; the
Vimshottari tree it drives remains in Overview (its Folio home),
so a jump switches to Overview, opens and highlights there. The
today chain is shown in the Jump panel itself.

---

## Batch 1 — Performance, Offline PWA & Themes (2026-12-06)

Owner's batch queue, Batch 1 of 3 (each batch starts only after the
previous verifies). Final regression: **Node battery 2,382 checks,
0 failed** (the Round-2 total 2,242 unchanged + verify-worker 46 +
verify-themes 94); **e2e 207/207**; benchmark 103/103 (also through
the worker path); oracle ladder PASS locally and in CI (worst body
Mercury 0.00102°; the 1900 Moon DE431-vs-DE440 25.4″ note reproduced).
SW cache: `kundlived-v9-worker-themes`. Payload (site/ excl. tests/):
3,950,431 → 3,982,622 bytes (**+32,191, +0.8%** — the three new
ephemeris modules ≈ 23 KB + theme CSS growth).

### 1. Web Worker — DONE

One job-runner module, two threads: `js/ephemeris-jobs.js` exports
`createJobRunner(engine)`; `js/ephemeris.worker.js` (module worker)
and the in-page fallback run the IDENTICAL code, so worker results
cannot drift from fallback results. Protocol is the owner's
`{id, type, payload}` → `{id, ok, result|error}`; the worker posts
`{type:"READY", ok}` after the engine initialises.
`js/ephemeris-client.js` exposes `ephem.call(type, payload)` +
`ephem.ready` + `ephem.mode` ("worker" | "local" | "starting",
mirrored to `window.kundliEphem` for tests). READY timeout 20 s,
per-call timeout 180 s; a failed worker call retries once in-page;
console notes only — no error UI ever. Job types cover every engine
computation: COMPUTE_CHART / _CORE / _PREVIEW, COMPUTE_DASHAS,
COMPUTE_DEEP, COMPUTE_PHASEA, COMPUTE_TRIGGERS, COMPUTE_SKYCAL,
COMPUTE_MASA, COMPUTE_EPHEMERIS_CSV, COMPUTE_VARSHAPHAL,
COMPUTE_SENSITIVITY, COMPUTE_BTR, COMPUTE_SADE_SATI,
COMPUTE_RULING, COMPUTE_PRATYANTARS, COMPUTE_GOCHAR, COMPUTE_DAILY,
COMPUTE_MONTHLY, COMPUTE_ACG, COMPUTE_LIFEWEATHER. SCAN_MUHURTA is
reserved in the protocol and returns a clean "not implemented yet —
arrives with Batch 3" error; unknown types likewise.
`buildVimshottari` / `shiftChart` / `applyAyanamsa` moved verbatim
from app.js into the jobs module (single implementation, both
threads). kundli.js gained a pure-JS `revjulCalc` (Richards'
algorithm) so date formatting needs no engine handle on the main
thread; parity vs swe.revjul asserted 1900–2100.
Honest split: in worker mode EVERY swisseph-wasm call happens in the
worker; the main thread only transforms plain data (pure modules —
features, kp249, yogas-eval, lalkitab, matching, plain reading,
charts, profiles, tz, places — were always pure and stay put).
Parity evidence: `tests/verify-worker.mjs` (46 checks) — COMPUTE_CHART
deep-equality vs direct module calls after structured clone, all 103
benchmark cases through the job path, bundle-shape assertions for
every fan-out job. The shape assertions caught two real bugs before
any user saw them: the Kalachakra bundle shape (job returns a plain
array; the renderer had been written against `.rows`) and a wrapped
COMPUTE_SKYCAL result.
Slider decision: the ±30 min sensitivity previews paint
SYNCHRONOUSLY from a per-generate cache — COMPUTE_SENSITIVITY also
returns 61 pre-computed previews (offsets −30…+30, same worker code,
parity-proven). A worker round-trip measured ~25 ms in-browser but
still lost immediate-read races and cannot paint synchronously;
running a second engine instance on the main thread was rejected
(double WASM memory, drift risk). Cache misses fall back to the
COMPUTE_PREVIEW job behind a latest-wins sequence guard.
Determinism fix the migration exposed: a generate still in flight
when the user navigates (e.g. opens Matching) no longer yanks the
view back on completion — renderAll switches views only when the
user is still where that generate started. The "Preparing the
ephemeris…" status behaviour is preserved (hidden once the runner
is ready; in local mode only after a probe job succeeds, else the
existing EN/HI failure text shows).

### 2. PWA — verified + strengthened (strategy untouched)

The v8 strategy is unchanged: network-first HTML/CSS/JS (200-check
before cache.put), cache-first for /lib/swisseph/, cross-origin
requests never intercepted, skipWaiting + clients.claim. Gaps fixed:
manifest gained `"id": "./"` and a maskable entry for icon-512 (the
icon is full-bleed — corners are the deep-space background colour —
so it is maskable-safe as shipped); the SHELL precache grew from 7
to 46 entries (every first-party JS module incl. the worker trio,
the js/*.json data files, yogas.json, all five guides, both icons —
each path existence-verified), so a cold offline load now serves
the whole app, not just the shell page. Registration stays clean;
the e2e asserts registration + manifest completeness and zero
failed requests.

### 3. Themes — 3 explicit modes + Auto

`data-theme` on <html>, chosen in the Export ▾ menu's existing Theme
control; cycle Auto → Paper → Light → Dark; persisted in
localStorage. **Paper** = the Parchment & Kumkum brand (default,
unchanged values). **Light** = clean slate (bg #F8FAFC, white cards,
slate text #0F172A, kumkum accent kept). **Dark** = deep observatory
(bg #0B0A14 family, surface #131122 — the owner's starter values,
adapted: kumkum brightens to #E0594F and gold to #F5B942 so the
brand survives). Auto follows the system as before. One migration:
pre-Batch-1 stored "light" meant parchment — the pre-paint script
rewrites it once to "paper" (flag `kv-theme-v2`) so existing users
keep the look they chose. Charts recolour through the existing
--chart-* tokens in every mode; print always renders the light
palette (asserted from every mode). `--chart-asc` deepened
#C8921B → #8A5F0E in the light themes (was 2.77:1 on white; the
print palette's gold, 5.7:1). `tests/verify-themes.mjs` (94 checks)
parses the shipped CSS and asserts WCAG ratios for all 5 effective
modes — text pairs ≥ 4.5:1, chart graphical pairs ≥ 3:1 — and the
e2e switches every mode at 390px asserting the 56px header and
zero horizontal overflow.

## Final QA, Layout & Regression Audit (2026-12-06, owner's checklist)

An independent audit round (separate CDP harness + hand-computed
spot-checks, on top of the shipped suites) over the whole app at
360/375/390px and desktop. Baseline was already green (Node 2,645 +
e2e 232/232 + benchmark 103/103 + oracle ladder PASS); the audit
found and fixed one real defect class, and verified the rest.

### ISSUE FOUND & FIXED — Hindi mode left dynamic UI in English

The i18n coverage sweep only ever swept static headings/labels, so
whole classes of user-visible strings rendered in English even in
Hindi mode, and the language toggle re-rendered only the main chart,
leaving the rest of a generated result (and all of Daily) in the
previous language. Fixes:

- **Daily render path (app.js)** — bilingual ternaries for the
  Panchanga table labels + sunrise note, Gochar headers +
  Retrograde/Direct, the personal transit strip (also fixes an
  English ordinal bug there: `${house}th` produced "1th/2th/3th";
  now `ordinalEn`), the Batch 3 now-cards (Hora/Choghadiya/Rahu Kaal
  incl. the polar note), Hora/Choghadiya/Trikalam tables, Tara Bala,
  Chandra Bala, Bhadra, Panchaka, Panchaka Rahitha, the Muhurta
  Shuddhi preset blocks, monthly/Sankranti/Grahan tables and the
  Prasna note. Moon transit themes gained a Hindi array
  (`MOON_TRANSIT_THEMES_HI` in daily.js).
- **Calculator result** — folio title, on-device badge + note, house
  convention line, the Sandhi boundary alert, "Running now" dasha
  line, and the whole Sade Sati block (incl. a Hindi map for the
  engine's closed set of phase names) are bilingual; the dosha
  verdict lines (Manglik/Kaal Sarp/Pitra headings + present/absent +
  cancellation verdicts) are bilingual.
- **Static blind spots keyed** — all 37 "Show Math & Source"
  summaries, the 4 "What does this mean?" explainer blocks
  (summary + paragraph), the Hora note, Bala prefill note, Shuddhi
  intro, Matching intro, manual-coordinates summary, the sensitivity
  slider's static labels, the 6 chart-toolbar setting-labels
  (Ayanamsa / Nodes / Live Transits / Aspects / SAV / Lunar Nodes)
  and the Matching "Mode:" label now carry data-i18n keys with Hindi
  strings in i18n.js.
- **Toggle completeness** — `applyLang()` now re-renders the full
  result via `renderAll(lastChart)` (reader's result tab and scroll
  position preserved, no auto-scroll), repaints the drift-alarm note
  from the stored comparison (`lastAudit`), and re-runs Daily when
  it has been rendered. A mid-session toggle no longer leaves a
  half-English page.
- **Guard strengthened** — `tests/i18n-coverage.mjs` now also sweeps
  `<summary>` and `.setting-label` elements (300 → 308 static
  elements, 285 keyed, 0 uncovered), so this class cannot regress
  silently again.

Residual (reported, not hidden): long-form generated prose stays
English in Hindi mode — dasha-notes.json classical themes, planet
insight-card prose, the dosha reason/definition texts from
features.js, "Show Math & Source" panel bodies (verbatim technical
source text — PyJHora identifiers and formulas, kept auditable on
purpose), chart aria-label summaries, and the Chart Receipt's
engineering lines (proper nouns/versions). Translating those is a
content project, not a label fix.

### Verified clean (no issues found)

- **Benchmark integrity** — 103/103 through the Web Worker job path
  (verify-worker), 0.02° tolerance, Moon nakshatra + tithi exact;
  oracle ladder PASS (the documented pre-1945 Moon DE431-vs-DE440
  NOTE stands, tolerances untouched).
- **Sandhi ±30 min slider** — dragged to −30/−17/0/+13/+30 on the
  golden chart: Lagna/Moon/warning update in ≤54 ms, Moon flips
  Virgo 29°42′ → Libra 0°16′ across the range, zero NaN/undefined
  anywhere in the result view.
- **Hand spot-checks** — Drishti sets worked by hand for the golden
  chart (Mars@7→{1,2,10}, Jupiter@3→{7,9,11}, Saturn@6→{3,8,12},
  Moon@12→{6}, Venus@9→{3}) match aspects.js exactly; Vargottama =
  {Sun, Moon}, Mars not; a second chart (1950 Delhi) resolves all 81
  AD midpoints to their own MD/AD and its first MD lord equals its
  Moon-nakshatra lord.
- **Layout** — header exactly 56px single-row at 360/375/390px on
  all five views; zero horizontal overflow everywhere (one 360px
  Daily reading of scrollWidth 362 was the device-metrics rounding
  of the emulated viewport itself — overflow 0); Mahadasha dates
  nowrap, single-line (9/9); gap above footer 24px; at full scroll
  the footer's bottom sits exactly at the mobile dock's top (0px
  clearance, by construction body padding-bottom 56px = dock 56px).
  (An early audit probe reported the footer "hidden" — that was a
  harness artifact: programmatic scrollTo clamps in headless-shell;
  wheel-scrolling to the true bottom shows the designed geometry.)
- **Controls & state** — every control in the owner's list is
  exercised by the e2e (232/232): Tradition Lens ×4, workspace tabs
  ×4, chart toggles, tap-to-inspect + Aspects + gochara overlay
  together, Daily now-bars + all 4 scanner presets, Compatibility
  deep panels, clickable ACG readout, Method search/pills/expand-all,
  theme cycle + print from every mode (white bg, header/dock hidden
  in print from Paper, Light and Dark alike).
- **Console / network / PWA** — independent capture across load,
  generation, all views and all 5 guide pages: zero JS exceptions,
  zero console.error, zero same-origin HTTP ≥400, zero same-origin
  failed fetches. The only failed requests were cross-origin and
  environment-caused (this sandbox's tunnel blocks Google Fonts,
  the Cloudflare beacon and the Render API — ERR_TUNNEL_CONNECTION_
  FAILED; the app absorbed the API failure with zero exceptions,
  exactly the designed "asleep is not an error" state). SW registers
  and activates; a cold offline reload boots the full app from
  cache. Footer carries AGPL-3.0 / Swiss Ephemeris GPL-3.0 with a
  clean "Licences & Source" link; no raw GitHub URL text and no
  SW-cache/debug strings are user-visible anywhere.

### Totals after fixes

Node battery **2,696 checks, 0 failed** (i18n-coverage grew
234 → 285 with the widened sweep); e2e **232/232**; benchmark
**103/103**; oracle ladder **PASS**. SW cache bumped to
`kundlived-v12-final-qa`.

## Phase B — Completeness Pack 1 (festivals, names, rashifal depth, learn library)

- **Festival / Vrat calendar (Daily view)** — new `js/festivals.js`
  behind the `COMPUTE_FESTIVALS` worker job. A browsable month grid +
  entry list for this year / next year, computed entirely from the
  site's own panchanga engine for the Daily location. Lunar months
  are built by splitting the year at Amavasya days and naming each
  amanta month by the sankranti inside it (a month with no ingress is
  Adhika Maas — 2026 correctly yields Adhika Jyeshtha, entry dated
  17 May). Recurring vrats: Ekadashi (arunodaya-or-sunrise rule, so a
  tithi that begins and ends between two sunrises is still listed —
  this catches Yogini Ekadashi 11 Jul 2026), Purnima, Amavasya,
  Pradosh (sunset Trayodashi), Sankashti (Krishna Chaturthi at
  moonrise, computed with the engine's own rise_trans), Sankranti.
  Named festivals are decided at their classical moments — pradosh
  (Diwali, Dhanteras, Holika Dahan), nishita/midnight (Janmashtami,
  Maha Shivaratri), madhyahna/midday (Ganesh Chaturthi, Ram Navami,
  Nag Panchami), aparahna/afternoon (Dussehra), sunrise (Raksha
  Bandhan, Guru Purnima, Karva Chauth, both Navratri starts, Hanuman
  Jayanti) — first matching day only, each entry printing its rule,
  its convention note where traditions differ, and a short original
  "traditional account" for the top festivals. **Verification
  sample (Hisar, 2026, cross-checked Dec 2026 against hindutone.com,
  navagraha.app, sanatans.in, devdarsha.com, templetimings.in):**
  Diwali 8 Nov, Dhanteras 6 Nov, Karva Chauth 29 Oct, Dussehra
  20 Oct, Sharad Navratri 11 Oct, Ganesh Chaturthi 14 Sep,
  Janmashtami 4 Sep, Maha Shivaratri 15 Feb, Raksha Bandhan 28 Aug,
  Guru Purnima 29 Jul — all match. **Two findings, printed on the
  entries rather than silently adjusted:** (1) Holika Dahan — the
  pradosh-Purnima rule gives 2 Mar (colours 3 Mar); calendars that
  additionally avoid Bhadra in the muhurta list 3 Mar / 4 Mar; both
  conventions are stated in the entry's note. (2) Ram Navami — the
  madhyahna rule gives 26 Mar; some calendars using the sunrise rule
  list 27 Mar; the entry carries the note.
- **Baby-name finder (Guides/Library)** — `js/names-data.js`: a
  **starter collection of 186 names**, searchable and filterable by
  pada syllable (all 108, grouped by nakshatra) and gender, each with
  a conservative meaning and an origin tag. **Provenance decision:**
  no openly-licensed dataset of Indian names WITH meanings could be
  verified (the MIT/BSD PyPI packages carry names only; the large
  name websites are unlicensed scraped compilations with mutually
  conflicting meanings), so the set was written for KundliVed from
  well-established Sanskrit glosses and is labelled on-page as a
  starter collection that grows by verified additions only. 76 of
  108 syllables have at least one name; the rest honestly return
  "no name in the starter collection yet" rather than padding.
- **Rashifal depth (Daily view)** — `js/rashifal-period.js` behind
  `COMPUTE_RASHIFAL`: Weekly / Monthly / Yearly readings for all 12
  Moon signs beside the existing Daily grid. Every card prints its
  transit facts (Saturn/Jupiter/Rahu/Ketu sign + house at period
  start, Sun's house, every slow-planet ingress with its bisected
  date, the Moon's houses for the week / its sign-change count for
  the month) and the text is assembled only from template themes
  keyed to those actual houses — the suite proves the facts equal an
  independent `transitRowsAt` recomputation and that all 12 texts
  are pairwise distinct for a fixed week, month and year.
- **Learn library +5 guides** — what-is-shadbala,
  reading-north-indian-chart, ayanamsa-why-lahiri, nakshatra-basics,
  vimshottari-dasha-basics: original pages in the existing guide
  template, EN with Hindi summaries, in the sitemap, the Guides
  list and the SW precache. Content stays inside what the site
  already computes and teaches.
- **Held for later Phase B packs (unchanged):** regional panchanga
  bundle (Phase D), per-event muhurta finder pages beyond the
  Batch-3 scanner, devotional lyrics library (copyright care),
  book-style report format.
- New suite `tests/verify-phaseB.mjs` (64 checks, wired into CI):
  the published 2026 festival dates above are locked as assertions,
  plus job parity for both new job types.

### Totals after Phase B Pack 1

Node battery **2,769 checks, 0 failed** (2,696 + verify-phaseB 64 +
i18n-coverage 285 → 294); e2e **238/238**; benchmark **103/103**;
oracle ladder **PASS** (worst body Mercury 0.00102°; the documented
1900 Moon DE431-vs-DE440 note reproduced). SW cache bumped to
`kundlived-v13-phaseB`.

## Mega Phase C — SEO scale: static data pages, feeds, static JSON API (2026-12-07)

New pipeline `tools/gen-pages/` (generate.mjs + lib.mjs + template.mjs):
everything is computed from the site's OWN engine modules (the same
code the app and the Node suites run — one source of truth) and the
output is COMMITTED into `site/`; generation runs in GitHub Actions
(`.github/workflows/generate-pages.yml`, Mondays 00:30 UTC + manual),
never inside the Cloudflare Pages build, so the Git-connected deploy
is untouched. The generator counts every file under `site/` and
fails above 19,000 (Pages free limit 20,000).

- **Static JSON API** — `/api/v1/panchanga/<city>/<date>.json`:
  rolling window (anchor −2d … +364d) × 26 cities (India's top 25
  panchanga cities from the gazetteer + Hisar) = 9,542 files, plus
  `festivals-2026.json` / `festivals-2027.json` (full computed years)
  and `index.json`, which prints the conventions (Lahiri, PyJHora
  sunrise, engine) — the transparency rule applies to the API too.
  Per-date files are immutable, so weekly runs only add/prune the
  rolled week.
- **Panchanga pages** — 26 city pages (today's full panchanga +
  the whole current month, day-by-day tithi/nakshatra/sunrise/
  sunset/Rahu Kaal) + hub. Each city's data is its own.
- **Festival pages** — year hubs for 2026 + 2027 (every entry),
  one page per named festival (~17/year: date, deciding rule,
  convention notes, katha), grouped vrat tables (Ekadashi, Purnima,
  Amavasya, Pradosh, Sankashti, Sankranti), and downloadable
  `festivals-<year>.ics` (RFC 5545, one VEVENT per entry).
- **Rashifal archive pages** — current weekly + monthly for all 12
  Moon signs (24 sign pages + 3 hubs), each printing the transit
  facts (slow-planet houses, dated ingresses) the text was built
  from — the Phase B COMPUTE_RASHIFAL output, verbatim.
- **Reference pages** — 27 nakshatra pages (span, Vimshottari lord,
  pada table with navamsa signs + name syllables from the engine's
  own functions, next Moon-transit dates computed for Delhi) and
  30 tithi pages (paksha, elongation span, karanas via karanaOf,
  next sunrise dates), each with a hub; plus a generated
  `/guides/` Learn index.
- **Sitemaps** — `sitemap.xml` stays a full urlset (existing checks
  read it) and now carries all generated URLs (170 total); per-family
  sitemaps (panchanga/calendar/rashifal/learn/app) + `sitemap-index.xml`
  added; robots.txt references both.
- **Sharing** — every generated page carries family OG tags (shared
  og-card) and a WhatsApp share link whose text IS the result
  (today's tithi/Rahu Kaal, the festival date, the rashifal's first
  line).

New suite `tests/verify-phaseC.mjs` (57 checks, wired into both
workflows): sampled API JSON deep-compared against live engine
output (3 cities × 3 dates), festival JSON byte-equal to a live
festivalCalendar run, ICS event count, rashifal pages carrying the
live period text + facts, sitemap crawl (every listed URL resolves
to a real file), and the 19,000-file budget.

### Totals after Phase C

Node battery **2,826 checks, 0 failed** (2,769 + verify-phaseC 57);
e2e **238/238**; benchmark **103/103**; oracle ladder **PASS**
(worst body Mercury 0.00102°; 1900 Moon note reproduced). Total
files under `site/`: **9,841** (Pages limit 20,000). No app code
changed, so the SW cache stays `kundlived-v13-phaseB`.

## Mega Phase D — Languages: Marathi + Tamil, dictionary-first (2026-12-07)

The i18n system grows from English + Hindi to a four-language registry
(`LANGS` / `STRINGS` in `js/i18n.js`): **en · hi · mr · ta**. The core
principle from the roadmap research holds: the computed vocabulary is
never machine-translated sentence-by-sentence — it comes from curated
per-language term dictionaries, and UI chrome is translated as strings
through the same architecture Hindi used.

- **Term dictionaries (per language, in `js/i18n.js`)** — 12 rashis,
  10 graha names (name-keyed), 27 nakshatras, 30 tithis, 27 yogas,
  11 karanas, 7 varas, 12 Gregorian months, both pakshas, 12
  traditional months (Marathi चैत्र…फाल्गुन; Tamil சித்திரை…பங்குனி)
  and the 15 festival names keyed by festival id. Sources: standard
  Marathi panchanga usage (Kalnirnay / Maharashtra panchanga
  convention; Marathi shares the Sanskrit technical vocabulary in
  Devanagari) and standard Tamil Panchangam usage (Tamil month, weekday
  and rashi names; established Tamil nakshatra spellings —
  அஸ்வினி, கார்த்திகை, மிருகசீரிஷம், திருவாதிரை, பூரட்டாதி…). Where a
  term has several established forms, the most common panchanga form
  is used; the Method view carries a language note saying exactly
  this and inviting corrections via the Report-a-wrong-number channel.
- **UI dictionaries** — MR and TA each carry the full key set of the
  Hindi dictionary (472 keys incl. the Phase D additions `langNote`,
  `langMenuLbl`, `methodLangNote`), verified at full parity by the new
  suite. Marathi reuses a Hindi string only where the Marathi is
  genuinely identical (99 of 472 — Sanskrit technical terms); Tamil
  shares none (different script).
- **Dynamic render paths** — all ~290 former `lang === "hi" ? … : …`
  sites in `app.js` now go through a four-way picker `tx(en, hi, mr,
  ta)` (Daily path, verdicts, alerts, summaries, toolbar, scanner,
  matching, ACG, Shuddhi cards, Prasna note, profile messages, theme
  label). Computed names localize through the term tables at render:
  panchanga tithi/yoga/karana/vara/paksha in the summary rail, stat
  cards, Copy Data block and the Daily table + personal strip;
  festival names in the calendar; Moon-transit themes in Daily
  (`MOON_TRANSIT_THEMES_MR/TA` in `daily.js`); the drift-alarm audit
  note in all four states (`reconcile.js` AUDIT_STRINGS mr/ta, locked
  substrings preserved); Sade Sati phase names and the scanner's
  activity labels per language.
- **Language menu** — the header button keeps its English ↔ हिंदी
  quick-toggle (e2e-locked behaviour); the Export ▾ menu gains a
  Language item with all four languages (endonym buttons), an
  active-state marker, and — for every non-English language — the
  honest note in that language: interface in your language, long
  explanations still in English. The choice persists on-device only
  (`kv-lang` in localStorage; restored on the next visit). Long-form
  prose (plain-reading blocks, dasha notes, Math panel bodies) remains
  English in mr/ta exactly as documented for Hindi — not silently
  expanded.
- **Fonts** — Noto Sans Tamil + Noto Serif Tamil join the existing
  Google Fonts pipeline and the `--font-body` / `--font-head` stacks
  (Devanagari Noto already covers Marathi). E2E asserts the Tamil
  stacks are the applied ones, the header stays 56px and there is no
  horizontal overflow in Tamil mode.
- **Coverage guard** — new suite `tests/verify-phaseD.mjs` (49 checks,
  wired into verify.yml): key parity for mr/ta against the Hindi
  reference set, every `data-i18n` key in index.html present in mr/ta,
  right-script guards (Tamil values carry Tamil script, Marathi
  Devanagari), term-table sizes + anchors, festival-id cross-check
  against `festivals.js`, audit-note and theme coverage, and a source
  guard against the retired HI-only name arrays (this guard caught a
  real leftover — `paintNamesControls` still referenced
  `NAKSHATRAS_HI` after the import cleanup — fixed to use `nakName()`).
  The four endonym buttons are allowlisted in `i18n-coverage` with the
  reason recorded (a language's name in its own script is identical in
  every UI language by design). E2E adds 6 Phase D checks (Marathi
  switch + dictionary tithi, Tamil switch + dictionary tithi, Tamil
  font stacks + 56px header, persistence across reload, back to
  English).
- **File budget** — zero new deployed files: all language data lives
  inside the existing `js/i18n.js` / `js/app.js` / `js/daily.js`;
  site total stays 9,842 files (limit 20,000). The Phase C generated
  static pages remain English-only (translating ~9,800 generated pages
  × 2 languages would break the file budget; noted honestly here).
  SW cache `kundlived-v14-phaseD`.

### Totals after Phase D

Node battery **2,875 checks, 0 failed** (2,826 + verify-phaseD 49);
e2e **244/244** (238 + 6 Phase D); benchmark **103/103**; oracle
ladder **PASS** (worst body Mercury 0.00102°; 1900 Moon 25.4″ note
reproduced). Files under `site/`: **9,842**.

## Mega Phase E — Strength: GeoNames gazetteer, WASM diet, robustness (2026-12-07)

- **GeoNames gazetteer** (`tools/gen-gazetteer/build_gazetteer.py` →
  `site/data/places/`, runtime `js/gazetteer.js`) — the 95-place
  curated list is now backed by a GeoNames-derived dataset
  (CC BY 4.0; attribution printed in the Method licences panel and
  carried in every shard header + `index.json`): **66,977 places,
  179,763 index rows, 654 prefix shards + index, 9,722,678 bytes
  total** (largest shard `sa.json` 382 KB), loaded on demand per
  two-letter name prefix and runtime-cached by the service worker —
  nothing is added to the shell precache, so boot weight is
  unchanged and a shard once fetched works offline. Scope, chosen
  deliberately and recorded here: India = populated places with
  population ≥ 1,000 (7,218) plus every administrative seat
  (PPLC/PPLA/PPLA2–5/PPLG) regardless of population → 7,250 rows;
  world = GeoNames cities500 with population ≥ 5,000 (63,075 rows).
  The remaining ~550k Indian GeoNames rows carry no population and
  are mostly duplicate-spelled hamlet names (~30 MB of shards) —
  they stay reachable through the existing Open-Meteo live search,
  which remains the fallback. Alternate names are indexed as extra
  rows (ASCII, length ≥ 4, ranked different-shard-first then by
  edit distance, cap 5) plus a hand-verified renames table, so
  Banaras→Varanasi, Bombay→Mumbai, Calcutta→Kolkata, Madras→Chennai,
  Poona→Pune, Baroda→Vadodara, Solapur→Sholapur, Panaji→Panjim,
  Peking→Beijing, Saigon→Ho Chi Minh City and ~30 more resolve.
  Search UX is the existing autocomplete: curated hits render
  instantly first, gazetteer hits append debounced (250 ms,
  token-guarded) labelled "· GeoNames"; picking one registers it in
  `places.js` (`registerPlace`) so the ordinary change flow — IANA
  zone from GeoNames, historical offset via `tz.js` — applies
  unchanged. **Curated entries always win**: `findPlace` checks the
  curated 95 before the registry (a suite plants an impostor Hisar
  and proves it cannot shadow the real one), and gazetteer hits
  duplicating a curated label are skipped. Curated-vs-GeoNames
  coordinate comparison (`tools/gen-gazetteer/curated-diff.txt`):
  **Solapur disagrees by 1.004° of longitude (curated 74.9064 vs
  GeoNames 75.9104 — the curated value looks like a digit
  transposition, but per the owner's rule the curated entry stands
  and the disagreement is reported, not silently fixed)**; Howrah
  0.055°, Dubai 0.128°, Singapore 0.062°, Dhaka 0.100° are
  city-centre definition differences. Kurukshetra is not in the
  dataset (GeoNames pop 0, not an admin seat) and stays covered by
  the curated list. Historical path re-verified end to end: the
  gazetteer's Hisar zone (Asia/Kolkata) through `tz.js` yields the
  wartime **+6:30** offset for a 1943 birth.
  Two wiring defects found and fixed on the way: the place input
  handler returned early when no curated place matched, so
  gazetteer (and, latently, the Open-Meteo) lookups never fired for
  gazetteer-only towns — the lookups now run before the curated
  branch; and the e2e caught that GeoNames' own spelling
  "Fatehābād" (diacritics) is what the dropdown shows.
- **WASM diet** (`tools/swisseph-diet/repack_data.py`; pristine
  package kept in `tools/swisseph-package-orig/`) — the shipped
  `swisseph.data` bundled `seas_18.se1`, the asteroid ephemeris
  (223,002 bytes). No code path computes an asteroid body (no
  asteroid number is ever passed to `swe_calc`), so the file was
  repacked out and the `loadPackage` metadata rewritten to match.
  The cut is kept only because the FULL battery + 103/103 benchmark
  + oracle ladder pass unchanged against the dieted bundle
  (`verify-phaseE` also guards the package metadata: no seas file,
  contiguous offsets, `remote_package_size` == shipped length).
  Initial payload, measured like-for-like against git HEAD
  (HTML+CSS+JS+WASM/data+SW/manifest+yogas+icons):
  **4,063,129 → 3,847,948 bytes (−215,181, −5.3%)** — the diet's
  −223,058, partly offset by +7,877 of new code (gazetteer module,
  wiring, attribution). No other cut was provably safe: the
  remaining `.se1` files (planets, Moon, fixed stars) are all read,
  and the JS/CSS is suite-covered as-is. The honest number is a
  small one; it is reported, not padded.
- **Robustness** — (a) the Chart Receipt's tzdb wording now comes
  from a single exported constant, `TZDB_SOURCE_LABEL` in
  `js/tz.js` (no version number is printed because browsers do not
  expose one; the label says exactly that — IANA tzdb via the
  visitor's Intl/ICU — and a suite guards against the literal
  creeping back into app.js); (b) e2e now sweeps the edge births —
  polar Tromsø at midsummer, year 1000, year 2300, antimeridian
  longitude 179.9 — each renders a chart with no NaN and no page
  errors (the engine's Moshier fallback covers the years the
  `.se1` files do not); (c) e2e re-verifies the Render API's
  oracle-only role with every onrender.com request rejected: the
  golden chart renders and the audit note shows the honest
  "unavailable — may be asleep" state.
- **Coverage guard** — new suite `tests/verify-phaseE.mjs`
  (31 checks, wired into verify.yml): shard/index integrity and
  CC BY 4.0 headers, search behaviour through the real
  `gazetteer.js` (renames, small-town + zone resolution, dedupe,
  nonsense → empty), the 1943-Hisar +6:30 path, curated-95
  integrity + registry precedence, the tzdb single-source guard,
  the diet package guards, and the SW guards (gazetteer.js in the
  shell, shards NOT precached). E2E adds 8 Phase E checks
  (gazetteer suggest/pick/generate, API-down, 4 edge births).
  SW cache `kundlived-v15-phaseE`. Site total **10,499 files**
  (limit 20,000) — the +655 are the gazetteer shards + index.

### Totals after Phase E

Node battery **2,906 checks, 0 failed** (2,875 + verify-phaseE 31);
e2e **252/252** (244 + 8 Phase E); benchmark **103/103** (through
the worker, against the dieted bundle); oracle ladder **PASS**
(worst body Mercury 0.00102° — identical to Phase D; 1900 Moon
25.4″ DE431-vs-DE440 note reproduced). Files under `site/`:
**10,499**.
Initial payload **3,847,948 bytes** (−5.3% vs Phase D).

**Phase E addendum (same round):** the owner's Google Search
Console verification meta tag was added to the homepage `<head>`
(homepage only, per Google's instructions), and the e2e API-down
check was made to poll for the settled chart+audit state after a
one-shot read raced a slow CI runner (assertion unchanged). The
meta tag adds 97 bytes: final initial payload **3,848,045 bytes**.

## SEO Foundation Round (2026-12-07) — clean routes, hreflang, hubs, audit fixes

Owner's three SEO specs + the SEO audit's top fixes, merged into one
round, plus Addition 2's acceptance gates. SW cache
`kundlived-v16-seo-foundation`.

- **Extensionless canonicals everywhere (audit finding 1).** The
  generator now writes every generated page as `<path>/index.html`
  and declares only extensionless URLs — canonical, OG, sitemap locs,
  crumbs and internal links — across the app, the 10 hand-written
  guides and all generator families. The app shell's guide links and
  the guides' own canonicals/internal links were rewritten to match.
  (One stale number also fixed on the way: the Method benchmark
  badge/summary still said "34" — it now reads **103/103 Pass** in
  the app and all four language dictionaries.)
- **Clean routes.** Pre-rendered static routes `/panchang`,
  `/compatibility`, `/astrocartography`, `/method`, `/hast-rekha`
  (plus the app at `/`), each with unique title/description, semantic
  `<h1>`, canonical + OG + Twitter tags, WebApplication JSON-LD
  (FAQPage on `/method` with the transparency/Sandhi/accuracy Q&As —
  the benchmark printed as 103 charts; Article on `/hast-rekha`).
  Each carries substantive content in the initial HTML and deep-links
  into the app section (`/#daily`, `/#matching`, `/#astro`,
  `/#method`); all old hash links keep working — the SPA is untouched.
- **/hi/ routes + hreflang.** Hindi equivalents of all six core
  routes (Hindi headings/chrome from the i18n dictionaries; the
  standing honesty note about long-form prose applies, and the note
  itself says Marathi/Tamil interfaces live inside the app). en/hi/
  x-default hreflang on every core route, reciprocally, and in the
  sitemap entries. mr/ta stay in-app only (file budget), as decided.
- **Micro-tool hubs** (pre-rendered, FAQPage/WebApplication schema,
  Related section on every one): `/ayanamsa-comparison` (the four
  ayanamsas computed for the generation date — Lahiri 24.2322° on
  2026-12-07 — with the Moon's sidereal position under each and
  `/?ayanamsa=<key>` preset links; the app now honours a standalone
  ayanamsa parameter), `/sandhi-calculator` (the ±30-minute checker),
  `/vargottama-checker` (D1=D9 + Pushkara → Shodashvarga matrix),
  `/sade-sati-2026-2027` (Saturn's sign runs by daily sampling —
  Pisces → Aries 2027-06-03 → Pisces 2027-10-20 — with every Moon
  sign's Sade Sati/Dhaiya windows), `/panchang-2026-2027` (year hub:
  Ekadashi/Purnima lists + all 9 eclipses of 2026–27 from the app's
  own eclipse search), `/rahu-kaal-today` (Rahu Kaal, Yamaganda and
  day Choghadiya for all 26 cities, regenerated daily).
- **Yoga pages.** `/yogas/gajakesari-yoga`, `/yogas/kemadruma-bhanga`,
  `/yogas/budhaditya-yoga`, `/yogas/pancha-mahapurusha` + `/yogas/`
  hub — rule text, cancellation/bhanga and sources taken from the
  auditable `yogas.json` data itself (nothing invented), Article +
  FAQ schema, "Check in Your Chart" into the calculator.
- **Landing pages.** `/kundli-matching` and `/free-kundli` —
  substantive explainers (36-point koota table, the full computation
  list, the transparency points) with FAQ schema and app deep-links.
- **City Panchanga pattern.** All 26 city pages retitled to
  "Today Panchang & Rahu Kaal — <City>" (title + H1), canonical/OG
  already extensionless via the generator change.
- **Rashifal natural dates.** Titles/descriptions/H1s now read
  "7–13 December 2026" / "December 2026" instead of ISO ranges.
- **Festival pages deepened.** Each named-festival page now carries
  the day's computed Delhi timings (sunrise/sunset, Rahu Kaal,
  Abhijit), the deciding tithi's start–end window (bisected from the
  Moon–Sun elongation with the raw Swiss functions — e.g. Amavasya
  for Diwali 2026 runs 8 Nov 11:28 → 9 Nov 12:32 IST), an FAQ block
  with FAQPage schema, an Event description, and cross-year links
  that are only emitted when the other year's page actually exists
  (a generator bug the new crawl caught: slugs can differ by year).
- **Related Tools & Guides.** Every generated page (all families)
  and every hand-written guide now ends with the section — 4
  descriptive links, no "click here".
- **CWV / lazy ephemeris.** The two `<link rel="preload">` tags for
  swisseph.wasm/.data are gone; the ephemeris worker now starts
  lazily — after first paint (load + requestIdleCallback) or on
  first interaction, and immediately on any explicit ephem.call().
  Text, headings and the form render from the initial HTML exactly
  as before; behaviour after boot is unchanged (the e2e proves the
  daily render and worker mode still arrive, and the golden chart
  still computes through the worker).
- **IndexNow.** Key `43efb4672af23d23490bd220b710ee38` deployed at
  `/43efb4672af23d23490bd220b710ee38.txt` containing exactly the key
  (the generator writes it from `tools/gen-pages/indexnow-key.txt`).
  The generation workflow — now **daily** (00:30 UTC), since the
  Rahu Kaal page and API window are date-anchored — submits the
  changed URLs after each regeneration commit via
  `tools/gen-pages/indexnow.mjs`. IndexNow covers Bing, DuckDuckGo,
  Yandex, Naver and Seznam — **Google does not participate**. The
  owner's manual one-line curl is in `INDEXNOW.md` at the repo root.
- **Housekeeping.** `site/tests/browser-check.html` moved out of the
  deployed tree to repo-root `browser-check.html`; the e2e harness
  serves it under its old URL from the new location, so the module
  checks run unchanged while the page is never published. robots.txt
  now lists the sitemap index first. The duplicate flat
  `sitemap.xml` is KEPT deliberately: the owner was instructed to
  submit it to Search Console, and it is generated from the same
  single URL list as the index + family sitemaps, so the two cannot
  drift (audit called the duplication harmless-but-redundant; the
  owner's spec asks for a complete sitemap.xml — both are satisfied
  by generating both from one source).
- **Solapur correction (Addition, owner-confirmed).** Curated
  longitude 74.9064 → **75.9064** in `places.js` (a digit slip the
  Phase E GeoNames comparison flagged at 1.004°). Latitude 17.6599
  kept: GeoNames' city record is 17.6715 — a 0.0116° city-centre
  definition difference, reported rather than changed. Public
  Corrections log entry 5 (guides/corrections) records before/after
  + reason; `tools/gen-gazetteer/curated-diff.txt` now marks the
  disagreement RESOLVED (4 open remain). No golden test used the
  wrong longitude — verify-phaseE passes unchanged.
- **Verification.** New suite `verify-seo` (152 checks, wired into
  CI): the priority-route audit gate (below), a full-tree crawl
  (extensionless canonicals, parseable JSON-LD, zero broken internal
  links), sitemap resolution, and the IndexNow key checks.
  verify-phaseC/phaseB assertions were updated to the new URL scheme
  (same values asserted; paths/canonicals in the new form), and
  three e2e assertions likewise (guide links in the new form).

### Priority-route audit gate (Addition 2, criterion 1)

| Route | 200 | Unique title | Meta desc | Ext-less canonical | 1× H1 | Hreflang reciprocal | JSON-LD | No noindex |
|---|---|---|---|---|---|---|---|---|
| `/` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | WebApplication + FAQPage | ✓ |
| `/method` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | WebApplication + FAQPage | ✓ |
| `/panchang` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | WebApplication | ✓ |
| `/compatibility` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | WebApplication | ✓ |
| `/hi/` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | WebApplication | ✓ |
| `/hi/method` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | WebApplication + FAQPage | ✓ |
| `/hi/panchang` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | WebApplication | ✓ |
| `/hi/compatibility` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | WebApplication | ✓ |

robots.txt: `Allow: /`, no Disallow anywhere, sitemap index named.

### Totals after the SEO Foundation round

Node battery **3,062 checks, 0 failed** (2,906 + verify-seo 154 +
verify-phaseC 57 → 59); benchmark **103/103**; oracle ladder
**PASS** (1900 Moon 25.4″ note reproduced); e2e **258/258**
(252 + 6 new SEO checks, 3 assertions updated to the extensionless
scheme). Sitemap: **194 URLs** (170 + 25 new − 1 test page).
Files under `site/`: **10,525** (limit 20,000). Payload note: the
homepage no longer preloads ~2.5 MB of ephemeris on first paint;
the app payload itself is otherwise unchanged in size.

**Post-push live-verification correction (same round):** fetching
the deployed routes showed Cloudflare Pages serves a directory
page at its *trailing-slash* URL with a 200 (`/method/`), while the
slash-less form 308-redirects to it (`/method` → `/method/`). The
first commit of this round declared slash-less canonicals — the
same class of redirect-canonical defect as audit finding 1, caught
by live verification rather than by the local suites (the local
test server resolves both forms). All generated canonicals, OG
URLs, sitemap locs, hreflang hrefs, crumbs and internal links to
generated pages now use the trailing-slash form that Pages serves
with a 200; file-backed pages (the guides) keep their extensionless
form, which Pages also serves with a 200. verify-seo's gate now
asserts the canonical in the served (slashed) form.
A second live-verification catch in the same round: on regeneration
the sitemap briefly carried 216 locs — the previous run's
slash-less route URLs survived in the "kept" set beside their
slashed generated twins. The kept-set is now normalised to the
served form *before* dedupe, the sitemap is back to exactly 194
unique URLs, and verify-seo asserts loc uniqueness + the absence
of slash-less directory locs.

## Phase B — Completeness Pack 2 (final mega-roadmap pack)

### 1. Regional panchanga bundle — DONE
The Daily view gains two convention selectors, both threaded through
the worker jobs (COMPUTE_DAILY / COMPUTE_MONTHLY / COMPUTE_FESTIVALS /
SCAN_MUHURTA) as optional payload fields with the historical defaults,
so every pre-existing caller and the worker-parity suite are
untouched:

- **Sunrise convention.** "disc" = the site's PyJHora convention
  (Swiss rise_trans flags with disc-centre + no-refraction bits) —
  unchanged default, and still the convention the birth chart uses.
  "limb" = the printed-panchanga convention (upper limb + refraction;
  the same base flags minus the 512|256 bits). Measured difference on
  sampled places/dates: the printed sunrise is 3.5–7.3 minutes
  EARLIER and the sunset later (Delhi 4.47, Hisar 4.43, Sydney 4.81,
  Quito 3.52, London 7.15 min) — the "~4–5 min" the site already
  explained, now selectable. verify-phaseB2 asserts the 3–8 min band
  and direction on 6 samples and job parity for both modes. The
  convention in use is printed with the panchanga (4 languages), and
  the Daily form's sunrise note now describes the selector (EN + HI +
  MR + TA). Scope honesty: the Moon's rise/set keep the disc-centre
  convention in BOTH modes, because the verified Sankashti Chaturthi
  dates hang on the moonrise flags; the monthly table's Math note
  says exactly this.
- **Month naming.** Amanta (default, unchanged) vs Purnimanta,
  switchable for the calendar/festival views. Purnimanta tags are
  derived from the same tithi data — Shukla-paksha day keeps its
  amanta month name; Krishna-paksha day takes the following span's
  name — and the rule is printed in the festival Math note. Festival
  DATES never move (deciding rules stay amanta-based, as coded);
  only printed month names change. Amavasya keeps the same name in
  both reckonings, each with its own printed rule text. Adhika Maas
  opens on its amanta span start in amanta mode and on the day after
  the closing Purnima in purnimanta mode. verify-phaseB2 samples:
  amanta "Ashwin Krishna Ekadashi" ↔ purnimanta "Kartik Krishna
  Ekadashi"; Shukla Ekadashi and Purnima names identical; festival
  date sets identical; Adhika Jyeshtha present in both.
- Chart computation is never affected by either selector — display
  conventions for the Daily view only.

**Found, deliberately NOT fixed (reported):** the moonrise base bits
differ between modules — festivals.js uses 32768|512|256 while
dailyplus.js uses 128|512|256, an ~11-minute difference on Delhi's
2026-12-07 moonrise (05:30 vs 05:19). Neither side was changed:
the festival side's Sankashti dates are externally verified, and
re-basing either module is a separate, verified change of its own.

**Held from this item:** traditions whose rules cannot be derived
from our own engine data — e.g. the Tamil Vakya panchangam (a
separate traditional computation, not a flag variant of the Drik
engine) and any almanac's proprietary ayanamsa. Unlock: a verifiable
primary formulation computable from engine data.

### 2. Per-event muhurta finder pages — DONE for the 4 declared events; HELD for 3 named events
The Batch-3 scanner declares exactly four presets (marriage,
business, travel, study). All four now have crawlable pages —
/muhurta/ hub + /muhurta/marriage/, /muhurta/business-start/,
/muhurta/travel/, /muhurta/study/ — each printing the preset's
rule-set verbatim, the next 90 days of filter windows for Delhi,
Mumbai, Chennai, Kolkata and Bengaluru, and a deep link into the app
scanner (/?muhurta=<activity>#daily, applied to the scan form on
boot). To compute them, the scanner gained an explicit chart-free
mode (natalNakIdx AND natalMoonSign both null; exactly one null
still throws): the personal filters (Tara Bala, Chandra Bala) are
NOT applied, the result says personalApplied: false, and every page
prints that disclosure in English AND Hindi next to the "filter
windows only, never a best-day verdict" wording. Each city section
embeds a machine-readable JSON block; verify-phaseB2 deep-compares
all 20 blocks against fresh scanner runs for the pages' own anchor
date. New sitemap family: sitemap-muhurta.xml.

**HELD: griha pravesh, vehicle purchase, namkaran pages.** The
brief named them, but the scanner declares no rule-set for them —
the app's Shuddhi panel mentions Griha Pravesh only as a display
filter, which is not a scanner preset. Building pages would require
inventing unverifiable rules. The hub page says this plainly.
Unlock: a verified rule-set added to the scanner with citations.

### 3. Book-style Janma Patrika print report — DONE
Export ▾ gains "Print / Save PDF — full report". The report is
built entirely on-device from the live chart (buildJanmaReport in
app.js) into a hidden #janmaReport section; while printing, the
print stylesheet shows ONLY that section. Contents — nothing the app
does not already compute: cover (birth details + the full Chart
Receipt), D1 and D9 charts (the app's own SVG renderer), graha
table, panchanga at birth + birth-day sunrise/sunset, Vimshottari
mahadasha table + the current mahadasha's antardashas, Shadbala
summary, Sarvashtakavarga summary, and the existing Plain Words
blocks included as-is (no new interpretive prose). e2e proves it:
from the golden chart, the report contains every section and ≥2
chart SVGs, print is invoked once, and under emulated print media
only the report is visible.

### 4. Devotional lyrics library — HELD (re-recorded, not built)
Copyright: the aarti/chalisa texts a lyrics library would carry are
not verifiably public-domain in the editions in circulation, and
KundliVed does not publish text it cannot clear. Unlock: verified
public-domain texts with provenance, edition by edition.

### Totals after Phase B Pack 2
Node battery **3,146 checks, 0 failed** (3,062 + verify-phaseB2 81 +
i18n-coverage 294 → 297); benchmark **103/103**; oracle ladder
**PASS**; e2e **262/262** (258 + 4 new Pack 2 checks), zero page
errors. SW `kundlived-v17-phaseB2`. Files under `site/`: **10,532**
(limit 20,000). New suite verify-phaseB2 is wired into CI.

**This closes the mega roadmap.** Everything not built anywhere in
the programme is on the held list with its unlock condition: the
Lal Kitab 120-year Varshphal grid (1952-edition scan), 3 of 9 Lal
Kitab Rin (a non-conflicting formulation), the devotional lyrics
library (cleared public-domain texts), XALEN engine adoption (must
pass the benchmark + ladder), Astro-Databank AA cases (verifiable
provenance), Sayanadi avastha sub-states (a legible printed table),
"best date" muhurta verdicts (impossible by design — the texts
conflict; only declared rule-set filters ship), the three muhurta
pages above, and the Tamil Vakya panchangam.


## Combined Round — SEO landing families, page speed, trust pages, guides, technical SEO (2026-12-07)

Merges the owner's five Dec 7 specs, deduplicated against what
already existed. New suite: `verify-combined` (1,266 checks), wired
into both the verify workflow and the generate-pages workflow (it
runs after generation, before the daily commit).

### Part A — SEO landing families — DONE
- Hubs: `/rahu-kaal-today/` upgraded in place (now carries a
  4-question FAQPage; title/description brought inside the
  60/155-char gates), NEW `/choghadiya-today/`, `/panchang-today/`,
  `/tara-bala/` (explainer + deep link into the app's Tara/Chandra
  Bala), `/free-kundli-no-signup/` (own text, cross-linked with
  `/free-kundli/`, no duplicated copy).
- City pages ×40 ×3 families (120 pages), every time pre-rendered
  by the Node generator from the site's own engine
  (`computeDayFull`), refreshed by the daily workflow. Each page:
  title <60, description <155, one H1, trailing-slash canonical,
  4-question FAQ + FAQPage JSON-LD, Show Math & Source, Related
  section, live-tool deep link. `verify-combined` proves no two
  city pages in a family share identical body text (SHA-256 over
  the stripped body) and that three sample cities' printed values
  equal the live engine's output.
- CITY40 arithmetic, stated plainly: the owner's list named 14
  additions to the existing 26, but 12 of them (Lucknow, Indore,
  Surat, Nagpur, Bhopal, Patna, Vadodara, Ludhiana, Agra, Nashik,
  Faridabad, Meerut) were already in the 26 — only Chandigarh and
  Ghaziabad were new. The remaining 12 slots to reach 40 are the
  next-largest gazetteer cities: Prayagraj, Jodhpur, Madurai,
  Ranchi, Raipur, Guwahati, Kochi, Thiruvananthapuram, Amritsar,
  Dehradun, Gorakhpur, Gwalior.
- Sitemaps: the daily families are partitioned into a NEW
  `sitemap-daily.xml`; the full sitemap stays loc-unique
  (suite-asserted).

### Part B — Page speed — DONE (measured, same method before/after)
Local Lighthouse mobile (chrome-for-testing, local static server
mirroring Pages routing; uncompressed local serving, so treat the
pair as a like-for-like lab comparison — field CWV comes from
Search Console):
- BEFORE: Performance 81 · LCP 2.47s · CLS 0 · TBT 535ms ·
  FCP 2.47s · Speed Index 2.57s · total weight 1,375 KiB.
- AFTER: Performance 89 · LCP 2.3s · CLS 0 · TBT 300ms ·
  FCP 2.3s · Speed Index 2.4s · total weight 1,350 KiB.
- Lazy engine completed: the load/idle auto-boot is removed; the
  WASM + worker boot ONLY on first interaction
  (pointerdown/keydown/focusin) or on an explicit `ephem.call()`,
  with the i18n'd "Loading calculation engine…" line as the
  indicator. One product fix fell out of the e2e work: arriving on
  a tool view via a deep link (/#daily, /#matching, /#method,
  /#astro — the links the new static pages publish) now boots on
  load, since that arrival is itself the first tool use; plain
  arrivals at / stay lazy. Zero calculation changes.
- Fonts: the first Google Fonts stylesheet (Instrument Serif /
  Manrope / Tiro Devanagari Hindi) was removed after proving it
  fully shadowed by the theme's font stacks; the kept stylesheet
  carries only the used families/weights with display=swap and
  preconnects.
- Images/CLS: the app shell contains no `<img>` elements; inline
  SVGs carry width/height or viewBox+height:auto; the press page's
  two images carry explicit dimensions. Baseline CLS was already 0.
- Critical-CSS inlining: NOT done — the three-stylesheet cascade
  (including the theme alias layer) makes inlining a risk to the
  theme system; the safe subset above was done instead.
- `site/_headers`: immutable 1-year cache for /css/*, /js/*,
  /lib/*, /icons/*, /*.wasm; no-cache for /, /index.html, /sw.js.
  Trade-off, recorded: /js files are not hash-versioned, so the SW
  (network-first, cache name bumped every round) is the update
  path — implemented per the owner's explicit spec.
- `.github/workflows/lighthouse.yml`: manual-dispatch Lighthouse
  mobile audit of the live homepage, reports uploaded as artifacts.

### Part C — Trust pages — DONE
`/about/` (with the owner's `[YOUR NAME]` placeholder),
`/privacy/` (honest analytics wording per the owner's Dec 7
decision: "no cookies, no tracking, no ads, nothing stored" + the
plain line that Cloudflare's cookieless aggregate counts are
collected; never "no analytics"/"zero tracking"), `/contact/`
(`[CONTACT EMAIL]` placeholder + the GitHub Issues report
channel), `/press/` (paste-ready blurb, OG image + homepage
screenshot with dimensions). Footer links + sitemap entries for
all four. Homepage gains Organization + WebSite JSON-LD with
sameAs → the GitHub repo. OG image: `/icons/og-1200x630.png`
(1200×630, parchment/kumkum, tagline "Your sky, the exact moment
you arrived") wired as og:image/twitter:image site-wide; the old
og-card references are gone.

### Part D — Guides — DONE
Six NEW guides (700–1000 words, Article + FAQPage JSON-LD, Hindi
summary, tool CTA, related guides): what-is-rahu-kaal,
what-is-choghadiya (Gauri vs Shubha Hora), tara-bala-chandra-bala,
mean-node-vs-true-node, what-is-gun-milan (the 36 points, koota
table), what-is-panchang (the five limbs). Four existing guides
extended to the same standard (FAQ + FAQPage JSON-LD + prose):
ayanamsa-why-lahiri (Lahiri/KP/Raman side by side),
reading-north-indian-chart (South + East Indian layouts added),
vimshottari-dasha-basics, what-is-sade-sati. The guides index
lists all (generator-derived). "Guides" navigation: the 56px
single-row header has no room for a sixth tab at 390px, so Guides
lives in the Export ▾ menu + the app footer (decision recorded).
"Explain this" links (4-language tx() labels) now sit in the
Daily panchanga block (Panchang + Rahu Kaal guides), the
Hora/Choghadiya block, the Tara Bala block, the Matching result,
and the Ayanamsa explorer (ayanamsa + mean/true node guides).

### Part E — Technical SEO — DONE
Custom themed `404.html` linking the main tools. Homepage
WebApplication applicationCategory changed to
"LifestyleApplication" per the owner's spec (was
UtilitiesApplication — change recorded here). Homepage FAQPage
expanded to 6 real questions (storage, accuracy, ayanamsa, birth
time, cost, why sites differ). A clearly-commented Bing
verification placeholder sits next to the GSC tag (the owner has
no Bing code; nothing invented). GSC tag intact; robots.txt +
sitemap generation asserted in-suite.

### Test changes (spec-driven, none weakened silently)
- e2e nav(): the synthetic first-touch is now dispatched twice —
  the readyState wait can be satisfied by the outgoing document
  just before a navigation commits (SW-served documents commit
  fast), which lost the tap and starved the lazy boot. No
  assertion changed.
- e2e "fix 3" JSON-LD check: was "exactly 2 ld+json scripts"; the
  owner's Part C spec adds the Organization/WebSite graph, so the
  check now parses all scripts and requires WebApplication,
  FAQPage, Organization AND WebSite types — stricter, not weaker.

### Totals after the Combined Round
Node battery **4,412 checks, 0 failed** (3,146 pre-existing +
1,266 verify-combined); benchmark **103/103**; oracle ladder
**PASS**; e2e **262/262**, zero page errors. SW
`kundlived-v18-combined` (six new guides added to the precache).
Files under `site/`: **10,672** (limit 20,000).

## Redesign Round — simplified shell, progressive disclosure, new tokens (2026-12-07)

Owner's reference mockup (`redesign-reference.html`) applied as a
VISUAL blueprint only — none of its demo JS/data shipped; every
control wires to the existing engine, gazetteer, profiles storage
and i18n. **No calculation changed and no feature was removed** —
the data-safety gate below proves the first half; reachability
checks in the e2e prove the second.

### Shell
- Sticky top bar is now **58px**: ☰ hamburger + ❖ KundliVed कुंडली
  brand left; language pill (EN↔हिंदी quick toggle) + **Saved** pill
  right. The mobile bottom dock is **removed**.
- Slide-out **LEFT drawer** (78vw, max 300px, dimmed backdrop, ×
  close, crimson drawer-top): Kundli, Daily & Muhurta (NEW badge),
  Compatibility, Astrocartography, Saved Profiles (opens the modal),
  Method & Guides, Guides — plus the full Export menu (all existing
  actions incl. theme toggle and the grouped tools index) and the
  four-language list (en/hi/mr/ta). The header tab strip is retired
  (the drawer is the navigation at every width; the links stay in
  the DOM for the router's active-state bookkeeping).
- **One Saved Profiles modal** (Saved pill + drawer item): the
  existing library controls moved intact — same ids, same
  `kv-profiles` localStorage format (`js/profiles.js` untouched).
- **Toasts** replace browser dialogs: profile save/load/rename/
  delete feedback mirrors the library status line into a toast;
  the share-link `prompt()` fallback is gone (legacy clipboard
  fallback, then a selectable toast carrying the link). The only
  destructive action (profile delete) keeps its in-UI two-step
  "Sure?" arm — no `alert()`/`confirm()`/`prompt()` calls remain.

### Progressive disclosure
- Kundli form: Name, DOB, Time (+ unsure-time checkbox), Place.
  Ayanamsa + manual lat/lon + manual timezone sit behind
  **Advanced settings (Lahiri)** — the summary names the ayanamsa
  in force and updates live. Daily form: Place + Date visible;
  lat/lon/timezone + sunrise convention + month naming behind
  Advanced settings. Matching: per partner, profile pick + DOB +
  Time + Place visible; coordinates + timezone behind Advanced
  settings. ACG already carries a single input; Method is an
  accordion by design. A quiet one-line privacy note sits under
  the form card (full texts stay in Method).

### Tokens
- New palette everywhere (app + generator template + hand-written
  guides): bg `#FAF6EC`, cards `#FFFFFF`, subtle `#F5EFE0`,
  crimson `#A61C1C` (hover `#8C1616`), gold `#C68B17`, gold-light
  `#FDF6E4`, text `#1F1B16`, muted `#6B6257`, border `#E8DECB`;
  radius 16px cards / 10px inputs; forms max-width 520px, content
  column 760px centered; inputs 44px, primary CTA crimson.
  UI font is now **Inter** (Cormorant Garamond headings; Noto
  Devanagari + Noto Tamil fallbacks preserved). Paper is the
  default look; Light re-derived from the same tokens; Dark keeps
  its observatory values; print stays light. The result folio
  keeps its owner-approved pod layout inside the column (summary
  rail is a top card at every width now).

### Owner additions folded into this round
- **Builder credit:** the `[YOUR NAME]` placeholder on /about/ is
  now **Rohtash Beniwal** (generator + generated page + the
  verify-combined assertion). `[CONTACT EMAIL]` left exactly
  as-is, per the owner's instruction.
- **Repo address:** the raw `github.com/SUFISIR/kundlived` no
  longer appears as visible text anywhere (About principles,
  Contact "Code and contributions", Press "Facts") — hrefs are
  unchanged; the link text is now "the KundliVed repository on
  GitHub". verify-seo gained a **visible-text guard**: every HTML
  page in the tree is stripped of script/style/tags and must
  contain neither the raw address nor `[YOUR NAME]` (JSON-LD
  sameAs URLs are metadata, not visible text, and stay).
- **Wording (external-audit fixes, verified valid):** (1) the
  short privacy line now reads "Your birth information stays on
  your device. Saved profiles are stored locally in your browser.
  Calculations run on your device — your birth details are never
  uploaded." (mirrored in hi/mr/ta), and every "nothing stored"
  shorthand site-wide became "nothing stored on any server";
  (2) the universal "4 minutes ≈ 1° Lagna" claim is qualified
  wherever it appeared (app unsure-time note, /sandhi-calculator,
  accuracy guide, corrections log) — the rate varies by birthplace
  and birth time, numeric values are labelled examples;
  (3) the Three Lenses intro now states plainly that the
  Numerology lens is birth-DATE arithmetic (Moolank/Bhagyank),
  not derived from planetary placements (all four languages).

### Data-safety gate (owner's hardest rule)
Pre-round snapshot recorded at c0d1ebd BEFORE any edit
(benchmark-through-jobs 103/103, worst diff 0.005116°, golden
COMPUTE_CHART SHA-256 `c3a9db7c…f1caf2e4238b532ef63dc10176a5fa2`,
ayanamsa 23.806914842281913, Lagna 195.48410558982937°). Post-round
snapshot is **identical on every value** (full JSON diff: equal);
`site/data/benchmark-results.json` and `qa/golden-chart.json`
hashes unchanged. No engine module was modified.

### Test-assertion changes (owner-ordered design change; same strictness)
- e2e: 56px→58px header (5 spots); dock assertions replaced by
  drawer assertions (dock absent, 5 drawer links, open/switch/
  close at 360px and 390px, no dock body-padding); Export-menu
  checks now open the drawer first; language-menu helper opens the
  drawer first; palette values updated (parchment rgb(250,246,236),
  crimson rgb(166,28,28), surface-2 rgb(245,239,224), Light bg
  rgb(255,253,246)); Ayanamsa-clip check became an Advanced-toggle
  reachability check; print check swaps dock→drawer. NEW checks:
  profiles-modal open/close via Saved pill, drawer item and
  backdrop; library controls inside the modal; save feedback as a
  toast. i18n-coverage allowlist gains the three icon buttons
  (☰/× glyphs, documented). verify-themes palette assertions moved
  to the new hexes (all 94 contrast checks still enforced).
  verify-combined: builder-credit assertion + SW cache name
  `kundlived-v19-redesign`.

### Totals after the Redesign Round
Node battery **4,420 checks, 0 failed** (36 suites); benchmark
**103/103**; oracle ladder **PASS**; e2e **270/270** (262
pre-round + 8 new redesign checks), zero page errors. SW
`kundlived-v19-redesign`. Files under `site/`: **10,672**.

## Urgent shell fix + full sweep, then the F1–F5 features round (2026-12-07)

**Urgent fix (owner-reported, iPhone Safari).** Root causes: (1) `js/app.js`
and `js/plainreading.js` loaded two JSON data files with import attributes
(`with { type: "json" }`) — a SyntaxError on Safari < 17.2 that kills the
whole module graph (dead drawer, dead autocomplete, dead engine). The JSON
now ships as generated JS data modules (`js/dasha-notes-data.js`,
`js/remedies-data.js`); the .json files remain the source of truth and a
suite asserts deep equality. (2) The `.engine-status{display:flex}` author
rule (and the same bug class in `.alert-flag`, `.kv-actions`,
`.info-callout`) overrode the `[hidden]` attribute, so "Loading calculation
engine…" could never hide — a global `[hidden]{display:none!important}`
guard in kundlived-theme.css fixes the class. (3) A classic-script shell
fallback in index.html now binds the drawer/backdrop/Saved modal even if
the module graph ever fails again (it stands down when app.js sets
`window.__kvShellLive`). (4) The form-area line is the approved privacy
sentence everywhere; no "zero tracking" wording remains. (5) Place
autocomplete picks on pointerdown, so a mobile tap registers before blur.
Drawer restructured per owner order: Export is one collapsed group with
exactly Copy Data / Share Link / Print chart / Print full report (renamed
in all 4 languages); Theme and Guides are their own rows; Saved Profiles
opens the modal (no in-drawer library block). Print isolation is real:
"Print chart" prints only chart + key results, "Print full report" only
the Janma Patrika (both print stylesheets rewritten against the actual
`.wrap` DOM after the sweep caught the redesign regression), and with no
chart both show a generate-first toast instead of dumping the page.
New suites: verify-shellfix (11) + a full-sweep e2e section.

**F1** — Panchang widget (`/widget/` + framable `/widget/embed/`, powered-by
always visible), today-shaped API `/api/panchang/{city}.json` ×40 +
index (CORS `*` via `_headers`, 1-hour cache; the v1 dated API untouched),
`/developers/` docs page (AGPL-3.0, attribution terms).
**F2** — `/nakshatra/` + 27 upgraded pages and `/rashi/` + 12 pages
(400+ unique words each: facts tables, attributed classical associations,
calculation section, matching link, 4-FAQ + Article/FAQ JSON-LD, prev/next)
plus the on-device `/nakshatra-finder/` tool.
**F3** — `/kundli-without-ads/`, `/private-kundli/`, `/kundli-alternative/`
new; `/free-kundli-no-signup/` upgraded (comparison table + "verify it
yourself" Network-tab section on the set, homepage trust strip). The
alternative page names no competitor.
**F4** — 144 pre-generated `/share/{lagna}-{moon}/` pages (noindex, sign
names only — no birth data in any link), each with its OWN generated
1200×630 preview image (144 distinct PNGs), plus the in-app Share group
(WhatsApp / Copy link / Web Share) under the chart.
**F5** — Daily workflow moved to 00:15 IST (cron `45 18 * * *`, Pillow
step): `/daily/` post EN+HI with copy button + 1080×1080 image +
`/out/daily-post.txt`, 29 dated archive pages, `/feed.xml` (30 items),
ICS feeds (40 city panchang + sankranti + grahan), `/calendar/`
subscription guide, `/follow/`, and in-app Add-to-calendar buttons
(Rahu Kaal, Choghadiya, muhurta windows — ICS built in the browser).
verify-phaseF: 42 checks. SW `kundlived-v21-phaseF`.

### Totals after the F round
Node battery: all 37 suites green (incl. verify-combined 1,266 and
verify-phaseF 42); benchmark **103/103** with the golden-control chart
bit-identical to the pre-round snapshot; oracle ladder **PASS**; e2e
**292/292**, zero page errors. Files under `site/`: **11,101**.

## Inspection round — Gemini review verified + fixed (2026-12-07)

Owner order: Gemini inspection of the live site, then a ChatGPT
inspection, then verify-and-fix. Gemini's raw review is saved at
`gemini-inspection-20261207.md`; the ChatGPT step is BLOCKED (OpenRouter
account out of credit for paid models — HTTP 402; no OpenAI model on the
free tier), recorded in `chatgpt-inspection-20261207.md`. Nothing was
invented for the blocked step.

Verified Gemini findings FIXED (all in the generator / static shells —
no engine or computation module touched):

- **Meta descriptions >155 chars / titles >60** on 7 of the 11 sampled
  pages. Fixed at the templates and swept site-wide: all 529 HTML pages
  now measure title ≤60 and description ≤155 (entity-decoded). Includes
  length-guarded descriptions where the content varies daily (city
  panchanga, festival pages).
- **Nakshatra spans in decimal degrees** (0.00°–13.33°) on the 27
  nakshatra pages — now sexagesimal (0°00′–13°20′) in the intro, quick
  facts, pada table, calculation section and FAQs. Same values,
  traditional rendering (`fmtArc` in the generator).
- **"Krittika (padas 1–1)"** on rashi pages — single-pada portions now
  read "pada 1 only" / "pada 4 only".
- **Boundary bug found during verification** (not in Gemini's list):
  Jyeshtha ends exactly at Sagittarius 0°00′ and was listed on the
  Sagittarius page with "all four padas" though every pada lies in
  Scorpio. The contained test now requires a pada to START in the sign.
- **Nakshatra "Traditional associations"** paragraph re-embedded the
  intro's gloss verbatim on all 27 pages — the re-embedding is removed
  (the gloss stays in the intro).
- **Daily Hindi post** printed its date in English and yoga/karana in
  Latin script; it now renders fully in Hindi from the app's own i18n
  tables (सोमवार, 7 दिसंबर 2026 · योग: अतिगण्ड · करण: विष्टि (भद्रा)).
- **Homepage privacy sentence appeared twice** (#formStatus in the form
  card + .privacy-line below it): #formStatus now ships empty (it is a
  live status region filled on demand); exactly one printed copy.
- **Engine readiness**: the engine is lazy by design (loads on first
  interaction); idle `<link rel="prefetch">` hints for the WASM + data
  files were added to the homepage so the first interaction finds them
  cached. No engine code changed. SW kundlived-v22-inspection.

Skipped with reasons (recorded in the round report): Panchang/Panchanga
standardisation (both correct; "Panchanga" is the site's primary term),
listing the 26 API cities inline on /developers/ (the index JSON it
names lists them), a calendar JSON-vs-ICS explainer (subscription
instructions already on the page), unsure-time "12:00 PM" copy (the
panel already states the fallback), "Hissa 1/2" / "Teeno ka Sangam"
headings (feature proper names with English subtitles).

Wrong / artifacts in Gemini's review: the homepage "ends abruptly: The
k" (artifact of the brief's 7,000-char fetch cap), the Press-page
"over-promise" (the app does compute 16 vargas + 7 dasha systems), the
Aries "rashifal" 404-trap (the only rashifal href is the hub, HTTP 200),
the widget "40-city flat list" (a native <select>), the Aries "meta
repeats the title" claim, and its imprecise character counts (the
over-length issue itself was real).

### Totals after the Inspection round
Node battery: all 37 suites green; benchmark **103/103**; golden chart
sha256 and benchmark-results sha256 **identical** to the pre-round
baseline; e2e locally 106+ checks green up to the known local-only
"amanta festival note" worker-latency flake (CI is the arbiter, as in
prior rounds). Files under `site/`: **11,101**.

## GA Round — Google Analytics added, privacy wording made truthful (2026-12-09)

Owner-approved in chat ("Add the GA tag to KundliVed and update the
privacy wording"). GA4: account 419600065, property 568572444, web
stream "KundliVed Web", measurement ID **G-YQWE1V59GM**. Cloudflare
Web Analytics (cookieless) stays; GA runs alongside it.

- **Tag placement.** The standard gtag.js snippet sits in `<head>` on
  528 of the site's 529 HTML pages: the app homepage directly; every
  generated page through `GA_SNIPPET` in `tools/gen-pages/template.mjs`
  (pageShell) plus the share pages' own shell in `generate.mjs`,
  regenerated at the committed anchor (GEN_DATE=2026-12-07, so this
  round is tag + wording only, no daily roll); the 17 hand-written
  guides and 404.html by direct insertion. **Deliberately NOT tagged:
  `/widget/embed/`** — it runs inside other people's websites, and its
  "no cookies, no tracking" copy stays literally true.
- **CSP** (`site/_headers`): script-src += `https://www.googletagmanager.com`;
  connect-src += `https://www.google-analytics.com`,
  `https://*.google-analytics.com`, `https://analytics.google.com` —
  nothing else widened. A local harness serving the site under the
  shipped CSP (homepage, /privacy/, a generated city page,
  /kundli-without-ads/, a guide) recorded the gtag.js request with
  **0 CSP violations**.
- **Service worker:** cache bumped `kundlived-v29-final` →
  `kundlived-v30-ga` (verify-combined assertion updated to match).
  The worker already ignores cross-origin requests, so gtag.js is
  never precached or runtime-cached; a comment in sw.js says so.
- **Privacy wording.** Every site-level "no cookies / no tracking"
  claim is rewritten in the generator sources and in the app's
  Limits & Privacy panel (EN + Hindi): visits are counted with
  Cloudflare Web Analytics (cookieless, aggregate) **and** Google
  Analytics (which uses cookies), for aggregate usage statistics —
  never who, never anything about a chart. "No ads" is unchanged and
  still true; the birth-data claims are unchanged, including the
  owner-chosen kundli-without-ads lines ("birth details stay on your
  device" visible; the FAQ JSON-LD birth-data sentence untouched —
  only its analytics clause changed). Pages whose visible text
  changed — exactly six: /privacy/ (meta description, short version,
  Counting visits), /press/, /private-kundli/, /kundli-without-ads/,
  /free-kundli-no-signup/ and /kundli-alternative/ (one shared data
  table in the generator). /widget/ changed only in its FAQ JSON-LD;
  the embed copy on /widget/ and /developers/ still describes the
  embed itself and stays true, as does the /follow/ line about the
  listed feeds.
- **DATA-DIFF GATE (E-2 precedent).** All 10,299 JSON + ICS files and
  every sitemap/feed byte-identical to the pre-round tree; the only
  non-HTML changes are `_headers`, `js/app.js`, `sw.js` and the
  cache-name assertion in `tests/verify-combined.mjs`. Visible-text
  diff across all 529 pages = the six wording pages above.
- **Totals.** Baseline first (commit 8afab7c): node battery 4,484
  passed / 0 failed (37 suites), benchmark **103/103**, oracle ladder
  PASS, e2e 295/295. After: identical per-suite counts — 4,484/0,
  benchmark 103/103, oracle PASS, e2e 295/295 (one local run showed
  294/295 on a timing-sensitive check; the immediate re-run was
  295/295, matching the known flake pattern). Golden/benchmark
  artefacts untouched; no engine file changed.

## SEO Round 2 — daily rashifal, dosha/sade-sati landings, grahan pages, sitemap hygiene (2026-12-09)

Owner's words: "Fix everything and implement round 2" — the full
Round 2 audit backlog, on top of the GA round (`c68e179`). Baseline
first, per the standing rule: 37/37 suites, 4,484 checks, benchmark
103/103, golden/benchmark hashes frozen on `c68e179` before any edit.
Full narrative in SEO-AUDIT.md §11.

- **Daily rashifal family (owner-adjusted design).** The owner
  adjusted the plan mid-round on Claude's external review: EVERGREEN
  URLs ONLY, no dated archives. Shipped: `/rashifal/daily/<sign>/` ×12
  + `/hi/rashifal/daily/<sign>/` ×12 + EN/HI hubs, recomputed in place
  daily. New additive `dailyRashifal` in `site/js/rashifal-period.js`
  (weekly/monthly/yearly paths byte-untouched): Moon sign + nakshatra
  + pada at 00:00 IST, Moon ingress time, slow-graha houses, other
  ingresses with IST times; the reading is assembled from those facts
  (EN + Hindi — the Hindi theme tables are faithful translations of
  the module's own English tables). Facts table + Delhi tithi /
  Rahu Kaal / Abhijit strip on every page, FAQ + FAQPage schema,
  hreflang pairs, sign↔sign and daily↔weekly↔monthly cross-links.
  Sitemap: the 24 sign pages + 2 hubs are the only URLs site-wide
  carrying `<lastmod>` (content changes daily by design). Zero dated
  daily-rashifal archive URLs generated or listed — verified by the
  sitemap set-diff below.
- **Dosha Checker + Sade Sati Calculator.** `/dosha-checker/` +
  Manglik and Kaal Sarp guide pages (rules verbatim from
  `site/js/features.js`, cancellations printed, Kaal Sarp's later
  provenance labelled); `/sade-sati-calculator/` printing today's
  computed Saturn state (Pisces, 30 Mar 2025 → 3 Jun 2027 at ship
  date) and the phase table for all Moon signs, routing DOB → Deep
  Sky. Cross-linked both ways with `/sade-sati-2026-2027/`.
- **Grahan pages.** `/grahan/` hub + 9 per-event pages (2026–27):
  IST maximum, eclipsed body's sidereal sign/nakshatra/pada at
  maximum, Saros (133/136/… verified against the known series),
  magnitude or greatest-eclipse point, and the body's altitude over
  Delhi at maximum as the sole basis of the visibility sentence.
  Panchang hub table now links each event.
- **Internal linking + FAQ deepening.** Weekly/monthly sign pages:
  12-sign strip, daily/other-period links, 4-Q FAQ + schema, custom
  Related. Festival pages + tithi pages: custom Related blocks.
  `/free-kundli/` + `/kundli-matching/` FAQ 3→7, Related blocks,
  in-body deep links (matching had effectively one internal link).
- **Sitemap hygiene.** Flat `sitemap.xml` RETIRED (file deleted,
  generator stops writing it, robots.txt names the index only;
  verify-seo/phaseB/combined/phaseC + e2e updated to the family
  union, verify-seo asserts its absence). Root cause of the
  `/free-kundli-no-signup/` duplicate fixed — the page was generated
  twice (shadowed §6d block removed); family lists are Set-deduped
  as a guard; the URL now appears exactly once. Guides de-duplicated
  across app/learn (kept-set excludes `/guides/*`; kept source is now
  the previous sitemap-app.xml). `/daily/` hub + archives joined the
  daily family; unclaimed generated URLs are swept into sitemap-seo
  with a build-log line (13 this round: the rashi family, previously
  flat-only). `/share/*` stays out of all sitemaps DELIBERATELY —
  per-chart artefacts, already `noindex, follow` (documented in
  SEO-AUDIT.md §11.5).
- **/daily/ freeze fixed at the root.** The scheduled generate
  workflow failed Dec 8 + Dec 9 because verify-phaseF counts exactly
  29 dated archive dirs while the generator never pruned old ones.
  The generator now prunes out-of-window dated dirs every run; the
  daily pipeline is self-healing.
- **DATA-DIFF GATE.** Sitemap union 383 → 423 URLs: lost only the
  two oldest daily archives rolling out of the 29-day window
  (by design); gained the 40 new pages + Dec 7/8 archive days.
  Visible-text changes on existing pages = intended Round 2 changes
  (Related/FAQ/cross-links) + the normal regeneration roll-forward;
  JSON/ICS changes only from the API window roll. Golden chart +
  benchmark files byte-identical (sha256 verified); no calculation
  engine behaviour changed (`rashifal-period.js` gained one additive
  export; existing kinds untouched).
- **Totals.** After: node battery **4,488 passed / 0 failed** (37
  suites; +4 net — verify-seo 158, verify-phaseC 61), benchmark
  **103/103**, e2e **295/295** locally. Site files 11,141 (guard
  19,000). New pages: 40 (26 daily rashifal, 10 grahan, 3 dosha,
  1 sade-sati calculator).

## SEO Round 3 — benchmark flagship, calculators, 2027 cluster, Marathi pilot (2026-12-09)

Owner approved the full Round 3 list ("Do all") from the three external
reviews; A1 (custom domain) explicitly excluded (owner declined twice).
Full detail: SEO-AUDIT.md §12. Shipped: B1 homepage retargeting
("Free Kundli (Janam Kundli) Online"; homepage owns the head query);
B2 /accuracy-benchmark/ (all 103 cases + downloadable JSON/CSV dataset
v1.0.0 + Dataset schema) and three /methodology/ pages; B3
/why-kundli-differs/ article + difference-checker tool; B4 eight
single-purpose calculator landings with working on-device tools
(Vimshottari, Navamsa, Shadbala, Ashtakavarga, Nakshatra, Moon sign,
Lagna, Gun Milan — all calling the engine's own exported functions);
B5 /panchang-2027/ + /vivah-muhurat-2027/ (284/364 days pass Delhi's
chart-independent marriage filters; griha pravesh honestly unpublished
— no declared rule-set); C1/C2 eleven new guides + /houses/ reference
(13 pages) + /ayanamsa-by-year/ (1900–2100 + CSV); C3 Hindi guide +
/hi/ resource links and the Marathi daily-rashifal pilot (13 evergreen
pages, reciprocal hreflang); C4 /show-your-math/ + DPDP privacy guide;
D1 footer + city-silo internal links; D2 About trust-layer extension
(editorial + corrections policies, named author, honest no-reviewer
line, Person/Organization sameAs schema); D3 outreach drafts saved,
nothing sent; D4 Bing prepared (owner sign-in step remains). E-items
verified: trailing-slash audit 0 violations over 16,160 links; claims
audit fixes (ayanamsa scope EN/HI/MR/TA, without-ads FAQ exception);
file budget 11,198 (10,256 JSON, rolling API window bounded); no
llms.txt. Battery 37/37 suites 0 failed, benchmark 103/103, e2e
295/295, golden + benchmark hashes byte-identical. Sitemap union
423 → 477 URLs.

## Complete Analysis round — reel methods + top-10 solid works (2026-12-24, owner approved)

Phase 1 (methods the site lacked/partial, own branding, no accuracy %):
Nadi full section (`js/nadi.js`: BNN deep plain-words reading labelled
R.G. Rao 20th-century, Chandra Kala nadi amsa both schemes with
boundary flags, honest palm-leaf guide — no simulated leaf/names);
Vastu optional room-direction checker (`js/vastu.js`, per-rule
classical-theme vs modern-convention labels, no score/demolition);
Rahu-Ketu 12 axis + Nakshatra deep (`js/axis-nakshatra.js`, tradition/
modern labelled, Kaal Sarp not computed, "12H->12C" no source found);
16-chart Shodashavarga summary + combined Sampoorna Vishleshan
(`js/summary16.js`); modern logical/practical remedies
(`js/remedies-modern.js`, gem rare+caution, BPHS 84 note).

Phase 2 (top-10 solid works): functional nature panel (Laghu
Parashari), nadi-amsa both schemes (above), conditional dasha pack
(BPHS 46, 8 systems condition-gated), double-transit windows
(K.N. Rao modern, approximate mean-motion ingress in UI), gochar
vedha + kakshya bindu (Phaladeepika 26 / Jataka Parijata X), yoga
expansion 27 auditable rules, profession panel (Brihat Jataka X /
Phaladeepika V), BNN completion (exchange/retrograde/degree order in
nadi.js), Dashakoota 10 porutham in Matching (Kalaprakasika XIII, no
invented total), Muhurta activity layer (Muhurta Chintamani).
Rendered by `js/deep-panels.js` into #completeSection (yogas tab);
Dashakoota in matching panel. New suites verify-nadi (47),
verify-vastu-axis (42), verify-summary16 (43), verify-phase2a (232),
verify-phase2b (65) added to CI battery.
Honest skips: palm-leaf generation, amsa name-meanings (lists diverge),
Sarvatobhadra grid (unverified), entrance-pada scoring, Moola dasha,
all longevity/death systems, accuracy percentages.

## Complete-audit fix round (2026-12-25, owner "Fix everything")

Audit: workspace/research_notes/kundlived-complete-audit-20261224.
M1 vedha/kakshya verdict cells were empty (panel read verdict/status;
engines return favourable/vedhaHouse and lit/bavGrade) — mapped
correctly. M2 kakshya now feeds today's transit positions (was natal
under a transit title). New suite verify-deep-panels (11) renders the
panels and asserts no empty cells / no 30.0° / transit wiring / dasha
supplied. Minors: double-transit now receives Vimshottari maha+antar
periods enriched with lord houses/signs (decimal-year axis); degree
display clamped below 30°; /sitemap.xml 301 -> /sitemap-index.xml
(site/_redirects); /mr/ + /ta/ landing pages generated + sitemap;
stale copy fixed (API "refreshed daily", app.js header, README engine
line); generate-pages battery synced to 43 suites; deep-panels module
graph lazy-loaded on first chart render (initial bundle smaller);
deep-panel titles HI/MR/TA (body notes remain English, as before).
Skip link was already present (audit m6 was a false positive).
Not changed: JS/CSS no-cache revalidation (filenames not
content-hashed; immutable caching would risk stale app.js — correct
as-is) and WASM size (SE3/DE441 engine, immutable-cached).
External audit: Gemini Flash (gemini-3.5-flash-lite) completed free;
ChatGPT/Claude still blocked on OpenRouter credit (402), not retried.
