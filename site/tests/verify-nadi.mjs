// KundliVed — Nadi verification: BNN deep reading (R. G. Rao),
// Chandra Kala nadi amsa (both schemes), palm-leaf guide.
// Linkage and amsa results are recomputed here with independent
// brute-force code (own fraction union, own relation arithmetic) and
// checked against hand facts on the golden chart. Also asserts the
// honesty rails: no outcome/death/past-life claims, amsa name stays
// data-pending, guide states no leaf is generated.
import { readFileSync } from "node:fs";
import { createKundliEngine, SIGNS } from "../js/kundli.js";
import {
  SOURCES, KARAKAS, bnnDeepReading, jupiterRoundAges, saturnRoundAges,
  nadiAmsa, nadiAmsaTable, unequalAmsaIntervals, PALM_LEAF_GUIDE,
} from "../js/nadi.js";

let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => { if (cond) { pass++; console.log("PASS", name); } else { fail++; console.log("FAIL", name, extra); } };
const engine = await createKundliEngine();
const GOLDEN = { year: 1996, month: 5, day: 29, hour: 16, minute: 59, tzOffsetMinutes: 330, lat: 29.1492, lon: 75.7217 };
const chart = engine.computeChart(GOLDEN);
const relBF = (f, t) => ((t - f) % 12 + 12) % 12 + 1;
const names = (arr) => arr.map((e) => e.graha);

/* ---- Independent amsa recomputation ---- */
const gcdBF = (a, b) => (b === 0 ? a : gcdBF(b, a % b));
const cutsBF = new Set();
for (const n of [1, 2, 3, 4, 7, 9, 10, 12, 16, 20, 24, 27, 30, 40, 45, 60]) {
  for (let k = 0; k < n; k++) { const d = gcdBF(k, n); cutsBF.add(`${k / d}/${n / d}`); }
}
const startsBF = [...cutsBF].map((s) => { const [a, b] = s.split("/").map(Number); return (a / b) * 30; })
  .sort((a, b) => a - b);
const numberBF = (sign, pos) => sign % 3 === 0 ? pos : sign % 3 === 1 ? 151 - pos : pos <= 75 ? 75 + pos : pos - 75;

