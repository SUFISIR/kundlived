#!/usr/bin/env node
/**
 * e2e-tabs.mjs — headless-Chromium end-to-end suite for the tabbed UI
 * upgrade, run over CDP against chrome-headless-shell (no dependencies
 * beyond Node >= 22 for the global WebSocket).
 *
 * Covers: the original end-to-end topics (form → golden chart in the
 * UI, advanced sections, matching in the UI, daily section, Hindi
 * toggle, Moon chart, SAV overlay, sensitivity slider, share hash,
 * 360px layout, zero page errors, module harness) PLUS the tabbed-UI
 * checks: 4 view tabs show/hide, 4 result sub-tabs toggle their
 * sections, print media reveals hidden sections, the #chart= share
 * hash survives tab navigation and still auto-loads after a reload,
 * generation from another view switches to Calculator, and the mobile
 * hero is above the fold at 360px.
 *
 * Usage: node tests/e2e-tabs.mjs [--probe]
 */
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";

const PROBE = process.argv.includes("--probe");
const SITE = new URL("..", import.meta.url).pathname;
const MIME = {
  ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript",
  ".css": "text/css", ".json": "application/json", ".wasm": "application/wasm",
  ".data": "application/octet-stream", ".png": "image/png", ".svg": "image/svg+xml",
  ".webmanifest": "application/manifest+json", ".md": "text/plain",
};
const server = createServer(async (req, res) => {
  try {
    let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
    if (p === "/") p = "/index.html";
    // SEO foundation: the module harness page lives OUTSIDE the
    // deployed tree (qa/manual/browser-check.html) so it is never
    // published; it is served here under its old URL so its relative
    // module imports (../js/...) resolve exactly as before.
    if (p === "/tests/browser-check.html") {
      const body = await readFile(new URL("../../qa/manual/browser-check.html", import.meta.url));
      res.writeHead(200, { "Content-Type": "text/html" });
      return res.end(body);
    }
    // Extensionless routes (the production URL scheme): /x serves
    // x/index.html, mirroring Cloudflare Pages.
    if (!extname(p)) p = p.replace(/\/?$/, "/index.html");
    const file = normalize(join(SITE, p));
    if (!file.startsWith(normalize(SITE))) { res.writeHead(403); return res.end(); }
    const body = await readFile(file);
    res.writeHead(200, { "Content-Type": MIME[extname(file)] || "application/octet-stream" });
    res.end(body);
  } catch { res.writeHead(404); res.end("nf"); }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}`;

const CHROME = `${process.env.HOME}/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell`;
const proc = spawn(CHROME, [
  "--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage", "--remote-debugging-port=9334",
  "--user-data-dir=/tmp/kv-e2e-profile", "about:blank",
], { stdio: ["ignore", "ignore", "pipe"] });
let chromeErr = "";
proc.stderr.on("data", (d) => { chromeErr = (chromeErr + d).slice(-2000); });

async function wsUrl() {
  for (let i = 0; i < 60; i++) {
    try {
      const j = await (await fetch("http://127.0.0.1:9334/json/list")).json();
      const p = j.find((t) => t.type === "page");
      if (p) return p.webSocketDebuggerUrl;
    } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error("DevTools endpoint never came up. Chrome stderr: " + chromeErr);
}
const ws = new WebSocket(await wsUrl());
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let seq = 0;
const pending = new Map();
const exceptions = [];
ws.onmessage = (m) => {
  const msg = JSON.parse(m.data);
  if (msg.id && pending.has(msg.id)) {
    const { res, rej } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) rej(new Error(msg.error.message)); else res(msg.result);
  } else if (msg.method === "Runtime.exceptionThrown") {
    const d = msg.params.exceptionDetails;
    exceptions.push(d.exception?.description || d.text || "exception");
  }
};
const send = (method, params = {}) => new Promise((res, rej) => {
  const i = ++seq;
  pending.set(i, { res, rej });
  ws.send(JSON.stringify({ id: i, method, params }));
});
await send("Runtime.enable");
await send("Page.enable");

const ev = async (expr) => {
  const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(`eval failed: ${expr} :: ${r.exceptionDetails.exception?.description || r.exceptionDetails.text}`);
  return r.result.value;
};
const waitFor = async (expr, timeout = 45000, label = "") => {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    try { if (await ev(`!!(${expr})`)) return; } catch { /* page mid-navigation */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`waitFor timeout (${label || expr})`);
};
const nav = async (url) => {
  await send("Page.navigate", { url });
  await waitFor("document.readyState !== 'loading'", 20000, "readyState");
  // Combined round (lazy engine): the ephemeris now boots on the
  // visitor's FIRST interaction instead of on load/idle, so the
  // harness performs that first touch — a pointerdown on the window,
  // exactly what a tap anywhere on the page produces — before any
  // wait that depends on the engine. No assertion changed.
  await ev("window.dispatchEvent(new PointerEvent('pointerdown'))").catch(() => {});
  // The readyState wait above can be satisfied by the OUTGOING
  // document in the instant before a same-origin navigation commits
  // (the new document is served from the service-worker cache), in
  // which case the first synthetic tap lands on a document that is
  // about to be discarded and the new page never sees an interaction.
  // A real user's tap cannot be lost that way, so the harness taps
  // once more after a beat: on the new document it is the first
  // touch; on a same-document navigation it is a no-op (the boot
  // listeners are once-only and initDaily is guarded).
  await new Promise((r) => setTimeout(r, 400));
  await ev("window.dispatchEvent(new PointerEvent('pointerdown'))").catch(() => {});
};
const vis = (sel) => ev(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return "missing"; const cs = getComputedStyle(el); return cs.display !== "none" && cs.visibility !== "hidden" && el.getClientRects().length > 0; })()`);
const click = (sel) => ev(`document.querySelector(${JSON.stringify(sel)}).click()`);
const appReady = () => waitFor("document.querySelectorAll('#gocharTable tr').length > 0", 45000, "app init (daily render)");
const setLens = (v) => ev(`(() => { const s = document.getElementById('systemSelect'); s.value = '${v}'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);

let pass = 0, fail = 0;
const out = [];
const log = (name, ok, detail = "") => { out.push(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`); ok ? pass++ : fail++; };

