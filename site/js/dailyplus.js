// KundliVed — Stage A daily additions: Hora + Gauri Choghadiya +
// Trikalam (Rahu Kaal / Yamaganda / Gulika), Tara Bala, Chandra Bala,
// Panchaka (period + Rahitha windows), Bhadra (Vishti karana), monthly
// sunrise/sunset/moonrise/moonset table and the Sankranti calendar.
//
// Every function mirrors PyJHora 5.0.8's panchanga/drik.py code paths
// (tables copied from jhora/const.py) and is cross-checked in
// tests/verify-stageA.mjs against tests/reference-stageA.json.
// Sunrise convention (default, same as the rest of the site): Swiss
// rise_trans, centre of disc at the horizon, no refraction — exactly
// PyJHora's convention, verified to the minute. Phase B Pack 2 adds
// an optional mode="limb" (upper limb + refraction, the printed-
// panchanga convention) to the rise/set-based functions; the default
// "disc" mode is byte-identical to the historical behaviour and is
// what every verified suite exercises unless it opts in.
// At polar latitudes rise_trans can return no event; every function
// here propagates null instead of NaN and the UI prints a note.

import { SIGNS, NAKSHATRAS, norm360, nakshatraOf } from "./kundli.js";

// PyJHora's RISE_FLAGS (utils.set_flags_for_rise_set defaults) = 896 +
// CALC_RISE/SET: GEOCTR_NO_ECL_LAT (128) | DISC_CENTER (256) |
// NO_REFRACTION (512). Bit 128 matters for the Moon (its ecliptic
// latitude shifts rise/set by minutes); the Sun is affected by <1 s.
const RISE_FLAGS = 128 | 512 | 256;

// Phase B Pack 2 — the "printed panchanga" sunrise convention: the
// UPPER LIMB of the disc with standard refraction applied — what
// most printed panchangas (and timeanddate-style tables) publish.
// Dropping DISC_CENTER (256) and NO_REFRACTION (512) from the same
// flag word is exactly that switch; bit 128 stays, as in PyJHora.
// Measured on this engine: sunrise comes 3.5–7.3 minutes EARLIER
// than the disc-centre value (latitude/season dependent), sunset
// later by the same amount — the few-minutes difference the Daily
// page's sunrise note has always described. The mode is a DISPLAY
// convention for the Daily view only; chart computation (kundli.js /
// advanced.js) always uses the PyJHora disc-centre convention.
export const SUN_MODES = ["disc", "limb"];
const RISE_FLAGS_PRINTED = 128;
const riseFlags = (mode) => (mode === "limb" ? RISE_FLAGS_PRINTED : RISE_FLAGS);

/* ------------------------------------------------------------------ */
/* Rise/set helpers (same construction as daily.js / advanced.js)      */
/* ------------------------------------------------------------------ */
function eventHours(engine, y, m, d, tzOffsetMinutes, lat, lon, body, rsmi) {
  const swe = engine.swe;
  const jdLocal = swe.julday(y, m, d, 12);
  const g = swe.revjul(jdLocal, 1);
  const jd0 = swe.julday(g.year, g.month, g.day, 0);
  const tzHours = tzOffsetMinutes / 60;
  let tret = null;
  try {
    tret = swe.rise_trans(jd0 - tzHours / 24, body, "", engine.FLAGS, rsmi, [lon, lat, 0], 0, 0);
  } catch { tret = null; }
  if (!tret || !Number.isFinite(tret[0])) return null;
  return (tret[0] - jd0) * 24 + tzHours;
}
export function sunriseHours(engine, place, y, m, d, mode = "disc") {
  return eventHours(engine, y, m, d, place.tzOffsetMinutes, place.lat, place.lon, engine.swe.SE_SUN, engine.swe.SE_CALC_RISE | riseFlags(mode));
}
export function sunsetHours(engine, place, y, m, d, mode = "disc") {
  return eventHours(engine, y, m, d, place.tzOffsetMinutes, place.lat, place.lon, engine.swe.SE_SUN, engine.swe.SE_CALC_SET | riseFlags(mode));
}
function moonriseHours(engine, place, y, m, d, mode = "disc") {
  return eventHours(engine, y, m, d, place.tzOffsetMinutes, place.lat, place.lon, engine.swe.SE_MOON, engine.swe.SE_CALC_RISE | riseFlags(mode));
}
function moonsetHours(engine, place, y, m, d, mode = "disc") {
  return eventHours(engine, y, m, d, place.tzOffsetMinutes, place.lat, place.lon, engine.swe.SE_MOON, engine.swe.SE_CALC_SET | riseFlags(mode));
}
function nextDate(y, m, d) {
  const t = new Date(Date.UTC(y, m - 1, d) + 86400000);
  return [t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()];
}

