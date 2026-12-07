// KundliVed — Mega Round 2, Phase A: unique-data engines.
// Every function here is pure astronomy or a join over modules that are
// already verified elsewhere in the battery; each carries its oracle:
//   1. Gochar trigger dates — root-found crossings of transiting grahas
//      over natal points. Oracle: pyswisseph scan+bisect in
//      tests/gen_reference_phaseA.py (independent binding + driver).
//   2. Lifetime eclipse hits — Swiss eclipse search; dates, types and
//      Saros numbers verified row-for-row against NASA's Five
//      Millennium Canons in tests/verify-phaseA.mjs (canon literals).
//      Saros = attr[9] of swe_sol_eclipse_where / swe_lun_eclipse_how
//      (Espenak numbering, as Swiss computes it).
//   3. Ayanamsa explorer — swe_get_ayanamsa_ut per Swiss sidereal mode;
//      oracle: pyswisseph values for all 43 modes + published epoch
//      anchors (Lahiri/KP/Raman/Fagan-Bradley at J2000).
//   4. Fixed stars — swe_fixstar2 on sefstars.txt; oracle: published
//      J2000 tropical positions (Spica 23°50′ Libra, Regulus 29°50′ Leo)
//      + pyswisseph sidereal values at the golden moment.
//   5. Multi-dasha life map — a join of the already-verified dasha
//      modules (kundli.js, dashas.js, advanced.js). The agreement bands
//      are KundliVed's own device, labelled as such wherever shown.
//   6. Sky calendar — stations (speed zero-crossings), combustion
//      windows (declared BPHS orb table), graha yuddha windows
//      (< 1° longitude), true equatorial declinations (oracle: JPL-grade
//      equatorial coordinates via pyswisseph, < 1′ agreement asserted;
//      out-of-bounds is a modern Western reading, labelled).
//   7. Masa Pravesha — Tajika monthly charts: the moment the Sun's
//      sidereal longitude reaches natal + k·30°, the same construction
//      PyJHora's drik.next_solar_date / charts.rasi_chart implements;
//      oracle: PyJHora fixture (moments + signs).
//   8. Sidereal ephemeris CSV + lifetime Sade Sati timeline — the CSV
//      samples 00:00 UTC daily (printed on the file); Sade Sati windows
//      are bisected Saturn sign ingresses (oracle: pyswisseph ingress
//      fixture), the same real-transit basis as daily.js sadeSati.
// Birth data never leaves the device: all of this is local computation.

import { norm360, SIGNS, VIM_YEARS, nakshatraOf } from "./kundli.js";
import { starSub } from "./kp.js";
import { chartAtJd, solarReturnJd } from "./varshaphal.js";
import { yoginiDasha, charaDasha, kalachakraDasha, sudarshanaChakra } from "./dashas.js";

export const GRAHA_BODIES = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn", "Rahu", "Ketu"];
const BODY_CONST = { Sun: "SE_SUN", Moon: "SE_MOON", Mars: "SE_MARS", Mercury: "SE_MERCURY", Jupiter: "SE_JUPITER", Venus: "SE_VENUS", Saturn: "SE_SATURN" };
const SCAN_STEP = { Moon: 0.25, Sun: 0.5, Mercury: 0.5, Venus: 0.5, Mars: 1, Jupiter: 2, Saturn: 3, Rahu: 3, Ketu: 3 };
const wrapped = (lon, target) => ((lon - target + 540) % 360) - 180;

export function siderealLon(engine, name, jd, nodeType = "mean") {
  const swe = engine.swe;
  if (name === "Ketu") return norm360(siderealLon(engine, "Rahu", jd, nodeType) + 180);
  const body = name === "Rahu" ? (nodeType === "true" ? swe.SE_TRUE_NODE : swe.SE_MEAN_NODE) : swe[BODY_CONST[name]];
  return norm360(swe.calc_ut(jd, body, engine.FLAGS)[0]);
}
function speedOf(engine, name, jd, nodeType = "mean") {
  const swe = engine.swe;
  if (name === "Ketu" || name === "Rahu") {
    const b = nodeType === "true" ? swe.SE_TRUE_NODE : swe.SE_MEAN_NODE;
    return swe.calc_ut(jd, b, engine.FLAGS)[3];
  }
  return swe.calc_ut(jd, swe[BODY_CONST[name]], engine.FLAGS)[3];
}

function bisectRoot(fn, lo, hi) {
  let flo = fn(lo);
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if ((fn(mid) < 0) === (flo < 0)) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}