try {
  // ---------- A. Desktop: view tabs ----------
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  await nav(base + "/");
  await appReady();
  log("default view: Calculator active", await ev(`document.querySelector('[data-view="calculator"]').getAttribute('aria-selected') === 'true'`));
  log("default view: #top visible, #result in DOM", (await vis("#top")) === true && (await ev(`!!document.getElementById('result')`)));
  log("default view: Matching/Daily/Method hidden but in DOM",
    (await vis("#matching")) === false && (await vis("#daily")) === false && (await vis("#method")) === false &&
    (await ev(`!!(document.getElementById('matching') && document.getElementById('daily') && document.getElementById('method'))`)));
  // Review round 2: Daily auto-runs for today once the engine boots
  // (item 2 — renderDaily() at init; since the Combined round the
  // boot trigger is the first interaction, which nav() simulates;
  // these checks prove the render itself is unchanged), the
  // Sankranti heading carries a real year (item 3), and the
  // Astrocartography view shows its empty state before any chart
  // exists (item 6).
  await waitFor("document.querySelectorAll('#rashifalGrid > div').length === 12 && !document.getElementById('sankrantiHead').hidden", 30000, "daily auto-run complete");
  log("Daily auto-ran after first touch: panchanga + hora-now filled",
    (await ev(`document.getElementById('dailyPanchangaBlock').textContent.trim().length`)) > 40 &&
    (await ev(`document.getElementById('dailyHoraNow').textContent.trim().length`)) > 3);
  log("Daily auto-ran after first touch: 12 rashifal cards", (await ev(`document.querySelectorAll('#rashifalGrid > div').length`)) === 12);
  // Phase B: festival calendar renders for the Daily place/year;
  // the rashifal period switch renders 12 weekly cards; the baby-name
  // finder filters by pada syllable.
  await waitFor("document.querySelectorAll('#festList .fest-entry').length >= 3", 30000, "festival list rendered");
  log("Phase B: festival calendar lists entries for the month",
    (await ev(`document.querySelectorAll('#festList .fest-entry').length`)) >= 3 &&
    (await ev(`document.querySelectorAll('#festGrid .fest-cell').length`)) >= 28);
  log("Phase B: festival entries print their tithi rule",
    (await ev(`document.querySelector('#festList .fest-entry').textContent`)).includes("Rule:"));
  await click("#rfBtnWeekly");
  await waitFor("document.querySelectorAll('#rashifalPeriod .rashifal-card').length === 12", 30000, "weekly rashifal rendered");
  log("Phase B: weekly rashifal renders 12 cards with distinct text",
    (await ev(`new Set([...document.querySelectorAll('#rashifalPeriod .rashifal-card p:last-child')].map(e => e.textContent)).size`)) === 12);
  await click("#rfBtnDaily");
  log("Phase B: back to Daily rashifal grid", (await ev(`document.getElementById('rashifalGrid').style.display`)) !== "none");
  await click('[data-view="method"]');
  await ev(`document.getElementById('nameSylSel').value = 'Chu'; document.getElementById('nameSylSel').dispatchEvent(new Event('change'))`);
  log("Phase B: name finder filters by syllable (Chu → names exist)",
    (await ev(`document.querySelectorAll('#namesResults tbody tr').length`)) >= 1 &&
    (await ev(`document.querySelector('#namesResults tbody tr td').textContent`)).length > 0);
  await ev(`document.getElementById('nameSylSel').value = 'Nga'; document.getElementById('nameSylSel').dispatchEvent(new Event('change'))`);
  log("Phase B: syllable with no names says so honestly",
    (await ev(`document.querySelector('#namesResults').textContent`)).includes("No name in the starter collection"));
  await click('[data-view="daily"]');
  log("Sankranti heading visible with a 4-digit year (no dangling dash)",
    await ev(`!document.getElementById('sankrantiHead').hidden && /^\\d{4}$/.test(document.getElementById('sankrantiYear').textContent.trim())`));
  await click('[data-view="astro"]');
  log("astro view before any chart: empty state shown, map panel hidden",
    await ev(`!document.getElementById('astroEmpty').hidden && document.getElementById('astroPanel').hidden`));
  await click("#astroGoBtn");
  log("astro empty-state button jumps back to Kundli", (await vis("#top")) === true);
  // Addition 5: footer cleanup — no dev text, no raw repo URL, the
  // source link deep-links into the Licences accordion item.
  log("footer: no 'design v2+v3' text, no raw repo URL, AGPL notice intact",
    !(await ev(`document.body.textContent`)).includes("design v2+v3") &&
    !(await ev(`document.querySelector('.site-footer').textContent`)).includes("github.com/SUFISIR") &&
    (await ev(`document.querySelector('.site-footer').textContent`)).includes("AGPL-3.0") &&
    (await ev(`document.getElementById('footerSourceLink').getAttribute('href')`)) === "#sec-licences" &&
    (await ev(`[...document.querySelectorAll('.site-footer a')].some((a) => a.textContent.trim() === 'Source code' && a.href === 'https://github.com/SUFISIR/kundlived')`)) === true);
  await click("#footerSourceLink");
  await waitFor(`document.getElementById('sec-licences').classList.contains('open')`, 5000, "footer deep link");
  log("footer: 'Licences & Source' link opens Method + licences item",
    (await vis("#method")) === true);
  await click('[data-view="calculator"]');
  await click('[data-view="matching"]');
  log("tab Matching: section shows, hero hides, hash = #matching",
    (await vis("#matching")) === true && (await vis("#top")) === false && (await ev("location.hash")) === "#matching");
  await click('[data-view="daily"]');
  log("tab Daily: section shows, Matching hides", (await vis("#daily")) === true && (await vis("#matching")) === false);
  await click('[data-view="method"]');
  log("tab Method: section shows, Daily hides", (await vis("#method")) === true && (await vis("#daily")) === false);
  await ev(`document.getElementById('dailyForm').requestSubmit()`); await waitFor(`document.querySelectorAll('#grahanBlock tr').length >= 6`, 20000, "grahan rows"); log("grahan finder renders", true);
  log("prasna note shown", await ev(`document.querySelector('#prasnaBlock').textContent.includes('no automatic judgement')`));
  await click('[data-view="calculator"]');
  log("tab Calculator: hero back, others hidden", (await vis("#top")) === true && (await vis("#method")) === false);
  await ev(`location.hash = "#daily"`);
  await waitFor(`document.querySelector('[data-view="daily"]').getAttribute('aria-selected') === 'true'`, 5000, "hashchange routing");
  log("hashchange #daily routes to Daily view", (await vis("#daily")) === true);
  await click('[data-view="calculator"]');

  // deep-link load: /#matching opens on Matching
  await nav(base + "/#matching");
  await appReady();
  log("load /#matching opens Matching view", (await vis("#matching")) === true && (await vis("#top")) === false);
  await nav(base + "/");
  await appReady();

  // ---------- B. Generate golden chart + result sub-tabs ----------
  // Review round 2, item 5: the place field starts EMPTY — nobody can
  // silently generate a Hisar chart; the demo comes from Load sample.
  log("place field starts empty (no silent Hisar chart)",
    await ev(`document.getElementById('placeInput').value === '' && document.getElementById('latInput').value === '' && document.getElementById('lonInput').value === ''`));
  await ev(`document.getElementById('kundliForm').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))`);
  await new Promise((r) => setTimeout(r, 800));
  log("submitting with no place prompts for one and renders no chart",
    await ev(`!document.getElementById('result').classList.contains('on') && document.getElementById('formStatus').textContent.includes('pick a birth place')`));
  await click("#loadSampleBtn");
  await waitFor("document.getElementById('result').classList.contains('on') && document.querySelectorAll('#grahaRows tr').length >= 10", 60000, "chart render");
  log("Load sample → golden chart renders in UI", true);
  log("UI Moon is Virgo (golden)", (await ev(`document.getElementById('statMoon').textContent`)).includes("Virgo"));
  // Audit round: the cloud cross-check is opt-in and OFF by default —
  // the toggle is unchecked and the audit note states nothing was sent.
  log("audit round: cloud cross-check OFF by default (toggle unchecked, audit note says so)",
    (await ev(`document.getElementById('cloudCheckToggle').checked`)) === false &&
    (await ev(`document.getElementById('auditNote').textContent`)).includes("Cloud cross-check is OFF"));
  // Phase 0.1: the Chart Receipt prints the verified engine facts.
  log("chart receipt: engine version, DE441 basis, tz + JD lines",
    (await ev(`document.getElementById('rcEngine').textContent`)).includes("Swiss Ephemeris 3.02.00 (swe3wasm 3.2.0)") &&
    (await ev(`document.getElementById('rcBasis').textContent`)).includes("DE441") &&
    (await ev(`document.getElementById('rcTz').textContent`)).includes("Manual offset") &&
    (await ev(`document.getElementById('rcJd').textContent`)).startsWith("2450232.97"));
  log("print footer carries the receipt line",
    (await ev(`document.getElementById('printFooter').textContent`)).includes("Swiss Ephemeris 3.02.00 (DE441)"));
  // Phase L (Option A): summary rail mirrors the chart's key facts.
  log("summary rail: Lagna Libra, Moon Virgo, running dasha Jupiter",
    (await ev(`document.getElementById('railLagna').textContent`)).includes("Libra") &&
    (await ev(`document.getElementById('railMoon').textContent`)).includes("Virgo") &&
    (await ev(`document.getElementById('railMD').textContent`)).includes("Jupiter"));
  // Phase L: grouped tools menu opens with its five groups.
  // Drawer restructure (Dec 2026): the Export group now holds ONLY
  // the four export actions; the five tools groups live in their own
  // tools-index block below Theme/Guides.
  await click("#exportBtn");
  log("export menu: exactly the 4 export actions; the 5 tool groups live in the drawer tools index",
    (await ev(`document.querySelectorAll('#exportMenu .tools-group').length`)) === 0 &&
    (await ev(`['copySummaryBtn', 'shareLinkBtn', 'printBtn', 'printReportBtn'].every((id) => !!document.getElementById(id).closest('#exportMenu'))`)) &&
    (await ev(`document.querySelectorAll('.tools-index .tools-group').length`)) === 5 &&
    (await ev(`document.querySelector('.tools-index a[href="guides/accuracy"]') !== null`)) &&
    (await ev(`document.querySelector('.tools-index a[href="guides/corrections"]') !== null`)));
  await click("#exportBtn");
  // Audit round: the tools-index deep links must actually work (they
  // were bound to #exportMenu, which contains none of them, so they
  // only changed the hash and left the drawer open). Clicking one now
  // closes the drawer, switches the view and lands on the target.
  await click('.tools-index a[data-goto="daily:rashifalPanel"]');
  log("tools-index deep link: closes the drawer, switches to Daily, lands on the rashifal panel",
    (await ev(`document.getElementById('siteDrawer').hidden`)) === true &&
    (await vis("#daily")) === true &&
    (await ev(`document.getElementById('rashifalPanel').getClientRects().length > 0`)) === true);
  await click("#drawerBtn");
  await click('.tools-index a[data-goto="method:sec-benchmark"]');
  log("tools-index deep link: a Method section link opens its accordion section and closes the drawer",
    (await ev(`document.getElementById('siteDrawer').hidden`)) === true &&
    (await vis("#method")) === true &&
    (await ev(`document.getElementById('sec-benchmark').classList.contains('open')`)) === true);
  // Restore the accordion default the later Method tests expect:
  // sec-benchmark closed again (sec-calculation was never closed).
  await ev(`(() => { const s = document.getElementById('sec-benchmark'); s.classList.remove('open'); s.querySelector('.acc-trigger')?.setAttribute('aria-expanded', 'false'); })()`);
  await click("#drawerBtn");
  await click('#siteDrawer [data-view="calculator"]');
  // Phase L3: My Sky Today pod is populated for the active chart.
  log("My Sky Today: dasha + panchanga + Sade Sati summary for the sample chart",
    (await ev(`document.getElementById('mySkySummary').textContent`)).includes("My Sky Today") &&
    (await ev(`document.getElementById('mySkySummary').textContent`)).includes("Jupiter") &&
    (await ev(`document.getElementById('mySkySummary').textContent`)).includes("Sade Sati"));
  // Review round 2, item 13: per-planet insight cards.
  log("planet cards: 10 cards (Lagna + 9 grahas), Mars + Jupiter show Own sign",
    (await ev(`document.querySelectorAll('#planetCards .planet-card').length`)) === 10 &&
    await ev(`['Mars', 'Jupiter'].every((n) => { const c = [...document.querySelectorAll('#planetCards .planet-card')].find((x) => x.querySelector('h4').textContent === n); return c && c.textContent.includes('Own sign'); })`));
  // Addition 7: plain-language reading in the Core tab.
  log("plain reading: 8 blocks naming the sample chart's own facts",
    (await ev(`document.querySelectorAll('#plainBlocks .plain-block').length`)) === 8 &&
    (await ev(`document.getElementById('plainBlocks').textContent`)).includes("Virgo") &&
    (await ev(`document.getElementById('plainBlocks').textContent`)).includes("Why does it say this?"));
  await click("#langToggle");
  log("plain reading: Hindi toggle re-renders it in Devanagari",
    (await ev(`document.getElementById('plainBlocks').textContent`)).includes("कन्या") &&
    (await ev(`document.getElementById('plainBlocks').textContent`)).includes("यह क्यों कहता है?"));
  await click("#langToggle");
  // Addition 8: the other three hissas of the Three Lenses reading.
  log("three lenses: Lal Kitab + Numerology + Sangam render for the sample chart",
    (await ev(`document.querySelectorAll('#lkBlocks .plain-block').length`)) >= 7 &&
    (await ev(`document.getElementById('lkBlocks').textContent`)).includes("NOT classical") &&
    (await ev(`document.querySelectorAll('#loShuGrid td').length`)) === 9 &&
    (await ev(`document.querySelectorAll('#sangamBlocks .sangam-card').length`)) >= 4 &&
    (await ev(`document.getElementById('sangamBlocks').textContent`)).includes("Mercury"));
  // Review round 2, item 14: current dasha carries a signification note.
  log("dasha timeline: current MD block has a computed signification note",
    (await ev(`document.querySelector('details.md-current .md-note')?.textContent || ''`)).includes("rules house"));
  // Collapsible reading cards (owner order): Three Lenses blocks,
  // Sangam cards and planet cards collapse to their title rows.
  log("reading cards: first Plain Words block open by default, the other 7 collapsed",
    await ev(`(() => { const items = [...document.querySelectorAll('#plainBlocks .rc-item')]; return items.length === 8 && items[0].classList.contains('open') && items[0].querySelector('.rc-trigger').getAttribute('aria-expanded') === 'true' && items.slice(1).every((i) => !i.classList.contains('open') && i.querySelector('.rc-trigger').getAttribute('aria-expanded') === 'false'); })()`));
  log("reading cards: open block shows its body + Why box; collapsed bodies are ~0 height",
    await ev(`(() => { const items = [...document.querySelectorAll('#plainBlocks .rc-item')]; const h = (i) => i.querySelector('.rc-body').getBoundingClientRect().height; return h(items[0]) > 30 && items.slice(1).every((i) => h(i) < 2) && items[0].querySelector('.plain-why').getBoundingClientRect().height > 10; })()`));
  log("reading cards: Lal Kitab + Numerology blocks all collapsed by default",
    await ev(`[...document.querySelectorAll('#lkBlocks .rc-item, #numBlocks .rc-item')].length >= 10 && [...document.querySelectorAll('#lkBlocks .rc-item, #numBlocks .rc-item')].every((i) => !i.classList.contains('open') && i.querySelector('.rc-body').getBoundingClientRect().height < 2)`));
  log("reading cards: Sangam card set unchanged (same titles incl. Mercury), all collapsed",
    await ev(`(() => { const t = [...document.querySelectorAll('#sangamBlocks .sangam-card .rc-trigger')].map((b) => b.textContent); return t.length >= 4 && t.some((x) => x.includes('Mercury — where the lenses agree')) && t.some((x) => x.includes('Missing number 8')) && [...document.querySelectorAll('#sangamBlocks .rc-item')].every((i) => !i.classList.contains('open') && i.querySelector('.rc-body').getBoundingClientRect().height < 2); })()`));
  log("reading cards: planet cards all collapsed to their title rows",
    await ev(`[...document.querySelectorAll('#planetCards .rc-item')].length === 10 && [...document.querySelectorAll('#planetCards .rc-item')].every((i) => !i.classList.contains('open') && i.querySelector('.rc-body').getBoundingClientRect().height < 2)`));
  await ev(`document.querySelectorAll('#plainBlocks .rc-item')[1].querySelector('.rc-trigger').click()`);
  await new Promise((r) => setTimeout(r, 500));
  log("reading cards: tap expands a block (paragraph + Why box visible)",
    await ev(`(() => { const i = document.querySelectorAll('#plainBlocks .rc-item')[1]; return i.classList.contains('open') && i.querySelector('.rc-trigger').getAttribute('aria-expanded') === 'true' && i.querySelector('.rc-body').getBoundingClientRect().height > 30 && i.querySelector('.plain-why').getBoundingClientRect().height > 10; })()`));
  await ev(`document.querySelectorAll('#plainBlocks .rc-item')[1].querySelector('.rc-trigger').click()`);
  await new Promise((r) => setTimeout(r, 500));
  log("reading cards: second tap collapses it again",
    await ev(`(() => { const i = document.querySelectorAll('#plainBlocks .rc-item')[1]; return !i.classList.contains('open') && i.querySelector('.rc-trigger').getAttribute('aria-expanded') === 'false' && i.querySelector('.rc-body').getBoundingClientRect().height < 2; })()`));
  await ev(`document.querySelector('#sangamBlocks .rc-item .rc-trigger').click()`);
  await ev(`document.querySelector('#planetCards .rc-item .rc-trigger').click()`);
  await new Promise((r) => setTimeout(r, 500));
  log("reading cards: toggles are independent (Sangam card + planet card + first block open together)",
    await ev(`document.querySelector('#sangamBlocks .rc-item').classList.contains('open') && document.querySelector('#planetCards .rc-item').classList.contains('open') && document.querySelector('#plainBlocks .rc-item').classList.contains('open') && document.querySelector('#sangamBlocks .rc-item .plain-why').getBoundingClientRect().height > 10`));
  await click("#langToggle");
  log("reading cards: Hindi toggle renders card titles in Devanagari",
    await ev(`document.querySelector('#plainBlocks .rc-item .rc-trigger').textContent.includes('राशि') && document.querySelector('#sangamBlocks .rc-item .rc-trigger').textContent.includes('जहाँ सब एक हैं')`));
  await click("#langToggle");
  await send("Emulation.setEmulatedMedia", { media: "print" });
  await new Promise((r) => setTimeout(r, 500));
  log("reading cards: print forces every card body fully open",
    await ev(`(() => { const hs = [...document.querySelectorAll('#plainBlocks .rc-body, #lkBlocks .rc-body, #numBlocks .rc-body, #sangamBlocks .rc-body, #planetCards .rc-body')].map((b) => b.getBoundingClientRect().height); return hs.length >= 30 && hs.every((h) => h > 10); })()`));
  await send("Emulation.setEmulatedMedia", { media: "" });
  // Review round 2, item 4: the hero ayanamsa badge follows the picker.
  await ev(`(() => { const s = document.getElementById('ayanamsaSelect'); s.value = 'kp'; s.dispatchEvent(new Event('change', { bubbles: true })); document.getElementById('kundliForm').requestSubmit(); })()`);
  await waitFor(`document.getElementById('colAyanamsa').textContent.includes('KP')`, 60000, "KP ayanamsa render");
  log("ayanamsa badge updates to KP (hero caption + chart column)",
    (await ev(`document.getElementById('orreryCaption').textContent`)).includes("KP") &&
    (await ev(`document.getElementById('colAyanamsa').textContent`)).includes("KP"));
  await ev(`(() => { const s = document.getElementById('ayanamsaSelect'); s.value = 'lahiri'; s.dispatchEvent(new Event('change', { bubbles: true })); document.getElementById('kundliForm').requestSubmit(); })()`);
  await waitFor(`document.getElementById('colAyanamsa').textContent.includes('Lahiri')`, 60000, "Lahiri restore");
  log("ayanamsa restored to Lahiri for the remaining checks", true);
  log("Overview sub-tab default: strip+workspace visible, advanced hidden",
    (await vis("#result .panchang-strip")) === true && (await vis("#result .workspace-grid")) === true && (await vis("#advancedSection")) === false);
  await click('[data-rtab="yogas"]');
  log("sub-tab Yogas & Strengths: advanced + dosha group show together, workspace hides",
    (await vis("#advancedSection")) === true && (await vis("#result .workspace-grid")) === false &&
    (await vis("#doshaSection")) === true && (await vis("#sadesatiSection")) === true &&
    (await vis("#remediesSection")) === true && (await vis("#babySection")) === true);
  await setLens("kp");
  await ev(`document.getElementById('btrBtn').click()`);
  await waitFor(`document.querySelectorAll('#btrBlock tbody tr').length >= 3`, 30000, "btr transitions");
  log("BTR helper: boundary transitions listed for the golden chart",
    (await ev(`document.querySelectorAll('#btrBlock tbody tr').length`)) >= 3 &&
    (await ev(`document.getElementById('btrBlock').textContent`)).includes("D9 Lagna"));
  log("Tradition Lens KP: sensitivity+kp+compare show, dosha hides",
    (await vis("#sensitivitySection")) === true && (await vis("#kpSection")) === true &&
    (await vis("#compareSection")) === true && (await vis("#doshaSection")) === false);
  await setLens("classical");
  await click('[data-rtab="overview"]');
  log("sub-tab Overview again: workspace shows, KP hides",
    (await vis("#result .workspace-grid")) === true && (await vis("#kpSection")) === false);

  // Moon chart + SAV overlay + sensitivity slider (original E2E topics)
  await click('[data-div="MOON"]');
  await waitFor("document.querySelector('#chartHolder svg')", 10000, "moon chart svg");
  log("Moon chart renders", true);
  await click("#savOn");
  await waitFor("document.querySelector('#chartHolder svg')", 10000, "sav overlay svg");
  log("SAV bindus overlay renders", true);
  await setLens("kp");
  await ev(`(() => { const s = document.getElementById('sensSlider'); s.value = "10"; s.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await waitFor(`document.getElementById('sensSliderLabel').textContent.includes('+10')`, 5000, "slider label");
  log("sensitivity slider reacts (+10 min label)", true);
  await setLens("classical");
  await click('[data-rtab="overview"]');

  // generation while another view is active → switches to Calculator + Core
  await click('[data-view="matching"]');
  await ev(`document.getElementById('kundliForm').requestSubmit()`);
  await waitFor("document.getElementById('result').classList.contains('on')", 60000, "re-render");
  log("generate from Matching view switches to Calculator + Overview sub-tab",
    (await vis("#top")) === true && (await vis("#matching")) === false &&
    (await vis("#result .workspace-grid")) === true && (await vis("#advancedSection")) === false);

  // ---------- B2. Stage A: profile pill sync + Daily panels + Math&Source ----------
  log("profile pill visible after generation with place text",
    (await vis("#profilePill")) === true &&
    (await ev(`document.getElementById('profilePillText').textContent`)).includes("Hisar"));
  log("profile pill syncs Compatibility Partner A form (= active profile)",
    (await ev(`document.getElementById('g-date').value`)) === "1996-05-29" &&
    (await ev(`document.getElementById('g-time').value`)) === "16:59" &&
    (await ev(`document.getElementById('g-lat').value`)) === "29.1492");
  log("profile pill syncs Daily Bala birth star/sign selects",
    (await ev(`document.getElementById('tbBirthNak').options.length`)) === 27 &&
    (await ev(`document.getElementById('tbBirthSign').options.length`)) === 12);
  await click('[data-rtab="yogas"]');
  log("Prastara table renders 9 rows (8 contributors + BAV total); pinda table 8 rows (Sun..Saturn + Lagna)",
    (await ev(`document.querySelectorAll('#prastaraTable tbody tr').length`)) === 9 &&
    (await ev(`document.querySelectorAll('#pindaTable tbody tr').length`)) === 8);
  log("Stage B: varga explorer renders chart + 10-row table; chalit table renders",
    (await ev(`document.querySelectorAll('#vargaPicker option').length`)) === 20 &&
    (await ev(`document.querySelector('#vargaChartHolder svg') !== null`)) === true &&
    (await ev(`document.querySelectorAll('#vargaFullTable tbody tr').length`)) === 10 &&
    (await ev(`document.querySelectorAll('#chalitTable tbody tr').length`)) === 10);
  await ev(`(() => { const s = document.getElementById('vargaPicker'); s.value = '24'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  log("Stage B: varga picker switches to D24",
    (await ev(`document.querySelector('#vargaFullTable thead').textContent`)).includes("D24"));
  await setLens("bnn");
  log("Stage C: BNN lens shows BNN section, hides Midpoints (system filter)",
    (await vis("#bnnSection")) === true && (await vis("#midpointsSection")) === false &&
    (await ev(`document.querySelectorAll('#bnnTrinal tbody tr').length`)) === 9);
  await setLens("lalkitab");
  log("Stage C: Lal Kitab lens shows the provenance banner",
    (await ev(`document.getElementById('lkBanner').hidden`)) === false);
  log("Stage H: Lal Kitab section renders (9 rows, rin 6, cycle 27)",
    (await vis("#lalkitabSection")) === true &&
    (await ev(`document.querySelectorAll('#lkTable tbody tr').length`)) === 9 &&
    (await ev(`document.querySelectorAll('#lkRinTable tbody tr').length`)) === 6 &&
    (await ev(`document.querySelectorAll('#lkCycleTable tbody tr').length`)) === 27 &&
    (await ev(`document.querySelector('#lkChartHolder svg') !== null`)) === true);
  await setLens("kp");
  log("Stage E: KP lens shows KP-deep (RP 7 rows, significators 12, interlinks 12)",
    (await vis("#kpSection")) === true &&
    (await ev(`document.querySelectorAll('#rpTable tbody tr').length`)) === 7 &&
    (await ev(`document.querySelectorAll('#sigTable tbody tr').length`)) === 12 &&
    (await ev(`document.querySelectorAll('#interlinkTable tbody tr').length`)) === 12);
  await setLens("classical");
  await click('[data-rtab="dasha"]');
  log("Stage D: dasha pack tables render (Yogini 24 / Chara 12 / Argala 12)",
    (await ev(`document.querySelectorAll('#yoginiTable tbody tr').length`)) === 24 &&
    (await ev(`document.querySelectorAll('#charaTable tbody tr').length`)) === 12 &&
    (await ev(`document.querySelectorAll('#kalachakraTable tbody tr').length`)) === 9 &&
    (await ev(`document.querySelectorAll('#argalaTable tbody tr').length`)) === 12 &&
    (await ev(`document.getElementById('jaiminiLine').textContent`)).includes("Upapada"));
  await click('[data-rtab="yogas"]');
  log("Stage D: bhanga audit lists Kemadruma/Neecha conditions",
    (await ev(`document.getElementById('bhangaBlock').textContent`)).includes("Kemadruma"));
  await click('[data-rtab="dasha"]');
  log("Stage F: varshaphal renders (return line, annual chart, mudda 12 rows, varshesha)",
    (await ev(`document.getElementById('varshaReturnLine').textContent`)).includes("Solar return") &&
    (await ev(`document.querySelector('#varshaChartHolder svg') !== null`)) === true &&
    (await ev(`document.querySelectorAll('#muddaTable tbody tr').length`)) === 12 &&
    (await ev(`document.getElementById('varsheshaBlock').textContent`)).includes("Varshesha"));
  log("Stage G: deep section renders sahams + special lagnas + avasthas",
    (await ev(`document.querySelectorAll('#sahamTable tbody tr').length`)) >= 20 &&
    (await ev(`document.querySelectorAll('#specialLagnaTable tbody tr').length`)) === 9 &&
    (await ev(`document.querySelectorAll('#avasthaTable tbody tr').length`)) === 7);
  log("Stage I: life weather renders 36 rows + curve",
    (await ev(`document.querySelectorAll('#lwTable tbody tr').length`)) === 36 &&
    (await ev(`document.querySelector('#lwChart svg polyline') !== null`)) === true);
  await click('[data-view="astro"]');
  log("Stage I: astrocartography view shows map with lines + profile text",
    (await vis("#astro")) === true &&
    (await ev(`document.querySelectorAll('#acgMap svg line, #acgMap svg path').length`)) > 20 &&
    (await ev(`document.getElementById('astroProfileText').textContent`)).includes("29/5/1996"));
  // Batch 3: clickable astrocartography — gazetteer city + map tap.
  await ev(`(() => { const s = document.getElementById('acgCityPick'); const o = [...s.options].find((x) => x.text.startsWith('Ranchi')); s.value = o.value; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await waitFor("document.getElementById('acgNearby').textContent.includes('Mercury DSC')", 20000, "acg nearby Ranchi");
  log("batch 3: picking Ranchi lists its lines within 300 km (Mercury DSC + Mars DSC with distances)",
    (await ev(`document.getElementById('acgNearby').textContent`)).includes("Mars DSC") &&
    (await ev(`document.getElementById('acgNearby').textContent`)).includes("km"));
  log("batch 3: nearby readout keeps the no-lucky-place line",
    (await ev(`document.getElementById('acgNearby').textContent`)).includes("no claim that any place is lucky"));
  await ev(`(() => { const s = document.getElementById('acgSvg'); const r = s.getBoundingClientRect(); const x = r.left + r.width * 0.3, y = r.top + r.height * 0.4; s.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: x, clientY: y })); s.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: x, clientY: y })); })()`);
  await waitFor("document.getElementById('acgNearby').textContent.includes('300 km') && !document.getElementById('acgNearby').textContent.includes('Ranchi')", 20000, "acg tap readout");
  log("batch 3: tapping the map sets an inspected point and refreshes the readout", true);
  await click('[data-view="method"]');
  await ev(`(() => { document.getElementById('numDate').value = '1996-05-29'; document.getElementById('numBtn').click(); })()`);
  await waitFor(`document.querySelectorAll('#benchmarkBlock tbody tr').length === 103`, 15000, "benchmark table");
  log("Benchmark: methodology table renders 103 cases",
    (await ev(`document.querySelectorAll('#benchmarkBlock tbody tr').length`)) === 103);
  log("Stage J: guides render (palm guide + numerology Moolank 2 / Bhagyank 5)",
    (await ev(`document.querySelector('#palmGuide svg') !== null`)) === true &&
    (await ev(`document.getElementById('numResult').textContent`)).includes("Moolank (driver) = 2") &&
    (await ev(`document.getElementById('numResult').textContent`)).includes("Bhagyank (destiny) = 5"));
  // Review round 2, items 8/12/15/19: Guides area, glossary, learn
  // guide, classical references — all inside the Method view.
  log("Guides: glossary lists 8 terms, learn guide has 5 steps",
    (await ev(`document.querySelectorAll('#glossaryGuide .glossary > div').length`)) === 8 &&
    (await ev(`document.querySelectorAll('#learnGuide .learn-steps > li').length`)) === 5);
  log("Guides: palmistry + numerology sit under the Guides heading, not the audit section",
    await ev(`(document.getElementById('guidesArea').compareDocumentPosition(document.getElementById('palmGuide')) & 4) !== 0 && (document.getElementById('guidesArea').compareDocumentPosition(document.getElementById('numerologyGuide')) & 4) !== 0`));
  log("Method names its classical references (BPHS, Phaladeepika, Muhurta Chintamani)",
    (await ev(`document.getElementById('methodDetail').textContent`)).includes("Phaladeepika") &&
    (await ev(`document.getElementById('methodDetail').textContent`)).includes("Muhurta Chintamani"));
  // Addition 3: Method accordion — defaults, card jumps, search,
  // category pills, expand/collapse all, empty state, print, deep link.
  log("Accordion: first item open by default, others closed",
    await ev(`document.getElementById('sec-calculation').classList.contains('open') && !document.getElementById('sec-benchmark').classList.contains('open') && document.querySelector('#sec-calculation .acc-trigger').getAttribute('aria-expanded') === 'true'`));
  log("Accordion: 11 items, count reads 'Showing 11 of 11 topics'",
    (await ev(`document.querySelectorAll('.acc-item').length`)) === 11 &&
    (await ev(`document.getElementById('accCount').textContent`)).includes("11 of 11"));
  await ev(`document.querySelector('[data-acc-target="sec-transparency"]').click()`);
  log("Accordion: summary card 01 jumps to + expands Transparency",
    await ev(`document.getElementById('sec-transparency').classList.contains('open')`));
  await ev(`(() => { const s = document.getElementById('accSearch'); s.value = 'tromso'; s.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  log("Accordion: search auto-opens the unique match and filters the rest",
    await ev(`document.getElementById('sec-benchmark').classList.contains('open') && document.getElementById('sec-calculation').classList.contains('filtered-out') && document.getElementById('accCount').textContent.includes('1 of 11')`));
  await ev(`(() => { const s = document.getElementById('accSearch'); s.value = 'zzzz'; s.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  log("Accordion: no-match search shows the empty state",
    await ev(`!document.getElementById('accEmpty').hidden && document.getElementById('accCount').textContent.includes('0 of 11')`));
  await click("#accReset");
  log("Accordion: Reset restores all topics",
    await ev(`document.querySelectorAll('.acc-item:not(.filtered-out)').length === 11 && document.getElementById('accEmpty').hidden`));
  await click('[data-acc-cat="licences"]');
  log("Accordion: category pill filters to Licences only",
    await ev(`!document.getElementById('sec-licences').classList.contains('filtered-out') && document.getElementById('sec-palmistry').classList.contains('filtered-out') && document.getElementById('accCount').textContent.includes('1 of 11')`));
  await click('[data-acc-cat="all"]');
  await click("#accToggleAll");
  log("Accordion: Expand all opens every visible item, label flips to Collapse all",
    await ev(`[...document.querySelectorAll('.acc-item:not(.filtered-out)')].every((i) => i.classList.contains('open')) && document.getElementById('accToggleAll').textContent.includes('Collapse')`));
  await click("#accToggleAll");
  log("Accordion: Collapse all closes every visible item",
    await ev(`[...document.querySelectorAll('.acc-item')].every((i) => !i.classList.contains('open')) && document.getElementById('accToggleAll').textContent.includes('Expand')`));
  await send("Emulation.setEmulatedMedia", { media: "print" });
  await new Promise((r) => setTimeout(r, 700));
  log("Accordion: print forces closed items open",
    (await ev(`document.querySelector('#sec-licences .acc-body').getBoundingClientRect().height`)) > 10);
  await send("Emulation.setEmulatedMedia", { media: "" });
  await nav(base + "/#sec-benchmark");
  await waitFor("document.querySelectorAll('#benchmarkBlock tbody tr').length === 103", 30000, "benchmark table after deep link");
  log("Accordion: deep link #sec-benchmark opens Method + benchmark item with the full 103-row table",
    (await vis("#method")) === true &&
    await ev(`document.getElementById('sec-benchmark').classList.contains('open')`));
  await nav(base + "/");
  await appReady();
  await click("#loadSampleBtn");
  await waitFor("document.getElementById('result').classList.contains('on') && document.querySelectorAll('#grahaRows tr').length >= 10", 60000, "chart restore after accordion tests");
  log("state restored after accordion deep-link test", true);
  await click('[data-view="calculator"]');
  await click('[data-rtab="overview"]');
  await click('[data-view="daily"]');
  await waitFor(`document.querySelectorAll('#horaTable tbody tr').length === 24`, 30000, "hora table");
  log("Daily: Hora table has 24 rows, Choghadiya 16 rows",
    (await ev(`document.querySelectorAll('#choghadiyaTable tbody tr').length`)) === 16);
  log("Daily: quick cards + shuddhi + monthly + sankranti filled",
    (await ev(`document.getElementById('dailyRahuCard').textContent.trim().length`)) > 10 &&
    (await ev(`document.getElementById('shuddhiBlock').textContent`)).includes("Travel") &&
    (await ev(`document.querySelectorAll('#monthTable tbody tr').length`)) >= 28 &&
    (await ev(`document.querySelectorAll('#sankrantiTable tbody tr').length`)) === 12);
  log("Daily: Tara/Bhadra/Panchaka/Rahitha blocks filled",
    (await ev(`document.getElementById('taraBlock').textContent`)).includes("Tara Bala") &&
    (await ev(`document.getElementById('panchakaBlock').textContent.trim().length`)) > 10 &&
    (await ev(`document.querySelectorAll('#rahithaBlock tbody tr').length`)) === 12);
  // Review round 2, item 17: with a chart active, Daily leads with the
  // personal transit strip counted from the natal Moon + Lagna.
  log("Daily personal strip: transits counted from natal Moon + Lagna",
    await ev(`!document.getElementById('dailyPersonal').hidden && document.getElementById('dailyPersonalBlock').textContent.includes('from your Moon') && document.getElementById('dailyPersonalBlock').textContent.includes('Virgo')`));
  // Batch 3: Abhijit row, live remaining-time bars, muhurta scanner.
  log("batch 3: Daily Panchanga shows the Abhijit Muhurta row",
    (await ev(`document.getElementById('dailyPanchangaBlock').textContent`)).includes("Abhijit"));
  // E-1 harness fix: freeze the page clock for the now-cards check
  // ONLY. paintNowCards() keys "now" off Date.now() while the pin
  // below keys the Daily date off its own Date.now() read — in a long
  // full-sequence run the two reads can straddle IST midnight (pin
  // lands on one Hisar date, the cards paint on the next), which made
  // this one check fail in the post-midnight-IST window on pristine
  // trees too; in isolation it always passed. Freezing Date at
  // 2026-12-08T04:30:00Z (= 10:00 IST, mid-morning at Hisar, hours
  // from sunrise/sunset/midnight, so the live segment is unambiguous)
  // makes both reads agree by construction. The real Date is restored
  // immediately after the check and the Daily form is re-pinned +
  // resubmitted on the real clock, so every later section runs in
  // exactly the state an unfrozen run leaves. No assertion changed.
  await ev(`(() => {
    if (window.__kvRealDate) return;
    const Real = window.Date;
    const FIXED = Real.UTC(2026, 11, 8, 4, 30, 0);
    const Frozen = function (...args) {
      if (!new.target) return new Real(FIXED).toString();
      return args.length ? new Real(...args) : new Real(FIXED);
    };
    Frozen.now = () => FIXED;
    Frozen.parse = Real.parse;
    Frozen.UTC = Real.UTC;
    Frozen.prototype = Real.prototype;
    window.__kvRealDate = Real;
    window.Date = Frozen;
  })()`);
  // Pin the Daily date to the place-local today (Hisar) so the "now"
  // cards are in their live state regardless of the test machine's TZ.
  // E-1: snapshot the pre-pin form date + panchanga block first — the
  // hora-rows wait below is ALSO satisfied by the previous bundle's
  // table, so when the pin actually changes the date, the check must
  // additionally wait until the panchanga block repaints (proof the
  // pinned bundle has landed; the now-cards paint in the same
  // synchronous render). Otherwise the assertions can read the stale
  // bundle's cards, whose "today" is the boot date, not the pin's.
  await ev(`window.__kvPrePinDate = document.getElementById('d-date').value; window.__kvPrePinBlock = document.getElementById('dailyPanchangaBlock').innerHTML;`);
  await ev(`(() => { const n = new Date(Date.now() + 330 * 60000); document.getElementById('d-date').value = n.toISOString().slice(0, 10); document.getElementById('dailyForm').requestSubmit(); })()`);
  await waitFor(`document.querySelectorAll('#horaTable tbody tr').length === 24`, 30000, "hora table (place-local today)");
  if (await ev(`document.getElementById('d-date').value !== window.__kvPrePinDate`)) {
    await waitFor(`document.getElementById('dailyPanchangaBlock').innerHTML !== window.__kvPrePinBlock`, 30000, "pinned daily bundle painted");
  }
  await ev(`delete window.__kvPrePinDate; delete window.__kvPrePinBlock;`);
  log("batch 3: Hora + Choghadiya now-cards carry live remaining-time bars",
    (await ev(`document.querySelectorAll('#dailyHoraNow .nowbar, #dailyChogNow .nowbar').length`)) === 2 &&
    (await ev(`document.getElementById('dailyChogNow').textContent`)).includes("left · ends") &&
    (await ev(`document.querySelector('#dailyHoraNow .nowbar').getAttribute('role')`)) === "progressbar");
  // E-1 unfreeze: hand the real clock back, then re-pin + resubmit
  // with the same expression as the frozen pin above (and the same
  // repaint wait) so the Daily section — incl. the scanner's start
  // date, read from #d-date — is settled in its real-clock live
  // state for everything that follows.
  await ev(`(() => { if (window.__kvRealDate) { window.Date = window.__kvRealDate; delete window.__kvRealDate; } })()`);
  await ev(`window.__kvPrePinDate = document.getElementById('d-date').value; window.__kvPrePinBlock = document.getElementById('dailyPanchangaBlock').innerHTML;`);
  await ev(`(() => { const n = new Date(Date.now() + 330 * 60000); document.getElementById('d-date').value = n.toISOString().slice(0, 10); document.getElementById('dailyForm').requestSubmit(); })()`);
  await waitFor(`document.querySelectorAll('#horaTable tbody tr').length === 24`, 30000, "hora table (real clock restored)");
  if (await ev(`document.getElementById('d-date').value !== window.__kvPrePinDate`)) {
    await waitFor(`document.getElementById('dailyPanchangaBlock').innerHTML !== window.__kvPrePinBlock`, 30000, "real-clock daily bundle painted");
  }
  await ev(`delete window.__kvPrePinDate; delete window.__kvPrePinBlock;`);
  await ev(`document.getElementById('scanForm').requestSubmit()`);
  await waitFor("document.getElementById('scanBlock').textContent.includes('of 30 days')", 60000, "muhurta scan results");
  log("batch 3: muhurta scanner lists filter windows for the golden Moon (travel preset)",
    (await ev(`document.querySelectorAll('#scanBlock tbody tr').length`)) > 0 &&
    (await ev(`document.getElementById('scanBlock').textContent`)).includes("Tara ✓") &&
    (await ev(`document.getElementById('scanBlock').textContent`)).includes("filter windows only"));
  log("batch 3: scanner prints its filter presets and never ranks a day",
    (await ev(`document.getElementById('scanMathText').textContent`)).includes("Filter presets") &&
    !(await ev(`document.getElementById('scanBlock').textContent`)).toLowerCase().includes("best day"));
  await ev(`(() => { const dts = document.querySelectorAll('details.math-source'); dts.forEach((d) => { d.open = true; }); return dts.length; })()`);
  log("Show Math & Source toggles exist and open", (await ev(`document.querySelectorAll('details.math-source').length`)) >= 3);
  // Phase B Pack 2: the Daily convention selectors re-render the view
  // (the printed convention line must match the numbers), and the
  // Janma Patrika report builds from the golden chart.
  const srCell = `document.querySelector('#dailyPanchangaBlock tbody tr:nth-child(2) td:nth-child(2)').textContent`;
  await ev(`(() => { const s = document.getElementById('d-sunMode'); s.value = 'limb'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await waitFor(`document.getElementById('dailyPanchangaBlock').textContent.includes('printed panchanga (upper limb')`, 30000, "limb conventions line");
  const limbSunrise = await ev(srCell);
  await ev(`(() => { const s = document.getElementById('d-sunMode'); s.value = 'disc'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await waitFor(`document.getElementById('dailyPanchangaBlock').textContent.includes('PyJHora disc-centre')`, 30000, "disc conventions line");
  const discSunrise = await ev(srCell);
  log("pack 2: sunrise selector switches the printed convention AND the sunrise",
    limbSunrise !== discSunrise, `${discSunrise.trim()} -> ${limbSunrise.trim()}`);
  await ev(`(() => { const s = document.getElementById('d-monthSystem'); s.value = 'purnimanta'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await waitFor(`document.getElementById('festMath').textContent.includes('Purnimanta naming is in use')`, 180000, "purnimanta festival note");
  log("pack 2: purnimanta naming switches the festival calendar and prints its rule", true);
  await ev(`(() => { const s = document.getElementById('d-monthSystem'); s.value = 'amanta'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await waitFor(`!document.getElementById('festMath').textContent.includes('Purnimanta naming is in use')`, 300000, "amanta festival note restored");
  await ev(`window.__prints = 0; window.print = () => { window.__prints++; };`);
  await click("#printReportBtn");
  await waitFor(`window.__prints === 1`, 30000, "report print invoked");
  const jrText = await ev(`document.getElementById('janmaReport').textContent`);
  const jrSvgs = await ev(`document.querySelectorAll('#janmaReport svg').length`);
  log("pack 2: Janma Patrika renders every section from the golden chart (incl. Chart Receipt)",
    jrText.includes("Janma Patrika") && jrText.includes("Chart Receipt") && jrText.includes("Swiss Ephemeris")
    && jrText.includes("Vimshottari") && jrText.includes("Shadbala") && jrText.includes("Sarvashtakavarga")
    && jrText.includes("Panchanga at birth") && jrSvgs >= 2, `svgs=${jrSvgs}`);
  await send("Emulation.setEmulatedMedia", { media: "print" });
  const jrPrint = await ev(`(() => { const r = document.getElementById('janmaReport'); r.hidden = false; document.body.classList.add('printing-report'); const vis = getComputedStyle(r).display !== 'none'; const hdrGone = document.querySelector('.site-header').getClientRects().length === 0; document.body.classList.remove('printing-report'); r.hidden = true; return vis && hdrGone; })()`);
  log("pack 2: under print media only the report shows (app chrome hidden)", jrPrint === true);
  await send("Emulation.setEmulatedMedia", { media: "" });
  await ev(`(() => { document.body.classList.remove('printing-report'); document.getElementById('janmaReport').hidden = true; })()`);
  await click('[data-view="calculator"]');
  await click('[data-rtab="overview"]');

  // Review round 2, item 7: a 1943 Hisar birth must derive the wartime
  // UTC+6:30 offset from the IANA zone — not today's +5:30.
  await ev(`(() => {
    const p = document.getElementById('placeInput'); p.value = 'Hisar'; p.dispatchEvent(new Event('change', { bubbles: true }));
    document.getElementById('dobInput').value = '1943-06-01';
    document.getElementById('tobInput').value = '12:00';
    document.getElementById('kundliForm').requestSubmit();
  })()`);
  await waitFor(`document.getElementById('folioMeta').textContent.includes('UTC+6:30')`, 60000, "1943 wartime offset");
  log("1943 India birth: folio prints the IANA-derived wartime offset UTC+6:30", true);
  await click("#loadSampleBtn");
  await waitFor("document.getElementById('result').classList.contains('on') && document.querySelectorAll('#grahaRows tr').length >= 10", 60000, "sample restore");
  log("sample restored after the 1943 check", true);

  // ---------- C. Matching in the UI ----------
  await click('[data-view="matching"]');
  await ev(`(() => {
    const set = (id, v) => { const el = document.getElementById(id); el.value = v; el.dispatchEvent(new Event('change', { bubbles: true })); };
    set('g-date', '1996-05-29'); set('g-time', '16:59'); set('g-lat', '29.1492'); set('g-lon', '75.7217'); set('g-tz', '330');
    set('b-date', '1995-08-15'); set('b-time', '10:30'); set('b-lat', '28.6139'); set('b-lon', '77.209'); set('b-tz', '330');
  })()`);
  await click("#matchBtn");
  await waitFor("!document.getElementById('matchResultPanel').hidden && document.getElementById('matchScore').textContent.trim().length > 0", 30000, "match result");
  log("Matching Pair in UI produces a score", true, await ev(`document.getElementById('matchScore').textContent.trim()`));
  // Review round 2, items 9 + 18: Partner A/B labels everywhere, a
  // one-line explanation per koota, explicit cancellation flags.
  log("Matching uses Partner A / Partner B labels (no Bride/Groom)",
    (await ev(`document.getElementById('matching').textContent`)).includes("Partner A") &&
    !(await ev(`document.getElementById('matching').textContent`)).includes("Girl (Bride)") &&
    !(await ev(`document.getElementById('matching').textContent`)).includes("Boy (Groom)"));
  log("Matching table carries a plain-language explanation per koota",
    (await ev(`document.getElementById('matchTable').textContent`)).includes("What it means"));
  log("Matching flags Nadi + Bhakoota cancellations explicitly",
    (await ev(`document.getElementById('matchFlags').textContent`)).includes("Nadi Dosha") &&
    (await ev(`document.getElementById('matchFlags').textContent`)).includes("Bhakoota Dosha"));
  await click("#modeSynastry");
  log("Stage C: Synastry mode swaps panels and renders aspects + composite",
    (await vis("#synastryPanel")) === true && (await vis("#matchResultPanel")) === false &&
    (await ev(`document.querySelectorAll('#synastryTable tbody tr').length`)) > 0 &&
    (await ev(`document.querySelector('#compositeHolder svg') !== null`)) === true);
  await click("#modeAshtakoota");
  log("Stage C: Ashtakoota mode restores the classical panel",
    (await vis("#matchResultPanel")) === true && (await vis("#synastryPanel")) === false);
  // Batch 3: D9 synastry + Dasha-Sandhi panels inside the Milan result.
  log("batch 3: D9 synastry renders both partners' Navamsa tables (Partner A: Aquarius D9 Lagna, lord Saturn)",
    (await ev(`document.querySelectorAll('#d9SynastryBlock table').length`)) >= 2 &&
    (await ev(`document.getElementById('d9SynastryBlock').textContent`)).includes("Aquarius") &&
    (await ev(`document.getElementById('d9SynastryBlock').textContent`)).includes("Saturn") &&
    (await ev(`document.getElementById('d9SynastryBlock').textContent`)).includes("Venus"));
  log("batch 3: Dasha-Sandhi panel lists period changes and states an overlap verdict",
    (await ev(`document.querySelectorAll('#dashaSandhiBlock table tr').length`)) > 0 &&
    /Sandhi overlap:|No sandhi-overlap/.test(await ev(`document.getElementById('dashaSandhiBlock').textContent`)) &&
    (await ev(`document.getElementById('dashaSandhiBlock').textContent`)).includes("timing note"));

  // ---------- D. Hindi toggle translates tabs ----------
  await click('[data-view="calculator"]');
  await click("#langToggle");
  log("Hindi: view tab + sub-tab labels translate",
    (await ev(`document.querySelector('[data-view="daily"]').textContent`)).includes("दैनिक") &&
    (await ev(`document.querySelector('[data-rtab="yogas"]').textContent`)).includes("योग व बल"));
  log("Hindi: swept section headings translate too (Daily Panchanga, Glossary)",
    (await ev(`document.querySelector('[data-i18n="hDailyPanchanga"]').textContent`)).includes("दैनिक पंचांग") &&
    (await ev(`document.querySelector('[data-i18n="glossaryTitle"]').textContent`)).includes("शब्दावली"));
  log("Hindi: Batch 3 headings translate (Muhurta scanner, D9 synastry, Dasha-Sandhi)",
    (await ev(`document.querySelector('[data-i18n="hScan"]').textContent`)).includes("मुहूर्त स्कैनर") &&
    (await ev(`document.querySelector('[data-i18n="hD9Synastry"]').textContent`)).includes("नवांश") &&
    (await ev(`document.querySelector('[data-i18n="hDashaSandhi"]').textContent`)).includes("दशा-संधि"));
  await click("#langToggle");

  // ---------- D2. EN+HI only (2026-12-28: Marathi/Tamil removed) ----------
  const openLangMenu = async () => {
    // Redesign: the language list + Export menu live in the drawer.
    if (await ev(`document.getElementById('siteDrawer').hidden`)) await click("#drawerBtn");
    if (await ev(`document.getElementById('exportMenu').hidden`)) await click("#exportBtn");
  };
  await openLangMenu();
  log("Language menu: only English and Hindi choices exist",
    (await ev(`[...document.querySelectorAll('.lang-choice')].map(b=>b.dataset.lang).join(',')`)) === "en,hi");
  await click('[data-lang="hi"]');
  log("Hindi via menu: html lang + nav/sub-tab labels + note in the menu",
    (await ev(`document.documentElement.lang`)) === "hi" &&
    (await ev(`document.querySelector('[data-view="daily"]').textContent`)).includes("दैनिक") &&
    (await ev(`document.querySelector('[data-rtab="yogas"]').textContent`)).includes("योग व बल") &&
    (await ev(`!document.getElementById('langNote').hidden && document.getElementById('langNote').textContent.length > 10`)));
  log("Hindi: computed panchanga terms come from the term dictionary (Devanagari tithi)",
    /[\u0900-\u097F]/.test(await ev(`document.getElementById('statTithi').textContent`)));
  log("Hindi: Devanagari fonts in the applied stacks, header still 58px, no overflow",
    (await ev(`getComputedStyle(document.body).fontFamily`)).includes("Noto Sans Devanagari") &&
    !(await ev(`getComputedStyle(document.body).fontFamily`)).includes("Noto Sans Tamil") &&
    (await ev(`document.querySelector('.site-header, header').getBoundingClientRect().height`)) === 58 &&
    (await ev(`document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1`)));
  // Persistence: the Hindi choice is restored on the next visit (on-device only).
  await nav(base + "/");
  await appReady();
  await waitFor("document.getElementById('result').classList.contains('on') && document.querySelectorAll('#grahaRows tr').length >= 10", 60000, "chart restored after reload");
  log("Hindi: language persists across a reload (kv-lang, on-device)",
    (await ev(`document.documentElement.lang`)) === "hi" &&
    (await ev(`localStorage.getItem('kv-lang')`)) === "hi" &&
    /[\u0900-\u097F]/.test(await ev(`document.getElementById('statTithi').textContent`)),
    `statTithi after reload: ${await ev(`document.getElementById('statTithi').textContent`)}`);
  // A retired Marathi/Tamil choice from before the removal must fall
  // back to English and be cleared, never applied.
  await ev(`localStorage.setItem('kv-lang','mr')`);
  await nav(base + "/");
  await appReady();
  await waitFor("document.getElementById('result').classList.contains('on') && document.querySelectorAll('#grahaRows tr').length >= 10", 60000, "chart restored after retired-lang reload");
  log("Retired kv-lang=mr falls back to English and is cleared",
    (await ev(`document.documentElement.lang`)) === "en" &&
    (await ev(`localStorage.getItem('kv-lang')`)) === null &&
    (await ev(`document.querySelector('[data-view="daily"]').textContent`)).includes("Daily"));
  await openLangMenu();
  await click('[data-lang="en"]');
  log("Language menu: back to English restores the canonical strings",
    (await ev(`document.documentElement.lang`)) === "en" &&
    (await ev(`document.querySelector('[data-view="daily"]').textContent`)).includes("Daily"));

  // ---------- E. Print media reveals everything ----------
  await send("Emulation.setEmulatedMedia", { media: "print" });
  log("print: hidden sub-tab sections revealed",
    (await ev(`getComputedStyle(document.getElementById('advancedSection')).display`)) !== "none" &&
    (await ev(`getComputedStyle(document.getElementById('doshaSection')).display`)) !== "none" &&
    (await ev(`getComputedStyle(document.getElementById('kpSection')).display`)) !== "none");
  log("print: Matching/Daily views revealed, result tab bar hidden",
    (await ev(`getComputedStyle(document.getElementById('matching')).display`)) !== "none" &&
    (await ev(`getComputedStyle(document.querySelector('.result-tabs')).display`)) === "none");
  await send("Emulation.setEmulatedMedia", { media: "" });

  // ---------- F. #chart= share hash vs view tabs ----------
  const payload = { date: "1996-05-29", time: "16:59", lat: 29.1492, lon: 75.7217, tz: 330, place: "Hisar, Haryana", ayanamsa: "lahiri", node: "mean" };
  await nav(`${base}/#chart=${encodeURIComponent(JSON.stringify(payload))}`);
  await waitFor("document.getElementById('result').classList.contains('on') && document.querySelectorAll('#grahaRows tr').length >= 10", 60000, "share auto-load");
  log("#chart= link auto-loads the chart", true);
  await click('[data-view="matching"]');
  log("tab click does NOT clobber #chart= hash", (await ev("location.hash")).startsWith("#chart=") && (await vis("#matching")) === true);
  await click('[data-view="calculator"]');
  await send("Page.reload");
  await waitFor("document.getElementById('result').classList.contains('on') && document.querySelectorAll('#grahaRows tr').length >= 10", 60000, "share reload");
  log("#chart= link still auto-loads after tab navigation + reload", true);

  // ---------- F2. 2035 terminal themes (Light/Dark Cosmic) ----------
  // Body itself is transparent over the cosmos gradient layer; the
  // palette identity lives in panels/stat cards/cosmos/planet tokens.
  log("theme: default is Light Cosmic (white panels, glass stat cards)",
    (await ev(`getComputedStyle(document.querySelector('.panel')).backgroundColor`)) === "rgb(255, 255, 255)" &&
    (await ev(`getComputedStyle(document.querySelector('.p-item')).backgroundColor`)) === "rgba(255, 255, 255, 0.84)" &&
    (await ev(`getComputedStyle(document.querySelector('.btn-outline')).backgroundColor`)) === "rgba(255, 255, 255, 0.84)");
  log("theme: cosmos star layer present (light blue/gold stars)",
    (await ev(`getComputedStyle(document.querySelector('.cosmos-bg')).backgroundImage`)).includes("rgba(54, 92, 150"));
  log("theme: chart planet glyphs use the crimson chart token (light)",
    (await ev(`getComputedStyle(document.querySelector('#chartHolder .chart-planet')).fill`)) === "rgb(166, 28, 28)");
  await click("#themeToggle"); // Auto -> Paper
  log("theme: Paper mode pins Light Cosmic + label",
    (await ev(`document.documentElement.dataset.theme`)) === "paper" &&
    (await ev(`getComputedStyle(document.querySelector('.panel')).backgroundColor`)) === "rgb(255, 255, 255)" &&
    (await ev(`document.getElementById('themeToggle').textContent`)).includes("Paper"));
  await click("#themeToggle"); // Paper -> Light
  log("theme: Light mode is Light Cosmic + label",
    (await ev(`document.documentElement.dataset.theme`)) === "light" &&
    (await ev(`getComputedStyle(document.querySelector('.panel')).backgroundColor`)) === "rgb(255, 255, 255)" &&
    (await ev(`document.getElementById('themeToggle').textContent`)).includes("Light"));
  await click("#themeToggle"); // Light -> Dark
  await waitFor(`getComputedStyle(document.querySelector('.panel')).backgroundColor === 'rgb(17, 28, 48)'`, 5000, "dark panel bg");
  log("theme: toggle to Dark applies Dark Cosmic + label", (await ev(`document.getElementById('themeToggle').textContent`)).includes("Dark"));
  log("theme: dark stat cards use the glass surface",
    (await ev(`getComputedStyle(document.querySelector('.p-item')).backgroundColor`)) === "rgba(19, 29, 49, 0.88)");
  log("theme: chart planet glyphs use the dark crimson token",
    (await ev(`getComputedStyle(document.querySelector('#chartHolder .chart-planet')).fill`)) === "rgb(228, 90, 100)");
  await send("Page.reload");
  await appReady();
  await waitFor("document.getElementById('result').classList.contains('on')", 60000, "chart after theme reload");
  log("theme: Dark choice persists across reload",
    (await ev(`document.documentElement.dataset.theme`)) === "dark" &&
    (await ev(`getComputedStyle(document.querySelector('.panel')).backgroundColor`)) === "rgb(17, 28, 48)");
  await click("#themeToggle"); // Dark -> Auto
  await click("#themeToggle"); // Auto -> Paper
  log("theme: cycling back to Paper restores Light Cosmic",
    (await ev(`document.documentElement.dataset.theme`)) === "paper" &&
    (await ev(`getComputedStyle(document.querySelector('.panel')).backgroundColor`)) === "rgb(255, 255, 255)");
  // (Paper is the light screen theme the print check below starts from.)
  await send("Emulation.setEmulatedMedia", { media: "print" });
  log("theme: print forces the light palette even from a light screen theme",
    (await ev(`getComputedStyle(document.body).backgroundColor`)) === "rgb(255, 255, 255)");
  await send("Emulation.setEmulatedMedia", { media: "" });

  // ---------- G. Mobile 360px ----------
  await send("Emulation.setDeviceMetricsOverride", { width: 360, height: 740, deviceScaleFactor: 2, mobile: true });
  await nav(base + "/");
  await appReady();
  const geom = await ev(`(() => {
    const r = (id) => { const el = document.getElementById(id); if (!el) return null; const b = el.getBoundingClientRect(); return { top: b.top + scrollY - scrollY, bottom: b.bottom, topV: b.top }; };
    return {
      scrollW: document.documentElement.scrollWidth,
      orrery: getComputedStyle(document.querySelector('.orrery-stage')).display,
      dob: r('dobInput'), tob: r('tobInput'), place: r('placeInput'), submit: r('submitBtn'),
      drawerLinks: document.querySelectorAll('#siteDrawer [data-view]').length,
      dockGone: !document.getElementById('mobileDock'),
    };
  })()`);
  if (PROBE) console.log("GEOM " + JSON.stringify(geom));
  log("360px: no horizontal overflow", geom.scrollW <= 360, `scrollWidth=${geom.scrollW}`);
  log("360px: celestial stage visible in hero (2035)", geom.orrery === "flex");
  log("360px: Date/Time/Place inputs above the fold",
    geom.dob.bottom <= 740 && geom.tob.bottom <= 740 && geom.place.bottom <= 740,
    `dob=${Math.round(geom.dob.bottom)} tob=${Math.round(geom.tob.bottom)} place=${Math.round(geom.place.bottom)}`);
  log("360px: Generate button within 1.25 viewports (2035 hero + form)", geom.submit.bottom <= 925, `submit bottom=${Math.round(geom.submit.bottom)}`);
  log("360px: bottom dock is GONE; all 5 modules live in the drawer (closed by default)", geom.dockGone && geom.drawerLinks === 5 &&
    (await ev(`document.getElementById('siteDrawer').hidden`)) === true);
  log("360px: sticky header is exactly 58px, single row, hamburger present",
    await ev(`(() => { const h = document.querySelector('.site-header'); const r = h.getBoundingClientRect(); return r.height === 58 && !!document.getElementById('drawerBtn') && [...h.children].every((c) => { const b = c.getBoundingClientRect(); return b.top >= r.top - 1 && b.bottom <= r.bottom + 1; }); })()`));
  log("360px: floating bottom nav reserves body padding (2035)",
    await ev(`getComputedStyle(document.querySelector('.bottom-nav')).display === 'grid' && parseFloat(getComputedStyle(document.body).paddingBottom) >= 56`));
  await click("#drawerBtn");
  log("360px: hamburger opens the drawer (Saved pill visible in the bar)",
    (await vis("#siteDrawer")) === true && (await vis("#savedPillBtn")) === true);
  await click('#siteDrawer [data-view="daily"]');
  log("360px: tapping a drawer module switches the view and closes the drawer",
    (await vis("#daily")) === true && (await ev(`document.getElementById('siteDrawer').hidden`)) === true);
  await click("#drawerBtn");
  await click('#siteDrawer [data-view="calculator"]');
  // Review round 2 phone tests: native pickers, all three chart styles
  // fit at 360px, Sandhi warnings (Moon on the sample; a crafted
  // near-boundary Lagna), tables scroll in their own containers, and
  // the astro map pans on drag.
  log("360px: date/time inputs are native pickers (iOS Safari safe)",
    await ev(`document.getElementById('dobInput').type === 'date' && document.getElementById('tobInput').type === 'time'`));
  await click("#loadSampleBtn");
  await waitFor("document.getElementById('result').classList.contains('on') && document.querySelector('#chartHolder svg') && !document.getElementById('boundaryAlert').hidden && /Moon|चंद्र|சந்திரன்/.test(document.getElementById('boundaryText').textContent)", 60000, "360 sample chart");
  log("360px: North chart fits without page-level horizontal scroll", (await ev(`document.documentElement.scrollWidth`)) <= 360);
  log("360px: sample Moon Sandhi warning is shown",
    await ev(`!document.getElementById('boundaryAlert').hidden && /Moon|चंद्र|சந்திரன்/.test(document.getElementById('boundaryText').textContent)`));
  await click('[data-style="south"]');
  await waitFor("document.querySelector('#chartHolder svg')", 10000, "south chart svg");
  log("360px: South chart fits without page-level horizontal scroll", (await ev(`document.documentElement.scrollWidth`)) <= 360);
  await click('[data-style="east"]');
  await waitFor("document.querySelector('#chartHolder svg')", 10000, "east chart svg");
  log("360px: East chart fits without page-level horizontal scroll", (await ev(`document.documentElement.scrollWidth`)) <= 360);
  await ev(`(() => { document.getElementById('dobInput').value = '1996-05-29'; document.getElementById('tobInput').value = '00:16'; document.getElementById('kundliForm').requestSubmit(); })()`);
  await waitFor(`/Lagna|लग्न|லக்னம்/.test(document.getElementById('boundaryText').textContent)`, 60000, "crafted Lagna sandhi");
  log("360px: crafted near-boundary Lagna (29 May 1996, 00:16) shows the Sandhi warning", true);
  await click('[data-view="daily"]');
  log("360px: Hora table scrolls inside its own container",
    await ev(`getComputedStyle(document.getElementById('horaTable').closest('.table-scroll')).overflowX === 'auto'`));
  await click('[data-view="astro"]');
  await waitFor("document.querySelector('#acgSvg')", 20000, "acg svg at 360");
  const panBefore = await ev(`document.getElementById('acgWorld').getAttribute('transform')`);
  await ev(`(() => { const s = document.getElementById('acgSvg'); s.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: 100, clientY: 100 })); s.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: 175, clientY: 100 })); s.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: 175, clientY: 100 })); })()`);
  log("360px: astro map pans on drag", (await ev(`document.getElementById('acgWorld').getAttribute('transform')`)) !== panBefore);

  // ---------- G2. 390x844 mobile check (Parchment spec + Addition 4) ----------
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await nav(base + "/");
  await appReady();
  const m390 = await ev(`(() => {
    const r = (id) => document.getElementById(id).getBoundingClientRect();
    return {
      scrollW: document.documentElement.scrollWidth,
      dobR: r('dobInput').right, tobR: r('tobInput').right, ayaR: r('ayanamsaSelect').right,
      bodyBg: getComputedStyle(document.querySelector('.panel')).backgroundColor,
      headerH: document.querySelector('.site-header').getBoundingClientRect().height,
    };
  })()`);
  log("390px: no horizontal page overflow (light)", m390.scrollW <= 390, `scrollWidth=${m390.scrollW}`);
  log("390px: Date/Time inputs not clipped", m390.dobR <= 390 && m390.tobR <= 390,
    `dob right=${Math.round(m390.dobR)} tob right=${Math.round(m390.tobR)}`);
  await ev(`document.getElementById('kundliAdvanced').open = true`);
  log("390px: Advanced settings toggle reveals the Ayanamsa select, unclipped",
    await ev(`(() => { const r = document.getElementById('ayanamsaSelect').getBoundingClientRect(); return r.width > 0 && r.right <= 390; })()`));
  await ev(`document.getElementById('kundliAdvanced').open = false`);
  log("390px: Light Cosmic palette on the small screen", m390.bodyBg === "rgb(255, 255, 255)");
  log("390px: sticky header is exactly 58px, single row; header nav hidden, drawer closed, language + Saved pill visible",
    m390.headerH === 58 &&
    (await vis("#langToggle")) === true && (await vis("#viewNav")) === false && (await vis("#savedPillBtn")) === true && (await vis("#siteDrawer")) === false);
  log("390px: first heading starts below the sticky header (no overlap)",
    await ev(`document.querySelector('#top h1').getBoundingClientRect().top >= document.querySelector('.site-header').getBoundingClientRect().bottom - 1`));
  await click("#drawerBtn");
  await click('#siteDrawer [data-view="daily"]');
  log("390px: tapping a drawer module switches the view",
    (await vis("#daily")) === true && (await vis("#top")) === false);
  await click("#drawerBtn");
  await click('#siteDrawer [data-view="calculator"]');
  await click("#loadSampleBtn");
  await waitFor("document.getElementById('result').classList.contains('on') && document.querySelector('#chartHolder svg')", 60000, "390 sample chart");
  log("390px: profile pill lives in the page flow, not the sticky header",
    await ev(`!document.getElementById('profilePill').closest('header') && getComputedStyle(document.getElementById('profilePill')).position === 'static'`));
  await ev(`(() => { const p = document.getElementById('profilePill'); window.scrollTo(0, p.getBoundingClientRect().top + scrollY + p.getBoundingClientRect().height + 400); })()`);
  await new Promise((r) => setTimeout(r, 600));
  log("390px: profile pill scrolls away while the header stays",
    await ev(`document.getElementById('profilePill').getBoundingClientRect().bottom < document.querySelector('.site-header').getBoundingClientRect().bottom && document.querySelector('.site-header').getBoundingClientRect().top === 0`));
  await ev(`window.scrollTo(0, 0)`);
  await click("#drawerBtn");
  await click("#exportBtn");
  log("390px: the Export dropdown holds all 4 export actions (Copy / Share / Print chart / Print full report)",
    await ev(`['copySummaryBtn', 'shareLinkBtn', 'printBtn', 'printReportBtn'].every((id) => { const el = document.getElementById(id); return el.closest('#exportMenu') && el.getClientRects().length > 0; })`));
  await click("#exportBtn");
  log("390px: Tradition Lens is one dropdown inside the profile card (pill switcher removed)",
    (await vis("#systemSelect")) === true &&
    (await ev(`document.querySelector('.system-switcher') === null && !!document.getElementById('systemSelect').closest('#profilePill')`)) === true);
  await ev(`(() => { const s = document.getElementById('systemSelect'); s.value = 'lalkitab'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  log("390px: system dropdown switches to Lal Kitab",
    (await ev(`document.getElementById('lkBanner').hidden`)) === false);
  await ev(`(() => { const s = document.getElementById('systemSelect'); s.value = 'classical'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await click('[data-rtab="overview"]');
  log("390px: summary cards render as a compact 2x2 grid",
    await ev(`getComputedStyle(document.querySelector('.panchang-strip')).gridTemplateColumns.split(' ').length === 2 && document.querySelectorAll('.p-item')[2].getBoundingClientRect().top > document.querySelectorAll('.p-item')[0].getBoundingClientRect().top`));
  // Addition 7 supersedes the Addition-4 chart-distance check: the
  // plain-language reading now sits directly under the summary cards
  // (owner's order — beginners read top-to-bottom), so assert THAT
  // geometry instead: reading starts within ~1 viewport of the result
  // opening, and the D1 chart follows the reading with no extra chrome
  // in between.
  log("390px: plain reading starts within ~1 viewport of the result opening (profile card + tab bar from the Folio shell sit above it); D1 chart follows it directly",
    await ev(`(() => { const y = (el) => el.getBoundingClientRect().top + scrollY; const r = y(document.getElementById('result')); const p = document.getElementById('plainSection'); const c = y(document.querySelector('#chartHolder')); return (y(p) - r) / innerHeight <= 1.2 && c >= y(p) && (c - (y(p) + p.getBoundingClientRect().height)) / innerHeight <= 0.6; })()`));
  await click("#themeToggle"); // Paper -> Light
  await click("#themeToggle"); // Light -> Dark
  await waitFor(`getComputedStyle(document.querySelector('.panel')).backgroundColor === 'rgb(17, 28, 48)'`, 5000, "390 dark bg");
  log("390px: dark palette applies + still no overflow",
    (await ev(`document.documentElement.scrollWidth`)) <= 390);
  await click("#themeToggle"); // Dark -> Auto
  await click("#themeToggle"); // Auto -> Paper (leave the profile tidy)

  // ---------- G3. Urgent theme fixes: autocomplete + checkbox + navy sweep ----------
  await click('[data-view="calculator"]');
  await ev(`(() => { const i = document.getElementById('placeInput'); i.value = 'His'; i.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await waitFor(`document.getElementById('cityList').classList.contains('open')`, 5000, "place dropdown open");
  log("390px light: place dropdown uses the theme surface + text colours",
    await ev(`(() => { const l = document.getElementById('cityList'); const li = l.querySelector('li'); return getComputedStyle(l).backgroundColor === 'rgba(255, 255, 255, 0.84)' && getComputedStyle(li).color === 'rgb(23, 32, 51)'; })()`));
  log("390px light: birth-time checkbox is a normal 20px accent checkbox (no black square)",
    await ev(`(() => { const c = document.getElementById('unsureCheck'); const r = c.getBoundingClientRect(); const cs = getComputedStyle(c); return r.width >= 16 && r.width <= 22 && r.height >= 16 && r.height <= 22 && cs.backgroundColor === 'rgba(0, 0, 0, 0)' && cs.accentColor === 'rgb(166, 28, 28)'; })()`));
  const navySweep = async () => await ev(`(() => {
    const bad = [];
    const m = (bg) => { const p = bg.match(/rgba?\\((\\d+), (\\d+), (\\d+)(?:, ([\\d.]+))?\\)/); if (!p) return false; const a = p[4] === undefined ? 1 : +p[4]; return a >= 0.5 && +p[1] <= 40 && +p[2] <= 35 && +p[3] >= 25 && +p[3] > +p[1] + 10; };
    for (const el of document.querySelectorAll('body *')) { if (el.getClientRects().length && m(getComputedStyle(el).backgroundColor)) bad.push(el.tagName + '.' + String(el.className).slice(0, 30) + ' ' + getComputedStyle(el).backgroundColor); }
    return bad;
  })()`);
  log("light theme: no old-navy background survives on the Kundli view", (await navySweep()).length === 0);
  await click('[data-view="daily"]');
  log("light theme: no old-navy background on the Daily view", (await navySweep()).length === 0);
  await click('[data-view="matching"]');
  log("light theme: no old-navy background on the Matching view", (await navySweep()).length === 0);
  await click('[data-view="method"]');
  log("light theme: no old-navy background on the Method view", (await navySweep()).length === 0);
  await click('[data-view="calculator"]');
  await click("#themeToggle"); // Paper -> Light
  await click("#themeToggle"); // Light -> Dark
  await waitFor(`getComputedStyle(document.querySelector('.panel')).backgroundColor === 'rgb(17, 28, 48)'`, 5000, "G3 dark bg");
  await ev(`(() => { const i = document.getElementById('placeInput'); i.value = 'His'; i.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await waitFor(`document.getElementById('cityList').classList.contains('open')`, 5000, "place dropdown open (dark)");
  log("390px dark: place dropdown uses the dark theme surface + text colours",
    await ev(`(() => { const l = document.getElementById('cityList'); const li = l.querySelector('li'); return getComputedStyle(l).backgroundColor === 'rgba(19, 29, 49, 0.88)' && getComputedStyle(li).color === 'rgb(244, 241, 233)'; })()`));
  await click("#themeToggle"); // Dark -> Auto
  await click("#themeToggle"); // Auto -> Paper

  // ---------- G4. Gemini-review fix round ----------
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  await ev(`localStorage.removeItem('kv-profiles'); localStorage.removeItem('kv-active-profile');`);
  await nav(base + "/");
  await appReady();
  log("fix 2: hero lead is slim — promise + one transparency line",
    await ev(`(() => { const t = document.querySelector('.lead').textContent.replace(/\\s+/g, ' ').trim(); return t.includes('No sign-up · nothing stored on any server · every setting printed on your chart') && t.length < 220; })()`));
  log("fix 7: engine status line clears once the ephemeris is ready (no silent wait)",
    await ev(`document.getElementById('engineStatus').hidden === true`));
  log("fix 3: robots.txt + sitemap-learn.xml served with the 3 guide pages listed",
    (await ev(`fetch('/robots.txt').then((r) => r.text())`)).includes("Sitemap:") &&
    (await ev(`fetch('/sitemap-learn.xml').then((r) => r.text())`)).includes("guides/why-numbers-differ<"));
  log("fix 3: static guide page is crawlable HTML with the Drik Panchang offset explained",
    (await ev(`fetch('/guides/why-numbers-differ.html').then((r) => r.text())`)).includes("+0.17"));
  log("fix 3: head carries canonical + JSON-LD (WebApplication + FAQPage + Organization/WebSite)",
    await ev(`(() => { if (!document.querySelector('link[rel="canonical"]')) return false; const types = []; for (const s of document.querySelectorAll('script[type="application/ld+json"]')) { const j = JSON.parse(s.textContent); for (const n of (j['@graph'] || [j])) types.push(n['@type']); } return ['WebApplication', 'FAQPage', 'Organization', 'WebSite'].every((t) => types.includes(t)); })()`));
  // Profiles: generation auto-remembers the active profile on-device.
  // Audit round: the cloud cross-check is OPT-IN (default OFF, proven
  // in section D). The checks below — fix 6's drift-alarm wording and
  // phase E's api-down state — exercise the ON path, so opt in here;
  // the choice persists for the rest of the run, as it would for a
  // visitor who switched it on.
  await ev(`document.getElementById('cloudCheckToggle').click()`);
  await click("#loadSampleBtn");
  await waitFor("document.getElementById('result').classList.contains('on') && document.querySelectorAll('#grahaRows tr').length >= 10", 60000, "sample for profiles");
  log("fix 1: generating a chart remembers it as the active on-device profile",
    await ev(`(() => { const list = JSON.parse(localStorage.getItem('kv-profiles') || '[]'); return list.length === 1 && localStorage.getItem('kv-active-profile') === list[0].id && list[0].date === '1996-05-29'; })()`));
  log("fix 6: audit note speaks plainly — a drift alarm between the browser ephemeris and Swiss Ephemeris 3 on the server",
    await ev(`(() => { const t = document.getElementById('auditNote').textContent; return t.includes('Drift alarm') && t.includes('Swiss Ephemeris 3'); })()`));
  log("fix 8: main chart SVG has a full text summary (Lagna + Moon + houses in words)",
    await ev(`(() => { const s = document.querySelector('#chartHolder svg'); const l = s?.getAttribute('aria-label') || ''; return ['img','group'].includes(s?.getAttribute('role')) && l.includes('Lagna (Ascendant) in Libra') && l.includes('Moon in Virgo, house 12') && l.includes('Sun in Taurus, house 8'); })()`));
  log("fix 8: chart is describedby its text summary + the graha table caption; summary span present",
    await ev(`(() => { const s = document.querySelector('#chartHolder svg'); const d = s?.getAttribute('aria-describedby') || ''; const sum = document.getElementById('chartSummaryMain'); return d.includes('chartSummaryMain') && d.includes('grahaCaption') && !!sum && sum.textContent.includes('Moon in Virgo') && !!document.getElementById('grahaTable'); })()`));
  await click('[data-rtab="yogas"]');
  log("fix 8: varga charts carry the same accessible summary",
    await ev(`(() => { const s = document.querySelector('#vargaGrid svg'); const l = s?.getAttribute('aria-label') || ''; return ['img','group'].includes(s?.getAttribute('role')) && l.length > 60 && l.includes('Lagna (Ascendant) in'); })()`));
  await click('[data-rtab="overview"]');
  log("fix 9: plain-reading intro line names the tension between blocks",
    await ev(`document.querySelector('[data-i18n="plainIntro"]').textContent.includes('pull in different directions')`));
  // Redesign round: the Saved Profiles modal is the library's one home.
  await click("#savedPillBtn");
  log("redesign: Saved pill opens the ONE profiles modal; the library controls live inside it",
    (await vis("#profilesModal")) === true &&
    (await ev(`!!document.getElementById('profileLibSelect').closest('#profilesModal') && !!document.getElementById('profileSaveBtn').closest('#profilesModal')`)) === true);
  await click("#profilesModalClose");
  log("redesign: profiles modal closes via ×", (await ev(`document.getElementById('profilesModal').hidden`)) === true);
  await click("#drawerBtn");
  await click("#drawerSavedBtn");
  log("redesign: drawer Saved Profiles item opens the same modal (and closes the drawer)",
    (await vis("#profilesModal")) === true && (await ev(`document.getElementById('siteDrawer').hidden`)) === true);
  await click("#profilesModal");
  log("redesign: backdrop click closes the modal", (await ev(`document.getElementById('profilesModal').hidden`)) === true);
  // Explicit save of a second, named profile.
  await ev(`(() => { document.getElementById('profileNameInput').value = 'Test Person'; document.getElementById('profileSaveBtn').click(); })()`);
  log("redesign: profile save feedback arrives as a toast (no browser dialog)",
    await ev(`[...document.querySelectorAll('.toast')].some((t) => t.textContent.includes('saved on this device'))`));
  log("fix 1: Save creates a named profile; library select lists both profiles",
    await ev(`(() => { const list = JSON.parse(localStorage.getItem('kv-profiles') || '[]'); return list.length === 2 && list.some((p) => p.name === 'Test Person') && document.getElementById('profileLibSelect').options.length === 2 && document.getElementById('profileStatus').textContent.includes('saved on this device'); })()`));
  // Privacy: pure library operations (rename, deleting a stored
  // profile) issue no network requests at all — measured as a zero
  // delta in the page's resource log across both actions.
  await ev(`(() => { const lib = document.getElementById('profileLibSelect'); const named = [...lib.options].find((o) => o.textContent.includes('Test Person')); lib.value = named.value; lib.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  const resCount0 = await ev(`performance.getEntriesByType('resource').length`);
  await ev(`(() => { document.getElementById('profileNameInput').value = 'Renamed Person'; document.getElementById('profileRenameBtn').click(); })()`);
  log("fix 1: rename updates the stored profile in place",
    await ev(`JSON.parse(localStorage.getItem('kv-profiles') || '[]').some((p) => p.name === 'Renamed Person')`));
  await ev(`(() => { const lib = document.getElementById('profileLibSelect'); const auto = [...lib.options].find((o) => !o.textContent.includes('Renamed Person')); lib.value = auto.value; lib.dispatchEvent(new Event('change', { bubbles: true })); document.getElementById('profileDeleteBtn').click(); })()`);
  log("fix 1: delete removes a stored profile from the device",
    await ev(`(() => { const list = JSON.parse(localStorage.getItem('kv-profiles') || '[]'); return list.length === 1 && list[0].name === 'Renamed Person'; })()`));
  log("fix 1 privacy: rename + delete made zero network requests",
    (await ev(`performance.getEntriesByType('resource').length`)) === resCount0);
  // Deleting the ACTIVE profile falls back to the remaining one.
  await ev(`(() => { document.getElementById('profileNameInput').value = 'Second Person'; document.getElementById('profileSaveBtn').click(); })()`);
  await ev(`(() => { const lib = document.getElementById('profileLibSelect'); const second = [...lib.options].find((o) => o.textContent.includes('Second Person')); lib.value = second.value; lib.dispatchEvent(new Event('change', { bubbles: true })); document.getElementById('profileDeleteBtn').click(); })()`);
  await waitFor("document.getElementById('result').classList.contains('on')", 60000, "fallback profile load");
  log("fix 1: deleting the active profile falls back to the remaining profile",
    await ev(`(() => { const list = JSON.parse(localStorage.getItem('kv-profiles') || '[]'); return list.length === 1 && list[0].name === 'Renamed Person' && localStorage.getItem('kv-active-profile') === list[0].id; })()`));
  // Pill switcher + matching picker follow the library.
  log("fix 1: header pill switcher lists the saved profile and points at the active one",
    await ev(`(() => { const sw = document.getElementById('profileSwitch'); return sw.options.length === 1 && sw.value === localStorage.getItem('kv-active-profile'); })()`));
  await ev(`(() => { const pick = document.getElementById('g-profilePick'); pick.value = JSON.parse(localStorage.getItem('kv-profiles'))[0].id; pick.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  log("fix 1: Matching Partner A can be filled from a saved profile",
    await ev(`document.getElementById('g-date').value === '1996-05-29' && document.getElementById('g-time').value === '16:59' && document.getElementById('g-lat').value === '29.1492'`));
  // Persistence: a fresh visit restores the active profile and its chart.
  await nav(base + "/");
  await waitFor("document.getElementById('result').classList.contains('on') && document.querySelectorAll('#grahaRows tr').length >= 10", 60000, "profile restore on revisit");
  log("fix 1: revisit restores the active profile — form filled + chart regenerated",
    await ev(`document.getElementById('placeInput').value.includes('Hisar') && document.getElementById('statMoon').textContent.includes('Virgo')`));
  // Daily sunrise-convention line.
  await click('[data-view="daily"]');
  log("fix 5: Daily Hora panel prints the sunrise-convention difference line",
    await ev(`(() => { const el = document.querySelector('[data-i18n="sunriseNote"]'); return !!el && el.textContent.includes('refraction-adjusted, upper limb') && el.textContent.includes('disc-centre'); })()`));
  await click('[data-view="calculator"]');
  // Why-differ card via the transparency-strip link.
  await click("#whyDifferLink");
  await waitFor(`document.getElementById('sec-why-differ').classList.contains('open')`, 5000, "why-differ deep link");
  log("fix 4: transparency-strip link opens the 'Why do other sites…' card in Method",
    (await vis("#method")) === true &&
    await ev(`document.getElementById('whyDifferDetail').textContent.includes('Drik Panchang') && document.getElementById('whyDifferDetail').textContent.includes('Mean vs true node')`));
  log("fix 10: Palmistry + Numerology sit under the 'Traditional Arts' heading, after it in the DOM",
    await ev(`(() => { const h = document.getElementById('traditionalArtsHead'); return !!h && h.textContent.includes('separate from the calculated chart') && (h.compareDocumentPosition(document.getElementById('sec-palmistry')) & 4) !== 0 && (h.compareDocumentPosition(document.getElementById('sec-numerology')) & 4) !== 0; })()`));
  log("fix 3: Guides view links the 3 static guide pages",
    await ev(`['guides/how-to-read-your-chart', 'guides/what-is-sade-sati', 'guides/why-numbers-differ'].every((u) => !!document.querySelector('.guide-links a[href="' + u + '"]'))`));
  // Leave the shared browser profile pristine for the next run.
  await ev(`localStorage.removeItem('kv-profiles'); localStorage.removeItem('kv-active-profile');`);
  await nav(base + "/");
  await appReady();
  log("fix 1 cleanup: with the library cleared, the next visit starts empty again",
    await ev(`document.getElementById('placeInput').value === '' && !document.getElementById('result').classList.contains('on')`));

  // ---------- G5. Mega Round 2: items 9-16 ----------
  await click("#loadSampleBtn");
  await waitFor("document.getElementById('result').classList.contains('on') && document.querySelectorAll('#grahaRows tr').length >= 10", 60000, "round-2 sample");
  // Item 9: auditable yoga cards.
  await click('[data-rtab="yogas"]');
  await waitFor("document.querySelectorAll('#yogaBlock .yoga-card').length >= 3", 20000, "yoga cards");
  log("item 9: yoga cards render with rule text + facts + BPHS source (Ruchaka stands)",
    await ev(`(() => { const cards = [...document.querySelectorAll('#yogaBlock .yoga-card')]; const r = cards.find((c) => c.textContent.includes('Ruchaka Yoga')); return !!r && r.textContent.includes('Rule (from yogas.json)') && r.textContent.includes('Chart facts') && r.textContent.includes('Brihat Parashara Hora Shastra') && r.textContent.includes('Mars is in Aries'); })()`));
  log("item 9: Kemadruma card shows its bhanga evaluation explicitly (formed but cancelled)",
    await ev(`(() => { const k = [...document.querySelectorAll('#yogaBlock .yoga-card')].find((c) => c.textContent.includes('Kemadruma')); return !!k && k.textContent.includes('Formed but cancelled') && k.textContent.includes('Cancellation (bhanga)'); })()`));
  log("item 9: Dhana combinations stay in the separated legacy list (not a card)",
    await ev(`!document.querySelector('#yogaBlock').textContent.includes('Dhana') || ![...document.querySelectorAll('#yogaBlock .yoga-card')].some((c) => c.textContent.includes('Dhana'))`));
  // Item 10: KP 249 display.
  await setLens("kp");
  log("item 10: KP 249 tables applied to this chart (12 cusps + 9 grahas, with row numbers)",
    (await ev(`document.querySelectorAll('#kp249CuspTable tbody tr').length`)) === 12 &&
    (await ev(`document.querySelectorAll('#kp249GrahaTable tbody tr').length`)) === 9 &&
    (await ev(`document.getElementById('kp249GrahaTable').textContent`)).includes("#"));
  await setLens("classical");
  await click('[data-rtab="overview"]');
  // Item 12: profile card keeps Delete obvious.
  log("item 12: profile card shows switcher + Edit Birth Data + Delete",
    await ev(`!!document.getElementById('profileCardDeleteBtn') && !!document.getElementById('profilePill').querySelector('#profileSwitch') && document.getElementById('profileChangeBtn').textContent.includes('Edit Birth Data')`));
  // Item 13: tap-to-inspect Mars (golden: Capricorn, exalted; rules Aries h7 + Scorpio h2 for Libra Lagna).
  await ev(`document.querySelector('#chartHolder .planet-tap[data-abbr="Ma"]').dispatchEvent(new MouseEvent('click', { bubbles: true }))`);
  log("item 13: tapping Mars opens its detail card (Aries degree, own-sign dignity, lordships 7 + 2)",
    await ev(`(() => { const el = document.getElementById('planetDetail'); return !el.hidden && el.textContent.includes('Mars') && el.textContent.includes('Aries') && el.textContent.includes('Own sign') && el.textContent.includes('Aries (house 7)') && el.textContent.includes('Scorpio (house 2)') && el.textContent.includes('Pada'); })()`));
  await ev(`document.querySelector('#chartHolder .planet-tap[data-abbr="Ma"]').focus(); document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
  log("item 13: Esc closes the detail card", await ev(`document.getElementById('planetDetail').hidden`));
  // Item 14: toolbar convention switcher recalculates in place + receipt updates.
  await ev(`(() => { const s = document.getElementById('tbAyanamsa'); s.value = 'raman'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await waitFor(`document.getElementById('rcAyanamsa') ? document.getElementById('rcAyanamsa').textContent.includes('Raman') : document.getElementById('colAyanamsa').textContent.includes('Raman')`, 60000, "raman receipt");
  log("item 14: toolbar ayanamsa switch re-renders with Raman + form select stays in sync",
    (await ev(`document.getElementById('colAyanamsa').textContent`)).includes("Raman") &&
    (await ev(`document.getElementById('ayanamsaSelect').value`)) === "raman");
  await ev(`(() => { const s = document.getElementById('tbNode'); s.value = 'true'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await waitFor(`document.getElementById('nodeTxt').textContent.includes('True')`, 60000, "true node render");
  log("item 14: toolbar node switch re-renders with True Node + seg control stays in sync",
    (await ev(`document.querySelector('[data-node="true"]').getAttribute('aria-pressed')`)) === "true");
  await ev(`(() => { const s = document.getElementById('tbAyanamsa'); s.value = 'lahiri'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await waitFor(`document.getElementById('colAyanamsa').textContent.includes('Lahiri')`, 60000, "lahiri restore 2");
  await ev(`(() => { const s = document.getElementById('tbNode'); s.value = 'mean'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await waitFor(`document.getElementById('nodeTxt').textContent.includes('Mean')`, 60000, "mean node restore");
  log("item 14: conventions restored to Lahiri + Mean Node", true);
  // Item 15: gochara overlay matches the Daily page's Gochar for the same moment.
  await click('[data-view="daily"]');
  const dailySaturn = await ev(`(() => { const rows = [...document.querySelectorAll('#gocharTable tbody tr')]; const r = rows.find((x) => x.textContent.includes('Saturn')); return r ? r.textContent : ''; })()`);
  await click('[data-view="calculator"]');
  await click("#transitOn");
  await waitFor("document.querySelectorAll('#chartHolder .chart-transit').length >= 5", 20000, "transit overlay");
  log("item 15: transit overlay renders a distinct marker set + badges line",
    await ev(`document.querySelectorAll('#chartHolder .chart-transit').length >= 5 && !document.getElementById('transitBadges').hidden && document.getElementById('transitBadges').textContent.includes('Live transits')`));
  const overlaySaturnSign = await ev(`(() => {
    const signs = ['Aries','Taurus','Gemini','Cancer','Leo','Virgo','Libra','Scorpio','Sagittarius','Capricorn','Aquarius','Pisces'];
    const t = [...document.querySelectorAll('#chartHolder .chart-transit')].find((x) => x.textContent.includes('Sa'));
    return t ? signs[Number(t.dataset.tsign)] : '';
  })()`);
  log("item 15: overlay Saturn sign equals the Daily Gochar Saturn sign (one source)",
    overlaySaturnSign.length > 0 && dailySaturn.includes(overlaySaturnSign), `overlay=${overlaySaturnSign} daily=${dailySaturn.slice(0, 60)}`);
  await click("#transitOff");
  log("item 15: toggle off returns to natal only",
    (await ev(`document.querySelectorAll('#chartHolder .chart-transit').length`)) === 0);
  // Item 11.5: overview sensitivity slider preview (no full regeneration).
  await ev(`(() => { const s = document.getElementById('ovSensSlider'); s.value = '2'; s.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  log("item 11.5: sensitivity slider previews +2 min — Moon crosses to Libra, labelled preview",
    (await ev(`document.getElementById('ovSensMoon').textContent`)).includes("Libra") &&
    (await ev(`document.getElementById('ovSensState').textContent`)).includes("Preview only") &&
    (await ev(`document.getElementById('ovSensWarn').textContent`)).includes("Moon sign changes"));
  await ev(`(() => { const s = document.getElementById('ovSensSlider'); s.value = '0'; s.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  // Item 11.9: zero-overlap assertions at 390px.
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await new Promise((r) => setTimeout(r, 400));
  log("item 11.9 (390px): header exactly 58px; tab bar scrolls horizontally without widening the page",
    await ev(`(() => { const h = document.querySelector('.site-header').getBoundingClientRect(); const tabs = document.querySelector('.result-tabs'); return h.height === 58 && document.documentElement.scrollWidth <= 390 && tabs.scrollWidth >= tabs.clientWidth && getComputedStyle(tabs).overflowX === 'auto'; })()`));
  log("item 11.9 (390px): dasha date ranges do not wrap (single-line boxes)",
    await ev(`(() => { const d = document.querySelector('details.md-block .md-dates'); return !!d && d.getClientRects().length === 1; })()`));
  log("item 11.9 (390px): floating bottom nav (2035) — drawer closed, nav padding reserved on body",
    await ev(`!document.getElementById('mobileDock') && document.getElementById('siteDrawer').hidden && getComputedStyle(document.querySelector('.bottom-nav')).display === 'grid' && parseFloat(getComputedStyle(document.body).paddingBottom) >= 56`));
  await send("Emulation.setDeviceMetricsOverride", { width: 360, height: 740, deviceScaleFactor: 2, mobile: true });
  await new Promise((r) => setTimeout(r, 400));
  log("item 11.9 (360px): header exactly 58px + no page overflow",
    await ev(`document.querySelector('.site-header').getBoundingClientRect().height === 58 && document.documentElement.scrollWidth <= 360`));
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  // Item 16: print emulation — header/dock/export hidden, white ground.
  await send("Emulation.setEmulatedMedia", { media: "print" });
  await new Promise((r) => setTimeout(r, 400));
  log("item 16: print hides header + drawer + export + profile card; body is white",
    (await ev(`getComputedStyle(document.querySelector('.site-header')).display`)) === "none" &&
    (await ev(`getComputedStyle(document.getElementById('siteDrawer')).display`)) === "none" &&
    (await ev(`getComputedStyle(document.getElementById('profilePill')).display`)) === "none" &&
    (await ev(`getComputedStyle(document.body).backgroundColor`)) === "rgb(255, 255, 255)");
  await send("Emulation.setEmulatedMedia", { media: "" });

  // ---------- H. Module harness ----------
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  await nav(base + "/tests/browser-check.html");
  await waitFor("document.title === 'MODULE-CHECK-DONE'", 60000, "module harness");
  const modOut = await ev(`document.getElementById('out').textContent`);
  const modPass = (modOut.match(/^PASS/gm) || []).length;
  const modFail = (modOut.match(/^FAIL/gm) || []).length;
  log("module harness (browser-check.html) all pass", modFail === 0 && modPass >= 12, `${modPass} pass / ${modFail} fail`);

  // ---------- I. Batch 1: Web Worker, fallback, PWA, theme modes ----------
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  await nav(base + "/");
  await appReady();
  await click("#loadSampleBtn");
  await waitFor("document.getElementById('result').classList.contains('on') && document.querySelectorAll('#grahaRows tr').length >= 10", 60000, "batch1 worker-mode chart");
  log("batch 1: ephemeris runs in the Web Worker (mode=worker); the golden chart renders through it",
    (await ev(`window.kundliEphem && window.kundliEphem.mode`)) === "worker" &&
    (await ev(`document.getElementById('statLagna').textContent`)).includes("Libra"));
  log("batch 1: service worker registered; manifest complete (name + maskable icon)",
    await ev(`(async () => { const reg = await navigator.serviceWorker.getRegistration(); const man = await (await fetch('manifest.webmanifest')).json(); return !!reg && man.name.includes('KundliVed') && man.icons.some((i) => (i.purpose || '').includes('maskable')); })()`));
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  for (const mode of ["paper", "light", "dark"]) {
    await ev(`document.documentElement.dataset.theme = '${mode}'; localStorage.setItem('kv-theme', '${mode}');`);
    await new Promise((r) => setTimeout(r, 250));
    log(`batch 1: ${mode} mode at 390px — header stays 58px single-row, no horizontal overflow`,
      await ev(`(() => { const h = document.querySelector('.site-header').getBoundingClientRect(); return h.height === 58 && document.documentElement.scrollWidth <= 390; })()`));
  }
  await ev(`delete document.documentElement.dataset.theme; localStorage.removeItem('kv-theme');`);
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  // Fallback: make Worker unavailable before the app loads — the same
  // job code must compute in-page, with the same golden result and no
  // error surface.
  const inj = await send("Page.addScriptToEvaluateOnNewDocument", { source: "Object.defineProperty(window, 'Worker', { value: undefined, configurable: true });" });
  await nav(base + "/");
  await appReady();
  await click("#loadSampleBtn");
  await waitFor("document.getElementById('result').classList.contains('on') && document.querySelectorAll('#grahaRows tr').length >= 10", 60000, "batch1 fallback chart");
  log("batch 1: Workers blocked → in-page fallback (mode=local) renders the same golden chart",
    (await ev(`window.kundliEphem && window.kundliEphem.mode`)) === "local" &&
    (await ev(`document.getElementById('statLagna').textContent`)).includes("Libra") &&
    (await ev(`document.getElementById('formStatus').textContent`)).includes("Sample birth data calculated"));
  await send("Page.removeScriptToEvaluateOnNewDocument", { identifier: inj.identifier });
  await nav(base + "/");
  await appReady();
  log("batch 1: worker mode restored after the fallback probe",
    (await ev(`window.kundliEphem && window.kundliEphem.mode`)) === "worker");

  // ---------- J. Batch 2: Drishti lines, Dasha Tree + Jump, Matrix ----------
  await click("#loadSampleBtn");
  await waitFor("document.getElementById('result').classList.contains('on') && document.querySelectorAll('#grahaRows tr').length >= 10", 60000, "batch2 sample");
  const lineSigns = () => ev(`[...document.querySelectorAll('#chartHolder .drishti-line')].map((l) => Number(l.dataset.toSign)).sort((a, b) => a - b).join(',')`);
  const tapPlanet = (abbr) => ev(`document.querySelector('#chartHolder .planet-tap[data-abbr="${abbr}"]').dispatchEvent(new MouseEvent('click', { bubbles: true }))`);
  // Mars (golden): Aries, house 7 from Libra Lagna → aspects houses
  // 1 (7th), 10 (4th), 2 (8th) → signs Libra 6, Cancer 3, Scorpio 7.
  await tapPlanet("Ma");
  log("batch 2: tapping Mars draws Drishti lines to houses 1/10/2 (signs 3,6,7) + the card lists them",
    (await lineSigns()) === "3,6,7" &&
    (await ev(`[...document.querySelectorAll('#chartHolder .drishti-line')].every((l) => l.dataset.fromSign === '0')`)) &&
    (await ev(`document.getElementById('planetDetail').textContent.includes('Drishti')`)));
  // Jupiter: Sagittarius, house 3 → houses 9 (7th), 7 (5th), 11 (9th)
  // → signs Gemini 2, Aries 0, Leo 4.
  await tapPlanet("Ju");
  log("batch 2: tapping Jupiter draws Drishti lines to houses 9/7/11 (signs 0,2,4)",
    (await lineSigns()) === "0,2,4");
  // Saturn: Pisces, house 6 → houses 12 (7th), 8 (3rd), 3 (10th)
  // → signs Virgo 5, Taurus 1, Sagittarius 8.
  await tapPlanet("Sa");
  log("batch 2: tapping Saturn draws Drishti lines to houses 12/8/3 (signs 1,5,8)",
    (await lineSigns()) === "1,5,8");
  await click("#aspectOff");
  log("batch 2: Aspects toggle off removes the lines but keeps the detail card",
    (await ev(`document.querySelectorAll('#chartHolder .drishti-line').length`)) === 0 &&
    (await ev(`!document.getElementById('planetDetail').hidden`)));
  await click("#aspectOn");
  log("batch 2: Aspects toggle on redraws the lines", (await lineSigns()) === "1,5,8");
  await click("#transitOn");
  await waitFor("document.querySelectorAll('#chartHolder .chart-transit').length >= 5", 20000, "batch2 overlay");
  log("batch 2: Drishti lines and the transit overlay coexist (3 lines + green glyphs)",
    (await ev(`document.querySelectorAll('#chartHolder .drishti-line').length`)) === 3 &&
    (await ev(`document.querySelectorAll('#chartHolder .chart-transit').length`)) >= 5);
  await click("#transitOff");
  await click('[data-style="south"]');
  log("batch 2: South style keeps the selection's Drishti lines (signs 1,5,8)",
    (await lineSigns()) === "1,5,8" &&
    (await ev(`!!document.querySelector('#chartHolder .planet-tap[data-abbr="Sa"]')`)));
  await click('[data-style="east"]');
  log("batch 2: East style keeps the selection's Drishti lines (signs 1,5,8)",
    (await lineSigns()) === "1,5,8");
  await click('[data-style="north"]');
  await ev(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
  log("batch 2: Esc clears the selection and its lines",
    (await ev(`document.querySelectorAll('#chartHolder .drishti-line').length`)) === 0 &&
    (await ev(`document.getElementById('planetDetail').hidden`)));
  // Dasha Tree + Jump to Date (fixed historical date → fixed chain).
  await click('[data-rtab="dasha"]');
  await waitFor("document.getElementById('jumpTodayChain').textContent.includes('Jupiter')", 30000, "today chain");
  log("batch 2: Dasha Timeline opens with today's chain (Jupiter → Venus → …)",
    (await ev(`document.getElementById('jumpTodayChain').textContent.includes('Venus')`)));
  await ev(`(() => { const i = document.getElementById('jumpDate'); i.value = '2026-12-06'; i.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await click("#jumpBtn");
  await waitFor("document.getElementById('jumpResult').textContent.includes('Rahu')", 30000, "jump result");
  log("batch 2: Jump to 2026-12-06 resolves Jupiter → Venus → Rahu; MD/AD/PD all highlighted, MD open",
    await ev(`(() => {
      const r = document.getElementById('jumpResult').textContent;
      const block = [...document.querySelectorAll('#dashaList details.md-block')].find((b) => b.classList.contains('jump-hl'));
      return r.includes('Jupiter') && r.includes('Venus') && r.includes('Rahu') && !!block && block.open &&
        !!block.querySelector('tr[data-ad-row].jump-hl') && !!block.querySelector('.pd-table tr.jump-hl');
    })()`));
  log("batch 2: the jump switched to Overview, where the tree lives",
    (await ev(`document.querySelector('[data-rtab="overview"]').getAttribute('aria-selected')`)) === "true");
  // Shodashvarga matrix.
  await click('[data-rtab="yogas"]');
  await waitFor("document.querySelectorAll('#vargaMatrix tbody tr').length === 10", 20000, "matrix rows");
  log("batch 2: Shodashvarga matrix renders 10 rows × 9 varga columns + flags column",
    (await ev(`document.querySelectorAll('#vargaMatrix thead th').length`)) === 11);
  log("batch 2: matrix highlights — Moon + Sun Vargottama; Sun + Jupiter Pushkara; Sun Bhaga dot; Mars neither",
    await ev(`(() => {
      const cell = (n, f) => document.querySelector('#vargaMatrix tr[data-mx="' + n + '"] td[data-factor="' + f + '"]');
      const mo = cell('Moon', 9), su = cell('Sun', 9), ju = cell('Jupiter', 9), ma = cell('Mars', 9);
      return mo.classList.contains('mx-vargottama') && su.classList.contains('mx-vargottama') &&
        su.classList.contains('mx-pushkara') && !!su.querySelector('.mx-bhaga-dot') &&
        ju.classList.contains('mx-pushkara') && !ma.classList.contains('mx-pushkara') && !ma.classList.contains('mx-vargottama');
    })()`));
  log("batch 2: matrix container scrolls horizontally",
    (await ev(`getComputedStyle(document.querySelector('.matrix-scroll')).overflowX`)) === "auto");

  // ---------- K. Phase E: gazetteer, API-down, edge births ----------
  await nav(base + "/");
  await appReady();
  // A town that is NOT one of the curated 95: Fatehabad (Haryana)
  // must arrive from the GeoNames shards, debounced, under the
  // curated list.
  await ev(`(() => { const i = document.getElementById('placeInput'); i.value = 'Fatehabad'; i.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await waitFor(`[...document.querySelectorAll('#cityList li')].some((li) => li.textContent.includes('GeoNames'))`, 20000, "gazetteer suggestions");
  log("phase E: GeoNames gazetteer suggests Fatehabad, Haryana in the place dropdown",
    await ev(`[...document.querySelectorAll('#cityList li')].some((li) => li.textContent.includes('Haryana') && li.textContent.includes('GeoNames'))`));
  await ev(`[...document.querySelectorAll('#cityList li')].find((li) => li.textContent.includes('GeoNames')).click()`);
  log("phase E: picking the gazetteer hit fills place + coordinates",
    await ev(`document.getElementById('placeInput').value.startsWith('Fateh') && document.getElementById('latInput').value !== '' && document.getElementById('lonInput').value !== ''`));
  await ev(`(() => {
    const set = (id, v) => { const el = document.getElementById(id); el.value = v; el.dispatchEvent(new Event('change', { bubbles: true })); };
    set('dobInput', '1990-01-15'); set('tobInput', '08:30');
    document.getElementById('kundliForm').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  })()`);
  await waitFor("document.getElementById('result').classList.contains('on') && document.querySelectorAll('#grahaRows tr').length >= 10", 60000, "gazetteer chart");
  log("phase E: a chart generates end-to-end for a gazetteer-picked town",
    await ev(`!document.getElementById('statLagna').textContent.includes('NaN') && document.getElementById('statLagna').textContent.trim() !== ''`));

  // The Render API is oracle-only: with every onrender.com request
  // rejected, the golden chart still renders and the audit note
  // shows the honest "unavailable" state, not an error.
  const injApi = await send("Page.addScriptToEvaluateOnNewDocument", { source: `
    const of = window.fetch.bind(window);
    window.fetch = (u, ...r) => String(u).includes('onrender.com') ? Promise.reject(new TypeError('blocked by e2e')) : of(u, ...r);` });
  await nav(base + "/");
  await appReady();
  await click("#loadSampleBtn");
  await waitFor("document.getElementById('result').classList.contains('on') && document.querySelectorAll('#grahaRows tr').length >= 10", 60000, "api-down chart");
  // Poll for the settled state rather than snapshotting once: the
  // audit note flips when the (rejected) cross-check resolves, and
  // on a slow runner a one-shot read can land mid-render (this
  // exact race failed once in CI while passing locally).
  await waitFor("document.getElementById('auditNote').textContent.includes('unavailable') && document.getElementById('statLagna').textContent.includes('Libra')", 30000, "api-down audit note + chart");
  log("phase E: API blocked → chart renders; audit note shows the unavailable state (oracle-only role)",
    (await ev(`document.getElementById('statLagna').textContent`)).includes("Libra"));
  await send("Page.removeScriptToEvaluateOnNewDocument", { identifier: injApi.identifier });

  // Edge births: polar latitude, year 2300, antimeridian — each must
  // render a chart, never a blank or NaN view. Year 1000 is outside
  // Swiss Ephemeris 3's built-in ephemeris (1200–2399 births, no
  // Moshier fallback since Stage 5b): it must be refused with the
  // stated range reason, not approximated.
  await nav(base + "/");
  await appReady();
  await ev(`(() => {
    const set = (id, v) => { const el = document.getElementById(id); el.value = v; el.dispatchEvent(new Event('change', { bubbles: true })); };
    set('placeInput', "Hisar (manual)"); set('latInput', "29.1492"); set('lonInput', "75.7217");
    set('tzSelect', "330"); set('dobInput', "1000-05-15"); set('tobInput', "06:00");
    document.getElementById('kundliForm').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  })()`);
  await waitFor("document.getElementById('formStatus').textContent.includes('outside the ephemeris range')", 30000, "year 1000 refusal");
  log("phase E: edge birth year 1000 refused with the ephemeris-range reason (SE3, no fallback)",
    (await ev(`document.getElementById('formStatus').textContent`)).includes("1200 to 2399"));
  const edgeCases = [
    ["polar (Tromsø, midsummer)", "Tromsø (manual)", "69.6492", "18.9553", "60", "1990-06-21", "12:00"],
    ["year 2300", "Hisar (manual)", "29.1492", "75.7217", "330", "2300-05-15", "06:00"],
    ["antimeridian (lon 179.9)", "Fiji (manual)", "-17.7134", "179.9", "720", "1990-01-15", "08:30"],
  ];
  for (const [label, place, lat, lon, tz, dob, tob] of edgeCases) {
    const jdBefore = await ev(`document.getElementById('rcJd') ? document.getElementById('rcJd').textContent : ''`);
    await ev(`(() => {
      const set = (id, v) => { const el = document.getElementById(id); el.value = v; el.dispatchEvent(new Event('change', { bubbles: true })); };
      set('placeInput', ${JSON.stringify(place)}); set('latInput', ${JSON.stringify(lat)}); set('lonInput', ${JSON.stringify(lon)});
      set('tzSelect', ${JSON.stringify(tz)}); set('dobInput', ${JSON.stringify(dob)}); set('tobInput', ${JSON.stringify(tob)});
      document.getElementById('kundliForm').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    })()`);
    await waitFor(`document.getElementById('result').classList.contains('on') && document.getElementById('rcJd').textContent !== '' && document.getElementById('rcJd').textContent !== ${JSON.stringify(jdBefore)}`, 60000, `edge chart ${label}`);
    log(`phase E: edge birth renders — ${label}`,
      await ev(`!document.getElementById('statLagna').textContent.includes('NaN') && document.getElementById('statLagna').textContent.trim() !== '' && !document.getElementById('statMoon').textContent.includes('NaN')`));
  }

  // ---------- SEO foundation: clean routes + lazy ephemeris ----------
  for (const [route, frag] of [["/panchang", "Daily Panchang"], ["/method", "103-Chart Benchmark"], ["/hi/method", "बेंचमार्क"], ["/ayanamsa-comparison", "True Chitra"]]) {
    await nav(base + route);
    await waitFor(`document.querySelector('h1') && document.querySelector('h1').textContent.length > 3`, 15000, `route ${route}`);
    log(`seo: ${route} is a real static page with an h1`,
      (await ev(`document.querySelectorAll('h1').length`)) === 1 &&
      (await ev(`document.body.textContent.includes(${JSON.stringify(frag)})`)));
  }
  await nav(base + "/?ayanamsa=kp");
  await waitFor("document.getElementById('ayanamsaSelect') && document.getElementById('ayanamsaSelect').value === 'kp'", 15000, "ayanamsa preset");
  log("seo: ?ayanamsa=kp presets the calculator form", true);
  await nav(base + "/");
  await appReady();
  log("seo: lazy ephemeris still boots after first paint (daily renders, worker mode)",
    (await ev(`window.kundliEphem && window.kundliEphem.mode`)) === "worker");

  // ---------- Shell fix (Dec 2026): drawer on an SW-controlled
  // (upgraded) client + the module-dead fallback ----------
  // The owner's iPhone hit a dead hamburger: the app module failed
  // to parse on his Safari (JSON import attributes), so NO app
  // wiring existed at all. These two blocks pin both halves of the
  // fix: the drawer works when the service worker controls the page
  // (the upgraded-client path), and it STILL works with js/app.js
  // blocked outright, via the classic-script shell fallback.
  await nav(base + "/");
  await ev(`(async () => { try { await navigator.serviceWorker.ready; } catch (e) {} return true; })()`);
  await nav(base + "/"); // second load: the SW now controls the page
  await waitFor("!!navigator.serviceWorker.controller", 15000, "SW controlling");
  await click("#drawerBtn");
  log("shellfix: hamburger opens the drawer on an SW-controlled (upgraded) client",
    (await vis("#siteDrawer")) === true && (await vis("#drawerBackdrop")) === true);
  await click("#drawerBackdrop");
  log("shellfix: backdrop tap closes the drawer on the upgraded client",
    (await ev(`document.getElementById('siteDrawer').hidden`)) === true);
  // The SW must be unregistered and its caches cleared first: a
  // controlling service worker serves app.js from its precache when
  // the network request fails, so the module would load anyway and
  // the fallback would (correctly) never engage.
  await ev(`(async () => { const regs = await navigator.serviceWorker.getRegistrations(); await Promise.all(regs.map((r) => r.unregister())); const keys = await caches.keys(); await Promise.all(keys.map((k) => caches.delete(k))); return true; })()`);
  const failHandler = (evMsg) => {
    try {
      const msg = JSON.parse(evMsg.data);
      if (msg.method === "Fetch.requestPaused") {
        send("Fetch.failRequest", { requestId: msg.params.requestId, errorReason: "Failed" }).catch(() => {});
      }
    } catch { /* not a fetch event */ }
  };
  ws.addEventListener("message", failHandler);
  await send("Fetch.enable", { patterns: [{ urlPattern: "*js/app.js", requestStage: "Request" }] });
  await nav(base + "/");
  await send("Fetch.disable").catch(() => {});
  ws.removeEventListener("message", failHandler);
  log("shellfix: the approved privacy sentence shows exactly once on the homepage — in .privacy-line, not duplicated in #formStatus (no 'zero tracking' claim)",
    (await ev(`document.querySelector('.privacy-line').textContent.trim().startsWith('Your birth information stays on your device')`)) === true &&
    (await ev(`!document.getElementById('formStatus').textContent.includes('Your birth information stays')`)) === true &&
    (await ev(`!document.body.innerText.includes('zero tracking') && !document.body.innerText.includes('Zero tracking')`)) === true);
  await click("#drawerBtn");
  log("shellfix: with the app module blocked, the fallback still opens the drawer",
    (await ev(`window.__kvShellLive === undefined`)) === true && (await vis("#siteDrawer")) === true);
  await click("#drawerCloseBtn");
  log("shellfix: fallback close button closes the drawer",
    (await ev(`document.getElementById('siteDrawer').hidden`)) === true);
  await nav(base + "/");
  await appReady();

  // ---------- Full sweep (Dec 2026): stuck states, drawer structure,
  // print isolation ----------
  // 1. The engine status line must HIDE once the engine is ready (the
  // .engine-status{display:flex} rule used to override [hidden] — the
  // line sat on "Loading calculation engine…" forever, engine ready
  // or not).
  await waitFor("window.kundliEphem && window.kundliEphem.mode !== 'starting'", 30000, "engine booted");
  log("sweep: engine status line hides once the engine is ready",
    (await vis("#engineStatus")) === false &&
    (await ev(`document.getElementById('engineStatus').hidden`)) === true);
  // 2. The birth-time-uncertainty note follows its checkbox.
  await ev(`(() => { const c = document.getElementById('unsureCheck'); c.checked = true; c.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  log("sweep: 'not sure of birth time' note appears when the checkbox is ticked",
    (await vis("#unsureNote")) === true);
  await ev(`(() => { const c = document.getElementById('unsureCheck'); c.checked = false; c.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  log("sweep: the note hides again when unticked", (await vis("#unsureNote")) === false);
  // 3. Drawer structure: nav, collapsed Export (exactly 4 actions,
  // new names), Theme + Guides as their own rows, tools index below.
  await click("#drawerBtn");
  log("sweep: Export group is collapsed when the drawer opens",
    (await ev(`document.getElementById('exportMenu').hidden`)) === true);
  await click("#exportBtn");
  log("sweep: Export expands to exactly the 4 export actions with the new print names",
    (await ev(`(() => { const b = [...document.querySelectorAll('#exportMenu > button')]; return b.length === 4 && b.map((x) => x.textContent.trim().replace(/\\s+/g, ' ')).join('|'); })()`))
      === "Copy Data|Share Link|Print chart|Print full report");
  log("sweep: Theme and Guides are top-level drawer rows, not Export children",
    (await ev(`!document.getElementById('themeToggle').closest('#exportMenu') && !!document.getElementById('themeToggle').closest('.drawer-block') && !document.querySelector('.drawer-row-link').closest('#exportMenu')`)) === true);
  log("sweep: drawer Saved Profiles item carries the short label",
    (await ev(`document.getElementById('drawerSavedBtn').textContent.trim()`)) === "Saved Profiles");
  await click("#exportBtn");
  await click("#drawerCloseBtn");
  // 4. Print with no chart: a toast asks for a chart; window.print is
  // never called (the page is never dumped). Start from a truly fresh
  // state first — earlier sections saved profiles, and a restored
  // profile would mean a chart legitimately exists.
  await ev(`localStorage.clear()`);
  await nav(base + "/");
  await appReady();
  await ev(`(() => { window.__printCalled = false; window.print = () => { window.__printCalled = true; window.__printClass = document.body.className; }; })()`);
  await click("#drawerBtn");
  await click("#exportBtn");
  await click("#printBtn");
  await new Promise((r) => setTimeout(r, 400));
  log("sweep: Print chart with no chart shows the generate-first toast and does not print",
    (await ev(`window.__printCalled`)) === false &&
    (await ev(`[...document.querySelectorAll('.toast')].some((t) => t.textContent.includes('Generate your chart first'))`)) === true);
  await click("#drawerCloseBtn");
  // 5. With a chart: Print chart captures the printing-chart state,
  // and under print media only the chart + key results remain.
  await click("#loadSampleBtn");
  await waitFor("document.getElementById('result').classList.contains('on') && document.querySelector('#chartHolder svg')", 60000, "sweep sample chart");
  log("sweep: sign-boundary alert shows for the golden chart (Moon on the Virgo edge)",
    (await vis("#boundaryAlert")) === true &&
    (await ev(`document.getElementById('boundaryAlert').hidden`)) === false);
  await click("#drawerBtn");
  await click("#exportBtn");
  await click("#printBtn");
  log("sweep: Print chart engages the printing-chart isolation state",
    (await ev(`window.__printCalled && window.__printClass.includes('printing-chart')`)) === true);
  await send("Emulation.setEmulatedMedia", { media: "print" });
  log("sweep: print media — chart prints, header/form/footer/other views do not",
    (await ev(`(() => { const visOf = (sel) => { const el = document.querySelector(sel); return el && getComputedStyle(el).display !== 'none' && el.getClientRects().length > 0; }; return visOf('#chartHolder') && !visOf('.site-header') && !visOf('#kundliForm') && !visOf('.site-footer') && !visOf('#daily') && !visOf('#top'); })()`)) === true);
  await ev(`document.body.classList.remove('printing-chart')`);
  // 6. Print full report: only the Janma Patrika prints.
  await click("#drawerBtn");
  await click("#exportBtn");
  await click("#printReportBtn");
  log("sweep: Print full report builds the Janma Patrika and engages printing-report",
    (await ev(`window.__printClass.includes('printing-report') && document.getElementById('janmaReport').innerHTML.includes('Janma Patrika')`)) === true);
  log("sweep: print media — only the report prints (result section hidden)",
    (await ev(`(() => { const jr = document.getElementById('janmaReport'); const res = document.getElementById('result'); return getComputedStyle(jr).display !== 'none' && getComputedStyle(res).display === 'none'; })()`)) === true);
  await ev(`(() => { document.body.classList.remove('printing-report'); const jr = document.getElementById('janmaReport'); jr.hidden = true; })()`);
  await send("Emulation.setEmulatedMedia", { media: "" });
  await click("#drawerCloseBtn");
  // 7. Method filter empty state: hidden by default, shown only for a
  // genuinely empty filter, hidden again after reset.
  await click('[data-view="method"]');
  log("sweep: Method 'no topics match' state is hidden by default",
    (await vis("#accEmpty")) === false);
  await ev(`(() => { const s = document.getElementById('accSearch'); s.value = 'zzzz-no-such-topic'; s.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  log("sweep: the empty state appears only when the filter truly matches nothing",
    (await vis("#accEmpty")) === true);
  await click("#accReset");
  log("sweep: reset hides the empty state again", (await vis("#accEmpty")) === false);
  await click('[data-view="calculator"]');
  // 8. Matching mode row stays hidden until a match is computed.
  await click('[data-view="matching"]');
  log("sweep: matching mode row is hidden before any match is computed",
    (await vis("#matchModeRow")) === false &&
    (await ev(`document.getElementById('matchModeRow').hidden`)) === true);
  await click('[data-view="calculator"]');

  // ---------- Stage 1 bug-fix regressions ----------
  // (1) No literal "undefined" / "NaN" / "0-00-00" in the Dasha pack
  // or Daily rendered text (signName name-vs-index, Chandra Bala
  // index, eclipse local-time format).
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  await nav(base + "/");
  await appReady();
  await click("#loadSampleBtn");
  await waitFor("document.querySelectorAll('#charaTable tbody tr').length === 12 && document.getElementById('munthaLine').textContent.length > 10 && document.getElementById('chandraBlock').textContent.length > 10", 60000, "stage1 sample dasha+daily");
  const stage1Text = await ev(`(() => {
    const ids = ['charaTable', 'kalachakraTable', 'sudarshanaTable', 'argalaTable', 'varshaReturnLine', 'munthaLine', 'jaiminiLine'];
    const dasha = ids.map((id) => document.getElementById(id)?.textContent || '').join(' ');
    const daily = document.getElementById('daily').textContent;
    return { dasha, daily, chandra: document.getElementById('chandraBlock').textContent, grahan: document.getElementById('grahanBlock').textContent };
  })()`);
  log("stage1: Dasha pack text has no undefined/NaN (Chara/Kalachakra/Sudarshana/Argala/Varsha/Muntha)",
    !/undefined|NaN/.test(stage1Text.dasha) && stage1Text.dasha.includes("Muntha"), stage1Text.dasha.slice(0, 120));
  log("stage1: Daily text has no undefined/NaN/0-00-00 (Chandra Bala + eclipses)",
    !/undefined|NaN|0-00-00/.test(stage1Text.daily) && /\d+(st|nd|rd|th)/.test(stage1Text.chandra) &&
    /\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(stage1Text.grahan), stage1Text.grahan.slice(0, 120));

  // (2) Deep links survive the returning-user profile restore: the
  // sample generation above seeded an active profile, so /#matching
  // must stay on Matching (hash intact) while the chart regenerates
  // behind it; a plain / still restores to Calculator with chart.
  log("stage1: active profile seeded for deep-link checks",
    await ev(`JSON.parse(localStorage.getItem('kv-profiles') || '[]').length >= 1 && !!localStorage.getItem('kv-active-profile')`));
  await nav(base + "/#matching");
  await waitFor("document.getElementById('result').classList.contains('on') && document.querySelectorAll('#grahaRows tr').length >= 10", 60000, "stage1 matching restore compute");
  log("stage1: /#matching deep link stays on Matching after profile restore (hash intact)",
    (await vis("#matching")) === true && (await vis("#top")) === false &&
    (await ev(`location.hash`)) === "#matching");
  await nav(base + "/#sec-palmistry");
  await waitFor("document.getElementById('result').classList.contains('on') && document.querySelectorAll('#grahaRows tr').length >= 10", 60000, "stage1 sec restore compute");
  log("stage1: /#sec-palmistry deep link stays on Method after profile restore (hash intact)",
    (await vis("#method")) === true && (await ev(`location.hash`)) === "#sec-palmistry" &&
    (await ev(`document.getElementById('sec-palmistry').classList.contains('open')`)) === true);
  await nav(base + "/");
  await waitFor("document.getElementById('result').classList.contains('on') && document.querySelectorAll('#grahaRows tr').length >= 10", 60000, "stage1 plain restore");
  log("stage1: plain / restores to Calculator with the chart",
    (await vis("#top")) === true && (await vis("#matching")) === false &&
    (await ev(`document.getElementById('statMoon').textContent`)).includes("Virgo"));

  // (3) Place dropdowns on Matching Partner A/B and Daily (the old
  // native datalist lived inside #matching, so Daily never got
  // suggestions): typing opens the list, picking fills coordinates.
  await click('[data-view="matching"]');
  await ev(`(() => { const i = document.getElementById('g-place'); i.value = 'Mum'; i.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await waitFor("document.getElementById('g-cityList').classList.contains('open') && [...document.querySelectorAll('#g-cityList li')].some((li) => li.textContent.trim() === 'Mumbai, Maharashtra')", 10000, "g-place dropdown");
  await ev(`[...document.querySelectorAll('#g-cityList li')].find((li) => li.textContent.trim() === 'Mumbai, Maharashtra').click()`);
  log("stage1: Matching Partner A place dropdown opens for 'Mum' and fills Mumbai coordinates",
    (await ev(`document.getElementById('g-place').value`)) === "Mumbai, Maharashtra" &&
    (await ev(`document.getElementById('g-lat').value`)) === "19.076" &&
    (await ev(`document.getElementById('g-lon').value`)) === "72.8777");
  await ev(`(() => { const i = document.getElementById('b-place'); i.value = 'Del'; i.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await waitFor("document.getElementById('b-cityList').classList.contains('open') && [...document.querySelectorAll('#b-cityList li')].some((li) => li.textContent.trim() === 'Delhi, Delhi')", 10000, "b-place dropdown");
  await ev(`[...document.querySelectorAll('#b-cityList li')].find((li) => li.textContent.trim() === 'Delhi, Delhi').click()`);
  log("stage1: Matching Partner B place dropdown opens for 'Del' and fills Delhi coordinates",
    (await ev(`document.getElementById('b-place').value`)) === "Delhi, Delhi" &&
    (await ev(`document.getElementById('b-lat').value`)) === "28.6139" &&
    (await ev(`document.getElementById('b-lon').value`)) === "77.209");
  await click('[data-view="daily"]');
  await ev(`(() => { const i = document.getElementById('d-place'); i.value = 'Del'; i.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await waitFor("document.getElementById('d-cityList').classList.contains('open') && [...document.querySelectorAll('#d-cityList li')].some((li) => li.textContent.trim() === 'Delhi, Delhi')", 10000, "d-place dropdown");
  await ev(`[...document.querySelectorAll('#d-cityList li')].find((li) => li.textContent.trim() === 'Delhi, Delhi').click()`);
  log("stage1: Daily place dropdown opens for 'Del' and fills Delhi coordinates",
    (await ev(`document.getElementById('d-place').value`)) === "Delhi, Delhi" &&
    (await ev(`document.getElementById('d-lat').value`)) === "28.6139" &&
    (await ev(`document.getElementById('d-lon').value`)) === "77.209");
  log("stage1: no native places datalist remains",
    (await ev(`document.getElementById('places-list') === null && !document.getElementById('g-place').hasAttribute('list') && !document.getElementById('d-place').hasAttribute('list')`)) === true);

  // (4) D9 table consistency: sign, degree AND nakshatra-pada are
  // navamsa-derived (sample chart: Lagna Libra 15° Swati -> D9
  // Aquarius 19° Shatabhisha Pada 4; Mars Aries 25° Bharani -> D9
  // Scorpio 23° Jyeshtha Pada 3), headers/caption labelled D9, and
  // switching back to D1 restores the D1 values and headers.
  await click('[data-view="calculator"]');
  const rowText = (name) => ev(`(() => { const tr = [...document.querySelectorAll('#grahaRows tr')].find((r) => r.querySelector('th').textContent.startsWith(${JSON.stringify(name)})); return tr ? tr.textContent.replace(/\\s+/g, ' ') : ''; })()`);
  await click('[data-div="D9"]');
  const d9Head = await ev(`document.querySelector('#grahaTable thead').textContent + '|' + document.getElementById('grahaCaption').textContent`);
  const d9Lagna = await rowText("Lagna");
  const d9Mars = await rowText("Mars");
  log("stage1: D9 headers + caption are labelled D9", d9Head.includes("D9"), d9Head.slice(0, 100));
  log("stage1: D9 Lagna row is navamsa-derived (Aquarius 19° Shatabhisha Pada 4)",
    d9Lagna.includes("Aquarius") && d9Lagna.includes("19°") && d9Lagna.includes("Shatabhisha") && d9Lagna.includes("Pada 4"), d9Lagna);
  log("stage1: D9 Mars row is navamsa-derived (Scorpio 23° Jyeshtha Pada 3)",
    d9Mars.includes("Scorpio") && d9Mars.includes("23°") && d9Mars.includes("Jyeshtha") && d9Mars.includes("Pada 3"), d9Mars);
  await click('[data-div="D1"]');
  const d1Head = await ev(`document.querySelector('#grahaTable thead').textContent + '|' + document.getElementById('grahaCaption').textContent`);
  const d1Lagna = await rowText("Lagna");
  const d1Mars = await rowText("Mars");
  log("stage1: back to D1 restores D1 values + headers (Lagna Libra 15° Swati, Mars Aries 25° Bharani)",
    !d1Head.includes("D9") && d1Lagna.includes("Libra") && d1Lagna.includes("15°") && d1Lagna.includes("Swati") &&
    d1Mars.includes("Aries") && d1Mars.includes("25°") && d1Mars.includes("Bharani"), d1Lagna + " // " + d1Mars);

  // (4b) Stage 6 design polish: skeleton appears during compute and
  // disappears after, result reveal class is applied, seg thumb
  // slides to the pressed button, focus-visible ring is the system
  // 3px ring, and reduced-motion emulation kills the motion.
  // Pin no-preference first: kvEnter is a deliberate no-op under
  // prefers-reduced-motion, so on a runner whose default is
  // "reduce" the reveal class would legitimately never appear and
  // the wait below would hang on a state the design forbids.
  // Emulating no-preference exercises the motion path everywhere;
  // the reduce path is emulated explicitly further down.
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "no-preference" }] });
  // Arm + trigger atomically in ONE evaluate, and judge mutation
  // RECORDS (oldValue), not the state at callback time. The old
  // shape — arm in one evaluate, click in another, callbacks that
  // read current state — could miss both flips (skeleton/reveal
  // added and removed before the observer microtask is delivered,
  // or a background profile-restore compute settling in the gap)
  // and then hang the full wait in CI even though the recompute
  // had finished. computeFromForm runs synchronously through
  // kvSkeleton(true) before its first await, so the post-click
  // read inside the same evaluate proves the skeleton appeared
  // for THIS recompute even if it is gone by the next poll.
  const stage6Trigger = await ev(`(() => {
    window.__kvSkelSeen = false; window.__kvRevealSeen = false;
    const sk = document.getElementById('chartSkeleton');
    const result = document.getElementById('result');
    window.__kvStage6Obs = [
      new MutationObserver((recs) => {
        // hidden added (oldValue null) proves it was shown before
        // that record, even if shown+hidden both precede delivery.
        if (!sk.hidden || recs.some((r) => r.oldValue === null)) window.__kvSkelSeen = true;
      }),
      new MutationObserver((recs) => {
        // A record whose oldValue carries kv-reveal proves the
        // class was applied, even if already removed by delivery.
        if (result.classList.contains('kv-reveal') || recs.some((r) => (r.oldValue || '').includes('kv-reveal'))) window.__kvRevealSeen = true;
      }),
    ];
    window.__kvStage6Obs[0].observe(sk, { attributes: true, attributeFilter: ['hidden'], attributeOldValue: true });
    window.__kvStage6Obs[1].observe(result, { attributes: true, attributeFilter: ['class'], attributeOldValue: true });
    document.getElementById('loadSampleBtn').click();
    if (!sk.hidden) window.__kvSkelSeen = true;
    return { skelAtTrigger: window.__kvSkelSeen, btnDisabledAtTrigger: document.getElementById('submitBtn').disabled };
  })()`);
  // Wait for the observer flags themselves: the settled-state
  // condition alone is already true from the previous chart, so it
  // would return before this compute even starts. On timeout, fail
  // these two checks with a state dump instead of aborting the
  // whole suite as a harness exception, so CI shows WHICH flag or
  // state never flipped and the remaining checks still run.
  let stage6Settled = true;
  try {
    await waitFor("window.__kvSkelSeen && window.__kvRevealSeen && document.getElementById('chartSkeleton').hidden && !document.getElementById('submitBtn').disabled", 90000, "stage6 recompute settled");
  } catch { stage6Settled = false; }
  const stage6State = await ev(`(() => { const s = { skelSeen: !!window.__kvSkelSeen, revealSeen: !!window.__kvRevealSeen,
    skeletonHidden: document.getElementById('chartSkeleton').hidden,
    submitDisabled: document.getElementById('submitBtn').disabled,
    formStatus: document.getElementById('formStatus').textContent,
    reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
    trigger: ${JSON.stringify(stage6Trigger)} };
    (window.__kvStage6Obs || []).forEach((o) => o.disconnect()); delete window.__kvStage6Obs; return s; })()`);
  log("stage6: chart skeleton appeared during compute and is hidden after",
    stage6Settled && stage6State.skelSeen && stage6State.skeletonHidden,
    stage6Settled ? "" : JSON.stringify(stage6State));
  log("stage6: result reveal class applied after generate (and skeletons exist for matching/daily)",
    stage6Settled && stage6State.revealSeen &&
    (await ev(`!!(document.getElementById('matchSkeleton') && document.getElementById('dailySkeleton'))`)) === true,
    stage6Settled ? "" : JSON.stringify(stage6State));
  const segGeom = () => ev(`(() => { const seg = document.querySelector('[data-div="D1"]').closest('.seg');
    const thumb = seg.querySelector('.kv-seg-thumb');
    const btn = seg.querySelector('button[aria-pressed="true"]');
    const tr = thumb.getBoundingClientRect(), br = btn.getBoundingClientRect();
    return { ready: seg.classList.contains('kv-seg-ready'), dw: Math.abs(tr.width - br.width),
             dx: Math.abs(tr.left - br.left), pressed: btn.dataset.div }; })()`);
  await new Promise((r) => setTimeout(r, 400));
  const segD1 = await segGeom();
  await click('[data-div="D9"]');
  await new Promise((r) => setTimeout(r, 450));
  const segD9 = await segGeom();
  log("stage6: seg thumb sits on the pressed button and slides D1 -> D9",
    segD1.ready && segD1.pressed === "D1" && segD1.dw <= 2 && segD1.dx <= 2 &&
    segD9.ready && segD9.pressed === "D9" && segD9.dw <= 2 && segD9.dx <= 2,
    JSON.stringify({ segD1, segD9 }));
  await click('[data-div="D1"]');
  await new Promise((r) => setTimeout(r, 400));
  log("stage6: focus-visible ring is 3px solid on a seg button",
    await ev(`(() => { const b = document.querySelector('[data-div="D1"]');
      b.focus({ focusVisible: true }); const cs = getComputedStyle(b);
      return cs.outlineStyle === 'solid' && cs.outlineWidth === '3px'; })()`));
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  await new Promise((r) => setTimeout(r, 200));
  log("stage6: reduced-motion emulation disables transitions/animations + smooth scroll",
    await ev(`(() => { const btn = getComputedStyle(document.getElementById('submitBtn'));
      const bar = getComputedStyle(document.querySelector('#chartSkeleton .kv-skel-bar'));
      const thumb = getComputedStyle(document.querySelector('.kv-seg-thumb'));
      return matchMedia('(prefers-reduced-motion: reduce)').matches &&
        btn.transitionDuration === '0s' && bar.animationName === 'none' &&
        thumb.transitionDuration === '0s' &&
        getComputedStyle(document.documentElement).scrollBehavior === 'auto'; })()`));
  // Restore via explicit no-preference (not just clearing the
  // emulation): on a "reduce"-default runner, clearing would land
  // back on reduce and this check would fail on the environment,
  // not the CSS. Clear afterwards so later sections see the
  // runner default again.
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "no-preference" }] });
  await new Promise((r) => setTimeout(r, 200));
  log("stage6: motion restored when reduced-motion emulation clears (no-preference)",
    await ev(`getComputedStyle(document.getElementById('submitBtn')).transitionDuration !== '0s'`));
  await send("Emulation.setEmulatedMedia", { features: [] });

  // (5) 540px: nothing clips past its panel — Rashifal Yearly
  // button, intake time-of-birth, Matching Partner A time.
  await send("Emulation.setDeviceMetricsOverride", { width: 540, height: 800, deviceScaleFactor: 1, mobile: true });
  await nav(base + "/#daily");
  await appReady();
  const yearlyGeom = await ev(`(() => { const b = document.getElementById('rfBtnYearly').getBoundingClientRect(); const p = document.getElementById('rashifalPanel').getBoundingClientRect(); return { btn: b.right, panel: p.right, scrollW: document.documentElement.scrollWidth }; })()`);
  log("stage1: 540px Yearly button right edge inside its panel",
    yearlyGeom.btn <= yearlyGeom.panel + 1 && yearlyGeom.btn <= 540,
    `btn=${Math.round(yearlyGeom.btn)} panel=${Math.round(yearlyGeom.panel)} scrollW=${yearlyGeom.scrollW}`);
  await click('[data-view="calculator"]');
  const tobGeom = await ev(`(() => { const b = document.getElementById('tobInput').getBoundingClientRect(); const p = document.getElementById('kundliForm').getBoundingClientRect(); return { btn: b.right, panel: p.right }; })()`);
  log("stage1: 540px time-of-birth right edge inside the intake card",
    tobGeom.btn <= tobGeom.panel + 1 && tobGeom.btn <= 540,
    `tob=${Math.round(tobGeom.btn)} card=${Math.round(tobGeom.panel)}`);
  await click('[data-view="matching"]');
  const gTimeGeom = await ev(`(() => { const el = document.getElementById('g-time'); const b = el.getBoundingClientRect(); const p = el.closest('.panel').getBoundingClientRect(); return { btn: b.right, panel: p.right }; })()`);
  log("stage1: 540px Partner A time right edge inside its panel",
    gTimeGeom.btn <= gTimeGeom.panel + 1 && gTimeGeom.btn <= 540,
    `g-time=${Math.round(gTimeGeom.btn)} panel=${Math.round(gTimeGeom.panel)}`);
  await ev(`localStorage.removeItem('kv-profiles'); localStorage.removeItem('kv-active-profile');`);

  log("zero page errors across the whole run", exceptions.length === 0, exceptions.slice(0, 2).join(" | "));
} catch (e) {
  log("E2E harness exception", false, e.message);
} finally {
  console.log("E2E-TABS\n" + out.join("\n"));
  console.log(`\n== e2e-tabs: ${pass} passed, ${fail} failed ==`);
  try { proc.kill(); } catch { /* already gone */ }
  server.close();
  process.exit(fail ? 1 : 0);
}
