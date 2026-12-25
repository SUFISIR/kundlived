#!/usr/bin/env node
/**
 * verify-batch2.mjs — Batch 2 (Interactive Kundli Depth) suite.
 *
 *  1. Drishti rules (js/aspects.js): every graha × every house checked
 *     against an INDEPENDENT ordinal table written from the classical
 *     statement (7th for all; Mars 4/7/8; Jupiter 5/7/9; Saturn
 *     3/7/10), plus explicit wrap-around cases.
 *  2. Dasha tree resolution (js/dasha-tree.js) over the golden
 *     chart's engine-computed Vimshottari: 2026-12-06 must resolve to
 *     Jupiter → Venus → Rahu (the Pratyantar the engine's own
 *     pratyantarsOf produces for that date; Jupiter–Venus is itself
 *     fixture-verified in verify.mjs), and the half-open boundary
 *     rule (start <= jd < end) is probed at exact period edges.
 *  3. Shodashvarga matrix (js/varga-matrix.js): every cell equals
 *     advanced.js's vargasFull (the explorer's own map); Vargottama
 *     flags equal features.js vargottamaGrahas; Pushkara flags equal
 *     hand-derived expectations for the golden chart AND published
 *     worked examples (Sithars Astrology: Mars at 12° Gemini is NOT
 *     Pushkara; AstroRaviKumar: Jupiter 21° Aries, Venus 14° Taurus,
 *     Mercury 18°10' Gemini, Moon 7°15' Cancer ARE).
 *  4. Drishti rendering (js/charts.js): all three styles draw the
 *     same line set (data-from/to signs) and tint the target zones.
 */
import { createKundliEngine } from "../js/kundli.js";
import { computeAdvanced } from "../js/advanced.js";
import { pratyantarsOf, vargottamaGrahas } from "../js/features.js";
import { aspectedHouses, aspectOrdinals } from "../js/aspects.js";
import { findActivePeriod, findActiveChain, localMidnightJd } from "../js/dasha-tree.js";
import { buildMatrix, navamsaPadaOf, isPushkaraNavamsa, isPushkaraBhaga, pushkaraPadas, MATRIX_FACTORS } from "../js/varga-matrix.js";
import { renderChartSvg } from "../js/charts.js";

let pass = 0, fail = 0;
const failures = [];
function check(name, ok, detail = "") {
  if (ok) pass++;
  else { fail++; failures.push(`${name}${detail ? " — " + detail : ""}`); }
}
const setEq = (a, b) => a.length === b.length && [...a].sort((x, y) => x - y).join() === [...b].sort((x, y) => x - y).join();

// ---------- 1. Drishti rules vs an independent ordinal table ---------
// Written directly from the classical statement, NOT from the module.
const ORDINALS = {
  Sun: [7], Moon: [7], Mars: [4, 7, 8], Mercury: [7], Jupiter: [5, 7, 9],
  Venus: [7], Saturn: [3, 7, 10], Rahu: [7], Ketu: [7],
};
for (const [name, ords] of Object.entries(ORDINALS)) {
  check(`aspects: ${name} ordinals`, setEq(aspectOrdinals(name), ords));
  for (let h = 1; h <= 12; h++) {
    const expected = ords.map((o) => ((h - 1 + (o - 1)) % 12) + 1);
    check(`aspects: ${name} in house ${h}`, setEq(aspectedHouses(name, h), expected),
      `got ${aspectedHouses(name, h)} want ${expected}`);
  }
}
// Explicit wrap-around cases, stated in words:
check("aspects: Mars in 12th aspects 3rd (4th), 6th (7th), 7th (8th)",
  setEq(aspectedHouses("Mars", 12), [3, 6, 7]));
check("aspects: Saturn in 11th aspects 1st (3rd), 5th (7th), 8th (10th)",
  setEq(aspectedHouses("Saturn", 11), [1, 5, 8]));
check("aspects: Jupiter in 10th aspects 2nd (5th), 4th (7th), 6th (9th)",
  setEq(aspectedHouses("Jupiter", 10), [2, 4, 6]));
check("aspects: unknown graha / bad house return []",
  aspectedHouses("Pluto", 3).length === 0 && aspectedHouses("Mars", 13).length === 0);

