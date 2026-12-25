/**
 * summary16.js — Shodashavarga (16 divisional charts) summary +
 * combined-analysis builder. Pure module: no DOM, no engine.
 *
 * Varga placements are NOT recomputed here when the caller supplies
 * them: pass advanced.js's own output (adv.vargasFull, the same map
 * the varga explorer and varga-matrix.js render) so this summary can
 * never disagree with the divisional charts. Only when no placements
 * are supplied does it fall back to advanced.js's exported
 * vargaSignFull() on the chart's signs/degrees — still the site's
 * one varga implementation, never a second copy of the rules.
 *
 * Source note: the 16 vargas are listed in BPHS ch. 6
 * (Shodashavargadhyaya; counting rules and dignity classes there)
 * and their uses are given in BPHS ch. 7. Chapter/verse numbering
 * varies by edition/translation. The purpose lines below are this
 * site's own short wording of that traditional assignment, not
 * quotations. D27/D30/D60 counting rules are under-specified or
 * disputed between traditions; the site's convention is whatever
 * advanced.js implements (PyJHora defaults), stated on the page.
 */
import { SIGNS } from "./kundli.js";
import { VARGA_NAMES, vargaSignFull } from "./advanced.js";

export const GRAHA_NAMES = [
  "Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn", "Rahu", "Ketu",
];

/* Classical purpose of each varga (BPHS ch. 7 tradition), own words.
 * D40/D45: the maternal/paternal-lineage association is the commonly
 * taught later gloss; BPHS itself speaks of auspicious/inauspicious
 * effects and character/conduct, so both are named and labelled. */
const PURPOSE = {
  1: "The whole chart: body, self and the general course of life; every other varga is read against this one.",
  2: "Wealth and resources — what is earned, kept and shared.",
  3: "Siblings, courage and one's own effort and initiative.",
  4: "Fortune, home, property and inner contentment.",
  7: "Children and progeny; what one creates and nurtures.",
  9: "Spouse and partnership, dharma, and the mature fruit of the D1 promise.",
  10: "Profession, karma, status and public standing.",
  12: "Parents and ancestry; the inheritance one starts from.",
  16: "Vehicles, comforts and happiness in daily living.",
  20: "Spiritual practice, worship and inner discipline.",
  24: "Learning, education and acquired knowledge.",
  27: "Strengths and weaknesses — where one is sturdy and where one is not.",
  30: "Difficulties and misfortune areas, read as caution zones, not doom.",
  40: "Auspicious and inauspicious effects in general (later tradition links it with the maternal line).",
  45: "Character and conduct (later tradition links it with the paternal line).",
  60: "The finest division: tradition reads it for the whole life and past karma in summary.",
};

/* Nominal part width. D2 (hora) and D30 (trimsamsa) parts are
 * unequal in the classical rules, so their width is nominal only.
 * Lagna moves roughly 1 degree per 4 minutes of clock time (the
 * exact rate varies with latitude and sign), so a part of W degrees
 * is crossed by the Lagna in about 4W minutes. Grahas move far
 * slower; the boundary risk in higher vargas is mainly the Lagna,
 * and any graha sitting within a part-width of a boundary. */
const UNEQUAL_PARTS = new Set([2, 30]);

export const SHODASHAVARGA = [1, 2, 3, 4, 7, 9, 10, 12, 16, 20, 24, 27, 30, 40, 45, 60]
  .map((factor) => {
    const partDegrees = 30 / factor;
    const approxLagnaMinutesPerPart = Math.round(partDegrees * 4 * 10) / 10;
    return {
      factor,
      code: `D${factor}`,
      name: VARGA_NAMES[factor],
      purpose: PURPOSE[factor],
      partDegrees,
      unequalParts: UNEQUAL_PARTS.has(factor),
      approxLagnaMinutesPerPart,
      sensitivity:
        `One part is ${partDegrees % 1 === 0 ? partDegrees : partDegrees.toFixed(2)}° of longitude` +
        `${UNEQUAL_PARTS.has(factor) ? " nominally (classical parts are unequal)" : ""}` +
        ` — the Lagna crosses it in roughly ${approxLagnaMinutesPerPart} minutes of birth time, ` +
        `so a birth-time error of that size can flip this chart's Lagna` +
        `${factor >= 16 ? " and any graha near a part boundary" : ""}.`,
    };
  });

