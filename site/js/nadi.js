// KundliVed — Nadi: three different things, kept separate and labelled.
//
//   1. Bhrigu Nandi Nadi (BNN) — R. G. Rao's 20th-century rule system
//      (not a palm leaf, not classical BPHS). Lagna/houses are not
//      primary; a karaka (significator) graha is read together with the
//      grahas linked to it by sign sambandha, and timing is taken from
//      Jupiter/Saturn transits contacting natal grahas. This module
//      returns the linkage DATA and plain-words lines generated from
//      those facts. It does not state outcomes and makes no promise
//      about any life event; there is no lifespan/death reading here.
//   2. Nadi amsa — Chandra Kala Nadi / Deva Keralam: 150 divisions per
//      sign. Both documented schemes are computed: the EQUAL scheme
//      (12 arcmin each) and the UNEQUAL shodashavarga-union scheme
//      (the union of the 16 varga division cut-points inside a sign,
//      which gives exactly 150 intervals of 1'40" to 30'). Amsa NAME
//      lists differ by authority (C. G. Rajan vs Deva Keralam via
//      Santhanam, diverging from No. 6) and neither list is reproduced
//      here, so names are returned as null / data-pending rather than
//      invented, and no name-meaning is ever generated: Deva Keralam
//      is a corpus of specific horoscope delineations keyed by lagna +
//      amsa + navamsa, not a "name means X" dictionary.
//   3. Palm-leaf Nadi — a manuscript-lookup tradition, NOT computable
//      from birth data. PALM_LEAF_GUIDE is an educational guide only:
//      how a real reading proceeds, fraud warnings, questions to ask.
//      No leaf, no names and no past-life account is generated.
//
// Pure functions, no DOM. Chart shape is the kundli.js computeChart
// result: chart.lagna {abs, sign, degree, nakshatra} and
// chart.grahas[] {name, abs, sign, signName, degree, house,
// retrograde, nakshatra {index, name, pada, lord, within}, d9Sign}.
// Verified in tests/verify-nadi.mjs by independent recomputation.

import { SIGNS, norm360 } from "./kundli.js";

/* ------------------------------------------------------------------ */
/* Sources (printed with the results; own-words summaries only)        */
/* ------------------------------------------------------------------ */
export const SOURCES = [
  {
    id: "rao-bnn",
    citation: "R. G. Rao, Bhrigu Nandi Nadi (500+ example horoscopes; imprint unverified from scan) — karaka method, 1-5-9 / 2-12 / 7th links, Jupiter/Saturn transit timing.",
    url: "https://archive.org/stream/bhrigu-nandi-nadi/Bhrigu%20Nandi%20Nadi_djvu.txt",
    usedFor: "BNN karaka table and linkage rules",
  },
  {
    id: "rao-fundamentals",
    citation: "R. G. Rao, Fundamentals of Rao's System of Nadi Astrology, Chs. 7-14 — direction clusters (pp. 16-18), exchange relocation (Ch. 11), retrograde rear-sign aspect at half strength (Ch. 12), degree sequence (Chs. 9-10).",
    url: "https://archive.org/stream/jyotishfundamentals-of-rao39s-system-of-nadi/jyotishfundamentals-of-rao39s-system-of-nadi_djvu.txt",
    usedFor: "BNN direction clusters, exchange, retrograde rule, degree order",
  },
  {
    id: "rao-essence",
    citation: "R. G. Rao, Essence of Nadi Astrology (2007).",
    usedFor: "BNN method corroboration",
  },
  {
    id: "patel-nadi",
    citation: "C. S. Patel, Nadi Astrology, Ch. I (15 Sanskrit name-verses, Adyar MS) and Ch. II (amsa scheme discussion).",
    url: "https://www.everand.com/book/752818063/Nadi-Astrology",
    usedFor: "Nadi-amsa schemes and naming order",
  },
  {
    id: "raveendran-2025",
    citation: "Raveendran, International Journal of Jyotish Research 2025;10(2):62-76, Tables 1-3 — equal vs unequal shodashavarga-union amsa schemes and both name lists.",
    url: "https://www.jyotishajournal.com/pdf/2025/vol10issue2/PartB/10-2-3-179.pdf",
    usedFor: "Nadi-amsa interval schemes (150 intervals, 1'40\"-30' unequal)",
  },
  {
    id: "deva-keralam",
    citation: "Chandra Kala Nadi / Deva Keralam, ed./tr. R. Santhanam, Sagar, Books I-III (1992-94); GOML Sanskrit printing 1952/56. A corpus of specific horoscope delineations keyed by lagna + amsa + navamsa — not a name-meaning dictionary.",
    url: "https://archive.org/download/ckn-3/Chandrakala%20Nadi%202_text.pdf",
    usedFor: "Nadi-amsa context; why no name meanings are generated",
  },
  {
    id: "saptarishi-goml",
    citation: "Saptarishi Nadi, Mesha volume, ed. Natesan (Madras GOML, MGOS LXXXII, 1951); manuscript purchased by GOML in 1914-15. The documented printed core of the palm-leaf tradition.",
    url: "https://archive.org/stream/mgos_20190802/Mesha%201%20of%203_djvu.txt",
    usedFor: "Palm-leaf guide: documented manuscripts and kandam topics",
  },
  {
    id: "ocean-of-wisdom",
    citation: "Ocean of Wisdom, Nadi astrology overview and quantitative test of BNN-style rules (138 lives / 281 events, scored about chance).",
    url: "https://www.oceanofwisdom.site/jyotish/nadi.html",
    usedFor: "BNN evidence note",
  },
  {
    id: "jhora-precedent",
    citation: "Jagannatha Hora feature list — software precedent of offering both amsa schemes x both name lists, user-selectable and labelled.",
    url: "https://www.vedicastrologer.org/jh/features.htm",
    usedFor: "Labelling precedent for amsa schemes",
  },
];

