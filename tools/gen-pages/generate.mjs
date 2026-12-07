#!/usr/bin/env node
/**
 * generate.mjs — Phase C static page + API generator.
 *
 * Computes every page from the site's own engine (tools/gen-pages/
 * lib.mjs → site/js/*) and writes into site/. Run by
 * .github/workflows/generate-pages.yml weekly and on demand; the
 * output is committed, so the Git-connected Cloudflare Pages deploy
 * stays exactly as it is today — generation never happens inside
 * the Pages build.
 *
 * Usage: node tools/gen-pages/generate.mjs [--date YYYY-MM-DD]
 * Env:   GEN_DATE=YYYY-MM-DD overrides the anchor date (tests).
 *
 * File budget: the generator counts every file under site/ at the
 * end and FAILS if the total exceeds 19,000 (Cloudflare Pages free
 * limit is 20,000 per deployment).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  getEngine, GEN_CITIES, CITY40, DELHI, computeDay, computeDayFull, computeFestivals, computeRashifal,
  nakshatraInfo, tithiInfo, SIGNS, TITHI_NAMES, slugify,
  ayanamsaValues, tithiWindow, saturnRuns, eclipsesOfYears, dayTimings, fmtDeg,
  MUHURTA_CITIES, MUHURTA_PRESETS, computeMuhurta,
} from "./lib.mjs";
import { pageShell, esc, fmtDateLong, isoOf, addDays, SITE, MONTHS_LONG } from "./template.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const SITE_DIR = path.join(ROOT, "site");
const argDate = process.argv.includes("--date")
  ? process.argv[process.argv.indexOf("--date") + 1] : null;
const GEN_DATE = argDate || process.env.GEN_DATE
  || new Date().toISOString().slice(0, 10);
const [GY, GM, GD] = GEN_DATE.split("-").map(Number);
const FEST_YEARS = [2026, 2027];
const API_PAST_DAYS = 2, API_FUTURE_DAYS = 364;

const counts = {};
const generatedUrls = []; // canonical (extensionless) page paths, for sitemaps
function write(rel, content) {
  const p = path.join(SITE_DIR, rel);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, content);
  const fam = rel.split("/")[0];
  counts[fam] = (counts[fam] || 0) + 1;
  return p;
}
/* SEO foundation round: Cloudflare Pages 308-redirects every .html
 * URL to its extensionless form, so the extensionless URL is the
 * canonical one. Pages are therefore written as <path>/index.html
 * (served at the extensionless path with a 200) and every declared
 * URL — canonical, crumbs, sitemap, internal links — is extensionless.
 * Callers keep authoring rel/paths in the old .html style; page()
 * translates. */
const extless = (u) => {
  if (typeof u !== "string") return u;
  if (u.endsWith("/index.html")) return u.slice(0, -"index.html".length);
  if (u.endsWith(".html")) return u.slice(0, -".html".length);
  return u;
};
/* Pages serves a directory page at its TRAILING-SLASH URL with a
 * 200 (the slash-less form 308-redirects to it — verified live), so
 * the canonical form of every generated page is "/<path>/". Links to
 * generated pages are normalised to that form; file-backed pages
 * (the hand-written guides) and data files keep their own form. */
