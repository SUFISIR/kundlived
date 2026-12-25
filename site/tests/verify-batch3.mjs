#!/usr/bin/env node
/**
 * verify-batch3.mjs — Batch 3 (Daily Muhurta, Deep Compatibility &
 * Astrocartography) suite.
 *
 *  1. Abhijit Muhurta (dailyplus.js): the 8th of 15 day-muhurtas —
 *     centre exactly at local midday, width exactly day-length/15,
 *     polar dates undefined; the COMPUTE_DAILY bundle carries the
 *     same values as the direct call.
 *  2. Muhurta scanner (muhurta-scan.js via the SCAN_MUHURTA job):
 *     for the golden profile, Hisar, 30 days from 2026-12-07, all
 *     four activities — every day's pass flag and window list must
 *     equal an INDEPENDENT recomputation in this suite from the
 *     single-day Daily modules (dailyPanchanga / dayTimings /
 *     bhadraWindows / panchakaPeriod / taraBala / chandraBala) with
 *     the preset table restated here. The shipped MUHURTA_PRESETS
 *     must match the restated table (the printed definitions cannot
 *     drift from the tested behaviour). No listed window may touch
 *     Rahu Kaal or Bhadra. Bad inputs fail cleanly; a polar scan
 *     yields 30 unpassed polar rows, not a crash.
 *  3. D9 synastry (matchdeep.js): golden chart hand expectations
 *     (D9 Lagna Aquarius, lord Saturn; Venus in Libra D9; Moon
 *     vargottama in Virgo D9) + every row re-derived inline from the
 *     two charts' raw d9Sign data.
 *  4. Dasha-Sandhi (matchdeep.js): synthetic trees prove the
 *     30-day flag (and its absence at 40 days / 5-day window); real
 *     charts prove the change lists are exactly the charts' own
 *     Vimshottari boundaries inside the window (incl. the golden
 *     Jupiter Venus→Sun Antardasha change) and the flagged pairs
 *     are complete and correct by brute force.
 *  5. ACG proximity (acg-near.js): a point ON a Moon MC meridian
 *     reports ~0 km; a curve vertex reports ~0 km for that curve;
 *     meridian distances agree with a brute-force haversine
 *     minimisation over the meridian; ASC distances agree with a
 *     finely re-derived true curve (formulas restated here);
 *     greatCircleKm sanity (Hisar–Delhi, antipodes); Ranchi's
 *     regression values; Hisar has no line within 300 km.
 */
import { createKundliEngine, SIGNS } from "../js/kundli.js";
import { createJobRunner } from "../js/ephemeris-jobs.js";
import { dailyPanchanga } from "../js/daily.js";
import { dayTimings, bhadraWindows, panchakaPeriod, taraBala, chandraBala, abhijitMuhurta } from "../js/dailyplus.js";
import { scanMuhurta, MUHURTA_PRESETS } from "../js/muhurta-scan.js";
import { d9Synastry, dashaChanges, sandhiOverlaps } from "../js/matchdeep.js";
import { acgData } from "../js/visuals.js";
import { linesNearPoint, meridianDistanceKm, polylineDistanceKm, greatCircleKm } from "../js/acg-near.js";
import { PLACES } from "../js/places.js";

let pass = 0, fail = 0;
const failures = [];
function check(name, ok, detail = "") {
  if (ok) pass++;
  else { fail++; failures.push(`${name}${detail ? " — " + detail : ""}`); }
}
const near = (a, b, tol) => Math.abs(a - b) <= tol;

const engine = await createKundliEngine();
const run = createJobRunner(engine);
const HISAR = { lat: 29.1492, lon: 75.7217, tzOffsetMinutes: 330 };
const GOLDEN = { year: 1996, month: 5, day: 29, hour: 16, minute: 59, second: 0, tzOffsetMinutes: 330, lat: 29.1492, lon: 75.7217, nodeType: "mean" };
const chartA = engine.computeChart(GOLDEN);
const moonA = chartA.grahas.find((g) => g.name === "Moon");

