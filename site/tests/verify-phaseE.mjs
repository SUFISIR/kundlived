#!/usr/bin/env node
/**
 * verify-phaseE.mjs — Phase E (Strength): GeoNames gazetteer,
 * WASM diet, robustness guards.
 *
 *  - Gazetteer data integrity: index.json counts agree with the
 *    shard files on disk; every shard is well-formed GeoNames
 *    CC BY 4.0 data with in-range coordinates and valid indices.
 *  - Search behaviour through the REAL js/gazetteer.js (fetch is
 *    stubbed to read the shards from disk): renamed cities resolve
 *    (Solapur→Sholapur, Banaras→Varanasi, Bombay→Mumbai,
 *    Panaji→Panjim), a small Haryana town resolves with its IANA
 *    zone, nonsense resolves to nothing, duplicates collapse.
 *  - The gazetteer's Hisar zone drives js/tz.js to the wartime
 *    +6:30 offset for a 1943 birth — the new path end to end.
 *  - places.js: the curated 95 are intact and always win over the
 *    session registry; registerPlace/findPlace round-trip works.
 *  - tzdb single source: TZDB_SOURCE_LABEL lives in tz.js and the
 *    receipt in app.js uses it (no scattered literal).
 *  - Vendored engine (Stage 5b): the swe3wasm 3.2.0 package files
 *    are present with the expected sizes, the version strings in
 *    app.js / NOTICE agree, and the licence texts ship beside them.
 *  - Service worker: gazetteer.js is in the app-shell precache;
 *    the place shards are NOT (runtime cache only).
 */
import { readFile, readdir } from "node:fs/promises";

let pass = 0, fail = 0;
const check = (name, cond, extra = "") => {
  if (cond) { pass++; console.log("PASS", name); }
  else { fail++; console.log("FAIL", name, extra); }
};

// fetch stub so js/gazetteer.js can load shards from disk
const siteRoot = new URL("../", import.meta.url);
globalThis.fetch = async (url) => {
  try {
    const body = await readFile(new URL(url, siteRoot));
    return { ok: true, json: async () => JSON.parse(body.toString("utf-8")) };
  } catch {
    return { ok: false, json: async () => null };
  }
};

const { PLACES, findPlace, registerPlace } = await import("../js/places.js");
const { searchGazetteer, normPlaceName } = await import("../js/gazetteer.js");
const { tzOffsetMinutesFor, TZDB_SOURCE_LABEL } = await import("../js/tz.js");

// ---------- gazetteer data integrity ----------
const dataDir = new URL("../data/places/", import.meta.url);
const index = JSON.parse(await readFile(new URL("index.json", dataDir), "utf-8"));
check("gazetteer: index.json attribution names GeoNames + CC BY 4.0",
  /GeoNames/.test(index.attribution) && /CC BY 4\.0/.test(index.attribution));
const files = (await readdir(dataDir)).filter((f) => f.endsWith(".json") && f !== "index.json");
check("gazetteer: shard file count == index count",
  files.length === index.counts.shards && index.shards.length === files.length,
  `${files.length} vs ${index.counts.shards}`);
check("gazetteer: dataset is the full scoped set (>60k places)",
  index.counts.places > 60000, String(index.counts.places));
let rows = 0, malformed = 0;
for (const f of files) {
  const doc = JSON.parse(await readFile(new URL(f, dataDir), "utf-8"));
  if (doc.src !== "GeoNames" || doc.lic !== "CC BY 4.0" || !Array.isArray(doc.r) || !Array.isArray(doc.z)) malformed++;
  for (const row of doc.places) {
    rows++;
    const [name, ri, lat, lon, zi, pop] = row;
    if (typeof name !== "string" || !name || ri < 0 || ri >= doc.r.length ||
        !(lat >= -90 && lat <= 90) || !(lon >= -180 && lon <= 180) ||
        zi < 0 || zi >= doc.z.length || !(pop >= 0)) malformed++;
  }
}
check("gazetteer: every shard carries the GeoNames CC BY 4.0 header", malformed === 0, `${malformed} problems`);
check("gazetteer: shard rows sum to the index row count", rows === index.counts.rows, `${rows} vs ${index.counts.rows}`);

