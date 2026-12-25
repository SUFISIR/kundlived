// KundliVed — Phase 2A: functional nature, conditional dashas,
// double-transit windows, gochar vedha + kakshya.
//
// Pure computation: no DOM, no ephemeris, no imports (deliberately not
// importing kundli.js, which pulls in the WASM ephemeris). Every rule
// below is implemented from the 2026-12-24 deep-read research report
// (research_notes/kundlived-more-solid-works-20261224/report.md,
// Top-10 #1, #3, #4, #5) in our own words, with the convention and
// every unresolved ambiguity declared in the returned data itself.
//
// Honesty rules honoured here:
//   * Functional nature is computed from lordship rules, never copied
//     from one author's per-lagna table; the numeric score is our own
//     transparent weighting of those rules, labelled as such.
//   * Conditional dashas: where the report does not specify a system's
//     lord sequence / period lengths (Panchottari, Shatabdika lords,
//     Chaturashiti lords, Dvisaptati lords, Shashtihayani,
//     Shat-trimshat lords), the field is null and listed in
//     `dataPending` — never filled from memory or another source.
//   * Double transit is a modern (K.N. Rao school, 20th century)
//     technique and is labelled so; output is windows, never dates
//     of events.
//   * Vedha/kakshya declare the disputed Venus pair and the exact
//     input (prastara contributors) a bindu-lit verdict needs.
//
// Birth data never leaves the device: all of this is local computation.

export const SIGNS = [
  "Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra",
  "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces",
];
export const NAKSHATRAS = [
  "Ashwini", "Bharani", "Krittika", "Rohini", "Mrigashira", "Ardra",
  "Punarvasu", "Pushya", "Ashlesha", "Magha", "Purva Phalguni",
  "Uttara Phalguni", "Hasta", "Chitra", "Swati", "Vishakha", "Anuradha",
  "Jyeshtha", "Moola", "Purva Ashadha", "Uttara Ashadha", "Shravana",
  "Dhanishta", "Shatabhisha", "Purva Bhadrapada", "Uttara Bhadrapada",
  "Revati",
];
/** Sign lords, Aries..Pisces (whole-sign Parashari lordship). */
export const SIGN_LORDS = [
  "Mars", "Venus", "Mercury", "Moon", "Sun", "Mercury",
  "Venus", "Mars", "Jupiter", "Saturn", "Saturn", "Jupiter",
];
export const GRAHAS = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn", "Rahu", "Ketu"];

export const SOURCES = {
  functionalNature:
    "Laghu Parashari vv.6-12, 29-39 and BPHS Ch.34, as read in the 2026-12-24 research report (Top-10 #1); modern consensus framing de Fouw & Svoboda, Light on Life (1996) / K.N. Rao school. Rule logic in our own words; no author's table copied.",
  conditionalDashas:
    "BPHS Ch.46 vv.24-43 (Sanskrit read verse-by-verse in the 2026-12-24 research report, Top-10 #3); antardashas proportional per BPHS 51.1-2. Ashtottari (BPHS 46) already exists on site (advanced.js) and is not duplicated here.",
  doubleTransit:
    "K.N. Rao school, 20th century — modern technique, not classical. Rule as read in Rao-school journal worked examples (2026-12-24 research report, Top-10 #4). No origin year is claimed.",
  gocharVedha:
    "Phaladeepika Adh.XXVI vv.1-6 vedha tables (convergent tables read in the 2026-12-24 research report, Top-10 #5), in our own arrangement.",
  kakshya:
    "Jataka Parijata X.33-34 kakshya division (2026-12-24 research report, Top-10 #5); bindu grading thumb rules as reported there (BAV >=4 supportive, JP 5-7 good / 4 mixed / 1-3 poor; SAV average 28, >30 strong, <25 weak — Patel thumb rules, labelled).",
};

const mod12 = (n) => ((n % 12) + 12) % 12;
const norm360 = (x) => ((x % 360) + 360) % 360;
const signName = (s) => SIGNS[mod12(s)];

/* ------------------------------------------------------------------ */
/* 1. Functional nature (Laghu Parashari / BPHS 34)                    */
/* ------------------------------------------------------------------ */

// Natural nature, for the kendradhipati rule only.
const NATURAL_BENEFIC = new Set(["Moon", "Mercury", "Jupiter", "Venus"]);
// Kendradhipati-dosha grading for natural benefics owning a kendra
// (report: Jupiter/Venus > Mercury > Moon). Our weighting, declared.
const KENDRA_DOSHA = { Jupiter: 2, Venus: 2, Mercury: 1.5, Moon: 1 };

/**
 * Functional nature of every graha for a lagna, by lordship rules.
 *
 * Rules implemented (report Top-10 #1):
 *   - trikona lords (1, 5, 9) benefic — lagna lordship weighted +3,
 *     5th/9th +4 so a trikona lord who also owns the 6th/8th stays
 *     benefic-leaning (the usual consensus outcome, e.g. Jupiter for
 *     Cancer, Mercury for Capricorn);
 *   - 3rd/6th/11th lords malefic, increasing (-1/-2/-3);
 *   - kendradhipati dosha: owning a kendra (4, 7, 10) neutralises
 *     natural nature — natural benefics take a graded penalty
 *     (Jupiter/Venus -2, Mercury -1.5, Moon -1 per kendra), natural
 *     malefics take no penalty and no bonus in this convention
 *     (neutralised, not made benefic by kendra lordship alone);
 *   - 2nd/12th lordship neutral (0), takes colour from the other
 *     lordship;
 *   - 8th lord malefic (-2), except Sun/Moon and except when the
 *     same graha is also lagna lord;
 *   - kendra + trikona lordship (one graha owning both a kendra
 *     4/7/10 and a trikona 5/9) = yogakaraka. This rule alone yields
 *     exactly the six classical cases: Taurus Saturn, Cancer Mars,
 *     Leo Mars, Libra Saturn, Capricorn Venus, Aquarius Venus;
 *   - maraka = 2nd/7th lords (classification only — lists differ
 *     between authors, variant declared; no death timing is computed);
 *   - badhaka house by lagna modality: movable 11th, fixed 9th,
 *     dual 7th (Jataka Parijata II.48); its lord is flagged.
 * Rahu/Ketu own no sign here: their functional nature is
 * placement/association dependent (report: yogakaraka by placement),
 * so with lagna alone they are returned unclassified, with the reason.
 *
 * The score is KundliVed's transparent weighting of the rules above,
 * not a classical quantity; per-lagna tables in the literature
 * disagree in mixed cases and BPHS 34 differs from common practice,
 * which is why the reasoning is returned with every graha.
 *
 * @param {number} lagnaSign 0-11 (Aries..Pisces)
 */