// ---------- engine + golden chart ------------------------------------
const engine = await createKundliEngine();
const GOLDEN = { year: 1996, month: 5, day: 29, hour: 16, minute: 59, second: 0, tzOffsetMinutes: 330, lat: 29.1492, lon: 75.7217, nodeType: "mean" };
const chart = engine.computeChart(GOLDEN);
const adv = computeAdvanced(engine, chart);

// ---------- 2. Dasha tree resolution ---------------------------------
const jdDec6 = localMidnightJd("2026-12-06", 330);
const chain = findActiveChain(chart.vimshottari.mahadashas, jdDec6);
check("dasha tree: 2026-12-06 resolves to a chain", !!chain);
check("dasha tree: 2026-12-06 MD is Jupiter", chain?.md.lord === "Jupiter", chain?.md.lord);
check("dasha tree: 2026-12-06 AD is Venus", chain?.ad.lord === "Venus", chain?.ad.lord);
const pdRows = pratyantarsOf(engine, chain.ad, 330);
const pd = findActivePeriod(pdRows, jdDec6);
check("dasha tree: 2026-12-06 Pratyantar is Rahu (engine rows)", pd?.lord === "Rahu", pd?.lord);
// Half-open boundary rule at exact edges:
const md0 = chart.vimshottari.mahadashas[2]; // a middle MD
check("dasha tree: jd == MD start resolves to that MD",
  findActivePeriod(chart.vimshottari.mahadashas, md0.startJd)?.lord === md0.lord);
check("dasha tree: jd == MD end resolves to the NEXT MD",
  findActivePeriod(chart.vimshottari.mahadashas, md0.endJd)?.lord === chart.vimshottari.mahadashas[3].lord);
const ad0 = md0.antardashas[4];
check("dasha tree: jd == AD start resolves to that AD",
  findActivePeriod(md0.antardashas, ad0.startJd)?.lord === ad0.lord);
check("dasha tree: jd == AD end resolves to the NEXT AD",
  findActivePeriod(md0.antardashas, ad0.endJd)?.lord === md0.antardashas[5].lord);
check("dasha tree: jd == PD end resolves to the NEXT PD",
  findActivePeriod(pdRows, pd.endJd)?.lord === pdRows[pdRows.indexOf(pd) + 1]?.lord);
const lastMd = chart.vimshottari.mahadashas[chart.vimshottari.mahadashas.length - 1];
check("dasha tree: jd == last MD end is outside the span (null)",
  findActiveChain(chart.vimshottari.mahadashas, lastMd.endJd) === null);
check("dasha tree: jd before the dasha start is outside the span (null)",
  findActiveChain(chart.vimshottari.mahadashas, chart.vimshottari.mahadashas[0].startJd - 1) === null);
check("dasha tree: localMidnightJd is start-of-day in the chart tz",
  Math.abs(localMidnightJd("2026-12-06", 330) - (Date.UTC(2026, 11, 6) / 86400000 + 2440587.5 - 330 / 1440)) < 1e-9);

// ---------- 3. Shodashvarga matrix -----------------------------------
const rows = buildMatrix(chart, adv);
check("matrix: 10 rows (Lagna + 9 grahas)", rows.length === 10, String(rows.length));
check("matrix: factors are the owner's subset", JSON.stringify(MATRIX_FACTORS) === "[1,2,3,7,9,10,12,30,60]");
let cellMismatch = 0;
for (const r of rows) {
  for (const f of MATRIX_FACTORS) {
    if (r.cells[f] !== adv.vargasFull[f][r.id]) cellMismatch++;
  }
}
check("matrix: all 100 cells equal vargasFull (one source of truth)", cellMismatch === 0, `${cellMismatch} mismatches`);
const vargSet = rows.filter((r) => r.id !== "L" && r.vargottama).map((r) => r.name).sort().join();
check("matrix: Vargottama grahas equal features.js vargottamaGrahas",
  vargSet === [...vargottamaGrahas(chart)].sort().join(), `${vargSet} vs ${vargottamaGrahas(chart)}`);
check("matrix: golden Vargottama set is Sun + Moon (hand-derived)",
  vargSet === "Moon,Sun", vargSet);
check("matrix: Lagna is not Vargottama on the golden chart (Libra → Aquarius)",
  rows[0].vargottama === false);
