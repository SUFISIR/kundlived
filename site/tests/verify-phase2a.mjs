// Phase 2A verification: functional nature, conditional dashas,
// double-transit windows, gochar vedha + kakshya.
// Oracles: the rules as read in the 2026-12-24 research report
// (Top-10 #1/#3/#4/#5) encoded as literals below, lordship
// arithmetic over all 12 lagnas, and a real-engine chart for shape
// compatibility with kundli.js / advanced.js (prastara).
import { createKundliEngine } from "../js/kundli.js";
import { computeAdvanced } from "../js/advanced.js";
import {
  SOURCES, VEDHA_TABLE, VEDHA_EXEMPTIONS, KAKSHYA_LORDS,
  functionalNature, conditionalDashas, conditionalAntardashas,
  doubleTransitWindows, gocharVedha, kakshyaBindu, binduGrade, horaLord,
} from "../js/phase2a.js";

let pass = 0, fail = 0; const failures = [];
const check = (name, cond, extra = "") => { if (cond) pass++; else { fail++; failures.push(name + " " + extra); } };
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const near = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;

/* ---------------- 1. Functional nature, all 12 lagnas ------------- */
// Yogakaraka exists for exactly six lagnas (report Top-10 #1).
const EXPECTED_YOGAKARAKA = {
  0: [], 1: ["Saturn"], 2: [], 3: ["Mars"], 4: ["Mars"], 5: [],
  6: ["Saturn"], 7: [], 8: [], 9: ["Venus"], 10: ["Venus"], 11: [],
};
const BADHAKA_HOUSE = [11, 9, 7, 11, 9, 7, 11, 9, 7, 11, 9, 7]; // movable/fixed/dual
for (let lagna = 0; lagna < 12; lagna++) {
  const fn = functionalNature(lagna);
  check(`lagna ${lagna} yogakarakas`, eq(fn.yogakarakas, EXPECTED_YOGAKARAKA[lagna]), JSON.stringify(fn.yogakarakas));
  check(`lagna ${lagna} badhaka house`, fn.badhakaHouse === BADHAKA_HOUSE[lagna]);
  check(`lagna ${lagna} badhaka lord flagged`,
    fn.grahas.find((g) => g.name === fn.badhakaLord).flags.badhaka);
  // Maraka lords are exactly the 2nd/7th lords, each flagged.
  check(`lagna ${lagna} maraka flags`,
    fn.grahas.filter((g) => g.flags.maraka).every((g) => fn.marakaLords.includes(g.name)) &&
    fn.marakaLords.every((n) => fn.grahas.find((g) => g.name === n).flags.maraka));
  // Every house 1-12 is owned by exactly one of Sun..Saturn.
  const owned = fn.grahas.flatMap((g) => g.houses).sort((a, b) => a - b);
  check(`lagna ${lagna} lordships cover 1-12`, eq(owned, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]));
  // Nodes never classified from lagna alone.
  check(`lagna ${lagna} nodes placement-dependent`,
    fn.grahas.filter((g) => g.name === "Rahu" || g.name === "Ketu")
      .every((g) => g.class === "placement-dependent" && g.score === null));
  check(`lagna ${lagna} reasons present`, fn.grahas.every((g) => g.reasons.length > 0));
}