export function functionalNature(lagnaSign) {
  if (!Number.isInteger(lagnaSign) || lagnaSign < 0 || lagnaSign > 11) {
    throw new RangeError(`functionalNature: lagnaSign must be an integer 0-11, got ${lagnaSign}`);
  }
  const modality = ["movable", "fixed", "dual"][lagnaSign % 3];
  const badhakaHouse = modality === "movable" ? 11 : modality === "fixed" ? 9 : 7;
  const houseLord = (house) => SIGN_LORDS[mod12(lagnaSign + house - 1)];

  const grahas = GRAHAS.map((name) => {
    if (name === "Rahu" || name === "Ketu") {
      return {
        name, houses: [], score: null,
        class: "placement-dependent",
        flags: { yogakaraka: false, maraka: false, badhaka: false, kendradhipati: false },
        reasons: [
          "Owns no sign in this lordship scheme; functional nature follows placement and association (a node placed in / associated with kendra-trikona lords can act as yogakaraka) — lagna alone cannot classify it.",
        ],
      };
    }
    const houses = [];
    for (let h = 1; h <= 12; h++) if (houseLord(h) === name) houses.push(h);
    const reasons = [];
    let score = 0;
    const owns = (h) => houses.includes(h);
    const kendras = houses.filter((h) => [4, 7, 10].includes(h));
    const trikonas59 = houses.filter((h) => [5, 9].includes(h));

    if (owns(1)) { score += 3; reasons.push(`Lagna lord (1st, ${signName(lagnaSign)}) — trikona lordship, benefic.`); }
    for (const h of trikonas59) {
      score += 4;
      reasons.push(`${h}th lord (${signName(lagnaSign + h - 1)}) — trikona lordship, benefic.`);
    }
    for (const [h, w] of [[3, 1], [6, 2], [11, 3]]) {
      if (owns(h)) { score -= w; reasons.push(`${h}th lord (${signName(lagnaSign + h - 1)}) — ${h === 11 ? "strongest of the" : ""} 3/6/11 malefic lordships (increasing 3 < 6 < 11).`); }
    }
    for (const h of kendras) {
      if (NATURAL_BENEFIC.has(name)) {
        score -= KENDRA_DOSHA[name];
        reasons.push(`${h}th lord (${signName(lagnaSign + h - 1)}) — kendradhipati dosha: kendra lordship neutralises natural beneficence (graded Jupiter/Venus > Mercury > Moon).`);
      } else {
        reasons.push(`${h}th lord (${signName(lagnaSign + h - 1)}) — kendra lordship neutralises natural maleficence; in this convention it does not by itself make the graha benefic.`);
      }
    }
    if (owns(8)) {
      if (name === "Sun" || name === "Moon") {
        reasons.push(`8th lord (${signName(lagnaSign + 7)}) — the Sun/Moon exception: 8th lordship is not counted malefic.`);
      } else if (owns(1)) {
        reasons.push(`8th lord (${signName(lagnaSign + 7)}) — also lagna lord, so the 8th-lord malefic rule is excepted.`);
      } else {
        score -= 2;
        reasons.push(`8th lord (${signName(lagnaSign + 7)}) — malefic lordship.`);
      }
    }
    for (const h of [2, 12]) {
      if (owns(h)) reasons.push(`${h}th lord (${signName(lagnaSign + h - 1)}) — neutral lordship; takes colour from its other lordship/associates.`);
    }

    const yogakaraka = kendras.length > 0 && trikonas59.length > 0;
    const maraka = owns(2) || owns(7);
    const badhaka = houseLord(badhakaHouse) === name;
    if (yogakaraka) reasons.push("Owns both a kendra and a trikona (5th/9th) — yogakaraka.");
    if (maraka) reasons.push(`Owns the ${owns(2) && owns(7) ? "2nd and 7th" : owns(2) ? "2nd" : "7th"} — maraka classification (lists differ between authors; classification only, no death timing).`);
    if (badhaka) reasons.push(`Lord of the ${badhakaHouse}th — badhaka for a ${modality} lagna (movable 11th / fixed 9th / dual 7th).`);

    const cls = yogakaraka ? "yogakaraka"
      : score > 0 ? "benefic"
      : score < 0 ? "malefic"
      : "neutral/mixed";
    return {
      name, houses, score, class: cls,
      flags: { yogakaraka, maraka, badhaka, kendradhipati: kendras.length > 0 && NATURAL_BENEFIC.has(name) },
      reasons,
    };
  });

  return {
    lagnaSign, lagna: signName(lagnaSign), modality,
    badhakaHouse, badhakaLord: houseLord(badhakaHouse),
    marakaLords: [...new Set([houseLord(2), houseLord(7)])],
    yogakarakas: grahas.filter((g) => g.flags.yogakaraka).map((g) => g.name),
    grahas,
    convention:
      "Rule logic, not a copied table. Score = KundliVed's declared weighting (lagna +3, 5th/9th +4, 3rd -1, 6th -2, 11th -3, 8th -2 with Sun/Moon and lagna-lord exceptions, kendradhipati penalty Jupiter/Venus -2, Mercury -1.5, Moon -1 per kendra, 2nd/12th 0). Mixed cases are where published per-lagna tables disagree; the reasons show the working.",
    source: SOURCES.functionalNature,
  };
}