/* ------------------------------------------------------------------ */
/* 1. Bhrigu Nandi Nadi (R. G. Rao) — karaka linkage data              */
/* ------------------------------------------------------------------ */

// Karaka table as used by this panel (Rao, Bhrigu Nandi Nadi p. 15
// tradition, with caste/religion entries stripped and gendered entries
// replaced by the non-gendered topic). Saturn is profession and
// long-term work only — this module makes no lifespan/death reading.
export const KARAKAS = [
  { graha: "Sun", topics: ["father", "soul"], topicLabel: "father / soul" },
  { graha: "Moon", topics: ["mother", "mind"], topicLabel: "mother / mind" },
  { graha: "Mars", topics: ["siblings", "land"], topicLabel: "siblings / land" },
  { graha: "Mercury", topics: ["intellect", "friends"], topicLabel: "intellect / friends" },
  { graha: "Jupiter", topics: ["children", "wisdom"], topicLabel: "children / wisdom" },
  { graha: "Venus", topics: ["spouse", "comfort"], topicLabel: "spouse / comfort" },
  { graha: "Saturn", topics: ["profession", "long-term work"], topicLabel: "profession / long-term work" },
  { graha: "Rahu", topics: ["foreign", "unconventional"], topicLabel: "foreign / unconventional" },
  { graha: "Ketu", topics: ["detachment"], topicLabel: "detachment" },
];
const KARAKA_BY_GRAHA = Object.fromEntries(KARAKAS.map((k) => [k.graha, k]));

// Sign lords for exchange (parivartana) detection. Rahu/Ketu hold no
// sign lordship in this scheme, so they never form an exchange here.
export const BNN_SIGN_LORDS = [
  "Mars", "Venus", "Mercury", "Moon", "Sun", "Mercury",
  "Venus", "Mars", "Jupiter", "Saturn", "Saturn", "Jupiter",
];

const rel = (fromSign, toSign) => ((toSign - fromSign) % 12 + 12) % 12 + 1; // 1..12
const signName = (sign) => SIGNS[((sign % 12) + 12) % 12];
const fmtDeg = (d) => `${d.toFixed(2)}°`;

// Direction families (Rao, Fundamentals pp. 16-18): every other graha
// falls in exactly one family relative to a karaka.
const DIRECTION_FAMILIES = [
  { key: "1-5-9", relations: [1, 5, 9], label: "trinal (1-5-9)" },
  { key: "2-6-10", relations: [2, 6, 10], label: "2-6-10 direction" },
  { key: "3-7-11", relations: [3, 7, 11], label: "3-7-11 (opposite direction, incl. 7th)" },
  { key: "4-8-12", relations: [4, 8, 12], label: "4-8-12 direction" },
];

function grahaFacts(chart) {
  if (!chart || !Array.isArray(chart.grahas)) {
    throw new TypeError("bnnDeepReading: chart.grahas array is required");
  }
  return chart.grahas.map((g) => {
    const abs = norm360(g.abs);
    const sign = Number.isInteger(g.sign) ? ((g.sign % 12) + 12) % 12 : Math.floor(abs / 30);
    return {
      name: g.name,
      abs,
      sign,
      signName: g.signName || signName(sign),
      degree: typeof g.degree === "number" ? g.degree : abs % 30,
      house: typeof g.house === "number" ? g.house : null,
      retrograde: g.retrograde === true,
      nakshatra: g.nakshatra && g.nakshatra.name
        ? { index: g.nakshatra.index, name: g.nakshatra.name, pada: g.nakshatra.pada }
        : null,
    };
  });
}