/* ------------------------------------------------------------------ */
/* A1: Hora + Gauri Choghadiya + Trikalam                              */
/* Tables: jhora/const.py gauri_choghadiya_*_table (rows = weekday,    */
/* 0 = Sunday) and shubha_hora_*_table (rows = hora index, columns =   */
/* weekday; values are planet ids 0 Sun .. 6 Saturn).                  */
/* ------------------------------------------------------------------ */
const CHOG_TYPES = [
  { name: "Udveg", good: false }, { name: "Chara", good: true },
  { name: "Labha", good: true }, { name: "Amrit", good: true },
  { name: "Kaal", good: false }, { name: "Shubha", good: true },
  { name: "Rog", good: false },
];
const CHOG_DAY = [
  [0, 1, 2, 3, 4, 5, 6, 0], [3, 4, 5, 6, 0, 1, 2, 3], [6, 0, 1, 2, 3, 4, 5, 6],
  [2, 3, 4, 5, 6, 0, 1, 2], [5, 6, 0, 1, 2, 3, 4, 5], [1, 2, 3, 4, 5, 6, 0, 1],
  [4, 5, 6, 0, 1, 2, 3, 4],
];
const CHOG_NIGHT = [
  [5, 3, 1, 6, 4, 2, 0, 5], [1, 6, 4, 2, 0, 5, 3, 1], [4, 2, 0, 5, 3, 1, 6, 4],
  [0, 5, 3, 1, 6, 4, 2, 0], [3, 1, 6, 4, 2, 0, 5, 3], [6, 4, 2, 0, 5, 3, 1, 6],
  [2, 0, 5, 3, 1, 6, 4, 2],
];
const HORA_DAY = [
  [0, 1, 2, 3, 4, 5, 6], [5, 6, 0, 1, 2, 3, 4], [3, 4, 5, 6, 0, 1, 2], [1, 2, 3, 4, 5, 6, 0],
  [6, 0, 1, 2, 3, 4, 5], [4, 5, 6, 0, 1, 2, 3], [2, 3, 4, 5, 6, 0, 1], [0, 1, 2, 3, 4, 5, 6],
  [5, 6, 0, 1, 2, 3, 4], [3, 4, 5, 6, 0, 1, 2], [1, 2, 3, 4, 5, 6, 0], [6, 0, 1, 2, 3, 4, 5],
];
const HORA_NIGHT = [
  [4, 5, 6, 0, 1, 2, 3], [2, 3, 4, 5, 6, 0, 1], [0, 1, 2, 3, 4, 5, 6], [5, 6, 0, 1, 2, 3, 4],
  [3, 4, 5, 6, 0, 1, 2], [1, 2, 3, 4, 5, 6, 0], [6, 0, 1, 2, 3, 4, 5], [4, 5, 6, 0, 1, 2, 3],
  [2, 3, 4, 5, 6, 0, 1], [0, 1, 2, 3, 4, 5, 6], [5, 6, 0, 1, 2, 3, 4], [3, 4, 5, 6, 0, 1, 2],
];
const HORA_LORDS = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn"];
// Benefic hora lords in the classical reading (Moon, Mercury, Jupiter,
// Venus good) — jhora/const.py comment on the shubha hora tables.
const HORA_GOOD = [false, true, false, true, true, true, false];

