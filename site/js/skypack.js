// KundliVed — Stage G: sky pack.
//   Grahan (eclipses): Swiss Ephemeris eclipse search (sol_eclipse_when_glob
//     / lun_eclipse_when), verified against NASA's published eclipse canon.
//   Upagrahas: solar set (Dhuma, Vyatipata, Parivesha, Indrachapa, Upaketu —
//     BPHS Ch. 25) and the time-based set (Kaala, Mrityu, Artha Praharaka,
//     Yama Ghantaka, Gulika, Maandi — BPHS Ch. 25), mirrored from PyJHora
//     drik for daytime births. For night births PyJHora's float-hour
//     arithmetic uses the *next* sunrise as its base (a defect); this site
//     uses the classical sunset-based night division and says so.
//   Special lagnas: Bhava, Hora, Ghati, Vighati, Pranapada, Indu (BV Raman),
//     Kunda, Bhrigu Bindu, Sree — PyJHora drik formulas.
//   Sahams: Tajika sensitive points (A − B + C with the +30 correction),
//     PyJHora saham.py formulas; Mrityu and Apamrityu sahams are excluded
//     by the site's no-death-output rule.
//   Avasthas: Baladi (age states) + Jagradadi (awake/dreaming/sleeping).

import { norm360 } from "./kundli.js";
import { chartAtJd } from "./varshaphal.js";
import { sunriseHours, sunsetHours } from "./dailyplus.js";

// ---------------- Eclipses ----------------
export function nextEclipses(engine, fromJd, count = 3) {
  const swe = engine.swe;
  const solar = [], lunar = [];
  let jd = fromJd;
  for (let i = 0; i < count; i++) {
    const r = swe.sol_eclipse_when_glob(jd, swe.SEFLG_SWIEPH, 0, 0);
    if (!r) break;
    const type = (r.retFlag & swe.SE_ECL_ANNULAR_TOTAL) ? "Hybrid (annular-total)"
      : (r.retFlag & swe.SE_ECL_TOTAL) ? "Total"
      : (r.retFlag & swe.SE_ECL_ANNULAR) ? "Annular" : "Partial";
    solar.push({ jd: r.tret[0], type, central: !!(r.retFlag & swe.SE_ECL_CENTRAL) });
    jd = r.tret[0] + 1;
  }
  jd = fromJd;
  for (let i = 0; i < count; i++) {
    const r = swe.lun_eclipse_when(jd, swe.SEFLG_SWIEPH, 0, 0);
    if (!r) break;
    const type = (r.retFlag & swe.SE_ECL_TOTAL) ? "Total"
      : (r.retFlag & swe.SE_ECL_PARTIAL) ? "Partial" : "Penumbral";
    lunar.push({ jd: r.tret[0], type });
    jd = r.tret[0] + 1;
  }
  return { solar, lunar };
}

// ---------------- Upagrahas ----------------
export function solarUpagrahas(sunAbs) {
  const dhuma = norm360(sunAbs + 133 + 20 / 60);
  const vyatipata = norm360(360 - dhuma);
  const parivesha = norm360(vyatipata + 180);
  const indrachapa = norm360(360 - parivesha);
  return { dhuma, vyatipata, parivesha, indrachapa, upaketu: norm360(sunAbs - 30) };
}

const DAY_RULERS = [[0, 1, 2, 3, 4, 5, 6, -1], [1, 2, 3, 4, 5, 6, -1, 0], [2, 3, 4, 5, 6, -1, 0, 1], [3, 4, 5, 6, -1, 0, 1, 2], [4, 5, 6, -1, 0, 1, 2, 3], [5, 6, -1, 0, 1, 2, 3, 4], [6, -1, 0, 1, 2, 3, 4, 5]];
const NIGHT_RULERS = [[4, 5, 6, -1, 0, 1, 2, 3], [5, 6, -1, 0, 1, 2, 3, 4], [6, -1, 0, 1, 2, 3, 4, 5], [0, 1, 2, 3, 4, 5, 6, -1], [1, 2, 3, 4, 5, 6, -1, 0], [2, 3, 4, 5, 6, -1, 0, 1], [3, 4, 5, 6, -1, 0, 1, 2]];
// planet index (PyJHora ids) + part point for each time upagraha
const TIME_UPAGRAHAS = [
  ["kaala", 0, "middle"], ["mrityu", 2, "middle"], ["arthaPraharaka", 3, "middle"],
  ["yamaGhantaka", 4, "middle"], ["gulika", 6, "begin"], ["maandi", 6, "middle"],
];