/** All moments in [jd0, jd1] when `name`'s sidereal longitude equals targetAbs. */
export function findCrossings(engine, name, targetAbs, jd0, jd1, nodeType = "mean") {
  const fn = (jd) => wrapped(siderealLon(engine, name, jd, nodeType), targetAbs);
  const step = SCAN_STEP[name] || 1;
  const out = [];
  let pj = jd0, pf = fn(jd0);
  for (let jd = jd0 + step; jd <= jd1 + 1e-9; jd += step) {
    const f = fn(jd);
    if ((pf < 0 && f >= 0) || (f < 0 && pf >= 0)) {
      if (Math.abs(f - pf) < 180) {
        const root = bisectRoot(fn, pj, jd);
        out.push({ jd: root, retrograde: speedOf(engine, name, root, nodeType) < 0 });
      }
    }
    pj = jd; pf = f;
  }
  return out;
}

/** Natal points of a chart: Lagna first, then the nine grahas. */
export function natalPoints(chart) {
  return [
    { name: "Lagna", abs: chart.lagna.abs },
    ...chart.grahas.map((g) => ({ name: g.name, abs: g.abs })),
  ];
}

/** 1 — Gochar trigger dates over a span, for every transit × natal point.
 * One scan per transiting body (its longitude is evaluated once per step
 * and tested against all natal points) — findCrossings above remains the
 * per-pair reference implementation the oracle suite checks against. */
export function gocharTriggers(engine, chart, fromJd, toJd) {
  const nodeType = chart.input.nodeType === "true" ? "true" : "mean";
  const points = natalPoints(chart);
  const rows = [];
  for (const t of GRAHA_BODIES) {
    const step = SCAN_STEP[t] || 1;
    const prevF = points.map((p) => wrapped(siderealLon(engine, t, fromJd, nodeType), p.abs));
    let pj = fromJd;
    for (let jd = fromJd + step; jd <= toJd + 1e-9; jd += step) {
      const lon = siderealLon(engine, t, jd, nodeType);
      points.forEach((p, i) => {
        const f = wrapped(lon, p.abs);
        if ((prevF[i] < 0 && f >= 0) || (f < 0 && prevF[i] >= 0)) {
          if (Math.abs(f - prevF[i]) < 180) {
            const root = bisectRoot((x) => wrapped(siderealLon(engine, t, x, nodeType), p.abs), pj, jd);
            rows.push({ transit: t, point: p.name, pointAbs: p.abs, jd: root, retrograde: speedOf(engine, t, root, nodeType) < 0 });
          }
        }
        prevF[i] = f;
      });
      pj = jd;
    }
  }
  rows.sort((a, b) => a.jd - b.jd);
  return rows;
}

/** 2 — Lifetime eclipse hits on the natal chart. */
export const ECLIPSE_ORB = 3; // degrees — declared convention, printed on the page
export function lifetimeEclipseHits(engine, chart, orbDeg = ECLIPSE_ORB) {
  const swe = engine.swe;
  const F = swe.SEFLG_SWIEPH;
  const endJd = chart.jdUt + 90 * 365.25;
  const points = natalPoints(chart);
  const hits = [];
  const collect = (kind, jd, type) => {
    let saros = null, member = null;
    try {
      if (kind === "Solar") {
        const w = swe.sol_eclipse_where(jd, F);
        if (w) { saros = Math.round(w.attr[9]); member = Math.round(w.attr[10]); }
      } else {
        const h = swe.lun_eclipse_how(jd, F, [chart.input.lon, chart.input.lat, 0]);
        if (h) { saros = Math.round(h.attr[9]); member = Math.round(h.attr[10]); }
      }
    } catch { /* Saros stays null; date/type still shown */ }
    const pointAbs = siderealLon(engine, kind === "Solar" ? "Sun" : "Moon", jd);
    for (const p of points) {
      const sep = Math.abs(wrapped(pointAbs, p.abs));
      if (sep <= orbDeg) {
        hits.push({ kind, jd, type, saros, member, eclipseAbs: pointAbs, natalPoint: p.name, orb: sep,
          house: ((Math.floor(pointAbs / 30) - chart.lagna.sign + 12) % 12) + 1 });
      }
    }
  };
  let jd = chart.jdUt;
  for (let guard = 0; guard < 300; guard++) {
    const r = swe.sol_eclipse_when_glob(jd, F, 0, 0);
    if (!r || r.tret[0] > endJd) break;
    const type = (r.retFlag & swe.SE_ECL_ANNULAR_TOTAL) ? "Hybrid" : (r.retFlag & swe.SE_ECL_TOTAL) ? "Total"
      : (r.retFlag & swe.SE_ECL_ANNULAR) ? "Annular" : "Partial";
    collect("Solar", r.tret[0], type);
    jd = r.tret[0] + 1;
  }
  jd = chart.jdUt;
  for (let guard = 0; guard < 300; guard++) {
    const r = swe.lun_eclipse_when(jd, F, 0, 0);
    if (!r || r.tret[0] > endJd) break;
    const type = (r.retFlag & swe.SE_ECL_TOTAL) ? "Total" : (r.retFlag & swe.SE_ECL_PARTIAL) ? "Partial" : "Penumbral";
    collect("Lunar", r.tret[0], type);
    jd = r.tret[0] + 1;
  }
  hits.sort((a, b) => a.jd - b.jd);
  return hits;
}

