// KundliVed — Batch 3: the 30-day Muhurta scanner (worker job
// SCAN_MUHURTA). This is a LOOP over the site's existing single-day
// Daily modules — dailyPanchanga, dayTimings, bhadraWindows,
// panchakaPeriod (all PyJHora-mirrored, Stage-A verified) plus the
// Tara Bala / Chandra Bala rules — never a second implementation.
//
// HONESTY RULE (owner's, printed on the panel): the scanner lists
// FILTER WINDOWS only. An "activity" is a declared preset = a named
// set of the classical filters below; the preset definitions are
// printed in the panel's Math & Source note. The scanner never
// ranks days and never calls any day "best" or "auspicious" — a day
// either passes every filter in the preset or it is not listed.
//
// Segment filter (all presets, from the Daily page's Muhurta Shuddhi
// panel): a DAYTIME Gauri Choghadiya segment that is favourable
// (good) and overlaps neither Rahu Kaal nor any Bhadra (Vishti)
// window of that day. The Business preset additionally restricts the
// segment names to Labha / Amrit / Shubha, exactly as the Shuddhi
// panel's business filter does. Day filters per preset:
//   travel   — Tara Bala favourable; Panchaka not running
//              (the Shuddhi travel panel's printed cautions, applied
//              as filters)
//   business — Chandra Bala favourable
//   study    — Tara Bala favourable AND Chandra Bala favourable
//   marriage — Tara Bala favourable AND Chandra Bala favourable AND
//              Panchaka not running
// Tara/Chandra Bala use the person's natal Moon nakshatra + sign
// (from the active chart) against the day's sunrise Moon, the same
// inputs the Daily page's Bala panel uses.

import { SIGNS } from "./kundli.js";
import { dailyPanchanga } from "./daily.js";
import { dayTimings, bhadraWindows, panchakaPeriod, taraBala, chandraBala } from "./dailyplus.js";

export const MUHURTA_ACTIVITIES = ["travel", "business", "study", "marriage"];

export const MUHURTA_PRESETS = {
  travel: {
    label: "Travel",
    segmentNames: null, // any favourable Choghadiya
    dayFilters: ["tara", "panchaka"],
    definition: "Daytime favourable Choghadiya outside Rahu Kaal and Bhadra; Tara Bala favourable for your birth star; Panchaka (Moon in Aquarius–Pisces) not running.",
  },
  business: {
    label: "Business / venture start",
    segmentNames: ["Labha", "Amrit", "Shubha"],
    dayFilters: ["chandra"],
    definition: "Daytime Labha, Amrit or Shubha Choghadiya outside Rahu Kaal and Bhadra; Chandra Bala favourable (transit Moon in houses 1, 3, 6, 7, 10, 11 from your birth Moon sign).",
  },
  study: {
    label: "Study / exam start",
    segmentNames: null,
    dayFilters: ["tara", "chandra"],
    definition: "Daytime favourable Choghadiya outside Rahu Kaal and Bhadra; Tara Bala favourable AND Chandra Bala favourable.",
  },
  marriage: {
    label: "Marriage",
    segmentNames: null,
    dayFilters: ["tara", "chandra", "panchaka"],
    definition: "Daytime favourable Choghadiya outside Rahu Kaal and Bhadra; Tara Bala favourable AND Chandra Bala favourable; Panchaka not running. (A full marriage muhurta also weighs tithi, nakshatra and both charts — this is a first screen only.)",
  },
};

const overlaps = (a, b, c, d) => a < d && c < b;

function nextDate(y, m, d) {
  const t = new Date(Date.UTC(y, m - 1, d) + 86400000);
  return [t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()];
}

