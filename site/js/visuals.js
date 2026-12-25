// KundliVed — Stage I: Astrocartography + Life Weather.
// Astrocartography is pure astronomical projection: for each graha, the
// MC/IC meridians and the rising/setting (ASC/DSC) curves are computed
// from its apparent equatorial coordinates (Swiss Ephemeris, equatorial
// flag) and the sidereal time at the birth moment. Lines and angularity
// data only — this site makes no claim that any place is lucky or
// unlucky for anyone.
// Life Weather is a KundliVed MODERN INDEX (not a classical method):
// a transparent arithmetic blend printed in full on the page.

import { norm360 } from "./kundli.js";

const norm180 = (x) => { const v = ((x + 180) % 360 + 360) % 360 - 180; return v; };
const BODY_IDS = (swe) => [swe.SE_SUN, swe.SE_MOON, swe.SE_MARS, swe.SE_MERCURY, swe.SE_JUPITER, swe.SE_VENUS, swe.SE_SATURN, swe.SE_MEAN_NODE, null];

export function acgData(engine, chart) {
  const swe = engine.swe;
  const gast = swe.sidtime(chart.jdUt) * 15; // GMST in degrees (apparent ≈ mean within 0.02°)
  const planets = [];
  const ids = BODY_IDS(swe);
  chart.grahas.forEach((g, i) => {
    let ra, dec;
    if (g.name === "Ketu") {
      const r = planets[7];
      ra = norm360(r.ra + 180); dec = -r.dec;
    } else {
      const pos = swe.calc_ut(chart.jdUt, ids[i], swe.SEFLG_SWIEPH | swe.SEFLG_EQUATORIAL);
      ra = pos[0]; dec = pos[1];
    }
    const mc = norm180(ra - gast);
    const ascCurve = [], dscCurve = [];
    for (let lat = -66; lat <= 66; lat += 2) {
      const t = Math.tan(lat * Math.PI / 180) * Math.tan(dec * Math.PI / 180);
      if (Math.abs(t) > 1) continue; // circumpolar / never rises at this latitude
      const H = Math.acos(-t) * 180 / Math.PI;
      ascCurve.push({ lat, lon: norm180(ra - H - gast) });
      dscCurve.push({ lat, lon: norm180(ra + H - gast) });
    }
    planets.push({ name: g.name, ra, dec, mc, ic: norm180(mc + 180), ascCurve, dscCurve });
  });
  return { gast, planets };
}

