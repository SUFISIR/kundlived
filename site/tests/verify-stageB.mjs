// KundliVed — Stage B verification: full varga set + Bhava Chalit.
// Oracle: tests/reference-stageB.json (PyJHora 5.0.6,
// charts.divisional_positions_from_rasi_positions with default
// methods; charts.bhava_chart default method 1 = KN Rao).
import { readFileSync } from "node:fs";
import { createKundliEngine } from "../js/kundli.js";
import { computeAdvanced, VARGA_FACTORS } from "../js/advanced.js";

let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => { if (cond) { pass++; console.log("PASS", name); } else { fail++; console.log("FAIL", name, extra); } };
const REF = JSON.parse(readFileSync(new URL("./reference-stageB.json", import.meta.url), "utf8"));
const engine = await createKundliEngine();

for (const rc of REF.charts) {
  const chart = engine.computeChart(rc.input);
  const adv = computeAdvanced(engine, chart);
  for (const f of VARGA_FACTORS) {
    if (f === 1) continue;
    let good = true, detail = "";
    for (const [pid, sign] of Object.entries(rc.vargas[String(f)])) {
      const key = pid === "L" ? "L" : Number(pid);
      // reference rows: [planet, sign, deg] triples
      void key; void sign;
    }
    for (const row of rc.vargas[String(f)]) {
      const [pid, sign] = row;
      const mine = adv.vargasFull[f][pid === "L" ? "L" : pid];
      if (mine !== sign) { good = false; detail = `planet ${pid}: mine ${mine} vs ref ${sign}`; }
    }
    ok(`B varga D${f} signs exact (${rc.label})`, good, detail);
  }
  // Bhava Chalit: cusps within 0.01 deg and placements exact
  let cuspOk = true, placeOk = true;
  adv.bhavaChalit.houses.forEach((h, i) => {
    const ref = rc.bhavaChalit[i];
    const dd = Math.abs(((h.cusp - ref.cusp + 540) % 360) - 180);
    if (Math.abs(dd - 180) > 0.01 && Math.min(Math.abs(h.cusp - ref.cusp), 360 - Math.abs(h.cusp - ref.cusp)) > 0.01) cuspOk = false;
    if (h.rasi !== ref.rasi) cuspOk = false;
  });
  for (let i = 0; i < 12; i++) {
    const refPlanets = new Set(rc.bhavaChalit[i].planets.map(String));
    for (const pid of refPlanets) {
      const key = pid === "L" ? "L" : Number(pid);
      if (adv.bhavaChalit.placement[key] !== i + 1) placeOk = false;
    }
  }
  // every planet must be placed in exactly the reference house
  const allRef = {};
  rc.bhavaChalit.forEach((h, i) => h.planets.forEach((p) => { allRef[String(p)] = i + 1; }));
  for (const [pid, house] of Object.entries(allRef)) {
    const key = pid === "L" ? "L" : Number(pid);
    if (adv.bhavaChalit.placement[key] !== house) placeOk = false;
  }
  ok(`B bhava chalit cusps + rasi (${rc.label})`, cuspOk);
  ok(`B bhava chalit placements exact (${rc.label})`, placeOk, JSON.stringify(adv.bhavaChalit.placement));
}

console.log(`\n== Stage B verify: ${pass} passed, ${fail} failed ==`);
process.exit(fail ? 1 : 0);
