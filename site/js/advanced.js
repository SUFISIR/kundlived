/**
 * advanced.js — Phase 2 calculation layer (Shadbala, Ashtakavarga,
 * divisional charts D4/D7/D10/D12, Vimsopaka, Bhava Bala, Jaimini
 * karakas + arudhas, Ishta Phala, yoga scan, Ashtottari + Narayana
 * dashas) for KundliVed.
 *
 * Every algorithm mirrors PyJHora 5.0.8's own code paths (the same
 * reference engine the Phase 1 layer mirrors), including its rounding
 * steps and its known quirks, so the site's numbers reproduce the
 * reference to the tolerances in tests/verify-phase2.mjs. Conventions:
 * Lahiri ayanamsa; Rahu/Ketu follow the chart's node setting (Mean by
 * default); whole-sign houses from Lagna.
 *
 * Planet ids used throughout: 0 Sun, 1 Moon, 2 Mars, 3 Mercury,
 * 4 Jupiter, 5 Venus, 6 Saturn, 7 Rahu, 8 Ketu. Signs are 0..11
 * (0 = Aries). "Positions" arrays mirror PyJHora's format:
 * [{ id: 'L' | 0..8, sign, deg }] with deg = degrees inside the sign.
 */
import { SIGNS, norm360 } from "./kundli.js";

export const PLANET_NAMES = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn", "Rahu", "Ketu"];
export const KARAKA_NAMES = [
  "Atma Karaka (AK)", "Amatya Karaka (AmK)", "Bhratri Karaka (BK)", "Matri Karaka (MK)",
  "Pitri Karaka (PiK)", "Putra Karaka (PuK)", "Gnati Karaka (GK)", "Dara Karaka (DK)",
];

const HOUSE_OWNERS = [2, 5, 3, 1, 0, 3, 5, 2, 4, 6, 6, 4];
const HOUSE_STRENGTHS = [
  [4, 1, 2, 2, 5, 2, 0, 3, 3, 1, 1, 3],
  [2, 4, 3, 5, 3, 3, 2, 0, 2, 2, 2, 2],
  [5, 2, 1, 0, 3, 1, 2, 5, 3, 4, 2, 3],
  [2, 3, 5, 1, 3, 5, 3, 2, 2, 2, 2, 0],
  [3, 1, 1, 4, 3, 1, 1, 3, 5, 0, 2, 5],
  [2, 5, 3, 1, 1, 0, 5, 2, 3, 3, 3, 4],
  [0, 3, 3, 1, 1, 3, 4, 1, 2, 5, 5, 2],
  [1, 4, 4, 1, 1, 3, 3, 0, 0, 3, 1, 3],
  [1, 0, 0, 1, 1, 3, 3, 4, 4, 3, 1, 3],
];
const MOOLA_TRIKONA = [4, 1, 0, 5, 8, 6, 10, 5, 11];
const NAISARGIKA = [60.0, 51.43, 17.14, 25.71, 34.29, 42.86, 8.57];
export const SHAD_MINIMUMS = [5, 6, 5, 7, 6.5, 5.5, 5];
const DEEP_DEBIL = [190, 213, 118, 345, 275, 177, 20];
const DISC_DIAMETERS = [-1, -1, 9.4, 6.6, 190.4, 16.6, 158.0];
const DIG_POWERLESS = [3, 9, 3, 6, 6, 9, 0];
const HORA_ORDER = [6, 4, 2, 0, 5, 3, 1];
const ABDA_WEEKDAYS = [2, 3, 4, 5, 6, 0, 1];
const PLANET_RELATIONS = [
  [5, 3, 3, 2, 3, 1, 1, 1, 2], [3, 5, 2, 3, 2, 2, 2, 2, 2], [3, 3, 5, 1, 3, 2, 2, 2, 2],
  [3, 1, 2, 5, 2, 3, 2, 2, 1], [3, 3, 3, 1, 5, 1, 2, 1, 2], [1, 1, 2, 3, 2, 5, 3, 3, 2],
  [1, 1, 1, 3, 2, 3, 5, 3, 1], [1, 1, 1, 2, 2, 3, 3, 5, 2], [3, 2, 3, 2, 2, 1, 1, 2, 5],
];
const COMPOUND_STATIC = [
  [-1, 5, 5, 4, 3, 3, 3, 3, 3], [5, -1, 2, 5, 2, 2, 4, 1, 1], [5, 3, -1, 3, 3, 2, 4, 1, 5],
  [5, 3, 4, -1, 2, 5, 2, 4, 2], [3, 3, 3, 1, -1, 1, 2, 3, 4], [3, 1, 2, 5, 2, -1, 5, 3, 5],
  [3, 3, 3, 3, 2, 5, -1, 5, 1], [3, 1, 1, 4, 2, 3, 5, -1, 1], [3, 1, 5, 2, 4, 5, 1, 1, -1],
];
const FRIENDLY = PLANET_RELATIONS.map((r) => r.map((v, c) => (v === 3 ? c : -1)).filter((c) => c >= 0));
const NEUTRAL = PLANET_RELATIONS.map((r) => r.map((v, c) => (v === 2 ? c : -1)).filter((c) => c >= 0));
const ENEMY = PLANET_RELATIONS.map((r) => r.map((v, c) => (v === 1 ? c : -1)).filter((c) => c >= 0));
const ODD_SIGNS = [0, 2, 4, 6, 8, 10];
const EVEN_SIGNS = [1, 3, 5, 7, 9, 11];
const MOVABLE = [0, 3, 6, 9], FIXED = [1, 4, 7, 10], DUAL = [2, 5, 8, 11];
const GRAHA_DRISHTI = { 0: [7], 1: [7], 2: [4, 7, 8], 3: [7], 4: [5, 7, 9], 5: [7], 6: [3, 7, 10], 7: [7], 8: [7] };

const r2 = (x) => Number(x.toFixed(2));
const mod12 = (x) => ((x % 12) + 12) % 12;
const countRasis = (a, b) => mod12(b - a) + 1;

/* ------------------------------------------------------------------ */
/* Varga (divisional) sign rules — PyJHora charts module defaults      */
/* ------------------------------------------------------------------ */
function vargaSign(factor, sign, deg, horaVariant = "divisional") {
  const part = (span) => Math.floor(deg / span);
  switch (factor) {
    case 1: return sign;
    case 2: {
      if (horaVariant === "traditional") {
        const l = Math.floor(deg / 15);
        return ((ODD_SIGNS.includes(sign) && l === 0) || (EVEN_SIGNS.includes(sign) && l === 1)) ? 4 : 3;
      }
      // Parasara Uma Shambu (parivritti, even-sign reversal)
      const h = Math.floor(deg / 15);
      const base = 2 * sign;
      return ODD_SIGNS.includes(sign) ? mod12(base + h) : mod12(base + 1 - h);
    }
    case 3: return mod12(sign + 4 * part(10));
    case 4: return mod12(sign + 3 * part(7.5));
    case 7: {
      const l = part(30 / 7);
      return EVEN_SIGNS.includes(sign) ? mod12(sign + l + 6) : mod12(sign + l);
    }
    case 9: {
      const p = Math.floor(deg / (30 / 9));
      const start = sign % 3 === 0 ? sign : sign % 3 === 1 ? mod12(sign + 8) : mod12(sign + 4);
      return mod12(start + p);
    }
    case 10: {
      const l = part(3);
      return EVEN_SIGNS.includes(sign) ? mod12(sign + l + 8) : mod12(sign + l);
    }
    case 12: return mod12(sign + part(2.5));
    case 30: {
      const odd = [[0, 5, 0], [5, 10, 10], [10, 18, 8], [18, 25, 2], [25, 30, 6]];
      const even = [[0, 5, 1], [5, 12, 5], [12, 20, 11], [20, 25, 9], [25, 30, 7]];
      const table = ODD_SIGNS.includes(sign) ? odd : even;
      for (const [lo, hi, r] of table) if (deg >= lo && deg <= hi) return r % 12;
      return sign;
    }
    default: throw new Error(`unsupported varga factor ${factor}`);
  }
}

/** Varga positions: [{ id, sign, deg }] aligned with the input positions.
 *  `deg` is the varga fractional longitude (d_long), which PyJHora
 *  computes as (long × factor) % 30 for the standard vargas — it feeds
 *  the stronger-planet rule inside house-owner determination. D2
 *  parivritti reverses the second coordinate in even signs. */
function vargaPositions(positions, factor, horaVariant) {
  return positions.map((p) => {
    let dLong;
    if (factor === 2 && horaVariant !== "traditional") {
      const half = p.deg % 15;
      dLong = (ODD_SIGNS.includes(p.sign) ? half * 2 : (15 - half) * 2) % 30;
    } else if (factor === 2) {
      dLong = (p.deg % 15) * 2;
    } else {
      dLong = (p.deg * factor) % 30;
    }
    return { id: p.id, sign: vargaSign(factor, p.sign, p.deg, horaVariant), deg: dLong };
  });
}

