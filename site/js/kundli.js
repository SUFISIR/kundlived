/**
 * kundli.js — Vedic kundli calculation layer (Phase 1).
 *
 * Our own JavaScript Jyotish layer on top of the Swiss Ephemeris
 * (official `swe3wasm` 3.2.0 = Swiss Ephemeris 3.02.00, vendored in
 * lib/swe3-3.2.0/, AGPL-3.0-or-later, via js/swe3-adapter.js). Runs identically in the browser
 * and in Node (used by tests/verify.mjs).
 *
 * Locked conventions (owner-approved 2026-12-06, see project README):
 *   - Ayanamsa: Lahiri
 *   - Rahu/Ketu: MEAN node
 *   - Houses: whole-sign from Lagna
 *   - Vimshottari dates mirror PyJHora 5.0.8 exactly: PyJHora's default
 *     "true tropical year" method, where every dasha boundary is the
 *     moment the tropical Sun completes the corresponding arc
 *     (swe_solcross_ut). Verified against PyJHora in tests/verify.mjs.
 *
 * No birth data ever leaves the device: this module is pure local
 * computation.
 */
import SwissEph, { EPHEMERIS_JD_MIN, EPHEMERIS_JD_MAX } from "./swe3-adapter.js";

export const SIGNS = [
  "Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra",
  "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces",
];
export const SIGN_SHORT = ["Ar", "Ta", "Ge", "Ca", "Le", "Vi", "Li", "Sc", "Sa", "Cp", "Aq", "Pi"];

export const NAKSHATRAS = [
  "Ashwini", "Bharani", "Krittika", "Rohini", "Mrigashira", "Ardra",
  "Punarvasu", "Pushya", "Ashlesha", "Magha", "Purva Phalguni",
  "Uttara Phalguni", "Hasta", "Chitra", "Swati", "Vishakha", "Anuradha",
  "Jyeshtha", "Moola", "Purva Ashadha", "Uttara Ashadha", "Shravana",
  "Dhanishta", "Shatabhisha", "Purva Bhadrapada", "Uttara Bhadrapada",
  "Revati",
];

/** Vimshottari lords in cycle order, with their years (total 120). */
export const VIMSHOTTARI = [
  { name: "Ketu", years: 7 },
  { name: "Venus", years: 20 },
  { name: "Sun", years: 6 },
  { name: "Moon", years: 10 },
  { name: "Mars", years: 7 },
  { name: "Rahu", years: 18 },
  { name: "Jupiter", years: 16 },
  { name: "Saturn", years: 19 },
  { name: "Mercury", years: 17 },
];
export const VIM_YEARS = Object.fromEntries(VIMSHOTTARI.map((v) => [v.name, v.years]));
export const VIM_ORDER = VIMSHOTTARI.map((v) => v.name);

export const TITHI_NAMES = [
  "Pratipada", "Dwitiya", "Tritiya", "Chaturthi", "Panchami", "Shashthi",
  "Saptami", "Ashtami", "Navami", "Dashami", "Ekadashi", "Dwadashi",
  "Trayodashi", "Chaturdashi", "Purnima",
  "Pratipada", "Dwitiya", "Tritiya", "Chaturthi", "Panchami", "Shashthi",
  "Saptami", "Ashtami", "Navami", "Dashami", "Ekadashi", "Dwadashi",
  "Trayodashi", "Chaturdashi", "Amavasya",
];

export const YOGA_NAMES = [
  "Vishkambha", "Priti", "Ayushman", "Saubhagya", "Shobhana", "Atiganda",
  "Sukarma", "Dhriti", "Shula", "Ganda", "Vriddhi", "Dhruva", "Vyaghata",
  "Harshana", "Vajra", "Siddhi", "Vyatipata", "Variyan", "Parigha",
  "Shiva", "Siddha", "Sadhya", "Shubha", "Shukla", "Brahma", "Indra",
  "Vaidhriti",
];

const KARANA_MOVABLE = ["Bava", "Balava", "Kaulava", "Taitila", "Gara", "Vanija", "Vishti"];
export const VARA_NAMES = [
  "Sunday (Ravivara)", "Monday (Somavara)", "Tuesday (Mangalavara)",
  "Wednesday (Budhavara)", "Thursday (Guruvara)", "Friday (Shukravara)",
  "Saturday (Shanivara)",
];

