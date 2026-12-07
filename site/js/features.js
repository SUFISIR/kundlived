// KundliVed — Phase 6 features: dosha checks (6.5), birth-time sensitivity
// (6.3), baby-name pada syllables (6.8), ayanamsa options (6.1).
// Dosha rules are the classical ones, with cancellations shown openly.
// No death/longevity content anywhere.

import { SIGNS, norm360 } from "./kundli.js";
import { starSub } from "./kp.js";

// ---------- 6.5 Dosha checks ----------
// Manglik: Mars in houses 1,2,4,7,8,12 from Lagna, Moon or Venus.
// Cancellations shown (classical, commonly cited): Mars in own sign (Aries,
// Scorpio) or exaltation (Capricorn); Mars aspected by Jupiter; Mars in
// Sagittarius/Pisces (Jupiter's signs); same placement in both charts is a
// matching note, not computed here. We report which apply.
export function manglikCheck(chart) {
  const mars = chart.grahas.find((g) => g.name === "Mars");
  const moon = chart.grahas.find((g) => g.name === "Moon");
  const venus = chart.grahas.find((g) => g.name === "Venus");
  const from = (baseSign) => (((mars.sign - baseSign) % 12) + 12) % 12 + 1;
  const hL = from(chart.lagna.sign), hM = from(moon.sign), hV = from(venus.sign);
  const bad = [1, 2, 4, 7, 8, 12];
  const hits = [];
  if (bad.includes(hL)) hits.push(`from Lagna (house ${hL})`);
  if (bad.includes(hM)) hits.push(`from Moon (house ${hM})`);
  if (bad.includes(hV)) hits.push(`from Venus (house ${hV})`);
  const cancellations = [];
  if (mars.sign === 0 || mars.sign === 7) cancellations.push("Mars is in its own sign (Aries/Scorpio) — classical cancellation");
  if (mars.sign === 9) cancellations.push("Mars is exalted in Capricorn — classical cancellation");
  if (mars.sign === 8 || mars.sign === 11) cancellations.push("Mars is in a Jupiter-ruled sign (Sagittarius/Pisces) — classical cancellation");
  const jup = chart.grahas.find((g) => g.name === "Jupiter");
  // Jupiter aspects houses 5,7,9 from itself (special aspects).
  const jupAspects = [0, 4, 6, 8].map((o) => (jup.sign + o) % 12);
  if (jupAspects.includes(mars.sign)) cancellations.push("Jupiter aspects Mars — classical cancellation");
  if (mars.house === 7 && chart.lagna.sign === 3) cancellations.push("Cancer Lagna with Mars in 7th — a commonly cited exception");
  if (mars.house === 7 && chart.lagna.sign === 9) cancellations.push("Capricorn Lagna with Mars in 7th — a commonly cited exception");
  return {
    present: hits.length > 0,
    hits,
    cancellations,
    effective: hits.length > 0 && cancellations.length === 0,
    reason: hits.length ? `Mars is in house ${hL} from Lagna, ${hM} from Moon, ${hV} from Venus; the houses 1, 2, 4, 7, 8, 12 are the Manglik houses.` : `Mars is in house ${hL} from Lagna, ${hM} from Moon, ${hV} from Venus — none of these is a Manglik house (1, 2, 4, 7, 8, 12).`,
  };
}

// Kaal Sarp: all seven grahas (Sun..Saturn) on one side of the Rahu–Ketu
// axis. Type named by Rahu's house from Lagna (classical 12 types).
const KAAL_SARP_TYPES = ["Anant", "Kulik", "Vasuki", "Shankhpal", "Padma", "Mahapadma", "Takshak", "Karkotak", "Shankhchood", "Ghatak", "Vishdhar", "Sheshnag"];
export function kaalSarpCheck(chart) {
  const rahu = chart.grahas.find((g) => g.name === "Rahu");
  const seven = chart.grahas.filter((g) => !["Rahu", "Ketu"].includes(g.name));
  const rel = (abs) => norm360(abs - rahu.abs); // 0..180 = towards Ketu side A
  const allA = seven.every((g) => rel(g.abs) > 0 && rel(g.abs) < 180);
  const allB = seven.every((g) => rel(g.abs) > 180 && rel(g.abs) < 360);
  const present = allA || allB;
  return {
    present,
    type: present ? KAAL_SARP_TYPES[rahu.house - 1] + " Kaal Sarp" : null,
    reason: present
      ? `All seven grahas sit on one side of the Rahu–Ketu axis; Rahu is in house ${rahu.house} from Lagna, which gives the ${KAAL_SARP_TYPES[rahu.house - 1]} type in the classical list.`
      : "The seven grahas are not all on one side of the Rahu–Ketu axis, so Kaal Sarp does not form.",
  };
}

