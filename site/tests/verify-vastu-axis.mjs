// KundliVed — Vastu + Rahu-Ketu axis / nakshatra-deep verification.
// Golden chart via createKundliEngine (positions verified in verify.mjs);
// every derived result is recomputed here with independent brute-force
// code, plus hand-checkable facts and synthetic charts/houses.
import { createKundliEngine, norm360, SIGNS, NAKSHATRAS, VIM_ORDER } from "../js/kundli.js";
import {
  DIRECTIONS, directionOf, normalizeZone, VASTU_RULES, evaluateVastu, SOURCES as VASTU_SOURCES,
} from "../js/vastu.js";
import {
  rahuKetuAxis, nakshatraDeep, taraFromMoon, gandantaOf,
  TARA_NAMES, SIGN_LORDS, SOURCES as AXIS_SOURCES,
} from "../js/axis-nakshatra.js";

let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => { if (cond) { pass++; console.log("PASS", name); } else { fail++; console.log("FAIL", name, extra); } };
const throws = (fn) => { try { fn(); return false; } catch { return true; } };
const engine = await createKundliEngine();
const GOLDEN = { year: 1996, month: 5, day: 29, hour: 16, minute: 59, tzOffsetMinutes: 330, lat: 29.1492, lon: 75.7217 };
const chart = engine.computeChart(GOLDEN);
const graha = (n) => chart.grahas.find((g) => g.name === n);

/* ---- Vastu: direction math (independent sector recomputation) ---- */
{
  ok("V directions: 16 zones, centres 22.5 apart from north",
    DIRECTIONS.length === 16 && DIRECTIONS.every((d, i) => d.centreDeg === i * 22.5));
  let allOk = true;
  for (let deg = -720; deg <= 720; deg += 3.7) {
    // brute force: nearest centre on the circle, ties to the clockwise zone
    const n = ((deg % 360) + 360) % 360;
    let best = null;
    for (const d of DIRECTIONS) {
      const raw = Math.abs(n - d.centreDeg);
      const dist = Math.min(raw, 360 - raw);
      if (!best || dist < best.dist - 1e-9) best = { code: d.code, dist };
    }
    const got = directionOf(deg);
    if (got.code !== best.code && Math.abs(Math.abs(got.offsetFromCentre) - 11.25) > 1e-9) allOk = false;
    if (Math.abs(got.offsetFromCentre) > 11.25 + 1e-9) allOk = false;
  }
  ok("V directionOf: matches nearest-centre brute force over -720..720", allOk);
  ok("V directionOf: hand facts (0=N, 11.25=NNE boundary, 45=NE, 359=N, -45=NW, 540=S)",
    directionOf(0).code === "N" && directionOf(11.24).code === "N" &&
    directionOf(11.25).code === "NNE" && directionOf(45).code === "NE" &&
    directionOf(359).code === "N" && directionOf(-45).code === "NW" &&
    directionOf(540).code === "S");
  ok("V directionOf: rejects non-finite input",
    throws(() => directionOf(NaN)) && throws(() => directionOf("SE")) && throws(() => directionOf(Infinity)));
  ok("V normalizeZone: codes, names, centre and degrees agree",
    normalizeZone("se") === "SE" && normalizeZone("South-East") === "SE" &&
    normalizeZone("southeast") === "SE" && normalizeZone("centre") === "C" &&
    normalizeZone(135) === "SE" && throws(() => normalizeZone("upstairs")));
}

