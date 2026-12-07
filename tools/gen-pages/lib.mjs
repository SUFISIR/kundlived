/**
 * lib.mjs — Phase C generation library.
 *
 * Everything here computes through the site's OWN engine modules
 * (site/js/*) — the same code the app and the Node test suites run.
 * One source of truth: a generated page can never disagree with the
 * calculator, and verify-phaseC.mjs proves it by sampling.
 */
import { createKundliEngine, SIGNS, NAKSHATRAS, TITHI_NAMES, VIM_ORDER, karanaOf, navamsaSign, norm360 } from "../../site/js/kundli.js";
import { dailyPanchanga } from "../../site/js/daily.js";
import { abhijitMuhurta } from "../../site/js/dailyplus.js";
import { festivalCalendar } from "../../site/js/festivals.js";
import { periodRashifal } from "../../site/js/rashifal-period.js";
import { PADA_SYLLABLES } from "../../site/js/features.js";
import { PLACES } from "../../site/js/places.js";
import { slugify, isoOf } from "./template.mjs";

export { SIGNS, NAKSHATRAS, TITHI_NAMES, VIM_ORDER, PADA_SYLLABLES, slugify, isoOf };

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

export const fmtDeg = (deg) => {
  const d = Math.floor(deg), m = Math.round((deg - d) * 60);
  return m === 60 ? `${d + 1}°00′` : `${d}°${String(m).padStart(2, "0")}′`;
};
export { norm360 };
