/**
 * verify-plain.mjs — Addition 7: "Your Kundli in Plain Words".
 *
 * 1) Golden chart: the reading names the correct Lagna sign, Moon
 *    sign, nakshatra, current MD/AD lords + dates, strongest/weakest
 *    graha, and carries the Moon Sandhi note (golden Moon is 0.01°
 *    from the Virgo edge).
 * 2) Difference test: 3 charts with different Moon signs + dasha
 *    lords — the Rashi and Abhi ka Samay blocks must differ and must
 *    match each chart's own facts.
 * 3) No banned promise-words anywhere, EN or Hindi.
 * 4) Hindi parity: the Hindi reading names the same facts in
 *    Devanagari.
 */
import { createKundliEngine } from "../js/kundli.js";
import { computeAdvanced } from "../js/advanced.js";
import { buildReading } from "../js/plainreading.js";

const results = [];
function check(item, ok, detail = "") {
  results.push([item, ok]);
  console.log(`${ok ? "PASS" : "FAIL"}  ${item}${detail ? `  — ${detail}` : ""}`);
}

const engine = await createKundliEngine();
const readingFor = (input, lang) => {
  const chart = engine.computeChart(input);
  const adv = computeAdvanced(engine, chart);
  return { chart, blocks: buildReading(chart, adv, lang) };
};
const block = (blocks, id) => blocks.find((b) => b.id === id);
const text = (b) => [...b.paras, b.why].join(" ");

/* ---------- 1. Golden chart ---------- */
const G = { year: 1996, month: 5, day: 29, hour: 16, minute: 59, tzOffsetMinutes: 330, lat: 29.1492, lon: 75.7217 };
const g = readingFor(G, "en");
check("reading has all 8 blocks", g.blocks.length === 8, `got ${g.blocks.length}`);
check("golden Rashi block names Virgo + Chitra",
  text(block(g.blocks, "rashi")).includes("Virgo") && text(block(g.blocks, "rashi")).includes("Chitra"));
check("golden Rashi block carries the Sandhi note (Moon 0.01° from edge)",
  text(block(g.blocks, "rashi")).includes("Sandhi"));
check("golden Swabhav block names Libra Lagna",
  text(block(g.blocks, "swabhav")).includes("Libra"));
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const fmtE = (iso) => { const [y, m, d] = iso.split("-").map(Number); return `${d} ${MONTHS[m - 1]} ${y}`; };
const gMd = g.chart.vimshottari.mahadashas.find((m) => m.isCurrent);
const gAd = gMd.antardashas.find((a) => a.isCurrent);
check("golden Samay block names Jupiter MD + Venus AD with their real dates",
  text(block(g.blocks, "samay")).includes("Jupiter") && text(block(g.blocks, "samay")).includes("Venus") &&
  text(block(g.blocks, "samay")).includes(fmtE(gMd.startDate)) && text(block(g.blocks, "samay")).includes(fmtE(gAd.endDate)),
  `MD ${fmtE(gMd.startDate)} – ${fmtE(gMd.endDate)}, AD ${gAd.lord} till ${fmtE(gAd.endDate)}`);
check("golden Taqat block names Mercury strongest + Moon weakest",
  text(block(g.blocks, "taqat")).includes("Mercury") && text(block(g.blocks, "taqat")).includes("Moon"));
check("golden Taqat block carries a classical remedy line (mantra/dana)",
  /mantra/i.test(text(block(g.blocks, "taqat"))) && /Om Chandraya Namah/.test(text(block(g.blocks, "taqat"))));
check("every block has a Why line and 2-4 short paragraphs",
  g.blocks.every((b) => b.why.length > 10 && b.paras.length >= 2 && b.paras.length <= 4));

/* ---------- 2. Difference test ---------- */
const B = { year: 2000, month: 11, day: 2, hour: 21, minute: 40, tzOffsetMinutes: 330, lat: 19.076, lon: 72.8777 };
const C = { year: 1965, month: 4, day: 10, hour: 14, minute: 20, tzOffsetMinutes: 330, lat: 22.5726, lon: 88.3639 };
const b = readingFor(B, "en"), c = readingFor(C, "en");
const moonSign = (r) => r.chart.grahas.find((x) => x.name === "Moon").signName;
const mdLord = (r) => r.chart.vimshottari.mahadashas.find((m) => m.isCurrent).lord;
check("3 charts have 3 different Moon signs",
  new Set([moonSign(g), moonSign(b), moonSign(c)]).size === 3,
  `${moonSign(g)} / ${moonSign(b)} / ${moonSign(c)}`);
check("3 charts have different current Mahadasha lords",
  new Set([mdLord(g), mdLord(b), mdLord(c)]).size === 3,
  `${mdLord(g)} / ${mdLord(b)} / ${mdLord(c)}`);
for (const [label, r] of [["golden", g], ["B", b], ["C", c]]) {
  check(`${label}: Rashi block matches its own Moon sign (${moonSign(r)})`,
    text(block(r.blocks, "rashi")).includes(moonSign(r)));
  check(`${label}: Samay block matches its own MD lord (${mdLord(r)})`,
    text(block(r.blocks, "samay")).includes(mdLord(r)));
}
check("Rashi blocks all differ from each other",
  text(block(g.blocks, "rashi")) !== text(block(b.blocks, "rashi")) &&
  text(block(b.blocks, "rashi")) !== text(block(c.blocks, "rashi")) &&
  text(block(g.blocks, "rashi")) !== text(block(c.blocks, "rashi")));
check("Samay blocks differ where dasha lords differ",
  mdLord(g) === mdLord(b) || text(block(g.blocks, "samay")) !== text(block(b.blocks, "samay")));

/* ---------- 3. Banned promise-words ---------- */
const BANNED = ["guarantee", "definitely", "pakka", "will surely", "certainly will", "zaroor hoga", "पक्का", "होगा ही", "100%"];
for (const [label, r] of [["golden", g], ["B", b], ["C", c]]) {
  const all = r.blocks.map((x) => text(x)).join(" ").toLowerCase();
  check(`${label}: no banned promise-words (EN)`, BANNED.every((w) => !all.includes(w)));
}

/* ---------- 4. Hindi parity ---------- */
const gHi = readingFor(G, "hi");
check("Hindi Rashi block names कन्या + चित्रा",
  text(block(gHi.blocks, "rashi")).includes("कन्या") && text(block(gHi.blocks, "rashi")).includes("चित्रा"));
check("Hindi Samay block names गुरु + शुक्र with the same dates",
  text(block(gHi.blocks, "samay")).includes("गुरु") && text(block(gHi.blocks, "samay")).includes("शुक्र") &&
  text(block(gHi.blocks, "samay")).includes("2028"));
check("Hindi Sehat block keeps the doctor line",
  text(block(gHi.blocks, "sehat")).includes("डॉक्टर"));
const allHi = gHi.blocks.map((x) => text(x)).join(" ");
check("no banned promise-words (HI)", BANNED.every((w) => !allHi.includes(w)));
check("Hindi reading is Devanagari, not Roman",
  /[\u0900-\u097F]/.test(allHi) && block(gHi.blocks, "rashi").title.includes("राशि"));

const failed = results.filter(([, ok]) => !ok).length;
console.log(`\n== verify-plain: ${results.length - failed} passed, ${failed} failed ==`);
process.exit(failed ? 1 : 0);
