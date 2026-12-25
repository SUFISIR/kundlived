/**
 * axis-nakshatra.js — Rahu–Ketu axis + nakshatra deep layer (pure, no DOM).
 *
 * Honesty rules (KundliVed research 2026-12-24, reel-methods report §8–9
 * and more-solid-works report):
 *  - There is no named classical "Rahu-Ketu 12 types" system; the 12
 *    readings are simply the 12 house-axis placements. House results for
 *    the nodes are traditional (Phaladeepika ch. 8); the "Rahu = future /
 *    Ketu = past" axis doctrine is a modern synthesis with no classical
 *    verse verified, and is labelled modern wherever it appears.
 *  - Kaal Sarp is not computed here at all (later/20th-century popular
 *    astrology, absent from BPHS, Brihat Jataka, Saravali, Phaladeepika,
 *    Jataka Parijata), and nothing is framed to frighten.
 *  - No source was found for a nakshatra "12H -> 12C" method, so it is
 *    never presented as classical; the nakshatra layer below is built
 *    only from sourced techniques (pada = navamsa, Vimshottari lord,
 *    Tara Bala, gandanta junctions).
 *  - Sarvatobhadra Chakra is a real 9x9 transit/muhurta grid, but its
 *    cell layout was not verified in our research ("only with verified
 *    grid"), so it is described, not computed.
 */
import {
  SIGNS, NAKSHATRAS, VIM_ORDER, VIM_YEARS, norm360, nakshatraOf, navamsaSign,
} from "./kundli.js";

export const SOURCES = [
  "Phaladeepika ch. 8.25–34 — Rahu/Ketu results by house; 'Rahu like Saturn, Ketu like Mars' (research report 2026-12-24, §8).",
  "BPHS ch. 46 — Vimshottari dasha from the Moon's nakshatra; ch. 3 and 47.34–36 — node dignities (disputed vs Jataka Parijata 1.26–28), so no dignity claim is made here.",
  "Pada = navamsa: 27 nakshatras x 4 padas = 108 navamsas (research report 2026-12-24, §9).",
  "Muhurta Chintamani ch. 4.11–13 (Rama Daivajna, c. 1600) — Tara Bala, the 9-tara cycle from the birth star (research report 2026-12-24, §9).",
  "Brihat Jataka ch. 16 — birth-star (nakshatra) results; Taittiriya Samhita — the 27-star list (research report 2026-12-24, §9).",
  "Gandanta: water–fire sign junctions; modern 3°20' zone shown, classical ghatika measure (Hora Sara 1.14, per more-solid-works report) noted but not implemented — its extent was not verified.",
  "Sarvatobhadra Chakra: 9x9 grid of 28 nakshatras and 12 signs with vedha lines, a transit/muhurta tool — described only; grid layout not verified in KundliVed research, so not computed.",
  "No source found for a nakshatra '12H -> 12C' method (research report 2026-12-24, §9); it is not presented as classical anywhere in this module.",
  "'Rahu = future / Ketu = past' axis reading: modern synthesis (e.g. Sutton, The Lunar Nodes; Trivedi, The Rahu Ketu Experience) — no classical verse verified; labelled modern.",
];

/** Sign lords (classical Parashari rulerships), index = sign 0..11. */
export const SIGN_LORDS = [
  "Mars", "Venus", "Mercury", "Moon", "Sun", "Mercury",
  "Venus", "Mars", "Jupiter", "Saturn", "Saturn", "Jupiter",
];

/** Plain house themes in our own words, index 0 = 1st house. */
export const HOUSE_THEMES = [
  "self, body and outlook",
  "resources, family and speech",
  "effort, skills and siblings",
  "home, mother and inner ease",
  "creativity, learning and children",
  "daily work, health routines and rivals",
  "partnership and the public you meet one-to-one",
  "shared resources, depth and change",
  "belief, teachers and long journeys",
  "career and public standing",
  "gains, friends and networks",
  "rest, retreat, expenses and release",
];

/** The 9 taras of Tara Bala, in cycle order from the birth star. */
export const TARA_NAMES = [
  "Janma", "Sampat", "Vipat", "Kshema", "Pratyari",
  "Sadhaka", "Vadha", "Mitra", "Parama Mitra",
];
// Traditional grading, stated plainly and without fear language:
// Sampat/Kshema/Sadhaka/Mitra/Parama Mitra are counted favourable,
// Vipat/Pratyari/Vadha challenging, Janma (one's own star) mixed.
const TARA_QUALITY = [
  "mixed (own star)", "favourable", "challenging", "favourable", "challenging",
  "favourable", "challenging", "favourable", "favourable",
];