{
  const iv = unequalAmsaIntervals();
  ok("Nadi amsa: unequal union gives exactly 150 intervals", iv.length === 150 && startsBF.length === 150);
  const widths = iv.map((x) => x.widthArcmin);
  ok("Nadi amsa: unequal widths sum to 30 deg, min 1'40\", max 30'",
    Math.abs(widths.reduce((a, b) => a + b, 0) - 1800) < 1e-6
    && Math.abs(Math.min(...widths) - 5 / 3) < 1e-9
    && Math.abs(Math.max(...widths) - 30) < 1e-9,
    `min ${Math.min(...widths)} max ${Math.max(...widths)}`);
  ok("Nadi amsa: unequal starts match independent fraction union",
    iv.every((x, i) => Math.abs(x.startDeg - startsBF[i]) < 1e-12));

  // Sweep longitudes: equal + unequal position/number/boundary vs brute force.
  let sweepOk = true, detail = "";
  for (let abs = 0; abs < 360; abs += 0.37) {
    const a = nadiAmsa(abs);
    const sign = Math.floor(abs / 30), deg = abs - sign * 30;
    const eqPos = Math.min(150, Math.floor(deg / 0.2 + 1e-9) + 1);
    let unPos = 1;
    for (let i = 0; i < startsBF.length; i++) if (startsBF[i] <= deg + 1e-12) unPos = i + 1;
    const unEnd = unPos < 150 ? startsBF[unPos] : 30;
    const unBoundary = Math.min(deg - startsBF[unPos - 1], unEnd - deg) * 60;
    if (a.sign !== sign || a.equal.positionInSign !== eqPos
      || a.equal.amsaNumber !== numberBF(sign, eqPos)
      || a.unequal.positionInSign !== unPos
      || a.unequal.amsaNumber !== numberBF(sign, unPos)
      || Math.abs(a.unequal.boundaryDistanceArcmin - unBoundary) > 1e-6
      || a.equal.name !== null || a.unequal.name !== null) {
      sweepOk = false; detail = `abs ${abs} ${JSON.stringify(a.equal)} ${JSON.stringify(a.unequal)}`; break;
    }
  }
  ok("Nadi amsa: sweep matches brute force (position, number, boundary, name null)", sweepOk, detail);

  // Hand facts: naming order by sign type.
  ok("Nadi amsa: Aries 0 deg = position 1, number 1 (movable)",
    nadiAmsa(0).equal.positionInSign === 1 && nadiAmsa(0).equal.amsaNumber === 1);
  ok("Nadi amsa: Taurus 0 deg = position 1, number 150 (fixed reversed)",
    nadiAmsa(30).equal.positionInSign === 1 && nadiAmsa(30).equal.amsaNumber === 150);
  ok("Nadi amsa: Gemini 0 deg = number 76, Gemini 15 deg = position 76, number 1 (dual)",
    nadiAmsa(60).equal.amsaNumber === 76
    && nadiAmsa(75).equal.positionInSign === 76 && nadiAmsa(75).equal.amsaNumber === 1);
  ok("Nadi amsa: Pisces 29.99 deg = position 150, number 75",
    nadiAmsa(359.99).equal.positionInSign === 150 && nadiAmsa(359.99).equal.amsaNumber === 75);

  // Boundary math: 0.01 deg (0.6') before an equal-amsa edge.
  const edge = nadiAmsa(0.2 - 0.01);
  ok("Nadi amsa: boundary distance 0.6' = 2.4 Lagna-rate seconds, sensitive",
    Math.abs(edge.equal.boundaryDistanceArcmin - 0.6) < 1e-9
    && Math.abs(edge.equal.boundarySecondsLagnaRate - 2.4) < 1e-9
    && edge.equal.boundarySide === "end" && edge.equal.sensitive === true);
  const mid = nadiAmsa(0.1); // centre of first equal amsa: 6' from each edge
  ok("Nadi amsa: amsa centre is 6' / 24 s from boundary, not sensitive",
    Math.abs(mid.equal.boundaryDistanceArcmin - 6) < 1e-9
    && Math.abs(mid.equal.boundarySecondsLagnaRate - 24) < 1e-9
    && mid.equal.sensitive === false);
  ok("Nadi amsa: half/quarter data (Purva Q2 at 1/4 through, Uttar Q4 at 3/4)",
    nadiAmsa(0.05).equal.half === "Purva" && nadiAmsa(0.05).equal.quarter === 2
    && nadiAmsa(0.15).equal.half === "Uttar" && nadiAmsa(0.15).equal.quarter === 4);
  let threw = false;
  try { nadiAmsa(NaN); } catch { threw = true; }
  ok("Nadi amsa: non-finite longitude throws", threw);
}

/* ---- Golden-chart amsa table ---- */
{
  const table = nadiAmsaTable(chart);
  ok("Nadi table: Lagna + 9 grahas", table.rows.length === 10 && table.rows[0].name === "Lagna");
  const moon = table.rows.find((r) => r.name === "Moon");
  // Golden Moon: Virgo 29.9945 deg -> equal position 150, dual number 75.
  ok("Nadi table: golden Moon Virgo = equal position 150, number 75, sensitive",
    moon.signName === "Virgo" && moon.equal.positionInSign === 150
    && moon.equal.amsaNumber === 75 && moon.sensitive === true,
    JSON.stringify(moon.equal));
  ok("Nadi table: golden Moon boundary under 0.5' (29.9945 deg in sign)",
    moon.equal.boundaryDistanceArcmin < 0.5 && moon.equal.boundarySide === "end",
    `${moon.equal.boundaryDistanceArcmin}`);
  const lagna = table.rows[0];
  // Golden Lagna: Libra 15.4841 deg, movable -> position = number = 78.
  ok("Nadi table: golden Lagna Libra 15.48 deg = equal amsa 78",
    lagna.signName === "Libra" && lagna.equal.positionInSign === 78 && lagna.equal.amsaNumber === 78,
    JSON.stringify(lagna.equal));
  ok("Nadi table: sensitive list contains Moon", table.sensitiveNames.includes("Moon"));
  ok("Nadi table: scheme note declares both schemes + Lagna-rate assumption",
    /EQUAL/.test(table.schemeNote) && /shodashavarga-union/.test(table.schemeNote)
    && /1 degree per 4 minutes/.test(table.schemeNote));
}