// Libra spot-check (the task's golden lagna).
{
  const fn = functionalNature(6);
  const g = (n) => fn.grahas.find((x) => x.name === n);
  check("Libra Saturn yogakaraka 4+5", g("Saturn").class === "yogakaraka" && eq(g("Saturn").houses, [4, 5]));
  check("Libra Mercury benefic 9+12", g("Mercury").class === "benefic" && eq(g("Mercury").houses, [9, 12]));
  check("Libra Venus benefic 1+8 (lagna-lord exception)",
    g("Venus").class === "benefic" && eq(g("Venus").houses, [1, 8]) &&
    g("Venus").reasons.some((r) => r.includes("excepted")));
  check("Libra Jupiter malefic 3+6", g("Jupiter").class === "malefic" && eq(g("Jupiter").houses, [3, 6]));
  check("Libra Mars maraka 2+7", g("Mars").flags.maraka && eq(g("Mars").houses, [2, 7]));
  check("Libra Sun malefic 11 + badhaka", g("Sun").class === "malefic" && g("Sun").flags.badhaka && fn.badhakaLord === "Sun");
  check("Libra Moon kendradhipati malefic 10",
    g("Moon").class === "malefic" && g("Moon").flags.kendradhipati && eq(g("Moon").houses, [10]));
  check("Libra maraka lord Mars only (2nd Scorpio + 7th Aries)", eq(fn.marakaLords, ["Mars"]));
}
// A few consensus cross-checks the weighting must not break.
{
  const cls = (lagna, n) => functionalNature(lagna).grahas.find((g) => g.name === n).class;
  check("Aries Sun/Jupiter benefic", cls(0, "Sun") === "benefic" && cls(0, "Jupiter") === "benefic");
  check("Aries Saturn malefic 10+11", cls(0, "Saturn") === "malefic");
  check("Cancer Jupiter benefic 6+9", cls(3, "Jupiter") === "benefic");
  check("Capricorn Mercury benefic 6+9", cls(9, "Mercury") === "benefic");
  check("Virgo Jupiter malefic 4+7", cls(5, "Jupiter") === "malefic");
  check("Gemini Jupiter malefic 7+10", cls(2, "Jupiter") === "malefic");
  check("Scorpio Moon benefic 9", cls(7, "Moon") === "benefic");
  let threw = false; try { functionalNature(12); } catch { threw = true; }
  check("functionalNature rejects lagna 12", threw);
}

/* ---------------- 2. Conditional dashas --------------------------- */
const sys = (res, id) => res.systems.find((s) => s.id === id);
const plain = (over) => ({
  lagnaSign: 0, lagnaAbs: 1, paksha: "Shukla", isDaytime: true,
  grahas: {
    Sun: { sign: 0, abs: 10 }, Moon: { sign: 3, abs: 95 }, Mars: { sign: 6, abs: 190 },
    Mercury: { sign: 0, abs: 20 }, Jupiter: { sign: 8, abs: 250 },
    Venus: { sign: 1, abs: 40 }, Saturn: { sign: 9, abs: 280 },
  },
  ...over,
});

// Hora rule: odd sign first half Sun, even sign first half Moon.
check("hora Aries 5 = Sun", horaLord(5) === "Sun");
check("hora Aries 20 = Moon", horaLord(20) === "Moon");
check("hora Taurus 35 = Moon", horaLord(35) === "Moon");
check("hora Taurus 50 = Sun", horaLord(50) === "Sun");