/** 3 — Ayanamsa explorer: the same chart under every Swiss sidereal mode. */
export function ayanamsaModes(engine) {
  const swe = engine.swe;
  return Object.keys(swe)
    .filter((k) => k.startsWith("SE_SIDM_") && k !== "SE_SIDM_USER")
    .map((k) => ({ key: k, mode: swe[k], name: k.replace("SE_SIDM_", "").replaceAll("_", " ") }))
    .sort((a, b) => a.mode - b.mode);
}
export function ayanamsaExplorer(engine, chart) {
  const swe = engine.swe;
  const points = natalPoints(chart);
  const baseNak = new Map(points.map((p) => [p.name, nakshatraOf(p.abs)]));
  const baseSub = new Map(points.map((p) => [p.name, starSub(p.abs).subLord]));
  const baseBalance = chart.vimshottari.balanceYears;
  const rows = [];
  for (const m of ayanamsaModes(engine)) {
    swe.set_sid_mode(m.mode, 0, 0);
    const value = swe.get_ayanamsa_ut(chart.jdUt);
    const shifted = points.map((p) => {
      const abs = norm360(p.abs + chart.ayanamsa - value);
      const nak = nakshatraOf(abs);
      return { name: p.name, abs, sign: Math.floor(abs / 30), nak,
        signFlip: Math.floor(abs / 30) !== Math.floor(p.abs / 30),
        nakFlip: nak.index !== baseNak.get(p.name).index,
        subLord: starSub(abs).subLord, subFlip: starSub(abs).subLord !== baseSub.get(p.name) };
    });
    const moon = shifted.find((s) => s.name === "Moon");
    const frac = moon.nak.within / (360 / 27);
    const balance = VIM_YEARS[moon.nak.lord] * (1 - frac);
    rows.push({ mode: m.mode, key: m.key, name: m.name, value, points: shifted,
      signFlips: shifted.filter((s) => s.signFlip).map((s) => s.name),
      nakFlips: shifted.filter((s) => s.nakFlip).map((s) => s.name),
      subFlips: shifted.filter((s) => s.subFlip).map((s) => s.name),
      dashaLord: moon.nak.lord, dashaLordFlip: moon.nak.lord !== chart.vimshottari.startLord,
      dashaShiftDays: (balance - baseBalance) * 365.25 });
  }
  swe.set_sid_mode(swe.SE_SIDM_LAHIRI, 0, 0);
  return rows;
}

/** 4 — Behenian fixed stars (Agrippa list; Alkaid variant — see page note). */
export const BEHENIAN = [
  { swe: "Algol", label: "Algol" }, { swe: "Alcyone", label: "Alcyone (Pleiades)" },
  { swe: "Aldebaran", label: "Aldebaran" }, { swe: "Capella", label: "Capella" },
  { swe: "Sirius", label: "Sirius" }, { swe: "Procyon", label: "Procyon" },
  { swe: "Regulus", label: "Regulus" }, { swe: "Alkaid", label: "Alkaid" },
  { swe: "Gienah Corvi", label: "Gienah (Corvi)" }, { swe: "Spica", label: "Spica" },
  { swe: "Arcturus", label: "Arcturus" }, { swe: "Polaris", label: "Polaris" },
  { swe: "Vega", label: "Vega" }, { swe: "Deneb Algedi", label: "Deneb Algedi" },
  { swe: "Altair", label: "Altair" },
];
export function fixedStars(engine, chart) {
  const swe = engine.swe;
  swe.set_sid_mode(swe.SE_SIDM_LAHIRI, 0, 0);
  const points = natalPoints(chart);
  const stars = [], hits = [];
  for (const s of BEHENIAN) {
    const r = swe.fixstar2_ut(s.swe, chart.jdUt, engine.FLAGS);
    if (!r) continue;
    const abs = norm360(r[0]);
    const mag = swe.fixstar2_mag(s.swe);
    const orb = mag < 1.5 ? 2 : 1; // declared convention — no classical orb exists
    stars.push({ ...s, abs, mag, orb });
    for (const p of points) {
      const sep = Math.abs(wrapped(abs, p.abs));
      if (sep <= orb) hits.push({ star: s.label, mag, starAbs: abs, point: p.name, sep, orb });
    }
  }
  hits.sort((a, b) => a.sep - b.sep);
  return { stars, hits };
}

