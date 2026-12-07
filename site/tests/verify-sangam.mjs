/**
 * verify-sangam.mjs — Addition 8: Three Lenses, One Kundli.
 *
 * 1) Golden chart reproduces the owner's own convergences:
 *    Mercury (strongest Shadbala + Bhagyank 5 + LK khana 1),
 *    Moon (weakest + Moolank 2 + LK khana 6),
 *    Jupiter (current MD + LK Pakka Ghar),
 *    Mars (LK cycle period + Lo Shu 9 dominant ×3),
 *    plus the period difference card (Vimshottari Guru–Shukra vs
 *    LK cycle Mangal).
 * 2) Sangam card count/set equals an INDEPENDENT recomputation of
 *    the documented point rules from the raw modules.
 * 3) A second chart must NOT show the Mercury convergence card.
 * 4) Banned promise-words across all hissas, EN + Hindi.
 * 5) Hindi parity for labels, LK facts and Sangam cards.
 */
import { createKundliEngine, SIGNS } from "../js/kundli.js";
import { computeAdvanced } from "../js/advanced.js";
import { lkStatus, lkCyclePeriods } from "../js/lalkitab.js";
import { loShu } from "../js/numerology.js";
import { dignityOf } from "../js/features.js";
import { computeLensFacts, buildLalKitabReading, buildNumerologyReading, buildSangam, NUM_GRAHA } from "../js/threelenses.js";

const results = [];
function check(item, ok, detail = "") {
  results.push([item, ok]);
  console.log(`${ok ? "PASS" : "FAIL"}  ${item}${detail ? `  — ${detail}` : ""}`);
}
const NOW = new Date(2026, 11, 6); // pin "today" so cycle checks are stable
const engine = await createKundliEngine();
const setup = (input) => {
  const chart = engine.computeChart(input);
  const adv = computeAdvanced(engine, chart);
  return { chart, adv, facts: computeLensFacts(chart, adv, NOW) };
};

/* ----- independent recomputation of the Sangam rules ----- */
function expectedCards(chart, adv) {
  const NAMES = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn", "Rahu", "Ketu"];
  const pts = {};
  const add = (n, lens) => { (pts[n] ??= new Set()).add(lens); };
  let s = 0, w = 0;
  for (let p = 1; p <= 6; p++) {
    if (adv.shadbala.rupas[p] > adv.shadbala.rupas[s]) s = p;
    if (adv.shadbala.ratios[p] < adv.shadbala.ratios[w]) w = p;
  }
  add(NAMES[s], "vedic"); add(NAMES[w], "vedic");
  const md = chart.vimshottari.mahadashas.find((m) => m.isCurrent);
  const ad = md.antardashas.find((a) => a.isCurrent);
  add(md.lord, "vedic"); add(ad.lord, "vedic");
  const dig = dignityOf(chart);
  for (let p = 0; p <= 6; p++) if (dig[p] && ["Exalted (Uchcha)", "Own sign (Swakshetra)"].includes(dig[p].label)) add(NAMES[p], "vedic");
  const { year, month, day } = chart.input;
  const num = loShu(year, month, day);
  add(NUM_GRAHA[num.moolank], "ank"); add(NUM_GRAHA[num.bhagyank], "ank");
  const gridCounts = Object.entries(num.grid).filter(([, c]) => c > 0);
  const maxC = Math.max(...gridCounts.map(([, c]) => c));
  if (maxC >= 2) for (const [n, c] of gridCounts) if (c === maxC) add(NUM_GRAHA[n], "ank");
  const st = lkStatus(chart);
  for (const r of st.rows) { if (r.pakka) add(r.name, "lk"); if (r.exalted) add(r.name, "lk"); }
  let age = NOW.getFullYear() - year;
  if (NOW.getMonth() + 1 < month || (NOW.getMonth() + 1 === month && NOW.getDate() < day)) age--;
  const cyc = lkCyclePeriods(4).find((p) => age >= p.fromAge && age < p.toAge);
  if (cyc) add(cyc.name, "lk");
  for (const n of st.sleepingPlanets) add(n, "lk");
  const same = NAMES.filter((n) => (pts[n] || new Set()).size >= 2);
  const diff = !!(cyc && cyc.name !== md.lord && cyc.name !== ad.lord);
  const missingNums = [];
  for (let n = 1; n <= 9; n++) if (!num.grid[n]) missingNums.push(n);
  const missing = missingNums.filter((n) => n === 8 || (pts[NUM_GRAHA[n]] || new Set()).size >= 1);
  return { same, diff, missing };
}

/* ----- golden chart ----- */
const G = { year: 1996, month: 5, day: 29, hour: 16, minute: 59, tzOffsetMinutes: 330, lat: 29.1492, lon: 75.7217 };
const g = setup(G);
const lk = buildLalKitabReading(g.chart, "en", g.facts);
const num = buildNumerologyReading(g.chart, "en", g.facts);
const sangam = buildSangam(g.chart, g.adv, "en", g.facts);
const lkText = lk.map((b) => [b.title, ...b.paras, b.why].join(" ")).join(" ");
const numText = num.map((b) => [b.title, ...b.paras, b.why].join(" ")).join(" ");
const sameGrahas = sangam.cards.filter((c) => c.kind === "same").map((c) => c.graha);