// ---------- search behaviour (real module) ----------
const fateh = await searchGazetteer("Fatehabad");
check("gazetteer: 'Fatehabad' resolves to the Haryana town with Asia/Kolkata",
  fateh.length > 0 && fateh[0].state === "Haryana" && fateh[0].iana === "Asia/Kolkata",
  JSON.stringify(fateh[0] || null));
const solapur = await searchGazetteer("Solapur");
check("gazetteer: 'Solapur' finds GeoNames' Sholapur (Maharashtra)",
  solapur.length > 0 && solapur[0].name === "Sholapur" && solapur[0].state === "Maharashtra");
const banaras = await searchGazetteer("Banaras");
check("gazetteer: 'Banaras' finds Varanasi",
  banaras.length > 0 && banaras[0].name === "Varanasi");
const bombay = await searchGazetteer("Bombay");
check("gazetteer: 'Bombay' finds Mumbai",
  bombay.length > 0 && bombay[0].name === "Mumbai");
const panaji = await searchGazetteer("Panaji");
check("gazetteer: 'Panaji' finds Panjim (Goa)",
  panaji.length > 0 && panaji[0].name === "Panjim" && panaji[0].state === "Goa");
const toronto = await searchGazetteer("Toronto");
check("gazetteer: 'Toronto' includes the America/Toronto hit",
  toronto.some((h) => h.iana === "America/Toronto"));
const hisarHits = await searchGazetteer("Hisar");
check("gazetteer: duplicate index rows collapse to one Hisar hit",
  hisarHits.filter((h) => h.name === "Hisar" && h.state === "Haryana").length === 1,
  `${hisarHits.length} hits`);
check("gazetteer: nonsense query resolves to nothing",
  (await searchGazetteer("Zxqwv")).length === 0);
check("gazetteer: one-character query is not searched",
  (await searchGazetteer("a")).length === 0);
check("gazetteer: normPlaceName strips diacritics, case and spaces",
  normPlaceName("  Fatehābād City ") === "fatehabadcity");

// ---------- gazetteer zone -> historical offset (1943 Hisar) ----------
const hisar = hisarHits.find((h) => h.name === "Hisar" && h.state === "Haryana");
check("gazetteer + tz: the gazetteer Hisar zone gives wartime +6:30 for 1943",
  !!hisar && tzOffsetMinutesFor(hisar.iana, 1943, 6, 1, 12, 0) === 390);

// ---------- places.js: curated integrity + registry ----------
check("places: the curated list still has exactly 95 places", PLACES.length === 95, String(PLACES.length));
const curatedHisar = PLACES.find((p) => p.name === "Hisar");
check("places: curated Hisar is unchanged (29.1492, 75.7217, Asia/Kolkata)",
  curatedHisar.lat === 29.1492 && curatedHisar.lon === 75.7217 && curatedHisar.iana === "Asia/Kolkata");
registerPlace({ name: "Testpur", state: "Testland", lat: 10, lon: 20, tz: 60, iana: "Europe/London" });
check("places: a registered gazetteer pick resolves through findPlace",
  findPlace("Testpur, Testland")?.lat === 10 && findPlace("Testpur")?.iana === "Europe/London");
registerPlace({ name: "Hisar", state: "Haryana", lat: 0, lon: 0, tz: 0, iana: "Asia/Kolkata" });
check("places: a registered impostor never shadows the curated Hisar",
  findPlace("Hisar, Haryana").lat === 29.1492 && findPlace("Hisar").lon === 75.7217);