const GRAHAS = [
  { name: "Sun", abbr: "Su", body: "SE_SUN" },
  { name: "Moon", abbr: "Mo", body: "SE_MOON" },
  { name: "Mars", abbr: "Ma", body: "SE_MARS" },
  { name: "Mercury", abbr: "Me", body: "SE_MERCURY" },
  { name: "Jupiter", abbr: "Ju", body: "SE_JUPITER" },
  { name: "Venus", abbr: "Ve", body: "SE_VENUS" },
  { name: "Saturn", abbr: "Sa", body: "SE_SATURN" },
  // Rahu's body is chosen per chart from input.nodeType ("mean" default,
  // "true" when the visitor flips the node toggle on the page).
  { name: "Rahu", abbr: "Ra", body: "SE_MEAN_NODE" },
];

const NAK_SPAN = 360 / 27; // 13°20′
const AVG_GREGORIAN_YEAR = 365.2425; // PyJHora const.average_gregorian_year (seed stepping only)

export const norm360 = (x) => ((x % 360) + 360) % 360;

export function signOf(abs) { return Math.floor(norm360(abs) / 30); }
export function degInSign(abs) { return norm360(abs) % 30; }

export function nakshatraOf(abs) {
  const a = norm360(abs);
  const index = Math.floor(a / NAK_SPAN);
  const within = a - index * NAK_SPAN;
  const pada = Math.floor(within / (NAK_SPAN / 4)) + 1;
  return { index, name: NAKSHATRAS[index], pada, lord: VIM_ORDER[index % 9], within };
}

/** Classical Parashari navamsa sign (0-11) for an absolute sidereal longitude. */
export function navamsaSign(abs) {
  const a = norm360(abs);
  const sign = Math.floor(a / 30);
  const part = Math.floor((a % 30) / (30 / 9)); // 0..8
  const modality = sign % 3; // 0 movable, 1 fixed, 2 dual
  const start = modality === 0 ? sign : modality === 1 ? (sign + 8) % 12 : (sign + 4) % 12;
  return (start + part) % 12;
}

export function karanaOf(elongation) {
  const half = Math.floor(norm360(elongation) / 6); // 0..59
  if (half === 0) return "Kimstughna";
  if (half === 57) return "Shakuni";
  if (half === 58) return "Chatushpada";
  if (half === 59) return "Naga";
  return KARANA_MOVABLE[(half - 1) % 7];
}

/** Validate a chart/daily input; throws honest RangeError. Shared by
 * engine, forms (via worker error), matching, Daily and share links. */
export function validateChartInput(input, { daily=false }={}) {
  if (!input || typeof input!=="object") throw new RangeError("Invalid input: missing date, time or place.");
  const {year,month,day,hour=12,minute=0,second=0,tzOffsetMinutes,lat,lon}=input;
  const nums={year,month,day,hour,minute,second,tzOffsetMinutes,lat,lon};
  for (const [k,v] of Object.entries(nums)) if (typeof v!=="number"||!Number.isFinite(v)) throw new RangeError(`Invalid ${k}: must be a finite number.`);
  if (!Number.isInteger(year)||year<1200||year>2399) throw new RangeError("Year is outside the ephemeris range: must be a whole year from 1200 to 2399 ( the first/last days at extreme timezones may still fall outside and are refused, not approximated).");
  if (!Number.isInteger(month)||month<1||month>12) throw new RangeError("Month must be 1–12.");
  const dim=new Date(Date.UTC(year,month,0)).getUTCDate();
  if (!Number.isInteger(day)||day<1||day>dim) throw new RangeError(`Day must be 1–${dim} for ${year}-${String(month).padStart(2,"0")}; invalid dates are not rolled over.`);
  if (!Number.isInteger(hour)||hour<0||hour>23) throw new RangeError("Hour must be 0–23.");
  if (!Number.isInteger(minute)||minute<0||minute>59) throw new RangeError("Minute must be 0–59.");
  if (!(second>=0&&second<60)) throw new RangeError("Second must be 0–59.");
  if (lat<-90||lat>90) throw new RangeError("Latitude must be between -90 and 90.");
  if (lon<-180||lon>180) throw new RangeError("Longitude must be between -180 and 180.");
  if (tzOffsetMinutes<-840||tzOffsetMinutes>840) throw new RangeError("Timezone offset must be between UTC-14:00 and UTC+14:00.");
  return input;
}

/**
 * Pure-JS mirror of swe.revjul(jd, SE_GREG_CAL) — Julian Day (UT) to
 * { year, month, day, hour } in the Gregorian calendar (Richards'
 * algorithm). Exists so display code can format JDs without holding a
 * Swiss Ephemeris handle (Batch 1: the engine lives in a Web Worker).
 * Parity with swe.revjul(jd,1) (proleptic Gregorian) is asserted in
 * tests/verify-cycle1.mjs including pre-1582 dates.
 */