/* ---- Vastu: rule table honesty + sample house verdicts ---- */
{
  ok("V rules: every rule has favourable/avoid/reason/source, zones valid, no overlap",
    VASTU_RULES.every((r) =>
      r.favourable.length > 0 && r.avoid.length > 0 && r.reason.length > 20 &&
      typeof r.source === "string" && r.source.length > 20 &&
      [...r.favourable, ...r.avoid].every((z) => z === "C" || DIRECTIONS.some((d) => d.code === z)) &&
      !r.favourable.some((z) => r.avoid.includes(z))));
  ok("V rules: task rooms all present",
    ["kitchen", "masterBedroom", "pooja", "toilet", "entrance", "livingRoom",
     "study", "cashLocker", "water", "heavyStorage"]
      .every((room) => VASTU_RULES.some((r) => r.room === room)));
  const kitchen = VASTU_RULES.find((r) => r.room === "kitchen");
  ok("V rules: kitchen SE/Agni, master SW, pooja NE, toilet NW/W, cash N, water NE, heavy SW",
    kitchen.favourable.includes("SE") && kitchen.element.includes("Agni") &&
    VASTU_RULES.find((r) => r.room === "masterBedroom").favourable.includes("SW") &&
    VASTU_RULES.find((r) => r.room === "pooja").favourable.includes("NE") &&
    VASTU_RULES.find((r) => r.room === "toilet").favourable.includes("NW") &&
    VASTU_RULES.find((r) => r.room === "toilet").favourable.includes("W") &&
    VASTU_RULES.find((r) => r.room === "cashLocker").favourable.includes("N") &&
    VASTU_RULES.find((r) => r.room === "water").favourable.includes("NE") &&
    VASTU_RULES.find((r) => r.room === "heavyStorage").favourable.includes("SW"));
  ok("V rules: no rule fakes a verse citation; modern placements labelled modern",
    VASTU_RULES.every((r) => !/verse\s+\d|sloka\s+\d|ch\.\s*\d+\.\d+/i.test(r.source)) &&
    VASTU_RULES.every((r) => /modern convention/i.test(r.source)) &&
    VASTU_RULES.some((r) => r.sourceKind === "modern-convention") &&
    VASTU_RULES.some((r) => r.sourceKind === "classical-theme"));
  ok("V rules: suggestions never advise demolition/construction/purchase",
    VASTU_RULES.every((r) => !/demolish|knock down|rebuild|buy|purchase|product/i.test(r.suggestion)));

  const house = evaluateVastu({
    facing: "E",
    entrancePada: 5,
    rooms: {
      kitchen: "SE", pooja: "NE", masterBedroom: "SW", toilet: "NE",
      study: "W", cashLocker: "N", water: "SW", livingRoom: "E",
      entrance: "S", heavyStorage: "centre",
    },
  });
  const verdict = Object.fromEntries(house.results.map((r) => [r.room, r.verdict]));
  ok("V sample house: verdicts match the rule table by hand",
    verdict.kitchen === "aligned" && verdict.pooja === "aligned" &&
    verdict.masterBedroom === "aligned" && verdict.toilet === "against" &&
    verdict.study === "aligned" && verdict.cashLocker === "aligned" &&
    verdict.water === "against" && verdict.livingRoom === "aligned" &&
    verdict.entrance === "neutral" && verdict.heavyStorage === "against",
    JSON.stringify(verdict));
  ok("V sample house: counts add up (6 aligned / 1 neutral / 3 against)",
    house.counts.aligned === 6 && house.counts.neutral === 1 && house.counts.against === 3 &&
    house.results.length === 10);
  ok("V sample house: every result carries source + suggestion; facing/pada recorded",
    house.results.every((r) => r.source && r.suggestion && r.zoneName) &&
    house.facing.code === "E" && house.entrancePada === 5);
  ok("V evaluateVastu: NO score field anywhere in the output",
    !/"score"|score\s*:/i.test(JSON.stringify(house)));
  ok("V evaluateVastu: aliases + degree zones resolve (living, safe, 45deg pooja)",
    evaluateVastu({ rooms: { living: "north", safe: 0, pooja: 45 } })
      .results.every((r) => r.verdict === "aligned"));
  ok("V evaluateVastu: invalid inputs throw (empty rooms, unknown room/zone, dup alias, bad pada, centre facing)",
    throws(() => evaluateVastu({ rooms: {} })) &&
    throws(() => evaluateVastu({ rooms: { garage: "N" } })) &&
    throws(() => evaluateVastu({ rooms: { kitchen: "up" } })) &&
    throws(() => evaluateVastu({ rooms: { livingRoom: "N", living: "E" } })) &&
    throws(() => evaluateVastu({ rooms: { kitchen: "SE" }, entrancePada: 10 })) &&
    throws(() => evaluateVastu({ facing: "centre", rooms: { kitchen: "SE" } })) &&
    throws(() => evaluateVastu(null)));
  ok("V SOURCES exported and name the classical texts + modern labelling",
    VASTU_SOURCES.some((s) => s.includes("Brihat Samhita")) &&
    VASTU_SOURCES.some((s) => s.includes("Mayamata")) &&
    VASTU_SOURCES.some((s) => /modern convention/i.test(s)));
}

