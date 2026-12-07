// KundliVed — Phase B2: Weekly / Monthly / Yearly rashifal.
//
// Everything shown is derived from REAL transit data computed by the
// same gochar engine as the Daily page: sign positions at the period
// start and every sign ingress inside the period (bisected on the
// engine's own longitudes). For each Moon sign, the text is assembled
// from template themes keyed to the ACTUAL house each graha occupies
// from that sign — so two signs receive different text exactly when
// their transit facts differ. Framing is the site's standing one:
// general classical themes from actual transits — tendencies, not
// promises. No guarantees, no death/health/legal predictions.

import { SIGNS, norm360 } from "./kundli.js";
import { transitRowsAt, jdForLocalCivil } from "./daily.js";

const BODIES = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn", "Rahu", "Ketu"];
const SLOW = ["Saturn", "Jupiter", "Rahu", "Ketu"];

const houseFrom = (planetSign, moonSign) => (((planetSign - moonSign) % 12) + 12) % 12 + 1;

// Classical house themes per slow graha (general tendencies only).
const SATURN_HOUSE = [
  "Saturn transits your 1st house — the peak of Sade Sati: a demanding, slow-building period in the classical reading; steady work over speed",
  "Saturn transits your 2nd house — family resources and savings ask for patience and plain accounting",
  "Saturn transits your 3rd house — effort and initiative are favoured; results come through your own exertion",
  "Saturn transits your 4th house — Dhaiya (Kantaka Shani): home and peace of mind need deliberate care and rest",
  "Saturn transits your 5th house — study, children and speculation move slowly; the tradition counsels patience",
  "Saturn transits your 6th house — classically a strong Saturn: work, routine and overcoming rivals and debts",
  "Saturn transits your 7th house — partnerships move at Saturn's pace; commitments are tested for durability",
  "Saturn transits your 8th house — Dhaiya (Ashtama Shani): a cautious period in the classical reading; keep papers, rest and routines in order",
  "Saturn transits your 9th house — elders, teachers and long plans meet delays; perseverance is the theme",
  "Saturn transits your 10th house — career effort is heavy but visible; reputation is built slowly",
  "Saturn transits your 11th house — gains through networks and steady work are classically favoured",
  "Saturn transits your 12th house — Sade Sati begins (first phase): spending control and quiet, regular habits help",
];
const JUPITER_HOUSE = [
  "Jupiter transits your 1st house — classically supportive for confidence, guidance and new starts",
  "Jupiter transits your 2nd house — family, speech and savings are classically favoured",
  "Jupiter transits your 3rd house — a mixed Jupiter: effort is needed; short journeys and siblings feature",
  "Jupiter transits your 4th house — home and inner steadiness are classically supported",
  "Jupiter transits your 5th house — classically one of Jupiter's best: study, children and creative work favoured",
  "Jupiter transits your 6th house — a working Jupiter: health routines and service ask for attention",
  "Jupiter transits your 7th house — partnerships and alliances are classically favoured",
  "Jupiter transits your 8th house — a quiet Jupiter: joint resources and research; keep expectations measured",
  "Jupiter transits your 9th house — classically excellent: teachers, dharma and long-term plans favoured",
  "Jupiter transits your 10th house — work and standing are classically supported",
  "Jupiter transits your 11th house — classically strong for gains, friends and networks",
  "Jupiter transits your 12th house — a reflective Jupiter: charity, rest and behind-the-scenes work",
];
const RAHU_HOUSE = [
  "Rahu transits your 1st house — ambition and self-image run high in the classical reading; keep counsel before big leaps",
  "Rahu transits your 2nd house — appetite around money and speech grows; the tradition counsels measured words",
  "Rahu transits your 3rd house — classically bold: initiative, media and siblings feature strongly",
  "Rahu transits your 4th house — restlessness at home; changes of place are a theme",
  "Rahu transits your 5th house — speculation and romance run hot in the classical reading; think twice",
  "Rahu transits your 6th house — classically a strong Rahu for competition and overcoming opposition",
  "Rahu transits your 7th house — partnerships carry unusual intensity; choose allies carefully",
  "Rahu transits your 8th house — sudden turns around shared resources; keep documents in order",
  "Rahu transits your 9th house — questioning of beliefs and long journeys are themes",
  "Rahu transits your 10th house — career ambition is amplified; visibility cuts both ways",
  "Rahu transits your 11th house — classically strong for gains and large networks",
  "Rahu transits your 12th house — foreign links, expenses and retreat are themes; guard sleep",
];
const KETU_HOUSE = [
  "Ketu transits your 1st house — a detached, inward tone toward the self in the classical reading",
  "Ketu transits your 2nd house — detachment around possessions; speech turns blunt",
  "Ketu transits your 3rd house — quiet courage; siblings and short trips take a back seat",
  "Ketu transits your 4th house — detachment at home; an unsettled base is a theme",
  "Ketu transits your 5th house — creative and study matters turn inward; speculation is not favoured",
  "Ketu transits your 6th house — classically workable: routine, service and clearing old matters",
  "Ketu transits your 7th house — distance or unusual turns in partnerships are a theme",
  "Ketu transits your 8th house — research, occult interests and sudden changes feature",
  "Ketu transits your 9th house — faith is questioned and rebuilt; pilgrimage and study feature",
  "Ketu transits your 10th house — career detachment; work behind the scenes is favoured",
  "Ketu transits your 11th house — gains feel uneven; networks thin and reform",
  "Ketu transits your 12th house — classically a moksha-leaning Ketu: retreat, rest and spiritual practice favoured",
];
const THEME = { Saturn: SATURN_HOUSE, Jupiter: JUPITER_HOUSE, Rahu: RAHU_HOUSE, Ketu: KETU_HOUSE };

