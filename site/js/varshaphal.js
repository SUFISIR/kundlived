// KundliVed — Stage F: Varshaphal (Tajika annual) pack.
// Source system: Tajika Neelakanthi tradition, as implemented by PyJHora
// 5.0.6 (verified in tests/verify-stageF.mjs):
//   Solar return — tajaka.annual_chart via drik.next_solar_date: the moment
//     the Sun's sidereal longitude returns to its natal value (bisected here
//     on the geometric sidereal longitude, the Sankranti convention).
//   Varshesha — tajaka.lord_of_the_year: five Panchadhikari candidates,
//     Tajika benefic/malefic aspect shortlist on the annual Lagna, then
//     Panchavargiya Bala (strength.pancha_vargeeya_bala), threshold 10.
//     NOTE: PyJHora's pancha_vargeeya_bala is corrupted by a bug — its
//     _drekkana_bala/_navamsa_bala return dicts, so the zip in
//     pancha_vargeeya_bala adds the planet *indices* (0..6) in place of
//     those two balas; lord_of_the_year also crashes (KeyError) when a
//     candidate is Rahu and its bala tie-break returns a list index instead
//     of the planet. This site implements the classical formula its
//     docstring describes, drops node candidates (Tajika excludes Rahu/Ketu
//     from Varshesha) and returns the actual max-bala candidate. The exact
//     divergences are proven in tests/verify-stageF.mjs and listed in
//     FEATURES-ADDED.md.
//   Mudda — mudda.py Varsha Vimshottari: seed lord progressed by completed
//     years, periods of vim-years/120 of a tropical year.
//   Tithi Pravesha — the moment the natal Moon–Sun elongation recurs in the
//     target year (root-found exactly; PyJHora vratha.tithi_pravesha finds
//     the same date by a sunrise-sample search).

import { norm360 } from "./kundli.js";
import { vargaSignFull } from "./advanced.js";
import { charaLord } from "./dashas.js";
import { sunriseHours, sunsetHours } from "./dailyplus.js";

const SIDEREAL_YEAR = 365.256364;
const STRENGTHS = [
  [4, 1, 2, 2, 5, 2, 0, 3, 3, 1, 1, 3], [2, 4, 3, 5, 3, 3, 2, 0, 2, 2, 2, 2],
  [5, 2, 1, 0, 3, 1, 2, 5, 3, 4, 2, 3], [2, 3, 5, 1, 3, 5, 3, 2, 2, 2, 2, 0],
  [3, 1, 1, 4, 3, 1, 1, 3, 5, 0, 2, 5], [2, 5, 3, 1, 1, 0, 5, 2, 3, 3, 3, 4],
  [0, 3, 3, 1, 1, 3, 4, 1, 2, 5, 5, 2], [1, 4, 4, 1, 1, 3, 3, 0, 0, 3, 1, 3],
  [1, 0, 0, 1, 1, 3, 3, 4, 4, 3, 1, 3],
];
const SIGN_OWNERS = [2, 5, 3, 1, 0, 3, 5, 2, 4, 6, 6, 4];
const TRI_DAY = [0, 5, 6, 5, 4, 1, 3, 2, 6, 2, 4, 1];
const TRI_NIGHT = [4, 1, 3, 2, 0, 5, 6, 5, 6, 2, 4, 1];
const DEEP_DEBIL = [190, 213, 118, 345, 275, 177, 20];
const HADDA = [[[4, 6], [5, 12], [3, 20], [2, 25], [6, 30]], [[5, 8], [3, 14], [5, 22], [6, 27], [2, 30]], [[3, 6], [5, 12], [4, 17], [2, 24], [6, 30]], [[2, 7], [5, 13], [3, 19], [4, 26], [6, 30]], [[4, 6], [5, 11], [6, 18], [3, 24], [2, 30]], [[3, 7], [5, 17], [4, 21], [2, 28], [6, 30]], [[6, 6], [3, 14], [4, 21], [5, 28], [2, 30]], [[2, 7], [5, 11], [3, 19], [4, 24], [6, 30]], [[4, 12], [5, 17], [3, 21], [2, 26], [6, 30]], [[3, 7], [4, 14], [5, 22], [6, 26], [2, 30]], [[3, 7], [5, 13], [4, 20], [2, 25], [6, 50]], [[5, 12], [4, 16], [3, 19], [2, 28], [6, 30]]];
const FRIENDLY = [[1, 2, 4], [0, 3], [0, 1, 4], [0, 5], [0, 1, 2], [3, 6, 7], [3, 5, 7]];
const ENEMY = [[5, 6, 7], [], [3], [1, 8], [3, 5, 7], [0, 1], [0, 1, 2, 8]];
const HADDA_POINTS = [15, 7.5, 3.75];

function sunLon(engine, jdUt) {
  return norm360(engine.swe.calc_ut(jdUt, engine.swe.SE_SUN, engine.FLAGS)[0]);
}