// Base chart: Aries lagna 1deg (Sun hora, navamsa Aries), Shukla, day, Moon in
// Pushya (95deg), Mars in Libra (7th), Saturn in Capricorn (10th),
// Sun in Aries (lagna).
{
  const res = conditionalDashas(plain(), 95);
  check("8 systems, Ashtottari excluded", res.systems.length === 8 && res.excluded.name === "Ashtottari");
  check("birth nakshatra Pushya", res.birthNakshatra.name === "Pushya");

  const sh = sys(res, "shodashottari");
  check("Shodashottari met (Sun hora + Shukla)", sh.condition.status === "met", sh.condition.reason);
  check("Shodashottari total 116", sh.totalYears === 116 && sh.periodLengthsSum === 116);
  check("Shodashottari starts Sun from Pushya", sh.seed.startingLord === "Sun" && sh.seed.count === 1);
  check("Shodashottari sequence", eq(sh.sequence.map((s) => [s.lord, s.years]),
    [["Sun", 11], ["Mars", 12], ["Jupiter", 13], ["Saturn", 14], ["Ketu", 15], ["Moon", 16], ["Mercury", 17], ["Venus", 18]]));
  const frac = (95 - 7 * (360 / 27)) / (360 / 27);
  check("Shodashottari balance", near(sh.balanceYears, (1 - frac) * 11), `${sh.balanceYears}`);
  const ads = conditionalAntardashas(sh);
  check("Shodashottari antardashas sum to MD", near(ads.reduce((a, x) => a + x.years, 0), 11));
  check("antardasha starts with MD lord", ads[0].lord === "Sun" && near(ads[0].years, 11 * 11 / 116));

  const dw = sys(res, "dwadashottari");
  check("Dwadashottari total 112", dw.totalYears === 112 && dw.periodLengthsSum === 112);
  check("Dwadashottari not-met (lagna navamsa Aries)", dw.condition.status === "not-met", dw.condition.reason);

  const pa = sys(res, "panchottari");
  check("Panchottari not-met (not Cancer) + data-pending",
    pa.condition.status === "not-met" && pa.sequence === null && pa.dataPending.length > 0);
  check("Panchottari total 105, seed Anuradha/7", pa.totalYears === 105 && pa.seed.divisor === 7);

  const sb = sys(res, "shatabdika");
  check("Shatabdika met (Aries vargottama)", sb.condition.status === "met", sb.condition.reason);
  check("Shatabdika lengths sum 100, lords pending",
    sb.periodLengthsSum === 100 && sb.sequence === null && sb.dataPending.includes("lord sequence"));
  check("Shatabdika balance from starting length", sb.balanceYears != null && sb.balanceYears <= 30);

  const ch = sys(res, "chaturashiti-sama");
  check("Chaturashiti met (Saturn 10th lord in 10th)", ch.condition.status === "met", ch.condition.reason);
  check("Chaturashiti 7x12=84", ch.periodLengthsSum === 84 && ch.periodLengths.every((y) => y === 12));

  const dv = sys(res, "dvisaptati-sama");
  check("Dvisaptati met (Mars lagna lord in 7th)", dv.condition.status === "met", dv.condition.reason);
  check("Dvisaptati 8x9=72", dv.periodLengthsSum === 72);

  const shy = sys(res, "shashtihayani");
  check("Shashtihayani met (Sun in lagna)", shy.condition.status === "met", shy.condition.reason);
  check("Shashtihayani balance/sequence pending, not invented",
    shy.balanceYears === null && shy.sequence === null && shy.seed === null &&
    shy.notes.some((n) => n.includes("Abhijit")));

  const st = sys(res, "shat-trimshat-sama");
  check("Shat-trimshat met (day + Sun hora)", st.condition.status === "met", st.condition.reason);
  check("Shat-trimshat lengths 1-8 sum 36", st.periodLengthsSum === 36 && eq(st.periodLengths, [1, 2, 3, 4, 5, 6, 7, 8]));

  // Every system's stated lengths sum to its total.
  for (const s of res.systems) {
    if (s.periodLengths) check(`${s.id} lengths sum to total`, s.periodLengthsSum === s.totalYears);
  }
}
// Variants: Krishna + Moon hora; Venus navamsa; Cancer lagna;
// unknown day/night; Revati Moon seed.
{
  const krishna = conditionalDashas(plain({ lagnaAbs: 20, paksha: "Krishna" }), 95);
  check("Shodashottari met (Moon hora + Krishna)", sys(krishna, "shodashottari").condition.status === "met");
  const wrong = conditionalDashas(plain({ lagnaAbs: 20, paksha: "Shukla" }), 95);
  check("Shodashottari not-met (Moon hora + Shukla)", sys(wrong, "shodashottari").condition.status === "not-met");

  const venusAmsa = conditionalDashas(plain({ lagnaAbs: 5 }), 355); // navamsa Taurus; Moon Revati
  const dw = sys(venusAmsa, "dwadashottari");
  check("Dwadashottari met (Venus navamsa)", dw.condition.status === "met", dw.condition.reason);
  check("Dwadashottari Revati Moon starts Sun (reverse count 1)",
    dw.seed.count === 1 && dw.seed.startingLord === "Sun");

  const cancer = conditionalDashas(plain({ lagnaSign: 3, lagnaAbs: 95 }), 95);
  check("Panchottari Cancer = uncertain (arka-amsha)",
    sys(cancer, "panchottari").condition.status === "uncertain");

  const noDay = conditionalDashas(plain({ isDaytime: undefined }), 95);
  check("Shat-trimshat unknown without day/night flag",
    sys(noDay, "shat-trimshat-sama").condition.status === "unknown");
  const night = conditionalDashas(plain({ lagnaAbs: 20, isDaytime: false }), 95);
  check("Shat-trimshat met (night + Moon hora)",
    sys(night, "shat-trimshat-sama").condition.status === "met");
}

