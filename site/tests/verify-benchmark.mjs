// Pre-launch benchmark suite (Addition 2, mandatory): 34 edge-case
// charts vs PyJHora 5.0.8. Tolerance 0.02° on Lagna + all 9 grahas;
// Moon nakshatra and tithi must match exactly. Writes the public
// results table to site/data/benchmark-results.json (rendered on the
// Methodology page). Jagannatha Hora is Windows-only and cannot run
// here; Drik Panchang is a secondary reference with a known +0.17°
// lagna offset (documented on the page) — the primary oracle is
// PyJHora, so that offset does not enter this suite.
import fs from "node:fs";
import { createKundliEngine } from "../js/kundli.js";

const ref = JSON.parse(fs.readFileSync(new URL("./reference-benchmark.json", import.meta.url), "utf8"));
const engine = await createKundliEngine();
const dDiff = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };
let pass = 0, fail = 0, skipped = 0; const failures = [], rows = [];
for (const c of ref.cases) {
  const input = { year: c.dob[0], month: c.dob[1], day: c.dob[2], hour: c.tob[0], minute: c.tob[1], second: Math.floor(c.tob[2] || 0), lat: c.lat, lon: c.lon, tzOffsetMinutes: Math.round(c.tz * 60) };
  // Stage 5b: Swiss Ephemeris 3's built-in ephemeris covers 1200–2399
  // with no Moshier fallback, so the year-1000 case (athens-1000) is
  // no longer computable. It stays in the published table as an
  // explicit SKIP with the reason — never silently dropped, never
  // approximated — and the engine must refuse it with the range error.
  if (c.dob[0] < 1200 || c.dob[0] > 2399) {
    let refused = false;
    try { engine.computeChart(input); } catch (e) { refused = /outside the ephemeris range/.test(e.message); }
    if (!refused) { fail++; failures.push(`${c.name} should be refused as out of range`); }
    skipped++;
    rows.push({ name: c.name, category: c.category, maxDiffDeg: null, result: "SKIP", note: "Outside the Swiss Ephemeris 3 built-in ephemeris range (1200–2399); not computed rather than approximated (Stage 5b).", source: c.source || "" });
    continue;
  }
  const chart = engine.computeChart(input);
  let maxDiff = 0, ok = true, note = "";
  if (c.lagnaAbs === null) { note = "PyJHora's ascendant errors on this case (its Swiss houses_ex call fails at extreme latitude) — grahas compared only; the site computes the Lagna normally."; }
  else maxDiff = Math.max(maxDiff, dDiff(chart.lagna.abs, c.lagnaAbs));
  chart.grahas.forEach((g, i) => { maxDiff = Math.max(maxDiff, dDiff(g.abs, c.grahas[i])); });
  if (maxDiff > 0.02) { ok = false; failures.push(`${c.name} maxDiff ${maxDiff.toFixed(4)}`); }
  const moon = chart.grahas[1];
  if (moon.nakshatra.index + 1 !== c.moonNak) { ok = false; failures.push(`${c.name} nakshatra ${moon.nakshatra.index + 1} vs ${c.moonNak}`); }
  if (chart.panchanga.tithi.number !== c.tithi) { ok = false; failures.push(`${c.name} tithi ${chart.panchanga.tithi.number} vs ${c.tithi}`); }
  if (ok) pass++; else fail++;
  rows.push({ name: c.name, category: c.category, maxDiffDeg: Number(maxDiff.toFixed(4)), result: ok ? "PASS" : "FAIL", note, source: c.source || "" });
}
fs.mkdirSync(new URL("../data/", import.meta.url), { recursive: true });
fs.writeFileSync(new URL("../data/benchmark-results.json", import.meta.url), JSON.stringify({ generated: "verify-benchmark.mjs", oracle: "PyJHora 5.0.8", toleranceDeg: 0.02, cases: rows }, null, 1));
console.log(`Benchmark: ${pass} passed, ${fail} failed, ${skipped} skipped (out of ephemeris range) of ${ref.cases.length}`);
if (failures.length) { console.log(failures.join("\n")); process.exit(1); }