const NAK_SPAN = 360 / 27;

function checkPoint(p, what) {
  if (!p || typeof p !== "object" || typeof p.abs !== "number" || !Number.isFinite(p.abs)) {
    throw new TypeError(`${what}: expected an object with a finite numeric abs longitude`);
  }
  return norm360(p.abs);
}

function checkChart(chart) {
  if (!chart || typeof chart !== "object") throw new TypeError("chart must be an object with lagna and grahas");
  const lagnaAbs = checkPoint(chart.lagna, "chart.lagna");
  if (!Array.isArray(chart.grahas) || chart.grahas.length === 0) {
    throw new TypeError("chart.grahas must be a non-empty array");
  }
  const byName = new Map();
  for (const g of chart.grahas) {
    if (!g || typeof g.name !== "string" || !g.name) throw new TypeError("each graha needs a name");
    checkPoint(g, `graha ${g.name}`);
    byName.set(g.name, g);
  }
  return { lagnaAbs, lagnaSign: Math.floor(lagnaAbs / 30), byName };
}

const houseOfSign = (sign, lagnaSign) => ((sign - lagnaSign + 12) % 12) + 1;

function describePoint(name, abs, lagnaSign) {
  const sign = Math.floor(abs / 30);
  const nak = nakshatraOf(abs);
  return {
    name,
    abs,
    sign,
    signName: SIGNS[sign],
    degree: abs % 30,
    house: houseOfSign(sign, lagnaSign),
    nakshatra: { index: nak.index, name: nak.name, pada: nak.pada, lord: nak.lord },
  };
}

/**
 * Rahu–Ketu axis of a chart: the house pair the nodes occupy (one of the
 * 12 axis placements, e.g. "1-7"), each node's sign/house/nakshatra,
 * dispositor (sign lord) placement, whole-sign conjunctions, and
 * interpretation lines kept in two labelled buckets — traditional house
 * themes and the modern axis reading. No Kaal Sarp, no fear framing.
 */