export function timeUpagrahas(engine, input, chart) {
  const place = { lat: input.lat, lon: input.lon, tzOffsetMinutes: input.tzOffsetMinutes };
  const sr = sunriseHours(engine, place, input.year, input.month, input.day);
  const ss = sunsetHours(engine, place, input.year, input.month, input.day);
  const birthH = input.hour + input.minute / 60 + (input.second || 0) / 3600;
  const civilWeekday = new Date(Date.UTC(input.year, input.month - 1, input.day)).getUTCDay();
  const out = {};
  if (sr === null || ss === null) return { available: false, reason: "No sunrise/sunset on the birth date at this latitude (polar day/night) — time-based upagrahas are not defined." };
  const dayLen = ss - sr, nightLen = 24 - dayLen;
  const isDay = birthH >= sr && birthH <= ss;
  const vaara = isDay || birthH > ss ? civilWeekday : (civilWeekday + 6) % 7;
  const rulers = isDay ? DAY_RULERS[vaara] : NIGHT_RULERS[vaara];
  const baseJdLocalMidnight = engine.swe.julday(input.year, input.month, input.day, 0);
  const moments = {};
  for (const [name, planet, part] of TIME_UPAGRAHAS) {
    const idx = rulers.indexOf(planet);
    let hourLocal;
    if (isDay) hourLocal = sr + idx * (dayLen / 8) + (part === "middle" ? dayLen / 16 : 0);
    else if (birthH > ss) hourLocal = ss + idx * (nightLen / 8) + (part === "middle" ? nightLen / 16 : 0);
    else hourLocal = (ss - 24) + idx * (nightLen / 8) + (part === "middle" ? nightLen / 16 : 0); // night began yesterday evening
    const jdUt = baseJdLocalMidnight - input.tzOffsetMinutes / 1440 + hourLocal / 24;
    moments[name] = jdUt;
    out[name] = chartAtJd(engine, input, jdUt).lagna.abs;
  }
  return { available: true, isDay, values: out, moments };
}

// ---------------- Special lagnas ----------------
const SIGN_OWNERS = [2, 5, 3, 1, 0, 3, 5, 2, 4, 6, 6, 4];
const INDU_FACTORS = [30, 16, 6, 8, 10, 12, 1];
export function specialLagnas(engine, input, chart) {
  const place = { lat: input.lat, lon: input.lon, tzOffsetMinutes: input.tzOffsetMinutes };
  const sr = sunriseHours(engine, place, input.year, input.month, input.day);
  const birthH = input.hour + input.minute / 60 + (input.second || 0) / 3600;
  const sun = chart.grahas[0], moon = chart.grahas[1], rahu = chart.grahas[7];
  const out = {};
  if (sr !== null) {
    const mins = (birthH - sr) * 60;
    out.bhava = norm360(sun.abs + mins * 0.25);
    out.hora = norm360(sun.abs + mins * 0.5);
    out.ghati = norm360(sun.abs + mins * 1.25);
    out.vighati = norm360(sun.abs + mins * 5.0);
    const sunSignClass = sun.sign % 3; // 0 movable, 1 fixed, 2 dual
    out.pranapada = norm360(out.vighati + (sunSignClass === 1 ? 240 : sunSignClass === 2 ? 120 : 0));
  }
  const ninthFrom = (sign) => SIGN_OWNERS[(sign + 8) % 12];
  let il = (INDU_FACTORS[ninthFrom(chart.lagna.sign)] + INDU_FACTORS[ninthFrom(moon.sign)]) % 12;
  if (il === 0) il = 12;
  out.indu = norm360(((moon.sign + il - 1) % 12) * 30 + moon.degree);
  out.kunda = norm360(chart.lagna.abs * 81);
  const moonAdd = moon.abs > rahu.abs ? 0 : 360;
  out.bhriguBindu = norm360(0.5 * (rahu.abs + moon.abs + moonAdd));
  const intoNak = moon.abs - Math.floor(moon.abs / (360 / 27)) * (360 / 27);
  out.sree = norm360(chart.lagna.abs + intoNak * 27);
  return out;
}

