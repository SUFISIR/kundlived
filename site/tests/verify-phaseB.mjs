/**
 * verify-phaseB.mjs — Phase B Completeness Pack 1:
 *  - Festival/Vrat calendar: every named festival's 2026 date at
 *    Hisar matches the published panchanga dates (cross-checked
 *    Dec 2026 against hindutone.com, navagraha.app, sanatans.in,
 *    devdarsha.com, templetimings.in — see FEATURES-ADDED.md);
 *    recurring vrats have sane counts; the COMPUTE_FESTIVALS job
 *    equals the direct module call.
 *  - Period rashifal: for a fixed week and month, each sign's shown
 *    facts equal an independent recomputation from transitRowsAt,
 *    and all 12 texts are pairwise distinct.
 *  - Baby names: every entry's syllable exists in PADA_SYLLABLES,
 *    meanings non-empty, no duplicate (name, syllable), count ≥ 120.
 *  - Learn library: the 5 new guides exist and are in the sitemap.
 */
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { createKundliEngine, SIGNS, norm360 } from "../js/kundli.js";
import { createJobRunner } from "../js/ephemeris-jobs.js";
import { festivalCalendar } from "../js/festivals.js";
import { periodRashifal } from "../js/rashifal-period.js";
import { transitRowsAt, jdForLocalCivil } from "../js/daily.js";
import { PADA_SYLLABLES } from "../js/features.js";
import { BABY_NAMES } from "../js/names-data.js";

const HERE = dirname(fileURLToPath(import.meta.url));
let pass = 0, fail = 0;
const check = (name, cond, extra = "") => {
  if (cond) { pass++; } else { fail++; console.log("FAIL:", name, extra); }
};

const engine = await createKundliEngine();
const job = createJobRunner(engine); // runJob(type, payload) -> result (the {id,ok} envelope lives in the worker/client layers)
const HISAR = { lat: 29.1492, lon: 75.7217, tzOffsetMinutes: 330 };

// ---------- 1. Festivals: published 2026 dates ----------
const cal = festivalCalendar(engine, HISAR, 2026);
const byName = (frag) => cal.entries.filter((e) => e.name.includes(frag)).map((e) => e.dateISO);
const PUBLISHED = [
  ["Maha Shivaratri", "2026-02-15"],
  ["Holika Dahan", "2026-03-02"], // pradosh rule; printed calendars using the Bhadra-avoided muhurta list 03-03 — the entry's note explains both
  ["Holi (Dhulandi)", "2026-03-03"],
  ["Ram Navami", "2026-03-26"],
  ["Hanuman Jayanti", "2026-04-02"],
  ["Guru Purnima", "2026-07-29"],
  ["Nag Panchami", "2026-08-17"],
  ["Raksha Bandhan", "2026-08-28"],
  ["Krishna Janmashtami", "2026-09-04"],
  ["Ganesh Chaturthi", "2026-09-14"],
  ["Sharad Navratri begins", "2026-10-11"],
  ["Dussehra", "2026-10-20"],
  ["Karva Chauth", "2026-10-29"],
  ["Dhanteras", "2026-11-06"],
  ["Diwali", "2026-11-08"],
];
for (const [name, iso] of PUBLISHED) {
  const got = byName(name);
  check(`festival ${name} = ${iso}`, got.length === 1 && got[0] === iso, `got ${JSON.stringify(got)}`);
}
check("2026 has an Adhika Maas (Jyeshtha) entry", cal.entries.some((e) => e.kind === "info" && /Adhika Maas \(Jyeshtha\)/.test(e.name)),
  JSON.stringify(cal.entries.filter((e) => e.kind === "info")));
const ek = cal.entries.filter((e) => e.name.includes("Ekadashi"));
check("Ekadashi count 2026 in [23,27] (adhika year)", ek.length >= 23 && ek.length <= 27, `got ${ek.length}`);
const pur = cal.entries.filter((e) => / Purnima$/.test(e.name));
check("Purnima count 2026 in [12,13]", pur.length >= 12 && pur.length <= 13, `got ${pur.length}`);
const ama = cal.entries.filter((e) => / Amavasya$/.test(e.name));
check("Amavasya count 2026 in [12,13]", ama.length >= 12 && ama.length <= 13, `got ${ama.length}`);
check("12 Sankranti entries", cal.entries.filter((e) => e.kind === "sankranti").length === 12);
check("every entry carries a printed rule", cal.entries.every((e) => typeof e.rule === "string" && e.rule.length > 10));
check("Janmashtami carries the Rohini note", cal.entries.find((e) => e.name.includes("Janmashtami")).note.includes("Rohini"));
check("Diwali rule states pradosh + two-evening convention note", (() => { const d = cal.entries.find((e) => e.name.includes("Diwali")); return d.rule.includes("pradosh") && d.note.includes("two consecutive evenings"); })());
check("entries sorted by date", cal.entries.every((e, i) => i === 0 || cal.entries[i - 1].dateISO <= e.dateISO));

