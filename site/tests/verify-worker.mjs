#!/usr/bin/env node
/**
 * verify-worker.mjs — Batch 1 worker-parity suite.
 *
 * The ephemeris Web Worker (js/ephemeris.worker.js) is a thin shell
 * over js/ephemeris-jobs.js; this suite runs THOSE EXACT job
 * implementations in Node and proves:
 *  1. COMPUTE_CHART output is identical (after a structuredClone
 *     round-trip, i.e. exactly what postMessage would deliver) to the
 *     direct main-thread module calls the page used before Batch 1 —
 *     for the golden chart and two sanity inputs, including the
 *     advanced pack and KP.
 *  2. The full 103-case PyJHora benchmark passes THROUGH the job path
 *     (0.02° on Lagna + 9 grahas; Moon nakshatra + tithi exact) — the
 *     same fixture and tolerances as verify-benchmark.mjs.
 *  3. revjulCalc (the pure-JS date formatter that replaced main-thread
 *     swe.revjul calls) matches swe.revjul over 1900–2100.
 *  4. COMPUTE_PREVIEW (sensitivity sliders) matches a direct
 *     computeChart at the shifted input, and its ayanamsa shift is
 *     consistent with ayanamsaValue.
 *  5. COMPUTE_DAILY matches direct daily-module calls.
 *  6. SCAN_MUHURTA (implemented in Batch 3) runs through the job
 *     path and agrees with the direct module call; an unknown job
 *     type still fails cleanly instead of crashing the runner.
 */
import fs from "node:fs";
import { createKundliEngine, revjulCalc } from "../js/kundli.js";
import { createJobRunner } from "../js/ephemeris-jobs.js";
import { computeAdvanced } from "../js/advanced.js";
import { computeKP } from "../js/kp.js";
import { ayanamsaValue } from "../js/features.js";
import { dailyPanchanga, gocharToday } from "../js/daily.js";

let pass = 0, fail = 0;
const failures = [];
function check(name, ok, detail = "") {
  if (ok) pass++;
  else { fail++; failures.push(`${name}${detail ? " — " + detail : ""}`); }
}
const canonical = (v) => JSON.stringify(v, (k, x) => {
  if (x && typeof x === "object" && !Array.isArray(x)) {
    return Object.fromEntries(Object.keys(x).sort().map((key) => [key, x[key]]));
  }
  return x;
});
const deepEqual = (a, b) => canonical(JSON.parse(JSON.stringify(a))) === canonical(JSON.parse(JSON.stringify(b)));
const dDiff = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };

const engine = await createKundliEngine();
const run = createJobRunner(engine);

// ---- 1. COMPUTE_CHART parity vs direct module calls -----------------
const INPUTS = [
  { name: "golden", input: { year: 1996, month: 5, day: 29, hour: 16, minute: 59, second: 0, tzOffsetMinutes: 330, lat: 29.1492, lon: 75.7217, nodeType: "mean" } },
  { name: "delhi-1950", input: { year: 1950, month: 1, day: 26, hour: 10, minute: 18, second: 0, tzOffsetMinutes: 330, lat: 28.6139, lon: 77.209, nodeType: "mean" } },
  { name: "london-2000-true-node", input: { year: 2000, month: 1, day: 1, hour: 12, minute: 0, second: 0, tzOffsetMinutes: 0, lat: 51.5074, lon: -0.1278, nodeType: "true" } },
];
for (const { name, input } of INPUTS) {
  const job = structuredClone(await run("COMPUTE_CHART", { input, ayanamsaKey: "lahiri" }));
  const directChart = engine.computeChart(input);
  check(`parity ${name}: chart identical`, deepEqual(job.chart, directChart));
  check(`parity ${name}: adv identical`, deepEqual(job.adv, computeAdvanced(engine, directChart)));
  check(`parity ${name}: kp identical`, deepEqual(job.kp, computeKP(engine, input)));
  check(`parity ${name}: receipt meta present`, typeof job.meta.sweVersion === "string" && job.meta.sweVersion.length > 0 && Number.isFinite(job.meta.deltatSecs),
    JSON.stringify(job.meta));
}
// Non-Lahiri bundle: the shifted chart must equal the jobs' own shift of
// the direct chart (the shift implementation moved app.js -> jobs in
// Batch 1; the golden Raman/KP values are covered by verify-phase3-6).
{
  const { applyAyanamsa } = await import("../js/ephemeris-jobs.js");
  const input = INPUTS[0].input;
  const job = structuredClone(await run("COMPUTE_CHART", { input, ayanamsaKey: "raman" }));
  check("parity golden-raman: chart identical to direct shift", deepEqual(job.chart, applyAyanamsa(engine, engine.computeChart(input), "raman")));
}

