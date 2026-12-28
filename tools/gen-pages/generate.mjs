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
 * Env:   KV_GEN_DATE=YYYY-MM-DD (or legacy GEN_DATE=YYYY-MM-DD)
 *        overrides the anchor date (tests).
 *
 * Anchor date: "today" is the Asia/Kolkata calendar date, NOT UTC.
 * The daily cron fires 18:45 UTC = 00:15 IST the next day, so a UTC
 * anchor labelled every regenerated page with yesterday's IST date.
 *
 * File budget: the generator counts every file under site/ at the
 * end and FAILS if the total exceeds 19,000 (Cloudflare Pages free
 * limit is 20,000 per deployment).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  getEngine, GEN_CITIES, CITY40, DELHI, computeDay, computeDayFull, computeFestivals, computeRashifal, computeDailyRashifal,
  nakshatraInfo, tithiInfo, SIGNS, NAKSHATRAS, TITHI_NAMES, YOGA_NAMES, slugify,
  ayanamsaValues, tithiWindow, saturnRuns, eclipsesOfYears, dayTimings, fmtDeg,
  MUHURTA_CITIES, MUHURTA_PRESETS, computeMuhurta,
} from "./lib.mjs";
import { SIGNS_HI, PLANETS_HI, NAKSHATRAS_HI, SIGNS_MR, PLANETS_MR, NAKSHATRAS_MR, TITHI_BY_LANG, YOGA_BY_LANG, KARANA_BY_LANG, VARA_BY_LANG, MONTHS_BY_LANG } from "../../site/js/i18n.js";
import { pageShell, GA_SNIPPET, esc, fmtDateLong, isoOf, addDays, SITE, MONTHS_LONG } from "./template.mjs";
import { transitRowsAt } from "../../site/js/daily.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const SITE_DIR = path.join(ROOT, "site");
const argDate = process.argv.includes("--date")
  ? process.argv[process.argv.indexOf("--date") + 1] : null;
/* IST "today" via Intl (no manual +5:30 arithmetic to get wrong at
 * month/year edges). en-CA parts assembled explicitly so the result
 * is YYYY-MM-DD regardless of locale date-order conventions. */
const istToday = () => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date());
  const p = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${p.year}-${p.month}-${p.day}`;
};
const GEN_DATE = argDate || process.env.KV_GEN_DATE || process.env.GEN_DATE
  || istToday();
const [GY, GM, GD] = GEN_DATE.split("-").map(Number);
/* Sexagesimal arc format (inspection round): the tradition writes
   nakshatra spans as 13°20′, not 13.33°. Same values, degrees+minutes
   rendering — pada boundaries are exact multiples of 3°20′. */
const fmtArc = (deg) => {
  const totalMin = Math.round(deg * 60);
  return `${Math.floor(totalMin / 60)}°${String(totalMin % 60).padStart(2, "0")}′`;
};
const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const fmtDateShort = (iso) => { const [y, m, d] = iso.split("-").map(Number); return `${d} ${MONTHS_SHORT[m - 1]} ${y}`; };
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
    title: `Panchang — ${city.name} (${fmtDateShort(GEN_DATE)}) | KundliVed`,
    description: (() => { let d = `Today's panchang for ${city.name} (${city.state}): ${today.tithi} tithi, ${today.nakshatra.name} nakshatra, sunrise ${today.sunrise}, Rahu Kaal ${today.rahuKaal} — plus the full month table, computed by KundliVed.`; if (d.length > 152) d = `Today's panchang for ${city.name} (${city.state}): ${today.tithi} tithi, ${today.nakshatra.name} nakshatra, sunrise ${today.sunrise}, Rahu Kaal ${today.rahuKaal} — by KundliVed.`; return d; })(),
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
  title: "Panchanga by City — 26 Indian Cities | KundliVed",
  description: "Daily panchanga for 26 Indian cities — today's tithi, nakshatra, yoga, karana, sunrise, sunset and Rahu Kaal, plus a full month table for each city.",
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
      title: (() => { const full = `${e.name} ${year} — Date, Rule & Katha | KundliVed`; if (full.length <= 59) return full; const bare = `${e.name} ${year} | KundliVed`; return bare.length <= 59 ? bare : `${e.name} ${year}`; })(),
      description: (() => { let d = `${e.name} ${year} falls on ${fmtDateLong(e.dateISO)} (Delhi). Deciding rule, tithi timings, muhurta windows and the traditional katha — by KundliVed.`; if (d.length > 152) d = `${e.name} ${year} falls on ${fmtDateShort(e.dateISO)} (Delhi). Deciding rule, tithi timings and the traditional katha — by KundliVed.`; return d; })(),
      path: `/calendar/${year}/${slug}.html`,
      crumbs: [["Home", "/"], ["Calendar", "/calendar/"], [`${year}`, `/calendar/${year}.html`], [e.name, `/calendar/${year}/${slug}.html`]],
      waText: `${e.name} ${year}: ${fmtDateLong(e.dateISO)}. Rule & katha:`,
      jsonld: [
        { "@type": "Event", name: `${e.name} ${year}`, startDate: e.dateISO, description: `${e.name} in ${year} falls on ${fmtDateLong(e.dateISO)} (Delhi, India). Deciding rule: ${e.rule}`, eventStatus: "https://schema.org/EventScheduled", location: { "@type": "Place", name: "India" } },
        { "@type": "FAQPage", mainEntity: faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) },
      ],
      related: [
        [`${year} festival & vrat calendar`, `/calendar/${year}/`, `Every festival and vrat of ${year} with its deciding rule.`],
        ["Daily Panchanga & Muhurta", "/panchang/", "Today's tithi, nakshatra and Rahu Kaal for your city."],
        ["Eclipse (Grahan) dates 2026–2027", "/grahan/", "Every solar and lunar eclipse of 2026–27 with its computed facts."],
        ["Free Kundli Calculator", "/", "Your own chart, dashas and transits — calculated on your device."],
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
      title: `${gname} Dates ${year} — Full List | KundliVed`,
      description: `All ${list.length} ${gname} dates in ${year} for India, each with its deciding rule and tithi — computed from the tithi at the classical deciding moment.`,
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
    title: `${year} Hindu Festival Calendar — Dates & Rules | KundliVed`,
    description: `The ${year} festival and vrat calendar for India: ${entries.length} observances with computed dates, deciding rules, and katha for the major festivals.`,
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
  description: "KundliVed's computed Hindu festival and vrat calendars for 2026 and 2027 — every date from a printed rule, with katha, JSON downloads and .ics files.",
  path: "/calendar/",
  crumbs: [["Home", "/"], ["Calendar", "/calendar/"]],
  body: `
  <p class="kicker">Festivals &amp; Vrats</p>
  <h1>Festival calendars</h1>
  <ul class="tight">${FEST_YEARS.map((y) => `<li><a href="/calendar/${y}.html">${y} festival &amp; vrat calendar</a> — ${festByYear[y].length} observances, <a href="/calendar/festivals-${y}.ics">.ics download</a>, <a href="/api/v1/festivals-${y}.json">JSON</a></li>`).join("")}</ul>
  <p><a class="cta" href="/#daily">Open the live festival calendar</a></p>
  <h2>Subscribe: Panchang, Sankranti &amp; Grahan feeds</h2>
  <p>Three always-current calendar feeds, regenerated daily at 00:15 IST — subscribe once and
  your calendar app keeps them fresh. They contain no personal data, only computed dates:</p>
  <ul class="tight">
    <li><a href="/calendar/panchang-delhi.ics">Daily Panchang — Delhi</a> (every city:
    <code>/calendar/panchang-{city}.ics</code> for all 40 cities) — each day's tithi and
    nakshatra as an all-day event, plus Rahu Kaal as a timed event.</li>
    <li><a href="/calendar/sankranti.ics">Sankranti feed</a> — every solar ingress of ${FEST_YEARS.join(" and ")}.</li>
    <li><a href="/calendar/grahan.ics">Grahan (eclipse) feed</a> — every solar and lunar eclipse of ${FEST_YEARS.join(" and ")}.</li>
  </ul>
  <h3>Google Calendar</h3>
  <p>On a computer: open Google Calendar → Settings → <em>Add calendar</em> → <em>From URL</em> →
  paste the feed address (for example <code>https://kundlived.pages.dev/calendar/panchang-delhi.ics</code>)
  → <em>Add calendar</em>. Google refreshes subscribed calendars on its own schedule (usually
  within a day), so a feed subscribed today may take some hours to appear in full.</p>
  <h3>Apple Calendar (iPhone / Mac)</h3>
  <p>iPhone: Settings → Calendar → Accounts → Add Account → Other → <em>Add Subscribed
  Calendar</em> → paste the feed address. Mac: Calendar app → File → <em>New Calendar
  Subscription</em> → paste the address and set auto-refresh to daily. On either platform you
  can also simply tap a feed link above and choose to download the file, then import it as a
  one-time snapshot — but a subscription stays current, a download does not.</p>
  <p>Prefer headlines? The same daily post is on the <a href="/follow/">follow page</a> and in
  the <a href="/feed.xml">RSS feed</a>.</p>`,
});

/* ------------------------------------------------------------------ */
/* 4. Rashifal: current weekly + monthly, per sign                     */
/* ------------------------------------------------------------------ */
const rashifalSets = {};
/* SEO Round 2: weekly/monthly sign pages gain an FAQ (+ FAQPage
   schema), a 12-sign cross-link strip and daily/other-period links —
   the audit found ~150 words, zero cross-links and no FAQ here. */
const faqLdR = (faq) => ({ "@type": "FAQPage", mainEntity: faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) });
const RASHIFAL_FAQ = (kind) => [
  { q: `What is ${kind} rashifal based on?`, a: `On the Moon sign (Chandra rashi). KundliVed places Saturn, Jupiter, Rahu and Ketu by sign at the ${kind === "weekly" ? "week's" : "month's"} start (sidereal, Lahiri ayanamsa), counts the house each occupies from your Moon sign, and reads the classical themes of that house. The transit table on every sign page prints those positions, so the reading can be checked.` },
  { q: "Why do rashifal readings differ between websites?", a: "Because they are read from different points — some from the Sun sign, some from the Moon sign — and computed with different ayanamsas or node conventions. KundliVed reads from the Moon sign, uses the Lahiri ayanamsa and the mean node, and prints all three choices on the page." },
  { q: "How do I find my Moon sign?", a: "From your birth date, time and place — the Moon changes sign about every 2¼ days, so the birth time matters. The free KundliVed calculator works it out on your device; your Moon sign is the sign shown for the Moon in the chart." },
  { q: `How often is this ${kind} rashifal updated?`, a: `It is recomputed for every ${kind === "weekly" ? "week (Monday to Sunday)" : "calendar month"} from the Swiss Ephemeris. The daily rashifal — the Moon's sign, nakshatra and the day's ingresses — is recomputed every day.` },
];
for (const kind of ["weekly", "monthly"]) {
  const res = computeRashifal(engine, kind, { y: GY, m: GM, d: GD });
  rashifalSets[kind] = res;
  const other = kind === "weekly" ? "monthly" : "weekly";
  const rashifalFaq = RASHIFAL_FAQ(kind);
  for (const row of res.rows) {
    const slug = slugify(row.sign);
    const facts = row.facts;
    const factRows = facts.slow.map((f) =>
      `<tr><td>${esc(f.planet)}</td><td>${esc(f.signName)}</td><td>${f.house}</td></tr>`).join("");
    const ing = facts.ingresses.filter((g) => ["Saturn", "Jupiter", "Rahu", "Ketu", "Mars", "Sun"].includes(g.planet));
    const firstSentence = row.text.split(". ")[0] + ".";
    const period = fmtPeriod(res.startISO, res.endISO, kind);
    page(`rashifal/${kind}/${slug}.html`, {
      title: `${row.sign} ${kind === "weekly" ? "Weekly" : "Monthly"} Rashifal — ${period}`,
      description: `${row.sign} ${kind} rashifal for ${period}, built from the actual transits — Saturn, Jupiter, Rahu and Ketu houses and ingress dates printed.`,
      path: `/rashifal/${kind}/${slug}.html`,
      crumbs: [["Home", "/"], ["Rashifal", "/rashifal/"], [kind === "weekly" ? "Weekly" : "Monthly", `/rashifal/${kind}/`], [row.sign, `/rashifal/${kind}/${slug}.html`]],
      waText: `${row.sign} ${kind === "weekly" ? "Weekly" : "Monthly"} Rashifal (${period}): ${firstSentence}`,
      jsonld: [faqLdR(rashifalFaq)],
      related: [
        [`${row.sign} daily rashifal`, `/rashifal/daily/${slug}/`, "Today's Moon position and the day's ingresses for this sign, updated daily."],
        ["Sade Sati & Dhaiya 2026–2027", "/sade-sati-2026-2027/", "Saturn's windows by Moon sign, computed — check whether yours is running."],
        ["Daily Panchanga & Muhurta", "/panchang/", "Today's tithi, nakshatra and Rahu Kaal for your city."],
        ["Free Kundli Calculator", "/", "Your own chart — find the Moon sign this rashifal is read from."],
      ],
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
      <h2>All 12 Moon signs — this ${kind === "weekly" ? "week" : "month"}</h2>
      <ul class="tight">${res.rows.map((r2) => `<li><a href="/rashifal/${kind}/${slugify(r2.sign)}.html">${esc(r2.sign)} ${kind} rashifal</a></li>`).join("")}</ul>
      <p>More for ${esc(row.sign)}: <a href="/rashifal/daily/${slug}.html">${esc(row.sign)} daily rashifal — today</a> ·
      <a href="/rashifal/${other}/${slug}.html">${esc(row.sign)} ${other} rashifal</a></p>
      <h2>Questions people ask</h2>
      ${rashifalFaq.map((f) => `<h3>${esc(f.q)}</h3><p>${esc(f.a)}</p>`).join("")}
      <p><a class="cta" href="/">Your own kundli, dashas and transits — free</a></p>`,
    });
  }
  page(`rashifal/${kind}/index.html`, {
    title: `${kind === "weekly" ? "Weekly" : "Monthly"} Rashifal for All 12 Moon Signs | KundliVed`,
    description: `${kind === "weekly" ? "Weekly" : "Monthly"} rashifal for all 12 Moon signs, ${fmtPeriod(res.startISO, res.endISO, kind)}, each built from that sign's actual transit facts — printed alongside the reading.`,
    path: `/rashifal/${kind}/`,
    crumbs: [["Home", "/"], ["Rashifal", "/rashifal/"], [kind === "weekly" ? "Weekly" : "Monthly", `/rashifal/${kind}/`]],
    body: `
    <p class="kicker">Rashifal</p>
    <h1>${kind === "weekly" ? "Weekly" : "Monthly"} rashifal — ${fmtPeriod(res.startISO, res.endISO, kind)}</h1>
    <div class="card"><ul class="tight">${res.rows.map((r) => `<li><a href="/rashifal/${kind}/${slugify(r.sign)}.html">${esc(r.sign)}</a> — ${esc(r.text.split(". ")[0])}.</li>`).join("")}</ul></div>
    <p>Shorter or longer view? The <a href="/rashifal/daily/index.html">daily rashifal</a> follows
    today's Moon for all twelve signs; the <a href="/rashifal/${other}/index.html">${other} rashifal</a>
    reads the same transits over the ${other === "weekly" ? "week" : "month"}.</p>`,
  });
}
page("rashifal/index.html", {
  title: "Rashifal — Weekly & Monthly, All 12 Moon Signs | KundliVed",
  description: "KundliVed's daily, weekly and monthly rashifal for all 12 Moon signs — every reading printed with the transit facts it was built from.",
  path: "/rashifal/",
  crumbs: [["Home", "/"], ["Rashifal", "/rashifal/"]],
  body: `
  <p class="kicker">Rashifal</p>
  <h1>Rashifal, with its working shown</h1>
  <p>Most rashifal pages ask you to trust the words. Ours print the transits underneath —
  Saturn's, Jupiter's, Rahu's and Ketu's houses from your Moon sign, and every sign change
  inside the period with its date.</p>
  <ul class="tight">
    <li><a href="/rashifal/daily/">Daily rashifal</a> — today's Moon, nakshatra and ingresses, for ${fmtDateLong(GEN_DATE)}</li>
    <li><a href="/rashifal/weekly/">Weekly rashifal</a> — ${fmtPeriod(rashifalSets.weekly.startISO, rashifalSets.weekly.endISO, "weekly")}</li>
    <li><a href="/rashifal/monthly/">Monthly rashifal</a> — ${fmtPeriod(rashifalSets.monthly.startISO, rashifalSets.monthly.endISO, "monthly")}</li>
    <li><a href="/#daily">Daily rashifal for all 12 signs, live in the app</a></li>
  </ul>`,
});

/* ------------------------------------------------------------------ */
/* 4b. Daily rashifal (SEO Round 2) — EVERGREEN pages only: one URL    */
/* per sign, recomputed in place every day. No dated archive pages:    */
/* the Round 2 design (owner decision, Dec 9, following the external   */
/* review's scaled-content warning) keeps the daily family at 12 EN +  */
/* 12 HI evergreen pages. Every page leads with the day's computed     */
/* transit facts — the Moon's sign, nakshatra and pada, its ingress    */
/* time if it changes sign, the slow grahas' houses, any other         */
/* ingress today, and Delhi's tithi / Rahu Kaal / Abhijit windows —    */
/* and dailyRashifal assembles the reading from those same facts.      */
/* ------------------------------------------------------------------ */
{
  const anchor = { y: GY, m: GM, d: GD };
  const dateLong = fmtDateLong(GEN_DATE);
  const dateShort = fmtDateShort(GEN_DATE);
  const wd = new Date(Date.UTC(GY, GM - 1, GD)).getUTCDay();
  const dateHi = `${VARA_BY_LANG.hi[wd]}, ${GD} ${MONTHS_BY_LANG.hi[GM - 1]} ${GY}`;
  const delhi = computeDayFull(engine, DELHI, GY, GM, GD);
  const pakshaEn = delhi.tithiNo === 15 ? "Purnima" : delhi.tithiNo === 30 ? "Amavasya" : delhi.tithiNo < 15 ? "Shukla Paksha" : "Krishna Paksha";
  const tithiHi = `${delhi.tithiNo <= 15 ? "शुक्ल पक्ष" : "कृष्ण पक्ष"} ${TITHI_BY_LANG.hi[delhi.tithiNo - 1]}`;
  const DAILY_FAQ = [
    { q: "What is daily rashifal based on?", a: "On the Moon sign (Chandra rashi). The day's reading follows the Moon — its sign and nakshatra today and any sign change during the day, with its exact time — set against the slow transits of Saturn, Jupiter, Rahu and Ketu counted from your Moon sign. Every position on the page is computed with the Swiss Ephemeris (sidereal, Lahiri ayanamsa) and printed in the facts table." },
    { q: "Why is the daily reading read from the Moon sign?", a: "The Moon is the fastest graha — it changes sign about every 2¼ days and nakshatra roughly every day — so it is the one whose position meaningfully changes from one day to the next. The classical rashifal tradition reads the day from the Moon sign, and this page is built around the Moon's actual position today." },
    { q: "When is this page updated?", a: "Every day. This URL always shows the current date's transits — the page is recomputed in place, so a bookmark or a search result never lands on a stale date, and there are no dated archive copies." },
    { q: "What are today's favourable and avoid windows?", a: `The panchanga's daily windows are printed on this page for Delhi: Rahu Kaal (${delhi.rahuKaal} today) is the segment tradition avoids for new beginnings, and the Abhijit midday muhurta (${delhi.abhijitMuhurta || "not defined today"}) is the one it favours. The same windows for 300+ cities are on the Panchanga hub.` },
  ];
  const DAILY_FAQ_HI = [
    { q: "दैनिक राशिफल किस आधार पर बनता है?", a: "चंद्र राशि के आधार पर। दिन का पठन चन्द्र के अनुसार चलता है — आज उसकी राशि और नक्षत्र, तथा दिन में राशि-परिवर्तन हो तो उसका ठीक समय — और साथ में शनि, गुरु, राहु और केतु के धीमे गोचर, आपकी चंद्र राशि से गिने हुए। पृष्ठ की हर स्थिति स्विस एफ़ेमेरिस (निरयन, लाहिरी अयनांश) से गणना करके तथ्य-तालिका में छापी गई है।" },
    { q: "दैनिक पठन चंद्र राशि से क्यों पढ़ा जाता है?", a: "चन्द्र सबसे तीव्र गति का ग्रह है — वह लगभग हर 2¼ दिन में राशि और लगभग हर दिन नक्षत्र बदलता है — इसलिए वही एक है जिसकी स्थिति दिन-प्रतिदिन सार्थक रूप से बदलती है। शास्त्रीय राशिफल परम्परा दिन को चंद्र राशि से ही पढ़ती है, और यह पृष्ठ आज की वास्तविक चंद्र-स्थिति पर बना है।" },
    { q: "यह पृष्ठ कब अद्यतन होता है?", a: "हर दिन। यह URL हमेशा वर्तमान तिथि के गोचर दिखाता है — पृष्ठ उसी स्थान पर पुनः गणना होकर बदलता है, इसलिए बुकमार्क या खोज-परिणाम कभी पुरानी तिथि पर नहीं पहुँचता, और तिथि-वार संग्रह प्रतियाँ नहीं बनतीं।" },
    { q: "आज के शुभ और वर्जित समय-खंड कौन से हैं?", a: `पंचांग के दैनिक समय-खंड इस पृष्ठ पर दिल्ली के लिए छपे हैं: राहु काल (आज ${delhi.rahuKaal}) वह खंड है जिसे परम्परा नए आरंभ के लिए वर्जित मानती है, और अभिजित मध्याह्न मुहूर्त (${delhi.abhijitMuhurta || "आज परिभाषित नहीं"}) वह है जिसे वह शुभ मानती है। 300+ नगरों के यही खंड पंचांग केंद्र पर हैं।` },
  ];
  const stripEn = `
      <h2>Today's panchanga facts (Delhi, IST)</h2>
      <div class="facts">
        <div class="fact"><div class="k">Tithi</div><div class="v">${pakshaEn} ${esc(delhi.tithi)}</div></div>
        <div class="fact"><div class="k">Nakshatra</div><div class="v">${esc(delhi.nakshatra.name)} · Pada ${delhi.nakshatra.pada}</div></div>
        <div class="fact"><div class="k">Sunrise · Sunset</div><div class="v">${delhi.sunrise} · ${delhi.sunset}</div></div>
        <div class="fact"><div class="k">Rahu Kaal</div><div class="v">${delhi.rahuKaal}</div></div>
        <div class="fact"><div class="k">Abhijit Muhurta</div><div class="v">${delhi.abhijitMuhurta || "—"}</div></div>
      </div>`;
  const stripHi = `
      <h2>आज के पंचांग तथ्य (दिल्ली, IST)</h2>
      <div class="facts">
        <div class="fact"><div class="k">तिथि</div><div class="v">${tithiHi}</div></div>
        <div class="fact"><div class="k">नक्षत्र</div><div class="v">${esc(NAKSHATRAS_HI[NAKSHATRAS.indexOf(delhi.nakshatra.name)] || delhi.nakshatra.name)} · चरण ${delhi.nakshatra.pada}</div></div>
        <div class="fact"><div class="k">सूर्योदय · सूर्यास्त</div><div class="v">${delhi.sunrise} · ${delhi.sunset}</div></div>
        <div class="fact"><div class="k">राहु काल</div><div class="v">${delhi.rahuKaal}</div></div>
        <div class="fact"><div class="k">अभिजित मुहूर्त</div><div class="v">${delhi.abhijitMuhurta || "—"}</div></div>
      </div>`;
  const resEn = computeDailyRashifal(engine, anchor, "en");
  const resHi = computeDailyRashifal(engine, anchor, "hi");
  const moonEn = resEn.moon, moonHi = resHi.moon;

  for (let s = 0; s < 12; s++) {
    const row = resEn.rows[s];
    const slug = slugify(row.sign);
    const f = row.facts;
    const factRows = f.slow.map((x) => `<tr><td>${esc(x.planet)}</td><td>${esc(x.signName)}</td><td>${x.house}</td></tr>`).join("");
    page(`rashifal/daily/${slug}.html`, {
      title: `${row.sign} Daily Rashifal — ${dateShort}`,
      description: `${row.sign} daily rashifal, ${dateShort}: Moon in ${f.moon.signName} (${f.moon.nakshatra}), the slow transits' houses from your Moon sign — facts printed.`,
      path: `/rashifal/daily/${slug}.html`,
      crumbs: [["Home", "/"], ["Rashifal", "/rashifal/"], ["Daily", "/rashifal/daily/"], [row.sign, `/rashifal/daily/${slug}.html`]],
      waText: `${row.sign} Daily Rashifal (${dateLong}): ${row.text.split(". ")[0]}.`,
      jsonld: [faqLdR(DAILY_FAQ)],
      alternates: [
        { hreflang: "en", href: `/rashifal/daily/${slug}/` },
        { hreflang: "hi", href: `/hi/rashifal/daily/${slug}/` },
        { hreflang: "mr", href: `/mr/rashifal/daily/${slug}/` },
        { hreflang: "x-default", href: `/rashifal/daily/${slug}/` },
      ],
      related: [
        [`${row.sign} weekly rashifal`, `/rashifal/weekly/${slug}/`, "The same transits read over the week."],
        [`${row.sign} monthly rashifal`, `/rashifal/monthly/${slug}/`, "The same transits read over the month."],
        ["Daily Panchanga & Muhurta", "/panchang/", "Today's tithi, nakshatra and Rahu Kaal for your city."],
        ["Free Kundli Calculator", "/", "Your own chart — find the Moon sign this rashifal is read from."],
      ],
      body: `
      <p class="kicker">Daily Rashifal · Moon-sign (Chandra Rashi)</p>
      <h1>${esc(row.sign)} — Daily Rashifal, ${dateLong}</h1>
      <p>${esc(row.text)}</p>
      <h2>The transit facts behind today's reading</h2>
      <p class="muted">Positions at 00:00 IST today, sidereal (Lahiri); ingress times IST.
      Houses are counted from your Moon sign, ${esc(row.sign)}. The slow grahas frame the season —
      the Moon makes the day, which is why this page leads with it.</p>
      <table class="data"><thead><tr><th>Graha</th><th>Position today</th><th>House from ${esc(row.sign)}</th></tr></thead>
      <tbody>
      <tr><td>Moon</td><td>${esc(f.moon.signName)} — ${esc(f.moon.nakshatra)}, pada ${f.moon.pada}${f.moon.ingress ? ` → enters ${esc(SIGNS[f.moon.ingress.toSign])} at ${f.moon.ingress.time} IST` : ""}</td><td>${f.moon.house}${f.moon.ingress ? ` → ${f.moon.ingress.house}` : ""}</td></tr>
      ${factRows}
      </tbody></table>
      ${f.ingresses.length ? `<p>Also today: ${f.ingresses.map((g) => `${esc(g.planet)} enters ${esc(SIGNS[g.toSign])} at ${g.time} IST`).join("; ")}.</p>` : ""}
      ${stripEn}
      <h2>All 12 Moon signs — today</h2>
      <ul class="tight">${resEn.rows.map((r2) => `<li><a href="/rashifal/daily/${slugify(r2.sign)}.html">${esc(r2.sign)} daily rashifal</a></li>`).join("")}</ul>
      <p>More for ${esc(row.sign)}: <a href="/rashifal/weekly/${slug}.html">${esc(row.sign)} weekly rashifal</a> ·
      <a href="/rashifal/monthly/${slug}.html">${esc(row.sign)} monthly rashifal</a> ·
      <a href="/hi/rashifal/daily/${slug}.html">यह राशिफल हिन्दी में</a></p>
      <h2>Questions people ask</h2>
      ${DAILY_FAQ.map((x) => `<h3>${esc(x.q)}</h3><p>${esc(x.a)}</p>`).join("")}
      <p><a class="cta" href="/">Your own kundli, dashas and transits — free</a></p>`,
    });

    const rowH = resHi.rows[s];
    const fh = rowH.facts;
    const factRowsHi = fh.slow.map((x) => `<tr><td>${esc(PLANETS_HI[x.planet])}</td><td>${esc(SIGNS_HI[x.sign])}</td><td>${x.house}</td></tr>`).join("");
    page(`hi/rashifal/daily/${slug}.html`, {
      title: `${rowH.signHi} दैनिक राशिफल — ${dateHi}`,
      description: `${rowH.signHi} दैनिक राशिफल, ${dateHi}: चन्द्र ${fh.moon.signNameHi} राशि में (${fh.moon.nakshatraHi}), शनि, गुरु, राहु, केतु के भाव आपकी चंद्र राशि से — तथ्यों सहित।`,
      path: `/hi/rashifal/daily/${slug}.html`,
      lang: "hi",
      crumbs: [["मुख्य पृष्ठ", "/hi/"], ["राशिफल", "/rashifal/"], ["दैनिक", "/hi/rashifal/daily/"], [rowH.signHi, `/hi/rashifal/daily/${slug}.html`]],
      waText: `${rowH.signHi} दैनिक राशिफल (${dateHi}): ${rowH.text.split("।")[0]}।`,
      jsonld: [faqLdR(DAILY_FAQ_HI)],
      alternates: [
        { hreflang: "en", href: `/rashifal/daily/${slug}/` },
        { hreflang: "hi", href: `/hi/rashifal/daily/${slug}/` },
        { hreflang: "mr", href: `/mr/rashifal/daily/${slug}/` },
        { hreflang: "x-default", href: `/rashifal/daily/${slug}/` },
      ],
      related: [
        [`${row.sign} weekly rashifal (English)`, `/rashifal/weekly/${slug}/`, "The same transits read over the week."],
        [`${row.sign} monthly rashifal (English)`, `/rashifal/monthly/${slug}/`, "The same transits read over the month."],
        ["Daily Panchanga & Muhurta", "/panchang/", "Today's tithi, nakshatra and Rahu Kaal for your city."],
        ["Free Kundli Calculator", "/", "Your own chart — find the Moon sign this rashifal is read from."],
      ],
      body: `
      <p class="kicker">दैनिक राशिफल · चंद्र राशि</p>
      <h1>${esc(rowH.signHi)} — दैनिक राशिफल, ${dateHi}</h1>
      <p>${esc(rowH.text)}</p>
      <h2>आज के पठन के पीछे के गोचर तथ्य</h2>
      <p class="muted">स्थितियाँ आज 00:00 IST पर, निरयन (लाहिरी); प्रवेश-समय IST में।
      भाव आपकी चंद्र राशि, ${esc(rowH.signHi)}, से गिने गए हैं। धीमे ग्रह ऋतु का ढाँचा बनाते हैं —
      दिन चन्द्र बनाता है, इसलिए यह पृष्ठ उसी से शुरू होता है।</p>
      <table class="data"><thead><tr><th>ग्रह</th><th>आज की स्थिति</th><th>${esc(rowH.signHi)} से भाव</th></tr></thead>
      <tbody>
      <tr><td>चन्द्र</td><td>${esc(fh.moon.signNameHi)} — ${esc(fh.moon.nakshatraHi)}, चरण ${fh.moon.pada}${fh.moon.ingress ? ` → ${fh.moon.ingress.time} IST पर ${esc(SIGNS_HI[fh.moon.ingress.toSign])} में प्रवेश` : ""}</td><td>${fh.moon.house}${fh.moon.ingress ? ` → ${fh.moon.ingress.house}` : ""}</td></tr>
      ${factRowsHi}
      </tbody></table>
      ${fh.ingresses.length ? `<p>आज ही: ${fh.ingresses.map((g) => `${esc(PLANETS_HI[g.planet])} ${g.time} IST पर ${esc(SIGNS_HI[g.toSign])} में प्रवेश करता है`).join("; ")}।</p>` : ""}
      ${stripHi}
      <h2>सभी 12 चंद्र राशियाँ — आज</h2>
      <ul class="tight">${resHi.rows.map((r2) => `<li><a href="/hi/rashifal/daily/${slugify(r2.sign)}.html">${esc(r2.signHi)} दैनिक राशिफल</a></li>`).join("")}</ul>
      <p>${esc(rowH.signHi)} के लिए और: <a href="/rashifal/weekly/${slug}.html">साप्ताहिक राशिफल (English)</a> ·
      <a href="/rashifal/monthly/${slug}.html">मासिक राशिफल (English)</a> ·
      <a href="/rashifal/daily/${slug}.html">This rashifal in English</a></p>
      <h2>लोग क्या पूछते हैं</h2>
      ${DAILY_FAQ_HI.map((x) => `<h3>${esc(x.q)}</h3><p>${esc(x.a)}</p>`).join("")}
      <p><a class="cta" href="/">अपनी कुंडली, दशा और गोचर — निःशुल्क</a></p>`,
    });
  }

  page("rashifal/daily/index.html", {
    title: `Daily Rashifal — All 12 Moon Signs, ${dateShort} | KundliVed`,
    description: `Daily rashifal for ${dateLong}: the Moon in ${moonEn.signName} (${moonEn.nakshatra}), all 12 Moon signs with the day's transit facts printed — updated daily.`,
    path: "/rashifal/daily/",
    crumbs: [["Home", "/"], ["Rashifal", "/rashifal/"], ["Daily", "/rashifal/daily/"]],
    alternates: [
      { hreflang: "en", href: "/rashifal/daily/" },
      { hreflang: "hi", href: "/hi/rashifal/daily/" },
      { hreflang: "mr", href: "/mr/rashifal/daily/" },
      { hreflang: "x-default", href: "/rashifal/daily/" },
    ],
    body: `
    <p class="kicker">Daily Rashifal · Moon-sign (Chandra Rashi)</p>
    <h1>Daily rashifal — ${dateLong}</h1>
    <p>The Moon is in <strong>${esc(moonEn.signName)}</strong> today, in ${esc(moonEn.nakshatra)} nakshatra${moonEn.ingress ? `, and enters <strong>${esc(SIGNS[moonEn.ingress.toSign])}</strong> at ${moonEn.ingress.time} IST` : ""}.
    Each sign's page below is built from that position and the day's slow transits — the facts are
    printed on the page, not just the words. This page is recomputed every day; there are no
    dated archive copies.</p>
    <div class="card"><ul class="tight">${resEn.rows.map((r) => `<li><a href="/rashifal/daily/${slugify(r.sign)}.html">${esc(r.sign)}</a> — ${esc(r.text.split(". ")[0])}.</li>`).join("")}</ul></div>
    ${stripEn}
    <p>Longer views: <a href="/rashifal/weekly/index.html">weekly rashifal</a> ·
    <a href="/rashifal/monthly/index.html">monthly rashifal</a> · <a href="/hi/rashifal/daily/index.html">दैनिक राशिफल हिन्दी में</a></p>`,
  });
  page("hi/rashifal/daily/index.html", {
    title: `दैनिक राशिफल — सभी 12 चंद्र राशियाँ, ${GD} ${MONTHS_BY_LANG.hi[GM - 1]} ${GY}`,
    description: `दैनिक राशिफल, ${dateHi}: चन्द्र ${moonHi.signNameHi} राशि में (${moonHi.nakshatraHi}) — सभी 12 चंद्र राशियों के आज के गोचर तथ्य सहित, प्रतिदिन अद्यतन।`,
    path: "/hi/rashifal/daily/",
    lang: "hi",
    crumbs: [["मुख्य पृष्ठ", "/hi/"], ["राशिफल", "/rashifal/"], ["दैनिक", "/hi/rashifal/daily/"]],
    alternates: [
      { hreflang: "en", href: "/rashifal/daily/" },
      { hreflang: "hi", href: "/hi/rashifal/daily/" },
      { hreflang: "mr", href: "/mr/rashifal/daily/" },
      { hreflang: "x-default", href: "/rashifal/daily/" },
    ],
    body: `
    <p class="kicker">दैनिक राशिफल · चंद्र राशि</p>
    <h1>दैनिक राशिफल — ${dateHi}</h1>
    <p>चन्द्र आज <strong>${esc(moonHi.signNameHi)}</strong> राशि में है, ${esc(moonHi.nakshatraHi)} नक्षत्र में${moonHi.ingress ? `, और ${moonHi.ingress.time} IST पर <strong>${esc(SIGNS_HI[moonHi.ingress.toSign])}</strong> राशि में प्रवेश करेगा` : ""}।
    नीचे हर राशि का पृष्ठ इसी स्थिति और दिन के धीमे गोचरों से बना है — तथ्य पृष्ठ पर छपे हैं,
    केवल शब्द नहीं। यह पृष्ठ हर दिन पुनः गणना होता है; तिथि-वार संग्रह प्रतियाँ नहीं बनतीं।</p>
    <div class="card"><ul class="tight">${resHi.rows.map((r) => `<li><a href="/hi/rashifal/daily/${slugify(r.sign)}.html">${esc(r.signHi)}</a> — ${esc(r.text.split("।")[0])}।</li>`).join("")}</ul></div>
    ${stripHi}
    <p>दीर्घ दृश्य: <a href="/rashifal/weekly/index.html">साप्ताहिक राशिफल (English)</a> ·
    <a href="/rashifal/monthly/index.html">मासिक राशिफल (English)</a> · <a href="/rashifal/daily/index.html">Daily rashifal in English</a></p>`,
  });
}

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
/* ---- F2: Nakshatra + Rashi hubs (upgraded reference pages) --------
 * The Phase C nakshatra pages were span/lord stubs. The F round
 * upgrades them in place (same URLs, no duplicates) to full
 * reference pages — 400+ unique words each: computed quick facts,
 * the classical deity/symbol/gana attributions (the nakshatra lists
 * of the Taittiriya tradition, as tabulated in the muhurta texts),
 * traditional associations in plain words, the calculation method
 * with the star's own numbers, a matching link, a 4-question FAQ,
 * and prev/next navigation. Rashi pages follow the same pattern.
 * Traditional meanings are labelled for study and guidance only;
 * nothing here is a prediction. */