export const BOUNDARY_NOTE =
  "Higher vargas flip on small birth-time errors: the Lagna moves about 1° per 4 minutes, " +
  "so D9 parts last ~13 minutes of birth time, D16 ~7.5, D24 ~5, D45 ~2.7 and D60 only ~2 minutes. " +
  "Treat D40/D45/D60 Lagna (and any graha within one part-width of a boundary) as uncertain " +
  "unless the birth time is known to the minute. These are deterministic transforms of the same " +
  "longitudes, not independent charts.";

/* Sign-level dignity tables (classical BPHS tradition), Sun..Saturn.
 * Only the sign is known inside a varga, so moolatrikona is reported
 * as a sign flag, not the degree-ranged D1 dignity of features.js.
 * Rahu/Ketu have no classical exaltation/own-sign dignity in this
 * table (later traditions differ) and are never counted. */
const EXALT_SIGN = [0, 1, 9, 5, 3, 11, 6];
const OWN_SIGNS = [[4], [3], [0, 7], [2, 5], [8, 11], [1, 6], [9, 10]];
const MOOLATRIKONA_SIGN = [4, 1, 0, 5, 8, 6, 10];

export function dignityInSign(grahaName, sign) {
  const p = GRAHA_NAMES.indexOf(grahaName);
  if (p < 0) throw new TypeError(`dignityInSign: unknown graha "${grahaName}"`);
  if (!Number.isInteger(sign) || sign < 0 || sign > 11) {
    throw new TypeError(`dignityInSign: sign must be an integer 0..11, got ${sign}`);
  }
  if (p > 6) {
    return { label: "none", exalted: false, own: false, debilitated: false, moolatrikonaSign: false,
             note: "Nodes have no classical exaltation/own-sign dignity in this table." };
  }
  const exalted = sign === EXALT_SIGN[p];
  const own = OWN_SIGNS[p].includes(sign);
  const debilitated = sign === (EXALT_SIGN[p] + 6) % 12;
  const moolatrikonaSign = sign === MOOLATRIKONA_SIGN[p];
  const label = exalted ? "exalted" : own ? "own" : debilitated ? "debilitated" : "none";
  return { label, exalted, own, debilitated, moolatrikonaSign, note: null };
}

/* ---- input normalisation -------------------------------------------
 * Accepted vargaSigns shapes (documented input):
 *   a) advanced.js adv.vargasFull: { 1: { L: sign, 0: sign, ..., 8: sign }, 9: {...} }
 *   b) the whole adv object:       { vargasFull: { ...as (a) } }
 *   c) named map:                  { D9: { Lagna: sign, Sun: sign, ... }, D1: {...} }
 * Signs are integers 0..11 (0 = Aries). Keys for vargas not in the
 * 16 (D5, D6, ...) are ignored. A varga with no data is reported
 * present:false, never invented.
 * chart (optional if vargaSigns carries D1): the engine chart
 * { lagna: { sign, degree }, grahas: [{ name, sign, degree }] }.
 * It supplies the D1 reference signs, and — only when vargaSigns is
 * omitted entirely — the degrees vargaSignFull() computes from.     */
function normaliseVargaSigns(vargaSigns) {
  if (!vargaSigns) return null;
  const src = vargaSigns.vargasFull ? vargaSigns.vargasFull : vargaSigns;
  const out = {};
  for (const { factor } of SHODASHAVARGA) {
    const raw = src[factor] ?? src[String(factor)] ?? src[`D${factor}`];
    if (!raw) continue;
    const entry = {};
    const put = (name, sign) => {
      if (sign === undefined || sign === null) return;
      if (!Number.isInteger(sign) || sign < 0 || sign > 11) {
        throw new TypeError(`shodashavargaSummary: D${factor} ${name} sign must be an integer 0..11, got ${sign}`);
      }
      entry[name] = sign;
    };
    put("Lagna", raw.L ?? raw.Lagna);
    GRAHA_NAMES.forEach((name, i) => put(name, raw[i] ?? raw[String(i)] ?? raw[name]));
    if (Object.keys(entry).length) out[factor] = entry;
  }
  return out;
}

