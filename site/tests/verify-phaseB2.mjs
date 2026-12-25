/**
 * verify-phaseB2.mjs — Phase B Completeness Pack 2 (the final
 * mega-roadmap pack):
 *  1. Regional panchanga bundle:
 *     - both sunrise conventions computed for sampled places/dates;
 *       the printed-panchanga (upper-limb + refraction) sunrise is
 *       EARLIER and the sunset LATER than the PyJHora disc-centre
 *       values, by 3–8 minutes (measured across Delhi/Hisar/Sydney/
 *       Quito/London at build time: 3.5–7.3 min);
 *     - the COMPUTE_DAILY job with sunMode "limb" equals the direct
 *       module calls, and its default (no sunMode) equals "disc";
 *     - festivalCalendar returns its conventions, and the
 *       purnimanta reckoning renames days by the printed rule
 *       (Shukla day keeps the amanta name; a Krishna-paksha day
 *       takes the NEXT month's name; Purnima identical; Amavasya
 *       keeps the same name in both reckonings) while festival
 *       DATES never move between reckonings;
 *     - the COMPUTE_FESTIVALS job with { monthSystem: "purnimanta" }
 *       equals the direct call.
 *  2. Per-event muhurta pages: for each of the 4 declared events and
 *     each of the 5 page cities, the JSON data block embedded in the
 *     generated page equals a fresh chart-free scanMuhurta run for
 *     the page's own printed anchor date. The held events (griha
 *     pravesh, vehicle purchase, namkaran) have NO page, and the hub
 *     says why. Chart-free scanner semantics: both-null accepted,
 *     exactly-one-null throws, personalApplied flags honest.
 *  3. Janma Patrika report: static wiring (section, Export button,
 *     builder, print CSS) — the live render is proven in e2e.
 */
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { createKundliEngine } from "../js/kundli.js";
import { createJobRunner } from "../js/ephemeris-jobs.js";
import { festivalCalendar } from "../js/festivals.js";
import { dailyPanchanga } from "../js/daily.js";
import { dayTimings } from "../js/dailyplus.js";
import { scanMuhurta, MUHURTA_PRESETS } from "../js/muhurta-scan.js";
import { PLACES } from "../js/places.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const SITE = join(HERE, "..");
let pass = 0, fail = 0;
const check = (name, cond, extra = "") => {
  if (cond) { pass++; } else { fail++; console.log("FAIL:", name, extra); }
};

const engine = await createKundliEngine();
const job = createJobRunner(engine);
const DELHI = { lat: 28.6139, lon: 77.209, tzOffsetMinutes: 330 };
const HISAR = { lat: 29.1492, lon: 75.7217, tzOffsetMinutes: 330 };

// ---------- 1a. Sunrise conventions ----------
const SAMPLES = [
  [DELHI, 2026, 12, 7], [DELHI, 2026, 6, 15], [HISAR, 2026, 3, 20],
  [{ lat: -33.8688, lon: 151.2093, tzOffsetMinutes: 600 }, 2026, 12, 7],
  [{ lat: 51.5074, lon: -0.1278, tzOffsetMinutes: 0 }, 2026, 6, 15],
  [{ lat: -0.1807, lon: -78.4678, tzOffsetMinutes: -300 }, 2026, 9, 22],
];
for (const [place, y, m, d] of SAMPLES) {
  const disc = dayTimings(engine, place, y, m, d, "disc");
  const limb = dayTimings(engine, place, y, m, d, "limb");
  const tag = `${place.lat},${y}-${m}-${d}`;
  if (disc.polar || limb.polar) { check(`sun modes computable ${tag}`, false, "polar"); continue; }
  const dRise = (disc.sunrise - limb.sunrise) * 60; // minutes earlier
  const dSet = (limb.sunset - disc.sunset) * 60;    // minutes later
  check(`printed sunrise earlier by 3–8 min ${tag}`, dRise >= 3 && dRise <= 8, `Δ=${dRise.toFixed(2)}`);
  check(`printed sunset later by 3–8 min ${tag}`, dSet >= 3 && dSet <= 8, `Δ=${dSet.toFixed(2)}`);
}
// Job parity: COMPUTE_DAILY with sunMode.
{
  const viaJob = await job("COMPUTE_DAILY", { place: DELHI, year: 2026, month: 12, day: 7, sunMode: "limb" });
  const direct = dailyPanchanga(engine, DELHI, 2026, 12, 7, "limb");
  check("COMPUTE_DAILY limb sunrise == direct dailyPanchanga limb", viaJob.dp.sunrise === direct.sunrise, `${viaJob.dp.sunrise} vs ${direct.sunrise}`);
  const tLimb = dayTimings(engine, DELHI, 2026, 12, 7, "limb");
  check("COMPUTE_DAILY limb timings == direct dayTimings limb",
    Math.abs(viaJob.timings.sunrise - tLimb.sunrise) < 1e-9 && Math.abs(viaJob.timings.trikalam.rahu.end - tLimb.trikalam.rahu.end) < 1e-9);
  const viaDefault = await job("COMPUTE_DAILY", { place: DELHI, year: 2026, month: 12, day: 7 });
  const directDisc = dailyPanchanga(engine, DELHI, 2026, 12, 7, "disc");
  check("COMPUTE_DAILY default == disc convention", viaDefault.dp.sunrise === directDisc.sunrise);
  check("limb sunrise string differs from disc", direct.sunrise !== directDisc.sunrise, `${direct.sunrise} vs ${directDisc.sunrise}`);
}

