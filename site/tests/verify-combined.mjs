#!/usr/bin/env node
/**
 * verify-combined.mjs — Combined round suite (SEO landing families +
 * page speed + trust pages + guides completion + technical SEO).
 *
 * Proves, for every page the combined round added or upgraded:
 *  - structure: title <= 60 chars, description <= 155, exactly one H1,
 *    canonical equal to the page's own served trailing-slash URL, and
 *    parseable JSON-LD (city + hub pages carry a 4-question FAQPage);
 *  - per-family body-text uniqueness across all 40 city pages, with
 *    250+ words of body text each;
 *  - the trust pages carry the owner placeholders, the privacy page
 *    uses the honest analytics wording (cookieless + aggregate, never
 *    "no analytics" / "zero tracking"), 404.html links the main tools,
 *    _headers carries the cache rules, and the OG image is a real
 *    1200x630 PNG;
 *  - the homepage JSON-LD: WebApplication is a LifestyleApplication,
 *    the FAQPage has exactly 6 questions, and Organization + WebSite
 *    carry the GitHub sameAs;
 *  - the app carries the "Explain this" guide links, the service
 *    worker is on the v18 cache with the six new guides precached;
 *  - the family sitemap union lists every new URL exactly once;
 *  - the ten combined-round guides sit in the 700-1000 word band with
 *    Article + FAQPage JSON-LD;
 *  - zero broken internal links across all new pages;
 *  - three sample cities' pre-rendered Rahu Kaal / sunrise / panchang
 *    values equal the live engine's computeDayFull output.
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { getEngine, CITY40, computeDayFull } from "../../tools/gen-pages/lib.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SITE_DIR = path.join(HERE, "..");
const SITE = "https://kundlived.pages.dev";
let pass = 0, fail = 0;
const failures = [];
function check(name, ok, detail = "") {
  if (ok) pass++;
  else { fail++; failures.push(`${name}${detail ? " — " + detail : ""}`); }
}
const read = (rel) => fs.readFileSync(path.join(SITE_DIR, rel), "utf8");
const exists = (rel) => fs.existsSync(path.join(SITE_DIR, rel));

const titleOf = (h) => (h.match(/<title>([^<]+)<\/title>/) || [])[1] || "";
const descOf = (h) => (h.match(/<meta name="description" content="([^"]*)">/) || [])[1] || "";
const canonicalOf = (h) => (h.match(/<link rel="canonical" href="([^"]+)">/) || [])[1] || "";
const h1Count = (h) => (h.match(/<h1[\s>]/g) || []).length;
function ldNodes(h) {
  const nodes = [];
  for (const m of h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    const j = JSON.parse(m[1]);
    nodes.push(...(j["@graph"] || [j]));
  }
  return nodes;
}
const strip = (h) => h
  .replace(/<script[\s\S]*?<\/script>/g, " ")
  .replace(/<style[\s\S]*?<\/style>/g, " ")
  .replace(/<[^>]+>/g, " ")
  .replace(/\s+/g, " ")
  .trim();
const wordCount = (h) => strip(h).split(" ").filter(Boolean).length;

/* ---- page inventory ------------------------------------------------ */
const FAMILIES = ["rahu-kaal-today", "choghadiya-today", "panchang-today"];
const pages = []; // { url, file, faq }
for (const fam of FAMILIES) {
  pages.push({ url: `/${fam}/`, file: `${fam}/index.html`, faq: true });
  for (const c of CITY40) pages.push({ url: `/${fam}/${c.slug}/`, file: `${fam}/${c.slug}/index.html`, faq: true });
}
pages.push(
  { url: "/tara-bala/", file: "tara-bala/index.html", faq: true },
  { url: "/free-kundli-no-signup/", file: "free-kundli-no-signup/index.html", faq: true },
  { url: "/about/", file: "about/index.html", faq: false },
  { url: "/privacy/", file: "privacy/index.html", faq: false },
  { url: "/contact/", file: "contact/index.html", faq: false },
  { url: "/press/", file: "press/index.html", faq: false },
);
check("CITY40 really has 40 cities", CITY40.length === 40, `${CITY40.length}`);