function computeFromChart(chart) {
  const out = {};
  const points = [
    { name: "Lagna", sign: chart.lagna.sign, degree: chart.lagna.degree },
    ...chart.grahas.map((g) => ({ name: g.name, sign: g.sign, degree: g.degree })),
  ];
  for (const { factor } of SHODASHAVARGA) {
    out[factor] = {};
    for (const p of points) {
      out[factor][p.name] = factor === 1 ? p.sign : vargaSignFull(factor, p.sign, p.degree);
    }
  }
  return out;
}

/**
 * One summary row per varga of the 16, in classical order.
 * Vargottama here means: same sign in this varga as in D1 (for D9
 * that is the classical vargottama; for other vargas it is the same
 * sign-equality test, labelled as such). D1 is trivially vargottama
 * with itself, so grahaTotals.vargottamaCount excludes D1.
 */
export function shodashavargaSummary(chart, vargaSigns) {
  let signs = normaliseVargaSigns(vargaSigns);
  if (!signs) {
    if (!chart?.lagna || !Array.isArray(chart.grahas)) {
      throw new TypeError("shodashavargaSummary: pass vargaSigns (adv.vargasFull) or a chart with lagna/grahas");
    }
    signs = computeFromChart(chart);
  }
  const d1 = { ...(signs[1] || {}) };
  if (chart?.lagna) d1.Lagna = chart.lagna.sign;
  if (Array.isArray(chart?.grahas)) for (const g of chart.grahas) d1[g.name] = g.sign;
  if (d1.Lagna === undefined && !GRAHA_NAMES.some((n) => d1[n] !== undefined)) {
    throw new TypeError("shodashavargaSummary: no D1 reference signs (pass chart or include D1 in vargaSigns)");
  }

  const grahaTotals = {};
  for (const name of GRAHA_NAMES) {
    grahaTotals[name] = {
      presentIn: 0, vargottamaCount: 0, vargottamaOf: 0,
      exaltedCount: 0, ownCount: 0, debilitatedCount: 0, strongCount: 0,
    };
  }

  const vargas = SHODASHAVARGA.map((meta) => {
    const entry = signs[meta.factor];
    const base = { ...meta, present: Boolean(entry) };
    if (!entry) {
      return { ...base, lagnaSign: null, lagnaSignName: null, lagnaVargottama: null,
               grahas: {}, vargottamaGrahas: [], exaltedGrahas: [], ownGrahas: [],
               debilitatedGrahas: [], counts: null, missing: ["Lagna", ...GRAHA_NAMES] };
    }
    const grahas = {};
    const missing = [];
    for (const name of GRAHA_NAMES) {
      const sign = entry[name];
      if (sign === undefined) { missing.push(name); continue; }
      const dignity = dignityInSign(name, sign);
      const vargottama = d1[name] !== undefined ? sign === d1[name] : null;
      grahas[name] = { sign, signName: SIGNS[sign], vargottama, dignity };
      const t = grahaTotals[name];
      t.presentIn += 1;
      if (meta.factor !== 1 && vargottama !== null) {
        t.vargottamaOf += 1;
        if (vargottama) t.vargottamaCount += 1;
      }
      if (dignity.exalted) t.exaltedCount += 1;
      if (dignity.own) t.ownCount += 1;
      if (dignity.debilitated) t.debilitatedCount += 1;
      if (dignity.exalted || dignity.own) t.strongCount += 1;
    }
    if (entry.Lagna === undefined) missing.unshift("Lagna");
    const names = (pred) => GRAHA_NAMES.filter((n) => grahas[n] && pred(grahas[n]));
    const vargottamaGrahas = names((g) => g.vargottama === true);
    const exaltedGrahas = names((g) => g.dignity.exalted);
    const ownGrahas = names((g) => g.dignity.own);
    const debilitatedGrahas = names((g) => g.dignity.debilitated);
    return {
      ...base,
      lagnaSign: entry.Lagna ?? null,
      lagnaSignName: entry.Lagna !== undefined ? SIGNS[entry.Lagna] : null,
      lagnaVargottama: entry.Lagna !== undefined && d1.Lagna !== undefined
        ? entry.Lagna === d1.Lagna : null,
      grahas, vargottamaGrahas, exaltedGrahas, ownGrahas, debilitatedGrahas,
      counts: {
        grahasCounted: Object.keys(grahas).length,
        vargottama: vargottamaGrahas.length,
        exalted: exaltedGrahas.length,
        own: ownGrahas.length,
        debilitated: debilitatedGrahas.length,
        strong: names((g) => g.dignity.exalted || g.dignity.own).length,
      },
      missing,
    };
  });

  return {
    vargas,
    grahaTotals,
    presentFactors: vargas.filter((v) => v.present).map((v) => v.factor),
    missingFactors: vargas.filter((v) => !v.present).map((v) => v.factor),
    d1Signs: d1,
    boundaryNote: BOUNDARY_NOTE,
    sourceNote:
      "16 vargas: BPHS ch. 6 (list and counting rules) and ch. 7 (uses), purpose lines in own words; " +
      "chapter numbering varies by edition. Placements come from advanced.js (adv.vargasFull) when supplied. " +
      "Vargottama = same sign as D1 (classical for D9; the same sign-equality test elsewhere). " +
      "Own/exalted counts use sign-level dignity; Rahu/Ketu are not counted (no classical dignity in this table).",
  };
}

