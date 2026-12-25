// KundliVed — Batch 3 deep-compatibility additions: Navamsa (D9)
// synastry and Dasha-Sandhi overlap. Pure functions of the two chart
// objects computeChart() already produces (every graha and the Lagna
// carry their D9 sign; the Vimshottari tree carries JD boundaries and
// preformatted dates). No new engine, no new positions.
//
// Presentation rule (site-wide): placements are FACTS; the reading
// notes are the classical tradition's and are labelled as such. The
// Dasha-Sandhi panel is a timing note, never a prediction.

export const SIGN_LORDS_MD = ["Mars", "Venus", "Mercury", "Moon", "Sun", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Saturn", "Jupiter"];
const houseFrom = (sign, fromSign) => (((sign - fromSign) % 12) + 12) % 12 + 1;
export function ordinal(n) {
  const teen = n % 100 >= 11 && n % 100 <= 13;
  const suf = teen ? "th" : (["th", "st", "nd", "rd"][n % 10] || "th");
  return `${n}${suf}`;
}

// --- D9 synastry -----------------------------------------------------
// For each partner: the D9 Lagna and its lord, Venus and the Moon —
// each point's D9 sign, its house in the partner's OWN D9 (counted
// from their own D9 Lagna) and its house in the OTHER partner's D9
// (counted from the other's D9 Lagna), plus which of the other's D9
// grahas share that sign.
export function d9Synastry(chartA, chartB, labelA = "Partner A", labelB = "Partner B") {
  const graha = (chart, name) => chart.grahas.find((g) => g.name === name);
  const occupantsIn = (chart, sign) => chart.grahas.filter((g) => g.d9Sign === sign).map((g) => g.name);
  const side = (own, other, label) => {
    const d9Lagna = own.lagna.d9Sign;
    const lord = SIGN_LORDS_MD[d9Lagna];
    const points = [
      { point: "D9 Lagna lord", planet: lord, sign: graha(own, lord).d9Sign },
      { point: "Venus", planet: "Venus", sign: graha(own, "Venus").d9Sign },
      { point: "Moon", planet: "Moon", sign: graha(own, "Moon").d9Sign },
    ].map((p) => ({
      ...p,
      label,
      houseInOwnD9: houseFrom(p.sign, d9Lagna),
      houseInOtherD9: houseFrom(p.sign, other.lagna.d9Sign),
      otherOccupants: occupantsIn(other, p.sign),
    }));
    return { label, d9Lagna, d9LagnaLord: lord, points };
  };
  const a = side(chartA, chartB, labelA);
  const b = side(chartB, chartA, labelB);
  // Reading notes — the classical tradition's, labelled as tradition.
  const notes = [];
  const kendraTrikona = (h) => [1, 4, 5, 7, 9, 10].includes(h);
  for (const s of [a, b]) {
    const otherLabel = s.label === labelA ? labelB : labelA;
    const lordRow = s.points[0];
    notes.push(`${s.label}'s D9 Lagna lord ${lordRow.planet} falls in the ${ordinal(lordRow.houseInOtherD9)} house of ${otherLabel}'s Navamsa${kendraTrikona(lordRow.houseInOtherD9) ? " — a kendra/trikona placement, which the classical tradition reads as supportive" : ""}.`);
  }
  const venA = graha(chartA, "Venus").d9Sign, venB = graha(chartB, "Venus").d9Sign;
  const venDist = (((venB - venA) % 12) + 12) % 12 + 1;
  notes.push(venA === venB
    ? "Both partners' Venus falls in the same Navamsa sign — the tradition reads shared Venus ground as an easy meeting of tastes."
    : `The two Venus placements stand ${venDist} signs apart in the Navamsa (counted A → B).`);
  const moonA = graha(chartA, "Moon").d9Sign, moonB = graha(chartB, "Moon").d9Sign;
  if (moonA === moonB) notes.push("Both Moons also share one Navamsa sign — read in the tradition as a similar emotional register in the marriage chart.");
  return { a, b, notes };
}

// --- Dasha-Sandhi overlap --------------------------------------------
// Every Mahadasha / Antardasha boundary of a chart inside [fromJd,
// toJd), oldest first. Dates are the chart's own preformatted strings
// (the chart timezone), exactly as the Dasha tab prints them.
export function dashaChanges(chart, fromJd, toJd) {
  const out = [];
  const mds = chart.vimshottari.mahadashas;
  for (let i = 0; i < mds.length; i++) {
    const md = mds[i];
    if (i > 0 && md.startJd >= fromJd && md.startJd < toJd) {
      out.push({ jd: md.startJd, date: md.startDate, level: "Mahadasha", from: mds[i - 1].lord, to: md.lord, mdLord: md.lord });
    }
    for (let j = 1; j < md.antardashas.length; j++) {
      const ad = md.antardashas[j];
      if (ad.startJd >= fromJd && ad.startJd < toJd) {
        out.push({ jd: ad.startJd, date: ad.startDate, level: "Antardasha", from: md.antardashas[j - 1].lord, to: ad.lord, mdLord: md.lord });
      }
    }
  }
  return out.sort((x, y) => x.jd - y.jd);
}

// Windows in the next `years` years where BOTH partners change
// period within `windowDays` of each other. A timing note only.
export function sandhiOverlaps(chartA, chartB, fromJd, years = 10, windowDays = 30) {
  const toJd = fromJd + years * 365.25;
  const aChanges = dashaChanges(chartA, fromJd, toJd);
  const bChanges = dashaChanges(chartB, fromJd, toJd);
  const pairs = [];
  for (const a of aChanges) {
    for (const b of bChanges) {
      const gap = Math.abs(a.jd - b.jd);
      if (gap <= windowDays) pairs.push({ a, b, gapDays: Math.round(gap * 10) / 10 });
    }
  }
  pairs.sort((x, y) => Math.min(x.a.jd, x.b.jd) - Math.min(y.a.jd, y.b.jd));
  return { aChanges, bChanges, pairs };
}