const TRIKALAM_OFFSETS = {
  rahu: [0.875, 0.125, 0.75, 0.5, 0.625, 0.375, 0.25],
  gulika: [0.75, 0.625, 0.5, 0.375, 0.25, 0.125, 0.0],
  yamaganda: [0.5, 0.375, 0.25, 0.125, 0.0, 0.75, 0.625],
};

export function dayTimings(engine, place, y, m, d, mode = "disc") {
  const swe = engine.swe;
  const vara = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = Sunday
  const sunrise = sunriseHours(engine, place, y, m, d, mode);
  const sunset = sunsetHours(engine, place, y, m, d, mode);
  const [ny, nm, nd] = nextDate(y, m, d);
  const nextSunrise = sunriseHours(engine, place, ny, nm, nd, mode);
  if (sunrise === null || sunset === null || nextSunrise === null) {
    return { vara, sunrise, sunset, polar: true, hora: [], choghadiya: [], trikalam: null };
  }
  const dayLen = sunset - sunrise;
  const nightLen = 24 + nextSunrise - sunset;
  const choghadiya = [];
  for (let i = 0; i < 8; i++) {
    const t = CHOG_DAY[vara][i];
    choghadiya.push({ ...CHOG_TYPES[t], type: t, start: sunrise + (i * dayLen) / 8, end: sunrise + ((i + 1) * dayLen) / 8, night: false });
  }
  for (let i = 0; i < 8; i++) {
    const t = CHOG_NIGHT[vara][i];
    choghadiya.push({ ...CHOG_TYPES[t], type: t, start: sunset + (i * nightLen) / 8, end: sunset + ((i + 1) * nightLen) / 8, night: true });
  }
  const hora = [];
  for (let i = 0; i < 12; i++) {
    const lord = HORA_DAY[i][vara];
    hora.push({ lord, lordName: HORA_LORDS[lord], good: HORA_GOOD[lord], start: sunrise + (i * dayLen) / 12, end: sunrise + ((i + 1) * dayLen) / 12, night: false });
  }
  for (let i = 0; i < 12; i++) {
    const lord = HORA_NIGHT[i][vara];
    hora.push({ lord, lordName: HORA_LORDS[lord], good: HORA_GOOD[lord], start: sunset + (i * nightLen) / 12, end: sunset + ((i + 1) * nightLen) / 12, night: true });
  }
  const tri = {};
  for (const [key, offs] of Object.entries(TRIKALAM_OFFSETS)) {
    const start = sunrise + dayLen * offs[vara];
    tri[key] = { start, end: start + dayLen * 0.125 };
  }
  return { vara, sunrise, sunset, nextSunrise, dayLen, nightLen, polar: false, hora, choghadiya, trikalam: tri };
}

/* ------------------------------------------------------------------ */
/* A1b: Abhijit Muhurta (Batch 3) — the 8th of the day's 15 muhurtas. */
/* One muhurta = day-length / 15; the 8th is centred exactly on local */
/* midday ((sunrise + sunset) / 2). Declared definition, printed on   */
/* the Daily page. Polar day/night: undefined, like Hora/Choghadiya.  */
/* ------------------------------------------------------------------ */
export function abhijitMuhurta(engine, place, y, m, d, mode = "disc") {
  const sunrise = sunriseHours(engine, place, y, m, d, mode);
  const sunset = sunsetHours(engine, place, y, m, d, mode);
  if (sunrise === null || sunset === null) return { polar: true, start: null, end: null };
  const muhurta = (sunset - sunrise) / 15;
  return { polar: false, start: sunrise + 7 * muhurta, end: sunrise + 8 * muhurta };
}