// ---- 2. The 103-case benchmark THROUGH the job path -----------------
// (102 computed + athens-1000, outside SE3's 1200–2399 built-in
// ephemeris, which must be refused through the job path too.)
const ref = JSON.parse(fs.readFileSync(new URL("./reference-benchmark.json", import.meta.url), "utf8"));
let bPass = 0, bSkip = 0;
const bFail = [];
for (const c of ref.cases) {
  const input = { year: c.dob[0], month: c.dob[1], day: c.dob[2], hour: c.tob[0], minute: c.tob[1], second: Math.floor(c.tob[2] || 0), lat: c.lat, lon: c.lon, tzOffsetMinutes: Math.round(c.tz * 60) };
  if (c.dob[0] < 1200 || c.dob[0] > 2399) {
    let refused = false;
    try { await run("COMPUTE_CHART", { input, ayanamsaKey: "lahiri" }); }
    catch (e) { refused = /outside the ephemeris range/.test(e.message); }
    if (refused) bSkip++; else bFail.push(`${c.name} should be refused as out of range`);
    continue;
  }
  const { chart } = await run("COMPUTE_CHART", { input, ayanamsaKey: "lahiri" });
  let maxDiff = 0, ok = true;
  if (c.lagnaAbs !== null) maxDiff = Math.max(maxDiff, dDiff(chart.lagna.abs, c.lagnaAbs));
  chart.grahas.forEach((g, i) => { maxDiff = Math.max(maxDiff, dDiff(g.abs, c.grahas[i])); });
  if (maxDiff > 0.02) { ok = false; bFail.push(`${c.name} maxDiff ${maxDiff.toFixed(4)}`); }
  const moon = chart.grahas[1];
  if (moon.nakshatra.index + 1 !== c.moonNak) { ok = false; bFail.push(`${c.name} nakshatra`); }
  if (chart.panchanga.tithi.number !== c.tithi) { ok = false; bFail.push(`${c.name} tithi`); }
  if (ok) bPass++;
}
check(`benchmark-through-jobs: ${bPass} pass + ${bSkip} out-of-range refused of ${ref.cases.length}`, bPass + bSkip === ref.cases.length && bSkip === 1, bFail.join("; "));

// ---- 3. revjulCalc parity vs swe.revjul ------------------------------
{
  let worst = 0, exact = true;
  const jdStart = engine.swe.julday(1900, 1, 1, 0);
  const jdEnd = engine.swe.julday(2100, 12, 31, 23.99);
  for (let jd = jdStart; jd <= jdEnd; jd += 37.73) {
    const a = revjulCalc(jd);
    const b = engine.swe.revjul(jd, 1);
    if (a.year !== b.year || a.month !== b.month || a.day !== b.day) exact = false;
    worst = Math.max(worst, Math.abs(a.hour - b.hour));
  }
  check("revjulCalc: calendar fields exact 1900–2100", exact);
  check("revjulCalc: hour within 1e-6 of swe.revjul", worst <= 1e-6, `worst ${worst}`);
}

// ---- 4. COMPUTE_PREVIEW parity ---------------------------------------
{
  const base = INPUTS[0].input;
  const shifted = { ...base, minute: 44 }; // -15 min slider extreme
  const job = structuredClone(await run("COMPUTE_PREVIEW", { input: shifted, ayanamsaKey: "lahiri" }));
  check("preview: equals direct computeChart at shifted input", deepEqual(job.chart, engine.computeChart(shifted)));
  const jobR = await run("COMPUTE_PREVIEW", { input: shifted, ayanamsaKey: "raman" });
  const delta = engine.computeChart(shifted).ayanamsa - ayanamsaValue(engine, engine.computeChart(shifted).jdUt, "SE_SIDM_RAMAN");
  const moonJob = jobR.chart.grahas[1].abs, moonDirect = engine.computeChart(shifted).grahas[1].abs;
  // Lahiri longitudes + (lahiri − raman) = Raman longitudes.
  check("preview raman: Moon shifted by the ayanamsa delta", dDiff(moonJob, ((moonDirect + delta) % 360 + 360) % 360) <= 0.001,
    `delta ${delta.toFixed(5)}`);
}