// ---------- 1b. Purnimanta month naming ----------
{
  const ama = festivalCalendar(engine, DELHI, 2026, { monthSystem: "amanta" });
  const pur = festivalCalendar(engine, DELHI, 2026, { monthSystem: "purnimanta" });
  check("festivalCalendar echoes conventions", ama.conventions.monthSystem === "amanta" && pur.conventions.monthSystem === "purnimanta"
    && ama.conventions.sunMode === "disc" && pur.conventions.sunMode === "disc");
  // Festival DATES never move: identical dateISO sets.
  const aDates = ama.entries.filter((e) => e.kind === "festival").map((e) => e.dateISO).join(",");
  const pDates = pur.entries.filter((e) => e.kind === "festival").map((e) => e.dateISO).join(",");
  check("named festival dates identical across reckonings", aDates === pDates);
  // Rule samples (found in the amanta calendar, renamed in purnimanta):
  const find = (cal, frag, kind) => cal.entries.find((e) => e.name.includes(frag) && (!kind || e.kind === kind));
  const aEk = find(ama, "Ashwin Krishna Ekadashi");
  check("amanta sample exists: Ashwin Krishna Ekadashi", !!aEk);
  if (aEk) {
    const pEk = pur.entries.find((e) => e.dateISO === aEk.dateISO && e.name.includes("Ekadashi"));
    check("Krishna Ekadashi takes the NEXT month in purnimanta", !!pEk && pEk.name.includes("Kartik Krishna Ekadashi"), pEk && pEk.name);
  }
  const aSh = ama.entries.find((e) => e.name.includes("Shukla Ekadashi"));
  if (aSh) {
    const pSh = pur.entries.find((e) => e.dateISO === aSh.dateISO && e.name.includes("Ekadashi"));
    check("Shukla Ekadashi name identical in both reckonings", !!pSh && pSh.name === aSh.name, `${aSh.name} vs ${pSh && pSh.name}`);
  }
  const aPu = ama.entries.find((e) => e.name.includes("Purnima"));
  if (aPu) {
    const pPu = pur.entries.find((e) => e.dateISO === aPu.dateISO && e.name.includes("Purnima"));
    check("Purnima name identical in both reckonings", !!pPu && pPu.name === aPu.name);
  }
  const aAm = ama.entries.find((e) => e.name.includes("Amavasya"));
  if (aAm) {
    const pAm = pur.entries.find((e) => e.dateISO === aAm.dateISO && e.name.includes("Amavasya"));
    check("Amavasya carries the same month name in both reckonings", !!pAm && pAm.name === aAm.name, `${aAm.name} vs ${pAm && pAm.name}`);
    check("Amavasya rule text differs by reckoning (each prints its own)", !!pAm && pAm.rule !== aAm.rule && pAm.rule.includes("purnimanta"));
  }
  // Adhika: 2026 has Adhika Jyeshtha in both reckonings.
  check("amanta Adhika Jyeshtha info entry exists", !!find(ama, "Adhika Maas (Jyeshtha) begins", "info"));
  check("purnimanta Adhika Jyeshtha info entry exists", !!find(pur, "Adhika Maas (Jyeshtha) begins", "info"));
  // Job parity for the purnimanta calendar.
  const purJob = await job("COMPUTE_FESTIVALS", { place: DELHI, year: 2026, monthSystem: "purnimanta" });
  check("COMPUTE_FESTIVALS purnimanta job == direct call",
    JSON.stringify(purJob.entries) === JSON.stringify(pur.entries) && purJob.conventions.monthSystem === "purnimanta");
}