/* ---------------- 3. Double transit ------------------------------- */
{
  // Aries lagna, target 7th = Libra. Jupiter occupies Libra [0,100];
  // Saturn in Aries aspects Libra (7th) [50,150] -> window [50,100].
  const res = doubleTransitWindows({
    lagnaSign: 0, targetHouses: [7],
    jupiterIngress: [{ sign: 6, start: 0, end: 100 }],
    saturnIngress: [{ sign: 0, start: 50, end: 150 }],
    dashaPeriods: [{ lord: "Venus", start: 40, end: 120, houses: [7] }],
  });
  check("double transit one window", res.windows.length === 1, JSON.stringify(res.windows));
  const w = res.windows[0];
  check("window bounds 50-100", w && w.start === 50 && w.end === 100 && w.duration === 50);
  check("window modes", w.contributors[0].jupiter.mode === "occupies" &&
    w.contributors[0].saturn.mode.startsWith("aspects (7th"));
  check("window dasha-connected", eq(w.dashaConnected, ["Venus"]) &&
    w.classification.includes("dasha-connected"));
  check("labelled modern Rao school", res.label.includes("K.N. Rao") && res.label.includes("20th century"));

  // Jupiter aspect-only: Gemini aspects Libra by 5th; Saturn occupies.
  const res2 = doubleTransitWindows({
    targets: [{ label: "7th lord sign", sign: 6, house: 7 }],
    jupiterIngress: [{ sign: 2, start: 0, end: 80 }],
    saturnIngress: [{ sign: 6, start: 20, end: 60 }],
  });
  check("aspect/occupy window 20-60, transit-only classification",
    res2.windows.length === 1 && res2.windows[0].start === 20 && res2.windows[0].end === 60 &&
    res2.windows[0].classification.includes("not sufficient"));

  // No overlap in time -> no window; wrong signs -> no window.
  const none = doubleTransitWindows({
    lagnaSign: 0, targetHouses: [7],
    jupiterIngress: [{ sign: 6, start: 0, end: 10 }],
    saturnIngress: [{ sign: 0, start: 20, end: 30 }],
  });
  check("disjoint intervals give no window", none.windows.length === 0);
  const wrongSign = doubleTransitWindows({
    lagnaSign: 0, targetHouses: [7],
    jupiterIngress: [{ sign: 0, start: 0, end: 100 }], // Aries: 7th aspect hits Libra! use Taurus instead
    saturnIngress: [{ sign: 1, start: 0, end: 100 }],  // Taurus: 3/7/10 -> Cancer/Scorpio/Aquarius, not Libra
  });
  check("Jupiter 7th-aspect alone (Saturn inactive) gives no window", wrongSign.windows.length === 0);
}

/* ---------------- 4. Vedha + kakshya ------------------------------ */
// Favourable houses exactly as the report lists them.
const FAVOURABLE = {
  Sun: [3, 6, 10, 11], Moon: [1, 3, 6, 7, 10, 11], Mars: [3, 6, 11],
  Mercury: [2, 4, 6, 8, 10, 11], Jupiter: [2, 5, 7, 9, 11],
  Venus: [1, 2, 3, 4, 5, 8, 9, 11, 12], Saturn: [3, 6, 11],
  Rahu: [3, 6, 10, 11], Ketu: [3, 6, 10, 11],
};
for (const [graha, houses] of Object.entries(FAVOURABLE)) {
  check(`${graha} favourable houses`, eq(Object.keys(VEDHA_TABLE[graha]).map(Number), houses));
  // Vedha mapping is injective: no two favourable houses share one
  // vedha house, and no house is its own vedha.
  const vedhas = Object.values(VEDHA_TABLE[graha]);
  check(`${graha} vedha pairs injective, none self-vedha`,
    new Set(vedhas).size === vedhas.length &&
    Object.entries(VEDHA_TABLE[graha]).every(([h, v]) => Number(h) !== v));
  for (const h of houses) {
    const r = gocharVedha(graha, h);
    check(`${graha} ${h} favourable, vedha ${VEDHA_TABLE[graha][h]}`,
      r.favourable && r.vedhaHouse === VEDHA_TABLE[graha][h]);
  }
}
// Exemption pairs are symmetric.
for (const [a, b] of VEDHA_EXEMPTIONS) {
  check(`exemption ${a}<->${b} symmetric`,
    gocharVedha(a, FAVOURABLE[a][0]).exemptObstructors.includes(b) &&
    gocharVedha(b, FAVOURABLE[b][0]).exemptObstructors.includes(a));
}
{
  const v = gocharVedha("Venus", 11);
  check("Venus 11 vedha 3 primary, dispute declared",
    v.vedhaHouse === 3 && v.disputes.some((d) => d.includes("11->6")));
  const unfav = gocharVedha("Jupiter", 1);
  check("Jupiter 1 not favourable, no vedha", !unfav.favourable && unfav.vedhaHouse === null);
  check("nodes tabled as Sun", eq(VEDHA_TABLE.Rahu, VEDHA_TABLE.Sun) &&
    gocharVedha("Rahu", 3).disputes.length === 1);
}
{
  check("kakshya lords order", eq(KAKSHYA_LORDS,
    ["Saturn", "Jupiter", "Mars", "Sun", "Venus", "Mercury", "Moon", "Lagna"]));
  const k0 = kakshyaBindu({ transitGraha: "Saturn", sign: 9, degree: 0 });
  check("kakshya 1 Saturn at 0deg", k0.kakshya === 1 && k0.kakshyaLord === "Saturn" && eq(k0.kakshyaRangeDeg, [0, 3.75]));
  const k1 = kakshyaBindu({ transitGraha: "Saturn", sign: 9, degree: 3.75 });
  check("kakshya boundary 3deg45 = Jupiter", k1.kakshya === 2 && k1.kakshyaLord === "Jupiter");
  const k7 = kakshyaBindu({ transitGraha: "Saturn", transitAbs: 9 * 30 + 29.9 });
  check("kakshya 8 Lagna at 29.9deg", k7.kakshya === 8 && k7.kakshyaLord === "Lagna");
  const lit = kakshyaBindu({ transitGraha: "Saturn", sign: 9, degree: 1, contributorsWithBindu: ["Saturn", "Moon"] });
  check("bindu-lit true", lit.lit === true);
  const unlit = kakshyaBindu({ transitGraha: "Saturn", sign: 9, degree: 1, contributorsWithBindu: ["Moon"] });
  check("bindu-lit false", unlit.lit === false);
  const bavOnly = kakshyaBindu({ transitGraha: "Saturn", sign: 9, degree: 1, bavRow: Array(12).fill(4) });
  check("BAV total alone: lit null + requirement stated",
    bavOnly.lit === null && bavOnly.inputRequirement.includes("prastara") && bavOnly.bavGrade.includes("mixed"));
  check("bindu grades", binduGrade(6).includes("good") && binduGrade(2).includes("poor") &&
    binduGrade(32, "SAV").includes("strong") && binduGrade(20, "SAV").includes("weak"));
}