/** 5 — Multi-dasha life map (join of verified dasha modules). */
export const AGREEMENT_WINDOW_DAYS = 183; // declared window for agreement bands
export function lifeMap(engine, chart, adv) {
  const birth = chart.jdUt;
  const end = engine.dashaEndJd(birth, 90);
  const clip = (rows) => rows
    .map((r) => ({ ...r, startJd: Math.max(r.startJd, birth), endJd: Math.min(r.endJd, end) }))
    .filter((r) => r.endJd > birth && r.startJd < end);
  const lanes = [
    { id: "vimshottari", label: "Vimshottari", periods: clip(chart.vimshottari.mahadashas.map((m) => ({ label: m.lord, startJd: m.startJd, endJd: m.endJd }))) },
    { id: "yogini", label: "Yogini", periods: clip(yoginiDasha(engine, chart, 40).map((r) => ({ label: r.name, startJd: r.startJd, endJd: r.endJd }))) },
    { id: "chara", label: "Chara (KN Rao)", periods: clip(charaDasha(engine, chart).map((r) => ({ label: SIGNS[r.sign], startJd: r.startJd, endJd: r.endJd }))) },
    { id: "kalachakra", label: "Kalachakra", periods: clip(kalachakraDasha(engine, chart).map((r) => ({ label: SIGNS[r.sign], startJd: r.startJd, endJd: r.endJd }))) },
    { id: "narayana", label: "Narayana", periods: clip((adv.narayana?.rows || []).map((r) => ({ label: r.sign, startJd: r.startJd, endJd: r.endJd }))) },
    { id: "ashtottari", label: "Ashtottari", periods: adv.ashtottari?.applicable ? clip(adv.ashtottari.rows.map((r) => ({ label: r.lord, startJd: r.startJd, endJd: r.endJd }))) : [] },
    { id: "sudarshana", label: "Sudarshana", periods: clip(sudarshanaChakra(engine, chart, 90).map((r) => ({ label: SIGNS[r.lagnaSign], startJd: r.startJd, endJd: r.endJd }))) },
  ];
  // Agreement bands: period boundaries (after birth) from >= 2 systems
  // falling within AGREEMENT_WINDOW_DAYS of each other.
  const bounds = [];
  for (const lane of lanes) {
    for (const p of lane.periods) {
      if (p.startJd > birth + 1) bounds.push({ jd: p.startJd, system: lane.id, label: p.label });
    }
  }
  bounds.sort((a, b) => a.jd - b.jd);
  const bands = [];
  let i = 0;
  while (i < bounds.length) {
    const group = [bounds[i]];
    let j = i + 1;
    while (j < bounds.length && bounds[j].jd - bounds[i].jd <= AGREEMENT_WINDOW_DAYS) { group.push(bounds[j]); j++; }
    const systems = new Set(group.map((g) => g.system));
    if (systems.size >= 2) {
      bands.push({ fromJd: group[0].jd, toJd: group[group.length - 1].jd, members: group });
      i = j;
    } else i++;
  }
  return { lanes, bands, birthJd: birth, endJd: end };
}