// Independent tithi spot-check: the Purnima entry dates must be days
// whose sunrise tithi (via the Daily engine path) is 15.
const { dailyPanchanga } = await import("../js/daily.js");
for (const iso of ["2026-08-28", "2026-07-29"]) {
  const [y, m, d] = iso.split("-").map(Number);
  const dp = dailyPanchanga(engine, HISAR, y, m, d);
  check(`sunrise tithi on ${iso} is Purnima (15)`, dp.tithiNo === 15, `got ${dp.tithiNo}`);
}
// Job parity
const calJob = await job("COMPUTE_FESTIVALS", { place: HISAR, year: 2026 });
check("COMPUTE_FESTIVALS job == direct call", JSON.stringify(calJob) === JSON.stringify(cal));

// ---------- 2. Period rashifal: facts equal the gochar engine ----------
const houseFrom = (planetSign, moonSign) => (((planetSign - moonSign) % 12) + 12) % 12 + 1;
for (const [kind, anchor, expectStart] of [["weekly", { y: 2026, m: 12, d: 7 }, "2026-12-07"], ["monthly", { y: 2026, m: 12, d: 7 }, "2026-12-01"]]) {
  const out = periodRashifal(engine, kind, anchor, 330);
  check(`${kind} range starts ${expectStart}`, out.startISO === expectStart, `got ${out.startISO}`);
  const [sy, sm, sd] = out.startISO.split("-").map(Number);
  const rows0 = transitRowsAt(engine, jdForLocalCivil(engine, sy, sm, sd, 12, 330));
  const at = (n) => rows0.find((r) => r.name === n);
  let factsOk = true;
  out.rows.forEach((r, s) => {
    if (r.sign !== SIGNS[s]) factsOk = false;
    for (const f of r.facts.slow) {
      const want = { signName: SIGNS[at(f.planet).sign], house: houseFrom(at(f.planet).sign, s) };
      if (f.signName !== want.signName || f.house !== want.house) factsOk = false;
    }
    if (r.facts.sunHouse !== houseFrom(at("Sun").sign, s)) factsOk = false;
    if (typeof r.text !== "string" || r.text.length < 80) factsOk = false;
  });
  check(`${kind}: all 12 signs' facts equal transitRowsAt at period start`, factsOk);
  check(`${kind}: 12 distinct texts`, new Set(out.rows.map((r) => r.text)).size === 12);
  const outJob = await job("COMPUTE_RASHIFAL", { kind, anchor, tzOffsetMinutes: 330 });
  check(`COMPUTE_RASHIFAL (${kind}) job == direct call`, JSON.stringify(outJob) === JSON.stringify(out));
}
const yr = periodRashifal(engine, "yearly", { y: 2027, m: 6, d: 1 }, 330);
check("yearly 2027 has slow-planet ingresses", yr.ingressCount >= 3, `got ${yr.ingressCount}`);
check("yearly: 12 distinct texts", new Set(yr.rows.map((r) => r.text)).size === 12);

// ---------- 3. Baby names ----------
const allSyl = new Set(PADA_SYLLABLES.flat());
check("names count >= 120", BABY_NAMES.length >= 120, `got ${BABY_NAMES.length}`);
check("every syllable exists in PADA_SYLLABLES", BABY_NAMES.every((e) => allSyl.has(e.syl)),
  JSON.stringify(BABY_NAMES.filter((e) => !allSyl.has(e.syl)).map((e) => e.n)));
check("every meaning is a real gloss (not empty/placeholder)", BABY_NAMES.every((e) => e.meaning && e.meaning.trim().length >= 3 && !/tbd|lorem|xxx/i.test(e.meaning)));
check("every origin tag present", BABY_NAMES.every((e) => e.lang && e.lang.length >= 3));
check("gender codes valid", BABY_NAMES.every((e) => ["m", "f", "u"].includes(e.g)));
const seenPairs = new Set();
check("no duplicate (name, syllable)", BABY_NAMES.every((e) => { const k = e.n + "|" + e.syl; if (seenPairs.has(k)) return false; seenPairs.add(k); return true; }));
check("no longevity-glorifying entries", !BABY_NAMES.some((e) => /immortal|deathless|conquer(s|ed)? death/i.test(e.meaning)));

// ---------- 4. Learn library ----------
/* SEO Round 2: guides live in sitemap-learn.xml (the flat sitemap.xml
   that also listed them is retired). */
const sitemap = readFileSync(join(HERE, "..", "sitemap-learn.xml"), "utf8");
for (const slug of ["what-is-shadbala", "reading-north-indian-chart", "ayanamsa-why-lahiri", "nakshatra-basics", "vimshottari-dasha-basics"]) {
  check(`guide ${slug} exists`, existsSync(join(HERE, "..", "guides", slug + ".html")));
  check(`guide ${slug} in sitemap`, sitemap.includes(`guides/${slug}<`));
  const html = readFileSync(join(HERE, "..", "guides", slug + ".html"), "utf8");
  check(`guide ${slug} has Hindi summary`, html.includes('lang="hi"'));
  check(`guide ${slug} canonical set`, html.includes(`https://kundlived.pages.dev/guides/${slug}`));
}

console.log(`verify-phaseB: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