function linkEntry(karaka, other) {
  const relation = rel(karaka.sign, other.sign);
  const family = DIRECTION_FAMILIES.find((f) => f.relations.includes(relation));
  return {
    graha: other.name,
    topics: KARAKA_BY_GRAHA[other.name]?.topics ?? [],
    topicLabel: KARAKA_BY_GRAHA[other.name]?.topicLabel ?? "",
    sign: other.sign,
    signName: other.signName,
    degree: other.degree,
    relation, // house-distance 1..12 from the karaka's sign
    directionFamily: family.key,
    sameSign: relation === 1,
    // Within-sign degree separation; only meaningful for conjunction.
    degreeSeparation: relation === 1 ? Math.abs(other.degree - karaka.degree) : null,
    retrograde: other.retrograde,
    // A retrograde graha is read as aspecting the sign behind it at
    // half strength (Rao, Fundamentals Ch. 12). That rear aspect
    // falls on this karaka exactly when the retrograde graha sits in
    // the 2nd sign from the karaka.
    retrogradeRearAspectOnKaraka: other.retrograde && relation === 2,
    strength: other.retrograde && relation === 2 ? 0.5 : 1,
  };
}

function linksFor(karaka, grahas) {
  const others = grahas.filter((g) => g.name !== karaka.name);
  const entries = others.map((o) => linkEntry(karaka, o));
  const pick = (rels) => entries.filter((e) => rels.includes(e.relation));
  const directionClusters = {};
  for (const fam of DIRECTION_FAMILIES) {
    directionClusters[fam.key] = pick(fam.relations);
  }
  return {
    // Conjunction = same sign (relation 1); it is also part of the
    // 1-5-9 trinal set, listed separately because Rao reads same-sign
    // grahas together first, in degree sequence.
    conjunction: pick([1]),
    trinal159: pick([1, 5, 9]),
    // 2nd = the sign ahead of the karaka ("front" flank), 12th = the
    // sign behind it ("rear" flank). Any strength asymmetry between
    // 2nd and 12th is a later school rule, not Rao-verbatim, so no
    // asymmetry is applied here — the flank is labelled as data only.
    adjacent212: pick([2, 12]).map((e) => ({
      ...e,
      flank: e.relation === 2 ? "front (2nd, ahead)" : "rear (12th, behind)",
    })),
    seventh: pick([7]),
    // 3-7-11 opposite-direction family; the 7th above is part of it.
    triad3711: pick([3, 7, 11]),
    directionClusters,
  };
}

// Sign exchange (parivartana): A sits in a sign ruled by B while B
// sits in a sign ruled by A. Rao (Fundamentals Ch. 11) reads each
// such graha as if relocated into the other's sign.
function exchangeFor(karaka, grahas) {
  const lordOfKarakaSign = BNN_SIGN_LORDS[karaka.sign];
  if (lordOfKarakaSign === karaka.name) return null; // own sign
  const partner = grahas.find((g) => g.name === lordOfKarakaSign);
  if (!partner) return null;
  if (BNN_SIGN_LORDS[partner.sign] !== karaka.name) return null;
  const relocated = { ...karaka, sign: partner.sign, signName: partner.signName };
  const relocatedLinks = linksFor(relocated, grahas.filter((g) => g.name !== partner.name));
  return {
    with: partner.name,
    karakaSign: karaka.sign,
    karakaSignName: karaka.signName,
    partnerSign: partner.sign,
    partnerSignName: partner.signName,
    relocatedSign: partner.sign,
    relocatedSignName: partner.signName,
    note: `Exchange: ${karaka.name} is in ${partner.name}'s sign (${karaka.signName}) and ${partner.name} is in ${karaka.name}'s sign (${partner.signName}). Rao (Fundamentals Ch. 11) reads each as if relocated into the other's sign; the relocated trinal links below are data for that reading.`,
    relocatedTrinal159: relocatedLinks.trinal159,
    relocatedAdjacent212: relocatedLinks.adjacent212,
  };
}