// ---- 5. COMPUTE_DAILY parity -----------------------------------------
{
  const place = { lat: 29.1492, lon: 75.7217, tzOffsetMinutes: 330, name: "Hisar" };
  const job = structuredClone(await run("COMPUTE_DAILY", { place, year: 2026, month: 12, day: 6 }));
  check("daily: panchanga identical", deepEqual(job.dp, dailyPanchanga(engine, place, 2026, 12, 6)));
  const gcDirect = gocharToday(engine, 330);
  check("daily: gochar rows identical (same frozen minute)", deepEqual(job.gc.rows.map((r) => r.abs), gcDirect.rows.map((r) => r.abs)));
  check("daily: bundle carries timings + prasna chart", !!job.timings && !!job.prasnaChart && !!job.prasnaChart.lagna);
  // Stage 1 regression: eclipse local times printed as "0-00-00"
  // because locFmt pre-shifted the JD and omitted jdToLocalDate's tz
  // argument (NaN shift). Every entry must be a real local datetime.
  check("daily: eclipse local times are YYYY-MM-DD HH:MM (never 0-00-00)",
    Array.isArray(job.eclipses) && job.eclipses.length > 0 &&
    job.eclipses.every((e) => /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(e.local)),
    JSON.stringify(job.eclipses));
}

// ---- 5b. Fan-out bundle shapes (the exact fields app.js renders) -----
{
  const input = INPUTS[0].input;
  const bundle = await run("COMPUTE_CHART", { input, ayanamsaKey: "lahiri" });
  const chart = bundle.chart;
  const moon = chart.grahas.find((g) => g.name === "Moon");
  const nowInput = { year: 2026, month: 12, day: 6, hour: 10, minute: 0, second: 0, lat: input.lat, lon: input.lon, tzOffsetMinutes: 330 };
  const dashas = structuredClone(await run("COMPUTE_DASHAS", { chart }));
  check("dashas shape: yogini/chara/kalachakra are dated row arrays",
    [dashas.yogini, dashas.chara, dashas.kalachakra].every((a) => Array.isArray(a) && a.length > 0 && typeof a[0].startDate === "string" && typeof a[0].endDate === "string"));
  check("dashas shape: sudarshana rows carry startDate + the three signs",
    Array.isArray(dashas.sudarshana) && dashas.sudarshana.length > 0 && typeof dashas.sudarshana[0].startDate === "string"
    && ["lagnaSign", "moonSign", "sunSign"].every((k) => Number.isInteger(dashas.sudarshana[0][k])));
  check("dashas values: yogini rows equal the direct module output",
    deepEqual(dashas.yogini.map(({ startDate, endDate, ...r }) => r), (await import("../js/dashas.js")).yoginiDasha(engine, chart)));
  const deep = structuredClone(await run("COMPUTE_DEEP", { input, chart }));
  check("deep shape: tu/sl objects + sunrise/sunset hours", !!deep.tu && !!deep.sl && "srH" in deep && "ssH" in deep);
  const phaseA = structuredClone(await run("COMPUTE_PHASEA", { chart, adv: bundle.adv }));
  check("phaseA shape: all six engines present",
    ["eclipseHits", "ayanamsaExplorer", "fixedStars", "lifeMap", "declinations", "sadeSatiLifetime"].every((k) => phaseA[k] !== undefined));
  const sade = await run("COMPUTE_SADE_SATI", { moonSign: moon.sign });
  check("sade shape: result.periods array", Array.isArray(sade.result.periods));
  const ruling = await run("COMPUTE_RULING", { nowInput });
  check("ruling shape: rows of {role, planet}", Array.isArray(ruling.rows) && ruling.rows.length > 0 && "role" in ruling.rows[0] && "planet" in ruling.rows[0]);
  const sens = await run("COMPUTE_SENSITIVITY", { input, ayanamsaKey: "raman" });
  check("sensitivity shape: segments array", Array.isArray(sens.segments) && sens.segments.length > 0);
  check("sensitivity previews: 61 offsets, core + shifted twins",
    Array.isArray(sens.previews) && sens.previews.length === 61 && sens.previews[30].offset === 0
    && !!sens.previews[30].core && !!sens.previews[30].shifted);
  check("sensitivity previews: offset 0 core equals the direct chart",
    deepEqual(sens.previews[30].core, engine.computeChart(input)));
  const prev2 = await run("COMPUTE_PREVIEW", { input: { ...input, minute: 1, hour: 17 }, ayanamsaKey: "raman" });
  check("sensitivity previews: +2 min shifted equals COMPUTE_PREVIEW",
    deepEqual(sens.previews[32].shifted, prev2.chart));
  const sensL = await run("COMPUTE_SENSITIVITY", { input, ayanamsaKey: "lahiri" });
  check("sensitivity previews: Lahiri carries no twin (core is the preview)",
    sensL.previews.every((p) => p.shifted === null));
  const gochar = structuredClone(await run("COMPUTE_GOCHAR", { tzOffsetMinutes: 330, ayanamsaKey: "kp" }));
  check("gochar shape: rows + moonSign + dateISO + numeric delta",
    Array.isArray(gochar.rows) && gochar.rows.length === 9 && Number.isInteger(gochar.moonSign) && typeof gochar.dateISO === "string" && Number.isFinite(gochar.delta));
  const varsha = structuredClone(await run("COMPUTE_VARSHAPHAL", { input, chart, completedYears: null }));
  check("varshaphal shape: C/returnDate/annual/varshesha/mudda dates/tpDate",
    Number.isInteger(varsha.C) && typeof varsha.returnDate === "string" && !!varsha.annual && !!varsha.varshesha
    && Array.isArray(varsha.mudda) && typeof varsha.mudda[0].startDate === "string" && (varsha.tpJd === null || typeof varsha.tpDate === "string"));
  const masa = structuredClone(await run("COMPUTE_MASA", { input, chart, completedYears: 30 }));
  check("masa shape: 12 rows with monthly charts", Array.isArray(masa.rows) && masa.rows.length === 12 && !!masa.rows[0].chart.lagna);
  const sky = await run("COMPUTE_SKYCAL", { year: 2026 });
  check("skycal shape: stations/combustion/yuddha arrays", ["stations", "combustion", "yuddha"].every((k) => Array.isArray(sky[k])));
  const lw = await run("COMPUTE_LIFEWEATHER", { chart, adv: bundle.adv, years: 1 });
  check("lifeweather shape: rows with score", Array.isArray(lw.rows) && lw.rows.length > 0 && Number.isFinite(lw.rows[0].score));
  const acg = structuredClone(await run("COMPUTE_ACG", { chart }));
  check("acg shape: planets with curves", Array.isArray(acg.data.planets) && acg.data.planets.length > 0 && Array.isArray(acg.data.planets[0].ascCurve));
  const trig = await run("COMPUTE_TRIGGERS", { chart, fromJd: chart.jdUt, toJd: chart.jdUt + 365.25 });
  check("triggers shape: rows array", Array.isArray(trig.rows));
  const btr = await run("COMPUTE_BTR", { input });
  check("btr shape: rows array", Array.isArray(btr.rows));
  const monthly = await run("COMPUTE_MONTHLY", { place: { lat: 29.1492, lon: 75.7217, tzOffsetMinutes: 330 }, year: 2026, month: 12 });
  check("monthly shape: rows + sankranti arrays", Array.isArray(monthly.monthly) && Array.isArray(monthly.sankranti));
  const csv = await run("COMPUTE_EPHEMERIS_CSV", { year: 2026, modeKey: "lahiri" });
  check("csv shape: string with header", typeof csv.csv === "string" && csv.csv.includes("\nDate"));
  const pd = await run("COMPUTE_PRATYANTARS", { ad: chart.vimshottari.mahadashas[2].antardashas[0], tzOffsetMinutes: 330 });
  check("pratyantars shape: 9 rows", Array.isArray(pd.rows) && pd.rows.length === 9);
}

