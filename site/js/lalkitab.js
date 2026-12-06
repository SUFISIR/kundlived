// KundliVed — Stage H: Lal Kitab section.
// A 20th-century system (five Urdu books, 1939–1952, Pt. Roop Chand
// Joshi) — NOT classical BPHS. Houses are FIXED: khana 1 is always
// Aries, khana N is always the Nth sign; the birth Lagna plays no role.
// Tables below are the commonly circulated 1952-edition summaries;
// editions and teachers differ on extended Pakka Ghar seats and on some
// Rin formulations, and the page says so. Upays are information only.

export const LK_PAKKA = { // planet name -> pakka ghar khanas (primary consensus table)
  Sun: [1], Moon: [4], Mars: [3, 8], Mercury: [6, 7], Jupiter: [2, 5, 9],
  Venus: [7], Saturn: [8, 10, 11], Rahu: [12], Ketu: [6],
};
export const LK_EXALT = { Sun: 1, Moon: 2, Mars: 10, Mercury: 6, Jupiter: 4, Venus: 12, Saturn: 7 };
// Lal Kitab house aspects (the HOUSE aspects, one-way): from -> [{to, pct}]
export const LK_ASPECTS = {
  1: [{ to: 7, pct: 100 }], 4: [{ to: 10, pct: 100 }],
  3: [{ to: 9, pct: 50 }, { to: 11, pct: 50 }], 5: [{ to: 9, pct: 50 }],
  2: [{ to: 6, pct: 25 }], 6: [{ to: 12, pct: 25 }], 8: [{ to: 2, pct: 25 }],
};

export function lkPlacements(chart) {
  // khana = sign index + 1 (fixed Aries-first houses)
  const byPlanet = {}, byKhana = {};
  for (const g of chart.grahas) {
    const khana = g.sign + 1;
    byPlanet[g.name] = khana;
    (byKhana[khana] ??= []).push(g.name);
  }
  return { byPlanet, byKhana };
}

export function lkStatus(chart) {
  const { byPlanet, byKhana } = lkPlacements(chart);
  const rows = Object.entries(byPlanet).map(([name, khana]) => ({
    name, khana,
    pakka: (LK_PAKKA[name] || []).includes(khana),
    exalted: LK_EXALT[name] === khana,
  }));
  // Houses receiving an aspect from an occupied house
  const aspected = new Set();
  for (const khana of Object.keys(byKhana).map(Number)) {
    for (const a of LK_ASPECTS[khana] || []) aspected.add(a.to);
  }
  const sleepingHouses = [];
  for (let k = 1; k <= 12; k++) if (!byKhana[k] && !aspected.has(k)) sleepingHouses.push(k);
  // A planet sleeps when every house its khana aspects is empty —
  // unless it sits in its pakka ghar or exaltation house.
  const sleepingPlanets = rows.filter((r) => {
    if (r.pakka || r.exalted) return false;
    const targets = (LK_ASPECTS[r.khana] || []).map((a) => a.to);
    return targets.length === 0 || targets.every((t) => !byKhana[t]);
  }).map((r) => r.name);
  // Teva patterns (chart types)
  const ENEMIES = { Sun: ["Saturn", "Venus"], Moon: ["Rahu", "Ketu"], Mars: ["Mercury"], Mercury: ["Moon"], Jupiter: ["Mercury", "Venus"], Venus: ["Sun", "Moon"], Saturn: ["Sun", "Moon", "Mars"], Rahu: ["Sun", "Moon", "Mars"], Ketu: ["Sun", "Moon"] };
  const in10 = byKhana[10] || [];
  let andhaTeva = false;
  for (let i = 0; i < in10.length; i++) for (let j = i + 1; j < in10.length; j++) {
    if ((ENEMIES[in10[i]] || []).includes(in10[j]) || (ENEMIES[in10[j]] || []).includes(in10[i])) andhaTeva = true;
  }
  const ratandhaTeva = byPlanet.Sun === 4 && byPlanet.Saturn === 7;
  return { rows, byKhana, sleepingHouses, sleepingPlanets, andhaTeva, ratandhaTeva };
}

// Rin indicators — 1952 edition as commonly summarised (six of the nine;
// the remaining formulations could not be sourced consistently).
export const LK_RIN = [
  { name: "Pitru Rin (ancestors)", test: (p) => [5, 9, 12].includes(p.Jupiter) || p.Ketu === 9 || p.Sun === 9, rule: "Jupiter in khana 5, 9 or 12, or Sun/Ketu in khana 9" },
  { name: "Matru Rin (mother)", test: (p) => p.Ketu === 4, rule: "Ketu in khana 4" },
  { name: "Stree Rin (spouse)", test: (p) => [2, 7].includes(p.Sun) || [2, 7].includes(p.Moon) || [2, 7].includes(p.Rahu), rule: "Sun, Moon or Rahu in khana 2 or 7" },
  { name: "Bhratru Rin (siblings)", test: (p) => [1, 8].includes(p.Mercury) || [1, 8].includes(p.Ketu), rule: "Mercury or Ketu in khana 1 or 8" },
  { name: "Swa Rin (own deeds)", test: (p) => p.Venus === 5 || p.Mercury === 5 || p.Rahu === 5, rule: "Venus, Mercury or Rahu in khana 5" },
  { name: "Kanya Rin (daughters)", test: (p) => p.Venus === 6 || p.Moon === 6 || p.Rahu === 6, rule: "Venus, Moon or Rahu in khana 6" },
];
export function lkRin(chart) {
  const { byPlanet } = lkPlacements(chart);
  return LK_RIN.map((r) => ({ name: r.name, rule: r.rule, present: r.test(byPlanet) }));
}

// The 35-year Lal Kitab cycle (order and years as published):
// Saturn 6, Rahu 6, Ketu 3, Jupiter 6, Sun 2, Moon 1, Venus 3, Mars 6, Mercury 2.
export const LK_CYCLE = [["Saturn", 6], ["Rahu", 6], ["Ketu", 3], ["Jupiter", 6], ["Sun", 2], ["Moon", 1], ["Venus", 3], ["Mars", 6], ["Mercury", 2]];
export function lkCyclePeriods(cycles = 3) {
  const out = [];
  let age = 0;
  for (let c = 0; c < cycles; c++) for (const [name, years] of LK_CYCLE) {
    out.push({ name, years, fromAge: age, toAge: age + years });
    age += years;
  }
  return out;
}