function plainLines(karaka, facts, links, exchange, rearSign) {
  const lines = [];
  lines.push(
    `${karaka.graha} — the ${karaka.topicLabel} karaka in Rao's table — is in ${facts.signName} at ${fmtDeg(facts.degree)}${facts.retrograde ? ", retrograde" : ""}.`,
  );
  const names = (arr) => arr.map((e) => `${e.graha} in ${e.signName}`).join(", ");
  if (links.conjunction.length) {
    lines.push(`Same sign as ${karaka.graha}: ${names(links.conjunction)}. Rao reads same-sign grahas together, in degree sequence.`);
  }
  const trinalOnly = links.trinal159.filter((e) => e.relation !== 1);
  if (trinalOnly.length) {
    lines.push(`Linked to ${karaka.graha} by trine (5th/9th sign): ${names(trinalOnly)}.`);
  }
  if (!links.trinal159.length) {
    lines.push(`No graha is in the 1st, 5th or 9th sign from ${karaka.graha}, so its trinal cluster is empty in this chart.`);
  }
  if (links.adjacent212.length) {
    const flanked = links.adjacent212
      .map((e) => `${e.graha} in ${e.signName} (${e.flank})`).join(", ");
    lines.push(`Flanking ${karaka.graha} in the 2nd/12th signs: ${flanked}.`);
  }
  if (links.seventh.length) {
    lines.push(`Opposite ${karaka.graha} (7th sign): ${names(links.seventh)}.`);
  }
  const triadOnly = links.triad3711.filter((e) => e.relation !== 7);
  if (triadOnly.length) {
    lines.push(`In the 3-7-11 opposite-direction family from ${karaka.graha} (3rd/11th signs): ${names(triadOnly)}.`);
  }
  if (exchange) lines.push(exchange.note);
  if (rearSign.applies) {
    lines.push(
      `${karaka.graha} is retrograde, so in Rao's rule it also aspects the sign behind it, ${rearSign.rearSignName}, at half strength${rearSign.grahasThere.length ? ` — grahas there: ${rearSign.grahasThere.join(", ")}` : " — no graha is there in this chart"}.`,
    );
  }
  return lines;
}

/**
 * Approximate ages at which a slow graha returns to its natal
 * longitude (mean period). The return to the natal SIGN begins
 * somewhat earlier, depending on the natal degree; actual ingress
 * dates vary with the graha's varying speed and need an ephemeris.
 * Rao's own shortcut (age about 12 x (round - 1) + signs travelled)
 * can be up to about 2 years out — these mean-period ages are
 * labelled approximate for the same reason.
 */
function roundAges(birthYear, periodYears, count) {
  if (!Number.isFinite(birthYear)) throw new TypeError("birthYear must be a finite number");
  const n = Number.isInteger(count) && count > 0 ? count : 7;
  return Array.from({ length: n }, (_, i) => {
    const ageYears = periodYears * (i + 1);
    return {
      round: i + 1,
      ageYears: Math.round(ageYears * 100) / 100,
      calendarYear: Math.round((birthYear + ageYears) * 100) / 100,
      approximate: true,
    };
  });
}
export function jupiterRoundAges(birthYear, count = 7) {
  return roundAges(birthYear, 11.862, count); // Jupiter mean sidereal period, years
}
export function saturnRoundAges(birthYear, count = 4) {
  return roundAges(birthYear, 29.447, count); // Saturn mean sidereal period, years
}

/**
 * BNN deep reading data for a chart.
 * opts: {
 *   birthYear?: number,          // for ages
 *   birthJD?: number,            // alternative: Julian Day (UT); year derived approximately
 *   transitEvents?: [{ graha, sign, startYear, endYear? }],
 *     // Caller-supplied sign-ingress events (e.g. from an ephemeris).
 *     // This pure module does not compute ingress dates itself.
 * }
 */
