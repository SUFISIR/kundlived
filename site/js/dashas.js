// KundliVed — Stage D dasha pack + Jaimini data.
// Every function mirrors the corresponding PyJHora 5.0.6 module, verified in
// tests/verify-stageD.mjs against tests/reference-stageD.json:
//   Yogini      — jhora/horoscope/dhasa/graha/yogini.py (default options)
//   Chara       — jhora/horoscope/dhasa/raasi/chara.py, KN Rao method
//                 (CHARA_TYPE_DEFAULT), durations per _dhasa_duration_knrao_method
//   Kalachakra  — jhora/horoscope/dhasa/raasi/kalachakra.py, Raghavacharya
//                 method (KALACHAKRA_TYPE_DEFAULT), deha-rasi mapping
//   Sudarshana  — jhora/horoscope/dhasa/sudharsana_chakra.py (BPHS Ch. 74:
//                 Lagna, Moon and Sun signs advance together, 1 year per house)
//   Argala      — jhora/horoscope/chart/house.py get_argala (BPHS Ch. 31 /
//                 Jaimini): argala houses 2,4,5,11; virodhargala 12,10,9,3.
// Period boundaries use the engine's solar-arc dashaEndJd/dashaStartJd — the
// same machinery PyJHora uses (drik._get_dhasa_start_jd / _bounded_end_jd).

const NAK_LEN = 360 / 27;
const NAV_LEN = 30 / 9;

function graha(chart, name) { return chart.grahas.find((g) => g.name === name); }
function signOfId(chart) {
  const m = {};
  chart.grahas.forEach((g, i) => { m[i] = g.sign; });
  return m; // ids 0..8 = Sun..Ketu, matching advanced.js positions
}

// ---------------- Yogini ----------------
// Cycle order and durations from dhasa_adhipathi_list (insertion order):
// Moon 1y (Mangala), Sun 2y (Pingala), Jupiter 3y (Dhanya), Mars 4y
// (Bhramari), Mercury 5y (Bhadrika), Saturn 6y (Ulka), Venus 7y (Siddha),
// Rahu 8y (Sankata). Seed: the star lists of dhasa_adhipathi_dict.
const YOGINI_CYCLE = [
  { lord: 1, name: "Mangala", years: 1 }, { lord: 0, name: "Pingala", years: 2 },
  { lord: 4, name: "Dhanya", years: 3 }, { lord: 2, name: "Bhramari", years: 4 },
  { lord: 3, name: "Bhadrika", years: 5 }, { lord: 6, name: "Ulka", years: 6 },
  { lord: 5, name: "Siddha", years: 7 }, { lord: 7, name: "Sankata", years: 8 },
];
const YOGINI_STARS = { 1: [6, 14, 22], 0: [7, 15, 23], 4: [8, 16, 24], 2: [1, 9, 17, 25], 3: [2, 10, 18, 26], 6: [3, 11, 19, 27], 5: [4, 12, 20], 7: [5, 13, 21] };

export function yoginiDasha(engine, chart, count = 24) {
  const moon = graha(chart, "Moon");
  const nak0 = Math.floor(moon.abs / NAK_LEN);
  const star = nak0 + 1;
  const seedLord = Number(Object.keys(YOGINI_STARS).find((l) => YOGINI_STARS[l].includes(star)));
  const startIdx = YOGINI_CYCLE.findIndex((y) => y.lord === seedLord);
  const frac = (moon.abs - nak0 * NAK_LEN) / NAK_LEN;
  const first = YOGINI_CYCLE[startIdx];
  let jd = engine.dashaStartJd(chart.jdUt, frac * first.years);
  const rows = [];
  for (let i = 0; i < count; i++) {
    const y = YOGINI_CYCLE[(startIdx + i) % 8];
    const end = engine.dashaEndJd(jd, y.years);
    rows.push({ lord: y.lord, name: y.name, years: y.years, startJd: jd, endJd: end });
    jd = end;
  }
  return rows;
}