// Exact solar-return JD (UT) for `completedYears` after birth.
export function solarReturnJd(engine, chart, completedYears) {
  if (completedYears === 0) return chart.jdUt;
  const target = chart.grahas[0].abs;
  const guess = chart.jdUt + completedYears * SIDEREAL_YEAR;
  let lo = guess - 4, hi = guess + 4;
  const f = (jd) => ((sunLon(engine, jd) - target + 540) % 360) - 180;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (f(mid) < 0) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}

// Full chart for an arbitrary UT moment at the natal place.
export function chartAtJd(engine, input, jdUt) {
  const local = jdUt + input.tzOffsetMinutes / 1440;
  const g = engine.swe.revjul(local, 1);
  let hour = Math.floor(g.hour), minute = Math.floor((g.hour - hour) * 60);
  let second = Math.round((((g.hour - hour) * 60) - minute) * 60);
  if (second === 60) { second = 0; minute += 1; }
  if (minute === 60) { minute = 0; hour += 1; }
  return engine.computeChart({ ...input, year: g.year, month: g.month, day: g.day, hour: hour % 24, minute, second });
}

// Panchavargiya Bala (PyJHora strength.pancha_vargeeya_bala, as implemented:
// kshetra friend value scores 15 in the code despite the docstring's 22.5).
export function panchavargiyaBala(engine, annual) {
  const totals = {}, components = {};
  for (let p = 0; p <= 6; p++) {
    const g = annual.grahas[p];
    const s1 = g.sign, s3 = vargaSignFull(3, g.sign, g.degree), s9 = vargaSignFull(9, g.sign, g.degree);
    const band = (s, hi, mid, low) => (STRENGTHS[p][s] > 3 ? hi : STRENGTHS[p][s] === 3 ? mid : STRENGTHS[p][s] === 1 ? low : 0);
    const kshetra = band(s1, 30, 15, 7.5);
    const drekkana = band(s3, 10, 5, 2.5);
    const navamsa = band(s9, 5, 2.5, 1.25);
    let pd = Math.abs(((g.abs - DEEP_DEBIL[p]) % 360 + 360) % 360);
    if (pd > 180) pd = 360 - pd;
    const uchcha = Math.round((pd / 3) * 100) / 100; // Saravali formula (PyJHora flag)
    const seg = HADDA[s1].find(([, lim]) => g.degree <= lim) || HADDA[s1][HADDA[s1].length - 1];
    const hp = seg[0];
    const hadda = hp === p ? HADDA_POINTS[0] : FRIENDLY[p].includes(hp) ? HADDA_POINTS[1] : ENEMY[p].includes(hp) ? HADDA_POINTS[2] : 0;
    components[p] = { kshetra, uchcha, hadda, drekkana, navamsa };
    totals[p] = Math.round(((kshetra + uchcha + hadda + drekkana + navamsa) / 4) * 100) / 100;
  }
  return { totals, components };
}

const BENEFIC_OFFSETS = [2, 4, 8, 10];
const MALEFIC_OFFSETS = [0, 3, 6, 9];
function tajakaAspect(fromSign, targetSign, offsets) {
  return offsets.some((o) => (fromSign + o) % 12 === targetSign);
}

// Varshesha (lord of the year) — mirror of tajaka.lord_of_the_year with the
// two documented PyJHora defects corrected (see header note).
export function varshesha(engine, input, chart, completedYears) {
  const jdApprox = chart.jdUt + completedYears * SIDEREAL_YEAR;
  const annual = chartAtJd(engine, input, jdApprox);
  const signOf = {};
  annual.grahas.forEach((g, i) => { signOf[i] = g.sign; });
  const aLagna = annual.lagna.sign;
  // Night birth at the approximate annual moment? (PyJHora compares the
  // moment's local time with that day's sunrise/sunset.)
  const g = engine.swe.revjul(jdApprox + input.tzOffsetMinutes / 1440, 1);
  const place = { lat: input.lat, lon: input.lon, tzOffsetMinutes: input.tzOffsetMinutes };
  const srH = sunriseHours(engine, place, g.year, g.month, g.day);
  const ssH = sunsetHours(engine, place, g.year, g.month, g.day);
  const localHour = g.hour;
  const night = srH === null || ssH === null ? false : localHour > ssH || localHour < srH;
  const owner = (sign) => charaLord(annual, sign);
  const raw = [
    night ? owner(signOf[1]) : owner(signOf[0]), // Dina-ratri lord (Sun/Moon sign lord)
    owner(chart.lagna.sign), // birth Lagna lord (Janma Lagna lord)
    owner((aLagna + completedYears) % 12), // Muntha lord (PyJHora candidate rule)
    owner(aLagna), // Varsha Lagna lord
    night ? TRI_NIGHT[aLagna] : TRI_DAY[aLagna], // Tri-rashi lord
  ];
  const candidates = [];
  raw.forEach((c) => { if (c <= 6 && !candidates.includes(c)) candidates.push(c); });
  const pvb = panchavargiyaBala(engine, annual).totals;
  const benefic = candidates.filter((c) => tajakaAspect(signOf[c], aLagna, BENEFIC_OFFSETS));
  let lord, via;
  if (benefic.length === 1) { lord = benefic[0]; via = "sole candidate with a benefic Tajika aspect on the Varsha Lagna"; }
  else {
    const malefic = candidates.filter((c) => tajakaAspect(signOf[c], aLagna, MALEFIC_OFFSETS));
    if (malefic.length === 1 && benefic.length === 0) { lord = malefic[0]; via = "sole candidate with a malefic Tajika aspect on the Varsha Lagna (no benefic candidate)"; }
    else {
      const best = candidates.reduce((a, b) => (pvb[b] > pvb[a] ? b : a), candidates[0]);
      if (pvb[best] > 10) { lord = best; via = "highest Panchavargiya Bala among the candidates (above the threshold of 10)"; }
      else { lord = candidates[0]; via = "fallback: first candidate (Dina-ratri lord), no aspect shortlist and no candidate above the bala threshold"; }
    }
  }
  return { lord, via, candidates, pvb, night, annualLagna: aLagna, annual };
}

