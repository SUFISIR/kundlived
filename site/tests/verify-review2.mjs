// KundliVed — review-round-2 module checks: graha dignity tables and
// Gun Milan dosha-cancellation flags.
// Dignity expectations are read off the golden chart's verified
// positions (29 May 1996, 16:59 IST, Hisar; PyJHora values):
//   Mars Aries 26.00 (own sign), Jupiter Sagittarius 22.85 (own sign),
//   Sun Taurus, Moon Virgo, Mercury Aries, Venus Gemini, Saturn Pisces
//   -> all others carry no exalt/own/mooltrikona dignity.
import { createKundliEngine } from "../js/kundli.js";
import { dignityOf } from "../js/features.js";
import { gunMilan } from "../js/matching.js";

let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => { if (cond) { pass++; console.log("PASS", name); } else { fail++; console.log("FAIL", name, extra); } };

const engine = await createKundliEngine();
const GOLD = { year: 1996, month: 5, day: 29, hour: 16, minute: 59, tzOffsetMinutes: 330, lat: 29.1492, lon: 75.7217, nodeType: "mean" };
const chart = engine.computeChart(GOLD);
const dig = dignityOf(chart);
ok("dignity: Mars own sign (Aries)", dig.Mars.label.startsWith("Own sign"), dig.Mars.label);
ok("dignity: Jupiter own sign (Sagittarius)", dig.Jupiter.label.startsWith("Own sign"), dig.Jupiter.label);
ok("dignity: Sun no special dignity (Taurus)", dig.Sun.label === "—" && dig.Sun.detail.includes("Venus"), dig.Sun.detail);
ok("dignity: Moon no special dignity (Virgo)", dig.Moon.label === "—" && dig.Moon.detail.includes("Mercury"), dig.Moon.detail);
ok("dignity: Saturn no special dignity (Pisces)", dig.Saturn.label === "—" && dig.Saturn.detail.includes("Jupiter"), dig.Saturn.detail);
ok("dignity: nodes carry no table dignity", dig.Rahu.label === "—" && dig.Ketu.label === "—");
// A chart with an exalted graha: 2000-01-15 London sanity chart has
// Saturn in Aries (debilitated) per the Phase-1 sanity set; instead
// assert the table mechanics directly on a shifted golden chart is
// fragile — use the Sun: golden Sun is Taurus; compute a chart for
// 1996-04-15 12:00 IST Hisar (Sun in Aries, exalted).
const c2 = engine.computeChart({ year: 1996, month: 4, day: 15, hour: 12, minute: 0, tzOffsetMinutes: 330, lat: 29.1492, lon: 75.7217, nodeType: "mean" });
const dig2 = dignityOf(c2);
ok("dignity: Sun exalted in Aries (Apr 1996)", dig2.Sun.label.startsWith("Exalted"), `${dig2.Sun.label} ${dig2.Sun.detail}`);

// --- Gun Milan cancellation flags (scores must NOT change) ---
const pairA = gunMilan(354.9278, 179.9944);
ok("flags: Pair A total unchanged 19.5", pairA.total === 19.5);
ok("flags: Pair A no Nadi/Bhakoot dosha present", pairA.flags.nadi.present === false && pairA.flags.bhakoot.present === false);
const nadiCancel = gunMilan(2, 5); // both Ashwini, padas 1 and 2
ok("flags: same nakshatra diff pada -> Nadi present + cancelled",
  nadiCancel.flags.nadi.present === true && nadiCancel.flags.nadi.cancelled === true && nadiCancel.flags.nadi.reasons.length === 1,
  JSON.stringify(nadiCancel.flags.nadi));
ok("flags: Nadi score still 0 despite cancellation flag", nadiCancel.scores.find((s) => s.name === "Nadi").score === 0);
const nadiRaw = gunMilan(2, 308.67); // Ashwini x Shatabhisha: same Nadi class, nothing in common
ok("flags: Nadi present, NOT cancelled (diff nakshatra + sign)",
  nadiRaw.flags.nadi.present === true && nadiRaw.flags.nadi.cancelled === false, JSON.stringify(nadiRaw.flags.nadi));
const bhakootCancel = gunMilan(10, 220); // Aries x Scorpio: distance 8, both ruled by Mars
ok("flags: Bhakoot present + cancelled (same lord Mars)",
  bhakootCancel.flags.bhakoot.present === true && bhakootCancel.flags.bhakoot.cancelled === true && bhakootCancel.flags.bhakoot.reasons[0].includes("Mars"),
  JSON.stringify(bhakootCancel.flags.bhakoot));
ok("flags: Bhakoot score still 0 despite cancellation flag", bhakootCancel.scores.find((s) => s.name === "Bhakoota").score === 0);
const bhakootRaw = gunMilan(10, 160); // Aries x Virgo: distance 6, Mars vs Mercury (not friends)
ok("flags: Bhakoot present, NOT cancelled (Mars/Mercury)",
  bhakootRaw.flags.bhakoot.present === true && bhakootRaw.flags.bhakoot.cancelled === false, JSON.stringify(bhakootRaw.flags.bhakoot));
const kootaExplain = gunMilan(100, 200);
ok("flags: every koota carries a one-line explanation",
  kootaExplain.scores.every((s) => typeof s.explain === "string" && s.explain.length > 30));

console.log(`\n== verify-review2: ${pass} passed, ${fail} failed ==`);
process.exit(fail ? 1 : 0);