/* ------------------------------------------------------------------ */
/* Chart helpers                                                       */
/* ------------------------------------------------------------------ */
function pToH(positions) {
  const m = {};
  for (const p of positions) m[p.id] = p.sign;
  return m;
}
function hToP(positions) {
  const m = Array.from({ length: 12 }, () => []);
  for (const p of positions) m[p.sign].push(p.id);
  return m;
}
function raasiDrishti(sign) {
  const out = [];
  if (MOVABLE.includes(sign)) {
    for (const fs of FIXED) if (fs !== sign + 1 && fs !== sign - 1) out.push(fs);
  } else if (FIXED.includes(sign)) {
    for (const ms of MOVABLE) if (ms !== sign + 1 && ms !== sign - 1) out.push(ms);
  } else {
    for (const ds of DUAL) if (ds !== sign) out.push(ds);
  }
  return out;
}
/** Planets (ids) whose sign has raasi drishti on `sign` (PyJHora aspected_planets_of_the_raasi). */
function planetsAspectingRaasi(positions, sign) {
  const p2h = pToH(positions);
  const out = [];
  for (let p = 0; p <= 8; p++) if (raasiDrishti(p2h[p]).includes(sign)) out.push(p);
  return out;
}
function modRank(sign) { return DUAL.includes(sign) ? 3 : FIXED.includes(sign) ? 2 : 1; }

function strongerPlanetNew(positions, p1, p2) {
  const p2h = pToH(positions);
  if (p1 === p2) return p1;
  const h1 = p2h[p1], h2 = p2h[p2];
  const lordHouse = { 7: 10, 8: 7 }[[p1, p2].find((p) => p === 7 || p === 8)];
  if (lordHouse !== undefined) {
    if (h1 === lordHouse && h2 !== lordHouse) return p2;
    if (h2 === lordHouse && h1 !== lordHouse) return p1;
  }
  // PyJHora counts every entry of p_to_h (incl. 'L') sharing the sign, minus 1 (self).
  const c1 = positions.filter((p) => p.sign === h1).length - 1;
  const c2 = positions.filter((p) => p.sign === h2).length - 1;
  if (c1 > c2) return p1;
  if (c2 > c1) return p2;
  const rule2 = (h) => {
    const disp = HOUSE_OWNERS[h];
    let n = [p2h[3], p2h[4], disp].filter((x) => x === h).length;
    const asp = planetsAspectingRaasi(positions, h);
    n += [3, 4, disp].filter((x) => asp.includes(x)).length;
    return n;
  };
  const r1 = rule2(h1), r2c = rule2(h2);
  if (r1 > r2c) return p1;
  if (r2c > r1) return p2;
  const ex1 = HOUSE_STRENGTHS[p1][h1] === 4, ex2 = HOUSE_STRENGTHS[p2][h2] === 4;
  if (ex1 && HOUSE_STRENGTHS[p1][h1] > HOUSE_STRENGTHS[p2][h2]) return p1;
  if (ex2 && HOUSE_STRENGTHS[p2][h2] > HOUSE_STRENGTHS[p1][h1]) return p2;
  const m1 = modRank(h1), m2 = modRank(h2);
  if (m1 > m2) return p1;
  if (m2 > m1) return p2;
  return null;
}
function strongerPlanet(positions, p1, p2) {
  const sp = strongerPlanetNew(positions, p1, p2);
  if (sp !== null && sp !== undefined) return sp;
  const byId = Object.fromEntries(positions.map((p) => [p.id, p]));
  const lon = (p) => (p === 7 || p === 8 ? 30 - byId[p].deg : byId[p].deg);
  return lon(p1) > lon(p2) ? p1 : p2;
}
function houseOwner(positions, sign) {
  if (sign === 7) return strongerPlanet(positions, 2, 8);   // Scorpio: Mars vs Ketu
  if (sign === 10) return strongerPlanet(positions, 6, 7);  // Aquarius: Saturn vs Rahu
  return HOUSE_OWNERS[sign];
}
function strongerRasi(positions, r1, r2) {
  const p2h = pToH(positions);
  const cnt = (r) => positions.filter((p) => p.id !== "L" && p.sign === r).length;
  if (cnt(r1) > cnt(r2)) return r1;
  if (cnt(r2) > cnt(r1)) return r2;
  const rule2 = (r) => {
    const lord = HOUSE_OWNERS[r];
    let n = [p2h[3], p2h[4], p2h[lord]].filter((x) => x === r).length;
    const asp = planetsAspectingRaasi(positions, r);
    n += asp.filter((x) => [3, 4, lord].includes(x)).length;
    return n;
  };
  const a = rule2(r1), b = rule2(r2);
  if (a > b) return r1;
  if (b > a) return r2;
  const ex = (r) => positions.some((p) => p.id !== "L" && p.sign === r && HOUSE_STRENGTHS[p.id][r] === 4);
  if (ex(r1) && !ex(r2)) return r1;
  if (ex(r2) && !ex(r1)) return r2;
  const oddity = (r) => {
    const lordSign = p2h[HOUSE_OWNERS[r]];
    return (ODD_SIGNS.includes(r) && EVEN_SIGNS.includes(lordSign)) ||
           (EVEN_SIGNS.includes(r) && ODD_SIGNS.includes(lordSign));
  };
  if (oddity(r1) && !oddity(r2)) return r1;
  if (oddity(r2) && !oddity(r1)) return r2;
  const m1 = modRank(r1), m2 = modRank(r2);
  if (m1 > m2) return r1;
  if (m2 > m1) return r2;
  // Rule 6: lord with the higher advancement in its sign wins.
  const byId = Object.fromEntries(positions.map((p) => [p.id, p]));
  const lon = (lord) => (lord === 7 || lord === 8 ? 30 - byId[lord].deg : byId[lord].deg);
  const l1 = houseOwner(positions, r1), l2 = houseOwner(positions, r2);
  return lon(l1) > lon(l2) ? r1 : r2;
}
/** Compound (panchadha) relationships from the D1 chart: values 0..4. */
function compoundRelations(positions) {
  const p2h = pToH(positions);
  const h2p = hToP(positions);
  const temp = (offsets) => {
    const out = {};
    for (let p = 0; p <= 8; p++) {
      const s = new Set();
      for (const o of offsets) {
        for (const q of h2p[mod12(p2h[p] + o)]) if (q !== "L" && q !== p) s.add(q);
      }
      out[p] = s;
    }
    return out;
  };
  const tf = temp([1, 2, 3, 9, 10, 11]);
  const te = temp([0, 4, 5, 6, 7, 8]);
  const cr = Array.from({ length: 9 }, () => Array(9).fill(0));
  for (let p = 0; p <= 8; p++) {
    for (let q = 0; q <= 8; q++) {
      if (p === q) continue;
      const nf = FRIENDLY[p].includes(q), nn = NEUTRAL[p].includes(q), ne = ENEMY[p].includes(q);
      if (nf && tf[p].has(q)) cr[p][q] = 4;
      else if ((nf && te[p].has(q)) || (ne && tf[p].has(q))) cr[p][q] = 2;
      else if (nn && tf[p].has(q)) cr[p][q] = 3;
      else if (nn && te[p].has(q)) cr[p][q] = 1;
      else if (ne && te[p].has(q)) cr[p][q] = 0;
    }
  }
  return cr;
}
/** PVR method-2 benefic/malefic classification (PyJHora charts.benefics_and_malefics). */
function beneficsAndMalefics(positions, tithiNumber) {
  const benefics = [4, 5];
  const malefics = [0, 2, 6];
  if (tithiNumber > 15) malefics.push(1); else benefics.push(1);
  const p2h = pToH(positions);
  const mercSign = p2h[3];
  const mb = malefics.filter((p) => p2h[p] === mercSign).length;
  const bb = benefics.filter((p) => p2h[p] === mercSign).length;
  if ((mb === 0 && bb === 0) || bb > mb) benefics.push(3);
  else if (mb > bb) malefics.push(3);
  else {
    const byId = Object.fromEntries(positions.map((p) => [p.id, p]));
    let closest = null, best = Infinity;
    for (let p = 0; p <= 8; p++) {
      if (p === 3 || p2h[p] !== mercSign) continue;
      const d = Math.abs(byId[p].deg - byId[3].deg);
      if (d < best) { best = d; closest = p; }
    }
    if (closest !== null && benefics.includes(closest)) benefics.push(3); else malefics.push(3);
  }
  return { benefics, malefics };
}

/* ------------------------------------------------------------------ */
/* Ephemeris extras (sunrise / sunset / bhava madhya / declinations)   */
/* ------------------------------------------------------------------ */
const RISE_FLAGS = 32768 | 512 | 256; // HINDU_RISING | NO_REFRACTION | DISC_CENTER