/* ---------------- 5. Real-engine golden chart --------------------- */
{
  const engine = await createKundliEngine();
  const chart = engine.computeChart({
    year: 2000, month: 1, day: 1, hour: 12, minute: 0,
    tzOffsetMinutes: 0, lat: 0, lon: 0,
  });
  const res = conditionalDashas(chart, chart.grahas.find((g) => g.name === "Moon").abs);
  check("engine chart: 8 conditional systems", res.systems.length === 8);
  check("engine chart: paksha derived", ["Shukla", "Krishna"].includes(res.paksha));
  check("engine chart: Shat-trimshat unknown (no day flag invented)",
    sys(res, "shat-trimshat-sama").condition.status === "unknown");
  const fn = functionalNature(chart.lagna.sign);
  check("engine chart: functional nature for its lagna", fn.grahas.length === 9);

  // Kakshya against advanced.js prastara: Saturn transiting its own
  // natal sign at 1deg (Saturn kakshya); lit must match the prastara
  // contributor row, and BAV count must equal the prastara column sum.
  const adv = computeAdvanced(engine, chart);
  const satIdx = 6;
  const satSign = chart.grahas[satIdx].sign;
  const prastara = adv.ashtakavargaDetail.prastara[satIdx];
  const k = kakshyaBindu({
    transitGraha: "Saturn", sign: satSign, degree: 1,
    prastaraForGraha: prastara, bavRow: adv.ashtakavarga.bav[satIdx],
    savRow: adv.ashtakavarga.sav,
  });
  const colSum = prastara.reduce((a, row) => a + row[satSign], 0);
  check("prastara column sum = BAV count", colSum === k.bavCount, `${colSum} vs ${k.bavCount}`);
  check("kakshya lit matches prastara Saturn contributor",
    k.lit === Boolean(prastara[satIdx][satSign]));
  check("SAV count wired", k.savCount === adv.ashtakavarga.sav[satSign]);
}

check("SOURCES exported for all four areas",
  ["functionalNature", "conditionalDashas", "doubleTransit", "gocharVedha", "kakshya"]
    .every((k) => typeof SOURCES[k] === "string" && SOURCES[k].length > 20));

console.log(`verify-phase2a: ${pass} passed, ${fail} failed`);
for (const f of failures) console.log("FAIL:", f);
process.exit(fail ? 1 : 0);