/* ------------------------------------------------------------------ */
/* 2. Conditional dashas (BPHS Ch.46)                                  */
/* ------------------------------------------------------------------ */

/**
 * Hora lord of a longitude: in an odd sign (Aries, Gemini, ...) the
 * first half is Sun's hora and the second Moon's; in an even sign the
 * reverse. (Parashari hora, as used by the BPHS 46 conditions.)
 */
export function horaLord(abs) {
  const a = norm360(abs);
  const sign = Math.floor(a / 30);
  const firstHalf = a % 30 < 15;
  const oddSign = sign % 2 === 0; // Aries = 0 is the first (odd) sign
  return oddSign === firstHalf ? "Sun" : "Moon";
}

/** Navamsa sign (0-11) of an absolute sidereal longitude. */
export function navamsaSign(abs) {
  const a = norm360(abs);
  const sign = Math.floor(a / 30);
  const part = Math.floor((a % 30) / (30 / 9));
  const start = sign % 3 === 0 ? sign : sign % 3 === 1 ? mod12(sign + 8) : mod12(sign + 4);
  return mod12(start + part);
}

const NAK_SPAN = 360 / 27;

// Normalise the two chart shapes we accept: kundli.js computeChart
// output ({lagna:{sign,abs,d9Sign}, grahas:[{name,sign,abs,...}],
// panchanga:{tithi:{paksha}}}) and a plain object
// ({lagnaSign, lagnaAbs, grahas:{Sun:{sign,abs},...} or array,
// paksha, isDaytime}).
function readChart(chart) {
  if (!chart || typeof chart !== "object") throw new TypeError("conditionalDashas: chart object required");
  const lagnaSign = chart.lagna?.sign ?? chart.lagnaSign;
  const lagnaAbs = chart.lagna?.abs ?? chart.lagnaAbs ?? null;
  const lagnaD9 = chart.lagna?.d9Sign ?? chart.lagnaD9Sign ?? (lagnaAbs != null ? navamsaSign(lagnaAbs) : null);
  const byName = {};
  if (Array.isArray(chart.grahas)) for (const g of chart.grahas) byName[g.name] = g;
  else if (chart.grahas) for (const [k, v] of Object.entries(chart.grahas)) byName[k] = { name: k, ...v };
  const signOf = (name) => {
    const g = byName[name];
    if (!g) return null;
    return g.sign ?? (g.abs != null ? Math.floor(norm360(g.abs) / 30) : null);
  };
  let paksha = chart.panchanga?.tithi?.paksha ?? chart.paksha ?? null;
  if (!paksha && byName.Sun?.abs != null && byName.Moon?.abs != null) {
    paksha = norm360(byName.Moon.abs - byName.Sun.abs) < 180 ? "Shukla" : "Krishna";
  }
  const isDaytime = chart.isDaytime ?? chart.dayBirth ?? chart.sunAboveHorizon ?? null;
  return { lagnaSign, lagnaAbs, lagnaD9, byName, signOf, paksha, isDaytime };
}

// Seed counting convention (declared): count nakshatras inclusively
// from the seed star to the birth star (forward, or reverse where the
// system says so), divide by the number of lords; the remainder picks
// the starting lord — count 1 = first lord in the sequence. The
// balance is the unelapsed fraction of the birth nakshatra times the
// starting period's years (Vimshottari-like machinery, per report).
function seedIndex(birthNak, seedNak, n, reverse = false) {
  const count = reverse
    ? ((birthNak - seedNak) % 27 + 27) % 27 + 1
    : ((birthNak - seedNak) % 27 + 27) % 27 + 1;
  return { count, index: (count - 1) % n };
}

/**
 * The eight BPHS Ch.46 conditional dasha systems other than
 * Ashtottari (which the site already computes in advanced.js).
 * Each system is reported with its condition met / not-met /
 * uncertain / unknown — never silently selected. Where the research
 * report does not specify the lord sequence or period lengths, those
 * fields are null and named in `dataPending` instead of invented.
 *
 * @param {object} chart kundli.js chart, or plain
 *   {lagnaSign, lagnaAbs, grahas, paksha, isDaytime}
 * @param {number} [moonAbs] Moon's absolute sidereal longitude;
 *   defaults to chart's Moon.
 */