// ---------- 1. Abhijit Muhurta ---------------------------------------
for (const [y, m, d] of [[2026, 12, 7], [2026, 6, 21], [2027, 1, 15]]) {
  const t = dayTimings(engine, HISAR, y, m, d);
  const ab = abhijitMuhurta(engine, HISAR, y, m, d);
  check(`abhijit ${y}-${m}-${d}: not polar`, !ab.polar);
  check(`abhijit ${y}-${m}-${d}: centre is local midday`, near((ab.start + ab.end) / 2, (t.sunrise + t.sunset) / 2, 1e-9),
    `${(ab.start + ab.end) / 2} vs ${(t.sunrise + t.sunset) / 2}`);
  check(`abhijit ${y}-${m}-${d}: width is day-length/15`, near(ab.end - ab.start, (t.sunset - t.sunrise) / 15, 1e-9));
  check(`abhijit ${y}-${m}-${d}: starts at sunrise + 7 muhurtas`, near(ab.start, t.sunrise + 7 * (t.sunset - t.sunrise) / 15, 1e-9));
}
{
  const TROMSO = { lat: 69.6496, lon: 18.956, tzOffsetMinutes: 120 };
  const ab = abhijitMuhurta(engine, TROMSO, 2026, 6, 21);
  check("abhijit: polar day is undefined (polar flag)", ab.polar === true && ab.start === null);
  const bundle = await run("COMPUTE_DAILY", { place: HISAR, year: 2026, month: 12, day: 7 });
  const direct = abhijitMuhurta(engine, HISAR, 2026, 12, 7);
  check("abhijit: COMPUTE_DAILY bundle carries the direct values",
    bundle.abhijit && near(bundle.abhijit.start, direct.start, 1e-12) && near(bundle.abhijit.end, direct.end, 1e-12));
}

// ---------- 2. Muhurta scanner vs the single-day modules -------------
// The preset table RESTATED from the owner's Batch 3 brief + the
// Daily page's Shuddhi panel — the shipped presets must equal it.
const EXPECTED_PRESETS = {
  travel: { segmentNames: null, dayFilters: ["tara", "panchaka"] },
  business: { segmentNames: ["Labha", "Amrit", "Shubha"], dayFilters: ["chandra"] },
  study: { segmentNames: null, dayFilters: ["tara", "chandra"] },
  marriage: { segmentNames: null, dayFilters: ["tara", "chandra", "panchaka"] },
};
for (const [act, exp] of Object.entries(EXPECTED_PRESETS)) {
  const p = MUHURTA_PRESETS[act];
  check(`presets: ${act} matches the declared table`,
    JSON.stringify(p.segmentNames) === JSON.stringify(exp.segmentNames) &&
    JSON.stringify(p.dayFilters) === JSON.stringify(exp.dayFilters) &&
    typeof p.definition === "string" && p.definition.length > 30);
}
const overlaps = (a, b, c, dd) => a < dd && c < b;
function expectedDay(y, m, d, preset) {
  // Independent re-derivation straight from the single-day modules.
  const dp = dailyPanchanga(engine, HISAR, y, m, d);
  const tb = taraBala(moonA.nakshatra.index, dp.nakshatra.index);
  const cb = chandraBala(moonA.sign, SIGNS.indexOf(dp.moonSign));
  const t = dayTimings(engine, HISAR, y, m, d);
  if (t.polar) return { polar: true, pass: false, windows: [] };
  const pk = panchakaPeriod(engine, HISAR, y, m, d);
  const jd0Ut = engine.swe.julday(y, m, d, 0) - HISAR.tzOffsetMinutes / 1440;
  const bhadra = bhadraWindows(engine, HISAR, y, m, d).map((w) => ({ start: (w.startJd - jd0Ut) * 24, end: (w.endJd - jd0Ut) * 24 }));
  const windows = t.choghadiya.filter((c) => !c.night && c.good
    && (!preset.segmentNames || preset.segmentNames.includes(c.name))
    && !overlaps(c.start, c.end, t.trikalam.rahu.start, t.trikalam.rahu.end)
    && !bhadra.some((w) => overlaps(c.start, c.end, w.start, w.end)))
    .map((c) => ({ name: c.name, start: c.start, end: c.end }));
  const dayOk = preset.dayFilters.every((f) => f === "tara" ? tb.good : f === "chandra" ? cb.favourable : !pk.active);
  return { polar: false, pass: dayOk && windows.length > 0, windows, timings: t, bhadra };
}
for (const act of Object.keys(EXPECTED_PRESETS)) {
  const res = structuredClone(await run("SCAN_MUHURTA", {
    place: HISAR, year: 2026, month: 12, day: 7, days: 30, activity: act,
    natalNakIdx: moonA.nakshatra.index, natalMoonSign: moonA.sign,
  }));
  check(`scan ${act}: 30 rows`, res.days.length === 30);
  let dayMismatch = 0, winMismatch = 0, dirtyWindows = 0;
  let [y, m, d] = [2026, 12, 7];
  for (const row of res.days) {
    const exp = expectedDay(y, m, d, EXPECTED_PRESETS[act]);
    if (row.pass !== exp.pass || row.polar !== exp.polar) dayMismatch++;
    if (JSON.stringify(row.windows) !== JSON.stringify(exp.windows)) winMismatch++;
    if (!exp.polar) {
      for (const w of row.windows) {
        if (overlaps(w.start, w.end, exp.timings.trikalam.rahu.start, exp.timings.trikalam.rahu.end)) dirtyWindows++;
        if (exp.bhadra.some((b) => overlaps(w.start, w.end, b.start, b.end))) dirtyWindows++;
      }
    }
    const nx = new Date(Date.UTC(y, m - 1, d) + 86400000);
    [y, m, d] = [nx.getUTCFullYear(), nx.getUTCMonth() + 1, nx.getUTCDate()];
  }
  check(`scan ${act}: every day's pass flag equals the single-day modules`, dayMismatch === 0, `${dayMismatch} mismatches`);
  check(`scan ${act}: every window list equals the single-day modules`, winMismatch === 0, `${winMismatch} mismatches`);
  check(`scan ${act}: no listed window touches Rahu Kaal or Bhadra`, dirtyWindows === 0, `${dirtyWindows} dirty`);
  check(`scan ${act}: passedCount is consistent`, res.passedCount === res.days.filter((r) => r.pass).length);
  check(`scan ${act}: finds at least one passing day in 30`, res.passedCount > 0, String(res.passedCount));
}
{
  let msg = "";
  try { scanMuhurta(engine, { place: HISAR, year: 2026, month: 12, day: 7, activity: "bogus", natalNakIdx: 13, natalMoonSign: 5 }); } catch (e) { msg = e.message; }
  check("scan: unknown activity throws a clean error", /Unknown muhurta activity/.test(msg), msg);
  let msg2 = "";
  try { scanMuhurta(engine, { place: HISAR, year: 2026, month: 12, day: 7, activity: "travel", natalMoonSign: 5 }); } catch (e) { msg2 = e.message; }
  check("scan: missing natal nakshatra throws (never invented)", /nakshatra/.test(msg2), msg2);
  const polar = scanMuhurta(engine, { place: { lat: 69.6496, lon: 18.956, tzOffsetMinutes: 120 }, year: 2026, month: 6, day: 15, days: 30, activity: "travel", natalNakIdx: 13, natalMoonSign: 5 });
  check("scan: polar span yields 30 unpassed polar rows", polar.days.length === 30 && polar.passedCount === 0 && polar.days.every((r) => r.polar && !r.pass));
}

