// KundliVed — Phase 3/5/6 verification (module level).
// Run: node tests/verify-phase3-6.mjs  (from site/)
// Covers: Gun Milan vs the Python reference implementation (which was
// cross-checked against PyJHora + jyotipy), KP vs PyJHora's KP tables,
// ayanamsa options, dosha logic on the golden chart, pada syllables,
// daily panchanga structure, and static integration checks.
import { readFileSync, existsSync } from "node:fs";
import { createKundliEngine } from "../js/kundli.js";
import { gunMilan, deepCompare } from "../js/matching.js";
import { computeKP } from "../js/kp.js";
import { dailyPanchanga, gocharToday, dailyRashifal, sadeSati } from "../js/daily.js";
import { doshaChecks, padaSyllable, ayanamsaValue, timeSensitivity, pratyantarsOf } from "../js/features.js";

let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => { if (cond) { pass++; console.log("PASS", name); } else { fail++; console.log("FAIL", name, extra); } };

const engine = await createKundliEngine();
const GOLD = { year: 1996, month: 5, day: 29, hour: 16, minute: 59, tzOffsetMinutes: 330, lat: 29.1492, lon: 75.7217, nodeType: "mean" };
const chart = engine.computeChart(GOLD);

// Gun Milan (reference longitudes from engine-test/gun_milan.py run)
ok("GunMilan Pair A = 19.5", gunMilan(354.9278, 179.9944).total === 19.5);
ok("GunMilan Pair A reversed = 21.5", gunMilan(179.9944, 354.9278).total === 21.5);
ok("GunMilan Pair B = 26.5", gunMilan(196.7117, 150.9642).total === 26.5);
const gmA = gunMilan(354.9278, 179.9944);
ok("GunMilan Pair A per-koota match", JSON.stringify(gmA.scores.map((s) => s.score)) === JSON.stringify([0, 1.5, 1.5, 1, 0.5, 0, 7, 8]));

// KP (reference: engine-test/kp_check.py, PyJHora cross-check 21/21)
const kp = computeKP(engine, GOLD);
ok("KP ayanamsa = 23.710063", Math.abs(kp.ayanamsa - 23.710063) < 0.001, kp.ayanamsa);
const kpMoon = kp.planets.find((p) => p.name === "Moon");
ok("KP Moon flips to Libra, star Mars, sub Mercury", Math.floor(kpMoon.abs / 30) === 6 && kpMoon.starLord === "Mars" && kpMoon.subLord === "Mercury");
ok("KP cusp 1 star Rahu sub Venus", kp.cusps[0].starLord === "Rahu" && kp.cusps[0].subLord === "Venus");
ok("KP cusp 10 star Mercury sub Ketu", kp.cusps[9].starLord === "Mercury" && kp.cusps[9].subLord === "Ketu");
ok("KP 9 planets + 12 cusps", kp.planets.length === 9 && kp.cusps.length === 12);

// Ayanamsa options (6.1)
ok("Raman ayanamsa ~22.3606", Math.abs(ayanamsaValue(engine, chart.jdUt, "SE_SIDM_RAMAN") - 22.360614) < 0.001);
ok("True Chitra ayanamsa ~23.7953", Math.abs(ayanamsaValue(engine, chart.jdUt, "SE_SIDM_TRUE_CITRA") - 23.795260) < 0.001);

// Doshas on golden chart (6.5)
const dz = doshaChecks(chart);
ok("Manglik present by placement, cancelled (own sign + Jupiter aspect)", dz.manglik.present && dz.manglik.cancellations.length >= 2 && dz.manglik.effective === false);
ok("Kaal Sarp absent on golden chart", dz.kaalSarp.present === false);
ok("Pitra present (Moon with Rahu in Virgo)", dz.pitra.present === true);

// Sensitivity (6.3): Moon flips Virgo->Libra inside the +30m window
const sens = timeSensitivity(engine, GOLD, 30);
ok("Sensitivity: starts Virgo, flips to Libra within window", sens[0].moonSign === "Virgo" && sens.some((s) => s.moonSign === "Libra"));

// Pada syllables (6.8)
ok("Pada: Ashwini 1 = Chu", padaSyllable(0, 1) === "Chu");
ok("Pada: Chitra 2 = Po", padaSyllable(13, 2) === "Po");
ok("Pada: Uttara Bhadrapada 4 = Nya", padaSyllable(25, 4) === "Nya");
ok("Pada: Revati 4 = Chi", padaSyllable(26, 4) === "Chi");

// Pratyantardasha (6.11): current AD subdivides into 9 chained periods
const curMd = chart.vimshottari.mahadashas.find((m) => m.isCurrent);
const curAd = curMd.antardashas.find((a) => a.isCurrent);
const pds = pratyantarsOf(engine, { ...curAd, nominalYears: (curMd.years * ({ Ketu: 7, Venus: 20, Sun: 6, Moon: 10, Mars: 7, Rahu: 18, Jupiter: 16, Saturn: 19, Mercury: 17 })[curAd.lord]) / 120 }, 330);
ok("Pratyantar: 9 periods, chained, last ends at AD end", pds.length === 9 && Math.abs(pds[8].endJd - curAd.endJd) < 1e-9 && pds.every((p, i) => i === 0 || Math.abs(p.startJd - pds[i - 1].endJd) < 1e-9));
ok("Pratyantar: exactly one current", pds.filter((p) => p.isCurrent).length === 1);