export function conditionalDashas(chart, moonAbs) {
  const c = readChart(chart);
  const moon = moonAbs ?? c.byName.Moon?.abs;
  if (moon == null) throw new TypeError("conditionalDashas: moonAbs (or chart Moon longitude) required");
  if (c.lagnaSign == null) throw new TypeError("conditionalDashas: chart lagna sign required");
  const birthNak = Math.floor(norm360(moon) / NAK_SPAN);
  const fracElapsed = (norm360(moon) - birthNak * NAK_SPAN) / NAK_SPAN;
  const lagnaHora = c.lagnaAbs != null ? horaLord(c.lagnaAbs) : null;

  const build = ({ id, name, verse, totalYears, condition, seed, sequence, periodLengths, notes, dataPending }) => {
    const lengths = sequence ? sequence.map((s) => s.years) : periodLengths;
    const startIndex = seed ? seed.index : null;
    const startYears = lengths && startIndex != null ? lengths[startIndex] : null;
    return {
      id, name, verse, totalYears, condition,
      seed: seed ? {
        fromNakshatra: seed.from, direction: seed.reverse ? "reverse" : "forward",
        count: seed.count, divisor: seed.divisor, startIndex,
        startingLord: sequence ? sequence[startIndex].lord : null,
      } : null,
      sequence: sequence ?? null,
      periodLengths: lengths ?? null,
      periodLengthsSum: lengths ? lengths.reduce((a, b) => a + b, 0) : null,
      balanceYears: startYears != null ? (1 - fracElapsed) * startYears : null,
      antardashaRule: "Proportional shares of the mahadasha (BPHS 51.1-2); see conditionalAntardashas().",
      notes, dataPending: dataPending ?? [],
      source: SOURCES.conditionalDashas,
    };
  };
  const cond = (status, reason) => ({ status, reason });

  const systems = [];

  // Shodashottari 116y (46.24): lagna in Moon's hora in Krishna
  // paksha, or Sun's hora in Shukla paksha. Pushya -> birth, /8.
  {
    const seq = [["Sun", 11], ["Mars", 12], ["Jupiter", 13], ["Saturn", 14],
      ["Ketu", 15], ["Moon", 16], ["Mercury", 17], ["Venus", 18]]
      .map(([lord, years]) => ({ lord, years }));
    let condition;
    if (lagnaHora == null || !c.paksha) {
      condition = cond("unknown", `Needs lagna longitude (hora) and paksha; got hora=${lagnaHora}, paksha=${c.paksha}.`);
    } else {
      const met = (c.paksha === "Krishna" && lagnaHora === "Moon") ||
                  (c.paksha === "Shukla" && lagnaHora === "Sun");
      condition = cond(met ? "met" : "not-met",
        `Lagna in ${lagnaHora}'s hora, ${c.paksha} paksha; rule wants Moon's hora in Krishna paksha or Sun's hora in Shukla paksha (hora+paksha, not the popular simplification).`);
    }
    systems.push(build({
      id: "shodashottari", name: "Shodashottari", verse: "BPHS 46.24", totalYears: 116,
      condition, seed: { from: "Pushya", reverse: false, divisor: 8, ...seedIndex(birthNak, 7, 8) },
      sequence: seq,
      notes: ["Sequence and years as read in the report: Sun 11, Mars 12, Jupiter 13, Saturn 14, Ketu 15, Moon 16, Mercury 17, Venus 18 = 116."],
    }));
  }

  // Dwadashottari 112y (46.27): birth in Venus's amsha; birth ->
  // Revati reverse, /8.
  {
    const seq = [["Sun", 7], ["Jupiter", 9], ["Ketu", 11], ["Mercury", 13],
      ["Rahu", 15], ["Mars", 17], ["Saturn", 19], ["Moon", 21]]
      .map(([lord, years]) => ({ lord, years }));
    let condition;
    if (c.lagnaD9 == null) {
      condition = cond("unknown", "Needs lagna longitude/navamsa to test Venus's amsha.");
    } else {
      const met = SIGN_LORDS[c.lagnaD9] === "Venus";
      condition = cond(met ? "met" : "not-met",
        `Lagna navamsa is ${signName(c.lagnaD9)} (lord ${SIGN_LORDS[c.lagnaD9]}); rule wants birth in Venus's amsha. Declared reading: lagna navamsa in a Venus sign (Taurus/Libra) — the amsha reading is an interpretation, flagged in the report.`);
    }
    systems.push(build({
      id: "dwadashottari", name: "Dwadashottari", verse: "BPHS 46.27", totalYears: 112,
      condition, seed: { from: "Revati (counted reverse from birth star)", reverse: true, divisor: 8, ...seedIndex(birthNak, 26, 8, true) },
      sequence: seq,
      notes: ["Sequence and years as read in the report: Sun 7, Jupiter 9, Ketu 11, Mercury 13, Rahu 15, Mars 17, Saturn 19, Moon 21 = 112."],
    }));
  }

  // Panchottari 105y (46.29): Cancer lagna + "arka-amsha" (reading
  // unresolved); Anuradha /7. Lord sequence/years not in the report.
  {
    const cancer = c.lagnaSign === 3;
    systems.push(build({
      id: "panchottari", name: "Panchottari", verse: "BPHS 46.29", totalYears: 105,
      condition: cond(cancer ? "uncertain" : "not-met",
        cancer
          ? "Cancer lagna, but the second condition (\"arka-amsha\") has an unresolved reading in the report — condition uncertain, not asserted met."
          : `Lagna is ${signName(c.lagnaSign)}, not Cancer; the further "arka-amsha" condition is in any case unresolved in the report.`),
      seed: { from: "Anuradha", reverse: false, divisor: 7, ...seedIndex(birthNak, 16, 7) },
      sequence: null, periodLengths: null,
      notes: ["Ambiguity declared: \"arka-amsha\" reading unresolved (report). Seed star Anuradha, divisor 7, total 105 years are specified; the lord sequence and period lengths are not specified in the report and are left data-pending rather than invented."],
      dataPending: ["lord sequence", "period lengths", "arka-amsha condition reading"],
    }));
  }

  // Shatabdika 100y (46.32): lagna vargottama; Revati /7;
  // lengths 5/5/10/10/20/20/30 (lords not in the report).
  {
    let condition;
    if (c.lagnaD9 == null) condition = cond("unknown", "Needs lagna longitude/navamsa to test vargottama.");
    else {
      const met = c.lagnaD9 === c.lagnaSign;
      condition = cond(met ? "met" : "not-met",
        `Lagna ${signName(c.lagnaSign)}, navamsa ${signName(c.lagnaD9)}; rule wants lagna vargottama (same sign in D1 and D9).`);
    }
    systems.push(build({
      id: "shatabdika", name: "Shatabdika", verse: "BPHS 46.32", totalYears: 100,
      condition, seed: { from: "Revati", reverse: false, divisor: 7, ...seedIndex(birthNak, 26, 7) },
      sequence: null, periodLengths: [5, 5, 10, 10, 20, 20, 30],
      notes: ["Period lengths 5/5/10/10/20/20/30 = 100 as read in the report; the lord owning each length is not specified there and is left data-pending. Balance uses the starting length."],
      dataPending: ["lord sequence"],
    }));
  }

  // Chaturashiti-sama 84y (46.35): 10th lord in 10th; Swati /7;
  // 12 years each (lords not in the report).
  {
    const tenthSign = mod12(c.lagnaSign + 9);
    const tenthLord = SIGN_LORDS[tenthSign];
    const lordSign = c.signOf(tenthLord);
    const condition = lordSign == null
      ? cond("unknown", `Needs ${tenthLord} (10th lord) placement.`)
      : cond(lordSign === tenthSign ? "met" : "not-met",
          `10th lord ${tenthLord} is in ${signName(lordSign)}; rule wants it in the 10th (${signName(tenthSign)}).`);
    systems.push(build({
      id: "chaturashiti-sama", name: "Chaturashiti-sama", verse: "BPHS 46.35", totalYears: 84,
      condition, seed: { from: "Swati", reverse: false, divisor: 7, ...seedIndex(birthNak, 14, 7) },
      sequence: null, periodLengths: [12, 12, 12, 12, 12, 12, 12],
      notes: ["Seven equal periods of 12 years = 84 (\"sama\" = equal) as read in the report; lord order not specified there — data-pending."],
      dataPending: ["lord sequence"],
    }));
  }

  // Dvisaptati-sama 72y (46.38): lagna lord in 7th or 7th lord in
  // lagna; Mula /8; 9 years each (lords not in the report).
  {
    const lagnaLord = SIGN_LORDS[c.lagnaSign];
    const seventhSign = mod12(c.lagnaSign + 6);
    const seventhLord = SIGN_LORDS[seventhSign];
    const llSign = c.signOf(lagnaLord), slSign = c.signOf(seventhLord);
    const condition = llSign == null || slSign == null
      ? cond("unknown", `Needs ${lagnaLord} (lagna lord) and ${seventhLord} (7th lord) placements.`)
      : cond(llSign === seventhSign || slSign === c.lagnaSign ? "met" : "not-met",
          `Lagna lord ${lagnaLord} in ${signName(llSign)}, 7th lord ${seventhLord} in ${signName(slSign)}; rule wants lagna lord in the 7th (${signName(seventhSign)}) or 7th lord in lagna (${signName(c.lagnaSign)}).`);
    systems.push(build({
      id: "dvisaptati-sama", name: "Dvisaptati-sama", verse: "BPHS 46.38", totalYears: 72,
      condition, seed: { from: "Moola", reverse: false, divisor: 8, ...seedIndex(birthNak, 18, 8) },
      sequence: null, periodLengths: Array(8).fill(9),
      notes: ["Eight equal periods of 9 years = 72 (\"sama\" = equal) as read in the report; lord order not specified there — data-pending."],
      dataPending: ["lord sequence"],
    }));
  }

  // Shashtihayani 60y (46.40): Sun in lagna; counts Abhijit (28
  // stars); no balance rule in the text.
  {
    const sunSign = c.signOf("Sun");
    const condition = sunSign == null
      ? cond("unknown", "Needs Sun placement.")
      : cond(sunSign === c.lagnaSign ? "met" : "not-met",
          `Sun is in ${signName(sunSign)}, lagna ${signName(c.lagnaSign)}; rule wants Sun in lagna.`);
    systems.push(build({
      id: "shashtihayani", name: "Shashtihayani", verse: "BPHS 46.40", totalYears: 60,
      condition, seed: null, sequence: null, periodLengths: null,
      notes: [
        "Ambiguities declared: the count runs over 28 stars including Abhijit, and the text gives no balance rule (report) — any balance would be a borrowed fix, so none is computed here.",
        "Seed star, lord sequence and period lengths are not specified in the report — data-pending rather than invented. Total 60 years and the Sun-in-lagna condition are specified.",
      ],
      dataPending: ["seed star / Abhijit counting rule", "lord sequence", "period lengths", "balance rule"],
    }));
  }

  // Shat-trimshat-sama 36y (46.43): day birth + Sun's hora, or night
  // birth + Moon's hora; Shravana /8; lengths 1-8 (lords not in
  // the report).
  {
    let condition;
    if (lagnaHora == null || c.isDaytime == null) {
      condition = cond("unknown",
        `Needs lagna longitude (hora) and day/night birth flag (chart.isDaytime); got hora=${lagnaHora}, isDaytime=${c.isDaytime}. Day/night is not guessed from clock time.`);
    } else {
      const met = (c.isDaytime && lagnaHora === "Sun") || (!c.isDaytime && lagnaHora === "Moon");
      condition = cond(met ? "met" : "not-met",
        `${c.isDaytime ? "Day" : "Night"} birth, lagna in ${lagnaHora}'s hora; rule wants day + Sun's hora or night + Moon's hora.`);
    }
    systems.push(build({
      id: "shat-trimshat-sama", name: "Shat-trimshat-sama", verse: "BPHS 46.43", totalYears: 36,
      condition, seed: { from: "Shravana", reverse: false, divisor: 8, ...seedIndex(birthNak, 21, 8) },
      sequence: null, periodLengths: [1, 2, 3, 4, 5, 6, 7, 8],
      notes: ["Period lengths 1-8 years = 36 as read in the report; lord order not specified there — data-pending. Balance uses the starting length."],
      dataPending: ["lord sequence"],
    }));
  }

  return {
    birthNakshatra: { index: birthNak, name: NAKSHATRAS[birthNak], fractionElapsed: fracElapsed },
    lagnaHora, paksha: c.paksha,
    systems,
    excluded: {
      name: "Ashtottari", totalYears: 108,
      note: "Already computed on site (advanced.js, condition-gated on-page); referenced here, not duplicated.",
    },
    seedConvention:
      "Inclusive nakshatra count from the seed star to the birth star (reverse where the system states it), remainder over the divisor picks the starting period (count 1 = first period); balance = unelapsed fraction of the birth nakshatra x starting period years. Declared convention — the report gives seed/divisor, not the remainder mapping.",
    source: SOURCES.conditionalDashas,
  };
}

