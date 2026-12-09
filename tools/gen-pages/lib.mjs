/**
 * lib.mjs — Phase C generation library.
 *
 * Everything here computes through the site's OWN engine modules
 * (site/js/*) — the same code the app and the Node test suites run.
 * One source of truth: a generated page can never disagree with the
 * calculator, and verify-phaseC.mjs proves it by sampling.
 */
import { createKundliEngine, SIGNS, NAKSHATRAS, TITHI_NAMES, YOGA_NAMES, VIM_ORDER, karanaOf, navamsaSign, norm360 } from "../../site/js/kundli.js";
import { dailyPanchanga, transitRowsAt, jdForLocalCivil } from "../../site/js/daily.js";
import { abhijitMuhurta, dayTimings } from "../../site/js/dailyplus.js";
import { nextEclipses } from "../../site/js/skypack.js";
import { festivalCalendar } from "../../site/js/festivals.js";
import { periodRashifal, dailyRashifal } from "../../site/js/rashifal-period.js";
import { scanMuhurta, MUHURTA_PRESETS } from "../../site/js/muhurta-scan.js";
import { PADA_SYLLABLES } from "../../site/js/features.js";
import { PLACES } from "../../site/js/places.js";
import { slugify, isoOf } from "./template.mjs";

export { SIGNS, NAKSHATRAS, TITHI_NAMES, YOGA_NAMES, VIM_ORDER, PADA_SYLLABLES, slugify, isoOf };

let _engine = null;
export async function getEngine() {
  if (!_engine) _engine = await createKundliEngine();
  return _engine;
}

/** Top cities for static pages: India's 25 largest/search-heaviest
 *  panchanga cities from the site gazetteer, plus Hisar (the project's
 *  home city). All Asia/Kolkata — no DST in the generated window. */
const TOP_CITY_NAMES = [
  "Delhi", "Mumbai", "Chennai", "Kolkata", "Bengaluru", "Hyderabad",
  "Ahmedabad", "Pune", "Surat", "Jaipur", "Lucknow", "Kanpur", "Nagpur",
  "Indore", "Patna", "Vadodara", "Bhopal", "Coimbatore", "Ludhiana",
  "Agra", "Nashik", "Faridabad", "Meerut", "Rajkot", "Varanasi", "Hisar",
];
export const GEN_CITIES = TOP_CITY_NAMES.map((name) => {
  const p = PLACES.find((x) => x.name === name);
  if (!p) throw new Error(`gazetteer is missing ${name}`);
  return {
    name: p.name, state: p.state, lat: p.lat, lon: p.lon,
    tzOffsetMinutes: 330, iana: "Asia/Kolkata", slug: slugify(p.name),
  };
});
export const DELHI = GEN_CITIES[0];

/** Combined round: the daily landing families (Rahu Kaal / Choghadiya /
 *  Panchang Today) cover the top 40 Indian cities. The owner's list
 *  named 14 additions to the 26 above, but 12 of them (Lucknow,
 *  Indore, Surat, Nagpur, Bhopal, Patna, Vadodara, Ludhiana, Agra,
 *  Nashik, Faridabad, Meerut) were already in the 26 — only
 *  Chandigarh and Ghaziabad are genuinely new there. The remaining
 *  12 places to reach 40 are the next-largest gazetteer cities:
 *  Prayagraj, Jodhpur, Madurai, Ranchi, Raipur, Guwahati, Kochi,
 *  Thiruvananthapuram, Amritsar, Dehradun, Gorakhpur, Gwalior.
 *  All Asia/Kolkata, coordinates from the curated gazetteer. */
const CITY40_EXTRA = [
  "Chandigarh", "Ghaziabad", "Prayagraj", "Jodhpur", "Madurai",
  "Ranchi", "Raipur", "Guwahati", "Kochi", "Thiruvananthapuram",
  "Amritsar", "Dehradun", "Gorakhpur", "Gwalior",
];
export const CITY40 = [...TOP_CITY_NAMES, ...CITY40_EXTRA].map((name) => {
  const p = PLACES.find((x) => x.name === name);
  if (!p) throw new Error(`gazetteer is missing ${name}`);
  return {
    name: p.name, state: p.state, lat: p.lat, lon: p.lon,
    tzOffsetMinutes: 330, iana: "Asia/Kolkata", slug: slugify(p.name),
  };
});

