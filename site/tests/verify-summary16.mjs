// KundliVed — verify summary16.js (Shodashavarga summary + combined
// analysis) and remedies-modern.js. Golden chart via the engine;
// vargottama/dignity/counts recomputed independently in this file
// (own tables below), remedies checked for forbidden promise/fear
// strings across every graha x situation output.
import { createKundliEngine } from "../js/kundli.js";
import { computeAdvanced, vargaSignFull } from "../js/advanced.js";
import {
  SHODASHAVARGA, GRAHA_NAMES, dignityInSign,
  shodashavargaSummary, combinedAnalysis,
} from "../js/summary16.js";
import { SITUATIONS, MODERN_GRAHAS, modernRemedies } from "../js/remedies-modern.js";
import REMEDIES from "../js/remedies-data.js";

let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => { if (cond) { pass++; console.log("PASS", name); } else { fail++; console.log("FAIL", name, extra); } };
const engine = await createKundliEngine();
const GOLDEN = { year: 1996, month: 5, day: 29, hour: 16, minute: 59, tzOffsetMinutes: 330, lat: 29.1492, lon: 75.7217 };
const chart = engine.computeChart(GOLDEN);
const adv = computeAdvanced(engine, chart);

/* ---- SHODASHAVARGA list ---- */
{
  ok("16 list: exactly D1,D2,D3,D4,D7,D9,D10,D12,D16,D20,D24,D27,D30,D40,D45,D60 in order",
    JSON.stringify(SHODASHAVARGA.map((v) => v.factor)) ===
    JSON.stringify([1, 2, 3, 4, 7, 9, 10, 12, 16, 20, 24, 27, 30, 40, 45, 60]));
  ok("16 list: every varga has code, name, purpose, sensitivity",
    SHODASHAVARGA.every((v) => v.code === `D${v.factor}` && v.name && v.purpose.length > 20 && v.sensitivity.length > 20));
  const d60 = SHODASHAVARGA.find((v) => v.factor === 60);
  const d9 = SHODASHAVARGA.find((v) => v.factor === 9);
  ok("16 sensitivity: D60 part 0.5 deg, ~2 lagna-minutes; D9 part ~13.3",
    d60.partDegrees === 0.5 && d60.approxLagnaMinutesPerPart === 2 &&
    Math.abs(d9.approxLagnaMinutesPerPart - 13.3) < 0.05,
    JSON.stringify({ d60, d9 }));
  ok("16 sensitivity: part width = 30/factor for all",
    SHODASHAVARGA.every((v) => Math.abs(v.partDegrees - 30 / v.factor) < 1e-12));
}