// Scan `days` civil days starting at (y, m, d) at `place`
// ({ lat, lon, tzOffsetMinutes }). natalNakIdx / natalMoonSign are
// the person's birth nakshatra index (0–26) and Moon sign (0–11).
//
// Phase B Pack 2 additions:
//  - sunMode ("disc" | "limb") threads the Daily view's sunrise
//    convention through the single-day functions, so a scan always
//    agrees with the page it was launched from.
//  - Chart-free mode: natalNakIdx AND natalMoonSign both null. The
//    personal filters (Tara Bala, Chandra Bala) cannot be computed
//    without a birth Moon, so they are NOT applied — the result says
//    personalApplied: false, per-day tara/chandra are null, and a
//    day passes on the preset's chart-independent filters only
//    (segment filter + Panchaka where the preset declares it). This
//    mode exists for the static per-event finder pages, which print
//    exactly this disclosure beside the windows. Passing exactly one
//    of the pair is a caller bug and still throws.
export function scanMuhurta(engine, { place, year, month, day, days = 30, activity, natalNakIdx, natalMoonSign, sunMode = "disc" }) {
  const preset = MUHURTA_PRESETS[activity];
  if (!preset) throw new Error(`Unknown muhurta activity: ${activity}`);
  const personal = natalNakIdx !== null && natalNakIdx !== undefined;
  if (personal !== (natalMoonSign !== null && natalMoonSign !== undefined)) {
    throw new Error("scanMuhurta: natal nakshatra and Moon sign must be given together (or both null for a chart-free scan)");
  }
  if (personal) {
    if (!Number.isInteger(natalNakIdx) || natalNakIdx < 0 || natalNakIdx > 26) throw new Error("scanMuhurta: natal nakshatra index required (0–26)");
    if (!Number.isInteger(natalMoonSign) || natalMoonSign < 0 || natalMoonSign > 11) throw new Error("scanMuhurta: natal Moon sign required (0–11)");
  }
  const appliedFilters = preset.dayFilters.filter((f) => personal || (f !== "tara" && f !== "chandra"));
  const swe = engine.swe;
  const out = [];
  let [y, m, d] = [year, month, day];
  for (let i = 0; i < days; i++) {
    const dp = dailyPanchanga(engine, place, y, m, d, sunMode);
    const tb = personal ? taraBala(natalNakIdx, dp.nakshatra.index) : null;
    const moonSignIdx = SIGNS.indexOf(dp.moonSign);
    const cb = personal ? chandraBala(natalMoonSign, moonSignIdx) : null;
    const t = dayTimings(engine, place, y, m, d, sunMode);
    const dateISO = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    if (t.polar) {
      out.push({ dateISO, polar: true, pass: false, windows: [],
        tara: tb ? { name: tb.name, good: tb.good } : null,
        chandra: cb ? { house: cb.house, favourable: cb.favourable } : null,
        panchakaActive: null });
      [y, m, d] = nextDate(y, m, d);
      continue;
    }
    const pk = panchakaPeriod(engine, place, y, m, d);
    // Bhadra windows as local hours from local midnight (the same
    // conversion the COMPUTE_DAILY bundle uses).
    const jd0Ut = swe.julday(y, m, d, 0) - place.tzOffsetMinutes / 1440;
    const bhadra = bhadraWindows(engine, place, y, m, d).map((w) => ({
      start: (w.startJd - jd0Ut) * 24, end: (w.endJd - jd0Ut) * 24,
    }));
    const segOk = (c) => c.good
      && (!preset.segmentNames || preset.segmentNames.includes(c.name))
      && !overlaps(c.start, c.end, t.trikalam.rahu.start, t.trikalam.rahu.end)
      && !bhadra.some((w) => overlaps(c.start, c.end, w.start, w.end));
    const windows = t.choghadiya
      .filter((c) => !c.night && segOk(c))
      .map((c) => ({ name: c.name, start: c.start, end: c.end }));
    const dayOk = appliedFilters.every((f) =>
      f === "tara" ? tb.good : f === "chandra" ? cb.favourable : !pk.active);
    out.push({
      dateISO, polar: false, pass: dayOk && windows.length > 0, windows,
      tara: tb ? { name: tb.name, good: tb.good } : null,
      chandra: cb ? { house: cb.house, favourable: cb.favourable } : null,
      panchakaActive: pk.active,
    });
    [y, m, d] = nextDate(y, m, d);
  }
  return { activity, personalApplied: personal, appliedFilters, days: out, passedCount: out.filter((r) => r.pass).length };
}