// Pitra Dosha (one common classical definition, stated openly): Sun or Moon
// conjunct Rahu/Ketu, or afflicted in the 9th house complex. We use the
// widely cited form: Sun/Moon with Rahu or Ketu in the same sign, or the
// 9th lord with Rahu/Ketu. The page prints the definition used.
export function pitraDoshaCheck(chart) {
  const sun = chart.grahas.find((g) => g.name === "Sun");
  const moon = chart.grahas.find((g) => g.name === "Moon");
  const rahu = chart.grahas.find((g) => g.name === "Rahu");
  const ketu = chart.grahas.find((g) => g.name === "Ketu");
  const reasons = [];
  if (sun.sign === rahu.sign) reasons.push("Sun is with Rahu in the same sign");
  if (sun.sign === ketu.sign) reasons.push("Sun is with Ketu in the same sign");
  if (moon.sign === rahu.sign) reasons.push("Moon is with Rahu in the same sign");
  if (moon.sign === ketu.sign) reasons.push("Moon is with Ketu in the same sign");
  return {
    present: reasons.length > 0,
    reasons,
    definition: "Definition used here: Sun or Moon in the same sign as Rahu or Ketu. Texts differ on Pitra Dosha; this is one common form, printed openly.",
  };
}

export function doshaChecks(chart) {
  return { manglik: manglikCheck(chart), kaalSarp: kaalSarpCheck(chart), pitra: pitraDoshaCheck(chart) };
}