/* ---- combined analysis ---------------------------------------------
 * combinedAnalysis(facts): facts is an object of section facts, e.g.
 *   { parashara: [...], kp: [...], nadi: [...], numerology: [...],
 *     arudha: [...], vastu: [...], axis: [...], nakshatra: [...],
 *     remedies: [...] }
 * Each section may be: a string; an array of strings / fact objects;
 * or { title?, lines?|paras?|facts?|points?, grahas?, themes? }.
 * A fact object is { text|line, graha?, grahas?, theme?, themes? }.
 *
 * Convergence is input-driven only: a graha converges when it is
 * explicitly tagged, or named as a whole word, in the supplied facts
 * of >= 2 different sections; a theme converges only when explicitly
 * tagged in >= 2 sections (no keyword guessing). "Remedies" is
 * excluded from convergence counting — it is derived from the other
 * sections, so counting it would double-count its own source.
 * Nothing here invents a claim: lines are echoed as supplied.      */
const SECTION_ORDER = [
  "parashara", "shodashavarga", "varga16", "kp", "nadi", "arudha",
  "nakshatra", "axis", "numerology", "lalkitab", "vastu", "remedies",
];
const SECTION_TITLES = {
  parashara: "Parashara (D1/D9)", shodashavarga: "Shodashavarga (16 charts)",
  varga16: "Shodashavarga (16 charts)", kp: "KP", nadi: "Nadi",
  arudha: "Arudha (Jaimini)", nakshatra: "Nakshatra", axis: "Rahu–Ketu axis",
  numerology: "Numerology", lalkitab: "Lal Kitab", vastu: "Vastu",
  remedies: "Remedies",
};

export const COMBINED_DISCLAIMER =
  "These sections come from different systems of different ages and assumptions, and most are " +
  "transforms of the same birth data — overlap between them is a pattern to notice, not independent " +
  "proof, and no accuracy percentage attaches to any of it. This is traditional interpretation for " +
  "reflection, not medical, legal or financial advice.";