// ---------------- Chara Dasha (Jaimini, KN Rao as in PyJHora default) ----
const SIGN_OWNERS = [2, 5, 3, 1, 0, 3, 5, 2, 4, 6, 6, 4]; // const.house_owners
const EVEN_FOOTED = [3, 4, 5, 9, 10, 11];
// const.house_strengths_of_planets (rows: planets 0..8, cols: signs 0..11);
// 4 = exalted, 0 = debilitated in PyJHora's KN Rao duration adjustment.
const STRENGTHS = [
  [4, 1, 2, 2, 5, 2, 0, 3, 3, 1, 1, 3], [2, 4, 3, 5, 3, 3, 2, 0, 2, 2, 2, 2],
  [5, 2, 1, 0, 3, 1, 2, 5, 3, 4, 2, 3], [2, 3, 5, 1, 3, 5, 3, 2, 2, 2, 2, 0],
  [3, 1, 1, 4, 3, 1, 1, 3, 5, 0, 2, 5], [2, 5, 3, 1, 1, 0, 5, 2, 3, 3, 3, 4],
  [0, 3, 3, 1, 1, 3, 4, 1, 2, 5, 5, 2], [1, 4, 4, 1, 1, 3, 3, 0, 0, 3, 1, 3],
  [1, 0, 0, 1, 1, 3, 3, 4, 4, 3, 1, 3],
];
const countRasis = (a, b) => ((b - a) % 12 + 12) % 12 + 1;

// Jaimini rasi drishti exactly as PyJHora house._get_raasi_drishti
// (movable excludes both raw-index neighbours among fixed signs, etc.).
const MOVABLE = [0, 3, 6, 9], FIXED = [1, 4, 7, 10], DUAL = [2, 5, 8, 11];
export function rasiDrishti(sign) {
  if (MOVABLE.includes(sign)) return FIXED.filter((f) => f !== sign + 1 && f !== sign - 1);
  if (FIXED.includes(sign)) return MOVABLE.filter((m) => m !== sign + 1 && m !== sign - 1);
  return DUAL.filter((d) => d !== sign);
}

// Stronger of the two Jaimini co-lords (Mars/Ketu for Scorpio, Saturn/Rahu
// for Aquarius) — mirror of house.stronger_planet_from_planet_positions /
// _stronger_planet_new: basic rule, co-planet count, Jupiter/Mercury/
// dispositor conjunction+rasi-aspect count, exaltation, sign modality
// (dual > fixed > movable), then higher in-sign longitude (nodes reversed).
export function strongerCoLord(chart, p1, p2) {
  const signOf = signOfId(chart);
  signOf.L = chart.lagna.sign;
  const degOf = (p) => chart.grahas[p].degree;
  const nodeHouse = p2 === 7 ? 10 : 7; // houses_of_rahu_kethu: Rahu->Aquarius, Ketu->Scorpio
  const h1 = signOf[p1], h2 = signOf[p2];
  if (h1 === nodeHouse && h2 !== nodeHouse) return p2;
  if (h2 === nodeHouse && h1 !== nodeHouse) return p1;
  const countIn = (h) => Object.values(signOf).filter((s) => s === h).length - 1;
  if (countIn(h1) !== countIn(h2)) return countIn(h1) > countIn(h2) ? p1 : p2;
  const aspecting = (target) => [0, 1, 2, 3, 4, 5, 6, 7, 8].filter((p) => rasiDrishti(signOf[p]).includes(target));
  const rule2 = (p, h) => {
    const disp = SIGN_OWNERS[h];
    const trio = [signOf[3], signOf[4], disp];
    let n = trio.filter((v) => v === h).length;
    const asp = aspecting(h);
    n += [3, 4, disp].filter((v) => asp.includes(v)).length;
    return n;
  };
  const r1 = rule2(p1, h1), r2 = rule2(p2, h2);
  if (r1 !== r2) return r1 > r2 ? p1 : p2;
  const s1 = STRENGTHS[p1][h1], s2 = STRENGTHS[p2][h2];
  if (s1 === 4 && s1 > s2) return p1;
  if (s2 === 4 && s2 > s1) return p2;
  const rank = (s) => (DUAL.includes(s) ? 3 : FIXED.includes(s) ? 2 : 1);
  if (rank(h1) !== rank(h2)) return rank(h1) > rank(h2) ? p1 : p2;
  const lon1 = p1 >= 7 ? 30 - degOf(p1) : degOf(p1);
  const lon2 = p2 >= 7 ? 30 - degOf(p2) : degOf(p2);
  return lon1 > lon2 ? p1 : p2;
}

export function charaLord(chart, sign) {
  if (sign === 7) return strongerCoLord(chart, 2, 8); // Mars vs Ketu
  if (sign === 10) return strongerCoLord(chart, 6, 7); // Saturn vs Rahu
  return SIGN_OWNERS[sign];
}