/* ------------------------------------------------------------------ */
/* A2: Tara Bala / Chandra Bala (pure functions of two positions)      */
/* ------------------------------------------------------------------ */
// Tara names by (inclusive count from birth star to day star) mod 9 —
// jhora/panchanga/drik.py thaaraabalam docstring table.
export const TARA_TABLE = [
  { name: "Paramitra", quality: "Good" }, { name: "Janma", quality: "Not good" },
  { name: "Sampatha", quality: "Very good" }, { name: "Vipatha", quality: "Bad" },
  { name: "Kshema", quality: "Good" }, { name: "Pratyaka", quality: "Not good" },
  { name: "Sadhana", quality: "Very good" }, { name: "Naidhana", quality: "Totally bad" },
  { name: "Mitra", quality: "Good" },
];
export function taraBala(birthNakIdx, dayNakIdx) {
  const count = (((dayNakIdx - birthNakIdx) % 27) + 27) % 27 + 1; // inclusive count 1..27
  const idx = count % 9;
  const t = TARA_TABLE[idx];
  return { count, index: idx, name: t.name, quality: t.quality, good: [0, 2, 4, 6, 8].includes(idx) };
}
export const CHANDRA_GOOD_HOUSES = [1, 3, 6, 7, 10, 11];
export function chandraBala(janmaSignIdx, transitMoonSignIdx) {
  const house = (((transitMoonSignIdx - janmaSignIdx) % 12) + 12) % 12 + 1;
  return { house, favourable: CHANDRA_GOOD_HOUSES.includes(house) };
}

/* ------------------------------------------------------------------ */
/* A2: Bhadra (Vishti karana) windows for a civil day                  */
/* Vishti occupies half-tithi slots h (0-based from new moon) with     */
/* h % 7 == 0, h != 0 — the same rule as kundli.js karanaOf. Windows   */
/* are found by bisecting Moon–Sun elongation crossings of 6° steps.   */
/* ------------------------------------------------------------------ */
function elongation(engine, jdUt) {
  const swe = engine.swe;
  swe.set_sid_mode(swe.SE_SIDM_LAHIRI, 0, 0);
  const sun = swe.calc_ut(jdUt, swe.SE_SUN, engine.FLAGS)[0];
  const moon = swe.calc_ut(jdUt, swe.SE_MOON, engine.FLAGS)[0];
  return norm360(moon - sun);
}
function isVishti(engine, jdUt) {
  const h = Math.floor(elongation(engine, jdUt) / 6);
  return h !== 0 && h % 7 === 0;
}
export function bhadraWindows(engine, place, y, m, d) {
  const tz = place.tzOffsetMinutes;
  const jd0 = engine.swe.julday(y, m, d, 0) - tz / 1440; // local midnight in UT frame
  const step = 10 / 1440;
  const windows = [];
  let prevT = jd0, prevV = isVishti(engine, jd0);
  let open = prevV ? jd0 : null;
  for (let k = 1; k <= 144; k++) {
    const t = jd0 + k * step;
    const v = isVishti(engine, t);
    if (v !== prevV) {
      let lo = prevT, hi = t;
      for (let i = 0; i < 40; i++) {
        const mid = (lo + hi) / 2;
        if (isVishti(engine, mid) === prevV) lo = mid; else hi = mid;
      }
      const boundary = (lo + hi) / 2;
      if (v) open = boundary;
      else if (open !== null) { windows.push({ startJd: open, endJd: boundary }); open = null; }
    }
    prevT = t; prevV = v;
  }
  if (open !== null) windows.push({ startJd: open, endJd: jd0 + 1 });
  const toLocal = (jd) => {
    const g = engine.swe.revjul(jd + tz / 1440, 1);
    return { dateISO: `${g.year}-${String(g.month).padStart(2, "0")}-${String(g.day).padStart(2, "0")}`, hours: g.hour };
  };
  return windows.map((w) => ({ ...w, start: toLocal(w.startJd), end: toLocal(w.endJd) }));
}