/* ---- summary from adv.vargasFull, independent recomputation ---- */
const summary = shodashavargaSummary(chart, adv.vargasFull);
{
  ok("summary: 16 rows, all present from vargasFull",
    summary.vargas.length === 16 && summary.presentFactors.length === 16 &&
    summary.missingFactors.length === 0);
  // Independent vargottama: recompute each varga sign from raw
  // sign/degree with advanced.js's rule and compare with D1 sign.
  let vargOk = true, signOk = true;
  for (const row of summary.vargas) {
    for (const g of chart.grahas) {
      const expectSign = row.factor === 1 ? g.sign : vargaSignFull(row.factor, g.sign, g.degree);
      if (row.grahas[g.name].sign !== expectSign) signOk = false;
      if (row.grahas[g.name].vargottama !== (expectSign === g.sign)) vargOk = false;
    }
    const lagnaExpect = row.factor === 1 ? chart.lagna.sign
      : vargaSignFull(row.factor, chart.lagna.sign, chart.lagna.degree);
    if (row.lagnaSign !== lagnaExpect) signOk = false;
    if (row.lagnaVargottama !== (lagnaExpect === chart.lagna.sign)) vargOk = false;
  }
  ok("summary: every graha/lagna sign matches independent vargaSignFull recomputation", signOk);
  ok("summary: every vargottama flag matches D1 sign equality", vargOk);

  // Independent dignity tables (typed here, not imported).
  const EXALT = { Sun: 0, Moon: 1, Mars: 9, Mercury: 5, Jupiter: 3, Venus: 11, Saturn: 6 };
  const OWN = { Sun: [4], Moon: [3], Mars: [0, 7], Mercury: [2, 5], Jupiter: [8, 11], Venus: [1, 6], Saturn: [9, 10] };
  let digOk = true, countOk = true;
  for (const row of summary.vargas) {
    let ex = 0, own = 0, deb = 0, strong = 0, varg = 0;
    for (const name of GRAHA_NAMES) {
      const s = row.grahas[name].sign, d = row.grahas[name].dignity;
      const eEx = EXALT[name] === s, eOwn = (OWN[name] || []).includes(s);
      const eDeb = EXALT[name] !== undefined && s === (EXALT[name] + 6) % 12;
      if (d.exalted !== eEx || d.own !== eOwn || d.debilitated !== eDeb) digOk = false;
      if (eEx) ex++; if (eOwn) own++; if (eDeb) deb++;
      if (eEx || eOwn) strong++;
      if (row.grahas[name].vargottama) varg++;
    }
    if (row.counts.exalted !== ex || row.counts.own !== own ||
        row.counts.debilitated !== deb || row.counts.strong !== strong ||
        row.counts.vargottama !== varg || row.counts.grahasCounted !== 9) countOk = false;
    if (row.exaltedGrahas.length !== ex || row.ownGrahas.length !== own ||
        row.debilitatedGrahas.length !== deb || row.vargottamaGrahas.length !== varg) countOk = false;
  }
  ok("summary: dignity flags match independent exalt/own/debilitation tables", digOk);
  ok("summary: per-varga counts and name lists match independent recount", countOk);
  ok("summary: Rahu/Ketu never counted exalted/own/debilitated",
    summary.vargas.every((r) => ["Rahu", "Ketu"].every((n) =>
      !r.grahas[n].dignity.exalted && !r.grahas[n].dignity.own && !r.grahas[n].dignity.debilitated)));
  // grahaTotals recount, vargottama excluding trivial D1.
  let totOk = true;
  for (const name of GRAHA_NAMES) {
    const rows = summary.vargas.filter((r) => r.grahas[name]);
    const t = summary.grahaTotals[name];
    if (t.presentIn !== rows.length) totOk = false;
    if (t.vargottamaOf !== rows.filter((r) => r.factor !== 1).length) totOk = false;
    if (t.vargottamaCount !== rows.filter((r) => r.factor !== 1 && r.grahas[name].vargottama).length) totOk = false;
    if (t.strongCount !== rows.filter((r) => r.grahas[name].dignity.exalted || r.grahas[name].dignity.own).length) totOk = false;
  }
  ok("summary: grahaTotals match recount (vargottama excludes D1)", totOk);
  ok("summary: boundary + source notes present, D60 flip warned",
    /D60/.test(summary.boundaryNote) && /BPHS ch\. 6/.test(summary.sourceNote));
}

/* ---- alternate input shapes ---- */
{
  const named = { D1: { Lagna: chart.lagna.sign }, D9: { Lagna: adv.vargasFull[9].L } };
  chart.grahas.forEach((g, i) => { named.D1[g.name] = g.sign; named.D9[g.name] = adv.vargasFull[9][i]; });
  const s2 = shodashavargaSummary(null, named);
  const d9a = summary.vargas.find((v) => v.factor === 9);
  const d9b = s2.vargas.find((v) => v.factor === 9);
  ok("input: named {D9:{Lagna,Sun..}} shape gives identical D9 row",
    JSON.stringify(d9a.grahas) === JSON.stringify(d9b.grahas) && d9a.lagnaSign === d9b.lagnaSign);
  ok("input: missing vargas reported present:false, never invented",
    s2.presentFactors.join() === "1,9" && s2.missingFactors.length === 14 &&
    s2.vargas.find((v) => v.factor === 60).present === false &&
    s2.vargas.find((v) => v.factor === 60).counts === null);
  const s3 = shodashavargaSummary(chart); // compute via vargaSignFull fallback
  ok("input: chart-only fallback matches vargasFull summary",
    JSON.stringify(s3.vargas.map((v) => v.grahas)) ===
    JSON.stringify(summary.vargas.map((v) => v.grahas)));
  const s4 = shodashavargaSummary(chart, adv); // whole adv object
  ok("input: whole adv object accepted", s4.presentFactors.length === 16);
  let threw = false;
  try { shodashavargaSummary(null, { D9: { Sun: 12 } }); } catch { threw = true; }
  ok("input: out-of-range sign throws", threw);
  threw = false;
  try { shodashavargaSummary(null, null); } catch { threw = true; }
  ok("input: no chart and no vargaSigns throws", threw);
  ok("dignityInSign: Sun exalted Aries, debilitated Libra, own Leo",
    dignityInSign("Sun", 0).label === "exalted" &&
    dignityInSign("Sun", 6).label === "debilitated" &&
    dignityInSign("Sun", 4).label === "own" &&
    dignityInSign("Rahu", 0).label === "none");
}

