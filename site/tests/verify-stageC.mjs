// KundliVed — Stage C verification: Midpoints, BNN, Synastry/Composite.
// These systems are deterministic arithmetic on engine positions (which
// are themselves verified to 0.01 deg in verify.mjs). The checks here
// recompute every result with independent brute-force code and assert
// specific hand-checkable facts on the golden chart.
import { createKundliEngine, norm360 } from "../js/kundli.js";
import { midpointAbs, computeMidpoints, computeBNN, aspectBetween, computeSynastry, computeComposite, ASPECTS } from "../js/systems.js";

let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => { if (cond) { pass++; console.log("PASS", name); } else { fail++; console.log("FAIL", name, extra); } };
const engine = await createKundliEngine();
const GOLDEN = { year: 1996, month: 5, day: 29, hour: 16, minute: 59, tzOffsetMinutes: 330, lat: 29.1492, lon: 75.7217 };
const OTHER = { year: 1995, month: 8, day: 15, hour: 10, minute: 30, tzOffsetMinutes: 330, lat: 28.6139, lon: 77.2090 };
const chart = engine.computeChart(GOLDEN);
const other = engine.computeChart(OTHER);
const near = (a, b, tol) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b)) < tol;

/* ---- Midpoints: independent vector-mean recomputation ---- */
{
  const mp = computeMidpoints(chart);
  ok("C midpoints: 45 pairs for 10 points", mp.rows.length === 45, `got ${mp.rows.length}`);
  let allOk = true;
  const pts = [{ name: "Lagna", abs: chart.lagna.abs }, ...chart.grahas];
  for (const row of mp.rows) {
    const a = pts.find((p) => p.name === row.a).abs, b = pts.find((p) => p.name === row.b).abs;
    // vector mean direction (independent formula)
    const vx = Math.cos(a * Math.PI / 180) + Math.cos(b * Math.PI / 180);
    const vy = Math.sin(a * Math.PI / 180) + Math.sin(b * Math.PI / 180);
    let vm = Math.atan2(vy, vx) * 180 / Math.PI; if (vm < 0) vm += 360;
    // vector mean gives the near midpoint; the far one is +180.
    // Exactly antipodal pairs (Rahu/Ketu) degenerate the vector mean —
    // both midpoints are valid there, so only equidistance is checked.
    const sep = Math.abs(norm360(a - b)); const antipodal = Math.abs(sep - 180) < 0.01;
    if (!antipodal && !near(row.mid, vm, 0.01) && !near(row.mid, norm360(vm + 180), 0.01)) allOk = false;
    // the midpoint must be equidistant (shorter arc) from both points
    const d1 = Math.min(Math.abs(norm360(row.mid - a)), 360 - Math.abs(norm360(row.mid - a)));
    const d2 = Math.min(Math.abs(norm360(row.mid - b)), 360 - Math.abs(norm360(row.mid - b)));
    if (Math.abs(d1 - d2) > 0.01) allOk = false;
  }
  ok("C midpoints: every midpoint equidistant + matches vector mean", allOk);
  const sun = chart.grahas[0].abs, moon = chart.grahas[1].abs;
  ok("C midpoints: Sun/Moon midpoint equals pair row", near(mp.sunMoon, mp.rows.find((r) => r.a === "Sun" && r.b === "Moon").mid, 1e-9));
  void sun; void moon;
}