/* ---- 1. Structure of every new landing / trust page ---------------- */
for (const p of pages) {
  check(`${p.url} exists`, exists(p.file));
  if (!exists(p.file)) continue;
  const h = read(p.file);
  const t = titleOf(h), d = descOf(h);
  check(`${p.url} title <= 60 chars`, t.length > 0 && t.length <= 60, `${t.length}: ${t}`);
  check(`${p.url} description <= 155 chars`, d.length > 0 && d.length <= 155, `${d.length}`);
  check(`${p.url} exactly one H1`, h1Count(h) === 1, `${h1Count(h)}`);
  check(`${p.url} canonical is its own served URL`, canonicalOf(h) === SITE + p.url, canonicalOf(h));
  let nodes = [];
  try { nodes = ldNodes(h); check(`${p.url} JSON-LD parses`, true); }
  catch (e) { check(`${p.url} JSON-LD parses`, false, e.message); }
  if (p.faq) {
    const faq = nodes.find((n) => n["@type"] === "FAQPage");
    check(`${p.url} FAQPage has exactly 4 questions`,
      !!faq && Array.isArray(faq.mainEntity) && faq.mainEntity.length === 4,
      faq ? `${faq.mainEntity?.length}` : "no FAQPage");
  }
}

/* ---- 2. Per-family uniqueness + body length ------------------------ */
for (const fam of FAMILIES) {
  const hashes = new Map();
  for (const c of CITY40) {
    const h = read(`${fam}/${c.slug}/index.html`);
    const start = h.indexOf("<h1");
    const endRel = h.indexOf('<section class="related">');
    const end = endRel > start ? endRel : h.indexOf("<footer>", start);
    const bodyHtml = h.slice(start, end > start ? end : undefined);
    check(`${fam}/${c.slug} body text >= 250 words`, wordCount(bodyHtml) >= 250, `${wordCount(bodyHtml)}`);
    const hash = crypto.createHash("sha256").update(strip(bodyHtml)).digest("hex");
    if (hashes.has(hash)) check(`${fam}/${c.slug} body text unique in family`, false, `duplicates ${hashes.get(hash)}`);
    hashes.set(hash, c.slug);
  }
  check(`${fam}: all 40 city body texts distinct`, hashes.size === 40, `${hashes.size}`);
}

/* ---- 3. Trust pages, 404, _headers, OG image ----------------------- */
check("about credits the builder by name (no placeholder left)", read("about/index.html").includes("Rohtash Beniwal") && !read("about/index.html").includes("[YOUR NAME]"));
check("contact carries the [CONTACT EMAIL] placeholder", read("contact/index.html").includes("[CONTACT EMAIL]"));
{
  const priv = read("privacy/index.html");
  check("privacy names cookieless aggregate counting",
    priv.includes("cookieless") && priv.includes("aggregate"));
  check("privacy never claims no-analytics / zero-tracking",
    !/no analytics/i.test(priv) && !/zero tracking/i.test(priv));
}
{
  check("404.html exists", exists("404.html"));
  const nf = read("404.html");
  for (const href of ["/", "/panchang/", "/rahu-kaal-today/", "/compatibility/", "/method/", "/guides/"]) {
    check(`404 links ${href}`, nf.includes(`href="${href}"`));
  }
}
{
  const hd = read("_headers");
  for (const frag of ["/css/*", "/js/*", "/lib/*", "/icons/*", "/*.wasm",
    "Cache-Control: public, max-age=31536000, immutable",
    "/index.html", "/sw.js", "Cache-Control: no-cache"]) {
    check(`_headers contains ${frag}`, hd.includes(frag));
  }
}
{
  const buf = fs.readFileSync(path.join(SITE_DIR, "icons/og-1200x630.png"));
  const isPng = buf.length > 24 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  check("og-1200x630.png is a PNG", isPng);
  check("og-1200x630.png is exactly 1200x630",
    isPng && buf.readUInt32BE(16) === 1200 && buf.readUInt32BE(20) === 630,
    isPng ? `${buf.readUInt32BE(16)}x${buf.readUInt32BE(20)}` : "not a png");
  check("press screenshot exists", exists("images/press-homepage.png"));
}