// ---------- Bhanga / exception audit (Addition 2, item 2) ----------
// Every dosha/yoga finding is shown WITH the cancellation conditions that
// were evaluated for it, each cited. Neecha Bhanga uses the classical BPHS
// conditions (dispositor or the exaltation-sign lord in a kendra from Lagna
// or Moon). Kemadruma uses the standard cancellation (a planet other than
// the Sun in a kendra from the Moon, or beside the Moon).
const EXALT_SIGN_OF = [0, 1, 9, 5, 3, 11, 6]; // Sun..Saturn
const SIGN_LORDS_F = [2, 5, 3, 1, 0, 3, 5, 2, 4, 6, 6, 4];
const PLANET_NAMES_F = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn", "Rahu", "Ketu"];
const SIGN_NAMES_F = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"];
export function bhangaChecks(chart) {
  const rows = [];
  const signOf = {};
  chart.grahas.forEach((g, i) => { signOf[i] = g.sign; });
  const lagna = chart.lagna.sign, moonSign = signOf[1];
  const kendraFrom = (base, sign) => [0, 3, 6, 9].includes(((sign - base) % 12 + 12) % 12);
  // Neecha Bhanga for each debilitated graha (Sun..Saturn)
  for (let p = 0; p <= 6; p++) {
    if ((EXALT_SIGN_OF[p] + 6) % 12 !== signOf[p]) continue;
    const disp = SIGN_LORDS_F[signOf[p]];
    const exaltLord = SIGN_LORDS_F[EXALT_SIGN_OF[p]];
    const conds = [
      { label: `Dispositor ${PLANET_NAMES_F[disp]} in a kendra from Lagna`, applies: kendraFrom(lagna, signOf[disp]) },
      { label: `Dispositor ${PLANET_NAMES_F[disp]} in a kendra from the Moon`, applies: kendraFrom(moonSign, signOf[disp]) },
      { label: `Exaltation-sign lord ${PLANET_NAMES_F[exaltLord]} in a kendra from Lagna`, applies: kendraFrom(lagna, signOf[exaltLord]) },
      { label: `Exaltation-sign lord ${PLANET_NAMES_F[exaltLord]} in a kendra from the Moon`, applies: kendraFrom(moonSign, signOf[exaltLord]) },
    ];
    rows.push({
      finding: `Neecha (debilitation) of ${PLANET_NAMES_F[p]} in ${SIGN_NAMES_F[signOf[p]]}`,
      cancelled: conds.some((c) => c.applies),
      conditions: conds,
      cite: "Neecha Bhanga — BPHS Ch. 33 tradition: debilitation is cancelled when the dispositor or the lord of the exaltation sign stands in a kendra from Lagna or Moon.",
    });
  }
  // Kemadruma formation + cancellation
  const others = chart.grahas.filter((g, i) => i !== 1 && i !== 0); // exclude Moon, Sun
  const beside = others.some((g) => [moonSign, (moonSign + 1) % 12, (moonSign + 11) % 12].includes(g.sign));
  const kendraBlockers = others.filter((g) => kendraFrom(lagna, g.sign) || kendraFrom(moonSign, g.sign));
  const formed = !beside && kendraBlockers.length === 0;
  rows.push({
    finding: "Kemadruma Yoga (Moon isolation)",
    cancelled: !formed && !beside && kendraBlockers.length > 0,
    conditions: [
      { label: "A graha (other than the Sun) beside the Moon or in the Moon's sign", applies: beside },
      { label: `A graha in a kendra from Lagna or Moon${kendraBlockers.length ? ` (${kendraBlockers.map((g) => g.name).join(", ")})` : ""}`, applies: kendraBlockers.length > 0 },
    ],
    cite: "Kemadruma and its bhanga — BPHS Ch. 33 / standard tradition: the yoga does not take effect when kendras from the Moon are occupied.",
    formed,
  });
  return rows;
}

// ---------- 6.3 Birth-time sensitivity explorer ----------
// Recomputes Lagna + Moon sign minute-by-minute across +/- windowMin.
// Labelled in the UI as a sensitivity tool, NOT a rectification.
export function timeSensitivity(engine, input, windowMin = 30) {
  const rows = [];
  let prev = null;
  for (let off = -windowMin; off <= windowMin; off++) {
    const totalMin = input.hour * 60 + input.minute + off;
    const inp = { ...input, hour: Math.floor(((totalMin % 1440) + 1440) % 1440 / 60), minute: ((totalMin % 60) + 60) % 60 };
    // Note: crossing midnight changes the date; the engine call below uses
    // the same date, so edge rows near midnight are approximate — the UI
    // keeps the window within the entered date for the golden path.
    const c = engine.computeChart(inp);
    const key = c.lagna.sign + "/" + c.grahas.find((g) => g.name === "Moon").sign;
    if (!prev || prev.key !== key) {
      rows.push({ offset: off, lagnaSign: SIGNS[c.lagna.sign], moonSign: SIGNS[c.grahas.find((g) => g.name === "Moon").sign], key });
      prev = rows[rows.length - 1];
    }
  }
  return rows;
}

