/**
 * verify.mjs — Phase 1 gate tests for the site's calculation layer.
 *
 * Run:  node tests/verify.mjs
 *
 * 1) Golden chart (29 May 1996, 16:59 IST, Hisar) vs qa/golden-chart.json:
 *    all D1 positions within 0.01°, ayanamsa, D9 signs (from the
 *    2026-12-06 PyJHora computation), birth Panchanga, Moon-boundary
 *    flag, and Vimshottari boundaries vs a full PyJHora 5.0.6 dump
 *    (mahadasha starts + every antardasha start of the Rahu and
 *    Jupiter mahadashas; dates must match to the day).
 * 2) Three sanity charts (different decades / places, one outside
 *    India) cross-checked against the PyJHora venv's Swiss Ephemeris
 *    (tests/pyjhora_ref.py): all positions within 0.05°.
 */
import { readFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { createKundliEngine, SIGNS } from "../js/kundli.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const GOLDEN = JSON.parse(readFileSync(join(HERE, "../../qa/golden-chart.json"), "utf8"));
// Python for the pyswisseph oracle (tests/pyjhora_ref.py): $PYTHON
// wins; the owner's research venv is used when it exists (local runs
// and CI, which provisions that exact path); otherwise plain python3
// (audit round — the hardcoded path made the suite owner-machine-only).
const VENV_PY = process.env.PYTHON
  || (existsSync("/home/hatch/workspace/research_notes/kundli-github-upgrade-20261206/venv/bin/python")
    ? "/home/hatch/workspace/research_notes/kundli-github-upgrade-20261206/venv/bin/python"
    : "python3");

const results = [];
function check(item, ok, detail = "") {
  results.push([item, ok]);
  console.log(`${ok ? "PASS" : "FAIL"}  ${item}${detail ? `  — ${detail}` : ""}`);
}
const angDiff = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
const absOf = (signName, deg) => SIGNS.indexOf(signName) * 30 + deg;

const engine = await createKundliEngine();

/* ---------------- Golden chart ---------------- */
const golden = engine.computeChart({
  year: 1996, month: 5, day: 29, hour: 16, minute: 59,
  tzOffsetMinutes: 330, lat: 29.1492, lon: 75.7217,
});

check("Golden ayanamsa ≈ 23.806924", Math.abs(golden.ayanamsa - GOLDEN.settings.ayanamsa_value_deg) <= 0.01,
  `got ${golden.ayanamsa.toFixed(6)}`);

const posOf = { Lagna: golden.lagna, ...Object.fromEntries(golden.grahas.map((g) => [g.name, g])) };
for (const [name, g] of Object.entries(GOLDEN.d1_positions)) {
  if (name === "note") continue;
  const want = absOf(g.sign, g.degree);
  const got = posOf[name].abs;
  check(`Golden D1 ${name} = ${g.sign} ${g.degree}`, angDiff(got, want) <= GOLDEN.tolerances.positions_deg,
    `got ${posOf[name].signName} ${posOf[name].degree.toFixed(4)} (diff ${angDiff(got, want).toFixed(4)})`);
}

// D9 signs from computed-values.md (PyJHora, 2026-12-06).
const D9_EXPECTED = {
  Lagna: "Aquarius", Sun: "Taurus", Moon: "Virgo", Mars: "Scorpio",
  Mercury: "Scorpio", Jupiter: "Libra", Venus: "Libra", Saturn: "Libra",
  Rahu: "Cancer", Ketu: "Capricorn",
};
for (const [name, want] of Object.entries(D9_EXPECTED)) {
  check(`Golden D9 ${name} = ${want}`, posOf[name].d9SignName === want, `got ${posOf[name].d9SignName}`);
}

// Panchanga (PyJHora frame, computed-values.md §6).
const P = golden.panchanga;
check("Golden tithi = Shukla Dwadashi", P.tithi.paksha === "Shukla" && P.tithi.number === 12, `got ${P.tithi.paksha} ${P.tithi.name}`);
check("Golden yoga = Vyatipata", P.yoga.name === "Vyatipata" && P.yoga.number === 17, `got ${P.yoga.name}`);
check("Golden karana = Bava", P.karana.name === "Bava", `got ${P.karana.name}`);
check("Golden vara = Wednesday", P.vara.index === 3, `got ${P.vara.name}`);
check("Golden Moon nakshatra = Chitra pada 2",
  P.nakshatra.name === "Chitra" && P.nakshatra.pada === 2,
  `got ${P.nakshatra.name} pada ${P.nakshatra.pada}`);

check("Golden Moon-boundary flag ON", golden.moonBoundary === true,
  `Moon ${posOf.Moon.signName} ${posOf.Moon.degree.toFixed(4)}, edge distance ${posOf.Moon.boundaryDist.toFixed(4)}`);

// Vimshottari vs PyJHora 5.0.6 dump (local dates, probed 2026-12-06).
const MD_STARTS = {
  Mars: "1992-12-01", Rahu: "1999-12-02", Jupiter: "2017-12-01",
  Saturn: "2033-12-01", Mercury: "2052-12-01", Ketu: "2069-12-01",
  Venus: "2076-11-30", Sun: "2096-11-30", Moon: "2102-12-02",
};
for (const md of golden.vimshottari.mahadashas) {
  check(`Golden MD ${md.lord} starts ${MD_STARTS[md.lord]}`, md.startDate === MD_STARTS[md.lord],
    `got ${md.startDate}`);
}
const AD_STARTS = {
  "Rahu-Rahu": "1999-12-02", "Rahu-Jupiter": "2002-08-14", "Rahu-Saturn": "2005-01-05",
  "Rahu-Mercury": "2007-11-14", "Rahu-Ketu": "2010-05-31", "Rahu-Venus": "2011-06-19",
  "Rahu-Sun": "2014-06-18", "Rahu-Moon": "2015-05-12", "Rahu-Mars": "2016-11-13",
  "Jupiter-Jupiter": "2017-12-01", "Jupiter-Saturn": "2020-01-18", "Jupiter-Mercury": "2022-08-01",
  "Jupiter-Ketu": "2024-11-07", "Jupiter-Venus": "2025-10-14", "Jupiter-Sun": "2028-06-12",
  "Jupiter-Moon": "2029-03-30", "Jupiter-Mars": "2030-08-01", "Jupiter-Rahu": "2031-07-07",
};
for (const md of golden.vimshottari.mahadashas) {
  if (md.lord !== "Rahu" && md.lord !== "Jupiter") continue;
  for (const ad of md.antardashas) {
    const key = `${md.lord}-${ad.lord}`;
    check(`Golden AD ${key} starts ${AD_STARTS[key]}`, ad.startDate === AD_STARTS[key], `got ${ad.startDate}`);
  }
}
const jv = golden.vimshottari.mahadashas
  .find((m) => m.lord === "Jupiter").antardashas.find((a) => a.lord === "Venus");
check("Golden Jupiter–Venus = 2025-10-14 → 2028-06-12 (QA pack)",
  jv.startDate === GOLDEN.vimshottari.jupiter_venus_antardasha.start &&
  jv.endDate === GOLDEN.vimshottari.jupiter_venus_antardasha.end,
  `got ${jv.startDate} → ${jv.endDate}`);

/* ---------------- Sanity charts vs PyJHora venv ---------------- */
const SANITY = [
  { label: "1950-01-26 10:18 IST Delhi", input: { year: 1950, month: 1, day: 26, hour: 10, minute: 18, tzOffsetMinutes: 330, lat: 28.6139, lon: 77.2090 } },
  { label: "2000-01-01 12:00 UTC London", input: { year: 2000, month: 1, day: 1, hour: 12, minute: 0, tzOffsetMinutes: 0, lat: 51.5074, lon: -0.1278 } },
  { label: "1985-04-14 06:45 IST Chennai", input: { year: 1985, month: 4, day: 14, hour: 6, minute: 45, tzOffsetMinutes: 330, lat: 13.0827, lon: 80.2707 } },
];
for (const s of SANITY) {
  const chart = engine.computeChart(s.input);
  const utcMs = Date.UTC(s.input.year, s.input.month - 1, s.input.day, s.input.hour, s.input.minute) - s.input.tzOffsetMinutes * 60000;
  const u = new Date(utcMs);
  const ref = JSON.parse(execFileSync(VENV_PY, [
    join(HERE, "pyjhora_ref.py"),
    String(u.getUTCFullYear()), String(u.getUTCMonth() + 1), String(u.getUTCDate()),
    String(u.getUTCHours()), String(u.getUTCMinutes()),
    String(s.input.lat), String(s.input.lon),
  ], { encoding: "utf8" }).trim().split("\n").pop());
  const mine = { Lagna: chart.lagna.abs, ...Object.fromEntries(chart.grahas.map((g) => [g.name, g.abs])) };
  let worst = 0, worstName = "";
  for (const [name, refAbs] of Object.entries(ref)) {
    if (name === "ayanamsa") continue;
    const d = angDiff(mine[name], refAbs);
    if (d > worst) { worst = d; worstName = name; }
  }
  check(`Sanity ${s.label}: all positions within 0.05°`, worst <= 0.05,
    `worst ${worstName} diff ${worst.toFixed(4)}`);
}

const passed = results.filter(([, ok]) => ok).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