/** A city-day's full timing record for the daily landing pages:
 *  computeDay's panchanga limbs plus the dayTimings sequences
 *  (Choghadiya day/night, Hora day, Rahu/Yamaganda/Gulika windows)
 *  with every time formatted HH:MM. Same engine, same values the
 *  app's Daily view shows. */
export function computeDayFull(engine, city, y, m, d) {
  const rec = computeDay(engine, city, y, m, d);
  const place = { lat: city.lat, lon: city.lon, tzOffsetMinutes: city.tzOffsetMinutes };
  const dt = dayTimings(engine, place, y, m, d);
  const fmt = (h) => (h === null || h === undefined || Number.isNaN(h) ? null
    : `${String(Math.floor(h)).padStart(2, "0")}:${String(Math.floor((h - Math.floor(h)) * 60)).padStart(2, "0")}`);
  const seg = (s) => ({ name: s.name, good: s.good, start: fmt(s.start), end: fmt(s.end) });
  return {
    ...rec,
    dayLengthH: dt.polar ? null : dt.dayLen,
    choghadiyaDay: dt.choghadiya.filter((c) => !c.night).map(seg),
    choghadiyaNight: dt.choghadiya.filter((c) => c.night).map(seg),
    horaDay: dt.hora.filter((x) => !x.night).map((x) => ({ lord: x.lordName, good: x.good, start: fmt(x.start), end: fmt(x.end) })),
    yamaganda: dt.trikalam ? `${fmt(dt.trikalam.yamaganda.start)} – ${fmt(dt.trikalam.yamaganda.end)}` : null,
    gulika: dt.trikalam ? `${fmt(dt.trikalam.gulika.start)} – ${fmt(dt.trikalam.gulika.end)}` : null,
  };
}

/** One day's full public record for a city — the exact object the
 *  static JSON API publishes and the panchanga pages render. */
export function computeDay(engine, city, y, m, d) {
  const place = { lat: city.lat, lon: city.lon, tzOffsetMinutes: city.tzOffsetMinutes };
  const p = dailyPanchanga(engine, place, y, m, d);
  const ab = abhijitMuhurta(engine, place, y, m, d);
  const fmt = (h) => (h === null || h === undefined ? null
    : `${String(Math.floor(h)).padStart(2, "0")}:${String(Math.floor((h - Math.floor(h)) * 60)).padStart(2, "0")}`);
  return {
    date: p.dateISO,
    city: city.name,
    citySlug: city.slug,
    place: { lat: city.lat, lon: city.lon, timezone: city.iana, utcOffsetMinutes: city.tzOffsetMinutes },
    vara: p.vara,
    sunrise: p.sunrise,
    sunset: p.sunset,
    tithi: p.tithi,
    tithiNo: p.tithiNo,
    nakshatra: { name: p.nakshatra.name, pada: p.nakshatra.pada, lord: p.nakshatra.lord },
    yoga: p.yoga,
    karana: p.karana,
    moonSign: p.moonSign,
    rahuKaal: p.rahuKaal,
    abhijitMuhurta: ab.polar ? null : `${fmt(ab.start)} – ${fmt(ab.end)}`,
  };
}

export function computeFestivals(engine, year) {
  const place = { lat: DELHI.lat, lon: DELHI.lon, tzOffsetMinutes: 330 };
  return festivalCalendar(engine, place, year);
}

export function computeRashifal(engine, kind, anchor) {
  return periodRashifal(engine, kind, anchor, 330);
}

export function computeDailyRashifal(engine, anchor, lang = "en") {
  return dailyRashifal(engine, anchor, 330, lang);
}

// ---- Phase B Pack 2: per-event muhurta finder pages ----
// The pages are computed by the SAME scanner the app runs
// (js/muhurta-scan.js) in its chart-free mode: no birth Moon exists
// for a static page, so the personal filters (Tara Bala, Chandra
// Bala) are not applied — the scanner reports personalApplied:
// false and the pages print that disclosure beside the windows.
// Windows = the preset's chart-independent filters only, computed
// with the default (PyJHora disc-centre) sunrise convention. Never
// a "best day" verdict.
export const MUHURTA_CITIES = ["Delhi", "Mumbai", "Chennai", "Kolkata", "Bengaluru"]
  .map((n) => GEN_CITIES.find((c) => c.name === n));