/* ---- 4. Homepage JSON-LD + verification tags ----------------------- */
{
  const home = read("index.html");
  const nodes = ldNodes(home);
  const wa = nodes.find((n) => n["@type"] === "WebApplication");
  check("homepage WebApplication is a LifestyleApplication",
    !!wa && wa.applicationCategory === "LifestyleApplication", wa?.applicationCategory);
  const faq = nodes.find((n) => n["@type"] === "FAQPage");
  check("homepage FAQPage has exactly 6 questions",
    !!faq && faq.mainEntity.length === 6, faq ? `${faq.mainEntity.length}` : "none");
  const org = nodes.find((n) => n["@type"] === "Organization");
  const ws = nodes.find((n) => n["@type"] === "WebSite");
  check("homepage Organization sameAs -> GitHub repo",
    !!org && (org.sameAs || []).includes("https://github.com/SUFISIR/kundlived"));
  check("homepage WebSite sameAs -> GitHub repo",
    !!ws && (ws.sameAs || []).includes("https://github.com/SUFISIR/kundlived"));
  check("homepage GSC verification tag intact", home.includes('name="google-site-verification"'));
  check("homepage carries the commented Bing placeholder",
    /<!--[^>]*Bing/i.test(home) || /<!--[^>]*msvalidate/i.test(home));
}

/* ---- 5. App explain-links + service worker ------------------------- */
{
  const app = read("js/app.js");
  check("app.js defines the explainLink helper", app.includes("const explainLink"));
  for (const g of ["what-is-rahu-kaal", "what-is-panchang", "what-is-choghadiya",
    "tara-bala-chandra-bala", "what-is-gun-milan", "mean-node-vs-true-node", "ayanamsa-why-lahiri"]) {
    check(`app.js links the guide ${g}`, app.includes(`/guides/${g}`));
  }
  const sw = read("sw.js");
  check("sw cache is kundlived-v38-terminal2035", sw.includes('const CACHE = "kundlived-v38-terminal2035"'));
  for (const g of ["what-is-rahu-kaal", "what-is-choghadiya", "tara-bala-chandra-bala",
    "mean-node-vs-true-node", "what-is-gun-milan", "what-is-panchang"]) {
    check(`sw precaches guides/${g}.html`, sw.includes(`./guides/${g}.html`));
  }
}

/* ---- 6. Guides: word band + schemas -------------------------------- */
const GUIDES = ["what-is-rahu-kaal", "what-is-choghadiya", "tara-bala-chandra-bala",
  "mean-node-vs-true-node", "what-is-gun-milan", "what-is-panchang",
  "ayanamsa-why-lahiri", "reading-north-indian-chart", "vimshottari-dasha-basics", "what-is-sade-sati"];
for (const g of GUIDES) {
  const f = `guides/${g}.html`;
  check(`guide ${g} exists`, exists(f));
  if (!exists(f)) continue;
  const h = read(f);
  // 2035 Phase C: count the guide's own <main> content, not the shared
  // shell (header/footer/bottom nav) — band unchanged.
  const mainHtml = (h.match(/<main id="main">([\s\S]*?)<\/main>/) || [])[1] || h;
  const wc = wordCount(mainHtml);
  check(`guide ${g} is 700-1000 words`, wc >= 700 && wc <= 1000, `${wc}`);
  let types = [];
  try { types = ldNodes(h).map((n) => n["@type"]); } catch { /* reported below */ }
  check(`guide ${g} has Article + FAQPage JSON-LD`,
    types.includes("Article") && types.includes("FAQPage"), types.join(","));
  check(`guide ${g} canonical is its extensionless URL`,
    canonicalOf(h) === `${SITE}/guides/${g}`, canonicalOf(h));
}
{
  const idx = read("guides/index.html");
  for (const g of GUIDES.slice(0, 6)) {
    check(`guides index lists ${g}`, idx.includes(`/guides/${g}.html`) || idx.includes(`/guides/${g}`));
  }
}