function sectionFacts(raw) {
  const lines = [], grahas = new Set(), themes = new Set();
  const addTags = (obj) => {
    for (const g of [].concat(obj.graha ?? [], obj.grahas ?? [])) {
      const name = GRAHA_NAMES.find((n) => n.toLowerCase() === String(g).trim().toLowerCase());
      if (name) grahas.add(name);
    }
    for (const t of [].concat(obj.theme ?? [], obj.themes ?? [])) {
      const theme = String(t).trim().toLowerCase();
      if (theme) themes.add(theme);
    }
  };
  const addItem = (item) => {
    if (item === null || item === undefined) return;
    if (typeof item === "string") { if (item.trim()) lines.push(item); return; }
    if (typeof item === "object") {
      addTags(item);
      const text = item.text ?? item.line;
      if (typeof text === "string" && text.trim()) lines.push(text);
    }
  };
  if (typeof raw === "string" || Array.isArray(raw)) {
    [].concat(raw).forEach(addItem);
    return { title: null, lines, grahas, themes };
  }
  if (raw && typeof raw === "object") {
    addTags(raw);
    [].concat(raw.lines ?? raw.paras ?? raw.facts ?? raw.points ?? []).forEach(addItem);
    return { title: typeof raw.title === "string" ? raw.title : null, lines, grahas, themes };
  }
  return { title: null, lines, grahas, themes };
}

export function combinedAnalysis(facts) {
  if (!facts || typeof facts !== "object" || Array.isArray(facts)) {
    throw new TypeError("combinedAnalysis: facts must be an object of section facts");
  }
  const keys = Object.keys(facts).filter((k) => facts[k] !== null && facts[k] !== undefined);
  keys.sort((a, b) => {
    const ia = SECTION_ORDER.indexOf(a), ib = SECTION_ORDER.indexOf(b);
    if (ia !== -1 || ib !== -1) return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    return 0; // unknown sections keep caller order (stable sort)
  });

  const sections = [];
  const grahaEvidence = new Map(); // name -> Map(sectionKey -> evidence lines)
  const themeEvidence = new Map();
  const record = (map, value, key, line) => {
    if (!map.has(value)) map.set(value, new Map());
    const bySection = map.get(value);
    if (!bySection.has(key)) bySection.set(key, []);
    if (line && !bySection.get(key).includes(line)) bySection.get(key).push(line);
  };

  for (const key of keys) {
    const { title, lines, grahas, themes } = sectionFacts(facts[key]);
    if (!lines.length && !grahas.size && !themes.size) continue;
    // Grahas named as whole words in supplied lines count as pointed
    // to by that section; themes are explicit-tag only.
    for (const line of lines) {
      for (const name of GRAHA_NAMES) {
        if (new RegExp(`\\b${name}\\b`).test(line)) grahas.add(name);
      }
    }
    sections.push({
      key, title: title || SECTION_TITLES[key] || key,
      lines, grahas: [...grahas], themes: [...themes],
    });
    if (key === "remedies") continue; // derived section: never convergence evidence
    for (const name of grahas) {
      const named = lines.filter((l) => new RegExp(`\\b${name}\\b`).test(l));
      if (named.length) named.forEach((l) => record(grahaEvidence, name, key, l));
      else record(grahaEvidence, name, key, null);
    }
    for (const theme of themes) record(themeEvidence, theme, key, null);
  }

  const convergence = [];
  const collect = (map, kind) => {
    for (const [value, bySection] of map) {
      if (bySection.size < 2) continue;
      const methods = [...bySection.keys()];
      convergence.push({
        kind, value, methods,
        evidence: methods.map((m) => ({ method: m, lines: bySection.get(m) })),
        note: kind === "graha"
          ? `${value} is named or tagged in ${methods.length} supplied sections (${methods.join(", ")}). ` +
            "That overlap is worth attention; it is not independent proof, since the sections share the same birth data."
          : `The theme "${value}" is tagged in ${methods.length} supplied sections (${methods.join(", ")}). ` +
            "That overlap is worth attention; it is not independent proof, since the sections share the same birth data.",
      });
    }
  };
  collect(grahaEvidence, "graha");
  collect(themeEvidence, "theme");
  convergence.sort((a, b) =>
    b.methods.length - a.methods.length ||
    (a.kind === b.kind ? a.value.localeCompare(b.value) : a.kind === "graha" ? -1 : 1));

  return {
    sections,
    convergence,
    disclaimer: COMBINED_DISCLAIMER,
    note: sections.length
      ? (convergence.length
          ? "Convergence notes appear only where at least two supplied sections point to the same graha or tagged theme."
          : "No graha or tagged theme is pointed to by two or more supplied sections, so no convergence is claimed.")
      : "No section facts were supplied, so there is nothing to combine.",
  };
}
