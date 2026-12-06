// Stage D verification: Yogini, Chara (KN Rao), Kalachakra (Raghavacharya),
// Sudarshana and Argala against the PyJHora oracle (reference-stageD.json).
// Period signs/lords/years must match exactly; JD bounds within 2 days
// (PyJHora's _bounded_end_jd backstop can pick the sidereal-arithmetic end
// where the site's solcross end differs by a day on long periods).
import { readFileSync } from "node:fs";
import { createKundliEngine } from "../js/kundli.js";
import { yoginiDasha, charaDasha, kalachakraDasha, sudarshanaChakra, argala } from "../js/dashas.js";
import { bhangaChecks } from "../js/features.js";

let pass = 0, fail = 0;
const failures = [];
function check(name, cond, detail = "") {
  if (cond) pass++; else { fail++; failures.push(`${name}: ${detail}`); }
}
const ref = JSON.parse(readFileSync(new URL("./reference-stageD.json", import.meta.url), "utf8"));
const engine = await createKundliEngine();
const JD_TOL = 2.0;

for (const c of ref.charts) {
  const [y, mo, d] = c.dob, [hh, mm, ss] = c.tob;
  const chart = engine.computeChart({ year: y, month: mo, day: d, hour: hh, minute: mm, second: ss || 0, lat: c.lat, lon: c.lon, tzOffsetMinutes: Math.round(c.tz * 60), name: c.name });

  const yog = yoginiDasha(engine, chart);
  c.yogini.forEach((r, i) => {
    check(`${c.name} yogini[${i}] lord`, yog[i].lord === r.lords[0], `${yog[i].lord} vs ${r.lords[0]}`);
    check(`${c.name} yogini[${i}] bounds`, Math.abs(yog[i].startJd - r.startJd) <= JD_TOL && Math.abs(yog[i].endJd - r.endJd) <= JD_TOL, `${yog[i].startJd} vs ${r.startJd}`);
  });

  const cha = charaDasha(engine, chart);
  c.chara.forEach((r, i) => {
    check(`${c.name} chara[${i}] sign+years`, cha[i].sign === r.lords[0] && cha[i].years === r.years, `${cha[i].sign}/${cha[i].years} vs ${r.lords[0]}/${r.years}`);
    check(`${c.name} chara[${i}] bounds`, Math.abs(cha[i].startJd - r.startJd) <= JD_TOL && Math.abs(cha[i].endJd - r.endJd) <= JD_TOL, `${cha[i].startJd} vs ${r.startJd}`);
  });

  const kc = kalachakraDasha(engine, chart);
  c.kalachakra.forEach((r, i) => {
    check(`${c.name} kc[${i}] sign+years`, kc[i].sign === r.lords[0] && Math.abs(kc[i].years - r.years) < 0.01, `${kc[i].sign}/${kc[i].years} vs ${r.lords[0]}/${r.years}`);
    check(`${c.name} kc[${i}] bounds`, Math.abs(kc[i].startJd - r.startJd) <= JD_TOL && Math.abs(kc[i].endJd - r.endJd) <= JD_TOL, `${kc[i].startJd} vs ${r.startJd}`);
  });

  const sud = sudarshanaChakra(engine, chart);
  c.sudarshana.slice(0, 12).forEach((r, i) => {
    check(`${c.name} sud[${i}] signs`, sud[i].lagnaSign === r.lords[0] && sud[i].moonSign === r.lords[1] && sud[i].sunSign === r.lords[2], `${sud[i].lagnaSign},${sud[i].moonSign},${sud[i].sunSign} vs ${r.lords}`);
    check(`${c.name} sud[${i}] start`, Math.abs(sud[i].startJd - r.startJd) <= JD_TOL, `${sud[i].startJd} vs ${r.startJd}`);
  });

  const arg = argala(chart);
  // Bhanga audit consistency: one Neecha row per debilitated graha (Sun..Saturn)
  // + exactly one Kemadruma row; cancelled flags match the condition flags.
  const EXALT = [0, 1, 9, 5, 3, 11, 6];
  const nDebil = chart.grahas.slice(0, 7).filter((g, p) => (EXALT[p] + 6) % 12 === g.sign).length;
  const bRows = bhangaChecks(chart);
  check(`${c.name} bhanga rows`, bRows.length === nDebil + 1, `${bRows.length} vs ${nDebil}+1`);
  check(`${c.name} bhanga flags consistent`, bRows.every((r) => r.cancelled === r.conditions.some((x) => x.applies) || (r.finding.startsWith("Kemadruma") && r.cancelled === (r.formed === false && r.conditions[1].applies && !r.conditions[0].applies))), "");
  const tok = (s) => (s === "" ? [] : s.split("/").filter((t) => t !== ""));
  for (let h = 0; h < 12; h++) {
    const expA = c.argala[h].flatMap(tok).sort().join(",");
    const gotA = arg[h].argala.map(String).sort().join(",");
    check(`${c.name} argala house ${h + 1}`, expA === gotA, `${gotA} vs ${expA}`);
    const expV = c.virodhargala[h].flatMap(tok).sort().join(",");
    const gotV = arg[h].virodha.map(String).sort().join(",");
    check(`${c.name} virodha house ${h + 1}`, expV === gotV, `${gotV} vs ${expV}`);
  }
}
console.log(`Stage D: ${pass} passed, ${fail} failed`);
if (failures.length) { console.log(failures.slice(0, 25).join("\n")); process.exit(1); }