// Mudda (Varsha Vimshottari) for the year starting at `completedYears`.
// Seed per mudda.py's own docstring: the natal Vimshottari lord progressed by
// the completed years through the varsha cycle. (PyJHora's code instead adds
// the completed years to the lord's planet *id* — for lords whose id differs
// from their cycle position (Rahu, Saturn, Mercury, Ketu, Venus) the code and
// its docstring disagree; this site follows the docstring, and the divergence
// is listed in FEATURES-ADDED.md.) Period ends are solar-arc, like the
// Vimshottari machinery PyJHora's mudda delegates to.
const VIM_YEARS_BY_ID = { 0: 6, 1: 10, 2: 7, 3: 17, 4: 16, 5: 20, 6: 19, 7: 18, 8: 7 };
const VIM_IDS = [8, 5, 0, 1, 2, 7, 4, 6, 3]; // nakshatra index % 9 -> lord id
const VARSHA_LIST = [0, 1, 2, 7, 4, 6, 3, 8, 5];
export function muddaDasha(engine, chart, completedYears, count = 12) {
  const moon = chart.grahas[1];
  const nak0 = Math.floor(moon.abs / (360 / 27));
  const frac = (moon.abs - nak0 * (360 / 27)) / (360 / 27);
  const natalPos = VARSHA_LIST.indexOf(VIM_IDS[nak0 % 9]);
  const seedPos = (((natalPos + completedYears) % 9) + 9) % 9;
  const yearLen = engine.dashaEndJd(chart.jdUt, 1) - chart.jdUt; // true tropical year at birth
  const seedLord = VARSHA_LIST[seedPos];
  let jd = chart.jdUt + completedYears * yearLen - frac * (VIM_YEARS_BY_ID[seedLord] / 120) * yearLen;
  const rows = [];
  for (let i = 0; i < count; i++) {
    const lord = VARSHA_LIST[(seedPos + i) % 9];
    const end = engine.dashaEndJd(jd, VIM_YEARS_BY_ID[lord] / 120);
    rows.push({ lord, startJd: jd, endJd: end });
    jd = end;
  }
  return rows;
}

// Tithi Pravesha: JD (UT) in targetYear when the natal elongation recurs in
// the same lunar month as birth (same Sun sign — the month condition
// PyJHora's vratha.tithi_pravesha applies via its Tamil-month filter).
export function tithiPraveshaJd(engine, chart, targetYear) {
  const swe = engine.swe;
  const elong = (jd) => norm360(norm360(swe.calc_ut(jd, swe.SE_MOON, engine.FLAGS)[0]) - norm360(swe.calc_ut(jd, swe.SE_SUN, engine.FLAGS)[0]));
  const sunSign = (jd) => Math.floor(norm360(swe.calc_ut(jd, swe.SE_SUN, engine.FLAGS)[0]) / 30);
  const e0 = norm360(chart.grahas[1].abs - chart.grahas[0].abs);
  const birth = chart.input;
  const approx = swe.julday(targetYear, birth.month, birth.day, 12) - (birth.tzOffsetMinutes || 0) / 1440;
  const crossings = [];
  let prevJd = approx - 50, prevF = ((elong(prevJd) - e0 + 540) % 360) - 180;
  for (let d = 1; d <= 100; d++) {
    const jd = approx - 50 + d;
    const f = ((elong(jd) - e0 + 540) % 360) - 180;
    if (prevF < 0 && f >= 0) {
      let lo = prevJd, hi = jd;
      for (let i = 0; i < 50; i++) {
        const mid = (lo + hi) / 2;
        const fm = ((elong(mid) - e0 + 540) % 360) - 180;
        if (fm < 0) lo = mid; else hi = mid;
      }
      crossings.push((lo + hi) / 2);
    }
    prevJd = jd; prevF = f;
  }
  const inMonth = crossings.filter((jd) => sunSign(jd) === chart.grahas[0].sign);
  const pool = inMonth.length ? inMonth : crossings;
  if (!pool.length) return null;
  return pool.reduce((a, b) => (Math.abs(b - approx) < Math.abs(a - approx) ? b : a), pool[0]);
}