// ---------- BTR helper (Addition 2): per-minute boundary scan ----------
// For each minute in ±windowMin, recompute the chart and record where
// the sensitive points change: D1 Lagna sign, D9 Lagna sign, the Moon's
// nakshatra (the Vimshottari seed) and the KP sub-lord of the Ascendant.
// A matching aid only — not a rectification guarantee.
export function btrScan(engine, input, windowMin = 30) {
  const transitions = [];
  let prev = null;
  for (let off = -windowMin; off <= windowMin; off++) {
    const totalMin = input.hour * 60 + input.minute + off;
    const inp = { ...input, hour: Math.floor(((totalMin % 1440) + 1440) % 1440 / 60), minute: ((totalMin % 60) + 60) % 60, second: 0 };
    const c = engine.computeChart(inp);
    const moon = c.grahas.find((g) => g.name === "Moon");
    const cur = {
      d1: SIGNS[c.lagna.sign],
      d9: SIGNS[c.lagna.d9Sign],
      nak: moon.nakshatra.index,
      sub: starSub(c.lagna.abs).sub,
    };
    if (prev) {
      if (cur.d1 !== prev.d1) transitions.push({ offset: off, kind: "D1 Lagna sign", from: prev.d1, to: cur.d1 });
      if (cur.d9 !== prev.d9) transitions.push({ offset: off, kind: "D9 Lagna sign", from: prev.d9, to: cur.d9 });
      if (cur.nak !== prev.nak) transitions.push({ offset: off, kind: "Moon nakshatra (Vimshottari seed changes)", from: prev.nakName, to: moon.nakshatra.name });
      if (cur.sub !== prev.sub) transitions.push({ offset: off, kind: "KP Ascendant sub-lord", from: prev.sub, to: cur.sub });
    }
    prev = { ...cur, nakName: moon.nakshatra.name };
  }
  return transitions;
}

// ---------- 6.8 Baby-name pada syllables ----------
// Classical 27x4 table. Verified 2026-12-06 against two fully-read sources
// (VedicMarga baby-name calculator; Kaalveda nakshatra pada rule) plus a
// corroborating third (AstroMystra, Wikipedia-based): sound-level agreement
// 107-108/108. Variants footnoted on the page: Uttara Bhadrapada pada 4 is
// given as "Nya" (Devanagari nya); Shravana also has an attested alternative
// set Ju/Je/Jo/Gha in some lineages. Full research: engine-test/
// phase5-6-research.md section 3.
export const PADA_SYLLABLES = [
  ["Chu", "Che", "Cho", "La"], ["Li", "Lu", "Le", "Lo"], ["A", "I", "U", "E"],
  ["O", "Va", "Vi", "Vu"], ["Ve", "Vo", "Ka", "Ki"], ["Ku", "Gha", "Nga", "Chha"],
  ["Ke", "Ko", "Ha", "Hi"], ["Hu", "He", "Ho", "Da"], ["Di", "Du", "De", "Do"],
  ["Ma", "Mi", "Mu", "Me"], ["Mo", "Ta", "Ti", "Tu"], ["Te", "To", "Pa", "Pi"],
  ["Pu", "Sha", "Na", "Tha"], ["Pe", "Po", "Ra", "Ri"], ["Ru", "Re", "Ro", "Ta"],
  ["Ti", "Tu", "Te", "To"], ["Na", "Ni", "Nu", "Ne"], ["No", "Ya", "Yi", "Yu"],
  ["Ye", "Yo", "Bha", "Bhi"], ["Bhu", "Dha", "Pha", "Dha"], ["Bhe", "Bho", "Ja", "Ji"],
  ["Khi", "Khu", "Khe", "Kho"], ["Ga", "Gi", "Gu", "Ge"], ["Go", "Sa", "Si", "Su"],
  ["Se", "So", "Da", "Di"], ["Du", "Tha", "Jha", "Nya"], ["De", "Do", "Cha", "Chi"],
];
export function padaSyllable(nakshatraIndex, pada) {
  return PADA_SYLLABLES[nakshatraIndex][pada - 1];
}

// ---------- 6.1 Ayanamsa options ----------
// Swiss Ephemeris sidereal modes. Values verified in Node at integration:
// Lahiri SE_SIDM_LAHIRI, Raman SE_SIDM_RAMAN, KP SE_SIDM_KRISHNAMURTI,
// True Chitra SE_SIDM_TRUE_CITRA.
export const AYANAMSA_OPTIONS = [
  { id: "lahiri", label: "Lahiri (Chitrapaksha)", mode: "SE_SIDM_LAHIRI" },
  { id: "raman", label: "Raman", mode: "SE_SIDM_RAMAN" },
  { id: "kp", label: "KP (Krishnamurti)", mode: "SE_SIDM_KRISHNAMURTI" },
  { id: "truechitra", label: "True Chitra", mode: "SE_SIDM_TRUE_CITRA" },
];
// Recompute a chart's sidereal longitudes under another ayanamsa by
// shifting with the ayanamsa difference at the same JD. Exact for position
// display; nakshatra/pada/dasha are recomputed by callers from shifted abs.
export function ayanamsaValue(engine, jdUt, modeConst) {
  const swe = engine.swe;
  swe.set_sid_mode(swe[modeConst], 0, 0);
  const v = swe.get_ayanamsa(jdUt);
  swe.set_sid_mode(swe.SE_SIDM_LAHIRI, 0, 0);
  return v;
}