// ---------- tzdb single source ----------
check("tz: TZDB_SOURCE_LABEL is exported from tz.js and names the tzdb",
  typeof TZDB_SOURCE_LABEL === "string" && TZDB_SOURCE_LABEL.includes("tzdb"));
const appSrc = await readFile(new URL("../js/app.js", import.meta.url), "utf-8");
check("tz: the Chart Receipt takes the tzdb label from the constant",
  appSrc.includes("${TZDB_SOURCE_LABEL}") && !appSrc.includes("IANA tzdb via your browser's Intl/ICU"));

// ---------- vendored engine guard (Stage 5b: swe3wasm 3.2.0) ----------
// The version printed on the Chart Receipt / Copy Data (app.js), the
// version stated in the NOTICE beside the shipped files and the
// package the adapter imports must be one and the same — a vendor
// swap that forgets any of them fails here, not on a visitor's chart.
// The shipped LICENSE is upstream's dual-licence notice and the full
// AGPL-3.0 text ships beside it, as the site copy claims.
{
  const notice = await readFile(new URL("../lib/swe3-3.2.0/NOTICE.md", import.meta.url), "utf-8");
  const licence = await readFile(new URL("../lib/swe3-3.2.0/LICENSE", import.meta.url), "utf-8");
  const agpl = await readFile(new URL("../lib/swe3-3.2.0/AGPL-3.0.txt", import.meta.url), "utf-8");
  const adapter = await readFile(new URL("../js/swe3-adapter.js", import.meta.url), "utf-8");
  const wasm = await readFile(new URL("../lib/swe3-3.2.0/wasm/swe3.wasm", import.meta.url));
  const receiptVers = [...appSrc.matchAll(/swe3wasm ([0-9]+\.[0-9]+\.[0-9]+)/g)].map((m) => m[1]);
  const noticeVer = notice.match(/swe3wasm ([0-9]+\.[0-9]+\.[0-9]+)/)?.[1];
  check("engine version: Chart Receipt/Copy Data string == NOTICE version == adapter import path",
    receiptVers.length >= 2 && receiptVers.every((v) => v === noticeVer) &&
    adapter.includes(`../lib/swe3-${noticeVer}/swe3wasm.mjs`),
    `receipt=${receiptVers.join(",")} notice=${noticeVer}`);
  check("engine version: NOTICE names Swiss Ephemeris 3.02.00 and no local modification",
    notice.includes("Swiss Ephemeris 3.02.00") && /no local modification/i.test(notice) &&
    appSrc.includes("Swiss Ephemeris 3.02.00"));
  check("engine licence: NOTICE states AGPL-3.0-or-later, LICENSE is the dual-licence notice, AGPL-3.0.txt is the AGPL text",
    notice.includes("AGPL-3.0-or-later") && licence.includes("GNU Affero General Public License (AGPL)") &&
    agpl.includes("GNU AFFERO GENERAL PUBLIC LICENSE"));
  check("engine payload: swe3.wasm is the 5.4 MB built-in-ephemeris binary (no .data sidecar)",
    wasm.length > 5_000_000 && wasm.length < 6_000_000, String(wasm.length));
}

// ---------- service worker ----------
const sw = await readFile(new URL("../sw.js", import.meta.url), "utf-8");
const shellBlock = sw.slice(sw.indexOf("const SHELL"), sw.indexOf("];", sw.indexOf("const SHELL")));
check("sw: gazetteer.js is in the app-shell precache", shellBlock.includes('"./js/gazetteer.js"'));
check("sw: place shards are NOT precached (runtime cache only)", !shellBlock.includes("data/places"));

// ---------- attribution in the app ----------
check("licences: the Method licences panel credits GeoNames under CC BY 4.0",
  appSrc.includes("GeoNames") && appSrc.includes("CC BY 4.0"));

console.log(`\n== verify-phaseE: ${pass} passed, ${fail} failed ==`);
process.exit(fail ? 1 : 0);