export function bnnDeepReading(chart, opts = {}) {
  const grahas = grahaFacts(chart);
  const byName = Object.fromEntries(grahas.map((g) => [g.name, g]));

  // Degree order: grahas by degree-in-sign, highest first (the
  // sequence Rao's degree-order/shielding discussion works from,
  // Fundamentals Chs. 9-10; presented as data, no shielding verdict).
  const degreeOrder = [...grahas]
    .sort((a, b) => b.degree - a.degree)
    .map((g, i) => ({
      rank: i + 1, graha: g.name, sign: g.sign, signName: g.signName,
      degree: g.degree, retrograde: g.retrograde,
    }));
  const rankOf = Object.fromEntries(degreeOrder.map((r) => [r.graha, r.rank]));

  const karakas = KARAKAS
    .filter((k) => byName[k.graha])
    .map((k) => {
      const facts = byName[k.graha];
      const links = linksFor(facts, grahas);
      const exchange = exchangeFor(facts, grahas);
      const rearSignIndex = ((facts.sign - 1) % 12 + 12) % 12;
      const rearSign = {
        applies: facts.retrograde,
        rearSign: rearSignIndex,
        rearSignName: signName(rearSignIndex),
        grahasThere: grahas
          .filter((g) => g.name !== facts.name && g.sign === rearSignIndex)
          .map((g) => g.name),
        strength: 0.5,
        note: facts.retrograde
          ? "Retrograde rear-sign aspect at half strength (Rao, Fundamentals Ch. 12). For Rahu/Ketu the engine always flags retrograde (mean node); applying this rule to the nodes is school-dependent and is shown as data only."
          : "Not retrograde: no rear-sign aspect in Rao's rule.",
      };
      // Same-sign degree sequence, ascending degree (data only).
      const sameSignSequence = grahas
        .filter((g) => g.sign === facts.sign)
        .sort((a, b) => a.degree - b.degree)
        .map((g) => ({ graha: g.name, degree: g.degree, retrograde: g.retrograde }));
      return {
        graha: k.graha,
        topics: k.topics,
        topicLabel: k.topicLabel,
        sign: facts.sign,
        signName: facts.signName,
        degree: facts.degree,
        house: facts.house,
        retrograde: facts.retrograde,
        nakshatra: facts.nakshatra,
        degreeRank: rankOf[k.graha],
        sameSignSequence,
        links,
        exchange,
        retrogradeRearSign: rearSign,
        lines: plainLines(k, facts, links, exchange, rearSign),
      };
    });

  // Exchange pairs, de-duplicated (each pair appears from both sides).
  const exchangePairs = [];
  const seenPair = new Set();
  for (const k of karakas) {
    if (!k.exchange) continue;
    const key = [k.graha, k.exchange.with].sort().join("-");
    if (seenPair.has(key)) continue;
    seenPair.add(key);
    exchangePairs.push({
      pair: [k.graha, k.exchange.with],
      signs: [k.exchange.karakaSignName, k.exchange.partnerSignName],
    });
  }

  const birthYear = Number.isFinite(opts.birthYear)
    ? opts.birthYear
    : Number.isFinite(opts.birthJD)
      ? 2000 + (opts.birthJD - 2451545.0) / 365.2425 // approximate year from JD
      : null;

  // Transit contacts from caller-supplied ingress events: a transiting
  // Jupiter/Saturn (or any graha the caller passes) contacts natal
  // grahas in its own sign and the 5th/9th (trinal), 2nd/12th
  // (adjacent) and 7th signs from the transit sign.
  const transitEvents = Array.isArray(opts.transitEvents) ? opts.transitEvents : [];
  const transitContacts = transitEvents.map((ev) => {
    if (!ev || typeof ev.graha !== "string" || !Number.isInteger(ev.sign)
        || ev.sign < 0 || ev.sign > 11 || !Number.isFinite(ev.startYear)) {
      throw new TypeError("transitEvents entries need {graha, sign 0-11, startYear}");
    }
    const contacts = grahas
      .map((g) => ({ g, relation: rel(ev.sign, g.sign) }))
      .filter(({ relation }) => [1, 5, 9, 2, 12, 7].includes(relation))
      .map(({ g, relation }) => ({
        natalGraha: g.name,
        natalTopics: KARAKA_BY_GRAHA[g.name]?.topics ?? [],
        natalTopicLabel: KARAKA_BY_GRAHA[g.name]?.topicLabel ?? "",
        natalSign: g.sign,
        natalSignName: g.signName,
        relation,
        contactType: relation === 1 ? "same sign"
          : [5, 9].includes(relation) ? "trinal (5th/9th)"
          : [2, 12].includes(relation) ? "adjacent (2nd/12th)"
          : "opposite (7th)",
      }));
    return {
      transitGraha: ev.graha,
      transitSign: ev.sign,
      transitSignName: signName(ev.sign),
      startYear: ev.startYear,
      endYear: Number.isFinite(ev.endYear) ? ev.endYear : null,
      ageAtStart: birthYear === null ? null : Math.round((ev.startYear - birthYear) * 10) / 10,
      contacts,
    };
  });

  return {
    system: "Bhrigu Nandi Nadi (BNN)",
    label: "R. G. Rao's 20th-century rule system — a modern systematisation, not a palm leaf and not classical BPHS. Lagna and houses are not primary in this method; each karaka is read with its linked grahas, timed by Jupiter/Saturn transits.",
    karakas,
    degreeOrder,
    exchangePairs,
    transitContacts,
    transitNote: transitEvents.length
      ? "Transit contacts use caller-supplied sign-ingress years; this module does not compute ephemeris ingress dates."
      : "No transit events supplied. Exact Jupiter/Saturn sign-ingress dates need an ephemeris; pass opts.transitEvents [{graha, sign, startYear}] to list contact ages. Mean-period round ages below are approximate only.",
    jupiterRounds: birthYear === null ? null : jupiterRoundAges(birthYear),
    saturnRounds: birthYear === null ? null : saturnRoundAges(birthYear),
    roundAgesNote: "Round ages use mean periods (Jupiter 11.862 y, Saturn 29.447 y) to return to the natal longitude and are approximate: entry into the natal sign begins earlier, and real ingress dates vary. Rao's shortcut can be up to about 2 years out; use ephemeris dates for anything precise.",
    evidenceNote: "Evidence: no controlled accuracy study of BNN was found in the sources read. The one quantitative test reported (Ocean of Wisdom, 138 lives / 281 events) scored about chance. Treat this panel as a labelled traditional rule system and its linkage data, not as a verified predictor: the lines state chart facts and Rao's reading frame, and do not state that any event will happen.",
    sources: SOURCES.filter((s) => ["rao-bnn", "rao-fundamentals", "rao-essence", "ocean-of-wisdom"].includes(s.id)),
  };
}

