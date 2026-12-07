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
  getEngine, GEN_CITIES, DELHI, computeDay, computeFestivals, computeRashifal,
  nakshatraInfo, tithiInfo, SIGNS, slugify,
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
const generatedUrls = []; // HTML page paths (for sitemaps)
function write(rel, content) {
  const p = path.join(SITE_DIR, rel);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, content);
  const fam = rel.split("/")[0];
  counts[fam] = (counts[fam] || 0) + 1;
  return p;
}
function page(rel, opts) {
  write(rel, pageShell(opts));
  generatedUrls.push("/" + rel.replace(/\\/g, "/"));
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
    title: `Panchanga for ${city.name} Today — Tithi, Nakshatra, Rahu Kaal | KundliVed`,
    description: `Today's panchanga for ${city.name} (${city.state}): ${today.tithi} tithi, ${today.nakshatra.name} nakshatra, sunrise ${today.sunrise}, Rahu Kaal ${today.rahuKaal} — plus the full ${MONTHS_LONG[cm - 1]} ${cy} month table, computed by KundliVed's engine.`,
    path: `/panchanga/${city.slug}.html`,
    crumbs: [["Home", "/"], ["Panchanga", "/panchanga/"], [city.name, `/panchanga/${city.slug}.html`]],
    waText: `Panchanga ${city.name} — ${fmtDateLong(GEN_DATE)}: Tithi ${today.tithi}, Nakshatra ${today.nakshatra.name}, Rahu Kaal ${today.rahuKaal}. Full month:`,
    body: `
    <p class="kicker">Daily Panchanga · ${esc(city.state)}</p>
    <h1>Panchanga for ${esc(city.name)} — ${fmtDateLong(GEN_DATE)}</h1>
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

  for (const [slug, e] of festPages) {
    page(`calendar/${year}/${slug}.html`, {
      title: `${e.name} ${year} — Date, Rule & Katha | KundliVed`,
      description: `${e.name} in ${year} falls on ${fmtDateLong(e.dateISO)} (Delhi, India). The deciding rule, the tithi, and the traditional katha — computed and printed by KundliVed.`,
      path: `/calendar/${year}/${slug}.html`,
      crumbs: [["Home", "/"], ["Calendar", "/calendar/"], [`${year}`, `/calendar/${year}.html`], [e.name, `/calendar/${year}/${slug}.html`]],
      waText: `${e.name} ${year}: ${fmtDateLong(e.dateISO)}. Rule & katha:`,
      jsonld: [{ "@type": "Event", name: `${e.name} ${year}`, startDate: e.dateISO, eventStatus: "https://schema.org/EventScheduled", location: { "@type": "Place", name: "India" } }],
      body: `
      <p class="kicker">Festival · ${year}</p>
      <h1>${esc(e.name)} — ${fmtDateLong(e.dateISO)}</h1>
      <div class="facts">
        <div class="fact"><div class="k">Date</div><div class="v">${fmtDateLong(e.dateISO)}</div></div>
        <div class="fact"><div class="k">Tithi</div><div class="v">${esc(e.tithiLabel || "—")}</div></div>
        <div class="fact"><div class="k">Place basis</div><div class="v">Delhi, India</div></div>
      </div>
      <h2>How this date is decided</h2>
      <p>${esc(e.rule)}</p>
      ${e.note ? `<div class="card"><strong>Convention note:</strong> ${esc(e.note)}</div>` : ""}
      ${e.katha ? `<h2>Katha — the traditional account</h2><p>${esc(e.katha)}</p>` : ""}
      <p><a class="cta" href="/#daily">See the full festival calendar in the app</a></p>
      <p class="muted">All of ${year}: <a href="/calendar/${year}.html">${year} festival &amp; vrat calendar</a> ·
      Other years: ${FEST_YEARS.filter((y) => y !== year).map((y) => `<a href="/calendar/${y}/${slug}.html">${y}</a>`).join(" · ")}</p>`,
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
    page(`rashifal/${kind}/${slug}.html`, {
      title: `${row.sign} ${kind === "weekly" ? "Weekly" : "Monthly"} Rashifal — ${res.startISO} to ${res.endISO} | KundliVed`,
      description: `${row.sign} ${kind} rashifal for ${res.startISO} to ${res.endISO}: ${esc(firstSentence)} Built from the actual transits — Saturn, Jupiter, Rahu and Ketu houses and every ingress date are printed with it.`,
      path: `/rashifal/${kind}/${slug}.html`,
      crumbs: [["Home", "/"], ["Rashifal", "/rashifal/"], [kind === "weekly" ? "Weekly" : "Monthly", `/rashifal/${kind}/`], [row.sign, `/rashifal/${kind}/${slug}.html`]],
      waText: `${row.sign} ${kind === "weekly" ? "Weekly" : "Monthly"} Rashifal (${res.startISO} – ${res.endISO}): ${firstSentence}`,
      body: `
      <p class="kicker">${kind === "weekly" ? "Weekly" : "Monthly"} Rashifal · Moon-sign (Chandra Rashi)</p>
      <h1>${esc(row.sign)} — ${res.startISO} to ${res.endISO}</h1>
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
    title: `${kind === "weekly" ? "Weekly" : "Monthly"} Rashifal for All 12 Moon Signs — ${res.startISO} to ${res.endISO} | KundliVed`,
    description: `${kind === "weekly" ? "Weekly" : "Monthly"} rashifal for all 12 Moon signs, ${res.startISO} to ${res.endISO}, each built from that sign's actual transit facts — printed alongside the reading.`,
    path: `/rashifal/${kind}/`,
    crumbs: [["Home", "/"], ["Rashifal", "/rashifal/"], [kind === "weekly" ? "Weekly" : "Monthly", `/rashifal/${kind}/`]],
    body: `
    <p class="kicker">Rashifal</p>
    <h1>${kind === "weekly" ? "Weekly" : "Monthly"} rashifal — ${res.startISO} to ${res.endISO}</h1>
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
    <li><a href="/rashifal/weekly/">Weekly rashifal</a> — ${rashifalSets.weekly.startISO} to ${rashifalSets.weekly.endISO}</li>
    <li><a href="/rashifal/monthly/">Monthly rashifal</a> — ${rashifalSets.monthly.startISO} to ${rashifalSets.monthly.endISO}</li>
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
  const genPrefixes = ["/panchanga/", "/calendar/", "/rashifal/", "/nakshatra/", "/tithi/", "/guides/index.html"];
  const kept = oldUrls.filter((u) => {
    const p = u.replace(SITE, "");
    return !genPrefixes.some((pre) => p.startsWith(pre)) && !generatedUrls.includes(p);
  });
  const urlset = (urls) => `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${
    urls.map((u) => `  <url><loc>${u}</loc></url>`).join("\n")}\n</urlset>\n`;
  const fam = (pre) => generatedUrls.filter((p) => p.startsWith(pre)).map((p) => SITE + p);
  const fams = {
    "sitemap-panchanga.xml": fam("/panchanga/"),
    "sitemap-calendar.xml": fam("/calendar/"),
    "sitemap-rashifal.xml": fam("/rashifal/"),
    "sitemap-learn.xml": [...fam("/nakshatra/"), ...fam("/tithi/"), ...fam("/guides/")],
    "sitemap-app.xml": kept,
  };
  for (const [file, urls] of Object.entries(fams)) write(file, urlset(urls));
  const all = [...kept, ...generatedUrls.map((p) => SITE + p)];
  write("sitemap.xml", urlset(all));
  write("sitemap-index.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${
    Object.keys(fams).map((f) => `  <sitemap><loc>${SITE}/${f}</loc></sitemap>`).join("\n")}\n</sitemapindex>\n`);
  console.log(`Sitemaps: ${all.length} URLs in sitemap.xml + ${Object.keys(fams).length} family sitemaps`);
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
