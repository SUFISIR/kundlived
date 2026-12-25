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
for (const file of htmlFiles) {
  const html = fs.readFileSync(file, "utf8");
  assert.doesNotMatch(html, /googletagmanager\.com\/gtag\/js/i,
    `Google Analytics must not load directly from HTML: ${path.relative(root, file)}`);
}
const home = fs.readFileSync(path.join(site, "index.html"), "utf8");
const privacy = fs.readFileSync(path.join(site, "privacy/index.html"), "utf8");
const app = fs.readFileSync(path.join(site, "js/app.js"), "utf8");
const consent = fs.readFileSync(path.join(site, "js/analytics-consent.js"), "utf8");
const readme = fs.readFileSync(path.join(root, "README.md"), "utf8");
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
console.log(`Consent and repository hygiene checks passed across ${htmlFiles.length} HTML pages.`);const directAnalyticsPages = htmlFiles
  .filter(file => fs.readFileSync(file, "utf8").includes("googletagmanager.com/gtag/js"))
  .map(file => path.relative(root, file));
assert.deepEqual(directAnalyticsPages, [], "Google Analytics must not load directly from HTML pages.");
const home = fs.readFileSync(path.join(site, "index.html"), "utf8");
const privacy = fs.readFileSync(path.join(site, "privacy/index.html"), "utf8");
const app = fs.readFileSync(path.join(site, "js/app.js"), "utf8");
const consent = fs.readFileSync(path.join(site, "js/analytics-consent.js"), "utf8");
const readme = fs.readFileSync(path.join(root, "README.md"), "utf8");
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
console.log(`Consent and repository hygiene checks passed across ${htmlFiles.length} HTML pages.`);
