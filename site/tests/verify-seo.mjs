#!/usr/bin/env node
/**
 * verify-seo.mjs — SEO foundation suite (audit-gate round).
 *
 * 1. PRIORITY-ROUTE GATE: /, /method, /panchang, /compatibility and
 *    their /hi/ equivalents are fetched over HTTP from a local static
 *    server that mirrors Cloudflare Pages' extensionless routing.
 *    Each must return 200 (a real static file, not the SPA), carry a
 *    unique <title>, a meta description, an extensionless canonical
 *    equal to its own URL, exactly one <h1>, reciprocal hreflang
 *    (en/hi/x-default), parseable JSON-LD of the right type
 *    (WebApplication on tool routes, FAQPage on /method), and no
 *    noindex. robots.txt must block nothing.
 * 2. TREE CRAWL: every static HTML page in the deployed tree has an
 *    extensionless canonical, parseable JSON-LD (where present), and
 *    zero broken internal links.
 * 3. SITEMAPS: every loc is extensionless and resolves to a file;
 *    the new routes are all listed.
 * 4. NEW ROUTES: the foundation round's routes/hubs/yogas/landings
 *    exist with unique titles.
 * 5. VISIBLE-TEXT GUARD (redesign round, owner order): every HTML
 *    page in the tree is reduced to its rendered visible text
 *    (script/style blocks and all tags stripped, so hrefs, meta
 *    content and JSON-LD URLs are NOT visible text) and must contain
 *    neither the raw repository address "github.com/SUFISIR" (links
 *    keep the href; their visible text is human wording) nor the
 *    "[YOUR NAME]" placeholder.
 */
import fs from "node:fs";
import path from "node:path";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SITE_DIR = path.join(HERE, "..");
const ORIGIN = "https://kundlived.pages.dev";
let pass = 0, fail = 0;
const failures = [];
function check(name, ok, detail = "") {
  if (ok) pass++;
  else { fail++; failures.push(`${name}${detail ? " — " + detail : ""}`); }
}
const exists = (rel) => fs.existsSync(path.join(SITE_DIR, rel));