// ---------- 3. D9 synastry -------------------------------------------
const chartB = engine.computeChart({ year: 1995, month: 8, day: 15, hour: 10, minute: 30, second: 0, tzOffsetMinutes: 330, lat: 28.6139, lon: 77.209, nodeType: "mean" });
{
  const syn = d9Synastry(chartA, chartB);
  check("d9: golden D9 Lagna is Aquarius (10)", syn.a.d9Lagna === 10, String(syn.a.d9Lagna));
  check("d9: golden D9 Lagna lord is Saturn", syn.a.d9LagnaLord === "Saturn", syn.a.d9LagnaLord);
  const ven = syn.a.points.find((p) => p.point === "Venus");
  const mon = syn.a.points.find((p) => p.point === "Moon");
  check("d9: golden Venus sits in Libra D9 (own sign)", ven.sign === 6, String(ven.sign));
  check("d9: golden Moon is vargottama — Virgo in D1 and D9", mon.sign === 5 && moonA.sign === 5, String(mon.sign));
  const houseFromT = (sign, from) => (((sign - from) % 12) + 12) % 12 + 1;
  let bad = 0;
  for (const [s, own, other] of [[syn.a, chartA, chartB], [syn.b, chartB, chartA]]) {
    for (const p of s.points) {
      const g = own.grahas.find((x) => x.name === p.planet);
      if (p.sign !== g.d9Sign) bad++;
      if (p.houseInOwnD9 !== houseFromT(p.sign, own.lagna.d9Sign)) bad++;
      if (p.houseInOtherD9 !== houseFromT(p.sign, other.lagna.d9Sign)) bad++;
      const occ = other.grahas.filter((x) => x.d9Sign === p.sign).map((x) => x.name);
      if (JSON.stringify(p.otherOccupants) !== JSON.stringify(occ)) bad++;
    }
  }
  check("d9: every row re-derives from the raw chart d9Sign data", bad === 0, `${bad} bad rows`);
  check("d9: notes are present and mention both partners", syn.notes.length >= 2 && syn.notes.some((n) => n.includes("Partner A")) && syn.notes.some((n) => n.includes("Partner B")));
  check("d9: ordinal rendering (no '2th')", !syn.notes.join(" ").includes("2th") && syn.notes.join(" ").includes("2nd"));
}