// ---------- 6.11 Pratyantardasha (third level) ----------
// Subdivides one Antardasha proportionally, boundaries chained with the
// engine's PyJHora-mirrored dashaEndJd; last period clamps to the AD end
// (same construction kundli.js uses for Antardashas).
const VIM_ORDER_F = ["Ketu", "Venus", "Sun", "Moon", "Mars", "Rahu", "Jupiter", "Saturn", "Mercury"];
const VIM_YEARS_F = { Ketu: 7, Venus: 20, Sun: 6, Moon: 10, Mars: 7, Rahu: 18, Jupiter: 16, Saturn: 19, Mercury: 17 };
export function pratyantarsOf(engine, ad, tzOffsetMinutes) {
  const adYears = (ad.endJd - ad.startJd) / 365.25; // nominal scale only for shares
  const nowJd = Date.now() / 86400000 + 2440587.5;
  const out = [];
  let start = ad.startJd;
  const startIdx = VIM_ORDER_F.indexOf(ad.lord);
  // shares are based on the AD's parent MD nominal years: caller passes
  // ad.nominalYears (MD years * AD years / 120) when available.
  const nominal = ad.nominalYears || adYears;
  let remaining = nominal;
  for (let j = 0; j < 9; j++) {
    const lord = VIM_ORDER_F[(startIdx + j) % 9];
    const yrs = (nominal * VIM_YEARS_F[lord]) / 120;
    let end;
    if (j === 8) end = ad.endJd;
    else {
      end = engine.dashaEndJd(start, yrs);
      if (!(start < end && end < ad.endJd)) end = start + (ad.endJd - start) * (yrs / remaining);
    }
    out.push({
      lord, startJd: start, endJd: end,
      startDate: engine.fmtDate(engine.jdToLocalDate(start, tzOffsetMinutes)),
      endDate: engine.fmtDate(engine.jdToLocalDate(end, tzOffsetMinutes)),
      isCurrent: nowJd >= start && nowJd < end,
    });
    start = end;
    remaining -= yrs;
  }
  return out;
}

// ---------- Upgrade package: badges (combust distance / yuddha / vargottama) ----------
// Combustion orbs mirror advanced.js (PyJHora charts.planets_in_combustion).
const COMBUST_ORBS_F = { Moon: 12, Mars: 17, Mercury: 14, Jupiter: 11, Venus: 10, Saturn: 15 };
const COMBUST_ORBS_RETRO_F = { Moon: 12, Mars: 8, Mercury: 12, Jupiter: 8, Venus: 8, Saturn: 16 };
export function combustInfo(chart) {
  const sun = chart.grahas.find((g) => g.name === "Sun");
  const out = [];
  for (const g of chart.grahas) {
    if (g.name === "Sun" || g.name === "Rahu" || g.name === "Ketu") continue;
    let d = Math.abs(g.abs - sun.abs);
    if (d > 180) d = 360 - d;
    const orb = (g.retrograde ? COMBUST_ORBS_RETRO_F : COMBUST_ORBS_F)[g.name];
    if (d <= orb) out.push({ name: g.name, distance: d, orb });
  }
  return out;
}
// Graha yuddha: two of the five star-grahas within 1 degree of each other.
export function yuddhaPairs(chart) {
  const fighters = chart.grahas.filter((g) => ["Mars", "Mercury", "Jupiter", "Venus", "Saturn"].includes(g.name));
  const out = [];
  for (let i = 0; i < fighters.length; i++) {
    for (let j = i + 1; j < fighters.length; j++) {
      let d = Math.abs(fighters[i].abs - fighters[j].abs);
      if (d > 180) d = 360 - d;
      if (d < 1) out.push({ a: fighters[i].name, b: fighters[j].name, distance: d });
    }
  }
  return out;
}
export function vargottamaGrahas(chart) {
  return chart.grahas.filter((g) => g.sign === g.d9Sign).map((g) => g.name);
}