/* ---- Rahu-Ketu axis: golden chart, independently recomputed ---- */
{
  const ax = rahuKetuAxis(chart);
  const rahu = graha("Rahu"), ketu = graha("Ketu");
  ok("A golden axis is 12-6 (Rahu Virgo H12, Ketu Pisces H6)",
    ax.axis === "12-6" && ax.rahu.signName === "Virgo" && ax.ketu.signName === "Pisces" &&
    ax.rahu.house === 12 && ax.ketu.house === 6, ax.axis);
  ok("A axis opposite: sign diff 6, house diff 6, longitude diff 180",
    ax.oppositeCheck.signDifference === 6 && ax.oppositeCheck.houseDifference === 6 &&
    Math.abs(ax.oppositeCheck.longitudeDifference - 180) < 1e-9 &&
    Math.abs(norm360(ketu.abs - rahu.abs) - 180) < 1e-9);
  ok("A houses recomputed whole-sign from lagna sign match engine houses",
    ax.rahu.house === rahu.house && ax.ketu.house === ketu.house &&
    ax.rahu.house === ((rahu.sign - chart.lagna.sign + 12) % 12) + 1);
  ok("A dispositors: Rahu->Mercury in Aries H7, Ketu->Jupiter in Sagittarius H3",
    ax.rahu.dispositor.name === "Mercury" && ax.rahu.dispositor.signName === "Aries" &&
    ax.rahu.dispositor.house === 7 &&
    ax.ketu.dispositor.name === "Jupiter" && ax.ketu.dispositor.signName === "Sagittarius" &&
    ax.ketu.dispositor.house === 3);
  const conjBF = (node) => chart.grahas
    .filter((g) => g.name !== node && g.sign === graha(node).sign).map((g) => g.name).sort();
  ok("A conjunctions match brute force (Rahu+Moon in Virgo, Ketu+Saturn in Pisces)",
    JSON.stringify(ax.rahu.conjunctions.map((c) => c.name).sort()) === JSON.stringify(conjBF("Rahu")) &&
    JSON.stringify(ax.ketu.conjunctions.map((c) => c.name).sort()) === JSON.stringify(conjBF("Ketu")) &&
    conjBF("Rahu").includes("Moon") && conjBF("Ketu").includes("Saturn"));
  ok("A nakshatras: Rahu Hasta p4 (Moon), Ketu Revati p2 (Mercury)",
    ax.rahu.nakshatra.name === "Hasta" && ax.rahu.nakshatra.pada === 4 && ax.rahu.nakshatra.lord === "Moon" &&
    ax.ketu.nakshatra.name === "Revati" && ax.ketu.nakshatra.pada === 2 && ax.ketu.nakshatra.lord === "Mercury");
  const interp = JSON.stringify(ax.interpretation);
  ok("A interpretation: tradition/modern labelled, modern line says so, no Kaal Sarp / fear words",
    ax.interpretation.tradition.length >= 2 && ax.interpretation.modern.length >= 1 &&
    /modern/i.test(ax.interpretation.modern[0]) &&
    !/kaal sarp|kala sarpa|curse|doom|dosh/i.test(interp));
  ok("A notes state Kaal Sarp not computed + no classical 12-types system",
    ax.notes.some((n) => /Kaal Sarp is not computed/.test(n)) &&
    ax.notes.some((n) => /no named classical/.test(n)));

  // Synthetic 1-7 axis: Lagna Aries, Rahu in Aries, Ketu in Libra.
  const synth = {
    lagna: { abs: 10 },
    grahas: [
      { name: "Sun", abs: 100 }, { name: "Moon", abs: 200 }, { name: "Mars", abs: 15 },
      { name: "Mercury", abs: 80 }, { name: "Jupiter", abs: 250 }, { name: "Venus", abs: 190 },
      { name: "Saturn", abs: 300 }, { name: "Rahu", abs: 20 }, { name: "Ketu", abs: 200 },
    ],
  };
  const ax17 = rahuKetuAxis(synth);
  ok("A synthetic axis 1-7 with Rahu conjunct Mars + Lagna, Ketu conjunct Moon/Venus",
    ax17.axis === "1-7" && ax17.rahu.withLagna === true &&
    ax17.rahu.conjunctions.map((c) => c.name).join() === "Mars" &&
    ax17.ketu.conjunctions.map((c) => c.name).sort().join() === "Moon,Venus" &&
    ax17.rahu.dispositor.name === "Mars" && ax17.ketu.dispositor.name === "Venus");
  ok("A invalid charts throw (missing node, missing lagna abs)",
    throws(() => rahuKetuAxis({ lagna: { abs: 0 }, grahas: [{ name: "Rahu", abs: 0 }] })) &&
    throws(() => rahuKetuAxis({ lagna: {}, grahas: chart.grahas })));
}