// ---------------- Sahams ----------------
const between = (a, b, c) => ((c - b) % 360 + 360) % 360 <= ((a - b) % 360 + 360) % 360;
function saham(A, B, C, checkPoint, night, swap = true) {
  const [X, Y] = night && swap ? [B, A] : [A, B];
  let v = X - Y + C;
  if (!between(X, Y, checkPoint)) v += 30;
  return norm360(v);
}
export function sahams(chart, isNight) {
  const L = chart.lagna.abs;
  const g = (i) => chart.grahas[i].abs;
  const out = {};
  const punya = saham(g(1), g(0), L, L, isNight);
  out.punya = { name: "Punya (fortune)", abs: punya };
  out.vidya = { name: "Vidya (learning)", abs: saham(g(0), g(1), L, L, isNight) };
  out.yasas = { name: "Yasas (fame)", abs: saham(g(4), punya, L, L, isNight) };
  out.mitra = { name: "Mitra (friends)", abs: saham(g(4), punya, g(5), L, isNight) };
  out.mahatmaya = { name: "Mahatmaya (greatness)", abs: saham(punya, g(2), L, L, isNight) };
  out.asha = { name: "Asha (desires)", abs: saham(g(6), g(2), L, L, isNight) };
  out.bhratri = { name: "Bhratri (siblings)", abs: saham(g(4), g(6), L, L, isNight, false) };
  out.rajya = { name: "Rajya (position)", abs: saham(g(6), g(0), L, L, isNight) };
  out.maathri = { name: "Maathri (mother)", abs: saham(g(1), g(5), L, L, isNight) };
  out.pithri = { name: "Pithri (father)", abs: saham(g(6), g(0), L, L, isNight) };
  out.sastra = { name: "Sastra (sciences)", abs: saham(g(4), g(6), g(3), L, isNight) };
  out.puthra = { name: "Puthra (children)", abs: saham(g(4), g(1), L, L, isNight) };
  out.jeeva = { name: "Jeeva (livelihood)", abs: saham(g(6), g(4), L, L, isNight) };
  out.karma = { name: "Karma (work)", abs: saham(g(2), g(3), L, L, isNight) };
  out.roga = { name: "Roga (health)", abs: saham(L, g(1), L, L, isNight, false) };
  out.bandhu = { name: "Bandhu (relatives)", abs: saham(g(3), g(1), L, L, isNight) };
  out.artha = { name: "Artha (wealth)", abs: saham(L + 30, g(SIGN_OWNERS[(chart.lagna.sign + 1) % 12]), L, L, isNight, false) };
  out.paradesa = { name: "Paradesa (foreign)", abs: saham(L + 240, g(SIGN_OWNERS[(chart.lagna.sign + 8) % 12]), L, L, isNight, false) };
  out.laabha = { name: "Laabha (gains)", abs: saham(L + 300, g(SIGN_OWNERS[(chart.lagna.sign + 10) % 12]), L, L, isNight, false) };
  out.vanika = { name: "Vanika (commerce)", abs: saham(g(1), g(3), L, L, isNight) };
  out.vivaha = { name: "Vivaha (marriage)", abs: saham(g(5), g(6), L, L, isNight) };
  out.gaurava = { name: "Gaurava (honour)", abs: saham(g(0), g(1), g(4), g(4), isNight) };
  // Karyasiddhi: Saturn − Sun (day) / Saturn − Moon (night) + lord of that luminary's sign
  const lum = isNight ? g(1) : g(0);
  const lumSign = isNight ? chart.grahas[1].sign : chart.grahas[0].sign;
  out.karyasiddhi = { name: "Karyasiddhi (success)", abs: saham(g(6), lum, g(SIGN_OWNERS[lumSign]), L, isNight, false) };
  // Samartha: Mars − Lagna lord + Lagna (Jupiter − Mars + Lagna if Mars owns Lagna)
  const lagnaLord = SIGN_OWNERS[chart.lagna.sign];
  out.samartha = { name: "Samartha (enterprise)", abs: lagnaLord === 2 ? saham(g(4), g(2), L, L, isNight) : saham(g(2), g(lagnaLord), L, L, isNight) };
  return out;
}

// ---------------- Avasthas ----------------
const BALADI_ODD = ["Balya (infant)", "Kumara (youth)", "Yuva (adolescent)", "Vriddha (old)", "Mrita (fully inactive)"];
const STRENGTHS_G = [
  [4, 1, 2, 2, 5, 2, 0, 3, 3, 1, 1, 3], [2, 4, 3, 5, 3, 3, 2, 0, 2, 2, 2, 2],
  [5, 2, 1, 0, 3, 1, 2, 5, 3, 4, 2, 3], [2, 3, 5, 1, 3, 5, 3, 2, 2, 2, 2, 0],
  [3, 1, 1, 4, 3, 1, 1, 3, 5, 0, 2, 5], [2, 5, 3, 1, 1, 0, 5, 2, 3, 3, 3, 4],
  [0, 3, 3, 1, 1, 3, 4, 1, 2, 5, 5, 2],
];
export function avasthas(chart) {
  return chart.grahas.slice(0, 7).map((g, p) => {
    const band = Math.min(4, Math.floor(g.degree / 6));
    const oddSign = g.sign % 2 === 0; // Aries (index 0) is the 1st (odd) sign
    const baladi = oddSign ? BALADI_ODD[band] : BALADI_ODD[4 - band];
    const s = STRENGTHS_G[p][g.sign];
    const jagradadi = s >= 4 ? "Jagrita (awake)" : s >= 2 ? "Swapna (dreaming)" : "Sushupta (sleeping)";
    return { planet: g.name, baladi, jagradadi };
  });
}