export { MUHURTA_PRESETS };
export function computeMuhurta(engine, activity, city, startISO, days = 90) {
  const [y, m, d] = startISO.split("-").map(Number);
  return scanMuhurta(engine, {
    place: { lat: city.lat, lon: city.lon, tzOffsetMinutes: city.tzOffsetMinutes },
    year: y, month: m, day: d, days, activity,
    natalNakIdx: null, natalMoonSign: null,
  });
}

/** Nakshatra reference data, all derived from engine constants and
 *  the engine's own navamsa function (no hand-typed astrology). */
export function nakshatraInfo(n) {
  const SPAN = 360 / 27;
  const start = n * SPAN;
  const padas = [];
  for (let p = 0; p < 4; p++) {
    const pStart = start + p * (SPAN / 4);
    padas.push({
      pada: p + 1,
      startDeg: pStart,
      endDeg: pStart + SPAN / 4,
      syllable: PADA_SYLLABLES[n][p],
      navamsaSign: SIGNS[navamsaSign(pStart + SPAN / 8)],
    });
  }
  const signsSpanned = [...new Set([Math.floor(start / 30), Math.floor((start + SPAN - 1e-9) / 30)])]
    .map((s) => SIGNS[s]);
  return {
    index: n, name: NAKSHATRAS[n], lord: VIM_ORDER[n % 9],
    startDeg: start, endDeg: start + SPAN, signsSpanned, padas,
  };
}

/** Tithi reference data: paksha, elongation span, and the two karanas
 *  that fall inside the tithi (from the engine's karanaOf). */
export function tithiInfo(t) { // t = 1..30
  const elongStart = (t - 1) * 12;
  return {
    no: t,
    name: TITHI_NAMES[t - 1],
    paksha: t === 15 ? "Purnima (full moon)" : t === 30 ? "Amavasya (new moon)"
      : t < 15 ? "Shukla Paksha (waxing)" : "Krishna Paksha (waning)",
    elongStart, elongEnd: elongStart + 12,
    karanas: [karanaOf(elongStart + 0.1), karanaOf(elongStart + 6.1)],
  };
}

export { dayTimings };

const fmtH = (h) => (h === null || h === undefined || Number.isNaN(h) ? null
  : `${String(Math.floor(h)).padStart(2, "0")}:${String(Math.round((h - Math.floor(h)) * 60) % 60).padStart(2, "0")}`);

/** The four headline ayanamsas at an instant, read through the same
 *  Swiss sidereal modes the app's explorer uses. Returns
 *  [{key, label, value}] in degrees. */
export function ayanamsaValues(engine, jdUt) {
  const swe = engine.swe;
  const wanted = [
    ["lahiri", "Lahiri (Chitrapaksha)", "SE_SIDM_LAHIRI"],
    ["kp", "KP (Krishnamurti)", "SE_SIDM_KRISHNAMURTI"],
    ["raman", "Raman", "SE_SIDM_RAMAN"],
    ["truechitra", "True Chitra", "SE_SIDM_TRUE_CITRA"],
  ];
  const out = [];
  for (const [key, label, modeName] of wanted) {
    swe.set_sid_mode(swe[modeName], 0, 0);
    out.push({ key, label, value: swe.get_ayanamsa_ut(jdUt) });
  }
  swe.set_sid_mode(swe.SE_SIDM_LAHIRI, 0, 0);
  return out;
}

/** Tropical longitude of a body at a JD (elongation work is
 *  ayanamsa-independent, so tropical is the right frame). */
function tropLon(engine, jd, body) {
  const r = engine.swe.calc_ut(jd, body, engine.swe.SEFLG_SWIEPH);
  return r ? r[0] : null; // this wrapper returns the xx array directly
}

/** Start/end (local civil hours, may exceed 24 / be negative) of the
 *  tithi that prevails at local midnight starting the given date —
 *  found by bisecting the Moon–Sun elongation with the raw Swiss
 *  functions, the same data the engine's panchanga is built from. */