/* ---- BNN deep reading: brute-force links on golden chart ---- */
{
  const reading = bnnDeepReading(chart, { birthYear: 1996 });
  ok("BNN: labelled Rao 20th-century system, not palm leaf",
    /20th-century/.test(reading.label) && /not a palm leaf/.test(reading.label));
  ok("BNN: 9 karakas with task topic table",
    reading.karakas.length === 9 && KARAKAS.length === 9
    && KARAKAS.find((k) => k.graha === "Venus").topics.includes("spouse")
    && KARAKAS.find((k) => k.graha === "Jupiter").topics.includes("children")
    && KARAKAS.find((k) => k.graha === "Saturn").topics.includes("profession"));
  ok("BNN: Saturn karaka carries no death/lifespan topic",
    !/death|lifespan|longevity/i.test(JSON.stringify(KARAKAS.find((k) => k.graha === "Saturn"))));

  let linksOk = true, partitionOk = true, detail = "";
  for (const k of reading.karakas) {
    const g = chart.grahas.find((x) => x.name === k.graha);
    const expect = (rels) => chart.grahas
      .filter((o) => o.name !== g.name && rels.includes(relBF(g.sign, o.sign))).map((o) => o.name);
    const checks = [
      [names(k.links.conjunction), expect([1])],
      [names(k.links.trinal159), expect([1, 5, 9])],
      [names(k.links.adjacent212), expect([2, 12])],
      [names(k.links.seventh), expect([7])],
      [names(k.links.triad3711), expect([3, 7, 11])],
    ];
    for (const [got, want] of checks) {
      if (JSON.stringify(got) !== JSON.stringify(want)) { linksOk = false; detail = `${k.graha} got ${got} want ${want}`; }
    }
    const clustered = Object.values(k.links.directionClusters).flatMap(names).sort();
    const others = chart.grahas.filter((o) => o.name !== g.name).map((o) => o.name).sort();
    if (JSON.stringify(clustered) !== JSON.stringify(others)) partitionOk = false;
    if (k.degreeRank < 1 || k.degreeRank > 9 || !k.lines.length) linksOk = false;
  }
  ok("BNN: conjunction/1-5-9/2-12/7th/3-7-11 links match brute force", linksOk, detail);
  ok("BNN: direction clusters partition the other 8 grahas exactly once", partitionOk);
  ok("BNN: degree order descending, golden Moon first (29.99 deg)",
    reading.degreeOrder.every((r, i, a) => i === 0 || a[i - 1].degree >= r.degree)
    && reading.degreeOrder[0].graha === "Moon");
  ok("BNN: golden chart has no sign exchange", reading.exchangePairs.length === 0);

  // Golden retrogrades: Venus in Gemini (rear Taurus holds Sun),
  // Jupiter in Sagittarius (rear Scorpio empty).
  const venus = reading.karakas.find((k) => k.graha === "Venus");
  const jupiter = reading.karakas.find((k) => k.graha === "Jupiter");
  ok("BNN: retrograde Venus rear sign Taurus holds Sun at half strength",
    venus.retrogradeRearSign.applies === true
    && venus.retrogradeRearSign.rearSignName === "Taurus"
    && venus.retrogradeRearSign.grahasThere.includes("Sun")
    && venus.retrogradeRearSign.strength === 0.5);
  ok("BNN: retrograde Jupiter rear sign Scorpio is empty",
    jupiter.retrogradeRearSign.rearSignName === "Scorpio"
    && jupiter.retrogradeRearSign.grahasThere.length === 0);
  const sun = reading.karakas.find((k) => k.graha === "Sun");
  const venusLink = sun.links.adjacent212.find((e) => e.graha === "Venus");
  ok("BNN: Venus retrograde rear aspect falls on Sun (2nd from Sun), half strength, front flank",
    venusLink && venusLink.retrogradeRearAspectOnKaraka === true
    && venusLink.strength === 0.5 && /front/.test(venusLink.flank));
  ok("BNN: plain lines state facts (karaka, sign, degree)",
    venus.lines[0].includes("Venus") && venus.lines[0].includes("spouse")
    && venus.lines[0].includes("Gemini"));
  ok("BNN: evidence note prints Ocean of Wisdom test about chance",
    /138 lives/.test(reading.evidenceNote) && /about chance/.test(reading.evidenceNote));
  ok("BNN: no transit events -> empty contacts + ephemeris note",
    reading.transitContacts.length === 0 && /ephemeris/.test(reading.transitNote));
  ok("BNN: Jupiter rounds from birthYear, first age 11.86 in 2007.86, approximate",
    reading.jupiterRounds[0].ageYears === 11.86
    && reading.jupiterRounds[0].calendarYear === 2007.86
    && reading.jupiterRounds[0].approximate === true);
}

