#!/usr/bin/env node
/**
 * verify-shellfix.mjs — guards for the Dec 2026 dead-hamburger fix.
 *
 * Root cause being guarded: js/app.js and js/plainreading.js loaded
 * two small JSON data files with import attributes
 * (`with { type: "json" }`). Safari only learned that syntax in
 * 17.2; on anything older the WHOLE module graph fails to parse, so
 * the page renders but no wiring exists — dead hamburger, dead
 * place autocomplete, engine stuck at "Loading calculation engine…".
 * Chromium (the e2e engine) parses it fine, which is why the suite
 * was green while the owner's iPhone was dead.
 *
 * Checks:
 *  1. No import attributes / assertions remain anywhere in site/js.
 *  2. The replacement data modules deep-equal their .json sources.
 *  3. index.html's shell fallback is present and app.js stands it
 *     down via window.__kvShellLive.
 *  4. The approved privacy sentence appears exactly once on the
 *     homepage — in the .privacy-line under the form (owner order,
 *     inspection round: the sentence used to sit in BOTH #formStatus
 *     and .privacy-line). #formStatus is a live status region and
 *     ships empty; app.js fills it on demand. No page in the tree
 *     claims "zero tracking" / "Zero tracking".
 *  5. sw.js precaches the two data modules.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SITE = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
let pass = 0, fail = 0;
const failures = [];
const check = (name, ok, detail = "") => {
  if (ok) pass++;
  else { fail++; failures.push(detail ? `${name} — ${detail}` : name); }
};
const read = (rel) => fs.readFileSync(path.join(SITE, rel), "utf8");

/* 1 */
const jsFiles = [];
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (e.name.endsWith(".js")) jsFiles.push(p);
  }
})(path.join(SITE, "js"));
const hasAttrImport = (src) => src.split("\n").some((line) =>
  /^\s*import\b/.test(line) && /\b(with|assert)\s*\{\s*type\s*:/.test(line));
const attrOffenders = jsFiles.filter((f) => hasAttrImport(fs.readFileSync(f, "utf8")));
check("no JSON import attributes/assertions in site/js", attrOffenders.length === 0,
  attrOffenders.map((f) => path.relative(SITE, f)).join(", "));

/* 2 */
for (const [mod, json] of [["js/dasha-notes-data.js", "js/dasha-notes.json"], ["js/remedies-data.js", "js/remedies.json"]]) {
  const { default: data } = await import(path.join(SITE, mod));
  const src = JSON.parse(read(json));
  check(`${mod} deep-equals ${json}`, JSON.stringify(data) === JSON.stringify(src));
}

/* 3 */
const indexHtml = read("index.html");
check("index.html carries the classic-script shell fallback",
  indexHtml.includes("Shell fallback") && indexHtml.includes("__kvShellLive"));
check("app.js sets __kvShellLive when its wiring runs",
  read("js/app.js").includes("window.__kvShellLive = true"));

/* 4 */
check("approved privacy sentence appears exactly once on the homepage, in .privacy-line",
  (indexHtml.split("Your birth information stays on your device").length - 1) === 1 &&
  indexHtml.includes('class="privacy-line" data-i18n="privacy">Your birth information stays on your device. Saved profiles are stored locally in your browser.'));
check("#formStatus ships empty (live status region filled by JS on demand)",
  indexHtml.includes('id="formStatus" role="status"></p>'));
let zeroTracking = [];
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === "tests") continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (e.name.endsWith(".html") && /zero tracking/i.test(fs.readFileSync(p, "utf8"))) {
      zeroTracking.push(path.relative(SITE, p));
    }
  }
})(SITE);
check('no page claims "zero tracking"', zeroTracking.length === 0, zeroTracking.join(", "));

/* 5 */
const sw = read("sw.js");
check("sw.js precaches the data modules",
  sw.includes('"./js/dasha-notes-data.js"') && sw.includes('"./js/remedies-data.js"'));