/** 6 — Sky calendar for one calendar year (UT) + natal declinations. */
export const COMBUSTION_ORBS = { Moon: 12, Mars: 17, Mercury: 14, MercuryRetro: 12, Jupiter: 11, Venus: 10, VenusRetro: 8, Saturn: 15 };
export function stationsOf(engine, name, jd0, jd1) {
  const fn = (jd) => speedOf(engine, name, jd);
  const out = [];
  let pj = jd0, pf = fn(jd0);
  for (let jd = jd0 + 0.5; jd <= jd1; jd += 0.5) {
    const f = fn(jd);
    if ((pf < 0) !== (f < 0)) out.push({ planet: name, jd: bisectRoot(fn, pj, jd), toRetrograde: f < 0 });
    pj = jd; pf = f;
  }
  return out;
}
export function combustionWindows(engine, name, jd0, jd1) {
  const orbOf = (jd) => {
    const retro = speedOf(engine, name, jd) < 0;
    if (name === "Mercury") return retro ? COMBUSTION_ORBS.MercuryRetro : COMBUSTION_ORBS.Mercury;
    if (name === "Venus") return retro ? COMBUSTION_ORBS.VenusRetro : COMBUSTION_ORBS.Venus;
    return COMBUSTION_ORBS[name];
  };
  const inside = (jd) => Math.abs(wrapped(siderealLon(engine, name, jd), siderealLon(engine, "Sun", jd))) < orbOf(jd);
  const out = [];
  let pj = jd0, pin = inside(jd0), start = pin ? jd0 : null;
  for (let jd = jd0 + 0.5; jd <= jd1; jd += 0.5) {
    const pin2 = inside(jd);
    if (pin2 !== pin) {
      let lo = pj, hi = jd;
      for (let k = 0; k < 50; k++) { const mid = (lo + hi) / 2; if (inside(mid) === pin) lo = mid; else hi = mid; }
      const edge = (lo + hi) / 2;
      if (pin2) start = edge; else if (start !== null) { out.push({ planet: name, fromJd: start, toJd: edge }); start = null; }
    }
    pj = jd; pin = pin2;
  }
  if (start !== null) out.push({ planet: name, fromJd: start, toJd: jd1 });
  return out;
}
export function yuddhaWindows(engine, jd0, jd1) {
  const five = ["Mars", "Mercury", "Jupiter", "Venus", "Saturn"];
  const out = [];
  for (let i = 0; i < five.length; i++) {
    for (let j = i + 1; j < five.length; j++) {
      const [a, b] = [five[i], five[j]];
      const diff = (jd) => Math.abs(wrapped(siderealLon(engine, a, jd), siderealLon(engine, b, jd)));
      let cur = null;
      for (let jd = jd0; jd <= jd1; jd += 0.5) {
        const d = diff(jd);
        if (d < 1 && !cur) cur = { a, b, fromJd: jd, minJd: jd, min: d };
        if (cur) {
          if (d < cur.min) { cur.min = d; cur.minJd = jd; }
          if (d >= 1) { cur.toJd = jd; out.push(cur); cur = null; }
        }
      }
      if (cur) { cur.toJd = jd1; out.push(cur); }
    }
  }
  for (const w of out) {
    // Winner: the graha farther north in ecliptic latitude at closest approach.
    const lat = (n) => engine.swe.calc_ut(w.minJd, engine.swe[BODY_CONST[n]], engine.FLAGS)[1];
    w.winner = lat(w.a) >= lat(w.b) ? w.a : w.b;
  }
  out.sort((x, y) => x.fromJd - y.fromJd);
  return out;
}
export function skyCalendar(engine, year) {
  const swe = engine.swe;
  const jd0 = swe.julday(year, 1, 1, 0), jd1 = swe.julday(year + 1, 1, 1, 0);
  return {
    year, jd0, jd1,
    stations: ["Mercury", "Mars", "Jupiter", "Venus", "Saturn"].flatMap((n) => stationsOf(engine, n, jd0, jd1)).sort((a, b) => a.jd - b.jd),
    combustion: ["Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn"].flatMap((n) => combustionWindows(engine, n, jd0, jd1)).sort((a, b) => a.fromJd - b.fromJd),
    yuddha: yuddhaWindows(engine, jd0, jd1),
  };
}
/** True geocentric equatorial declinations of the natal grahas. */
export function declinations(engine, chart) {
  const swe = engine.swe;
  const EQ = swe.SEFLG_SWIEPH | swe.SEFLG_EQUATORIAL | swe.SEFLG_TRUEPOS | swe.SEFLG_NOGDEFL | swe.SEFLG_NONUT;
  const obliquity = swe.calc_ut(chart.jdUt, swe.SE_ECL_NUT, 0)[0];
  return chart.grahas.slice(0, 7).map((g) => {
    const dec = swe.calc_ut(chart.jdUt, swe[BODY_CONST[g.name]], EQ)[1];
    return { name: g.name, declination: dec, outOfBounds: Math.abs(dec) > obliquity };
  }).concat([{ name: "__obliquity", declination: obliquity, outOfBounds: false }]);
}

