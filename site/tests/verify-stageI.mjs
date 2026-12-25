// Stage I verification.
// Astrocartography: RA/Dec re-derived independently from ecliptic
// coordinates + true obliquity; ASC/DSC curve points brute-force checked
// by converting back to altitude (must be ~0 on the horizon); MC checked
// against the hour-angle identity at a shifted longitude.
// Life Weather: sample months recomputed independently (transit signs
// via full computeChart instead of direct calc), bounds and counts.
import { createKundliEngine } from "../js/kundli.js";
import { computeAdvanced } from "../js/advanced.js";
import { acgData, lifeWeather } from "../js/visuals.js";

let pass = 0, fail = 0; const failures = [];
const check = (name, cond, extra = "") => { if (cond) pass++; else { fail++; failures.push(name + " " + extra); } };
const dDiff = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };
const engine = await createKundliEngine(new URL("../lib/swisseph-1.1.0/wasm/swisseph.wasm", import.meta.url).pathname);
const swe = engine.swe;
const input = { year: 1996, month: 5, day: 29, hour: 16, minute: 59, second: 0, lat: 29.1492, lon: 75.7217, tzOffsetMinutes: 330 };
const chart = engine.computeChart(input);
const adv = computeAdvanced(engine, chart);
const acg = acgData(engine, chart);

// Independent RA/Dec from tropical ecliptic (lambda, beta) + obliquity
const nut = swe.calc_ut(chart.jdUt, swe.SE_ECL_NUT, 0);
const eps = nut[0] * Math.PI / 180;
const BODY = [swe.SE_SUN, swe.SE_MOON, swe.SE_MARS, swe.SE_MERCURY, swe.SE_JUPITER, swe.SE_VENUS, swe.SE_SATURN, swe.SE_MEAN_NODE];
acg.planets.forEach((p, i) => {
  if (p.name === "Ketu") { check("ketu opposite rahu", dDiff(p.ra, acg.planets[7].ra + 180) < 1e-9 && Math.abs(p.dec + acg.planets[7].dec) < 1e-9); return; }
  const ecl = swe.calc_ut(chart.jdUt, BODY[i], swe.SEFLG_SWIEPH);
  const lam = ecl[0] * Math.PI / 180, bet = ecl[1] * Math.PI / 180;
  const ra = Math.atan2(Math.sin(lam) * Math.cos(eps) - Math.tan(bet) * Math.sin(eps), Math.cos(lam)) * 180 / Math.PI;
  const dec = Math.asin(Math.sin(bet) * Math.cos(eps) + Math.cos(bet) * Math.sin(eps) * Math.sin(lam)) * 180 / Math.PI;
  check(`acg ${p.name} RA`, dDiff(p.ra, ((ra % 360) + 360) % 360) < 0.05, `${p.ra} vs ${ra}`);
  check(`acg ${p.name} Dec`, Math.abs(p.dec - dec) < 0.05, `${p.dec} vs ${dec}`);
  // MC identity: at longitude mc, hour angle = GAST + mc - RA == 0
  check(`acg ${p.name} MC hour angle`, dDiff(acg.gast + p.mc - p.ra + 360, 360) < 0.01 || dDiff(acg.gast + p.mc - p.ra, 0) < 0.01);
  // ASC curve brute force: altitude at (lat, lon) must be ~0
  for (const pt of [p.ascCurve[10], p.ascCurve[33], p.dscCurve[20]]) {
    if (!pt) continue;
    const phi = pt.lat * Math.PI / 180, del = p.dec * Math.PI / 180;
    const H = (acg.gast + pt.lon - p.ra) * Math.PI / 180;
    const alt = Math.asin(Math.sin(del) * Math.sin(phi) + Math.cos(del) * Math.cos(phi) * Math.cos(H)) * 180 / Math.PI;
    check(`acg ${p.name} horizon alt @${pt.lat}`, Math.abs(alt) < 0.05, `alt ${alt}`);
  }
});

// Life Weather
const lw = lifeWeather(engine, chart, adv, 3);
check("lw has 36 months", lw.length === 36, String(lw.length));
check("lw scores in [0,100]", lw.every((r) => r.score >= 0 && r.score <= 100));
check("lw 2027 maha is Jupiter (golden running dasha)", lw.filter((r) => r.year === 2027).every((r) => r.maha === "Jupiter"));
for (const idx of [0, 13, 35]) {
  const r = lw[idx];
  const c2 = engine.computeChart({ year: r.year, month: r.month, day: 15, hour: 17, minute: 30, second: 0, lat: input.lat, lon: input.lon, tzOffsetMinutes: 330 });
  const sav = adv.ashtakavarga.sav, lordSign = {};
  for (const g of chart.grahas) lordSign[g.name] = g.sign;
  const expect = Math.max(0, Math.min(100, Math.round((50 + 1.2 * (sav[lordSign[r.maha]] - 28) + 0.6 * (sav[lordSign[r.antar || r.maha]] - 28) + 0.8 * (sav[c2.grahas[4].sign] - 28) + 0.4 * (sav[c2.grahas[6].sign] - 28)) * 10) / 10));
  check(`lw month ${idx} recomputed`, Math.abs(expect - r.score) < 0.51, `${r.score} vs ${expect}`);
}
console.log(`Stage I: ${pass} passed, ${fail} failed`);
if (failures.length) { console.log(failures.slice(0, 20).join("\n")); process.exit(1); }