const NAK_META = [
  ["Ashvins, the divine physicians", "a horse's head", "Deva", "the twin horsemen who arrive before the dawn — the tradition links this star with beginnings, speed and the healing arts, and it is the first station of the Moon's monthly round."],
  ["Yama, lord of dharma and the ancestors", "a yoni, the vessel of birth", "Manushya", "the vessel that carries life forward — the tradition links Bharani with creation, restraint and the strength to bear weight, and its deity Yama with duty and consequence."],
  ["Agni, the sacred fire", "a razor, or a flame", "Rakshasa", "the fire that cooks, purifies and cuts — the tradition links Krittika with sharpness, appetite and purification, and its six stars are the Pleiades, mothers of Kartikeya in the old stories."],
  ["Brahma (Prajapati), the creator", "a cart, or a chariot", "Manushya", "the cart that carries the harvest home — the tradition links Rohini with growth, beauty, fertility and steady accumulation; the Moon is said to favour this station above the others."],
  ["Soma, the Moon and the sacred draught", "a deer's head", "Deva", "the deer's head, ever alert and ever moving — the tradition links Mrigashira with searching, gentleness and curiosity, a star of travellers and seekers."],
  ["Rudra, the storm form of Shiva", "a teardrop", "Manushya", "the teardrop of the storm — the tradition links Ardra with intensity, effort after sorrow and renewal; its bright star is the one western astronomy calls Betelgeuse."],
  ["Aditi, mother of the gods", "a quiver of arrows, or a house", "Deva", "the house that shelters and the quiver that provides — the tradition links Punarvasu with return, restoration and the homecoming after a journey or a loss."],
  ["Brihaspati, preceptor of the gods", "a flower, or a cow's udder", "Deva", "the nourishing flower — the classical lists call Pushya the finest of the nakshatras for beginning undertakings, and the tradition links it with devotion, teaching and quiet prosperity."],
  ["the Nagas, the serpent deities", "a coiled serpent", "Rakshasa", "the serpent's embrace — the tradition links Ashlesha with intuition, intensity and things hidden; its stars form the head of the water-snake Hydra."],
  ["the Pitris, the deified ancestors", "a throne, or a palanquin", "Rakshasa", "the ancestral throne — the tradition links Magha with lineage, authority and the weight of what is inherited, and its bright star is Regulus."],
  ["Bhaga, god of fortune and delight", "a hammock, the front legs of a bed", "Manushya", "the hammock of rest and pleasure — the tradition links Purva Phalguni with love, leisure, creativity and the enjoyment of what earlier effort earned."],
  ["Aryaman, god of contracts and companionship", "the back legs of a bed", "Manushya", "the bed completed — the tradition links Uttara Phalguni with partnership, patronage and lasting agreements; what is begun here is traditionally expected to endure."],
  ["Savitar, the Sun as impeller", "a hand, or a fist", "Deva", "the open hand — the tradition links Hasta with skill, craft, resourcefulness and work done by one's own hands; its five stars are the fingers themselves."],
  ["Vishwakarma (Tvashtar), the divine architect", "a bright pearl, or a jewel", "Rakshasa", "the single bright jewel — the tradition links Chitra with form, artistry and the making of beautiful things; its star is Spica, the ear of grain in the Virgin's hand."],
  ["Vayu, the wind", "a young sprout swaying in the wind", "Deva", "the sprout that bends and does not break — the tradition links Swati with independence, flexibility and learning to move with changing weather; its star is Arcturus."],
  ["Indra and Agni together", "a triumphal arch, or a potter's wheel", "Rakshasa", "the arch of victory — the tradition links Vishakha with ambition, purpose and the patience to split effort between two goals before one wins out."],
  ["Mitra, god of friendship and alliance", "a lotus, or a staff", "Deva", "the lotus of friendship — the tradition links Anuradha with discipline, devotion and success earned far from home; it follows Vishakha as effort follows ambition."],
  ["Indra, king of the gods", "an umbrella, or a circular amulet", "Rakshasa", "the umbrella of rank — the tradition links Jyeshtha, 'the eldest', with seniority, protection and responsibility carried for others, sometimes before oneself."],
  ["Nirriti, goddess of dissolution", "a bunch of tied roots", "Rakshasa", "the tied roots — the tradition links Moola, 'the root', with uprooting, investigation and getting to the bottom of things; it sits at the galactic centre's direction."],
  ["Apas, the waters", "a fan, or a winnowing basket", "Manushya", "the winnowing fan over water — the tradition links Purva Ashadha with pride, emotional depth and the conviction that does not yield; Venus is its classical ruling planet."],
  ["the Vishvadevas, the universal gods", "an elephant's tusk, or a small bed", "Manushya", "the tusk that does not bend — the tradition links Uttara Ashadha with integrity, endurance and victories that last; it is called the universal star in the old lists."],
  ["Vishnu, the preserver", "an ear, or three footprints", "Deva", "the listening ear — the tradition links Shravana with learning by hearing, reputation and teaching; the three footprints are Vishnu's three strides across the worlds."],
  ["the eight Vasus, gods of the elements", "a drum, or a flute", "Rakshasa", "the drum that gathers the crowd — the tradition links Dhanishta with music, rhythm, community and wealth that comes through the group rather than alone."],
  ["Varuna, lord of the waters and the night sky", "an empty circle", "Rakshasa", "the empty circle that contains everything — the tradition links Shatabhisha with healing, secrecy, research and the hundred physicians of Varuna's court."],
  ["Aja Ekapada, the one-footed goat", "the front legs of a funeral cot, or a sword", "Manushya", "the sword at the cot's front — the tradition links Purva Bhadrapada with intensity, transformation and the fire that ends one form so another can begin."],
  ["Ahirbudhnya, the serpent of the depths", "the back legs of a funeral cot", "Manushya", "the serpent in the deep water — the tradition links Uttara Bhadrapada with depth, stillness, kundalini imagery and the patience of things that move slowly and surely."],
  ["Pushan, god of travellers and nourishment", "a pair of fish, or a small drum", "Deva", "the two fish swimming together — the tradition links Revati, the last station, with journeys completed, nourishment and a safe arrival; the Moon leaves it and begins the round again."],
];
const faqPageLd = (faq) => ({ "@type": "FAQPage", mainEntity: faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) });
const ordSuffix = (num) => (num % 10 === 1 && num !== 11) ? "st" : (num % 10 === 2 && num !== 12) ? "nd" : (num % 10 === 3 && num !== 13) ? "rd" : "th";
const NAK_ARTICLE_LD = (name, desc, slug) => ({
  "@type": "Article",
  headline: `${name} Nakshatra — Lord, Deity, Padas & Name Syllables`,
  description: desc,
  mainEntityOfPage: SITE + `/nakshatra/${slug}/`,
  author: { "@type": "Organization", name: "KundliVed", url: SITE + "/" },
  publisher: { "@type": "Organization", name: "KundliVed", url: SITE + "/" },
});
for (let n = 0; n < 27; n++) {
  const info = nakshatraInfo(n);
  const slug = slugify(info.name);
  const [deity, symbol, gana, note] = NAK_META[n];
  const prev = nakshatraInfo((n + 26) % 27), next = nakshatraInfo((n + 1) % 27);
  let desc = `${info.name} nakshatra: ruled by ${info.lord}, deity ${deity.split(",")[0]}, symbol ${symbol}. Four padas, navamsa signs and name syllables — computed by KundliVed.`;
  if (desc.length > 152) desc = `${info.name} nakshatra: ruled by ${info.lord}, deity ${deity.split(",")[0]}. Four padas, navamsa signs and name syllables — computed by KundliVed.`;
  const faq = [
    { q: `What is the ${info.name} nakshatra?`, a: `${info.name} is nakshatra ${n + 1} of the 27 — the Moon's station spanning ${fmtArc(info.startDeg)} to ${fmtArc(info.endDeg)} of the sidereal zodiac, across ${info.signsSpanned.join(" and ")}. Its Vimshottari lord is ${info.lord}, so a person born with the Moon here begins the dasha sequence with ${info.lord}'s period.` },
    { q: `Who is the deity of ${info.name}, and what is its symbol?`, a: `The classical nakshatra lists name ${deity} as the deity of ${info.name}, and its symbol is ${symbol}. Its gana (temperament class) is ${gana}. These attributions come from the tradition's own tables and are given for study and guidance only.` },
    { q: `What are the four padas of ${info.name} and their name syllables?`, a: `Each pada covers 3°20′: pada 1 (${fmtArc(info.padas[0].startDeg)}–${fmtArc(info.padas[0].endDeg)}, syllable ${info.padas[0].syllable}, navamsa ${info.padas[0].navamsaSign}), pada 2 (${info.padas[1].syllable}, navamsa ${info.padas[1].navamsaSign}), pada 3 (${info.padas[2].syllable}, navamsa ${info.padas[2].navamsaSign}) and pada 4 (${info.padas[3].syllable}, navamsa ${info.padas[3].navamsaSign}). The syllable is the classical starting sound suggested for a name when the Moon is in that pada.` },
    { q: `When is the Moon in ${info.name} next?`, a: `At sunrise in Delhi the Moon is next in ${info.name} on ${(nakNext.get(info.name) || []).map(fmtDateLong).join("; ") || "—"}. The Moon crosses each nakshatra in a little over a day, so it returns roughly every 27⅓ days; KundliVed computes these dates from the ephemeris, never from a printed table.` },
  ];
  page(`nakshatra/${slug}.html`, {
    title: `${info.name} Nakshatra — Lord & Deity | KundliVed`,
    description: desc,
    path: `/nakshatra/${slug}.html`,
    crumbs: [["Home", "/"], ["Nakshatras", "/nakshatra/"], [info.name, `/nakshatra/${slug}.html`]],
    jsonld: [NAK_ARTICLE_LD(info.name, desc, slug), faqPageLd(faq)],
    waText: `${info.name} nakshatra — lord ${info.lord}, deity ${deity.split(",")[0]}, padas & syllables:`,
    related: [
      [`${prev.name} nakshatra`, `/nakshatra/${slugify(prev.name)}/`, "The station before this one in the Moon's round."],
      [`${next.name} nakshatra`, `/nakshatra/${slugify(next.name)}/`, "The station after this one in the Moon's round."],
      ["Find your nakshatra by birth date", "/nakshatra-finder/", "A free on-device lookup — your Moon's nakshatra and rashi from your date of birth."],
      ["Kundli matching (Gun Milan)", "/kundli-matching/", "How the janma nakshatra is scored in Ashtakoota matching."],
    ],
    body: `
    <p class="kicker">Nakshatra ${n + 1} of 27</p>
    <h1>${esc(info.name)} Nakshatra</h1>
    <p>${esc(info.name)} is the ${n + 1}${ordSuffix(n + 1)} of the twenty-seven nakshatras — the
    lunar stations the Moon crosses on its monthly round of the sidereal zodiac. It spans
    ${fmtArc(info.startDeg)} to ${fmtArc(info.endDeg)}, lying across ${info.signsSpanned.join(" and ")},
    and its Vimshottari lord is ${esc(info.lord)}: a chart whose Moon stands here opens its dasha
    sequence with ${esc(info.lord)}'s period, the balance of that period set by how far the Moon has
    travelled through the star. In the classical lists its deity is ${esc(deity)} and its symbol is
    ${esc(symbol)} — ${esc(note)}</p>
    <h2>Quick facts</h2>
    <table class="data"><tbody>
      <tr><th>Ruling planet (Vimshottari lord)</th><td>${esc(info.lord)}</td></tr>
      <tr><th>Deity</th><td>${esc(deity)}</td></tr>
      <tr><th>Symbol</th><td>${esc(symbol)}</td></tr>
      <tr><th>Gana (temperament class)</th><td>${esc(gana)}</td></tr>
      <tr><th>Sidereal span</th><td>${fmtArc(info.startDeg)} – ${fmtArc(info.endDeg)} (${info.signsSpanned.join(" – ")})</td></tr>
      <tr><th>Name syllables (padas 1–4)</th><td>${info.padas.map((p) => esc(p.syllable)).join(" · ")}</td></tr>
      <tr><th>Moon here next (Delhi, at sunrise)</th><td>${(nakNext.get(info.name) || []).map(fmtDateLong).join("; ") || "—"}</td></tr>
    </tbody></table>
    <h2>Traditional associations</h2>
    <p>The associations printed for ${esc(info.name)} are the tradition's own
    characterisations, carried in the nakshatra lists and the muhurta literature that follows them.
    KundliVed prints them <em>for study and guidance only</em>: they describe the symbolism a
    classical astrologer would read from this station, not a promise about any person born under it.
    Two people with the Moon in ${esc(info.name)} can have entirely different charts — the nakshatra is one
    layer among the sign, the house, the lord's condition and the dasha running, and no honest
    reading stops at one layer.</p>
    <h2>The four padas</h2>
    <table class="data"><thead><tr><th>Pada</th><th>Span (sidereal)</th><th>Navamsa sign</th><th>Name syllable</th></tr></thead><tbody>
    ${info.padas.map((p) => `<tr><td>${p.pada}</td><td>${fmtArc(p.startDeg)} – ${fmtArc(p.endDeg)}</td><td>${esc(p.navamsaSign)}</td><td>${esc(p.syllable)}</td></tr>`).join("")}
    </tbody></table>
    <p>Each pada is one quarter of the star — 3°20′ of arc. The pada decides the Moon's navamsa
    (D9) sign, which is why two births in the same nakshatra can carry different navamsa charts,
    and it carries the classical name syllable: the sound a traditional naming (namkaran) would
    start from for a child born with the Moon in that quarter.</p>
    <h2>How KundliVed calculates it</h2>
    <p>The twenty-seven nakshatras are equal divisions of the sidereal circle: 360° ÷ 27 = 13°20′
    each, counted from 0° Aries sidereal. ${esc(info.name)} therefore begins where the Moon's sidereal
    longitude (Lahiri ayanamsa, Swiss Ephemeris) passes ${fmtArc(info.startDeg)} and ends at
    ${fmtArc(info.endDeg)}. KundliVed computes the Moon's longitude from the ephemeris for the
    exact moment asked — a birth moment for a janma nakshatra, sunrise for a panchanga day — and
    reads the station and pada straight off that longitude; the "Moon here next" dates above are
    found by scanning Delhi sunrises forward from today. The same code runs the
    <a href="/">free kundli calculator</a>, and its positions are verified against a published
    103-chart benchmark — see <a href="/method/">Method</a>.</p>
    <h2>${esc(info.name)} in matching</h2>
    <p>In Ashtakoota (Gun Milan) matching, the janma nakshatra drives three of the eight kootas —
    Gana (this star's class is ${esc(gana)}), Yoni and Nadi, the largest single score of the eight.
    KundliVed's <a href="/kundli-matching/">kundli matching tool</a> scores all eight from both
    charts and prints every rule it applies, including the classical cancellations.</p>
    <h2>Questions people ask</h2>
    ${faq.map((f) => `<h3>${esc(f.q)}</h3><p>${esc(f.a)}</p>`).join("")}
    <p><a href="/nakshatra/${slugify(prev.name)}/">← ${esc(prev.name)}</a> · <a href="/nakshatra/${slugify(next.name)}/">${esc(next.name)} →</a> · <a href="/nakshatra/">All 27 nakshatras</a></p>
    <p><a class="cta" href="/">Find your own Janma Nakshatra — free kundli</a></p>`,
  });
}
page("nakshatra/index.html", {
  title: "The 27 Nakshatras — Lords, Deities & Padas | KundliVed",
  description: "All 27 nakshatras: ruling planet, deity, symbol, gana, span, padas and name syllables — plus a free tool to find your nakshatra by birth date.",
  path: "/nakshatra/",
  crumbs: [["Home", "/"], ["Nakshatras", "/nakshatra/"]],
  waText: "The 27 nakshatras — lords, deities, padas & name syllables:",
  body: `
  <p class="kicker">Reference</p>
  <h1>The 27 nakshatras</h1>
  <p>The nakshatras are the twenty-seven equal stations of the Moon — 13°20′ each — laid over the
  twelve rashis. Your janma (birth) nakshatra, the station your Moon occupied at birth, starts your
  Vimshottari dasha sequence and carries the classical name syllable. Find yours with the
  <a href="/nakshatra-finder/">nakshatra-by-date finder</a>, or open any station below for its full
  reference page: lord, deity, symbol, gana, padas and the next dates the Moon is there.</p>
  <table class="data"><thead><tr><th>#</th><th>Nakshatra</th><th>Lord</th><th>Deity</th><th>Gana</th><th>Signs</th></tr></thead><tbody>
  ${Array.from({ length: 27 }, (_, n) => { const i = nakshatraInfo(n); return `<tr><td>${n + 1}</td><td><a href="/nakshatra/${slugify(i.name)}/">${esc(i.name)}</a></td><td>${esc(i.lord)}</td><td>${esc(NAK_META[n][0].split(",")[0])}</td><td>${esc(NAK_META[n][2])}</td><td>${i.signsSpanned.join("–")}</td></tr>`; }).join("")}
  </tbody></table>
  <p><a class="cta" href="/nakshatra-finder/">Find my nakshatra &amp; rashi by birth date</a></p>`,
});

