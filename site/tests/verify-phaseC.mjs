#!/usr/bin/env node
/**
 * verify-phaseC.mjs — Phase C (SEO scale) sampling suite.
 *
 * The generated static pages, JSON API, sitemaps and ICS files under
 * site/ are committed output of tools/gen-pages/generate.mjs. This
 * suite proves the committed output still agrees with the LIVE
 * engine (the same modules the app runs) on sampled cities, dates,
 * festivals and rashifal periods — a generated page that drifts from
 * the calculator fails here. It also checks the sitemap crawl (every
 * listed URL resolves to a real file) and the file budget.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  getEngine, GEN_CITIES, computeDay, computeFestivals, computeRashifal,
  nakshatraInfo, tithiInfo, slugify,
} from "../../tools/gen-pages/lib.mjs";
import { fmtDateLong, addDays, esc } from "../../tools/gen-pages/template.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SITE_DIR = path.join(HERE, "..");
let pass = 0, fail = 0;
const failures = [];
function check(name, ok, detail = "") {
  if (ok) pass++;
  else { fail++; failures.push(`${name}${detail ? " — " + detail : ""}`); }
}
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const read = (rel) => fs.readFileSync(path.join(SITE_DIR, rel), "utf8");
const exists = (rel) => fs.existsSync(path.join(SITE_DIR, rel));

const engine = await getEngine();
const apiIndex = JSON.parse(read("api/v1/index.json"));
const GEN = apiIndex.generatedAt;
check("api index carries a generation stamp", /^\d{4}-\d{2}-\d{2}$/.test(GEN), GEN);
check("api index prints the Lahiri convention", apiIndex.conventions.ayanamsa.includes("Lahiri"));
check("api index lists all generation cities", apiIndex.cities.length === GEN_CITIES.length);

/* ---- 1. JSON API samples vs live engine -------------------------- */
for (const slug of ["delhi", "chennai", "hisar"]) {
  const city = GEN_CITIES.find((c) => c.slug === slug);
  for (const off of [0, 30, 200]) {
    const iso = addDays(GEN, off);
    const [y, m, d] = iso.split("-").map(Number);
    const file = JSON.parse(read(`api/v1/panchanga/${slug}/${iso}.json`));
    const live = computeDay(engine, city, y, m, d);
    check(`api ${slug} ${iso} agrees with live engine`,
      file.tithi === live.tithi && file.tithiNo === live.tithiNo
      && file.nakshatra.name === live.nakshatra.name
      && file.sunrise === live.sunrise && file.sunset === live.sunset
      && file.rahuKaal === live.rahuKaal && file.moonSign === live.moonSign,
      `file tithi ${file.tithi} vs live ${live.tithi}`);
  }
  const files = fs.readdirSync(path.join(SITE_DIR, "api/v1/panchanga", slug));
  check(`api ${slug} window is exactly 367 days`, files.length === 367, `${files.length}`);
  check(`api ${slug} window ends at GEN+364`, files.includes(`${addDays(GEN, 364)}.json`));
}

/* ---- 2. Panchanga HTML page vs live engine ----------------------- */
{
  const city = GEN_CITIES.find((c) => c.slug === "delhi");
  const [y, m, d] = GEN.split("-").map(Number);
  const live = computeDay(engine, city, y, m, d);
  const html = read("panchanga/delhi/index.html");
  check("delhi page shows live tithi", html.includes(esc(live.tithi)));
  check("delhi page shows live rahu kaal", html.includes(esc(live.rahuKaal)));
  check("delhi page shows live sunrise", html.includes(esc(live.sunrise)));
  check("delhi page has canonical + JSON-LD",
    html.includes('rel="canonical"') && html.includes("application/ld+json"));
  check("delhi page has WhatsApp share", html.includes("wa.me/?text="));
}

/* ---- 3. Festivals: JSON + ICS + pages vs live festivalCalendar --- */
for (const year of [2026, 2027]) {
  const live = computeFestivals(engine, year);
  const file = JSON.parse(read(`api/v1/festivals-${year}.json`));
  check(`festivals-${year}.json equals live festivalCalendar`,
    JSON.stringify(file.entries) === JSON.stringify(live.entries),
    `${file.entries.length} vs ${live.entries.length} entries`);
  const ics = read(`calendar/festivals-${year}.ics`);
  check(`festivals-${year}.ics has one VEVENT per entry`,
    (ics.match(/BEGIN:VEVENT/g) || []).length === live.entries.length);
  const hub = read(`calendar/${year}/index.html`);
  check(`${year} hub lists every entry date`, live.entries.every((e) => hub.includes(e.dateISO)));
  const named = live.entries.find((e) => e.kind === "festival");
  const pageFile = `calendar/${year}/${slugify(named.name)}/index.html`;
  check(`named festival page exists (${named.name})`, exists(pageFile));
  if (exists(pageFile)) {
    check("named festival page shows the live date + rule",
      read(pageFile).includes(fmtDateLong(named.dateISO)) && read(pageFile).includes(esc(named.rule)));
  }
}