/**
 * Proportional antardashas of one mahadasha (BPHS 51.1-2):
 * each sub-period = mahadasha years x sub-lord years / total years,
 * starting from the mahadasha lord. Requires a known sequence;
 * returns null for data-pending systems instead of inventing lords.
 */
export function conditionalAntardashas(system, startIndex = system?.seed?.startIndex ?? 0) {
  if (!system?.sequence) return null;
  const seq = system.sequence, n = seq.length;
  const md = seq[startIndex % n];
  return seq.map((_, j) => {
    const sub = seq[(startIndex + j) % n];
    return { lord: sub.lord, years: (md.years * sub.years) / system.totalYears };
  });
}

/* ------------------------------------------------------------------ */
/* 3. Double-transit windows (K.N. Rao school, modern)                 */
/* ------------------------------------------------------------------ */

// Whole-sign activation offsets, counted from the transiting graha:
// occupancy (1st) plus its special aspects.
export const DOUBLE_TRANSIT_ASPECTS = {
  Jupiter: [1, 5, 7, 9], // occupies, or aspects by 5th/7th/9th
  Saturn: [1, 3, 7, 10], // occupies, or aspects by 3rd/7th/10th
};

function toTime(v) {
  if (typeof v === "number" && Number.isFinite(v)) return v; // JD or any numeric axis
  if (typeof v === "string") { const t = Date.parse(v); if (Number.isFinite(t)) return t; }
  if (v instanceof Date) return v.getTime();
  throw new TypeError(`doubleTransitWindows: unparseable interval bound ${JSON.stringify(v)}`);
}