// ---------- 4. Dasha-Sandhi ------------------------------------------
{
  const fakeChart = (mds) => ({ vimshottari: { mahadashas: mds } });
  const md = (lord, s, e, ads) => ({ lord, startJd: s, endJd: e, startDate: `jd${s}`, antardashas: ads });
  const ad = (lord, s, e) => ({ lord, startJd: s, endJd: e, startDate: `jd${s}` });
  const A = fakeChart([md("Jupiter", 1000, 2000, [ad("Jupiter", 1000, 1500), ad("Saturn", 1500, 2000)]), md("Saturn", 2000, 3000, [ad("Saturn", 2000, 3000)])]);
  const B = fakeChart([md("Venus", 900, 2500, [ad("Venus", 900, 1510), ad("Sun", 1510, 2500)])]);
  const chA = dashaChanges(A, 1400, 1400 + 2 * 365.25);
  check("sandhi synthetic: A's changes are the AD at 1500 and the MD at 2000",
    chA.length === 2 && chA[0].jd === 1500 && chA[0].level === "Antardasha" && chA[1].jd === 2000 && chA[1].level === "Mahadasha",
    JSON.stringify(chA.map((c) => c.jd)));
  check("sandhi synthetic: the first MD start is not a 'change'", !dashaChanges(A, 0, 5000).some((c) => c.jd === 1000));
  const so = sandhiOverlaps(A, B, 1400, 2, 30);
  check("sandhi synthetic: 1500 vs 1510 (10 days) is flagged once", so.pairs.length === 1 && so.pairs[0].gapDays === 10, JSON.stringify(so.pairs));
  check("sandhi synthetic: a 5-day window flags nothing", sandhiOverlaps(A, B, 1400, 2, 5).pairs.length === 0);
  const B2 = fakeChart([md("Venus", 900, 2500, [ad("Venus", 900, 1540), ad("Sun", 1540, 2500)])]);
  check("sandhi synthetic: 40 days apart is NOT flagged at a 30-day window", sandhiOverlaps(A, B2, 1400, 2, 30).pairs.length === 0);
}
{
  const jd0 = engine.swe.julday(2026, 12, 6, 12);
  const chA = dashaChanges(chartA, jd0, jd0 + 10 * 365.25);
  const jup = chartA.vimshottari.mahadashas.find((x) => x.lord === "Jupiter");
  const sunAd = jup.antardashas.find((x) => x.lord === "Sun");
  const hit = chA.find((c) => c.jd === sunAd.startJd);
  check("sandhi real: golden Jupiter Venus→Sun Antardasha change is listed with the chart's own date",
    !!hit && hit.from === "Venus" && hit.to === "Sun" && hit.level === "Antardasha" && hit.date === sunAd.startDate,
    JSON.stringify(hit));
  check("sandhi real: all listed changes lie inside the window and are sorted",
    chA.every((c) => c.jd >= jd0 && c.jd < jd0 + 10 * 365.25) && chA.every((c, i) => i === 0 || chA[i - 1].jd <= c.jd));
  // Completeness: the listed changes are EXACTLY the chart's boundaries.
  const expected = [];
  chartA.vimshottari.mahadashas.forEach((m, i) => {
    if (i > 0 && m.startJd >= jd0 && m.startJd < jd0 + 10 * 365.25) expected.push(m.startJd);
    m.antardashas.forEach((a, j) => { if (j > 0 && a.startJd >= jd0 && a.startJd < jd0 + 10 * 365.25) expected.push(a.startJd); });
  });
  check("sandhi real: change list is exactly the chart's boundaries in the window",
    JSON.stringify(chA.map((c) => c.jd)) === JSON.stringify(expected.sort((a, b) => a - b)));
  const so = sandhiOverlaps(chartA, chartB, jd0, 10, 30);
  const brute = [];
  for (const a of so.aChanges) for (const b of so.bChanges) if (Math.abs(a.jd - b.jd) <= 30) brute.push(`${a.jd}|${b.jd}`);
  check("sandhi real: flagged pairs equal the brute-force cross-product",
    JSON.stringify(so.pairs.map((p) => `${p.a.jd}|${p.b.jd}`)) === JSON.stringify(brute));
}