/* ---- combinedAnalysis ---- */
{
  const out = combinedAnalysis({
    remedies: ["Saturn remedy lines"],
    numerology: [{ text: "Moolank points to Saturn themes", themes: ["work"] }],
    parashara: ["Saturn is the weakest graha", { text: "Career houses stressed", themes: ["work"] }],
    kp: ["Jupiter sub-lord for the 10th cusp"],
    vastu: "North zone kept light",
  });
  ok("combined: sections in canonical order, remedies last",
    out.sections.map((s) => s.key).join() === "parashara,kp,numerology,vastu,remedies",
    out.sections.map((s) => s.key).join());
  const sat = out.convergence.find((c) => c.kind === "graha" && c.value === "Saturn");
  ok("combined: Saturn converges across parashara+numerology (remedies excluded)",
    Boolean(sat) && sat.methods.join() === "parashara,numerology", JSON.stringify(out.convergence));
  const work = out.convergence.find((c) => c.kind === "theme" && c.value === "work");
  ok("combined: tagged theme 'work' converges across 2 sections",
    Boolean(work) && work.methods.length === 2);
  ok("combined: single-section graha (Jupiter) does not converge",
    !out.convergence.some((c) => c.value === "Jupiter"));
  ok("combined: disclaimer present, no accuracy percentage claimed",
    /not independent/.test(out.disclaimer) && !/\d+\s*%/.test(JSON.stringify(out)));
  const none = combinedAnalysis({ parashara: ["Mars in Aries"], kp: ["Venus sub-lord"] });
  ok("combined: no overlap -> no convergence, honest note",
    none.convergence.length === 0 && /no convergence is claimed/.test(none.note));
  const empty = combinedAnalysis({});
  ok("combined: empty facts -> no sections, disclaimer still present",
    empty.sections.length === 0 && empty.convergence.length === 0 && empty.disclaimer.length > 20);
  const tagged = combinedAnalysis({
    nadi: [{ text: "event pattern", graha: "ketu" }],
    axis: { lines: ["axis in 6/12"], grahas: ["Ketu"] },
  });
  ok("combined: explicit graha tags converge even without name in text",
    tagged.convergence.some((c) => c.value === "Ketu" && c.methods.length === 2));
}