/* ---- F2: the twelve rashi pages ---- */
const RASHI_META = [
  ["Mars", "Fire", "Movable", "the ram — the tradition reads Mesha as the sign of initiative and first impulse: cardinal fire, exalting the Sun, where the year of the sidereal zodiac begins."],
  ["Venus", "Earth", "Fixed", "the bull — the tradition reads Vrishabha as the sign of accumulation and sense: fixed earth, exalting the Moon, holding what Mesha's spark begins."],
  ["Mercury", "Air", "Dual", "the twins — the tradition reads Mithuna as the sign of exchange and curiosity: dual air, ruled by Mercury, learning by asking and by pairing opposites."],
  ["Moon", "Water", "Movable", "the crab — the tradition reads Karka as the sign of home and memory: cardinal water, the Moon's own sign, where Jupiter is exalted."],
  ["Sun", "Fire", "Fixed", "the lion — the tradition reads Simha as the sign of sovereignty and display: fixed fire, the Sun's own sign, the throne room of the zodiac."],
  ["Mercury", "Earth", "Dual", "the maiden — the tradition reads Kanya as the sign of discrimination and craft: dual earth, where Mercury is both ruler and exalted, sorting grain from husk."],
  ["Venus", "Air", "Movable", "the scales — the tradition reads Tula as the sign of balance and exchange: cardinal air, where Saturn is exalted and the Sun falls, weighing self against other."],
  ["Mars", "Water", "Fixed", "the scorpion — the tradition reads Vrischika as the sign of depth and secrecy: fixed water, where the Moon falls, guarding what the surface never shows."],
  ["Jupiter", "Fire", "Dual", "the archer — the tradition reads Dhanu as the sign of law, teaching and the far horizon: dual fire, Jupiter's sign, aiming the arrow at a distant truth."],
  ["Saturn", "Earth", "Movable", "the sea-goat — the tradition reads Makara as the sign of structure and ascent: cardinal earth, Saturn's sign, where Mars is exalted and ambition climbs slowly."],
  ["Saturn", "Air", "Fixed", "the water-bearer — the tradition reads Kumbha as the sign of the collective and the stored vessel: fixed air, Saturn's second sign, pouring out what was gathered for the group."],
  ["Jupiter", "Water", "Dual", "the two fish — the tradition reads Meena as the sign of dissolution and compassion: dual water, Jupiter's second sign, where Venus is exalted and the zodiac's round completes."],
];
for (let s = 0; s < 12; s++) {
  const sign = SIGNS[s];
  const slug = slugify(sign);
  const [lord, element, modality, note] = RASHI_META[s];
  const prev = SIGNS[(s + 11) % 12], next = SIGNS[(s + 1) % 12];
  const contained = [];
  for (let n = 0; n < 27; n++) {
    const inf = nakshatraInfo(n);
    /* A nakshatra belongs to a sign only if at least one pada STARTS in
       it (inspection find): the old overlap test also admitted a star
       whose end merely touches the sign boundary at 0°00′ — Jyeshtha
       ends exactly at Sagittarius 0° and was listed there with "all
       four padas", though every pada lies in Scorpio. Single-pada
       portions now read "pada N only", never "padas N–N". */
    const inSign = inf.padas.filter((p) => Math.floor(p.startDeg / 30) === s).length;
    if (inSign === 0) continue;
    let part;
    if (inSign === 4) part = "all four padas";
    else if (Math.floor(inf.startDeg / 30) === s) part = inSign === 1 ? "pada 1 only" : `padas 1–${inSign}`;
    else part = inSign === 1 ? "pada 4 only" : `padas ${5 - inSign}–4`;
    contained.push({ name: inf.name, slug: slugify(inf.name), part });
  }
  const desc = `${sign} rashi: lord ${lord}, ${element.toLowerCase()} sign, ${modality.toLowerCase()} quality. Holds ${contained.map((c) => c.name).join(", ")} — computed by KundliVed (whole-sign houses).`;
  const faq = [
    { q: `What is the ${sign} rashi?`, a: `${sign} is sign ${s + 1} of the twelve rashis — the sidereal sector from ${s * 30}° to ${(s + 1) * 30}°. It is a ${modality.toLowerCase()} ${element.toLowerCase()} sign ruled by ${lord}, and it holds ${contained.map((c) => c.name).join(", ")}.` },
    { q: `Which nakshatras fall in ${sign}?`, a: `${contained.map((c) => `${c.name} (${c.part})`).join("; ")}. A nakshatra is 13°20′ wide and a rashi is 30°, so most rashis hold two full nakshatras and parts of two more — the pada detail is on each nakshatra's own page.` },
    { q: `What does it mean if my Moon is in ${sign}?`, a: `It makes ${sign} your janma rashi (Moon sign) — the sign daily, weekly and monthly rashifal is read from, and the anchor for gochara (transit) counting in the Phaladeepika tradition. What it means in a full reading depends on the whole chart: the lord ${lord}'s placement, the house ${sign} falls in from your Lagna, and the dasha running. KundliVed's calculator shows all of it, computed — the traditional associations of the sign itself are given on this page for study and guidance only.` },
    { q: `How does KundliVed use the ${sign} sign?`, a: `KundliVed uses whole-sign houses: the sign holding the Lagna is the first house and each following sign the next house, so ${sign} is read by its position from the Lagna. All longitudes are sidereal (Lahiri ayanamsa) from the Swiss Ephemeris, verified against a published 103-chart benchmark.` },
  ];
  page(`rashi/${slug}.html`, {
    title: `${sign} Rashi — Lord, Element & Nakshatras | KundliVed`,
    description: desc,
    path: `/rashi/${slug}.html`,
    crumbs: [["Home", "/"], ["Rashis", "/rashi/"], [sign, `/rashi/${slug}.html`]],
    jsonld: [{ "@type": "Article", headline: `${sign} Rashi — Lord, Element, Nakshatras`, description: desc, mainEntityOfPage: SITE + `/rashi/${slug}/`, author: { "@type": "Organization", name: "KundliVed", url: SITE + "/" }, publisher: { "@type": "Organization", name: "KundliVed", url: SITE + "/" } }, faqPageLd(faq)],
    waText: `${sign} rashi — lord ${lord}, ${element}, ${modality}:`,
    related: [
      [`${prev} rashi`, `/rashi/${slugify(prev)}/`, "The sign before this one."],
      [`${next} rashi`, `/rashi/${slugify(next)}/`, "The sign after this one."],
      [`${sign} rashifal`, "/rashifal/", "Daily, weekly and monthly readings read from the Moon sign."],
      ["Find your rashi by birth date", "/nakshatra-finder/", "Your Moon sign (janma rashi) and nakshatra from your date of birth — on-device."],
    ],
    body: `
    <p class="kicker">Rashi ${s + 1} of 12</p>
    <h1>${esc(sign)} Rashi</h1>
    <p>${esc(sign)} is the ${s + 1}${ordSuffix(s + 1)} rashi — the sidereal sector from
    ${s * 30}° to ${(s + 1) * 30}° of the zodiac. Its lord is ${esc(lord)}; it is a ${esc(modality.toLowerCase())}
    ${esc(element.toLowerCase())} sign. The nakshatras ${contained.map((c) => c.name).join(", ")} fall wholly or partly
    inside it. In the classical picture it is ${esc(note)}</p>
    <h2>Quick facts</h2>
    <table class="data"><tbody>
      <tr><th>Lord (rashi pati)</th><td>${esc(lord)}</td></tr>
      <tr><th>Element</th><td>${esc(element)}</td></tr>
      <tr><th>Modality (quality)</th><td>${esc(modality)}${modality === "Movable" ? " (chara)" : modality === "Fixed" ? " (sthira)" : " (dwiswabhava)"}</td></tr>
      <tr><th>Sidereal span</th><td>${s * 30}° – ${(s + 1) * 30}°</td></tr>
      <tr><th>Nakshatras inside</th><td>${contained.map((c) => `<a href="/nakshatra/${c.slug}/">${esc(c.name)}</a>`).join(" · ")}</td></tr>
    </tbody></table>
    <h2>Traditional associations</h2>
    <p>Classically, ${esc(sign)} is ${esc(note)} These are the tradition's characterisations,
    printed <em>for study and guidance only</em>. A rashi never acts alone in a real chart: its lord's
    sign and house, the grahas standing in it, and the house it forms from the Lagna decide how —
    and how much — it speaks. KundliVed's <a href="/">free calculator</a> computes all of that from
    your birth moment; this page is the reference for the sign itself.</p>
    <h2>The nakshatras in ${esc(sign)}</h2>
    <table class="data"><thead><tr><th>Nakshatra</th><th>Portion in ${esc(sign)}</th><th>Lord</th></tr></thead><tbody>
    ${contained.map((c) => { const inf = nakshatraInfo(NAKSHATRAS.indexOf(c.name)); return `<tr><td><a href="/nakshatra/${c.slug}/">${esc(c.name)}</a></td><td>${esc(c.part)}</td><td>${esc(inf.lord)}</td></tr>`; }).join("")}
    </tbody></table>
    <h2>How KundliVed calculates it</h2>
    <p>Rashis are the twelve equal 30° divisions of the sidereal zodiac, counted from 0° Aries with
    the Lahiri ayanamsa applied to the Swiss Ephemeris longitudes. ${esc(sign)} is the sector a graha
    occupies when its sidereal longitude lies between ${s * 30}° and ${(s + 1) * 30}°. KundliVed uses
    whole-sign houses throughout: whichever rashi holds the Lagna is the first house, and ${esc(sign)}'s
    house is counted from there, sign by sign. Moon-sign readings (rashifal, gochara) count from the
    rashi holding the Moon instead. Every position is computed on-device or by this site's own
    generator from the same engine — and verified against the published
    <a href="/method/">103-chart benchmark</a>.</p>
    <h2>Questions people ask</h2>
    ${faq.map((f) => `<h3>${esc(f.q)}</h3><p>${esc(f.a)}</p>`).join("")}
    <p><a href="/rashi/${slugify(prev)}/">← ${esc(prev)}</a> · <a href="/rashi/${slugify(next)}/">${esc(next)} →</a> · <a href="/rashi/">All 12 rashis</a></p>
    <p><a class="cta" href="/">See ${esc(sign)} in your own chart — free kundli</a></p>`,
  });
}
page("rashi/index.html", {
  title: "The 12 Rashis — Lords, Elements & Nakshatras | KundliVed",
  description: "All twelve rashis (Vedic signs): lord, element, modality and the nakshatras each contains — with a free tool to find your own Moon sign by birth date.",
  path: "/rashi/",
  crumbs: [["Home", "/"], ["Rashis", "/rashi/"]],
  waText: "The 12 rashis — lords, elements & nakshatras:",
  body: `
  <p class="kicker">Reference</p>
  <h1>The 12 rashis</h1>
  <p>The rashis are the twelve 30° signs of the sidereal zodiac. The sign holding your Moon is your
  janma rashi — the sign rashifal is read from; the sign holding your Lagna frames the houses. Find
  yours with the <a href="/nakshatra-finder/">birth-date finder</a>, or open any sign for its full
  reference page.</p>
  <table class="data"><thead><tr><th>#</th><th>Rashi</th><th>Lord</th><th>Element</th><th>Modality</th></tr></thead><tbody>
  ${SIGNS.map((sign, s) => `<tr><td>${s + 1}</td><td><a href="/rashi/${slugify(sign)}/">${esc(sign)}</a></td><td>${esc(RASHI_META[s][0])}</td><td>${esc(RASHI_META[s][1])}</td><td>${esc(RASHI_META[s][2])}</td></tr>`).join("")}
  </tbody></table>
  <p><a class="cta" href="/nakshatra-finder/">Find my rashi &amp; nakshatra by birth date</a></p>`,
});
for (let t = 1; t <= 30; t++) {
  const info = tithiInfo(t);
  const slug = `${t}-${slugify(info.name)}`;
  page(`tithi/${slug}.html`, {
    title: `${info.paksha} ${info.name} Tithi (${t}) — Next Dates | KundliVed`,
    description: `Tithi ${t}, ${info.name}: ${info.paksha}, elongation ${info.elongStart}°–${info.elongEnd}°, karanas ${info.karanas.join(" and ")}. Next dates it prevails at Delhi sunrise — by KundliVed.`,
    path: `/tithi/${slug}.html`,
    crumbs: [["Home", "/"], ["Tithis", "/tithi/"], [`${info.name} (${t})`, `/tithi/${slug}.html`]],
    waText: `${info.name} tithi — next dates at sunrise in Delhi:`,
    related: [
      [`${tithiInfo(t === 1 ? 30 : t - 1).name} tithi`, `/tithi/${t === 1 ? 30 : t - 1}-${slugify(tithiInfo(t === 1 ? 30 : t - 1).name)}/`, "The tithi before this one."],
      [`${tithiInfo(t === 30 ? 1 : t + 1).name} tithi`, `/tithi/${t === 30 ? 1 : t + 1}-${slugify(tithiInfo(t === 30 ? 1 : t + 1).name)}/`, "The tithi after this one."],
      ["Daily Panchanga & Muhurta", "/panchang/", "Today's tithi, nakshatra and Rahu Kaal for your city."],
      ["Festival & Vrat Calendar", "/calendar/", "Festivals are fixed by tithi — see the deciding rule on every date."],
    ],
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
  title: "The 30 Tithis — Paksha, Karanas & Next Dates | KundliVed",
  description: "All 30 tithis of the lunar month: paksha, Moon–Sun elongation span, the karanas inside each, and the next dates each prevails at sunrise in Delhi.",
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
    description: "KundliVed's Learn library: guides to reading a birth chart — Sade Sati, Shadbala, nakshatras, dashas, ayanamsa, and how every number is verified.",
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
    title: "Daily Panchang & Muhurta — Tithi & Rahu Kaal | KundliVed",
    description: "Panchang & Muhurta for any place and date: tithi, nakshatra, yoga, karana, sunrise, Rahu Kaal, Yamaganda, Hora, Choghadiya — computed in your browser.",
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
    title: "Kundli Matching — Ashta Koota Gun Milan | KundliVed",
    description: "Compatibility matching: Ashta Koota 36-point Gun Milan with every koota explained, Mangal Dosha with cancellations, D9 synastry and dasha-sandhi overlap.",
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
    description: "Astrocartography: MC, IC, Ascendant and Descendant lines of all nine grahas on a world map, from your chart's coordinates — tap any place to see its lines.",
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
    title: "Method — Standards & the 103-Chart Benchmark | KundliVed",
    description: "How KundliVed calculates: Swiss Ephemeris 3.02.00, Lahiri ayanamsa, mean-node default, PyJHora conventions, a 103-chart benchmark and a corrections log.",
    h1: "Method — Open Astronomical Standards",
    cta: ["/#method", "Read the full Method & Audit view"],
    body: `<p>Every KundliVed chart states its own settings: the ayanamsa and its value to the
    arc-second, the node convention (mean by default, true selectable), the house system, the
    engine and ephemeris basis, and a Chart Receipt with the Julian Day and the timezone
    actually applied. The engine is Swiss Ephemeris 3.02.00 (ephemeris basis JPL DE441, built-in ephemeris 1200–2400; births whose UTC moment falls in 1200–2399),
    run entirely in your browser; the conventions mirror PyJHora 5.0.8.</p>
    <p>Verification is published, not promised: a <strong>103-chart golden benchmark</strong>
    (edge cases — polar births, eclipse births, DST gaps, LMT offsets, years 1200 and 2300, plus one year-1000 case listed as skipped, outside the ephemeris range)
    passes at a 0.02° tolerance on every computed case, an independent Skyfield + JPL DE440 oracle ladder fences the
    engine from a second direction, and every confirmed error is entered in the public
    corrections log with its before/after values.</p>`,
    hiBody: `<p>हर KundliVed कुंडली अपनी सेटिंग्स स्वयं छापती है — अयनांश का मान, नोड परिपाटी,
    भाव पद्धति, इंजन और एफेमेरिस आधार। सत्यापन प्रकाशित है: <strong>103-कुंडली स्वर्ण बेंचमार्क</strong>,
    Skyfield + JPL DE440 की स्वतंत्र जाँच, और सार्वजनिक सुधार-सूची।</p>`,
    faq: [
      { q: "Which ayanamsa does KundliVed use?", a: "Lahiri (Chitrapaksha) by default — the value is printed on every chart to the arc-second. Raman, KP (Krishnamurti) and True Chitra can be selected in the calculator, and the chart reprints its receipt with the new value." },
      { q: "What is the Sandhi (sign-boundary) warning?", a: "A graha or Lagna within 1° of a sign edge is flagged as Sandhi, with the exact birth-time margin shown: the ±30-minute sensitivity slider shows whether a small time change would move it across the edge. KundliVed's own reference chart is a live example — the Moon sits minutes from the Virgo–Libra boundary at the recorded birth time, and both frames are shown rather than one being hidden." },
      { q: "How accurate are the calculations?", a: "A 103-chart golden benchmark (polar, eclipse, DST-gap, LMT and historical births) agrees with the reference implementation within 0.02° on every computed case (102 of 103; the year-1000 case is outside Swiss Ephemeris 3's built-in ephemeris and is listed as skipped, not approximated) — the largest per-chart difference measured is 0.0164°, on the year-1200 case, where the current ΔT model moves the Moon against the older reference. An independent Skyfield + JPL DE440 ladder agrees within about 0.001° for the modern era — published on the Accuracy page, not hidden." },
      { q: "Is my birth data stored?", a: "No. Charts are calculated in your browser with the Swiss Ephemeris (WebAssembly), and nothing is stored on any server; saved profiles live only in your browser's local storage, on your device. The calculator also offers an optional cloud cross-check (Advanced settings, off by default): only if you switch it on are your birth date, time and coordinates sent to the verification API for that one check, and the API stores no birth data (it keeps only in-memory per-IP rate-limit timestamps)." },
      { q: "Why do other sites show different degrees?", a: "Usually a different convention, not an error: the ayanamsa variant (Lahiri, Raman, KP and True Chitra differ by up to about a degree), mean vs true Rahu–Ketu (up to about 1.5°), or the sunrise convention behind daily timings. KundliVed prints its conventions on every chart so the comparison is always visible." },
    ],
  },
  {
    slug: "hast-rekha", hiTitle: "हस्त रेखा — सामुद्रिक स्व-पठन मार्गदर्शिका",
    title: "Hast Rekha — Samudrika Palmistry Guide | KundliVed",
    description: "A self-reading guide to Hast Rekha (Samudrika palmistry): lines and mounts as the tradition describes them. The life line is never read as a lifespan.",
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
    title: `${r.hiTitle} | KundliVed`, description: ({panchang:"किसी भी स्थान व तिथि का पंचांग: तिथि, नक्षत्र, योग, करण, सूर्योदय, राहु काल, होरा, चौघड़िया — आपके ब्राउज़र में गणना।",compatibility:"कुंडली मिलान: अष्ट कूट 36 अंक हर कूट की व्याख्या सहित, मंगल दोष भंग सहित, D9 सिनेस्ट्री और दशा-संधि जाँच।",astrocartography:"एस्ट्रोकॉर्टोग्राफ़ी: नौ ग्रहों की MC, IC, उदय व अस्त रेखाएँ विश्व मानचित्र पर — आपकी कुंडली के निर्देशांकों से।",method:"KundliVed गणना विधि: Swiss Ephemeris, लाहिड़ी अयनांश, मीन नोड, PyJHora परिपाटियाँ, 103-कुंडली बेंचमार्क और सुधार-सूची।","hast-rekha":"हस्त रेखा (सामुद्रिक) स्व-पठन मार्गदर्शिका: रेखाएँ व पर्वत परम्परा के अनुसार। जीवन रेखा आयु के रूप में कभी नहीं पढ़ी जाती।"})[r.slug]||r.description, path: hiPath, lang: "hi",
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
  title: "मुफ़्त कुंडली (जन्म कुंडली) ऑनलाइन — KundliVed",
  description: "KundliVed — हर सेटिंग चार्ट पर छपी हुई मुफ़्त वैदिक जन्म कुंडली: लाहिड़ी अयनांश, Swiss Ephemeris, आपके ब्राउज़र में गणना; जन्म-डेटा कभी संग्रहीत नहीं होता।",
  path: "/hi/", lang: "hi",
  crumbs: [["मुख्य पृष्ठ", "/hi/"]],
  alternates: [{hreflang:"en",href:"/"},{hreflang:"hi",href:"/hi/"},{hreflang:"mr",href:"/mr/"},{hreflang:"ta",href:"/ta/"},{hreflang:"x-default",href:"/"}],
  jsonld: [{ ...WA_TOOL, name: "KundliVed — वैदिक जन्म कुंडली", url: SITE + "/hi/", inLanguage: "hi" }],
  body: `
    <p class="kicker">KundliVed</p>
    <h1 lang="hi">मुफ़्त कुंडली (जन्म कुंडली) ऑनलाइन — हर संख्या की जाँच के साथ</h1>
    <p>KundliVed आपके ब्राउज़र में ही Swiss Ephemeris से कुंडली बनाता है — वर्ग चार्ट, दशाएँ,
    षड्बल, मिलान और दैनिक पंचांग सहित। अयनांश और हर परिपाटी चार्ट पर छपी रहती है; जन्म-डेटा
    कभी किसी सर्वर पर नहीं जाता।</p>
    <ul class="tight">
      <li><a href="/hi/panchang">दैनिक पंचांग और मुहूर्त</a></li>
      <li><a href="/hi/compatibility">कुंडली मिलान — अष्ट कूट और सिनेस्ट्री</a></li>
      <li><a href="/hi/astrocartography">एस्ट्रोकॉर्टोग्राफ़ी — ग्रह रेखा मानचित्र</a></li>
      <li><a href="/hi/method">विधि और 103-कुंडली बेंचमार्क</a></li>
      <li><a href="/hi/hast-rekha">हस्त रेखा — सामुद्रिक मार्गदर्शिका</a></li>
      <li><a href="/hi/rashifal/daily/">दैनिक राशिफल — सभी १२ चंद्र राशियाँ, तथ्यों सहित</a></li>
      <li><a href="/guides/kundli-kaise-dekhe">कुंडली कैसे देखें — अपनी कुंडली पढ़ने की सरल विधि</a></li>
      <li><a href="/mr/rashifal/daily/">दैनिक राशीभविष्य (मराठी) — मराठी पायलट</a></li>
    </ul>
    <p><a class="cta" href="/?lang=hi">कुंडली कैलकुलेटर खोलें</a></p>
    <p class="muted">English: <a href="/">KundliVed home</a>। मराठी और தமிழ் इंटरफ़ेस ऐप के अंदर उपलब्ध हैं।</p>`,
});

/* Marathi + Tamil home routes (audit 2026-12-24 m3): indexable
   landing pages; the app interface itself is fully MR/TA in-app. */
seoPage("mr/index.html", {
  title: "मोफत कुंडली (जन्म कुंडली) ऑनलाइन — KundliVed",
  description: "KundliVed — प्रत्येक सेटिंग चार्टवर छापलेली मोफत वैदिक जन्म कुंडली: लाहिरी अयनांश, Swiss Ephemeris, तुमच्या ब्राउझरमध्ये गणना; जन्म-डेटा कधीही साठवला जात नाही.",
  path: "/mr/", lang: "mr",
  alternates: [{hreflang:"en",href:"/"},{hreflang:"hi",href:"/hi/"},{hreflang:"mr",href:"/mr/"},{hreflang:"ta",href:"/ta/"},{hreflang:"x-default",href:"/"}],
  crumbs: [["मुख्य पृष्ठ", "/mr/"]],
  jsonld: [{ ...WA_TOOL, name: "KundliVed — वैदिक जन्म कुंडली", url: SITE + "/mr/", inLanguage: "mr" }],
  body: `
    <p class="kicker">KundliVed</p>
    <h1 lang="mr">मोफत कुंडली (जन्म कुंडली) ऑनलाइन — प्रत्येक आकड्याची तपासणी सह</h1>
    <p>KundliVed तुमच्या ब्राउझरमध्येच Swiss Ephemeris ने कुंडली बनवते — वर्ग चार्ट, दशा,
    षड्बल, मिलान आणि दैनिक पंचांग यासह. अयनांश आणि प्रत्येक पद्धत चार्टवर छापलेली असते;
    जन्म-डेटा कधीही सर्व्हरवर जात नाही.</p>
    <ul class="tight">
      <li><a href="/mr/rashifal/daily/">दैनिक राशीभविष्य — सर्व १२ चंद्र राशी, तथ्यांसह</a></li>
      <li><a href="/hi/panchang">दैनिक पंचांग आणि मुहूर्त (हिंदी)</a></li>
      <li><a href="/hi/compatibility">कुंडली मिलान (हिंदी)</a></li>
    </ul>
    <p><a class="cta" href="/?lang=mr">कुंडली कॅल्क्युलेटर उघडा</a></p>
    <p class="muted">मराठी इंटरफेस अॅपमध्ये उपलब्ध आहे — भाषा निवडीत मराठी निवडा.
    English: <a href="/">KundliVed home</a> · हिंदी: <a href="/hi/">हिंदी मुख्य पृष्ठ</a></p>`,
});
seoPage("ta/index.html", {
  title: "இலவச ஜாதகம் (ஜனன ஜாதகம்) ஆன்லைன் — KundliVed",
  description: "KundliVed — ஒவ்வொரு அமைப்பும் வரைபடத்தில் அச்சிடப்பட்ட இலவச வேத ஜனன ஜாதகம்: லாஹிரி அயனாம்சம், Swiss Ephemeris, உங்கள் உலாவியிலேயே கணக்கீடு; பிறப்பு தரவு ஒருபோதும் சேமிக்கப்படாது.",
  path: "/ta/", lang: "ta",
  alternates: [{hreflang:"en",href:"/"},{hreflang:"hi",href:"/hi/"},{hreflang:"mr",href:"/mr/"},{hreflang:"ta",href:"/ta/"},{hreflang:"x-default",href:"/"}],
  crumbs: [["முகப்பு", "/ta/"]],
  jsonld: [{ ...WA_TOOL, name: "KundliVed — வேத ஜனன ஜாதகம்", url: SITE + "/ta/", inLanguage: "ta" }],
  body: `
    <p class="kicker">KundliVed</p>
    <h1 lang="ta">இலவச ஜாதகம் (ஜனன ஜாதகம்) ஆன்லைன் — ஒவ்வொரு எண்ணும் சரிபார்ப்புடன்</h1>
    <p>KundliVed உங்கள் உலாவியிலேயே Swiss Ephemeris கொண்டு ஜாதகம் உருவாக்குகிறது —
    வர்க்க வரைபடங்கள், தசைகள், ஷட்பலம், பொருத்தம் மற்றும் தினசரி பஞ்சாங்கம் உட்பட.
    அயனாம்சமும் ஒவ்வொரு முறையும் வரைபடத்தில் அச்சிடப்படும்; பிறப்பு தரவு ஒருபோதும்
    சேவையகத்திற்குச் செல்லாது.</p>
    <ul class="tight">
      <li><a href="/hi/panchang">தினசரி பஞ்சாங்கம் மற்றும் முகூர்த்தம் (இந்தி)</a></li>
      <li><a href="/hi/compatibility">ஜாதகப் பொருத்தம் (இந்தி)</a></li>
      <li>தினசரி ராசிபலன் தமிழில் விரைவில் — இப்போது செயலியில் தமிழ் தினசரி பார்வை உள்ளது.</li>
    </ul>
    <p><a class="cta" href="/?lang=ta">ஜாதக கால்குலேட்டரைத் திறக்கவும்</a></p>
    <p class="muted">தமிழ் இடைமுகம் செயலியில் உள்ளது — மொழித் தேர்வில் தமிழைத் தேர்ந்தெடுக்கவும்.
    English: <a href="/">KundliVed home</a> · हिंदी: <a href="/hi/">हिंदी मुख्य पृष्ठ</a></p>`,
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
    title: "Lahiri vs KP vs Raman Ayanamsa Calculator | KundliVed",
    description: `The four ayanamsas compared for ${fmtDateShort(GEN_DATE)}: Lahiri ${lahiri.toFixed(4)}°, KP, Raman and True Chitra side by side, with the Moon's sidereal position under each.`,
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
    birth time. KundliVed's full explorer (all 47 Swiss sidereal modes, with sign, nakshatra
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
    description: "Is your Lagna or Moon within 1° of a sign edge? KundliVed recomputes your chart ±30 minutes around the birth time and shows exactly which points flip.",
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
    description: "Vargottama — the same sign in D1 and D9 — and Pushkara navamsa, explained and checked in your own chart across all 16 vargas, with placements flagged.",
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
    title: "Sade Sati & Dhaiya 2026–2027 | KundliVed",
    description: "Sade Sati and Dhaiya in 2026–2027, computed from Saturn's transits — Pisces, the June 2027 move into Aries, the October return — with Moon-sign dates.",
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
    <p>Not sure whether a window is running for you right now? The
    <a href="/sade-sati-calculator/">Sade Sati calculator</a> shows today's phase for every
    Moon sign and takes you from your birth date to your personal timeline.</p>
    <p><a class="cta" href="/">Your Sade Sati status &amp; lifetime timeline — free kundli</a></p>
    <h2>Questions people ask</h2>
    ${faq.map((f) => `<h3>${esc(f.q)}</h3><p>${esc(f.a)}</p>`).join("")}`,
  });
}

/* ---- SEO Round 2: Sade Sati calculator landing + Dosha Checker ---- */
{
  const runsNow = saturnRuns(engine, "2024-01-01", addDays(GEN_DATE, 400));
  const runToday = runsNow.find((r) => r.fromISO <= GEN_DATE && GEN_DATE <= r.toISO) || runsNow[runsNow.length - 1];
  const S = runToday.sign;
  const signName = (i) => SIGNS[((i % 12) + 12) % 12];
  const phaseRows = [
    ["Rising phase (first 2½ years)", signName(S - 1)],
    ["Peak phase (the middle 2½ years)", signName(S)],
    ["Setting phase (the last 2½ years)", signName(S + 1)],
    ["Dhaiya — Saturn 4th from the Moon sign", signName(S - 3)],
    ["Dhaiya — Saturn 8th from the Moon sign", signName(S - 7)],
  ].map(([phase, moon]) => `<tr><td>${phase}</td><td>${esc(moon)} Moon sign</td></tr>`).join("");
  const faqSS = [
    { q: "What is Sade Sati?", a: "Saturn's transit across the three signs around your Moon sign — the one before it, the Moon sign itself, and the one after. Saturn spends about 2½ years in a sign, so the full passage takes about 7½ years (sade sati = seven and a half). The tradition divides it into rising, peak and setting phases of 2½ years each." },
    { q: "How do I calculate my Sade Sati from my date of birth?", a: "Your date of birth (with time and place) fixes your Moon sign; Sade Sati runs whenever Saturn transits the sign before, the same as, or after that Moon sign. Enter your birth details in the free calculator — the Deep Sky section computes your current phase and your full lifetime Sade Sati timeline, past and future, on your device." },
    { q: `Is Sade Sati running today, and for whom?`, a: `Yes, for three Moon signs at a time. Today Saturn is in ${signName(S)} (since ${fmtDateLong(runToday.fromISO)}, until ${fmtDateLong(runToday.toISO)}), so ${signName(S - 1)} Moon is in the rising phase, ${signName(S)} in the peak phase and ${signName(S + 1)} in the setting phase. ${signName(S - 3)} and ${signName(S - 7)} Moon signs are in Dhaiya.` },
    { q: "How long does Sade Sati last, and how often does it come?", a: "About 7½ years per passage — roughly 2½ years in each of the three signs. Saturn takes about 29½ years to cross the whole zodiac, so a Sade Sati passage typically returns every 29–30 years; most people meet two or three in a lifetime. Short returns happen when Saturn's retrograde loop re-enters a sign it just left." },
    { q: "What is Dhaiya (Kantaka / Ashtama Shani)?", a: "The shorter Saturn windows: Saturn transiting the 4th sign from your Moon sign is Kantaka Shani, and the 8th is Ashtama Shani. Each lasts about 2½ years (dhaiya = two and a half) and the tradition reads them as demanding in the same register as Sade Sati, though shorter." },
  ];
  seoPage("sade-sati-calculator/index.html", {
    title: "Sade Sati Calculator — Your Phase by Moon Sign | KundliVed",
    description: `Sade Sati calculator: Saturn is in ${signName(S)} today — see which Moon signs are in each phase now, then get your personal timeline from your birth date.`,
    path: "/sade-sati-calculator",
    crumbs: [["Home", "/"], ["Sade Sati Calculator", "/sade-sati-calculator"]],
    jsonld: [{ ...WA_TOOL, name: "KundliVed — Sade Sati Calculator", url: SITE + "/sade-sati-calculator" }, faqLd(faqSS)],
    related: [
      ["Sade Sati & Dhaiya 2026–2027", "/sade-sati-2026-2027/", "Every phase window of 2026–27 by Moon sign, with ingress dates."],
      ["Daily Rashifal", "/rashifal/daily/", "Today's Moon and transits for your Moon sign."],
      ["Free Kundli Calculator", "/", "The full chart — Moon sign, dashas and your Sade Sati timeline."],
      ["Method & the 103-Chart Benchmark", "/method/", "How every number on this site is verified."],
    ],
    body: `
    <p class="kicker">Transit Calculator</p>
    <h1>Sade Sati Calculator — Saturn's 7½ Years, Counted from Your Moon</h1>
    <p>Sade Sati is not a property of a calendar year; it is a relation between Saturn's
    current sign and <em>your</em> Moon sign. Saturn is in <strong>${esc(signName(S))}</strong>
    today — it entered on ${fmtDateLong(runToday.fromISO)} and stays until
    ${fmtDateLong(runToday.toISO)}. Counted from that one fact, the Moon signs in a Saturn
    window right now are:</p>
    <table class="data"><thead><tr><th>Phase today</th><th>Moon sign</th></tr></thead>
    <tbody>${phaseRows}</tbody></table>
    <h2>Your own timeline, from your birth date</h2>
    <p>Enter your birth date, time and place in the calculator and open <strong>Deep Sky →
    Sade Sati</strong>: it computes your Moon sign, your current phase (if any), and every
    Sade Sati and Dhaiya window of your lifetime — the ones behind you and the ones ahead —
    from Saturn's actual transits, including the short re-entries its retrograde loops
    cause. It all runs on your device; nothing is stored.</p>
    <p>For the two years ahead in full, see the <a href="/sade-sati-2026-2027/">Sade Sati
    2026–2027 windows</a> — every phase change by Moon sign, with dates.</p>
    <p><a class="cta" href="/">Calculate your Sade Sati — free kundli</a></p>
    <h2>Questions people ask</h2>
    ${faqSS.map((f) => `<h3>${esc(f.q)}</h3><p>${esc(f.a)}</p>`).join("")}`,
  });

  const faqDosha = [
    { q: "What is a dosha in a kundli?", a: "A dosha is a classical defect-pattern: a defined configuration the tradition treats as a headwind for a specific area of life. KundliVed checks three of the most asked-about — Manglik Dosha (Mars), Kaal Sarp Dosha (the Rahu–Ketu axis) and Pitra Dosha (Sun or Moon joined with Rahu or Ketu) — and prints the rule it applied, so a 'dosha found' claim can always be checked." },
    { q: "How does KundliVed check doshas?", a: "In the browser, from the chart itself: make your free kundli and the dosha section applies the rules on these pages — Mars's house counted from the Lagna, the Moon and Venus for Manglik; the seven grahas' side of the Rahu–Ketu axis for Kaal Sarp; Sun/Moon conjunction with the nodes for Pitra — and applies the classical cancellations before reporting anything." },
    { q: "Does having a dosha mean something bad will happen?", a: "No. A dosha is a pattern in a classical interpretive system, not a measurement of your future. KundliVed reports the pattern and its traditional reading, shows the cancellations that soften or remove it, and makes no predictions — treat any site that sells you a remedy for a dosha with suspicion." },
  ];
  seoPage("dosha-checker/index.html", {
    title: "Dosha Checker — Manglik, Kaal Sarp & Pitra | KundliVed",
    description: "Free dosha checker: Manglik, Kaal Sarp and Pitra Dosha computed from your chart, with the classical rules and cancellations printed — no sign-up.",
    path: "/dosha-checker",
    crumbs: [["Home", "/"], ["Dosha Checker", "/dosha-checker"]],
    jsonld: [{ ...WA_TOOL, name: "KundliVed — Dosha Checker", url: SITE + "/dosha-checker" }, faqLd(faqDosha)],
    related: [
      ["Manglik Dosha — the Rule & Cancellations", "/dosha-checker/manglik-dosha/", "Mars in houses 1, 2, 4, 7, 8, 12 — and the classical exceptions that cancel it."],
      ["Kaal Sarp Dosha — the 12 Types", "/dosha-checker/kaal-sarp-dosha/", "All seven grahas on one side of the Rahu–Ketu axis, typed by Rahu's house."],
      ["Kundli Matching (Gun Milan)", "/kundli-matching/", "Matching checks both partners' doshas beside the 36-point score."],
      ["Free Kundli Calculator", "/", "Make the chart the dosha checks run on — free, on your device."],
    ],
    body: `
    <p class="kicker">Chart Checks</p>
    <h1>Dosha Checker — the Rules Printed, the Cancellations Applied</h1>
    <p>Most dosha pages announce a verdict. KundliVed prints the rule instead. Make your
    free kundli and the chart's dosha section checks all three patterns below — from the
    Lagna, the Moon and Venus where the tradition counts from all three — and applies the
    classical cancellations <em>before</em> it reports, so a cancelled dosha is never shown
    as a bare alarm.</p>
    <ul class="tight">
      <li><a href="/dosha-checker/manglik-dosha.html">Manglik Dosha</a> — Mars in the 1st, 2nd, 4th, 7th, 8th or 12th house; its cancellations decide most real cases.</li>
      <li><a href="/dosha-checker/kaal-sarp-dosha.html">Kaal Sarp Dosha</a> — all seven grahas on one side of the Rahu–Ketu axis; twelve types by Rahu's house.</li>
      <li><strong>Pitra Dosha</strong> — the Sun or the Moon in the same sign as Rahu or Ketu; checked in the same report, defined openly here because the tradition's definitions vary.</li>
    </ul>
    <p><a class="cta" href="/">Check your chart's doshas — free kundli</a></p>
    <h2>Questions people ask</h2>
    ${faqDosha.map((f) => `<h3>${esc(f.q)}</h3><p>${esc(f.a)}</p>`).join("")}`,
  });

  const faqManglik = [
    { q: "What is Manglik Dosha?", a: "The classical pattern in which Mars occupies the 1st, 2nd, 4th, 7th, 8th or 12th house of a chart. Because those houses touch the self, family resources, home, partnership, longevity and loss, the tradition reads Mars there as a headwind for marriage in particular. KundliVed counts the houses from the Lagna, the Moon and Venus — the three reference points the tradition itself uses." },
    { q: "What cancels Manglik Dosha?", a: "The classical cancellations KundliVed applies: Mars in its own sign (Aries or Scorpio) or exalted (Capricorn); Mars in Jupiter's signs (Sagittarius or Pisces); Jupiter aspecting Mars; and, for a 7th-house Mars, a Cancer or Capricorn Lagna. A chart can carry the pattern and a cancellation at once — the report shows both." },
    { q: "Is Manglik Dosha checked from the Lagna or the Moon?", a: "From all three classical reference points — the Lagna, the Moon and Venus. Sites differ here, which is one reason verdicts differ; KundliVed checks all three and prints which of them carry the pattern." },
    { q: "Does Manglik Dosha expire or reduce with age?", a: "A common tradition holds that its force reduces after the age of 28. That is a belief, not a computed quantity, so KundliVed labels it as tradition and does not build it into the check." },
  ];
  seoPage("dosha-checker/manglik-dosha/index.html", {
    title: "Manglik Dosha — Rule, Cancellations & Check | KundliVed",
    description: "Manglik Dosha explained by its rule: Mars in houses 1, 2, 4, 7, 8, 12 from Lagna, Moon and Venus — and the classical cancellations that remove it.",
    path: "/dosha-checker/manglik-dosha",
    crumbs: [["Home", "/"], ["Dosha Checker", "/dosha-checker"], ["Manglik Dosha", "/dosha-checker/manglik-dosha"]],
    jsonld: [{ "@type": "Article", headline: "Manglik Dosha — the rule and its cancellations", url: SITE + "/dosha-checker/manglik-dosha" }, faqLd(faqManglik)],
    related: [
      ["Kaal Sarp Dosha — the 12 Types", "/dosha-checker/kaal-sarp-dosha/", "The Rahu–Ketu axis pattern, typed by Rahu's house."],
      ["Kundli Matching (Gun Milan)", "/kundli-matching/", "Both partners' Manglik status is checked beside the 36-point score."],
      ["Dosha Checker", "/dosha-checker/", "All three dosha checks — Manglik, Kaal Sarp and Pitra."],
      ["Free Kundli Calculator", "/", "Make the chart this check runs on — free, on your device."],
    ],
    body: `
    <p class="kicker">Dosha · Mars</p>
    <h1>Manglik Dosha — the Rule, and the Cancellations That Decide Most Cases</h1>
    <p><strong>The rule.</strong> A chart is Manglik when Mars stands in the <strong>1st, 2nd,
    4th, 7th, 8th or 12th house</strong>. KundliVed counts those houses from three reference
    points — the <strong>Lagna</strong>, the <strong>Moon</strong> and <strong>Venus</strong> —
    because the tradition itself reads the pattern from all three, and a verdict that names
    only one of them is incomplete.</p>
    <p><strong>The cancellations.</strong> The same tradition that defines the dosha defines
    its exceptions, and they decide most real cases:</p>
    <ul class="tight">
      <li>Mars in its <strong>own sign</strong> — Aries or Scorpio — or <strong>exalted</strong> in Capricorn.</li>
      <li>Mars in <strong>Jupiter's signs</strong> — Sagittarius or Pisces.</li>
      <li><strong>Jupiter aspects Mars</strong> in the chart.</li>
      <li>For a <strong>7th-house Mars</strong>: a Cancer or Capricorn Lagna.</li>
    </ul>
    <p>KundliVed's report applies these before it speaks: if a cancellation holds, the
    report says the dosha is present but cancelled, and names the exception — it never
    prints a bare "you are Manglik".</p>
    <p><a class="cta" href="/">Check your Manglik status — free kundli</a></p>
    <h2>Questions people ask</h2>
    ${faqManglik.map((f) => `<h3>${esc(f.q)}</h3><p>${esc(f.a)}</p>`).join("")}`,
  });

  const KS_TYPES = ["Anant", "Kulik", "Vasuki", "Shankhpal", "Padma", "Mahapadma", "Takshak", "Karkotak", "Shankhchud", "Ghatak", "Vishdhar", "Sheshnag"];
  const faqKaal = [
    { q: "What is Kaal Sarp Dosha?", a: "The pattern in which all seven grahas — Sun, Moon, Mars, Mercury, Jupiter, Venus and Saturn — stand on one side of the Rahu–Ketu axis, so the axis divides the chart with every planet hemmed between the nodes. KundliVed tests the sidereal longitudes directly: if even one graha stands on the other side, the pattern is not formed." },
    { q: "What are the 12 types of Kaal Sarp Dosha?", a: `The type is named by the house Rahu occupies, counted from the Lagna: ${KS_TYPES.map((t, i) => `${t} (Rahu in the ${i + 1}${["st", "nd", "rd"][i] || "th"} house)`).join(", ")}.` },
    { q: "Is Kaal Sarp Dosha in the classical texts?", a: "Honestly: the named twelve-type scheme is a later, popular formulation rather than a Brihat Parashara Hora Shastra definition. KundliVed computes the pattern because readers ask for it, prints the geometry it tested, and labels the scheme's provenance — the same standard it applies to every traditional reading on the site." },
  ];
  seoPage("dosha-checker/kaal-sarp-dosha/index.html", {
    title: "Kaal Sarp Dosha — the 12 Types & the Check | KundliVed",
    description: "Kaal Sarp Dosha by its geometry: all seven grahas on one side of the Rahu–Ketu axis — the 12 types by Rahu's house, and how the check is computed.",
    path: "/dosha-checker/kaal-sarp-dosha",
    crumbs: [["Home", "/"], ["Dosha Checker", "/dosha-checker"], ["Kaal Sarp Dosha", "/dosha-checker/kaal-sarp-dosha"]],
    jsonld: [{ "@type": "Article", headline: "Kaal Sarp Dosha — the 12 types and the check", url: SITE + "/dosha-checker/kaal-sarp-dosha" }, faqLd(faqKaal)],
    related: [
      ["Manglik Dosha — the Rule & Cancellations", "/dosha-checker/manglik-dosha/", "Mars in houses 1, 2, 4, 7, 8, 12 — and the exceptions that cancel it."],
      ["Dosha Checker", "/dosha-checker/", "All three dosha checks — Manglik, Kaal Sarp and Pitra."],
      ["Kundli Matching (Gun Milan)", "/kundli-matching/", "Dosha checks for both partners beside the 36-point score."],
      ["Free Kundli Calculator", "/", "Make the chart this check runs on — free, on your device."],
    ],
    body: `
    <p class="kicker">Dosha · Rahu–Ketu</p>
    <h1>Kaal Sarp Dosha — the Axis, the 12 Types, and an Honest Provenance</h1>
    <p><strong>The pattern.</strong> Draw the Rahu–Ketu axis across the chart. If all seven
    grahas — Sun, Moon, Mars, Mercury, Jupiter, Venus, Saturn — stand on <strong>one side</strong>
    of it, the tradition calls the chart Kaal Sarp. KundliVed tests the sidereal longitudes
    directly, so the check is geometry, not opinion: one graha on the other side and the
    pattern is not formed.</p>
    <p><strong>The 12 types</strong> are named by Rahu's house from the Lagna:</p>
    <table class="data"><thead><tr><th>Rahu's house</th><th>Type</th></tr></thead>
    <tbody>${KS_TYPES.map((t, i) => `<tr><td>${i + 1}</td><td>${t}</td></tr>`).join("")}</tbody></table>
    <p><strong>Provenance, printed.</strong> The twelve-type scheme is a later, popular
    formulation — it is not a definition from Brihat Parashara Hora Shastra. KundliVed
    computes the pattern because readers ask for it, and labels where it comes from rather
    than dressing it as classical authority.</p>
    <p><a class="cta" href="/">Check your chart for Kaal Sarp — free kundli</a></p>
    <h2>Questions people ask</h2>
    ${faqKaal.map((f) => `<h3>${esc(f.q)}</h3><p>${esc(f.a)}</p>`).join("")}`,
  });
}

/* ---- Panchang 2026–2027 hub ---- */
{
  const ecl = eclipsesOfYears(engine, FEST_YEARS);
  const ekadashi = (y) => festByYear[y].filter((e) => e.name.includes("Ekadashi"));
  const purnima = (y) => festByYear[y].filter((e) => e.kind === "vrat" && e.name.endsWith("Purnima"));
  seoPage("panchang-2026-2027/index.html", {
    title: "2026–2027 Ekadashi, Purnima & Eclipse Dates | KundliVed",
    description: "The 2026–2027 panchang hub: every Ekadashi and Purnima date, all nine eclipses, and links into the festival calendars and city panchanga pages.",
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
    ${ecl.map((e) => `<tr><td><a href="/grahan/${e.dateISO}-${e.kind === "Solar" ? "surya" : "chandra"}-grahan.html">${fmtDateLong(e.dateISO)}</a></td><td>${e.kind} eclipse</td><td>${esc(e.type)}</td></tr>`).join("")}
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

/* ---- SEO Round 2: Grahan (eclipse) hub + per-event pages ----
   Facts only, all computed: the instant of maximum in IST, the eclipsed
   body's sidereal sign + nakshatra at maximum, the Saros series, the
   eclipse magnitude (lunar) or the point of greatest eclipse (solar),
   and the eclipsed body's altitude over Delhi at maximum — the honest
   basis for the India-visibility sentence. No visibility claim is
   printed that those numbers do not support. */
{
  const swe = engine.swe;
  const F = swe.SEFLG_SWIEPH;
  const DELHI_GEO = [77.2088, 28.6139, 0];
  const istOf = (jd) => {
    const d = new Date((jd - 2440587.5) * 86400000 + 330 * 60000);
    return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
  };
  const latLon = (lat, lon) => `${Math.abs(lat).toFixed(1)}° ${lat >= 0 ? "N" : "S"}, ${Math.abs(lon).toFixed(1)}° ${lon >= 0 ? "E" : "W"}`;
  const grahanSlug = (e) => `${e.dateISO}-${e.kind === "Solar" ? "surya" : "chandra"}-grahan`;
  const events = eclipsesOfYears(engine, FEST_YEARS).map((e) => {
    const bodyName = e.kind === "Solar" ? "Sun" : "Moon";
    const row = transitRowsAt(engine, e.jd).find((r) => r.name === bodyName);
    let alt = null;
    try {
      const pos = swe.calc_ut(e.jd, bodyName === "Sun" ? swe.SE_SUN : swe.SE_MOON, F);
      const az = swe.azalt(e.jd, 0, DELHI_GEO, 0, 0, [pos[0], pos[1]]);
      if (az && typeof az.trueAltitude === "number") alt = az.trueAltitude;
    } catch { /* altitude stays null; the page then prints no visibility sentence */ }
    let saros = null, magnitude = null, greatest = null;
    try {
      if (e.kind === "Solar") {
        const w = swe.sol_eclipse_where(e.jd, F);
        if (w) { saros = Math.round(w.attr[9]); greatest = latLon(w.geopos[1], w.geopos[0]); }
      } else {
        const h = swe.lun_eclipse_how(e.jd, F, DELHI_GEO);
        if (h) {
          saros = Math.round(h.attr[9]);
          magnitude = e.type === "Penumbral" ? h.attr[1] : h.attr[0];
        }
      }
    } catch { /* Saros/magnitude stay null and are simply not printed */ }
    return { ...e, maxIST: istOf(e.jd), bodyName, signName: row.signName, nakshatra: row.nakshatra.name, pada: row.nakshatra.pada, alt, saros, magnitude, greatest };
  });
  const visSentence = (e) => {
    if (e.alt === null) return "";
    const altTxt = `${e.alt > 0 ? "+" : "−"}${Math.abs(e.alt).toFixed(1)}°`;
    if (e.kind === "Lunar") {
      return e.alt > 0
        ? `At maximum the Moon stands ${altTxt} above the horizon in Delhi — the moment of maximum is visible from India, weather permitting.`
        : `At maximum the Moon stands ${altTxt} — below the horizon in Delhi — so the moment of maximum is not visible from India; stages nearer moonrise or moonset may still be seen.`;
    }
    return e.alt > 0
      ? `At maximum the Sun stands ${altTxt} above the horizon in Delhi. The point of greatest eclipse is at ${e.greatest} — how much of the eclipse a given Indian city sees depends on the Moon's shadow path from there.`
      : `At maximum the Sun stands ${altTxt} — below the horizon in Delhi — so this eclipse is not visible from India. The point of greatest eclipse is at ${e.greatest}.`;
  };

  const faqGrahan = [
    { q: "How are these eclipse dates and times computed?", a: "With the Swiss Ephemeris eclipse search — the same functions whose 2024–2031 output this site verified row-for-row against NASA's Five Millennium Canon. The time printed is the instant of greatest eclipse, converted to IST; the sign and nakshatra are the eclipsed body's sidereal (Lahiri) position at that instant." },
    { q: "What is a Saros series?", a: "Eclipses repeat in families: a Saros cycle of about 18 years and 11 days after which a very similar eclipse recurs. Each event page prints its Saros number — the series the eclipse belongs to — computed by the same Swiss functions." },
    { q: "Does an eclipse affect my chart?", a: "Whether an eclipse touches your natal points is a computation, not a mood: the calculator's lifetime eclipse-hit finder checks every eclipse of your lifetime against your chart's points within a declared 3° orb, and prints the hits with their dates." },
  ];
  seoPage("grahan/index.html", {
    title: "Grahan 2026–2027 — Eclipse Dates & Facts | KundliVed",
    description: "All nine solar and lunar eclipses of 2026–2027 with computed facts: IST time of maximum, the eclipsed body's sign and nakshatra, Saros, India visibility.",
    path: "/grahan",
    crumbs: [["Home", "/"], ["Grahan 2026–2027", "/grahan"]],
    jsonld: [{ "@type": "FAQPage", mainEntity: faqGrahan.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) }],
    related: [
      ["2026–2027 Panchang Hub", "/panchang-2026-2027/", "Ekadashi, Purnima and eclipse dates for both years in one place."],
      ["Festival & Vrat Calendar", "/calendar/", "Every festival of 2026 and 2027 with its deciding rule."],
      ["Daily Panchanga & Muhurta", "/panchang/", "Today's tithi, nakshatra and Rahu Kaal for your city."],
      ["Free Kundli Calculator", "/", "Lifetime eclipse hits on your own chart — Deep Sky, on your device."],
    ],
    body: `
    <p class="kicker">Grahan · Eclipses</p>
    <h1>Grahan 2026–2027 — every eclipse, with its facts printed</h1>
    <p>Nine eclipses fall in 2026–2027. Each has its own page with the computed facts —
    the IST instant of maximum, the eclipsed body's sidereal sign and nakshatra at that
    instant, its Saros series, and whether the moment of maximum is visible from India
    (judged from the eclipsed body's altitude over Delhi, printed on the page).</p>
    <table class="data"><thead><tr><th>Date</th><th>Eclipse</th><th>Type</th><th>Maximum (IST)</th><th>Eclipsed body in</th></tr></thead><tbody>
    ${events.map((e) => `<tr><td><a href="/grahan/${grahanSlug(e)}.html">${fmtDateLong(e.dateISO)}</a></td><td>${e.kind === "Solar" ? "Surya Grahan (solar)" : "Chandra Grahan (lunar)"}</td><td>${esc(e.type)}</td><td>${e.maxIST}</td><td>${esc(e.signName)} · ${esc(e.nakshatra)}</td></tr>`).join("")}
    </tbody></table>
    <p>Subscribe to all of them: the <a href="/calendar/grahan.ics">Grahan calendar feed</a>
    carries every eclipse of ${FEST_YEARS.join(" and ")} as a calendar event. Whether an
    eclipse touches <em>your</em> chart is computed separately — see the calculator's
    lifetime eclipse-hit finder.</p>
    <p><a class="cta" href="/">Eclipse hits on your own chart — free kundli</a></p>
    <h2>Questions people ask</h2>
    ${faqGrahan.map((f) => `<h3>${esc(f.q)}</h3><p>${esc(f.a)}</p>`).join("")}`,
  });

  for (const e of events) {
    const kindName = e.kind === "Solar" ? "Surya Grahan (Solar Eclipse)" : "Chandra Grahan (Lunar Eclipse)";
    const faq = [
      { q: `When is the ${e.kind === "Solar" ? "solar" : "lunar"} eclipse of ${fmtDateLong(e.dateISO)}?`, a: `Greatest eclipse is at ${e.maxIST} IST on ${fmtDateLong(e.dateISO)} — a ${e.type.toLowerCase()} ${e.kind.toLowerCase()} eclipse${e.saros ? ` of Saros series ${e.saros}` : ""}. All times on this page are IST.` },
      { q: "Is this eclipse visible from India?", a: visSentence(e) || "Visibility is judged from the eclipsed body's altitude over Delhi at maximum, which this page prints in its facts." },
      { q: `Which sign and nakshatra is the ${e.bodyName} in at maximum?`, a: `At the instant of maximum the ${e.bodyName} stands in ${e.signName}, in ${e.nakshatra} nakshatra, pada ${e.pada} — sidereal, Lahiri ayanamsa, computed with the Swiss Ephemeris.` },
    ];
    seoPage(`grahan/${grahanSlug(e)}/index.html`, {
      title: `${e.kind === "Solar" ? "Surya" : "Chandra"} Grahan — ${fmtDateLong(e.dateISO)} | KundliVed`,
      description: `${kindName} on ${fmtDateLong(e.dateISO)}: maximum ${e.maxIST} IST, ${e.bodyName} in ${e.signName} (${e.nakshatra})${e.saros ? `, Saros ${e.saros}` : ""} — India visibility, computed.`,
      path: `/grahan/${grahanSlug(e)}`,
      crumbs: [["Home", "/"], ["Grahan", "/grahan"], [`${fmtDateLong(e.dateISO)}`, `/grahan/${grahanSlug(e)}`]],
      jsonld: [
        { "@type": "Event", name: `${kindName} — ${fmtDateLong(e.dateISO)}`, startDate: e.dateISO, description: `${e.type} ${e.kind.toLowerCase()} eclipse; greatest eclipse at ${e.maxIST} IST.`, eventStatus: "https://schema.org/EventScheduled", location: { "@type": "Place", name: "India" } },
        { "@type": "FAQPage", mainEntity: faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) },
      ],
      related: [
        ["All Grahan dates 2026–2027", "/grahan/", "Every solar and lunar eclipse of both years with its facts."],
        ["2026–2027 Panchang Hub", "/panchang-2026-2027/", "Ekadashi, Purnima and eclipse dates for both years."],
        ["Daily Panchanga & Muhurta", "/panchang/", "Today's tithi, nakshatra and Rahu Kaal for your city."],
        ["Free Kundli Calculator", "/", "Lifetime eclipse hits on your own chart — Deep Sky, on your device."],
      ],
      body: `
      <p class="kicker">Grahan · ${esc(e.type)} ${e.kind} Eclipse</p>
      <h1>${kindName} — ${fmtDateLong(e.dateISO)}</h1>
      <div class="facts">
        <div class="fact"><div class="k">Date</div><div class="v">${fmtDateLong(e.dateISO)}</div></div>
        <div class="fact"><div class="k">Type</div><div class="v">${esc(e.type)}</div></div>
        <div class="fact"><div class="k">Maximum (IST)</div><div class="v">${e.maxIST}</div></div>
        <div class="fact"><div class="k">${e.bodyName} in (sidereal)</div><div class="v">${esc(e.signName)} · ${esc(e.nakshatra)}, pada ${e.pada}</div></div>
        ${e.saros ? `<div class="fact"><div class="k">Saros series</div><div class="v">${e.saros}</div></div>` : ""}
        ${e.magnitude !== null && e.magnitude !== undefined ? `<div class="fact"><div class="k">${e.type === "Penumbral" ? "Penumbral" : "Umbral"} magnitude</div><div class="v">${e.magnitude.toFixed(3)}</div></div>` : ""}
        ${e.greatest ? `<div class="fact"><div class="k">Greatest eclipse at</div><div class="v">${e.greatest}</div></div>` : ""}
        ${e.alt !== null ? `<div class="fact"><div class="k">${e.bodyName} altitude over Delhi at maximum</div><div class="v">${e.alt > 0 ? "+" : "−"}${Math.abs(e.alt).toFixed(1)}°</div></div>` : ""}
      </div>
      <h2>Visible from India?</h2>
      <p>${esc(visSentence(e))}</p>
      <p class="muted">Instants come from the Swiss Ephemeris eclipse search — the same
      functions whose 2024–2031 output this site verified row-for-row against NASA's Five
      Millennium Canon. The tradition observes a sutak period around an eclipse; KundliVed
      reports the astronomy and labels the custom as tradition. Whether this eclipse touches
      your own chart is computed by the calculator's lifetime eclipse-hit finder.</p>
      <p><a class="cta" href="/">Eclipse hits on your own chart — free kundli</a></p>
      <h2>Questions people ask</h2>
      ${faq.map((f) => `<h3>${esc(f.q)}</h3><p>${esc(f.a)}</p>`).join("")}`,
    });
  }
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
      description: `${h1}: the BPHS rule exactly as KundliVed's auditable evaluator checks it — with a one-click check against your own chart.`,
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
  yogaPage("kemadruma-bhanga", "Kemadruma Yoga & Bhanga — BPHS Rule", "Kemadruma Yoga & Bhanga", [byId.kemadruma],
    `<p>Kemadruma forms when the Moon stands alone — no graha in the sign it occupies or
    either neighbour. Classical texts attach heavy readings to it, and just as classically,
    they attach a list of cancellations (bhanga) that dissolve it. On KundliVed the
    cancellation is evaluated first-class: a cancelled Kemadruma is shown as
    "formed but cancelled", with the cancelling fact named.</p>`);
  yogaPage("budhaditya-yoga", "Budhaditya Yoga — BPHS Rule", "Budhaditya Yoga", [byId.budhaditya],
    `<p>Budhaditya is the simplest of the named yogas — the Sun and Mercury in one sign — and
    one of the commonest, since Mercury never strays far from the Sun. KundliVed reports it
    factually, with the same rule-and-facts card as every other yoga, and lets the chart's
    other data carry the interpretation.</p>`);
  const pm = yogasData.rules.filter((r) => r.family === "Pancha Mahapurusha");
  yogaPage("pancha-mahapurusha", "Pancha Mahapurusha Yogas — BPHS Rules", "Pancha Mahapurusha Yogas", pm,
    `<p>The five "great person" yogas: Mars, Mercury, Jupiter, Venus or Saturn in a kendra
    from the Lagna, in its own or exaltation sign. Each has its own name and its own card in
    the chart — the five rules are printed in full below.</p>`);
  seoPage("yogas/index.html", {
    title: "Classical Yogas — Auditable BPHS Rules | KundliVed",
    description: "The yoga library: every yoga the evaluator checks, with the BPHS rule printed as data — Pancha Mahapurusha, Gajakesari, Kemadruma, Budhaditya and more.",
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
    { q: "What is a good Gun Milan score out of 36?", a: "Classical texts treat 18 of 36 as the minimum acceptable, 25–32 as good and above 32 as excellent — but those bands are the tradition's shorthand, not a measurement. A low score with a cancelled Nadi or Bhakoota dosha reads very differently from the same score without one, which is why KundliVed prints the koota-by-koota working and the cancellations beside the total." },
    { q: "What are Nadi Dosha and Bhakoota Dosha?", a: "Nadi (8 points, the largest koota) scores zero when both partners share the same nadi — aadi, madhya or antya; classical cancellations apply when the nakshatras differ, the rashis differ, or the pair falls in the excepted nakshatra groups. Bhakoota (7 points) scores zero for the 6–8, 9–5 and 12–2 Moon-sign pairings, with cancellations when the sign lords are friends or shared. KundliVed flags both doshas and their cancellations explicitly, with reasons." },
    { q: "Does kundli matching check Manglik (Mangal) Dosha?", a: "Yes — for both charts, from the Lagna, the Moon and Venus, with the classical cancellations applied (Mars in its own or exaltation sign, Jupiter's signs or aspect, and the Cancer/Capricorn Lagna exceptions). The standalone dosha pages explain the rules in full: see the Dosha Checker." },
    { q: "What details are needed for kundli matching?", a: "Each partner's birth date, birth time and birth place — the Moon's nakshatra, which the score is built from, needs a reasonably accurate birth time. Both charts are computed on your device from those details; nothing is stored." },
    { q: "Can kundli matching be done by date of birth only?", a: "A Moon sign can be estimated from the date alone, but the nakshatra — and with it the Tara, Yoni, Gana and Nadi scores — can change within a day, and Manglik Dosha is counted from the Lagna, which needs the time. KundliVed therefore asks for both birth times and computes the full comparison rather than a date-only shortcut." },
  ];
  seoPage("kundli-matching/index.html", {
    title: "Kundli Matching — Free Gun Milan (36 Points) | KundliVed",
    description: "Free kundli matching with the working shown: Ashta Koota Gun Milan to 36 points, Mangal Dosha with cancellations, D9 synastry — computed in your browser.",
    path: "/kundli-matching",
    crumbs: [["Home", "/"], ["Kundli Matching", "/kundli-matching"]],
    jsonld: [{ ...WA_TOOL, name: "KundliVed — Kundli Matching", url: SITE + "/kundli-matching" }, faqLd(faqM)],
    related: [
      ["Dosha Checker — Manglik & Kaal Sarp", "/dosha-checker/", "The dosha rules and cancellations the matching report applies, explained in full."],
      ["Free Kundli", "/free-kundli/", "Each partner's full chart — vargas, dashas, Shadbala and the Chart Receipt."],
      ["Sade Sati Calculator", "/sade-sati-calculator/", "Whether Saturn's 7½-year window is running for either Moon sign."],
      ["Method & the 103-Chart Benchmark", "/method/", "How every number on this site is verified."],
    ],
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
    <p>Go deeper: <a href="/guides/what-is-gun-milan.html">what Gun Milan is and how the 36
    points are built</a>, or check the dosha layer on its own in the
    <a href="/dosha-checker/">Dosha Checker</a> — Manglik and Kaal Sarp rules, cancellations
    printed.</p>
    <p><a class="cta" href="/#matching">Match two kundlis — free</a></p>
    <h2>Questions people ask</h2>
    ${faqM.map((f) => `<h3>${esc(f.q)}</h3><p>${esc(f.a)}</p>`).join("")}`,
  });
  const faqF = [
    { q: "Is the kundli really free?", a: "Yes — the full chart with all sixteen vargas, seven dasha systems, Shadbala, Ashtakavarga, KP sub-lords and the Deep Sky engines. No sign-up, no paywall, no stored data; the code is open source (AGPL-3.0)." },
    { q: "What does the calculator compute?", a: "The birth chart in three styles, D2–D60 varga charts with the Shodashvarga matrix, Bhava Chalit, Vimshottari and six other dasha systems, Shadbala and Ashtakavarga with prastara, Jaimini karakas, KP (sub-lords, ruling planets, significators, the 249 table), auditable yogas, gochara overlays, astrocartography, and a Chart Receipt printing the ayanamsa, conventions and engine versions behind the numbers." },
    { q: "Why do KundliVed's numbers sometimes differ from other sites?", a: "Conventions: the ayanamsa variant, mean vs true node, and the sunrise rule differ between sites by up to ~1.5°. KundliVed prints its choices on the chart and verifies them against a published 103-chart benchmark — see the Method page." },
    { q: "What details are needed to make a kundli?", a: "Your birth date, birth time and birth place. The date fixes the planets' signs, the time fixes the Lagna and the Moon's nakshatra precisely, and the place fixes the local horizon and timezone. Everything is entered and computed in your browser — nothing is uploaded." },
    { q: "How accurate is this kundli?", a: "Positions come from Swiss Ephemeris 3.02.00 (JPL DE441 basis) and are verified against a public 103-chart golden benchmark and an independent Skyfield/JPL DE440 oracle ladder, re-run on every release. Every chart prints a Chart Receipt — ayanamsa, node convention, house system, engine version — so any number can be checked against another ephemeris." },
    { q: "Is my birth data private?", a: "Yes. The chart is calculated on your device and your birth details are never stored on a server. The one exception is yours to switch on: an optional cloud cross-check in Advanced settings (off by default) sends the birth date, time and coordinates to the verification API once, and the API stores no birth data (it keeps only in-memory per-IP rate-limit timestamps)." },
    { q: "What are dashas and vargas in a kundli?", a: "Vargas are divisional charts — the D9 Navamsa and fifteen more — that re-read the birth chart at finer resolution for specific topics. Dashas are planetary periods that time the chart's promises; KundliVed computes Vimshottari and six other dasha systems, with the current period and the full sequence printed." },
    { q: "Can I make a kundli without knowing my birth time?", a: "You can, but the Lagna and the Moon's nakshatra pada will be approximate, and the dasha balance shifts with them. KundliVed flags a chart made from an uncertain time as such rather than hiding the uncertainty — enter the closest time you have and treat the time-sensitive outputs as ranges." },
  ];
  seoPage("free-kundli/index.html", {
    title: "Free Kundli — Full Vedic Birth Chart | KundliVed",
    description: "A free kundli: all 16 vargas, 7 dasha systems, Shadbala, KP sub-lords and a Chart Receipt — verified against a 103-chart benchmark.",
    path: "/free-kundli",
    crumbs: [["Home", "/"], ["Free Kundli", "/free-kundli"]],
    jsonld: [{ ...WA_TOOL, name: "KundliVed — Free Kundli", url: SITE + "/free-kundli" }, faqLd(faqF)],
    related: [
      ["Kundli Matching (Gun Milan)", "/kundli-matching/", "Compare two charts — 36-point Ashta Koota with the working shown."],
      ["Dosha Checker — Manglik & Kaal Sarp", "/dosha-checker/", "The classical dosha rules and their cancellations the chart applies, explained."],
      ["Sade Sati Calculator", "/sade-sati-calculator/", "Saturn's 7½-year window for your Moon sign, past and future."],
      ["Find Your Nakshatra by Birth Date", "/nakshatra-finder/", "A free on-device lookup — your Moon's nakshatra and rashi."],
    ],
    body: `
    <p class="kicker">Birth Chart</p>
    <h1>Free Kundli — the Full Chart, with Its Receipt</h1>
    <p>Most free kundli pages give you a chart and ask you to trust it. KundliVed gives you
    the chart <em>and</em> the receipt: the ayanamsa value to the arc-second, the node
    convention, the house system, the ephemeris basis (Swiss Ephemeris 3, JPL DE441) and the
    Julian Day — printed on the result, beside a benchmark-verified engine.</p>
    <p>Inside: three chart styles, the ±30-minute Sandhi sensitivity slider, tap-to-inspect
    grahas with Drishti lines, the Dasha Tree with Jump-to-Date, the Three Lenses reading in
    plain words, and Deep Sky — gochar trigger dates, lifetime eclipse hits, the 47-mode
    ayanamsa explorer and your Sade Sati timeline.</p>
    <p>Go deeper: <a href="/compatibility/">the compatibility reading</a>,
    <a href="/dosha-checker/">the dosha checks your chart runs</a>, or
    <a href="/guides/accuracy">how the numbers are verified</a>.</p>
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
      title: `${ev.en} Muhurta Windows | KundliVed`,
      description: `${ev.en} muhurta filter windows for the next 90 days in five metros — computed by KundliVed's declared scanner rule-set. Never a best-day verdict.`,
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
    description: "Muhurta filter windows by event — marriage, business start, travel, study — from KundliVed's scanner rule-sets, next 90 days, five cities. Never a verdict.",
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
        ["Festival & Vrat Calendar 2026–2027", "/calendar/", "Every festival and vrat of both years with its deciding rule printed."],
        ["Free Kundli Calculator", "/", "Your full birth chart — vargas, dashas, Shadbala — computed in your browser."],
        ["Kundli Matching (Gun Milan)", "/kundli-matching/", "The 36-point Ashtakoota score for two charts, with dosha checks."],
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

  /* ---- Trust pages ---- */
  const GH = "https://github.com/SUFISIR/kundlived";
  const REPORT_URL = "https://github.com/SUFISIR/kundlived/issues/new?title=Wrong%20number%20report";
  seoPage("about/index.html", {
    title: "About KundliVed — Transparent Vedic Astrology",
    description: "Who builds KundliVed and why: a free, open-source Vedic calculator where every setting is printed, nothing is stored, and every number can be audited.",
    path: "/about",
    crumbs: [["Home", "/"], ["About", "/about/"]],
    jsonld: [{ "@type": "AboutPage", name: "About KundliVed", url: SITE + "/about/", description: "Who builds KundliVed and the principles it runs on." },
      { "@type": "Person", name: "Rohtash Beniwal", url: SITE + "/about/", sameAs: ["https://github.com/SUFISIR"] },
      { "@type": "Organization", name: "KundliVed", url: SITE + "/", sameAs: ["https://github.com/SUFISIR/kundlived"] }],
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
      <li><strong>Nothing stored.</strong> Calculation happens in your browser (Swiss Ephemeris, WebAssembly). Birth data is never kept on a server, and it is sent nowhere unless you switch on the optional cloud cross-check in Advanced settings (off by default) — that check sends the birth date, time and coordinates to the verification API once, and the API stores no birth data (it keeps only in-memory per-IP rate-limit timestamps); saved profiles live only in your browser, on your device.</li>
      <li><strong>Open source.</strong> The site is published under the AGPL-3.0 licence in <a href="${GH}">the KundliVed repository on GitHub</a>; the calculation engine is the Swiss Ephemeris (AGPL-3.0-or-later).</li>
      <li><strong>Verified in public.</strong> A 103-chart golden benchmark, an independent Skyfield/JPL DE440 oracle ladder, and a public corrections log — see the <a href="/method/">Method page</a> and the <a href="/guides/accuracy">accuracy guide</a>.</li>
      <li><strong>No invented authority.</strong> Traditional readings are labelled as the tradition's; the site makes no predictions about death, health or legal outcomes, and sells nothing — no gemstones, no remedies, no premium tier.</li>
    </ul>
    <h2>Editorial policy</h2>
    <p>Pages on KundliVed fall into three labelled kinds, and the label is never
    blurred: <strong>computed facts</strong> (positions, dates and timings the engine
    produces, each reproducible from the printed conventions), <strong>traditional
    interpretations</strong> (what the classical texts and the living tradition say
    about those facts — always attributed to the tradition, never presented as
    measured fact), and <strong>methodology</strong> (how the numbers are produced
    and verified). No page invents a citation, a credential or a statistic; where a
    claim cannot be traced to a checkable source, it is not published — the muhurta
    hub's missing griha-pravesh page is the standing example.</p>
    <h2>Corrections policy</h2>
    <p>Confirmed errors are fixed in the open and entered in the public
    <a href="/guides/corrections">corrections log</a> with their before/after
    values — never silently edited. The benchmark and verification suites run on
    every change, so a correction that breaks another number fails the build instead
    of shipping.</p>
    <h2>People</h2>
    <p>Author and maintainer: <strong>Rohtash Beniwal</strong> (builder of the site
    and its engine port; no astrological credential is claimed — the site's
    authority is its published verification, not a title). Classical-source review:
    KundliVed has <strong>no outside classical reviewer at this time</strong> and
    claims none; when a reviewer is engaged, their name and role will be printed
    here. Sources and references for every convention are printed on the
    <a href="/method/">Method page</a> and in the guides that use them.</p>
    <p>Questions and error reports are welcome — see the <a href="/contact/">Contact page</a>.
    The fastest way to check any claim on this page is to read the code or run the benchmark:
    both are public.</p>`,
  });
  seoPage("privacy/index.html", {
    title: "Privacy — KundliVed Stores Nothing",
    description: "Charts calculated on your device, birth details never stored, no ads, no accounts. Visits: Cloudflare (cookieless) + Google Analytics (cookies).",
    path: "/privacy",
    crumbs: [["Home", "/"], ["Privacy", "/privacy/"]],
    jsonld: [{ "@type": "WebPage", name: "Privacy — KundliVed", url: SITE + "/privacy/", description: "KundliVed's privacy position in plain language." }],
    body: `
    <p class="kicker">Privacy</p>
    <h1>Privacy — what KundliVed does with your data</h1>
    <p><strong>The short version:</strong> your birth details are calculated on your own
    device and are never stored on a server — and they are sent nowhere either, unless you
    switch on the optional cloud cross-check described below. There are no accounts and no
    advertising. Visits are counted by two analytics tools — Cloudflare's cookieless counts
    and Google Analytics, which uses cookies <strong>only if you opt in</strong> (see
    Counting visits). Place search sends only the typed place text to the Open-Meteo
    geocoding service, and KundliVed pages load fonts from Google Fonts; neither receives
    birth details. Generating a chart auto-saves it as a profile in your browser only —
    charts opened from a share link are not auto-saved.</p>
    <h2>How calculation works</h2>
    <p>The Swiss Ephemeris runs as WebAssembly inside your browser. When you enter a birth
    date, time and place, the arithmetic happens on your phone or computer; the numbers never
    travel. If you save a profile, it is stored in your browser's local storage — on your
    device, under your control, removable by clearing site data.</p>
    <h2>The one exception — only if you switch it on</h2>
    <p>Advanced settings in the calculator carry an optional <strong>cloud cross-check</strong>:
    it recomputes the same chart with an independent server copy of the ephemeris and flags
    any disagreement. It is <strong>off by default</strong>. Only if you switch it on does the
    calculator send your birth date, time and coordinates to the KundliVed verification API
    for that one check. The API is stateless: it stores no birth data (only in-memory per-IP rate-limit timestamps, pruned within a minute), keeps no logs of request
    bodies, and its answer is used only to compare numbers — the chart you see is always the
    one calculated on your device.</p>
    <h2>Sharing links</h2>
    <p>If you use the app's Share Link button, the link it creates carries the chart details
    in the part of the URL after the # sign. Fragments after # are not sent to web servers —
    but anyone you give the link to can open the chart, so treat it like the chart itself.
    Creating the link is always your choice; nothing is shared automatically.</p>
    <h2>Counting visits</h2>
    <p>Cloudflare Web Analytics (cookieless, aggregate) runs on the homepage only.
    Google Analytics is <strong>opt-in</strong>: it loads only after you allow it in the
    cookie banner, with advertising storage, ad user data and ad personalization always
    denied; you can withdraw at any time via the “Cookie settings” button, which also
    clears its cookies. Neither tool receives your birth details. No advertising network
    or data broker receives anything from this site.</p>
    <h2>Place search and fonts</h2>
    <p>Typing in a place field queries the Open-Meteo geocoding API with the typed text
    only (no birth date/time); the built-in place list and GeoNames gazetteer (CC BY 4.0,
    geonames.org) work without it. KundliVed pages load fonts from Google Fonts, which
    sees the font request like any web request. Open-Meteo data is CC BY 4.0
    (open-meteo.com).</p>
    <h2>How to verify this yourself</h2>
    <p>Open your browser's developer tools (in Chrome: menu → More tools → Developer tools),
    select the <strong>Network</strong> tab, then generate a chart. You will see requests for
    the site's own static files — the engine, its data files, the styles — and, with the
    cloud cross-check left off (the default), nothing carrying your birth details anywhere.
    If you switch the cross-check on, you will see exactly one request to the verification
    API carrying the birth date, time and coordinates — that visibility is the point of
    making it a toggle. The claim on this page is checkable in two minutes,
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
    103-chart benchmark and an independent Skyfield/JPL DE440 cross-check. Birth data is never stored on a server, and it is sent
    nowhere unless the visitor switches on the optional cloud cross-check (off by default). There are no accounts, no ads and no premium tier.</p>
    <h2>Paste-ready blurb</h2>
    <div class="card"><p>KundliVed (kundlived.pages.dev) is a free Vedic birth-chart
    calculator with an unusual promise: every number shows its working. Charts are computed
    in your browser with the Swiss Ephemeris — the calculation itself uploads nothing, there is no sign-up, and
    each result prints a “Chart Receipt” (ayanamsa, conventions, engine versions) so anyone
    can audit it. It covers the full classical toolkit — 16 varga charts, seven dasha
    systems, Shadbala, KP sub-lords, kundli matching, daily panchanga and a muhurta scanner —
    is open source under AGPL-3.0, and verifies its engine against a published 103-chart
    benchmark.</p></div>
    <h2>Images</h2>
    <p><img src="/icons/og-1200x630.png" width="1200" height="630" loading="lazy" alt="KundliVed — Your sky, the exact moment you arrived" style="max-width:100%;height:auto"></p>
    <p><img src="/images/press-homepage.png" width="1280" height="900" loading="lazy" alt="The KundliVed homepage — the birth-chart calculator" style="max-width:100%;height:auto"></p>
    <h2>Facts</h2>
    <ul class="tight">
      <li>Site: <a href="/">kundlived.pages.dev</a> · Code: <a href="${GH}">the KundliVed repository on GitHub</a> (AGPL-3.0)</li>
      <li>Engine: Swiss Ephemeris 3.02.00 (JPL DE441 basis), run as WebAssembly in the browser</li>
      <li>Verification: 103-chart golden benchmark + Skyfield/JPL DE440 oracle ladder, both public</li>
      <li>Privacy: no accounts, no stored birth data, no ads; visits counted with cookieless Cloudflare counts and Google Analytics (uses cookies), aggregate statistics only</li>
      <li>Contact: <a href="/contact/">contact page</a></li>
    </ul>`,
  });
}

/* ------------------------------------------------------------------ */
/* 6f. F round: F1 widget + today-API, F2 finder tool, F3 privacy    */
/*     positioning, F4 share pages, F5 daily post + feed + ICS.      */
/*                                                                    */
/* Everything here computes through the same engine (lib.mjs). The   */
/* share pages are written with write()+pageShell directly (not      */
/* page()) so they stay OUT of generatedUrls and therefore out of    */
/* every sitemap — they carry robots noindex by design.              */
/* ------------------------------------------------------------------ */
{
  const GH = "https://github.com/SUFISIR/kundlived";
  const AYAN_NAME = "Lahiri (Chitrapaksha)";
  const EPHEM = "Swiss Ephemeris 3.02.00 (JPL DE441)";
  const jdNoon = engine.swe.julday(GY, GM, GD, 6.5); // 12:00 IST
  const lahiriDeg = Number(ayanamsaValues(engine, jdNoon).find((a) => a.key === "lahiri").value.toFixed(4));
  const icsEscF = (s) => String(s).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
  const icsStamp = `${GEN_DATE.replace(/-/g, "")}T000000Z`;

  /* ---------- F1: today's Panchang API (/api/panchang/) ---------- */
  const apiCities = [];
  for (const city of CITY40) {
    const full = computeDayFull(engine, city, GY, GM, GD);
    const rec = {
      city: city.name, citySlug: city.slug, state: city.state,
      date: full.date, weekday: full.vara,
      sunrise: full.sunrise, sunset: full.sunset,
      tithi: { name: full.tithi, number: full.tithiNo },
      nakshatra: { name: full.nakshatra.name, pada: full.nakshatra.pada, lord: full.nakshatra.lord },
      yoga: full.yoga, karana: full.karana,
      moonSign: full.moonSign,
      rahuKaal: full.rahuKaal, yamaganda: full.yamaganda, gulika: full.gulika,
      ayanamsa: { name: AYAN_NAME, valueDeg: lahiriDeg },
      ephemeris: EPHEM,
      conventions: "Tithi, nakshatra, yoga and karana at sunrise; sunrise = centre of the Sun's disc, no refraction (PyJHora convention); all times IST (UTC+05:30).",
      attribution: "KundliVed (https://kundlived.pages.dev/)",
    };
    write(`api/panchang/${city.slug}.json`, JSON.stringify(rec, null, 1) + "\n");
    apiCities.push({ name: city.name, slug: city.slug, state: city.state, url: `/api/panchang/${city.slug}.json` });
  }
  write("api/panchang/index.json", JSON.stringify({
    name: "KundliVed Panchang API — today, per city",
    generatedAt: GEN_DATE,
    whatThisIs: "One static JSON file per city with TODAY's panchang, regenerated daily at 00:15 IST by the site's own engine. Free to use with attribution; no key, no quota. For dated history/forecast use /api/v1/panchanga/<city>/<date>.json.",
    endpoint: "/api/panchang/<city-slug>.json",
    cities: apiCities,
    attribution: "KundliVed (https://kundlived.pages.dev/)",
  }, null, 1) + "\n");

  /* ---------- F1: widget pages ---------- */
  const cityOptions = CITY40.map((c) => `<option value="${c.slug}">${esc(c.name)}</option>`).join("");
  write("widget/embed/index.html", `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Today's Panchang — KundliVed Widget</title>
<meta name="robots" content="noindex, follow">
<style>
  :root { --bg:#FAF8F1; --surface:#FFFFFF; --ink:#172033; --muted:#687184; --accent:#A61C1C; --gold:#B78A32; --border:rgba(90,75,45,.16); --shadow:0 1px 2px rgba(23,32,51,.05),0 14px 34px -22px rgba(23,32,51,.30); }
  [data-theme="dark"] { --bg:#070B18; --surface:#111C30; --ink:#F4F1E9; --muted:#A0ACC0; --accent:#E45A64; --gold:#D9B35E; --border:rgba(220,190,120,.17); --shadow:0 1px 2px rgba(0,0,0,.40),0 16px 36px -22px rgba(0,0,0,.75); }
  * { box-sizing:border-box; } body { margin:0; background:var(--bg); color:var(--ink); font-family:"Inter", system-ui, sans-serif; }
  .card { background:var(--surface); border:1px solid var(--border); border-radius:22px; box-shadow:var(--shadow); padding:14px 16px; margin:8px; }
  h1 { font-size:1.05rem; margin:0 0 2px; } .sub { color:var(--muted); font-size:.85rem; margin:0 0 10px; }
  table { width:100%; border-collapse:collapse; font-size:.92rem; }
  td { padding:.28rem 0; border-bottom:1px solid var(--border); } td.k { color:var(--muted); width:42%; }
  .foot { margin-top:10px; font-size:.85rem; } a { color:var(--accent); font-weight:700; text-decoration:none; }
  .compact table td { padding:.16rem 0; } .compact .opt { display:none; }
</style>
</head>
<body>
<div class="card" id="card">
  <h1>Today's Panchang</h1>
  <p class="sub" id="sub">Loading…</p>
  <table><tbody id="rows"></tbody></table>
  <p class="foot">Powered by <a href="https://kundlived.pages.dev/" target="_blank" rel="noopener">KundliVed</a> — free, no sign-up, nothing stored.</p>
</div>
<script>
  (function () {
    var q = new URLSearchParams(location.search);
    var city = (q.get("city") || "delhi").toLowerCase();
    var size = q.get("size") === "full" ? "full" : "compact";
    var theme = q.get("theme");
    if (theme === "dark" || theme === "light") document.documentElement.dataset.theme = theme;
    else if (matchMedia("(prefers-color-scheme: dark)").matches) document.documentElement.dataset.theme = "dark";
    if (size === "compact") document.getElementById("card").classList.add("compact");
    fetch("/api/panchang/" + encodeURIComponent(city) + ".json")
      .then(function (r) { if (!r.ok) throw new Error("bad city"); return r.json(); })
      .then(function (d) {
        document.getElementById("sub").textContent = d.city + " · " + d.weekday + " · " + d.date;
        var rows = [
          ["Tithi", d.tithi.name], ["Nakshatra", d.nakshatra.name + " (pada " + d.nakshatra.pada + ")"],
          ["Yoga", d.yoga], ["Karana", d.karana],
          ["Sunrise", d.sunrise], ["Sunset", d.sunset], ["Rahu Kaal", d.rahuKaal]
        ];
        if (size === "full") rows.push(["Yamaganda", d.yamaganda], ["Gulika", d.gulika], ["Moon sign", d.moonSign]);
        document.getElementById("rows").innerHTML = rows.map(function (r) {
          return "<tr><td class='k'>" + r[0] + "</td><td>" + r[1] + "</td></tr>";
        }).join("");
      })
      .catch(function () {
        document.getElementById("sub").textContent = "Panchang unavailable for this city — see kundlived.pages.dev";
      });
  })();
</script>
</body>
</html>
`);
  seoPage("widget/index.html", {
    title: "Free Panchang Widget for Your Website | KundliVed",
    description: "Embed today's Panchang — tithi, nakshatra, yoga, karana, Rahu Kaal, sunrise, sunset — on any website, free. Pick a city, size and theme; one line of code.",
    path: "/widget",
    crumbs: [["Home", "/"], ["Panchang Widget", "/widget/"]],
    jsonld: [{ ...WA_TOOL, name: "KundliVed — Panchang Widget", url: SITE + "/widget/" }, faqLd([
      { q: "Is the KundliVed widget really free?", a: "Yes. The widget and the Panchang API are free for any website, with attribution (the 'Powered by KundliVed' line the embed always shows). No key, no account, no quota — the data is a static file regenerated daily." },
      { q: "Does the widget track my visitors?", a: "No. The embed is a static page plus a static JSON file: no cookies, no tracking scripts, no data collected from your visitors. (KundliVed's own pages count visits with Cloudflare's cookieless counts and Google Analytics, which uses cookies — the embed itself stays clean.)" },
      { q: "Which cities and fields does it show?", a: "40 Indian cities. Compact shows tithi, nakshatra, yoga, karana, sunrise, sunset and Rahu Kaal; full adds Yamaganda, Gulika and the Moon sign. Values are computed daily by KundliVed's own engine (Swiss Ephemeris, Lahiri ayanamsa)." },
    ])],
    body: `
    <p class="kicker">Free Widget</p>
    <h1>The KundliVed Panchang widget</h1>
    <p>Put today's Panchang on your own website — tithi, nakshatra, yoga, karana, Rahu Kaal,
    sunrise and sunset for any of 40 Indian cities, refreshed daily at 00:15 IST. Choose a city,
    a size and a theme, preview it live, and copy the single line of code. The embed always
    shows its “Powered by KundliVed” link; that attribution is the whole price.</p>
    <div class="card">
      <label>City <select id="wCity">${cityOptions}</select></label>
      <label>Size <select id="wSize"><option value="compact">Compact</option><option value="full">Full</option></select></label>
      <label>Theme <select id="wTheme"><option value="auto">Auto</option><option value="light">Light</option><option value="dark">Dark</option></select></label>
      <p><iframe id="wPreview" title="Panchang widget preview" style="width:100%;max-width:430px;height:430px;border:0" src="/widget/embed/?city=delhi&size=compact"></iframe></p>
      <p><label for="wCode">Embed code</label><textarea id="wCode" aria-label="Embed code" rows="3" readonly style="width:100%"></textarea></p>
      <p><button type="button" class="cta" id="wCopy" style="border:0;cursor:pointer">Copy embed code</button></p>
    </div>
    <script>
      (function () {
        var city = document.getElementById("wCity"), size = document.getElementById("wSize"), theme = document.getElementById("wTheme");
        function sync() {
          var src = "/widget/embed/?city=" + city.value + "&size=" + size.value + (theme.value !== "auto" ? "&theme=" + theme.value : "");
          document.getElementById("wPreview").src = src;
          document.getElementById("wCode").value = '<iframe src="https://kundlived.pages.dev' + src + '" style="width:100%;max-width:430px;height:430px;border:0" title="Today\\'s Panchang — KundliVed" loading="lazy"></iframe>';
        }
        [city, size, theme].forEach(function (el) { el.addEventListener("change", sync); });
        sync();
        document.getElementById("wCopy").addEventListener("click", function () {
          var ta = document.getElementById("wCode"); ta.select();
          if (navigator.clipboard) navigator.clipboard.writeText(ta.value);
          this.textContent = "Copied!";
          var b = this; setTimeout(function () { b.textContent = "Copy embed code"; }, 2000);
        });
      })();
    </script>
    <h2>Questions people ask</h2>
    <h3>Is the KundliVed widget really free?</h3><p>Yes — free for any website with attribution; no key, no account, no quota. The data is a static file regenerated daily.</p>
    <h3>Does the widget track my visitors?</h3><p>No. The embed is a static page plus a static JSON file: no cookies, no tracking scripts, nothing collected from your visitors.</p>
    <h3>Which cities and fields does it show?</h3><p>40 Indian cities; compact shows tithi, nakshatra, yoga, karana, sunrise, sunset and Rahu Kaal, and full adds Yamaganda, Gulika and the Moon sign.</p>
    <p>Building something instead? The same data is a <a href="/developers/">free JSON API</a>.</p>`,
  });

  /* ---------- F1: /developers/ ---------- */
  seoPage("developers/index.html", {
    title: "Developers — Free Panchang API & Widget | KundliVed",
    description: "KundliVed's free Panchang API and widget: static JSON for 40 Indian cities, regenerated daily, CORS-open, attribution only. AGPL-3.0 code.",
    path: "/developers",
    crumbs: [["Home", "/"], ["Developers", "/developers/"]],
    jsonld: [{ ...WA_TOOL, name: "KundliVed — Developers", url: SITE + "/developers/" }],
    body: `
    <p class="kicker">Developers</p>
    <h1>Free Panchang API &amp; widget</h1>
    <p>Everything KundliVed computes for the public pages is also published as static files —
    no server, no key, no quota, CORS open (<code>Access-Control-Allow-Origin: *</code>). The files
    are regenerated daily at 00:15 IST by the same engine that runs the calculator
    (Swiss Ephemeris 3.02.00, JPL DE441 basis, Lahiri ayanamsa), so the API can never disagree
    with the site.</p>
    <h2>Today's Panchang, per city</h2>
    <p><code>GET /api/panchang/{city}.json</code> — one file per city for the 40 largest Indian
    cities, listed in <a href="/api/panchang/index.json">/api/panchang/index.json</a>. Example:
    <a href="/api/panchang/delhi.json">/api/panchang/delhi.json</a>. Fields: date, weekday,
    sunrise, sunset, tithi (name + number), nakshatra (name, pada, lord), yoga, karana, Moon sign,
    Rahu Kaal, Yamaganda, Gulika, the ayanamsa name and value, the ephemeris, and an attribution
    string. Cache for an hour; the file changes once a day.</p>
    <h2>Dated Panchanga (the v1 API)</h2>
    <p><code>GET /api/v1/panchanga/{city}/{YYYY-MM-DD}.json</code> covers a rolling window
    (two days back, a year forward) for 26 cities, and <code>/api/v1/festivals-{year}.json</code>
    publishes the computed festival years. The index of everything is
    <a href="/api/v1/index.json">/api/v1/index.json</a>.</p>
    <h2>The widget</h2>
    <p>One iframe line embeds today's Panchang anywhere — see the
    <a href="/widget/">widget page</a> for the live preview and the copy-paste code. The embed
    target is <code>/widget/embed/?city=delhi&amp;size=compact</code> (sizes compact/full, optional
    <code>theme=light|dark</code>). It sets no cookies and runs no tracking; its
    “Powered by KundliVed” link is part of the embed and may not be removed.</p>
    <h2>Terms</h2>
    <p>Free for any use — personal, commercial, in apps — under two conditions: keep the
    attribution visible (the widget's Powered-by line, or a “Data: KundliVed” credit beside API
    data), and use it reasonably (cache the files; they are static and cheap, but a million
    uncached hits a day is not reasonable use). The site's code is open source under
    AGPL-3.0 — <a href="${GH}">the KundliVed repository on GitHub</a>; the Swiss Ephemeris
    library it drives is AGPL-3.0-or-later. Panchanga values carry their conventions in every file:
    limbs at sunrise, disc-centre sunrise with no refraction (the PyJHora convention).</p>
    <p>Found a wrong number? <a href="/contact/">Tell us</a> — corrections are published in the
    <a href="/guides/corrections">corrections log</a>.</p>`,
  });

  /* ---------- F2: the birth-date finder tool ---------- */
  seoPage("nakshatra-finder/index.html", {
    title: "Find Your Nakshatra & Rashi by Birth Date | KundliVed",
    description: "Free on-device finder: enter your date of birth and see your Moon's nakshatra, pada and rashi (Moon sign) — computed in your browser, nothing uploaded.",
    path: "/nakshatra-finder",
    crumbs: [["Home", "/"], ["Nakshatra Finder", "/nakshatra-finder/"]],
    jsonld: [{ ...WA_TOOL, name: "KundliVed — Nakshatra & Rashi Finder", url: SITE + "/nakshatra-finder/" }],
    body: `
    <p class="kicker">Free Tool · Runs On Your Device</p>
    <h1>Find your nakshatra &amp; rashi by birth date</h1>
    <p>Your janma nakshatra and janma rashi are set by the Moon's position at your birth. Enter
    your date of birth below — the calculation runs in your browser with the same engine as the
    <a href="/">full kundli calculator</a>, and nothing is uploaded anywhere.</p>
    <div class="card">
      <label>Date of birth <input type="date" id="fDob"></label>
      <label>Time of birth (if known) <input type="time" id="fTob" value="12:00"></label>
      <p><button type="button" class="cta" id="fGo" style="border:0;cursor:pointer">Find my nakshatra &amp; rashi</button></p>
      <div id="fOut" aria-live="polite"></div>
      <p class="muted">No time known? The finder uses noon. The Moon moves about 13° a day, so
      if your result sits within a degree of a sign or nakshatra edge, the exact birth time
      decides — the <a href="/">full calculator</a> shows both frames in that case.</p>
    </div>
    <h2>Nakshatra by date (any day)</h2>
    <p>Which nakshatra is the Moon in on a given date? Pick a date to see the station prevailing
    at sunrise in Delhi that day — the panchanga convention.</p>
    <div class="card">
      <label>Date <input type="date" id="fDate2"></label>
      <p><button type="button" class="cta" id="fGo2" style="border:0;cursor:pointer">Show the day's nakshatra</button></p>
      <div id="fOut2" aria-live="polite"></div>
    </div>
    <script type="module">
      const out = document.getElementById("fOut"), out2 = document.getElementById("fOut2");
      let mods = null;
      async function load() {
        if (mods) return mods;
        const [k, d] = await Promise.all([import("/js/kundli.js"), import("/js/daily.js")]);
        const engine = await k.createKundliEngine();
        mods = { k, d, engine };
        return mods;
      }
      const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-");
      document.getElementById("fGo").addEventListener("click", async () => {
        const dv = document.getElementById("fDob").value, tv = document.getElementById("fTob").value || "12:00";
        if (!dv) { out.textContent = "Please pick a date of birth first."; return; }
        out.textContent = "Calculating on your device…";
        try {
          const { k, engine } = await load();
          const [y, m, dd] = dv.split("-").map(Number), [hh, mm] = tv.split(":").map(Number);
          const chart = engine.computeChart({ year: y, month: m, day: dd, hour: hh, minute: mm, second: 0, lat: 28.6139, lon: 77.209, tzOffsetMinutes: 330 });
          const moon = chart.grahas[1];
          const sign = k.SIGNS[moon.sign], nak = k.NAKSHATRAS[moon.nakshatra.index];
          const edge = Math.min(moon.degree, 30 - moon.degree) < 1 || (moon.nakshatra.within < 1 || moon.nakshatra.within > 12.333);
          out.innerHTML = "<p><strong>Janma nakshatra:</strong> <a href='/nakshatra/" + slug(nak) + "/'>" + nak + "</a>, pada " + moon.nakshatra.pada +
            "<br><strong>Janma rashi (Moon sign):</strong> <a href='/rashi/" + slug(sign) + "/'>" + sign + "</a></p>" +
            (edge ? "<p><strong>Close to an edge:</strong> your Moon is within a degree of a boundary, so the exact birth time matters — generate the <a href='/'>full kundli</a> to see both frames.</p>" : "") +
            "<p>Your Vimshottari dasha sequence opens with " + moon.nakshatra.lord + ". For the complete chart — Lagna, houses, dashas, strengths — run the <a href='/'>free kundli calculator</a>.</p>";
        } catch (e) { out.textContent = "The calculator could not load — check the connection and try again."; }
      });
      document.getElementById("fGo2").addEventListener("click", async () => {
        const dv = document.getElementById("fDate2").value;
        if (!dv) { out2.textContent = "Please pick a date first."; return; }
        out2.textContent = "Calculating on your device…";
        try {
          const { k, d, engine } = await load();
          const [y, m, dd] = dv.split("-").map(Number);
          const p = d.dailyPanchanga(engine, { lat: 28.6139, lon: 77.209, tzOffsetMinutes: 330 }, y, m, dd);
          const nak = p.nakshatra.name;
          out2.innerHTML = "<p>At sunrise in Delhi on " + dv + " the Moon is in <strong><a href='/nakshatra/" + slug(nak) + "/'>" + nak + "</a></strong> (pada " + p.nakshatra.pada + "), tithi " + p.tithi + ", Moon sign " + p.moonSign + ". Full day: <a href='/panchanga/delhi/'>Delhi panchanga</a>.</p>";
        } catch (e) { out2.textContent = "The calculator could not load — check the connection and try again."; }
      });
    </script>
    <p>Reference: <a href="/nakshatra/">all 27 nakshatras</a> · <a href="/rashi/">all 12 rashis</a> ·
    <a href="/guides/nakshatra-basics">nakshatra basics, the guide</a>.</p>`,
  });

  /* ---------- F3: privacy-first positioning pages ---------- */
  const verifySection = `
    <h2>How to verify this yourself</h2>
    <p>Do not take our word for it — check, in two minutes, with the browser already on your
    phone or computer:</p>
    <ul class="tight">
      <li>Open KundliVed, then open your browser's developer tools and its <strong>Network</strong>
      tab (on desktop Chrome/Edge/Firefox: F12, then “Network”).</li>
      <li>Generate a kundli. Watch the network list: the page loads its code and ephemeris files
      once, and — with the optional cloud cross-check left off (the default) — <strong>no request carries your birth date, time or place anywhere</strong>: the
      calculation happens in the page, in a Web Worker, on your device. Switch the cross-check
      on and you will see exactly one request to the verification API, carrying the birth
      date, time and coordinates for that check.</li>
      <li>Disconnect from the internet and reload: after the first visit the calculator still
      works fully offline, because nothing about it needs a server.</li>
      <li>Read the code: the whole site is open source (AGPL-3.0) —
      <a href="${GH}">the KundliVed repository on GitHub</a>.</li>
    </ul>`;
  const compareTable = `
    <table class="data"><thead><tr><th>Question</th><th>KundliVed</th></tr></thead><tbody>
      <tr><td>What happens to my birth details?</td><td>They stay on your device. Calculations run in your browser; saved profiles live in your browser's local storage, on your device only. The single optional exception is the cloud cross-check in Advanced settings (off by default), which sends the birth date, time and coordinates to the verification API for one check and stores nothing.</td></tr>
      <tr><td>Ads?</td><td>None. No ad networks, no sponsored placements, nothing to sell you.</td></tr>
      <tr><td>Sign-up?</td><td>None. No accounts, no email address, no password — there is nothing to sign up to.</td></tr>
      <tr><td>Are the calculation settings shown?</td><td>Yes — every chart prints its ayanamsa and value, node convention, house system and engine (the Chart Receipt), and the Method page shows the working.</td></tr>
      <tr><td>Source code?</td><td>Public, AGPL-3.0. The benchmark that verifies the numbers (103 charts) is public too.</td></tr>
      <tr><td>What data does the site itself collect?</td><td>Aggregate visit counts — Cloudflare Web Analytics (cookieless) and Google Analytics (uses cookies): how many visits, roughly from where, never who, and never anything about your chart. No ads.</td></tr>
    </tbody></table>`;
  seoPage("free-kundli-no-signup/index.html", {
    title: "Free Kundli, No Sign-Up — Nothing Stored | KundliVed",
    description: "A complete janma kundli with no sign-up, no email, no account — birth details stay on your device. Vargas, dashas, Shadbala and matching included.",
    path: "/free-kundli-no-signup",
    crumbs: [["Home", "/"], ["Free Kundli, No Sign-Up", "/free-kundli-no-signup/"]],
    jsonld: [{ ...WA_TOOL, name: "KundliVed — Free Kundli, No Sign-Up", url: SITE + "/free-kundli-no-signup/" }, faqLd([
      { q: "Do I really not need an account?", a: "Really. There is no account system on KundliVed at all — no email field, no password, nothing to verify. Open the page and calculate." },
      { q: "Where do my birth details go?", a: "Nowhere, by default. The Swiss Ephemeris runs as WebAssembly in your browser; your date, time and place are typed into a page that computes locally, and saved profiles are stored in your own browser, on your device. The one optional exception is the cloud cross-check in Advanced settings (off by default): only if you switch it on are the date, time and coordinates sent to the verification API for that check, and it stores nothing." },
      { q: "What do I get without signing up?", a: "Everything the site has: the full chart with vargas D1–D60, Vimshottari and other dashas, Shadbala, Ashtakavarga, yogas, Lal Kitab and KP views, matching, daily panchanga and PDF reports." },
      { q: "Can I save my chart for later without an account?", a: "Yes — save it as a profile in your own browser (stored on your device only), print it, or download the full Janma Patrika report. Your saved profile is uploaded nowhere, so nothing needs an account to hold it." },
    ])],
    related: [
      ["Private kundli — your data stays yours", "/private-kundli/", "Exactly what happens to your birth details, and how to verify it in your own browser."],
      ["Kundli without ads", "/kundli-without-ads/", "No ad networks, no sponsored results — and how the site runs without them."],
      ["A calmer kundli alternative", "/kundli-alternative/", "What KundliVed does differently, stated factually."],
      ["Privacy policy", "/privacy/", "The whole policy, in plain words."],
    ],
    body: `
    <p class="kicker">Free · No Sign-Up · Nothing Stored</p>
    <h1>Free kundli, no sign-up</h1>
    <p>Most kundli sites ask for an email before they show you a chart — or show the chart and
    keep the details. KundliVed asks for nothing: there is no account to create because there is
    no server storing anything. Type your birth details, and the Swiss Ephemeris — running as
    WebAssembly inside your own browser — computes the chart on the spot. Close the tab and the
    details are gone; save a profile and it is stored in your browser, on your device, nowhere
    else.</p>
    <p>Nothing is held back for members, because there are no members: the full chart with its
    vargas, dasha timelines, Shadbala and Ashtakavarga, the Lal Kitab and KP views, kundli
    matching and the daily panchanga are all simply there. Every chart prints its settings —
    ayanamsa and value, node convention, house system, engine — on its Chart Receipt, and the
    numbers are verified against a public 103-chart benchmark.</p>
    ${compareTable}
    ${verifySection}
    <h2>Questions people ask</h2>
    <h3>Do I really not need an account?</h3><p>Really. There is no account system on KundliVed at all — no email field, no password, nothing to verify. Open the page and calculate.</p>
    <h3>Where do my birth details go?</h3><p>Nowhere, by default. The calculation runs in your browser; saved profiles are stored in your own browser, on your device. The one optional exception is the cloud cross-check in Advanced settings (off by default), which sends the date, time and coordinates to the verification API for that check only, and stores nothing.</p>
    <h3>What do I get without signing up?</h3><p>Everything the site has — full chart, vargas, dashas, Shadbala, matching, daily panchanga and reports.</p>
    <h3>Can I save my chart for later without an account?</h3><p>Yes — save a profile in your own browser (on your device only), print the chart, or download the full report. Your saved profile is uploaded nowhere, so nothing needs an account to hold it.</p>
    <p><a class="cta" href="/">Make your free kundli — no sign-up</a></p>`,
  });
  seoPage("kundli-without-ads/index.html", {
    title: "Kundli Without Ads — No Popups, No Sponsored Results",
    description: "KundliVed carries no ads at all: no ad networks, no popups, no sponsored placements, no gemstone shop — a full kundli calculator that shows its working.",
    path: "/kundli-without-ads",
    crumbs: [["Home", "/"], ["Kundli Without Ads", "/kundli-without-ads/"]],
    jsonld: [{ ...WA_TOOL, name: "KundliVed — Kundli Without Ads", url: SITE + "/kundli-without-ads/" }, faqLd([
      { q: "Are there really no ads anywhere on KundliVed?", a: "None. No ad-network scripts, no banners, no popups, no sponsored listings, and nothing for sale — no gemstones, no paid reports, no premium tier. The page you calculate on is the whole product." },
      { q: "How does the site run without ads?", a: "It is a static site of plain files with an open-source engine; hosting a static site is cheap, and the project is a work of craft rather than a business. There is no revenue target to feed, so there is nothing to sell your attention to." },
      { q: "Is anything tracked instead?", a: "Visits are counted with aggregate analytics — Cloudflare's cookieless counts and Google Analytics, which uses cookies (how many, roughly where from — never who, and never anything about your chart). No tracking pixels, no advertising identifiers. Birth details stay on your device — the one optional exception is the cloud cross-check in Advanced settings (off by default), which sends the date, time and coordinates to the verification API only if you switch it on." },
    ])],
    related: [
      ["Free kundli, no sign-up", "/free-kundli-no-signup/", "No accounts, no email — and nothing stored."],
      ["Private kundli", "/private-kundli/", "What happens to your birth details, verifiable in your own browser."],
      ["A calmer kundli alternative", "/kundli-alternative/", "The factual comparison, about KundliVed only."],
    ],
    body: `
    <p class="kicker">No Ads · No Popups · Nothing For Sale</p>
    <h1>Kundli without ads</h1>
    <p>Open a typical kundli page and the chart is the small thing in the middle: banners above,
    popups over, a gemstone shop beside, and a “talk to astrologer” button blinking at the edge.
    KundliVed has none of that — not “fewer ads”, none. No ad networks are loaded, no sponsored
    result is ranked above a real one, and there is no shop: no gemstones, no paid remedies,
    no premium unlock, because there is nothing here being sold.</p>
    <p>That is possible because of what the site is: static files and an open-source engine,
    computed in your browser. A static site costs very little to serve, and this one was built
    as a piece of craft. With no revenue to raise, the design answers only one question — is
    the number right, and can you check it? Every chart prints its ayanamsa, node convention,
    house system and engine; the benchmark behind the numbers is public; the code is public
    (AGPL-3.0).</p>
    <p>One honest line, because “ad-free” claims deserve it: the site counts its own visits
    with aggregate analytics — Cloudflare's cookieless counts and Google Analytics, which
    uses cookies — totals and usage patterns, not identities. No ads.
    Your birth details are not part of even that: they are calculated on your device and, by
    default, never transmitted — the optional cloud cross-check in Advanced settings is the
    one exception, and it stays off unless you switch it on.</p>
    <h2>Questions people ask</h2>
    <h3>Are there really no ads anywhere on KundliVed?</h3><p>None — no ad scripts, banners, popups or sponsored placements, and nothing for sale: no gemstones, no paid reports, no premium tier.</p>
    <h3>How does the site run without ads?</h3><p>It is a static site with an open-source engine; serving static files is cheap, and the project has no revenue target to feed.</p>
    <h3>Is anything tracked instead?</h3><p>Only aggregate visit counts — Cloudflare's cookieless counts and Google Analytics, which uses cookies. No tracking pixels, no advertising identifiers — and birth details stay on your device.</p>
    <p><a class="cta" href="/">Open the ad-free kundli calculator</a></p>`,
  });
  seoPage("private-kundli/index.html", {
    title: "Private Kundli — Calculated on Your Device",
    description: "A private kundli calculator by construction: the ephemeris runs in your browser, profiles stay in your browser — verify it in the Network tab.",
    path: "/private-kundli",
    crumbs: [["Home", "/"], ["Private Kundli", "/private-kundli/"]],
    jsonld: [{ ...WA_TOOL, name: "KundliVed — Private Kundli", url: SITE + "/private-kundli/" }, faqLd([
      { q: "What makes KundliVed private by construction, not just by promise?", a: "The calculator is a static page plus a WebAssembly ephemeris: computing needs no server at all, and by default nothing is sent anywhere. The one optional exception is the cloud cross-check (off by default) — a single verification endpoint the calculator speaks to only when you switch the check on, which stores nothing. Promises can be broken quietly; a check that is off by default, and visible in the Network tab when on, cannot run quietly." },
      { q: "Are saved profiles private too?", a: "Yes. Profiles are stored in your browser's local storage on your own device, under your control, and are deleted when you delete them or clear the browser's data. They are never synced or backed up anywhere by KundliVed." },
      { q: "What about share links?", a: "The share pages carry only two sign names (Lagna sign and Moon sign) — never a date, time, place or name. The chart link the app copies for your own use keeps its data in the link fragment, which browsers never send to a server." },
    ])],
    related: [
      ["Free kundli, no sign-up", "/free-kundli-no-signup/", "No accounts and nothing stored — the companion page."],
      ["Kundli without ads", "/kundli-without-ads/", "No ad networks watching either."],
      ["Privacy policy", "/privacy/", "The formal policy, in plain words."],
    ],
    body: `
    <p class="kicker">Privacy By Construction</p>
    <h1>Private kundli</h1>
    <p>A birth chart is personal data of a particular kind: your exact date, time and place of
    birth, the raw material of identity documents. Most calculators ask you to hand it to a
    server and trust a policy page. KundliVed is built the other way — the ephemeris is a
    WebAssembly file your browser downloads once, like an image, and every calculation runs
    locally, in a worker on your device. No KundliVed server receives birth
    details by default; the architecture's only inbox is a single optional cross-check
    endpoint, and the calculator speaks to it only if you switch that check on.</p>
    <p>What stays on your device: the details you type, the charts you generate, and any
    profiles you save (in your browser's local storage, deletable by you at any time). What
    the site itself sees: aggregate visit counts — Cloudflare's cookieless counts and Google
    Analytics, which uses cookies — that someone visited, never who,
    and never what they calculated. No ads.</p>
    ${verifySection}
    <h2>Questions people ask</h2>
    <h3>Private by construction — what does that mean?</h3><p>Computing needs no server endpoint at all. The calculator is a static page plus a WebAssembly ephemeris; the one optional verification endpoint is used only if you switch the cloud cross-check on (it is off by default), and it stores nothing.</p>
    <h3>Are saved profiles private too?</h3><p>Yes — they live in your browser's local storage on your device, never synced, and deleting them is final.</p>
    <h3>What about share links?</h3><p>Share pages carry only two sign names — Lagna sign and Moon sign. No date, time, place or name is ever in a shared link.</p>
    <p><a class="cta" href="/">Make a private kundli — calculated on your device</a></p>`,
  });
  seoPage("kundli-alternative/index.html", {
    title: "A Kundli Alternative That Shows Its Working | KundliVed",
    description: "KundliVed as an alternative way to get a kundli: computed on your device, settings printed on every chart, a 103-chart benchmark, no ads, no sign-up.",
    path: "/kundli-alternative",
    crumbs: [["Home", "/"], ["A Kundli Alternative", "/kundli-alternative/"]],
    jsonld: [{ ...WA_TOOL, name: "KundliVed — A Kundli Alternative", url: SITE + "/kundli-alternative/" }, faqLd([
      { q: "What does KundliVed do differently?", a: "Four things, all checkable: calculations run on your device instead of a server; every chart prints its full settings (ayanamsa and value, node convention, house system, engine) on a Chart Receipt; the accuracy claim is a public 103-chart benchmark you can re-run; and the code is open source under AGPL-3.0." },
      { q: "Is KundliVed free, completely?", a: "Yes — the full calculator, matching, daily panchanga and reports, with no sign-up, no ads and no paid tier. It is a static site; there is nothing to unlock." },
      { q: "How do I know the calculations are right?", a: "Read the Method page: conventions are printed, the 103-chart benchmark against the reference implementation is published with its results, and an independent Skyfield/JPL DE440 ladder cross-checks the ephemeris. Where the site knowingly differs from a reference, the difference is documented, not hidden." },
    ])],
    related: [
      ["Free kundli, no sign-up", "/free-kundli-no-signup/", "The no-account, nothing-stored promise in full."],
      ["Private kundli", "/private-kundli/", "Privacy by construction, and how to verify it."],
      ["Method & the 103-chart benchmark", "/method/", "How every number is calculated and verified."],
    ],
    body: `
    <p class="kicker">An Alternative, Stated Factually</p>
    <h1>A kundli alternative that shows its working</h1>
    <p>This page makes no claims about any other kundli service — only about this one, in terms
    you can check. KundliVed is a kundli calculator built around verification: the numbers are
    computed on your device by the Swiss Ephemeris, every chart states the conventions it was
    computed under, and the accuracy claim is not an adjective but a published benchmark —
    103 charts, computed against the reference implementation, results public, disagreements
    documented rather than smoothed over.</p>
    ${compareTable}
    <p>If you try KundliVed, try it the way it asks to be tried: generate a chart, read the
    Chart Receipt, open the Method page, and check one number against any source you trust.
    The site would rather lose you to a verified disagreement than keep you with an unchecked
    claim — its <a href="/guides/corrections">corrections log</a> is where those disagreements
    end up, in public.</p>
    <h2>Questions people ask</h2>
    <h3>What does KundliVed do differently?</h3><p>On-device calculation, a Chart Receipt on every chart, a public 103-chart benchmark, and open-source code (AGPL-3.0) — all checkable from this page's links.</p>
    <h3>Is KundliVed free, completely?</h3><p>Yes. Full calculator, matching, daily panchanga and reports — no sign-up, no ads, no paid tier.</p>
    <h3>How do I know the calculations are right?</h3><p>The Method page prints the conventions; the benchmark and the independent DE440 ladder are published; known differences are documented, not hidden.</p>
    <p><a class="cta" href="/">Try the alternative — free kundli, settings printed</a></p>`,
  });

  /* ---------- F4: 144 share pages (noindex, sign names only) ------ */
  const shareShell = ({ lagna, moon }) => {
    const pair = `${lagna} Lagna · ${moon} Moon`;
    const url = SITE + `/share/${slugify(lagna)}-${slugify(moon)}/`;
    const img = SITE + `/share/img/${slugify(lagna)}-${slugify(moon)}.png`;
    const desc = `Lagna in ${lagna}, Moon in ${moon} — a KundliVed chart combination. What the pairing means, plus a free kundli maker that stores nothing.`;
    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(pair)} — KundliVed</title>
  <meta name="description" content="${esc(desc)}">
  <meta name="robots" content="noindex, follow">
  <link rel="canonical" href="${url}">
  <link rel="icon" href="/icons/icon-192.png" type="image/png">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="KundliVed">
  <meta property="og:title" content="${esc(pair)}">
  <meta property="og:description" content="${esc(desc)}">
  <meta property="og:url" content="${url}">
  <meta property="og:image" content="${img}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${esc(pair)}">
  <meta name="twitter:description" content="${esc(desc)}">
  <meta name="twitter:image" content="${img}">
  <script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@graph": [
    { "@type": "WebPage", name: `${pair} — KundliVed`, description: desc, url },
    { "@type": "BreadcrumbList", itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: SITE + "/" },
      { "@type": "ListItem", position: 2, name: pair, item: url } ] },
  ] })}</script>
${GA_SNIPPET}
  <style>
    :root { --bg:#FAF6EC; --surface:#FFFFFF; --surface-2:#F5EFE0; --ink:#1F1B16; --muted:#6B6257; --accent:#A61C1C; --accent-hover:#8C1616; --on-accent:#FFFFFF; --gold:#C68B17; --border:#E8DECB; --focus:#7D550A; --kicker:#7D550A; --shadow:0 1px 2px rgb(42 27 22 / 0.05), 0 12px 32px -20px rgb(42 27 22 / 0.28); color-scheme:light; }
    @media (prefers-color-scheme: dark) { :root { --bg:#0B0A14; --surface:#131122; --surface-2:#1B1830; --ink:#F4F3F8; --muted:#A8A4C4; --accent:#E0594F; --accent-hover:#EC766D; --on-accent:#1B1830; --gold:#F5B942; --border:#2A2750; --focus:#F5B942; --kicker:#E3B04B; --shadow:0 1px 2px rgb(0 0 0 / 0.35), 0 12px 32px -20px rgb(0 0 0 / 0.6); color-scheme:dark; } }
    @media print { :root { --bg:#FAF6EC; --surface:#FFFFFF; --surface-2:#F5EFE0; --ink:#1F1B16; --muted:#6B6257; --accent:#A61C1C; --accent-hover:#8C1616; --on-accent:#FFFFFF; --gold:#C68B17; --border:#E8DECB; --focus:#7D550A; --kicker:#7D550A; --shadow:none; } }
    body { margin:0; background:var(--bg); color:var(--ink); font-family:"Inter", "Noto Sans Devanagari", "Noto Sans Tamil", system-ui, -apple-system, "Segoe UI", sans-serif; line-height:1.65; -webkit-font-smoothing:antialiased; }
    .wrap { max-width:40rem; margin:0 auto; padding:2rem 1.1rem 3rem; text-align:center; }
    .logo { font-family:"Cormorant Garamond", "Noto Serif Devanagari", "Noto Serif Tamil", Georgia, "Times New Roman", serif; font-size:1.5rem; font-weight:700; color:var(--ink); text-decoration:none; }
    .logo b { color:var(--accent); }
    .logo:hover { color:var(--ink); }
    .card { background:var(--surface); border:1px solid var(--border); border-radius:1rem; box-shadow:var(--shadow); padding:2rem 1.4rem; margin-top:1.6rem; }
    h1 { font-family:"Cormorant Garamond", "Noto Serif Devanagari", "Noto Serif Tamil", Georgia, "Times New Roman", serif; font-size:2.2rem; font-weight:600; margin:.2rem 0 .6rem; }
    .kicker { color:var(--kicker); font-weight:700; letter-spacing:.08em; text-transform:uppercase; font-size:.78rem; }
    .cta { display:inline-block; background:var(--accent); color:var(--on-accent); padding:10px 18px; border:1px solid var(--accent); border-radius:10px; font-weight:700; text-decoration:none; margin-top:1rem; transition:background-color .15s ease, border-color .15s ease; }
    .cta:hover { background:var(--accent-hover); border-color:var(--accent-hover); color:var(--on-accent); }
    .wa { display:inline-block; border:1px solid var(--accent); color:var(--accent); padding:10px 18px; border-radius:10px; font-weight:700; text-decoration:none; margin-top:.6rem; transition:background-color .15s ease; }
    .wa:hover { background:var(--surface-2); }
    a { color:var(--accent); text-underline-offset:3px; } a:hover { color:var(--accent-hover); } .muted { color:var(--muted); }
    :focus-visible { outline:3px solid var(--focus); outline-offset:2px; }
    @media (prefers-reduced-motion: reduce) { * { transition:none !important; } }
  </style>
</head>
<body>
  <div class="wrap">
    <a class="logo" href="/">Kundli<b>Ved</b></a>
    <div class="card">
      <p class="kicker">A KundliVed Combination</p>
      <h1>${esc(pair)}</h1>
      <p>This chart pairs a <a href="/rashi/${slugify(lagna)}/">${esc(lagna)}</a> Lagna — the sign
      rising at birth, which frames the houses — with the Moon in
      <a href="/rashi/${slugify(moon)}/">${esc(moon)}</a>, the janma rashi that rashifal and
      transit-counting read from. In the classical picture the Lagna sign colours the native's
      approach to the world, while the Moon sign colours the inner weather; how the two work
      together depends on the whole chart — the lords, the houses between them, and the dasha
      running. This page carries only the two sign names, by design: no birth date, time, place
      or name is ever in a KundliVed share link.</p>
      <p><a class="cta" href="/">Make your own kundli (free, nothing stored)</a></p>
      <p><a class="wa" href="https://wa.me/?text=${encodeURIComponent(`My KundliVed combination: ${pair} — ` + url)}" rel="noopener">Share on WhatsApp</a></p>
      <p class="muted">Computed openly — Swiss Ephemeris, Lahiri ayanamsa, settings printed on
      every chart. For study and guidance only.</p>
    </div>
  </div>
</body>
</html>
`;
  };
  for (const lagna of SIGNS) {
    for (const moon of SIGNS) {
      write(`share/${slugify(lagna)}-${slugify(moon)}/index.html`, shareShell({ lagna, moon }));
    }
  }

  /* ---------- F5: daily post, RSS feed, calendar feeds ----------- */
  const delhiToday = computeDayFull(engine, DELHI, GY, GM, GD);
  const pakshaOf = (no) => (no === 15 ? "Purnima" : no === 30 ? "Amavasya" : no < 15 ? "Shukla Paksha" : "Krishna Paksha");
  const postText = (rec, dateISO) => {
    const en = `KundliVed Daily Panchang — ${fmtDateLong(dateISO)} (Delhi)\nTithi: ${pakshaOf(rec.tithiNo)} ${rec.tithi} · Nakshatra: ${rec.nakshatra.name} (pada ${rec.nakshatra.pada}) · Yoga: ${rec.yoga} · Karana: ${rec.karana}\nSunrise ${rec.sunrise} · Sunset ${rec.sunset} · Rahu Kaal ${rec.rahuKaal}\nFull panchang: ${SITE}/panchanga/delhi/`;
    /* Hindi post fully in Hindi (inspection find): the date line used to
       print the English fmtDateLong ("Monday, 7 December 2026") and the
       yoga/karana printed in Latin script while tithi/nakshatra were
       Devanagari. Names now come from the app's own i18n tables — the
       same ones the calculator prints — with the English name as the
       fallback, exactly as the app falls back. */
    const [hy, hm, hd] = dateISO.split("-").map(Number);
    const hiDate = `${VARA_BY_LANG.hi[new Date(Date.UTC(hy, hm - 1, hd)).getUTCDay()]}, ${hd} ${MONTHS_BY_LANG.hi[hm - 1]} ${hy}`;
    const hiYoga = YOGA_BY_LANG.hi[YOGA_NAMES.indexOf(rec.yoga)] || rec.yoga;
    const hiKarana = KARANA_BY_LANG.hi[rec.karana] || rec.karana;
    const hi = `कुंडलीवेद दैनिक पंचांग — ${hiDate} (दिल्ली)\nतिथि: ${TITHI_HI_FULL(rec)} · नक्षत्र: ${NAK_HI_MAP[rec.nakshatra.name] || rec.nakshatra.name} · योग: ${hiYoga} · करण: ${hiKarana}\nसूर्योदय ${rec.sunrise} · सूर्यास्त ${rec.sunset} · राहु काल ${rec.rahuKaal}\nपूरा पंचांग: ${SITE}/panchanga/delhi/`;
    return { en, hi };
  };
  const TITHI_HI_FULL = (rec) => `${rec.tithiNo <= 15 ? "शुक्ल पक्ष" : "कृष्ण पक्ष"} ${TITHI_BY_LANG.hi[rec.tithiNo - 1]}`;
  const NAK_HI_MAP = Object.fromEntries(NAKSHATRAS.map((n, i) => [n, NAKSHATRAS_HI[i]]));
  const todayPost = postText(delhiToday, GEN_DATE);
  write("out/daily-post.txt", todayPost.en + "\n\n" + todayPost.hi + "\n");
  // The daily image: PIL when available, else a themed SVG.
  let dailyImgPath = "/images/daily-panchang.svg";
  try {
    const { execFileSync } = await import("node:child_process");
    const spec = { dateLong: fmtDateLong(GEN_DATE), tithi: `${pakshaOf(delhiToday.tithiNo)} ${delhiToday.tithi}`, nakshatra: `${delhiToday.nakshatra.name} · Pada ${delhiToday.nakshatra.pada}`, yoga: delhiToday.yoga, karana: delhiToday.karana, sunrise: delhiToday.sunrise, sunset: delhiToday.sunset, rahuKaal: delhiToday.rahuKaal };
    fs.writeFileSync("/tmp/kv-daily-spec.json", JSON.stringify(spec));
    execFileSync("python3", [path.join(ROOT, "tools/gen-pages/make-daily-image.py"), "/tmp/kv-daily-spec.json", path.join(SITE_DIR, "images/daily-panchang.png")], { stdio: "pipe", timeout: 60000 });
    dailyImgPath = "/images/daily-panchang.png";
  } catch {
    write("images/daily-panchang.svg", `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1080" viewBox="0 0 1080 1080"><rect width="1080" height="1080" fill="#FAF6EC"/><rect x="36" y="36" width="1008" height="1008" rx="32" fill="#FFFFFF" stroke="#E8DECB" stroke-width="3"/><text x="540" y="150" text-anchor="middle" font-family="Georgia, serif" font-size="52" font-weight="bold" fill="#1F1B16">❖ KundliVed</text><text x="540" y="230" text-anchor="middle" font-family="sans-serif" font-size="30" fill="#C68B17">TODAY'S PANCHANG · DELHI</text><text x="540" y="320" text-anchor="middle" font-family="Georgia, serif" font-size="54" fill="#1F1B16">${esc(fmtDateLong(GEN_DATE))}</text><text x="540" y="450" text-anchor="middle" font-family="Georgia, serif" font-size="44" fill="#A61C1C">Tithi: ${esc(delhiToday.tithi)}</text><text x="540" y="540" text-anchor="middle" font-family="Georgia, serif" font-size="44" fill="#A61C1C">Nakshatra: ${esc(delhiToday.nakshatra.name)}</text><text x="540" y="630" text-anchor="middle" font-family="Georgia, serif" font-size="44" fill="#A61C1C">Rahu Kaal: ${esc(delhiToday.rahuKaal)}</text><text x="540" y="950" text-anchor="middle" font-family="sans-serif" font-size="28" fill="#6B6257">kundlived.pages.dev</text></svg>\n`);
  }
  const dailyBody = (rec, dateISO, isToday) => `
    <p class="kicker">Daily Panchang · Delhi</p>
    <h1>Daily Panchang — ${fmtDateLong(dateISO)}</h1>
    <div class="facts">
      <div class="fact"><div class="k">Tithi</div><div class="v">${esc(pakshaOf(rec.tithiNo))} ${esc(rec.tithi)}</div></div>
      <div class="fact"><div class="k">Nakshatra</div><div class="v">${esc(rec.nakshatra.name)} · Pada ${rec.nakshatra.pada}</div></div>
      <div class="fact"><div class="k">Yoga</div><div class="v">${esc(rec.yoga)}</div></div>
      <div class="fact"><div class="k">Karana</div><div class="v">${esc(rec.karana)}</div></div>
      <div class="fact"><div class="k">Sunrise · Sunset</div><div class="v">${esc(rec.sunrise)} · ${esc(rec.sunset)}</div></div>
      <div class="fact"><div class="k">Rahu Kaal</div><div class="v">${esc(rec.rahuKaal)}</div></div>
    </div>
    ${isToday ? `<p><img src="${dailyImgPath}" alt="Today's Panchang card for Delhi — ${esc(fmtDateLong(dateISO))}" style="max-width:100%;border-radius:1rem"></p>
    <p><a class="cta" href="${dailyImgPath}" download>Download image</a>` : `<p class="muted">Archive page for ${esc(fmtDateLong(dateISO))} — no image card is kept for past days (the card image always shows the current day).</p><p>`}
    <a class="wa" href="/panchanga/delhi/">Full Delhi panchanga — the whole month</a></p>
    <h2>Today's post (English)</h2>
    <pre id="postEn" style="white-space:pre-wrap">${esc(postText(rec, dateISO).en)}</pre>
    <p><button type="button" class="cta" id="copyPost" style="border:0;cursor:pointer">Copy text</button></p>
    <h2>आज का पोस्ट (हिंदी)</h2>
    <pre style="white-space:pre-wrap">${esc(postText(rec, dateISO).hi)}</pre>
    <script>
      document.getElementById("copyPost").addEventListener("click", function () {
        var t = document.getElementById("postEn").textContent;
        if (navigator.clipboard) navigator.clipboard.writeText(t);
        this.textContent = "Copied!";
        var b = this; setTimeout(function () { b.textContent = "Copy text"; }, 2000);
      });
    </script>
    ${isToday ? `<h2>Daily archive (past 29 days)</h2><ul class="tight">${Array.from({length:29},(_,i)=>addDays(dateISO,-(i+1))).map(iso=>`<li><a href="/daily/${iso}/">Daily Panchang — ${esc(fmtDateLong(iso))}</a></li>`).join("")}</ul>` : `<p><a href="/daily/">← Today's Daily Panchang</a></p>`}
    <p class="muted">Computed by KundliVed's own engine for Delhi (disc-centre sunrise, no
    refraction — the PyJHora convention), regenerated daily at 00:15 IST. Follow along via the
    <a href="/feed.xml">RSS feed</a>, the <a href="/calendar/">calendar feeds</a> or the
    <a href="/follow/">follow page</a>.</p>`;
  seoPage("daily/index.html", {
    title: `Daily Panchang Post — ${fmtDateShort(GEN_DATE)} | KundliVed`,
    description: `Delhi panchang post: ${pakshaOf(delhiToday.tithiNo)} ${delhiToday.tithi} tithi, ${delhiToday.nakshatra.name} nakshatra, ${delhiToday.yoga} yoga, Rahu Kaal ${delhiToday.rahuKaal} — in English and Hindi.`,
    path: "/daily",
    crumbs: [["Home", "/"], ["Daily Panchang Post", "/daily/"]],
    jsonld: [{ ...WA_TOOL, name: "KundliVed — Daily Panchang Post", url: SITE + "/daily/" }],
    body: dailyBody(delhiToday, GEN_DATE, true),
  });
  // Dated archive (the RSS feed's targets): the past 30 days, Delhi.
  const feedItems = [];
  for (let back = 0; back < 30; back++) {
    const iso = addDays(GEN_DATE, -back);
    const [yy, mm2, dd2] = iso.split("-").map(Number);
    const rec = computeDayFull(engine, DELHI, yy, mm2, dd2);
    if (back > 0) {
      page(`daily/${iso}/index.html`, {
        title: `Daily Panchang — ${fmtDateShort(iso)} (Delhi) | KundliVed`,
        description: `Delhi panchang for ${fmtDateShort(iso)}: ${pakshaOf(rec.tithiNo)} ${rec.tithi} tithi, ${rec.nakshatra.name} nakshatra, Rahu Kaal ${rec.rahuKaal} — computed by KundliVed.`,
        path: `/daily/${iso}/`,
        crumbs: [["Home", "/"], ["Daily Panchang Post", "/daily/"], [iso, `/daily/${iso}/`]],
        body: dailyBody(rec, iso, false),
        related: [],
      });
    }
    feedItems.push({ iso, rec, link: back === 0 ? "/daily/" : `/daily/${iso}/` });
  }
  /* SEO Round 2 fix: prune dated archive directories outside the
     current 29-day window. Until now the generator only ever ADDED a
     day, so the on-disk count grew by one per run and verify-phaseF's
     exact-count check (29 dated pages) failed every scheduled CI run —
     which is what froze /daily/ at the last successful commit. */
  {
    const keep = new Set(feedItems.slice(1).map((f) => f.iso));
    const dailyDir = path.join(SITE_DIR, "daily");
    for (const entry of fs.readdirSync(dailyDir, { withFileTypes: true })) {
      if (entry.isDirectory() && /^\d{4}-\d{2}-\d{2}$/.test(entry.name) && !keep.has(entry.name)) {
        fs.rmSync(path.join(dailyDir, entry.name), { recursive: true, force: true });
      }
    }
  }
  const rssEsc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  write("feed.xml", `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
<title>KundliVed — Daily Panchang (Delhi)</title>
<link>${SITE}/daily/</link>
<atom:link href="${SITE}/feed.xml" rel="self" type="application/rss+xml"/>
<description>Today's tithi, nakshatra, yoga and Rahu Kaal for Delhi, computed daily by KundliVed's own engine.</description>
<language>en</language>
<lastBuildDate>${new Date(GEN_DATE + "T00:15:00+05:30").toUTCString()}</lastBuildDate>
${feedItems.map(({ iso, rec, link }) => `<item>
<title>Daily Panchang — ${fmtDateLong(iso)}: ${rssEsc(pakshaOf(rec.tithiNo))} ${rssEsc(rec.tithi)}, ${rssEsc(rec.nakshatra.name)}</title>
<link>${SITE}${link}</link>
<guid isPermaLink="true">${SITE}${link}</guid>
<pubDate>${new Date(iso + "T00:15:00+05:30").toUTCString()}</pubDate>
<description>${rssEsc(postText(rec, iso).en)}</description>
</item>`).join("\n")}
</channel>
</rss>
`);
  /* ICS feeds */
  const vtz = ["BEGIN:VTIMEZONE", "TZID:Asia/Kolkata", "BEGIN:STANDARD", "DTSTART:19700101T000000", "TZOFFSETFROM:+0530", "TZOFFSETTO:+0530", "TZNAME:IST", "END:STANDARD", "END:VTIMEZONE"];
  const calHead = (name) => ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//KundliVed//Panchang Feed//EN", "CALSCALE:GREGORIAN", `X-WR-CALNAME:${name}`, ...vtz];
  for (const city of CITY40) {
    const lines = calHead(`KundliVed Panchang — ${city.name}`);
    for (let off = -2; off <= 30; off++) {
      const iso = addDays(GEN_DATE, off);
      const [yy, mm2, dd2] = iso.split("-").map(Number);
      const rec = computeDayFull(engine, city, yy, mm2, dd2);
      const d = iso.replace(/-/g, "");
      lines.push("BEGIN:VEVENT", `UID:panchang-${city.slug}-${iso}@kundlived.pages.dev`, `DTSTAMP:${icsStamp}`,
        `DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${addDays(iso, 1).replace(/-/g, "")}`,
        `SUMMARY:${icsEscF(`${rec.tithi} · ${rec.nakshatra.name} — ${city.name} Panchang`)}`,
        `DESCRIPTION:${icsEscF(`Tithi ${rec.tithi}, Nakshatra ${rec.nakshatra.name} pada ${rec.nakshatra.pada}, Yoga ${rec.yoga}, Karana ${rec.karana}. Sunrise ${rec.sunrise}, sunset ${rec.sunset}. Full day: ${SITE}/panchanga/${city.slug}/`)}`,
        "END:VEVENT");
      const [rkS, rkE] = rec.rahuKaal.split(" – ");
      if (rkS && rkE) {
        lines.push("BEGIN:VEVENT", `UID:rahukaal-${city.slug}-${iso}@kundlived.pages.dev`, `DTSTAMP:${icsStamp}`,
          `DTSTART;TZID=Asia/Kolkata:${d}T${rkS.replace(":", "")}00`,
          `DTEND;TZID=Asia/Kolkata:${d}T${rkE.replace(":", "")}00`,
          `SUMMARY:${icsEscF(`Rahu Kaal — ${city.name}`)}`,
          `DESCRIPTION:${icsEscF(`Rahu Kaal in ${city.name}: ${rec.rahuKaal} IST. How it is calculated: ${SITE}/guides/what-is-rahu-kaal`)}`,
          "END:VEVENT");
      }
    }
    lines.push("END:VCALENDAR");
    write(`calendar/panchang-${city.slug}.ics`, lines.join("\r\n") + "\r\n");
  }
  {
    const lines = calHead("KundliVed Sankranti");
    for (const year of FEST_YEARS) {
      for (const e of (festByYear[year] || []).filter((x) => x.kind === "sankranti")) {
        const d = e.dateISO.replace(/-/g, "");
        lines.push("BEGIN:VEVENT", `UID:sankranti-${e.dateISO}-${slugify(e.name)}@kundlived.pages.dev`, `DTSTAMP:${icsStamp}`,
          `DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${addDays(e.dateISO, 1).replace(/-/g, "")}`,
          `SUMMARY:${icsEscF(e.name)}`,
          `DESCRIPTION:${icsEscF(`${e.rule || ""} Calendar: ${SITE}/calendar/`)}`,
          "END:VEVENT");
      }
    }
    lines.push("END:VCALENDAR");
    write("calendar/sankranti.ics", lines.join("\r\n") + "\r\n");
  }
  {
    const lines = calHead("KundliVed Grahan (Eclipses)");
    for (const e of eclipsesOfYears(engine, FEST_YEARS)) {
      const start = new Date((e.jd - 2440587.5) * 86400000);
      const end = new Date(start.getTime() + 3600000);
      const fmtUtc = (dt) => dt.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
      lines.push("BEGIN:VEVENT", `UID:grahan-${e.dateISO}-${e.kind}@kundlived.pages.dev`, `DTSTAMP:${icsStamp}`,
        `DTSTART:${fmtUtc(start)}`, `DTEND:${fmtUtc(end)}`,
        `SUMMARY:${icsEscF(`${e.kind} eclipse — ${e.type}`)}`,
        `DESCRIPTION:${icsEscF(`Greatest eclipse near this time (UTC). Details and what an eclipse does to a chart: ${SITE}/panchang-2026-2027/`)}`,
        "END:VEVENT");
    }
    lines.push("END:VCALENDAR");
    write("calendar/grahan.ics", lines.join("\r\n") + "\r\n");
  }

  /* ---------- F5: /follow/ ---------- */
  seoPage("follow/index.html", {
    title: "Follow KundliVed — RSS, Calendars, Widget & API",
    description: "Every way to follow KundliVed: the daily Panchang RSS feed, subscribable calendar feeds, the embeddable widget and the free API.",
    path: "/follow",
    crumbs: [["Home", "/"], ["Follow KundliVed", "/follow/"]],
    jsonld: [{ ...WA_TOOL, name: "KundliVed — Follow", url: SITE + "/follow/" }],
    body: `
    <p class="kicker">Follow Along</p>
    <h1>Follow KundliVed</h1>
    <p>No accounts, no mailing list, no notifications to sell you — the old, open ways instead.
    Everything below is free; the feeds and widget carry no tracking scripts (site pages count visits as described in the privacy notice).</p>
    <h2>Daily Panchang by RSS</h2>
    <p><a href="/feed.xml">/feed.xml</a> — the last 30 days of the <a href="/daily/">daily
    Panchang post</a> (Delhi: tithi, nakshatra, yoga, Rahu Kaal), one entry a day at 00:15 IST.
    Add it to any feed reader.</p>
    <h2>Calendar feeds (subscribe once, updates itself)</h2>
    <ul class="tight">
      <li><a href="/calendar/panchang-delhi.ics">Panchang — Delhi</a> (one per city for all 40
      cities: <code>/calendar/panchang-{city}.ics</code>) — daily tithi/nakshatra plus a timed
      Rahu Kaal event.</li>
      <li><a href="/calendar/sankranti.ics">Sankranti feed</a> — every solar ingress of 2026–2027.</li>
      <li><a href="/calendar/grahan.ics">Grahan (eclipse) feed</a> — every solar and lunar eclipse of 2026–2027.</li>
    </ul>
    <p>The <a href="/calendar/">calendar page</a> explains how to subscribe in Google Calendar
    and Apple Calendar.</p>
    <h2>On your own website</h2>
    <p>The <a href="/widget/">Panchang widget</a> embeds today's Panchang anywhere with one line
    of code, and the <a href="/developers/">free API</a> serves the same data as JSON.</p>
    <h2>On the site itself</h2>
    <p>The <a href="/panchanga/delhi/">city panchanga pages</a> refresh daily, the
    <a href="/calendar/">festival calendars</a> cover 2026–2027 in full, and corrections are
    published in the <a href="/guides/corrections">corrections log</a>.</p>`,
  });
}

/* ------------------------------------------------------------------ */
/* 7. API index (the README, as JSON)                                  */
/* ------------------------------------------------------------------ */
write("api/v1/index.json", JSON.stringify({
  name: "KundliVed Static JSON API",
  version: "v1",
  generatedAt: GEN_DATE,
  whatThisIs: "Static files computed by KundliVed's own engine and refreshed daily. No server, no key, no quota — link and cache freely (AGPL-3.0 code; data CC-BY with attribution to KundliVed).",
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
/* 6g. SEO Round 3 (Dec 9, owner-approved "Do all" — sections B–E;    */
/* A1 custom domain explicitly excluded). Benchmark flagship, the     */
/* why-does-my-kundli-differ magnet, single-purpose calculators, the  */
/* 2027 calendar cluster, houses reference, the Marathi rashifal      */
/* pilot, the Show-Your-Math privacy page and the ayanamsa dataset.   */
/* Everything computes from the site's own engine and published       */
/* fixtures; no calculation code changes.                             */
/* ------------------------------------------------------------------ */
{
  const GH3 = "https://github.com/SUFISIR/kundlived";
  const REPORT3 = GH3 + "/issues/new?title=Wrong%20number%20report";
  const jdNoon3 = engine.swe.julday(GY, GM, GD, 6.5);
  const ayaNow = ayanamsaValues(engine, jdNoon3);
  const ayaVal = (k) => ayaNow.find((a) => a.key === k).value;
  const degFmt = (abs) => `${SIGNS[Math.floor(abs / 30)]} ${fmtDeg(abs % 30)}`;

  /* ---------- B2: the benchmark as a flagship, inspectable asset --- */
  const benchRef = JSON.parse(fs.readFileSync(path.join(SITE_DIR, "tests/reference-benchmark.json"), "utf8"));
  const benchRes = JSON.parse(fs.readFileSync(path.join(SITE_DIR, "data/benchmark-results.json"), "utf8"));
  const resByName = new Map(benchRes.cases.map((c) => [c.name, c]));
  const dataset = {
    name: "KundliVed Engine Benchmark — 103 charts vs PyJHora 5.0.8",
    version: "1.0.0",
    published: "2026-12-09",
    whatThisMeasures: "Agreement between KundliVed's browser engine (Swiss Ephemeris 3.02.00, JPL DE441 basis; 102 cases computed, 1 year-1000 case skipped as outside the built-in ephemeris range) and PyJHora 5.0.8 on identical inputs: Lagna + 9 graha longitudes within toleranceDeg, tithi and Moon nakshatra exact. Agreement with a reference implementation is consistency, not proof of absolute astronomical accuracy; the independent Skyfield/JPL DE440 ladder is described on the Ephemeris Validation methodology page.",
    oracle: benchRes.oracle,
    toleranceDeg: benchRes.toleranceDeg,
    settings: { ayanamsa: "Lahiri (Chitrapaksha)", node: "Mean node", houseSystem: "Whole sign", sunrise: "Centre of the Sun's disc, no refraction (PyJHora convention)" },
    cases: benchRef.cases.map((c) => ({
      name: c.name, category: c.category,
      birth: { date: c.dob.join("-"), time: c.tob.join(":"), lat: c.lat, lon: c.lon, tzOffsetHours: c.tz },
      expected: { lagnaAbsDeg: c.lagnaAbs, grahaAbsDeg: c.grahas, tithiNumber: c.tithi, moonNakshatraIndex: c.moonNak },
      result: resByName.get(c.name)?.result || "",
      maxDiffDeg: resByName.get(c.name)?.maxDiffDeg ?? null,
      source: c.source,
    })),
  };
  write("accuracy-benchmark/kundlived-benchmark-103.json", JSON.stringify(dataset, null, 1) + "\n");
  const csvEsc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const csvRows = [["name", "category", "birth_date", "birth_time", "lat", "lon", "tz_offset_hours", "expected_lagna_abs_deg", "expected_grahas_abs_deg", "tithi_number", "moon_nakshatra_index", "max_diff_deg", "result", "source"].join(",")];
  for (const c of benchRef.cases) {
    const r = resByName.get(c.name) || {};
    csvRows.push([c.name, c.category, c.dob.join("-"), c.tob.join(":"), c.lat, c.lon, c.tz, c.lagnaAbs, c.grahas.join(";"), c.tithi, c.moonNak, r.maxDiffDeg ?? "", r.result || "", c.source].map(csvEsc).join(","));
  }
  write("accuracy-benchmark/kundlived-benchmark-103.csv", csvRows.join("\n") + "\n");
  const diffs = benchRes.cases.map((c) => c.maxDiffDeg).filter((x) => typeof x === "number").sort((a, b) => a - b);
  const maxDiff = diffs[diffs.length - 1], medDiff = diffs[Math.floor(diffs.length / 2)];
  const benchRows = benchRef.cases.map((c) => {
    const r = resByName.get(c.name) || {};
    return `<tr><td>${esc(c.name)}</td><td>${esc(c.category)}</td><td>${c.dob.join("-")} ${c.tob.map((n) => String(n).padStart(2, "0")).join(":")}</td><td>${c.lat}, ${c.lon} (UTC${c.tz >= 0 ? "+" : ""}${c.tz})</td><td>${degFmt(c.lagnaAbs)}</td><td>${esc(NAKSHATRAS[c.moonNak])}</td><td>${r.maxDiffDeg ?? "—"}</td><td>${esc(r.result || "")}</td></tr>`;
  }).join("");
  seoPage("accuracy-benchmark/index.html", {
    title: "Accuracy Benchmark — 103 Charts vs PyJHora, Full Dataset | KundliVed",
    description: "KundliVed's 103-chart engine benchmark as an inspectable research resource: every test case, expected positions, tolerances and results, with a downloadable CSV/JSON dataset.",
    path: "/accuracy-benchmark",
    crumbs: [["Home", "/"], ["Accuracy Benchmark", "/accuracy-benchmark"]],
    jsonld: [
      { ...WA_TOOL, name: "KundliVed — Accuracy Benchmark", url: SITE + "/accuracy-benchmark" },
      { "@type": "Dataset", name: dataset.name, description: dataset.whatThisMeasures, url: SITE + "/accuracy-benchmark/", version: dataset.version, license: "https://www.gnu.org/licenses/agpl-3.0.html", distribution: [
        { "@type": "DataDownload", encodingFormat: "application/json", contentUrl: SITE + "/accuracy-benchmark/kundlived-benchmark-103.json" },
        { "@type": "DataDownload", encodingFormat: "text/csv", contentUrl: SITE + "/accuracy-benchmark/kundlived-benchmark-103.csv" },
      ] },
      faqLd([
        { q: "What does the benchmark actually prove?", a: "That KundliVed's browser engine agrees with PyJHora 5.0.8 — a widely used reference implementation of the Swiss Ephemeris core — on 102 deliberately hostile inputs within the ephemeris range (the 103rd, a year-1000 birth, is outside Swiss Ephemeris 3's built-in ephemeris and is listed as skipped rather than approximated), within 0.02° on the Lagna and every graha. It proves the port and the conventions were implemented faithfully. It does not by itself prove absolute astronomical accuracy; that is what the independent Skyfield/JPL DE440 ladder is for, and both are described honestly on the methodology pages." },
        { q: "Can I re-run the benchmark myself?", a: "Yes. The dataset on this page (JSON and CSV) carries every input and expected value, and the suites that consume it are in the public repository (site/tests/verify-benchmark.mjs and the reference fixtures). The engine itself is open source under AGPL-3.0." },
        { q: "Why publish the failures' headroom instead of just the pass mark?", a: "Because a pass mark alone is marketing. The per-case maximum differences are printed in the table and in the dataset — the largest is " + maxDiff + "°, the median " + medDiff + "° — so anyone can see how much headroom the tolerance actually has." },
      ]),
    ],
    related: [
      ["Ephemeris Validation — the independent ladder", "/methodology/ephemeris-validation/", "Skyfield reading JPL DE440 directly: different code, different data."],
      ["Ayanamsa Comparison — methodology", "/methodology/ayanamsa-comparison/", "What an ayanamsa is, and how the four common ones differ today."],
      ["Timezone Accuracy — methodology", "/methodology/timezone-accuracy/", "LMT, wartime offsets and the cases tzdb does not model."],
      ["Method — how KundliVed calculates", "/method/", "The full method page of the calculator."],
    ],
    body: `
    <p class="kicker">Research Asset · Benchmark v${dataset.version}</p>
    <h1>The 103-chart benchmark, published in full</h1>
    <p>Most kundli sites ask you to trust their numbers. KundliVed publishes the test set
    instead: <strong>103 charts</strong> — midnight and sunrise-exact births, eclipse dates,
    polar latitudes, LMT-era offsets, Calcutta and Bombay Time, the Gregorian cutover day,
    births from the year 1200 to 2300 (plus one year-1000 case, now listed as skipped — outside the Swiss Ephemeris 3 built-in ephemeris range, not approximated), plus 40 inputs from PyJHora's own published test
    corpus — each with its expected Lagna and graha positions from
    <strong>PyJHora ${esc(benchRes.oracle.replace("PyJHora ", ""))}</strong>, the tolerance
    (0.02°), and the measured result.</p>
    <div class="facts">
      <div class="fact"><div class="k">Cases</div><div class="v">102 pass · 1 skipped (out of range)</div></div>
      <div class="fact"><div class="k">Largest difference</div><div class="v">${maxDiff}°</div></div>
      <div class="fact"><div class="k">Median difference</div><div class="v">${medDiff}°</div></div>
      <div class="fact"><div class="k">Tolerance</div><div class="v">0.02°</div></div>
    </div>
    <h2>What this does and does not prove</h2>
    <p><strong>It proves consistency:</strong> the browser port of the Swiss Ephemeris and
    KundliVed's conventions (Lahiri ayanamsa, mean node, whole-sign houses, disc-centre
    sunrise) reproduce the reference implementation on hostile inputs.
    <strong>It does not prove</strong> that the underlying astronomy is “true” in any
    absolute sense, and it says nothing at all about astrological interpretation — no
    benchmark can. The independent check on the astronomy itself is the
    <a href="/methodology/ephemeris-validation/">Skyfield + JPL DE440 ladder</a>, which
    uses different code and different ephemeris data.</p>
    <h2>Download the dataset</h2>
    <p><a href="/accuracy-benchmark/kundlived-benchmark-103.json">kundlived-benchmark-103.json</a> ·
    <a href="/accuracy-benchmark/kundlived-benchmark-103.csv">kundlived-benchmark-103.csv</a>
    — every input, expected position and result, free to reuse with attribution
    (AGPL-3.0). Version ${dataset.version}, published 2026-12-09. Changes will be
    versioned here; the benchmark suites run in CI on every change to the engine.</p>
    <h2>All 103 cases</h2>
    <table class="data"><thead><tr><th>Case</th><th>Category</th><th>Birth (local)</th><th>Place</th><th>Expected Lagna</th><th>Moon nakshatra</th><th>Max diff (°)</th><th>Result</th></tr></thead>
    <tbody>${benchRows}</tbody></table>
    <p class="muted">Sources are printed per case in the dataset: the KundliVed edge-case
    set (inputs chosen by KundliVed, expected values computed by PyJHora 5.0.8) and
    PyJHora's own published test corpus (P.V.R. Narasimha Rao's book examples). Found a
    case we should add, or a value you believe is off? The
    <a href="${REPORT3}">report channel</a> is public, and confirmed corrections land in
    the <a href="/guides/corrections">corrections log</a>.</p>`,
  });

  /* ---------- B2 support: methodology subpages -------------------- */
  const methPages = [
    {
      slug: "ayanamsa-comparison", title: "Ayanamsa Comparison — Lahiri, KP, Raman | KundliVed",
      h1: "Ayanamsa comparison — the four values, printed",
      desc: "How the Lahiri, KP, Raman and True Chitra ayanamsas differ, what the difference does to a chart, and why KundliVed defaults to Lahiri.",
      body: `
      <p>An ayanamsa is the angle subtracted from tropical longitudes to get sidereal
      (nirayana) ones. Every sidereal number on a kundli — Lagna, grahas, nakshatras,
      dashas — moves with it, so two sites using different ayanamsas show different
      degrees for the same birth without either being “wrong”.</p>
      <h2>The four values today (${fmtDateLong(GEN_DATE)})</h2>
      <table class="data"><thead><tr><th>Ayanamsa</th><th>Value</th><th>Difference from Lahiri</th></tr></thead><tbody>
      ${ayaNow.map((a) => `<tr><td>${esc(a.label)}</td><td>${fmtDeg(a.value)}</td><td>${a.key === "lahiri" ? "— (the default)" : fmtDeg(Math.abs(a.value - ayaVal("lahiri"))) + (a.value > ayaVal("lahiri") ? " ahead" : " behind")}</td></tr>`).join("")}
      </tbody></table>
      <p>Raman runs about a degree and a half behind Lahiri — enough to move a graha
      near a sign edge into the neighbouring sign, and to shift a Vimshottari start by
      well over a year. KP and True Chitra sit within a few arc-minutes of Lahiri, so
      they change sub-lords and fine divisions more often than signs.</p>
      <h2>Why Lahiri is the default</h2>
      <p>Lahiri (Chitrapaksha) is the ayanamsa adopted by the Government of India's
      Calendar Reform Committee and used by the national panchanga tradition; it is
      also PyJHora's default, which keeps KundliVed comparable with the reference
      implementation its benchmark is published against. The calculator lets you
      switch ayanamsa and prints the value on the Chart Receipt either way — the
      default is a stated choice, not a hidden one. Try the live
      <a href="/ayanamsa-comparison/">ayanamsa comparison tool</a> on your own chart,
      and read <a href="/guides/ayanamsa-why-lahiri">why Lahiri, in the guide</a>.</p>`,
    },
    {
      slug: "timezone-accuracy", title: "Timezone Accuracy — LMT & Wartime IST | KundliVed",
      h1: "Timezone accuracy — the quiet source of wrong kundlis",
      desc: "How KundliVed resolves historical timezones: local mean time before 1906, wartime UTC+6:30, Calcutta and Bombay Time, and why the offset is printed on every chart.",
      body: `
      <p>A kundli is only as good as the UTC offset applied to the birth time, and
      India's offsets have a history: local mean time (LMT) before standard time,
      separate Bombay, Calcutta and Madras times, a wartime move to UTC+6:30 in
      1942–45, and Tea Garden Time in Assam's gardens. Apply today's +5:30 to a 1935
      Calcutta birth and every graha shifts by the better part of a degree.</p>
      <h2>What KundliVed does</h2>
      <ul class="tight">
        <li>Modern and standard-era births resolve through the IANA tz database (the same zone data your phone uses), applied by zone, not by country.</li>
        <li>Pre-standardisation births use LMT — the offset of the birthplace's own longitude, rounded the way the era's clocks were set — and the benchmark includes LMT cases for eleven cities.</li>
        <li>Cases tzdb does not model (Calcutta Time in 1935, Bombay Time surviving into the 1950s, wartime +6:30) are carried as explicit fixtures in the <a href="/accuracy-benchmark/">benchmark</a>, so the behaviour is tested, not assumed.</li>
        <li>Every chart prints the offset actually applied on its Chart Receipt — if the offset is wrong, you can see it and say so.</li>
      </ul>
      <p>The deeper story — wartime time, the three presidency times, Tea Garden Time
      and Goa — is in the guide to <a href="/guides/historical-indian-time">historical
      Indian time</a>. If you were born before 1970, or your family's records come
      from that era, check the offset on your receipt before anything else.</p>`,
    },
    {
      slug: "ephemeris-validation", title: "Ephemeris Validation — Skyfield + DE440 | KundliVed",
      h1: "Ephemeris validation — an independent second opinion",
      desc: "KundliVed's second verification layer: Skyfield reading JPL DE440 directly, in CI on every push — different code and different data from the Swiss Ephemeris.",
      body: `
      <p>The <a href="/accuracy-benchmark/">103-chart benchmark</a> proves KundliVed
      agrees with PyJHora — but both stand on the Swiss Ephemeris, so a Swiss-side or
      data bug could in principle pass both. The ladder exists to close that hole.</p>
      <h2>How the ladder works</h2>
      <ul class="tight">
        <li><strong>Different code:</strong> Skyfield, an independent Python astronomy library, computes the same bodies.</li>
        <li><strong>Different data:</strong> it reads NASA JPL's DE440 ephemeris directly — not the Swiss Ephemeris' DE441 basis.</li>
        <li><strong>Compared geometrically</strong> in the mean ecliptic of date, the site's own stated convention, on sampled charts in CI on every push. A real disagreement fails the build on purpose; tolerances are never loosened to make it pass.</li>
      </ul>
      <p>Measured agreement is at the thousandths-of-a-degree level for modern births
      (per-body maxima are printed in the <a href="/guides/accuracy">accuracy
      guide</a>). Until Stage 5b the site ran the older DE431 generation, whose
      pre-1945 Moon diverged from DE440 by up to ~25 arc-seconds; the engine now
      sits on DE441, the same generation family as the ladder's DE440. That is
      the point of the ladder: two independent stacks, and the differences
      published either way.</p>`,
    },
  ];
  for (const mp of methPages) {
    seoPage(`methodology/${mp.slug}/index.html`, {
      title: mp.title, description: mp.desc, path: `/methodology/${mp.slug}`,
      crumbs: [["Home", "/"], ["Methodology", "/method/"], [mp.h1.split(" — ")[0], `/methodology/${mp.slug}`]],
      jsonld: [{ "@type": "Article", headline: mp.h1, url: SITE + `/methodology/${mp.slug}` }],
      related: [
        ["Accuracy Benchmark — the 103 charts in full", "/accuracy-benchmark/", "Every case, expected value and result, downloadable."],
        ["Method — how KundliVed calculates", "/method/", "Conventions, engine and the Chart Receipt."],
        ["Why does my kundli differ between sites?", "/why-kundli-differs/", "The conventions that move your degrees, with a difference-checker tool."],
      ],
      body: `<p class="kicker">Methodology</p><h1>${esc(mp.h1)}</h1>${mp.body}`,
    });
  }

  /* ---------- B3: why does my kundli differ? ----------------------- */
  seoPage("why-kundli-differs/index.html", {
    title: "Why Does My Kundli Differ Between Sites? | KundliVed",
    description: "The same birth, different degrees on different sites: ayanamsa, mean vs true nodes, house systems, timezones, DST and rounding — each cause sized, plus a tool that sizes your difference.",
    path: "/why-kundli-differs",
    crumbs: [["Home", "/"], ["Why Kundli Differs", "/why-kundli-differs"]],
    jsonld: [{ "@type": "Article", headline: "Why does my kundli differ between sites?", url: SITE + "/why-kundli-differs" }, faqLd([
      { q: "Two sites show different degrees for my birth. Which one is wrong?", a: "Usually neither. Kundli degrees are computed under stated conventions — ayanamsa, node type, house system, timezone handling — and sites choose different ones, often without printing them. A difference is a “wrong” number only when two sites claim the same conventions and still disagree beyond rounding. That is exactly the case KundliVed's published benchmark tests against PyJHora." },
      { q: "What is the single most common cause?", a: "The ayanamsa. Lahiri, Raman, KP and True Chitra differ by up to about a degree and a half today; every sidereal longitude shifts by that amount, so a graha near a sign or nakshatra edge lands on the other side of it. Check the ayanamsa each site used before comparing anything else." },
      { q: "Why is only my Rahu/Ketu different?", a: "The node convention. Mean Rahu and true Rahu can differ by about 1.5°, and only the nodes move — every other graha stays identical. KundliVed defaults to the mean node (the PyJHora convention) and prints the choice on the chart." },
      { q: "Can a few minutes of birth time really change the chart?", a: "Yes for the Lagna, which moves about a degree every four minutes, and for anything near an edge. The Moon moves about half a degree an hour, so a rounded birth time can also flip a nakshatra pada. KundliVed's Sandhi and birth-time sensitivity tools exist for exactly this case." },
    ])],
    related: [
      ["Ayanamsa Comparison — methodology", "/methodology/ayanamsa-comparison/", "The four values today, and what each does to a chart."],
      ["Timezone Accuracy — methodology", "/methodology/timezone-accuracy/", "LMT, wartime offsets, and the cases tzdb misses."],
      ["Accuracy Benchmark — 103 charts in full", "/accuracy-benchmark/", "What “agreeing under the same conventions” looks like, measured."],
      ["Why numbers differ — the short guide", "/guides/why-numbers-differ", "The four commonest conventions, in brief."],
    ],
    body: `
    <p class="kicker">The Difference Guide · With a Checker Tool</p>
    <h1>Why does my kundli differ between sites?</h1>
    <p>You entered the same date, time and place into two kundli sites and got
    different degrees — sometimes a different Lagna or Moon sign altogether. The
    instinct is to ask which site is broken. Almost always, the honest answer is:
    <strong>neither — they are using different conventions, and at least one of them
    didn't tell you.</strong> A kundli is not a single number; it is a number plus the
    choices made while computing it. This page sizes every common cause, and the
    checker below sizes yours.</p>
    <h2>Size your difference</h2>
    <div class="card">
      <label>Point <select id="dBody"><option>Lagna</option><option>Moon</option><option>Sun</option><option>Rahu</option><option>Ketu</option><option>Another graha</option></select></label>
      <label>KundliVed: sign <select id="dSignA">${SIGNS.map((s) => `<option>${s}</option>`).join("")}</select></label>
      <label>degree <input type="number" id="dDegA" min="0" max="29" step="0.01" placeholder="14.50"></label>
      <label>Other site: sign <select id="dSignB">${SIGNS.map((s) => `<option>${s}</option>`).join("")}</select></label>
      <label>degree <input type="number" id="dDegB" min="0" max="29" step="0.01" placeholder="14.62"></label>
      <p><button type="button" class="cta" id="dGo" style="border:0;cursor:pointer">Size the difference</button></p>
      <div id="dOut" aria-live="polite"></div>
      <p class="muted">A diagnostic aid, not a verdict: it matches the size of your
      difference against the known sizes of the causes below. The cause itself is
      confirmed by comparing the two sites' printed settings.</p>
    </div>
    <script>
      (function () {
        var SIGNS = ${JSON.stringify(SIGNS)};
        function absOf(signEl, degEl) {
          var d = parseFloat(document.getElementById(degEl).value);
          if (isNaN(d)) return null;
          return SIGNS.indexOf(document.getElementById(signEl).value) * 30 + d;
        }
        document.getElementById("dGo").addEventListener("click", function () {
          var out = document.getElementById("dOut");
          var a = absOf("dSignA", "dDegA"), b = absOf("dSignB", "dDegB");
          if (a === null || b === null) { out.textContent = "Enter both degrees first."; return; }
          var diff = Math.abs(((a - b + 540) % 360) - 180);
          var arcmin = Math.round(diff * 60);
          var body = document.getElementById("dBody").value;
          var cause;
          if (diff === 0) cause = "The two values are identical — any visible difference is in the sign or nakshatra label, which means a boundary case: check which side of the edge each site places it on.";
          else if (arcmin <= 3) cause = "Rounding and display precision. Sites print degrees to different precision, and a value like 14°59.6′ rounds differently in different formats. This size of difference changes nothing.";
          else if (arcmin <= 15) cause = "A close ayanamsa variant (the KP / True Chitra class sits within a few arc-minutes of Lahiri), or a different ephemeris basis. Check each site's stated ayanamsa first.";
          else if (arcmin <= 100 && (body === "Rahu" || body === "Ketu")) cause = "The node convention: mean vs true Rahu–Ketu differ by up to about 1.5°, and only the nodes move. If only your Rahu/Ketu differ, this is almost certainly it.";
          else if (arcmin <= 100) cause = "A substantially different ayanamsa (the Raman class runs about 1.4° behind Lahiri today), or — for the Lagna — a birth-time or timezone difference of a few minutes. Compare the ayanamsa each site prints.";
          else cause = "Too large for a convention difference on the same inputs. Recheck the inputs themselves: birth date, time (AM/PM and rounding), birthplace coordinates, and the historical timezone offset — especially for births before 1970.";
          out.innerHTML = "<p><strong>Difference: " + diff.toFixed(2) + "° (" + arcmin + "′).</strong> " + cause + "</p>";
        });
      })();
    </script>
    <h2>The causes, sized</h2>
    <table class="data"><thead><tr><th>Cause</th><th>Typical size</th><th>What moves</th></tr></thead><tbody>
      <tr><td>Ayanamsa choice (Lahiri / KP / Raman / True Chitra)</td><td>0.1° – 1.5°</td><td>Every sidereal longitude, equally</td></tr>
      <tr><td>Mean vs true node</td><td>up to ~1.5°</td><td>Rahu and Ketu only</td></tr>
      <tr><td>House system (whole-sign vs Placidus / KP)</td><td>house cusps differ; graha signs usually don't</td><td>Bhava cusps and house placements</td></tr>
      <tr><td>Birthplace precision (city centre vs exact locality)</td><td>arc-minutes on the Lagna</td><td>Mainly the Lagna</td></tr>
      <tr><td>Historical timezone / LMT handling</td><td>minutes to over a degree on the Lagna</td><td>Everything time-derived; worst before 1970</td></tr>
      <tr><td>DST handling (births outside India)</td><td>1 hour of time = ~15° of Lagna</td><td>Everything, catastrophically, when wrong</td></tr>
      <tr><td>Birth-time rounding (“about 5 pm”)</td><td>~1° of Lagna per 4 minutes</td><td>Lagna first, then Moon pada near edges</td></tr>
      <tr><td>Sunrise convention (disc-centre vs upper limb)</td><td>a few minutes of clock time</td><td>Tithi/vara at dawn, daily timings — not graha degrees</td></tr>
      <tr><td>Dasha settings (solar vs true tropical year, start rules)</td><td>days to months on boundaries</td><td>Vimshottari period dates, not positions</td></tr>
    </tbody></table>
    <h2>How to compare fairly</h2>
    <p>Set both sites to the same ayanamsa, the same node type and the same birth
    inputs, then compare. What remains should be rounding — and if it isn't, one of
    the two has a real defect, and the one that publishes its benchmark is the one
    you can check. KundliVed prints every setting on the chart itself (the Chart
    Receipt), offers a “Compare With Another Software” view in the calculator, and
    publishes its <a href="/accuracy-benchmark/">103-chart benchmark</a> so the
    comparison never has to rest on anyone's say-so. We never call a competitor
    “wrong” for a different convention — only different, and we invite corrections
    the same way: the <a href="${REPORT3}">report channel</a> is public.</p>
    <h2>Questions people ask</h2>
    <h3>Two sites show different degrees for my birth. Which one is wrong?</h3><p>Usually neither — they are using different conventions, often unprinted ones. A difference is a defect only when the same conventions still disagree beyond rounding.</p>
    <h3>What is the single most common cause?</h3><p>The ayanamsa — up to about a degree and a half between the common systems today.</p>
    <h3>Why is only my Rahu/Ketu different?</h3><p>The node convention: mean vs true nodes differ by up to ~1.5°, and nothing else moves.</p>
    <h3>Can a few minutes of birth time really change the chart?</h3><p>Yes — the Lagna moves about a degree every four minutes. See the <a href="/sandhi-calculator/">Sandhi calculator</a> and the <a href="/guides/birth-time-uncertainty">birth-time uncertainty guide</a>.</p>`,
  });

  /* ---------- B4: single-purpose calculators ----------------------- */
  const cityJson = JSON.stringify(CITY40.map((c) => ({ n: c.name, l: c.lat, o: c.lon })));
  const cityOptionsCalc = CITY40.map((c, i) => `<option value="${i}">${esc(c.name)}</option>`).join("");
  const calcForm = (p, label) => `
    <div class="card">
      <label>Date of birth <input type="date" id="${p}Dob"></label>
      <label>Time of birth <input type="time" id="${p}Tob" value="12:00"></label>
      <label>Birthplace (40 cities; for any other place use the <a href="/">full kundli</a>, which accepts coordinates worldwide) <select id="${p}City">${cityOptionsCalc}</select></label>
      <p><button type="button" class="cta" id="${p}Go" style="border:0;cursor:pointer">${label}</button></p>
      <div id="${p}Out" aria-live="polite"></div>
      <p class="muted">Runs in your browser with the same engine as the full kundli — Lahiri ayanamsa, mean node, whole-sign houses. Nothing is uploaded.</p>
    </div>`;
  const calcScript = (mode) => `
    <script type="module">
      const CITIES = ${cityJson};
      const MODE = "${mode}";
      let engineP = null;
      async function chart(p) {
        const dv = document.getElementById(p + "Dob").value, tv = document.getElementById(p + "Tob").value || "12:00";
        if (!dv) return null;
        if (!engineP) { const k = await import("/js/kundli.js"); engineP = k.createKundliEngine(); }
        const engine = await engineP;
        const [y, m, d] = dv.split("-").map(Number), [hh, mm] = tv.split(":").map(Number);
        const c = CITIES[Number(document.getElementById(p + "City").value || 0)];
        return { engine, chart: engine.computeChart({ year: y, month: m, day: d, hour: hh, minute: mm, second: 0, lat: c.l, lon: c.o, tzOffsetMinutes: 330 }) };
      }
      const fmt = (x) => (Math.round(x * 100) / 100).toFixed(2);
      document.getElementById("cGo").addEventListener("click", async () => {
        const out = document.getElementById("cOut");
        out.textContent = "Calculating on your device…";
        try {
          const r = await chart("c");
          if (!r) { out.textContent = "Please pick a date of birth first."; return; }
          const ch = r.chart, moon = ch.grahas[1];
          if (MODE === "lagna") {
            out.innerHTML = "<p><strong>Lagna (ascendant):</strong> " + ch.lagna.signName + " " + fmt(ch.lagna.degree) + "° — nakshatra " + ch.lagna.nakshatra.name + ", pada " + ch.lagna.nakshatra.pada + ". Its Navamsa (D9) sign is " + ch.lagna.d9SignName + ".</p>";
          } else if (MODE === "moonsign") {
            out.innerHTML = "<p><strong>Janma rashi (Moon sign):</strong> " + moon.signName + " — the Moon at " + fmt(moon.degree) + "° in " + moon.nakshatra.name + " nakshatra, pada " + moon.nakshatra.pada + ". Daily, weekly and monthly rashifal are read from this sign.</p>";
          } else if (MODE === "nakshatra") {
            out.innerHTML = "<p><strong>Janma nakshatra:</strong> " + moon.nakshatra.name + ", pada " + moon.nakshatra.pada + " — Moon at " + fmt(moon.degree) + "° of " + moon.signName + ". The nakshatra lord is " + moon.nakshatra.lord + ", so your Vimshottari sequence opens with the " + moon.nakshatra.lord + " mahadasha.</p>";
          } else if (MODE === "dasha") {
            out.innerHTML = "<p>Balance of " + ch.vimshottari.startLord + " mahadasha at birth: " + fmt(ch.vimshottari.balanceYears) + " years.</p><table class='data'><thead><tr><th>Mahadasha</th><th>From</th><th>To</th></tr></thead><tbody>" +
              ch.vimshottari.mahadashas.map(function (md) { return "<tr><td>" + md.lord + (md.isCurrent ? " (current)" : "") + "</td><td>" + md.startDate + "</td><td>" + md.endDate + "</td></tr>"; }).join("") + "</tbody></table>";
          } else if (MODE === "navamsa") {
            const rows = ["<tr><td>Lagna</td><td>" + ch.lagna.signName + "</td><td>" + ch.lagna.d9SignName + "</td></tr>"].concat(ch.grahas.map(function (g) { return "<tr><td>" + g.name + "</td><td>" + g.signName + "</td><td>" + g.d9SignName + "</td></tr>"; })).join("");
            out.innerHTML = "<table class='data'><thead><tr><th>Point</th><th>D1 sign</th><th>D9 (Navamsa) sign</th></tr></thead><tbody>" + rows + "</tbody></table>";
          } else if (MODE === "shadbala" || MODE === "ashtakavarga") {
            const adv = (await import("/js/advanced.js")).computeAdvanced(r.engine, ch);
            if (MODE === "shadbala") {
              const names = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn"];
              out.innerHTML = "<table class='data'><thead><tr><th>Graha</th><th>Shadbala (rupas)</th><th>Classical minimum</th><th>Ratio</th></tr></thead><tbody>" +
                names.map(function (n, i) { return "<tr><td>" + n + "</td><td>" + fmt(adv.shadbala.rupas[i]) + "</td><td>" + adv.shadbala.minimums[i] + "</td><td>" + fmt(adv.shadbala.ratios[i]) + "</td></tr>"; }).join("") + "</tbody></table>";
            } else {
              const names = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn", "Lagna"];
              const signs = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"];
              out.innerHTML = "<table class='data'><thead><tr><th>From</th>" + signs.map(function (s) { return "<th>" + s.slice(0, 3) + "</th>"; }).join("") + "</tr></thead><tbody>" +
                adv.ashtakavarga.bav.map(function (row, i) { return "<tr><td>" + names[i] + "</td>" + row.map(function (v) { return "<td>" + v + "</td>"; }).join("") + "</tr>"; }).join("") +
                "<tr><td><strong>SAV</strong></td>" + adv.ashtakavarga.sav.map(function (v) { return "<td><strong>" + v + "</strong></td>"; }).join("") + "</tr></tbody></table><p>Sarvashtakavarga total: " + adv.ashtakavarga.savTotal + " (classical total 337).</p>";
            }
          }
        } catch (e) { out.textContent = "The calculator could not load — check the connection and try again."; }
      });
    </script>`;
  const CALCS = [
    { slug: "vimshottari-dasha-calculator", mode: "dasha", title: "Vimshottari Dasha Calculator — Mahadasha Dates | KundliVed", h1: "Vimshottari dasha calculator", btn: "Calculate my dasha periods",
      desc: "Free Vimshottari dasha calculator: your mahadasha sequence with start and end dates and the balance at birth, computed on your device from your Moon's nakshatra.",
      what: "Vimshottari is the 120-year dasha system of Parashari astrology: the Moon's nakshatra at birth sets the opening mahadasha and its balance, and the nine graha periods follow in the fixed Vimshottari order (Ketu 7, Venus 20, Sun 6, Moon 10, Mars 7, Rahu 18, Jupiter 16, Saturn 19, Mercury 17 years). KundliVed computes period boundaries by the true-tropical-year method mirrored from PyJHora — the same boundaries the full chart prints.",
      limits: "Boundaries move with the birth time: an uncertain time, or a Moon within a fraction of a degree of a nakshatra edge, shifts the balance. Antardasha and pratyantardasha detail for every period is in the full kundli.",
      faq: [["How is the first dasha balance found?", "From the Moon's fraction through its birth nakshatra: that fraction of the nakshatra lord's period has already elapsed at birth, and the remainder is the balance."], ["Why do dasha dates differ between sites?", "Sites differ in the year-length convention (savana, sidereal and true-tropical years all circulate) and in ayanamsa. KundliVed states its method — true tropical year, Lahiri — on the chart. See the difference guide."]] },
    { slug: "navamsa-chart-calculator", mode: "navamsa", title: "Navamsa (D9) Chart Calculator | KundliVed", h1: "Navamsa (D9) chart calculator", btn: "Calculate my Navamsa signs",
      desc: "Free Navamsa calculator: the D9 sign of your Lagna and every graha, from the classical Parashari navamsa rule, computed on your device.",
      what: "The Navamsa divides each sign into nine parts of 3°20′ and maps each part to a sign: from the sign itself for movable signs, from the 9th for fixed signs, from the 5th for dual signs. D9 is the varga read for marriage, the inner strength of grahas, and whether a graha is Vargottama (the same sign in D1 and D9). This tool prints the D9 sign of the Lagna and all nine grahas.",
      limits: "Navamsa positions are nine times as sensitive to birth time as D1 signs: a few minutes can move a point near a 3°20′ boundary into the next navamsa. Treat edge cases with the full chart's sensitivity view.",
      faq: [["What is Vargottama?", "A graha (or the Lagna) occupying the same sign in D1 and D9. The full chart's varga matrix marks every Vargottama point."], ["Is D9 a separate chart I need different birth details for?", "No — it is derived from the same birth moment by division, which is why its accuracy is bounded by the birth time's accuracy."]] },
    { slug: "shadbala-calculator", mode: "shadbala", title: "Shadbala Calculator — Graha Strength in Rupas | KundliVed", h1: "Shadbala calculator", btn: "Calculate Shadbala",
      desc: "Free Shadbala calculator: the six-fold strength of the seven grahas in rupas, against the classical minimums, computed on your device by the PyJHora-mirrored engine.",
      what: "Shadbala is the classical six-fold strength measure — Sthana (positional), Dig (directional), Kala (temporal), Cheshta (motional), Naisargika (natural) and Drik (aspectual) bala — summed in virupas and expressed in rupas (60 virupas = 1 rupa). Each graha has a classical minimum (Sun 5, Moon 6, Mars 5, Mercury 7, Jupiter 6.5, Venus 5.5, Saturn 5 rupas); the ratio against the minimum is the quickest honest read of the table.",
      limits: "Shadbala needs an accurate birth time and place — Kala bala turns on sunrise, sunset and the weekday. It is a strength measure inside the tradition, not a measurement of anything outside it; KundliVed presents it as the tradition defines it.",
      faq: [["What does a ratio below 1.00 mean?", "That graha falls short of its classical minimum strength in this chart — a statement inside the Shadbala system, printed with its components in the full chart so you can see which of the six balas is short."], ["Why does my Shadbala differ from another site's?", "Implementations differ in edge rules (combustion handling, Cheshta bala for the Sun and Moon, war/peace states). KundliVed mirrors PyJHora's and says so; the components are printed in the full chart."]] },
    { slug: "ashtakavarga-calculator", mode: "ashtakavarga", title: "Ashtakavarga Calculator — BAV & SAV Bindus | KundliVed", h1: "Ashtakavarga calculator", btn: "Calculate Ashtakavarga",
      desc: "Free Ashtakavarga calculator: Bhinnashtakavarga bindus for the seven grahas and Lagna, and the Sarvashtakavarga row with its classical total of 337.",
      what: "Ashtakavarga scores every sign 0–8 bindus from each of eight reference points (the seven grahas and the Lagna), by classical benefic-place tables. The eight Bhinnashtakavarga (BAV) rows sum to the Sarvashtakavarga (SAV), whose twelve signs always total 337 — a built-in checksum this page's table honours, and a quick way to catch a defective implementation anywhere.",
      limits: "The bindu tables are convention-stable, but the reductions (trikona and ekadhipatya shodhana) used for refined work are a second layer; the full chart carries the prastara detail and Sodhya Pindas as well.",
      faq: [["Why must the SAV total be 337?", "The benefic-place tables assign fixed bindu counts per reference point (48+49+39+54+56+52+39 across the grahas, with the Lagna's row completing the scheme); summed over twelve signs the total is a constant of the system, 337. A table that doesn't total 337 is wrong somewhere."], ["What are bindus used for?", "Inside the tradition: transit assessment (a graha transiting high-bindu signs is read as better supported) and sign-strength comparisons. The full chart prints the SAV on the chart itself."]] },
    { slug: "nakshatra-calculator", mode: "nakshatra", title: "Nakshatra Calculator — Janma Nakshatra & Pada | KundliVed", h1: "Nakshatra calculator", btn: "Find my nakshatra",
      desc: "Free nakshatra calculator: your janma nakshatra, pada and nakshatra lord from your birth date, time and place — computed on your device.",
      what: "Your janma nakshatra is the 13°20′ star-segment the Moon occupied at your birth; its quarter (pada, 3°20′) and its Vimshottari lord follow from the same position. This calculator takes the full birth details — date, time and place — because the Moon moves a nakshatra in about a day, and a pada in about six hours. (Birth date alone, at noon in Delhi, is what the simpler nakshatra finder uses.)",
      limits: "If your Moon sits within a few arc-minutes of a nakshatra or pada edge, the recorded birth time decides the answer; the full kundli flags that case instead of hiding it.",
      faq: [["Nakshatra by date only — is that enough?", "For most births, yes to the nakshatra, often no to the pada: the Moon crosses a pada in roughly six hours. This page uses your time and place; the date-only finder states its noon-Delhi assumption on the page."], ["What does the nakshatra lord do?", "It opens your Vimshottari dasha sequence — the dasha calculator shows the full period table."]] },
    { slug: "moon-sign-calculator", mode: "moonsign", title: "Moon Sign Calculator — Janma Rashi | KundliVed", h1: "Moon sign (janma rashi) calculator", btn: "Find my Moon sign",
      desc: "Free Moon sign calculator: your janma rashi — the sidereal sign the Moon occupied at your birth — from your date, time and place of birth.",
      what: "In Vedic astrology your “sign” for rashifal and matching is the Moon sign (janma rashi / Chandra rashi), not the Sun sign of Western astrology. It is the sidereal (Lahiri) sign containing the Moon at your birth moment. This page computes it from full birth details; rashifal, Sade Sati and Gun Milan are all read from it.",
      limits: "The Moon changes sign about every 2¼ days, so a birth near a sign change — or a rounded birth time — can put the Moon on either side of the edge. The full kundli shows the boundary distance and both frames in that case.",
      faq: [["Is my Moon sign the same as my rashi?", "Yes — janma rashi and Moon sign are the same thing: the Moon's sidereal sign at birth."], ["Why is my Vedic Moon sign different from a Western site's?", "Western sites print the tropical Moon sign; the sidereal sign sits about 24° earlier (the Lahiri ayanamsa), which is often the previous sign."]] },
    { slug: "lagna-calculator", mode: "lagna", title: "Lagna Calculator — Ascendant by Birth Time | KundliVed", h1: "Lagna (ascendant) calculator", btn: "Find my Lagna",
      desc: "Free Lagna calculator: your sidereal ascendant sign, degree, nakshatra and D9 sign, from your birth date, time and place — on your device.",
      what: "The Lagna is the sidereal sign rising on the eastern horizon at your birth moment; it anchors the houses of the whole chart. It is the most time-sensitive point in the kundli — about a degree every four minutes — which is why this calculator insists on time and place, and why KundliVed prints the applied timezone offset on every full chart's receipt.",
      limits: "A birth time rounded to the nearest half hour can move the Lagna by several degrees, and across a sign edge near boundaries. If your result sits within a degree of an edge, read the birth-time uncertainty guide before trusting either frame.",
      faq: [["What if I don't know my birth time?", "Then no Lagna calculator can honestly answer — the Moon sign (which needs only the date, roughly) is the fallback the tradition itself uses. The guide to kundli without an exact birth time explains the options."], ["Why do two Lagna calculators disagree by a degree?", "Usually the ayanamsa or the timezone handling; for old births, historical offsets. Both are printed on KundliVed's Chart Receipt."]] },
  ];
  for (const c of CALCS) {
    seoPage(`${c.slug}/index.html`, {
      title: c.title, description: c.desc, path: `/${c.slug}`,
      crumbs: [["Home", "/"], ["Calculators", "/free-kundli"], [c.h1, `/${c.slug}`]],
      jsonld: [{ ...WA_TOOL, name: `KundliVed — ${c.h1}`, url: SITE + `/${c.slug}` }, faqLd(c.faq.map(([q, a]) => ({ q, a })))],
      related: [
        ["Free Kundli — the full chart", "/free-kundli/", "Every calculator on one page, with vargas, dashas, strengths and the Chart Receipt."],
        ["Why does my kundli differ between sites?", "/why-kundli-differs/", "The conventions that move these numbers, sized."],
        ["Accuracy Benchmark", "/accuracy-benchmark/", "The engine behind these tools, verified in public."],
      ],
      body: `
      <p class="kicker">Free Calculator · Runs On Your Device</p>
      <h1>${esc(c.h1)}</h1>
      <p>${esc(c.what)}</p>
      ${calcForm("c", c.btn)}
      <h2>Example</h2>
      <p>Enter 1 January 2000, 12:00, Delhi in the form above: the tool computes that
      chart on your device and fills in the result here — the same values the
      <a href="/">full kundli</a> prints for that birth, because both run the one
      engine.</p>
      <h2>Limitations, stated</h2>
      <p>${esc(c.limits)}</p>
      <h2>Questions people ask</h2>
      ${c.faq.map(([q, a]) => `<h3>${esc(q)}</h3><p>${esc(a)}</p>`).join("")}
      ${calcScript(c.mode)}`,
    });
  }
  /* Gun Milan: the one B4 tool that needs two charts. It calls the
     site's own gunMilan() (js/matching.js) on the two Moons. */
  seoPage("gun-milan-calculator/index.html", {
    title: "Gun Milan Calculator — Ashtakoota Score out of 36 | KundliVed",
    description: "Free Gun Milan calculator: the Ashtakoota score out of 36 for two births, koota by koota, computed on your device by KundliVed's own matching engine.",
    path: "/gun-milan-calculator",
    crumbs: [["Home", "/"], ["Calculators", "/free-kundli"], ["Gun Milan Calculator", "/gun-milan-calculator"]],
    jsonld: [{ ...WA_TOOL, name: "KundliVed — Gun Milan Calculator", url: SITE + "/gun-milan-calculator" }, faqLd([
      { q: "What is a good Gun Milan score?", a: "The tradition reads 18 of 36 as the usual acceptability line, with the koota pattern mattering alongside the total — Nadi and Bhakoota carry the largest weights (8 and 7) and their dosha flags are printed separately in the full matching report." },
      { q: "Does this page store the two birth details?", a: "No. Both charts are computed in your browser and nothing is uploaded; the same is true of the full matching tool." },
    ])],
    related: [
      ["Kundli Matching — the full report", "/kundli-matching/", "Dosha checks, cancellations and the deep comparison beyond the score."],
      ["Dosha Checker — Manglik & Kaal Sarp", "/dosha-checker/", "The dosha rules the matching report applies, explained."],
      ["What is Gun Milan? — the guide", "/guides/what-is-gun-milan", "The eight kootas and where the 36 points come from."],
    ],
    body: `
    <p class="kicker">Free Calculator · Runs On Your Device</p>
    <h1>Gun Milan calculator — Ashtakoota score</h1>
    <p>Gun Milan scores two Moon positions across the eight Ashtakoota factors —
    Varna, Vashya, Tara, Yoni, Graha Maitri, Gana, Bhakoota and Nadi — for a total
    of 36 points. This page runs KundliVed's own matching function (the same code
    as the <a href="/kundli-matching/">full matching report</a>, North Indian mode)
    on the two birth Moons, in your browser.</p>
    <div class="card">
      <h2>Partner A</h2>
      <label>Date of birth <input type="date" id="aDob"></label>
      <label>Time <input type="time" id="aTob" value="12:00"></label>
      <label>Birthplace <select id="aCity">${cityOptionsCalc}</select></label>
      <h2>Partner B</h2>
      <label>Date of birth <input type="date" id="bDob"></label>
      <label>Time <input type="time" id="bTob" value="12:00"></label>
      <label>Birthplace <select id="bCity">${cityOptionsCalc}</select></label>
      <p><button type="button" class="cta" id="gGo" style="border:0;cursor:pointer">Calculate the score</button></p>
      <div id="gOut" aria-live="polite"></div>
      <p class="muted">Birthplaces: the 40-city list (IST). For any other place, run
      the full matching tool, which accepts coordinates worldwide.</p>
    </div>
    <script type="module">
      const CITIES = ${cityJson};
      async function moonLon(p) {
        const dv = document.getElementById(p + "Dob").value, tv = document.getElementById(p + "Tob").value || "12:00";
        if (!dv) return null;
        const k = await import("/js/kundli.js");
        const engine = await k.createKundliEngine();
        const [y, m, d] = dv.split("-").map(Number), [hh, mm] = tv.split(":").map(Number);
        const c = CITIES[Number(document.getElementById(p + "City").value || 0)];
        const ch = engine.computeChart({ year: y, month: m, day: d, hour: hh, minute: mm, second: 0, lat: c.l, lon: c.o, tzOffsetMinutes: 330 });
        return ch.grahas[1].abs;
      }
      document.getElementById("gGo").addEventListener("click", async () => {
        const out = document.getElementById("gOut");
        out.textContent = "Calculating on your device…";
        try {
          const a = await moonLon("a"), b = await moonLon("b");
          if (a === null || b === null) { out.textContent = "Enter both dates of birth first."; return; }
          const gm = (await import("/js/matching.js")).gunMilan(a, b);
          out.innerHTML = "<table class='data'><thead><tr><th>Koota</th><th>Score</th><th>Note</th></tr></thead><tbody>" +
            gm.scores.map(function (s) { return "<tr><td>" + s.name + "</td><td>" + s.score + " / " + s.max + "</td><td>" + s.note + "</td></tr>"; }).join("") +
            "</tbody></table><p><strong>Total: " + gm.total + " / 36.</strong> Dosha flags and cancellations are assessed in the <a href='/kundli-matching/'>full matching report</a>.</p>";
        } catch (e) { out.textContent = "The calculator could not load — check the connection and try again."; }
      });
    </script>
    <h2>Limitations, stated</h2>
    <p>The score is one layer of the tradition's matching method. Manglik and other
    dosha checks, their cancellations, and the dasha comparison sit outside the 36
    points and are covered in the full report; a score alone is not a verdict on a
    marriage, and KundliVed does not present it as one.</p>
    <h2>Questions people ask</h2>
    <h2>What is a good Gun Milan score?</h2><p>The tradition reads 18 of 36 as the usual acceptability line, with the koota pattern mattering alongside the total.</p>
    <h2>Does this page store the two birth details?</h2><p>No — both charts are computed in your browser; nothing is uploaded.</p>`,
  });

  /* ---------- B5: the 2027 calendar cluster ------------------------ */
  {
    const ek27 = festByYear[2027].filter((e) => e.name.includes("Ekadashi"));
    const pu27 = festByYear[2027].filter((e) => e.kind === "vrat" && e.name.endsWith("Purnima"));
    const am27 = festByYear[2027].filter((e) => e.name.includes("Amavasya"));
    const ecl27 = eclipsesOfYears(engine, [2027]);
    const dateList = (arr) => arr.map((e) => fmtDateLong(e.dateISO)).join(" · ");
    seoPage("panchang-2027/index.html", {
      title: "Panchang 2027 — Ekadashi, Purnima, Grahan Dates | KundliVed",
      description: "The 2027 panchang hub: every Ekadashi, Purnima and Amavasya date of 2027, the year's eclipses, and the vivah muhurat windows — all computed, with rules printed.",
      path: "/panchang-2027",
      crumbs: [["Home", "/"], ["Panchang 2027", "/panchang-2027"]],
      jsonld: [{ "@type": "WebPage", name: "KundliVed — Panchang 2027", url: SITE + "/panchang-2027" }],
      related: [
        ["Festival & Vrat Calendar 2027", "/calendar/2027/", "The complete year with every date's deciding rule."],
        ["Vivah Muhurat 2027", "/vivah-muhurat-2027/", "Marriage muhurta windows for Delhi, from the declared scanner rule-set."],
        ["Grahan 2026–2027", "/grahan/", "Every eclipse of both years with its computed facts."],
        ["Panchang 2026–2027 hub", "/panchang-2026-2027/", "Both years' most-looked-up dates in one place."],
      ],
      body: `
      <p class="kicker">Year Hub · Panchang 2027</p>
      <h1>Panchang 2027 — the year's dates, computed</h1>
      <p>Every date below is computed by KundliVed's own engine for Delhi (the site's
      canonical festival location), under the conventions printed on the site —
      Amanta lunar months, disc-centre sunrise. Each observance's deciding rule is
      printed beside its date in the <a href="/calendar/2027/">full 2027 calendar</a>.</p>
      <h2>Ekadashi 2027 (${ek27.length})</h2><p>${dateList(ek27)}</p>
      <p><a href="/calendar/2027/ekadashi">Ekadashi dates 2027 with their rules</a></p>
      <h2>Purnima 2027 (${pu27.length})</h2><p>${dateList(pu27)}</p>
      <p><a href="/calendar/2027/purnima">Purnima dates 2027 with their rules</a></p>
      <h2>Amavasya 2027 (${am27.length})</h2><p>${dateList(am27)}</p>
      <p><a href="/calendar/2027/amavasya">Amavasya dates 2027 with their rules</a></p>
      <h2>Eclipses (Grahan) 2027</h2>
      <table class="data"><thead><tr><th>Date</th><th>Eclipse</th><th>Type</th></tr></thead><tbody>
      ${ecl27.map((e) => `<tr><td><a href="/grahan/${e.dateISO}-${e.kind === "Solar" ? "surya" : "chandra"}-grahan.html">${fmtDateLong(e.dateISO)}</a></td><td>${e.kind} eclipse</td><td>${esc(e.type)}</td></tr>`).join("")}
      </tbody></table>
      <h2>Vivah (marriage) muhurat 2027</h2>
      <p>The <a href="/vivah-muhurat-2027/">Vivah Muhurat 2027 page</a> lists the
      days of 2027 that pass the chart-independent filters of KundliVed's declared
      marriage rule-set for Delhi — filter windows, never “best days”, with the
      personal filters (Tara Bala, Chandra Bala) applied only in the app with your
      own chart.</p>
      <h2>Griha pravesh (house warming) muhurat 2027</h2>
      <p>Stated plainly: KundliVed's muhurta scanner has <strong>no declared
      rule-set for griha pravesh</strong>, so this site publishes no griha pravesh
      windows for 2027 — it does not publish dates it cannot trace to a declared,
      checkable rule. Families choosing a date traditionally weigh the day's tithi,
      nakshatra and weekday from the year's tables above with their own priest or
      panchanga; if a verified rule-set is added to the scanner, the finder page
      will follow.</p>`,
    });
    /* Vivah 2027: a full-year scan for Delhi with the scanner itself. */
    const scan27 = computeMuhurta(engine, "marriage", DELHI, "2027-01-01", 364);
    const pass27 = scan27.days.filter((r) => r.pass);
    const byMonth = new Map();
    for (const r of pass27) {
      const mk = r.dateISO.slice(0, 7);
      if (!byMonth.has(mk)) byMonth.set(mk, []);
      byMonth.get(mk).push(r);
    }
    const monthSections = [...byMonth.entries()].map(([mk, days]) => {
      const [yy, mm] = mk.split("-").map(Number);
      return `<h2>${MONTHS_LONG[mm - 1]} ${yy} — ${days.length} day(s)</h2><p>${days.map((r) => fmtDateLong(r.dateISO)).join(" · ")}</p>`;
    }).join("");
    seoPage("vivah-muhurat-2027/index.html", {
      title: "Vivah Muhurat 2027 — Marriage Muhurta Windows (Delhi) | KundliVed",
      description: "Vivah muhurat 2027 for Delhi: the days passing the chart-independent filters of KundliVed's declared marriage rule-set. Filter windows — never best-day verdicts.",
      path: "/vivah-muhurat-2027",
      crumbs: [["Home", "/"], ["Panchang 2027", "/panchang-2027"], ["Vivah Muhurat 2027", "/vivah-muhurat-2027"]],
      jsonld: [{ ...WA_TOOL, name: "KundliVed — Vivah Muhurat 2027", url: SITE + "/vivah-muhurat-2027" }, faqLd([
        { q: "Are these the best marriage dates of 2027?", a: "No. They are filter windows: the days that pass the chart-independent parts of KundliVed's declared marriage rule-set for Delhi. No day is ranked, and the personal filters (Tara Bala and Chandra Bala, from the couple's birth Moons) are applied only in the in-app scan." },
        { q: "Why only Delhi?", a: "Muhurta windows are fractions of the local daylight, so they are city-specific. The in-app scanner runs the same rule-set for any place; this page publishes the canonical Delhi scan for 2027." },
      ])],
      related: [
        ["Panchang 2027 hub", "/panchang-2027/", "Ekadashi, Purnima, Amavasya and eclipse dates for the year."],
        ["Marriage muhurta — next 90 days, five cities", "/muhurta/marriage/", "The rolling scanner page with full windows and times."],
        ["Kundli Matching (Gun Milan)", "/kundli-matching/", "The couple's charts compared — score, doshas and cancellations."],
      ],
      body: `
      <p class="kicker">Muhurta · Vivah · 2027 · Delhi</p>
      <h1>Vivah muhurat 2027 — filter windows for Delhi</h1>
      <p>These are <strong>filter windows only</strong>. No day here is ranked or
      called “best”: the scanner filters 2027's days by its declared marriage
      rule-set, and the personal filters — Tara Bala and Chandra Bala, computed from
      the couple's birth Moons — are <strong>not applied</strong> on a public page.
      A day listed here can still fail your personal scan; run the same scan in the
      app with both charts to apply every filter.</p>
      <p>${pass27.length} of 364 days pass the chart-independent filters for Delhi
      in 2027:</p>
      ${monthSections}
      <h2>Questions people ask</h2>
      <h3>Are these the best marriage dates of 2027?</h3><p>No — filter windows from a declared rule-set, with the personal filters reserved for the in-app scan.</p>
      <h3>Why only Delhi?</h3><p>Windows are fractions of local daylight; the app runs the same scan for any city.</p>
      <p><a class="cta" href="/?muhurta=marriage#daily">Run this scan with both charts</a></p>`,
    });
  }

  /* ---------- C2: ayanamsa by year + data pages -------------------- */
  {
    const rows = [];
    for (let y = 1900; y <= 2100; y++) {
      const jd = engine.swe.julday(y, 1, 1, 12);
      const v = ayanamsaValues(engine, jd).find((a) => a.key === "lahiri").value;
      rows.push({ y, v });
    }
    write("data/ayanamsa-by-year.csv", "year,lahiri_ayanamsa_deg,on\n" + rows.map((r) => `${r.y},${r.v.toFixed(6)},${r.y}-01-01T12:00Z`).join("\n") + "\n");
    const decadeRows = rows.filter((r) => r.y % 10 === 0).map((r) => `<tr><td>${r.y}</td><td>${fmtDeg(r.v)}</td><td>${r.v.toFixed(4)}°</td></tr>`).join("");
    seoPage("ayanamsa-by-year/index.html", {
      title: "Lahiri Ayanamsa by Year — 1900 to 2100, With CSV | KundliVed",
      description: "The Lahiri ayanamsa on 1 January of every year from 1900 to 2100, computed from the Swiss Ephemeris — table by decade and a full downloadable CSV.",
      path: "/ayanamsa-by-year",
      crumbs: [["Home", "/"], ["Ayanamsa by Year", "/ayanamsa-by-year"]],
      jsonld: [{ "@type": "Dataset", name: "Lahiri Ayanamsa by Year (1900–2100)", description: "Lahiri (Chitrapaksha) ayanamsa in degrees at 12:00 UTC on 1 January of each year, 1900–2100, computed with the Swiss Ephemeris.", url: SITE + "/ayanamsa-by-year/", distribution: [{ "@type": "DataDownload", encodingFormat: "text/csv", contentUrl: SITE + "/data/ayanamsa-by-year.csv" }] }],
      related: [
        ["Ayanamsa Comparison — methodology", "/methodology/ayanamsa-comparison/", "Lahiri vs KP vs Raman vs True Chitra, today."],
        ["Ayanamsa Comparison tool", "/ayanamsa-comparison/", "The four ayanamsas on your own chart."],
        ["Accuracy Benchmark", "/accuracy-benchmark/", "The engine's published verification."],
      ],
      body: `
      <p class="kicker">Data Page · Ayanamsa</p>
      <h1>Lahiri ayanamsa by year — 1900 to 2100</h1>
      <p>The ayanamsa grows by roughly 50.3 arc-seconds a year — about a degree every
      71½ years — which is why a chart's ayanamsa must be computed for its own birth
      moment, not copied from a table for another year. This page publishes the
      Lahiri value at 12:00 UTC on 1 January of every year from 1900 to 2100,
      computed with the Swiss Ephemeris: the decade rows below, and the full series
      as a <a href="/data/ayanamsa-by-year.csv">downloadable CSV</a>.</p>
      <table class="data"><thead><tr><th>Year (1 Jan)</th><th>Lahiri ayanamsa</th><th>Decimal</th></tr></thead><tbody>${decadeRows}</tbody></table>
      <p>For a birth inside a year, interpolate: the value moves about 0.014° per
      month. The calculator never interpolates — it computes the ayanamsa for the
      exact birth moment and prints it on the Chart Receipt.</p>`,
    });
  }

  /* ---------- C4: Show Your Math — the zero-knowledge proof page --- */
  seoPage("show-your-math/index.html", {
    title: "Show Your Math — Birth Data On Your Device | KundliVed",
    description: "The zero-knowledge architecture of KundliVed: Swiss Ephemeris compiled to WebAssembly, computed in your browser — and a two-minute network-inspector test to prove it yourself.",
    path: "/show-your-math",
    crumbs: [["Home", "/"], ["Show Your Math", "/show-your-math"]],
    jsonld: [{ "@type": "Article", headline: "Show Your Math — KundliVed's on-device architecture", url: SITE + "/show-your-math" }],
    related: [
      ["Privacy — the full policy", "/privacy/", "What is collected (aggregate analytics), and what never is."],
      ["Is my birth data safe on kundli sites? — the guide", "/guides/birth-data-privacy", "What most sites actually do with birth details, and India's DPDP Act."],
      ["Free Kundli, No Sign-Up", "/free-kundli-no-signup/", "The no-account promise, in full."],
    ],
    body: `
    <p class="kicker">Privacy Architecture · Verifiable</p>
    <h1>Show your math — birth data that never has to leave</h1>
    <p>Most kundli sites compute on a server: your birth date, time and place are
    uploaded, calculated remotely, and — per many sites' own privacy policies —
    stored. KundliVed inverts the architecture. The Swiss Ephemeris is compiled to
    <strong>WebAssembly</strong> and runs <strong>in your browser</strong>: the
    numbers are produced on your device, saved profiles live in your browser's own
    storage, and the page works fully offline after the first visit. There is no
    KundliVed server holding birth data, because the design never sends it to one.</p>
    <h2>The one exception, stated plainly</h2>
    <p>Advanced settings offer an <strong>optional cloud cross-check</strong> (off
    by default): a second, server-side computation of the same chart, so a broken
    engine build on your device would be caught. Only if you switch it on are the
    birth date, time and coordinates sent to the verification API for that one
    check — and the API stores no birth data (it keeps only in-memory per-IP rate-limit timestamps). The toggle is the whole point: the claim on
    this page is checkable, and the exception is visible rather than buried.</p>
    <h2>Prove it in two minutes</h2>
    <ul class="tight">
      <li>Open KundliVed, then your browser's developer tools and its <strong>Network</strong> tab (desktop Chrome/Edge/Firefox: F12 → Network).</li>
      <li>Generate a kundli with the cross-check left off. Watch the network list: code and ephemeris files load once, and <strong>no request carries your birth date, time or place anywhere</strong>.</li>
      <li>Switch the cross-check on and regenerate: exactly one request to the verification API appears, carrying the date, time and coordinates — the visible exception.</li>
      <li>Disconnect from the internet and reload: the calculator still works in full.</li>
      <li>Read the code: the whole site is open source (AGPL-3.0) in <a href="${GH3}">the KundliVed repository</a>.</li>
    </ul>
    <h2>What the site itself measures</h2>
    <p>Visits are counted with aggregate analytics — Cloudflare's cookieless counts
    and Google Analytics (which uses cookies): how many visits, roughly from
    where, never who, and never anything about any chart. No ads; visit counting is described in the privacy notice
    pixels, no advertising identifiers. The <a href="/privacy/">privacy page</a>
    carries the full wording.</p>`,
  });

  /* ---------- C1: the twelve houses — evergreen reference ---------- */
  {
    const HOUSES = [
      [1, "Lagna (Tanu)", "The body, appearance, temperament and the chart's overall direction.", "Mars (as Lagna lord varies by sign)"],
      [2, "Dhana", "Wealth, family, speech, food and early education.", "Jupiter"],
      [3, "Sahaja", "Siblings, courage, short journeys, skills and effort.", "Mars"],
      [4, "Sukha", "Mother, home, property, vehicles and inner peace.", "Moon"],
      [5, "Putra", "Children, intelligence, learning, speculation and past merit (purva punya).", "Jupiter"],
      [6, "Shatru", "Enemies, debts, disease, litigation and daily work.", "Saturn / Mars"],
      [7, "Kalatra", "Spouse, partnership, marriage and dealings with others.", "Venus"],
      [8, "Ayur", "Longevity, sudden events, inheritance, the occult and joint resources.", "Saturn"],
      [9, "Bhagya", "Fortune, father, dharma, higher learning and long journeys.", "Jupiter"],
      [10, "Karma", "Career, public standing, authority and one's work in the world.", "Mercury / Saturn"],
      [11, "Labha", "Gains, income, elder siblings, networks and fulfilled desires.", "Jupiter"],
      [12, "Vyaya", "Loss, expenditure, foreign lands, isolation and liberation (moksha).", "Saturn / Ketu"],
    ];
    seoPage("houses/index.html", {
      title: "The 12 Houses (Bhavas) of a Kundli — Reference | KundliVed",
      description: "The twelve bhavas of the Vedic birth chart: what each house signifies, its traditional karaka, and how KundliVed counts houses (whole-sign, from the Lagna).",
      path: "/houses",
      crumbs: [["Home", "/"], ["Houses", "/houses"]],
      jsonld: [{ "@type": "Article", headline: "The 12 Houses (Bhavas)", url: SITE + "/houses/" }],
      body: `
      <p class="kicker">Reference · Bhavas</p>
      <h1>The 12 houses of a kundli</h1>
      <p>KundliVed counts houses the Parashari whole-sign way: the Lagna's sign is
      the 1st house, the next sign the 2nd, and so on — the method printed on every
      chart's receipt. The significations below are the classical ones (BPHS); each
      house's page adds its traditional karaka and the reading cautions that belong
      with it.</p>
      <ul class="tight">${HOUSES.map(([n, name, sig]) => `<li><a href="/houses/${n}-house/">${n}${n === 1 ? "st" : n === 2 ? "nd" : n === 3 ? "rd" : "th"} house — ${esc(name)}</a>: ${esc(sig)}</li>`).join("")}</ul>`,
    });
    for (const [n, name, sig, karaka] of HOUSES) {
      const ord = n === 1 ? "1st" : n === 2 ? "2nd" : n === 3 ? "3rd" : `${n}th`;
      seoPage(`houses/${n}-house/index.html`, {
        title: `The ${ord} House (${name}) in Vedic Astrology | KundliVed`,
        description: `The ${ord} house (${name} bhava): its classical significations, its karaka, and how it is counted and read in a KundliVed chart.`,
        path: `/houses/${n}-house`,
        crumbs: [["Home", "/"], ["Houses", "/houses"], [`${ord} House`, `/houses/${n}-house`]],
        jsonld: [{ "@type": "Article", headline: `The ${ord} House (${name})`, url: SITE + `/houses/${n}-house/` }],
        related: [
          ["All 12 houses", "/houses/", "The complete bhava reference."],
          ["Lagna Calculator", "/lagna-calculator/", "Houses are counted from the Lagna — find yours."],
          ["How to read your chart — the guide", "/guides/how-to-read-your-chart", "The five-step reading the reference supports."],
        ],
        body: `
        <p class="kicker">Reference · Bhava ${n}</p>
        <h1>The ${ord} house — ${esc(name)}</h1>
        <p><strong>Significations (classical):</strong> ${esc(sig)}</p>
        <p><strong>Karaka:</strong> ${esc(karaka)} — the graha the tradition assigns
        as the house's significator, read alongside the house lord.</p>
        <p><strong>How KundliVed counts it:</strong> whole-sign houses from the
        Lagna. The ${ord} house is the sign ${n - 1 === 0 ? "of the Lagna itself" : `${n - 1} sign(s) ahead of the Lagna`};
        its lord is the ruler of that sign, and both are printed in the chart's
        house table. (Bhava-chalit cusps are computed separately in the full chart
        for readers who use them — the two systems are never mixed silently.)</p>
        <p><strong>Reading caution:</strong> a house is read from its lord, its
        occupants and its karaka together; a single placement is not a verdict, and
        KundliVed's readings label traditional interpretations as the tradition's,
        not as measured fact.</p>`,
      });
    }
  }

  /* ---------- C3: Marathi rashifal pilot ---------------------------- */
  {
    const anchor = { y: GY, m: GM, d: GD };
    const resMr = computeDailyRashifal(engine, anchor, "en");
    const delhiMr = computeDayFull(engine, DELHI, GY, GM, GD);
    const wdMr = new Date(Date.UTC(GY, GM - 1, GD)).getUTCDay();
    const dateMr = `${VARA_BY_LANG.mr[wdMr]}, ${GD} ${MONTHS_BY_LANG.mr[GM - 1]} ${GY}`;
    const tithiMr = `${delhiMr.tithiNo <= 15 ? "शुक्ल पक्ष" : "कृष्ण पक्ष"} ${TITHI_BY_LANG.mr ? TITHI_BY_LANG.mr[delhiMr.tithiNo - 1] : delhiMr.tithi}`;
    const FAQ_MR = [
      { q: "दैनिक राशीभविष्य कशावर आधारित असते?", a: "चंद्र राशीवर. दिवसाचे वाचन चंद्रानुसार चालते — आजची त्याची राशी व नक्षत्र, आणि दिवसात राशीबदल होत असल्यास त्याची अचूक वेळ — तसेच शनि, गुरू, राहू व केतू यांच्या मंद गोचरांसह, तुमच्या चंद्र राशीपासून मोजलेले. प्रत्येक स्थिती स्विस एफेमेरिसने (निरयन, लाहिरी अयनांश) गणना करून तथ्य-तक्त्यात छापलेली आहे." },
      { q: "हे पान कधी अद्ययावत होते?", a: "दररोज. हा URL नेहमी आजच्या गोचरांसह दिसतो — पान जागीच पुन्हा गणना होते, त्यामुळे दिनांकित संग्रह प्रती बनत नाहीत." },
      { q: "आजचे शुभ व वर्जित वेळाखंड कोणते?", a: `पंचांगाचे वेळाखंड या पानावर दिल्लीसाठी छापलेले आहेत: राहू काळ (आज ${delhiMr.rahuKaal}) हा नवीन सुरुवातीसाठी परंपरेने वर्जित मानला जाणारा खंड आहे, आणि अभिजित मध्यान्ह मुहूर्त (${delhiMr.abhijitMuhurta || "आज परिभाषित नाही"}) हा शुभ मानला जाणारा खंड आहे.` },
    ];
    for (let s = 0; s < 12; s++) {
      const row = resMr.rows[s];
      const slug = slugify(row.sign);
      const f = row.facts;
      const signMr = SIGNS_MR[s];
      const moonMr = SIGNS_MR[SIGNS.indexOf(f.moon.signName)];
      const nakMr = NAKSHATRAS_MR[NAKSHATRAS.indexOf(f.moon.nakshatra)] || f.moon.nakshatra;
      const slowRows = f.slow.map((x) => `<tr><td>${esc(PLANETS_MR[x.planet] || x.planet)}</td><td>${esc(SIGNS_MR[x.sign])}</td><td>${x.house}</td></tr>`).join("");
      seoPage(`mr/rashifal/daily/${slug}/index.html`, {
        title: `${signMr} दैनिक राशीभविष्य — ${dateMr}`,
        description: `${signMr} दैनिक राशीभविष्य, ${dateMr}: चंद्र ${moonMr} राशीत (${nakMr}), शनि, गुरू, राहू, केतूचे भाव तुमच्या चंद्र राशीपासून — तथ्यांसह.`,
        path: `/mr/rashifal/daily/${slug}`,
        lang: "mr",
        crumbs: [["मुख्य पृष्ठ", "/"], ["राशीभविष्य", "/rashifal/"], ["दैनिक", "/mr/rashifal/daily/"], [signMr, `/mr/rashifal/daily/${slug}`]],
        jsonld: [faqLd(FAQ_MR)],
        alternates: [
          { hreflang: "en", href: `/rashifal/daily/${slug}/` },
          { hreflang: "hi", href: `/hi/rashifal/daily/${slug}/` },
          { hreflang: "mr", href: `/mr/rashifal/daily/${slug}/` },
          { hreflang: "x-default", href: `/rashifal/daily/${slug}/` },
        ],
        related: [
          [`${row.sign} daily rashifal (English)`, `/rashifal/daily/${slug}/`, "The same transits, in English."],
          [`${row.sign} दैनिक राशिफल (हिन्दी)`, `/hi/rashifal/daily/${slug}/`, "तीच गोचरं, हिन्दीत."],
          ["Daily Panchanga & Muhurta", "/panchang/", "Today's tithi, nakshatra and Rahu Kaal for your city."],
        ],
        body: `
      <p class="kicker">दैनिक राशीभविष्य · चंद्र राशी</p>
      <h1>${esc(signMr)} — दैनिक राशीभविष्य, ${dateMr}</h1>
      <p>आज चंद्र <strong>${esc(moonMr)}</strong> राशीत आहे, ${esc(nakMr)} नक्षत्रात, पाद ${f.moon.pada}${f.moon.ingress ? `, आणि ${f.moon.ingress.time} IST वाजता <strong>${esc(SIGNS_MR[f.moon.ingress.toSign])}</strong> राशीत प्रवेश करतो` : ""}।
      तुमच्या चंद्र राशीपासून (${esc(signMr)}) चंद्र आज ${f.moon.house} व्या भावात आहे${f.moon.ingress ? `, प्रवेशानंतर ${f.moon.ingress.house} व्या भावात` : ""}।
      खालील तक्त्यातील प्रत्येक स्थिती आज 00:00 IST वाजता गणना केलेली आहे (निरयन, लाहिरी अयनांश) — हे पान केवळ शब्द नाही, तथ्ये छापते.</p>
      <h2>आजच्या वाचनामागील गोचर तथ्ये</h2>
      <table class="data"><thead><tr><th>ग्रह</th><th>आजची स्थिती</th><th>${esc(signMr)} पासून भाव</th></tr></thead>
      <tbody>
      <tr><td>चंद्र</td><td>${esc(moonMr)} — ${esc(nakMr)}, पाद ${f.moon.pada}${f.moon.ingress ? ` → ${f.moon.ingress.time} IST वाजता ${esc(SIGNS_MR[f.moon.ingress.toSign])} मध्ये प्रवेश` : ""}</td><td>${f.moon.house}${f.moon.ingress ? ` → ${f.moon.ingress.house}` : ""}</td></tr>
      ${slowRows}
      </tbody></table>
      ${f.ingresses.length ? `<p>आजच: ${f.ingresses.map((g) => `${esc(PLANETS_MR[g.planet] || g.planet)} ${g.time} IST वाजता ${esc(SIGNS_MR[g.toSign])} राशीत प्रवेश करतो`).join("; ")}.</p>` : ""}
      <h2>आजचे पंचांग तथ्य (दिल्ली, IST)</h2>
      <div class="facts">
        <div class="fact"><div class="k">तिथी</div><div class="v">${tithiMr}</div></div>
        <div class="fact"><div class="k">नक्षत्र</div><div class="v">${esc(NAKSHATRAS_MR[NAKSHATRAS.indexOf(delhiMr.nakshatra.name)] || delhiMr.nakshatra.name)} · पाद ${delhiMr.nakshatra.pada}</div></div>
        <div class="fact"><div class="k">सूर्योदय · सूर्यास्त</div><div class="v">${delhiMr.sunrise} · ${delhiMr.sunset}</div></div>
        <div class="fact"><div class="k">राहू काळ</div><div class="v">${delhiMr.rahuKaal}</div></div>
        <div class="fact"><div class="k">अभिजित मुहूर्त</div><div class="v">${delhiMr.abhijitMuhurta || "—"}</div></div>
      </div>
      <h2>सर्व १२ चंद्र राशी — आज</h2>
      <ul class="tight">${resMr.rows.map((r2, i2) => `<li><a href="/mr/rashifal/daily/${slugify(r2.sign)}.html">${esc(SIGNS_MR[i2])} दैनिक राशीभविष्य</a></li>`).join("")}</ul>
      <h2>लोक विचारतात</h2>
      ${FAQ_MR.map((x) => `<h3>${esc(x.q)}</h3><p>${esc(x.a)}</p>`).join("")}
      <p><a class="cta" href="/">तुमची कुंडली, दशा आणि गोचर — मोफत</a></p>`,
      });
    }
    seoPage("mr/rashifal/daily/index.html", {
      title: `दैनिक राशीभविष्य — सर्व १२ चंद्र राशी, ${dateMr}`,
      description: `दैनिक राशीभविष्य, ${dateMr}: चंद्र ${esc(SIGNS_MR[SIGNS.indexOf(resMr.moon.signName)])} राशीत (${esc(NAKSHATRAS_MR[NAKSHATRAS.indexOf(resMr.moon.nakshatra)] || resMr.moon.nakshatra)}) — सर्व १२ चंद्र राशींसाठी आजची गोचर तथ्ये, दररोज अद्ययावत.`,
      path: "/mr/rashifal/daily/",
      lang: "mr",
      crumbs: [["मुख्य पृष्ठ", "/"], ["राशीभविष्य", "/rashifal/"], ["दैनिक", "/mr/rashifal/daily/"]],
      alternates: [
        { hreflang: "en", href: "/rashifal/daily/" },
        { hreflang: "hi", href: "/hi/rashifal/daily/" },
        { hreflang: "mr", href: "/mr/rashifal/daily/" },
        { hreflang: "x-default", href: "/rashifal/daily/" },
      ],
      body: `
    <p class="kicker">दैनिक राशीभविष्य · चंद्र राशी</p>
    <h1>दैनिक राशीभविष्य — ${dateMr}</h1>
    <p>चंद्र आज <strong>${esc(SIGNS_MR[SIGNS.indexOf(resMr.moon.signName)])}</strong> राशीत आहे, ${esc(NAKSHATRAS_MR[NAKSHATRAS.indexOf(resMr.moon.nakshatra)] || resMr.moon.nakshatra)} नक्षत्रात${resMr.moon.ingress ? `, आणि ${resMr.moon.ingress.time} IST वाजता <strong>${esc(SIGNS_MR[resMr.moon.ingress.toSign])}</strong> राशीत प्रवेश करतो` : ""}।
    खाली प्रत्येक राशीचे पान याच स्थितीवर व दिवसाच्या मंद गोचरांवर आधारित आहे — तथ्ये पानावर छापलेली आहेत. हे पान दररोज पुन्हा गणना होते; दिनांकित संग्रह प्रती बनत नाहीत.</p>
    <div class="card"><ul class="tight">${resMr.rows.map((r, i2) => `<li><a href="/mr/rashifal/daily/${slugify(r.sign)}.html">${esc(SIGNS_MR[i2])}</a></li>`).join("")}</ul></div>
    <p>इतर भाषा: <a href="/rashifal/daily/index.html">Daily rashifal in English</a> · <a href="/hi/rashifal/daily/index.html">दैनिक राशिफल हिन्दी में</a></p>`,
    });
  }
}

/* ------------------------------------------------------------------ */
/* 8. Sitemaps: per-family children + index (SEO Round 2: the flat     */
/* sitemap.xml is retired — it duplicated the family union and made    */
/* robots.txt name two sources of truth. The "kept" set of hand-kept   */
/* URLs is now derived from the previous sitemap-app.xml, which is     */
/* also where kept URLs live from this round on.)                      */
/* ------------------------------------------------------------------ */
{
  const keptSource = ["sitemap-app.xml", "sitemap.xml"]
    .map((f) => path.join(SITE_DIR, f)).find((p) => fs.existsSync(p));
  const existing = keptSource ? fs.readFileSync(keptSource, "utf8") : "";
  const oldUrls = [...existing.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  const genPrefixes = ["/panchanga/", "/calendar/", "/rashifal/", "/nakshatra/", "/tithi/", "/guides/index.html",
    "/rahu-kaal-today/", "/choghadiya-today/", "/panchang-today/", "/tara-bala/", "/free-kundli-no-signup/",
    "/about/", "/privacy/", "/contact/", "/press/"];
  const kept = oldUrls.filter((u) => {
    const p = u.replace(SITE, "");
    /* /guides/* leaves the kept set: the learn family owns the guides
       via directory-derived guideUrls below (they were previously
       listed in BOTH sitemap-app.xml and sitemap-learn.xml). */
    if (p.startsWith("/guides/")) return false;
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
  const urlset = (urls, lastmods = {}) => `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${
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
      } else if (["/","/hi/","/mr/","/ta/"].includes(p)) {
        alts = ["en:/","hi:/hi/","mr:/mr/","ta:/ta/","x-default:/"].map(x=>{const [h,href]=x.split(":");return `\n    <xhtml:link rel="alternate" hreflang="${h}" href="${SITE}${href}"/>`;}).join("");
      } else if (/^\/(hi\/|mr\/)?rashifal\/daily\//.test(p)) {
        const tail=p.replace(/^\/(hi\/|mr\/)?rashifal\/daily\//,"");
        alts = [["en","/rashifal/daily/"],["hi","/hi/rashifal/daily/"],["mr","/mr/rashifal/daily/"]].map(([h,pre])=>`\n    <xhtml:link rel="alternate" hreflang="${h}" href="${SITE}${pre}${tail}"/>`).join("")
          + `\n    <xhtml:link rel="alternate" hreflang="x-default" href="${SITE}/rashifal/daily/${tail}"/>`;
      }
      const lm = lastmods[u] ? `<lastmod>${lastmods[u]}</lastmod>` : "";
      return `  <url><loc>${u}</loc>${lm}${alts}</url>`;
    }).join("\n")}\n</urlset>\n`;
  const fam = (pre) => generatedUrls.filter((p) => p.startsWith(pre)).map((p) => SITE + p);
  /* Combined round: the daily landing families get their own sitemap
   * file; they are generated via seoPage (so they sit in seoUrls) but
   * are partitioned out of sitemap-seo.xml here. */
  const DAILY_PREFIXES = ["/rahu-kaal-today/", "/choghadiya-today/", "/panchang-today/", "/tara-bala/", "/free-kundli-no-signup/"];
  /* SEO Round 2: the /daily/ panchang-post hub + dated archives join
     the daily family (they previously appeared ONLY in the retired
     flat sitemap.xml). */
  const dailyUrls = generatedUrls.filter((p) => DAILY_PREFIXES.some((pre) => p.startsWith(pre)) || p === "/daily/" || p.startsWith("/daily/")).map((p) => SITE + p);
  /* Hand-written guide files are not produced by page(), so derive
   * their URLs from the directory — new guides join the sitemap (and
   * the learn family) automatically instead of relying on the kept
   * set alone. */
  const guideUrls = fs.readdirSync(path.join(SITE_DIR, "guides"))
    .filter((f) => f.endsWith(".html") && f !== "index.html")
    .map((f) => `${SITE}/guides/${f.replace(/\.html$/, "")}`);
  /* SEO Round 2: every family list is Set-deduped (the duplicated
     /free-kundli-no-signup/ entry in sitemap-daily.xml came from the
     page being generated twice; the duplicate generation is removed
     and this dedupe is the standing guard). The rashifal family also
     carries the /hi/ daily pages. Any generated URL no family claims
     is swept into sitemap-seo.xml and logged — retiring the flat
     sitemap must not silently drop coverage. */
  const dedupe = (urls) => [...new Set(urls)];
  const rashifalUrls = dedupe([...fam("/rashifal/"), ...fam("/hi/rashifal/"), ...fam("/mr/rashifal/")]);
  const fams = {
    "sitemap-panchanga.xml": dedupe(fam("/panchanga/")),
    "sitemap-calendar.xml": dedupe(fam("/calendar/")),
    "sitemap-rashifal.xml": rashifalUrls,
    "sitemap-learn.xml": dedupe([...fam("/nakshatra/"), ...fam("/tithi/"), ...fam("/guides/"), ...guideUrls.filter((u) => !fam("/guides/").includes(u))]),
    "sitemap-seo.xml": dedupe(seoUrls.map((p) => SITE + p).filter((u) => !dailyUrls.includes(u) && !u.replace(SITE, "").startsWith("/mr/rashifal/"))),
    "sitemap-muhurta.xml": dedupe(fam("/muhurta/")),
    "sitemap-daily.xml": dedupe(dailyUrls),
    "sitemap-app.xml": dedupe(kept),
  };
  {
    const covered = new Set(Object.values(fams).flat().map((u) => u.replace(SITE, "")));
    const orphans = generatedUrls.filter((p) => !covered.has(p));
    if (orphans.length) {
      console.log(`Sitemap sweep: ${orphans.length} orphan generated URLs added to sitemap-seo.xml: ${orphans.slice(0, 8).join(", ")}${orphans.length > 8 ? ", …" : ""}`);
      fams["sitemap-seo.xml"] = dedupe([...fams["sitemap-seo.xml"], ...orphans.map((p) => SITE + p)]);
    }
    for (const must of ["/", "/hi/"]) {
      if (!covered.has(must) && !orphans.includes(must)) {
        fams["sitemap-app.xml"] = dedupe([...fams["sitemap-app.xml"], SITE + must]);
      }
    }
  }
  /* lastmod is emitted ONLY for the evergreen daily rashifal pages:
     their content genuinely changes every day (Round 2 rule — never
     bump a page whose content did not change). */
  const dailyLastmods = {};
  const DATED_FAMS=["/rashifal/","/hi/rashifal/","/mr/rashifal/","/daily/","/panchanga/","/calendar/","/muhurta/","/rahu-kaal-today/","/choghadiya-today/","/panchang-today/","/tithi/","/nakshatra/"];
  for (const u of generatedUrls) if (DATED_FAMS.some(pre=>u.startsWith(pre))) dailyLastmods[SITE+u]=GEN_DATE;
  for (const [file, urls] of Object.entries(fams)) {
    write(file, urlset(urls, dailyLastmods));
  }
  const all = [...new Set(Object.values(fams).flat())];
  write("sitemap-index.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${
    Object.keys(fams).map((f) => `  <sitemap><loc>${SITE}/${f}</loc></sitemap>`).join("\n")}\n</sitemapindex>\n`);
  console.log(`Sitemaps: ${all.length} URLs across ${Object.keys(fams).length} family sitemaps (flat sitemap.xml retired)`);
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