/* ------------------------------------------------------------------ */
/* A2: Panchaka — the Moon's Aquarius→Aries passage (PyJHora           */
/* next_panchaka_days convention: entry into Aquarius to entry into    */
/* Aries), plus Panchaka Rahitha lagna windows (drik.panchaka_rahitha) */
/* ------------------------------------------------------------------ */
function moonLon(engine, jdUt) {
  const swe = engine.swe;
  swe.set_sid_mode(swe.SE_SIDM_LAHIRI, 0, 0);
  return norm360(swe.calc_ut(jdUt, swe.SE_MOON, engine.FLAGS)[0]);
}
function nextMoonEntry(engine, jdStart, targetLon) {
  const diff = (jd) => {
    let x = norm360(moonLon(engine, jd) - targetLon);
    return x > 180 ? x - 360 : x;
  };
  let t0 = jdStart, v0 = diff(t0);
  for (let k = 0; k < 160; k++) {
    const t1 = t0 + 0.25;
    const v1 = diff(t1);
    if (v0 < 0 && v1 >= 0) {
      let lo = t0, hi = t1;
      for (let i = 0; i < 50; i++) {
        const mid = (lo + hi) / 2;
        if (diff(mid) < 0) lo = mid; else hi = mid;
      }
      return (lo + hi) / 2;
    }
    t0 = t1; v0 = v1;
  }
  return null;
}
export function panchakaPeriod(engine, place, y, m, d) {
  const tz = place.tzOffsetMinutes;
  const jdNoon = engine.swe.julday(y, m, d, 12) - tz / 1440;
  const lon = moonLon(engine, jdNoon);
  const active = lon >= 300; // Moon in Aquarius (300°) or Pisces (330°)
  const jdStart = engine.swe.julday(y, m, d, 0) - tz / 1440;
  // The Aquarius entry that began (or begins) this passage: the first
  // 300° crossing at/after 6 days before the date (a full Aquarius+
  // Pisces passage lasts ~4.6 days, so 6 days back always brackets it).
  const startJd = nextMoonEntry(engine, jdStart - 6, 300);
  // The end is the Aries (0°) entry AFTER that Aquarius entry — searching
  // from jdStart-6 independently found the PREVIOUS Aries entry whenever
  // the Moon was between Aries and Aquarius, reversing the period.
  const endJd = startJd === null ? null : nextMoonEntry(engine, startJd, 0);
  const toLocal = (jd) => {
    if (jd === null) return null;
    const g = engine.swe.revjul(jd + tz / 1440, 1);
    return { dateISO: `${g.year}-${String(g.month).padStart(2, "0")}-${String(g.day).padStart(2, "0")}`, hours: g.hour };
  };
  return { active, moonLon: lon, startJd, endJd, start: toLocal(startJd), end: toLocal(endJd) };
}

export const PANCHAKA_BAD = { 1: "Mrithyu", 2: "Agni", 4: "Raja", 6: "Chora", 8: "Roga" };
// Panchaka Rahitha windows: for each rising-sign window from sunrise,
// remainder = (tithi + nakshatra + vaara + lagna rasi) mod 9, all
// 1-based, evaluated at the window start (PyJHora panchaka_rahitha).
export function panchakaRahitha(engine, place, y, m, d, mode = "disc") {
  const swe = engine.swe;
  const tz = place.tzOffsetMinutes;
  const sunrise = sunriseHours(engine, place, y, m, d, mode);
  if (sunrise === null) return { polar: true, windows: [] };
  const jdSunriseUt = swe.julday(y, m, d, 0) - tz / 1440 + sunrise / 24;
  const ascSid = (jd) => {
    const h = swe.houses(jd, place.lat, place.lon, "W");
    const trop = (h.ascmc ?? h.ascendant)[0];
    swe.set_sid_mode(swe.SE_SIDM_LAHIRI, 0, 0);
    return norm360(trop - swe.get_ayanamsa(jd));
  };
  const startSign = Math.floor(ascSid(jdSunriseUt) / 30);
  const windows = [];
  let wStart = jdSunriseUt, curSign = startSign;
  for (let k = 0; k < 12; k++) {
    const target = (curSign + 1) % 12;
    // find when sidereal ascendant crosses into `target`
    const diff = (jd) => { let x = norm360(ascSid(jd) - target * 30); return x > 180 ? x - 360 : x; };
    let t0 = wStart, v0 = diff(t0), wEnd = null;
    for (let s = 0; s < 40; s++) {
      const t1 = t0 + 0.02;
      const v1 = diff(t1);
      if (v0 < 0 && v1 >= 0) {
        let lo = t0, hi = t1;
        for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (diff(mid) < 0) lo = mid; else hi = mid; }
        wEnd = (lo + hi) / 2; break;
      }
      t0 = t1; v0 = v1;
    }
    if (wEnd === null) break;
    // components at window start; vaara is the vedic (sunrise-based)
    // weekday of the date whose sunrise opened the sequence — all 12
    // windows fall inside that one sunrise-to-sunrise day.
    const elong = elongation(engine, wStart);
    const tithiNo = Math.floor(elong / 12) + 1;
    const nakNo = Math.floor(moonLon(engine, wStart) / (360 / 27)) + 1;
    const vaaraNo = new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 1;
    const rem = (tithiNo + nakNo + vaaraNo + (curSign + 1)) % 9;
    const toHours = (jd) => (jd - (swe.julday(y, m, d, 0) - tz / 1440)) * 24;
    windows.push({ sign: curSign, start: toHours(wStart), end: toHours(wEnd), remainder: rem, bad: rem in PANCHAKA_BAD ? PANCHAKA_BAD[rem] : null });
    wStart = wEnd; curSign = target;
  }
  return { polar: false, windows };
}

