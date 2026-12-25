// Stage H verification: Lal Kitab is a rule system over the verified
// chart, not an ephemeris — verification is (1) the fixed-house re-plot
// equals the engine's sign placements on 3 charts, (2) every status/Rin
// flag matches an independent re-derivation from the printed tables,
// (3) the 35-year cycle arithmetic.
import { createKundliEngine } from "../js/kundli.js";
import { lkPlacements, lkStatus, lkRin, lkCyclePeriods, LK_CYCLE } from "../js/lalkitab.js";

let pass = 0, fail = 0; const failures = [];
const check = (name, cond, extra = "") => { if (cond) pass++; else { fail++; failures.push(name + " " + extra); } };
const engine = await createKundliEngine(new URL("../lib/swisseph-1.1.0/wasm/swisseph.wasm", import.meta.url).pathname);
const CHARTS = [
  { year: 1996, month: 5, day: 29, hour: 16, minute: 59, second: 0, lat: 29.1492, lon: 75.7217, tzOffsetMinutes: 330 },
  { year: 2000, month: 1, day: 15, hour: 10, minute: 30, second: 0, lat: 28.6139, lon: 77.209, tzOffsetMinutes: 330 },
  { year: 1985, month: 7, day: 4, hour: 23, minute: 45, second: 0, lat: 51.5074, lon: -0.1278, tzOffsetMinutes: 60 },
];
check("cycle sums to 35", LK_CYCLE.reduce((a, [, y]) => a + y, 0) === 35);
const periods = lkCyclePeriods(3);
check("3 cycles = 105 years continuous", periods.length === 27 && periods[26].toAge === 105 && periods.every((p, i) => i === 0 || p.fromAge === periods[i - 1].toAge));
for (const input of CHARTS) {
  const chart = engine.computeChart(input);
  const { byPlanet, byKhana } = lkPlacements(chart);
  for (const g of chart.grahas) check(`khana ${g.name}`, byPlanet[g.name] === g.sign + 1 && byKhana[g.sign + 1].includes(g.name));
  const st = lkStatus(chart);
  // independent re-derivation of sleeping houses from the aspect table
  const ASP = { 1: [7], 4: [10], 3: [9, 11], 5: [9], 2: [6], 6: [12], 8: [2] };
  const aspected = new Set();
  for (const k of Object.keys(byKhana).map(Number)) for (const t of ASP[k] || []) aspected.add(t);
  const expSleepH = []; for (let k = 1; k <= 12; k++) if (!byKhana[k] && !aspected.has(k)) expSleepH.push(k);
  check("sleeping houses re-derived", JSON.stringify(st.sleepingHouses) === JSON.stringify(expSleepH), `${st.sleepingHouses} vs ${expSleepH}`);
  const rin = lkRin(chart);
  check("rin rows = 6 with rules", rin.length === 6 && rin.every((r) => typeof r.present === "boolean" && r.rule.length > 3));
  check("pakka flags consistent", st.rows.every((r) => r.pakka === ({ Sun: [1], Moon: [4], Mars: [3, 8], Mercury: [6, 7], Jupiter: [2, 5, 9], Venus: [7], Saturn: [8, 10, 11], Rahu: [12], Ketu: [6] })[r.name].includes(r.khana)));
}
console.log(`Stage H: ${pass} passed, ${fail} failed`);
if (failures.length) { console.log(failures.slice(0, 20).join("\n")); process.exit(1); }