/* ---- Nakshatra deep: golden rows vs independent arithmetic ---- */
{
  const deep = nakshatraDeep(chart);
  ok("N rows: Lagna + 9 grahas", deep.rows.length === 10 && deep.rows[0].name === "Lagna");
  let allOk = true;
  const points = [{ name: "Lagna", abs: chart.lagna.abs }, ...chart.grahas];
  for (const row of deep.rows) {
    const abs = norm360(points.find((p) => p.name === row.name).abs);
    const idx = Math.floor(abs / (360 / 27));
    const pada = Math.floor((abs - idx * (360 / 27)) / (360 / 108)) + 1;
    // independent navamsa: movable/fixed/dual start rule restated
    const sign = Math.floor(abs / 30), part = Math.floor((abs % 30) / (30 / 9));
    const start = sign % 3 === 0 ? sign : sign % 3 === 1 ? (sign + 8) % 12 : (sign + 4) % 12;
    if (row.nakshatra.index !== idx || row.nakshatra.name !== NAKSHATRAS[idx] ||
        row.nakshatra.pada !== pada || row.nakshatra.lord !== VIM_ORDER[idx % 9] ||
        row.nakshatra.padaNavamsaSign !== (start + part) % 12 ||
        row.nakshatra.padaNavamsaSignName !== SIGNS[(start + part) % 12] ||
        row.vimshottari.lord !== VIM_ORDER[idx % 9] ||
        row.sign !== sign || row.house !== ((sign - chart.lagna.sign + 12) % 12) + 1) allOk = false;
  }
  ok("N every row matches independent nakshatra/pada/navamsa/lord/house arithmetic", allOk);
  const moonRow = deep.rows.find((r) => r.name === "Moon");
  ok("N golden Moon: Chitra pada 2, lord Mars, navamsa Virgo, Janma tara",
    moonRow.nakshatra.name === "Chitra" && moonRow.nakshatra.pada === 2 &&
    moonRow.nakshatra.lord === "Mars" && moonRow.nakshatra.padaNavamsaSignName === "Virgo" &&
    moonRow.taraFromMoon.name === "Janma" && moonRow.taraFromMoon.count === 1 &&
    deep.moonNakshatra.name === "Chitra");
  const lagnaRow = deep.rows[0];
  ok("N golden Lagna: Swati pada 3, lord Rahu, Sampat tara (count 2 from Chitra)",
    lagnaRow.nakshatra.name === "Swati" && lagnaRow.nakshatra.pada === 3 &&
    lagnaRow.nakshatra.lord === "Rahu" && lagnaRow.taraFromMoon.name === "Sampat" &&
    lagnaRow.taraFromMoon.count === 2);
  ok("N pada-navamsa hand facts via synthetic longitudes (0deg Aries->Aries, Ashwini p2->Taurus, Revati p4->Pisces)",
    (() => {
      const mk = (abs) => nakshatraDeep({
        lagna: { abs: 0 },
        grahas: [{ name: "Moon", abs }, { name: "Sun", abs: 90 }],
      }).rows.find((r) => r.name === "Moon");
      const a = mk(0.5), b = mk(4), c = mk(359);
      return a.nakshatra.name === "Ashwini" && a.nakshatra.pada === 1 && a.nakshatra.padaNavamsaSignName === "Aries" &&
        b.nakshatra.pada === 2 && b.nakshatra.padaNavamsaSignName === "Taurus" &&
        c.nakshatra.name === "Revati" && c.nakshatra.pada === 4 && c.nakshatra.padaNavamsaSignName === "Pisces";
    })());
  ok("N Sarvatobhadra honestly not implemented; 12H->12C no-source note present",
    deep.sarvatobhadra.implemented === false &&
    /not computed/.test(deep.sarvatobhadra.note) &&
    deep.notes.some((n) => /No source was found for a nakshatra '12H -> 12C'/.test(n)));
  ok("N invalid chart throws (no Moon)",
    throws(() => nakshatraDeep({ lagna: { abs: 0 }, grahas: [{ name: "Sun", abs: 0 }] })));
}

