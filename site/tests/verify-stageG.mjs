// Stage G verification: eclipses vs NASA's published canon; upagrahas,
// special lagnas and sahams vs the PyJHora 5.0.6 oracle; night-birth
// upagrahas asserted by property (PyJHora's night arithmetic is defective —
// see note); avasthas by independent recomputation.
import fs from "node:fs";
import { createKundliEngine } from "../js/kundli.js";
import { nextEclipses, solarUpagrahas, timeUpagrahas, specialLagnas, sahams, avasthas } from "../js/skypack.js";
import { sunriseHours, sunsetHours } from "../js/dailyplus.js";

let pass = 0, fail = 0; const failures = [];
const check = (name, cond, extra = "") => { if (cond) pass++; else { fail++; failures.push(name + " " + extra); } };
const dDiff = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };

const engine = await createKundliEngine(new URL("../lib/swisseph-1.1.0/wasm/swisseph.wasm", import.meta.url).pathname);
const ref = JSON.parse(fs.readFileSync(new URL("./reference-stageG.json", import.meta.url), "utf8"));

// --- Eclipses vs NASA Five Millennium Canon (published dates/types) ---
const ecl = nextEclipses(engine, engine.swe.julday(2026, 12, 7, 0), 3);
const expSolar = [["2027-2-6", "Annular"], ["2027-8-2", "Total"], ["2028-1-26", "Annular"]];
const expLunar = [["2027-2-20", "Penumbral"], ["2027-7-18", "Penumbral"], ["2027-8-17", "Penumbral"]];
const ymd = (jd) => { const r = engine.swe.revjul(jd, 1); return `${r.year}-${r.month}-${Math.floor(r.day)}`; };
ecl.solar.forEach((e, i) => check(`eclipse solar ${i}`, ymd(e.jd) === expSolar[i][0] && e.type === expSolar[i][1], `${ymd(e.jd)} ${e.type} vs ${expSolar[i]}`));
ecl.lunar.forEach((e, i) => check(`eclipse lunar ${i}`, ymd(e.jd) === expLunar[i][0] && e.type === expLunar[i][1], `${ymd(e.jd)} ${e.type} vs ${expLunar[i]}`));

const SAHAM_CODES = { punya: "Pn", vidya: "Vd", yasas: "Ys", mitra: "Mi", mahatmaya: "Mh", asha: "As", samartha: "Sm", bhratri: "Bh", gaurava: "Gv", pithri: "Pi", rajya: "Rj", maathri: "Ma", puthra: "Pu", jeeva: "Jv", karma: "Km", roga: "Rg", sastra: "Ss", bandhu: "Bd", artha: "Ar", paradesa: "Pr", vanika: "Vk", karyasiddhi: "Ks", vivaha: "Vv", laabha: "Lb" };

