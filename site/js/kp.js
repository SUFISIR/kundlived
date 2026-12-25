// KundliVed — Phase 5b: KP (Krishnamurti) basics.
// Verified 2026-12-06 (engine-test/kp_check.py + phase5-6-research.md):
// KP ayanamsa = Swiss Ephemeris SIDM_KRISHNAMURTI (golden moment 23.710063
// deg vs Lahiri 23.806915). Star/sub lords by the standard Vimshottari-
// proportional subdivision, cross-checked 21/21 against two PyJHora
// mechanisms (jhora.utils.kp_lords_for_longitude and const.prasna_kp_249_dict).
// kpastro was NOT available locally (not installed in either venv) — that is
// stated on the KP section of the page. Cusps: Placidus (swe.houses_ex 'P').
// KP is a separate system with its own ayanamsa; the transparency strip must
// show the KP ayanamsa whenever this table is shown.

import { SIGNS, NAKSHATRAS, norm360, nakshatraOf, validateChartInput } from "./kundli.js";

const VIM_ORDER = ["Ketu", "Venus", "Sun", "Moon", "Mars", "Rahu", "Jupiter", "Saturn", "Mercury"];
const VIM_YEARS = { Ketu: 7, Venus: 20, Sun: 6, Moon: 10, Mars: 7, Rahu: 18, Jupiter: 16, Saturn: 19, Mercury: 17 };
const NAK_SPAN = 360 / 27;

// Star lord + sub lord for an absolute sidereal longitude.
export function starSub(abs) {
  const lon = norm360(abs);
  const nak = nakshatraOf(lon);
  const star = nak.lord;
  const off = lon - nak.index * NAK_SPAN;
  const start = VIM_ORDER.indexOf(star);
  let acc = 0;
  for (let i = 0; i < 9; i++) {
    const lord = VIM_ORDER[(start + i) % 9];
    const width = (VIM_YEARS[lord] / 120) * NAK_SPAN;
    if (off < acc + width || i === 8) return { nakshatra: nak.name, pada: nak.pada, starLord: star, subLord: lord };
    acc += width;
  }
}

// input: same shape as computeChart input. Uses engine.swe directly and
// restores Lahiri mode afterwards (computeChart also resets it itself).
export function computeKP(engine, input) {
  validateChartInput(input);
  const swe = engine.swe;
  const FLAGS = engine.FLAGS;
  // Local -> UTC via epoch arithmetic (same as kundli.js computeChart).
  const utcMs = Date.UTC(input.year, input.month - 1, input.day, input.hour, input.minute, input.second||0) - input.tzOffsetMinutes * 60000;
  const u = new Date(utcMs);
  const jdUt = swe.julday(u.getUTCFullYear(), u.getUTCMonth() + 1, u.getUTCDate(),
    u.getUTCHours() + u.getUTCMinutes() / 60 + u.getUTCSeconds() / 3600);
  swe.set_sid_mode(swe.SE_SIDM_KRISHNAMURTI, 0, 0);
  const ayanamsa = swe.get_ayanamsa(jdUt);
  const SID = FLAGS | swe.SEFLG_SIDEREAL;
  const ids = [
    ["Sun", swe.SE_SUN], ["Moon", swe.SE_MOON], ["Mars", swe.SE_MARS],
    ["Mercury", swe.SE_MERCURY], ["Jupiter", swe.SE_JUPITER],
    ["Venus", swe.SE_VENUS], ["Saturn", swe.SE_SATURN], ["Rahu", input.nodeType==="true" ? swe.SE_TRUE_NODE : swe.SE_MEAN_NODE],
  ];
  const planets = [];
  let rahuAbs = null;
  for (const [name, id] of ids) {
    const r = swe.calc_ut(jdUt, id, SID);
    const abs = norm360(r[0]);
    if (name === "Rahu") rahuAbs = abs;
    planets.push({ name, abs, sign: Math.floor(abs / 30), degree: abs % 30, ...starSub(abs) });
  }
  const ketuAbs = norm360(rahuAbs + 180);
  planets.push({ name: "Ketu", abs: ketuAbs, sign: Math.floor(ketuAbs / 30), degree: ketuAbs % 30, ...starSub(ketuAbs) });
  // Placidus cusps via houses_ex with the sidereal flag (same call pattern
  // advanced.js uses for bhava madhya); cusps come out sidereal in KP mode.
  const { cusps: cuspArr } = swe.houses_ex(jdUt, swe.SEFLG_SIDEREAL, input.lat, input.lon, "P");
  const cusps = [];
  for (let i = 1; i <= 12; i++) {
    const abs = norm360(cuspArr[i]);
    cusps.push({ house: i, abs, sign: Math.floor(abs / 30), degree: abs % 30, ...starSub(abs) });
  }
  swe.set_sid_mode(swe.SE_SIDM_LAHIRI, 0, 0);
  const polarWarning = Math.abs(input.lat) > 66.5 ? "Placidus cusps are unreliable/undefined at polar latitudes (|lat| > 66.5°); treat cusp houses with caution." : null;
  return { ayanamsa, planets, cusps, houseSystem: "Placidus (KP)", ayanamsaName: "KP (Krishnamurti)", nodeConvention: input.nodeType==="true" ? "True node (follows chart node setting)" : "Mean node (follows chart node setting)", polarWarning };
}