function activeIntervals(ingress, graha, targetSign) {
  const offsets = DOUBLE_TRANSIT_ASPECTS[graha];
  return (ingress ?? [])
    .filter((e) => offsets.includes(mod12(targetSign - e.sign) + 1))
    .map((e) => ({
      start: toTime(e.start), end: toTime(e.end), transitSign: e.sign,
      mode: mod12(targetSign - e.sign) + 1 === 1 ? "occupies" : `aspects (${mod12(targetSign - e.sign) + 1}th from transit sign)`,
    }))
    .filter((e) => e.end > e.start)
    .sort((a, b) => a.start - b.start);
}

/**
 * Windows in which transiting Jupiter AND Saturn simultaneously
 * activate a target house/sign (whole-sign occupancy or special
 * aspect: Jupiter 5/7/9, Saturn 3/7/10), optionally overlaid with
 * running dasha periods. In this school neither transit alone, nor
 * double transit without a dasha connection to the same
 * significators, is sufficient — so each window is classified by
 * whether a supplied dasha period both overlaps it and declares a
 * connection (its `houses` includes the target house, or its
 * `signs` includes the target sign). Output is windows only, never
 * an event date.
 *
 * Input:
 *   lagnaSign (0-11) with targetHouses (default [1,7,10]), and/or
 *   explicit targets: [{label, sign, house?}] for a house lord /
 *   karaka sign;
 *   jupiterIngress / saturnIngress: [{sign, start, end}] sign
 *   occupancy intervals (start/end numeric — e.g. JD — or ISO
 *   strings; retrograde re-entries are simply more intervals);
 *   dashaPeriods?: [{lord, start, end, houses?, signs?}].
 */
