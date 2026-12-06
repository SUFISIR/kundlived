// KundliVed — Stage C systems: Midpoints (Western / Ebertin),
// Bhrigu Nandi Nadi data clusters, Synastry + Composite.
//
// These are SEPARATE, labelled systems — nothing here is mixed into
// the classical BPHS results. Midpoints are pure longitude arithmetic.
// BNN output is sambandha DATA (which grahas are linked), never a
// ready-made prediction. Synastry uses the Western aspect set with the
// orb table printed on the page.

import { norm360 } from "./kundli.js";

export const POINTS = (chart) => [
  { key: "L", name: "Lagna", abs: chart.lagna.abs },
  ...chart.grahas.map((g) => ({ key: g.name, name: g.name, abs: g.abs })),
];

/* Midpoint along the shorter arc — the Ebertin convention. */
export function midpointAbs(a, b) {
  let d = norm360(b - a);
  if (d > 180) d -= 360;
  return norm360(a + d / 2);
}

export function computeMidpoints(chart) {
  const pts = POINTS(chart);
  const rows = [];
  for (let i = 0; i < pts.length; i++) {
    for (let j = i + 1; j < pts.length; j++) {
      rows.push({ a: pts[i].name, b: pts[j].name, mid: midpointAbs(pts[i].abs, pts[j].abs) });
    }
  }
  const sun = pts.find((p) => p.name === "Sun"), moon = pts.find((p) => p.name === "Moon");
  return { rows, sunMoon: midpointAbs(sun.abs, moon.abs) };
}

/* ------------------------------------------------------------------ */
/* Bhrigu Nandi Nadi — sambandha data.                                 */
/* Trinal (1/5/9) and adjacent (2/12) sign links between grahas, the   */
/* degree order inside signs, and slow-transit triggers against the    */
/* natal chart. Modern Nadi revival (R.G. Rao tradition).              */
/* ------------------------------------------------------------------ */
const rel = (fromSign, toSign) => ((toSign - fromSign) % 12 + 12) % 12 + 1; // house distance 1..12

export function computeBNN(chart, transitSigns) {
  const grahas = chart.grahas.map((g) => ({ name: g.name, sign: g.sign, deg: g.degree, abs: g.abs }));
  const trinal = [], adjacent = [];
  for (const g of grahas) {
    trinal.push({ graha: g.name, linked: grahas.filter((o) => o !== g && [1, 5, 9].includes(rel(g.sign, o.sign))).map((o) => o.name) });
    adjacent.push({ graha: g.name, linked: grahas.filter((o) => o !== g && [2, 12].includes(rel(g.sign, o.sign))).map((o) => o.name) });
  }
  const degreeOrder = [...grahas].sort((a, b) => b.deg - a.deg).map((g) => ({ name: g.name, sign: g.sign, deg: g.deg }));
  // Transit triggers: a slow graha in transit activates natal grahas in
  // its own sign and the 5th/9th from it (trinal sambandha), the
  // 2nd/12th (adjacent sambandha), and any natal graha whose degree it
  // closely mirrors (within 1 degree, same sambandha sign).
  const triggers = [];
  if (transitSigns) {
    for (const t of transitSigns) {
      const hits = grahas.filter((g) => [1, 5, 9, 2, 12].includes(rel(t.sign, g.sign)))
        .map((g) => ({ natal: g.name, relation: rel(t.sign, g.sign), degreeContact: Math.abs(g.deg - t.deg) <= 1 && [1, 5, 9].includes(rel(t.sign, g.sign)) }));
      triggers.push({ transit: t.name, sign: t.sign, deg: t.deg, hits });
    }
  }
  return { trinal, adjacent, degreeOrder, triggers };
}

/* ------------------------------------------------------------------ */
/* Synastry + Composite (Western method, labelled).                    */
/* Orb table — printed on the page next to the results.                */
/* ------------------------------------------------------------------ */
export const ASPECTS = [
  { name: "Conjunction", angle: 0, orb: 8 },
  { name: "Sextile", angle: 60, orb: 4 },
  { name: "Square", angle: 90, orb: 6 },
  { name: "Trine", angle: 120, orb: 6 },
  { name: "Opposition", angle: 180, orb: 8 },
];
export function aspectBetween(absA, absB) {
  const d = norm360(absA - absB);
  const ang = d > 180 ? 360 - d : d; // smaller arc, 0..180
  for (const asp of ASPECTS) {
    const orb = Math.abs(ang - asp.angle);
    if (orb <= asp.orb) return { aspect: asp.name, angle: asp.angle, orb };
  }
  return null;
}

export function computeSynastry(chartA, chartB) {
  const ptsA = POINTS(chartA), ptsB = POINTS(chartB);
  const aspects = [];
  for (const a of ptsA) {
    for (const b of ptsB) {
      const hit = aspectBetween(a.abs, b.abs);
      if (hit) aspects.push({ a: a.name, b: b.name, ...hit });
    }
  }
  aspects.sort((x, y) => x.orb - y.orb);
  // House overlays (whole-sign houses from each chart's own Lagna).
  const overlay = (chartFrom, chartTo) => chartFrom.grahas.map((g) => ({
    graha: g.name,
    house: ((g.sign - chartTo.lagna.sign) % 12 + 12) % 12 + 1,
  }));
  return {
    aspects,
    aInB: overlay(chartA, chartB),
    bInA: overlay(chartB, chartA),
  };
}

export function computeComposite(chartA, chartB) {
  const ptsA = POINTS(chartA), ptsB = POINTS(chartB);
  const points = ptsA.map((a, i) => {
    const mid = midpointAbs(a.abs, ptsB[i].abs);
    return { name: a.name, abs: mid, sign: Math.floor(mid / 30), deg: mid % 30 };
  });
  return { points, lagnaSign: points[0].sign };
}