function ingresses(engine, body, jdStart, jdEnd) {
  // Daily scan + bisection on the body's sidereal longitude crossing
  // a sign boundary. Nodes move retrograde — handled by watching the
  // sign index change in either direction.
  const absAt = (jd) => transitRowsAt(engine, jd).find((r) => r.name === body).abs;
  const out = [];
  let t0 = jdStart, a0 = absAt(t0), s0 = Math.floor(a0 / 30);
  for (let t1 = jdStart + 1; t1 <= jdEnd + 1e-9; t1 += 1) {
    const tt = Math.min(t1, jdEnd);
    const a1 = absAt(tt), s1 = Math.floor(a1 / 30);
    if (s1 !== s0) {
      const boundary = ((s0 + (s1 > s0 || (s0 === 11 && s1 === 0) ? 1 : 0)) * 30) % 360;
      const dist = (jd) => { const x = norm360(absAt(jd) - boundary); return x > 180 ? x - 360 : x; };
      let lo = t0, hi = tt;
      const dLo = dist(lo);
      for (let i = 0; i < 42; i++) {
        const mid = (lo + hi) / 2;
        if ((dist(mid) < 0) === (dLo < 0)) lo = mid; else hi = mid;
      }
      out.push({ body, jd: (lo + hi) / 2, fromSign: s0, toSign: s1 });
      a0 = a1; s0 = s1;
    }
    t0 = tt;
  }
  return out;
}

const isoOf = (engine, jd, tz) => {
  const loc = engine.jdToLocalDate(jd, tz); // jdToLocalDate applies the tz shift itself
  return `${loc.year}-${String(loc.month).padStart(2, "0")}-${String(Math.floor(loc.day)).padStart(2, "0")}`;
};

/**
 * periodRashifal(engine, kind, anchor {y,m,d}, tzOffsetMinutes)
 * kind: "weekly" | "monthly" | "yearly". Returns per-sign facts + text.
 */