// Pushkara — hand-derived for the golden chart from the published table:
// Sun Taurus 14.57° → pada 5 (earth 3/5) ✓ and Bhaga 14 ✓;
// Jupiter Sagittarius 22.90° → pada 7 (fire 7/9) ✓, Bhaga 23 ✗;
// every other point: no.
const pk = Object.fromEntries(rows.map((r) => [r.name, r]));
check("pushkara: Sun is Pushkara navamsa AND Pushkara Bhaga", pk.Sun.pushkaraNavamsa && pk.Sun.pushkaraBhaga);
check("pushkara: Jupiter is Pushkara navamsa, not Bhaga", pk.Jupiter.pushkaraNavamsa && !pk.Jupiter.pushkaraBhaga);
for (const n of ["Lagna", "Moon", "Mars", "Mercury", "Venus", "Saturn", "Rahu", "Ketu"]) {
  check(`pushkara: golden ${n} is neither`, !pk[n].pushkaraNavamsa && !pk[n].pushkaraBhaga,
    `navamsa=${pk[n].pushkaraNavamsa} bhaga=${pk[n].pushkaraBhaga}`);
}
// Pushkara — published worked examples (independent of our chart):
check("pushkara: Jupiter at 21° Aries IS (published example)", isPushkaraNavamsa(0, 21));
check("pushkara: Venus at 14° Taurus IS (published example)", isPushkaraNavamsa(1, 14));
check("pushkara: Mercury at 18°10' Gemini IS (published example)", isPushkaraNavamsa(2, 18 + 10 / 60));
check("pushkara: Moon at 7°15' Cancer IS (published example)", isPushkaraNavamsa(3, 7.25));
check("pushkara: Mars at 12° Gemini is NOT (published example)", !isPushkaraNavamsa(2, 12));
check("pushkara: 10° Aries is NOT (fire padas are 7/9, 10° is pada 3)", !isPushkaraNavamsa(0, 10));
check("pushkara: every sign has exactly 2 Pushkara padas",
  Array.from({ length: 12 }, (_, s) => pushkaraPadas(s).length).every((n) => n === 2));
check("pushkara: navamsaPadaOf boundaries", navamsaPadaOf(0) === 1 && navamsaPadaOf(3.34) === 2 &&
  navamsaPadaOf(20) === 7 && navamsaPadaOf(26.7) === 9 && navamsaPadaOf(29.99) === 9);
check("pushkara bhaga: Taurus 14.57° in, 15.2° out; Sagittarius 22.9° out, 23.4° in",
  isPushkaraBhaga(1, 14.566) && !isPushkaraBhaga(1, 15.2) && !isPushkaraBhaga(8, 22.895) && isPushkaraBhaga(8, 23.4));

// ---------- 4. Drishti rendering in all three chart styles -----------
// Golden chart: Mars in Aries (sign 0), Lagna Libra (6) → house 7;
// aspects houses 1 (Libra 6), 10 (Cancer 3), 2 (Scorpio 7).
const occ = { 6: ["As"], 0: ["Ma"] };
const drishti = { abbr: "Ma", fromSign: 0, targets: [{ house: 1, sign: 6 }, { house: 10, sign: 3 }, { house: 2, sign: 7 }] };
for (const style of ["north", "south", "east"]) {
  const svg = renderChartSvg(style, { lagnaSign: 6, occupants: occ, label: "D1", drishti });
  const lines = [...svg.matchAll(/class="drishti-line"[^>]*data-to-sign="(\d+)"/g)].map((m) => Number(m[1]));
  check(`render ${style}: 3 drishti lines to signs 6/3/7`, lines.length === 3 && setEq(lines, [6, 3, 7]), lines.join());
  check(`render ${style}: lines carry data-from-sign 0`, (svg.match(/data-from-sign="0"/g) || []).length === 3);
  check(`render ${style}: 3 target zones tinted asp-hl`, (svg.match(/asp-hl/g) || []).length === 3,
    String((svg.match(/asp-hl/g) || []).length));
  const plain = renderChartSvg(style, { lagnaSign: 6, occupants: occ, label: "D1" });
  check(`render ${style}: no drishti data → no lines`, !plain.includes("drishti-line"));
}

console.log(`\n== verify-batch2: ${pass} passed, ${fail} failed ==`);
for (const f of failures) console.log("FAIL", f);
process.exit(fail ? 1 : 0);
