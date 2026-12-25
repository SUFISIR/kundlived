/**
 * varga-matrix.js — Shodashvarga strength matrix data (Batch 2).
 *
 * Cells come ONLY from advanced.js's own varga computations
 * (adv.vargasFull — the same map the varga explorer renders), so the
 * matrix can never disagree with the divisional charts above it.
 * The two highlights are pure functions of the D1 longitude:
 *
 * VARGOTTAMA — the graha's D1 sign equals its D9 sign (the owner's
 * isVargottama). Lagna is tested the same way.
 *
 * PUSHKARA NAVAMSA — the graha's birth longitude falls in one of the
 * 24 Pushkara navamsa portions (2 per sign, fixed by the sign's
 * element): fire signs padas 7 & 9, earth 3 & 5, air 6 & 8, water
 * 1 & 3 (pada = the 3°20′ division of the sign, counted 1..9).
 * Verified pada-for-pada against independent published tables before
 * shipping: the Jataka Parijata tradition as tabulated in C. S.
 * Patel, "Navamsa in Astrology"; Sithars Astrology's Pushkara
 * Navamsa table; LivePanditji's Pushkar Navamsa table; and the
 * IJATET journal survey of the 24 points — all four agree exactly.
 *
 * PUSHKARA BHAGA — one degree per sign, Jataka Parijata Ch. 1
 * v. 58, as published identically by two independent sources
 * (Mahadasha.com's Pushkara calculator; AstroRaviKumar's table
 * citing the same verse). A graha is marked when its in-sign degree
 * falls inside that named degree (e.g. 21° means 21°00′–21°59′).
 * A simplified by-element list (21/14/24/7) also circulates and
 * differs for several signs; the sign-specific list is used and the
 * difference is disclosed in the panel's Math note.
 *
 * Pure module — no DOM, no engine.
 */

export const MATRIX_FACTORS = [1, 2, 3, 7, 9, 10, 12, 30, 60];

const PLANET_INDEX = {
  Sun: 0, Moon: 1, Mars: 2, Mercury: 3, Jupiter: 4, Venus: 5,
  Saturn: 6, Rahu: 7, Ketu: 8,
};

/* Pushkara navamsa padas by sign element: sign % 4 →
 * 0 fire, 1 earth, 2 air, 3 water. */
const PUSHKARA_BY_ELEMENT = { 0: [7, 9], 1: [3, 5], 2: [6, 8], 3: [1, 3] };

export function pushkaraPadas(sign) {
  return PUSHKARA_BY_ELEMENT[((sign % 4) + 4) % 4];
}

/** Navamsa pada (1..9) of an in-sign degree. The +1e-6 guards float
 * dust just under an exact pada boundary (e.g. 26°40′). */
export function navamsaPadaOf(degreeInSign) {
  const p = Math.floor(degreeInSign * 0.3 + 1e-6) + 1;
  return Math.min(9, Math.max(1, p));
}

export function isPushkaraNavamsa(sign, degreeInSign) {
  return pushkaraPadas(sign).includes(navamsaPadaOf(degreeInSign));
}

/* Jataka Parijata 1.58 Pushkara Bhaga degree per sign (Aries first). */
export const PUSHKARA_BHAGA = [21, 14, 18, 8, 19, 9, 24, 11, 23, 14, 19, 9];

export function isPushkaraBhaga(sign, degreeInSign) {
  const b = PUSHKARA_BHAGA[sign];
  return degreeInSign >= b && degreeInSign < b + 1;
}

/**
 * Rows for the matrix: Lagna first, then the 9 grahas.
 * chart — the engine chart (signs + in-sign degrees for the flags);
 * adv — computeAdvanced output (vargasFull is the cell source).
 */
export function buildMatrix(chart, adv) {
  const vf = adv.vargasFull;
  const entries = [{ id: "L", name: "Lagna", sign: chart.lagna.sign, degree: chart.lagna.degree }];
  for (const g of chart.grahas) {
    entries.push({ id: PLANET_INDEX[g.name], name: g.name, sign: g.sign, degree: g.degree });
  }
  return entries.map((e) => {
    const cells = {};
    for (const f of MATRIX_FACTORS) cells[f] = vf[f][e.id];
    return {
      id: e.id,
      name: e.name,
      cells,
      vargottama: cells[1] === cells[9],
      pushkaraNavamsa: isPushkaraNavamsa(e.sign, e.degree),
      pushkaraBhaga: isPushkaraBhaga(e.sign, e.degree),
    };
  });
}