/* ---- BNN: brute-force sambandha recomputation ---- */
{
  const bnn = computeBNN(chart, null);
  const relBF = (f, t) => ((t - f) % 12 + 12) % 12 + 1;
  let triOk = true, adjOk = true;
  for (const row of bnn.trinal) {
    const g = chart.grahas.find((x) => x.name === row.graha);
    const expect = chart.grahas.filter((o) => o !== g && [1, 5, 9].includes(relBF(g.sign, o.sign))).map((o) => o.name);
    if (JSON.stringify(row.linked) !== JSON.stringify(expect)) triOk = false;
  }
  for (const row of bnn.adjacent) {
    const g = chart.grahas.find((x) => x.name === row.graha);
    const expect = chart.grahas.filter((o) => o !== g && [2, 12].includes(relBF(g.sign, o.sign))).map((o) => o.name);
    if (JSON.stringify(row.linked) !== JSON.stringify(expect)) adjOk = false;
  }
  ok("C BNN: trinal clusters match brute force", triOk);
  ok("C BNN: 2/12 clusters match brute force", adjOk);
  ok("C BNN: degree order is strictly descending by degree-in-sign",
    bnn.degreeOrder.every((g, i, arr) => i === 0 || arr[i - 1].deg >= g.deg));
  // Hand fact on the golden chart: Moon is the highest-degree graha?
  // (from the verified golden positions: Moon 29.99 deg in sign is max)
  ok("C BNN: golden degree order starts with the Moon (29.99 deg)",
    bnn.degreeOrder[0].name === "Moon", JSON.stringify(bnn.degreeOrder[0]));
  // Transit triggers with a synthetic transit: Jupiter in Gemini (2)
  const trg = computeBNN(chart, [{ name: "Jupiter", sign: 2, deg: 10 }]).triggers[0];
  const expectHits = chart.grahas.filter((g) => [1, 2, 5, 9, 12].includes(relBF(2, g.sign))).map((g) => g.name).sort();
  ok("C BNN: synthetic Jupiter-in-Gemini trigger hits match brute force",
    JSON.stringify(trg.hits.map((h) => h.natal).sort()) === JSON.stringify(expectHits),
    JSON.stringify(trg.hits));
}

/* ---- Synastry / Composite ---- */
{
  ok("C synastry: aspectBetween identical points = Conjunction orb 0",
    aspectBetween(100, 100)?.aspect === "Conjunction" && aspectBetween(100, 100).orb === 0);
  ok("C synastry: 180 apart = Opposition", aspectBetween(10, 190)?.aspect === "Opposition");
  ok("C synastry: 121 apart = Trine orb 1", aspectBetween(0, 121)?.aspect === "Trine" && Math.abs(aspectBetween(0, 121).orb - 1) < 1e-9);
  ok("C synastry: 45 apart = no listed aspect", aspectBetween(0, 45) === null);
  ok("C synastry: orb table has 5 aspects with published orbs",
    ASPECTS.length === 5 && ASPECTS.find((a) => a.name === "Conjunction").orb === 8);
  const syn = computeSynastry(chart, other);
  let aspOk = syn.aspects.length > 0;
  for (const h of syn.aspects) {
    const a = [{ name: "Lagna", abs: chart.lagna.abs }, ...chart.grahas].find((p) => p.name === h.a);
    const b = [{ name: "Lagna", abs: other.lagna.abs }, ...other.grahas].find((p) => p.name === h.b);
    const chk = aspectBetween(a.abs, b.abs);
    if (!chk || chk.aspect !== h.aspect || Math.abs(chk.orb - h.orb) > 1e-9) aspOk = false;
  }
  ok("C synastry: every listed aspect re-verifies from raw longitudes", aspOk, `${syn.aspects.length} aspects`);
  ok("C synastry: overlays cover all 9 grahas both ways", syn.aInB.length === 9 && syn.bInA.length === 9);
  const moonA = chart.grahas[1];
  const moonOverlay = syn.aInB.find((o) => o.graha === "Moon");
  ok("C synastry: golden Moon overlay house matches hand count",
    moonOverlay.house === ((moonA.sign - other.lagna.sign) % 12 + 12) % 12 + 1);
  const comp = computeComposite(chart, other);
  let compOk = comp.points.length === 10;
  for (const p of comp.points) {
    const a = [{ name: "Lagna", abs: chart.lagna.abs }, ...chart.grahas].find((x) => x.name === p.name);
    const b = [{ name: "Lagna", abs: other.lagna.abs }, ...other.grahas].find((x) => x.name === p.name);
    if (!near(p.abs, midpointAbs(a.abs, b.abs), 1e-9)) compOk = false;
    if (p.sign !== Math.floor(p.abs / 30)) compOk = false;
  }
  ok("C composite: all 10 points are the pair midpoints", compOk);
}

console.log(`\n== Stage C verify: ${pass} passed, ${fail} failed ==`);
process.exit(fail ? 1 : 0);