// Daily (5c/6.4/6.6/6.7) — structural + known values
const dp = dailyPanchanga(engine, { lat: 29.1492, lon: 75.7217, tzOffsetMinutes: 330 }, 2026, 12, 7);
ok("Daily Panchanga 2026-12-07 is Monday (Somavara)", dp.vara.includes("Monday"), dp.vara);
ok("Daily Panchanga sunrise 07:12 Hisar (Dec)", dp.sunrise === "07:12", dp.sunrise);
const gc = gocharToday(engine, 330);
ok("Gochar returns 9 grahas", gc.rows.length === 9);
const rf = dailyRashifal(engine, 330);
ok("Rashifal returns 12 signs", rf.rows.length === 12 && rf.rows.every((r) => r.text.length > 20));
const ss = sadeSati(engine, 5); // Virgo Moon
ok("SadeSati: no current period for Virgo Moon (Saturn in Pisces, 7th)", ss.current === null);
ok("SadeSati: future Dhaiya periods found (Saturn in Aries)", ss.periods.some((p) => p.phase.includes("Dhaiya")));

// Deep compare (6.14)
const chart2 = engine.computeChart({ year: 1995, month: 8, day: 15, hour: 10, minute: 30, tzOffsetMinutes: 330, lat: 28.6139, lon: 77.209, nodeType: "mean" });
ok("DeepCompare returns 5 notes", deepCompare(chart2, chart).length === 5);

// Static integration checks
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
for (const id of ["kundliForm", "chartHolder", "grahaRows", "dashaList", "matchBtn", "dailyForm", "methodDetail", "kpPlanetTable", "compareForm", "langToggle", "sampleBanner", "shareLinkBtn"]) {
  ok(`index.html has #${id}`, html.includes(`id="${id}"`));
}
ok("manifest exists", existsSync(new URL("../manifest.webmanifest", import.meta.url)));
ok("service worker exists", existsSync(new URL("../sw.js", import.meta.url)));
ok("PWA icons exist", existsSync(new URL("../icons/icon-192.png", import.meta.url)) && existsSync(new URL("../icons/icon-512.png", import.meta.url)));
ok("footer carries AGPL site + AGPL-or-later engine line with a clickable Source code link (AGPL \u00a713)",
  /open source under AGPL-3.0 \(calculation engine: Swiss Ephemeris, AGPL-3.0-or-later\)/i.test(html) && // Phase A+B footer capitalises "Open"
  /<a href="https:\/\/github\.com\/SUFISIR\/kundlived"[^>]*>Source code<\/a>/.test(html) &&
  !/(?<!A)GPL-3\.0/.test(html));
ok("no death/longevity promises in page copy", !/will die|date of death|longevity prediction/i.test(html));

console.log(`\n== Phase 3/5/6 core checks done ==`);

// ---- Upgrade package (Phase 2&3 spec) checks ----
import { compareWithApi, auditNoteText, RECONCILE_TOLERANCE_DEG } from "../js/reconcile.js";
import { combustInfo, yuddhaPairs, vargottamaGrahas } from "../js/features.js";
ok("reconcile tolerance is 0.01", RECONCILE_TOLERANCE_DEG === 0.01);
const selfCmp = compareWithApi(chart, JSON.parse(JSON.stringify(chart)));
ok("reconcile: identical chart matches", selfCmp.state === "matched" && selfCmp.diffs.length === 0);
const perturbed = JSON.parse(JSON.stringify(chart));
perturbed.grahas.find((g) => g.name === "Moon").abs += 0.05;
const deltaCmp = compareWithApi(chart, perturbed);
ok("reconcile: 0.05 deg Moon shift flagged as delta", deltaCmp.state === "delta" && deltaCmp.diffs.some((d) => d.name === "Moon"));
const tiny = JSON.parse(JSON.stringify(chart));
tiny.grahas.find((g) => g.name === "Moon").abs += 0.005;
ok("reconcile: 0.005 deg shift still matches", compareWithApi(chart, tiny).state === "matched");
ok("audit note: unconfigured state is 'unavailable' wording, not error", auditNoteText(null, false).state === "unavailable" && auditNoteText(null, true).text.includes("may be asleep"));
ok("audit note: matched wording has checkmark", auditNoteText(selfCmp, true).text.includes("matched ✓"));
ok("audit note: delta wording flags difference", auditNoteText(deltaCmp, true).text.includes("real difference"));
const yud = yuddhaPairs(chart);
ok("yuddha: Mars-Mercury pair found on golden chart", yud.some((y) => (y.a === "Mars" && y.b === "Mercury") || (y.a === "Mercury" && y.b === "Mars")), JSON.stringify(yud));
ok("combust: none on golden chart", combustInfo(chart).length === 0, JSON.stringify(combustInfo(chart)));
ok("vargottama: Moon is vargottama on golden chart (Virgo frame)", vargottamaGrahas(chart).includes("Moon"), JSON.stringify(vargottamaGrahas(chart)));
const html2 = readFileSync(new URL("../index.html", import.meta.url), "utf8");
ok("index has Moon/Sun chart switcher", html2.includes('data-div="MOON"') && html2.includes('data-div="SUN"'));
ok("index has SAV toggle + audit note + sensitivity slider", html2.includes('id="savOn"') && html2.includes('id="auditNote"') && html2.includes('id="sensSlider"'));
console.log(`\n== (upgrade-package checks included above) ==`);

console.log(`\n== Phase 3/5/6 verify (incl. upgrade package): ${pass} passed, ${fail} failed ==`);
process.exit(fail ? 1 : 0);