// Schematic world coastline (equirectangular backdrop, lon/lat pairs).
// Deliberately low-resolution: the data on this page is the lines.
export const COAST = [
  // North America
  [[-168, 66], [-158, 71], [-140, 70], [-125, 71], [-110, 68], [-95, 69], [-85, 66], [-80, 73], [-78, 62], [-80, 58], [-85, 55], [-90, 52], [-92, 47], [-89, 43], [-87, 42], [-82, 43], [-76, 44], [-70, 44], [-66, 45], [-60, 46], [-65, 50], [-60, 52], [-65, 58], [-68, 58], [-78, 62], [-85, 66], [-95, 69], [-110, 68], [-125, 70], [-135, 69], [-150, 70], [-162, 68], [-168, 66], [-165, 60], [-158, 58], [-152, 60], [-145, 60], [-137, 59], [-133, 57], [-130, 54], [-127, 50], [-124, 47], [-124, 43], [-123, 38], [-120, 34], [-114, 29], [-110, 24], [-105, 20], [-97, 16], [-92, 15], [-87, 13], [-83, 9], [-79, 9], [-81, 13], [-84, 16], [-87, 18], [-88, 21], [-91, 19], [-94, 17], [-97, 16], [-97, 20], [-97, 24], [-97, 26], [-93, 30], [-89, 30], [-85, 29], [-82, 28], [-80, 26], [-80, 32], [-76, 35], [-74, 39], [-70, 42], [-68, 44]],
  // South America
  [[-79, 9], [-75, 11], [-72, 12], [-64, 10], [-55, 6], [-51, 4], [-50, 0], [-44, -2], [-35, -8], [-39, -13], [-40, -20], [-42, -23], [-48, -26], [-52, -32], [-57, -35], [-62, -39], [-65, -41], [-65, -45], [-67, -49], [-68, -52], [-68, -55], [-71, -54], [-73, -50], [-73, -44], [-73, -37], [-71, -30], [-70, -20], [-75, -15], [-77, -12], [-80, -6], [-81, -2], [-80, 1], [-77, 4], [-77, 7], [-79, 9]],
  // Africa
  [[-6, 35], [0, 36], [10, 37], [20, 32], [30, 31], [33, 27], [35, 24], [38, 20], [40, 15], [43, 12], [48, 11], [51, 12], [48, 5], [42, -2], [40, -10], [36, -18], [33, -26], [28, -33], [20, -35], [17, -32], [15, -27], [12, -18], [13, -12], [12, -6], [9, -1], [9, 4], [4, 6], [-2, 5], [-8, 4], [-13, 7], [-17, 12], [-17, 15], [-16, 20], [-15, 25], [-13, 28], [-10, 31], [-6, 35]],
  // Eurasia
  [[-9, 43], [-9, 49], [-2, 50], [0, 52], [5, 53], [8, 55], [8, 57], [12, 56], [18, 56], [21, 59], [24, 59], [30, 60], [28, 66], [32, 70], [45, 68], [60, 69], [75, 72], [90, 75], [105, 77], [120, 73], [135, 72], [150, 70], [165, 70], [178, 68], [178, 65], [170, 60], [162, 58], [158, 52], [156, 51], [150, 45], [142, 42], [140, 39], [135, 35], [130, 33], [127, 38], [122, 38], [120, 34], [121, 30], [118, 25], [110, 20], [108, 15], [107, 10], [103, 8], [100, 6], [98, 10], [97, 16], [94, 17], [92, 20], [89, 22], [86, 20], [80, 15], [77, 8], [73, 10], [72, 18], [68, 23], [61, 25], [57, 26], [52, 26], [50, 29], [54, 26], [58, 23], [59, 22], [55, 17], [52, 15], [45, 12], [43, 12], [40, 15], [39, 20], [35, 28], [34, 31], [36, 36], [30, 36], [27, 37], [23, 36], [19, 40], [15, 38], [12, 39], [10, 37], [10, 44], [7, 44], [3, 43], [0, 39], [-2, 37], [-6, 36], [-9, 38], [-9, 43]],
  // South & Southeast Asia islands (schematic)
  [[95, 5], [100, 2], [104, -2], [110, -3], [115, -3], [120, -2], [125, -1], [131, -2], [136, -2], [141, -3], [146, -6], [150, -9], [146, -8], [140, -4], [133, -3], [126, -1], [119, -1], [112, -2], [104, -1], [98, 3], [95, 5]],
  // Australia
  [[114, -22], [113, -26], [115, -32], [118, -35], [124, -33], [130, -32], [134, -33], [137, -35], [140, -38], [145, -38], [150, -37], [153, -30], [153, -25], [151, -19], [149, -15], [146, -13], [143, -11], [142, -13], [141, -17], [139, -18], [136, -15], [135, -12], [132, -11], [129, -13], [126, -14], [122, -17], [118, -20], [114, -22]],
];

// ---------------- Life Weather (modern index) ----------------
export function lifeWeather(engine, chart, adv, years = 3) {
  const swe = engine.swe;
  const sav = adv.ashtakavarga.sav;
  const lordSign = {};
  for (const g of chart.grahas) lordSign[g.name] = g.sign;
  const now = new Date();
  const y0 = now.getUTCFullYear(), m0 = now.getUTCMonth() + 1;
  const out = [];
  for (let k = 0; k < years * 12; k++) {
    const m = ((m0 - 1 + k) % 12) + 1, y = y0 + Math.floor((m0 - 1 + k) / 12);
    const jd = swe.julday(y, m, 15, 12);
    let maha = null, antar = null;
    for (const md of chart.vimshottari.mahadashas) {
      if (jd >= md.startJd && jd < md.endJd) {
        maha = md.lord;
        for (const ad of md.antardashas) if (jd >= ad.startJd && jd < ad.endJd) antar = ad.lord;
        break;
      }
    }
    if (!maha) continue;
    const signAt = (body) => { const pos = swe.calc_ut(jd, body, engine.FLAGS); return Math.floor(norm360(pos[0]) / 30); };
    const jupSign = signAt(swe.SE_JUPITER), satSign = signAt(swe.SE_SATURN);
    const raw = 50
      + 1.2 * (sav[lordSign[maha]] - 28)
      + 0.6 * (sav[lordSign[antar || maha]] - 28)
      + 0.8 * (sav[jupSign] - 28)
      + 0.4 * (sav[satSign] - 28);
    out.push({ year: y, month: m, jd, maha, antar, score: Math.max(0, Math.min(100, Math.round(raw * 10) / 10)) });
  }
  return out;
}