/* ------------------------------------------------------------------ */
/* 2. Nadi amsa — Chandra Kala Nadi, both schemes                      */
/* ------------------------------------------------------------------ */

// The 16 shodashavarga divisions whose equal-division cut-points,
// unioned inside one sign, give the unequal scheme's 150 intervals.
export const SHODASHAVARGA_DIVISIONS = [1, 2, 3, 4, 7, 9, 10, 12, 16, 20, 24, 27, 30, 40, 45, 60];

export const AMSA_SCHEME_NOTE =
  "Two documented Chandra Kala Nadi schemes, both computed and labelled: EQUAL (150 divisions of 12 arcmin per sign) and UNEQUAL shodashavarga-union (union of the 16 varga cut-points D1-D60 inside a sign = exactly 150 intervals, 1'40\" to 30' wide). Naming order by sign type: movable signs run 1 to 150 from the sign start, fixed signs 150 down to 1, dual signs 76 to 150 then 1 to 75. The two published name lists (C. G. Rajan vs Deva Keralam via Santhanam) diverge from No. 6 and neither is reproduced here, so the amsa name is data-pending (null) and no name-meaning is generated. Boundary seconds use an assumed Lagna rate of about 1 degree per 4 minutes of birth time (12 arcmin in about 48 seconds); the true Lagna rate varies with sign and latitude, and for a graha the figure is only a Lagna-rate scale reference, since a graha itself moves far more slowly.";

const gcd = (a, b) => (b === 0 ? a : gcd(b, a % b));

// Unequal intervals, built once from exact fractions k/n.
const UNEQUAL_INTERVALS = (() => {
  const cuts = new Map(); // reduced fraction key -> {num, den, cutBy[]}
  for (const n of SHODASHAVARGA_DIVISIONS) {
    for (let k = 0; k < n; k++) {
      const d = gcd(k, n);
      const key = `${k / d}/${n / d}`;
      if (!cuts.has(key)) cuts.set(key, { num: k / d, den: n / d, cutBy: [] });
      cuts.get(key).cutBy.push(`D${n}`);
    }
  }
  const starts = [...cuts.values()].sort((a, b) => a.num / a.den - b.num / b.den);
  return starts.map((c, i) => {
    const startDeg = (c.num / c.den) * 30;
    const endDeg = i + 1 < starts.length ? (starts[i + 1].num / starts[i + 1].den) * 30 : 30;
    return {
      positionInSign: i + 1,
      startDeg,
      endDeg,
      widthArcmin: (endDeg - startDeg) * 60,
      cutBy: c.cutBy,
    };
  });
})();

/** The 150 unequal shodashavarga-union intervals of one sign (copy). */
export function unequalAmsaIntervals() {
  return UNEQUAL_INTERVALS.map((iv) => ({ ...iv, cutBy: [...iv.cutBy] }));
}

// Named amsa number from interval position, by sign modality:
// movable (sign % 3 == 0): 1->150; fixed (1): 150->1;
// dual (2): 76->150 over the first half, then 1->75.
function amsaNumberFor(sign, positionInSign) {
  const modality = sign % 3;
  if (modality === 0) return positionInSign;
  if (modality === 1) return 151 - positionInSign;
  return positionInSign <= 75 ? 75 + positionInSign : positionInSign - 75;
}
const NAMING_ORDER = ["movable: 1 to 150", "fixed: 150 down to 1", "dual: 76 to 150, then 1 to 75"];

function amsaDetail(scheme, sign, degreeInSign, positionInSign, startDeg, endDeg, cutBy) {
  const widthArcmin = (endDeg - startDeg) * 60;
  const offsetArcmin = (degreeInSign - startDeg) * 60;
  const toEndArcmin = (endDeg - degreeInSign) * 60;
  const boundaryDistanceArcmin = Math.min(offsetArcmin, toEndArcmin);
  const frac = (widthArcmin > 0 ? offsetArcmin / widthArcmin : 0) + 1e-9; // epsilon: exact half/quarter edges fall in the later part
  return {
    scheme,
    positionInSign, // 1..150 counted from the sign start
    amsaNumber: amsaNumberFor(sign, positionInSign), // named number, 1..150
    namingOrder: NAMING_ORDER[sign % 3],
    name: null, // name lists diverge by authority; not reproduced
    nameStatus: "data-pending: two published name lists (Rajan vs Deva Keralam/Santhanam) diverge from No. 6; number only, no invented name or meaning",
    intervalStartDeg: startDeg,
    intervalEndDeg: endDeg,
    widthArcmin,
    offsetArcmin,
    boundaryDistanceArcmin,
    boundarySide: offsetArcmin <= toEndArcmin ? "start" : "end",
    // Assumed Lagna rate 1 deg / 4 min of birth time = 15 arcmin per
    // minute = 4 seconds of birth time per arcmin (see scheme note).
    boundarySecondsLagnaRate: boundaryDistanceArcmin * 4,
    sensitive: boundaryDistanceArcmin < 2,
    // Within-amsa subdivision, data only: Purva/Uttar half and the
    // quarter (varna quarter in the corpus keying; which varna is not
    // assigned here because the sources read do not fix the mapping).
    half: frac < 0.5 ? "Purva" : "Uttar",
    quarter: Math.min(4, Math.floor(frac * 4) + 1),
    ...(cutBy ? { cutBy } : {}),
  };
}