export function doubleTransitWindows(input = {}) {
  const targets = [];
  if (input.targets?.length) {
    for (const t of input.targets) {
      targets.push({ label: t.label ?? signName(t.sign), sign: mod12(t.sign), house: t.house ?? null });
    }
  } else {
    if (input.lagnaSign == null) {
      throw new TypeError("doubleTransitWindows: supply targets[] or lagnaSign + targetHouses");
    }
    for (const h of input.targetHouses ?? [1, 7, 10]) {
      const sign = mod12(input.lagnaSign + h - 1);
      targets.push({ label: `House ${h} (${signName(sign)})`, sign, house: h });
    }
  }
  const dasha = (input.dashaPeriods ?? []).map((d) => ({
    lord: d.lord, start: toTime(d.start), end: toTime(d.end),
    houses: d.houses ?? null, signs: d.signs ?? null,
  }));

  const windows = [];
  for (const target of targets) {
    const jup = activeIntervals(input.jupiterIngress, "Jupiter", target.sign);
    const sat = activeIntervals(input.saturnIngress, "Saturn", target.sign);
    const hits = [];
    for (const j of jup) for (const s of sat) {
      const start = Math.max(j.start, s.start), end = Math.min(j.end, s.end);
      if (end > start) hits.push({ start, end, jupiter: j, saturn: s });
    }
    hits.sort((a, b) => a.start - b.start);
    // Merge touching/overlapping hits (e.g. retrograde re-entry of
    // one graha while the other stays), keeping every contributor.
    const merged = [];
    for (const h of hits) {
      const last = merged[merged.length - 1];
      if (last && h.start <= last.end) {
        last.end = Math.max(last.end, h.end);
        last.contributors.push({ jupiter: h.jupiter, saturn: h.saturn });
      } else {
        merged.push({ start: h.start, end: h.end, contributors: [{ jupiter: h.jupiter, saturn: h.saturn }] });
      }
    }
    for (const w of merged) {
      const overlapping = dasha.filter((d) => d.start < w.end && d.end > w.start);
      const connected = overlapping.filter((d) =>
        (target.house != null && d.houses?.includes(target.house)) ||
        d.signs?.includes(target.sign));
      windows.push({
        target: target.label, targetSign: target.sign, targetSignName: signName(target.sign),
        targetHouse: target.house,
        start: w.start, end: w.end, duration: w.end - w.start,
        contributors: w.contributors.map((c) => ({
          jupiter: { transitSign: c.jupiter.transitSign, transitSignName: signName(c.jupiter.transitSign), mode: c.jupiter.mode },
          saturn: { transitSign: c.saturn.transitSign, transitSignName: signName(c.saturn.transitSign), mode: c.saturn.mode },
        })),
        dashaOverlap: overlapping.map((d) => d.lord),
        dashaConnected: connected.map((d) => d.lord),
        classification: connected.length
          ? "double transit + dasha-connected (full Rao-school condition as supplied)"
          : overlapping.length
            ? "double transit only — overlapping dasha supplied but no declared connection to this target (houses/signs not given or not matching); in this school that is not sufficient"
            : "double transit only — no dasha periods supplied; in this school transit without dasha connection is not sufficient",
      });
    }
  }
  windows.sort((a, b) => a.start - b.start || a.targetSign - b.targetSign);
  return {
    windows,
    rules:
      "Whole-sign: a target sign is activated when the transiting graha occupies it or aspects it (Jupiter 5th/7th/9th, Saturn 3rd/7th/10th, counted from the transit sign). A window is the intersection of a Jupiter-active and a Saturn-active interval. Windows are reported, never event dates.",
    label: "K.N. Rao school, 20th century (modern technique, not classical)",
    source: SOURCES.doubleTransit,
  };
}

/* ------------------------------------------------------------------ */
/* 4. Gochar vedha + kakshya / bindu grading                           */
/* ------------------------------------------------------------------ */

// Favourable transit houses from natal Moon, each with its vedha
// (obstruction) house: a planet transiting the vedha house obstructs
// the favourable result. Phaladeepika XXVI.1-6 as read in the report.
// Venus 11->3 / 12->6 is the primary reading here; the rival
// 11->6 / 12->3 is declared as disputed. Nodes follow the Sun table
// (one table gives them as Mars — declared discrepancy).
export const VEDHA_TABLE = {
  Sun:     { 3: 9, 6: 12, 10: 4, 11: 5 },
  Moon:    { 1: 5, 3: 9, 6: 12, 7: 2, 10: 4, 11: 8 },
  Mars:    { 3: 12, 6: 9, 11: 5 },
  Mercury: { 2: 5, 4: 3, 6: 9, 8: 1, 10: 7, 11: 12 },
  Jupiter: { 2: 12, 5: 4, 7: 3, 9: 10, 11: 8 },
  Venus:   { 1: 8, 2: 7, 3: 1, 4: 10, 5: 9, 8: 5, 9: 11, 11: 3, 12: 6 },
  Saturn:  { 3: 12, 6: 9, 11: 5 },
  Rahu:    { 3: 9, 6: 12, 10: 4, 11: 5 },
  Ketu:    { 3: 9, 6: 12, 10: 4, 11: 5 },
};
export const VEDHA_DISPUTES = [
  "Venus: primary reading 11->3 and 12->6; a rival table gives 11->6 and 12->3. Declared, not resolved.",
  "Rahu/Ketu: tabled as the Sun here; one table gives them as Mars (3->12, 6->9, 11->5, no 10th). Declared discrepancy.",
  "Vipareeta (reverse) vedha is a later/disputed extension and is not applied.",
];
// Pairs that never obstruct each other, even from the vedha house.
export const VEDHA_EXEMPTIONS = [["Sun", "Saturn"], ["Moon", "Mercury"]];

/**
 * Vedha lookup for one transiting graha in a house counted from the
 * natal Moon (1-12). Returns whether the house is favourable, the
 * vedha house whose occupant would obstruct it, and which grahas are
 * exempt from obstructing this one.
 */
export function gocharVedha(transitGraha, houseFromMoon) {
  const table = VEDHA_TABLE[transitGraha];
  if (!table) throw new RangeError(`gocharVedha: unknown graha ${transitGraha}`);
  if (!Number.isInteger(houseFromMoon) || houseFromMoon < 1 || houseFromMoon > 12) {
    throw new RangeError(`gocharVedha: houseFromMoon must be 1-12, got ${houseFromMoon}`);
  }
  const vedhaHouse = table[houseFromMoon] ?? null;
  const exemptObstructors = VEDHA_EXEMPTIONS
    .filter((pair) => pair.includes(transitGraha))
    .map((pair) => pair.find((g) => g !== transitGraha));
  return {
    graha: transitGraha, houseFromMoon,
    favourable: vedhaHouse != null,
    vedhaHouse,
    favourableHouses: Object.keys(table).map(Number),
    exemptObstructors,
    note: vedhaHouse != null
      ? `${transitGraha} in the ${houseFromMoon}th from natal Moon is favourable unless obstructed by a planet transiting the ${vedhaHouse}th from natal Moon${exemptObstructors.length ? ` (${exemptObstructors.join(", ")} never obstructs ${transitGraha})` : ""}.`
      : `${transitGraha} in the ${houseFromMoon}th from natal Moon is not in the favourable list (${Object.keys(table).join(", ")}); no vedha pair applies.`,
    disputes: transitGraha === "Venus" ? [VEDHA_DISPUTES[0]]
      : transitGraha === "Rahu" || transitGraha === "Ketu" ? [VEDHA_DISPUTES[1]] : [],
    source: SOURCES.gocharVedha,
  };
}