/* ---- 7. Sitemap membership + uniqueness ----------------------------- */
{
  /* SEO Round 2: the flat sitemap.xml is retired; membership and
     uniqueness are checked over the union of the family sitemaps
     named by sitemap-index.xml. */
  const idxXml = read("sitemap-index.xml");
  const childFiles = [...idxXml.matchAll(/<loc>[^<]*\/(sitemap-[a-z]+\.xml)<\/loc>/g)].map((x) => x[1]);
  const xml = childFiles.map((f) => read(f)).join("\n");
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((x) => x[1]);
  check("sitemap locs are unique across the family union", new Set(locs).size === locs.length,
    `${locs.length} locs, ${new Set(locs).size} unique`);
  for (const p of pages) check(`sitemap lists ${p.url}`, locs.includes(SITE + p.url));
  for (const g of GUIDES) check(`sitemap lists /guides/${g}`, locs.includes(`${SITE}/guides/${g}`));
  check("sitemap-daily.xml exists and lists the daily families",
    exists("sitemap-daily.xml") && read("sitemap-daily.xml").includes("/rahu-kaal-today/delhi/"));
  check("sitemap index lists sitemap-daily.xml",
    read("sitemap-index.xml").includes("sitemap-daily.xml"));
  const robots = read("robots.txt");
  check("robots.txt allows all and names the sitemap index",
    /User-agent: \*\s*\nAllow: \//.test(robots) && robots.includes("sitemap-index.xml"));
}

/* ---- 8. Internal links across all new pages ------------------------- */
{
  const files = [...pages.map((p) => p.file), ...GUIDES.map((g) => `guides/${g}.html`), "404.html"];
  const broken = [];
  for (const rel of files) {
    if (!exists(rel)) continue;
    const html = read(rel);
    const baseDir = path.posix.dirname(rel.split(path.sep).join("/"));
    for (const m of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
      let u = m[1];
      if (/^(https?:|mailto:|data:|javascript:)/.test(u) || u.startsWith("#")) continue;
      u = u.split("#")[0].split("?")[0];
      if (!u) continue;
      const target = u.startsWith("/")
        ? u.slice(1)
        : path.posix.normalize(path.posix.join(baseDir === "." ? "" : baseDir, u));
      if (!target || target === ".") continue;
      const cands = [target, target + ".html",
        target.replace(/\/?$/, "/index.html"), target + "/index.html"];
      if (!cands.some((c) => exists(c))) broken.push(`${rel} -> ${m[1]}`);
    }
  }
  check("zero broken internal links across new pages", broken.length === 0, broken.slice(0, 5).join("; "));
}

/* ---- 9. Engine cross-check on three sample cities ------------------- */
{
  const engine = await getEngine();
  const GEN = JSON.parse(read("api/v1/index.json")).generatedAt;
  const [gy, gm, gd] = GEN.split("-").map(Number);
  for (const slug of ["delhi", "hisar", "thiruvananthapuram"]) {
    const city = CITY40.find((c) => c.slug === slug);
    const full = computeDayFull(engine, city, gy, gm, gd);
    const rahu = read(`rahu-kaal-today/${slug}/index.html`);
    check(`${slug} rahu page matches engine (rahu/sunrise/sunset)`,
      rahu.includes(full.rahuKaal) && rahu.includes(full.sunrise) && rahu.includes(full.sunset));
    const pan = read(`panchang-today/${slug}/index.html`);
    check(`${slug} panchang page matches engine (tithi/nakshatra/sunrise/rahu)`,
      pan.includes(full.tithi) && pan.includes(full.nakshatra.name)
      && pan.includes(full.sunrise) && pan.includes(full.rahuKaal));
    const cho = read(`choghadiya-today/${slug}/index.html`);
    const first = full.choghadiyaDay[0];
    check(`${slug} choghadiya page matches engine (first segment)`,
      cho.includes(first.name) && cho.includes(first.start) && cho.includes(first.end));
  }
}

console.log(`verify-combined: ${pass} passed, ${fail} failed`);
if (failures.length) { console.log(failures.join("\n")); process.exit(1); }