export function periodRashifal(engine, kind, anchor, tzOffsetMinutes) {
  const tz = tzOffsetMinutes;
  let start, end, label;
  if (kind === "weekly") {
    const dow = new Date(Date.UTC(anchor.y, anchor.m - 1, anchor.d)).getUTCDay(); // 0 Sun
    const back = (dow + 6) % 7; // to Monday
    const s = new Date(Date.UTC(anchor.y, anchor.m - 1, anchor.d - back));
    start = { y: s.getUTCFullYear(), m: s.getUTCMonth() + 1, d: s.getUTCDate() };
    const e = new Date(s.getTime() + 6 * 86400000);
    end = { y: e.getUTCFullYear(), m: e.getUTCMonth() + 1, d: e.getUTCDate() };
    label = "Week";
  } else if (kind === "monthly") {
    start = { y: anchor.y, m: anchor.m, d: 1 };
    const last = new Date(Date.UTC(anchor.y, anchor.m, 0)).getUTCDate();
    end = { y: anchor.y, m: anchor.m, d: last };
    label = "Month";
  } else {
    start = { y: anchor.y, m: 1, d: 1 };
    end = { y: anchor.y, m: 12, d: 31 };
    label = "Year";
  }
  const jdStart = jdForLocalCivil(engine, start.y, start.m, start.d, 12, tz);
  const jdEnd = jdForLocalCivil(engine, end.y, end.m, end.d, 12, tz);
  const startRows = transitRowsAt(engine, jdStart);
  const posAtStart = {};
  for (const r of startRows) posAtStart[r.name] = r;

  const allIng = [];
  for (const b of BODIES) {
    if (b === "Moon") continue;
    allIng.push(...ingresses(engine, b, jdStart, jdEnd));
  }
  allIng.sort((a, b2) => a.jd - b2.jd);

  // Moon's path: weekly = sign per day; monthly/yearly = its ingresses count + dates (monthly only).
  const moonDays = [];
  if (kind === "weekly") {
    for (let i = 0; i < 7; i++) {
      const jd = jdStart + i;
      moonDays.push(transitRowsAt(engine, jd).find((r) => r.name === "Moon").sign);
    }
  }
  const moonIng = kind === "monthly" ? ingresses(engine, "Moon", jdStart, jdEnd) : [];

  const rows = [];
  for (let s = 0; s < 12; s++) {
    const facts = [];
    for (const p of SLOW) {
      facts.push({ planet: p, sign: posAtStart[p].sign, house: houseFrom(posAtStart[p].sign, s) });
    }
    const sunHouse = houseFrom(posAtStart.Sun.sign, s);
    const ingFacts = allIng.map((g) => ({
      planet: g.body, dateISO: isoOf(engine, g.jd, tz), toSign: g.toSign, house: houseFrom(g.toSign, s),
    }));
    const moonHouses = kind === "weekly" ? [...new Set(moonDays.map((ms) => houseFrom(ms, s)))] : null;

    const parts = [];
    parts.push(THEME.Saturn[facts[0].house - 1] + ".");
    parts.push(THEME.Jupiter[facts[1].house - 1] + ".");
    parts.push(THEME.Rahu[facts[2].house - 1] + ".");
    parts.push(THEME.Ketu[facts[3].house - 1] + ".");
    if (kind === "weekly" && moonHouses) {
      parts.push(`The Moon moves through your ${moonHouses.map((h) => ordinal(h)).join(", ")} house${moonHouses.length > 1 ? "s" : ""} this week, so the week's tone shifts with it.`);
    }
    if (kind === "monthly") {
      parts.push(`The Sun transits your ${ordinal(sunHouse)} house at the month's start, and the Moon completes a full circuit of your houses during the month.`);
    }
    if (kind === "yearly") {
      parts.push(`The Sun begins the year in your ${ordinal(sunHouse)} house and completes a full circuit of your houses over the year.`);
    }
    const notable = ingFacts.filter((f) => SLOW.includes(f.planet));
    for (const f of notable) {
      parts.push(`${f.planet} enters ${SIGNS[f.toSign]} — your ${ordinal(f.house)} house — on ${f.dateISO}, shifting that theme mid-${label.toLowerCase()}.`);
    }
    rows.push({
      sign: SIGNS[s],
      facts: {
        slow: facts.map((f) => ({ planet: f.planet, signName: SIGNS[f.sign], house: f.house })),
        sunHouse,
        ingresses: ingFacts,
        moonHouses,
        moonIngressCount: kind === "yearly" ? null : moonIng.length,
      },
      text: parts.join(" "),
    });
  }
  return {
    kind, label,
    startISO: isoOf(engine, jdStart, tz), endISO: isoOf(engine, jdEnd, tz),
    ingressCount: allIng.length,
    rows,
  };
}

function ordinal(n) {
  return ["1st", "2nd", "3rd", "4th", "5th", "6th", "7th", "8th", "9th", "10th", "11th", "12th"][n - 1];
}