function sunEvent(engine, jdLocal, tzHours, lat, lon, rsmi) {
  // Mirror of PyJHora drik.sunrise/sunset: search from the start of the
  // local calendar date; return the event as local float hours.
  const swe = engine.swe;
  const g = swe.revjul(jdLocal, 1);
  const jd0 = swe.julday(g.year, g.month, g.day, 0);
  const tret = swe.rise_trans(jd0 - tzHours / 24, swe.SE_SUN, "", engine.FLAGS,
    rsmi, [lon, lat, 0], 0, 0);
  if (!tret) return null;
  return (tret[0] - jd0) * 24 + tzHours;
}
function sunEventJdRounded(engine, jdLocal, tzHours, lat, lon, rsmi) {
  // PyJHora recomputes the event JD from the local time rounded to the
  // second (via to_dms); midnight() uses that JD's hour.
  const hours = sunEvent(engine, jdLocal, tzHours, lat, lon, rsmi);
  const swe = engine.swe;
  const g = swe.revjul(jdLocal, 1);
  const totalSec = Math.round(hours * 3600);
  const h = Math.floor(totalSec / 3600), m = Math.floor((totalSec % 3600) / 60), s = totalSec % 60;
  return swe.julday(g.year, g.month, g.day, h + m / 60 + s / 3600);
}
function bhaavaMadhya(engine, chart, method) {
  const swe = engine.swe;
  const { cusps } = swe.houses_ex(chart.jdUt, swe.SEFLG_SIDEREAL, chart.input.lat, chart.input.lon, "P");
  const bm = Array.from({ length: 12 }, (_, i) => norm360(cusps[i + 1]));
  if (method === 1) return bm;
  // Sripati: keep cusps 1/4/7/10, trisect the arcs between them.
  const out = bm.slice();
  const anchors = [0, 3, 6, 9, 12];
  for (let i = 1; i < anchors.length; i++) {
    const bi1 = anchors[i - 1] % 12, bi2 = anchors[i] % 12;
    let b1 = out[bi1], b2 = out[bi2];
    if (b2 < b1) b2 += 360;
    const bd = Math.abs(b2 - b1) / 3.0;
    out[(bi1 + 1) % 12] = norm360(out[bi1] + bd);
    out[(bi2 - 1 + 12) % 12] = norm360(out[bi2] - bd);
  }
  return out;
}
function inverseLagrange(x, y, ya) {
  let total = 0;
  for (let i = 0; i < x.length; i++) {
    let numer = 1, denom = 1;
    for (let j = 0; j < x.length; j++) {
      if (j !== i) { numer *= (ya - y[j]); denom *= (y[i] - y[j]); }
    }
    total += (numer * x[i]) / denom;
  }
  return total;
}
function declinations(chart) {
  // PyJHora drik.declination_of_planets: table method on tropical longitudes.
  const bd = [0, 362 / 60, 703 / 60, 1002 / 60, 1238 / 60, 1388 / 60, 1440 / 60];
  const bx = [0, 15, 30, 45, 60, 75, 90];
  const out = [];
  for (let p = 0; p <= 6; p++) {
    const g = chart.grahas[p];
    const trop = norm360(g.abs + chart.ayanamsa);
    let sign;
    if (trop < 180) { sign = [0, 2, 4, 5].includes(p) ? 1 : -1; }
    else { sign = [1, 6].includes(p) ? 1 : -1; }
    let bhuja = trop % 360;
    if (bhuja > 90 && bhuja < 180) bhuja = 180 - bhuja;
    else if (bhuja > 180 && bhuja < 270) bhuja = bhuja - 180;
    else if (bhuja > 270) bhuja = 360 - bhuja;
    bhuja = r2(bhuja);
    if (p === 3) sign = 1; // Mercury forced north in PyJHora
    out.push(sign * inverseLagrange(bd, bx, bhuja));
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Shadbala — mirror of PyJHora strength.shad_bala                     */
/* ------------------------------------------------------------------ */
const EPOCH_TABLE = {"2":{"1":[0.524,52.4,164.02,200.19],"2":[1.048,104.8,328.04,40.39],"3":[1.572,157.21,132.06,240.58],"4":[2.096,209.61,296.08,80.78],"5":[2.62,262.01,100.1,280.97],"6":[3.144,314.41,264.12,121.16],"7":[3.668,6.81,68.14,321.36],"8":[4.192,59.22,232.15,161.55],"9":[4.716,111.62,36.17,1.74]},"3":{"1":[4.09,40.92,49.23,132.32,243.18],"2":[8.18,81.84,98.46,264.64,126.36],"3":[12.28,122.77,147.7,36.95,9.54],"4":[16.37,163.69,196.93,169.27,252.72],"5":[20.46,204.62,246.16,301.59,135.9],"6":[24.55,245.54,295.39,73.91,19.08],"7":[28.65,286.46,344.62,206.23,262.26],"8":[32.74,327.38,33.85,338.54,145.44],"9":[36.83,8.31,83.09,110.86,28.63]},"4":{"1":[0.08,0.83,8.31,83.1,110.96],"2":[0.17,1.66,16.62,166.19,221.93],"3":[0.25,2.49,24.93,249.29,332.89],"4":[0.33,3.32,33.24,332.39,83.85],"5":[0.41,4.15,41.55,55.48,194.82],"6":[0.5,4.99,49.86,138.58,305.78],"7":[0.58,5.82,58.17,221.67,56.74],"8":[0.66,6.65,66.48,304.77,167.71],"9":[0.75,7.48,74.79,27.87,278.67]},"5":{"1":[1.6,16.02,160.21,162.15,181.46],"2":[3.2,32.04,320.43,324.29,2.93],"3":[4.81,48.06,120.64,126.44,184.39],"4":[6.41,64.09,280.86,288.59,5.86],"5":[8.01,80.11,81.07,90.73,187.32],"6":[9.61,96.13,241.29,252.88,8.78],"7":[11.21,112.15,41.5,55.02,190.25],"8":[12.82,128.17,201.72,217.17,11.71],"9":[14.42,144.19,1.93,19.32,193.18]},"6":{"1":[0.03,0.33,3.34,33.44,334.39],"2":[0.07,0.67,6.69,66.88,308.79],"3":[0.1,1.0,10.03,100.32,283.18],"4":[0.13,1.34,13.38,133.76,257.57],"5":[0.17,1.67,16.72,167.2,231.97],"6":[0.2,2.01,20.06,200.64,206.36],"7":[0.23,2.34,23.41,234.08,180.75],"8":[0.27,2.68,26.75,267.51,155.14],"9":[0.3,3.01,30.1,300.95,129.54]}};
const MEAN_POS_EPOCH = [257.4568, -1, 270.22, 164, 220.04, 328.51, 236.74];
const SPEED_EPOCH = [0.9856, -1, 0.524, 4.0923, 0.0831, 1.60215, 0.033439];
const CORRECTION = [[1, 0, 0], [1, 0, 0], [1, 0, 0], [1, 6.67, -0.00133], [-1, 3.3, 0.0067], [-1, 5, 0.0001], [1, 5, 0.001]];
const JD_EPOCH_1900 = 2415020.0; // julian_day_number((1900,1,1),(0,0,0))

function daysElapsedSinceBase(year, baseYear = 1951, baseDays = 174) {
  let leaps = 0;
  for (let y = baseYear + 1; y <= year; y++) {
    if ((y % 4 === 0 && y % 100 !== 0) || y % 400 === 0) leaps++;
  }
  const totalYears = year - baseYear;
  return baseDays + leaps * 366 + (totalYears - leaps) * 365;
}

function computeShadbala(ctx) {
  const { positions, vargas, cr, bm1, sunrise, sunset, midnight, dayLength, nightLength,
    decls, tithiNumber, jdLocal, localYear, localHour, tzHours, lon, engine } = ctx;
  const p2h = pToH(positions);
  const abs = positions.slice(1, 8).map((p) => p.sign * 30 + p.deg); // Sun..Saturn
  const zeros = () => Array(7).fill(0);

  /* ---- Sthana bala ---- */
  const uchcha = abs.map((a, p) => {
    let pd = (a + 360 - DEEP_DEBIL[p]) % 360;
    if (pd > 180) pd = 360 - pd;
    return r2(pd / 3);
  });
  const saptaFac = { 0: 1.875, 1: 3.75, 2: 7.5, 3: 15, 4: 22.5 };
  const sapta = zeros();
  for (const f of [1, 2, 3, 7, 9, 12, 30]) {
    const vp = f === 2 ? vargas.horaTrad : vargas[f];
    const vSign = Object.fromEntries(vp.map((p) => [p.id, p.sign]));
    for (let p = 0; p <= 6; p++) {
      const h = vSign[p];
      if (h === MOOLA_TRIKONA[p] && f === 1) sapta[p] += 45;
      else if (HOUSE_STRENGTHS[p][h] === 5) sapta[p] += 30;
      else sapta[p] += saptaFac[cr[p][HOUSE_OWNERS[h]]];
    }
  }
  const saptaR = sapta.map(r2);
  const oja = zeros();
  {
    const d9 = Object.fromEntries(vargas[9].map((p) => [p.id, p.sign]));
    for (let p = 0; p <= 6; p++) {
      const wantEven = p === 1 || p === 5;
      if (wantEven === EVEN_SIGNS.includes(p2h[p])) oja[p] += 15;
      if (wantEven === EVEN_SIGNS.includes(d9[p])) oja[p] += 15;
    }
  }
  const kendra = zeros();
  {
    const asc = p2h["L"];
    const ken = [0, 3, 6, 9].map((o) => mod12(asc + o));
    const pan = [0, 3, 6, 9].map((o) => mod12(asc + 1 + o));
    const apo = [0, 3, 6, 9].map((o) => mod12(asc + 2 + o));
    for (let p = 0; p <= 6; p++) {
      if (ken.includes(p2h[p])) kendra[p] = 60;
      else if (pan.includes(p2h[p])) kendra[p] = 30;
      else if (apo.includes(p2h[p])) kendra[p] = 15;
    }
  }
  const dreshkonList = [[0, 2, 4], [3, 6], [1, 5]];
  const dreshkon = positions.slice(1, 8).map((p) => (dreshkonList[Math.floor(p.deg / 10)].includes(p.id) ? 15 : 0));
  const sthana = zeros().map((_, p) => r2(uchcha[p] + saptaR[p] + oja[p] + kendra[p] + dreshkon[p]));

  /* ---- Dig bala ---- */
  const dig = abs.map((a, p) => r2(Math.abs(bm1[DIG_POWERLESS[p]] - a) / 3));

  /* ---- Kaala bala parts ---- */
  const tDiff = localHour < 12 ? (localHour - midnight) * 60 / 12 : (24 + midnight - localHour) * 60 / 12;
  const nathonnath = zeros();
  for (const p of [0, 4, 5]) nathonnath[p] = r2(tDiff);
  for (const p of [1, 2, 6]) nathonnath[p] = r2(60 - tDiff);
  nathonnath[3] = 60.0;

  const { benefics, malefics } = beneficsAndMalefics(positions, tithiNumber);
  const pbRaw = r2(Math.abs(abs[0] - abs[1]) / 3);
  const paksha = Array(7).fill(pbRaw);
  for (const p of malefics) if (p <= 6) paksha[p] = r2(60 - pbRaw);
  paksha[1] *= 2;

  const tribhaga = zeros();
  tribhaga[4] = 60;
  {
    const dlInc = dayLength / 3, nlInc = nightLength / 3, t = localHour;
    if (t >= sunrise && t < sunrise + dlInc) tribhaga[3] = 60;
    else if (t >= sunrise + dlInc && t < sunrise + 2 * dlInc) tribhaga[0] = 60;
    else if (t >= sunrise + 2 * dlInc && t < sunset) tribhaga[6] = 60;
    else if (t > sunset && t < sunset + nlInc) tribhaga[1] = 60;
    else if ((t >= sunset + nlInc && t < 24) || (t >= 0 && t < sunrise - nlInc)) tribhaga[5] = 60;
    else if (t >= sunrise - nlInc && t < sunrise) tribhaga[2] = 60;
  }

  const jdYearStart = engine.swe.julday(localYear, 1, 1, 0);
  const elapsedInYear = Math.trunc(jdLocal - jdYearStart) + 1;
  const abda = zeros(), masa = zeros(), vaaraB = zeros();
  {
    const ahargana1 = daysElapsedSinceBase(localYear - 1) + elapsedInYear;
    // Python % is a true modulo; JS % is a remainder — pre-base-year
    // births (negative ahargana) need the positive form.
    const mod7 = (x) => ((x % 7) + 7) % 7;
    abda[ABDA_WEEKDAYS[mod7(Math.floor(ahargana1 / 360) * 3 + 1)]] = 15;
    masa[ABDA_WEEKDAYS[mod7(Math.floor(ahargana1 / 30) * 2 + 1)]] = 30;
    let ahargana2 = daysElapsedSinceBase(localYear - 1, 1827, 244) + elapsedInYear;
    if (localHour < sunrise) ahargana2 -= 1;
    vaaraB[ABDA_WEEKDAYS[mod7(Math.trunc(ahargana2))]] = 45;
  }
  const hora = zeros();
  {
    let day = Math.ceil(jdLocal + 1) % 7; // vaara_from_ahargana (non-ahargana branch)
    let t = localHour;
    if (t < sunrise) { day = mod12(day - 1) % 7; t += 24; }
    const hIdx = (Math.trunc(t - sunrise) + day + 1) % 7;
    hora[HORA_ORDER[hIdx]] = 60;
  }
  const ayana = decls.map((d, p) => {
    let v = r2((24 + d) * 1.25);
    if (p === 0) v *= 2;
    return v;
  });

  /* ---- Yuddha bala ---- */
  const yuddha = zeros();
  {
    let bi = 0, bj = 1, best = Infinity;
    for (let i = 0; i < 7; i++) for (let j = 0; j < 7; j++) {
      if (i === j) continue;
      const d = Math.abs(abs[i] - abs[j]);
      if (d < best) { best = d; bi = i; bj = j; }
    }
    // closest_elements returns the pair sorted by value; indices follow
    // the ascending-longitude order.
    const pair = [bi, bj].sort((a, b) => abs[a] - abs[b]);
    if (!pair.includes(0) && !pair.includes(1)) {
      const partial = (p) => sthana[p] + dig[p] + nathonnath[p] + paksha[p] + tribhaga[p] + hora[p];
      const bDiff = Math.abs(partial(pair[0]) - partial(pair[1]));
      const diaDiff = Math.abs(DISC_DIAMETERS[pair[0]] - DISC_DIAMETERS[pair[1]]);
      const yb = r2(bDiff / diaDiff);
      yuddha[pair[0]] = yb;
      yuddha[pair[1]] = -yb;
    }
  }

  const kaala = zeros().map((_, p) => r2(
    nathonnath[p] + paksha[p] + tribhaga[p] + abda[p] + masa[p] + vaaraB[p] + hora[p] + ayana[p] + yuddha[p]));

  /* ---- Cheshta bala (Ujjain-1900 epoch tables) ---- */
  const cheshta = zeros();
  {
    const daysFromEpoch = jdLocal - JD_EPOCH_1900 + (76 - lon) / 15 / 24;
    const yearsSince = localYear - 1900;
    const corr = (p) => CORRECTION[p][0] * (CORRECTION[p][1] + CORRECTION[p][2] * yearsSince);
    const sunMean = norm360(MEAN_POS_EPOCH[0] + daysFromEpoch * SPEED_EPOCH[0] + corr(0));
    const meanFromTable = (p) => {
      if (p === 1) return 0.0;
      const table = EPOCH_TABLE[p];
      const hasTens = table[1].length > 4;
      const whole = Math.trunc(daysFromEpoch);
      const dec = daysFromEpoch - whole;
      const row = (d) => table[d] || [0, 0, 0, 0];
      let total = row(Math.floor(whole / 10000) % 10).at(-1)
        + row(Math.floor(whole / 1000) % 10).at(-2)
        + row(Math.floor(whole / 100) % 10).at(-3);
      if (hasTens) {
        total += row(Math.floor(whole / 10) % 10)[1] + row(whole % 10)[0];
      } else {
        total += 10 * row(Math.floor((whole % 100) / 10))[0];
      }
      total += dec * row(1)[0];
      total += MEAN_POS_EPOCH[p] + corr(p);
      return norm360(total);
    };
    for (const p of [2, 3, 4, 5, 6]) {
      let meanLong = meanFromTable(p);
      let seegrocha = sunMean;
      if (p === 3 || p === 5) { seegrocha = meanLong; meanLong = sunMean; }
      const ave = 0.5 * (abs[p] + meanLong);
      cheshta[p] = r2(Math.abs(seegrocha - ave) / 3);
    }
  }

  /* ---- Drik bala ---- */
  const drik = zeros();
  {
    const calc = (angle, aspecting) => {
      let v = angle;
      if (angle >= 0 && angle < 30) v = 0;
      else if (angle < 60) v = 0.5 * (angle - 30);
      else if (angle < 90) { v = (angle - 60) + 15; if (aspecting === 6) v += 45; }
      else if (angle < 120) { v = 0.5 * (120 - angle) + 30; if (aspecting === 2) v += 15; }
      else if (angle < 150) { v = 150 - angle; if (aspecting === 4) v += 30; }
      else if (angle < 180) v = 2 * (angle - 150);
      else if (angle < 300) {
        v = 0.5 * (300 - angle);
        if (aspecting === 2 && angle >= 210 && angle < 240) v += 15;
        if (aspecting === 4 && angle >= 240 && angle < 270) v += 30;
        if (aspecting === 6 && angle >= 270 && angle < 300) v += 45;
      } else v = 0;
      return v;
    };
    // dk[aspected][aspecting], rounded like PyJHora, then transposed.
    const dkT = Array.from({ length: 7 }, () => Array(7).fill(0));
    for (let aspected = 0; aspected < 7; aspected++) {
      for (let aspecting = 0; aspecting < 7; aspecting++) {
        const ang = r2((360 + abs[aspected] - abs[aspecting]) % 360);
        dkT[aspecting][aspected] = r2(calc(ang, aspecting));
      }
    }
    const dkp = zeros(), dkm = zeros();
    for (let row = 0; row < 7; row++) {
      for (let col = 0; col < 7; col++) {
        if (benefics.includes(row)) dkp[col] += dkT[row][col];
        if (malefics.includes(row)) dkm[col] += dkT[row][col];
        drik[col] = r2((dkp[col] - dkm[col]) / 4);
      }
    }
  }

  const components = { sthana, kaala, dig, cheshta, naisargika: NAISARGIKA.slice(), drik };
  const totalsVirupas = zeros().map((_, p) => r2(
    sthana[p] + kaala[p] + dig[p] + cheshta[p] + NAISARGIKA[p] + drik[p]));
  const rupas = totalsVirupas.map((v) => r2(v / 60));
  const ratios = rupas.map((v, p) => r2(v / SHAD_MINIMUMS[p]));
  return {
    components, totalsVirupas, rupas, ratios, minimums: SHAD_MINIMUMS,
    parts: { uchcha, sapta: saptaR, oja, kendra, dreshkon, nathonnath, paksha, tribhaga, abda, masa, vaara: vaaraB, hora, ayana, yuddha },
    benefics, malefics,
  };
}

/* ------------------------------------------------------------------ */
/* Bhava Bala — mirror of PyJHora strength.bhava_bala                  */
/* ------------------------------------------------------------------ */
const NARA_RANGES = [[60, 90], [150, 180], [180, 210], [240, 255], [300, 330]];
const JALA_RANGES = [[90, 120], [285, 300], [330, 360]];
const CHATUSH_RANGES = [[0, 30], [30, 60], [120, 150], [255, 270], [270, 285]];
const KEETA_RANGES = [[210, 240]];

function computeBhavaBala(ctx, shadTotalsVirupas) {
  const { positions, bm1, bm2 } = ctx;
  const lagnaSign = pToH(positions)["L"];
  const adhipathi = Array.from({ length: 12 }, (_, h) =>
    shadTotalsVirupas[HOUSE_OWNERS[mod12(lagnaSign + h)]]);
  // Dig bala: PyJHora indexes the Sripati cusps by (base + offset) with
  // the four rasi-class longitude tables; exactly one table contains a
  // given cusp longitude, which fixes the offset (see VERIFY-PHASE2.md).
  const tables = [[0, NARA_RANGES], [3, JALA_RANGES], [9, CHATUSH_RANGES], [6, KEETA_RANGES]];
  const dig = Array.from({ length: 12 }, (_, idx) => {
    for (const [k, ranges] of tables) {
      if (ranges.some(([l1, l2]) => bm2[idx] >= l1 && bm2[idx] <= l2)) {
        let h = mod12(idx - k);
        if (h > 6) h -= 12;
        return Math.abs(60 - Math.abs(h) * 10);
      }
    }
    return 0;
  });
  // Drik bala
  const p2h = pToH(positions);
  const absOf = Object.fromEntries(positions.map((p) => [p.id, p.sign * 30 + p.deg]));
  const aspects = {};
  for (let p = 0; p <= 6; p++) {
    const signs = new Set();
    for (const o of GRAHA_DRISHTI[p]) signs.add(mod12(p2h[p] + o - 1));
    for (const s of raasiDrishti(p2h[p])) signs.add(s);
    aspects[p] = new Set([...signs].map((s) => mod12(s - lagnaSign)));
  }
  const calc = (angle, p1) => {
    let v;
    if (angle > 0 && angle <= 30) v = 0;
    else if (angle <= 60) v = 0.5 * (angle - 30);
    else if (angle <= 90) { v = (angle - 60) + 15; if (p1 === 6) v += 45; }
    else if (angle <= 120) { v = 0.5 * (120 - angle) + 30; if (p1 === 2) v += 15; }
    else if (angle <= 150) { v = 150 - angle; if (p1 === 4) v += 30; }
    else if (angle <= 180) v = 2 * (angle - 150);
    else if (angle <= 300) {
      v = 0.5 * (300 - angle);
      if (p1 === 2 && angle > 210.01 && angle < 240.01) v += 15;
      if (p1 === 4 && angle > 240.01 && angle < 270.01) v += 30;
      if (p1 === 6 && angle > 270.01 && angle < 300.01) v += 45;
    } else v = 0;
    if (p1 !== 3 && p1 !== 4) v = r2(v * 0.25);
    return v;
  };
  const subha = [1, 3, 4, 5], asubha = [0, 2, 6];
  const drik = Array.from({ length: 12 }, (_, h) => {
    let dkp = 0, dkm = 0, fin = 0;
    for (let p = 0; p <= 6; p++) {
      let dk = 0;
      if (aspects[p].has(h + 1)) {
        dk = r2(calc(r2((360 + bm1[h] - absOf[p]) % 360), p));
      }
      if (subha.includes(p)) dkp += dk;
      if (asubha.includes(h)) dkm += dk;
      fin = r2((dkp - dkm) / 4);
    }
    return fin;
  });
  const totals = Array.from({ length: 12 }, (_, h) => r2(adhipathi[h] + dig[h] + drik[h]));
  const rupas = totals.map((v) => r2(v / 60));
  const strength = rupas.map((v) => r2(v / 7.0));
  return { adhipathi, dig, drik, totals, rupas, strength };
}

/* ------------------------------------------------------------------ */
/* Ashtakavarga — mirror of PyJHora ashtakavarga.get_ashtaka_varga     */
/* ------------------------------------------------------------------ */
const ASHTAKA_DICT = {"0":[[1,2,4,7,8,9,10,11],[3,6,10,11],[1,2,4,7,8,9,10,11],[3,5,6,9,10,11,12],[5,6,9,11],[6,7,12],[1,2,4,7,8,9,10,11],[3,4,6,10,11,12]],"1":[[3,6,7,8,10,11],[1,3,6,7,9,10,11],[2,3,5,6,10,11],[1,3,4,5,7,8,10,11],[1,2,4,7,8,10,11],[3,4,5,7,9,10,11],[3,5,6,11],[3,6,10,11]],"2":[[3,5,6,10,11],[3,6,11],[1,2,4,7,8,10,11],[3,5,6,11],[6,10,11,12],[6,8,11,12],[1,4,7,8,9,10,11],[1,3,6,10,11]],"3":[[5,6,9,11,12],[2,4,6,8,10,11],[1,2,4,7,8,9,10,11],[1,3,5,6,9,10,11,12],[6,8,11,12],[1,2,3,4,5,8,9,11],[1,2,4,7,8,9,10,11],[1,2,4,6,8,10,11]],"4":[[1,2,3,4,7,8,9,10,11],[2,5,7,9,11],[1,2,4,7,8,10,11],[1,2,4,5,6,9,10,11],[1,2,3,4,7,8,10,11],[2,5,6,9,10,11],[3,5,6,12],[1,2,4,5,6,7,9,10,11]],"5":[[8,11,12],[1,2,3,4,5,8,9,11,12],[3,4,6,9,11,12],[3,5,6,9,11],[5,8,9,10,11],[1,2,3,4,5,8,9,10,11],[3,4,5,8,9,10,11],[1,2,3,4,5,8,9,11]],"6":[[1,2,4,7,8,10,11],[3,6,11],[3,5,6,10,11,12],[6,8,9,10,11,12],[5,6,11,12],[6,11,12],[3,5,6,11],[1,3,4,6,10,11]],"7":[[3,4,6,10,11,12],[3,6,10,11,12],[1,3,6,10,11],[1,2,4,6,8,10,11],[1,2,4,5,6,7,9,10,11],[1,2,3,4,5,8,9],[1,3,4,6,10,11],[3,6,10,11]]};

function computeAshtakavarga(positions) {
  const dict = JSON.parse(JSON.stringify(ASHTAKA_DICT));
  const addIfMissing = (row, v) => { if (!row.includes(v)) { row.push(v); row.sort((a, b) => a - b); } };
  const removeIfPresent = (row, v) => { const i = row.indexOf(v); if (i >= 0) row.splice(i, 1); };
  // PyJHora's six PVR rule adjustments (all default True).
  addIfMissing(dict["1"][1], 9);
  removeIfPresent(dict["1"][2], 9);
  addIfMissing(dict["1"][4], 2);
  removeIfPresent(dict["1"][4], 12);
  addIfMissing(dict["5"][2], 4);
  removeIfPresent(dict["5"][2], 5);
  const p2h = pToH(positions);
  const bav = Array.from({ length: 8 }, () => Array(12).fill(0));
  for (let p = 0; p <= 7; p++) {
    for (let op = 0; op <= 7; op++) {
      const pr = op === 7 ? p2h["L"] : p2h[op];
      for (const o of dict[String(p)][op]) {
        bav[p][mod12(o - 1 + pr)] += 1;
      }
    }
  }
  const sav = Array.from({ length: 12 }, (_, r) => bav.slice(0, 7).reduce((s, row) => s + row[r], 0));
  return { bav, sav, savTotal: sav.reduce((a, b) => a + b, 0) };
}

/* ------------------------------------------------------------------ */
/* Full varga set (Stage B) — Traditional Parasara rules for the       */
/* factors vargaSign() does not cover, mirroring PyJHora charts.py     */
/* *_chart functions with their default methods (all PARASARA          */
/* TRADITIONAL). sign classes: movable sign%3==0, fixed ==1, dual ==2; */
/* elements fire %4==0, earth ==1, air ==2, water ==3; odd signs are   */
/* the even indices (Aries, Gemini, ...). l = segment index.           */
/* ------------------------------------------------------------------ */
const PANCHAMSA_ODD = [0, 10, 8, 2, 6];
const PANCHAMSA_EVEN = [1, 5, 11, 9, 7];
export function vargaSignFull(factor, sign, degInSign) {
  if ([1, 2, 3, 4, 7, 9, 10, 12, 30].includes(factor)) return vargaSign(factor, sign, degInSign);
  const l = Math.min(factor - 1, Math.floor(degInSign / (30 / factor)));
  const odd = sign % 2 === 0;
  const cls = sign % 3; // 0 movable, 1 fixed, 2 dual
  const el = sign % 4; // 0 fire, 1 earth, 2 air, 3 water
  switch (factor) {
    case 5: return odd ? PANCHAMSA_ODD[l] : PANCHAMSA_EVEN[l];
    case 6: return odd ? l % 12 : (l + 6) % 12;
    case 8: return cls === 0 ? l % 12 : cls === 2 ? (l + 4) % 12 : (l + 8) % 12;
    case 11: return (((12 - sign + l) % 12) + 12) % 12;
    case 16: return cls === 0 ? l % 12 : cls === 1 ? (l + 4) % 12 : (l + 8) % 12;
    case 20: return cls === 0 ? l % 12 : cls === 2 ? (l + 4) % 12 : (l + 8) % 12;
    case 24: return odd ? (4 + l) % 12 : (3 + l) % 12;
    case 27: return el === 0 ? l % 12 : el === 1 ? (l + 3) % 12 : el === 2 ? (l + 6) % 12 : (l + 9) % 12;
    case 40: return odd ? l % 12 : (l + 6) % 12;
    case 45: return cls === 0 ? l % 12 : cls === 1 ? (l + 4) % 12 : (l + 8) % 12;
    // D60 Shashtiamsa: PyJHora default method 1 (Traditional Parasara,
    // counted from the sign itself): each 0.5° part advances one sign.
    case 60: return (sign + l) % 12;
    default: return vargaSign(factor, sign, degInSign);
  }
}
export const VARGA_FACTORS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 16, 20, 24, 27, 30, 40, 45, 60];
export const VARGA_NAMES = {
  1: "Rashi", 2: "Hora", 3: "Drekkana", 4: "Chaturthamsa", 5: "Panchamsa", 6: "Shashthamsa",
  7: "Saptamsa", 8: "Ashtamsa", 9: "Navamsa", 10: "Dasamsa", 11: "Rudramsa", 12: "Dwadasamsa",
  16: "Shodasamsa", 20: "Vimsamsa", 24: "Siddhamsa", 27: "Nakshatramsa", 30: "Trimsamsa",
  40: "Khavedamsa", 45: "Akshavedamsa", 60: "Shashtiamsa",
};
function computeVargasFull(positions) {
  const out = {};
  for (const f of VARGA_FACTORS) {
    const m = {};
    for (const p of positions) m[p.id] = f === 1 ? p.sign : vargaSignFull(f, p.sign, p.deg);
    out[f] = m;
  }
  return out;
}

/* Bhava Chalit — KN Rao method (PyJHora bhaava_madhya_method 1, its
   default): house h cusp = lagna longitude + 30h degrees, and the
   house spans cusp −15° to cusp +15°. Declared on the page.          */
function computeBhavaChalit(positions) {
  const lag = positions.find((p) => p.id === "L");
  const ascAbs = lag.sign * 30 + lag.deg;
  const houses = [];
  for (let h = 0; h < 12; h++) {
    const cusp = norm360(ascAbs + 30 * h);
    houses.push({ house: h + 1, cusp, start: norm360(cusp - 15), end: norm360(cusp + 15), rasi: Math.floor(cusp / 30) });
  }
  const placement = {};
  for (const p of positions) {
    const abs = p.sign * 30 + p.deg;
    const rel = norm360(abs - (ascAbs - 15));
    placement[p.id] = Math.floor(rel / 30) + 1; // chalit house 1..12
  }
  return { houses, placement };
}

/* ------------------------------------------------------------------ */
/* Prastara Ashtakavarga + Sodhya Pinda — mirror of PyJHora            */
/* ashtakavarga.get_ashtaka_varga (prastara part) and sodhaya_pindas   */
/* (BPHS Ch. 67–69: Trikona + Ekadhipatya Shodhana, then Pinda).       */
/* Rasimana multipliers: PyJHora's default set is the ALTERNATE set    */
/* (Virgo = 5), not PVR's (Virgo = 6) — printed on the page.            */
/* ------------------------------------------------------------------ */
const RASIMANA = [7, 10, 8, 4, 10, 5, 7, 8, 9, 5, 11, 12]; // alternate set (PyJHora default)
const GRAHAMANA = [5, 5, 8, 5, 10, 7, 5];
const EKADHIPATYA_PAIRS = [[2, [0, 7]], [3, [2, 5]], [4, [8, 11]], [5, [1, 6]], [6, [9, 10]]]; // planet -> its two signs

function computeAshtakavargaDetail(positions, bav) {
  const p2h = pToH(positions);
  const signOf = (op) => (op === 7 ? p2h["L"] : p2h[op]);
  // Prastara: prastara[p][op][r] = 1 when contributor op gives a bindu
  // to planet p's BAV in sign r (same adjusted dict as the BAV above).
  const dict = JSON.parse(JSON.stringify(ASHTAKA_DICT));
  const addIfMissing = (row, v) => { if (!row.includes(v)) { row.push(v); row.sort((a, b) => a - b); } };
  const removeIfPresent = (row, v) => { const i = row.indexOf(v); if (i >= 0) row.splice(i, 1); };
  addIfMissing(dict["1"][1], 9); removeIfPresent(dict["1"][2], 9);
  addIfMissing(dict["1"][4], 2); removeIfPresent(dict["1"][4], 12);
  addIfMissing(dict["5"][2], 4); removeIfPresent(dict["5"][2], 5);
  const prastara = Array.from({ length: 8 }, () => Array.from({ length: 8 }, () => Array(12).fill(0)));
  for (let p = 0; p <= 7; p++) {
    for (let op = 0; op <= 7; op++) {
      for (const o of dict[String(p)][op]) prastara[p][op][mod12(o - 1 + signOf(op))] = 1;
    }
  }
  // Trikona Shodhana (all 8 rows Sun..Saturn + Lagna; PyJHora 5.0.8
  // sodhaya_pindas applies it to the Lagna row too — 5.0.6 skipped it)
  const sodhita = bav.map((row) => row.slice());
  for (let p = 0; p <= 7; p++) {
    for (let r = 0; r < 4; r++) {
      const a = r, b = r + 4, c = r + 8;
      if (sodhita[p][a] === 0 || sodhita[p][b] === 0 || sodhita[p][c] === 0) continue;
      if (sodhita[p][a] === sodhita[p][b] && sodhita[p][b] === sodhita[p][c]) {
        sodhita[p][a] = 0; sodhita[p][b] = 0; sodhita[p][c] = 0;
      } else {
        const mn = Math.min(sodhita[p][a], sodhita[p][b], sodhita[p][c]);
        sodhita[p][a] -= mn; sodhita[p][b] -= mn; sodhita[p][c] -= mn;
      }
    }
  }
  // Ekadhipatya Shodhana (PyJHora V4.8.9 rules incl. the equal-value case)
  const occupied = new Set(positions.map((p) => p.sign));
  for (let p = 0; p <= 6; p++) {
    for (const [, [r1, r2]] of EKADHIPATYA_PAIRS) {
      const o1 = occupied.has(r1), o2 = occupied.has(r2);
      if (sodhita[p][r1] === 0 || sodhita[p][r2] === 0) continue;
      if (o1 && o2) continue;
      if (!o1 && !o2) {
        if (sodhita[p][r1] !== sodhita[p][r2]) {
          const mn = Math.min(sodhita[p][r1], sodhita[p][r2]);
          sodhita[p][r1] = mn; sodhita[p][r2] = mn;
        } else { sodhita[p][r1] = 0; sodhita[p][r2] = 0; }
      } else if (o1) {
        sodhita[p][r2] = sodhita[p][r2] <= sodhita[p][r1] ? 0 : sodhita[p][r1];
      } else {
        sodhita[p][r1] = sodhita[p][r1] <= sodhita[p][r2] ? 0 : sodhita[p][r2];
      }
    }
  }
  // Pindas for Sun..Saturn + Lagna (8 entries, PyJHora 5.0.8). The
  // Ekadhipatya loop above stays Sun..Saturn only, as in PyJHora.
  const raasiPindas = [], grahaPindas = [], sodhyaPindas = [];
  for (let p = 0; p <= 7; p++) {
    raasiPindas.push(sodhita[p].reduce((s, v, r) => s + v * RASIMANA[r], 0));
    grahaPindas.push(Array.from({ length: 7 }, (_, rp) => GRAHAMANA[rp] * sodhita[p][p2h[rp]]).reduce((a, b) => a + b, 0));
    sodhyaPindas.push(raasiPindas[p] + grahaPindas[p]);
  }
  return { prastara, sodhitaBav: sodhita, raasiPindas, grahaPindas, sodhyaPindas, rasimana: RASIMANA };
}

/* ------------------------------------------------------------------ */
/* Vimsopaka Bala — mirror of charts._vimsopaka_bala_of_planets        */
/* ------------------------------------------------------------------ */
const VIMSOPAKA_SCORES = [5, 7, 10, 15, 18];
const VIMSOPAKA_SHAD = { 1: 6, 2: 2, 3: 4, 9: 5, 12: 2, 30: 1 };
const VIMSOPAKA_SAPTA = { 1: 5, 2: 2, 3: 3, 7: 1, 9: 2.5, 12: 4.5, 30: 2 };

function vimsopaka(positions, vargas, cr, scheme) {
  const scores = Array(9).fill(0);
  const counts = Array(9).fill(0);
  for (const [factor, weight] of Object.entries(scheme)) {
    const vp = vargas[factor];
    const byId = Object.fromEntries(vp.map((v) => [v.id, v]));
    for (let p = 0; p <= 8; p++) {
      const h = byId[p].sign;
      if (h === MOOLA_TRIKONA[p] || HOUSE_STRENGTHS[p][h] > 3) counts[p] += 1;
      const vv = HOUSE_STRENGTHS[p][h] === 5 ? 20 : VIMSOPAKA_SCORES[cr[p][houseOwner(vp, h)]];
      scores[p] += (weight * vv) / 20;
    }
  }
  return scores.map((s, p) => ({ score: r2(s), count: counts[p] }));
}

/* ------------------------------------------------------------------ */
/* Jaimini: chara karakas, karakamsa, arudhas                           */
/* ------------------------------------------------------------------ */
function charaKarakas(positions) {
  const byId = Object.fromEntries(positions.map((p) => [p.id, p]));
  const pp = [];
  for (let p = 0; p <= 7; p++) pp.push([p, p === 7 ? 30 - byId[p].deg : byId[p].deg]);
  pp.sort((a, b) => b[1] - a[1]);
  return pp.map(([p, deg]) => ({ planet: p, degInSign: r2(deg) }));
}
function bhavaArudhas(positions) {
  const p2h = pToH(positions);
  const base = p2h["L"];
  const out = [];
  for (let i = 0; i < 12; i++) {
    const hs = mod12(base + i);
    const lord = houseOwner(positions, hs);
    const lordSign = p2h[lord];
    const between = countRasis(hs, lordSign);
    let arudha = mod12(lordSign + between - 1);
    const fromHouse = countRasis(hs, arudha) - 1;
    if (fromHouse === 0 || fromHouse === 6) arudha = mod12(arudha + 9);
    out.push(arudha);
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Ishta Phala — mirror of strength._ishta_phala (Kashta = 60 − Ishta) */
/* ------------------------------------------------------------------ */
function ishtaPhala(positions) {
  const score = { 5: 22, 4: 15, 3: 8, 1: 4, 2: 2 };
  const out = Array(7).fill(0);
  for (let p = 0; p <= 6; p++) {
    const entry = positions[p + 1];
    const h = entry.sign;
    if (HOUSE_STRENGTHS[p][h] === 4) out[p] = 60;
    else if (h === MOOLA_TRIKONA[p]) out[p] = 45;
    else if (HOUSE_STRENGTHS[p][h] === 5) out[p] = 30;
    else out[p] = score[COMPOUND_STATIC[p][houseOwner(positions, h)]];
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Combustion — mirror of charts.planets_in_combustion                 */
/* ------------------------------------------------------------------ */
const COMBUST_ORBS = [12, 17, 14, 10, 11, 15];
const COMBUST_ORBS_RETRO = [12, 8, 12, 11, 8, 16];
function combustPlanets(chart) {
  const sun = chart.grahas[0];
  const out = [];
  for (let p = 2; p <= 6; p++) {
    const g = chart.grahas[p];
    const range = (g.retrograde ? COMBUST_ORBS_RETRO : COMBUST_ORBS)[p - 2];
    if (g.abs >= sun.abs - range && g.abs <= sun.abs + range) out.push(p);
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Yoga scan — named checks only (BV Raman formulations, as in         */
/* PyJHora's yoga module, plus stated Dhana combinations)              */
/* ------------------------------------------------------------------ */
function yogaScan(positions, beneficsList) {
  const p2h = pToH(positions);
  const lagna = p2h["L"];
  const houseFromLagna = (sign) => mod12(sign - lagna) + 1;
  const houseFrom = (from, sign) => mod12(sign - from) + 1;
  const kendraFrom = (from, sign) => [1, 4, 7, 10].includes(houseFrom(from, sign));
  const occupants = (sign) => positions.filter((p) => p.id !== "L" && p.sign === sign).map((p) => p.id);
  const found = [];
  const checked = [];

  const maha = [
    ["Ruchaka", 2, [0, 7, 9]], ["Bhadra", 3, [2, 5]], ["Hamsa", 4, [8, 11, 3]],
    ["Malavya", 5, [1, 6, 11]], ["Shasha", 6, [9, 10, 6]],
  ];
  for (const [name, planet, signs] of maha) {
    checked.push(`${name} (Mahapurusha)`);
    if (signs.includes(p2h[planet]) && kendraFrom(lagna, p2h[planet])) {
      found.push({ name: `${name} Yoga`, detail: `${PLANET_NAMES[planet]} in ${SIGNS[p2h[planet]]}, a kendra from Lagna, in its own/exaltation sign.` });
    }
  }

  checked.push("Gajakesari");
  if (kendraFrom(p2h[1], p2h[4])) {
    found.push({ name: "Gajakesari Yoga", detail: `Jupiter in a kendra (${houseFrom(p2h[1], p2h[4])}th) from the Moon.` });
  }

  checked.push("Kemadruma (with cancellations)");
  {
    const moonSign = p2h[1];
    const zone = [moonSign, mod12(moonSign + 1), mod12(moonSign - 1)];
    const isolated = ![2, 3, 4, 5, 6].some((p) => zone.includes(p2h[p]));
    const kendraMoon = [0, 2, 3, 4, 5, 6].filter((p) => kendraFrom(moonSign, p2h[p]));
    const kendraLagna = [0, 2, 3, 4, 5, 6].filter((p) => kendraFrom(lagna, p2h[p]));
    if (isolated && kendraMoon.length === 0 && kendraLagna.length === 0) {
      found.push({ name: "Kemadruma Yoga", detail: "No planet (other than the Sun) beside the Moon, and no planet in kendras from Lagna or Moon." });
    } else if (isolated) {
      const blockers = [...new Set([...kendraMoon, ...kendraLagna])].map((p) => PLANET_NAMES[p]).join(", ");
      found.push({ name: "Kemadruma — formed but cancelled", detail: `The Moon is isolated, but ${blockers} in a kendra from the Moon/Lagna cancels Kemadruma.` });
    }
  }

  checked.push("Amala");
  {
    const tenthL = mod12(lagna + 9), tenthM = mod12(p2h[1] + 9);
    const hit = [tenthL, tenthM].flatMap((s) => occupants(s)).filter((p) => beneficsList.includes(p));
    if (hit.length) {
      found.push({ name: "Amala Yoga", detail: `Benefic ${[...new Set(hit)].map((p) => PLANET_NAMES[p]).join(", ")} in the 10th from Lagna/Moon.` });
    }
  }

  const sunSign = p2h[0];
  const vesiOcc = occupants(mod12(sunSign + 1));
  const vosiOcc = occupants(mod12(sunSign - 1));
  const vesi = vesiOcc.length >= 1 && !vesiOcc.includes(1);
  const vosi = vosiOcc.length >= 1 && !vosiOcc.includes(1);
  checked.push("Vesi", "Vosi", "Ubhayachara");
  if (vesi) found.push({ name: "Vesi Yoga", detail: `Planet(s) in the 2nd from the Sun: ${vesiOcc.map((p) => PLANET_NAMES[p]).join(", ")}.` });
  if (vosi) found.push({ name: "Vosi Yoga", detail: `Planet(s) in the 12th from the Sun: ${vosiOcc.map((p) => PLANET_NAMES[p]).join(", ")}.` });
  if (vesi && vosi) found.push({ name: "Ubhayachara Yoga", detail: "Planets on both sides of the Sun (Vesi + Vosi together)." });

  checked.push("Chandra-Mangala");
  if (p2h[1] === p2h[2]) {
    found.push({ name: "Chandra-Mangala Yoga", detail: `Moon and Mars together in ${SIGNS[p2h[1]]}.` });
  }

  checked.push("Dhana combinations (2nd/5th/9th/11th lords)");
  {
    const lords = { 2: houseOwner(positions, mod12(lagna + 1)), 5: houseOwner(positions, mod12(lagna + 4)), 9: houseOwner(positions, mod12(lagna + 8)), 11: houseOwner(positions, mod12(lagna + 10)) };
    const notes = [];
    const keys = Object.keys(lords).map(Number);
    for (let i = 0; i < keys.length; i++) {
      for (let j = i + 1; j < keys.length; j++) {
        const a = lords[keys[i]], b = lords[keys[j]];
        if (a === b) continue;
        if (p2h[a] === p2h[b]) notes.push(`${keys[i]}th lord ${PLANET_NAMES[a]} and ${keys[j]}th lord ${PLANET_NAMES[b]} are conjunct in ${SIGNS[p2h[a]]}`);
        if (p2h[a] === mod12(lagna + keys[j] - 1) && p2h[b] === mod12(lagna + keys[i] - 1)) {
          notes.push(`${keys[i]}th lord ${PLANET_NAMES[a]} and ${keys[j]}th lord ${PLANET_NAMES[b]} are in mutual exchange`);
        }
      }
    }
    for (const k of keys) {
      const h = houseFromLagna(p2h[lords[k]]);
      if ([1, 4, 5, 7, 9, 10].includes(h)) notes.push(`${k}th lord ${PLANET_NAMES[lords[k]]} is in a kendra/trikona (house ${h})`);
    }
    if (notes.length) found.push({ name: "Dhana combinations", detail: notes.join("; ") + "." });
  }
  return { found, checked };
}

/* ------------------------------------------------------------------ */
/* Ashtottari + Narayana dashas                                        */
/* ------------------------------------------------------------------ */
const ASHTOTTARI_ORDER = [0, 1, 2, 3, 6, 4, 7, 5];
const ASHTOTTARI_MAP = { 0: [[6, 9], 6], 1: [[10, 12], 15], 2: [[13, 16], 8], 3: [[17, 19], 17], 6: [[20, 22], 10], 4: [[23, 25], 19], 7: [[26, 2], 12], 5: [[3, 5], 21] };

function ashtottari(engine, chart, positions) {
  const p2h = pToH(positions);
  const lagnaLord = houseOwner(positions, p2h["L"]);
  const lordSign = p2h[lagnaLord];
  const rahuSign = p2h[7];
  const trines = [lordSign, mod12(lordSign + 4), mod12(lordSign + 8)];
  const quads = [lordSign, mod12(lordSign + 3), mod12(lordSign + 6), mod12(lordSign + 9)];
  const applicable = (trines.includes(rahuSign) || quads.includes(rahuSign)) && rahuSign !== p2h["L"];

  const moonAbs = chart.grahas[1].abs;
  const oneStar = 360 / 27;
  const nak1 = Math.floor(moonAbs / oneStar) + 1;
  let firstLord = null, range = null, years = 0;
  for (const [lord, [[sb, se], dur]] of Object.entries(ASHTOTTARI_MAP)) {
    let end = se, n = nak1;
    if (end < sb) { end += 27; if (n < sb) n += 27; }
    if (sb <= n && n <= end) { firstLord = Number(lord); range = [sb, se]; years = dur; break; }
  }
  const [sb, se] = range;
  const startDeg = (sb - 1) * oneStar;
  let pl = moonAbs;
  if (se < sb && pl < startDeg) pl += 360;
  const spanStars = mod12(se - sb) === 0 && se === sb ? 1 : ((se - sb + 27) % 27) + 1;
  const fraction = (pl - startDeg) / (spanStars * oneStar);
  let startJd = engine.dashaStartJd(chart.jdUt, fraction * years);
  const nowJd = Date.now() / 86400000 + 2440587.5;
  const rows = [];
  let idx = ASHTOTTARI_ORDER.indexOf(firstLord);
  for (let i = 0; i < 8; i++) {
    const lord = ASHTOTTARI_ORDER[(idx + i) % 8];
    const dur = ASHTOTTARI_MAP[lord][1];
    const endJd = engine.dashaEndJd(startJd, dur);
    rows.push({
      lord: PLANET_NAMES[lord], years: dur, startJd, endJd,
      startDate: engine.fmtDate(engine.jdToLocalDate(startJd, chart.input.tzOffsetMinutes)),
      endDate: engine.fmtDate(engine.jdToLocalDate(endJd, chart.input.tzOffsetMinutes)),
      isCurrent: nowJd >= startJd && nowJd < endJd,
    });
    startJd = endJd;
  }
  return { applicable, rows };
}

const NARAYANA_NORMAL = [[0,1,2,3,4,5,6,7,8,9,10,11],[1,8,3,10,5,0,7,2,9,4,11,6],[2,10,6,5,1,9,8,4,0,11,7,3],[3,2,1,0,11,10,9,8,7,6,5,4],[4,9,2,7,0,5,10,3,8,1,6,11],[5,9,1,2,6,10,11,3,7,8,0,4],[6,7,8,9,10,11,0,1,2,3,4,5],[7,2,9,4,11,6,1,8,3,10,5,0],[8,4,0,11,7,3,2,10,6,5,1,9],[9,8,7,6,5,4,3,2,1,0,11,10],[10,3,8,1,6,11,4,9,2,7,0,5],[11,3,7,8,0,4,5,9,1,2,6,10]];
const NARAYANA_KETU = [[0,11,10,9,8,7,6,5,4,3,2,1],[1,6,11,4,9,2,7,0,5,10,3,8],[2,6,10,11,3,7,8,0,4,5,9,1],[3,4,5,6,7,8,9,10,11,0,1,2],[4,11,6,1,8,3,10,5,0,7,2,9],[5,1,9,8,4,0,11,7,3,2,10,6],[6,5,4,3,2,1,0,11,10,9,8,7],[7,0,5,10,3,8,1,6,11,4,9,2],[8,0,4,5,9,1,2,6,10,11,3,7],[9,10,11,0,1,2,3,4,5,6,7,8],[10,5,0,7,2,9,4,11,6,1,8,3],[11,7,3,2,10,6,5,1,9,8,4,0]];
const NARAYANA_SATURN = [[0,1,2,3,4,5,6,7,8,9,10,11],[1,2,3,4,5,6,7,8,9,10,11,0],[2,3,4,5,6,7,8,9,10,11,0,1],[3,4,5,6,7,8,9,10,11,0,1,2],[4,5,6,7,8,9,10,11,0,1,2,3],[5,6,7,8,9,10,11,0,1,2,3,4],[6,7,8,9,10,11,0,1,2,3,4,5],[7,8,9,10,11,0,1,2,3,4,5,6],[8,9,10,11,0,1,2,3,4,5,6,7],[9,10,11,0,1,2,3,4,5,6,7,8],[10,11,0,1,2,3,4,5,6,7,8,9],[11,0,1,2,3,4,5,6,7,8,9,10]];
const EVEN_FOOTED = [3, 4, 5, 9, 10, 11];

function narayanaDuration(positions, sign) {
  const p2h = pToH(positions);
  const lord = houseOwner(positions, sign);
  const lordSign = p2h[lord];
  let period = EVEN_FOOTED.includes(sign) ? countRasis(lordSign, sign) : countRasis(sign, lordSign);
  period -= 1;
  if (period <= 0) period = 12;
  if (HOUSE_STRENGTHS[lord][lordSign] === 4) period += 1;
  else if (HOUSE_STRENGTHS[lord][lordSign] === 0) period -= 1;
  return period;
}
function narayana(engine, chart, positions) {
  const p2h = pToH(positions);
  const lagna = p2h["L"];
  const seed = strongerRasi(positions, lagna, mod12(lagna + 6));
  let progression;
  if (p2h[8] === seed) progression = NARAYANA_KETU[seed];
  else if (p2h[6] === seed) progression = NARAYANA_SATURN[seed];
  else progression = NARAYANA_NORMAL[seed];
  const yearLen = engine.dashaEndJd(chart.jdUt, 1) - chart.jdUt; // true tropical year at birth
  const boundedEnd = (startJd, years) => {
    const real = engine.dashaEndJd(startJd, years);
    const naive = startJd + years * yearLen;
    return Math.abs(real - naive) > 30 ? naive : real;
  };
  const nowJd = Date.now() / 86400000 + 2440587.5;
  const rows = [];
  let startJd = chart.jdUt;
  for (let cycle = 1; cycle <= 2; cycle++) {
    for (const sign of progression) {
      const dur1 = narayanaDuration(positions, sign);
      const years = cycle === 1 ? dur1 : Math.max(0, 12 - dur1);
      const endJd = boundedEnd(startJd, years);
      rows.push({
        sign: SIGNS[sign], years, cycle, startJd, endJd,
        startDate: engine.fmtDate(engine.jdToLocalDate(startJd, chart.input.tzOffsetMinutes)),
        endDate: engine.fmtDate(engine.jdToLocalDate(endJd, chart.input.tzOffsetMinutes)),
        isCurrent: nowJd >= startJd && nowJd < endJd,
      });
      startJd = endJd;
    }
  }
  return { seed: SIGNS[seed], rows };
}

/* ------------------------------------------------------------------ */
/* Main entry                                                          */
/* ------------------------------------------------------------------ */
export function computeAdvanced(engine, chart) {
  const swe = engine.swe;
  const tzHours = chart.input.tzOffsetMinutes / 60;
  const jdLocal = chart.jdUt + tzHours / 24;
  const greg = swe.revjul(jdLocal, 1);
  const localHour = greg.hour;

  const positions = [
    { id: "L", sign: chart.lagna.sign, deg: chart.lagna.degree },
    ...chart.grahas.map((g, i) => ({ id: i, sign: g.sign, deg: g.degree })),
  ];
  const vargas = {};
  for (const f of [1, 2, 3, 4, 7, 9, 10, 12, 30]) {
    vargas[f] = vargaPositions(positions, f);
  }
  vargas.horaTrad = vargaPositions(positions, 2, "traditional");
  const cr = compoundRelations(positions);

  const sunrise = sunEvent(engine, jdLocal, tzHours, chart.input.lat, chart.input.lon, swe.SE_CALC_RISE | RISE_FLAGS);
  const sunset = sunEvent(engine, jdLocal, tzHours, chart.input.lat, chart.input.lon, swe.SE_CALC_SET | RISE_FLAGS);
  const sunriseNext = sunEvent(engine, jdLocal + 1, tzHours, chart.input.lat, chart.input.lon, swe.SE_CALC_RISE | RISE_FLAGS);
  const srJd = sunEventJdRounded(engine, jdLocal, tzHours, chart.input.lat, chart.input.lon, swe.SE_CALC_RISE | RISE_FLAGS);
  const ssPrevJd = sunEventJdRounded(engine, jdLocal - 1, tzHours, chart.input.lat, chart.input.lon, swe.SE_CALC_SET | RISE_FLAGS);
  let midnight = 0.5 * (swe.revjul(srJd, 1).hour + swe.revjul(ssPrevJd, 1).hour);
  midnight = midnight < 12 ? 12 - midnight : midnight - 12;

  const ctx = {
    positions, vargas, cr,
    bm1: bhaavaMadhya(engine, chart, 1),
    bm2: bhaavaMadhya(engine, chart, 2),
    sunrise, sunset, midnight,
    dayLength: sunset - sunrise,
    nightLength: 24 + sunriseNext - sunset,
    decls: declinations(chart),
    tithiNumber: chart.panchanga.tithi.number,
    jdLocal, localYear: greg.year, localHour, tzHours, lon: chart.input.lon, engine,
  };
  const shadbala = computeShadbala(ctx);
  const bhavaBala = computeBhavaBala(ctx, shadbala.totalsVirupas);
  const ashtakavarga = computeAshtakavarga(positions);
  const ashtakavargaDetail = computeAshtakavargaDetail(positions, ashtakavarga.bav);
  const karakas = charaKarakas(positions);
  const akPlanet = karakas[0].planet;
  const akEntry = vargas[9].find((p) => p.id === akPlanet);
  const arudhas = bhavaArudhas(positions);
  const { benefics } = beneficsAndMalefics(positions, ctx.tithiNumber);

  return {
    positions, vargas,
    vargasFull: computeVargasFull(positions),
    bhavaChalit: computeBhavaChalit(positions),
    shadbala, bhavaBala, ashtakavarga, ashtakavargaDetail,
    vimsopaka: {
      shadvarga: vimsopaka(positions, vargas, cr, VIMSOPAKA_SHAD),
      saptavarga: vimsopaka(positions, vargas, cr, VIMSOPAKA_SAPTA),
    },
    karakas,
    karakamsa: SIGNS[akEntry.sign],
    arudhas,
    ishta: ishtaPhala(positions),
    combust: combustPlanets(chart),
    benefics,
    yogas: yogaScan(positions, benefics),
    ashtottari: ashtottari(engine, chart, positions),
    narayana: narayana(engine, chart, positions),
    sunrise, sunset,
  };
}
