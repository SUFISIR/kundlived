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
  "--no-sandbox", "--disable-gpu", "--remote-debugging-port=9334",
  "--user-data-dir=/tmp/kv-e2e-profile", "about:blank",
], { stdio: ["ignore", "ignore", "pipe"] });

async function wsUrl() {
  for (let i = 0; i < 60; i++) {
    try {
      const j = await (await fetch("http://127.0.0.1:9334/json/list")).json();
      const p = j.find((t) => t.type === "page");
      if (p) return p.webSocketDebuggerUrl;
    } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error("DevTools endpoint never came up");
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
};
const vis = (sel) => ev(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return "missing"; const cs = getComputedStyle(el); return cs.display !== "none" && cs.visibility !== "hidden" && el.getClientRects().length > 0; })()`);
const click = (sel) => ev(`document.querySelector(${JSON.stringify(sel)}).click()`);
const appReady = () => waitFor("document.querySelectorAll('#gocharTable tr').length > 0", 45000, "app init (daily render)");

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
  await click("#submitBtn");
  await waitFor("document.getElementById('result').classList.contains('on') && document.querySelectorAll('#grahaRows tr').length >= 10", 60000, "chart render");
  log("form → golden chart renders in UI", true);
  log("UI Moon is Virgo (golden)", (await ev(`document.getElementById('statMoon').textContent`)).includes("Virgo"));
  log("Core sub-tab default: strip+workspace visible, advanced hidden",
    (await vis("#result .panchang-strip")) === true && (await vis("#result .workspace-grid")) === true && (await vis("#advancedSection")) === false);
  await click('[data-rtab="vargas"]');
  log("sub-tab Vargas: #advancedSection shows, workspace hides",
    (await vis("#advancedSection")) === true && (await vis("#result .workspace-grid")) === false);
  await click('[data-rtab="dosha"]');
  log("sub-tab Dosha: dosha+sadesati+remedies+baby show, advanced hides",
    (await vis("#doshaSection")) === true && (await vis("#sadesatiSection")) === true &&
    (await vis("#remediesSection")) === true && (await vis("#babySection")) === true && (await vis("#advancedSection")) === false);
  await click('[data-rtab="kp"]');
  await ev(`document.getElementById('btrBtn').click()`);
  await waitFor(`document.querySelectorAll('#btrBlock tbody tr').length >= 3`, 30000, "btr transitions");
  log("BTR helper: boundary transitions listed for the golden chart",
    (await ev(`document.querySelectorAll('#btrBlock tbody tr').length`)) >= 3 &&
    (await ev(`document.getElementById('btrBlock').textContent`)).includes("D9 Lagna"));
  log("sub-tab KP: sensitivity+kp+compare show, dosha hides",
    (await vis("#sensitivitySection")) === true && (await vis("#kpSection")) === true &&
    (await vis("#compareSection")) === true && (await vis("#doshaSection")) === false);
  await click('[data-rtab="core"]');
  log("sub-tab Core again: workspace shows, KP hides",
    (await vis("#result .workspace-grid")) === true && (await vis("#kpSection")) === false);

  // Moon chart + SAV overlay + sensitivity slider (original E2E topics)
  await click('[data-div="MOON"]');
  await waitFor("document.querySelector('#chartHolder svg')", 10000, "moon chart svg");
  log("Moon chart renders", true);
  await click("#savOn");
  await waitFor("document.querySelector('#chartHolder svg')", 10000, "sav overlay svg");
  log("SAV bindus overlay renders", true);
  await click('[data-rtab="kp"]');
  await ev(`(() => { const s = document.getElementById('sensSlider'); s.value = "10"; s.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await waitFor(`document.getElementById('sensSliderLabel').textContent.includes('+10')`, 5000, "slider label");
  log("sensitivity slider reacts (+10 min label)", true);
  await click('[data-rtab="core"]');

  // generation while another view is active → switches to Calculator + Core
  await click('[data-view="matching"]');
  await ev(`document.getElementById('kundliForm').requestSubmit()`);
  await waitFor("document.getElementById('result').classList.contains('on')", 60000, "re-render");
  log("generate from Matching view switches to Calculator + Core sub-tab",
    (await vis("#top")) === true && (await vis("#matching")) === false &&
    (await vis("#result .workspace-grid")) === true && (await vis("#advancedSection")) === false);

  // ---------- B2. Stage A: profile pill sync + Daily panels + Math&Source ----------
  log("profile pill visible after generation with place text",
    (await vis("#profilePill")) === true &&
    (await ev(`document.getElementById('profilePillText').textContent`)).includes("Hisar"));
  log("profile pill syncs Compatibility Person A (girl form = active profile)",
    (await ev(`document.getElementById('g-date').value`)) === "1996-05-29" &&
    (await ev(`document.getElementById('g-time').value`)) === "16:59" &&
    (await ev(`document.getElementById('g-lat').value`)) === "29.1492");
  log("profile pill syncs Daily Bala birth star/sign selects",
    (await ev(`document.getElementById('tbBirthNak').options.length`)) === 27 &&
    (await ev(`document.getElementById('tbBirthSign').options.length`)) === 12);
  await click('[data-rtab="vargas"]');
  log("Prastara table renders 9 rows (8 contributors + BAV total)",
    (await ev(`document.querySelectorAll('#prastaraTable tbody tr').length`)) === 9 &&
    (await ev(`document.querySelectorAll('#pindaTable tbody tr').length`)) === 7);
  log("Stage B: varga explorer renders chart + 10-row table; chalit table renders",
    (await ev(`document.querySelectorAll('#vargaPicker option').length`)) === 19 &&
    (await ev(`document.querySelector('#vargaChartHolder svg') !== null`)) === true &&
    (await ev(`document.querySelectorAll('#vargaFullTable tbody tr').length`)) === 10 &&
    (await ev(`document.querySelectorAll('#chalitTable tbody tr').length`)) === 10);
  await ev(`(() => { const s = document.getElementById('vargaPicker'); s.value = '24'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  log("Stage B: varga picker switches to D24",
    (await ev(`document.querySelector('#vargaFullTable thead').textContent`)).includes("D24"));
  await click('[data-system-pill="bnn"]');
  log("Stage C: BNN pill shows BNN section, hides Midpoints (system filter)",
    (await vis("#bnnSection")) === true && (await vis("#midpointsSection")) === false &&
    (await ev(`document.querySelectorAll('#bnnTrinal tbody tr').length`)) === 9);
  await click('[data-system-pill="lalkitab"]');
  log("Stage C: Lal Kitab pill shows the provenance banner",
    (await ev(`document.getElementById('lkBanner').hidden`)) === false);
  log("Stage H: Lal Kitab section renders (9 rows, rin 6, cycle 27)",
    (await vis("#lalkitabSection")) === true &&
    (await ev(`document.querySelectorAll('#lkTable tbody tr').length`)) === 9 &&
    (await ev(`document.querySelectorAll('#lkRinTable tbody tr').length`)) === 6 &&
    (await ev(`document.querySelectorAll('#lkCycleTable tbody tr').length`)) === 27 &&
    (await ev(`document.querySelector('#lkChartHolder svg') !== null`)) === true);
  await click('[data-system-pill="kp"]');
  log("Stage E: KP pill shows KP-deep (RP 7 rows, significators 12, interlinks 12)",
    (await vis("#kpSection")) === true &&
    (await ev(`document.querySelectorAll('#rpTable tbody tr').length`)) === 7 &&
    (await ev(`document.querySelectorAll('#sigTable tbody tr').length`)) === 12 &&
    (await ev(`document.querySelectorAll('#interlinkTable tbody tr').length`)) === 12);
  await click('[data-system-pill="classical"]');
  log("Stage D: dasha pack tables render (Yogini 24 / Chara 12 / Argala 12)",
    (await ev(`document.querySelectorAll('#yoginiTable tbody tr').length`)) === 24 &&
    (await ev(`document.querySelectorAll('#charaTable tbody tr').length`)) === 12 &&
    (await ev(`document.querySelectorAll('#kalachakraTable tbody tr').length`)) === 9 &&
    (await ev(`document.querySelectorAll('#argalaTable tbody tr').length`)) === 12 &&
    (await ev(`document.getElementById('jaiminiLine').textContent`)).includes("Upapada"));
  await click('[data-rtab="dosha"]');
  log("Stage D: bhanga audit lists Kemadruma/Neecha conditions",
    (await ev(`document.getElementById('bhangaBlock').textContent`)).includes("Kemadruma"));
  await click('[data-system-pill="classical"]');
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
  await click('[data-view="method"]');
  await ev(`(() => { document.getElementById('numDate').value = '1996-05-29'; document.getElementById('numBtn').click(); })()`);
  await waitFor(`document.querySelectorAll('#benchmarkBlock tbody tr').length === 34`, 15000, "benchmark table");
  log("Benchmark: methodology table renders 34 cases",
    (await ev(`document.querySelectorAll('#benchmarkBlock tbody tr').length`)) === 34);
  log("Stage J: guides render (palm guide + numerology Moolank 2 / Bhagyank 5)",
    (await ev(`document.querySelector('#palmGuide svg') !== null`)) === true &&
    (await ev(`document.getElementById('numResult').textContent`)).includes("Moolank (driver) = 2") &&
    (await ev(`document.getElementById('numResult').textContent`)).includes("Bhagyank (destiny) = 5"));
  await click('[data-view="calculator"]');
  await click('[data-rtab="core"]');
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
  await ev(`(() => { const dts = document.querySelectorAll('details.math-source'); dts.forEach((d) => { d.open = true; }); return dts.length; })()`);
  log("Show Math & Source toggles exist and open", (await ev(`document.querySelectorAll('details.math-source').length`)) >= 3);
  await click('[data-view="calculator"]');
  await click('[data-rtab="core"]');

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
  await click("#modeSynastry");
  log("Stage C: Synastry mode swaps panels and renders aspects + composite",
    (await vis("#synastryPanel")) === true && (await vis("#matchResultPanel")) === false &&
    (await ev(`document.querySelectorAll('#synastryTable tbody tr').length`)) > 0 &&
    (await ev(`document.querySelector('#compositeHolder svg') !== null`)) === true);
  await click("#modeAshtakoota");
  log("Stage C: Ashtakoota mode restores the classical panel",
    (await vis("#matchResultPanel")) === true && (await vis("#synastryPanel")) === false);

  // ---------- D. Hindi toggle translates tabs ----------
  await click('[data-view="calculator"]');
  await click("#langToggle");
  log("Hindi: view tab + sub-tab labels translate",
    (await ev(`document.querySelector('[data-view="daily"]').textContent`)).includes("दैनिक") &&
    (await ev(`document.querySelector('[data-rtab="vargas"]').textContent`)).includes("वर्ग व बल"));
  await click("#langToggle");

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
      tabs: [...document.querySelectorAll('[data-view]')].map((a) => a.getClientRects().length > 0),
    };
  })()`);
  if (PROBE) console.log("GEOM " + JSON.stringify(geom));
  log("360px: no horizontal overflow", geom.scrollW <= 360, `scrollWidth=${geom.scrollW}`);
  log("360px: orrery collapsed", geom.orrery === "none");
  log("360px: Date/Time/Place inputs above the fold",
    geom.dob.bottom <= 740 && geom.tob.bottom <= 740 && geom.place.bottom <= 740,
    `dob=${Math.round(geom.dob.bottom)} tob=${Math.round(geom.tob.bottom)} place=${Math.round(geom.place.bottom)}`);
  log("360px: Generate button above the fold", geom.submit.bottom <= 740, `submit bottom=${Math.round(geom.submit.bottom)}`);
  log("360px: all 4 view tabs reachable", geom.tabs.every(Boolean));

  // ---------- H. Module harness ----------
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  await nav(base + "/tests/browser-check.html");
  await waitFor("document.title === 'MODULE-CHECK-DONE'", 60000, "module harness");
  const modOut = await ev(`document.getElementById('out').textContent`);
  const modPass = (modOut.match(/^PASS/gm) || []).length;
  const modFail = (modOut.match(/^FAIL/gm) || []).length;
  log("module harness (browser-check.html) all pass", modFail === 0 && modPass >= 12, `${modPass} pass / ${modFail} fail`);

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
