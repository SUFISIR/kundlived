// KundliVed — Stage E: KP deep data.
//   Sub-sub lords: the Vimshottari-proportional subdivision applied one level
//     deeper than kp.js starSub (sub divided into sub-subs from the sub lord).
//   4-tier significators: the tier definitions published by the kpastro
//     project (A: planets in the star of the occupants; B: occupants;
//     C: planets in the star of the house lord; D: the house lord), computed
//     on the KP chart (KP ayanamsa, Placidus cusps, cusp-arc occupancy).
//   Ruling Planets: the classical KP set for the moment of judgement —
//     Ascendant sign/star/sub lords, Moon sign/star/sub lords, day lord.
//   Khullar Cuspal Interlinks: each cusp's sign/star/sub/sub-sub lords, with
//     cusps grouped by shared sub-sub lord (labelled KP / Khullar).
// Verified in tests/verify-stageE.mjs by independent recomputation.

import { computeKP, starSub } from "./kp.js";
import { norm360 } from "./kundli.js";

const VIM_ORDER = ["Ketu", "Venus", "Sun", "Moon", "Mars", "Rahu", "Jupiter", "Saturn", "Mercury"];
const VIM_YEARS = { Ketu: 7, Venus: 20, Sun: 6, Moon: 10, Mars: 7, Rahu: 18, Jupiter: 16, Saturn: 19, Mercury: 17 };
const NAK_SPAN = 360 / 27;
export const SIGN_LORD_NAMES = ["Mars", "Venus", "Mercury", "Moon", "Sun", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Saturn", "Jupiter"];
const DAY_LORDS = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn"];

// Sub-sub lord of an absolute sidereal longitude (KP subdivision level 3).
export function subSubLord(abs) {
  const lon = norm360(abs);
  const nakIndex = Math.floor(lon / NAK_SPAN);
  const star = starSub(lon).starLord;
  const off = lon - nakIndex * NAK_SPAN;
  const start = VIM_ORDER.indexOf(star);
  let acc = 0, sub = null, subStart = 0, subWidth = 0;
  for (let i = 0; i < 9; i++) {
    const lord = VIM_ORDER[(start + i) % 9];
    const width = (VIM_YEARS[lord] / 120) * NAK_SPAN;
    if (off < acc + width || i === 8) { sub = lord; subStart = acc; subWidth = width; break; }
    acc += width;
  }
  const within = off - subStart;
  const sStart = VIM_ORDER.indexOf(sub);
  let acc2 = 0;
  for (let j = 0; j < 9; j++) {
    const lord = VIM_ORDER[(sStart + j) % 9];
    const width = (VIM_YEARS[lord] / 120) * subWidth;
    if (within < acc2 + width || j === 8) return lord;
    acc2 += width;
  }
  return sub;
}

// KP house (1..12) of a longitude: the Placidus cusp arc containing it.
export function kpHouseOf(kp, abs) {
  const lon = norm360(abs);
  for (let h = 0; h < 12; h++) {
    const start = kp.cusps[h].abs;
    const end = kp.cusps[(h + 1) % 12].abs;
    if (norm360(lon - start) < norm360(end - start)) return h + 1;
  }
  return 12;
}

export function significators(kp) {
  const occupants = Array.from({ length: 12 }, () => []);
  kp.planets.forEach((p) => occupants[kpHouseOf(kp, p.abs) - 1].push(p.name));
  const inStarOf = (names) => kp.planets.filter((p) => names.includes(p.starLord)).map((p) => p.name);
  return kp.cusps.map((c, i) => {
    const lord = SIGN_LORD_NAMES[c.sign];
    return {
      house: c.house,
      lord,
      A: inStarOf(occupants[i]),
      B: occupants[i],
      C: inStarOf([lord]),
      D: [lord],
    };
  });
}

export function rulingPlanets(engine, input) {
  const kp = computeKP(engine, input);
  const asc = kp.cusps[0];
  const moon = kp.planets.find((p) => p.name === "Moon");
  const weekday = new Date(Date.UTC(input.year, input.month - 1, input.day)).getUTCDay();
  return [
    { role: "Ascendant sign lord", planet: SIGN_LORD_NAMES[asc.sign] },
    { role: "Ascendant star lord", planet: asc.starLord },
    { role: "Ascendant sub lord", planet: asc.subLord },
    { role: "Moon sign lord", planet: SIGN_LORD_NAMES[moon.sign] },
    { role: "Moon star lord", planet: moon.starLord },
    { role: "Moon sub lord", planet: moon.subLord },
    { role: "Day lord", planet: DAY_LORDS[weekday] },
  ];
}

export function cuspalInterlinks(kp) {
  const cusps = kp.cusps.map((c) => ({
    house: c.house,
    signLord: SIGN_LORD_NAMES[c.sign],
    starLord: c.starLord,
    subLord: c.subLord,
    ssl: subSubLord(c.abs),
  }));
  const groups = {};
  cusps.forEach((c) => { (groups[c.ssl] = groups[c.ssl] || []).push(c.house); });
  return { cusps, groups };
}
