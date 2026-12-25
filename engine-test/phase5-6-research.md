# KundliVed — Phase 5/6 Research & Verification Prep

Date of work: 2026-12-06. Scope: Gun Milan (Ashtakoota), KP basics, baby-name pada syllables.
Everything below was actually computed or read in this session; where a check could not be done, it says so.
Scripts produced alongside this report: `gun_milan.py`, `kp_check.py` (both in this folder).
Engines/venvs used: PyJHora 5.0.6 + pyswisseph 2.10.3.2 in
`~/workspace/research_notes/kundli-github-upgrade-20261206/venv`; jyotipy 0.2.1 (+ vedaksha, dashaflow,
vedic-astrology-toolkit) in `.../bench-venv`. Site code in `site/` was not touched.

---

## 1) Gun Milan (Ashtakoota, 36 points)

### Implementation
`gun_milan.py` implements the 8 kootas from Moon sign + nakshatra (+ Moon longitude for the
Sagittarius/Capricorn Vashya half-sign split): Varna 1, Vashya 2, Tara 3, Yoni 4, Graha Maitri 5,
Gana 6, Bhakoota 7, Nadi 8. Conventions (variants exist — see cross-check notes):

- **Varna:** 1 if boy's varna rank ≥ girl's (Brahmin water signs > Kshatriya fire > Vaishya earth > Shudra air), else 0.
- **Vashya:** published 5×5 group-pair matrix (Chatushpada/Manava/Jalachara/Vanachara/Keeta); Sagittarius and Capricorn split at 15°.
- **Tara:** classical Muhurta Chintamani rule — inclusive count each direction, tara = ((count−1) mod 9)+1; taras 3 (Vipat), 5 (Pratyari), 7 (Vadha) inauspicious; 1.5 per auspicious direction.
- **Yoni:** full 14×14 animal matrix. **Graha Maitri:** 7×7 sign-lord matrix (5/4/3/1/0.5/0). **Gana:** [girl][boy] matrix [[6,6,0],[5,6,0],[1,0,6]] for Deva/Manushya/Rakshasa.
- **Bhakoota:** 0 if sign distance girl→boy (inclusive) ∈ {2,12,5,9,6,8}, else 7; no cancellation rules applied. **Nadi:** 0 if same nadi, else 8 (6-cycle Aadi/Madhya/Antya/Antya/Madhya/Aadi).

Moon positions computed with pyswisseph, Lahiri, FLG_SIDEREAL (script `sidereal_moon()`).

### Test pairs — my implementation's results

**Pair A** — boy (groom) = golden native, 29 May 1996 16:59 IST, Hisar; girl (bride) = 15 Aug 1995 10:30 IST, Delhi (28.6139 N, 77.2090 E).

| Person | Moon (Lahiri) | Sign | Nakshatra |
|---|---|---|---|
| Boy | 179.9944° (Virgo 29.9944°) | Virgo | Chitra pada 2 |
| Girl | 354.9278° (Pisces 24.9278°) | Pisces | Revati pada 3 |

Girl details: Varna Brahmin, Vashya Jalachara, Yoni Elephant, Gana Deva, Nadi Antya, sign lord Jupiter.
Boy details: Varna Vaishya, Vashya Manava, Yoni Tiger, Gana Rakshasa, Nadi Madhya, sign lord Mercury.
Tara: girl→boy tara 6 (Sadhaka, good), boy→girl tara 5 (Pratyari, bad). Bhakoota distance girl→boy = 7.

| Koota | Score |
|---|---|
| Varna | 0 / 1 |
| Vashya | 1.5 / 2 |
| Tara | 1.5 / 3 |
| Yoni | 1 / 4 |
| Graha Maitri | 0.5 / 5 |
| Gana | 0 / 6 |
| Bhakoota | 7 / 7 |
| Nadi | 8 / 8 |
| **Total** | **19.5 / 36** |

Reversed assignment (girl = golden native, boy = 1995 partner) — shown because several kootas are asymmetric:
Varna 1, Vashya 1.5, Tara 1.5, Yoni 1, Maitri 0.5, Gana 1, Bhakoota 7, Nadi 8 → **21.5 / 36**.

**Pair B** (chosen pair, clearly different nakshatras) — girl = 1 Jan 2000 12:00 IST, Delhi; boy = 14 Feb 1998 08:15 IST, Mumbai.

| Person | Moon (Lahiri) | Sign | Nakshatra |
|---|---|---|---|
| Girl | 196.7117° | Libra | Swati pada 4 |
| Boy | 150.9642° | Virgo | Uttara Phalguni pada 2 |

Tara: girl→boy tara 7 (Vadha, bad), boy→girl tara 4 (Kshema, good). Bhakoota distance girl→boy = 12 (dosha).