// ---- 6. SCAN_MUHURTA (Batch 3) through the job path ------------------
{
  const { scanMuhurta } = await import("../js/muhurta-scan.js");
  const payload = { place: { lat: 29.1492, lon: 75.7217, tzOffsetMinutes: 330 }, year: 2026, month: 12, day: 7, days: 30, activity: "travel", natalNakIdx: 13, natalMoonSign: 5 };
  const viaJob = structuredClone(await run("SCAN_MUHURTA", payload));
  const direct = scanMuhurta(engine, payload);
  check("SCAN_MUHURTA: job result equals direct module call", deepEqual(viaJob, direct));
  check("SCAN_MUHURTA: 30 day rows", viaJob.days.length === 30 && viaJob.passedCount === viaJob.days.filter((r) => r.pass).length);
  let msg = "";
  try { await run("SCAN_MUHURTA", { ...payload, activity: "bogus" }); } catch (e) { msg = e.message; }
  check("SCAN_MUHURTA: unknown activity fails cleanly", /Unknown muhurta activity/.test(msg), msg);
  let msg2 = "";
  try { await run("NOPE_UNKNOWN", {}); } catch (e) { msg2 = e.message; }
  check("unknown job type: clean error", /Unknown ephemeris job type/.test(msg2), msg2);
}

console.log(`verify-worker: ${pass} passed, ${fail} failed`);
if (failures.length) { console.log(failures.join("\n")); process.exit(1); }