// ---------- 2. Scanner chart-free semantics ----------
{
  let threw = false;
  try { scanMuhurta(engine, { place: DELHI, year: 2026, month: 12, day: 7, days: 2, activity: "travel", natalNakIdx: 5, natalMoonSign: null }); }
  catch { threw = true; }
  check("scanner throws when exactly one natal value is null", threw);
  const free = scanMuhurta(engine, { place: DELHI, year: 2026, month: 12, day: 7, days: 5, activity: "travel", natalNakIdx: null, natalMoonSign: null });
  check("chart-free scan: personalApplied false, tara/chandra null",
    free.personalApplied === false && free.days.every((r) => r.tara === null && r.chandra === null));
  check("chart-free scan: appliedFilters excludes tara/chandra",
    !free.appliedFilters.includes("tara") && !free.appliedFilters.includes("chandra"));
  const personal = scanMuhurta(engine, { place: DELHI, year: 2026, month: 12, day: 7, days: 5, activity: "travel", natalNakIdx: 5, natalMoonSign: 3 });
  check("personal scan: personalApplied true, tara/chandra present",
    personal.personalApplied === true && personal.days.every((r) => r.tara && r.chandra));
}

// ---------- 2b. Generated muhurta pages equal the scanner ----------
const PAGE_EVENTS = { marriage: "marriage", business: "business-start", travel: "travel", study: "study" };
const PAGE_CITIES = ["Delhi", "Mumbai", "Chennai", "Kolkata", "Bengaluru"];
for (const [activity, slug] of Object.entries(PAGE_EVENTS)) {
  const file = join(SITE, "muhurta", slug, "index.html");
  check(`muhurta page exists: ${slug}`, existsSync(file));
  if (!existsSync(file)) continue;
  const html = readFileSync(file, "utf8");
  check(`page prints the rule-set verbatim: ${slug}`, html.includes(MUHURTA_PRESETS[activity].definition));
  check(`page carries the honesty wording: ${slug}`, html.includes("filter windows only") && html.includes("not applied here"));
  check(`page deep-links into the app scanner: ${slug}`, html.includes(`/?muhurta=${activity}#daily`));
  const blocks = [...html.matchAll(/<script type="application\/json" data-muhurta-city="([^"]+)">(\{.*?\})<\/script>/gs)];
  check(`page embeds 5 city data blocks: ${slug}`, blocks.length === 5, `found ${blocks.length}`);
  for (const [, cityName, json] of blocks) {
    const data = JSON.parse(json);
    const city = PLACES.find((p) => p.name === cityName);
    const [y, m, d] = data.from.split("-").map(Number);
    const fresh = scanMuhurta(engine, {
      place: { lat: city.lat, lon: city.lon, tzOffsetMinutes: 330 },
      year: y, month: m, day: d, days: 90, activity,
      natalNakIdx: null, natalMoonSign: null,
    });
    const same = fresh.days.length === data.days.length && fresh.days.every((r, i) => {
      const g = data.days[i];
      return r.dateISO === g.dateISO && r.pass === g.pass && r.windows.length === g.windows.length
        && r.windows.every((w, j) => w.name === g.windows[j].name
          && Math.abs(w.start - g.windows[j].start) < 1e-6 && Math.abs(w.end - g.windows[j].end) < 1e-6);
    });
    check(`page windows == scanner output: ${slug}/${cityName}`, same);
  }
}
for (const held of ["griha-pravesh", "vehicle", "namkaran"]) {
  check(`held event has no page: ${held}`, !existsSync(join(SITE, "muhurta", held, "index.html")));
}
{
  const hub = join(SITE, "muhurta", "index.html");
  check("muhurta hub exists", existsSync(hub));
  if (existsSync(hub)) {
    const h = readFileSync(hub, "utf8");
    check("hub names the held events honestly", h.includes("griha pravesh") && h.includes("no declared rule-set"));
  }
}

// ---------- 3. Janma Patrika wiring (live render is e2e-proven) ----------
{
  const html = readFileSync(join(SITE, "index.html"), "utf8");
  const app = readFileSync(join(SITE, "js", "app.js"), "utf8");
  const css = readFileSync(join(SITE, "css", "styles.css"), "utf8");
  check("report section exists in index.html", html.includes('id="janmaReport"'));
  check("Export menu carries the full-report button", html.includes('id="printReportBtn"') && html.includes('data-i18n="bPrintReport"'));
  check("Daily form carries both convention selectors", html.includes('id="d-sunMode"') && html.includes('id="d-monthSystem"'));
  check("app builds the report from the live chart", app.includes("function buildJanmaReport()") && app.includes("receiptLines(chart, meta)"));
  check("print CSS isolates the report", css.includes("body.printing-report") && css.includes("#janmaReport"));
}

console.log(`\n== verify-phaseB2: ${pass} passed, ${fail} failed ==`);
process.exit(fail ? 1 : 0);