/* ---- 4. Rashifal pages vs live periodRashifal --------------------- */
{
  const [y, m, d] = GEN.split("-").map(Number);
  for (const kind of ["weekly", "monthly"]) {
    const live = computeRashifal(engine, kind, { y, m, d });
    for (const row of [live.rows[0], live.rows[5]]) {
      const html = read(`rashifal/${kind}/${slugify(row.sign)}/index.html`);
      check(`${kind} ${row.sign} page carries the live period + text`,
        html.includes(naturalPeriod(live.startISO, live.endISO, kind)) && html.includes(esc(row.text.slice(0, 60))),
        row.sign);
      check(`${kind} ${row.sign} page prints its transit facts`,
        row.facts.slow.every((f) => html.includes(esc(f.planet)) && html.includes(esc(f.signName))));
    }
  }
}

/* ---- 5. Nakshatra / tithi reference pages ------------------------- */
{
  const info = nakshatraInfo(7); // Pushya
  const html = read(`nakshatra/${slugify(info.name)}/index.html`);
  check("pushya page shows engine lord + syllables",
    html.includes(esc(info.lord)) && info.padas.every((p) => html.includes(esc(p.syllable))));
  const t = tithiInfo(11); // Ekadashi
  const thtml = read(`tithi/11-${slugify(t.name)}/index.html`);
  check("ekadashi tithi page shows paksha + karanas",
    thtml.includes(esc(t.paksha)) && t.karanas.every((k) => thtml.includes(esc(k))));
}

/* ---- 6. Sitemap crawl: every URL resolves to a file --------------- */
function urlToFile(u) {
  const p = decodeURIComponent(u.replace("https://kundlived.pages.dev", ""));
  if (p === "/" || p === "") return "index.html";
  if (p.endsWith("/")) return p.slice(1) + "index.html";
  const base = p.slice(1);
  if (exists(base + "/index.html")) return base + "/index.html";
  if (exists(base + ".html")) return base + ".html";
  return base;
}
function naturalPeriod(startISO, endISO, kind) {
  const [sy, sm, sd] = startISO.split("-").map(Number);
  const [ey, em, ed] = endISO.split("-").map(Number);
  if (kind === "monthly") return `${MONTHS[sm - 1]} ${sy}`;
  if (sy === ey && sm === em) return `${sd}–${ed} ${MONTHS[sm - 1]} ${sy}`;
  if (sy === ey) return `${sd} ${MONTHS[sm - 1]} – ${ed} ${MONTHS[em - 1]} ${sy}`;
  return `${sd} ${MONTHS[sm - 1]} ${sy} – ${ed} ${MONTHS[em - 1]} ${ey}`;
}
/* SEO Round 2: the flat sitemap.xml is retired; crawl the eight
   family sitemaps named by the index. */
for (const sm of ["sitemap-panchanga.xml", "sitemap-calendar.xml", "sitemap-muhurta.xml",
  "sitemap-rashifal.xml", "sitemap-learn.xml", "sitemap-app.xml", "sitemap-seo.xml", "sitemap-daily.xml"]) {
  const xml = read(sm);
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((x) => x[1]);
  check(`${sm} is non-empty`, locs.length > 0, `${locs.length}`);
  const missing = locs.filter((u) => !exists(urlToFile(u)));
  check(`${sm}: every URL resolves to a generated file`, missing.length === 0,
    missing.slice(0, 3).join(", "));
}
check("sitemap index lists the family sitemaps",
  read("sitemap-index.xml").includes("sitemap-panchanga.xml"));

/* ---- 7. File budget ------------------------------------------------ */
function countFiles(dir) {
  let n = 0;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) n += countFiles(path.join(dir, e.name));
    else n++;
  }
  return n;
}
const total = countFiles(SITE_DIR);
check(`total files under site/ within budget (${total} <= 19000)`, total <= 19000, `${total}`);

console.log(`verify-phaseC: ${pass} passed, ${fail} failed (anchor ${GEN}, ${total} files)`);
if (failures.length) { console.log(failures.join("\n")); process.exit(1); }