export function rahuKetuAxis(chart) {
  const { lagnaAbs, lagnaSign, byName } = checkChart(chart);
  for (const needed of ["Rahu", "Ketu"]) {
    if (!byName.has(needed)) throw new TypeError(`rahuKetuAxis: chart.grahas is missing ${needed}`);
  }

  const buildNode = (name) => {
    const abs = norm360(byName.get(name).abs);
    const node = describePoint(name, abs, lagnaSign);
    const dispositorName = SIGN_LORDS[node.sign];
    const dispGraha = byName.get(dispositorName);
    node.dispositor = dispGraha
      ? describePoint(dispositorName, norm360(dispGraha.abs), lagnaSign)
      : { name: dispositorName, abs: null, sign: null, signName: null, degree: null, house: null, nakshatra: null };
    // Whole-sign conjunctions: other grahas in the same sign (the other
    // node is always opposite, so it can never appear here).
    node.conjunctions = chart.grahas
      .filter((g) => g.name !== name && Math.floor(norm360(g.abs) / 30) === node.sign)
      .map((g) => {
        const gAbs = norm360(g.abs);
        const raw = Math.abs(gAbs - abs);
        return { name: g.name, abs: gAbs, degree: gAbs % 30, orb: Math.min(raw, 360 - raw) };
      })
      .sort((a, b) => a.orb - b.orb);
    node.withLagna = node.sign === lagnaSign;
    return node;
  };

  const rahu = buildNode("Rahu");
  const ketu = buildNode("Ketu");
  const axis = `${rahu.house}-${ketu.house}`;

  const conjText = (node) =>
    node.conjunctions.length
      ? `${node.name} shares ${node.signName} with ${node.conjunctions.map((c) => c.name).join(", ")}; read the node together with ${node.conjunctions.length === 1 ? "that graha" : "those grahas"}.`
      : `${node.name} has no graha sharing its sign.`;

  return {
    axis,
    axisType: axis,
    rahu,
    ketu,
    oppositeCheck: {
      signDifference: ((ketu.sign - rahu.sign) % 12 + 12) % 12,
      houseDifference: ((ketu.house - rahu.house) % 12 + 12) % 12,
      longitudeDifference: norm360(ketu.abs - rahu.abs),
    },
    interpretation: {
      tradition: [
        `Rahu in the ${ordinal(rahu.house)} house (${rahu.signName}) and Ketu in the ${ordinal(ketu.house)} house (${ketu.signName}): the ${axis} axis. House results for the nodes are given in Phaladeepika ch. 8, which also reads Rahu as Saturn-like and Ketu as Mars-like.`,
        `Rahu's dispositor ${rahu.dispositor.name} sits in the ${ordinal(rahu.dispositor.house)} house (${rahu.dispositor.signName}); Ketu's dispositor ${ketu.dispositor.name} sits in the ${ordinal(ketu.dispositor.house)} house (${ketu.dispositor.signName}). Traditional reading follows the dispositor for how each node expresses itself.`,
        conjText(rahu),
        conjText(ketu),
      ],
      modern: [
        `Modern axis reading (labelled modern; no classical verse verified): attention and appetite tend to gather around ${HOUSE_THEMES[rahu.house - 1]} (Rahu, ${ordinal(rahu.house)} house), while ${HOUSE_THEMES[ketu.house - 1]} (Ketu, ${ordinal(ketu.house)} house) may feel familiar and less chased. This is a theme to reflect on, not a prediction and not a defect.`,
        `Rahu in ${rahu.nakshatra.name} pada ${rahu.nakshatra.pada} (lord ${rahu.nakshatra.lord}) and Ketu in ${ketu.nakshatra.name} pada ${ketu.nakshatra.pada} (lord ${ketu.nakshatra.lord}) colour the axis by those stars and link it to the Vimshottari periods of their lords.`,
      ],
    },
    notes: [
      "The 12 axis placements are plain house placements; no named classical '12 types' system was found in KundliVed research (2026-12-24, §8).",
      "Kaal Sarp is not computed here: it is a later, 20th-century popular construct absent from the classical texts checked, and this section uses no fear or remedy-selling framing.",
      "Node dignity (exaltation/own sign) is disputed between BPHS and Jataka Parijata, so no dignity claim is made.",
      `Lagna ${SIGNS[lagnaSign]} ${round2(lagnaAbs % 30)}°; houses are whole-sign from Lagna.`,
    ],
    sources: SOURCES,
  };
}

const ordinal = (n) => `${n}${["th", "st", "nd", "rd"][(n % 100 > 10 && n % 100 < 14) || n % 10 > 3 ? 0 : n % 10]}`;
const round2 = (x) => Math.round(x * 100) / 100;

/**
 * Tara of a nakshatra counted from the Moon's nakshatra (Tara Bala):
 * count 1..27 from the birth star, folded into the 9-tara cycle.
 */
export function taraFromMoon(moonNakIndex, nakIndex) {
  for (const [label, v] of [["moonNakIndex", moonNakIndex], ["nakIndex", nakIndex]]) {
    if (!Number.isInteger(v) || v < 0 || v > 26) {
      throw new TypeError(`taraFromMoon: ${label} must be an integer 0–26, got ${JSON.stringify(v)}`);
    }
  }
  const count = ((nakIndex - moonNakIndex) % 27 + 27) % 27 + 1;
  const taraNumber = ((count - 1) % 9) + 1;
  return {
    count,
    taraNumber,
    name: TARA_NAMES[taraNumber - 1],
    quality: TARA_QUALITY[taraNumber - 1],
    source: "Tara Bala — Muhurta Chintamani ch. 4.11–13 (research report 2026-12-24, §9); grading is traditional, stated without fear framing.",
  };
}

// Water–fire junctions: Pisces->Aries (0°), Cancer->Leo (120°),
// Scorpio->Sagittarius (240°). The modern gandanta zone is the last
// 3°20' before and first 3°20' after each junction (one pada each side).
const GANDANTA_JUNCTIONS = [
  { at: 0, label: "Revati → Ashwini (Pisces → Aries)" },
  { at: 120, label: "Ashlesha → Magha (Cancer → Leo)" },
  { at: 240, label: "Jyeshtha → Moola (Scorpio → Sagittarius)" },
];
export const GANDANTA_ZONE_DEG = NAK_SPAN / 4; // 3°20'