const slashify = (u) => {
  if (typeof u !== "string" || !u.startsWith("/") || u === "/" || u.endsWith("/")) return u;
  if (u.startsWith("/guides/") || u.startsWith("/api/")) return u; // file-backed
  if (/\.[a-z0-9]+$/i.test(u)) return u; // data file (.json, .ics, .txt…)
  return u + "/";
};
const extlessBody = (html) => String(html ?? "")
  .replace(/href="([^"]+?)\.html([#"])/g, 'href="$1$2')
  .replace(/href="([^"]+?)\/index([#"])/g, 'href="$1/$2')
  .replace(/href="(\/[^"#?]*)"/g, (m, u) => `href="${slashify(u)}"`);
function page(rel, opts) {
  const fileRel = rel === "index.html" ? rel
    : rel.endsWith("/index.html") ? rel
    : rel.replace(/\.html$/, "/index.html");
  const o = { ...opts };
  // The canonical path is derived from the file layout, not from the
  // authored path: <dir>/index.html is served at /<dir>/ (200).
  o.path = "/" + fileRel.replace(/index\.html$/, "");
  if (o.crumbs) o.crumbs = o.crumbs.map(([label, href]) => [label, slashify(extless(href))]);
  if (o.alternates) o.alternates = o.alternates.map((a) => ({ ...a, href: slashify(a.href) }));
  if (o.body) o.body = extlessBody(o.body);
  write(fileRel, pageShell(o));
  generatedUrls.push(o.path);
}
/* Remove the previous generation's flat .html files from the
 * generated family trees (they are superseded by <path>/index.html). */
function pruneOldHtml(dir) {
  const abs = path.join(SITE_DIR, dir);
  if (!fs.existsSync(abs)) return;
  for (const e of fs.readdirSync(abs, { withFileTypes: true })) {
    const p = path.join(abs, e.name);
    if (e.isDirectory()) pruneOldHtml(path.join(dir, e.name));
    else if (e.name.endsWith(".html") && e.name !== "index.html") fs.unlinkSync(p);
  }
}
for (const fam of ["panchanga", "calendar", "rashifal", "nakshatra", "tithi"]) pruneOldHtml(fam);

/** Natural-language period label for rashifal titles:
 *  weekly "7–13 December 2026", monthly "December 2026". */
function fmtPeriod(startISO, endISO, kind) {
  const [sy, sm, sd] = startISO.split("-").map(Number);
  const [ey, em, ed] = endISO.split("-").map(Number);
  if (kind === "monthly") return `${MONTHS_LONG[sm - 1]} ${sy}`;
  if (sy === ey && sm === em) return `${sd}–${ed} ${MONTHS_LONG[sm - 1]} ${sy}`;
  if (sy === ey) return `${sd} ${MONTHS_LONG[sm - 1]} – ${ed} ${MONTHS_LONG[em - 1]} ${sy}`;
  return `${sd} ${MONTHS_LONG[sm - 1]} ${sy} – ${ed} ${MONTHS_LONG[em - 1]} ${ey}`;
}
const ymd = (iso) => iso.split("-").map(Number);

console.log(`Phase C generation — anchor date ${GEN_DATE}`);
const t0 = Date.now();
const engine = await getEngine();

/* ------------------------------------------------------------------ */
/* 1. Static JSON API: rolling per-city daily panchanga window         */
/* ------------------------------------------------------------------ */
const apiStart = addDays(GEN_DATE, -API_PAST_DAYS);
const apiEnd = addDays(GEN_DATE, API_FUTURE_DAYS);
const dayMap = new Map(); // `${slug}|${iso}` -> record
for (const city of GEN_CITIES) {
  let iso = apiStart;
  while (iso <= apiEnd) {
    const [y, m, d] = ymd(iso);
    const rec = computeDay(engine, city, y, m, d);
    dayMap.set(`${city.slug}|${iso}`, rec);
    write(`api/v1/panchanga/${city.slug}/${iso}.json`, JSON.stringify(rec, null, 1) + "\n");
    iso = addDays(iso, 1);
  }
  // Prune this city's files outside the window (rolling archive).
  const dir = path.join(SITE_DIR, "api/v1/panchanga", city.slug);
  for (const f of fs.readdirSync(dir)) {
    const date = f.replace(".json", "");
    if (date < apiStart || date > apiEnd) fs.unlinkSync(path.join(dir, f));
  }
}
console.log(`API window ${apiStart} … ${apiEnd} × ${GEN_CITIES.length} cities`);

/* ------------------------------------------------------------------ */
/* 2. Panchanga city pages: today + the whole current month            */
/* ------------------------------------------------------------------ */
for (const city of GEN_CITIES) {
  const today = dayMap.get(`${city.slug}|${GEN_DATE}`);
  const [cy, cm] = [GY, GM];
  const daysInMonth = new Date(Date.UTC(cy, cm, 0)).getUTCDate();
  const rows = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const iso = isoOf(cy, cm, d);
    const r = dayMap.get(`${city.slug}|${iso}`) || computeDay(engine, city, cy, cm, d);
    rows.push(`<tr${iso === GEN_DATE ? ' style="font-weight:700"' : ""}>
      <td>${d}</td><td>${esc(r.vara.slice(0, 3))}</td><td>${esc(r.tithi)}</td>
      <td>${esc(r.nakshatra.name)}</td><td>${esc(r.sunrise)}</td><td>${esc(r.sunset)}</td>
      <td>${esc(r.rahuKaal)}</td></tr>`);
  }
  const facts = [
    ["Tithi", `${today.tithi} (${today.tithiNo})`], ["Nakshatra", `${today.nakshatra.name} · Pada ${today.nakshatra.pada}`],
    ["Yoga", today.yoga], ["Karana", today.karana], ["Moon sign", today.moonSign],
    ["Sunrise", today.sunrise], ["Sunset", today.sunset], ["Rahu Kaal", today.rahuKaal],
    ["Abhijit Muhurta", today.abhijitMuhurta || "—"],
  ].map(([k, v]) => `<div class="fact"><div class="k">${esc(k)}</div><div class="v">${esc(v)}</div></div>`).join("");
  page(`panchanga/${city.slug}.html`, {
    title: `Today Panchang & Rahu Kaal — ${city.name} (${fmtDateLong(GEN_DATE)}) | KundliVed`,
    description: `Today's panchang for ${city.name} (${city.state}): ${today.tithi} tithi, ${today.nakshatra.name} nakshatra, sunrise ${today.sunrise}, Rahu Kaal ${today.rahuKaal} — plus the full ${MONTHS_LONG[cm - 1]} ${cy} month table, computed by KundliVed's engine.`,
    path: `/panchanga/${city.slug}.html`,
    crumbs: [["Home", "/"], ["Panchanga", "/panchanga/"], [city.name, `/panchanga/${city.slug}.html`]],
    waText: `Panchanga ${city.name} — ${fmtDateLong(GEN_DATE)}: Tithi ${today.tithi}, Nakshatra ${today.nakshatra.name}, Rahu Kaal ${today.rahuKaal}. Full month:`,
    body: `
    <p class="kicker">Daily Panchanga · ${esc(city.state)}</p>
    <h1>Today Panchang &amp; Rahu Kaal — ${esc(city.name)}</h1>
    <p class="muted">${fmtDateLong(GEN_DATE)}</p>
    <p class="muted">${esc(city.name)} (${city.lat.toFixed(2)}° N, ${city.lon.toFixed(2)}° E, Asia/Kolkata).
    Panchanga is taken at sunrise, the classical convention. Page generated ${GEN_DATE}; the
    <a href="/#daily">live Daily page</a> recomputes for any date and place.</p>
    <div class="facts">${facts}</div>
    <p><a class="cta" href="/#daily">Open the live Panchanga &amp; Muhurta tools</a></p>
    <h2>${MONTHS_LONG[cm - 1]} ${cy} — day by day in ${esc(city.name)}</h2>
    <table class="data"><thead><tr><th>Day</th><th>Vara</th><th>Tithi</th><th>Nakshatra</th><th>Sunrise</th><th>Sunset</th><th>Rahu Kaal</th></tr></thead>
    <tbody>${rows.join("")}</tbody></table>
    <p class="muted">Machine-readable: <a href="/api/v1/panchanga/${city.slug}/${GEN_DATE}.json">today's panchanga as JSON</a>
    (one file per day, ${API_PAST_DAYS} days back and ${API_FUTURE_DAYS} ahead, for ${GEN_CITIES.length} cities).</p>`,
  });
}
page("panchanga/index.html", {
  title: "Panchanga by City — Tithi, Nakshatra, Rahu Kaal for 26 Indian Cities | KundliVed",
  description: "Daily panchanga pages for 26 Indian cities — today's tithi, nakshatra, yoga, karana, sunrise, sunset and Rahu Kaal, plus a full month table for each city, computed by KundliVed's own engine.",
  path: "/panchanga/",
  crumbs: [["Home", "/"], ["Panchanga", "/panchanga/"]],
  body: `
    <p class="kicker">Daily Panchanga</p>
    <h1>Panchanga by city</h1>
    <p>Every city's page carries its own computed sunrise, tithi, nakshatra and Rahu Kaal —
    Delhi's day is not Chennai's. Pick a city for today's panchanga and the whole month at a glance.</p>
    <ul class="tight">${GEN_CITIES.map((c) => `<li><a href="/panchanga/${c.slug}.html">${esc(c.name)}</a> <span class="muted">(${esc(c.state)})</span></li>`).join("")}</ul>
    <p><a class="cta" href="/#daily">Any other place or date — use the live calculator</a></p>`,
});

/* ------------------------------------------------------------------ */
/* 3. Festivals: year hubs, named-festival pages, vrat tables, ICS     */
/* ------------------------------------------------------------------ */
const festByYear = {};
const festPagesByYear = {};
for (const year of FEST_YEARS) {
  const { entries } = computeFestivals(engine, year);
  festByYear[year] = entries;
  write(`api/v1/festivals-${year}.json`, JSON.stringify({
    year, place: "Delhi, India (canonical location for festival dates)",
    conventions: "Amanta lunar months; each festival's deciding rule is printed in its rule field.",
    entries,
  }, null, 1) + "\n");

  const usedSlugs = new Map();
  const slugFor = (name) => {
    let s = slugify(name) || "festival";
    if (usedSlugs.has(s)) { const n = usedSlugs.get(s) + 1; usedSlugs.set(s, n); s = `${s}-${n}`; }
    else usedSlugs.set(s, 1);
    return s;
  };
  const festPages = new Map(); // slug -> entry (named festivals)
  for (const e of entries) if (e.kind === "festival") festPages.set(slugFor(e.name), e);
  festPagesByYear[year] = festPages;
}
for (const year of FEST_YEARS) {
  const entries = festByYear[year];
  const festPages = festPagesByYear[year];

  for (const [slug, e] of festPages) {
    // Deepening (SEO audit §4): the day's own computed timings for
    // Delhi — sunrise/sunset, Rahu Kaal, Abhijit (the midday muhurta
    // window) and the deciding tithi's start/end — plus an FAQ built
    // only from those facts and the printed rule.
    const otherYearLinks = FEST_YEARS.filter((y) => y !== year && festPagesByYear[y].has(slug))
      .map((y) => `<a href="/calendar/${y}/${slug}.html">${e.name} ${y}</a>`).join(" · ");
    const [fy, fm, fd] = e.dateISO.split("-").map(Number);
    const day = computeDay(engine, DELHI, fy, fm, fd);
    const tw = tithiWindow(engine, fy, fm, fd, 330);
    const targetName = (e.tithiLabel || "").split(" (")[0].trim();
    const targetNo = TITHI_NAMES.indexOf(targetName) + 1;
    let win = null;
    if (targetNo >= 1) {
      if (targetNo === tw.tithiNo) win = { name: targetName, start: tw.start, startISO: addDays(e.dateISO, tw.startDayOffset), end: tw.end, endISO: addDays(e.dateISO, tw.endDayOffset) };
      else if (targetNo === (tw.tithiNo % 30) + 1) win = { name: targetName, start: tw.end, startISO: addDays(e.dateISO, tw.endDayOffset), end: tw.nextEnd, endISO: addDays(e.dateISO, tw.nextEndDayOffset) };
      else if (targetNo === ((tw.tithiNo + 28) % 30) + 1) win = { name: targetName, start: tw.prevStart, startISO: addDays(e.dateISO, tw.prevStartDayOffset), end: tw.start, endISO: addDays(e.dateISO, tw.startDayOffset) };
    }
    const winText = win
      ? `${win.name} tithi runs from ${win.start} on ${fmtDateLong(win.startISO)} to ${win.end} on ${fmtDateLong(win.endISO)} (Delhi).`
      : "";
    const faq = [
      { q: `When is ${e.name} in ${year}?`, a: `${e.name} in ${year} falls on ${fmtDateLong(e.dateISO)} (Delhi, India). ${winText}` },
      { q: `Which tithi decides ${e.name}?`, a: `${e.rule}` },
      { q: `What are the day's timings in Delhi?`, a: `Sunrise ${day.sunrise}, sunset ${day.sunset}, Rahu Kaal ${day.rahuKaal}, and the Abhijit midday muhurta ${day.abhijitMuhurta || "is not defined for this date"}. ${winText}` },
      { q: `Why can another calendar show a different date for ${e.name}?`, a: e.note || "Calendars differ when they use a different deciding moment (sunrise, pradosh, midnight or moonrise) or a different sunrise convention. KundliVed prints the rule it used on this page, so the difference can be checked rather than guessed." },
    ];
    page(`calendar/${year}/${slug}.html`, {
      title: `${e.name} ${year} — Date, Rule & Katha | KundliVed`,
      description: `${e.name} in ${year} falls on ${fmtDateLong(e.dateISO)} (Delhi, India). The deciding rule, the tithi timings, the day's muhurta windows, and the traditional katha — computed and printed by KundliVed.`,
      path: `/calendar/${year}/${slug}.html`,
      crumbs: [["Home", "/"], ["Calendar", "/calendar/"], [`${year}`, `/calendar/${year}.html`], [e.name, `/calendar/${year}/${slug}.html`]],
      waText: `${e.name} ${year}: ${fmtDateLong(e.dateISO)}. Rule & katha:`,
      jsonld: [
        { "@type": "Event", name: `${e.name} ${year}`, startDate: e.dateISO, description: `${e.name} in ${year} falls on ${fmtDateLong(e.dateISO)} (Delhi, India). Deciding rule: ${e.rule}`, eventStatus: "https://schema.org/EventScheduled", location: { "@type": "Place", name: "India" } },
        { "@type": "FAQPage", mainEntity: faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) },
      ],
      body: `
      <p class="kicker">Festival · ${year}</p>
      <h1>${esc(e.name)} — ${fmtDateLong(e.dateISO)}</h1>
      <div class="facts">
        <div class="fact"><div class="k">Date</div><div class="v">${fmtDateLong(e.dateISO)}</div></div>
        <div class="fact"><div class="k">Tithi</div><div class="v">${esc(e.tithiLabel || "—")}</div></div>
        <div class="fact"><div class="k">Place basis</div><div class="v">Delhi, India</div></div>
        <div class="fact"><div class="k">Sunrise · Sunset</div><div class="v">${day.sunrise} · ${day.sunset}</div></div>
        <div class="fact"><div class="k">Rahu Kaal</div><div class="v">${day.rahuKaal}</div></div>
        <div class="fact"><div class="k">Abhijit Muhurta</div><div class="v">${day.abhijitMuhurta || "—"}</div></div>
      </div>
      ${win ? `<h2>Tithi timing</h2><p>${esc(winText)} The tithi prevailing at the festival's deciding moment — printed in the rule below — is what fixes the date.</p>` : ""}
      <h2>How this date is decided</h2>
      <p>${esc(e.rule)}</p>
      ${e.note ? `<div class="card"><strong>Convention note:</strong> ${esc(e.note)}</div>` : ""}
      ${e.katha ? `<h2>Katha — the traditional account</h2><p>${esc(e.katha)}</p>` : ""}
      <h2>Questions people ask</h2>
      ${faq.map((f) => `<h3>${esc(f.q)}</h3><p>${esc(f.a)}</p>`).join("")}
      <p><a class="cta" href="/#daily">See the full festival calendar in the app</a></p>
      <p class="muted">All of ${year}: <a href="/calendar/${year}.html">${year} festival &amp; vrat calendar</a>${otherYearLinks ? ` ·
      Other years: ${otherYearLinks}` : ""}</p>`,
    });
  }

  const VRAT_GROUPS = [
    ["ekadashi", "Ekadashi", (e) => e.name.includes("Ekadashi")],
    ["purnima", "Purnima", (e) => e.kind === "vrat" && e.name.endsWith("Purnima")],
    ["amavasya", "Amavasya", (e) => e.kind === "vrat" && e.name.endsWith("Amavasya")],
    ["pradosh", "Pradosh Vrat", (e) => e.name.startsWith("Pradosh")],
    ["sankashti", "Sankashti Chaturthi", (e) => e.name.startsWith("Sankashti")],
    ["sankranti", "Sankranti", (e) => e.kind === "sankranti"],
  ];
  for (const [gslug, gname, test] of VRAT_GROUPS) {
    const list = entries.filter(test);
    if (!list.length) continue;
    page(`calendar/${year}/${gslug}.html`, {
      title: `${gname} Dates ${year} — Full List with Tithi | KundliVed`,
      description: `All ${list.length} ${gname} dates in ${year} for India, each with its deciding rule and tithi — computed by KundliVed's engine from the tithi at the classical deciding moment.`,
      path: `/calendar/${year}/${gslug}.html`,
      crumbs: [["Home", "/"], ["Calendar", "/calendar/"], [`${year}`, `/calendar/${year}.html`], [gname, `/calendar/${year}/${gslug}.html`]],
      waText: `${gname} dates ${year} (${list.length} observances):`,
      body: `
      <p class="kicker">Vrat Calendar · ${year}</p>
      <h1>${esc(gname)} dates in ${year}</h1>
      <p>${list.length} observances, computed for Delhi, India. The rule printed beside each
      date is the rule that decided it — nothing is copied from another calendar.</p>
      <table class="data"><thead><tr><th>Date</th><th>Name</th><th>Tithi</th><th>Rule</th></tr></thead><tbody>
      ${list.map((e) => `<tr><td>${fmtDateLong(e.dateISO)}</td><td>${esc(e.name)}</td><td>${esc(e.tithiLabel || "")}</td><td>${esc(e.rule)}</td></tr>`).join("")}
      </tbody></table>
      <p><a class="cta" href="/calendar/${year}.html">Full ${year} calendar</a></p>`,
    });
  }

  // Year hub: every entry, one table.
  page(`calendar/${year}.html`, {
    title: `Hindu Festival & Vrat Calendar ${year} — Dates, Rules, Katha | KundliVed`,
    description: `The complete ${year} festival and vrat calendar for India: ${entries.length} observances with computed dates, the deciding rule for each, and katha for the major festivals.`,
    path: `/calendar/${year}.html`,
    crumbs: [["Home", "/"], ["Calendar", "/calendar/"], [`${year}`, `/calendar/${year}.html`]],
    waText: `KundliVed festival & vrat calendar ${year} — ${entries.length} observances with rules:`,
    body: `
    <p class="kicker">Festivals &amp; Vrats</p>
    <h1>Festival &amp; vrat calendar ${year}</h1>
    <p>${entries.length} observances computed for Delhi, India (amanta months). Named festivals
    have their own pages with the rule and katha; recurring vrats are grouped in the tables below.</p>
    <p>${[...festPages.keys()].map((s) => `<a href="/calendar/${year}/${s}.html">${esc(festPages.get(s).name)}</a>`).join(" · ")}</p>
    <p>${VRAT_GROUPS.map(([g]) => `<a href="/calendar/${year}/${g}.html">${g[0].toUpperCase() + g.slice(1)} dates</a>`).join(" · ")} ·
    <a href="/calendar/festivals-${year}.ics">Download ${year} as an .ics calendar file</a> ·
    <a href="/api/v1/festivals-${year}.json">${year} as JSON</a></p>
    <table class="data"><thead><tr><th>Date</th><th>Observance</th><th>Kind</th><th>Tithi</th></tr></thead><tbody>
    ${entries.map((e) => `<tr><td>${e.dateISO}</td><td>${esc(e.name)}</td><td>${esc(e.kind)}</td><td>${esc(e.tithiLabel || "")}</td></tr>`).join("")}
    </tbody></table>`,
  });

  // ICS (RFC 5545, all-day events).
  const icsEsc = (s) => String(s).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//KundliVed//Festival Calendar//EN",
    "CALSCALE:GREGORIAN", `X-WR-CALNAME:KundliVed Festivals ${year}`];
  for (const e of entries) {
    const d = e.dateISO.replace(/-/g, "");
    lines.push("BEGIN:VEVENT",
      `UID:${e.dateISO}-${slugify(e.name)}@kundlived.pages.dev`,
      `DTSTAMP:${GEN_DATE.replace(/-/g, "")}T000000Z`,
      `DTSTART;VALUE=DATE:${d}`,
      `DTEND;VALUE=DATE:${addDays(e.dateISO, 1).replace(/-/g, "")}`,
      `SUMMARY:${icsEsc(e.name)}`,
      `DESCRIPTION:${icsEsc(e.rule)}`,
      "END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  write(`calendar/festivals-${year}.ics`, lines.join("\r\n") + "\r\n");
}
page("calendar/index.html", {
  title: "Festival & Vrat Calendars — 2026 & 2027 | KundliVed",
  description: "KundliVed's computed Hindu festival and vrat calendars for 2026 and 2027 — every date decided by a printed rule, with katha, JSON downloads and .ics calendar files.",
  path: "/calendar/",
  crumbs: [["Home", "/"], ["Calendar", "/calendar/"]],
  body: `
  <p class="kicker">Festivals &amp; Vrats</p>
  <h1>Festival calendars</h1>
  <ul class="tight">${FEST_YEARS.map((y) => `<li><a href="/calendar/${y}.html">${y} festival &amp; vrat calendar</a> — ${festByYear[y].length} observances, <a href="/calendar/festivals-${y}.ics">.ics download</a>, <a href="/api/v1/festivals-${y}.json">JSON</a></li>`).join("")}</ul>
  <p><a class="cta" href="/#daily">Open the live festival calendar</a></p>`,
});

/* ------------------------------------------------------------------ */
/* 4. Rashifal: current weekly + monthly, per sign                     */
/* ------------------------------------------------------------------ */
const rashifalSets = {};
for (const kind of ["weekly", "monthly"]) {
  const res = computeRashifal(engine, kind, { y: GY, m: GM, d: GD });
  rashifalSets[kind] = res;
  for (const row of res.rows) {
    const slug = slugify(row.sign);
    const facts = row.facts;
    const factRows = facts.slow.map((f) =>
      `<tr><td>${esc(f.planet)}</td><td>${esc(f.signName)}</td><td>${f.house}</td></tr>`).join("");
    const ing = facts.ingresses.filter((g) => ["Saturn", "Jupiter", "Rahu", "Ketu", "Mars", "Sun"].includes(g.planet));
    const firstSentence = row.text.split(". ")[0] + ".";
    const period = fmtPeriod(res.startISO, res.endISO, kind);
    page(`rashifal/${kind}/${slug}.html`, {
      title: `${row.sign} ${kind === "weekly" ? "Weekly" : "Monthly"} Rashifal — ${period} | KundliVed`,
      description: `${row.sign} ${kind} rashifal for ${period}: ${esc(firstSentence)} Built from the actual transits — Saturn, Jupiter, Rahu and Ketu houses and every ingress date are printed with it.`,
      path: `/rashifal/${kind}/${slug}.html`,
      crumbs: [["Home", "/"], ["Rashifal", "/rashifal/"], [kind === "weekly" ? "Weekly" : "Monthly", `/rashifal/${kind}/`], [row.sign, `/rashifal/${kind}/${slug}.html`]],
      waText: `${row.sign} ${kind === "weekly" ? "Weekly" : "Monthly"} Rashifal (${period}): ${firstSentence}`,
      body: `
      <p class="kicker">${kind === "weekly" ? "Weekly" : "Monthly"} Rashifal · Moon-sign (Chandra Rashi)</p>
      <h1>${esc(row.sign)} — ${period}</h1>
      <p>${esc(row.text)}</p>
      <h2>The transit facts behind this reading</h2>
      <p class="muted">Houses are counted from your Moon sign, ${esc(row.sign)}. The reading above is
      assembled only from these facts — check them, don't just trust the words.</p>
      <table class="data"><thead><tr><th>Planet (at period start)</th><th>Sign</th><th>House from ${esc(row.sign)}</th></tr></thead>
      <tbody>${factRows}
      <tr><td>Sun</td><td colspan="2">house ${facts.sunHouse} at period start</td></tr></tbody></table>
      ${ing.length ? `<h2>Sign changes inside the period</h2><ul class="tight">${ing.map((g) => `<li>${esc(g.planet)} enters ${esc(SIGNS[g.toSign])} — your house ${g.house} — on ${g.dateISO}</li>`).join("")}</ul>` : ""}
      ${facts.moonHouses ? `<p>The Moon moves through your houses ${facts.moonHouses.join(", ")} this week.</p>` : ""}
      ${facts.moonIngressCount ? `<p>The Moon changes sign ${facts.moonIngressCount} times this month.</p>` : ""}
      <p><a class="cta" href="/">Your own kundli, dashas and transits — free</a></p>`,
    });
  }
  page(`rashifal/${kind}/index.html`, {
    title: `${kind === "weekly" ? "Weekly" : "Monthly"} Rashifal for All 12 Moon Signs — ${fmtPeriod(res.startISO, res.endISO, kind)} | KundliVed`,
    description: `${kind === "weekly" ? "Weekly" : "Monthly"} rashifal for all 12 Moon signs, ${fmtPeriod(res.startISO, res.endISO, kind)}, each built from that sign's actual transit facts — printed alongside the reading.`,
    path: `/rashifal/${kind}/`,
    crumbs: [["Home", "/"], ["Rashifal", "/rashifal/"], [kind === "weekly" ? "Weekly" : "Monthly", `/rashifal/${kind}/`]],
    body: `
    <p class="kicker">Rashifal</p>
    <h1>${kind === "weekly" ? "Weekly" : "Monthly"} rashifal — ${fmtPeriod(res.startISO, res.endISO, kind)}</h1>
    <div class="card"><ul class="tight">${res.rows.map((r) => `<li><a href="/rashifal/${kind}/${slugify(r.sign)}.html">${esc(r.sign)}</a> — ${esc(r.text.split(". ")[0])}.</li>`).join("")}</ul></div>`,
  });
}
page("rashifal/index.html", {
  title: "Rashifal — Weekly & Monthly for All 12 Moon Signs | KundliVed",
  description: "KundliVed's weekly and monthly rashifal for all 12 Moon signs — every reading printed with the transit facts it was built from.",
  path: "/rashifal/",
  crumbs: [["Home", "/"], ["Rashifal", "/rashifal/"]],
  body: `
  <p class="kicker">Rashifal</p>
  <h1>Rashifal, with its working shown</h1>
  <p>Most rashifal pages ask you to trust the words. Ours print the transits underneath —
  Saturn's, Jupiter's, Rahu's and Ketu's houses from your Moon sign, and every sign change
  inside the period with its date.</p>
  <ul class="tight">
    <li><a href="/rashifal/weekly/">Weekly rashifal</a> — ${fmtPeriod(rashifalSets.weekly.startISO, rashifalSets.weekly.endISO, "weekly")}</li>
    <li><a href="/rashifal/monthly/">Monthly rashifal</a> — ${fmtPeriod(rashifalSets.monthly.startISO, rashifalSets.monthly.endISO, "monthly")}</li>
    <li><a href="/#daily">Daily rashifal for all 12 signs, live in the app</a></li>
  </ul>`,
});

/* ------------------------------------------------------------------ */
/* 5. Nakshatra + Tithi reference pages (with computed next dates)     */
/* ------------------------------------------------------------------ */
const delhiSeries = [];
for (let i = 0; i < 92; i++) {
  const iso = addDays(GEN_DATE, i);
  delhiSeries.push(dayMap.get(`delhi|${iso}`));
}
const nakNext = new Map(), tithiNext = new Map();
for (const r of delhiSeries) {
  if (!nakNext.has(r.nakshatra.name)) nakNext.set(r.nakshatra.name, []);
  if (nakNext.get(r.nakshatra.name).length < 3) nakNext.get(r.nakshatra.name).push(r.date);
  if (!tithiNext.has(r.tithiNo)) tithiNext.set(r.tithiNo, []);
  if (tithiNext.get(r.tithiNo).length < 3) tithiNext.get(r.tithiNo).push(r.date);
}
for (let n = 0; n < 27; n++) {
  const info = nakshatraInfo(n);
  const slug = slugify(info.name);
  page(`nakshatra/${slug}.html`, {
    title: `${info.name} Nakshatra — Span, Lord, Padas & Name Syllables | KundliVed`,
    description: `${info.name} nakshatra spans ${info.startDeg.toFixed(2)}°–${info.endDeg.toFixed(2)}° of the sidereal zodiac, ruled by ${info.lord} in the Vimshottari order. Its four padas, their navamsa signs and the classical name syllables — plus the next dates the Moon is here.`,
    path: `/nakshatra/${slug}.html`,
    crumbs: [["Home", "/"], ["Nakshatras", "/nakshatra/"], [info.name, `/nakshatra/${slug}.html`]],
    waText: `${info.name} nakshatra — lord ${info.lord}, padas & syllables:`,
    body: `
    <p class="kicker">Nakshatra ${n + 1} of 27</p>
    <h1>${esc(info.name)}</h1>
    <div class="facts">
      <div class="fact"><div class="k">Sidereal span</div><div class="v">${info.startDeg.toFixed(2)}° – ${info.endDeg.toFixed(2)}°</div></div>
      <div class="fact"><div class="k">Signs spanned</div><div class="v">${info.signsSpanned.join(" – ")}</div></div>
      <div class="fact"><div class="k">Vimshottari lord</div><div class="v">${esc(info.lord)}</div></div>
      <div class="fact"><div class="k">Moon here next</div><div class="v">${(nakNext.get(info.name) || []).map(fmtDateLong).join("; ") || "—"}</div></div>
    </div>
    <h2>The four padas</h2>
    <table class="data"><thead><tr><th>Pada</th><th>Span (sidereal)</th><th>Navamsa sign</th><th>Name syllable</th></tr></thead><tbody>
    ${info.padas.map((p) => `<tr><td>${p.pada}</td><td>${p.startDeg.toFixed(2)}° – ${p.endDeg.toFixed(2)}°</td><td>${esc(p.navamsaSign)}</td><td>${esc(p.syllable)}</td></tr>`).join("")}
    </tbody></table>
    <p class="muted">The Moon's nakshatra at your birth starts your Vimshottari dasha sequence with
    ${esc(info.lord)}'s period. "Moon here next" is computed for Delhi at sunrise from ${GEN_DATE}.</p>
    <p><a class="cta" href="/">Find your own Janma Nakshatra — free kundli</a></p>`,
  });
}
page("nakshatra/index.html", {
  title: "The 27 Nakshatras — Spans, Lords, Padas & Syllables | KundliVed",
  description: "Reference pages for all 27 nakshatras: sidereal span, Vimshottari lord, the four padas with navamsa signs and classical name syllables, and the next dates the Moon transits each star.",
  path: "/nakshatra/",
  crumbs: [["Home", "/"], ["Nakshatras", "/nakshatra/"]],
  body: `
  <p class="kicker">Reference</p>
  <h1>The 27 nakshatras</h1>
  <ul class="tight">${Array.from({ length: 27 }, (_, n) => { const i = nakshatraInfo(n); return `<li><a href="/nakshatra/${slugify(i.name)}.html">${esc(i.name)}</a> <span class="muted">— lord ${esc(i.lord)}, ${i.signsSpanned.join("–")}</span></li>`; }).join("")}</ul>`,
});
for (let t = 1; t <= 30; t++) {
  const info = tithiInfo(t);
  const slug = `${t}-${slugify(info.name)}`;
  page(`tithi/${slug}.html`, {
    title: `${info.name} Tithi (No. ${t}) — Paksha, Elongation, Karanas & Next Dates | KundliVed`,
    description: `Tithi ${t}, ${info.name}: ${info.paksha}, Moon–Sun elongation ${info.elongStart}°–${info.elongEnd}°, karanas ${info.karanas.join(" and ")}. Next dates this tithi prevails at sunrise in Delhi, computed by KundliVed.`,
    path: `/tithi/${slug}.html`,
    crumbs: [["Home", "/"], ["Tithis", "/tithi/"], [`${info.name} (${t})`, `/tithi/${slug}.html`]],
    waText: `${info.name} tithi — next dates at sunrise in Delhi:`,
    body: `
    <p class="kicker">Tithi ${t} of 30</p>
    <h1>${esc(info.name)}</h1>
    <div class="facts">
      <div class="fact"><div class="k">Paksha</div><div class="v">${esc(info.paksha)}</div></div>
      <div class="fact"><div class="k">Moon–Sun elongation</div><div class="v">${info.elongStart}° – ${info.elongEnd}°</div></div>
      <div class="fact"><div class="k">Karanas inside</div><div class="v">${info.karanas.map(esc).join(" · ")}</div></div>
      <div class="fact"><div class="k">Next at sunrise (Delhi)</div><div class="v">${(tithiNext.get(t) || []).map(fmtDateLong).join("; ") || "—"}</div></div>
    </div>
    <p>A tithi is a 12° step of the Moon's elongation from the Sun; the tithi prevailing at
    sunrise names the panchanga day. The dates above are computed, not copied — the same
    computation the <a href="/#daily">live Daily page</a> runs.</p>
    <p><a class="cta" href="/panchanga/delhi.html">Today's panchanga for Delhi</a></p>`,
  });
}
page("tithi/index.html", {
  title: "The 30 Tithis — Paksha, Elongation, Karanas & Next Dates | KundliVed",
  description: "Reference pages for all 30 tithis of the lunar month: paksha, Moon–Sun elongation span, the karanas inside each tithi, and the next dates each tithi prevails at sunrise.",
  path: "/tithi/",
  crumbs: [["Home", "/"], ["Tithis", "/tithi/"]],
  body: `
  <p class="kicker">Reference</p>
  <h1>The 30 tithis</h1>
  <ul class="tight">${Array.from({ length: 30 }, (_, i) => { const t = tithiInfo(i + 1); return `<li><a href="/tithi/${i + 1}-${slugify(t.name)}.html">${i + 1}. ${esc(t.name)}</a> <span class="muted">— ${esc(t.paksha)}</span></li>`; }).join("")}</ul>`,
});

/* ------------------------------------------------------------------ */
/* 6. Guides index (the Learn hub)                                     */
/* ------------------------------------------------------------------ */
{
  const guidesDir = path.join(SITE_DIR, "guides");
  const guides = fs.readdirSync(guidesDir).filter((f) => f.endsWith(".html") && f !== "index.html")
    .map((f) => {
      const html = fs.readFileSync(path.join(guidesDir, f), "utf8");
      const title = (html.match(/<title>([^<]+)<\/title>/) || [])[1]?.replace(/\s*[—-]\s*KundliVed.*$/, "") || f;
      return { f, title };
    }).sort((a, b) => a.title.localeCompare(b.title));
  page("guides/index.html", {
    title: "Learn — Guides to Reading Your Kundli | KundliVed",
    description: "KundliVed's Learn library: honest, sourced guides to reading a birth chart — Sade Sati, Shadbala, nakshatras, dashas, ayanamsa, and how we verify every number we publish.",
    path: "/guides/",
    crumbs: [["Home", "/"], ["Learn", "/guides/"]],
    body: `
    <p class="kicker">Learn</p>
    <h1>Guides — learn the language of your chart</h1>
    <ul class="tight">${guides.map((g) => `<li><a href="/guides/${g.f}">${esc(g.title)}</a></li>`).join("")}</ul>
    <p><a class="cta" href="/">Now read your own chart</a></p>`,
  });
}

/* ------------------------------------------------------------------ */
/* 6b. SEO foundation: clean routes, /hi/ routes, micro-tool hubs,     */
/*     yoga pages, landing pages (all extensionless via page())        */
/* ------------------------------------------------------------------ */
const seoUrls = [];
function seoPage(rel, opts) { page(rel, opts); seoUrls.push(generatedUrls[generatedUrls.length - 1]); }
const WA_TOOL = {
  "@type": "WebApplication", applicationCategory: "UtilitiesApplication",
  operatingSystem: "Any (browser)", isAccessibleForFree: true,
  offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
};
const faqLd = (faq) => ({ "@type": "FAQPage", mainEntity: faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) });
const pairAlts = (enPath, hiPath) => ([
  { hreflang: "en", href: enPath }, { hreflang: "hi", href: hiPath }, { hreflang: "x-default", href: enPath },
]);

/* ---- Core routes (EN) + Hindi equivalents ---- */
const CORE_ROUTES = [
  {
    slug: "panchang", hiTitle: "दैनिक पंचांग और मुहूर्त",
    title: "Daily Panchang & Muhurta — Tithi, Rahu Kaal, Hora, Choghadiya | KundliVed",
    description: "KundliVed's Daily Panchang & Muhurta: tithi, nakshatra, yoga, karana, sunrise, Rahu Kaal, Yamaganda, Hora and Choghadiya for any place and date — computed in your browser by the Swiss Ephemeris, conventions printed.",
    h1: "Daily Panchang & Muhurta",
    cta: ["/#daily", "Open the live Daily Panchang"],
    body: `<p>The Daily view computes the full panchanga for any place and date: the five limbs
    (tithi, vara, nakshatra, yoga, karana) at sunrise, sunrise and sunset, Rahu Kaal, Gulika and
    Yamaganda, the Hora and Choghadiya sequences with live remaining-time bars, Abhijit Muhurta,
    Bhadra and Panchaka windows, Tara Bala and Chandra Bala against your birth chart, and a
    30-day Muhurta scanner that filters days by declared rules — it prints windows, never a
    "best day" verdict.</p>
    <p>Sunrise follows the PyJHora convention — centre of the disc, no refraction — and the
    convention is printed on the page, because printed panchangas that use apparent sunrise
    differ by a few minutes.</p>`,
    hiBody: `<p>Daily दृश्य किसी भी स्थान और तिथि का पूरा पंचांग निकालता है — सूर्योदय पर पाँचों अंग,
    राहु काल, होरा, चौघड़िया, अभिजित मुहूर्त, भद्रा, तारा बल और चन्द्र बल, तथा घोषित नियमों पर
    चलने वाला 30-दिन मुहूर्त स्कैनर।</p>`,
  },
  {
    slug: "compatibility", hiTitle: "कुंडली मिलान — अष्ट कूट और सिनेस्ट्री",
    title: "Kundli Matching — Ashta Koota Gun Milan & Synastry | KundliVed",
    description: "KundliVed's compatibility matching: the classical Ashta Koota 36-point Gun Milan with every koota explained, Mangal Dosha with its cancellations, plus Navamsa (D9) synastry and dasha-sandhi overlap — both charts computed in your browser.",
    h1: "Kundli Matching — Ashta Koota & Synastry",
    cta: ["/#matching", "Open the Matching tool"],
    body: `<p>Matching compares two birth charts three ways. First, the classical
    <strong>Ashta Koota</strong> system: eight kootas — Varna, Vashya, Tara, Yoni, Graha Maitri,
    Gana, Bhakoota, Nadi — scored to the traditional 36 points, each koota printed with its
    one-line meaning, and the Nadi and Bhakoota cancellation rules flagged with their reasons
    rather than silently applied. Second, <strong>Mangal Dosha</strong> for both charts with the
    classical cancellations shown. Third, the deeper layer: <strong>Navamsa (D9) synastry</strong>
    — each partner's D9 Lagna, Venus and Moon read against the other's D9 — and a
    <strong>dasha-sandhi overlap</strong> check that flags windows where both partners change
    Mahadasha or Antardasha within 30 days, labelled a timing note, not a prediction.</p>
    <p>Both charts are computed on your device. Nothing is stored, nothing is uploaded.</p>`,
    hiBody: `<p>मिलान दो कुंडलियों की तुलना तीन प्रकार से करता है — अष्ट कूट गुण मिलान (36 अंक,
    हर कूट की व्याख्या सहित), मंगल दोष उसकी भंग-शर्तों सहित, और नवमांश (D9) सिनेस्ट्री तथा
    दशा-संधि जाँच।</p>`,
  },
  {
    slug: "astrocartography", hiTitle: "एस्ट्रोकॉर्टोग्राफ़ी — ग्रह रेखा मानचित्र",
    title: "Astrocartography — Planetary Lines Map | KundliVed",
    description: "KundliVed's astrocartography: the MC, IC, Ascendant and Descendant lines of all nine grahas drawn on a world map from your chart's real equatorial coordinates — tap any place to see which lines pass within 300 km, with the tradition's reading labelled as such.",
    h1: "Astrocartography — Planetary Lines Map",
    cta: ["/#astro", "Open the Astrocartography map"],
    body: `<p>Astrocartography projects your birth chart onto the Earth: for each graha, the
    places where it was culminating (MC), anti-culminating (IC), rising (Asc) or setting (Dsc)
    at your birth moment form lines across the map. KundliVed derives the lines from the Swiss
    Ephemeris equatorial coordinates of your own chart — the same computation the chart itself
    uses — and lets you tap a city to list every line within 300 km, nearest first, with the
    graha's traditional theme labelled as the tradition's attribution.</p>
    <p>The map carries the site's standing honesty line: no place is lucky or unlucky — the
    lines are geometry, and the meanings are the tradition's, printed as such.</p>`,
    hiBody: `<p>एस्ट्रोकॉर्टोग्राफ़ी आपकी कुंडली को पृथ्वी पर प्रक्षेपित करती है — हर ग्रह की
    MC, IC, उदय और अस्त रेखाएँ आपके चार्ट के वास्तविक निर्देशांकों से बनती हैं। किसी भी शहर को
    छूकर देखिए कि 300 km के भीतर कौन-सी रेखाएँ गुज़रती हैं।</p>`,
  },
  {
    slug: "method", hiTitle: "विधि और 103-कुंडली बेंचमार्क",
    title: "Method — Open Astronomical Standards & the 103-Chart Benchmark | KundliVed",
    description: "How KundliVed calculates: Swiss Ephemeris 2.10.03 (JPL DE431), Lahiri ayanamsa printed to the arc-second, mean-node default, PyJHora conventions — verified by a published 103-chart benchmark, a Skyfield/JPL DE440 oracle ladder, and a public corrections log.",
    h1: "Method — Open Astronomical Standards",
    cta: ["/#method", "Read the full Method & Audit view"],
    body: `<p>Every KundliVed chart states its own settings: the ayanamsa and its value to the
    arc-second, the node convention (mean by default, true selectable), the house system, the
    engine and ephemeris basis, and a Chart Receipt with the Julian Day and the timezone
    actually applied. The engine is the Swiss Ephemeris 2.10.03 (ephemeris basis JPL DE431),
    run entirely in your browser; the conventions mirror PyJHora 5.0.6.</p>
    <p>Verification is published, not promised: a <strong>103-chart golden benchmark</strong>
    (edge cases — polar births, eclipse births, DST gaps, LMT offsets, years 1000 and 2300)
    passes at a 0.02° tolerance, an independent Skyfield + JPL DE440 oracle ladder fences the
    engine from a second direction, and every confirmed error is entered in the public
    corrections log with its before/after values.</p>`,
    hiBody: `<p>हर KundliVed कुंडली अपनी सेटिंग्स स्वयं छापती है — अयनांश का मान, नोड परिपाटी,
    भाव पद्धति, इंजन और एफेमेरिस आधार। सत्यापन प्रकाशित है: <strong>103-कुंडली स्वर्ण बेंचमार्क</strong>,
    Skyfield + JPL DE440 की स्वतंत्र जाँच, और सार्वजनिक सुधार-सूची।</p>`,
    faq: [
      { q: "Which ayanamsa does KundliVed use?", a: "Lahiri (Chitrapaksha) by default — the value is printed on every chart to the arc-second. Raman, KP (Krishnamurti) and True Chitra can be selected in the calculator, and the chart reprints its receipt with the new value." },
      { q: "What is the Sandhi (sign-boundary) warning?", a: "A graha or Lagna within 1° of a sign edge is flagged as Sandhi, with the exact birth-time margin shown: the ±30-minute sensitivity slider shows whether a small time change would move it across the edge. KundliVed's own reference chart is a live example — the Moon sits minutes from the Virgo–Libra boundary at the recorded birth time, and both frames are shown rather than one being hidden." },
      { q: "How accurate are the calculations?", a: "A 103-chart golden benchmark (polar, eclipse, DST-gap, LMT and historical births) agrees with the reference implementation within 0.02° on every case — the largest per-chart difference measured is 0.0051°. An independent Skyfield + JPL DE440 ladder agrees within about 0.001° for the modern era; the one documented divergence is the pre-1945 Moon, where the site's DE431 ephemeris differs from DE440 by up to ~25 arc-seconds in 1900 — published on the Accuracy page, not hidden." },
      { q: "Is my birth data stored?", a: "No. Charts are calculated in your browser with the Swiss Ephemeris (WebAssembly). Birth data is never sent to or stored on a server; saved profiles live only in your browser's local storage, on your device." },
      { q: "Why do other sites show different degrees?", a: "Usually a different convention, not an error: the ayanamsa variant (Lahiri, Raman, KP and True Chitra differ by up to about a degree), mean vs true Rahu–Ketu (up to about 1.5°), or the sunrise convention behind daily timings. KundliVed prints its conventions on every chart so the comparison is always visible." },
    ],
  },
  {
    slug: "hast-rekha", hiTitle: "हस्त रेखा — सामुद्रिक स्व-पठन मार्गदर्शिका",
    title: "Hast Rekha — Samudrika Palmistry Self-Reading Guide | KundliVed",
    description: "A labelled self-reading guide to Hast Rekha (Samudrika palmistry): the major lines and mounts as the tradition describes them. Palmistry cannot be computed from birth data — KundliVed presents it as a traditional guide only, and the life line is never read as a lifespan.",
    h1: "Hast Rekha — Samudrika Palmistry Guide",
    cta: ["/#method", "Open the palmistry guide in the app"],
    body: `<p><strong>What this is — and is not.</strong> Hast Rekha, the palm-reading branch of
    Samudrika Shastra, is a traditional observational art: it is read from the hand itself, so
    it <em>cannot be computed</em> from a birth date, and KundliVed does not pretend otherwise.
    This guide presents the tradition's own descriptions — the life, heart, head and fate
    lines, and the mounts — as a self-reading guide, labelled as tradition throughout. No photo
    analysis is offered, and the life line is never interpreted as a lifespan: the site's
    no-longevity-output rule applies here exactly as in the chart.</p>
    <p>In the app, the guide sits under Method &amp; Guides, deliberately separated from the
    calculated chart under a "Traditional Arts" heading.</p>`,
    hiBody: `<p>हस्त रेखा सामुद्रिक शास्त्र की परम्परागत विद्या है — यह हाथ से पढ़ी जाती है,
    जन्म-तिथि से इसकी गणना संभव नहीं, और KundliVed ऐसा दावा नहीं करता। यह मार्गदर्शिका परम्परा
    के वर्णन को स्व-पठन हेतु प्रस्तुत करती है; जीवन रेखा को आयु के रूप में कभी नहीं पढ़ा जाता।</p>`,
    article: true,
  },
];
for (const r of CORE_ROUTES) {
  const enPath = `/${r.slug}`, hiPath = `/hi/${r.slug}`;
  seoPage(`${r.slug}/index.html`, {
    title: r.title, description: r.description, path: enPath,
    crumbs: [["Home", "/"], [r.h1, enPath]],
    alternates: pairAlts(enPath, hiPath),
    jsonld: [
      { ...WA_TOOL, name: `KundliVed — ${r.h1}`, url: SITE + enPath, description: r.description },
      ...(r.faq ? [faqLd(r.faq)] : []),
      ...(r.article ? [{ "@type": "Article", headline: r.h1, description: r.description, author: { "@type": "Organization", name: "KundliVed" } }] : []),
    ],
    body: `
    <p class="kicker">KundliVed Tool</p>
    <h1>${esc(r.h1)}</h1>
    ${r.body}
    ${r.faq ? `<h2>Questions people ask</h2>${r.faq.map((f) => `<h3>${esc(f.q)}</h3><p>${esc(f.a)}</p>`).join("")}` : ""}
    <p><a class="cta" href="${r.cta[0]}">${esc(r.cta[1])}</a></p>
    <p class="muted">हिंदी में: <a href="${hiPath}">${esc(r.hiTitle)}</a></p>`,
  });
  seoPage(`hi/${r.slug}/index.html`, {
    title: `${r.hiTitle} | KundliVed`, description: r.description, path: hiPath, lang: "hi",
    crumbs: [["मुख्य पृष्ठ", "/hi/"], [r.hiTitle, hiPath]],
    alternates: pairAlts(enPath, hiPath),
    jsonld: [
      { ...WA_TOOL, name: `KundliVed — ${r.hiTitle}`, url: SITE + hiPath, description: r.description, inLanguage: "hi" },
      ...(r.faq ? [faqLd(r.faq)] : []),
      ...(r.article ? [{ "@type": "Article", headline: r.hiTitle, description: r.description, author: { "@type": "Organization", name: "KundliVed" } }] : []),
    ],
    body: `
    <p class="kicker">KundliVed उपकरण</p>
    <h1 lang="hi">${esc(r.hiTitle)}</h1>
    ${r.hiBody}
    <p><a class="cta" href="${r.cta[0]}">${esc(r.cta[1])}</a></p>
    <p class="muted">टिप्पणी: इंटरफ़ेस हिंदी में है; लंबी व्याख्याएँ अभी अंग्रेज़ी में हैं —
    <a href="${enPath}">English version</a>। मराठी और தமிழ் इंटरफ़ेस ऐप के अंदर उपलब्ध हैं।</p>`,
  });
}
/* Hindi home route */
seoPage("hi/index.html", {
  title: "KundliVed — सटीक वैदिक जन्म कुंडली कैलकुलेटर",
  description: "KundliVed — हर सेटिंग चार्ट पर छपी हुई मुफ़्त वैदिक जन्म कुंडली: लाहिड़ी अयनांश, Swiss Ephemeris, आपके ब्राउज़र में गणना; जन्म-डेटा कभी संग्रहीत नहीं होता।",
  path: "/hi/", lang: "hi",
  crumbs: [["मुख्य पृष्ठ", "/hi/"]],
  alternates: pairAlts("/", "/hi/"),
  jsonld: [{ ...WA_TOOL, name: "KundliVed — वैदिक जन्म कुंडली", url: SITE + "/hi/", inLanguage: "hi" }],
  body: `
    <p class="kicker">KundliVed</p>
    <h1 lang="hi">आपकी कुंडली, हर संख्या की जाँच के साथ</h1>
    <p>KundliVed आपके ब्राउज़र में ही Swiss Ephemeris से कुंडली बनाता है — वर्ग चार्ट, दशाएँ,
    षड्बल, मिलान और दैनिक पंचांग सहित। अयनांश और हर परिपाटी चार्ट पर छपी रहती है; जन्म-डेटा
    कभी किसी सर्वर पर नहीं जाता।</p>
    <ul class="tight">
      <li><a href="/hi/panchang">दैनिक पंचांग और मुहूर्त</a></li>
      <li><a href="/hi/compatibility">कुंडली मिलान — अष्ट कूट और सिनेस्ट्री</a></li>
      <li><a href="/hi/astrocartography">एस्ट्रोकॉर्टोग्राफ़ी — ग्रह रेखा मानचित्र</a></li>
      <li><a href="/hi/method">विधि और 103-कुंडली बेंचमार्क</a></li>
      <li><a href="/hi/hast-rekha">हस्त रेखा — सामुद्रिक मार्गदर्शिका</a></li>
    </ul>
    <p><a class="cta" href="/">कुंडली कैलकुलेटर खोलें</a></p>
    <p class="muted">English: <a href="/">KundliVed home</a>। मराठी और தமிழ் इंटरफ़ेस ऐप के अंदर उपलब्ध हैं।</p>`,
});

/* ---- Ayanamsa comparison ---- */
{
  const jdRef = engine.swe.julday(GY, GM, GD, 12);
  const vals = ayanamsaValues(engine, jdRef);
  const lahiri = vals[0].value;
  const moonSid = (a) => {
    const r = engine.swe.calc_ut(jdRef, engine.swe.SE_MOON, engine.swe.SEFLG_SWIEPH);
    return ((r[0] - a) % 360 + 360) % 360;
  };
  const rows = vals.map((v) => {
    const m = moonSid(v.value);
    return `<tr><td>${esc(v.label)}</td><td>${v.value.toFixed(4)}°</td>
    <td>${v.key === "lahiri" ? "— (reference)" : `${((v.value - lahiri) * 60).toFixed(1)}′ ${v.value > lahiri ? "ahead of" : "behind"} Lahiri`}</td>
    <td>${esc(SIGNS[Math.floor(m / 30)])} ${fmtDeg(m % 30)}</td></tr>`;
  }).join("");
  const faq = [
    { q: "Which ayanamsa should I use?", a: "Lahiri is the Indian government's official ayanamsa and the default in most published panchangas, which is why KundliVed defaults to it. KP practitioners use Krishnamurti, Raman's followers use Raman, and True Chitra anchors Chitra's star itself. None is 'wrong' — but a chart must state which one it used, and KundliVed prints the value on every chart." },
    { q: "How much difference does the ayanamsa make?", a: `On ${fmtDateLong(GEN_DATE)} the four values span ${(Math.max(...vals.map((v) => v.value)) - Math.min(...vals.map((v) => v.value))).toFixed(3)}° — enough to move a graha that sits near a sign edge into the neighbouring sign, which changes houses, dashas and yogas. That is why the same birth can produce different charts on different sites.` },
    { q: "Can I see my chart in another ayanamsa?", a: "Yes — open the calculator, choose Raman, KP or True Chitra in the form (or follow one of the preset links on this page), and the chart, its receipt and every derived table are recomputed with that value printed." },
  ];
  seoPage("ayanamsa-comparison/index.html", {
    title: "Lahiri vs KP vs Raman vs True Chitra Ayanamsa Calculator | KundliVed",
    description: `The four ayanamsas compared in degrees for ${fmtDateLong(GEN_DATE)}: Lahiri ${lahiri.toFixed(4)}°, KP, Raman and True Chitra side by side, with the Moon's sidereal position under each — and one-click links to open your chart in any of them.`,
    path: "/ayanamsa-comparison",
    crumbs: [["Home", "/"], ["Ayanamsa Comparison", "/ayanamsa-comparison"]],
    jsonld: [{ ...WA_TOOL, name: "KundliVed — Ayanamsa Comparison", url: SITE + "/ayanamsa-comparison" }, faqLd(faq)],
    body: `
    <p class="kicker">Micro-Tool · Ayanamsa</p>
    <h1>Lahiri vs KP vs Raman vs True Chitra — Ayanamsa Comparison</h1>
    <p>The ayanamsa is the offset between the tropical and sidereal zodiacs. Every sidereal
    degree in a chart is (tropical degree − ayanamsa), so the choice of ayanamsa shifts
    <em>everything</em> — signs, nakshatras, dasha balances. Here are the four values the
    calculator offers, computed for ${fmtDateLong(GEN_DATE)}, 12:00 UT, by the Swiss Ephemeris:</p>
    <table class="data"><thead><tr><th>Ayanamsa</th><th>Value</th><th>Difference</th><th>Moon (sidereal) under it</th></tr></thead>
    <tbody>${rows}</tbody></table>
    <p>A graha within that span of a sign boundary changes sign between ayanamsas — the
    <a href="/sandhi-calculator">Sandhi boundary checker</a> shows what that means for a
    birth time. KundliVed's full explorer (all 43 Swiss sidereal modes, with sign, nakshatra
    and sub-lord flips listed per chart) lives in the calculator's Deep Sky tab.</p>
    <h2>Open your chart in any ayanamsa</h2>
    <p>${vals.map((v) => `<a class="wa" href="/?ayanamsa=${v.key}">Chart in ${esc(v.label)}</a>`).join(" ")}</p>
    <h2>Questions people ask</h2>
    ${faq.map((f) => `<h3>${esc(f.q)}</h3><p>${esc(f.a)}</p>`).join("")}`,
  });
}

/* ---- Sandhi calculator ---- */
{
  const faq = [
    { q: "What is a Sandhi planet?", a: "A graha (or the Lagna) within about 1° of a sign boundary — the junction (sandhi) between two signs. Traditions read a graha at a junction as weakened or transitional, and a small birth-time error can move it into the other sign entirely." },
    { q: "How does the ±30-minute check work?", a: "KundliVed recomputes the chart at 30 minutes before and after the recorded birth time and reports every point whose sign, nakshatra or KP sub-lord changes inside that window, with the exact minute at which it flips. If nothing flips, the chart is robust to a half-hour of clock error; if the Moon flips, both frames are shown." },
    { q: "My Moon is on a boundary. Which sign is right?", a: "The one the recorded time computes to — KundliVed never silently picks. Its own reference chart has the Moon minutes from the Virgo–Libra edge at 16:59 IST, and the site shows both frames side by side until the birth time is settled by records." },
  ];
  seoPage("sandhi-calculator/index.html", {
    title: "Sandhi Lagna & Moon Boundary (±30 Min) Checker | KundliVed",
    description: "Is your Lagna or Moon within 1° of a sign edge? KundliVed's Sandhi checker recomputes your chart ±30 minutes around the birth time and shows exactly which points flip sign, nakshatra or sub-lord — with the flip minute printed.",
    path: "/sandhi-calculator",
    crumbs: [["Home", "/"], ["Sandhi Checker", "/sandhi-calculator"]],
    jsonld: [{ ...WA_TOOL, name: "KundliVed — Sandhi Boundary Checker", url: SITE + "/sandhi-calculator" }, faqLd(faq)],
    body: `
    <p class="kicker">Micro-Tool · Birth-Time Sensitivity</p>
    <h1>Sandhi Lagna &amp; Moon Boundary (±30 Min) Checker</h1>
    <p>A sign edge is the most fragile place in a chart. The Lagna moves about 1° in four
    minutes; the Moon crosses a nakshatra boundary in about two hours. If either sits within
    a degree of an edge, a few minutes of clock error — a rounded birth time, a hospital clock
    a little fast — changes the chart's skeleton: houses shift, the Moon's sign (and with it
    the whole Vimshottari dasha sequence) can flip.</p>
    <p>KundliVed builds the check into the result page itself: a <strong>±30-minute
    sensitivity slider</strong> beside the chart previews Lagna, Moon and Sandhi status live
    as you drag, and the BTR (birth-time rectification) helper scans the window marking every
    D1/D9 Lagna, Moon-nakshatra and KP Asc sub-lord change with its exact minute.</p>
    <p><a class="cta" href="/">Check your chart's boundaries — free kundli</a></p>
    <h2>Questions people ask</h2>
    ${faq.map((f) => `<h3>${esc(f.q)}</h3><p>${esc(f.a)}</p>`).join("")}`,
  });
}

/* ---- Vargottama checker ---- */
{
  const faq = [
    { q: "What is Vargottama?", a: "A graha is Vargottama when it occupies the same sign in the birth chart (D1) and the Navamsa (D9). The tradition reads it as the graha's strength being confirmed in depth — the D9 is the chart's inner audit, and a graha that keeps its sign there is traditionally treated as firm and undiminished." },
    { q: "What is Pushkara Navamsa?", a: "Specific navamsa segments in each sign are called Pushkara ('nourishing') navamsas; a graha placed in one is traditionally read as receiving support, whatever its other condition. KundliVed's Shodashvarga matrix marks Pushkara navamsa and Pushkara bhaga placements for every graha across all 16 vargas." },
    { q: "Where do I see it in my chart?", a: "Open your chart and switch to the Shodashvarga matrix in the Yogas & Strengths tab: the D1 and D9 columns sit side by side, Vargottama grahas are the ones whose sign repeats, and Pushkara placements are flagged in the same grid." },
  ];
  seoPage("vargottama-checker/index.html", {
    title: "Vargottama & Pushkara Navamsa Checker | KundliVed",
    description: "Vargottama — the same sign in D1 and D9 — and Pushkara navamsa, explained and checked in your own chart: KundliVed's Shodashvarga matrix shows all 16 vargas side by side with Vargottama and Pushkara placements flagged.",
    path: "/vargottama-checker",
    crumbs: [["Home", "/"], ["Vargottama Checker", "/vargottama-checker"]],
    jsonld: [{ ...WA_TOOL, name: "KundliVed — Vargottama & Pushkara Checker", url: SITE + "/vargottama-checker" }, faqLd(faq)],
    body: `
    <p class="kicker">Micro-Tool · Varga Strength</p>
    <h1>Vargottama &amp; Pushkara Navamsa Checker</h1>
    <p>The Navamsa (D9) divides each sign into nine parts of 3°20′. A graha that lands in the
    <em>same sign</em> in D9 as in the birth chart is <strong>Vargottama</strong> — the
    tradition's shorthand for a graha whose promise survives the deeper chart. Certain
    navamsa segments are additionally <strong>Pushkara</strong> — nourishing portions where
    even an otherwise weak graha is read as supported.</p>
    <p>KundliVed computes all sixteen Shodashvarga charts and prints them as one matrix:
    sixteen columns, one per varga, with Pushkara navamsa and Pushkara bhaga flagged from the
    verified pada table (the table and its sources are printed on the page, including the one
    simplified variant in circulation that the site does <em>not</em> use).</p>
    <p><a class="cta" href="/">Open your Shodashvarga matrix — free kundli</a></p>
    <h2>Questions people ask</h2>
    ${faq.map((f) => `<h3>${esc(f.q)}</h3><p>${esc(f.a)}</p>`).join("")}`,
  });
}

/* ---- Sade Sati 2026–2027 ---- */
{
  const runs = saturnRuns(engine, "2026-01-01", "2027-12-31");
  const phasesFor = (moonSign) => {
    const rel = (satSign) => ((satSign - moonSign) % 12 + 12) % 12 + 1;
    const out = [];
    for (const r of runs) {
      const h = rel(r.sign);
      const label = h === 12 ? "Sade Sati — rising phase (Saturn in the 12th from Moon)"
        : h === 1 ? "Sade Sati — peak phase (Saturn over the Moon)"
        : h === 2 ? "Sade Sati — setting phase (Saturn in the 2nd from Moon)"
        : h === 4 ? "Dhaiya (Kantaka Shani — Saturn in the 4th from Moon)"
        : h === 8 ? "Dhaiya (Ashtama Shani — Saturn in the 8th from Moon)" : null;
      if (label) out.push({ label, ...r });
    }
    return out;
  };
  const signRows = SIGNS.map((s, i) => {
    const ph = phasesFor(i);
    return `<tr><td><a href="/rashifal/monthly/${slugify(s)}">${s}</a></td><td>${ph.length
      ? ph.map((p) => `${esc(p.label.split(" — ")[0])} · Saturn in ${esc(p.signName)} · ${fmtDateLong(p.fromISO)} – ${fmtDateLong(p.toISO)}`).join("<br>")
      : "—"}</td></tr>`;
  }).join("");
  const runText = runs.map((r) => `Saturn is in ${r.signName} from ${fmtDateLong(r.fromISO)} to ${fmtDateLong(r.toISO)}`).join("; ") + ".";
  const faq = [
    { q: "Which signs are in Sade Sati in 2026–2027?", a: `${runText} Count three signs back-to-front from your Moon sign: while Saturn crosses the sign before your Moon sign, your Moon sign itself, and the sign after it, you are in one of Sade Sati's three phases. The table on this page lists every Moon sign's phases with their computed date spans.` },
    { q: "What is Dhaiya?", a: "Dhaiya is Saturn's transit through the 4th sign from your Moon (Kantaka Shani) or the 8th sign (Ashtama Shani) — about two and a half years each, traditionally read as the smaller counterparts of Sade Sati. Both are included in the table." },
    { q: "Does KundliVed predict what will happen in my Sade Sati?", a: "No. The site computes the transit windows exactly and shows the tradition's framing; it makes no event predictions. Your own chart's Sade Sati status — with your lifetime timeline of past and future phases — is in the calculator's Deep Sky section." },
  ];
  seoPage("sade-sati-2026-2027/index.html", {
    title: "Sade Sati & Dhaiya 2026–2027 Calculator — Which Moon Signs, Which Dates | KundliVed",
    description: "Sade Sati and Dhaiya in 2026–2027, computed from Saturn's real transits: Saturn in Pisces, its June 2027 move into Aries and the October 2027 return — with every Moon sign's phase windows and dates in one table.",
    path: "/sade-sati-2026-2027",
    crumbs: [["Home", "/"], ["Sade Sati 2026–2027", "/sade-sati-2026-2027"]],
    jsonld: [{ ...WA_TOOL, name: "KundliVed — Sade Sati 2026–2027", url: SITE + "/sade-sati-2026-2027" }, faqLd(faq)],
    body: `
    <p class="kicker">Transit Windows · 2026–2027</p>
    <h1>Sade Sati &amp; Dhaiya 2026–2027</h1>
    <p>${esc(runText)} Saturn's retrograde loop carries it back into Pisces in autumn 2027 —
    so several Moon signs enter a phase, leave it, and re-enter it inside these two years.
    The table counts from the <strong>Moon sign</strong> (Chandra Rashi), the classical basis:</p>
    <table class="data"><thead><tr><th>Moon sign</th><th>Sade Sati / Dhaiya windows in 2026–2027</th></tr></thead>
    <tbody>${signRows}</tbody></table>
    <p class="muted">Windows are computed by daily sampling of Saturn's sidereal sign at noon UT;
    an ingress date is the first sampled day in the new sign. Your personal status — today's
    phase and your lifetime Sade Sati timeline — is computed in the calculator.</p>
    <p><a class="cta" href="/">Your Sade Sati status &amp; lifetime timeline — free kundli</a></p>
    <h2>Questions people ask</h2>
    ${faq.map((f) => `<h3>${esc(f.q)}</h3><p>${esc(f.a)}</p>`).join("")}`,
  });
}

/* ---- Panchang 2026–2027 hub ---- */
{
  const ecl = eclipsesOfYears(engine, FEST_YEARS);
  const ekadashi = (y) => festByYear[y].filter((e) => e.name.includes("Ekadashi"));
  const purnima = (y) => festByYear[y].filter((e) => e.kind === "vrat" && e.name.endsWith("Purnima"));
  seoPage("panchang-2026-2027/index.html", {
    title: "2026–2027 Ekadashi, Purnima & Eclipse Dates | KundliVed",
    description: "The 2026–2027 panchang hub: every Ekadashi and Purnima date for 2026 and 2027, all nine solar and lunar eclipses of the two years, and links into the full computed festival calendars and city panchanga pages.",
    path: "/panchang-2026-2027",
    crumbs: [["Home", "/"], ["Panchang 2026–2027", "/panchang-2026-2027"]],
    body: `
    <p class="kicker">Year Hub · Panchang</p>
    <h1>2026–2027 Ekadashi, Purnima &amp; Eclipse Dates</h1>
    <p>Two full years of the observances people look up most — every date below is computed by
    KundliVed's own engine for Delhi, India, and each links into the year's complete calendar,
    where the deciding rule is printed beside the date.</p>
    <h2>Eclipses 2026–2027</h2>
    <table class="data"><thead><tr><th>Date</th><th>Eclipse</th><th>Type</th></tr></thead><tbody>
    ${ecl.map((e) => `<tr><td>${fmtDateLong(e.dateISO)}</td><td>${e.kind} eclipse</td><td>${esc(e.type)}</td></tr>`).join("")}
    </tbody></table>
    <p class="muted">Eclipse instants come from the Swiss eclipse search — the same functions
    whose 2024–2031 output the site verified row-for-row against NASA's Five Millennium Canon.
    Whether an eclipse touches <em>your</em> chart is a separate computation — the calculator's
    lifetime eclipse-hit finder checks every eclipse of your lifetime against your natal points.</p>
    ${FEST_YEARS.map((y) => `
    <h2>${y} — Ekadashi &amp; Purnima</h2>
    <p><strong>Ekadashi (${ekadashi(y).length}):</strong> ${ekadashi(y).map((e) => fmtDateLong(e.dateISO)).join(" · ")}</p>
    <p><strong>Purnima (${purnima(y).length}):</strong> ${purnima(y).map((e) => fmtDateLong(e.dateISO)).join(" · ")}</p>
    <p><a href="/calendar/${y}">Full ${y} festival &amp; vrat calendar</a> ·
    <a href="/calendar/${y}/ekadashi">Ekadashi dates ${y} with rules</a> ·
    <a href="/calendar/${y}/purnima">Purnima dates ${y} with rules</a></p>`).join("")}
    <p><a class="cta" href="/panchang">Today's panchang for your city</a></p>`,
  });
}

/* ---- Rahu Kaal today ---- */
{
  const fmtT = (h) => `${String(Math.floor(h)).padStart(2, "0")}:${String(Math.round((h - Math.floor(h)) * 60) % 60).padStart(2, "0")}`;
  const rows = CITY40.map((city) => {
    const full = computeDayFull(engine, city, GY, GM, GD);
    const dayChog = full.choghadiyaDay.map((c) => `${c.name} ${c.start}`).join(" · ");
    const monthHref = GEN_CITIES.some((c) => c.slug === city.slug) ? `/panchanga/${city.slug}/` : `/panchang-today/${city.slug}/`;
    return `<tr><td><a href="/rahu-kaal-today/${city.slug}/">${esc(city.name)}</a></td><td>${esc(full.rahuKaal)}</td><td>${esc(full.yamaganda || "—")}</td><td>${esc(dayChog)}</td><td><a href="${monthHref}">Full panchanga</a></td></tr>`;
  }).join("");
  const hubFaqRahu = [
    { q: "Are Rahu Kaal times the same across India?", a: "No. Rahu Kaal is one eighth of the local daylight, so every city has its own segment. This hub lists 40 cities separately instead of printing one 'India' time." },
    { q: "How often is this page updated?", a: "Every morning. The generator recomputes all 40 cities from the same engine the KundliVed app runs, and the new date's values are published in the HTML itself — no JavaScript is needed to read them." },
    { q: "Which sunrise convention is used?", a: "The PyJHora convention: centre of the Sun's disc, no refraction, printed on every page. Apparent-sunrise panchangas differ by a few minutes." },
    { q: "Where can I see the full arithmetic for my city?", a: "Open your city's own Rahu Kaal page from the table: it shows the daylight division, the weekday segment number, Yamaganda and Gulika, and a Show Math & Source section." },
  ];
  seoPage("rahu-kaal-today/index.html", {
    title: `Rahu Kaal Today — All 40 Cities (${GD} ${MONTHS_LONG[GM - 1].slice(0, 3)} ${GY})`,
    description: `Today's Rahu Kaal and Yamaganda for 40 Indian cities, with each city's full segment arithmetic and daytime Choghadiya sequence — refreshed daily.`,
    path: "/rahu-kaal-today",
    crumbs: [["Home", "/"], ["Rahu Kaal Today", "/rahu-kaal-today"]],
    jsonld: [{ ...WA_TOOL, name: "KundliVed — Rahu Kaal Today", url: SITE + "/rahu-kaal-today/" }, faqLd(hubFaqRahu)],
    body: `
    <p class="kicker">Daily · Refreshed by the pipeline</p>
    <h1>Today's Rahu Kaal, Yamaganda &amp; Choghadiya — ${fmtDateLong(GEN_DATE)}</h1>
    <p>Rahu Kaal and Yamaganda are weekday segments of the daylight hours, so they differ by
    city and by date — there is no single "India time" for them. This page is regenerated
    daily from the same computation as each city's full panchanga page. Open a city for its
    own Rahu Kaal page — the segment arithmetic for that city, shown in full.</p>
    <table class="data"><thead><tr><th>City</th><th>Rahu Kaal</th><th>Yamaganda</th><th>Day Choghadiya (start times)</th><th></th></tr></thead>
    <tbody>${rows}</tbody></table>
    <h2>Questions people ask</h2>
    ${hubFaqRahu.map((f) => `<h3>${esc(f.q)}</h3><p>${esc(f.a)}</p>`).join("")}
    <p><a class="cta" href="/panchang">Full panchanga for your city</a></p>`,
  });
}

/* ---- Yoga pages + hub ---- */
{
  const yogasData = JSON.parse(fs.readFileSync(path.join(SITE_DIR, "yogas.json"), "utf8"));
  const byId = Object.fromEntries(yogasData.rules.map((r) => [r.id, r]));
  const yogaPage = (slug, title, h1, rules, extra = "") => {
    const faq = rules.map((r) => ({
      q: `What is the classical condition for ${r.name}?`,
      a: `${r.conditionText} (Source: ${r.source})`,
    }));
    seoPage(`yogas/${slug}/index.html`, {
      title: `${title} | KundliVed`,
      description: `${h1}: the Brihat Parashara Hora Shastra rule exactly as KundliVed's auditable evaluator checks it — ${rules.map((r) => r.conditionText).join(" ")} With a one-click check against your own chart.`,
      path: `/yogas/${slug}`,
      crumbs: [["Home", "/"], ["Yogas", "/yogas/"], [h1, `/yogas/${slug}`]],
      jsonld: [
        { "@type": "Article", headline: h1, description: rules.map((r) => r.conditionText).join(" "), author: { "@type": "Organization", name: "KundliVed" } },
        faqLd(faq),
      ],
      body: `
      <p class="kicker">Classical Yoga · BPHS</p>
      <h1>${esc(h1)}</h1>
      ${extra}
      ${rules.map((r) => `
      <h2>${esc(r.name)} — the rule</h2>
      <p>${esc(r.conditionText)}</p>
      <p class="muted">Source: ${esc(r.source)}</p>
      ${r.cancellationText ? `<h3>Cancellation (bhanga)</h3><p>${esc(r.cancellationText)}</p>` : ""}
      ${r.flags?.excludeCombustOrDebilitated ? `<h3>Declared cancellation flag</h3><p>This rule carries the evaluator flag <em>excludeCombustOrDebilitated</em>: if ${esc(r.flags.excludeCombustOrDebilitated.join(" or "))} is combust or debilitated, the yoga is displayed as formed-but-cancelled rather than standing — the flag and its outcome are printed on the chart's yoga card.</p>` : ""}`).join("")}
      <p>KundliVed does not ask you to trust a label: in your chart, every yoga card expands
      to show this rule text, the exact chart facts that satisfied (or failed) it, and the
      classical source.</p>
      <p><a class="cta" href="/">Check in Your Chart — free kundli</a></p>`,
    });
  };
  yogaPage("gajakesari-yoga", "Gajakesari Yoga — BPHS Rule & Cancellation", "Gajakesari Yoga", [byId.gajakesari],
    `<p>Gajakesari — "elephant and lion" — is the best-known of the Moon-based yogas: Jupiter
    angular to the Moon. Its fame makes it the most over-claimed yoga in popular astrology,
    which is exactly why KundliVed prints the rule, the flag and the chart facts together.</p>`);
  yogaPage("kemadruma-bhanga", "Kemadruma Yoga & Its Bhanga — BPHS Rule and Cancellations", "Kemadruma Yoga & Bhanga", [byId.kemadruma],
    `<p>Kemadruma forms when the Moon stands alone — no graha in the sign it occupies or
    either neighbour. Classical texts attach heavy readings to it, and just as classically,
    they attach a list of cancellations (bhanga) that dissolve it. On KundliVed the
    cancellation is evaluated first-class: a cancelled Kemadruma is shown as
    "formed but cancelled", with the cancelling fact named.</p>`);
  yogaPage("budhaditya-yoga", "Budhaditya Yoga — BPHS Rule (Sun–Mercury Conjunction)", "Budhaditya Yoga", [byId.budhaditya],
    `<p>Budhaditya is the simplest of the named yogas — the Sun and Mercury in one sign — and
    one of the commonest, since Mercury never strays far from the Sun. KundliVed reports it
    factually, with the same rule-and-facts card as every other yoga, and lets the chart's
    other data carry the interpretation.</p>`);
  const pm = yogasData.rules.filter((r) => r.family === "Pancha Mahapurusha");
  yogaPage("pancha-mahapurusha", "Pancha Mahapurusha Yogas — Ruchaka, Bhadra, Hamsa, Malavya, Shasha", "Pancha Mahapurusha Yogas", pm,
    `<p>The five "great person" yogas: Mars, Mercury, Jupiter, Venus or Saturn in a kendra
    from the Lagna, in its own or exaltation sign. Each has its own name and its own card in
    the chart — the five rules are printed in full below.</p>`);
  seoPage("yogas/index.html", {
    title: "Classical Yogas — Auditable BPHS Rules | KundliVed",
    description: "KundliVed's yoga library: every yoga the evaluator checks, with the BPHS rule printed as data — Pancha Mahapurusha, Gajakesari, Kemadruma with its bhanga, Budhaditya, Amala, Vesi, Vosi, Ubhayachara and Chandra-Mangala.",
    path: "/yogas/",
    crumbs: [["Home", "/"], ["Yogas", "/yogas/"]],
    body: `
    <p class="kicker">Classical Yogas</p>
    <h1>Yogas, with the rule printed</h1>
    <p>Every yoga on KundliVed is a rule in the open <a href="/yogas.json">yogas.json</a> data
    file: the condition text, the classical source, and the cancellation where one exists.
    The chart's yoga cards show the rule beside the facts of your chart that met it.</p>
    <ul class="tight">
      <li><a href="/yogas/pancha-mahapurusha">Pancha Mahapurusha Yogas</a> — Ruchaka, Bhadra, Hamsa, Malavya, Shasha</li>
      <li><a href="/yogas/gajakesari-yoga">Gajakesari Yoga</a> — Jupiter in a kendra from the Moon, with its declared cancellation flag</li>
      <li><a href="/yogas/kemadruma-bhanga">Kemadruma Yoga &amp; Bhanga</a> — the Moon alone, and the cancellations that dissolve it</li>
      <li><a href="/yogas/budhaditya-yoga">Budhaditya Yoga</a> — Sun and Mercury in one sign</li>
    </ul>
    <p class="muted">Also evaluated in the calculator: ${yogasData.rules.filter((r) => !["ruchaka", "bhadra", "hamsa", "malavya", "shasha", "gajakesari", "kemadruma", "budhaditya"].includes(r.id)).map((r) => esc(r.name)).join(", ")}.
    One honest exception: the Dhana lord-combinations are pairwise lordship logic that this
    declarative rule format cannot express, so they stay in the calculator's legacy list,
    clearly separated — the limit is printed rather than papered over.</p>
    <p><a class="cta" href="/">See your chart's yoga cards</a></p>`,
  });
}

/* ---- Landing pages: /kundli-matching, /free-kundli ---- */
{
  const faqM = [
    { q: "How does Gun Milan scoring work?", a: "Ashta Koota compares the two Moon nakshatras across eight kootas — Varna (1), Vashya (2), Tara (3), Yoni (4), Graha Maitri (5), Gana (6), Bhakoota (7) and Nadi (8) — for a maximum of 36 points. KundliVed prints every koota's score with its meaning, and flags the classical Nadi and Bhakoota cancellations with their reasons." },
    { q: "Is a low Gun Milan score a verdict?", a: "No — and the page says so. The score is one classical layer; KundliVed shows it beside Mangal Dosha with cancellations, D9 synastry and dasha timing so the comparison is a set of facts, not a single number's judgement." },
    { q: "Are the two birth charts stored?", a: "No. Both charts are computed in your browser; nothing is uploaded or kept." },
  ];
  seoPage("kundli-matching/index.html", {
    title: "Kundli Matching — Free Gun Milan (36 Points) & Synastry | KundliVed",
    description: "Free kundli matching with the full working shown: Ashta Koota Gun Milan scored koota by koota to 36 points, Mangal Dosha with cancellations, Navamsa (D9) synastry and dasha-sandhi overlap — computed in your browser — nothing stored on any server.",
    path: "/kundli-matching",
    crumbs: [["Home", "/"], ["Kundli Matching", "/kundli-matching"]],
    jsonld: [{ ...WA_TOOL, name: "KundliVed — Kundli Matching", url: SITE + "/kundli-matching" }, faqLd(faqM)],
    body: `
    <p class="kicker">Compatibility</p>
    <h1>Kundli Matching — Gun Milan with Its Working Shown</h1>
    <p>Enter two birth details and KundliVed computes both charts on your device, then lays
    the comparison out in layers: the <strong>Ashta Koota</strong> score (36 points, every
    koota explained, Nadi/Bhakoota cancellations flagged with reasons), <strong>Mangal
    Dosha</strong> for both charts with the classical cancellations, <strong>D9 synastry</strong>
    tables, and the <strong>dasha-sandhi overlap</strong> windows where both partners change
    period within 30 days.</p>
    <p>Every number carries its rule with it — the same transparency standard as the birth
    chart itself: ayanamsa printed, conventions stated, no stored data, no sign-up.</p>
    <p><a class="cta" href="/#matching">Match two kundlis — free</a></p>
    <h2>Questions people ask</h2>
    ${faqM.map((f) => `<h3>${esc(f.q)}</h3><p>${esc(f.a)}</p>`).join("")}`,
  });
  const faqF = [
    { q: "Is the kundli really free?", a: "Yes — the full chart with all sixteen vargas, seven dasha systems, Shadbala, Ashtakavarga, KP sub-lords and the Deep Sky engines. No sign-up, no paywall, no stored data; the code is open source (AGPL-3.0)." },
    { q: "What does the calculator compute?", a: "The birth chart in three styles, D2–D60 varga charts with the Shodashvarga matrix, Bhava Chalit, Vimshottari and six other dasha systems, Shadbala and Ashtakavarga with prastara, Jaimini karakas, KP (sub-lords, ruling planets, significators, the 249 table), auditable yogas, gochara overlays, astrocartography, and a Chart Receipt printing the ayanamsa, conventions and engine versions behind the numbers." },
    { q: "Why do KundliVed's numbers sometimes differ from other sites?", a: "Conventions: the ayanamsa variant, mean vs true node, and the sunrise rule differ between sites by up to ~1.5°. KundliVed prints its choices on the chart and verifies them against a published 103-chart benchmark — see the Method page." },
  ];
  seoPage("free-kundli/index.html", {
    title: "Free Kundli — Full Vedic Birth Chart, Nothing Stored | KundliVed",
    description: "A free kundli with the complete computation: all 16 vargas, 7 dasha systems, Shadbala, KP sub-lords, auditable yogas and a printed Chart Receipt — calculated in your browser by the Swiss Ephemeris, verified against a 103-chart benchmark.",
    path: "/free-kundli",
    crumbs: [["Home", "/"], ["Free Kundli", "/free-kundli"]],
    jsonld: [{ ...WA_TOOL, name: "KundliVed — Free Kundli", url: SITE + "/free-kundli" }, faqLd(faqF)],
    body: `
    <p class="kicker">Birth Chart</p>
    <h1>Free Kundli — the Full Chart, with Its Receipt</h1>
    <p>Most free kundli pages give you a chart and ask you to trust it. KundliVed gives you
    the chart <em>and</em> the receipt: the ayanamsa value to the arc-second, the node
    convention, the house system, the ephemeris basis (Swiss Ephemeris, JPL DE431) and the
    Julian Day — printed on the result, beside a benchmark-verified engine.</p>
    <p>Inside: three chart styles, the ±30-minute Sandhi sensitivity slider, tap-to-inspect
    grahas with Drishti lines, the Dasha Tree with Jump-to-Date, the Three Lenses reading in
    plain words, and Deep Sky — gochar trigger dates, lifetime eclipse hits, the 43-mode
    ayanamsa explorer and your Sade Sati timeline.</p>
    <p><a class="cta" href="/">Make your free kundli</a></p>
    <h2>Questions people ask</h2>
    ${faqF.map((f) => `<h3>${esc(f.q)}</h3><p>${esc(f.a)}</p>`).join("")}`,
  });
}

/* ------------------------------------------------------------------ */
/* 6c. Phase B Pack 2: per-event muhurta finder pages.                */
/*                                                                    */
/* Only the events the app scanner already declares a rule-set for    */
/* (js/muhurta-scan.js MUHURTA_PRESETS: marriage, business, travel,   */
/* study). Griha pravesh, vehicle purchase and namkaran have NO       */
/* declared scanner rule-set, so they get no page — the hub says so.  */
/* Windows are computed by the scanner itself in chart-free mode:     */
/* the personal filters (Tara Bala, Chandra Bala) need a birth Moon   */
/* and are NOT applied; every page prints that disclosure and the     */
/* full rule-set. Filter windows only — never a best-day verdict.     */
/* ------------------------------------------------------------------ */
{
  const fmtT = (h) => `${String(Math.floor(h)).padStart(2, "0")}:${String(Math.round((h - Math.floor(h)) * 60) % 60).padStart(2, "0")}`;
  const EVENTS = [
    { activity: "marriage", slug: "marriage", en: "Marriage (Vivah)", hi: "विवाह" },
    { activity: "business", slug: "business-start", en: "Business start", hi: "व्यापार / नया कार्य" },
    { activity: "travel", slug: "travel", en: "Travel (Yatra)", hi: "यात्रा" },
    { activity: "study", slug: "study", en: "Study & exams", hi: "अध्ययन / परीक्षा" },
  ];
  const honestyEN = (label) => `<p>These are <strong>filter windows only</strong>. No day on this page is ranked, and no day is called "best" — KundliVed's scanner filters days by a declared rule-set; it does not issue verdicts. The personal filters in the rule-set — <strong>Tara Bala and Chandra Bala</strong> — are computed from a birth Moon, which a public page does not have, so they are <strong>not applied here</strong>. A day listed here can still fail your personal scan. To apply every filter, run the same scan in the app with your own chart.</p>`;
  const honestyHI = (label) => `<p>ये <strong>केवल फ़िल्टर अवधियाँ</strong> हैं। इस पृष्ठ पर कोई दिन क्रमबद्ध नहीं है, और कोई दिन "सर्वश्रेष्ठ" नहीं कहा गया — KundliVed का स्कैनर घोषित नियम-समूह से दिन छाँटता है; वह निर्णय नहीं देता। नियम-समूह के व्यक्तिगत फ़िल्टर — <strong>तारा बल और चन्द्र बल</strong> — जन्म चंद्र से गिने जाते हैं, जो सार्वजनिक पृष्ठ के पास नहीं होता, इसलिए वे <strong>यहाँ लागू नहीं हुए</strong>। यहाँ सूचीबद्ध दिन भी आपके व्यक्तिगत स्कैन में असफल हो सकता है। हर फ़िल्टर लागू करने के लिए अपनी कुंडली के साथ ऐप में यही स्कैन चलाएँ।</p>`;
  for (const ev of EVENTS) {
    const preset = MUHURTA_PRESETS[ev.activity];
    const scans = MUHURTA_CITIES.map((city) => ({ city, res: computeMuhurta(engine, ev.activity, city, GEN_DATE, 90) }));
    const applied = preset.dayFilters.filter((f) => f !== "tara" && f !== "chandra");
    const faq = [
      { q: `Are these the best days for ${ev.en.toLowerCase()}?`, a: `No. This page lists filter windows: the days in the next 90 days that pass the chart-independent parts of KundliVed's declared ${ev.en.toLowerCase()} rule-set. No day is ranked or called best, and the personal filters (Tara Bala, Chandra Bala) are applied only in the in-app scan with your own birth chart.` },
      { q: `Why can the in-app scan disagree with this page?`, a: `The app scan adds your birth Moon: Tara Bala (the day's nakshatra counted from your birth nakshatra) and Chandra Bala (the Moon's house from your birth Moon sign). Those two filters are personal, so a static page cannot apply them — it says so on the page, next to the windows.` },
      { q: `Which sunrise convention do these windows use?`, a: `The PyJHora convention — centre of the Sun's disc, no refraction — the same convention the KundliVed app uses by default. Printed panchangas that use apparent sunrise differ by a few minutes; the app's Daily view offers both conventions.` },
    ];
    const citySections = scans.map(({ city, res }) => {
      const passing = res.days.filter((r) => r.pass);
      const rows = passing.map((r) => `<tr><td>${fmtDateLong(r.dateISO)}</td><td>${r.windows.map((w) => `${esc(w.name)} ${fmtT(w.start)}–${fmtT(w.end)}`).join(" · ")}</td></tr>`).join("");
      const data = JSON.stringify({ city: city.name, from: GEN_DATE, days: res.days.map((r) => ({ dateISO: r.dateISO, pass: r.pass, windows: r.windows })) });
      return `<h2>${esc(city.name)}</h2>
      <p>${passing.length} of 90 days pass the chart-independent filters for ${esc(city.name)}.</p>
      ${passing.length ? `<table class="data"><thead><tr><th>Date</th><th>Windows (daytime Choghadiya)</th></tr></thead><tbody>${rows}</tbody></table>` : `<p>No day in this span passes.</p>`}
      <script type="application/json" data-muhurta-city="${esc(city.name)}">${data}</script>`;
    }).join("\n");
    page(`muhurta/${ev.slug}/index.html`, {
      title: `${ev.en} Muhurta — Next 90 Days of Filter Windows | KundliVed`,
      description: `${ev.en} muhurta filter windows for the next 90 days in Delhi, Mumbai, Chennai, Kolkata and Bengaluru — computed by KundliVed's declared scanner rule-set, printed in full. Filter windows only, never a best-day verdict.`,
      path: `/muhurta/${ev.slug}`,
      crumbs: [["Home", "/"], ["Muhurta", "/muhurta/"], [ev.en, `/muhurta/${ev.slug}`]],
      jsonld: [{ ...WA_TOOL, name: `KundliVed — ${ev.en} Muhurta Windows`, url: SITE + `/muhurta/${ev.slug}` }, faqLd(faq)],
      body: `
      <p class="kicker">Muhurta · Filter windows · Refreshed by the pipeline</p>
      <h1>${esc(ev.en)} muhurta — filter windows for the next 90 days</h1>
      <p>From ${fmtDateLong(GEN_DATE)}, for Delhi, Mumbai, Chennai, Kolkata and Bengaluru.
      Every window below is computed by the same scanner code the KundliVed app runs
      (site/js/muhurta-scan.js) — a generated page can never disagree with the app.</p>
      ${honestyEN(ev.en)}
      <p lang="hi">${honestyHI(ev.en)}</p>
      <h2>The rule-set, printed in full</h2>
      <p>${esc(preset.definition)}</p>
      <p>Day filters applied on this page: ${applied.length ? applied.join(", ") : "none"} (the personal filters — tara, chandra — are declared in the rule-set but not applied here, for the reason above). A day passes when at least one good daytime Choghadiya segment${preset.segmentNames ? ` named ${preset.segmentNames.join(", ")}` : ""} remains after removing any overlap with Rahu Kaal and Bhadra. Sunrise convention: PyJHora disc-centre, no refraction.</p>
      <p><a class="cta" href="/?muhurta=${ev.activity}#daily">Run this scan with your own chart — Tara &amp; Chandra Bala applied</a></p>
      ${citySections}
      <h2>Questions people ask</h2>
      ${faq.map((f) => `<h3>${esc(f.q)}</h3><p>${esc(f.a)}</p>`).join("")}
      <p><a href="/muhurta">All muhurta finder pages</a></p>`,
    });
  }
  page("muhurta/index.html", {
    title: "Muhurta Finder — Filter Windows by Event | KundliVed",
    description: "Per-event muhurta filter windows — marriage, business start, travel, study — computed by KundliVed's declared scanner rule-sets for the next 90 days in five cities. Filter windows only, never a best-day verdict.",
    path: "/muhurta",
    crumbs: [["Home", "/"], ["Muhurta", "/muhurta/"]],
    jsonld: [{ ...WA_TOOL, name: "KundliVed — Muhurta Finder", url: SITE + "/muhurta" }],
    body: `
    <p class="kicker">Muhurta · Filter windows</p>
    <h1>Muhurta finder — filter windows by event</h1>
    <p>One page per event the KundliVed scanner declares a rule-set for. Each page prints
    its rule-set in full and the next 90 days of filter windows for five cities, computed by
    the scanner itself. The personal filters (Tara Bala, Chandra Bala) are applied only in
    the app, with your own chart — the pages say so, every time.</p>
    <ul class="tight">${EVENTS.map((ev) => `<li><a href="/muhurta/${ev.slug}">${esc(ev.en)} muhurta windows</a> · <span lang="hi">${esc(ev.hi)}</span></li>`).join("")}</ul>
    <p><strong>Not here, honestly:</strong> griha pravesh (house warming), vehicle purchase
    and namkaran (naming) have no declared rule-set in the scanner, so they have no finder
    page. KundliVed does not publish windows it cannot trace to a declared, checkable
    rule-set; if a verified rule-set is added to the scanner, the page follows.</p>
    <p lang="hi"><strong>ईमानदारी से अनुपस्थित:</strong> गृह प्रवेश, वाहन क्रय और नामकरण के लिए स्कैनर में कोई घोषित नियम-समूह नहीं है, इसलिए उनका फ़ाइंडर पृष्ठ नहीं है।</p>
    <p><a class="cta" href="/#daily">Open the live Muhurta scanner</a></p>`,
  });
}

/* ------------------------------------------------------------------ */
/* 6d. Combined round: daily landing families (Rahu Kaal / Choghadiya */
/* / Panchang Today × 40 cities), Tara Bala + no-signup landings,     */
/* and the trust pages (About / Privacy / Contact / Press).           */
/*                                                                    */
/* Every time on these pages is PRE-RENDERED into the HTML by this    */
/* generator from the site's own engine (computeDayFull) and the      */
/* daily workflow refreshes them. Body text is assembled from         */
/* rotating sentence variants seeded per city, with the city's own    */
/* computed values woven in — verify-combined proves no two city      */
/* pages in a family share identical body text. No astrological       */
/* claims are invented: timings are arithmetic, and traditional       */
/* labels are attributed to the tradition.                            */
/* ------------------------------------------------------------------ */
{
  const dateShort = `${GD} ${MONTHS_LONG[GM - 1].slice(0, 3)} ${GY}`;
  const dateLong = fmtDateLong(GEN_DATE);
  const varaName = computeDay(engine, DELHI, GY, GM, GD).vara;
  const pick = (seed, arr) => arr[Math.abs(seed) % arr.length];
  const citySeed = (city) => [...city.slug].reduce((a, c) => a + c.charCodeAt(0), 0) + GD;
  const monthHref = (city) => GEN_CITIES.some((c) => c.slug === city.slug)
    ? `/panchanga/${city.slug}/` : `/panchang-today/${city.slug}/`;
  const fmtHM = (h) => {
    const hh = Math.floor(h), mm = Math.round((h - hh) * 60);
    return mm === 60 ? `${hh + 1}h 00m` : `${hh}h ${String(mm).padStart(2, "0")}m`;
  };
  const full40 = CITY40.map((city) => ({ city, full: computeDayFull(engine, city, GY, GM, GD) }));

  /* ---- Rahu Kaal city pages ---- */
  for (const { city, full } of full40) {
    const segDur = full.dayLengthH ? Math.round((full.dayLengthH / 8) * 60) : null;
    const rkStartH = Number(full.rahuKaal.slice(0, 2)) + Number(full.rahuKaal.slice(3, 5)) / 60;
    const srH = Number(full.sunrise.slice(0, 2)) + Number(full.sunrise.slice(3, 5)) / 60;
    const segIndex = full.dayLengthH ? Math.round((rkStartH - srH) / (full.dayLengthH / 8)) + 1 : "—";
    const intro = pick(citySeed(city), [
      `Rahu Kaal is the one segment of every weekday that the muhurta tradition sets aside: no new undertaking is begun in it, while work already in progress simply continues. It is not a property of the clock — it is a fraction of the daylight, so it moves with the sunrise. In ${city.name} on ${dateLong}, sunrise is at ${full.sunrise} and sunset at ${full.sunset}, and the Rahu Kaal segment falls at ${full.rahuKaal}.`,
      `Every day of the week carries one Rahu Kaal — a stretch of daylight the classical muhurta texts reserve, during which new beginnings are traditionally postponed. Because it is measured from sunrise rather than from midnight, its clock time changes from city to city and from day to day. For ${city.name} on ${dateLong} it runs from ${full.rahuKaal.split(" – ")[0]} to ${full.rahuKaal.split(" – ")[1]}, between a sunrise at ${full.sunrise} and a sunset at ${full.sunset}.`,
      `If you plan your day by the panchanga in ${city.name}, the timing to note on ${dateLong} is Rahu Kaal: ${full.rahuKaal}. The tradition treats this as the day's one reserved segment — fresh starts wait, ongoing work does not stop. Its position is fixed by the weekday and by the local sunrise, which in ${city.name} today is ${full.sunrise} (sunset ${full.sunset}).`,
    ]);
    const method = pick(citySeed(city) + 3, [
      `The arithmetic is simple and is printed in full. The daylight — sunrise to sunset — is divided into eight equal parts. On a ${varaName}, Rahu takes the ${segIndex === 1 ? "1st" : segIndex === 2 ? "2nd" : segIndex === 3 ? "3rd" : segIndex + "th"} of those eight parts, following the weekday order the tradition assigns (Monday the 2nd, Saturday the 3rd, Friday the 4th, Wednesday the 5th, Thursday the 6th, Tuesday the 7th, Sunday the 8th, counting from sunrise). With ${fmtHM(full.dayLengthH)} of daylight in ${city.name} today, each part lasts about ${segDur} minutes, which is what places Rahu Kaal at ${full.rahuKaal}. KundliVed takes sunrise at the centre of the Sun's disc with no refraction — the PyJHora convention — so a printed panchanga using apparent sunrise can differ by a few minutes.`,
      `How the window is found: take the hours between sunrise (${full.sunrise}) and sunset (${full.sunset}) in ${city.name} — today ${fmtHM(full.dayLengthH)} — and cut them into eight equal segments of roughly ${segDur} minutes. Each weekday owns one segment by a fixed classical order; ${varaName}'s segment is number ${segIndex}. That segment is Rahu Kaal, ${full.rahuKaal}. Nothing else enters the calculation — no birth data, no personal chart — which is why the same weekday gives a different clock time in every city whose sunrise differs. KundliVed's sunrise follows the PyJHora convention (centre of the disc, no refraction); apparent-sunrise panchangas differ by a few minutes.`,
    ]);
    const local = pick(citySeed(city) + 7, [
      `${city.name} (${city.lat.toFixed(2)}° N, ${city.lon.toFixed(2)}° E, ${city.state}) keeps the same weekday rhythm as the rest of India, but its own sunrise. The Moon's panchanga limbs here today are ${full.tithi} tithi and ${full.nakshatra.name} nakshatra (pada ${full.nakshatra.pada}), with ${full.yoga} yoga and ${full.karana} karana at sunrise. The day's other two reserved windows are Yamaganda, ${full.yamaganda}, and Gulika Kaal, ${full.gulika} — the same eighth-part arithmetic applied at their own weekday offsets.`,
      `The same eighth-part division also yields ${city.name}'s Yamaganda (${full.yamaganda}) and Gulika Kaal (${full.gulika}) for ${dateLong}. At sunrise here the panchanga reads ${full.tithi} tithi, ${full.nakshatra.name} nakshatra pada ${full.nakshatra.pada}, ${full.yoga} yoga and ${full.karana} karana, with the Moon in ${full.moonSign}. Those limbs are shared across India at a given moment; the clock times are not — they belong to ${city.name}'s horizon at ${city.lat.toFixed(2)}° N, ${city.lon.toFixed(2)}° E.`,
    ]);
    const faq = [
      { q: `What is Rahu Kaal in ${city.name} today?`, a: `Today, ${dateLong}, Rahu Kaal in ${city.name} is ${full.rahuKaal} (IST). It is the ${segIndex === 1 ? "1st" : segIndex === 2 ? "2nd" : segIndex === 3 ? "3rd" : segIndex + "th"} of the eight equal segments of the daylight between sunrise ${full.sunrise} and sunset ${full.sunset}.` },
      { q: `Why is Rahu Kaal different in ${city.name} and ${city.slug === "delhi" ? "Mumbai" : "Delhi"}?`, a: `Because it is a fraction of the local daylight, not a fixed clock interval. ${city.name}'s sunrise today is ${full.sunrise}; a city whose sunrise falls a few minutes earlier or later shifts every one of its eight segments by the same amount, so the Rahu segment lands at a different clock time.` },
      { q: `How is Rahu Kaal calculated?`, a: `Divide the time from sunrise to sunset into eight equal parts and take the part assigned to the weekday — Monday the 2nd, Saturday the 3rd, Friday the 4th, Wednesday the 5th, Thursday the 6th, Tuesday the 7th, Sunday the 8th. KundliVed prints this working on the page (Show Math & Source) and uses the PyJHora sunrise convention.` },
      { q: `What should not be done during Rahu Kaal?`, a: `The muhurta tradition reserves the segment: new ventures, signings and journeys are traditionally not begun inside it. That is the tradition's guidance, stated for study; work already under way is not interrupted, and KundliVed makes no claim about outcomes either way.` },
    ];
    seoPage(`rahu-kaal-today/${city.slug}/index.html`, {
      title: `Rahu Kaal Today in ${city.name} — ${dateShort}`,
      description: `Rahu Kaal in ${city.name} today is ${full.rahuKaal} — sunrise ${full.sunrise}, sunset ${full.sunset}. Yamaganda, Gulika and the full segment arithmetic, daily.`,
      path: `/rahu-kaal-today/${city.slug}`,
      crumbs: [["Home", "/"], ["Rahu Kaal Today", "/rahu-kaal-today/"], [city.name, `/rahu-kaal-today/${city.slug}/`]],
      jsonld: [{ ...WA_TOOL, name: `KundliVed — Rahu Kaal in ${city.name}`, url: SITE + `/rahu-kaal-today/${city.slug}/` }, faqLd(faq)],
      related: [
        [`Choghadiya today in ${city.name}`, `/choghadiya-today/${city.slug}/`, "All sixteen day and night segments with their start and end times."],
        [`Panchang today in ${city.name}`, `/panchang-today/${city.slug}/`, "Tithi, nakshatra, yoga, karana and the full Hora table for today."],
        ["What is Rahu Kaal? — the guide", "/guides/what-is-rahu-kaal", "The weekday order, the eighth-part rule and where the convention comes from."],
        ["Daily Panchanga & Muhurta", "/panchang/", "The live Daily view — any city, any date, with Tara Bala against your own chart."],
      ],
      body: `
    <p class="kicker">Rahu Kaal · ${esc(city.state)} · Refreshed daily</p>
    <h1>Rahu Kaal Today in ${esc(city.name)} — ${dateLong}</h1>
    <div class="facts">
      <div class="fact"><div class="k">Rahu Kaal</div><div class="v">${esc(full.rahuKaal)}</div></div>
      <div class="fact"><div class="k">Sunrise</div><div class="v">${esc(full.sunrise)}</div></div>
      <div class="fact"><div class="k">Sunset</div><div class="v">${esc(full.sunset)}</div></div>
      <div class="fact"><div class="k">Weekday</div><div class="v">${esc(full.vara)}</div></div>
      <div class="fact"><div class="k">Yamaganda</div><div class="v">${esc(full.yamaganda || "—")}</div></div>
      <div class="fact"><div class="k">Gulika Kaal</div><div class="v">${esc(full.gulika || "—")}</div></div>
    </div>
    <p>${intro}</p>
    <p>${method}</p>
    <p>${local}</p>
    <details><summary>Show Math &amp; Source</summary>
    <p>Daylight ${full.sunrise} → ${full.sunset} = ${fmtHM(full.dayLengthH)}; one segment = daylight ÷ 8 ≈ ${segDur} minutes; ${esc(full.vara)} takes segment ${segIndex}; Rahu Kaal = sunrise + ${segIndex - 1} segment${segIndex - 1 === 1 ? "" : "s"} → ${esc(full.rahuKaal)}. Sunrise: Swiss Ephemeris rise computation, centre of disc, no refraction (PyJHora convention). The weekday segment order is the classical trikalam table used by PyJHora (jhora/const.py), the same table the KundliVed app runs.</p>
    </details>
    <p><a class="cta" href="/#daily">Open the live Daily Panchanga for ${esc(city.name)}</a></p>
    <h2>Questions people ask</h2>
    ${faq.map((f) => `<h3>${esc(f.q)}</h3><p>${esc(f.a)}</p>`).join("")}
    <p class="muted">All 40 cities: <a href="/rahu-kaal-today/">Rahu Kaal today by city</a> ·
    This city all month: <a href="${monthHref(city)}">${esc(city.name)} panchanga</a>.</p>`,
    });
  }

  /* ---- Choghadiya city pages ---- */
  for (const { city, full } of full40) {
    const daySegMin = full.dayLengthH ? Math.round((full.dayLengthH / 8) * 60) : null;
    const goodDay = full.choghadiyaDay.filter((c) => c.good);
    const first = full.choghadiyaDay[0];
    const intro = pick(citySeed(city) + 1, [
      `Choghadiya divides the day and the night into eight segments each, named in a fixed rotation that starts from the weekday. The tradition reads some names as favoured for beginning work — Amrit, Shubha, Labha and Chara — and others as better avoided for new starts: Rog, Kaal and Udveg. In ${city.name} on ${dateLong}, the day's first segment is ${first.name}, running from sunrise at ${full.sunrise} to ${first.end}, and each daytime segment lasts about ${daySegMin} minutes.`,
      `A choghadiya is one eighth of the daylight — and, separately, one eighth of the night. The sequence of names is set by the weekday, so ${varaName}'s table is not Monday's. Today in ${city.name} the daylight (${full.sunrise} to ${full.sunset}) is cut into segments of about ${daySegMin} minutes, beginning with ${first.name} at sunrise; the night is cut again from sunset, into its own eight. The full table for ${city.name} is below, computed this morning.`,
      `For ${dateLong} in ${city.name}, the choghadiya table begins at sunrise, ${full.sunrise}, with the ${first.name} segment. The names rotate in a weekday order preserved in the classical muhurta tables: Amrit, Shubha and Labha are traditionally favoured, Rog, Kaal and Udveg traditionally avoided for new beginnings, Chara is read as good for travel and movement. Whether a segment is "good" is the tradition's label; the times themselves are pure arithmetic from ${city.name}'s sunrise and sunset.`,
    ]);
    const nightNote = pick(citySeed(city) + 5, [
      `The night table matters because the night is not a copy of the day: its first segment follows its own weekday rotation, and its segments are longer or shorter than the day's whenever the night is not exactly twelve hours. In ${city.name} tonight the segments run from sunset at ${full.sunset} to tomorrow's sunrise, beginning with ${full.choghadiyaNight[0].name}. Amrit in the night table is the segment the tradition singles out most strongly after dark.`,
      `After sunset (${full.sunset}) the count restarts: eight night segments, each one eighth of the night, in the night rotation for ${varaName}. The first tonight is ${full.choghadiyaNight[0].name} (${full.choghadiyaNight[0].start} – ${full.choghadiyaNight[0].end}). KundliVed computes both tables from the same sunrise/sunset pair the app uses, so this page and the live Daily view cannot disagree.`,
    ]);
    const faq = [
      { q: `What is the choghadiya in ${city.name} now?`, a: `This page is regenerated every morning with the full day and night tables for ${dateLong}. Find the row whose start–end window contains the current time: that is the running choghadiya in ${city.name}. The live Daily view in the app highlights the running segment automatically.` },
      { q: `Which choghadiya are traditionally favoured today in ${city.name}?`, a: `Of today's eight daytime segments, ${goodDay.length} carry the traditionally favoured names (${[...new Set(goodDay.map((c) => c.name))].join(", ")}). Amrit is traditionally read as the strongest of them; Rog, Kaal and Udveg are the ones the tradition avoids for new beginnings.` },
      { q: `How is choghadiya calculated?`, a: `The daylight (sunrise to sunset) is divided into eight equal parts and the night (sunset to next sunrise) into eight more. The names follow two fixed weekday rotations — one for the day, one for the night — preserved in the muhurta tables KundliVed mirrors from PyJHora. Segment length therefore changes daily with the sunrise.` },
      { q: `What is the difference between Gauri and Shubha choghadiya?`, a: `They are two naming layers for the same daylight division: the Gauri table is the one most printed panchangas carry, while Shubha Hora names the day's twelve horas by their lords. KundliVed's guide to Choghadiya explains both tables and where each is used.` },
    ];
    const segRows = (segs) => segs.map((c) => `<tr><td>${esc(c.name)}</td><td>${c.start}</td><td>${c.end}</td><td>${c.good ? "Traditionally favoured" : "Traditionally avoided for new starts"}</td></tr>`).join("");
    seoPage(`choghadiya-today/${city.slug}/index.html`, {
      title: `Choghadiya Today in ${city.name} — ${dateShort}`,
      description: `Choghadiya table for ${city.name} today: all 8 day and 8 night segments with times, from sunrise ${full.sunrise} to sunset ${full.sunset}, computed daily.`,
      path: `/choghadiya-today/${city.slug}`,
      crumbs: [["Home", "/"], ["Choghadiya Today", "/choghadiya-today/"], [city.name, `/choghadiya-today/${city.slug}/`]],
      jsonld: [{ ...WA_TOOL, name: `KundliVed — Choghadiya in ${city.name}`, url: SITE + `/choghadiya-today/${city.slug}/` }, faqLd(faq)],
      related: [
        [`Rahu Kaal today in ${city.name}`, `/rahu-kaal-today/${city.slug}/`, "The day's reserved segment, with its arithmetic shown."],
        [`Panchang today in ${city.name}`, `/panchang-today/${city.slug}/`, "The five limbs and the Hora table for today."],
        ["What is Choghadiya? — the guide", "/guides/what-is-choghadiya", "Gauri vs Shubha Hora, the two rotations, and how the tables are built."],
        ["Daily Panchanga & Muhurta", "/panchang/", "The live Daily view with the running segment highlighted."],
      ],
      body: `
    <p class="kicker">Choghadiya · ${esc(city.state)} · Refreshed daily</p>
    <h1>Choghadiya Today in ${esc(city.name)} — ${dateLong}</h1>
    <p>${intro}</p>
    <h2>Day choghadiya — ${esc(city.name)}, ${dateLong}</h2>
    <table class="data"><thead><tr><th>Segment</th><th>Start</th><th>End</th><th>Traditional reading</th></tr></thead>
    <tbody>${segRows(full.choghadiyaDay)}</tbody></table>
    <p>${nightNote}</p>
    <h2>Night choghadiya — ${esc(city.name)}</h2>
    <table class="data"><thead><tr><th>Segment</th><th>Start</th><th>End</th><th>Traditional reading</th></tr></thead>
    <tbody>${segRows(full.choghadiyaNight)}</tbody></table>
    <details><summary>Show Math &amp; Source</summary>
    <p>Day segments: (sunset ${full.sunset} − sunrise ${full.sunrise}) ÷ 8 ≈ ${daySegMin} minutes each, named by the ${esc(full.vara)} day rotation; night segments: (next sunrise − sunset) ÷ 8 in the night rotation. Tables mirror PyJHora's gauri choghadiya tables (jhora/const.py) — the same tables the KundliVed app runs. Sunrise: centre of disc, no refraction (PyJHora convention).</p>
    </details>
    <p><a class="cta" href="/#daily">See the running choghadiya live</a></p>
    <h2>Questions people ask</h2>
    ${faq.map((f) => `<h3>${esc(f.q)}</h3><p>${esc(f.a)}</p>`).join("")}
    <p class="muted">All 40 cities: <a href="/choghadiya-today/">Choghadiya today by city</a> ·
    Rahu Kaal here: <a href="/rahu-kaal-today/${city.slug}/">${esc(city.name)} Rahu Kaal</a>.</p>`,
    });
  }

  /* ---- Panchang Today city pages ---- */
  for (const { city, full } of full40) {
    const intro = pick(citySeed(city) + 2, [
      `The panchanga is the day's five-limbed almanac: tithi, vara, nakshatra, yoga and karana, all read at sunrise. In ${city.name} on ${dateLong}, sunrise is at ${full.sunrise}, and the limbs at that moment are ${full.tithi} tithi, ${full.nakshatra.name} nakshatra, ${full.yoga} yoga and ${full.karana} karana, on a ${full.vara}. The Moon stands in ${full.moonSign}. Every figure on this page is computed for ${city.name}'s own horizon (${city.lat.toFixed(2)}° N, ${city.lon.toFixed(2)}° E) — not copied from a national table.`,
      `A panchanga answers five questions about a day: the Moon's elongation step (tithi), the weekday (vara), the Moon's star (nakshatra), the Sun–Moon sum step (yoga) and the half-tithi (karana). For ${city.name} on ${dateLong} the answers, taken at the local sunrise of ${full.sunrise}, are: ${full.tithi}, ${full.vara}, ${full.nakshatra.name} (pada ${full.nakshatra.pada}), ${full.yoga} and ${full.karana}. Sunset here is ${full.sunset}, and the day's Rahu Kaal is ${full.rahuKaal}.`,
      `On ${dateLong}, ${city.name}'s panchanga opens with sunrise at ${full.sunrise}. The tithi prevailing at that moment is ${full.tithi} (number ${full.tithiNo} of the lunar month), the Moon is in ${full.nakshatra.name} nakshatra, pada ${full.nakshatra.pada}, in the sign ${full.moonSign}; the yoga is ${full.yoga} and the karana ${full.karana}. Below, the day's twelve horas are tabled as well — the planetary hours that begin, as everything in the panchanga does, at sunrise.`,
    ]);
    const horaRows = full.horaDay.map((h, i) => `<tr><td>${i + 1}</td><td>${esc(h.lord)}</td><td>${h.start}</td><td>${h.end}</td></tr>`).join("");
    const faq = [
      { q: `What is the panchang for ${city.name} today?`, a: `Today, ${dateLong}: ${full.tithi} tithi, ${full.nakshatra.name} nakshatra (pada ${full.nakshatra.pada}), ${full.yoga} yoga, ${full.karana} karana, ${full.vara}; sunrise ${full.sunrise}, sunset ${full.sunset}, Rahu Kaal ${full.rahuKaal} in ${city.name}.` },
      { q: `Why does ${city.name}'s panchang differ from another city's?`, a: `The limbs are read at sunrise, and sunrise is local: ${city.name}'s falls at ${full.sunrise} today. A tithi or nakshatra that changes near dawn can therefore prevail at sunrise in one city and already have changed in another — the pages are computed per city for exactly this reason.` },
      { q: `What are the five limbs (panchanga) of today?`, a: `Tithi ${full.tithi} (the Moon's 12° elongation step from the Sun), vara ${full.vara} (the weekday), nakshatra ${full.nakshatra.name} (the Moon's star), yoga ${full.yoga} (the 13°20′ step of the Sun and Moon's longitudes added) and karana ${full.karana} (the half-tithi). KundliVed's Panchang guide explains each limb in full.` },
      { q: `Which sunrise does KundliVed use?`, a: `The PyJHora convention — the centre of the Sun's disc crossing the horizon, with no refraction — printed openly on every page. Printed panchangas that use apparent sunrise (upper limb with refraction) show times a few minutes earlier; the app's Daily view offers both conventions.` },
    ];
    seoPage(`panchang-today/${city.slug}/index.html`, {
      title: `Panchang Today in ${city.name} — ${dateShort}`,
      description: `${city.name} panchang today: ${full.tithi} tithi, ${full.nakshatra.name} nakshatra, ${full.yoga} yoga, sunrise ${full.sunrise}, Rahu Kaal ${full.rahuKaal}, Hora table.`,
      path: `/panchang-today/${city.slug}`,
      crumbs: [["Home", "/"], ["Panchang Today", "/panchang-today/"], [city.name, `/panchang-today/${city.slug}/`]],
      jsonld: [{ ...WA_TOOL, name: `KundliVed — Panchang in ${city.name}`, url: SITE + `/panchang-today/${city.slug}/` }, faqLd(faq)],
      related: [
        [`Rahu Kaal today in ${city.name}`, `/rahu-kaal-today/${city.slug}/`, "The reserved segment with its arithmetic shown."],
        [`Choghadiya today in ${city.name}`, `/choghadiya-today/${city.slug}/`, "All sixteen day and night segments."],
        ["What is Panchang? — the guide", "/guides/what-is-panchang", "Tithi, nakshatra, yoga, karana and vara, one limb at a time."],
        [`${city.name} panchanga — the whole month`, monthHref(city), "Every day of this month for this city, in one table."],
      ],
      body: `
    <p class="kicker">Panchang Today · ${esc(city.state)} · Refreshed daily</p>
    <h1>Panchang Today in ${esc(city.name)} — ${dateLong}</h1>
    <div class="facts">
      <div class="fact"><div class="k">Tithi</div><div class="v">${esc(full.tithi)} (${full.tithiNo})</div></div>
      <div class="fact"><div class="k">Nakshatra</div><div class="v">${esc(full.nakshatra.name)} · Pada ${full.nakshatra.pada}</div></div>
      <div class="fact"><div class="k">Yoga</div><div class="v">${esc(full.yoga)}</div></div>
      <div class="fact"><div class="k">Karana</div><div class="v">${esc(full.karana)}</div></div>
      <div class="fact"><div class="k">Moon sign</div><div class="v">${esc(full.moonSign)}</div></div>
      <div class="fact"><div class="k">Sunrise · Sunset</div><div class="v">${esc(full.sunrise)} · ${esc(full.sunset)}</div></div>
      <div class="fact"><div class="k">Rahu Kaal</div><div class="v">${esc(full.rahuKaal)}</div></div>
      <div class="fact"><div class="k">Abhijit Muhurta</div><div class="v">${esc(full.abhijitMuhurta || "—")}</div></div>
    </div>
    <p>${intro}</p>
    <h2>Hora today in ${esc(city.name)} — the planetary hours</h2>
    <p>The hora divides the daylight into twelve parts, each ruled in turn by a graha in the
    Chaldean order, beginning with the weekday lord. Today's sequence for ${esc(city.name)}:</p>
    <table class="data"><thead><tr><th>#</th><th>Hora lord</th><th>Start</th><th>End</th></tr></thead>
    <tbody>${horaRows}</tbody></table>
    <details><summary>Show Math &amp; Source</summary>
    <p>Limbs are computed at sunrise (${full.sunrise}) from Swiss Ephemeris positions (Lahiri ayanamsa): tithi = ⌊(Moon − Sun) ÷ 12°⌋, yoga = ⌊(Moon + Sun) ÷ 13°20′⌋, karana = the half-tithi at that elongation, nakshatra = ⌊Moon ÷ 13°20′⌋. Hora: daylight ÷ 12 in the weekday-lord-first Chaldean order, mirroring PyJHora's tables — the same code as the app's Daily view.</p>
    </details>
    <p><a class="cta" href="/#daily">Open the live Daily Panchanga</a></p>
    <h2>Questions people ask</h2>
    ${faq.map((f) => `<h3>${esc(f.q)}</h3><p>${esc(f.a)}</p>`).join("")}
    <p class="muted">All 40 cities: <a href="/panchang-today/">Panchang today by city</a> ·
    The whole month: <a href="${monthHref(city)}">${esc(city.name)} panchanga</a>.</p>`,
    });
  }

  /* ---- Hubs: /choghadiya-today/, /panchang-today/ ---- */
  const hubFaq = (topic) => ([
    { q: `Are these ${topic} times the same for all of India?`, a: `No. They are fractions of the local daylight, so every city has its own table. That is why this hub lists 40 cities separately instead of printing one "India" time.` },
    { q: `How often are these pages updated?`, a: `Every morning. The generator recomputes all 40 cities from the same engine the KundliVed app runs, and the pages are republished with the new date's values in the HTML itself — no JavaScript is needed to read them.` },
    { q: `Which sunrise convention is used?`, a: `The PyJHora convention: centre of the Sun's disc, no refraction, printed on every page. Apparent-sunrise panchangas differ by a few minutes.` },
    { q: `Can I get ${topic} for another city or date?`, a: `Yes — the live Daily view in the app computes for any place on Earth and any date, with both sunrise conventions. The static pages cover the 40 most-searched Indian cities for today.` },
  ]);
  seoPage("choghadiya-today/index.html", {
    title: `Choghadiya Today — All 40 Cities (${dateShort})`,
    description: `Today's choghadiya for 40 Indian cities: each city's first segment, sunrise and favoured count, with a full day and night table per city.`,
    path: "/choghadiya-today",
    crumbs: [["Home", "/"], ["Choghadiya Today", "/choghadiya-today/"]],
    jsonld: [{ ...WA_TOOL, name: "KundliVed — Choghadiya Today", url: SITE + "/choghadiya-today/" }, faqLd(hubFaq("choghadiya"))],
    body: `
    <p class="kicker">Daily · Refreshed by the pipeline</p>
    <h1>Choghadiya Today — ${dateLong}</h1>
    <p>Choghadiya cuts the daylight into eight named segments and the night into eight more.
    The names rotate by weekday; the lengths follow each city's sunrise. Pick your city for
    its complete table — all sixteen segments with start and end times.</p>
    <table class="data"><thead><tr><th>City</th><th>Sunrise</th><th>First segment today</th><th>Favoured day segments</th></tr></thead>
    <tbody>${full40.map(({ city, full }) => `<tr><td><a href="/choghadiya-today/${city.slug}/">${esc(city.name)}</a></td><td>${esc(full.sunrise)}</td><td>${esc(full.choghadiyaDay[0].name)} ${full.choghadiyaDay[0].start} – ${full.choghadiyaDay[0].end}</td><td>${full.choghadiyaDay.filter((c) => c.good).length} of 8</td></tr>`).join("")}</tbody></table>
    <h2>Questions people ask</h2>
    ${hubFaq("choghadiya").map((f) => `<h3>${esc(f.q)}</h3><p>${esc(f.a)}</p>`).join("")}
    <p><a class="cta" href="/#daily">The live Daily view — running segment highlighted</a></p>`,
  });
  seoPage("panchang-today/index.html", {
    title: `Panchang Today — All 40 Cities (${dateShort})`,
    description: `Today's panchang for 40 Indian cities: tithi, nakshatra, sunrise and Rahu Kaal per city, each with a full page including the Hora table.`,
    path: "/panchang-today",
    crumbs: [["Home", "/"], ["Panchang Today", "/panchang-today/"]],
    jsonld: [{ ...WA_TOOL, name: "KundliVed — Panchang Today", url: SITE + "/panchang-today/" }, faqLd(hubFaq("panchang"))],
    body: `
    <p class="kicker">Daily · Refreshed by the pipeline</p>
    <h1>Panchang Today — ${dateLong}</h1>
    <p>The five limbs at sunrise, for 40 Indian cities. The limbs are read at each city's own
    sunrise, so neighbouring cities can carry different tithis on the same morning. Open a
    city for its full page — limbs, Hora table, Rahu Kaal and the arithmetic.</p>
    <table class="data"><thead><tr><th>City</th><th>Tithi</th><th>Nakshatra</th><th>Sunrise</th><th>Rahu Kaal</th></tr></thead>
    <tbody>${full40.map(({ city, full }) => `<tr><td><a href="/panchang-today/${city.slug}/">${esc(city.name)}</a></td><td>${esc(full.tithi)}</td><td>${esc(full.nakshatra.name)}</td><td>${esc(full.sunrise)}</td><td>${esc(full.rahuKaal)}</td></tr>`).join("")}</tbody></table>
    <h2>Questions people ask</h2>
    ${hubFaq("panchang").map((f) => `<h3>${esc(f.q)}</h3><p>${esc(f.a)}</p>`).join("")}
    <p><a class="cta" href="/#daily">Any other place or date — the live Daily view</a></p>`,
  });

  /* ---- Tara Bala explainer ---- */
  {
    const faq = [
      { q: "What is Tara Bala?", a: "A day-strength check from the muhurta tradition: count the nakshatras from your birth (Janma) nakshatra to the Moon's nakshatra today, divide by nine, and the remainder names the day's tara — Janma, Sampat, Vipat, Kshema, Pratyak, Sadhaka, Vadha, Mitra or Ati-Mitra. The tradition reads Sampat, Kshema, Sadhaka, Mitra and Ati-Mitra as supportive and Vipat, Pratyak and Vadha as unfavourable; Janma is read as neutral-to-cautious." },
      { q: "What is Chandra Bala?", a: "The Moon's house counted from your birth Moon sign to today's Moon sign. The tradition counts the Moon strong in the 1st, 3rd, 6th, 7th, 10th and 11th, with named exceptions for particular Moon signs — KundliVed applies the exception table it mirrors from PyJHora and prints which rule decided your result." },
      { q: "Why does Tara Bala need my birth chart?", a: "Both checks are personal: they count from YOUR birth nakshatra and birth Moon sign to today's Moon. A public page has no birth data — deliberately — so the check itself runs in the app, in your browser, once your chart exists. Nothing is uploaded." },
      { q: "Does a bad Tara Bala mean the day will go badly?", a: "KundliVed reports the classical classification and its source; it does not predict outcomes. Tara and Chandra Bala are two filters among several in the muhurta scanner, and the scanner itself only ever prints filter windows, never a verdict on a day." },
    ];
    seoPage("tara-bala/index.html", {
      title: "Tara Bala & Chandra Bala — Today's Check Explained",
      description: "Tara Bala & Chandra Bala explained: the nine-tara count from your birth nakshatra, the Moon's house from your Moon sign, and where to run it free.",
      path: "/tara-bala",
      crumbs: [["Home", "/"], ["Tara Bala", "/tara-bala/"]],
      jsonld: [{ ...WA_TOOL, name: "KundliVed — Tara Bala & Chandra Bala", url: SITE + "/tara-bala/" }, faqLd(faq)],
      body: `
    <p class="kicker">Daily Strength Checks · Muhurta</p>
    <h1>Tara Bala &amp; Chandra Bala — the Personal Day Checks</h1>
    <p>Most of the panchanga is the same for a whole city. Tara Bala and Chandra Bala are the
    two classical checks that are <em>not</em>: both count from your own birth sky to today's
    Moon, which is why no honest public page can print your result — it needs your birth
    nakshatra and Moon sign, and KundliVed never asks a server to hold them.</p>
    <h2>Tara Bala — the nine-tara count</h2>
    <p>Count forward from your Janma (birth) nakshatra to the nakshatra the Moon occupies
    today, divide the count by nine, and read the remainder against the nine taras:
    <strong>Janma</strong> (birth), <strong>Sampat</strong> (prosperity), <strong>Vipat</strong>
    (danger), <strong>Kshema</strong> (well-being), <strong>Pratyak</strong> (obstacle),
    <strong>Sadhaka</strong> (achievement), <strong>Vadha</strong> (harm), <strong>Mitra</strong>
    (friend) and <strong>Ati-Mitra</strong> (great friend). The tradition — the count is set out
    in Muhurta Chintamani's tradition and tabulated in PyJHora — reads Sampat, Kshema, Sadhaka,
    Mitra and Ati-Mitra as supportive taras, and Vipat, Pratyak and Vadha as unfavourable.
    KundliVed shows the count itself, not just the label.</p>
    <h2>Chandra Bala — the Moon's house today</h2>
    <p>Count the signs from your birth Moon sign to the sign the Moon is in today. The
    tradition counts the Moon strong in the 1st, 3rd, 6th, 7th, 10th and 11th houses of that
    count, weak in the others — with a short list of exceptions for particular birth Moon
    signs, which the app applies from the same table PyJHora uses and names in the result.
    Together, the two balas are the personal layer of the Daily view: the panchanga tells you
    about the day; the balas tell you about the day <em>counted from your chart</em>.</p>
    <p><a class="cta" href="/#daily">Run your Tara &amp; Chandra Bala — in the live Daily view</a></p>
    <p class="muted">New to the count? The guide walks through both balas with worked
    examples: <a href="/guides/tara-bala-chandra-bala">Tara Bala and Chandra Bala explained simply</a>.</p>
    <h2>Questions people ask</h2>
    ${faq.map((f) => `<h3>${esc(f.q)}</h3><p>${esc(f.a)}</p>`).join("")}`,
    });
  }

  /* ---- Free kundli, no sign-up ---- */
  {
    const faq = [
      { q: "Do I need to create an account or give an email?", a: "No. There is no account system, no email field and no sign-up anywhere on KundliVed. The calculator opens and computes; that is the whole transaction." },
      { q: "If there is no account, where does my chart live?", a: "In your browser, on your device. Charts are computed locally by the Swiss Ephemeris (WebAssembly); profiles you choose to save are kept in your browser's local storage, never on a server." },
      { q: "Is the no-sign-up kundli a reduced version?", a: "No — it is the full calculator: all sixteen vargas, seven dasha systems, Shadbala, Ashtakavarga, KP sub-lords, matching, daily panchanga and the Deep Sky engines, with the Chart Receipt printed on the result." },
      { q: "How can I check that nothing is uploaded?", a: "Open your browser's developer tools, go to the Network tab, and generate a chart: the only requests are the site's own static files (the engine and its data). No request carries your birth details anywhere. The Privacy page walks through this check step by step." },
    ];
    seoPage("free-kundli-no-signup/index.html", {
      title: "Free Kundli, No Sign-Up — Full Chart in Your Browser",
      description: "A full Vedic birth chart with no account or sign-up — computed in your browser by the Swiss Ephemeris; nothing stored on any server, every setting printed.",
      path: "/free-kundli-no-signup",
      crumbs: [["Home", "/"], ["Free Kundli, No Sign-Up", "/free-kundli-no-signup/"]],
      jsonld: [{ ...WA_TOOL, name: "KundliVed — Free Kundli, No Sign-Up", url: SITE + "/free-kundli-no-signup/" }, faqLd(faq)],
      related: [
        ["Free Kundli — the full chart & its receipt", "/free-kundli/", "What the calculator computes, layer by layer."],
        ["Privacy — what KundliVed stores (nothing)", "/privacy/", "The plain-language privacy page, including how to verify it yourself."],
        ["Method & the 103-Chart Benchmark", "/method/", "How every number is calculated and verified."],
        ["Kundli Matching — Gun Milan & synastry", "/kundli-matching/", "The same no-sign-up standard applied to two charts."],
      ],
      body: `
    <p class="kicker">Birth Chart · No Account</p>
    <h1>Free Kundli — No Sign-Up, No Email, No Catch</h1>
    <p>Most "free kundli" pages are a funnel: the chart is the bait and the sign-up form is
    the product. KundliVed has no funnel because it has nothing to funnel you into — there is
    no account to create, no email to surrender, no premium tier waiting behind the result.
    You enter a birth date, time and place; the Swiss Ephemeris computes the chart inside
    your browser; the result prints its own receipt — ayanamsa value, node convention, house
    system, engine version — so you can check the numbers instead of trusting them.</p>
    <p>What you get is the complete calculator, not a teaser: the birth chart in three
    styles, D2–D60 vargas with the Shodashvarga matrix, Vimshottari and six other dasha
    systems, Shadbala and Ashtakavarga, KP sub-lords and the 249 table, auditable yogas with
    their BPHS rules printed, kundli matching, the daily panchanga and muhurta scanner, and
    the Deep Sky engines. The code is open source under AGPL-3.0, and a published 103-chart
    benchmark fences the engine's accuracy — the <a href="/method/">Method page</a> shows the
    working.</p>
    <p>If you arrived from the <a href="/free-kundli/">Free Kundli page</a>, this is the same
    calculator — this page exists for everyone who searches with the words "no sign up" in
    the query, because for this site those words are simply a description.</p>
    <p><a class="cta" href="/">Make your kundli — no sign-up</a></p>
    <h2>Questions people ask</h2>
    ${faq.map((f) => `<h3>${esc(f.q)}</h3><p>${esc(f.a)}</p>`).join("")}`,
    });
  }

  /* ---- Trust pages ---- */
  const GH = "https://github.com/SUFISIR/kundlived";
  const REPORT_URL = "https://github.com/SUFISIR/kundlived/issues/new?title=Wrong%20number%20report";
  seoPage("about/index.html", {
    title: "About KundliVed — Transparent Vedic Astrology",
    description: "Who builds KundliVed and why: a free, open-source Vedic calculator where every setting is printed, nothing is stored, and every number can be audited.",
    path: "/about",
    crumbs: [["Home", "/"], ["About", "/about/"]],
    jsonld: [{ "@type": "AboutPage", name: "About KundliVed", url: SITE + "/about/", description: "Who builds KundliVed and the principles it runs on." }],
    body: `
    <p class="kicker">About</p>
    <h1>About KundliVed</h1>
    <p>KundliVed is built and maintained by <strong>Rohtash Beniwal</strong> — a one-person,
    open-source project. It exists because the free kundli sites asked for trust they had
    not earned: charts with no ayanamsa stated, degrees that changed between visits, birth
    details collected for purposes never explained. KundliVed takes the opposite position —
    show the working, state the conventions, keep nothing.</p>
    <h2>The principles</h2>
    <ul class="tight">
      <li><strong>Every setting printed.</strong> Each chart carries its ayanamsa and value, node convention, house system and engine — plus a Chart Receipt with the Julian Day and the timezone actually applied.</li>
      <li><strong>Nothing stored.</strong> Calculation happens in your browser (Swiss Ephemeris, WebAssembly). Birth data is never sent to or kept on a server; saved profiles live only in your browser, on your device.</li>
      <li><strong>Open source.</strong> The site is published under the AGPL-3.0 licence in <a href="${GH}">the KundliVed repository on GitHub</a>; the calculation engine is the Swiss Ephemeris (GPL-3.0).</li>
      <li><strong>Verified in public.</strong> A 103-chart golden benchmark, an independent Skyfield/JPL DE440 oracle ladder, and a public corrections log — see the <a href="/method/">Method page</a> and the <a href="/guides/accuracy">accuracy guide</a>.</li>
      <li><strong>No invented authority.</strong> Traditional readings are labelled as the tradition's; the site makes no predictions about death, health or legal outcomes, and sells nothing — no gemstones, no remedies, no premium tier.</li>
    </ul>
    <p>Questions and error reports are welcome — see the <a href="/contact/">Contact page</a>.
    The fastest way to check any claim on this page is to read the code or run the benchmark:
    both are public.</p>`,
  });
  seoPage("privacy/index.html", {
    title: "Privacy — KundliVed Stores Nothing",
    description: "KundliVed's privacy position, plainly: calculations on your device, no cookies, no tracking, no ads, no accounts — and how to verify it yourself.",
    path: "/privacy",
    crumbs: [["Home", "/"], ["Privacy", "/privacy/"]],
    jsonld: [{ "@type": "WebPage", name: "Privacy — KundliVed", url: SITE + "/privacy/", description: "KundliVed's privacy position in plain language." }],
    body: `
    <p class="kicker">Privacy</p>
    <h1>Privacy — what KundliVed does with your data</h1>
    <p><strong>The short version:</strong> your birth details are calculated on your own
    device and are never sent to, or stored on, a server. There are no accounts, no cookies
    set by KundliVed, no advertising and no cross-site tracking.</p>
    <h2>How calculation works</h2>
    <p>The Swiss Ephemeris runs as WebAssembly inside your browser. When you enter a birth
    date, time and place, the arithmetic happens on your phone or computer; the numbers never
    travel. If you save a profile, it is stored in your browser's local storage — on your
    device, under your control, removable by clearing site data.</p>
    <h2>Sharing links</h2>
    <p>If you use the app's Share Link button, the link it creates carries the chart details
    in the part of the URL after the # sign. Fragments after # are not sent to web servers —
    but anyone you give the link to can open the chart, so treat it like the chart itself.
    Creating the link is always your choice; nothing is shared automatically.</p>
    <h2>Counting visits</h2>
    <p>One honest qualification: KundliVed uses Cloudflare Web Analytics to count visits.
    It is cookieless and aggregate — it reports that a page was viewed a number of times,
    without cookies, without fingerprinting, and without recording anything about you or
    your chart. No advertising network or data broker receives anything from this site.</p>
    <h2>How to verify this yourself</h2>
    <p>Open your browser's developer tools (in Chrome: menu → More tools → Developer tools),
    select the <strong>Network</strong> tab, then generate a chart. You will see requests for
    the site's own static files — the engine, its data files, the styles — and nothing
    carrying your birth details anywhere. The claim on this page is checkable in two minutes,
    and we would rather you checked it than believed it.</p>
    <p>Questions: the <a href="/contact/">Contact page</a>. Wrong number in a chart? The
    <a href="${REPORT_URL}">report channel</a> is public.</p>`,
  });
  seoPage("contact/index.html", {
    title: "Contact KundliVed",
    description: "How to reach KundliVed: email, and the public GitHub Issues channel for reporting a wrong number — the fastest route for calculation questions.",
    path: "/contact",
    crumbs: [["Home", "/"], ["Contact", "/contact/"]],
    jsonld: [{ "@type": "ContactPage", name: "Contact KundliVed", url: SITE + "/contact/" }],
    body: `
    <p class="kicker">Contact</p>
    <h1>Contact KundliVed</h1>
    <p>Email: <strong>[CONTACT EMAIL]</strong></p>
    <h2>Report a wrong number</h2>
    <p>For anything about a calculation — a degree that looks off, a date that disagrees with
    your panchanga — the fastest and most useful route is the public
    <a href="${REPORT_URL}">“Report a wrong number” channel</a> on GitHub. Reports there are
    answered in the open, and confirmed errors are entered in the public
    <a href="/guides/corrections">corrections log</a> with their before/after values.</p>
    <h2>Code and contributions</h2>
    <p>The project lives in <a href="${GH}">the KundliVed repository on GitHub</a> (AGPL-3.0).
    Issues and pull requests are welcome; the benchmark and verification suites in the
    repository run on every change.</p>
    <p class="muted">KundliVed is a one-person project; replies may take a few days. Please
    do not send birth details you are not comfortable sharing — a wrong-number report needs
    only the values you choose to include.</p>`,
  });
  seoPage("press/index.html", {
    title: "Press & Media — KundliVed",
    description: "KundliVed press page: a short description, brand image, homepage screenshot, and a paste-ready paragraph for Product Hunt, Reddit and Hacker News.",
    path: "/press",
    crumbs: [["Home", "/"], ["Press", "/press/"]],
    jsonld: [{ "@type": "WebPage", name: "Press — KundliVed", url: SITE + "/press/", description: "KundliVed press resources." }],
    body: `
    <p class="kicker">Press</p>
    <h1>KundliVed — press &amp; media</h1>
    <p>KundliVed is a free, open-source Vedic astrology calculator that runs entirely in the
    browser. Every chart prints its own settings — ayanamsa value, node convention, house
    system, engine — and a Chart Receipt, and the engine's accuracy is fenced by a published
    103-chart benchmark and an independent Skyfield/JPL DE440 cross-check. Birth data is never
    stored or sent to a server. There are no accounts, no ads and no premium tier.</p>
    <h2>Paste-ready blurb</h2>
    <div class="card"><p>KundliVed (kundlived.pages.dev) is a free Vedic birth-chart
    calculator with an unusual promise: every number shows its working. Charts are computed
    in your browser with the Swiss Ephemeris — nothing is uploaded, there is no sign-up, and
    each result prints a “Chart Receipt” (ayanamsa, conventions, engine versions) so anyone
    can audit it. It covers the full classical toolkit — 16 varga charts, seven dasha
    systems, Shadbala, KP sub-lords, kundli matching, daily panchanga and a muhurta scanner —
    is open source under AGPL-3.0, and verifies its engine against a published 103-chart
    benchmark.</p></div>
    <h2>Images</h2>
    <p><img src="/icons/og-1200x630.png" width="1200" height="630" alt="KundliVed — Your sky, the exact moment you arrived" style="max-width:100%;height:auto"></p>
    <p><img src="/images/press-homepage.png" width="1280" height="900" alt="The KundliVed homepage — the birth-chart calculator" style="max-width:100%;height:auto"></p>
    <h2>Facts</h2>
    <ul class="tight">
      <li>Site: <a href="/">kundlived.pages.dev</a> · Code: <a href="${GH}">the KundliVed repository on GitHub</a> (AGPL-3.0)</li>
      <li>Engine: Swiss Ephemeris 2.10.03 (JPL DE431 basis), run as WebAssembly in the browser</li>
      <li>Verification: 103-chart golden benchmark + Skyfield/JPL DE440 oracle ladder, both public</li>
      <li>Privacy: no accounts, no stored birth data, no ads; cookieless aggregate visit counts only</li>
      <li>Contact: <a href="/contact/">contact page</a></li>
    </ul>`,
  });
}

/* ------------------------------------------------------------------ */
/* 7. API index (the README, as JSON)                                  */
/* ------------------------------------------------------------------ */
write("api/v1/index.json", JSON.stringify({
  name: "KundliVed Static JSON API",
  version: "v1",
  generatedAt: GEN_DATE,
  whatThisIs: "Static files computed by KundliVed's own engine and refreshed weekly. No server, no key, no quota — link and cache freely (AGPL-3.0 code; data CC-BY with attribution to KundliVed).",
  conventions: {
    ayanamsa: "Lahiri (sidereal)",
    sunrise: "Centre of the Sun's disc, no refraction — the PyJHora convention, same as the KundliVed app",
    panchangaMoment: "Tithi, nakshatra, yoga and karana are those prevailing at sunrise",
    engine: "Swiss Ephemeris, driven by the same modules as the KundliVed web app (site/js)",
    timezone: "All locations Asia/Kolkata (UTC+05:30, no daylight saving in the published window)",
  },
  endpoints: {
    dailyPanchanga: "/api/v1/panchanga/<city-slug>/<YYYY-MM-DD>.json — rolling window, today-2d … today+364d",
    festivals: "/api/v1/festivals-<year>.json — full computed festival/vrat year for Delhi (canonical location)",
    thisIndex: "/api/v1/index.json",
  },
  cities: GEN_CITIES.map((c) => ({ name: c.name, slug: c.slug, state: c.state, lat: c.lat, lon: c.lon })),
}, null, 1) + "\n");

/* ------------------------------------------------------------------ */
/* 8. Sitemaps: full urlset (kept) + per-family children + index       */
/* ------------------------------------------------------------------ */
{
  const existing = fs.readFileSync(path.join(SITE_DIR, "sitemap.xml"), "utf8");
  const oldUrls = [...existing.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  const genPrefixes = ["/panchanga/", "/calendar/", "/rashifal/", "/nakshatra/", "/tithi/", "/guides/index.html",
    "/rahu-kaal-today/", "/choghadiya-today/", "/panchang-today/", "/tara-bala/", "/free-kundli-no-signup/",
    "/about/", "/privacy/", "/contact/", "/press/"];
  const kept = oldUrls.filter((u) => {
    const p = u.replace(SITE, "");
    return !genPrefixes.some((pre) => p.startsWith(pre));
  }).map((u) => {
    // Extensionless canonicals everywhere (audit finding 1): old locs
    // are normalised to the served form (.html dropped; directory
    // pages trailing-slashed; guides/data files keep their form);
    // the test harness page leaves the sitemap entirely. Normalising
    // BEFORE the dedupe below matters: an un-normalised kept entry
    // ("/method") would otherwise duplicate its generated twin
    // ("/method/") in a second form.
    const p = u.replace(SITE, "");
    if (p.includes("/tests/")) return null;
    return SITE + slashify(extless(p));
  }).filter((u) => u && !generatedUrls.includes(u.replace(SITE, "")));
  const urlset = (urls) => `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${
    urls.map((u) => {
      // hreflang alternates for the core route pairs (en <-> hi).
      const p = u.replace(SITE, "");
      const pair = CORE_ROUTES.find((r) => p === `/${r.slug}/` || p === `/hi/${r.slug}/`);
      let alts = "";
      if (pair) {
        const en = SITE + "/" + pair.slug + "/", hi = SITE + "/hi/" + pair.slug + "/";
        alts = `\n    <xhtml:link rel="alternate" hreflang="en" href="${en}"/>`
          + `\n    <xhtml:link rel="alternate" hreflang="hi" href="${hi}"/>`
          + `\n    <xhtml:link rel="alternate" hreflang="x-default" href="${en}"/>`;
      } else if (p === "/" || p === "/hi/") {
        alts = `\n    <xhtml:link rel="alternate" hreflang="en" href="${SITE}/"/>`
          + `\n    <xhtml:link rel="alternate" hreflang="hi" href="${SITE}/hi/"/>`
          + `\n    <xhtml:link rel="alternate" hreflang="x-default" href="${SITE}/"/>`;
      }
      return `  <url><loc>${u}</loc>${alts}</url>`;
    }).join("\n")}\n</urlset>\n`;
  const fam = (pre) => generatedUrls.filter((p) => p.startsWith(pre)).map((p) => SITE + p);
  /* Combined round: the daily landing families get their own sitemap
   * file; they are generated via seoPage (so they sit in seoUrls) but
   * are partitioned out of sitemap-seo.xml here. */
  const DAILY_PREFIXES = ["/rahu-kaal-today/", "/choghadiya-today/", "/panchang-today/", "/tara-bala/", "/free-kundli-no-signup/"];
  const dailyUrls = generatedUrls.filter((p) => DAILY_PREFIXES.some((pre) => p.startsWith(pre))).map((p) => SITE + p);
  /* Hand-written guide files are not produced by page(), so derive
   * their URLs from the directory — new guides join the sitemap (and
   * the learn family) automatically instead of relying on the kept
   * set alone. */
  const guideUrls = fs.readdirSync(path.join(SITE_DIR, "guides"))
    .filter((f) => f.endsWith(".html") && f !== "index.html")
    .map((f) => `${SITE}/guides/${f.replace(/\.html$/, "")}`);
  const fams = {
    "sitemap-panchanga.xml": fam("/panchanga/"),
    "sitemap-calendar.xml": fam("/calendar/"),
    "sitemap-rashifal.xml": fam("/rashifal/"),
    "sitemap-learn.xml": [...fam("/nakshatra/"), ...fam("/tithi/"), ...fam("/guides/"), ...guideUrls.filter((u) => !fam("/guides/").includes(u))],
    "sitemap-seo.xml": seoUrls.map((p) => SITE + p).filter((u) => !dailyUrls.includes(u)),
    "sitemap-muhurta.xml": fam("/muhurta/"),
    "sitemap-daily.xml": dailyUrls,
    "sitemap-app.xml": kept,
  };
  for (const [file, urls] of Object.entries(fams)) write(file, urlset(urls));
  const all = [...new Set([...kept, ...generatedUrls.map((p) => SITE + p), ...guideUrls])];
  write("sitemap.xml", urlset(all));
  write("sitemap-index.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${
    Object.keys(fams).map((f) => `  <sitemap><loc>${SITE}/${f}</loc></sitemap>`).join("\n")}\n</sitemapindex>\n`);
  console.log(`Sitemaps: ${all.length} URLs in sitemap.xml + ${Object.keys(fams).length} family sitemaps`);
}

/* IndexNow key file: the key lives in tools/gen-pages/indexnow-key.txt
 * (committed); the deployed copy at /<key>.txt contains exactly the
 * key, per the IndexNow protocol. */
{
  const key = fs.readFileSync(path.join(ROOT, "tools/gen-pages/indexnow-key.txt"), "utf8").trim();
  write(`${key}.txt`, key);
  console.log(`IndexNow key file: /${key}.txt`);
}

/* ------------------------------------------------------------------ */
/* 9. File budget guard                                                */
/* ------------------------------------------------------------------ */
function countFiles(dir) {
  let n = 0;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) n += countFiles(path.join(dir, e.name));
    else n++;
  }
  return n;
}
const total = countFiles(SITE_DIR);
console.log("Files written by family:", counts);
console.log(`TOTAL files under site/: ${total} (Cloudflare Pages limit 20,000; guard 19,000)`);
console.log(`Generation took ${((Date.now() - t0) / 1000).toFixed(1)}s`);
if (total > 19000) {
  console.error("FILE BUDGET EXCEEDED — refusing to leave the tree in this state");
  process.exit(1);
}