| Koota | Score |
|---|---|
| Varna | 1 / 1 |
| Vashya | 2 / 2 |
| Tara | 1.5 / 3 |
| Yoni | 3 / 4 |
| Graha Maitri | 5 / 5 |
| Gana | 6 / 6 |
| Bhakoota | 0 / 7 |
| Nadi | 8 / 8 |
| **Total** | **26.5 / 36** |

Note on the golden Moon: this session's pyswisseph value is 179.9944°; the task brief's PyJHora figure is
179.9946° (Virgo 29.9946°). Difference 0.0002°, same sign/nakshatra/pada (Chitra pada 2).

### Cross-check against independent local engines

Two independent implementations were found locally and actually run:

1. **PyJHora 5.0.6** — `jhora.horoscope.match.compatibility.Ashtakoota`. ⚠️ Its default `method` is
   `SOUTH_INDIAN_REGULAR` (returns South-style booleans /10); the numbers below use
   `method=const.CHART_STYLE.NORTH_INDIAN` explicitly.
2. **jyotipy 0.2.1** (bench-venv) — `jyotipy.compatibility.guna_milan(bride_lon, groom_lon)`.

| Pair | Mine | PyJHora (North) | jyotipy |
|---|---|---|---|
| A | **19.5** | **18.0** | **21.0** |
| A reversed | **21.5** | **20.0** | **22.0** |
| B | **26.5** | **25.5** | **26.5** |

Per-koota agreement for these test pairs:

- **Agree in all three implementations, all pairs:** Tara (1.5 everywhere — the three Tara rules differ in
  formulation but coincide on these pairs), Bhakoota, Nadi.
- **Mine = PyJHora, jyotipy differs:** Yoni on Pair A (mine/PyJHora 1, jyotipy 2 — jyotipy uses
  animal-category tiers, not the full 14×14 matrix; Elephant–Tiger is "neutral 2" there, 1 in the matrix);
  Graha Maitri on Pair A (mine/PyJHora 0.5, jyotipy 1 — jyotipy's own header flags its Maitri point scale
  as a commonly-cited approximation); Gana on Pair A-reversed (mine/PyJHora 1, jyotipy 0 for Rakshasa-bride/Deva-groom).
- **Mine = jyotipy, PyJHora differs:** Vashya on Pair A (mine/jyotipy 1.5, PyJHora 0.0 — PyJHora's
  `VasiyaArray`, sourced there from Saravali, gives Jalachara×Manava = 0); Varna on Pair B
  (mine/jyotipy 1, PyJHora 0 — PyJHora's Varna reuses its `vasiya_raasi_list` mapping, which does not
  match the standard element→varna assignment for Virgo/Libra).
- **Pair B totals:** mine and jyotipy agree on all 8 kootas (26.5); PyJHora differs only on Varna (25.5).