/* ---- static server mirroring Pages routing ----------------------- */
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".xml": "application/xml", ".txt": "text/plain", ".png": "image/png", ".ics": "text/calendar", ".webmanifest": "application/manifest+json" };
const server = createServer(async (req, res) => {
  try {
    let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
    if (p === "/") p = "/index.html";
    if (!extname(p)) p = p.replace(/\/?$/, "/index.html");
    const file = normalize(join(SITE_DIR, p));
    if (!file.startsWith(normalize(SITE_DIR))) { res.writeHead(403); return res.end(); }
    const body = await readFile(file);
    res.writeHead(200, { "Content-Type": MIME[extname(file)] || "application/octet-stream" });
    res.end(body);
  } catch { res.writeHead(404); res.end("nf"); }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}`;
const get = async (p) => {
  const r = await fetch(base + p);
  return { status: r.status, body: await r.text() };
};

/* ---- helpers ------------------------------------------------------ */
const titleOf = (h) => (h.match(/<title>([^<]+)<\/title>/) || [])[1] || "";
const descOf = (h) => (h.match(/<meta name="description" content="([^"]*)">/) || [])[1] || "";
const canonicalOf = (h) => (h.match(/<link rel="canonical" href="([^"]+)">/) || [])[1] || "";
const h1Count = (h) => (h.match(/<h1[\s>]/g) || []).length;
function ldTypes(h) {
  const types = [];
  for (const m of h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    const j = JSON.parse(m[1]); // throws on invalid JSON-LD -> caller catches
    const nodes = j["@graph"] || [j];
    for (const n of nodes) types.push(n["@type"]);
  }
  return types;
}
const hreflangsOf = (h) => [...h.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)">/g)]
  .map((m) => [m[1], m[2]]);

/* ---- 1. Priority-route gate --------------------------------------- */
const PRIORITY = [
  { path: "/", pair: "/hi/", types: ["WebApplication"] },
  { path: "/method/", pair: "/hi/method/", types: ["WebApplication", "FAQPage"] },
  { path: "/panchang/", pair: "/hi/panchang/", types: ["WebApplication"] },
  { path: "/compatibility/", pair: "/hi/compatibility/", types: ["WebApplication"] },
];
const priorityPages = new Map();
for (const r of PRIORITY) {
  for (const p of [r.path, r.pair]) {
    const { status, body } = await get(p === "/" ? "/" : p);
    priorityPages.set(p, body);
    check(`gate ${p}: HTTP 200`, status === 200, `${status}`);
    check(`gate ${p}: a real static page (the app itself at /, not an SPA fallback elsewhere)`,
      p === "/" ? body.includes('id="engineStatus"') : !body.includes('id="engineStatus"'));
    check(`gate ${p}: meta description present`, descOf(body).length >= 40, descOf(body).slice(0, 40));
    check(`gate ${p}: canonical is its own extensionless URL`,
      canonicalOf(body) === ORIGIN + (p === "/" ? "/" : p), canonicalOf(body));
    check(`gate ${p}: exactly one <h1>`, h1Count(body) === 1, `${h1Count(body)}`);
    check(`gate ${p}: no noindex`, !/noindex/i.test(body));
    let types = [];
    try { types = ldTypes(body); } catch (e) { check(`gate ${p}: JSON-LD parses`, false, e.message); }
    for (const t of r.types) check(`gate ${p}: JSON-LD has ${t}`, types.includes(t), types.join(","));
    const alts = hreflangsOf(body);
    const en = r.path, hi = r.pair;
    check(`gate ${p}: hreflang en/hi/x-default reciprocal set`,
      alts.some(([l, h]) => l === "en" && h === ORIGIN + en)
      && alts.some(([l, h]) => l === "hi" && h === ORIGIN + hi)
      && alts.some(([l, h]) => l === "x-default" && h === ORIGIN + en),
      JSON.stringify(alts));
  }
}
{
  const titles = PRIORITY.flatMap((r) => [titleOf(priorityPages.get(r.path)), titleOf(priorityPages.get(r.pair))]);
  check("gate: priority titles are all unique", new Set(titles).size === titles.length, titles.join(" | "));
  const robots = fs.readFileSync(path.join(SITE_DIR, "robots.txt"), "utf8");
  check("gate: robots.txt allows everything and names the sitemap index",
    /User-agent: \*\s*\nAllow: \//.test(robots) && !/Disallow:/.test(robots) && robots.includes("sitemap-index.xml"));
}

/* ---- 2. Tree crawl ------------------------------------------------- */
function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== "api" && e.name !== "data") walk(p, out); }
    else if (e.name.endsWith(".html")) out.push(p);
  }
  return out;
}
const htmlFiles = walk(SITE_DIR).filter((f) => !f.includes(`${path.sep}tests${path.sep}`));
const broken = [];
const badCanonical = [];
const badLd = [];
let pagesWithLd = 0;
for (const f of htmlFiles) {
  const html = fs.readFileSync(f, "utf8");
  const rel = path.relative(SITE_DIR, f);
  const canon = canonicalOf(html);
  if (canon && canon.includes(".html")) badCanonical.push(`${rel}: ${canon}`);
  if (html.includes("application/ld+json")) {
    pagesWithLd++;
    try { ldTypes(html); } catch { badLd.push(rel); }
  }
  for (const m of html.matchAll(/(?:href|src)="([^"#]+)(?:#[^"]*)?"/g)) {
    let u = m[1].split("?")[0];
    if (/^(https?:|mailto:|data:|javascript:)/.test(u)) continue;
    let target;
    if (u.startsWith("/")) target = u.slice(1);
    else target = path.posix.normalize(path.posix.join(path.posix.dirname(rel.split(path.sep).join("/")), u));
    if (target === "" || target === ".") continue;
    const cands = [target, target + ".html", target.replace(/\/?$/, "/index.html"), target + "/index.html"];
    if (!cands.some((c) => exists(c))) broken.push(`${rel} -> ${u}`);
  }
}
check(`crawl: no canonical anywhere declares a .html URL (${htmlFiles.length} pages)`, badCanonical.length === 0, badCanonical.slice(0, 3).join("; "));
check(`crawl: all JSON-LD parses (${pagesWithLd} pages carry it)`, badLd.length === 0, badLd.slice(0, 3).join("; "));
check("crawl: zero broken internal links in the deployed tree", broken.length === 0, broken.slice(0, 5).join("; "));

/* ---- 3. Sitemaps ---------------------------------------------------- */
{
  /* SEO Round 2: the flat sitemap.xml is retired; the checks below run
     over the union of the family sitemaps named by sitemap-index.xml. */
  const idxXml = fs.readFileSync(path.join(SITE_DIR, "sitemap-index.xml"), "utf8");
  const childFiles = [...idxXml.matchAll(/<loc>[^<]*\/(sitemap-[a-z]+\.xml)<\/loc>/g)].map((m) => m[1]);
  check("sitemap: index names the family sitemaps", childFiles.length >= 8, `${childFiles.length}`);
  check("sitemap: flat sitemap.xml is retired", !fs.existsSync(path.join(SITE_DIR, "sitemap.xml")));
  const all = childFiles.map((f) => fs.readFileSync(path.join(SITE_DIR, f), "utf8")).join("\n");
  const locs = [...all.matchAll(/<loc>([^<]+)<\/loc>/g)].map((x) => x[1]);
  check("sitemap: no .html locs", locs.every((u) => !u.includes(".html")), locs.filter((u) => u.includes(".html")).slice(0, 3).join(", "));
  check("sitemap: no duplicate locs (one canonical form per page)",
    new Set(locs).size === locs.length, `${locs.length} locs, ${new Set(locs).size} unique`);
  check("sitemap: no slash-less directory locs (the redirect form)",
    !locs.some((u) => /pages\.dev\/(method|panchang|compatibility|astrocartography|hast-rekha|ayanamsa-comparison|sandhi-calculator|vargottama-checker|kundli-matching|free-kundli)$/.test(u)));
  const missing = locs.filter((u) => {
    const p = decodeURIComponent(u.replace(ORIGIN, ""));
    if (p === "/" || p === "") return !exists("index.html");
    if (p.endsWith("/")) return !exists(p.slice(1) + "index.html");
    const b = p.slice(1);
    return !(exists(b + "/index.html") || exists(b + ".html") || exists(b));
  });
  check("sitemap: every loc resolves to a real file", missing.length === 0, missing.slice(0, 3).join(", "));
  for (const p of ["/panchang/", "/compatibility/", "/astrocartography/", "/method/", "/hast-rekha/", "/hi/",
    "/hi/panchang/", "/hi/compatibility/", "/hi/astrocartography/", "/hi/method/", "/hi/hast-rekha/",
    "/ayanamsa-comparison/", "/sandhi-calculator/", "/vargottama-checker/", "/sade-sati-2026-2027/",
    "/panchang-2026-2027/", "/rahu-kaal-today/", "/yogas/", "/yogas/gajakesari-yoga/",
    "/yogas/pancha-mahapurusha/", "/yogas/kemadruma-bhanga/", "/yogas/budhaditya-yoga/",
    "/kundli-matching/", "/free-kundli/"]) {
    check(`sitemap lists ${p}`, locs.includes(ORIGIN + p));
  }
  check("sitemap index lists the seo family",
    fs.readFileSync(path.join(SITE_DIR, "sitemap-index.xml"), "utf8").includes("sitemap-seo.xml"));
}

/* ---- 4. New routes exist with unique titles ------------------------- */
{
  const routes = ["panchang", "compatibility", "astrocartography", "method", "hast-rekha",
    "ayanamsa-comparison", "sandhi-calculator", "vargottama-checker", "sade-sati-2026-2027",
    "panchang-2026-2027", "rahu-kaal-today", "kundli-matching", "free-kundli",
    "yogas", "yogas/gajakesari-yoga", "yogas/pancha-mahapurusha", "yogas/kemadruma-bhanga", "yogas/budhaditya-yoga",
    "hi", "hi/panchang", "hi/compatibility", "hi/astrocartography", "hi/method", "hi/hast-rekha"];
  const titles = new Map();
  for (const r of routes) {
    const f = `${r}/index.html`;
    check(`route /${r} exists as a static page`, exists(f));
    if (exists(f)) {
      const h = fs.readFileSync(path.join(SITE_DIR, f), "utf8");
      const t = titleOf(h);
      check(`route /${r} has exactly one <h1> and a related section`,
        h1Count(h) === 1 && (h.includes("Related Tools") || h.includes("संबंधित उपकरण")));
      if (titles.has(t)) check(`route /${r} title unique`, false, `duplicates ${titles.get(t)}`);
      titles.set(t, r);
    }
  }
  check("browser-check.html is NOT in the deployed tree", !exists("tests/browser-check.html"));
  const keyFiles = fs.readdirSync(SITE_DIR).filter((f) => /^[0-9a-f]{32}\.txt$/.test(f));
  check("IndexNow key file deployed at site root", keyFiles.length === 1, keyFiles.join(","));
  if (keyFiles.length === 1) {
    const key = keyFiles[0].replace(".txt", "");
    check("IndexNow key file contains exactly the key",
      fs.readFileSync(path.join(SITE_DIR, keyFiles[0]), "utf8") === key);
  }
  const app = fs.readFileSync(path.join(SITE_DIR, "index.html"), "utf8");
  check("app: GSC verification tag intact", app.includes('name="google-site-verification"'));
  check("app: no WASM preload (lazy ephemeris)", !app.includes('rel="preload" href="lib/swe3-3.2.0') && !app.includes('rel="preload" href="/lib/swe3-3.2.0'));
  check("app: hreflang alternates present", app.includes('hreflang="hi"') && app.includes('hreflang="x-default"'));
  // EN+HI spec (2026-12-28): hreflang cluster is en/hi/x-default;
  // Marathi/Tamil routes are retired and redirected (see _redirects).
  {
    const h = fs.readFileSync(path.join(SITE_DIR, "hi", "index.html"), "utf8");
    for (const l of ["en", "hi", "x-default"])
      check(`hreflang cluster /hi/ has ${l}`, h.includes(`hreflang="${l}"`));
    check("hreflang cluster /hi/ has no mr/ta", !h.includes('hreflang="mr"') && !h.includes('hreflang="ta"'));
  }
  check("app hreflang en/hi only", !app.includes('hreflang="mr"') && !app.includes('hreflang="ta"'));
  check("retired mr/ta trees absent", !exists("mr/index.html") && !exists("ta/index.html"));
  // Regression (audit 2026-12-27): homepage carried a second, partial
  // hreflang block (en/hi/x-default duplicated) below the JSON-LD.
  const appLangs = hreflangsOf(app).map(([l]) => l);
  check("app: no duplicate hreflang values", new Set(appLangs).size === appLangs.length);
}

/* ---- 5. visible-text guard: no raw repo address, no placeholder -- */
{
  const htmlFiles = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) walk(full);
      else if (e.name.endsWith(".html")) htmlFiles.push(full);
    }
  };
  walk(SITE_DIR);
  const visibleText = (h) => h
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/\s+/g, " ");
  const badUrl = [], badName = [];
  for (const f of htmlFiles) {
    const t = visibleText(fs.readFileSync(f, "utf8"));
    if (t.includes("github.com/SUFISIR")) badUrl.push(path.relative(SITE_DIR, f));
    if (t.includes("[YOUR NAME]")) badName.push(path.relative(SITE_DIR, f));
  }
  check(`visible text: raw repo address appears on no page (${htmlFiles.length} pages scanned)`,
    badUrl.length === 0, badUrl.slice(0, 6).join(", "));
  check("visible text: [YOUR NAME] placeholder appears on no page",
    badName.length === 0, badName.slice(0, 6).join(", "));
}

server.close();
console.log(`verify-seo: ${pass} passed, ${fail} failed`);
if (failures.length) { console.log(failures.join("\n")); process.exit(1); }
