// Oracle ladder, rung 0 (dump): tropical longitudes from the site's
// own engine for a deterministic sample of benchmark cases, written
// to tests/ladder-ours.json for oracle_ladder.py (Skyfield + JPL
// DE440) to compare against. Tropical = sidereal + the chart's own
// ayanamsa, so the comparison is frame-clean: any disagreement is in
// the ephemeris or the time conversion, not the ayanamsa.
import fs from "node:fs";
import { createKundliEngine } from "../js/kundli.js";

const ref = JSON.parse(fs.readFileSync(new URL("./reference-benchmark.json", import.meta.url), "utf8"));
const engine = await createKundliEngine(new URL("../lib/swisseph-1.1.0/wasm/swisseph.wasm", import.meta.url).pathname);

// DE440s covers 1849-2150 and the modern ΔT models agree closely;
// sample every 6th in-range case plus the golden control.
const sample = ref.cases.filter((c, i) =>
  c.dob[0] >= 1900 && c.dob[0] <= 2050 && (i % 6 === 0 || c.name === "golden-control"));
const out = [];
for (const c of sample) {
  const input = { year: c.dob[0], month: c.dob[1], day: c.dob[2], hour: c.tob[0], minute: c.tob[1], second: Math.floor(c.tob[2] || 0), lat: c.lat, lon: c.lon, tzOffsetMinutes: Math.round(c.tz * 60) };
  const chart = engine.computeChart(input);
  const utcMs = Date.UTC(c.dob[0], c.dob[1] - 1, c.dob[2], c.tob[0], c.tob[1], Math.floor(c.tob[2] || 0)) - Math.round(c.tz * 60) * 60000;
  out.push({
    name: c.name,
    utc: new Date(utcMs).toISOString(),
    tropical: chart.grahas.slice(0, 7).map((g) => (g.abs + chart.ayanamsa) % 360),
  });
}
fs.writeFileSync(new URL("./ladder-ours.json", import.meta.url), JSON.stringify(out, null, 1));
console.log(`dumped ${out.length} cases`);