/* ---- Synthetic chart: exchange, retrograde aspect, transits ---- */
{
  const mk = (name, sign, degree, retrograde = false) => ({
    name, abs: sign * 30 + degree, sign, signName: SIGNS[sign], degree,
    house: 1, retrograde, nakshatra: { index: 0, name: "Ashwini", pada: 1 }, d9Sign: 0,
  });
  const synthetic = {
    lagna: { abs: 15, sign: 0, degree: 15, nakshatra: { index: 1, name: "Bharani", pada: 2 } },
    grahas: [
      mk("Sun", 4, 10), mk("Moon", 3, 12), mk("Mars", 1, 20), // Mars in Taurus (Venus sign)
      mk("Mercury", 2, 5), mk("Jupiter", 8, 15), mk("Venus", 0, 18), // Venus in Aries (Mars sign)
      mk("Saturn", 9, 8, true), mk("Rahu", 6, 3, true), mk("Ketu", 0, 3, true),
    ],
  };
  const r = bnnDeepReading(synthetic, {
    birthYear: 1996,
    transitEvents: [{ graha: "Jupiter", sign: 2, startYear: 2030 }],
  });
  const venus = r.karakas.find((k) => k.graha === "Venus");
  const mars = r.karakas.find((k) => k.graha === "Mars");
  ok("BNN synthetic: Venus-Mars sign exchange detected both ways, one pair",
    venus.exchange?.with === "Mars" && mars.exchange?.with === "Venus"
    && r.exchangePairs.length === 1
    && venus.exchange.relocatedSignName === "Taurus");
  ok("BNN synthetic: relocated trinal links recomputed from Taurus",
    JSON.stringify(names(venus.exchange.relocatedTrinal159).sort())
    === JSON.stringify(synthetic.grahas
      .filter((o) => o.name !== "Venus" && o.name !== "Mars" && [1, 5, 9].includes(relBF(1, o.sign)))
      .map((o) => o.name).sort()));
  const jupiter = r.karakas.find((k) => k.graha === "Jupiter");
  const saturnLink = jupiter.links.adjacent212.find((e) => e.graha === "Saturn");
  ok("BNN synthetic: retrograde Saturn in 2nd from Jupiter = rear aspect half strength",
    saturnLink?.retrogradeRearAspectOnKaraka === true && saturnLink.strength === 0.5);
  const saturn = r.karakas.find((k) => k.graha === "Saturn");
  ok("BNN synthetic: retrograde Saturn rear sign Sagittarius holds Jupiter",
    saturn.retrogradeRearSign.rearSignName === "Sagittarius"
    && saturn.retrogradeRearSign.grahasThere.includes("Jupiter"));

  const tc = r.transitContacts[0];
  const expectContacts = synthetic.grahas
    .filter((g) => [1, 5, 9, 2, 12, 7].includes(relBF(2, g.sign))).map((g) => g.name).sort();
  ok("BNN synthetic: transit Jupiter in Gemini contacts match brute force, age 34",
    JSON.stringify(tc.contacts.map((c) => c.natalGraha).sort()) === JSON.stringify(expectContacts)
    && tc.ageAtStart === 34 && tc.transitSignName === "Gemini",
    JSON.stringify(tc.contacts));
  let threw = false;
  try { bnnDeepReading(synthetic, { transitEvents: [{ graha: "Jupiter", sign: 12, startYear: 2030 }] }); }
  catch { threw = true; }
  ok("BNN synthetic: invalid transit sign throws", threw);
  ok("BNN: saturnRoundAges first round 29.45 y, approximate",
    saturnRoundAges(1996)[0].ageYears === 29.45 && saturnRoundAges(1996)[0].approximate === true);
  ok("BNN: jupiterRoundAges spacing is the mean period",
    Math.abs(jupiterRoundAges(2000, 3)[2].ageYears - 35.59) < 0.01);
}