export function tithiWindow(engine, y, m, d, tzOffsetMinutes) {
  const swe = engine.swe;
  const jd0 = jdForLocalCivil(engine, y, m, d, 0, tzOffsetMinutes);
  const elong = (jd) => norm360(tropLon(engine, jd, swe.SE_MOON) - tropLon(engine, jd, swe.SE_SUN));
  const e0 = elong(jd0);
  // Continuous elongation near jd0 (the Moon gains 10.7–15.3°/day and
  // never reverses, so within ±3 days the unwrap is unambiguous).
  const elongCont = (jd) => {
    let delta = norm360(elong(jd) - e0);
    if (delta > 180) delta -= 360;
    return e0 + delta;
  };
  const idx = Math.floor(e0 / 12);
  const lo = idx * 12, hi = lo + 12;
  const bisect = (target, a, b) => { // elongCont(a) <= target <= elongCont(b)
    for (let i = 0; i < 60; i++) {
      const mid = (a + b) / 2;
      if (elongCont(mid) < target) a = mid; else b = mid;
    }
    return (a + b) / 2;
  };
  const startJd = bisect(lo, jd0 - 2.5, jd0);
  const endJd = bisect(hi, jd0, jd0 + 2.5);
  const toLocal = (jd) => {
    const hours = (jd - jd0) * 24;
    const dayOff = Math.floor(hours / 24);
    return { time: fmtH(hours - dayOff * 24), dayOffset: dayOff };
  };
  const s = toLocal(startJd), e = toLocal(endJd);
  // Neighbouring edges too, so the caller can select the window of
  // the tithi that prevails at SUNRISE (the panchanga tithi), which
  // can be one ahead of / behind the midnight tithi.
  const prev = toLocal(bisect(lo - 12, jd0 - 3.5, jd0));
  const next = toLocal(bisect(hi + 12, jd0, jd0 + 3.5));
  return {
    tithiNo: idx + 1, start: s.time, startDayOffset: s.dayOffset, end: e.time, endDayOffset: e.dayOffset,
    prevStart: prev.time, prevStartDayOffset: prev.dayOffset, nextEnd: next.time, nextEndDayOffset: next.dayOffset,
  };
}

/** Saturn's sidereal sign runs over a date range, by daily sampling
 *  at noon UT through the app's own transit computation. Returns
 *  [{sign, signName, fromISO, toISO}] with day precision. */
export function saturnRuns(engine, fromISO, toISO) {
  const runs = [];
  let cur = null;
  let iso = fromISO;
  while (iso <= toISO) {
    const [y, m, d] = iso.split("-").map(Number);
    const jd = jdForLocalCivil(engine, y, m, d, 12, 0);
    const sat = transitRowsAt(engine, jd).find((r) => r.name === "Saturn");
    if (!cur || cur.sign !== sat.sign) {
      if (cur) { cur.toISO = iso; runs.push(cur); }
      cur = { sign: sat.sign, signName: sat.signName, fromISO: iso, toISO: iso };
    } else cur.toISO = iso;
    const t = new Date(Date.UTC(y, m - 1, d) + 86400000);
    iso = `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, "0")}-${String(t.getUTCDate()).padStart(2, "0")}`;
  }
  if (cur) runs.push(cur);
  return runs;
}

/** All eclipses (solar + lunar) whose maximum falls inside a year,
 *  via the app's own skypack search (Swiss eclipse functions). */
export function eclipsesOfYears(engine, years) {
  const out = [];
  for (const year of years) {
    const jdStart = engine.swe.julday(year, 1, 1, 0);
    const jdEnd = engine.swe.julday(year + 1, 1, 1, 0);
    let { solar, lunar } = nextEclipses(engine, jdStart, 8);
    const conv = (jd) => new Date((jd - 2440587.5) * 86400000).toISOString().slice(0, 10);
    for (const e of [...solar.map((x) => ({ ...x, kind: "Solar" })), ...lunar.map((x) => ({ ...x, kind: "Lunar" }))]) {
      if (e.jd >= jdStart && e.jd < jdEnd) out.push({ ...e, dateISO: conv(e.jd) });
    }
  }
  return out.sort((a, b) => a.jd - b.jd);
}

export const fmtDeg = (deg) => {
  const d = Math.floor(deg), m = Math.round((deg - d) * 60);
  return m === 60 ? `${d + 1}°00′` : `${d}°${String(m).padStart(2, "0")}′`;
};
export { norm360 };