/* ------------------------------------------------------------------ */
/* A4: monthly rise/set table + Sankranti calendar                     */
/* ------------------------------------------------------------------ */
export function monthlyRiseSet(engine, place, y, m, mode = "disc") {
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const rows = [];
  for (let d = 1; d <= days; d++) {
    rows.push({
      day: d,
      sunrise: sunriseHours(engine, place, y, m, d, mode),
      sunset: sunsetHours(engine, place, y, m, d, mode),
      moonrise: moonriseHours(engine, place, y, m, d, mode),
      moonset: moonsetHours(engine, place, y, m, d, mode),
    });
  }
  return rows;
}

export function sankrantiCalendar(engine, y, tzOffsetMinutes) {
  const swe = engine.swe;
  swe.set_sid_mode(swe.SE_SIDM_LAHIRI, 0, 0);
  const out = [];
  // Find each sidereal ingress of the calendar year by bisecting on the
  // GEOMETRIC sidereal Sun longitude (engine.FLAGS) — the same quantity
  // PyJHora's next_planet_entry_date searches on. (swe solcross would
  // give the apparent-longitude crossing, ~5 minutes later.)
  const sunSid = (jd) => norm360(swe.calc_ut(jd, swe.SE_SUN, engine.FLAGS)[0]);
  let jd = swe.julday(y, 1, 1, 0) - tzOffsetMinutes / 1440;
  const jdYearEnd = swe.julday(y + 1, 1, 1, 0) - tzOffsetMinutes / 1440;
  let guard = 0;
  while (jd < jdYearEnd && guard++ < 20) {
    const cur = sunSid(jd);
    const nextSign = (Math.floor(cur / 30) + 1) % 12;
    const target = nextSign * 30;
    const f = (t) => { let x = norm360(sunSid(t) - target); return x > 180 ? x - 360 : x; };
    let lo = jd, hi = jd + 40;
    // bracket: Sun advances ~1°/day, target is <30° ahead
    hi = jd + (norm360(target - cur) + 2);
    for (let i = 0; i < 60; i++) {
      const mid = (lo + hi) / 2;
      if (f(mid) < 0) lo = mid; else hi = mid;
    }
    const cross = (lo + hi) / 2;
    if (cross >= jdYearEnd) break;
    const g = swe.revjul(cross + tzOffsetMinutes / 1440, 1);
    out.push({
      sign: nextSign, signName: SIGNS[nextSign], jdUt: cross,
      dateISO: `${g.year}-${String(g.month).padStart(2, "0")}-${String(g.day).padStart(2, "0")}`,
      hours: g.hour,
    });
    jd = cross + 1;
  }
  return out;
}
