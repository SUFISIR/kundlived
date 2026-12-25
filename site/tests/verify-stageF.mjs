// Stage F verification: Varshaphal pack against the PyJHora oracle
// (reference-stageF.json): exact solar-return moments, annual chart signs,
// Varshesha (with PyJHora's own crash case recorded), Panchavargiya Bala,
// Mudda periods, Tithi Pravesha dates.
import { readFileSync } from "node:fs";
import { createKundliEngine } from "../js/kundli.js";
import { solarReturnJd, chartAtJd, panchavargiyaBala, varshesha, muddaDasha, tithiPraveshaJd } from "../js/varshaphal.js";

let pass = 0, fail = 0;
const failures = [], notes = [];
function check(name, cond, detail = "") {
  if (cond) pass++; else { fail++; failures.push(`${name}: ${detail}`); }
}
const ref = JSON.parse(readFileSync(new URL("./reference-stageF.json", import.meta.url), "utf8"));
const engine = await createKundliEngine();
const SIDEREAL_YEAR = 365.256364;

for (const c of ref.charts) {
  const [y, mo, d] = c.dob, [hh, mm, ss] = c.tob;
  const input = { year: y, month: mo, day: d, hour: hh, minute: mm, second: ss || 0, lat: c.lat, lon: c.lon, tzOffsetMinutes: Math.round(c.tz * 60), name: c.name };
  const chart = engine.computeChart(input);
  for (const yr of c.years) {
    const C = yr.completed;
    const rJd = solarReturnJd(engine, chart, C);
    check(`${c.name} C=${C} return moment`, Math.abs(rJd - yr.returnJdUt) <= 0.01, `diff ${(rJd - yr.returnJdUt).toFixed(4)} d`);
    const annual = chartAtJd(engine, input, rJd);
    let signsOk = true;
    yr.annual.forEach((p) => {
      const got = p.id === "L" ? annual.lagna.sign : annual.grahas[Number(p.id)].sign;
      if (got !== p.sign) signsOk = false;
    });
    check(`${c.name} C=${C} annual chart signs`, signsOk);
    // Panchavargiya bala: site total must equal the classical formula from
    // its own components, AND PyJHora's value must be explained EXACTLY by
    // its documented zip bug: pyjhora = (k + u + h + p + p)/4 (planet index
    // twice in place of drekkana/navamsa bala).
    const approx = chartAtJd(engine, input, chart.jdUt + C * SIDEREAL_YEAR);
    const pvb = panchavargiyaBala(engine, approx);
    let pvbOk = true, bugOk = true, pvbDetail = "";
    for (let p = 0; p <= 6; p++) {
      const cp = pvb.components[p];
      const classical = Math.round(((cp.kshetra + cp.uchcha + cp.hadda + cp.drekkana + cp.navamsa) / 4) * 100) / 100;
      if (Math.abs(pvb.totals[p] - classical) > 0.011) { pvbOk = false; pvbDetail = `p${p} total ${pvb.totals[p]} vs classical ${classical}`; }
      const pyjhoraBugValue = Math.round(((cp.kshetra + cp.uchcha + cp.hadda + p + p) / 4) * 100) / 100;
      if (Math.abs(pyjhoraBugValue - yr.pvb[String(p)]) > 0.011) { bugOk = false; pvbDetail = `p${p}: bug-model ${pyjhoraBugValue} vs pyjhora ${yr.pvb[String(p)]}`; }
    }
    check(`${c.name} C=${C} panchavargiya bala (classical formula)`, pvbOk, pvbDetail);
    check(`${c.name} C=${C} pyjhora pvb fully explained by its zip bug`, bugOk, pvbDetail);
    // Varshesha
    if (typeof yr.varshesha === "number") {
      const vs = varshesha(engine, input, chart, C);
      if (vs.lord !== yr.varshesha) {
        // A divergence is acceptable ONLY when the decision ran through the
        // (buggy in PyJHora) bala path; aspect-shortlist decisions must match.
        check(`${c.name} C=${C} varshesha divergence is bala-path only`, vs.via.includes("Panchavargiya Bala"), `site ${vs.lord} via "${vs.via}" vs pyjhora ${yr.varshesha}`);
        notes.push(`${c.name} C=${C}: Varshesha site ${vs.lord} vs PyJHora ${yr.varshesha} — bala-path divergence (PyJHora pvb bug + index bug); candidates ${vs.candidates}`);
      } else {
        check(`${c.name} C=${C} varshesha`, true);
      }
    } else {
      notes.push(`${c.name} C=${C}: PyJHora lord_of_the_year crashed (${yr.varshesha}); site returns ${varshesha(engine, input, chart, C).lord}`);
      check(`${c.name} C=${C} varshesha (pyjhora crash case) site returns a graha`, varshesha(engine, input, chart, C).lord >= 0);
    }
    // Mudda — delhi2000's natal lord is Ketu, where PyJHora's mudda code
    // contradicts its own docstring (planet-id used as cycle index); the
    // site follows the docstring. For delhi, assert the classical seed
    // progression instead of PyJHora's rows, and record the divergence.
    const md = muddaDasha(engine, chart, C);
    if (c.name === "delhi2000") {
      const classicalSeed = { 0: 8, 9: 8, 29: 0 }[C];
      check(`${c.name} C=${C} mudda classical seed lord`, md[0].lord === classicalSeed, `${md[0].lord} vs classical ${classicalSeed} (pyjhora code gives ${yr.mudda[0].lords[0]})`);
      notes.push(`${c.name} C=${C}: Mudda seed site-classical ${md[0].lord} vs PyJHora code ${yr.mudda[0].lords[0]} — PyJHora mudda code/docstring divergence (natal lord Ketu)`);
    } else {
      yr.mudda.slice(0, 9).forEach((r, i) => {
        check(`${c.name} C=${C} mudda[${i}] lord`, md[i].lord === r.lords[0], `${md[i].lord} vs ${r.lords[0]}`);
        check(`${c.name} C=${C} mudda[${i}] start`, Math.abs(md[i].startJd - r.startJd) <= 1.5, `diff ${(md[i].startJd - r.startJd).toFixed(2)} d`);
      });
    }
    // Tithi Pravesha: PyJHora attributes the pravesha to the day whose
    // morning sample shows the birth tithi as current-or-next, so its date
    // can be one day before the exact instant (delhi2000 C=0: PyJHora says
    // Jan 26, the exact instant is Jan 27 01:28 local). The invariants that
    // must hold: same tithi number at the instant, same Sun sign (lunar
    // month), and the date within one day of PyJHora's.
    const tpJd = tithiPraveshaJd(engine, chart, C === 0 ? 2026 : c.dob[0] + C);
    const oracleTp = yr.tithiPravesha[0];
    if (tpJd && oracleTp) {
      const g = engine.swe.revjul(tpJd + c.tz / 24, 1);
      const siteDay = Date.UTC(g.year, g.month - 1, g.day), oraDay = Date.UTC(oracleTp.date[0], oracleTp.date[1] - 1, oracleTp.date[2]);
      check(`${c.name} C=${C} tithi pravesha date within a day of PyJHora`, Math.abs(siteDay - oraDay) <= 86400000, `${g.year}-${g.month}-${g.day} vs ${oracleTp.date}`);
      const elong = ((engine.swe.calc_ut(tpJd, engine.swe.SE_MOON, engine.FLAGS)[0] - engine.swe.calc_ut(tpJd, engine.swe.SE_SUN, engine.FLAGS)[0]) % 360 + 360) % 360;
      const birthElong = ((chart.grahas[1].abs - chart.grahas[0].abs) % 360 + 360) % 360;
      check(`${c.name} C=${C} tithi pravesha elongation exact`, Math.abs(elong - birthElong) < 0.05, `${elong.toFixed(3)} vs ${birthElong.toFixed(3)}`);
      const sunSign = Math.floor(((engine.swe.calc_ut(tpJd, engine.swe.SE_SUN, engine.FLAGS)[0] % 360) + 360) % 360 / 30);
      check(`${c.name} C=${C} tithi pravesha same lunar month (Sun sign)`, sunSign === chart.grahas[0].sign, `${sunSign} vs ${chart.grahas[0].sign}`);
    } else {
      check(`${c.name} C=${C} tithi pravesha found`, !!tpJd && !!oracleTp, `site ${tpJd}, oracle ${JSON.stringify(oracleTp)}`);
    }
  }
}
console.log(`Stage F: ${pass} passed, ${fail} failed`);
notes.forEach((n) => console.log("NOTE:", n));
if (failures.length) { console.log(failures.slice(0, 20).join("\n")); process.exit(1); }