**Honest status:** every koota was cross-checked against at least one independent implementation, and
Tara/Bhakoota/Nadi against two. The disagreements above are real published-table variants, not coding
errors found in any of the three. Before launch, KundliVed must pick ONE documented variant set per
koota (recommendation: keep the set in `gun_milan.py`, and print the variant choices on the matching
page, consistent with the site's transparency rule). Vashya (Saravali vs the 5×5 matrix used here) and
PyJHora's Varna mapping are the two cells to decide explicitly.

---

## 2) KP (Krishnamurti) verification — golden chart

Golden chart: 29 May 1996, 16:59 IST, Hisar (29.1492 N, 75.7217 E). JD (UT) 2450232.978472222.
Script: `kp_check.py`.

### kpastro status — ABSENT
`kpastro` is **not installed in either venv**: `pip list` of the main venv (PyJHora 5.0.6 etc.) and of
bench-venv (dashaflow, jyotipy, vedaksha, vedic-astrology-toolkit, pyswisseph, PyMeeus) contains no
kpastro, and `import kpastro` raises `ModuleNotFoundError` in both. It was not installed (out of scope
for this prep). So there are **no kpastro numbers to compare against** — the KP table below is computed
with pyswisseph + the standard proportional subdivision, and cross-checked against PyJHora instead.

### Ayanamsa values at the golden moment (pyswisseph `get_ayanamsa_ut`)

| Mode | Value |
|---|---|
| **KP — `SIDM_KRISHNAMURTI`** | **23.710063°** |
| KP VP291 — `SIDM_KRISHNAMURTI_VP291` | 23.730188° |
| Lahiri — `SIDM_LAHIRI` (site default) | 23.806915° |

KP − Lahiri difference: −0.096852°. Consequence worth flagging on the site: with the KP ayanamsa the
golden Moon moves to **Libra 00°05′** (Chitra), i.e. it crosses the Virgo/Libra boundary that is
Virgo-side under Lahiri — the known Moon-boundary case flips sign under KP.

### Planets — KP ayanamsa, star/sub lords (Vimshottari-proportional subdivision)

| Planet | Longitude (KP) | Nakshatra | Star lord | Sub lord |
|---|---|---|---|---|
| Sun | Taurus 14°39′ | Rohini | Moon | Jupiter |
| Moon | Libra 00°05′ | Chitra | Mars | Mercury |
| Mars | Aries 26°04′ | Bharani | Venus | Ketu |
| Mercury | Aries 26°02′ | Bharani | Venus | Ketu |
| Jupiter | Sagittarius 22°59′ | Purva Ashadha | Venus | Saturn |
| Venus | Gemini 02°52′ | Mrigashira | Mars | Venus |
| Saturn | Pisces 11°38′ | Uttara Bhadrapada | Saturn | Moon |
| Rahu (mean node) | Virgo 20°48′ | Hasta | Moon | Venus |
| Ketu (Rahu + 180°) | Pisces 20°48′ | Revati | Mercury | Venus |

### Cusps — Placidus (`swe.houses_ex`, hsys `P`, sidereal KP flag)

| Cusp | Longitude (KP) | Nakshatra | Star lord | Sub lord |
|---|---|---|---|---|
| 1 (Asc) | Libra 15°34′ | Swati | Rahu | Venus |
| 2 | Scorpio 14°43′ | Anuradha | Saturn | Rahu |
| 3 | Sagittarius 16°05′ | Purva Ashadha | Venus | Sun |
| 4 | Capricorn 19°04′ | Shravana | Moon | Mercury |
| 5 | Aquarius 21°26′ | Purva Bhadrapada | Jupiter | Jupiter |
| 6 | Pisces 20°33′ | Revati | Mercury | Venus |
| 7 | Aries 15°34′ | Bharani | Venus | Sun |
| 8 | Taurus 14°43′ | Rohini | Moon | Jupiter |
| 9 | Gemini 16°05′ | Ardra | Rahu | Venus |
| 10 (MC) | Cancer 19°04′ | Ashlesha | Mercury | Ketu |
| 11 | Leo 21°26′ | Purva Phalguni | Venus | Jupiter |
| 12 | Virgo 20°33′ | Hasta | Moon | Venus |

### Cross-check of sub-lords (instead of kpastro)
My proportional star/sub computation was checked against **two** PyJHora mechanisms, on all
9 planets + 12 cusps (21 points):
- `jhora.utils.kp_lords_for_longitude` — **21/21 star-lord and sub-lord agreement**.
- `jhora.const.prasna_kp_249_dict` (via `get_KP_details_from_planet_longitude`) — **21/21 agreement**
  on star lord and sub lord. (Minor note: PyJHora's `kp_index` formula in the first function differs by
  1 from its own 249-dict number on a few points — e.g. Sun 31 vs 32 — but the lords agree; the 249
  division boundaries, not the lord logic, are where that off-by-one sits.)

**Status:** KP ayanamsa + Placidus cusps + sub-lord engine are verified two ways locally and are safe
to port to the browser engine. kpastro itself remains **untested — not installed**.

---

## 3) Baby-name pada syllables — two-source verification

### Local search first (negative result, reported honestly)
No pada-syllable table was found in either venv: searches of PyJHora (`jhora/`, including
`horoscope/match/` — its `all_nak_pad_boy_girl.*` files are the Gun Milan database, not name syllables),
jyotipy, vedic-astrology-toolkit and dashaflow for syllable patterns (`Chu/Che/Cho`, "syllab", baby-name
data) found nothing usable. So local verification was **not possible**; verification below is web-only.

### Sources actually fetched and read (2026-12-06)
- **Source W1 — VedicMarga**, "Hindu Baby Name Calculator by Nakshatra and Birth Date",
  https://vedicmarga.com/baby-name-calculator/ — full 27×4 table with Devanagari.
- **Source W2 — Kaalveda**, "Baby Name Starting Letter: The Nakshatra Pada Rule",
  https://kaalveda.com/blog/baby-name-starting-letter — full 27×4 table (Roman only).
- **Source W3 (corroborating, also fully read) — AstroMystra**, "Name Syllables by Nakshatra: The 108-Syllable Table",
  https://www.astromystra.com/learn/nakshatra-name-syllables — table stated by that page to be taken from
  Wikipedia's "List of Nakshatras" (Devanagari) checked against DekhoPanchang.

### The table (canonical form = W1/W3, Devanagari-anchored)

| # | Nakshatra | Pada 1 | Pada 2 | Pada 3 | Pada 4 |
|---|---|---|---|---|---|
| 1 | Ashwini | Chu | Che | Cho | La |
| 2 | Bharani | Li | Lu | Le | Lo |
| 3 | Krittika | A | I | U | E |
| 4 | Rohini | O | Va | Vi | Vu |
| 5 | Mrigashira | Ve | Vo | Ka | Ki |
| 6 | Ardra | Ku | Gha | Nga | Chha |
| 7 | Punarvasu | Ke | Ko | Ha | Hi |
| 8 | Pushya | Hu | He | Ho | Da |
| 9 | Ashlesha | Di | Du | De | Do |
| 10 | Magha | Ma | Mi | Mu | Me |
| 11 | Purva Phalguni | Mo | Ta | Ti | Tu |
| 12 | Uttara Phalguni | Te | To | Pa | Pi |
| 13 | Hasta | Pu | Sha | Na | Tha |
| 14 | Chitra | Pe | Po | Ra | Ri |
| 15 | Swati | Ru | Re | Ro | Ta |
| 16 | Vishakha | Ti | Tu | Te | To |
| 17 | Anuradha | Na | Ni | Nu | Ne |
| 18 | Jyeshtha | No | Ya | Yi | Yu |
| 19 | Mula | Ye | Yo | Bha | Bhi |
| 20 | Purva Ashadha | Bhu | Dha | Pha | Dha (ढा) |
| 21 | Uttara Ashadha | Bhe | Bho | Ja | Ji |
| 22 | Shravana | Khi | Khu | Khe | Kho |
| 23 | Dhanishta | Ga | Gi | Gu | Ge |
| 24 | Shatabhisha | Go | Sa | Si | Su |
| 25 | Purva Bhadrapada | Se | So | Da | Di |
| 26 | Uttara Bhadrapada | Du | Tha | Jha | Nya (ञ) |
| 27 | Revati | De | Do | Cha | Chi |

This matches my knowledge table in substance for all 108 cells.

### Disagreements found (complete list)

**Sound-level agreement: W1 = W3 on all 108 cells; W2 agrees in sound on 107/108** (see the one
genuine exception below). All other differences are Roman transliteration of the same Devanagari sound:

| Cell | W1 / W3 | W2 (Kaalveda) | Nature |
|---|---|---|---|
| Bharani p1 | Li (ली) | Lee | transliteration |
| Krittika p2 | I (ई) | E | transliteration |
| Krittika p4 | E (ए) | Ea | transliteration |
| Mrigashira p4 | Ki (की) | Kee | transliteration |
| Ardra p3 | Nga (ङ) | Ing | transliteration of ङ |
| Ashlesha p1–p3 | Di, Du, De (डी, डू, डे) | Dee, Doo, Day | transliteration |

**Genuine disagreements / variant sets (must be decided for the site):**

1. **Uttara Bhadrapada pada 4 (ञ):** W1 renders it **Nya**, W3 renders it **Na**, W2 gives **Tra** —
   three different Roman forms; W1/W3 agree on the Devanagari ञ, W2's "Tra" implies त्र instead.
   This is the only cell where sources diverge beyond spelling style.
2. **Shravana (whole row) — alternative lineage set:** all three sources print Khi/Khu/Khe/Kho as the
   main set, but W2 and W3 both record an attested alternative **Ju, Je, Jo, Gha** (W3: DekhoPanchang
   uses it for Shravana; the Hoda Chakra manuscript assigns Ju/Je/Jo/Kha to Abhijit instead). Pick one
   set for the site and footnote the other.
3. **Ardra pada 4 (secondary, from W3's source comparison):** Wikipedia/Hoda Chakra give **Chha** (छ) —
   as in the table above — while DekhoPanchang gives "Na". Not seen in W1/W2, reported here as
   recorded by W3, not independently re-fetched from DekhoPanchang in this session.

**Recommendation for the site:** store the Devanagari as the canonical value (it removes almost all
"disagreement"), display Roman as a guide, use **Nya** for Uttara Bhadrapada p4, and footnote the
Shravana Ju/Je/Jo/Gha alternative.

---

## Summary of verification status

- **Gun Milan:** implemented (`gun_milan.py`); Pair A 19.5/36 (reversed 21.5), Pair B 26.5/36;
  cross-checked against PyJHora (North mode) and jyotipy — Tara/Bhakoota/Nadi agree everywhere;
  documented table-variant differences on Vashya, Varna, Yoni, Maitri, Gana (details above).
- **KP:** kpastro **absent** in both venvs (not installed, import fails). KP ayanamsa
  (SIDM_KRISHNAMURTI) at the golden moment = **23.710063°** (Lahiri 23.806915°, VP291 23.730188°).
  Full planet + Placidus cusp sub-lord table computed and verified 21/21 against two PyJHora mechanisms.
- **Pada syllables:** full 27×4 table written out; **no local source exists** in the venvs; verified
  against two fully-read web sources (VedicMarga, Kaalveda) plus a third corroborating page
  (AstroMystra/Wikipedia) — agreement on sound for 107–108/108 cells; genuine variants only at
  Uttara Bhadrapada p4 and the alternative Shravana set (plus DekhoPanchang's Ardra p4 as reported by W3).