/* ---- Tara cycle: full 27-count independent check ---- */
{
  let allOk = true;
  for (let moon = 0; moon < 27; moon++) {
    for (let nak = 0; nak < 27; nak++) {
      const t = taraFromMoon(moon, nak);
      const count = ((nak - moon) % 27 + 27) % 27 + 1;
      if (t.count !== count || t.taraNumber !== ((count - 1) % 9) + 1 ||
          t.name !== TARA_NAMES[t.taraNumber - 1]) allOk = false;
      // +9 nakshatras = same tara (the 9-cycle repeats 3x over 27)
      if (taraFromMoon(moon, (nak + 9) % 27).taraNumber !== t.taraNumber) allOk = false;
    }
  }
  ok("N tara: all 27x27 counts + 9-cycle repetition match independent formula", allOk);
  ok("N tara names in classical order, Moon's own star is Janma",
    TARA_NAMES.join(",") === "Janma,Sampat,Vipat,Kshema,Pratyari,Sadhaka,Vadha,Mitra,Parama Mitra" &&
    taraFromMoon(13, 13).name === "Janma" && taraFromMoon(13, 14).name === "Sampat" &&
    taraFromMoon(13, 12).name === "Parama Mitra");
  ok("N tara rejects out-of-range indices",
    throws(() => taraFromMoon(27, 0)) && throws(() => taraFromMoon(0, -1)) && throws(() => taraFromMoon(0.5, 0)));
}

/* ---- Gandanta: junction arithmetic ---- */
{
  ok("N gandanta flags within 3deg20 of 0/120/240 junctions, both sides",
    [359, 1, 119, 121, 239, 241, 0, 120, 240, 356.7, 3.3].every((a) => gandantaOf(a).flag));
  ok("N gandanta clear away from junctions (10, 100, 200, 356.5, 3.4)",
    [10, 100, 200, 356.5, 3.4].every((a) => !gandantaOf(a).flag));
  ok("N gandanta junction labels + side + distance",
    gandantaOf(359).junction.includes("Revati") && gandantaOf(359).side.includes("water") &&
    gandantaOf(1).side.includes("fire") && Math.abs(gandantaOf(359).distanceDeg - 1) < 1e-9 &&
    gandantaOf(119).junction.includes("Ashlesha") && gandantaOf(241).junction.includes("Jyeshtha"));
  const deep = nakshatraDeep(chart);
  ok("N golden chart gandanta points list matches row flags",
    JSON.stringify(deep.gandantaPoints) ===
    JSON.stringify(deep.rows.filter((r) => r.gandanta.flag).map((r) => r.name)));
  ok("A/N SOURCES exported, sign lords classical, sources carry the honesty labels",
    SIGN_LORDS.join(",") === "Mars,Venus,Mercury,Moon,Sun,Mercury,Venus,Mars,Jupiter,Saturn,Saturn,Jupiter" &&
    AXIS_SOURCES.some((s) => s.includes("Phaladeepika")) &&
    AXIS_SOURCES.some((s) => /No source found/.test(s)) &&
    AXIS_SOURCES.some((s) => /modern synthesis/.test(s)));
}

console.log(`\n== Vastu + Axis/Nakshatra verify: ${pass} passed, ${fail} failed ==`);
process.exit(fail ? 1 : 0);
