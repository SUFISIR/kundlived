import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve("..");
const site = path.join(root, "site");
const htmlFiles = [];
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (entry.isFile() && entry.name.endsWith(".html")) htmlFiles.push(full);
  }
}
walk(site);

// Analytics must never be requested directly by an HTML document.
const directAnalyticsPages = htmlFiles
  .filter(file => /<script\b[^>]*\bsrc=["'][^"']*googletagmanager\.com\/gtag\/js/i.test(fs.readFileSync(file, "utf8")))
  .map(file => path.relative(root, file));
assert.deepEqual(directAnalyticsPages, [], "Google Analytics must not load directly from HTML pages.");

const home = fs.readFileSync(path.join(site, "index.html"), "utf8");
const privacy = fs.readFileSync(path.join(site, "privacy/index.html"), "utf8");
const about = fs.readFileSync(path.join(site, "about/index.html"), "utf8");
const developers = fs.readFileSync(path.join(site, "developers/index.html"), "utf8");
const app = fs.readFileSync(path.join(site, "js/app.js"), "utf8");
const consent = fs.readFileSync(path.join(site, "js/analytics-consent.js"), "utf8");
const css = fs.readFileSync(path.join(site, "css/redesign.css"), "utf8");
const readme = fs.readFileSync(path.join(root, "README.md"), "utf8");
const engineHistory = fs.readFileSync(path.join(root, "docs/ENGINE-VERSION-HISTORY.md"), "utf8");

assert.match(home, /analytics-consent\.js/);
assert.match(privacy, /analytics-consent\.js/);
assert.match(consent, /kv-analytics-consent-v1/);
assert.match(consent, /choice==="accepted"/);
assert.match(consent, /choice==="rejected"/);
assert.match(consent, /consent","update".*analytics_storage:"granted"/);
assert.match(consent, /Allow analytics/);
assert.match(consent, /Reject analytics/);
assert.match(consent, /Cookie settings/);
assert.doesNotMatch(home, /id="shareWhats"[^>]*href="#"/);
assert.match(app, /Calculation engine ready · on this device/);
assert.doesNotMatch(app, /guides\/(?:accuracy|corrections)\.html/);
for (const url of [
  "https://github.com/SUFISIR/kundlived/blob/main/docs/LICENCE-NOTES.md",
  "https://github.com/SUFISIR/kundlived/tree/main/tools/gen-gazetteer",
  "https://github.com/SUFISIR/kundlived/blob/main/site/lib/swe3-3.2.0/NOTICE.md",
  "https://www.geonames.org/"
]) assert.ok(app.includes(url), `Missing linked source reference: ${url}`);
assert.doesNotMatch(readme, /~\/workspace\//);
assert.match(css, /#loadSampleBtn[\s\S]*?color:#fff !important/);
assert.match(about, /a:visited, footer a, \.card a, p a, li a/);
assert.match(developers, /a:visited, footer a, \.card a, p a, li a/);
assert.match(engineHistory, /Swiss Ephemeris 3\.02\.00/);
assert.match(engineHistory, /2\.10\.03 \/ DE431/);

for (const file of [
  "docs/README.md", "docs/LICENCE-NOTES.md", "DEPLOY.md",
  "docs/archive/FEATURES-ADDED.md", "docs/archive/FINAL-REPORT.md", "docs/archive/SEO-AUDIT.md",
  "docs/audits/gemini-review.md", "docs/design/redesign-reference.html",
  "qa/manual/browser-check.html"
]) assert.ok(fs.existsSync(path.join(root, file)), `Repository document missing: ${file}`);
for (const file of [
  "AUTO-UPDATE-LOG.md", "AUTO-UPDATE-REVIEW-QUEUE.md",
  "chatgpt-inspection-20261207.md", "gemini-inspection-20261207.md",
  "gemini-review.md", "redesign-reference.html", "browser-check.html"
]) assert.equal(fs.existsSync(path.join(root, file)), false, `Internal artifact remains at root: ${file}`);

console.log(`Consent and repository hygiene checks passed across ${htmlFiles.length} HTML pages.`);