/* ---- Palm-leaf guide + honesty rails ---- */
{
  ok("Guide: honest statement says no leaf/names/past-life generated",
    /cannot find your leaf/.test(PALM_LEAF_GUIDE.honestStatement)
    && /generates none/.test(PALM_LEAF_GUIDE.honestStatement));
  ok("Guide: process covers thumbprint, bundle, yes/no, kandams",
    PALM_LEAF_GUIDE.howItWorks.length >= 4
    && /thumbprint/i.test(JSON.stringify(PALM_LEAF_GUIDE.howItWorks))
    && /bundle/i.test(JSON.stringify(PALM_LEAF_GUIDE.howItWorks))
    && /yes\/no/i.test(JSON.stringify(PALM_LEAF_GUIDE.howItWorks)));
  ok("Guide: kandam variants 13/14/16, no invented enumeration",
    /13, 14 or 16/.test(PALM_LEAF_GUIDE.kandams.note)
    && PALM_LEAF_GUIDE.kandams.topicsNamedInPrintedCorpus.length >= 5);
  ok("Guide: fraud warnings and questions present, each warning sourced",
    PALM_LEAF_GUIDE.fraudWarnings.length >= 4
    && PALM_LEAF_GUIDE.fraudWarnings.every((w) => w.point && w.source)
    && PALM_LEAF_GUIDE.questionsToAsk.length >= 5);
  ok("Sources: citations present for Rao, Patel, Raveendran, Deva Keralam, GOML",
    SOURCES.length >= 8 && SOURCES.every((s) => s.citation)
    && ["rao-bnn", "patel-nadi", "raveendran-2025", "deva-keralam", "saptarishi-goml"]
      .every((id) => SOURCES.some((s) => s.id === id)));

  const everything = JSON.stringify({
    reading: bnnDeepReading(chart, { birthYear: 1996 }),
    table: nadiAmsaTable(chart),
    guide: PALM_LEAF_GUIDE,
  });
  const claimPatterns = [
    /100\s*%/, /guarantee/i, /will definitely/i, /you will die/i,
    /age of death/i, /death at age/i, /your past life was/i,
    /past life you were/i, /leaf says your name/i, /accurate prediction/i,
  ];
  ok("Honesty: no guarantee/death/past-life claim strings in any output",
    claimPatterns.every((p) => !p.test(everything)),
    claimPatterns.filter((p) => p.test(everything)).join(","));
  const src = readFileSync(new URL("../js/nadi.js", import.meta.url), "utf8");
  ok("Honesty: module source has no 100% / guarantee claim and no DOM use",
    !/100\s*%/.test(src) && !/guarantee/i.test(src)
    && !/document\.|window\./.test(src));
}

console.log(`\n== Nadi verify: ${pass} passed, ${fail} failed ==`);
process.exit(fail ? 1 : 0);