/**
 * Nadi amsa of an absolute sidereal longitude, both schemes.
 * Returns position and named number per scheme, interval, boundary
 * distance (arcmin and Lagna-rate seconds of birth time), half and
 * quarter. Name is null/data-pending — see AMSA_SCHEME_NOTE.
 */
export function nadiAmsa(absLongitude) {
  if (!Number.isFinite(absLongitude)) {
    throw new TypeError("nadiAmsa: absLongitude must be a finite number");
  }
  const abs = norm360(absLongitude);
  const sign = Math.floor(abs / 30);
  const degreeInSign = abs - sign * 30;

  // Equal scheme: 150 x 12 arcmin (0.2 degree).
  const eqPos = Math.min(150, Math.floor(degreeInSign / 0.2 + 1e-9) + 1);
  const equal = amsaDetail(
    "equal", sign, degreeInSign, eqPos, (eqPos - 1) * 0.2, eqPos * 0.2, null,
  );

  // Unequal scheme: binary search the union intervals.
  let lo = 0, hi = UNEQUAL_INTERVALS.length - 1;
  while (lo < hi) {
    const mid = Math.floor((lo + hi + 1) / 2);
    if (UNEQUAL_INTERVALS[mid].startDeg <= degreeInSign + 1e-12) lo = mid;
    else hi = mid - 1;
  }
  const iv = UNEQUAL_INTERVALS[lo];
  const unequal = amsaDetail(
    "unequal-shodashavarga-union", sign, degreeInSign,
    iv.positionInSign, iv.startDeg, iv.endDeg, [...iv.cutBy],
  );

  return {
    abs,
    sign,
    signName: signName(sign),
    signType: ["movable", "fixed", "dual"][sign % 3],
    degreeInSign,
    equal,
    unequal,
    schemeNote: AMSA_SCHEME_NOTE,
    sources: SOURCES.filter((s) => ["patel-nadi", "raveendran-2025", "deva-keralam"].includes(s.id)),
  };
}

/**
 * Nadi-amsa table for Lagna + all grahas. A row is flagged sensitive
 * when it sits under 2 arcmin from an amsa boundary in either scheme
 * (in the unequal scheme the narrowest intervals are 1'40" wide, so
 * some rows are sensitive by construction — that time sensitivity is
 * the point of showing it, not hiding it).
 */
export function nadiAmsaTable(chart) {
  if (!chart || !chart.lagna || !Array.isArray(chart.grahas)) {
    throw new TypeError("nadiAmsaTable: chart with lagna and grahas is required");
  }
  const points = [
    { name: "Lagna", abs: chart.lagna.abs },
    ...chart.grahas.map((g) => ({ name: g.name, abs: g.abs })),
  ];
  const rows = points.map((p) => {
    const a = nadiAmsa(p.abs);
    return {
      name: p.name,
      abs: a.abs,
      sign: a.sign,
      signName: a.signName,
      signType: a.signType,
      degreeInSign: a.degreeInSign,
      equal: a.equal,
      unequal: a.unequal,
      sensitive: a.equal.sensitive || a.unequal.sensitive,
    };
  });
  return {
    system: "Chandra Kala Nadi amsa (150 divisions per sign)",
    label: "Computed amsa numbers in both documented schemes. This is position arithmetic with the scheme declared; the printed Deva Keralam is a corpus of specific horoscopes, so no delineation or name-meaning is generated from the number.",
    rows,
    sensitiveNames: rows.filter((r) => r.sensitive).map((r) => r.name),
    schemeNote: AMSA_SCHEME_NOTE,
    sources: SOURCES.filter((s) => ["patel-nadi", "raveendran-2025", "deva-keralam", "jhora-precedent"].includes(s.id)),
  };
}