export function charaDuration(chart, sign) {
  const signOf = signOfId(chart);
  const lord = charaLord(chart, sign);
  const lordSign = signOf[lord];
  let years = (EVEN_FOOTED.includes(sign) ? countRasis(lordSign, sign) : countRasis(sign, lordSign)) - 1;
  if (years <= 0) years = 12;
  if (STRENGTHS[lord][lordSign] === 4) years += 1;
  else if (STRENGTHS[lord][lordSign] === 0) years -= 1;
  return years;
}

export function charaDasha(engine, chart) {
  const lagna = chart.lagna.sign;
  const ninth = (lagna + 8) % 12;
  const forward = !EVEN_FOOTED.includes(ninth);
  const rows = [];
  let jd = chart.jdUt;
  for (let i = 0; i < 12; i++) {
    const sign = forward ? (lagna + i) % 12 : ((lagna - i) % 12 + 12) % 12;
    const years = charaDuration(chart, sign);
    const end = engine.dashaEndJd(jd, years);
    rows.push({ sign, years, startJd: jd, endJd: end });
    jd = end;
  }
  return rows;
}

// ---------------- Kalachakra (Raghavacharya method, PyJHora default) -----
const KC_YEARS = [7, 16, 9, 21, 5, 9, 16, 7, 10, 4, 4, 10]; // const.kalachakra_dhasa_duration
const KC_SAVYA = [[0, 1, 2, 3], [4, 5, 6, 7], [8, 9, 10, 11]];
const KC_APASAVYA = [[7, 6, 5, 3], [4, 2, 1, 0], [11, 10, 9, 8]];
export function kcDehaSign(nak0, pada0) {
  const rows = Math.floor(nak0 / 3) % 2 === 0 ? KC_SAVYA : KC_APASAVYA;
  return rows[nak0 % 3][pada0];
}

export function kalachakraDasha(engine, chart) {
  const moon = graha(chart, "Moon");
  const lon = moon.abs;
  const rasi = Math.floor(lon / 30);
  const navIndex = Math.floor((lon - rasi * 30) / NAV_LEN);
  const navStart = rasi * 30 + navIndex * NAV_LEN;
  const fracLeft = Math.min(1, Math.max(0, (NAV_LEN - (lon - navStart)) / NAV_LEN));
  const seq = [];
  for (let i = 0; i < 9; i++) {
    const L = (navStart + i * NAV_LEN + 1e-9) % 360;
    const nak0 = Math.floor(L / NAK_LEN);
    const pada0 = Math.min(3, Math.floor((L - nak0 * NAK_LEN) / NAV_LEN));
    const sign = kcDehaSign(nak0, pada0);
    seq.push({ sign, years: KC_YEARS[sign] });
  }
  const elapsed = seq[0].years * (1 - fracLeft);
  let jd = engine.dashaStartJd(chart.jdUt, elapsed);
  return seq.map((s) => {
    const end = engine.dashaEndJd(jd, s.years);
    const row = { sign: s.sign, years: s.years, startJd: jd, endJd: end };
    jd = end;
    return row;
  });
}

// ---------------- Sudarshana Chakra ----------------
export function sudarshanaChakra(engine, chart, count = 12) {
  const lagna = chart.lagna.sign;
  const moon = graha(chart, "Moon").sign;
  const sun = graha(chart, "Sun").sign;
  const rows = [];
  let jd = chart.jdUt;
  for (let i = 0; i < count; i++) {
    const end = engine.dashaEndJd(jd, 1);
    rows.push({ lagnaSign: (lagna + i) % 12, moonSign: (moon + i) % 12, sunSign: (sun + i) % 12, startJd: jd, endJd: end });
    jd = end;
  }
  return rows;
}

// ---------------- Argala (BPHS Ch. 31 / Jaimini) ----------------
const ARGALA_HOUSES = [2, 4, 5, 11];
const VIRODHA_HOUSES = [12, 10, 9, 3];
export function argala(chart) {
  // occupants[sign] = planet ids (PyJHora's get_argala strips the Lagna
  // marker from its output, so the Lagna itself is not listed).
  const occupants = Array.from({ length: 12 }, () => []);
  chart.grahas.forEach((g, i) => occupants[g.sign].push(i));
  const lagna = chart.lagna.sign;
  const rows = [];
  for (let h = 0; h < 12; h++) {
    const pick = (offsets) => offsets.flatMap((o) => occupants[(lagna + h + o - 1) % 12]);
    rows.push({ house: h + 1, sign: (lagna + h) % 12, argala: pick(ARGALA_HOUSES), virodha: pick(VIRODHA_HOUSES) });
  }
  return rows;
}