export function revjulCalc(jd) {
  const jdHalf = jd + 0.5;
  let z = Math.floor(jdHalf);
  const f = jdHalf - z;
  // Finding 7: Swiss revjul(jd, SE_GREG_CAL=1) is proleptic Gregorian at
  // every date (verified 1200/1500/1582); apply the Gregorian correction
  // unconditionally so this mirror never differs by 7–10 days pre-1582.
  const alpha = Math.floor((z - 1867216.25) / 36524.25);
  let a = z + 1 + alpha - Math.floor(alpha / 4);
  const b = a + 1524;
  const c = Math.floor((b - 122.1) / 365.25);
  const d = Math.floor(365.25 * c);
  const e = Math.floor((b - d) / 30.6001);
  const dayFloat = b - d - Math.floor(30.6001 * e) + f;
  const month = e < 14 ? e - 1 : e - 13;
  const year = month > 2 ? c - 4716 : c - 4715;
  const day = Math.floor(dayFloat);
  return { year, month, day, hour: (dayFloat - day) * 24 };
}

/**
 * Create the calculation engine (loads the WASM ephemeris once).
 * @returns {Promise<{computeChart: Function, swe: object}>}
 */
export async function createKundliEngine() {
  const swe = new SwissEph();
  await swe.initSwissEph();
  swe.set_sid_mode(swe.SE_SIDM_LAHIRI, 0, 0);
  // Position flags mirror PyJHora 5.0.8's PLANET_FLAGS exactly
  // (utils.set_flags_for_planet_positions defaults): Swiss ephemeris,
  // sidereal, TRUE (geometric) positions — no light-time/aberration
  // shift — no gravitational deflection, no nutation, with speed.
  // Plain apparent positions differ by up to ~0.01° (Mars), which the
  // golden-chart gate (0.01°) is tight enough to catch.
  const FLAGS = swe.SEFLG_SWIEPH | swe.SEFLG_SIDEREAL | swe.SEFLG_TRUEPOS |
    swe.SEFLG_NOGDEFL | swe.SEFLG_NONUT | swe.SEFLG_SPEED;

  const tropicalSun = (jdUt) => swe.calc_ut(jdUt, swe.SE_SUN, swe.SEFLG_SWIEPH)[0];

  /**
   * Mirror of PyJHora drik._get_dhasa_end_jd (TRUE_TROPICAL_YEAR branch):
   * the JD when the tropical Sun has advanced `years` full revolutions
   * (whole years land on the same longitude; the fractional part lands on
   * start_longitude + frac*360), found with swe_solcross_ut.
   */
  // SE3's built-in ephemeris ends at 2400 (and starts at 1200) with no
  // Moshier fallback, so a dasha boundary beyond the edge cannot be a
  // true Sun crossing. There — and only there — the boundary is the
  // mean tropical year (365.24219 d) from the start, which differs
  // from the true crossing by well under a day over a full 120-year
  // Vimshottari cycle; the Method page states this limit.
  const MEAN_TROPICAL_YEAR = 365.24219;
  const inEphemeris = (jd) => jd >= EPHEMERIS_JD_MIN && jd < EPHEMERIS_JD_MAX;

  function dashaEndJd(startJdUt, years) {
    if (years === 0) return startJdUt;
    if (!inEphemeris(startJdUt) || !inEphemeris(startJdUt + years * MEAN_TROPICAL_YEAR)) {
      return startJdUt + years * MEAN_TROPICAL_YEAR;
    }
    const startSun = tropicalSun(startJdUt);
    const frac = years % 1.0;
    const target = norm360(startSun + frac * 360.0);
    const approxDays = years * AVG_GREGORIAN_YEAR;
    const seed = approxDays < 1.0
      ? startJdUt + approxDays - 0.001
      : startJdUt + approxDays - Math.min(30.0, approxDays / 4.0);
    return swe.solcross_ut(target, seed, 0);
  }

  /**
   * Mirror of PyJHora drik._get_dhasa_start_jd (TRUE_TROPICAL_YEAR branch):
   * step back whole years by repeated Sun crossings of the birth Sun
   * longitude, then back the fractional arc.
   */
  function dashaStartJd(birthJdUt, elapsedYears) {
    const birthSun = tropicalSun(birthJdUt);
    const whole = Math.floor(elapsedYears);
    const frac = elapsedYears - whole;
    let anchor = birthJdUt;
    for (let i = 0; i < whole; i++) {
      anchor = inEphemeris(anchor - AVG_GREGORIAN_YEAR)
        ? swe.solcross_ut(birthSun, anchor - AVG_GREGORIAN_YEAR - 1.0, 0)
        : anchor - MEAN_TROPICAL_YEAR;
    }
    if (!inEphemeris(anchor - frac * MEAN_TROPICAL_YEAR)) {
      return anchor - frac * MEAN_TROPICAL_YEAR;
    }
    const target = norm360(birthSun - frac * 360.0);
    const seed = anchor - (frac * AVG_GREGORIAN_YEAR + 15.0);
    return swe.solcross_ut(target, seed, 0);
  }

  /** JD (UT) -> local calendar date parts, given tz offset in minutes east.
   *  hourFloat (local clock hour, 0-24) rides along for callers that
   *  print a local time; fmtDate ignores it, so existing callers are
   *  unaffected. */
  function jdToLocalDate(jdUt, tzOffsetMinutes) {
    const r = swe.revjul(jdUt + tzOffsetMinutes / 1440.0, 1);
    return { year: r.year, month: r.month, day: r.day, hourFloat: r.hour };
  }
  const fmtDate = (p) =>
    `${String(p.year).padStart(4, "0")}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;

  /**
   * Compute a full Phase-1 chart.
   * input: { year, month, day, hour, minute, tzOffsetMinutes, lat, lon }
   * (date/time are the LOCAL birth time at the place; tzOffsetMinutes is
   * minutes east of UTC, e.g. IST = 330.)
   */
  function computeChart(input) {
    validateChartInput(input);
    const { year, month, day, hour, minute, tzOffsetMinutes, lat, lon } = input;
    const nodeType = input.nodeType === "true" ? "true" : "mean";
    // Local -> UTC via epoch arithmetic (handles day/month rollover).
    const utcMs = Date.UTC(year, month - 1, day, hour, minute, input.second || 0) - tzOffsetMinutes * 60000;
    const u = new Date(utcMs);
    const jdUt = swe.julday(
      u.getUTCFullYear(), u.getUTCMonth() + 1, u.getUTCDate(),
      u.getUTCHours() + u.getUTCMinutes() / 60 + u.getUTCSeconds() / 3600,
    );

    if (!(jdUt >= EPHEMERIS_JD_MIN && jdUt < EPHEMERIS_JD_MAX)) {
      throw new Error("Birth moment is outside the ephemeris range: KundliVed computes births whose UTC moment falls within 1200–2399 (so the first days of 1200 / last days of 2399 at extreme timezones are refused) (the Swiss Ephemeris 3 built-in ephemeris); earlier or later dates are not computed rather than approximated.");
    }
    const ayanamsa = swe.get_ayanamsa(jdUt);

    // --- Positions -------------------------------------------------------
    const grahas = [];
    for (const g of GRAHAS) {
      const body = g.name === "Rahu"
        ? (nodeType === "true" ? "SE_TRUE_NODE" : "SE_MEAN_NODE")
        : g.body;
      const r = swe.calc_ut(jdUt, swe[body], FLAGS);
      const abs = norm360(r[0]);
      const gr=makeGraha(g.name, g.abbr, abs, r[3] < 0); gr.speed=r[3]; grahas.push(gr);
    }
    const rahu = grahas.find((g) => g.name === "Rahu");
    const ketuAbs = norm360(rahu.abs + 180);
    // Finding 3: true node is direct ~25% of the time; use speed sign.
    // Mean node speed is always negative, so mean mode is unchanged.
    const ketu=makeGraha("Ketu", "Ke", ketuAbs, rahu.speed < 0); ketu.speed=rahu.speed; grahas.push(ketu);
    rahu.retrograde = rahu.speed < 0;

    // --- Lagna -----------------------------------------------------------
    const h = swe.houses(jdUt, lat, lon, "W");
    const ascTropical = (h.ascmc ?? h.ascendant)[0];
    const lagnaAbs = norm360(ascTropical - ayanamsa);
    const lagnaSign = signOf(lagnaAbs);
    const lagna = {
      name: "Lagna", abbr: "As", abs: lagnaAbs,
      sign: lagnaSign, signName: SIGNS[lagnaSign], degree: degInSign(lagnaAbs),
      nakshatra: nakshatraOf(lagnaAbs), d9Sign: navamsaSign(lagnaAbs),
    };
    lagna.d9SignName = SIGNS[lagna.d9Sign];

    for (const g of grahas) {
      g.house = ((g.sign - lagnaSign + 12) % 12) + 1;
    }

    function makeGraha(name, abbr, abs, retrograde) {
      const sign = signOf(abs);
      return {
        name, abbr, abs, sign, signName: SIGNS[sign], degree: degInSign(abs),
        nakshatra: nakshatraOf(abs), retrograde,
        d9Sign: navamsaSign(abs), d9SignName: SIGNS[navamsaSign(abs)],
        boundaryDist: Math.min(degInSign(abs), 30 - degInSign(abs)),
      };
    }

    // --- Panchanga (at the birth moment) ---------------------------------
    const sun = grahas.find((g) => g.name === "Sun");
    const moon = grahas.find((g) => g.name === "Moon");
    const elongation = norm360(moon.abs - sun.abs);
    const tithiIndex = Math.floor(elongation / 12); // 0..29
    const tithi = {
      number: tithiIndex + 1,
      name: TITHI_NAMES[tithiIndex],
      paksha: tithiIndex < 15 ? "Shukla" : "Krishna",
    };
    const yogaIndex = Math.floor(norm360(sun.abs + moon.abs) / NAK_SPAN);
    const yoga = { number: yogaIndex + 1, name: YOGA_NAMES[yogaIndex] };
    const karana = { name: karanaOf(elongation) };
    const varaIndex = new Date(Date.UTC(year, month - 1, day)).getUTCDay(); // local date's weekday
    const vara = { index: varaIndex, name: VARA_NAMES[varaIndex] };
    const panchanga = { tithi, yoga, karana, vara, nakshatra: moon.nakshatra };

    // --- Vimshottari dasha (PyJHora-mirrored) -----------------------------
    const moonNak = moon.nakshatra;
    const fracElapsed = moonNak.within / NAK_SPAN;
    const startLordIdx = VIM_ORDER.indexOf(moonNak.lord);
    const elapsedYears = fracElapsed * VIM_YEARS[moonNak.lord];
    const firstStartJd = dashaStartJd(jdUt, elapsedYears);

    const nowJdUt = (Date.now() / 86400000) + 2440587.5;
    const mahadashas = [];
    let mdStart = firstStartJd;
    for (let i = 0; i < 9; i++) {
      const lord = VIM_ORDER[(startLordIdx + i) % 9];
      const years = VIM_YEARS[lord];
      const mdEnd = dashaEndJd(mdStart, years);
      // Antardashas: proportional shares of the MD's nominal years,
      // boundaries chained by the same solar-arc method; last AD clamps
      // to the MD end (PyJHora _get_children_jd standard case).
      const antardashas = [];
      let adStart = mdStart;
      let remaining = years;
      for (let j = 0; j < 9; j++) {
        const adLord = VIM_ORDER[(VIM_ORDER.indexOf(lord) + j) % 9];
        const adYears = (years * VIM_YEARS[adLord]) / 120;
        let adEnd;
        if (j === 8) {
          adEnd = mdEnd;
        } else {
          adEnd = dashaEndJd(adStart, adYears);
          if (!(adStart < adEnd && adEnd < mdEnd)) {
            adEnd = adStart + (mdEnd - adStart) * (adYears / remaining);
          }
        }
        antardashas.push({
          lord: adLord,
          startJd: adStart, endJd: adEnd,
          startDate: fmtDate(jdToLocalDate(adStart, tzOffsetMinutes)),
          endDate: fmtDate(jdToLocalDate(adEnd, tzOffsetMinutes)),
          isCurrent: nowJdUt >= adStart && nowJdUt < adEnd,
        });
        adStart = adEnd;
        remaining -= adYears;
      }
      mahadashas.push({
        lord, years,
        startJd: mdStart, endJd: mdEnd,
        startDate: fmtDate(jdToLocalDate(mdStart, tzOffsetMinutes)),
        endDate: fmtDate(jdToLocalDate(mdEnd, tzOffsetMinutes)),
        isCurrent: nowJdUt >= mdStart && nowJdUt < mdEnd,
        antardashas,
      });
      mdStart = mdEnd;
    }

    const moonBoundary = moon.boundaryDist < 0.05;

    return {
      input: { ...input },
      jdUt,
      ayanamsa,
      lagna,
      grahas,
      panchanga,
      vimshottari: {
        startLord: moonNak.lord,
        balanceYears: VIM_YEARS[moonNak.lord] - elapsedYears,
        mahadashas,
      },
      moonBoundary,
      settings: {
        ayanamsaName: "Lahiri",
        nodeConvention: nodeType === "true" ? "True node" : "Mean node",
        engine: "Swiss Ephemeris",
      },
    };
  }

  // dashaEndJd / dashaStartJd / jdToLocalDate / fmtDate are exposed for
  // the Phase 2 layer (advanced.js: Ashtottari + Narayana), which uses
  // the same PyJHora true-tropical-year boundary method.
  return { computeChart, swe, FLAGS, dashaEndJd, dashaStartJd, jdToLocalDate, fmtDate };
}