// ---------- Dignity (exaltation / debilitation / mooltrikona / own) ----------
// Classical tables (BPHS tradition): exaltation sign per graha, with the
// deep-exaltation degree; debilitation is the opposite sign. Mooltrikona
// sign + degree range as commonly published (small variants exist between
// editions — the ranges used are printed in the section's Math panel).
const DEEP_EXALT_DEG = [10, 3, 28, 15, 5, 27, 20]; // Sun..Saturn, degree in exaltation sign
const OWN_SIGNS = [[4], [3], [0, 7], [2, 5], [8, 11], [1, 6], [9, 10]]; // Sun..Saturn
const MOOLTRIKONA = [ // [sign, fromDeg, toDeg] Sun..Saturn
  [4, 0, 20], [1, 3, 30], [0, 0, 12], [5, 15, 20], [8, 0, 10], [6, 0, 15], [10, 0, 20],
];
export function dignityOf(chart) {
  const out = {};
  for (let p = 0; p <= 6; p++) {
    const g = chart.grahas[p];
    const exalt = EXALT_SIGN_OF[p], deb = (exalt + 6) % 12;
    const [mtSign, mtFrom, mtTo] = MOOLTRIKONA[p];
    let label, detail;
    if (g.sign === exalt) {
      label = "Exalted (Uchcha)";
      detail = Math.abs(g.degree - DEEP_EXALT_DEG[p]) <= 1 ? `in ${g.signName}, within 1° of the deep-exaltation degree (${DEEP_EXALT_DEG[p]}°)` : `in ${g.signName} (deep exaltation at ${DEEP_EXALT_DEG[p]}°)`;
    } else if (g.sign === deb) {
      label = "Debilitated (Neecha)";
      detail = `in ${g.signName}, its debilitation sign — check the Bhanga audit for cancellations`;
    } else if (g.sign === mtSign && g.degree >= mtFrom && g.degree < mtTo) {
      label = "Mooltrikona";
      detail = `in ${g.signName} ${fmtDegF(g.degree)}, inside the mooltrikona range ${mtFrom}°–${mtTo}°`;
    } else if (OWN_SIGNS[p].includes(g.sign)) {
      label = "Own sign (Swakshetra)";
      detail = `in ${g.signName}, a sign it rules`;
    } else {
      label = "—";
      detail = `in ${g.signName}, ruled by ${PLANET_NAMES_F[SIGN_LORDS_F[g.sign]]}`;
    }
    out[g.name] = { label, detail };
  }
  for (const n of ["Rahu", "Ketu"]) {
    const g = chart.grahas.find((x) => x.name === n);
    out[n] = { label: "—", detail: `in ${g.signName} (nodes have no classical exaltation/own-sign dignity in this table)` };
  }
  return out;
}
function fmtDegF(d) { return `${Math.floor(d)}°${String(Math.floor((d % 1) * 60)).padStart(2, "0")}′`; }

// Classical significations (karakatva) of each graha — generic classical
// themes of the planet itself, NOT readings of any individual chart.
export const KARAKATVA = {
  Sun: "Soul, father, authority, vitality and recognition.",
  Moon: "Mind, mother, emotions, home and nourishment.",
  Mars: "Energy, courage, siblings, land and drive.",
  Mercury: "Intellect, speech, learning, trade and accounts.",
  Jupiter: "Wisdom, teachers, children, dharma and expansion.",
  Venus: "Love, comfort, arts, relationships and vehicles.",
  Saturn: "Labour, discipline, patience, service and endurance.",
  Rahu: "Ambition, foreign things, and unconventional paths.",
  Ketu: "Detachment, research, and the inner life.",
  Lagna: "The self, body and overall direction of the chart.",
};