/** Kakshya lords in order, each ruling 3°45' of a sign. */
export const KAKSHYA_LORDS = ["Saturn", "Jupiter", "Mars", "Sun", "Venus", "Mercury", "Moon", "Lagna"];
export const KAKSHYA_SPAN = 30 / 8; // 3.75 degrees = 3°45'

// Contributor order in advanced.js prastara[p][op][sign]:
// op 0..6 = Sun..Saturn, op 7 = Lagna.
const CONTRIBUTORS = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn", "Lagna"];

/** Bindu grading thumb rules (declared, see SOURCES.kakshya). */
export function binduGrade(count, kind = "BAV") {
  if (count == null) return null;
  if (kind === "SAV") {
    return count > 30 ? "strong (SAV > 30; average 28)"
      : count < 25 ? "weak (SAV < 25; average 28)"
      : "near average (SAV 25-30; average 28)";
  }
  return count >= 5 ? "good (BAV 5-7, Jataka Parijata grading)"
    : count === 4 ? "mixed/supportive (BAV 4)"
    : "poor (BAV 1-3)";
}

/**
 * Kakshya position of a transiting graha and, when the input allows
 * it, whether that kakshya is bindu-lit.
 *
 * A sign divides into 8 kakshyas of 3°45', lorded in order by
 * Saturn, Jupiter, Mars, Sun, Venus, Mercury, Moon, Lagna. The
 * transit is "lit" only while the graha is in the kakshya of a
 * contributor who gave that sign a bindu in the transiting graha's
 * Bhinnashtakavarga — which needs the prastara (per-contributor)
 * breakdown, not just the BAV total. Accepted inputs:
 *   { transitGraha, transitAbs } or { transitGraha, sign, degree }
 *   plus one of:
 *     prastaraForGraha: advanced.js ashtakavargaDetail.prastara[p]
 *       (op rows Sun..Saturn, Lagna; each 12 signs of 0/1), or
 *     contributorsWithBindu: ["Saturn", "Moon", ...] for this sign, or
 *     bavRow: 12 bindu counts (grading only; lit stays null), and/or
 *     savRow: 12 SAV counts (grading only).
 * Without prastara/contributor input, `lit` is null and
 * `inputRequirement` says exactly what is missing — never guessed.
 */
export function kakshyaBindu(input = {}) {
  const { transitGraha } = input;
  let sign, degree;
  if (input.transitAbs != null) {
    const a = norm360(input.transitAbs);
    sign = Math.floor(a / 30); degree = a % 30;
  } else if (input.sign != null && input.degree != null) {
    sign = mod12(input.sign); degree = input.degree;
  } else {
    throw new TypeError("kakshyaBindu: supply transitAbs, or sign + degree");
  }
  if (!(degree >= 0 && degree < 30)) throw new RangeError(`kakshyaBindu: degree in sign must be 0-30, got ${degree}`);
  const kakshyaIndex = Math.floor(degree / KAKSHYA_SPAN); // 0-7
  const kakshyaLord = KAKSHYA_LORDS[kakshyaIndex];

  let contributors = null;
  if (Array.isArray(input.contributorsWithBindu)) {
    contributors = input.contributorsWithBindu;
  } else if (Array.isArray(input.prastaraForGraha)) {
    contributors = CONTRIBUTORS.filter((_, op) => input.prastaraForGraha[op]?.[sign]);
  }
  const bavCount = input.bavRow ? input.bavRow[sign] : null;
  const savCount = input.savRow ? input.savRow[sign] : null;

  const lit = contributors ? contributors.includes(kakshyaLord) : null;
  return {
    transitGraha: transitGraha ?? null,
    sign, signName: signName(sign), degreeInSign: degree,
    kakshya: kakshyaIndex + 1, kakshyaLord,
    kakshyaRangeDeg: [kakshyaIndex * KAKSHYA_SPAN, (kakshyaIndex + 1) * KAKSHYA_SPAN],
    contributorsWithBindu: contributors,
    lit,
    bavCount, bavGrade: binduGrade(bavCount, "BAV"),
    savCount, savGrade: binduGrade(savCount, "SAV"),
    note: lit === true
      ? `${transitGraha ?? "Transit"} in ${signName(sign)} is in ${kakshyaLord}'s kakshya, and ${kakshyaLord} gave ${signName(sign)} a bindu in its BAV — bindu-lit stretch.`
      : lit === false
        ? `${transitGraha ?? "Transit"} in ${signName(sign)} is in ${kakshyaLord}'s kakshya, but ${kakshyaLord} gave ${signName(sign)} no bindu in its BAV — not lit.`
        : "Bindu-lit cannot be decided from a BAV/SAV total alone.",
    inputRequirement: contributors
      ? null
      : "Needs the prastara breakdown for the transiting graha (advanced.js ashtakavargaDetail.prastara[p], contributor rows Sun..Saturn + Lagna) or contributorsWithBindu for this sign; a BAV row total only grades the sign.",
    source: SOURCES.kakshya,
  };
}