// ---------- 5. ACG proximity -----------------------------------------
{
  const acg = acgData(engine, chartA);
  const moonP = acg.planets.find((p) => p.name === "Moon");
  check("acg: a point on the Moon MC meridian is ~0 km from Moon MC",
    meridianDistanceKm(20, moonP.mc, moonP.mc) < 0.01, String(meridianDistanceKm(20, moonP.mc, moonP.mc)));
  const onLine = linesNearPoint(acg, 20, moonP.mc, 300).find((r) => r.name === "Moon" && r.kind === "MC");
  check("acg: linesNearPoint reports the on-line Moon MC first", !!onLine && onLine.distanceKm < 0.5, JSON.stringify(onLine));
  const vtx = moonP.ascCurve[Math.floor(moonP.ascCurve.length / 2)];
  check("acg: a Moon ASC curve vertex is ~0 km from Moon ASC",
    polylineDistanceKm(vtx.lat, vtx.lon, moonP.ascCurve) < 0.01, String(polylineDistanceKm(vtx.lat, vtx.lon, moonP.ascCurve)));
  // Meridian distance vs brute-force haversine minimisation:
  let worst = 0;
  for (const p of acg.planets) {
    const analytic = meridianDistanceKm(29.1492, 75.7217, p.mc);
    let brute = Infinity;
    for (let phi = -90; phi <= 90; phi += 0.05) brute = Math.min(brute, greatCircleKm(29.1492, 75.7217, phi, p.mc));
    worst = Math.max(worst, brute - analytic);
    check(`acg: ${p.name} MC meridian distance matches brute force`, analytic <= brute + 0.5 && brute - analytic < 3,
      `analytic ${analytic.toFixed(2)} brute ${brute.toFixed(2)}`);
  }
  check("acg: brute-force gap stays small for all grahas", worst < 3, String(worst));
  // ASC distance vs a finely re-derived true curve (formulas restated):
  const norm180 = (x) => (((x + 180) % 360) + 360) % 360 - 180;
  const fineCurve = (p) => {
    const pts = [];
    for (let lat = -66; lat <= 66; lat += 0.25) {
      const t = Math.tan(lat * Math.PI / 180) * Math.tan(p.dec * Math.PI / 180);
      if (Math.abs(t) > 1) continue;
      const H = Math.acos(-t) * 180 / Math.PI;
      pts.push({ lat, lon: norm180(p.ra - H - acg.gast) });
    }
    return pts;
  };
  const fine = fineCurve(moonP);
  const at15 = fine.find((pt) => pt.lat === 15);
  const testLon = norm180(at15.lon + 1.5);
  const dPoly = polylineDistanceKm(15, testLon, moonP.ascCurve);
  let dFine = Infinity;
  for (const pt of fine) dFine = Math.min(dFine, greatCircleKm(15, testLon, pt.lat, pt.lon));
  check("acg: ASC polyline distance agrees with the finely re-derived curve", near(dPoly, dFine, 6), `poly ${dPoly.toFixed(1)} fine ${dFine.toFixed(1)}`);
  check("acg: Hisar–Delhi great-circle distance is ~158 km", near(greatCircleKm(29.1492, 75.7217, 28.6139, 77.209), 158, 7),
    String(greatCircleKm(29.1492, 75.7217, 28.6139, 77.209)));
  check("acg: antipodes are half a circumference apart", near(greatCircleKm(0, 0, 0, 180), Math.PI * 6371, 5));
  const ranchi = PLACES.find((p) => p.name === "Ranchi");
  const nearRanchi = linesNearPoint(acg, ranchi.lat, ranchi.lon, 300);
  const merc = nearRanchi.find((r) => r.name === "Mercury" && r.kind === "DSC");
  const mars = nearRanchi.find((r) => r.name === "Mars" && r.kind === "DSC");
  check("acg: Ranchi regression — Mercury DSC ≈ 26 km, Mars DSC ≈ 37 km",
    !!merc && near(merc.distanceKm, 25.9, 3) && !!mars && near(mars.distanceKm, 36.6, 3), JSON.stringify(nearRanchi));
  check("acg: results are sorted and inside the radius",
    nearRanchi.every((r, i) => r.distanceKm <= 300 && (i === 0 || nearRanchi[i - 1].distanceKm <= r.distanceKm)));
  check("acg: Hisar has no line within 300 km for the golden chart", linesNearPoint(acg, 29.1492, 75.7217, 300).length === 0);
}

console.log(`\n== verify-batch3: ${pass} passed, ${fail} failed ==`);
for (const f of failures) console.log("FAIL", f);
process.exit(fail ? 1 : 0);