/* ------------------------------------------------------------------ */
/* 3. Palm-leaf Nadi — educational guide only, nothing generated       */
/* ------------------------------------------------------------------ */
export const PALM_LEAF_GUIDE = {
  title: "Palm-leaf Nadi: how a real reading works",
  honestStatement:
    "KundliVed cannot find your leaf. Palm-leaf Nadi is a manuscript-lookup tradition held by custodian families; no website can derive a leaf, read names from it, or produce a past-life account from birth data or a thumb photo, and this site generates none of those. What follows is a guide to how the real process works and how to protect yourself if you visit a centre.",
  howItWorks: [
    {
      point: "The tradition says sages inscribed individual lives on palm leaves, kept as bundles by hereditary reader families, famously at Vaitheeswaran Koil. The origin story is tradition; no catalogue or scientific dating of the commercial leaves was found in the sources read.",
      source: "Research summary of palm-leaf Nadi tradition; Wikipedia, Nadi astrology",
    },
    {
      point: "It starts with a thumbprint: centres classify the print into types (centres commonly say 108 types; one scholarly account says 1008) — right thumb for men, left for women — and use the type to pick candidate bundles. No published classification table exists that a website could apply, and the counts disagree.",
      source: "Centre practice vs Sutton's account, as summarised in research; counts 108 vs 1008",
    },
    {
      point: "The reader then reads statements from candidate leaves and asks yes/no questions until one leaf is declared a match. Only after the match are the chapters (kandams) read out.",
      source: "Documented centre process: thumbprint type, bundle search, yes/no questions, then kandams",
    },
    {
      point: "Nadi manuscripts themselves are real and documented: the Madras Government Oriental Manuscripts Library bought one in 1914-15 and printed Saptarishi Nadi volumes in 1951-61 (lagna volumes; the Mesha volume, ed. Natesan, 1951, holds about 78 horoscopes in Tamil verse dialogue). Custodians do not open their manuscripts to outsiders, so there is no corpus a website could honestly search.",
      source: "Saptarishi Nadi, Mesha vol., ed. Natesan, GOML MGOS LXXXII (1951)",
    },
  ],
  kandams: {
    note: "Kandams are the chapters read after a leaf match. Centres offer 13, 14 or 16 kandams depending on the centre; chapters 2-12 roughly mirror the bhavas (houses). There is no single fixed list, so this guide does not print an invented 1-16 enumeration.",
    topicsNamedInPrintedCorpus: [
      "parents", "spouse", "children", "past and future births (as the text frames them)",
      "karma-shanti (remedial rites)", "palm lines", "dasha periods",
    ],
    source: "Kandam-count variants and 2-12 bhava mirroring from centre practice; topic list from the printed Saptarishi Nadi (GOML, 1951)",
  },
  fraudWarnings: [
    {
      point: "Per-kandam upselling: the first chapter is often cheap and each further chapter costs more, decided while you are already invested. Agree the total for everything you want before the reading starts.",
      source: "Documented centre pricing pattern (per-kandam upselling warning)",
    },
    {
      point: "The yes/no stage gives the reader information about you before the 'match' is declared. Notice the order: details stated after your answers are not the same as details read before them. No controlled test of the matching process was found.",
      source: "Process analysis: the yes/no stage is an information channel; no controlled test found",
    },
    {
      point: "Leaves at commercial centres are not independently dated or catalogued for the visitor, and the thumbprint classification is not published — you cannot verify the bundle system from outside.",
      source: "No catalogue/scientific dating of commercial leaves found; thumbprint counts disagree (108 vs 1008)",
    },
    {
      point: "Fear-based remedy selling: a frightening chapter followed by an expensive shanti/puja offered on the spot, sometimes with a deadline. A remedy you must buy today, from the same people who read the leaf, deserves a pause and a second opinion.",
      source: "Practical warning based on the karma-shanti kandam and per-kandam pricing pattern",
    },
    {
      point: "Printed 'Bhrigu Samhita' and 'Agastya Nadi' books are modern compilations by their own prefaces, and the famous counts of pre-written horoscopes are legend with inconsistent figures — a printed book is not a leaf reading either.",
      source: "Bhrigu Samhita printed editions (T. M. Rao, Pustak Mahal; Lakshminarayan Sharma, V&S 2019); Agastya Nadi has no printed edition found",
    },
  ],
  questionsToAsk: [
    "What is the total price for all the kandams I want, agreed before we start — and what does each extra chapter cost?",
    "What happens if no leaf matches me: do I pay, and how long will the search take?",
    "Can I record the session and photograph the leaf that is read for me?",
    "How many yes/no statements will be read before a match is declared, and can the reader state identifying details before I answer?",
    "Are remedies optional, priced separately, and can I decide later or have them done elsewhere?",
    "Can I take the written reading away and think before paying for anything further?",
  ],
  questionsNote: "Practical questions written for this guide, based on the warnings above — they are consumer advice, not part of the tradition.",
  sources: SOURCES.filter((s) => ["saptarishi-goml", "deva-keralam"].includes(s.id)),
};