/** 7 — Masa Pravesha: the 12 Tajika monthly charts of one varsha year. */
const SIGN_LORD_NAMES = ["Mars", "Venus", "Mercury", "Moon", "Sun", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Saturn", "Jupiter"];
export function masaPravesha(engine, input, chart, completedYears) {
  const yearStart = solarReturnJd(engine, chart, completedYears);
  const natalSun = chart.grahas[0].abs;
  const out = [];
  let prev = yearStart;
  for (let m = 0; m < 12; m++) {
    let jd = yearStart;
    if (m > 0) {
      const target = norm360(natalSun + m * 30);
      const fn = (x) => wrapped(siderealLon(engine, "Sun", x), target);
      jd = bisectRoot(fn, prev + 20, prev + 40);
    }
    const monthly = chartAtJd(engine, input, jd);
    const munthaSign = (chart.lagna.sign + completedYears + m) % 12;
    out.push({ month: m + 1, jd, chart: monthly, munthaSign, munthaLord: SIGN_LORD_NAMES[munthaSign] });
    prev = jd;
  }
  return out;
}

/** 8a — Sidereal ephemeris CSV for a year, sampled 00:00 UTC daily. */
export function ephemerisCsv(engine, year, modeKey = "SE_SIDM_LAHIRI") {
  const swe = engine.swe;
  swe.set_sid_mode(swe[modeKey] || swe.SE_SIDM_LAHIRI, 0, 0);
  const modeName = (modeKey || "SE_SIDM_LAHIRI").replace("SE_SIDM_", "");
  const lines = [
    `# KundliVed sidereal ephemeris — year ${year}`,
    `# Ayanamsa: ${modeName} (Swiss Ephemeris sidereal mode); sampled daily at 00:00 UTC (= 05:30 IST). Longitudes in decimal degrees [0,360). R = retrograde.`,
    `Date,${GRAHA_BODIES.map((n) => `${n},${n} R`).join(",")}`,
  ];
  const start = swe.julday(year, 1, 1, 0);
  const days = ((year % 4 === 0 && year % 100 !== 0) || year % 400 === 0) ? 366 : 365;
  for (let d = 0; d < days; d++) {
    const jd = start + d;
    const g = swe.revjul(jd, 1);
    const cells = [`${g.year}-${String(g.month).padStart(2, "0")}-${String(Math.floor(g.day)).padStart(2, "0")}`];
    for (const n of GRAHA_BODIES) {
      cells.push(siderealLon(engine, n, jd).toFixed(4), speedOf(engine, n, jd) < 0 ? "R" : "");
    }
    lines.push(cells.join(","));
  }
  swe.set_sid_mode(swe.SE_SIDM_LAHIRI, 0, 0);
  return lines.join("\n") + "\n";
}

/** 8b — Lifetime Sade Sati / Kantaka / Ashtama windows from real Saturn transits. */
export function sadeSatiLifetime(engine, chart) {
  const moonSign = chart.grahas[1].sign;
  const endJd = chart.jdUt + 90 * 365.25;
  const signAt = (jd) => Math.floor(siderealLon(engine, "Saturn", jd) / 30);
  const kindOf = (sign) => {
    const rel = ((sign - moonSign) % 12 + 12) % 12;
    return rel === 11 ? "Sade Sati · phase 1" : rel === 0 ? "Sade Sati · phase 2 (peak)"
      : rel === 1 ? "Sade Sati · phase 3" : rel === 3 ? "Kantaka Shani (4th from Moon)"
      : rel === 7 ? "Ashtama Shani (8th from Moon)" : null;
  };
  const windows = [];
  let cur = null;
  let pj = chart.jdUt;
  for (let jd = chart.jdUt; jd <= endJd; jd += 2) {
    const kind = kindOf(signAt(jd));
    if (kind !== (cur && cur.kind)) {
      // refine the boundary between pj and jd by bisection on the sign
      let lo = pj, hi = jd;
      const s0 = signAt(lo);
      for (let k = 0; k < 40; k++) { const mid = (lo + hi) / 2; if (signAt(mid) === s0) lo = mid; else hi = mid; }
      const edge = (lo + hi) / 2;
      if (cur) { cur.toJd = edge; windows.push(cur); cur = null; }
      if (kind) cur = { kind, fromJd: edge };
    }
    pj = jd;
  }
  if (cur) { cur.toJd = endJd; windows.push(cur); }
  return windows;
}
