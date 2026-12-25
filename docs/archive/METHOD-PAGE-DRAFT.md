# Our method — how your kundli is calculated, and how you can check it

*Page-ready draft for the KundliVed "Our method / accuracy" page (Phase 3).
English version; the Hindi version follows in Phase 4.*

---

## Your chart is calculated on your own device

When you enter your date, time and place of birth, the calculation
happens **in your own browser**, on your phone or computer. Your birth
details are not sent to a server and are **not stored**. Close the page
and they are gone.

The calculation uses the **Swiss Ephemeris** — the same astronomical
engine used by professional astrology software around the world — in a
version that runs inside the browser (swisseph-wasm 0.1.0). It works out
where the Sun, Moon and planets actually were in the sky at the moment
you were born.

## The settings we use — printed on every chart

A kundli is not just astronomy. A few traditional settings decide how
the sky positions are turned into a chart, and different websites choose
different settings — often without telling you. We print ours on every
chart and every PDF:

- **Ayanamsa: Lahiri**, with its exact value for your chart
  (for example, 23.8069°). The ayanamsa is the shift between the Western
  (tropical) sky and the sidereal zodiac used in Vedic astrology.
- **Rahu and Ketu: Mean node** by default. Rahu and Ketu are not
  physical planets but moving points, and there are two standard ways to
  place them — the smooth "mean" position and the wobbling "true"
  position. We use the mean node. If you prefer the true node, there is
  a clearly labelled switch on the chart — the two are never mixed in
  one chart.
- **Engine: Swiss Ephemeris** (via swisseph-wasm 0.1.0), checked against
  the PyJHora 5.0.6 reference implementation.

That strip of small print at the bottom of your chart is deliberate.
Most sites hide these choices. We show them, so anyone can reproduce —
or challenge — our numbers.

## Why another site may show a slightly different chart

If you compare your KundliVed chart with another website and something
differs, it is almost always one of these reasons — not a calculation
mistake:

1. **A different ayanamsa.** "Lahiri" itself has small variants, and
   some sites use Raman, KP or other ayanamsas. Even a small difference
   moves every planet by that amount.
2. **Mean node vs true node.** This changes only Rahu and Ketu, but it
   can move them by more than a degree — enough to change their sign or
   house in a close case.
3. **A different lagna (ascendant) method.** The lagna moves fast —
   about one degree every four minutes — so small method or time
   differences show up here first.

We have measured this ourselves. Our numbers agree with **Prokerala,
AstroSage and GrahAI within 0.01–0.05°** — a fraction of one
arc-minute to three arc-minutes. Two well-known sites, **Drik Panchang
and AstroYogi, show a lagna about +0.17° and +0.20° ahead** of the value
the Swiss Ephemeris consensus produces. That is their offset, from
their own method — not an error in our chart, and not something we
silently copy.

## How we test our own numbers

We do not ask you to trust us. We test the engine the way software is
supposed to be tested:

- **A golden chart.** One birth chart is frozen as a reference, with
  every value recorded in advance. After **every** change to the site,
  the engine must reproduce that chart exactly, or the change does not
  go live.
- **21 out of 21** foundation checks passed when the engine was first
  proven, and **58 out of 58** checks passed for the full chart page —
  planet positions, the Navamsa (D9), the birth Panchanga, the
  Vimshottari dasha dates, and the warning flags.
- **Five independent engines agree.** Before launch, we benchmarked our
  calculations against five separate astrology engines (PyJHora,
  vedaksha, vedic-astrology-toolkit, dashaflow and jyotipy), built on
  three different astronomical systems. **All planets agreed within
  0.006°** — about 20 arc-seconds, less than the width of a hair at
  arm's length.
- **Spot checks across centuries and continents.** Test charts for
  Delhi 1950, London 2000 and Chennai 1985 all matched the reference
  implementation to within 0.0001°.

## Close calls are flagged, not hidden

Sometimes a planet sits almost exactly on the border between two signs.
Then even a one-minute difference in birth time can change its sign —
and everything read from it.

When that happens, **your chart carries a warning** saying which planet
is on the edge, how close it is, and what would change.

Our own golden chart is the honest example. Its Moon sits at **Virgo
29.99°** — just 20 arc-seconds (0.0055°) from the edge of Libra. The
Moon crosses into Libra at a birth time only about **37 seconds
later**. So for that birth, "Moon in Virgo" and "Moon in Libra" are
both defensible readings of a rounded birth time, and Moon-based
results (the Moon sign, Moon dashas, Moon-based yogas) must be read
with that in mind. We flag it on the chart itself rather than quietly
picking one answer.

## What we do not do perfectly yet — stated plainly

- **Panchanga timing.** The Panchanga on your chart (tithi, yoga,
  karana) is calculated for the **exact moment of birth**. The classical
  method sometimes takes the tithi at **sunrise** instead, which can
  give a different tithi. We will label which one your chart uses; until
  then, treat the birth-moment value as exactly that.
- **Very old birth dates and wartime years.** For Indian places we
  currently apply today's standard time (IST, UTC+5:30). That is correct
  for modern births, but **before 1906** Indian towns used local mean
  time, and the wartime years (1942 and 1962) used a different offset.
  Those historical timezones are **not yet modelled**, so charts for
  those periods may be off by some minutes of time.
- **Places list.** Our built-in list is a starter set of Indian cities
  and towns. If your birthplace is not in it, you can still make an
  accurate chart by entering its latitude, longitude and timezone
  manually.

We would rather list these limits here than let you discover them.

## One last thing

KundliVed is a calculation tool. Its charts are offered **for study and
guidance only; no outcome is promised.** The numbers are checked as
carefully as we know how — what you make of them is yours.