/* 6. Sweep guards: the [hidden] attribute must always win over class
 * display rules (the stuck engine-status line, the always-visible
 * boundary alert and the premature matching row were one bug class),
 * and the two print actions carry their distinct names. */
check("theme CSS carries the global [hidden] guard",
  read("kundlived-theme.css").includes("[hidden] { display: none !important; }"));
check("print actions are named distinctly (Print chart / Print full report)",
  indexHtml.includes('data-i18n="bPrint">Print chart<') &&
  indexHtml.includes('data-i18n="bPrintReport">Print full report<') &&
  !indexHtml.includes("Print / Save PDF"));
check("drawer Export group holds only the four export actions",
  (() => {
    const start = indexHtml.indexOf('id="exportMenu"');
    const end = indexHtml.indexOf("</div>", indexHtml.indexOf('id="printReportBtn"'));
    const menu = indexHtml.slice(start, end);
    return menu.includes('id="copySummaryBtn"') && menu.includes('id="shareLinkBtn"')
      && menu.includes('id="printBtn"') && menu.includes('id="printReportBtn"')
      && !menu.includes('id="themeToggle"') && !menu.includes("tools-group");
  })());

/* 7. Audit round (Dec 2026): the fixes from the external ChatGPT +
 * Gemini audits, guarded so they cannot silently regress. */
const appJs = read("js/app.js");
check("cloud cross-check is opt-in: toggle exists in Advanced settings",
  indexHtml.includes('id="cloudCheckToggle"') && indexHtml.includes('data-i18n="cloudCheck"'));
check("cloud cross-check gate runs before any fetch of birth data",
  appJs.includes("if (!cloudCheckEnabled())") &&
  appJs.indexOf("if (!cloudCheckEnabled())") < appJs.indexOf('fetch(KUNDLI_API_URL'));
check("no page claims birth details are never sent/uploaded (opt-in makes it conditional)",
  // (The profiles note — "the list itself is never uploaded" — stays:
  // saved profiles genuinely never leave the device in EITHER mode;
  // the opt-in check sends only the chart being computed.)
  ![indexHtml, read("js/app.js")].some((t) =>
    (t.match(/[^.]*never (sent|uploaded|transmitted)[^.]*/gi) || [])
      .some((s) => !/list itself is never uploaded/i.test(s))));
check("tools-index [data-goto] links are bound inside the drawer, not the export menu",
  appJs.includes('drawer?.querySelectorAll("[data-goto]")') &&
  !appJs.includes('menu.querySelectorAll("[data-goto]")'));
check("shell fallback looks profilesModal up lazily (it is parsed after the script)",
  !indexHtml.includes('var modal = document.getElementById("profilesModal");') &&
  indexHtml.includes('return document.getElementById("profilesModal");'));
const headers = read("_headers");
check("_headers: /js/* and /css/* short SWR cache, never immutable (unhashed filenames; SW is network-first)",
  /\/js\/\*\s*\n\s*Cache-Control: public, max-age=3600, stale-while-revalidate=86400/.test(headers) &&
  /\/css\/\*\s*\n\s*Cache-Control: public, max-age=3600, stale-while-revalidate=86400/.test(headers) &&
  !/\/js\/\*\s*\n\s*Cache-Control: public, max-age=31536000, immutable/.test(headers));
check("_headers: security headers present on /*, widget embed framing preserved",
  headers.includes("X-Content-Type-Options: nosniff") &&
  headers.includes("Referrer-Policy: strict-origin-when-cross-origin") &&
  headers.includes("Permissions-Policy: geolocation=(), microphone=(), camera=()") &&
  headers.includes("X-Frame-Options: SAMEORIGIN") &&
  headers.includes("! X-Frame-Options") && headers.includes("frame-ancestors *") && headers.includes("Strict-Transport-Security"));
check("sw.js network-first fetch bypasses the HTTP cache",
  sw.includes('fetch(event.request, { cache: "no-cache" })'));

console.log(`verify-shellfix: ${pass} passed, ${fail} failed`);
if (failures.length) { console.log(failures.join("\n")); process.exit(1); }