export function gandantaOf(abs) {
  if (typeof abs !== "number" || !Number.isFinite(abs)) {
    throw new TypeError(`gandantaOf: abs must be a finite number, got ${JSON.stringify(abs)}`);
  }
  const a = norm360(abs);
  let nearest = null;
  for (const j of GANDANTA_JUNCTIONS) {
    const raw = Math.abs(a - j.at);
    const distance = Math.min(raw, 360 - raw);
    if (!nearest || distance < nearest.distanceDeg) {
      nearest = { junction: j.label, junctionAt: j.at, distanceDeg: distance };
    }
  }
  return {
    flag: nearest.distanceDeg <= GANDANTA_ZONE_DEG,
    ...nearest,
    zoneDeg: GANDANTA_ZONE_DEG,
    side: nearest.distanceDeg === 0 ? "exact junction"
      : norm360(a - nearest.junctionAt) < 180 ? "after junction (fire side)" : "before junction (water side)",
    source: "Water–fire sign junctions; modern 3°20' (one pada) zone each side. Classical ghatika measure (Hora Sara 1.14) noted in research but not implemented — extent unverified.",
  };
}

/**
 * Nakshatra deep layer: one row per point (Lagna + 9 grahas) with
 * nakshatra, pada, pada-navamsa sign, nakshatra/Vimshottari lord, tara
 * from the Moon's nakshatra, and gandanta flag; plus an honest
 * Sarvatobhadra note (described, not computed — grid unverified).
 */
export function nakshatraDeep(chart) {
  const { lagnaAbs, lagnaSign, byName } = checkChart(chart);
  if (!byName.has("Moon")) throw new TypeError("nakshatraDeep: chart.grahas is missing Moon (tara is counted from the Moon's nakshatra)");
  const moonNak = nakshatraOf(norm360(byName.get("Moon").abs));

  const points = [{ name: "Lagna", abs: lagnaAbs },
    ...chart.grahas.map((g) => ({ name: g.name, abs: norm360(g.abs) }))];

  const rows = points.map(({ name, abs }) => {
    const base = describePoint(name, abs, lagnaSign);
    const nak = nakshatraOf(abs);
    const padaNavamsa = navamsaSign(abs);
    return {
      ...base,
      nakshatra: {
        index: nak.index,
        name: nak.name,
        pada: nak.pada,
        lord: nak.lord,
        withinDeg: nak.within,
        padaNavamsaSign: padaNavamsa,
        padaNavamsaSignName: SIGNS[padaNavamsa],
      },
      // The nakshatra lord IS the Vimshottari lord of that star
      // (BPHS ch. 46): the link is the dasha period it governs.
      vimshottari: { lord: nak.lord, years: VIM_YEARS[nak.lord], cycleIndex: VIM_ORDER.indexOf(nak.lord) },
      taraFromMoon: taraFromMoon(moonNak.index, nak.index),
      gandanta: gandantaOf(abs),
      source: "Nakshatra/pada from longitude (27 x 13°20'); pada-navamsa sign by the classical navamsa rule; lord by the Vimshottari cycle (BPHS ch. 46).",
    };
  });

  return {
    moonNakshatra: { index: moonNak.index, name: moonNak.name, pada: moonNak.pada, lord: moonNak.lord },
    lagnaNakshatra: rows[0].nakshatra,
    rows,
    gandantaPoints: rows.filter((r) => r.gandanta.flag).map((r) => r.name),
    sarvatobhadra: {
      implemented: false,
      note: "Sarvatobhadra Chakra is a classical 9x9 grid (28 nakshatras, 12 signs, vedha lines) used for transits and muhurta. Its cell layout was not verified in KundliVed research ('only with verified grid'), so it is described here and not computed, rather than drawn from an unchecked table.",
      source: "Research report 2026-12-24, §9; more-solid-works report (Sarvatobhadra only with verified grid).",
    },
    notes: [
      "Tara is counted from the Moon's nakshatra (birth star); the Moon itself is always Janma tara by construction.",
      "Gandanta flags use the modern 3°20' zone either side of a water–fire junction; a flag is a traditional caution marker, not a prediction of harm.",
      "No source was found for a nakshatra '12H -> 12C' method, so nothing here presents it as classical; every row above is from the sourced techniques named in SOURCES.",
    ],
    sources: SOURCES,
  };
}

export { NAKSHATRAS };