check("LK Hissa: label says 20th-century, not classical BPHS", /20th-century/.test(lkText) && /NOT classical/.test(lkText));
check("LK Hissa: Mercury khana 1 + Moon khana 6 named", lkText.includes("Mercury sits in khana 1") && lkText.includes("Moon sits in khana 6"));
check("LK Hissa: Jupiter named as Pakka Ghar", /Jupiter \(khana 9\)/.test(lkText) && lkText.includes("Pakka Ghar"));
check("LK Hissa: current cycle period is Mars (age 30)", lkText.includes("you are in the Mars period"));
check("LK Hissa: Moon Sandhi note present (Moon 0.01° from edge)", lk.some((b) => b.id === "lk-sandhi"));
check("Numerology: Moolank 2 + Bhagyank 5 with sums shown", numText.includes("Moolank (root number): 2") && numText.includes("Bhagyank (destiny number): 5") && numText.includes("1 + 9 + 9 + 6 + 0 + 5 + 2 + 9"));
check("Numerology: Lo Shu dominant 9 x3, missing includes 4 and 8",
  g.facts.num.dominant.includes(9) && g.facts.num.grid[9] === 3 && g.facts.num.missing.includes(4) && g.facts.num.missing.includes(8));
check("Sangam: Mercury convergence card (strongest + Bhagyank + LK)", sameGrahas.includes("Mercury"));
check("Sangam: Moon convergence card (weakest + Moolank)", sameGrahas.includes("Moon"));
check("Sangam: Jupiter convergence card (MD + Pakka)", sameGrahas.includes("Jupiter"));
check("Sangam: Mars convergence card (cycle + Lo Shu 9)", sameGrahas.includes("Mars"));
check("Sangam: period difference card present (Guru–Shukra vs Mangal)",
  sangam.cards.some((c) => c.kind === "diff"));
check("Sangam: Mercury card facts name all three lenses",
  (() => { const c = sangam.cards.find((x) => x.graha === "Mercury"); return c && c.facts.some((f) => f.includes("Shadbala")) && c.facts.some((f) => f.includes("Bhagyank")) && c.facts.some((f) => f.includes("Lal Kitab")); })());

const exp = expectedCards(g.chart, g.adv);
check("Sangam: card set equals independent recomputation (golden)",
  JSON.stringify([...sameGrahas].sort()) === JSON.stringify([...exp.same].sort()) &&
  sangam.cards.some((c) => c.kind === "diff") === exp.diff &&
  JSON.stringify(sangam.cards.filter((c) => c.kind === "missing").map((c) => c.graha).sort()) ===
    JSON.stringify(exp.missing.map((n) => NUM_GRAHA[n]).sort()),
  `same=${sameGrahas.join("/")} diff=${sangam.cards.some((c) => c.kind === "diff")} missing=${sangam.cards.filter((c) => c.kind === "missing").map((c) => c.graha).join("/")}`);

/* ----- second chart: no Mercury card ----- */
const B = { year: 2000, month: 11, day: 2, hour: 21, minute: 40, tzOffsetMinutes: 330, lat: 19.076, lon: 72.8777 };
const b = setup(B);
const sangamB = buildSangam(b.chart, b.adv, "en", b.facts);
check("Chart B: NO Mercury convergence card", !sangamB.cards.some((c) => c.kind === "same" && c.graha === "Mercury"),
  `B same-cards: ${sangamB.cards.filter((c) => c.kind === "same").map((c) => c.graha).join(", ") || "none"}`);
const expB = expectedCards(b.chart, b.adv);
check("Sangam: card set equals independent recomputation (chart B)",
  JSON.stringify(sangamB.cards.filter((c) => c.kind === "same").map((c) => c.graha).sort()) === JSON.stringify([...expB.same].sort()) &&
  sangamB.cards.some((c) => c.kind === "diff") === expB.diff);

/* ----- banned words + Hindi parity ----- */
// Promise-claim phrases only — "पक्का घर" (Pakka Ghar) is a technical
// Lal Kitab term, not a promise, so the bare word is not banned.
const BANNED = ["guarantee", "definitely", "pakka hoga", "will surely", "certainly will", "पक्का होगा", "होगा ही", "100%"];
const allEn = [lkText, numText, sangam.cards.map((c) => [c.title, ...c.paras, ...c.facts].join(" ")).join(" ")].join(" ").toLowerCase();
check("no banned promise-words across Hissa 2-4 (EN)", BANNED.every((w) => !allEn.includes(w)));
const lkHi = buildLalKitabReading(g.chart, "hi", g.facts);
const numHi = buildNumerologyReading(g.chart, "hi", g.facts);
const sangamHi = buildSangam(g.chart, g.adv, "hi", g.facts);
const allHi = [lkHi, numHi].map((bs) => bs.map((b) => [b.title, ...b.paras, b.why].join(" ")).join(" ")).join(" ")
  + sangamHi.cards.map((c) => [c.title, ...c.paras, ...c.facts].join(" ")).join(" ");
check("Hindi: LK label + khana facts in Devanagari", allHi.includes("लाल किताब") && allHi.includes("खाना 1"));
check("Hindi: Sangam convergence titles in Devanagari", sangamHi.cards.some((c) => c.title.includes("जहाँ सब एक हैं")));
check("Hindi: numerology names मूलांक + भाग्यांक", allHi.includes("मूलांक") && allHi.includes("भाग्यांक"));
check("no banned promise-words across Hissa 2-4 (HI)", BANNED.every((w) => !allHi.includes(w)));

const failed = results.filter(([, ok]) => !ok).length;
console.log(`\n== verify-sangam: ${results.length - failed} passed, ${failed} failed ==`);
process.exit(failed ? 1 : 0);