/* ---- modernRemedies ---- */
{
  ok("remedies: all 9 grahas covered", MODERN_GRAHAS.length === 9 &&
    GRAHA_NAMES.every((n) => MODERN_GRAHAS.includes(n)));
  const base = modernRemedies({ weakestGraha: "Saturn", dashaLord: "Jupiter" });
  ok("remedies: base lines cover lifestyle/work/charity/mantra/lal-kitab",
    ["lifestyle", "work", "charity", "mantra", "lal-kitab"]
      .every((k) => base.lines.some((l) => l.kind === k)));
  ok("remedies: mantra + dana reused from remedies-data, mantra labelled optional",
    base.lines.find((l) => l.kind === "mantra").text.includes(REMEDIES.Saturn.mantra) &&
    base.lines.find((l) => l.kind === "charity").text.includes(REMEDIES.Saturn.dana) &&
    /optional/i.test(base.lines.find((l) => l.kind === "mantra").label));
  ok("remedies: Lal Kitab line labelled as that tradition",
    /Lal Kitab/.test(base.lines.find((l) => l.kind === "lal-kitab").label));
  ok("remedies: dasha lord secondary, different graha, 2 lines",
    base.secondary?.graha === "Jupiter" && base.secondary.lines.length === 2);
  ok("remedies: same dasha lord -> no secondary",
    modernRemedies({ weakestGraha: "Saturn", dashaLord: "Saturn" }).secondary === null);
  ok("remedies: BPHS ch.84 source note, no gem wearing prescribed",
    /BPHS ch\. 84/.test(base.sourceNote) && /no gemstone wearing/i.test(base.sourceNote) &&
    /none is recommended/i.test(base.gemNote) && /consult/i.test(base.gemNote));

  let filterOk = true, focusOk = true;
  for (const sit of SITUATIONS) {
    const r = modernRemedies({ weakestGraha: "Mars", dashaLord: "Venus" }, sit);
    if (!r.lines.length || !r.lines.every((l) => l.situations.includes(sit))) filterOk = false;
    if (r.lines[0].kind !== "focus" || r.situation !== sit) focusOk = false;
    if (r.secondary && !r.secondary.lines.every((l) => l.situations.includes(sit))) filterOk = false;
  }
  ok("remedies: situation filters every returned line to that situation", filterOk);
  ok("remedies: situation output leads with a situation focus line", focusOk);
  const money = modernRemedies({ weakestGraha: "Mars" }, "money");
  const study = modernRemedies({ weakestGraha: "Mars" }, "study");
  ok("remedies: dynamic — money and study focus lines differ",
    money.lines[0].text !== study.lines[0].text);
  ok("remedies: situation also accepted inside chartFacts",
    modernRemedies({ weakestGraha: "Moon", situation: "work" }).situation === "work");

  const malefic = modernRemedies({ weakestGraha: "Saturn", functionalNature: "functional malefic" });
  ok("remedies: malefic functional nature adds do-not-strengthen caution",
    malefic.cautions.some((c) => /blindly strengthening/.test(c)) &&
    modernRemedies({ weakestGraha: "Saturn", functionalNature: "yogakaraka" })
      .cautions.length === 1);
  let threw = false;
  try { modernRemedies({}); } catch { threw = true; }
  ok("remedies: no graha supplied throws (nothing guessed)", threw);
  threw = false;
  try { modernRemedies({ weakestGraha: "Pluto" }); } catch { threw = true; }
  ok("remedies: unknown graha throws", threw);
  threw = false;
  try { modernRemedies({ weakestGraha: "Sun" }, "luck"); } catch { threw = true; }
  ok("remedies: unknown situation throws", threw);

  // Forbidden strings across EVERY graha x situation output.
  const FORBIDDEN = [
    /guarantee/i, /100\s*%/, /\bcure[sd]?\b/i, /will definitely/i,
    /must wear/i, /wear a (ruby|pearl|emerald|diamond|sapphire|coral|topaz)/i,
    /buy now/i, /limited (offer|time)/i, /\bcurse[sd]?\b/i, /ruin(ed|s)? your/i,
    /dosha will/i, /death/i, /lifespan/i,
  ];
  let clean = true, offender = "";
  for (const g of MODERN_GRAHAS) {
    for (const sit of [null, ...SITUATIONS]) {
      const r = modernRemedies({ weakestGraha: g, dashaLord: "Saturn" }, sit);
      const blob = JSON.stringify(r);
      for (const re of FORBIDDEN) if (re.test(blob)) { clean = false; offender = `${g}/${sit}: ${re}`; }
    }
  }
  ok("remedies: no guarantee/100%/cure/gem-wearing/fear-selling strings anywhere", clean, offender);
}

console.log(`\n== summary16 verify: ${pass} passed, ${fail} failed ==`);
process.exit(fail ? 1 : 0);