for (const rc of ref.charts) {
  const input = { name: rc.name, year: rc.dob[0], month: rc.dob[1], day: rc.dob[2], hour: rc.tob[0], minute: rc.tob[1], second: rc.tob[2], lat: rc.lat, lon: rc.lon, tzOffsetMinutes: rc.tz * 60 };
  const chart = engine.computeChart(input);
  const so = solarUpagrahas(chart.grahas[0].abs);
  const SOLAR_KEY = { vyatipaata: "vyatipata", indrachaapa: "indrachapa" };
  for (const k of Object.keys(rc.solarUpagrahas)) check(`${rc.name} solar ${k}`, dDiff(so[SOLAR_KEY[k] || k], rc.solarUpagrahas[k]) < 0.02, `${so[k]} vs ${rc.solarUpagrahas[k]}`);
  const sl = specialLagnas(engine, input, chart);
  for (const k of Object.keys(rc.specialLagnas)) {
    // Kunda multiplies the Lagna by 81, amplifying sub-0.002° engine
    // differences; Bhrigu Bindu in PyJHora silently uses the TRUE node
    // (const._RAHU default) while the site declares the mean node — the
    // difference is half the mean/true node gap (~0.7°).
    const tol = k === "kunda" ? 0.45 : k === "bhriguBindu" ? 0.8 : 0.05;
    check(`${rc.name} special ${k}`, dDiff(sl[k], rc.specialLagnas[k]) < tol, `${sl[k]} vs ${rc.specialLagnas[k]}`);
  }
  if (rc.name === "golden") console.log("NOTE bhriguBindu: PyJHora uses TRUE node (172.13°) internally; site uses declared MEAN node (170.71°) — BB differs by half the node gap, as documented.");
  const place = { lat: rc.lat, lon: rc.lon, tzOffsetMinutes: rc.tz * 60 };
  const sr = sunriseHours(engine, place, ...rc.dob), ss = sunsetHours(engine, place, ...rc.dob);
  const birthH = rc.tob[0] + rc.tob[1] / 60;
  const isNight = birthH < sr || birthH > ss;
  const sh = sahams(chart, isNight);
  for (const [key, code] of Object.entries(SAHAM_CODES)) {
    if (rc.sahams[code] === undefined || !sh[key]) continue;
    check(`${rc.name} saham ${key}`, dDiff(sh[key].abs, rc.sahams[code]) < 0.05, `${sh[key].abs} vs ${rc.sahams[code]}`);
  }
  const tu = timeUpagrahas(engine, input, chart);
  if (rc.name !== "london85") {
    for (const k of Object.keys(rc.timeUpagrahas)) check(`${rc.name} time-upagraha ${k}`, dDiff(tu.values[k], rc.timeUpagrahas[k]) < 0.35, `${tu.values[k]} vs ${rc.timeUpagrahas[k]}`);
  } else {
    // PyJHora's night path bases the parts at the NEXT sunrise with a
    // float-hour "night length" of |sunset − next sunrise| (~15.5h for
    // London in July vs the true 8.5h), landing ~14h before the birth
    // night. The site uses the classical sunset-based division; assert the
    // defining property instead: every upagraha moment must fall inside
    // the actual birth night (sunset → next sunrise).
    const sunsetJd = engine.swe.julday(...rc.dob, 0) - rc.tz / 24 + ss / 24;
    const nextSrJd = engine.swe.julday(rc.dob[0], rc.dob[1], rc.dob[2] + 1, 0) - rc.tz / 24 + sunriseHours(engine, place, rc.dob[0], rc.dob[1], rc.dob[2] + 1) / 24;
    for (const k of Object.keys(rc.timeUpagrahas)) {
      check(`london85 time-upagraha ${k} inside birth night`, tu.moments[k] > sunsetJd - 0.001 && tu.moments[k] < nextSrJd + 0.001, `moment ${tu.moments[k]} vs night ${sunsetJd}..${nextSrJd}`);
      check(`london85 time-upagraha ${k} differs from PyJHora defect`, dDiff(tu.values[k], rc.timeUpagrahas[k]) > 1, `${tu.values[k]} vs pyjhora ${rc.timeUpagrahas[k]}`);
    }
    console.log("NOTE london85: PyJHora night upagrahas use next-sunrise base + float-hour night length (defect); site uses classical sunset-based division — divergence expected and documented.");
  }
  // avasthas: independent recomputation
  const av = avasthas(chart);
  const ODD = ["Balya (infant)", "Kumara (youth)", "Yuva (adolescent)", "Vriddha (old)", "Mrita (fully inactive)"];
  av.forEach((row, i) => {
    const g = chart.grahas[i];
    const band = Math.min(4, Math.floor(g.degree / 6));
    check(`${rc.name} baladi ${row.planet}`, row.baladi === (g.sign % 2 === 0 ? ODD[band] : ODD[4 - band]));
  });
}
console.log(`Stage G: ${pass} passed, ${fail} failed`);
if (failures.length) { console.log(failures.slice(0, 30).join("\n")); process.exit(1); }
