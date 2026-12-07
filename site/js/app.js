/**
 * app.js — KundliVed page wiring (Phases 1–6 integrated).
 * Everything runs locally: the ephemeris is loaded as WASM and every
 * chart is computed on this device. No birth data is sent anywhere.
 * Fallback order (owner's Live Backend spec, docs/live-backend-task.md):
 * a remote API is NOT configured in this build, so the on-device engine
 * is the live source; if the engine itself fails to load, the reference
 * sample dataset is shown and clearly labelled as sample data.
 */
import { SIGNS, SIGN_SHORT, NAKSHATRAS, VIM_ORDER, VIM_YEARS, YOGA_NAMES, norm360, nakshatraOf, navamsaSign, karanaOf, revjulCalc } from "./kundli.js";
import { ephem } from "./ephemeris-client.js";
import { PLACES, findPlace } from "./places.js";
import { renderChartSvg } from "./charts.js";
import { PLANET_NAMES, KARAKA_NAMES, VARGA_FACTORS, VARGA_NAMES } from "./advanced.js";
import { gunMilan, deepCompare } from "./matching.js";
import { d9Synastry, sandhiOverlaps, ordinal } from "./matchdeep.js";
import { linesNearPoint } from "./acg-near.js";
import { MUHURTA_ACTIVITIES, MUHURTA_PRESETS } from "./muhurta-scan.js";
import { kp249Lookup } from "./kp249.js";
import { evaluateYogas, factsFromChart } from "./yogas-eval.js";
import { significators, cuspalInterlinks } from "./kpdeep.js";
import { MOON_TRANSIT_THEMES, MOON_TRANSIT_THEMES_HI } from "./daily.js";
import { taraBala, chandraBala } from "./dailyplus.js";
import { solarUpagrahas, sahams, avasthas } from "./skypack.js";
import { lkPlacements, lkStatus, lkRin, lkCyclePeriods } from "./lalkitab.js";
import { COAST } from "./visuals.js";
import { loShu, LO_SHU_LAYOUT } from "./numerology.js";
import { computeMidpoints, computeBNN, computeSynastry, computeComposite } from "./systems.js";
import { doshaChecks, bhangaChecks, padaSyllable, PADA_SYLLABLES, combustInfo, yuddhaPairs, vargottamaGrahas, dignityOf, KARAKATVA } from "./features.js";
import { tzOffsetMinutesFor } from "./tz.js";
import { argala } from "./dashas.js";
import { aspectedHouses, aspectOrdinals } from "./aspects.js";
import { findActiveChain, findActivePeriod, localMidnightJd } from "./dasha-tree.js";
import { buildMatrix, MATRIX_FACTORS } from "./varga-matrix.js";
import { compareWithApi, auditNoteText } from "./reconcile.js";
import { loadProfiles, getActiveId, setActiveId, getActiveProfile, upsertProfile, deleteProfile, renameProfile, newProfileId } from "./profiles.js";
import { SIGNS_HI, PLANETS_HI, NAKSHATRAS_HI, HI } from "./i18n.js";
import { buildReading } from "./plainreading.js";
import { BABY_NAMES, NAMES_SOURCE_NOTE } from "./names-data.js";
import { computeLensFacts, buildLalKitabReading, buildNumerologyReading, buildSangam } from "./threelenses.js";
import dashaNotes from "./dasha-notes.json" with { type: "json" };
import remediesData from "./remedies.json" with { type: "json" };

// --- Live Backend (owner: fill in the Render service URL once it exists;
// see render.yaml + DEPLOY.md). While this is empty, the site runs purely
// on the on-device engine and the audit note says the cloud cross-check
// is not switched on. Spec: docs/live-backend-task.md ---
const KUNDLI_API_URL = "https://kundlived-api.onrender.com";

const $ = (id) => document.getElementById(id);
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const TZ_OPTIONS = [
  [-720, "UTC−12:00"], [-660, "UTC−11:00"], [-600, "UTC−10:00"], [-540, "UTC−09:00"],
  [-480, "UTC−08:00"], [-420, "UTC−07:00"], [-360, "UTC−06:00"], [-300, "UTC−05:00"],
  [-240, "UTC−04:00"], [-180, "UTC−03:00"], [-120, "UTC−02:00"], [-60, "UTC−01:00"],
  [0, "UTC±00:00"], [60, "UTC+01:00"], [120, "UTC+02:00"], [180, "UTC+03:00"],
  [210, "UTC+03:30"], [240, "UTC+04:00"], [270, "UTC+04:30"], [300, "UTC+05:00"],
  [330, "UTC+05:30 (India)"], [345, "UTC+05:45 (Nepal)"], [360, "UTC+06:00"],
  [390, "UTC+06:30"], [420, "UTC+07:00"], [480, "UTC+08:00"], [540, "UTC+09:00"],
  [570, "UTC+09:30"], [600, "UTC+10:00"], [660, "UTC+11:00"], [720, "UTC+12:00"],
  [780, "UTC+13:00"], [840, "UTC+14:00"],
];

let lang = "en";
const signName = (i) => (lang === "hi" ? SIGNS_HI[i] : SIGNS[i]);
const planetName = (n) => (lang === "hi" ? (PLANETS_HI[PLANET_NAMES.indexOf(n)] || n) : n);
const nakName = (i) => (lang === "hi" ? NAKSHATRAS_HI[i] : NAKSHATRAS[i]);

function fmtDMS(deg) {
  let ts = Math.round(deg * 3600);
  const d = Math.floor(ts / 3600), m = Math.floor((ts % 3600) / 60), s = ts % 60;
  const pad = (n) => String(n).padStart(2, "0");
  return `${d}°${pad(m)}′${pad(s)}″`;
}
function fmtDate(iso) {
  if (!iso) return "—";
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}
function fmtTz(mins) {
  const sign = mins < 0 ? "−" : "+";
  const a = Math.abs(mins);
  return `UTC${sign}${Math.floor(a / 60)}:${String(a % 60).padStart(2, "0")}`;
}
function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])); }

// ---------- engine ----------
// Batch 1: all Swiss Ephemeris computation runs in the ephemeris Web
// Worker behind the promise client in ephemeris-client.js (identical
// job code falls back to in-page compute when Workers are blocked).
// app.js only ever holds plain chart data returned by those jobs.

// ---------- form setup ----------
function fillTz(sel, def = 330) {
  for (const [mins, label] of TZ_OPTIONS) {
    const o = document.createElement("option");
    o.value = String(mins); o.textContent = label;
    if (mins === def) o.selected = true;
    sel.appendChild(o);
  }
}
fillTz($("tzSelect")); fillTz($("g-tz")); fillTz($("b-tz")); fillTz($("d-tz"));
const dl = $("places-list");
for (const p of PLACES) {
  const o = document.createElement("option");
  o.value = `${p.name}, ${p.state}`;
  dl.appendChild(o);
}
// IANA zone per form (main / matching g,b / daily d). When a listed or
// geocoded place is picked, its IANA zone is remembered and the UTC
// offset is derived for the actual birth date from the tz database
// (js/tz.js) — so DST and historical rules (e.g. India's wartime
// +6:30 in 1941-45) are right for the date, not just for today.
// Editing coordinates or the timezone select by hand clears the zone:
// the manual path then uses the selected fixed offset, with the
// honest caveat printed in the form.
const ianaByPrefix = { g: null, b: null, d: null };
function setFormIana(key, iana) {
  if (key === "main") selectedIanaTz = iana;
  else if (key in ianaByPrefix) ianaByPrefix[key] = iana;
}
function formIana(key) {
  return key === "main" ? selectedIanaTz : ianaByPrefix[key] ?? null;
}
function ensureTzOption(sel, off, iana) {
  let opt = sel.querySelector(`option[value="${off}"]`);
  if (!opt) {
    opt = document.createElement("option");
    opt.value = String(off);
    opt.textContent = fmtTz(off) + (iana ? ` (${iana})` : "");
    sel.appendChild(opt);
  }
  sel.value = String(off);
}
/** Offset for a form: IANA-derived for the date when a zone is known. */
function offsetForForm(key, tzSelId, y, mo, d, hh, mm) {
  const iana = formIana(key);
  if (iana) {
    const off = tzOffsetMinutesFor(iana, y, mo, d, hh, mm);
    if (off !== null) { ensureTzOption($(tzSelId), off, iana); return off; }
  }
  return parseInt($(tzSelId).value, 10);
}
function wirePlace(inputId, latId, lonId, tzId, pill, key) {
  $(inputId).addEventListener("change", (e) => {
    const p = findPlace(e.target.value);
    if (p) {
      $(latId).value = p.lat; $(lonId).value = p.lon; $(tzId).value = String(p.tz);
      if (key) setFormIana(key, p.iana || null);
      if (pill) pill(p);
    } else if (key) {
      setFormIana(key, null);
    }
  });
}
function updatePill() {
  const lat = parseFloat($("latInput").value), lon = parseFloat($("lonInput").value);
  if (Number.isNaN(lat) || Number.isNaN(lon)) return;
  $("coordPill").textContent =
    `${Math.abs(lat).toFixed(2)}° ${lat >= 0 ? "N" : "S"}, ${Math.abs(lon).toFixed(2)}° ${lon >= 0 ? "E" : "W"} · ${fmtTz(parseInt($("tzSelect").value, 10))}`;
}
wirePlace("placeInput", "latInput", "lonInput", "tzSelect", updatePill, "main");
wirePlace("g-place", "g-lat", "g-lon", "g-tz", null, "g");
wirePlace("b-place", "b-lat", "b-lon", "b-tz", null, "b");
wirePlace("d-place", "d-lat", "d-lon", "d-tz", null, "d");
// Manual edits clear the remembered IANA zone for that form (the
// manual fixed-offset path then applies, caveat printed in the form).
for (const [key, latId, lonId, tzId] of [["g", "g-lat", "g-lon", "g-tz"], ["b", "b-lat", "b-lon", "b-tz"], ["d", "d-lat", "d-lon", "d-tz"]]) {
  $(latId).addEventListener("input", () => setFormIana(key, null));
  $(lonId).addEventListener("input", () => setFormIana(key, null));
  $(tzId).addEventListener("change", () => setFormIana(key, null));
}

// Stage A inits: Bala birth-star/sign selects, prastara picker, profile
// pill change button, monthly table button.
{
  const nakSel = $("tbBirthNak"), signSel = $("tbBirthSign");
  if (nakSel && !nakSel.options.length) {
    nakSel.innerHTML = NAKSHATRAS.map((_, i) => `<option value="${i}">${nakName(i)}</option>`).join("");
    signSel.innerHTML = SIGNS.map((_, i) => `<option value="${i}">${signName(i)}</option>`).join("");
  }
  const balaChanged = () => { if (lastDailyCtx) renderDaily(); };
  nakSel?.addEventListener("change", balaChanged);
  signSel?.addEventListener("change", balaChanged);
  $("prastaraSelect")?.addEventListener("change", renderPrastara);
  $("vargaPicker")?.addEventListener("change", renderVargaExplorer);
  $("varshaBtn")?.addEventListener("click", () => renderVarshaphal());
  $("profileChangeBtn")?.addEventListener("click", () => {
    if (currentView !== "calculator") setView("calculator", { scroll: false });
    window.scrollTo({ top: 0, behavior: "smooth" });
    $("nameInput")?.focus({ preventScroll: true });
  });
  $("monthBtn")?.addEventListener("click", async () => {
    if (!lastDailyCtx || !lastDaily) return;
    const v = $("monthInput").value;
    if (!v) return;
    const [yy, mm2] = v.split("-").map(Number);
    try {
      const m = await ephem.call("COMPUTE_MONTHLY", { place: lastDailyCtx.place, year: yy, month: mm2 });
      renderMonthlySankranti(m.monthly, m.sankranti, yy, mm2, lastDaily);
    } catch { /* keep the current month on screen */ }
  });
}
$("latInput").addEventListener("input", () => { selectedIanaTz = null; });
$("lonInput").addEventListener("input", () => { selectedIanaTz = null; });
$("tzSelect").addEventListener("change", () => { selectedIanaTz = null; updatePill(); });
$("latInput").addEventListener("change", updatePill);
$("lonInput").addEventListener("change", updatePill);

// v3-style autocomplete dropdown for the main place field (built-in list;
// the Live Backend geocoding extension is staged in docs/live-backend-task.md)
const cityList = $("cityList");
$("placeInput").addEventListener("input", (e) => {
  const q = e.target.value.trim().toLowerCase();
  const matches = (q ? PLACES.filter((p) => `${p.name}, ${p.state}`.toLowerCase().includes(q)) : PLACES.slice(0, 6)).slice(0, 8);
  if (!matches.length) { cityList.classList.remove("open"); return; }
  cityList.innerHTML = matches.map((p) => `<li role="option" data-v="${esc(p.name)}, ${esc(p.state)}">${esc(p.name)}, ${esc(p.state)}</li>`).join("");
  cityList.classList.add("open");
  cityList.querySelectorAll("li").forEach((li) => li.addEventListener("click", () => {
    $("placeInput").value = li.dataset.v;
    selectedIanaTz = null;
    $("placeInput").dispatchEvent(new Event("change"));
    cityList.classList.remove("open");
  }));
  fetchGeoSuggestions(e.target.value);
});
document.addEventListener("click", (e) => { if (!e.target.closest(".autocomplete-wrap")) cityList.classList.remove("open"); });

$("unsureCheck").addEventListener("change", (e) => { $("unsureNote").hidden = !e.target.checked; });

// Ayanamsa badge (orrery caption) follows the select immediately, not
// only after a chart is generated.
const AYANAMSA_LABELS = { lahiri: "Lahiri (Chitrapaksha)", raman: "Raman", kp: "KP (Krishnamurti)", truechitra: "True Chitra" };
$("ayanamsaSelect").addEventListener("change", (e) => {
  $("orreryCaption").textContent = `Sidereal Geocentric Frame · ${AYANAMSA_LABELS[e.target.value] || e.target.value} Ayanamsa`;
  const tb = $("tbAyanamsa"); if (tb) tb.value = e.target.value;
});

// ---------- geocoding (Live Backend package) ----------
// Built-in PLACES give instant suggestions; Open-Meteo Geocoding results
// are appended live (300ms debounce, query >= 2 chars). Picking a
// geocoded place stores its IANA timezone; the UTC offset is computed
// for the actual birth date, so DST is handled correctly.
let selectedIanaTz = null;
// tzOffsetMinutesFor is imported from ./tz.js (iterative IANA lookup,
// verified in tests/verify-tz.mjs against documented tzdb rules).
let geoTimer = null;
function fetchGeoSuggestions(q) {
  clearTimeout(geoTimer);
  geoTimer = setTimeout(async () => {
    if (q.trim().length < 2) return;
    try {
      const res = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6&language=en&format=json`);
      if (!res.ok) return;
      const data = await res.json();
      const items = (data.results || []).map((r) => ({
        label: `${r.name}${r.admin1 ? ", " + r.admin1 : ""}, ${r.country}`,
        lat: r.latitude, lon: r.longitude, tz: r.timezone,
      }));
      if (!items.length) return;
      for (const it of items) {
        const li = document.createElement("li");
        li.setAttribute("role", "option");
        li.textContent = it.label + "  · web";
        li.addEventListener("click", () => {
          $("placeInput").value = it.label;
          $("latInput").value = it.lat;
          $("lonInput").value = it.lon;
          selectedIanaTz = it.tz;
          const dv = $("dobInput").value, tv = $("tobInput").value || "12:00";
          if (dv) {
            const [yy, mm2, dd] = dv.split("-").map(Number);
            const [hh2, mi2] = tv.split(":").map(Number);
            const off = tzOffsetMinutesFor(it.tz, yy, mm2, dd, hh2, mi2);
            if (off !== null) ensureTzOption($("tzSelect"), off, it.tz);
          }
          updatePill();
          cityList.classList.remove("open");
        });
        cityList.appendChild(li);
      }
      cityList.classList.add("open");
    } catch { /* geocoding is an enhancement; built-in list still works */ }
  }, 300);
}

// ---------- chart state ----------
const state = { div: "D1", style: "north", node: "mean", ayanamsa: "lahiri", showSav: false, showTransits: false, showAspects: true, selectedAbbr: null };
let lastInput = null, lastChart = null, lastAdv = null, lastKp = null, lastMeta = null;
// Batch 1 worker-job result bundles for the current chart (plain data
// only; computed by ephemeris-jobs.js in the worker or in-page).
let lastReceiptMeta = null, lastDashas = null, lastDeep = null, lastPhaseA = null,
  lastSadeSati = null, lastRuling = null, lastSensSegs = null, lastSensCache = null,
  lastGochar = null, lastGocharKey = "", lastDaily = null;

// Batch 1: buildVimshottari / shiftChart moved to js/ephemeris-jobs.js
// (single implementation shared by the worker and the in-page
// fallback); app.js receives already-shifted charts from jobs.

// ---------- rendering ----------
function occupantsFor(chart, div) {
  const occ = {};
  const add = (sign, label) => { (occ[sign] ??= []).push(label); };
  const bindus = state.showSav && lastAdv ? lastAdv.ashtakavarga.sav : null;
  if (div === "D9") {
    add(chart.lagna.d9Sign, "As");
    for (const g of chart.grahas) add(g.d9Sign, g.abbr + (g.retrograde ? "(R)" : ""));
    return { lagnaSign: chart.lagna.d9Sign, occupants: occ, label: "D9", bindus };
  }
  if (div === "MOON" || div === "SUN") {
    // Client-side rotation: houses counted from the Moon / Sun sign.
    const base = chart.grahas.find((g) => g.name === (div === "MOON" ? "Moon" : "Sun"));
    add(base.sign, div === "MOON" ? "Mo" : "Su");
    for (const g of chart.grahas) add(g.sign, g.abbr + (g.retrograde ? "(R)" : ""));
    return { lagnaSign: base.sign, occupants: occ, label: div === "MOON" ? "Moon chart" : "Sun chart", bindus };
  }
  add(chart.lagna.sign, "As");
  for (const g of chart.grahas) add(g.sign, g.abbr + (g.retrograde ? "(R)" : ""));
  return { lagnaSign: chart.lagna.sign, occupants: occ, label: "D1", bindus };
}

// Batch 1: fetch today's gochar via the worker job, cached per
// (birth tz, selected ayanamsa); re-renders the transit overlay and
// the BNN transit table when the data lands.
let gocharFetchKey = "";
function ensureGochar() {
  if (!lastInput) return;
  const key = `${lastInput.tzOffsetMinutes}|${state.ayanamsa}`;
  if ((lastGochar && lastGocharKey === key) || gocharFetchKey === key) return;
  gocharFetchKey = key;
  ephem.call("COMPUTE_GOCHAR", { tzOffsetMinutes: lastInput.tzOffsetMinutes, ayanamsaKey: state.ayanamsa })
    .then((g) => {
      if (gocharFetchKey !== key) return;
      gocharFetchKey = "";
      lastGochar = g; lastGocharKey = key;
      if (state.showTransits) renderMainChart();
      if (lastChart) renderSystems(lastChart);
    })
    .catch(() => { if (gocharFetchKey === key) gocharFetchKey = ""; });
}

function renderMainChart() {
  if (!lastChart) return;
  const data = occupantsFor(lastChart, state.div);
  // Item 13: tap-to-inspect targets on the D1/D9 main chart.
  if (state.div === "D1" || state.div === "D9") {
    const taps = {};
    const d9 = state.div === "D9";
    const push = (sign, abbr, label) => { (taps[sign] ??= []).push({ abbr, sign, label }); };
    push(d9 ? lastChart.lagna.d9Sign : lastChart.lagna.sign, "As", "Lagna");
    for (const g of lastChart.grahas) push(d9 ? g.d9Sign : g.sign, g.abbr, g.name);
    data.taps = taps;
  }
  // Batch 2: Drishti lines for the tap-to-inspect selection. Rules in
  // aspects.js; counted by whole-sign houses from the DISPLAYED
  // chart's Lagna (D1 or D9), drawn by charts.js in the graha's own
  // colour, under the glyphs and distinct from the transit overlay.
  if (state.selectedAbbr && state.selectedAbbr !== "As" && state.showAspects &&
      (state.div === "D1" || state.div === "D9")) {
    const d9 = state.div === "D9";
    const g = lastChart.grahas.find((x) => x.abbr === state.selectedAbbr);
    if (g) {
      const lagSign = d9 ? lastChart.lagna.d9Sign : lastChart.lagna.sign;
      const sign = d9 ? g.d9Sign : g.sign;
      const house = ((sign - lagSign + 12) % 12) + 1;
      data.drishti = {
        abbr: g.abbr, fromSign: sign,
        targets: aspectedHouses(g.name, house).map((h) => ({ house: h, sign: (lagSign + h - 1) % 12 })),
      };
    }
  }
  // Item 15: live gochara overlay (same gocharToday source as the Daily page).
  const badgeEl = $("transitBadges");
  if (state.showTransits && lastInput) {
    // Batch 1: today's gochar comes from the COMPUTE_GOCHAR job (cached
    // per tz + ayanamsa); the job returns the ayanamsa delta precomputed
    // so the Lahiri transit rows shift into the chart's selected
    // ayanamsa exactly as the natal chart itself was shifted.
    ensureGochar();
    const g = lastGochar;
    if (g) {
    const delta = g.delta;
    const tr = {};
    let satSign = null;
    for (const row of g.rows) {
      const abs = ((row.abs + delta) % 360 + 360) % 360;
      const sign = Math.floor(abs / 30);
      const abbr = { Sun: "Su", Moon: "Mo", Mars: "Ma", Mercury: "Me", Jupiter: "Ju", Venus: "Ve", Saturn: "Sa", Rahu: "Ra", Ketu: "Ke" }[row.name];
      (tr[sign] ??= []).push(abbr + (row.retrograde ? "(R)" : ""));
      if (row.name === "Saturn") satSign = sign;
    }
    data.transits = tr;
    if (badgeEl) {
      const moonSign = lastChart.grahas.find((x) => x.name === "Moon").sign;
      const rel = ((satSign - moonSign) % 12 + 12) % 12;
      const phase = rel === 11 ? (lang === "hi" ? "साढ़े साती — पहला चरण (शनि चंद्र राशि से पहले भाव में)" : "Sade Sati — first phase (Saturn in the sign before your Moon sign)")
        : rel === 0 ? (lang === "hi" ? "साढ़े साती — दूसरा (चरम) चरण (शनि चंद्र राशि पर)" : "Sade Sati — second (peak) phase (Saturn over your Moon sign)")
        : rel === 1 ? (lang === "hi" ? "साढ़े साती — तीसरा चरण (शनि चंद्र राशि के बाद के भाव में)" : "Sade Sati — third phase (Saturn in the sign after your Moon sign)")
        : rel === 3 ? (lang === "hi" ? "ढैया — शनि चंद्र राशि से चौथे भाव में (कंटक शनि)" : "Dhaiya — Saturn 4th from your Moon sign (Kantaka Shani)")
        : rel === 7 ? (lang === "hi" ? "ढैया — शनि चंद्र राशि से आठवें भाव में (अष्टम शनि)" : "Dhaiya — Saturn 8th from your Moon sign (Ashtama Shani)")
        : null;
      badgeEl.hidden = false;
      badgeEl.innerHTML = `<span class="tag tag-transit">${lang === "hi" ? "आज के गोचर" : "Live transits"} · ${esc(g.dateISO)}</span>` +
        (phase ? ` <span class="tag tag-edge">${esc(phase)}</span>` : ` <span class="note-text">${lang === "hi" ? "आज शनि साढ़े साती / ढैया स्थिति में नहीं है।" : "Saturn is not in a Sade Sati / Dhaiya position today."}</span>`);
    }
    const pm = $("printModeLine"); if (pm) pm.textContent = `Printed WITH the live transit overlay on (${g.dateISO}).`;
    }
  } else {
    if (badgeEl) badgeEl.hidden = true;
    const pm = $("printModeLine"); if (pm) pm.textContent = "Printed with the live transit overlay OFF (natal chart only).";
  }
  $("chartHolder").innerHTML = renderChartSvg(state.style, data);
  // Accessibility (Gemini-review fix 8): the main chart's SVG is
  // programmatically associated with its own text summary and with the
  // graha table's caption, so assistive tech can move between the
  // picture, the summary and the full positions table.
  const svg = $("chartHolder").querySelector("svg");
  const sum = $("chartHolder").querySelector(".chart-summary");
  if (sum) sum.id = "chartSummaryMain";
  if (svg) svg.setAttribute("aria-describedby", "chartSummaryMain grahaCaption");
  wireHighlight();
  wirePlanetTaps();
}

// Item 13: tap-to-inspect — opens the compact detail card for a graha,
// reusing the same computed facts as the per-planet insight cards
// (position, nakshatra/pada, dignityOf) plus house lordships for this
// chart's Lagna. One source of truth; this is only an interaction layer.
const OWN_SIGNS_TAP = { Sun: [4], Moon: [3], Mars: [0, 7], Mercury: [2, 5], Jupiter: [8, 11], Venus: [1, 6], Saturn: [9, 10] };
const ordinalEn = (n) => n + (n === 1 ? "st" : n === 2 ? "nd" : n === 3 ? "rd" : "th");
function closePlanetCard() {
  const el = $("planetDetail");
  if (el) { el.hidden = true; el.innerHTML = ""; }
  if (state.selectedAbbr) {
    state.selectedAbbr = null;
    if (lastChart) renderMainChart(); // fresh zones: lines + highlights gone
  } else {
    document.querySelectorAll("#chartHolder .house-zone").forEach((z) => z.classList.remove("hl"));
  }
}
function openPlanetCard(abbr) {
  const el = $("planetDetail");
  if (!el || !lastChart) return;
  // Batch 2: record the selection and re-render so the Drishti lines
  // for this graha are drawn (renderMainChart reads state); the card
  // itself lives outside #chartHolder and survives the re-render.
  state.selectedAbbr = abbr;
  renderMainChart();
  const chart = lastChart;
  const d9 = state.div === "D9";
  const dig = dignityOf(chart);
  let name, sign, degree, nak, pada, house;
  if (abbr === "As") {
    name = lang === "hi" ? "लग्न" : "Lagna (Ascendant)";
    sign = d9 ? chart.lagna.d9Sign : chart.lagna.sign;
    degree = chart.lagna.degree; nak = chart.lagna.nakshatra.index; pada = chart.lagna.nakshatra.pada; house = 1;
  } else {
    const g = chart.grahas.find((x) => x.abbr === abbr);
    if (!g) return;
    name = planetName(g.name);
    sign = d9 ? g.d9Sign : g.sign;
    degree = g.degree; nak = g.nakshatra.index; pada = g.nakshatra.pada;
    house = ((sign - (d9 ? chart.lagna.d9Sign : chart.lagna.sign) + 12) % 12) + 1;
  }
  const gName = abbr === "As" ? null : chart.grahas.find((x) => x.abbr === abbr).name;
  // Batch 2: the graha's Drishti, from the same aspects.js table the
  // chart lines are drawn with; nodes carry the declared convention.
  let aspHtml = "";
  if (gName) {
    const houses = aspectedHouses(gName, house);
    const ords = aspectOrdinals(gName);
    const parts = houses.map((h, i) => lang === "hi" ? `${ords[i]}वाँ भाव` : `${ordinalEn(ords[i])} → house ${h}`);
    aspHtml = `<p class="pc-asp"><strong>${lang === "hi" ? "दृष्टि" : "Drishti (aspects)"}:</strong> ${parts.join(" · ")}</p>` +
      ((gName === "Rahu" || gName === "Ketu")
        ? `<p class="note-text">${lang === "hi"
          ? "राहु–केतु यहाँ केवल 7वीं दृष्टि से दिखाए गए हैं — कुछ परम्पराएँ राहु को 5वीं और 9वीं दृष्टि भी देती हैं; उपयोग किया गया नियम यही है, मिलावट नहीं की गई।"
          : "Rahu and Ketu are drawn with the 7th aspect only — some traditions also give Rahu the 5th and 9th; the convention used is this one, printed rather than mixed silently."}</p>`
        : "");
  }
  let lordHtml = "";
  if (gName && OWN_SIGNS_TAP[gName]) {
    const parts = OWN_SIGNS_TAP[gName].map((s) => `${signName(s)} (${lang === "hi" ? "भाव" : "house"} ${((s - chart.lagna.sign + 12) % 12) + 1})`);
    lordHtml = `<p class="pc-lord">${lang === "hi" ? "इस लग्न के लिए स्वामी" : "Rules for this Lagna"}: ${parts.join(lang === "hi" ? " और " : " and ")}</p>`;
  } else if (gName) {
    lordHtml = `<p class="pc-lord">${lang === "hi" ? "राहु–केतु शास्त्रीय योजना में किसी राशि के स्वामी नहीं हैं।" : "Rahu and Ketu rule no sign in the classical scheme."}</p>`;
  }
  el.innerHTML = `<div class="pd-head"><strong>${esc(name)}</strong><button type="button" class="btn-ghost pd-close" aria-label="Close">✕</button></div>` +
    `<p class="pc-pos">${signName(sign)} ${fmtDMS(degree)}${d9 ? " · D9" : ""} · ${lang === "hi" ? "भाव" : "House"} ${house}</p>` +
    `<p class="pc-nak">${nakName(nak)} · Pada ${pada}</p>` +
    (gName ? `<p class="pc-dig"><strong>${esc(dig[gName].label)}</strong> — ${esc(dig[gName].detail)}</p>` : `<p class="pc-dig">${lang === "hi" ? "लग्न एक बिंदु है — गरिमा लागू नहीं।" : "The rising point — not a graha, so no dignity applies."}</p>`) +
    aspHtml +
    lordHtml;
  el.hidden = false;
  document.querySelectorAll("#chartHolder .house-zone").forEach((z) => z.classList.toggle("hl", Number(z.dataset.house) === house));
  el.querySelector(".pd-close").addEventListener("click", closePlanetCard);
}
function wirePlanetTaps() {
  document.querySelectorAll("#chartHolder .planet-tap").forEach((t) => {
    const open = () => openPlanetCard(t.dataset.abbr);
    t.addEventListener("click", open);
    t.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); } });
  });
}
document.addEventListener("keydown", (e) => { if (e.key === "Escape") closePlanetCard(); });
function wireHighlight() {
  const set = (house) => {
    document.querySelectorAll("#chartHolder .house-zone").forEach((el) => el.classList.toggle("hl", Number(el.dataset.house) === house));
    document.querySelectorAll("#grahaRows tr").forEach((el) => el.classList.toggle("hl", Number(el.dataset.house) === house));
  };
  document.querySelectorAll("#chartHolder .house-zone").forEach((el) => {
    el.addEventListener("mouseenter", () => set(Number(el.dataset.house)));
    el.addEventListener("mouseleave", () => set(null));
  });
  document.querySelectorAll("#grahaRows tr").forEach((el) => {
    el.addEventListener("mouseenter", () => set(Number(el.dataset.house)));
    el.addEventListener("mouseleave", () => set(null));
  });
}

function renderTable(chart) {
  const rows = [];
  const L = chart.lagna;
  const lagHouse = state.div === "D9" ? 1 : 1;
  rows.push(`<tr data-house="1"><th scope="row">${lang === "hi" ? "लग्न" : "Lagna (Ascendant)"}</th><td>${signName(L.sign)}</td><td class="num">${fmtDMS(L.degree)}</td><td>${nakName(L.nakshatra.index)} · Pada ${L.nakshatra.pada}</td><td class="num">${lagHouse}</td></tr>`);
  const combust = combustInfo(chart);
  const yuddha = yuddhaPairs(chart);
  const vargottama = vargottamaGrahas(chart);
  const rotBase = state.div === "MOON" ? chart.grahas.find((g) => g.name === "Moon").sign
    : state.div === "SUN" ? chart.grahas.find((g) => g.name === "Sun").sign : null;
  for (const g of chart.grahas) {
    const badges = [];
    if (g.retrograde) badges.push(`<span class="tag tag-ret">retrograde</span>`);
    if (g.boundaryDist < 1) badges.push(`<span class="tag tag-edge">sandhi</span>`);
    const cb = combust.find((c) => c.name === g.name);
    if (cb) badges.push(`<span class="tag tag-edge">combust · ${cb.distance.toFixed(1)}° from Sun</span>`);
    for (const y of yuddha) {
      if (y.a === g.name) badges.push(`<span class="tag tag-edge">graha yuddha with ${y.b} (${y.distance.toFixed(2)}°)</span>`);
      if (y.b === g.name) badges.push(`<span class="tag tag-edge">graha yuddha with ${y.a} (${y.distance.toFixed(2)}°)</span>`);
    }
    if (vargottama.includes(g.name)) badges.push(`<span class="tag tag-exalt">vargottama</span>`);
    const sign = state.div === "D9" ? g.d9Sign : g.sign;
    const house = state.div === "D9" ? ((g.d9Sign - chart.lagna.d9Sign + 12) % 12) + 1
      : rotBase !== null ? ((g.sign - rotBase + 12) % 12) + 1 : g.house;
    rows.push(`<tr data-house="${house}"><th scope="row">${planetName(g.name)}${badges.join(" ")}</th><td>${signName(sign)}</td><td class="num">${fmtDMS(g.degree)}</td><td>${nakName(g.nakshatra.index)} · Pada ${g.nakshatra.pada}</td><td class="num">${house}</td></tr>`);
  }
  $("grahaRows").innerHTML = rows.join("");
}

// Per-planet insight cards: position, nakshatra, dignity, motion and
// the classical karakatva line — all values from the computed chart.
function renderPlanetCards(chart) {
  const el = $("planetCards");
  if (!el) return;
  const dig = dignityOf(chart);
  const combust = combustInfo(chart);
  const card = (name, sign, degree, nak, pada, house, extra, karaka) => `
    <article class="planet-card rc-item">
      <h4><button type="button" class="rc-trigger" aria-expanded="false">${esc(name)}</button></h4>
      <div class="rc-body"><div class="rc-body-inner">
      <p class="pc-pos">${signName(sign)} ${fmtDMS(degree)} · House ${house}</p>
      <p class="pc-nak">${nakName(nak)} · Pada ${pada}</p>
      ${extra}
      <p class="pc-karaka">${esc(karaka)}</p>
      </div></div>
    </article>`;
  const L = chart.lagna;
  let html = card("Lagna", L.sign, L.degree, L.nakshatra.index, L.nakshatra.pada, 1,
    `<p class="pc-dig">The rising point — not a graha, so no dignity applies.</p>`, KARAKATVA.Lagna);
  for (const g of chart.grahas) {
    const tags = [];
    if (g.retrograde) tags.push("Retrograde");
    const cb = combust.find((c) => c.name === g.name);
    if (cb) tags.push(`Combust (${cb.distance.toFixed(1)}° from Sun)`);
    const d = dig[g.name];
    html += card(planetName(g.name), g.sign, g.degree, g.nakshatra.index, g.nakshatra.pada, g.house,
      `<p class="pc-dig"><strong>${esc(d.label)}</strong> — ${esc(d.detail)}</p>` +
      (tags.length ? `<p class="pc-tags">${tags.map((t) => `<span class="tag">${esc(t)}</span>`).join(" ")}</p>` : ""),
      KARAKATVA[g.name]);
  }
  el.innerHTML = html;
}

const LORD_OF_SIGN_D = ["Mars", "Venus", "Mercury", "Moon", "Sun", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Saturn", "Jupiter"];
function dashaSignification(chart, lordName) {
  const g = chart.grahas.find((x) => x.name === lordName);
  if (!g) return "";
  const ruled = [];
  LORD_OF_SIGN_D.forEach((l, s) => { if (l === lordName) ruled.push(((s - chart.lagna.sign + 12) % 12) + 1); });
  const theme = (dashaNotes[lordName] || "").split(". ")[0];
  return `<strong>${esc(lordName)}</strong> rules house${ruled.length > 1 ? "s" : ""} ${ruled.join(" & ")} from Lagna and is placed in house ${g.house} (${esc(g.signName)}).` +
    (theme ? ` <span class="md-theme">Classical themes of the lord (generic karakatva, not a personal prediction): ${esc(theme)}.</span>` : "");
}

// Additions 7+8: the Three Lenses reading — Vedic plain words
// (plainreading.js) + Lal Kitab + Numerology + Sangam synthesis
// (threelenses.js), all generated from this chart's own facts and
// rendered in the active language.
function renderPlainReading(chart) {
  if (!lastAdv || !$("plainBlocks")) return;
  const blockHtml = (b, open = false) => `
    <article class="plain-block rc-item${open ? " open" : ""}">
      <h4><button type="button" class="rc-trigger" aria-expanded="${open}">${esc(b.title)}</button></h4>
      <div class="rc-body"><div class="rc-body-inner">
      ${b.paras.map((p) => `<p>${esc(p)}</p>`).join("")}
      <p class="plain-why"><strong>${lang === "hi" ? "यह क्यों कहता है?" : "Why does it say this?"}</strong> ${esc(b.why)}</p>
      </div></div>
    </article>`;
  // Collapsible cards (owner order): only the first Plain Words block
  // (Rashi) starts open; every other reading card starts collapsed.
  $("plainBlocks").innerHTML = buildReading(chart, lastAdv, lang).map((b, i) => blockHtml(b, i === 0)).join("");
  const facts = computeLensFacts(chart, lastAdv);
  $("lkBlocks").innerHTML = buildLalKitabReading(chart, lang, facts).map((b) => blockHtml(b)).join("");
  $("numBlocks").innerHTML = buildNumerologyReading(chart, lang, facts).map((b) => blockHtml(b)).join("");
  $("loShuGrid").innerHTML = `<table class="loshu-table" aria-label="Lo Shu grid"><tbody>`
    + LO_SHU_LAYOUT.map((row) => `<tr>${row.map((n) => {
        const c = facts.num.grid[n] || 0;
        return `<td class="${c ? "on" : "off"}"><strong>${n}</strong><span>${c ? `×${c}` : (lang === "hi" ? "ग़ायब" : "missing")}</span></td>`;
      }).join("")}</tr>`).join("") + `</tbody></table>`;
  const sg = buildSangam(chart, lastAdv, lang, facts);
  $("sangamBlocks").innerHTML = sg.cards.map((c) => `
    <article class="plain-block sangam-card sangam-${c.kind} rc-item">
      <h4><button type="button" class="rc-trigger" aria-expanded="false">${esc(c.title)}</button></h4>
      <div class="rc-body"><div class="rc-body-inner">
      ${c.paras.map((p) => `<p>${esc(p)}</p>`).join("")}
      <div class="plain-why"><strong>${lang === "hi" ? "तथ्य (Show Math):" : "Facts (Show Math):"}</strong><ul>${c.facts.map((f) => `<li>${esc(f)}</li>`).join("")}</ul></div>
      </div></div>
    </article>`).join("")
    + (sg.fewNote ? `<p class="note-text">${lang === "hi"
        ? "इस कुंडली में पद्धतियाँ ज़्यादातर अलग-अलग बातें कहती हैं — ऊपर जितने संगम सच में बने, केवल वही दिखाए गए हैं।"
        : "In this kundli the systems mostly say different things — only the convergences that actually computed are shown above."}</p>` : "");
}

// Collapsible reading cards (.rc-item): one delegated listener, so
// it survives the innerHTML re-renders of the reading + planet cards.
// Toggles are independent — opening one card never closes another.
document.addEventListener("click", (e) => {
  const btn = e.target.closest?.(".rc-trigger");
  if (!btn) return;
  const item = btn.closest(".rc-item");
  if (!item) return;
  const open = item.classList.toggle("open");
  btn.setAttribute("aria-expanded", String(open));
});

// ---------- Batch 2: Dasha Tree (MD → AD → PD) + Jump to Date ------
// Pratyantar rows come from the Batch-1 COMPUTE_PRATYANTARS job, one
// call per Antardasha, cached per chart so re-expanding a row (or a
// Jump landing on an already-open row) never recomputes. The current
// Antardasha's row auto-expands, as the old current-only slot did.
const pdPromiseCache = new Map();
function pdRowsFor(chart, md, ad) {
  const key = `${chart.jdUt}|${md.lord}|${ad.lord}|${ad.startJd}`;
  if (!pdPromiseCache.has(key)) {
    pdPromiseCache.set(key,
      ephem.call("COMPUTE_PRATYANTARS", { ad, tzOffsetMinutes: chart.input.tzOffsetMinutes })
        .then(({ rows }) => rows)
        .catch(() => null));
  }
  return pdPromiseCache.get(key);
}
function pdTableHtml(rows, mdLord, adLord, highlightJd = null) {
  return `<table class="pd-table"><tbody>` + rows.map((p) => {
    const hl = highlightJd !== null && highlightJd >= p.startJd && highlightJd < p.endJd;
    const cls = [p.isCurrent ? "current" : "", hl ? "jump-hl" : ""].filter(Boolean).join(" ");
    return `<tr${cls ? ` class="${cls}"` : ""}><td>${mdLord} – ${adLord} – ${p.lord}${p.isCurrent ? " ● running now" : ""}</td><td>${fmtDate(p.startDate)}</td><td>${fmtDate(p.endDate)}</td></tr>`;
  }).join("") + `</tbody></table>`;
}
async function fillPdRow(chart, md, ad, slotEl, highlightJd = null) {
  const rows = await pdRowsFor(chart, md, ad);
  if (!rows || !slotEl.isConnected || lastChart !== chart) return null;
  slotEl.innerHTML = `<p class="note-text">${lang === "hi" ? "प्रत्यन्तर्दशा (तीसरा स्तर):" : "Pratyantardasha (third level):"}</p>` +
    pdTableHtml(rows, md.lord, ad.lord, highlightJd);
  return rows;
}
function expandPdRow(chart, mdIdx, adIdx, { highlightJd = null } = {}) {
  const blocks = $("dashaList").querySelectorAll("details.md-block");
  const block = blocks[mdIdx];
  if (!block) return Promise.resolve(null);
  block.open = true;
  const md = chart.vimshottari.mahadashas[mdIdx];
  const ad = md.antardashas[adIdx];
  const pdRow = block.querySelector(`tr[data-pd-row="${adIdx}"]`);
  const toggle = block.querySelector(`.pd-toggle[data-ad="${adIdx}"]`);
  if (pdRow) pdRow.hidden = false;
  if (toggle) { toggle.setAttribute("aria-expanded", "true"); toggle.textContent = "▾"; }
  const slot = pdRow ? pdRow.querySelector(".pd-slot") : null;
  return slot ? fillPdRow(chart, md, ad, slot, highlightJd) : Promise.resolve(null);
}
function fillTodayChain(chart, md, ad, pdRows) {
  const el = $("jumpTodayChain");
  if (!el) return;
  const pd = pdRows ? pdRows.find((p) => p.isCurrent) : null;
  const todayIso = new Date().toISOString().slice(0, 10);
  el.innerHTML = `<strong>${lang === "hi" ? "आज" : "Today"} (${fmtDate(todayIso)}):</strong> ` +
    `${planetName(md.lord)} → ${planetName(ad.lord)}${pd ? ` → ${planetName(pd.lord)}` : ""}` +
    (pd ? ` <span class="note-text">(${lang === "hi" ? "प्रत्यन्तर समाप्ति" : "Pratyantar ends"} ${fmtDate(pd.endDate)})</span>` : "");
}

function renderDasha(chart) {
  const curMd = chart.vimshottari.mahadashas.find((m) => m.isCurrent);
  const curAd = curMd?.antardashas.find((a) => a.isCurrent);
  $("dashaCurrent").textContent = curMd ? (lang === "hi" ? `अभी चल रही है: ${planetName(curMd.lord)} – ${curAd ? planetName(curAd.lord) : ""} (${fmtDate(curMd.endDate)} तक)` : `Running now: ${curMd.lord} – ${curAd ? curAd.lord : ""} (till ${fmtDate(curMd.endDate)})`) : "";
  $("dashaNote").textContent = curMd ? (dashaNotes[curMd.lord] || "") : "";
  $("dashaList").innerHTML = chart.vimshottari.mahadashas.map((md, mi) => {
    const ads = md.antardashas.map((ad, ai) =>
      `<tr${ad.isCurrent ? ' class="current"' : ""} data-ad-row="${ai}"><td><button type="button" class="pd-toggle" data-md="${mi}" data-ad="${ai}" aria-expanded="false" aria-label="Pratyantardashas of ${md.lord} – ${ad.lord}">▸</button> ${md.lord} – ${ad.lord}${ad.isCurrent ? " ●" : ""}</td><td>${fmtDate(ad.startDate)}</td><td>${fmtDate(ad.endDate)}</td></tr>` +
      `<tr class="pd-row" data-pd-row="${ai}" hidden><td colspan="3"><div class="pd-slot"></div></td></tr>`
    ).join("");
    const nowJd = Date.now() / 86400000 + 2440587.5;
    const pct = md.isCurrent ? Math.min(100, Math.max(0, ((nowJd - md.startJd) / (md.endJd - md.startJd)) * 100)) : 0;
    return `<details class="md-block ${md.isCurrent ? "md-current" : ""}"${md.isCurrent ? " open" : ""}>
      <summary>${planetName(md.lord)} Mahadasha<span class="md-dates">${fmtDate(md.startDate)} – ${fmtDate(md.endDate)}</span>${md.isCurrent ? ' <span class="dasha-pill">Active</span>' : ""}</summary>
      ${md.isCurrent ? `<div class="progress" role="img" aria-label="Mahadasha progress ${pct.toFixed(0)} percent"><i style="width:${pct.toFixed(1)}%"></i></div>` : ""}
      <p class="note-text md-note">${dashaSignification(chart, md.lord)}</p>
      <div class="ad-wrap"><table class="kv-table"><thead><tr><th>Antardasha</th><th>From</th><th>To</th></tr></thead><tbody>${ads}</tbody></table></div>
    </details>`;
  }).join("");
  // The running Antardasha's Pratyantar row opens by default, and its
  // rows also fill the Jump panel's "today" chain.
  if (curMd && curAd) {
    const mdIdx = chart.vimshottari.mahadashas.indexOf(curMd);
    const adIdx = curMd.antardashas.indexOf(curAd);
    expandPdRow(chart, mdIdx, adIdx).then((rows) => { if (rows) fillTodayChain(chart, curMd, curAd, rows); });
  }
  const jdInput = $("jumpDate");
  if (jdInput && !jdInput.dataset.touched) jdInput.value = new Date().toISOString().slice(0, 10);
}

// PD row toggles: one delegated listener (the list re-renders whole).
$("dashaList")?.addEventListener("click", (e) => {
  const t = e.target.closest?.(".pd-toggle");
  if (!t || !lastChart) return;
  const mdIdx = Number(t.dataset.md), adIdx = Number(t.dataset.ad);
  const block = $("dashaList").querySelectorAll("details.md-block")[mdIdx];
  const pdRow = block ? block.querySelector(`tr[data-pd-row="${adIdx}"]`) : null;
  if (!pdRow) return;
  if (pdRow.hidden) expandPdRow(lastChart, mdIdx, adIdx);
  else { pdRow.hidden = true; t.setAttribute("aria-expanded", "false"); t.textContent = "▸"; }
});

// Jump to Date: resolve the active MD → AD → PD for the picked date
// (read as the start of that day in the chart's timezone), open the
// tree on it and highlight all three levels.
$("jumpDate")?.addEventListener("change", (e) => { e.target.dataset.touched = "1"; });
$("jumpBtn")?.addEventListener("click", async () => {
  const res = $("jumpResult");
  if (!lastChart || !res) return;
  const v = $("jumpDate").value;
  if (!v) { res.textContent = lang === "hi" ? "पहले तारीख़ चुनें।" : "Pick a date first."; return; }
  const jd = localMidnightJd(v, lastChart.input.tzOffsetMinutes);
  const chain = findActiveChain(lastChart.vimshottari.mahadashas, jd);
  if (!chain) {
    res.textContent = lang === "hi"
      ? "यह तारीख़ गणना की गई विम्शोत्तरी अवधि (120 वर्ष) से बाहर है।"
      : "That date is outside the computed Vimshottari span (120 years from the dasha start).";
    return;
  }
  document.querySelectorAll("#dashaList .jump-hl").forEach((el) => el.classList.remove("jump-hl"));
  const mdIdx = lastChart.vimshottari.mahadashas.indexOf(chain.md);
  const adIdx = chain.md.antardashas.indexOf(chain.ad);
  setResultTab("overview");
  const rows = await expandPdRow(lastChart, mdIdx, adIdx, { highlightJd: jd });
  const pd = rows ? findActivePeriod(rows, jd) : null;
  const block = $("dashaList").querySelectorAll("details.md-block")[mdIdx];
  if (block) {
    block.classList.add("jump-hl");
    block.querySelector(`tr[data-ad-row="${adIdx}"]`)?.classList.add("jump-hl");
  }
  res.innerHTML = `<strong>${fmtDate(v)}:</strong> ${planetName(chain.md.lord)} → ${planetName(chain.ad.lord)}${pd ? ` → ${planetName(pd.lord)}` : ""}` +
    ` <span class="note-text">(${planetName(chain.md.lord)} ${fmtDate(chain.md.startDate)} – ${fmtDate(chain.md.endDate)})</span>`;
  if (block) block.scrollIntoView({ behavior: "smooth", block: "start" });
});


// Item 9: auditable yoga rules (yogas.json) — loaded once, evaluated by the
// generic evaluator; the legacy scan remains for checks the schema cannot
// honestly express (Dhana lord combinations), shown clearly separated.
let yogaRulesPromise = null;
function loadYogaRules() {
  if (!yogaRulesPromise) {
    yogaRulesPromise = fetch("yogas.json").then((r) => (r.ok ? r.json() : null)).then((d) => (d && d.rules) || null).catch(() => null);
  }
  return yogaRulesPromise;
}
loadYogaRules();

function renderYogas(chart, adv) {
  const host = $("yogaBlock");
  const legacyOnly = (items) => items.map((y) => `<p><strong>${esc(y.name)}</strong> — ${esc(y.detail)}</p>`).join("");
  const checkedNote = `<p class="note-text">${lang === "hi" ? "जाँचे गए" : "Checked"}: ${adv.yogas.checked.map(esc).join(", ")}. ${lang === "hi" ? "केवल नामित शास्त्रीय जाँचें चलती हैं — किसी योग का न मिलना इन्हीं जाँचों का परिणाम है।" : "Only the named classical checks listed here are run — absence of a yoga in this list means it was not found by these checks, not that no text anywhere names one."}</p>`;
  loadYogaRules().then((rules) => {
    if (!rules) { host.innerHTML = legacyOnly(adv.yogas.found) + checkedNote; return; }
    const verdicts = evaluateYogas(rules, factsFromChart(chart, adv, dignityOf(chart)));
    const shown = verdicts.filter((v) => v.state !== "absent");
    const covered = (name) => rules.some((r) => name === r.name) || name.startsWith("Kemadruma");
    const rest = adv.yogas.found.filter((y) => !covered(y.name));
    const L = {
      rule: lang === "hi" ? "नियम (yogas.json से)" : "Rule (from yogas.json)",
      facts: lang === "hi" ? "कुंडली के तथ्य" : "Chart facts",
      cancel: lang === "hi" ? "भंग (cancellation)" : "Cancellation (bhanga)",
      source: lang === "hi" ? "स्रोत" : "Source",
      stands: lang === "hi" ? "बनता है" : "Stands",
      cancelled: lang === "hi" ? "बना पर भंग" : "Formed but cancelled",
      none: lang === "hi" ? "जाँची गई सूची से कोई योग नहीं मिला।" : "No yogas from the checked list were found.",
      legacyHead: lang === "hi" ? "विस्तारित जाँचों से भी मिले (ये सूत्र नियम-फ़ाइल में नहीं हैं)" : "Also found by the extended checks (formulations not in the auditable rule file)",
    };
    let html = shown.length ? shown.map((v) => {
      const r = v.rule;
      return `<details class="yoga-card"><summary><strong>${esc(r.name)}</strong> <span class="${v.state === "cancelled" ? "pill-cancel" : "dasha-pill"}">${v.state === "cancelled" ? L.cancelled : L.stands}</span></summary>` +
        `<p><em>${L.rule}:</em> ${esc(r.conditionText)}</p>` +
        `<p><em>${L.facts}:</em></p><ul>${v.facts.map((f) => `<li>${esc(f)}</li>`).join("")}</ul>` +
        (v.state === "cancelled" ? `<p><em>${L.cancel}:</em> ${esc(r.cancellationText || (r.flags ? "Excluded by the rule's excludeCombustOrDebilitated flag." : ""))}</p><ul>${v.cancelFacts.map((f) => `<li>${esc(f)}</li>`).join("")}</ul>` : "") +
        `<p class="note-text">${L.source}: ${esc(r.source)}</p></details>`;
    }).join("") : `<p>${L.none}</p>`;
    if (rest.length) html += `<p class="note-text"><strong>${L.legacyHead}:</strong></p>` + legacyOnly(rest);
    host.innerHTML = html + checkedNote;
  });
}

function renderAdvanced(chart, adv) {
  // Varga mini-charts (North style)
  const factors = [[1, "D1 Rashi"], [2, "D2 Hora"], [3, "D3 Drekkana"], [4, "D4 Chaturthamsa"], [7, "D7 Saptamsa"], [9, "D9 Navamsa"], [10, "D10 Dasamsa"], [12, "D12 Dwadasamsa"], [30, "D30 Trimsamsa"]];
  const ABBR = ["Su", "Mo", "Ma", "Me", "Ju", "Ve", "Sa", "Ra", "Ke"];
  $("vargaGrid").innerHTML = factors.map(([f, label]) => {
    const vp = adv.vargas[f];
    const lag = vp.find((p) => p.id === "L");
    const occ = {};
    (occ[lag.sign] ??= []).push("As");
    for (const p of vp) if (p.id !== "L") (occ[p.sign] ??= []).push(ABBR[p.id]);
    return `<figure>${renderChartSvg("north", { lagnaSign: lag.sign, occupants: occ, label: "D" + f })}<figcaption>${label}</figcaption></figure>`;
  }).join("");

  // Full varga explorer + Bhava Chalit (Stage B)
  const picker = $("vargaPicker");
  if (picker && !picker.options.length) {
    picker.innerHTML = VARGA_FACTORS.map((f) => `<option value="${f}"${f === 9 ? " selected" : ""}>D${f} · ${VARGA_NAMES[f]}</option>`).join("");
  }
  renderVargaExplorer();
  let ct = `<thead><tr><th>Graha</th><th>Rashi house (whole sign)</th><th>Chalit bhava</th></tr></thead><tbody>`;
  const lagSign = chart.lagna.sign;
  ct += `<tr><td>Lagna</td><td>1 (${signName(lagSign)})</td><td>1</td></tr>`;
  for (const g of chart.grahas) {
    const pid = PLANET_NAMES.indexOf(g.name);
    const whole = ((g.sign - lagSign + 12) % 12) + 1;
    const chalit = adv.bhavaChalit.placement[pid];
    ct += `<tr><td>${planetName(g.name)}</td><td>${whole}</td><td>${chalit}${chalit !== whole ? " ← shifted" : ""}</td></tr>`;
  }
  $("chalitTable").innerHTML = ct + "</tbody>" +
    `<p class="note-text">Cusps: ` + adv.bhavaChalit.houses.map((h) => `B${h.house} ${signName(h.rasi)} ${fmtDMS(h.cusp % 30)}`).join(" · ") + `</p>`;

  // Batch 2: Shodashvarga strength matrix — cells from the SAME
  // vargasFull map the explorer above renders (one source of truth);
  // highlights are pure functions of the D1 longitude (varga-matrix.js).
  const mxTable = $("vargaMatrix");
  if (mxTable) {
    const rows = buildMatrix(chart, adv);
    const head = `<thead><tr><th>Graha</th>${MATRIX_FACTORS.map((f) => `<th>D${f}<span class="mx-sub">${VARGA_NAMES[f]}</span></th>`).join("")}<th>${lang === "hi" ? "विशेष" : "Flags"}</th></tr></thead>`;
    const body = rows.map((r) => {
      const cells = MATRIX_FACTORS.map((f) => {
        const cls = ["mx-cell"];
        if (r.vargottama && (f === 1 || f === 9)) cls.push("mx-vargottama");
        if (r.pushkaraNavamsa && f === 9) cls.push("mx-pushkara");
        const dot = r.pushkaraBhaga && f === 9 ? `<sup class="mx-bhaga-dot" title="Pushkara Bhaga">●</sup>` : "";
        return `<td class="${cls.join(" ")}" data-factor="${f}">${SIGN_SHORT[r.cells[f]]}${dot}</td>`;
      }).join("");
      const flags = [
        r.vargottama ? `<span class="tag tag-exalt">Vargottama</span>` : "",
        r.pushkaraNavamsa ? `<span class="tag">Pushkara</span>` : "",
        r.pushkaraBhaga ? `<span class="tag">Pushkara Bhaga</span>` : "",
      ].filter(Boolean).join(" ");
      return `<tr data-mx="${esc(r.name)}"><th scope="row">${r.name === "Lagna" ? (lang === "hi" ? "लग्न" : "Lagna") : planetName(r.name)}</th>${cells}<td class="mx-flags">${flags || "—"}</td></tr>`;
    }).join("");
    mxTable.innerHTML = head + `<tbody>${body}</tbody>`;
  }

  renderSystems(chart);
  renderDashas(chart, adv);

  // Shadbala
  const compNames = [["sthana", "Sthana"], ["kaala", "Kaala"], ["dig", "Dig"], ["cheshta", "Cheshta"], ["naisargika", "Naisargika"], ["drik", "Drik"]];
  let sh = `<thead><tr><th>Graha</th>${compNames.map(([, n]) => `<th>${n}</th>`).join("")}<th>Virupas</th><th>Rupas</th><th>Min</th><th>Ratio</th></tr></thead><tbody>`;
  for (let p = 0; p < 7; p++) {
    sh += `<tr><td>${planetName(PLANET_NAMES[p])}</td>${compNames.map(([k]) => `<td class="num">${adv.shadbala.components[k][p].toFixed(1)}</td>`).join("")}<td class="num">${adv.shadbala.totalsVirupas[p].toFixed(1)}</td><td class="num">${adv.shadbala.rupas[p].toFixed(2)}</td><td class="num">${adv.shadbala.minimums[p]}</td><td class="num">${adv.shadbala.ratios[p].toFixed(2)}</td></tr>`;
  }
  $("shadbalaTable").innerHTML = sh + "</tbody>";

  // Bhava Bala
  let bb = `<thead><tr><th>Bhava</th><th>Adhipathi</th><th>Dig</th><th>Drik</th><th>Total (virupas)</th><th>Rupas</th></tr></thead><tbody>`;
  for (let h = 0; h < 12; h++) {
    bb += `<tr><td>${h + 1} (${signName((chart.lagna.sign + h) % 12)})</td><td class="num">${adv.bhavaBala.adhipathi[h].toFixed(1)}</td><td class="num">${adv.bhavaBala.dig[h].toFixed(1)}</td><td class="num">${adv.bhavaBala.drik[h].toFixed(1)}</td><td class="num">${adv.bhavaBala.totals[h].toFixed(1)}</td><td class="num">${adv.bhavaBala.rupas[h].toFixed(2)}</td></tr>`;
  }
  $("bhavaBalaTable").innerHTML = bb + "</tbody>";

  // Ashtakavarga: BAV rows (Sun..Saturn + Lagna) and SAV
  const bavNames = [...PLANET_NAMES.slice(0, 7), "Lagna"];
  let av = `<thead><tr><th></th>${SIGNS.map((_, i) => `<th>${signName(i).slice(0, 3)}</th>`).join("")}</tr></thead><tbody>`;
  adv.ashtakavarga.bav.forEach((row, i) => {
    av += `<tr><td>${i < 7 ? planetName(bavNames[i]) : bavNames[i]}</td>${row.map((v) => `<td class="num">${v}</td>`).join("")}</tr>`;
  });
  av += `<tr><td><strong>SAV</strong></td>${adv.ashtakavarga.sav.map((v) => `<td class="num"><strong>${v}</strong></td>`).join("")}</tr>`;
  $("ashtakavargaTable").innerHTML = av + "</tbody>" + `<p class="note-text">Sarvashtakavarga total: ${adv.ashtakavarga.savTotal} (classical total 337).</p>`;

  // Prastara Ashtakavarga + Sodhya Pinda (Stage A3)
  const det = adv.ashtakavargaDetail;
  const pSel = $("prastaraSelect");
  if (pSel && !pSel.options.length) {
    pSel.innerHTML = [...PLANET_NAMES.slice(0, 7), "Lagna"].map((n, i) => `<option value="${i}">${n === "Lagna" ? "Lagna" : planetName(n)}</option>`).join("");
  }
  renderPrastara();
  let pin = `<thead><tr><th>Graha</th><th>Rasi Pinda</th><th>Graha Pinda</th><th>Sodhya Pinda</th></tr></thead><tbody>`;
  for (let p = 0; p < 7; p++) {
    pin += `<tr><td>${planetName(PLANET_NAMES[p])}</td><td class="num">${det.raasiPindas[p]}</td><td class="num">${det.grahaPindas[p]}</td><td class="num"><strong>${det.sodhyaPindas[p]}</strong></td></tr>`;
  }
  $("pindaTable").innerHTML = pin + "</tbody>" +
    `<p class="note-text">Shodhita (post-Shodhana) BAV is the working behind these pindas; Rasimana set used: alternate [7,10,8,4,10,5,7,8,9,5,11,12] (PyJHora default). Full method under “Show Math &amp; Source” below the Prastara table.</p>`;

  // Vimsopaka
  let vm = `<thead><tr><th>Graha</th><th>Shadvarga score</th><th>Saptavarga score</th></tr></thead><tbody>`;
  for (let p = 0; p < 9; p++) {
    vm += `<tr><td>${planetName(PLANET_NAMES[p])}</td><td class="num">${adv.vimsopaka.shadvarga[p].score.toFixed(2)}</td><td class="num">${adv.vimsopaka.saptavarga[p].score.toFixed(2)}</td></tr>`;
  }
  $("vimsopakaTable").innerHTML = vm + "</tbody>";

  // Karakas + arudhas
  $("karakaBlock").innerHTML =
    `<table class="kv-table"><tbody>` +
    adv.karakas.map((k, i) => `<tr><td>${KARAKA_NAMES[i]}</td><td>${planetName(PLANET_NAMES[k.planet])}</td><td class="num">${k.degInSign.toFixed(2)}° in sign</td></tr>`).join("") +
    `</tbody></table>` +
    `<p class="note-text">Karakamsa (sign of the Atmakaraka in D9): <strong>${signName(SIGNS_SAFE(adv.karakamsa))}</strong>. Arudha padas: ` +
    adv.arudhas.map((s, i) => `A${i + 1} ${signName(s)}`).join(" · ") + `</p>` +
    `<p class="note-text">Ishta Phala: ` + adv.ishta.map((v, p) => `${planetName(PLANET_NAMES[p])} ${v}`).join(" · ") + `</p>`;

  // Yogas — auditable rule cards (item 9) + legacy remainder
  renderYogas(chart, adv);

  // Extra dashas + times
  const asht = adv.ashtottari.applicable
    ? `<p><strong>Ashtottari Dasha</strong> (applies to this chart by the classical condition):</p><table class="kv-table"><tbody>` +
      adv.ashtottari.rows.map((r) => `<tr${r.isCurrent ? ' class="current"' : ""}><td>${planetName(r.lord)}${r.isCurrent ? " ●" : ""}</td><td>${fmtDate(r.startDate)}</td><td>${fmtDate(r.endDate)}</td></tr>`).join("") + `</tbody></table>`
    : `<p><strong>Ashtottari Dasha:</strong> the classical applicability condition is not met for this chart, so it is not shown.</p>`;
  const nara = `<p><strong>Narayana Dasha</strong> (seed: ${adv.narayana.seed}):</p><table class="kv-table"><tbody>` +
    adv.narayana.rows.slice(0, 12).map((r) => `<tr${r.isCurrent ? ' class="current"' : ""}><td>${signName(SIGNS_SAFE(r.sign))}${r.isCurrent ? " ●" : ""}</td><td>${fmtDate(r.startDate)}</td><td>${fmtDate(r.endDate)}</td></tr>`).join("") + `</tbody></table>`;
  $("extraDashaBlock").innerHTML =
    `<p class="note-text">Sunrise ${adv.sunrise !== null ? adv.sunrise.toFixed(2) + " h" : "—"} · Sunset ${adv.sunset !== null ? adv.sunset.toFixed(2) + " h" : "—"} (local, Hindu rising convention — the same sunrise used for sunrise-based Panchanga).</p>` + asht + nara;
}
function SIGNS_SAFE(name) { const i = SIGNS.indexOf(name); return i < 0 ? 0 : i; }

// ---------- Phase 5/6 section renderers ----------
function renderDoshas(chart) {
  const hi = lang === "hi";
  const dz = doshaChecks(chart);
  const m = dz.manglik;
  const manglikHtml = m.present
    ? `<p><strong>${hi ? "मांगलिक दोष: स्थिति से उपस्थित" : "Manglik Dosha: present by placement"}</strong> (${esc(m.hits.join("; "))}).</p>` +
      (m.cancellations.length
        ? `<p><strong>${hi ? "लागू भंग (रद्दीकरण):" : "Cancellations that apply:"}</strong></p><ul>${m.cancellations.map((c) => `<li>${esc(c)}</li>`).join("")}</ul><p>${hi ? "इन शास्त्रीय भंगों के साथ दोष <strong>रद्द / अप्रभावी</strong> माना जाता है।" : "With these classical cancellations, the dosha is read as <strong>cancelled / not effective</strong>."}</p>`
        : `<p>${hi ? "जाँची गई सूची से कोई शास्त्रीय भंग लागू नहीं होता।" : "No classical cancellation from the checked list applies."}</p>`) +
      `<p class="note-text">${esc(m.reason)}</p>`
    : `<p><strong>${hi ? "मांगलिक दोष: उपस्थित नहीं।" : "Manglik Dosha: not present."}</strong></p><p class="note-text">${esc(m.reason)}</p>`;
  const ks = dz.kaalSarp;
  const ksHtml = ks.present
    ? `<p><strong>${hi ? "काल सर्प दोष: उपस्थित" : "Kaal Sarp Dosha: present"} — ${esc(ks.type)}.</strong></p><p class="note-text">${esc(ks.reason)}</p>`
    : `<p><strong>${hi ? "काल सर्प दोष: उपस्थित नहीं।" : "Kaal Sarp Dosha: not present."}</strong></p><p class="note-text">${esc(ks.reason)}</p>`;
  const pd = dz.pitra;
  const pdHtml = `<p><strong>${hi ? "पितृ दोष" : "Pitra Dosha"}: ${pd.present ? (hi ? "नीचे दी परिभाषा से उपस्थित" : "present by the definition below") : (hi ? "नीचे दी परिभाषा से उपस्थित नहीं" : "not present by the definition below")}.</strong></p>` +
    (pd.reasons.length ? `<ul>${pd.reasons.map((r) => `<li>${esc(r)}</li>`).join("")}</ul>` : "") +
    `<p class="note-text">${esc(pd.definition)}</p>`;
  $("doshaBlock").innerHTML = `<h3>${hi ? "मांगलिक (मंगल दोष)" : "Manglik (Mangal Dosha)"}</h3>${manglikHtml}<h3>${hi ? "काल सर्प" : "Kaal Sarp"}</h3>${ksHtml}<h3>${hi ? "पितृ दोष" : "Pitra Dosha"}</h3>${pdHtml}`;
  // Bhanga & exceptions audit: every finding with its evaluated conditions.
  const bRows = bhangaChecks(chart);
  $("bhangaBlock").innerHTML = bRows.length
    ? bRows.map((r) => `<p><strong>${esc(r.finding)}</strong> — ${r.formed === false && !r.cancelled ? "does not form" : r.cancelled ? "<strong>cancelled (bhanga applies)</strong>" : "stands (no cancellation applies)"}</p><ul>${r.conditions.map((c) => `<li>${c.applies ? "✓" : "✗"} ${esc(c.label)}</li>`).join("")}</ul><p class="note-text">${esc(r.cite)}</p>`).join("")
    : `<p class="note-text">No debilitated graha and no Kemadruma formation in this chart — nothing to cancel.</p>`;
}

function renderSadeSati(chart) {
  const moon = chart.grahas.find((g) => g.name === "Moon");
  const ss = lastSadeSati;
  if (!ss) { $("sadesatiBlock").innerHTML = ""; return; }
  const rows = ss.periods.filter((p) => p.active || new Date(p.to) > new Date(Date.now() - 400 * 86400000)).slice(0, 8);
  const hiS = lang === "hi";
  const phaseHi = (ph) => !hiS ? ph : ({
    "Sade Sati — first phase (Saturn in the sign before your Moon sign)": "साढ़े साती — पहला चरण (शनि आपकी चंद्र राशि से पहले वाली राशि में)",
    "Sade Sati — second (peak) phase (Saturn over your Moon sign)": "साढ़े साती — दूसरा (शिखर) चरण (शनि आपकी चंद्र राशि पर)",
    "Sade Sati — third phase (Saturn in the sign after your Moon sign)": "साढ़े साती — तीसरा चरण (शनि आपकी चंद्र राशि के बाद वाली राशि में)",
    "Dhaiya — Saturn 4th from your Moon sign (Kantaka Shani)": "ढैया — शनि आपकी चंद्र राशि से चौथे भाव में (कंटक शनि)",
    "Dhaiya — Saturn 8th from your Moon sign (Ashtama Shani)": "ढैया — शनि आपकी चंद्र राशि से आठवें भाव में (अष्टम शनि)",
  })[ph] || ph;
  $("sadesatiBlock").innerHTML =
    `<p>${hiS ? "चंद्र राशि" : "Moon sign"}: <strong>${signName(moon.sign)}</strong>. ${ss.current ? `${hiS ? "अभी चल रही है" : "Running now"}: <strong>${esc(phaseHi(ss.current.phase))}</strong>, ${fmtDate(ss.current.from)} – ${fmtDate(ss.current.to)}.` : (hiS ? "इस चंद्र राशि के लिए अभी कोई साढ़े साती या ढैया अवधि नहीं चल रही।" : "No Sade Sati or Dhaiya period is running right now for this Moon sign.")}</p>` +
    (rows.length ? `<table class="kv-table"><thead><tr><th>${hiS ? "अवधि" : "Period"}</th><th>${hiS ? "से" : "From"}</th><th>${hiS ? "तक" : "To"}</th></tr></thead><tbody>` +
      rows.map((p) => `<tr${p.active ? ' class="current"' : ""}><td>${esc(phaseHi(p.phase))}${p.active ? " ●" : ""}</td><td>${fmtDate(p.from)}</td><td>${fmtDate(p.to)}</td></tr>`).join("") + `</tbody></table>` : "") +
    `<p class="note-text">${hiS ? "तिथियाँ शनि के वास्तविक राशि परिवर्तनों (लाहिरी) से गणना की गई हैं और वक्री पारगमन के आसपास कुछ दिन इधर-उधर हो सकती हैं। शास्त्रीय ग्रंथ इन्हें धैर्य और स्थिर कार्य की अवधि मानते हैं — किसी विशिष्ट घटना की भविष्यवाणी नहीं।" : "Dates are computed from Saturn's actual sign changes (Lahiri) and can shift by a few days around retrograde crossings. Classical texts treat these as periods for patience and steady work — not as predictions of specific events."}</p>`;
}

function renderRemedies(adv) {
  let weakest = 0;
  for (let p = 1; p < 7; p++) if (adv.shadbala.ratios[p] < adv.shadbala.ratios[weakest]) weakest = p;
  const name = PLANET_NAMES[weakest];
  const r = remediesData[name];
  $("remediesBlock").innerHTML =
    `<p>Weakest graha by Shadbala in this chart: <strong>${planetName(name)}</strong> (${adv.shadbala.rupas[weakest].toFixed(2)} rupas, ratio ${adv.shadbala.ratios[weakest].toFixed(2)} of its classical minimum).</p>` +
    `<p><strong>Mantra:</strong> ${esc(r.mantra)} — traditionally ${esc(r.mantraCount)}.</p>` +
    `<p><strong>Dana (charity):</strong> ${esc(r.dana)}</p>` +
    `<p><strong>Vrat / practice:</strong> ${esc(r.vrat)}</p>` +
    `<p class="note-text">${esc(remediesData._note)}</p>`;
}

function renderBaby(chart) {
  const moon = chart.grahas.find((g) => g.name === "Moon");
  const syl = padaSyllable(moon.nakshatra.index, moon.nakshatra.pada);
  let table = `<table class="kv-table"><thead><tr><th>Nakshatra</th><th>Pada 1</th><th>Pada 2</th><th>Pada 3</th><th>Pada 4</th></tr></thead><tbody>`;
  NAKSHATRAS.forEach((n, i) => {
    table += `<tr${i === moon.nakshatra.index ? ' class="current"' : ""}><td>${nakName(i)}</td>${PADA_SYLLABLES[i].map((s) => `<td>${s}</td>`).join("")}</tr>`;
  });
  table += `</tbody></table>`;
  $("babyBlock").innerHTML =
    `<p>The Moon in this chart is in <strong>${nakName(moon.nakshatra.index)}, Pada ${moon.nakshatra.pada}</strong> — the classical starting syllable for a name is <strong>${syl}</strong>.</p>` +
    `<details class="md-block"><summary>Full 27 × 4 pada syllable table</summary><div class="ad-wrap table-scroll">${table}</div></details>` +
    `<p class="note-text">Table verified against two published sources (VedicMarga; Kaalveda) with a third corroborating (AstroMystra/Wikipedia list) — sound-level agreement 107–108 of 108 cells. Known variants: Uttara Bhadrapada Pada 4 is shown as "Nya"; Shravana also has an attested alternative set (Ju, Je, Jo, Gha) in some lineages.</p>`;
}

function renderSensitivity() {
  const segs = lastSensSegs || [];
  $("sensitivityBlock").innerHTML =
    `<table class="kv-table"><thead><tr><th>Time offset</th><th>Lagna</th><th>Moon sign</th></tr></thead><tbody>` +
    segs.map((s) => `<tr${s.offset === 0 ? ' class="current"' : ""}><td>${s.offset > 0 ? "+" : ""}${s.offset} min${s.offset === 0 ? " (entered time)" : ""}</td><td>${signName(SIGNS_SAFE(s.lagnaSign))}</td><td>${signName(SIGNS_SAFE(s.moonSign))}</td></tr>`).join("") +
    `</tbody></table><p class="note-text">Each row starts a stretch of minutes with that combination. If the combination changes inside your uncertainty window, treat the affected readings with care.</p>`;
}

// Item 11.5: the same sensitivity machinery as a live slider beside the
// chart. Dragging only PREVIEWs (Lagna / Moon degree / Sandhi warnings
// update in place, page not regenerated); Apply writes the shifted time
// into the form and regenerates. The preview state is labelled as such.
function sensShiftedInput(offsetMin) {
  const base = Date.UTC(lastInput.year, lastInput.month - 1, lastInput.day, lastInput.hour, lastInput.minute, lastInput.second || 0) + offsetMin * 60000;
  const d = new Date(base);
  return { ...lastInput, year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate(), hour: d.getUTCHours(), minute: d.getUTCMinutes(), second: d.getUTCSeconds() };
}
// Batch 1 slider choice: previews paint SYNCHRONOUSLY from the
// per-generate cache built by the COMPUTE_SENSITIVITY job — all 61
// offsets, core + ayanamsa-shifted, computed by the exact same worker
// code as an on-demand preview (parity-proven in verify-worker.mjs).
// A postMessage round-trip per drag tick measurably lagged behind
// immediate reads, and a main-thread engine would be a second engine
// instance to keep in lockstep; the cache keeps one compute source
// (the worker) and zero drag latency. If the cache is ever missing
// (older chart, ayanamsa changed without regenerating), the preview
// falls back to the COMPUTE_PREVIEW job with a latest-wins guard.
let sensPreviewSeq = 0;
function renderSensPreview() {
  const slider = $("ovSensSlider");
  if (!slider || !lastChart) return;
  const off = parseInt(slider.value, 10) || 0;
  $("ovSensOffset").textContent = `${off > 0 ? "+" : ""}${off} min`;
  if (off === 0) { paintSensPreview(lastChart, off); return; }
  const cached = lastSensCache?.get(off);
  if (cached) { paintSensPreview(cached.shifted ?? cached.core, off); return; }
  const seq = ++sensPreviewSeq;
  ephem.call("COMPUTE_PREVIEW", { input: sensShiftedInput(off), ayanamsaKey: state.ayanamsa })
    .then(({ chart: c }) => {
      if (seq !== sensPreviewSeq) return;
      if ((parseInt($("ovSensSlider").value, 10) || 0) !== off) return;
      paintSensPreview(c, off);
    })
    .catch(() => { /* keep the previous preview on a transient failure */ });
}
function paintSensPreview(c, off) {
  const moon = c.grahas.find((g) => g.name === "Moon");
  $("ovSensLagna").textContent = `${signName(c.lagna.sign)} ${fmtDMS(c.lagna.degree)}`;
  $("ovSensMoon").textContent = `${signName(moon.sign)} ${fmtDMS(moon.degree)}`;
  const warns = [];
  if (c.lagna.boundaryDist < 1) warns.push(lang === "hi" ? "लग्न संधि पर है" : "Lagna is in Sandhi (within 1° of a sign edge)");
  if (moon.boundaryDist < 1) warns.push(lang === "hi" ? "चंद्र संधि पर है" : "Moon is in Sandhi (within 1° of a sign edge)");
  if (c.lagna.sign !== lastChart.lagna.sign) warns.push(lang === "hi" ? "लग्न राशि बदल जाती है" : "Lagna sign changes at this offset");
  if (moon.sign !== lastChart.grahas.find((g) => g.name === "Moon").sign) warns.push(lang === "hi" ? "चंद्र राशि बदल जाती है — दशा बदल जाएगी" : "Moon sign changes at this offset — the dasha sequence changes");
  $("ovSensWarn").innerHTML = warns.length ? warns.map((w) => `<span class="tag tag-edge">${esc(w)}</span>`).join(" ") : (lang === "hi" ? "इस ऑफ़सेट पर कोई संधि चेतावनी नहीं।" : "No Sandhi warning at this offset.");
  $("ovSensState").textContent = off === 0
    ? (lang === "hi" ? "दर्ज किया गया समय दिख रहा है।" : "Showing the entered birth time.")
    : (lang === "hi" ? "पूर्वावलोकन — लागू नहीं हुआ। मुख्य कुंडली अभी भी दर्ज समय की है।" : "Preview only — not applied. The main chart still shows the entered birth time.");
  $("ovSensApply").disabled = off === 0;
}
$("ovSensSlider")?.addEventListener("input", renderSensPreview);
$("ovSensApply")?.addEventListener("click", () => {
  const off = parseInt($("ovSensSlider").value, 10) || 0;
  if (!off || !lastInput) return;
  const s = sensShiftedInput(off);
  $("dobInput").value = `${s.year}-${String(s.month).padStart(2, "0")}-${String(s.day).padStart(2, "0")}`;
  $("tobInput").value = `${String(s.hour).padStart(2, "0")}:${String(s.minute).padStart(2, "0")}`;
  $("ovSensSlider").value = "0";
  computeFromForm();
});

function renderKP(kp) {
  $("kpNote").innerHTML =
    `KP is a separate system with its own ayanamsa — shown openly: <strong>KP ayanamsa ${kp.ayanamsa.toFixed(4)}°</strong> (Krishnamurti), Placidus cusps. Star and sub lords use the standard Vimshottari-proportional subdivision, verified against PyJHora's KP tables (21/21 points). The kpastro package was not available for cross-checking and is not used.`;
  $("kpPlanetTable").innerHTML = `<thead><tr><th>Graha</th><th>Longitude</th><th>Nakshatra</th><th>Star lord</th><th>Sub lord</th></tr></thead><tbody>` +
    kp.planets.map((p) => `<tr><td>${planetName(p.name)}</td><td>${signName(p.sign)} ${fmtDMS(p.degree)}</td><td>${nakName(NAKSHATRAS.indexOf(p.nakshatra))}</td><td>${p.starLord}</td><td>${p.subLord}</td></tr>`).join("") + `</tbody>`;
  $("kpCuspTable").innerHTML = `<thead><tr><th>Cusp</th><th>Longitude</th><th>Nakshatra</th><th>Star lord</th><th>Sub lord</th></tr></thead><tbody>` +
    kp.cusps.map((c) => `<tr><td>${c.house}</td><td>${signName(c.sign)} ${fmtDMS(c.degree)}</td><td>${nakName(NAKSHATRAS.indexOf(c.nakshatra))}</td><td>${c.starLord}</td><td>${c.subLord}</td></tr>`).join("") + `</tbody>`;
  // Item 10: the 249 sub-lord reference table applied to this chart.
  const row249 = (label, p) => {
    const r = kp249Lookup(p.abs);
    return `<tr><td>${label}</td><td>${signName(p.sign)} ${fmtDMS(p.degree)}</td><td>${planetName(r.signLord)}</td><td>${planetName(r.starLord)}</td><td>${planetName(r.subLord)}</td><td class="num">#${r.index}</td></tr>`;
  };
  const head249 = `<thead><tr><th></th><th>Longitude</th><th>Sign Lord</th><th>Star Lord</th><th>Sub Lord</th><th>249 row</th></tr></thead><tbody>`;
  $("kp249CuspTable").innerHTML = head249 + kp.cusps.map((c) => row249(String(c.house), c)).join("") + "</tbody>";
  $("kp249GrahaTable").innerHTML = head249 + kp.planets.map((p) => row249(planetName(p.name), p)).join("") + "</tbody>";
  renderKPDeep(kp);
}

// Stage E: KP deep panels (in the More tab, shown by the KP system pill).
function renderKPDeep(kp) {
  // Ruling Planets for *now* at the birth place — computed by the
  // COMPUTE_RULING job during computeFromForm (same "now" inputs).
  const rp = lastRuling || [];
  $("rpTable").innerHTML = `<thead><tr><th>Ruling Planet role</th><th>Planet</th></tr></thead><tbody>` +
    rp.map((r) => `<tr><td>${esc(r.role)}</td><td>${planetName(r.planet)}</td></tr>`).join("") + `</tbody>`;
  const sig = significators(kp);
  const fmtList = (a) => (a.length ? a.map((n) => planetName(n)).join(", ") : "—");
  $("sigTable").innerHTML = `<thead><tr><th>Bhava</th><th>Lord</th><th>A (in star of occupants)</th><th>B (occupants)</th><th>C (in star of lord)</th><th>D (lord)</th></tr></thead><tbody>` +
    sig.map((r) => `<tr><td>${r.house}</td><td>${planetName(r.lord)}</td><td>${fmtList(r.A)}</td><td>${fmtList(r.B)}</td><td>${fmtList(r.C)}</td><td>${planetName(r.D[0])}</td></tr>`).join("") + `</tbody>`;
  const il = cuspalInterlinks(kp);
  $("interlinkTable").innerHTML = `<thead><tr><th>Cusp</th><th>Sign lord</th><th>Star lord</th><th>Sub lord</th><th>Sub-sub lord</th></tr></thead><tbody>` +
    il.cusps.map((c) => `<tr><td>${c.house}</td><td>${planetName(c.signLord)}</td><td>${planetName(c.starLord)}</td><td>${planetName(c.subLord)}</td><td>${planetName(c.ssl)}</td></tr>`).join("") + `</tbody>`;
  const shared = Object.entries(il.groups).filter(([, hs]) => hs.length > 1);
  $("sslGroups").innerHTML = shared.length
    ? "Cusps sharing a sub-sub lord (interlinks): " + shared.map(([p, hs]) => `<strong>${planetName(p)}</strong> → cusps ${hs.join(", ")}`).join(" · ")
    : "Cusps sharing a sub-sub lord: none in this chart.";
}

// ---------- compare tool (6.2) ----------
function buildCompareForm(chart) {
  const form = $("compareForm");
  form.innerHTML = chart.grahas.map((g) =>
    `<div class="form-row"><label class="field"><span class="field-label">${g.name} — sign</span><select data-cmp-sign="${g.name}">${SIGNS.map((s, i) => `<option value="${i}"${i === g.sign ? " selected" : ""}>${s}</option>`).join("")}</select></label>` +
    `<label class="field"><span class="field-label">${g.name} — degree in sign</span><input type="number" step="0.01" min="0" max="30" data-cmp-deg="${g.name}" value="${g.degree.toFixed(2)}"></label></div>`
  ).join("") + `<div class="kv-actions"><button class="btn-primary" type="submit"><span>Compare</span></button></div>`;
  form.onsubmit = (e) => {
    e.preventDefault();
    const rows = chart.grahas.map((g) => {
      const otherSign = parseInt(form.querySelector(`[data-cmp-sign="${g.name}"]`).value, 10);
      const otherDeg = parseFloat(form.querySelector(`[data-cmp-deg="${g.name}"]`).value);
      const otherAbs = otherSign * 30 + (Number.isNaN(otherDeg) ? 0 : otherDeg);
      let diff = ((otherAbs - g.abs + 540) % 360) - 180;
      let cause = "Close match (within rounding).";
      const ad = Math.abs(diff);
      if (ad > 0.005 && ad < 0.03) cause = "Tiny difference — rounding or a slightly different ephemeris version.";
      else if (ad >= 0.03 && ad < 0.25) cause = "Small steady shift on all grahas — likely a different ayanamsa variant (e.g. Lahiri vs True Chitra differ by ~0.01°, Raman by ~1.45°).";
      else if (ad >= 0.25 && ad < 2) cause = "Steady shift — check the other software's ayanamsa setting first.";
      if ((g.name === "Rahu" || g.name === "Ketu") && ad > 0.5 && ad < 2.5) cause = "Node difference of this size usually means Mean node vs True node — check that setting in the other software.";
      if (ad >= 2) cause = "Large difference — check birth time, timezone and date in the other software; also its ayanamsa.";
      return `<tr><td>${planetName(g.name)}</td><td class="num">${signName(g.sign)} ${fmtDMS(g.degree)}</td><td class="num">${signName(otherSign)} ${fmtDMS(Number.isNaN(otherDeg) ? 0 : otherDeg)}</td><td class="num">${diff >= 0 ? "+" : ""}${diff.toFixed(3)}°</td><td>${cause}</td></tr>`;
    }).join("");
    $("compareResult").innerHTML = `<div class="table-scroll"><table class="kv-table"><thead><tr><th>Graha</th><th>KundliVed</th><th>Other software</th><th>Difference</th><th>Likely reason</th></tr></thead><tbody>${rows}</tbody></table></div>` +
      `<p class="note-text">A difference that is nearly the same for every graha is almost always the ayanamsa. A difference only in Rahu/Ketu is almost always the node setting. A difference only in the Lagna points to birth time or the lagna method.</p>`;
  };
}

// ---------- main compute flow ----------
// Scroll preference for the render this compute produces. The on-load
// profile restore sets it false (a returning visitor's chart is simply
// there again — the page must not yank itself to the result); explicit
// generations (Generate, Load sample, profile pick) scroll as before.
// Set at every compute entry, consumed by renderAll, so an aborted
// compute can never leak the preference into the next one.
let pendingResultScroll = true;

async function computeFromForm(fromSample = false, opts = {}) {
  pendingResultScroll = opts.scroll !== false;
  const status = $("formStatus");
  const dateVal = $("dobInput").value;
  const timeVal = $("unsureCheck").checked ? "12:00" : $("tobInput").value;
  const lat = parseFloat($("latInput").value);
  const lon = parseFloat($("lonInput").value);
  if (!dateVal || !timeVal || Number.isNaN(lat) || Number.isNaN(lon)) {
    status.textContent = "Please pick a birth place from the list (or enter its latitude and longitude under “Enter coordinates manually”), and fill date and time.";
    return;
  }
  const [y, mo, d] = dateVal.split("-").map(Number);
  const [hh, mm] = timeVal.split(":").map(Number);
  // Historical offset: if the picked place carries an IANA zone, the
  // offset for THIS birth date comes from the tz database (DST and
  // historical rules included); otherwise the selected fixed offset.
  const tzMins = offsetForForm("main", "tzSelect", y, mo, d, hh, mm);
  const btn = $("submitBtn");
  btn.disabled = true;
  status.textContent = "Calculating on this device…";
  try {
    // Switch to the Calculator view synchronously, before the first
    // await — a generate clicked from any other view must land the
    // user here immediately (the chart itself follows when ready).
    // The starting view is remembered so renderAll does not yank the
    // user back if they deliberately navigate elsewhere while the
    // worker jobs are still running.
    viewAtGenerateStart = currentView;
    if (currentView !== "calculator") setView("calculator", { scroll: false });
    const input = { year: y, month: mo, day: d, hour: hh, minute: mm, tzOffsetMinutes: tzMins, lat, lon, nodeType: state.node };
    // Batch 1: the chart, advanced pack and KP come from one worker job
    // (ayanamsa shift included — Phase 6.1 behaviour unchanged), then
    // the heavier per-chart packs fan out as parallel jobs so the page
    // renders as soon as the core chart lands.
    state.ayanamsa = $("ayanamsaSelect").value;
    const bundle = await ephem.call("COMPUTE_CHART", { input, ayanamsaKey: state.ayanamsa });
    const chart = bundle.chart;
    lastInput = input;
    lastChart = chart;
    lastAdv = bundle.adv;
    lastKp = bundle.kp;
    lastReceiptMeta = bundle.meta;
    lastMeta = {
      name: $("nameInput").value.trim(),
      dateStr: fmtDate(dateVal), timeStr: timeVal,
      placeStr: $("placeInput").value.trim() || "Manual coordinates",
      lat, lon, tz: input.tzOffsetMinutes,
    };
    const moon = chart.grahas.find((g) => g.name === "Moon");
    const tz = input.tzOffsetMinutes;
    const nowLocal = new Date(Date.now() + tz * 60000);
    const nowInput = {
      year: nowLocal.getUTCFullYear(), month: nowLocal.getUTCMonth() + 1, day: nowLocal.getUTCDate(),
      hour: nowLocal.getUTCHours(), minute: nowLocal.getUTCMinutes(), second: nowLocal.getUTCSeconds(),
      lat: input.lat, lon: input.lon, tzOffsetMinutes: tz,
    };
    const [dashas, deep, phaseA, sade, ruling, sens, gochar] = await Promise.all([
      ephem.call("COMPUTE_DASHAS", { chart }),
      ephem.call("COMPUTE_DEEP", { input, chart }),
      ephem.call("COMPUTE_PHASEA", { chart, adv: bundle.adv }),
      ephem.call("COMPUTE_SADE_SATI", { moonSign: moon.sign }),
      ephem.call("COMPUTE_RULING", { nowInput }),
      ephem.call("COMPUTE_SENSITIVITY", { input, ayanamsaKey: state.ayanamsa }),
      ephem.call("COMPUTE_GOCHAR", { tzOffsetMinutes: tz, ayanamsaKey: state.ayanamsa }),
    ]);
    lastDashas = dashas; lastDeep = deep; lastPhaseA = phaseA;
    lastSadeSati = sade.result; lastRuling = ruling.rows; lastSensSegs = sens.segments;
    lastSensCache = new Map(sens.previews.map((p) => [p.offset, p]));
    lastGochar = gochar; lastGocharKey = `${tz}|${state.ayanamsa}`;
    syncProfile(input, chart);
    rememberActiveProfile();
    // Daily first (awaited): its personal strip + Bala defaults follow
    // the new chart, and the Daily view is fully painted before the
    // result view reveals — the pre-Batch-1 synchronous ordering.
    await renderDaily();
    renderAll(chart);
    cloudCrossCheck(input);
    // Settle the panels that were synchronous before Batch 1, so the
    // result view is complete when computeFromForm resolves.
    await Promise.allSettled([renderVarshaphal(), renderMasa(), renderSkyCalendar(), renderLifeWeather(), renderAstro()]);
    status.textContent = fromSample ? "Sample birth data calculated live on this device." : "";
  } catch (err) {
    status.textContent = `Calculation failed: ${err.message}`;
    renderSampleFallback();
  } finally {
    btn.disabled = false;
  }
}

const pad2 = (n) => String(n).padStart(2, "0");
function fmtHours(h) {
  if (h === null || h === undefined || !Number.isFinite(h)) return "—";
  const day = Math.floor(h / 24);
  const x = ((h % 24) + 24) % 24;
  const hh = Math.floor(x), mm = Math.floor((x - hh) * 60 + 1e-9);
  return `${pad2(hh)}:${pad2(mm)}${day > 0 ? ` (+${day}d)` : day < 0 ? ` (${day}d)` : ""}`;
}

// Stage D: dasha pack + Jaimini argala. Dates via the engine's local formatter.
function renderDashas(chart, adv) {
  // Batch 1: the dasha pack comes precomputed (with local dates) from
  // the COMPUTE_DASHAS job — same rows the engine modules produced.
  const D = lastDashas || { yogini: [], chara: [], kalachakra: [], sudarshana: [] };
  const periodRows = (rows, label) => `<thead><tr><th>${label}</th><th>Years</th><th>From</th><th>To</th></tr></thead><tbody>` +
    rows.map((r) => `<tr><td>${esc(r.label)}</td><td class="num">${r.years}</td><td>${r.startDate}</td><td>${r.endDate}</td></tr>`).join("") + "</tbody>";
  $("yoginiTable").innerHTML = periodRows(D.yogini.map((r) => ({ ...r, label: `${r.name} (${planetName(PLANET_NAMES[r.lord])})` })), "Yogini");
  $("charaTable").innerHTML = periodRows(D.chara.map((r) => ({ ...r, label: signName(SIGNS[r.sign]) })), "Sign");
  $("kalachakraTable").innerHTML = periodRows(D.kalachakra.map((r) => ({ ...r, label: signName(SIGNS[r.sign]) })), "Sign");
  $("sudarshanaTable").innerHTML = `<thead><tr><th>Year from</th><th>Lagna sign</th><th>Moon sign</th><th>Sun sign</th></tr></thead><tbody>` +
    D.sudarshana.map((r) => `<tr><td>${r.startDate}</td><td>${signName(SIGNS[r.lagnaSign])}</td><td>${signName(SIGNS[r.moonSign])}</td><td>${signName(SIGNS[r.sunSign])}</td></tr>`).join("") + "</tbody>";
  $("jaiminiLine").innerHTML = `Karakamsha (Atmakaraka in D9): <strong>${signName(SIGNS_SAFE(adv.karakamsa))}</strong> · Arudha Lagna (AL): <strong>${signName(adv.arudhas[0])}</strong> · Upapada (UL, arudha of the 12th): <strong>${signName(adv.arudhas[11])}</strong>`;
  const pName = (id) => planetName(PLANET_NAMES[id]);
  $("argalaTable").innerHTML = `<thead><tr><th>House</th><th>Sign</th><th>Argala (intervening grahas, from 2/4/5/11)</th><th>Virodhargala (obstructing, from 12/10/9/3)</th></tr></thead><tbody>` +
    argala(chart).map((r) => `<tr><td>${r.house}</td><td>${signName(SIGNS[r.sign])}</td><td>${r.argala.length ? r.argala.map(pName).join(", ") : "—"}</td><td>${r.virodha.length ? r.virodha.map(pName).join(", ") : "—"}</td></tr>`).join("") + "</tbody>";
  renderVarshaphal();
  renderDeep(chart);
  renderLalKitab(chart);
  renderLifeWeather();
}

// Astrocartography line colours — Parchment & Kumkum sets: the light
// set on the parchment map, the same hues lightened on the dark map.
const ACG_COLORS = { Sun: "#C8921B", Moon: "#5B6B9A", Mars: "#B3261E", Mercury: "#2F7D4A", Jupiter: "#D2751A", Venus: "#C2578A", Saturn: "#5F6B80", Rahu: "#7B4FD1", Ketu: "#8A6D3B" };
const ACG_COLORS_DARK = { Sun: "#E3B04B", Moon: "#93A5D6", Mars: "#F0958E", Mercury: "#7ED492", Jupiter: "#FFA94D", Venus: "#FF8FC7", Saturn: "#9BA3B4", Rahu: "#C39BFF", Ketu: "#D9C08A" };
const acgColors = () => {
  const t = document.documentElement.dataset.theme;
  const dark = t === "dark" || (!t && typeof matchMedia !== "undefined" && matchMedia("(prefers-color-scheme: dark)").matches);
  return dark ? ACG_COLORS_DARK : ACG_COLORS;
};
const acgEnabled = new Set(["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn", "Rahu", "Ketu"]);
let acgPan = 0; // horizontal pan of the ACG map, in SVG units (drag)
// Batch 3: the inspected point (map tap or gazetteer city) whose
// nearby lines are listed under the map.
let acgTap = null;
const ACG_KIND_GLOSS = { MC: "culminating — on the meridian above", IC: "anti-culminating — on the meridian below", ASC: "rising on the eastern horizon", DSC: "setting on the western horizon" };
const ACG_THEMES = { Sun: "vitality and visibility", Moon: "home and the public", Mars: "energy and drive", Mercury: "trade, study and messages", Jupiter: "growth and teachers", Venus: "comfort and relationships", Saturn: "work and discipline", Rahu: "ambition and foreign places", Ketu: "detachment and research" };
function renderAcgNearby() {
  const box = $("acgNearby");
  if (!box) return;
  if (!acgTap || !lastAcg) { box.innerHTML = ""; return; }
  const hi = lang === "hi";
  const rows = linesNearPoint(lastAcg, acgTap.lat, acgTap.lon, 300);
  const where = acgTap.name ? esc(acgTap.name)
    : `${Math.abs(acgTap.lat).toFixed(2)}°${acgTap.lat >= 0 ? "N" : "S"}, ${Math.abs(acgTap.lon).toFixed(2)}°${acgTap.lon >= 0 ? "E" : "W"}`;
  if (!rows.length) {
    box.innerHTML = `<p class="note-text">${hi ? `${where} के 300 km के भीतर कोई ग्रह-रेखा नहीं है।` : `No planetary line passes within 300 km of ${where}.`}</p>`;
    return;
  }
  box.innerHTML = `<p>${hi ? `${where} के 300 km के भीतर की रेखाएँ:` : `Lines within 300 km of ${where}:`}</p>` +
    `<div class="table-scroll"><table class="kv-table"><tbody>` +
    rows.map((r) => `<tr><td>${planetName(r.name)} ${r.kind}</td><td class="note-text">${esc(ACG_KIND_GLOSS[r.kind])} · ${hi ? "पारंपरिक विषय" : "traditional theme"}: ${esc(ACG_THEMES[r.name])}</td><td class="num">${r.distanceKm} km</td></tr>`).join("") +
    `</tbody></table></div>` +
    `<p class="note-text">${hi ? "ये विषय परंपरा के आरोपण हैं, वैसे ही छपे हैं — यह साइट किसी स्थान को किसी के लिए शुभ या अशुभ नहीं कहती।" : "The themes are the tradition's attributions, printed as such — this site makes no claim that any place is lucky or unlucky for anyone."}</p>`;
}
// Batch 1: ACG line data comes from the COMPUTE_ACG job, cached per
// chart; paintAstro draws from the cached plain data.
let lastAcg = null, lastAcgChart = null, acgFetchPending = false;
function renderAstro() {
  const info = $("astroProfileText");
  const empty = $("astroEmpty"), panel = $("astroPanel");
  if (!lastChart) {
    info.textContent = "The map is drawn from your birth chart — it needs one first.";
    if (empty) empty.hidden = false;
    if (panel) panel.hidden = true;
    return;
  }
  if (empty) empty.hidden = true;
  if (panel) panel.hidden = false;
  info.textContent = `${[lastInput.name || "Chart", `${lastInput.day}/${lastInput.month}/${lastInput.year}`, lastInput.placeName].filter(Boolean).join(" · ")} — lines for the birth moment, drawn for every latitude where the graha rises/sets.`;
  const palette = acgColors();
  const filters = $("acgFilters");
  if (!filters.dataset.built) {
    filters.dataset.built = "1";
    filters.innerHTML = Object.keys(palette).map((n) => `<label class="field" style="flex-direction:row;align-items:center;gap:.3rem"><input type="checkbox" data-acg="${n}" checked> <span style="color:${palette[n]}">●</span> ${n}</label>`).join("");
    filters.addEventListener("change", (e) => {
      const n = e.target.dataset.acg; if (!n) return;
      if (e.target.checked) acgEnabled.add(n); else acgEnabled.delete(n);
      renderAstro();
    });
  }
  const pick = $("acgCityPick");
  if (pick && !pick.dataset.built) {
    pick.dataset.built = "1";
    pick.innerHTML = `<option value="">—</option>` + PLACES.map((p, i) => `<option value="${i}">${esc(p.name)}, ${esc(p.state)}</option>`).join("");
    pick.addEventListener("change", () => {
      if (pick.value === "") return;
      const p = PLACES[Number(pick.value)];
      acgTap = { lat: p.lat, lon: p.lon, name: `${p.name}, ${p.state}` };
      if (lastAcg && lastAcgChart === lastChart) paintAstro(lastAcg);
    });
  }
  if (lastAcg && lastAcgChart === lastChart) { paintAstro(lastAcg); return; }
  if (acgFetchPending) return;
  acgFetchPending = true;
  const chartRef = lastChart;
  return ephem.call("COMPUTE_ACG", { chart: chartRef })
    .then(({ data }) => {
      acgFetchPending = false;
      lastAcg = data; lastAcgChart = chartRef;
      if (lastChart === chartRef) paintAstro(data);
    })
    .catch(() => { acgFetchPending = false; });
}
function paintAstro(data) {
  const palette = acgColors();
  const W = 720, H = 360, X = (lon) => (lon + 180) / 360 * W, Y = (lat) => (90 - lat) / 180 * H;
  let svg = "";
  for (let lon = -150; lon <= 150; lon += 30) svg += `<line x1="${X(lon)}" y1="0" x2="${X(lon)}" y2="${H}" stroke="var(--map-grid)" stroke-width="0.5"/>`;
  for (let lat = -60; lat <= 60; lat += 30) svg += `<line x1="0" y1="${Y(lat)}" x2="${W}" y2="${Y(lat)}" stroke="var(--map-grid)" stroke-width="0.5"/>`;
  for (const poly of COAST) svg += `<path d="M${poly.map(([lon, lat]) => `${X(lon).toFixed(1)},${Y(lat).toFixed(1)}`).join(" L")} Z" fill="var(--map-coast)" stroke="var(--map-line)" stroke-width="0.7"/>`;
  const line = (pts, color, kind, name) => {
    let d = "", prev = null;
    for (const pt of pts) {
      if (prev !== null && Math.abs(pt.lon - prev) > 180) d += " M";
      else if (prev !== null) d += " L";
      else d += "M";
      d += `${X(pt.lon).toFixed(1)},${Y(pt.lat).toFixed(1)}`;
      prev = pt.lon;
    }
    return `<path d="${d}" fill="none" stroke="${color}" stroke-width="1.6" opacity="0.9" style="cursor:pointer" data-acgline="${name} ${kind}"><title>${name} ${kind}</title></path>`;
  };
  for (const p of data.planets) {
    if (!acgEnabled.has(p.name)) continue;
    const c = palette[p.name];
    svg += `<line x1="${X(p.mc)}" y1="0" x2="${X(p.mc)}" y2="${H}" stroke="${c}" stroke-width="1.6" opacity="0.9" style="cursor:pointer" data-acgline="${p.name} MC ${p.mc.toFixed(1)}"><title>${p.name} MC ${p.mc.toFixed(1)}°</title></line>`;
    svg += `<line x1="${X(p.ic)}" y1="0" x2="${X(p.ic)}" y2="${H}" stroke="${c}" stroke-width="1" stroke-dasharray="4 3" opacity="0.7" style="cursor:pointer" data-acgline="${p.name} IC ${p.ic.toFixed(1)}"><title>${p.name} IC ${p.ic.toFixed(1)}°</title></line>`;
    svg += line(p.ascCurve, c, "ASC", p.name) + line(p.dscCurve, c, "DSC", p.name);
    svg += `<text x="${X(p.mc) + 3}" y="14" fill="${c}" font-size="10">${p.name} MC</text>`;
  }
  if (acgTap) {
    svg += `<circle cx="${X(acgTap.lon)}" cy="${Y(acgTap.lat)}" r="5.5" fill="none" stroke="#B3261E" stroke-width="2"/><circle cx="${X(acgTap.lon)}" cy="${Y(acgTap.lat)}" r="1.8" fill="#B3261E"/>`;
  }
  // The world is drawn three times side by side inside a clipped,
  // pannable group, so dragging (mouse or touch) wraps seamlessly.
  $("acgMap").innerHTML =
    `<svg viewBox="0 0 ${W} ${H}" id="acgSvg" style="width:100%;height:auto;background:var(--map-bg);border-radius:8px;touch-action:none;cursor:grab" role="img" aria-label="Astrocartography map">` +
    `<defs><clipPath id="acgClip"><rect x="0" y="0" width="${W}" height="${H}"/></clipPath></defs>` +
    `<g clip-path="url(#acgClip)"><g id="acgWorld" transform="translate(${acgPan} 0)">` +
    `<g transform="translate(${-W} 0)">${svg}</g><g>${svg}</g><g transform="translate(${W} 0)">${svg}</g>` +
    `</g></g></svg>`;
  $("acgMap").querySelectorAll("[data-acgline]").forEach((el) => el.addEventListener("click", () => {
    const [name, kind, val] = el.dataset.acgline.split(" ");
    const p = data.planets.find((x) => x.name === name);
    $("acgInfo").textContent = val !== undefined
      ? `${name} ${kind} line at longitude ${val}° (constant at all latitudes). RA ${p.ra.toFixed(2)}°, Dec ${p.dec.toFixed(2)}°.`
      : `${name} ${kind} curve — the graha on the ${kind === "ASC" ? "rising" : "setting"} horizon at each latitude. RA ${p.ra.toFixed(2)}°, Dec ${p.dec.toFixed(2)}°.`;
  }));
  // Drag to pan (pointer events cover mouse + touch). A press that
  // barely moves is a TAP (Batch 3): it sets the inspected point and
  // lists the lines within 300 km of it.
  const svgEl = $("acgSvg"), world = $("acgWorld");
  let drag = null;
  svgEl.addEventListener("pointerdown", (e) => { drag = { x: e.clientX, y: e.clientY, pan: acgPan, moved: false }; try { svgEl.setPointerCapture?.(e.pointerId); } catch { /* synthetic pointers */ } });
  svgEl.addEventListener("pointermove", (e) => {
    if (!drag) return;
    if (Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y) > 6) drag.moved = true;
    if (!drag.moved) return;
    const scale = W / svgEl.getBoundingClientRect().width;
    acgPan = ((drag.pan + (e.clientX - drag.x) * scale) % W + W) % W;
    world.setAttribute("transform", `translate(${acgPan - W} 0)`);
  });
  const endDrag = (e) => {
    if (drag && !drag.moved && e && e.type === "pointerup") {
      const rect = svgEl.getBoundingClientRect();
      const vx = (e.clientX - rect.left) * (W / rect.width);
      const vy = (e.clientY - rect.top) * (H / rect.height);
      const cx = (((vx - acgPan) % W) + W) % W;
      acgTap = { lat: Math.max(-90, Math.min(90, 90 - (vy / H) * 180)), lon: (cx / W) * 360 - 180, name: null };
      drag = null;
      paintAstro(data);
      return;
    }
    drag = null;
  };
  svgEl.addEventListener("pointerup", endDrag);
  svgEl.addEventListener("pointercancel", endDrag);
  world.setAttribute("transform", `translate(${acgPan - W} 0)`);
  renderAcgNearby();
}

$("astroGoBtn")?.addEventListener("click", () => setView("calculator"));

// Batch 1: Life Weather rows come from the COMPUTE_LIFEWEATHER job,
// cached per (chart, years); the draw below is unchanged.
let lastLw = null, lastLwKey = "";
async function renderLifeWeather() {
  if (!lastChart || !lastAdv) return;
  const years = Number($("lwYears").value || 3);
  const key = `${lastChart.jdUt}|${years}`;
  let rows;
  if (lastLw && lastLwKey === key) rows = lastLw;
  else {
    try {
      ({ rows } = await ephem.call("COMPUTE_LIFEWEATHER", { chart: lastChart, adv: lastAdv, years }));
    } catch { return; }
    if (!lastChart || `${lastChart.jdUt}|${years}` !== key) return;
    lastLw = rows; lastLwKey = key;
  }
  if (!rows.length) { $("lwChart").innerHTML = `<p class="muted">No dasha coverage for the coming period.</p>`; return; }
  const W = 720, H = 180, pad = 26;
  const X = (i) => pad + i * (W - 2 * pad) / Math.max(1, rows.length - 1);
  const Y = (s) => H - pad - s / 100 * (H - 2 * pad);
  let svg = `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto" role="img" aria-label="Life Weather curve">`;
  svg += `<line x1="${pad}" y1="${Y(50)}" x2="${W - pad}" y2="${Y(50)}" stroke="var(--border)" stroke-dasharray="3 3"/><text x="2" y="${Y(50) + 3}" fill="var(--text-muted)" font-size="9">50</text>`;
  svg += `<polyline fill="none" stroke="var(--gold)" stroke-width="2" points="${rows.map((r, i) => `${X(i).toFixed(1)},${Y(r.score).toFixed(1)}`).join(" ")}"/>`;
  rows.forEach((r, i) => { if (r.month === 1 || i === 0) svg += `<text x="${X(i)}" y="${H - 6}" fill="var(--text-muted)" font-size="9">${r.year}</text>`; });
  $("lwChart").innerHTML = svg + "</svg>";
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  $("lwTable").innerHTML = `<thead><tr><th>Month</th><th>Mahadasha</th><th>Antardasha</th><th>Index</th></tr></thead><tbody>`
    + rows.map((r) => `<tr><td>${MONTHS[r.month - 1]} ${r.year}</td><td>${planetName(r.maha)}</td><td>${r.antar ? planetName(r.antar) : "—"}</td><td class="num">${r.score.toFixed(1)}</td></tr>`).join("") + "</tbody>";
}
$("lwYears").addEventListener("change", renderLifeWeather);

$("numBtn").addEventListener("click", () => {
  const v = $("numDate").value;
  if (!v) { $("numResult").innerHTML = `<p class="muted">Pick a birth date first.</p>`; return; }
  const [y, m, d] = v.split("-").map(Number);
  const r = loShu(y, m, d);
  const sumSteps = r.digitString.split("").join(" + ") + " = " + r.digitString.split("").reduce((a, c) => a + Number(c), 0);
  let grid = `<div class="table-scroll"><table class="kv-table" style="max-width:240px"><tbody>`;
  for (const row of LO_SHU_LAYOUT) grid += "<tr>" + row.map((n) => `<td class="num" style="text-align:center">${r.grid[n] ? String(n).repeat(r.grid[n]) : "·"}</td>`).join("") + "</tr>";
  $("numResult").innerHTML = `<p>Moolank (driver) = <strong>${r.moolank}</strong> (from day ${d}) · Bhagyank (destiny) = <strong>${r.bhagyank}</strong></p>`
    + `<p class="muted">Digit sum: ${sumSteps} → digital root ${r.bhagyank}. Grid cells show each number repeated by its count (date digits + Moolank + Bhagyank); "·" = absent.</p>` + grid + "</tbody></table></div>";
});

function renderLalKitab(chart) {
  const { byKhana } = lkPlacements(chart);
  const occ = {};
  for (const [khana, names] of Object.entries(byKhana)) {
    occ[Number(khana) - 1] = names.map((n) => chart.grahas.find((g) => g.name === n).abbr);
  }
  $("lkChartHolder").innerHTML = renderChartSvg(state.style, { lagnaSign: 0, occupants: occ, label: "Lal Kitab" });
  const st = lkStatus(chart);
  $("lkTable").innerHTML = `<thead><tr><th>Planet</th><th>Khana (fixed house)</th><th>Pakka Ghar?</th><th>Exalted house?</th></tr></thead><tbody>`
    + st.rows.map((r) => `<tr><td>${planetName(r.name)}</td><td class="num">${r.khana}</td><td>${r.pakka ? "Yes — at home" : "—"}</td><td>${r.exalted ? "Yes" : "—"}</td></tr>`).join("") + "</tbody>";
  $("lkSoyaBlock").innerHTML = `<p>Sleeping houses (Soya Ghar): ${st.sleepingHouses.length ? st.sleepingHouses.join(", ") : "none"} · Sleeping planets (Soya Grah): ${st.sleepingPlanets.length ? st.sleepingPlanets.map(planetName).join(", ") : "none"}</p>`
    + (st.andhaTeva ? `<p>Andha Teva pattern: enemy planets together in khana 10.</p>` : ``)
    + (st.ratandhaTeva ? `<p>Ratandha Teva pattern: Sun in khana 4 with Saturn in khana 7.</p>` : ``);
  const rin = lkRin(chart);
  $("lkRinTable").innerHTML = `<thead><tr><th>Rin</th><th>Rule (1952 summary)</th><th>Present?</th></tr></thead><tbody>`
    + rin.map((r) => `<tr><td>${esc(r.name)}</td><td>${esc(r.rule)}</td><td>${r.present ? "Yes" : "No"}</td></tr>`).join("") + "</tbody>";
  const periods = lkCyclePeriods(3);
  $("lkCycleTable").innerHTML = `<thead><tr><th>Period</th><th>Years</th><th>Age from</th><th>Age to</th></tr></thead><tbody>`
    + periods.map((p) => `<tr><td>${planetName(p.name)}</td><td class="num">${p.years}</td><td class="num">${p.fromAge}</td><td class="num">${p.toAge}</td></tr>`).join("") + "</tbody>";
}

function renderDeep(chart) {
  if (!lastDeep || !lastInput) return;
  const input = lastInput;
  const pos = (abs) => `${signName(Math.floor(abs / 30))} ${fmtDMS(abs % 30)}`;
  const so = solarUpagrahas(chart.grahas[0].abs);
  const SOLAR_ROWS = [["dhuma", "Dhuma"], ["vyatipata", "Vyatipata"], ["parivesha", "Parivesha"], ["indrachapa", "Indrachapa"], ["upaketu", "Upaketu"]];
  $("solarUpaTable").innerHTML = `<thead><tr><th>Point</th><th>Position</th></tr></thead><tbody>` + SOLAR_ROWS.map(([k, n]) => `<tr><td>${n}</td><td>${pos(so[k])}</td></tr>`).join("") + "</tbody>";
  const tu = lastDeep.tu;
  const TIME_ROWS = [["kaala", "Kaala"], ["mrityu", "Mrityu"], ["arthaPraharaka", "Artha Praharaka"], ["yamaGhantaka", "Yama Ghantaka"], ["gulika", "Gulika"], ["maandi", "Maandi"]];
  $("timeUpaTable").innerHTML = tu.available
    ? `<div class="table-scroll"><table class="kv-table"><thead><tr><th>Point</th><th>Position</th></tr></thead><tbody>` + TIME_ROWS.map(([k, n]) => `<tr><td>${n}</td><td>${pos(tu.values[k])}</td></tr>`).join("") + "</tbody></table></div>"
    : `<p class="muted">${esc(tu.reason)}</p>`;
  const sl = lastDeep.sl;
  const SL_ROWS = [["bhava", "Bhava Lagna"], ["hora", "Hora Lagna"], ["ghati", "Ghati Lagna"], ["vighati", "Vighati Lagna"], ["pranapada", "Pranapada Lagna"], ["indu", "Indu Lagna"], ["kunda", "Kunda"], ["bhriguBindu", "Bhrigu Bindu"], ["sree", "Sree Lagna"]];
  $("specialLagnaTable").innerHTML = `<thead><tr><th>Point</th><th>Position</th></tr></thead><tbody>` + SL_ROWS.filter(([k]) => sl[k] !== undefined).map(([k, n]) => `<tr><td>${n}</td><td>${pos(sl[k])}</td></tr>`).join("") + "</tbody>";
  const srH = lastDeep.srH, ssH = lastDeep.ssH;
  const birthH = input.hour + input.minute / 60;
  const isNight = srH !== null && ssH !== null ? (birthH < srH || birthH > ssH) : false;
  const sh = sahams(chart, isNight);
  $("sahamTable").innerHTML = `<thead><tr><th>Saham</th><th>Position</th></tr></thead><tbody>` + Object.values(sh).map((s) => `<tr><td>${esc(s.name)}</td><td>${pos(s.abs)}</td></tr>`).join("") + "</tbody>";
  const ci = combustInfo(chart), yp = yuddhaPairs(chart);
  $("combustTable").innerHTML = (ci.length ? `<p>` + ci.map((c) => `${esc(c.name)} combust — ${c.distance.toFixed(2)}° from the Sun (orb ${c.orb}°)`).join("; ") + `</p>` : `<p class="muted">No graha is combust in this chart.</p>`)
    + (yp.length ? `<p>` + yp.map((p) => `Graha yuddha: ${esc(p.a)} × ${esc(p.b)} — ${p.distance.toFixed(2)}° apart`).join("; ") + `</p>` : `<p class="muted">No graha yuddha (planetary war) pair within 1°.</p>`);
  const av = avasthas(chart);
  $("avasthaTable").innerHTML = `<thead><tr><th>Graha</th><th>Baladi</th><th>Jagradadi</th></tr></thead><tbody>` + av.map((r) => `<tr><td>${planetName(r.planet)}</td><td>${esc(r.baladi)}</td><td>${esc(r.jagradadi)}</td></tr>`).join("") + "</tbody>";
}

// ---------- Phase A (Mega Round 2): unique-data engines ----------
function fmtJdLocal(jd, withTime = true) {
  // Batch 1: pure-JS revjulCalc (parity-proven vs swe.revjul in
  // tests/verify-worker.mjs) — no engine handle needed on this thread.
  const r = revjulCalc(jd + lastInput.tzOffsetMinutes / 1440);
  const base = `${Math.floor(r.day)} ${MONTHS[r.month - 1]} ${r.year}`;
  if (!withTime) return base;
  const hh = Math.floor(r.hour), mm = Math.floor((r.hour - hh) * 60 + 1e-9);
  return `${base}, ${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}
const posStr = (abs) => `${signName(Math.floor(abs / 30))} ${fmtDMS(abs % 30)}`;

// Batch 1: trigger scans run as a worker job; the paint below is the
// original renderer, fed with the job's rows.
function renderTriggers() {
  if (!lastChart) return;
  const years = Number($("trigSpan").value || 5);
  const nowJd = Date.now() / 86400000 + 2440587.5;
  const chartRef = lastChart;
  ephem.call("COMPUTE_TRIGGERS", { chart: chartRef, fromJd: nowJd - 365.25, toJd: nowJd + years * 365.25 })
    .then(({ rows }) => { if (lastChart === chartRef) paintTriggers(rows); })
    .catch(() => { /* blocks keep their previous content */ });
}
function paintTriggers(rows) {
  const byTransit = new Map();
  for (const r of rows) { if (!byTransit.has(r.transit)) byTransit.set(r.transit, []); byTransit.get(r.transit).push(r); }
  $("triggerBlocks").innerHTML = [...byTransit.entries()].map(([t, rs]) => `
    <details class="trig-group"${t === "Saturn" || t === "Jupiter" ? " open" : ""}>
      <summary>${planetName(t)} — ${rs.length} ${lang === "hi" ? "पारगमन" : "crossings"}</summary>
      <div class="table-scroll"><table class="kv-table"><thead><tr>
        <th>${lang === "hi" ? "तिथि व समय (स्थानीय)" : "Date &amp; time (local)"}</th><th>${lang === "hi" ? "जन्म बिंदु" : "Natal point"}</th><th>${lang === "hi" ? "जन्म डिग्री" : "Natal degree"}</th><th>${lang === "hi" ? "गति" : "Motion"}</th>
      </tr></thead><tbody>
      ${rs.map((r) => `<tr><td>${fmtJdLocal(r.jd)}</td><td>${planetName(r.point)}</td><td>${posStr(r.pointAbs)}</td><td>${r.retrograde ? (lang === "hi" ? "वक्री (R)" : "Retrograde (R)") : (lang === "hi" ? "मार्गी" : "Direct")}</td></tr>`).join("")}
      </tbody></table></div>
    </details>`).join("");
}

function renderPhaseA(chart) {
  if (!lastPhaseA || !lastInput) return;
  const PA = lastPhaseA;
  renderTriggers();
  // Eclipse hits (lifetime)
  const hits = PA.eclipseHits;
  $("eclipseHitsTable").innerHTML = `<thead><tr><th>${lang === "hi" ? "तिथि" : "Date"}</th><th>${lang === "hi" ? "प्रकार" : "Kind"}</th><th>${lang === "hi" ? "रूप" : "Type"}</th><th>Saros</th><th>${lang === "hi" ? "जन्म बिंदु" : "Natal point"}</th><th>${lang === "hi" ? "भाव" : "House"}</th><th>${lang === "hi" ? "कोण" : "Orb"}</th></tr></thead><tbody>`
    + (hits.length ? hits.map((h) => `<tr><td>${fmtJdLocal(h.jd, false)}</td><td>${h.kind === "Solar" ? (lang === "hi" ? "सूर्य" : "Solar") : (lang === "hi" ? "चंद्र" : "Lunar")}</td><td>${esc(h.type)}</td><td>${h.saros ?? "—"}${h.member ? ` #${h.member}` : ""}</td><td>${planetName(h.natalPoint)}</td><td>${h.house}</td><td>${h.orb.toFixed(2)}°</td></tr>`).join("")
      : `<tr><td colspan="7">${lang === "hi" ? "घोषित 3° कोण के भीतर कोई ग्रहण हिट नहीं।" : "No eclipse hits within the declared 3° orb."}</td></tr>`) + "</tbody>";
  // Ayanamsa explorer
  const expl = PA.ayanamsaExplorer;
  const cell = (row, name) => { const p = row.points.find((x) => x.name === name); return `${signName(p.sign)} ${fmtDMS(p.abs % 30)}`; };
  $("ayanamsaTable").innerHTML = `<thead><tr><th>${lang === "hi" ? "अयनांश" : "Ayanamsa"}</th><th>${lang === "hi" ? "मान" : "Value"}</th><th>${lang === "hi" ? "लग्न" : "Lagna"}</th><th>${lang === "hi" ? "चंद्र" : "Moon"}</th><th>${lang === "hi" ? "सूर्य" : "Sun"}</th><th>${lang === "hi" ? "क्या बदलता है" : "What flips"}</th></tr></thead><tbody>`
    + expl.map((r) => `<tr><td>${esc(r.name)}</td><td>${fmtDMS(r.value)}</td><td>${cell(r, "Lagna")}</td><td>${cell(r, "Moon")}</td><td>${cell(r, "Sun")}</td><td>${[r.signFlips.length ? `${lang === "hi" ? "राशि" : "sign"}: ${r.signFlips.map(planetName).join(", ")}` : "", r.nakFlips.length ? `${lang === "hi" ? "नक्षत्र" : "nakshatra"}: ${r.nakFlips.map(planetName).join(", ")}` : "", r.subFlips.length ? `${lang === "hi" ? "KP उप-स्वामी" : "KP sub"}: ${r.subFlips.map(planetName).join(", ")}` : ""].filter(Boolean).join("; ") || "—"}</td></tr>`).join("") + "</tbody>";
  $("ayanamsaFlips").innerHTML = expl.filter((r) => r.dashaLordFlip || Math.abs(r.dashaShiftDays) >= 1).map((r) => `<p class="note-text"><strong>${esc(r.name)}:</strong> ${r.dashaLordFlip
    ? (lang === "hi" ? `विम्शोत्तरी ${planetName(r.dashaLord)} से शुरू होती है (${planetName(chart.vimshottari.startLord)} के स्थान पर)।` : `Vimshottari starts with ${planetName(r.dashaLord)} instead of ${planetName(chart.vimshottari.startLord)}.`)
    : (lang === "hi" ? `विम्शोत्तरी की शुरुआत ${Math.abs(Math.round(r.dashaShiftDays))} दिन ${r.dashaShiftDays > 0 ? "आगे" : "पीछे"} खिसकती है।` : `Vimshottari start shifts by ${Math.abs(Math.round(r.dashaShiftDays))} days ${r.dashaShiftDays > 0 ? "later" : "earlier"}.`)}</p>`).join("");
  // Fixed stars
  const fstars = PA.fixedStars;
  $("starsBlock").innerHTML = (fstars.hits.length
    ? `<div class="table-scroll"><table class="kv-table"><thead><tr><th>${lang === "hi" ? "तारा" : "Star"}</th><th>${lang === "hi" ? "परिमाण" : "Mag"}</th><th>${lang === "hi" ? "जन्म बिंदु" : "Natal point"}</th><th>${lang === "hi" ? "प्रयुक्त कोण" : "Orb used"}</th><th>${lang === "hi" ? "सटीक दूरी" : "Exact separation"}</th></tr></thead><tbody>`
      + fstars.hits.map((h) => `<tr><td>${esc(h.star)}</td><td>${h.mag.toFixed(2)}</td><td>${planetName(h.point)}</td><td>${h.orb}°</td><td>${h.sep.toFixed(2)}°</td></tr>`).join("") + "</tbody></table></div>"
    : `<p class="muted">${lang === "hi" ? "घोषित कोणों के भीतर कोई युति नहीं।" : "No conjunction within the declared orbs."}</p>`)
    + `<details class="trig-group"><summary>${lang === "hi" ? "सभी 15 तारों की स्थितियाँ" : "All 15 star positions"}</summary><div class="table-scroll"><table class="kv-table"><thead><tr><th>${lang === "hi" ? "तारा" : "Star"}</th><th>${lang === "hi" ? "स्थिति (राशिचक्र)" : "Position (sidereal)"}</th><th>${lang === "hi" ? "परिमाण" : "Mag"}</th></tr></thead><tbody>`
    + fstars.stars.map((s) => `<tr><td>${esc(s.label)}</td><td>${posStr(s.abs)}</td><td>${s.mag.toFixed(2)}</td></tr>`).join("") + "</tbody></table></div></details>";
  // Life map
  const map = PA.lifeMap;
  const span = map.endJd - map.birthJd;
  $("lifeMapBlock").innerHTML = map.lanes.map((lane) => `
    <div class="life-lane"><span class="life-lane-label">${esc(lane.label)}</span>
      <div class="life-track">${lane.periods.map((p) => {
        const left = ((p.startJd - map.birthJd) / span) * 100, width = Math.max(0.4, ((p.endJd - p.startJd) / span) * 100);
        return `<span class="life-seg" style="left:${left.toFixed(2)}%;width:${width.toFixed(2)}%" title="${esc(p.label)}: ${fmtJdLocal(p.startJd, false)} → ${fmtJdLocal(p.endJd, false)}">${width > 5 ? esc(p.label) : ""}</span>`;
      }).join("")}</div>
    </div>`).join("");
  $("lifeBandsTable").innerHTML = `<thead><tr><th>${lang === "hi" ? "बैंड" : "Band"}</th><th>${lang === "hi" ? "एक साथ बदलने वाली पद्धतियाँ" : "Systems changing together"}</th></tr></thead><tbody>`
    + (map.bands.length ? map.bands.map((b) => `<tr><td>${fmtJdLocal(b.fromJd, false)}${b.toJd > b.fromJd ? ` → ${fmtJdLocal(b.toJd, false)}` : ""}</td><td>${b.members.map((m) => `${esc(m.system)} → ${esc(m.label)} (${fmtJdLocal(m.jd, false)})`).join("; ")}</td></tr>`).join("")
      : `<tr><td colspan="2">${lang === "hi" ? "घोषित 183-दिन खिड़की में कोई बैंड नहीं।" : "No bands within the declared 183-day window."}</td></tr>`) + "</tbody>";
  // Declinations
  const decl = PA.declinations;
  const obl = decl.find((d) => d.name === "__obliquity");
  const fmtDec = (d) => `${d >= 0 ? "+" : "−"}${fmtDMS(Math.abs(d))} ${d >= 0 ? "N" : "S"}`;
  $("declTable").innerHTML = `<thead><tr><th>${lang === "hi" ? "ग्रह" : "Graha"}</th><th>${lang === "hi" ? "क्रांति" : "Declination"}</th><th>${lang === "hi" ? "सीमा-बाहर?" : "Out of bounds?"}</th></tr></thead><tbody>`
    + decl.filter((d) => d.name !== "__obliquity").map((d) => `<tr><td>${planetName(d.name)}</td><td>${fmtDec(d.declination)}</td><td>${d.outOfBounds ? (lang === "hi" ? "हाँ" : "Yes") : "—"}</td></tr>`).join("")
    + `</tbody><caption class="note-text">${lang === "hi" ? "इस तिथि की तिर्यकता" : "Obliquity of the date"}: ${fmtDMS(obl.declination)}</caption>`;
  // Lifetime Sade Sati
  const ss = PA.sadeSatiLifetime;
  const ssName = (k) => lang === "hi" ? k.replace("Sade Sati · phase 1", "साढ़े साती · चरण 1").replace("Sade Sati · phase 2 (peak)", "साढ़े साती · चरण 2 (चरम)").replace("Sade Sati · phase 3", "साढ़े साती · चरण 3").replace("Kantaka Shani (4th from Moon)", "कंटक शनि (चंद्र से चतुर्थ)").replace("Ashtama Shani (8th from Moon)", "अष्टम शनि (चंद्र से अष्टम)") : k;
  $("sadeLifeTable").innerHTML = `<thead><tr><th>${lang === "hi" ? "खिड़की" : "Window"}</th><th>${lang === "hi" ? "से" : "From"}</th><th>${lang === "hi" ? "तक" : "To"}</th></tr></thead><tbody>`
    + ss.map((w) => `<tr><td>${esc(ssName(w.kind))}</td><td>${fmtJdLocal(w.fromJd, false)}</td><td>${fmtJdLocal(w.toJd, false)}</td></tr>`).join("") + "</tbody>";
  // Controls' defaults
  const nowY = new Date().getFullYear();
  if (!$("calYear").value) $("calYear").value = nowY;
  renderSkyCalendar();
  const ageYears = Math.max(0, Math.floor(((Date.now() / 86400000 + 2440587.5) - chart.jdUt) / 365.25));
  if (!$("masaYear").value) $("masaYear").value = ageYears;
  renderMasa();
  if (!$("ephYear").value) $("ephYear").value = nowY;
}

// Batch 1: the year calendar is a worker job, cached per year.
let lastSkyCal = null, lastSkyCalYear = 0;
async function renderSkyCalendar() {
  const year = Math.min(2100, Math.max(1900, Number($("calYear").value || new Date().getFullYear())));
  let cal;
  if (lastSkyCal && lastSkyCalYear === year) cal = lastSkyCal;
  else {
    try { cal = await ephem.call("COMPUTE_SKYCAL", { year }); }
    catch { return; }
    lastSkyCal = cal; lastSkyCalYear = year;
  }
  $("stationsTable").innerHTML = `<thead><tr><th>${lang === "hi" ? "तिथि व समय (UT)" : "Date &amp; time (UT)"}</th><th>${lang === "hi" ? "ग्रह" : "Graha"}</th><th>${lang === "hi" ? "मुड़ता है" : "Turns"}</th></tr></thead><tbody>`
    + (cal.stations.length ? cal.stations.map((s) => `<tr><td>${fmtJdLocal(s.jd - lastInput.tzOffsetMinutes / 1440)}</td><td>${planetName(s.planet)}</td><td>${s.toRetrograde ? (lang === "hi" ? "वक्री" : "Retrograde") : (lang === "hi" ? "मार्गी" : "Direct")}</td></tr>`).join("") : `<tr><td colspan="3">—</td></tr>`) + "</tbody>";
  $("combustionTable").innerHTML = `<thead><tr><th>${lang === "hi" ? "ग्रह" : "Graha"}</th><th>${lang === "hi" ? "से" : "From"}</th><th>${lang === "hi" ? "तक" : "To"}</th></tr></thead><tbody>`
    + (cal.combustion.length ? cal.combustion.map((w) => `<tr><td>${planetName(w.planet)}</td><td>${fmtJdLocal(w.fromJd, false)}</td><td>${fmtJdLocal(w.toJd, false)}</td></tr>`).join("") : `<tr><td colspan="3">—</td></tr>`) + "</tbody>";
  $("yuddhaTable").innerHTML = `<thead><tr><th>${lang === "hi" ? "युग्म" : "Pair"}</th><th>${lang === "hi" ? "से" : "From"}</th><th>${lang === "hi" ? "तक" : "To"}</th><th>${lang === "hi" ? "न्यूनतम दूरी" : "Closest"}</th><th>${lang === "hi" ? "विजेता (उत्तर नियम)" : "Winner (northern rule)"}</th></tr></thead><tbody>`
    + (cal.yuddha.length ? cal.yuddha.map((w) => `<tr><td>${planetName(w.a)} × ${planetName(w.b)}</td><td>${fmtJdLocal(w.fromJd, false)}</td><td>${fmtJdLocal(w.toJd, false)}</td><td>${w.min.toFixed(2)}° (${fmtJdLocal(w.minJd, false)})</td><td>${planetName(w.winner)}</td></tr>`).join("") : `<tr><td colspan="5">${lang === "hi" ? "इस वर्ष कोई युद्ध खिड़की नहीं।" : "No yuddha window this year."}</td></tr>`) + "</tbody>";
}

let lastMasa = null;
// Batch 1: Masa Pravesha rows (with their monthly charts) come from
// the COMPUTE_MASA job; the table paint below is unchanged.
async function renderMasa() {
  if (!lastChart || !lastInput) return;
  const C = Math.min(100, Math.max(0, Number($("masaYear").value || 0)));
  const chartRef = lastChart;
  try {
    ({ rows: lastMasa } = await ephem.call("COMPUTE_MASA", { input: lastInput, chart: chartRef, completedYears: C }));
  } catch { return; }
  if (lastChart !== chartRef) return;
  $("masaTable").innerHTML = `<thead><tr><th>${lang === "hi" ? "महीना" : "Month"}</th><th>${lang === "hi" ? "शुरू (स्थानीय)" : "Starts (local)"}</th><th>${lang === "hi" ? "मास लग्न" : "Monthly Lagna"}</th><th>${lang === "hi" ? "मुंथा" : "Muntha"}</th><th>${lang === "hi" ? "मासेश (मुंथा-स्वामी)" : "Masesha (Muntha lord)"}</th></tr></thead><tbody>`
    + lastMasa.map((m) => `<tr><td>${m.month}</td><td>${fmtJdLocal(m.jd)}</td><td>${posStr(m.chart.lagna.abs)}</td><td>${signName(m.munthaSign)}</td><td>${planetName(m.munthaLord)}</td></tr>`).join("") + "</tbody>";
  const sel = $("masaMonth");
  const prev = sel.value;
  sel.innerHTML = lastMasa.map((m) => `<option value="${m.month}">${lang === "hi" ? "महीना" : "Month"} ${m.month} — ${fmtJdLocal(m.jd, false)}</option>`).join("");
  sel.value = prev && lastMasa.some((m) => String(m.month) === prev) ? prev : "1";
  renderMasaChart();
}
function renderMasaChart() {
  if (!lastMasa) return;
  const m = lastMasa.find((x) => String(x.month) === ($("masaMonth").value || "1")) || lastMasa[0];
  $("masaChartHolder").innerHTML = renderChartSvg(state.style, occupantsFor(m.chart, "D1"));
  $("masaGrahaTable").innerHTML = `<thead><tr><th>${lang === "hi" ? "ग्रह" : "Graha"}</th><th>${lang === "hi" ? "स्थिति" : "Position"}</th></tr></thead><tbody>`
    + m.chart.grahas.map((g) => `<tr><td>${planetName(g.name)}${g.retrograde ? " (R)" : ""}</td><td>${posStr(g.abs)}</td></tr>`).join("") + "</tbody>";
}
$("trigSpan")?.addEventListener("change", () => renderTriggers());
$("calBtn")?.addEventListener("click", () => renderSkyCalendar());
$("masaBtn")?.addEventListener("click", () => renderMasa());
$("masaMonth")?.addEventListener("change", () => renderMasaChart());
$("ephBtn")?.addEventListener("click", async () => {
  const year = Math.min(2100, Math.max(1900, Number($("ephYear").value || new Date().getFullYear())));
  let csv;
  try { ({ csv } = await ephem.call("COMPUTE_EPHEMERIS_CSV", { year, modeKey: $("ephAyanamsa").value })); }
  catch { return; }
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  const a = document.createElement("a");
  a.href = url; a.download = `kundlived-ephemeris-${year}.csv`; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
});

// Stage F: Varshaphal panel for a chosen completed-years value.
// Batch 1: the whole Varshaphal pack (return moment, annual chart,
// Varshesha, Mudda, Tithi Pravesha) comes from one worker job, cached
// per (chart, requested year); the paint below is unchanged.
let lastVarsha = null, lastVarshaKey = "";
async function renderVarshaphal() {
  if (!lastChart || !lastInput) return;
  const chart = lastChart, input = lastInput;
  const inp = $("varshaYear");
  let reqC = parseInt(inp.value, 10);
  if (Number.isNaN(reqC) || reqC < 0) reqC = null;
  const key = `${chart.jdUt}|${reqC}`;
  let res;
  if (lastVarsha && lastVarshaKey === key) res = lastVarsha;
  else {
    try { res = await ephem.call("COMPUTE_VARSHAPHAL", { input, chart, completedYears: reqC }); }
    catch { return; }
    if (lastChart !== chart) return;
    lastVarsha = res; lastVarshaKey = `${chart.jdUt}|${res.C}`;
  }
  const C = res.C;
  inp.value = C;
  const annual = res.annual;
  $("varshaReturnLine").innerHTML = `Solar return for the year beginning at age <strong>${C}</strong>: <strong>${res.returnDate}</strong> (local time at the birth place). Varsha Lagna: <strong>${signName(SIGNS[annual.lagna.sign])}</strong>.`;
  $("varshaChartHolder").innerHTML = renderChartSvg(state.style, occupantsFor(annual, "D1"));
  $("varshaTable").innerHTML = `<thead><tr><th>Graha</th><th>Sign</th><th>Degree</th></tr></thead><tbody>` +
    annual.grahas.map((g) => `<tr><td>${planetName(g.name)}</td><td>${signName(g.sign)}</td><td class="num">${fmtDMS(g.degree)}</td></tr>`).join("") + "</tbody>";
  const muntha = (chart.lagna.sign + C) % 12;
  $("munthaLine").innerHTML = `Muntha: <strong>${signName(SIGNS[muntha])}</strong> (birth Lagna ${signName(SIGNS[chart.lagna.sign])} advanced ${C} sign${C === 1 ? "" : "s"}), in house ${((muntha - annual.lagna.sign + 12) % 12) + 1} of the annual chart.`;
  const vs = res.varshesha;
  $("varsheshaBlock").innerHTML = `<h3>Varshesha (Lord of the Year)</h3><p><strong>${planetName(PLANET_NAMES[vs.lord])}</strong> — chosen as ${esc(vs.via)}.</p>` +
    `<p class="note-text">Panchadhikari candidates: ${vs.candidates.map((c) => planetName(PLANET_NAMES[c])).join(", ")}. Panchavargiya Bala: ${Object.entries(vs.pvb).map(([p, v]) => `${planetName(PLANET_NAMES[p])} ${v}`).join(" · ")}. ${vs.night ? "The return moment falls at night by local sunrise/sunset, so the Moon-side officers were used." : "The return moment falls in daytime by local sunrise/sunset, so the Sun-side officers were used."}</p>`;
  $("muddaTable").innerHTML = `<thead><tr><th>Mudda lord</th><th>From</th><th>To</th></tr></thead><tbody>` +
    res.mudda.map((r) => `<tr><td>${planetName(PLANET_NAMES[r.lord])}</td><td>${r.startDate}</td><td>${r.endDate}</td></tr>`).join("") + "</tbody>";
  const tpYear = res.tpYear;
  $("tithiLine").innerHTML = res.tpJd
    ? `Tithi Pravesha ${tpYear}: <strong>${res.tpDate}</strong> — the natal tithi (${chart.panchanga.tithi.name}) returns in the same lunar month.`
    : `Tithi Pravesha ${tpYear}: not found in the search window.`;
}

// Stage C systems: BNN data + Midpoints (separate labelled systems).
function renderSystems(chart) {
  // Midpoints
  const mp = computeMidpoints(chart);
  const fmtAbs = (abs) => `${signName(Math.floor(abs / 30))} ${fmtDMS(abs % 30)}`;
  $("sunMoonMidpoint").innerHTML = `Sun/Moon midpoint: <strong>${fmtAbs(mp.sunMoon)}</strong> — the most-used midpoint in the Ebertin system.`;
  let mt = `<thead><tr><th>Pair</th><th>Midpoint</th></tr></thead><tbody>`;
  for (const r of mp.rows) mt += `<tr><td>${esc(r.a)} / ${esc(r.b)}</td><td>${fmtAbs(r.mid)}</td></tr>`;
  $("midpointsTable").innerHTML = mt + "</tbody>";

  // BNN with today's slow transits
  let transitSigns = null;
  try {
    if (lastInput) {
      // Batch 1: BNN transits come from the cached COMPUTE_GOCHAR job
      // (raw Lahiri rows — the same source renderMainChart overlays).
      ensureGochar();
      if (lastGochar) {
        transitSigns = lastGochar.rows.filter((r) => ["Jupiter", "Saturn", "Rahu"].includes(r.name))
          .map((r) => ({ name: r.name, sign: r.sign, deg: r.degree }));
      }
    }
  } catch { transitSigns = null; }
  const bnn = computeBNN(chart, transitSigns);
  const clusterHtml = (rows) => `<table class="kv-table"><tbody>` + rows.map((r) =>
    `<tr><td>${planetName(r.graha)}</td><td>${r.linked.length ? r.linked.map((n) => planetName(n)).join(", ") : "—"}</td></tr>`).join("") + `</tbody></table>`;
  $("bnnTrinal").innerHTML = clusterHtml(bnn.trinal);
  $("bnnAdjacent").innerHTML = clusterHtml(bnn.adjacent);
  $("bnnDegreeOrder").innerHTML = `<p>` + bnn.degreeOrder.map((g) => `${planetName(g.name)} ${fmtDMS(g.deg)} (${signName(g.sign)})`).join(" → ") + `</p>`;
  $("bnnTriggers").innerHTML = bnn.triggers.length
    ? bnn.triggers.map((t) => `<p><strong>${planetName(t.transit)}</strong> transiting ${signName(t.sign)} ${fmtDMS(t.deg)}: ` +
      (t.hits.length ? t.hits.map((h) => `${planetName(h.natal)} (${h.relation === 1 ? "same sign" : h.relation + "th from transit"})${h.degreeContact ? " · degree contact ≤1°" : ""}`).join("; ") : "no natal graha in sambandha signs") + `</p>`).join("")
    : `<p class="note-text">Transit data unavailable.</p>`;
}

// Full varga explorer (Stage B): picker + chart + sign table.
function renderVargaExplorer() {
  if (!lastAdv || !lastChart) return;
  const f = parseInt($("vargaPicker")?.value ?? "9", 10);
  const vf = lastAdv.vargasFull[f];
  const occ = {};
  const add = (sign, label) => { (occ[sign] ??= []).push(label); };
  add(vf["L"], "As");
  for (const g of lastChart.grahas) add(vf[PLANET_NAMES.indexOf(g.name)], g.abbr + (g.retrograde ? "(R)" : ""));
  $("vargaChartHolder").innerHTML = renderChartSvg(state.style, { lagnaSign: vf["L"], occupants: occ, label: `D${f}`, bindus: null });
  let html = `<thead><tr><th>Graha</th><th>D${f} sign (${esc(VARGA_NAMES[f] || "")})</th></tr></thead><tbody>`;
  html += `<tr><td>Lagna</td><td>${signName(vf["L"])}</td></tr>`;
  for (const g of lastChart.grahas) {
    const pid = PLANET_NAMES.indexOf(g.name);
    html += `<tr><td>${planetName(g.name)}</td><td>${signName(vf[pid])}</td></tr>`;
  }
  $("vargaFullTable").innerHTML = html + "</tbody>";
}

// Prastara grid for the planet selected in #prastaraSelect (Stage A3).
function renderPrastara() {
  if (!lastAdv) return;
  const det = lastAdv.ashtakavargaDetail;
  const p = parseInt($("prastaraSelect")?.value ?? "0", 10);
  const contrib = [...PLANET_NAMES.slice(0, 7), "Lagna"];
  let html = `<thead><tr><th>Contributor ↓</th>${SIGNS.map((_, i) => `<th>${signName(i).slice(0, 3)}</th>`).join("")}</tr></thead><tbody>`;
  for (let op = 0; op < 8; op++) {
    html += `<tr><td>${op < 7 ? planetName(contrib[op]) : "Lagna"}</td>${det.prastara[p][op].map((v) => `<td class="num">${v ? "•" : ""}</td>`).join("")}</tr>`;
  }
  html += `<tr><td><strong>BAV total</strong></td>${lastAdv.ashtakavarga.bav[p].map((v) => `<td class="num"><strong>${v}</strong></td>`).join("")}</tr>`;
  $("prastaraTable").innerHTML = html + "</tbody>";
}

// Active-profile sync (wireframe): the header pill shows the loaded
// person; Compatibility Person A and the Daily Bala defaults follow it.
// Everything stays on this device — the pill is display state only.
function syncProfile(input, chart) {
  const name = $("nameInput").value.trim() || "Chart";
  const dob = `${input.day} ${MONTHS[input.month - 1]} ${input.year} · ${pad2(input.hour)}:${pad2(input.minute)}`;
  const place = $("placeInput").value.trim() || "Manual coordinates";
  $("profilePillText").textContent = `${name} • ${dob} • ${place}`;
  $("profilePill").hidden = false;
  $("g-date").value = `${input.year}-${pad2(input.month)}-${pad2(input.day)}`;
  $("g-time").value = `${pad2(input.hour)}:${pad2(input.minute)}`;
  $("g-place").value = $("placeInput").value;
  ianaByPrefix.g = selectedIanaTz; // Person A mirrors the profile place, zone included
  $("g-lat").value = input.lat;
  $("g-lon").value = input.lon;
  $("g-tz").value = String(input.tzOffsetMinutes);
  const moon = chart.grahas.find((g) => g.name === "Moon");
  if (moon) {
    $("tbBirthNak").value = String(moon.nakshatra.index);
    $("tbBirthSign").value = String(moon.sign);
  }
}

// ---------- on-device profile library (Gemini-review fix 1) ----------
// Multiple named birth profiles in this browser's localStorage ONLY.
// profiles.js has no network code at all: saving, switching, renaming
// and deleting cannot send birth data anywhere. The generated chart's
// cloud drift-alarm check is a separate, pre-existing feature and is
// not part of the library.
const profileStore = window.localStorage;
let formProfileId = null; // id of the profile currently loaded in the form, if any

function readFormProfile(nameOverride) {
  const date = $("dobInput").value, time = $("tobInput").value;
  const lat = parseFloat($("latInput").value), lon = parseFloat($("lonInput").value);
  if (!date || !time || Number.isNaN(lat) || Number.isNaN(lon)) return null;
  return {
    id: formProfileId || newProfileId(),
    name: String(nameOverride ?? $("nameInput").value).trim() || "Chart",
    date, time,
    place: $("placeInput").value.trim(),
    lat, lon,
    tz: parseInt($("tzSelect").value, 10),
    iana: selectedIanaTz,
    ayanamsa: $("ayanamsaSelect").value,
    node: state.node,
  };
}

function fillFormFromProfile(p) {
  if (!p) return;
  formProfileId = p.id;
  $("nameInput").value = p.name && p.name !== "Chart" ? p.name : "";
  $("dobInput").value = p.date;
  $("tobInput").value = p.time;
  $("placeInput").value = p.place || "";
  $("latInput").value = p.lat;
  $("lonInput").value = p.lon;
  selectedIanaTz = p.iana || null;
  if (p.iana && p.date && p.time) {
    const [yy, mo, dd] = p.date.split("-").map(Number);
    const [hh, mi] = p.time.split(":").map(Number);
    const off = tzOffsetMinutesFor(p.iana, yy, mo, dd, hh, mi);
    if (off !== null) ensureTzOption($("tzSelect"), off, p.iana);
  }
  if (![...$("tzSelect").options].some((o) => o.value === String(p.tz))) ensureTzOption($("tzSelect"), p.tz, p.iana || null);
  $("tzSelect").value = String(p.tz);
  if (p.ayanamsa && $("ayanamsaSelect").value !== p.ayanamsa) {
    $("ayanamsaSelect").value = p.ayanamsa;
    $("ayanamsaSelect").dispatchEvent(new Event("change"));
  }
  if (p.node && state.node !== p.node) {
    state.node = p.node;
    document.querySelectorAll("[data-node]").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.node === state.node)));
  }
  updatePill();
}

function paintProfileSelects() {
  const list = loadProfiles(profileStore);
  const activeId = getActiveId(profileStore);
  const opts = list.map((p) => `<option value="${esc(p.id)}">${esc(p.name)} · ${esc(p.date)}</option>`).join("");
  const lib = $("profileLibSelect");
  if (lib) {
    const cur = lib.value;
    lib.innerHTML = opts;
    if (list.some((p) => p.id === cur)) lib.value = cur;
    else if (activeId && list.some((p) => p.id === activeId)) lib.value = activeId;
  }
  const sw = $("profileSwitch");
  if (sw) {
    sw.innerHTML = opts || `<option value="">—</option>`;
    if (activeId && list.some((p) => p.id === activeId)) sw.value = activeId;
    sw.hidden = list.length === 0;
  }
  for (const id of ["g-profilePick", "b-profilePick"]) {
    const sel = $(id);
    if (!sel) continue;
    const cur = sel.value;
    sel.innerHTML = `<option value="">—</option>` + opts;
    if (list.some((p) => p.id === cur)) sel.value = cur;
  }
}

function profileSay(en, hi) {
  const el = $("profileStatus");
  if (el) el.textContent = lang === "hi" ? hi : en;
}

// Every successful generation becomes the active profile, so a
// returning visitor finds their chart again (restored on load below).
function rememberActiveProfile() {
  const p = readFormProfile();
  if (!p) return;
  formProfileId = p.id;
  upsertProfile(profileStore, p);
  setActiveId(profileStore, p.id);
  paintProfileSelects();
}

function loadProfileIntoForm(id, { generate = true } = {}) {
  const p = loadProfiles(profileStore).find((x) => x.id === id);
  if (!p) return;
  fillFormFromProfile(p);
  setActiveId(profileStore, p.id);
  paintProfileSelects();
  profileSay(`Loaded profile: ${p.name}`, `प्रोफ़ाइल लोड हुई: ${p.name}`);
  if (generate) computeFromForm();
}

// On a plain visit (no share link), restore the active profile so the
// visitor's chart is simply there again — computed on this device.
function restoreActiveProfile() {
  const p = getActiveProfile(profileStore);
  if (!p) return;
  fillFormFromProfile(p);
  computeFromForm(false, { scroll: false });
}

{
  $("profileSaveBtn")?.addEventListener("click", () => {
    const p = readFormProfile($("profileNameInput").value || undefined);
    if (!p) { profileSay("Fill in the date, time and place first.", "पहले तिथि, समय और स्थान भरें।"); return; }
    p.id = newProfileId(); // an explicit Save always creates a named entry
    formProfileId = p.id;
    upsertProfile(profileStore, p);
    setActiveId(profileStore, p.id);
    paintProfileSelects();
    const lib = $("profileLibSelect"); if (lib) lib.value = p.id;
    profileSay(`Profile saved on this device: ${p.name}`, `प्रोफ़ाइल इस डिवाइस पर सहेजी गई: ${p.name}`);
  });
  $("profileLoadBtn")?.addEventListener("click", () => {
    const id = $("profileLibSelect")?.value;
    if (id) loadProfileIntoForm(id);
  });
  $("profileLibSelect")?.addEventListener("change", () => {
    const p = loadProfiles(profileStore).find((x) => x.id === $("profileLibSelect").value);
    if (p) $("profileNameInput").value = p.name;
  });
  $("profileRenameBtn")?.addEventListener("click", () => {
    const id = $("profileLibSelect")?.value;
    const name = $("profileNameInput")?.value.trim();
    if (!id || !name) { profileSay("Pick a profile and type its new name first.", "पहले प्रोफ़ाइल चुनें और नया नाम लिखें।"); return; }
    if (renameProfile(profileStore, id, name)) {
      paintProfileSelects();
      profileSay(`Renamed to: ${name}`, `नया नाम: ${name}`);
    }
  });
  $("profileDeleteBtn")?.addEventListener("click", () => {
    const id = $("profileLibSelect")?.value;
    if (!id) return;
    const p = loadProfiles(profileStore).find((x) => x.id === id);
    deleteProfile(profileStore, id);
    if (formProfileId === id) formProfileId = null;
    paintProfileSelects();
    profileSay(`Profile deleted from this device: ${p ? p.name : id}`, `प्रोफ़ाइल इस डिवाइस से हटाई गई: ${p ? p.name : id}`);
    // If the deleted profile was the active one, fall back to the most
    // recent remaining profile and load it, so the pill, the form and
    // the next visit all agree on whose chart is on screen.
    const rest = loadProfiles(profileStore);
    if (!getActiveId(profileStore) && rest.length) loadProfileIntoForm(rest[rest.length - 1].id);
  });
  $("profileSwitch")?.addEventListener("change", () => {
    const id = $("profileSwitch").value;
    if (id) {
      if (currentView !== "calculator") setView("calculator", { scroll: false });
      loadProfileIntoForm(id);
    }
  });
  // Item 12: Delete stays obvious in the profile card itself — it deletes
  // the profile currently chosen in the card's switcher, through the same
  // store path as the form's Delete button.
  $("profileCardDeleteBtn")?.addEventListener("click", () => {
    const id = $("profileSwitch")?.value || getActiveId(profileStore);
    if (!id) return;
    const p = loadProfiles(profileStore).find((x) => x.id === id);
    deleteProfile(profileStore, id);
    if (formProfileId === id) formProfileId = null;
    paintProfileSelects();
    profileSay(`Profile deleted from this device: ${p ? p.name : id}`, `प्रोफ़ाइल इस डिवाइस से हटाई गई: ${p ? p.name : id}`);
    const rest = loadProfiles(profileStore);
    if (!getActiveId(profileStore) && rest.length) loadProfileIntoForm(rest[rest.length - 1].id);
  });
  const fillPartner = (prefix, p) => {
    $(`${prefix}-date`).value = p.date;
    $(`${prefix}-time`).value = p.time;
    $(`${prefix}-place`).value = p.place || "";
    $(`${prefix}-lat`).value = p.lat;
    $(`${prefix}-lon`).value = p.lon;
    setFormIana(prefix, p.iana || null);
    ensureTzOption($(`${prefix}-tz`), p.tz, p.iana || null);
  };
  $("g-profilePick")?.addEventListener("change", () => {
    const p = loadProfiles(profileStore).find((x) => x.id === $("g-profilePick").value);
    if (p) fillPartner("g", p);
  });
  $("b-profilePick")?.addEventListener("change", () => {
    const p = loadProfiles(profileStore).find((x) => x.id === $("b-profilePick").value);
    if (p) fillPartner("b", p);
  });
  paintProfileSelects();
}

// Chart Receipt (Phase 0.1): the exact engine, ephemeris basis and
// conventions behind THIS chart, verified against the shipped files —
// Swiss Ephemeris 2.10.03 (runtime swe.version()), whose compressed
// data bundle ships sepl_18/semo_18/seas_18, the DE431-based files.
// Printed on the folio, repeated in the print footer and in Copy Data,
// so the chart can be reproduced in any other software.
const EPH_BASIS = "JPL DE431 — Swiss compressed files (sepl_18 / semo_18, 1800–2399; Swiss Moshier fallback outside that range)";
function sweVersion() {
  // Batch 1: the version string travels in the COMPUTE_CHART bundle's
  // receipt meta (read from the engine inside the worker).
  return lastReceiptMeta?.sweVersion || "2.10.03";
}
function receiptLines(chart, meta) {
  const ver = sweVersion();
  let dtSecs = null;
  dtSecs = lastReceiptMeta?.deltatSecs ?? null;
  const iana = typeof selectedIanaTz !== "undefined" ? selectedIanaTz : null;
  return {
    engine: `Swiss Ephemeris ${ver} (swisseph-wasm 0.1.0), running in your browser`,
    basis: EPH_BASIS,
    ayanamsa: `${chart.settings.ayanamsaName} · ${fmtDMS(chart.ayanamsa)}`,
    nodes: chart.settings.nodeConvention,
    houses: "Whole Sign (Rashi = Bhava)",
    deltaT: `Swiss Ephemeris built-in model (Stephenson / Morrison / Hohenkerk)${dtSecs !== null ? ` · ΔT at this birth: ${dtSecs.toFixed(1)} s` : ""}`,
    tz: iana
      ? `${iana} · applied offset ${fmtTz(meta.tz)} · IANA tzdb via your browser's Intl/ICU`
      : `Manual offset ${fmtTz(meta.tz)} (no IANA zone selected)`,
    place: `${meta.placeStr} · ${meta.lat.toFixed(4)}°, ${meta.lon.toFixed(4)}°`,
    jd: chart.jdUt.toFixed(5),
  };
}
function fillReceipt(chart, meta) {
  const r = receiptLines(chart, meta);
  $("rcEngine").textContent = r.engine;
  $("rcBasis").textContent = r.basis;
  $("rcAyanamsa").textContent = r.ayanamsa;
  $("rcNodes").textContent = r.nodes;
  $("rcHouses").textContent = r.houses;
  $("rcDeltaT").textContent = r.deltaT;
  $("rcTz").textContent = r.tz;
  $("rcPlace").textContent = r.place;
  $("rcJd").textContent = r.jd;
  $("printFooter").textContent =
    `KundliVed · ${meta.name ? meta.name + " · " : ""}${meta.dateStr} ${meta.timeStr} · ${meta.placeStr} · Swiss Ephemeris ${sweVersion()} (DE431) · ${r.ayanamsa} · ${r.nodes} · Whole Sign · JD ${r.jd} · kundlived.pages.dev`;
}

// Summary rail (Phase L, Option A): the whole kundli in a few rows.
function fillRail(chart) {
  const moon = chart.grahas.find((g) => g.name === "Moon");
  $("railLagna").textContent = `${signName(chart.lagna.sign)} ${fmtDMS(chart.lagna.degree)}`;
  $("railMoon").textContent = `${signName(moon.sign)} ${fmtDMS(moon.degree)}`;
  $("railNak").textContent = `${nakName(moon.nakshatra.index)} · Pada ${moon.nakshatra.pada}`;
  $("railTithi").textContent = `${chart.panchanga.tithi.paksha} ${chart.panchanga.tithi.name} · ${chart.panchanga.vara.name.split(" ")[0]}`;
  $("railYoga").textContent = chart.panchanga.yoga.name;
  $("railKarana").textContent = chart.panchanga.karana.name;
  const cur = chart.vimshottari.mahadashas.find((x) => x.isCurrent);
  const ad = cur?.antardashas.find((x) => x.isCurrent);
  $("railMD").textContent = cur ? `${planetName(cur.lord)} · till ${fmtDate(cur.endDate)}` : "—";
  $("railAD").textContent = ad ? `${planetName(ad.lord)} · till ${fmtDate(ad.endDate)}` : "—";
  $("railAyanamsa").textContent = `${chart.settings.ayanamsaName} ${fmtDMS(chart.ayanamsa)}`;
  $("railNodes").textContent = chart.settings.nodeConvention;
  try {
    const ss = lastSadeSati;
    $("railSade").textContent = ss?.current
      ? ss.current.phase.split(" (")[0]
      : (lang === "hi" ? "अभी नहीं चल रही" : "Not running now");
  } catch { $("railSade").textContent = "—"; }
}

let viewAtGenerateStart = null;
function renderAll(chart) {
  // Only switch when the user is still where this generate started —
  // a mid-computation navigation is a deliberate choice and wins.
  if (currentView !== "calculator" && currentView === viewAtGenerateStart) setView("calculator", { scroll: false });
  setResultTab("overview");
  $("result").hidden = false;
  $("result").classList.add("on"); // v3 CSS shows the section via .on
  const meta = lastMeta;
  const hiR = lang === "hi";
  $("folioTitle").textContent = meta.name ? `${hiR ? "जन्म कुंडली" : "Birth Chart"} — ${meta.name}` : (hiR ? "जन्म कुंडली" : "Birth Chart");
  $("folioMeta").textContent = `${meta.dateStr} · ${meta.timeStr} · ${meta.placeStr} (${meta.lat.toFixed(4)}°, ${meta.lon.toFixed(4)}° · ${fmtTz(meta.tz)})`;
  $("sourceBadge").textContent = hiR ? "डिवाइस पर ही गणना" : "On-device engine";
  $("sourceNote").textContent = hiR ? "यह कुंडली आपके ब्राउज़र में ही Swiss Ephemeris इंजन (swisseph-wasm) से लाइव गणना की गई। सर्वर पर कुछ नहीं भेजा गया।" : "This chart was calculated live in your browser by the Swiss Ephemeris engine (swisseph-wasm). Nothing was sent to a server.";
  const moon = chart.grahas.find((g) => g.name === "Moon");
  const lagBd = Math.min(chart.lagna.degree, 30 - chart.lagna.degree);
  $("statLagna").innerHTML = `${signName(chart.lagna.sign)} ${fmtDMS(chart.lagna.degree)}${lagBd < 1 ? ' <em class="warn-dot" title="Lagna within 1° of a sign boundary (Sandhi)">!</em>' : ""}`;
  $("statMoon").innerHTML = `${signName(moon.sign)} ${fmtDMS(moon.degree)}${moon.boundaryDist < 1 ? ' <em class="warn-dot" title="Within 1° of sign boundary (Sandhi)">!</em>' : ""}`;
  $("statNakshatra").textContent = `${nakName(moon.nakshatra.index)} · Pada ${moon.nakshatra.pada}`;
  $("statTithi").textContent = `${chart.panchanga.tithi.paksha} ${chart.panchanga.tithi.name} · ${chart.panchanga.vara.name.split(" ")[0]}`;
  $("colAyanamsa").textContent = `${chart.settings.ayanamsaName} · ${fmtDMS(chart.ayanamsa)}`;
  $("nodeTxt").textContent = chart.settings.nodeConvention;
  $("colHouse").textContent = hiR ? "पूर्ण राशि (राशि = भाव)" : "Whole Sign (Rashi = Bhava)";
  fillReceipt(chart, meta);
  fillRail(chart);
  $("orreryCaption").textContent = `Sidereal Geocentric Frame · ${chart.settings.ayanamsaName} Ayanamsa`;
  // Boundary alert (grahas AND the Lagna — a Lagna within 1° of an edge
  // is the most time-sensitive point in the chart)
  const sandhi = chart.grahas.filter((g) => g.boundaryDist < 1);
  if (chart.moonBoundary || sandhi.length || lagBd < 1) {
    $("boundaryAlert").hidden = false;
    const parts = sandhi.map((g) => hiR ? `${planetName(g.name)} ${signName(g.sign)} में ${fmtDMS(g.degree)} (किनारे से ${g.boundaryDist.toFixed(2)}°)` : `${g.name} at ${g.signName} ${fmtDMS(g.degree)} (${g.boundaryDist.toFixed(2)}° from the edge)`);
    if (lagBd < 1) parts.unshift(hiR ? `लग्न ${signName(chart.lagna.sign)} में ${fmtDMS(chart.lagna.degree)} (किनारे से ${lagBd.toFixed(2)}° — जन्म समय के कुछ ही मिनटों से लग्न राशि बदल जाएगी)` : `Lagna at ${chart.lagna.signName} ${fmtDMS(chart.lagna.degree)} (${lagBd.toFixed(2)}° from the edge — a few minutes of birth time would change the Lagna sign)`);
    $("boundaryText").textContent = (chart.moonBoundary
      ? (hiR ? "चंद्र किसी राशि सीमा से कुछ ही कला (arc-minutes) दूर है — जन्म समय में दो-चार मिनट का अंतर चंद्र राशि और दशा शेष बदल सकता है। " : "The Moon is within a few arc-minutes of a sign border — a birth time off by a couple of minutes could change the Moon sign and the dasha balance. ")
      : "") + (parts.length ? (hiR ? `राशि किनारे के पास (संधि): ${parts.join("; ")}।` : `Near a sign edge (Sandhi): ${parts.join("; ")}.`) : "");
  } else $("boundaryAlert").hidden = true;

  renderMainChart();
  renderTable(chart);
  renderPlanetCards(chart);
  renderPlainReading(chart);
  renderDasha(chart);
  renderAdvanced(chart, lastAdv);
  renderDoshas(chart);
  renderSadeSati(chart);
  renderRemedies(lastAdv);
  renderBaby(chart);
  renderSensitivity();
  renderSensPreview();
  syncConventionControls();
  renderKP(lastKp);
  buildCompareForm(chart);
  renderPhaseA(chart);
  if (pendingResultScroll) $("result").scrollIntoView({ behavior: "smooth", block: "start" });
  pendingResultScroll = true;
}

// Cloud cross-check (async, background; never blocks the on-device result).
// Three audit states per the upgrade spec: matched / unavailable-or-sleeping
// (not an error) / real delta flagged. Tolerance: 0.01 deg (hard number).
let crossCheckCtl = null; // aborts the previous in-flight cloud check
let lastAudit = null; // { result, configured } — repainted on language toggle
async function cloudCrossCheck(input) {
  const note = $("auditNote");
  if (!KUNDLI_API_URL) {
    lastAudit = { result: null, configured: false };
    const n = auditNoteText(null, false, lang);
    note.textContent = " " + n.text;
    return;
  }
  if (crossCheckCtl) crossCheckCtl.abort();
  const ctl = (crossCheckCtl = new AbortController());
  note.textContent = lang === "hi" ? " ड्रिफ्ट अलार्म: जाँच हो रही है…" : " Drift alarm: checking the same ephemeris on the server…";
  note.style.color = "";
  try {
    const ayMap = { lahiri: "Lahiri", kp: "KP", raman: "Raman", truechitra: "True Chitra" };
    const res = await fetch(KUNDLI_API_URL.replace(/\/$/, "") + "/api/kundli", {
      method: "POST",
      signal: ctl.signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        dob: `${input.year}-${String(input.month).padStart(2, "0")}-${String(input.day).padStart(2, "0")}`,
        tob: `${String(input.hour).padStart(2, "0")}:${String(input.minute).padStart(2, "0")}`,
        approximateTime: $("unsureCheck").checked,
        lat: input.lat, lon: input.lon,
        tz: selectedIanaTz || "Asia/Kolkata",
        tzOffsetMinutes: selectedIanaTz ? null : parseInt($("tzSelect").value, 10),
        ayanamsa: ayMap[state.ayanamsa] || "Lahiri",
        node: state.node === "true" ? "True" : "Mean",
      }),
    });
    if (!res.ok) throw new Error("api " + res.status);
    const data = await res.json();
    const cmp = compareWithApi(lastChart, data.chart);
    lastAudit = { result: cmp, configured: true };
    const n = auditNoteText(cmp, true, lang);
    note.textContent = " " + n.text;
    note.style.color = n.state === "delta" ? "var(--sindoor)" : n.state === "matched" ? "var(--emerald)" : "";
  } catch (err) {
    if (err && err.name === "AbortError") return; // superseded by a newer chart
    lastAudit = { result: null, configured: true };
    const n = auditNoteText(null, true, lang);
    note.textContent = " " + n.text;
    note.style.color = "";
  }
}

// SAV bindus overlay toggle
$("savOn").addEventListener("click", () => { state.showSav = true; $("savOn").setAttribute("aria-pressed", "true"); $("savOff").setAttribute("aria-pressed", "false"); renderMainChart(); });
$("savOff").addEventListener("click", () => { state.showSav = false; $("savOff").setAttribute("aria-pressed", "true"); $("savOn").setAttribute("aria-pressed", "false"); renderMainChart(); });
// Item 15: live transit overlay toggle.
$("transitOn")?.addEventListener("click", () => { state.showTransits = true; $("transitOn").setAttribute("aria-pressed", "true"); $("transitOff").setAttribute("aria-pressed", "false"); renderMainChart(); });
$("transitOff")?.addEventListener("click", () => { state.showTransits = false; $("transitOff").setAttribute("aria-pressed", "true"); $("transitOn").setAttribute("aria-pressed", "false"); renderMainChart(); });
// Batch 2: Drishti lines toggle — hides/shows the aspect lines for
// the current tap-to-inspect selection; the detail card stays.
$("aspectOn")?.addEventListener("click", () => { state.showAspects = true; $("aspectOn").setAttribute("aria-pressed", "true"); $("aspectOff").setAttribute("aria-pressed", "false"); renderMainChart(); });
$("aspectOff")?.addEventListener("click", () => { state.showAspects = false; $("aspectOff").setAttribute("aria-pressed", "true"); $("aspectOn").setAttribute("aria-pressed", "false"); renderMainChart(); });
// Item 14: convention switcher in the chart toolbar — one state, two
// controls. Changing either the toolbar select or the form control
// recalculates and re-renders everything (chart, tables, receipt) in place.
function syncConventionControls() {
  const tb = $("tbAyanamsa"); if (tb) tb.value = $("ayanamsaSelect").value;
  const tn = $("tbNode"); if (tn) tn.value = state.node;
  document.querySelectorAll("[data-node]").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.node === state.node)));
}
$("tbAyanamsa")?.addEventListener("change", () => {
  $("ayanamsaSelect").value = $("tbAyanamsa").value;
  $("ayanamsaSelect").dispatchEvent(new Event("change"));
  if (lastInput) computeFromForm();
});
$("tbNode")?.addEventListener("change", () => {
  state.node = $("tbNode").value;
  syncConventionControls();
  if (lastInput) computeFromForm();
});

// Segmented controls
document.querySelectorAll("[data-div]").forEach((b) => b.addEventListener("click", () => {
  state.div = b.dataset.div;
  document.querySelectorAll("[data-div]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
  if (lastChart) { renderMainChart(); renderTable(lastChart); wireHighlight(); }
}));
document.querySelectorAll("[data-style]").forEach((b) => b.addEventListener("click", () => {
  state.style = b.dataset.style;
  document.querySelectorAll("[data-style]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
  renderMainChart();
}));
document.querySelectorAll("[data-node]").forEach((b) => b.addEventListener("click", () => {
  state.node = b.dataset.node;
  document.querySelectorAll("[data-node]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
  syncConventionControls();
  if (lastInput) computeFromForm();
}));
$("kundliForm").addEventListener("submit", (e) => { e.preventDefault(); computeFromForm(); });
$("loadSampleBtn").addEventListener("click", () => {
  $("dobInput").value = "1996-05-29"; $("tobInput").value = "16:59";
  $("placeInput").value = "Hisar, Haryana, India";
  $("latInput").value = "29.1492"; $("lonInput").value = "75.7217"; $("tzSelect").value = "330";
  $("ayanamsaSelect").value = "lahiri"; updatePill();
  computeFromForm(true);
});
$("printBtn").addEventListener("click", () => window.print());

// Copy summary (v3 feature) + share link (6.9)
function summaryText() {
  if (!lastChart) return "";
  const c = lastChart, m = lastMeta;
  const lines = [
    `KundliVed — Birth Chart${m.name ? " for " + m.name : ""}`,
    `Born: ${m.dateStr} ${m.timeStr} · ${m.placeStr} (${m.lat.toFixed(4)}, ${m.lon.toFixed(4)} · ${fmtTz(m.tz)})`,
    `Ayanamsa: ${c.settings.ayanamsaName} ${fmtDMS(c.ayanamsa)} · Nodes: ${c.settings.nodeConvention} · Houses: Whole Sign`,
    `Engine: Swiss Ephemeris (swisseph-wasm 0.1.0), verified against PyJHora 5.0.6`,
    `— Chart Receipt —`,
    ...(() => { const r = receiptLines(c, m); return [
      `Engine: ${r.engine}`,
      `Ephemeris basis: ${r.basis}`,
      `Ayanamsa: ${r.ayanamsa} · Rahu–Ketu: ${r.nodes} · Houses: ${r.houses}`,
      `ΔT: ${r.deltaT}`,
      `Timezone: ${r.tz}`,
      `Place used: ${r.place} · Julian Day (UT): ${r.jd}`,
    ]; })(),
    `Lagna: ${SIGNS[c.lagna.sign]} ${fmtDMS(c.lagna.degree)} · ${c.lagna.nakshatra.name} Pada ${c.lagna.nakshatra.pada}`,
    ...c.grahas.map((g) => `${g.name}: ${SIGNS[g.sign]} ${fmtDMS(g.degree)} · ${g.nakshatra.name} Pada ${g.nakshatra.pada} · House ${g.house}${g.retrograde ? " · Retrograde" : ""}`),
    `Tithi: ${c.panchanga.tithi.paksha} ${c.panchanga.tithi.name} · Yoga: ${c.panchanga.yoga.name} · Karana: ${c.panchanga.karana.name}`,
  ];
  const cur = c.vimshottari.mahadashas.find((x) => x.isCurrent);
  if (cur) lines.push(`Running dasha: ${cur.lord} Mahadasha (till ${fmtDate(cur.endDate)})`);
  return lines.join("\n");
}
$("copySummaryBtn").addEventListener("click", async () => {
  if (!lastChart) return;
  try {
    await navigator.clipboard.writeText(summaryText() + "\n\nOpen this chart again: " + shareUrl());
    $("copyBtnLabel").textContent = "Copied!";
    setTimeout(() => { $("copyBtnLabel").textContent = "Copy Data"; }, 2000);
  } catch { $("copyBtnLabel").textContent = "Copy failed"; }
});
function shareUrl() {
  if (!lastInput) return "";
  const i = lastInput;
  const payload = {
    date: `${i.year}-${String(i.month).padStart(2, "0")}-${String(i.day).padStart(2, "0")}`,
    time: `${String(i.hour).padStart(2, "0")}:${String(i.minute).padStart(2, "0")}`,
    lat: i.lat, lon: i.lon, tz: i.tzOffsetMinutes,
    place: lastMeta.placeStr, ayanamsa: state.ayanamsa, node: state.node,
  };
  // The name goes into the link only if the user typed one.
  if (lastMeta.name) payload.name = lastMeta.name;
  return `${location.origin}${location.pathname}#chart=${encodeURIComponent(JSON.stringify(payload))}`;
}
$("shareLinkBtn").addEventListener("click", async () => {
  const url = shareUrl();
  if (!url) return;
  try {
    await navigator.clipboard.writeText(url);
    $("shareBtnLabel").textContent = "Link copied!";
    setTimeout(() => { $("shareBtnLabel").textContent = "Share Link"; }, 2000);
  } catch { prompt("Copy this link:", url); }
});

// Sensitivity slider (upgrade package): +-15 min, on-device only,
// 350ms debounce, plain wording for sub-minute flips.
let sensTimer = null;
$("sensSlider").addEventListener("input", (e) => {
  const off = parseInt(e.target.value, 10);
  $("sensSliderLabel").textContent = `${off > 0 ? "+" : ""}${off} min`;
  clearTimeout(sensTimer);
  // Batch 1: the two preview charts come from the per-generate
  // sensitivity cache when present (synchronous paint, identical
  // values), else from COMPUTE_CHART_CORE jobs; the 350 ms debounce
  // is unchanged, so the slider never fires work per pixel.
  sensTimer = setTimeout(async () => {
    if (!lastInput) return;
    const cached = lastSensCache?.get(off);
    const cachedNext = off < 15 ? lastSensCache?.get(off + 1) : undefined;
    if (cached && (off >= 15 || cachedNext)) {
      paintSensSliderResult(off, cached.core, cachedNext?.core ?? null);
      return;
    }
    const total = lastInput.hour * 60 + lastInput.minute + off;
    const inp = { ...lastInput, hour: Math.floor(((total % 1440) + 1440) % 1440 / 60), minute: ((total % 60) + 60) % 60 };
    let c, second = null;
    try {
      const jobs = [ephem.call("COMPUTE_CHART_CORE", { input: inp })];
      if (off < 15) {
        const total2 = total + 1;
        const inp2 = { ...lastInput, hour: Math.floor(((total2 % 1440) + 1440) % 1440 / 60), minute: ((total2 % 60) + 60) % 60 };
        jobs.push(ephem.call("COMPUTE_CHART_CORE", { input: inp2 }));
      }
      const [r1, r2] = await Promise.all(jobs);
      c = r1.chart; second = r2?.chart ?? null;
    } catch { return; }
    paintSensSliderResult(off, c, second);
  }, 350);
});
function paintSensSliderResult(off, c, second) {
  const moon = c.grahas.find((g) => g.name === "Moon");
  const baseMoon = lastChart.grahas.find((g) => g.name === "Moon");
  let extra = "";
  if (second) {
    const moon2 = second.grahas.find((g) => g.name === "Moon");
    if (moon2.sign !== moon.sign) extra = " The Moon sign flips within the next minute after this shifted time.";
    if (second.lagna.sign !== c.lagna.sign) extra += " The Lagna sign also flips within the next minute.";
  }
  $("sensSliderResult").innerHTML =
    `<p>At <strong>${off > 0 ? "+" : ""}${off} min</strong>: Lagna <strong>${signName(c.lagna.sign)}</strong> · Moon <strong>${signName(moon.sign)}</strong> (${nakName(moon.nakshatra.index)} Pada ${moon.nakshatra.pada})` +
    `${moon.sign !== baseMoon.sign ? " — the Moon sign is different from the entered time." : ""}${extra}</p>`;
}

$("btrBtn").addEventListener("click", async () => {
  if (!lastInput) { $("btrBlock").innerHTML = `<p class="muted">Generate a chart first.</p>`; return; }
  $("btrBlock").innerHTML = `<p class="muted">Scanning 61 minutes…</p>`;
  {
    let tr;
    try { ({ rows: tr } = await ephem.call("COMPUTE_BTR", { input: lastInput })); }
    catch { $("btrBlock").innerHTML = `<p class="muted">The scan could not run — please try again.</p>`; return; }
    if (!tr.length) { $("btrBlock").innerHTML = `<p class="muted">No boundary change within ±30 minutes — the entered time is stable on all four measures.</p>`; return; }
    $("btrBlock").innerHTML = `<div class="table-scroll"><table class="kv-table"><thead><tr><th>At offset</th><th>What changes</th><th>From → To</th></tr></thead><tbody>`
      + tr.map((t) => `<tr><td class="num">${t.offset > 0 ? "+" : ""}${t.offset} min</td><td>${esc(t.kind)}</td><td>${esc(t.from)} → ${esc(t.to)}</td></tr>`).join("") + "</tbody></table></div>"
      + `<p class="muted">Match these candidate windows against dated life events. A change of the Moon's nakshatra also restarts the Vimshottari sequence from a different lord.</p>`;
  }
});

// ---------- matching (5a + 6.14) ----------
function readPerson(prefix) {
  const dv = $(prefix + "-date").value, tv = $(prefix + "-time").value;
  const lat = parseFloat($(prefix + "-lat").value), lon = parseFloat($(prefix + "-lon").value);
  if (!dv || !tv || Number.isNaN(lat) || Number.isNaN(lon)) return null;
  const [y, mo, d] = dv.split("-").map(Number);
  const [hh, mm] = tv.split(":").map(Number);
  return { year: y, month: mo, day: d, hour: hh, minute: mm, tzOffsetMinutes: offsetForForm(prefix, prefix + "-tz", y, mo, d, hh, mm), lat, lon, nodeType: "mean" };
}
// Matching mode toggle: Ashtakoota (classical) vs Synastry (Western) —
// two separate systems, never blended into one score.
function setMatchMode(mode) {
  const syn = mode === "synastry";
  $("matchResultPanel").hidden = syn;
  $("synastryPanel").hidden = !syn;
  $("modeAshtakoota").setAttribute("aria-pressed", String(!syn));
  $("modeSynastry").setAttribute("aria-pressed", String(syn));
}
$("modeAshtakoota")?.addEventListener("click", () => setMatchMode("ashtakoota"));
$("modeSynastry")?.addEventListener("click", () => setMatchMode("synastry"));

$("matchBtn").addEventListener("click", async () => {
  const status = $("matchStatus");
  const gIn = readPerson("g"), bIn = readPerson("b");
  if (!gIn || !bIn) { status.textContent = "Please fill both sides completely."; return; }
  status.textContent = "Calculating both charts on this device…";
  try {
    // Batch 1: both charts come from COMPUTE_CHART_CORE jobs.
    const [{ chart: gChart }, { chart: bChart }] = await Promise.all([
      ephem.call("COMPUTE_CHART_CORE", { input: gIn }),
      ephem.call("COMPUTE_CHART_CORE", { input: bIn }),
    ]);
    const gMoon = gChart.grahas.find((g) => g.name === "Moon");
    const bMoon = bChart.grahas.find((g) => g.name === "Moon");
    const gm = gunMilan(gMoon.abs, bMoon.abs);
    $("matchResultPanel").hidden = false;
    $("matchScore").textContent = `${gm.total} / 36`;
    $("matchTable").innerHTML = `<thead><tr><th>Koota</th><th>Details</th><th>What it means</th><th>Points</th></tr></thead><tbody>` +
      gm.scores.map((s) => `<tr><td>${s.name}</td><td class="note-text">${esc(s.note)}</td><td class="note-text">${esc(s.explain)}</td><td class="num">${s.score} / ${s.max}</td></tr>`).join("") +
      `<tr><td colspan="3"><strong>Total</strong></td><td class="num"><strong>${gm.total} / 36</strong></td></tr></tbody>`;
    $("matchVariantNote").textContent =
      `Partner A's Moon: ${gm.girl.sign} ${gm.girl.nakName} Pada ${gm.girl.pada} · Partner B's Moon: ${gm.boy.sign} ${gm.boy.nakName} Pada ${gm.boy.pada}. ` +
      `Tables used (printed openly, as published variants exist): Varna — standard element mapping; Vashya — published 5×5 group matrix with Sagittarius/Capricorn split at 15°; Tara — Muhurta Chintamani rule (taras 3, 5, 7 not counted); Yoni — full 14×14 matrix; Graha Maitri — 7×7 sign-lord matrix; Gana — Deva/Manushya/Rakshasa matrix [[6,6,0],[5,6,0],[1,0,6]]; Bhakoota — 0 for sign distances 2/12/5/9/6/8; Nadi — 0 if same, else 8. Classical cancellations (bhanga) for Nadi and Bhakoota are flagged separately below — they do not change the printed score. This implementation was cross-checked against PyJHora and jyotipy; totals can differ by 1–3 points between published table variants, which is why the variant set is printed here.`;
    const flagLine = (label, f) => !f.present
      ? `<p><strong>${label} Dosha:</strong> not present in this pair.</p>`
      : f.cancelled
        ? `<p><strong>${label} Dosha:</strong> present by the raw koota (0 points), <strong>but classically cancelled</strong> — ${f.reasons.map(esc).join("; ")}. The printed score is unchanged; the cancellation is the classical reading on top of it.</p>`
        : `<p><strong>${label} Dosha:</strong> present by the raw koota (0 points), and none of the classical cancellations checked here applies.</p>`;
    $("matchFlags").innerHTML = flagLine("Nadi", gm.flags.nadi) + flagLine("Bhakoota", gm.flags.bhakoot);
    const notes = deepCompare(gChart, bChart, "Partner A", "Partner B");
    const gm2 = doshaChecks(gChart).manglik, bm2 = doshaChecks(bChart).manglik;
    const mStatus = (m) => !m.present ? "not present" : m.effective ? "present, no cancellation found" : "present but cancelled (" + m.cancellations[0] + ")";
    const mangalNote = { topic: "Mangal Dosha comparison", text: `Partner A: ${mStatus(gm2)}. Partner B: ${mStatus(bm2)}. Classical matching texts give weight to both partners carrying a similar Mangal status; the cancellations listed in each chart's own Dosha section apply here too.` };
    $("deepCompareBlock").innerHTML = [...notes, mangalNote].map((n) => `<p><strong>${esc(n.topic)}:</strong> ${esc(n.text)}</p>`).join("");

    // Batch 3: Navamsa (D9) synastry — placements are facts from the
    // two charts' own D9s; the reading notes are the tradition's and
    // are labelled as such.
    const syn9 = d9Synastry(gChart, bChart, "Partner A", "Partner B");
    const d9Table = (s, otherLabel) => {
      let th = `<p><strong>${s.label}</strong> — D9 Lagna ${signName(s.d9Lagna)} (lord ${planetName(s.d9LagnaLord)})</p><div class="table-scroll"><table class="kv-table"><thead><tr><th>Point</th><th>Graha</th><th>D9 sign</th><th>House in own D9</th><th>House in ${otherLabel}'s D9</th><th>${otherLabel}'s grahas in that sign</th></tr></thead><tbody>`;
      for (const p of s.points) {
        th += `<tr><td>${esc(p.point)}</td><td>${planetName(p.planet)}</td><td>${signName(p.sign)}</td><td class="num">${p.houseInOwnD9}</td><td class="num">${p.houseInOtherD9}</td><td>${p.otherOccupants.length ? p.otherOccupants.map(planetName).join(", ") : "—"}</td></tr>`;
      }
      return th + "</tbody></table></div>";
    };
    $("d9SynastryBlock").innerHTML =
      `<p class="note-text">The Navamsa is the classical marriage chart. The table is factual — each partner's D9 Lagna lord, Venus and Moon, and where those D9 signs fall in the other partner's Navamsa. The notes below are the classical tradition's readings of those placements, labelled as tradition, not as this site's claims.</p>` +
      d9Table(syn9.a, "Partner B") + d9Table(syn9.b, "Partner A") +
      syn9.notes.map((n) => `<p>${esc(n)}</p>`).join("");

    // Batch 3: Dasha-Sandhi overlap — both partners' period changes
    // over the next 10 years, flagging windows where BOTH change
    // within 30 days. A timing note, not a prediction.
    const nowJd = Date.now() / 86400000 + 2440587.5;
    const so = sandhiOverlaps(gChart, bChart, nowJd, 10, 30);
    const changeList = (label, rows) => `<div><p><strong>${label}</strong></p>` +
      (rows.length
        ? `<div class="table-scroll"><table class="kv-table"><tbody>` + rows.map((c) => `<tr><td class="num">${esc(c.date)}</td><td>${esc(c.level)}: ${planetName(c.from)} → ${planetName(c.to)}${c.level === "Antardasha" ? ` (${planetName(c.mdLord)} Mahadasha)` : ""}</td></tr>`).join("") + "</tbody></table></div>"
        : `<p class="note-text">No period change in the window.</p>`) + "</div>";
    $("dashaSandhiBlock").innerHTML =
      `<p class="note-text">Period boundaries (sandhi) are traditionally read as sensitive transition points. When <em>both</em> partners change Mahadasha or Antardasha within 30 days of each other, the overlap is flagged below — as a timing note only, not a prediction about the relationship.</p>` +
      `<div class="grid-2">${changeList("Partner A — period changes", so.aChanges)}${changeList("Partner B — period changes", so.bChanges)}</div>` +
      (so.pairs.length
        ? so.pairs.map((p) => `<p><strong>Sandhi overlap:</strong> Partner A changes ${esc(p.a.level)} (${planetName(p.a.from)} → ${planetName(p.a.to)}) on ${esc(p.a.date)} and Partner B changes ${esc(p.b.level)} (${planetName(p.b.from)} → ${planetName(p.b.to)}) on ${esc(p.b.date)} — ${p.gapDays} days apart.</p>`).join("")
        : `<p>No sandhi-overlap window in the next 10 years: the two partners never both change period within 30 days of each other.</p>`);

    // Synastry + Composite (Stage C) — separate Western-method panel.
    const syn = computeSynastry(gChart, bChart);
    let st = `<thead><tr><th>Partner A's point</th><th>Partner B's point</th><th>Aspect</th><th>Orb</th></tr></thead><tbody>`;
    for (const h of syn.aspects.slice(0, 40)) {
      st += `<tr><td>${esc(h.a)}</td><td>${esc(h.b)}</td><td>${esc(h.aspect)}</td><td class="num">${h.orb.toFixed(2)}°</td></tr>`;
    }
    $("synastryTable").innerHTML = st + "</tbody>" + (syn.aspects.length > 40 ? `<p class="note-text">Showing the 40 closest of ${syn.aspects.length} aspects within orb.</p>` : "");
    const overlayHtml = (rows) => `<table class="kv-table"><tbody>` + rows.map((r) => `<tr><td>${planetName(r.graha)}</td><td>House ${r.house}</td></tr>`).join("") + `</tbody></table>`;
    $("overlayAB").innerHTML = overlayHtml(syn.aInB);
    $("overlayBA").innerHTML = overlayHtml(syn.bInA);
    const comp = computeComposite(gChart, bChart);
    const occ = {};
    const addOcc = (sign, label) => { (occ[sign] ??= []).push(label); };
    for (const p of comp.points) addOcc(p.sign, p.name === "Lagna" ? "As" : (gChart.grahas.find((g) => g.name === p.name)?.abbr ?? p.name));
    $("compositeHolder").innerHTML = renderChartSvg(state.style, { lagnaSign: comp.lagnaSign, occupants: occ, label: "Composite", bindus: null });
    let cpt = `<thead><tr><th>Point</th><th>Composite position</th></tr></thead><tbody>`;
    for (const p of comp.points) cpt += `<tr><td>${esc(p.name)}</td><td>${signName(p.sign)} ${fmtDMS(p.deg)}</td></tr>`;
    $("compositeTable").innerHTML = cpt + "</tbody>";
    $("matchModeRow").hidden = false;
    setMatchMode("ashtakoota");
    status.textContent = "";
    $("matchResultPanel").scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (err) {
    status.textContent = `Matching failed: ${err.message}`;
  }
});

// Personal transit strip (review round 2): when a chart exists, the
// Daily view first shows today's transits counted from THAT chart's
// Moon sign and Lagna — data only, the generic rashifal stays below.
function renderDailyPersonal(gc, dp) {
  const panel = $("dailyPersonal");
  if (!panel) return;
  if (!lastChart) { panel.hidden = true; return; }
  const natalMoon = lastChart.grahas.find((g) => g.name === "Moon");
  // My Sky Today (Phase L3): the returning user's one-glance pod —
  // running dasha, today's panchanga highlights and Sade Sati status
  // for the active chart, above the detailed transit table.
  {
    const hi = lang === "hi";
    const cur = lastChart.vimshottari.mahadashas.find((x) => x.isCurrent);
    const ad = cur?.antardashas.find((x) => x.isCurrent);
    const satRow = gc.rows.find((r) => r.name === "Saturn");
    const rel = satRow ? (((satRow.sign - natalMoon.sign) % 12) + 12) % 12 : null;
    const sadeTxt = rel === null ? "—"
      : rel === 11 ? (hi ? "साढ़े साती — पहला चरण" : "Sade Sati — first phase")
      : rel === 0 ? (hi ? "साढ़े साती — दूसरा (शिखर) चरण" : "Sade Sati — second (peak) phase")
      : rel === 1 ? (hi ? "साढ़े साती — तीसरा चरण" : "Sade Sati — third phase")
      : rel === 3 ? (hi ? "ढैया — कंटक शनि" : "Dhaiya — Kantaka Shani")
      : rel === 7 ? (hi ? "ढैया — अष्टम शनि" : "Dhaiya — Ashtama Shani")
      : (hi ? "साढ़े साती नहीं चल रही" : "No Sade Sati running");
    const dashaTxt = cur
      ? `${planetName(cur.lord)} ${hi ? "महादशा" : "Mahadasha"}${ad ? ` · ${planetName(ad.lord)} ${hi ? "अंतर्दशा" : "Antardasha"}` : ""} (${hi ? "तक" : "till"} ${fmtDate(cur.endDate)})`
      : "—";
    const panchTxt = dp
      ? `${esc(dp.vara)} · ${esc(dp.tithi)} · ${hi ? "सूर्योदय" : "Sunrise"} ${dp.sunrise}`
      : "";
    $("mySkySummary").innerHTML =
      `<p class="mysky-title">${hi ? "मेरा आज का आकाश" : "My Sky Today"}${lastMeta?.name ? ` — ${esc(lastMeta.name)}` : ""}</p>` +
      `<div class="mysky-grid">` +
      `<div><span>${hi ? "चल रही दशा" : "Running dasha"}</span><strong>${dashaTxt}</strong></div>` +
      `<div><span>${hi ? "आज का पंचांग" : "Today's panchanga"}</span><strong>${panchTxt}</strong></div>` +
      `<div><span>${hi ? "शनि की स्थिति" : "Saturn / Sade Sati"}</span><strong>${sadeTxt}</strong></div>` +
      `</div>`;
  }
  const fromMoon = (sign) => ((sign - natalMoon.sign + 12) % 12) + 1;
  const fromLagna = (sign) => ((sign - lastChart.lagna.sign + 12) % 12) + 1;
  const row = (name) => gc.rows.find((r) => r.name === name);
  const moonT = row("Moon");
  const moonHouse = fromMoon(moonT.sign);
  const hiP = lang === "hi";
  const focus = ["Moon", "Saturn", "Jupiter", "Rahu", "Ketu", "Sun", "Mars"].map((n) => {
    const r = row(n);
    return `<tr><td>${planetName(n)}</td><td>${signName(r.sign)}</td><td class="num">${fromMoon(r.sign)}${n === "Moon" && moonHouse === 8 ? (hiP ? " — चंद्राष्टम (आपके चंद्र से 8वाँ: शास्त्रीय सावधानी का दिन)" : " — Chandrashtama (8th from your Moon: classical caution day)") : ""}</td><td class="num">${fromLagna(r.sign)}</td></tr>`;
  }).join("");
  panel.hidden = false;
  $("dailyPersonalBlock").innerHTML = hiP
    ? `<p>सक्रिय कुंडली के लिए (चंद्र <strong>${signName(natalMoon.sign)}</strong> में, लग्न <strong>${signName(lastChart.lagna.sign)}</strong>): आज का चंद्र <strong>${signName(moonT.sign)}</strong> में गोचर कर रहा है — आपके चंद्र से <strong>${moonHouse}वाँ भाव</strong>। मंद ग्रह आपके चंद्र और लग्न से गिने गए हैं:</p>` +
      `<div class="table-scroll"><table class="kv-table"><thead><tr><th>ग्रह</th><th>गोचर राशि</th><th>आपके चंद्र से भाव</th><th>आपके लग्न से भाव</th></tr></thead><tbody>${focus}</tbody></table></div>` +
      `<p class="note-text">गोचर के भाव जन्म चंद्र (चंद्र लग्न) और लग्न से पूर्ण-राशि गिने जाते हैं — यही दो शास्त्रीय संदर्भ बिंदु हैं (फलदीपिका के गोचर अध्याय चंद्र को मुख्य मानते हैं)। स्थितियाँ आज की हैं, इस पट्टी के साथ वाली तालिका से।</p>`
    : `<p>For the active chart (Moon in <strong>${signName(natalMoon.sign)}</strong>, Lagna <strong>${signName(lastChart.lagna.sign)}</strong>): today's Moon transits <strong>${signName(moonT.sign)}</strong>, the <strong>${ordinalEn(moonHouse)} house from your Moon</strong>. Slow grahas counted from your Moon and Lagna:</p>` +
      `<div class="table-scroll"><table class="kv-table"><thead><tr><th>Graha</th><th>Transiting</th><th>House from your Moon</th><th>House from your Lagna</th></tr></thead><tbody>${focus}</tbody></table></div>` +
      `<p class="note-text">Gochar (transit) houses are counted whole-sign from the natal Moon (Chandra Lagna) and from the Lagna — the two classical reference points (Phaladeepika's gochara chapters use the Moon as the primary one). Positions are today's, from the table beside this strip.</p>`;
}

// ---------- daily (5c + 6.4 + 6.7) ----------
async function renderDaily() {
  const status = $("dailyStatus");
  try {
    const dv = $("d-date").value;
    const [y, mo, d] = dv ? dv.split("-").map(Number) : (() => { const n = new Date(); return [n.getFullYear(), n.getMonth() + 1, n.getDate()]; })();
    const place = { lat: parseFloat($("d-lat").value), lon: parseFloat($("d-lon").value), tzOffsetMinutes: offsetForForm("d", "d-tz", y, mo, d, 12, 0) };
    // Batch 1: the whole Daily bundle (panchanga, gochar, rashifal,
    // timings, Bala inputs, monthly table, sankranti, eclipses and the
    // Prasna chart) comes from one COMPUTE_DAILY worker job.
    const bundle = await ephem.call("COMPUTE_DAILY", { place, year: y, month: mo, day: d });
    lastDaily = bundle;
    const dp = bundle.dp;
    const hiD = lang === "hi";
    $("dailyPanchangaBlock").innerHTML =
      `<table class="kv-table"><tbody>
      <tr><td>${hiD ? "वार (दिन)" : "Weekday (Vara)"}</td><td>${esc(dp.vara)}</td></tr>
      <tr><td>${hiD ? "सूर्योदय / सूर्यास्त" : "Sunrise / Sunset"}</td><td>${dp.sunrise} / ${dp.sunset}</td></tr>
      <tr><td>${hiD ? "तिथि (सूर्योदय पर)" : "Tithi (at sunrise)"}</td><td>${esc(dp.tithi)}</td></tr>
      <tr><td>${hiD ? "नक्षत्र (चंद्र, सूर्योदय पर)" : "Nakshatra (Moon, at sunrise)"}</td><td>${nakName(dp.nakshatra.index)} · ${hiD ? "पाद" : "Pada"} ${dp.nakshatra.pada}</td></tr>
      <tr><td>${hiD ? "योग" : "Yoga"}</td><td>${esc(dp.yoga)}</td></tr>
      <tr><td>${hiD ? "करण" : "Karana"}</td><td>${esc(dp.karana)}</td></tr>
      <tr><td>${hiD ? "चंद्र राशि" : "Moon sign"}</td><td>${signName(SIGNS_SAFE(dp.moonSign))}</td></tr>
      <tr><td>${hiD ? "राहु काल" : "Rahu Kaal"}</td><td>${esc(dp.rahuKaal)}</td></tr>
      <tr><td>${hiD ? "अभिजित मुहूर्त" : "Abhijit Muhurta"}</td><td>${bundle.abhijit && !bundle.abhijit.polar ? `${fmtHours(bundle.abhijit.start)} – ${fmtHours(bundle.abhijit.end)}` : "—"}</td></tr>
      </tbody></table>
      <p class="note-text">${hiD ? "पंचांग के मान सूर्योदय पर लिए जाते हैं — यही शास्त्रीय परिपाटी है। (ऊपर की जन्म कुंडली में पंचांग ठीक जन्म क्षण का है।) अभिजित मुहूर्त दिन के 15 मुहूर्तों में से 8वाँ है — एक मुहूर्त = दिन की लंबाई ÷ 15 — इसलिए यह ठीक स्थानीय मध्याह्न पर केंद्रित होता है।" : "Panchanga values are taken at sunrise, the classical convention. (The birth chart above shows the Panchanga at the exact birth moment.) Abhijit Muhurta is the 8th of the day's 15 muhurtas — one muhurta = day-length ÷ 15 — so it is centred exactly on local midday."}</p>`;
    const gc = bundle.gc;
    $("gocharTable").innerHTML = `<thead><tr><th>${hiD ? "ग्रह" : "Graha"}</th><th>${hiD ? "राशि" : "Sign"}</th><th>${hiD ? "अंश" : "Degree"}</th><th>${hiD ? "नक्षत्र" : "Nakshatra"}</th><th>${hiD ? "गति" : "Motion"}</th></tr></thead><tbody>` +
      gc.rows.map((r) => `<tr><td>${planetName(r.name)}</td><td>${signName(r.sign)}</td><td class="num">${fmtDMS(r.degree)}</td><td>${nakName(r.nakshatra.index)} ${r.nakshatra.pada}</td><td>${r.retrograde ? (hiD ? "वक्री" : "Retrograde") : (hiD ? "मार्गी" : "Direct")}</td></tr>`).join("") + `</tbody>`;
    $("gocharTheme").textContent = (lang === "hi" ? MOON_TRANSIT_THEMES_HI : MOON_TRANSIT_THEMES)[gc.moonSign];
    renderDailyPersonal(gc, dp);
    const rf = bundle.rf;
    $("rashifalGrid").innerHTML = rf.rows.map((r) => `<div class="rf-card"><b>${signName(SIGNS_SAFE(r.sign))}</b>${esc(r.text.replace(/^For .*? Moon sign: /, ""))}</div>`).join("");
    renderDailyPlus(bundle, place, y, mo, d, dp);
    renderFestivals(place);
    if (rfKind !== "daily") renderPeriodRashifal(place);
    status.textContent = "";
  } catch (err) {
    status.textContent = `Daily section failed: ${err.message}`;
  }
}
// ---------- daily plus (Stage A: Hora/Choghadiya/Trikalam, Bala,
// Bhadra, Panchaka, Muhurta Shuddhi, monthly table, Sankranti) ----------
let lastDailyCtx = null;
// Batch 3: the three "now" cards (Hora / Choghadiya / Rahu Kaal) are
// painted by paintNowCards() from the last COMPUTE_DAILY bundle — no
// new computation, just the clock moving over the bundle's segments.
// The Choghadiya and Hora cards carry a LIVE remaining-time bar;
// a 60-second timer repaints the cards so the bar and the "time
// left" text stay honest while the page sits open.
function paintNowCards() {
  const bundle = lastDaily, ctx = lastDailyCtx;
  if (!bundle || !ctx) return;
  const { place, y, mo, d } = ctx;
  const t = bundle.timings;
  const hi = lang === "hi";
  const nowLocal = new Date(Date.now() + place.tzOffsetMinutes * 60000);
  const isToday = nowLocal.getUTCFullYear() === y && nowLocal.getUTCMonth() + 1 === mo && nowLocal.getUTCDate() === d;
  const nowH = nowLocal.getUTCHours() + nowLocal.getUTCMinutes() / 60 + nowLocal.getUTCSeconds() / 3600;
  const segAt = (segs, h) => segs.find((s) => h >= s.start && h < s.end) || null;
  if (t.polar) {
    const note = `<p class="note-text">${hi ? "इस तिथि को इस अक्षांश पर न सूर्योदय है न सूर्यास्त (ध्रुवीय दिन/रात) — इस दिन के लिए होरा, चौघड़िया और राहु काल अपरिभाषित हैं। नीचे के पंचांग, गोचर और बल/भद्रा/पंचक जांचें फिर भी लागू हैं।" : "No sunrise or sunset on this date at this latitude (polar day/night) — Hora, Choghadiya and Rahu Kaal are undefined for this day. Panchanga, transits and the Bala/Bhadra/Panchaka checks below still apply."}</p>`;
    $("dailyHoraNow").innerHTML = note; $("dailyChogNow").innerHTML = note; $("dailyRahuCard").innerHTML = note;
    return;
  }
  const adjH = nowH < t.sunrise ? nowH + 24 : nowH;
  const horaNow = isToday ? segAt(t.hora, adjH) : null;
  const chogNow = isToday ? segAt(t.choghadiya, adjH) : null;
  const bar = (seg) => {
    const pct = Math.max(0, Math.min(100, ((adjH - seg.start) / (seg.end - seg.start)) * 100));
    const leftMin = Math.max(0, Math.round((seg.end - adjH) * 60));
    const leftTxt = leftMin >= 60 ? `${Math.floor(leftMin / 60)}h ${String(leftMin % 60).padStart(2, "0")}m` : `${leftMin} min`;
    return `<div class="nowbar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(pct)}"><i style="width:${pct.toFixed(1)}%"></i></div>` +
      `<p class="note-text">${hi ? `${leftTxt} शेष · समाप्ति ${fmtHours(seg.end)}` : `${leftTxt} left · ends ${fmtHours(seg.end)}`}</p>`;
  };
  $("dailyHoraNow").innerHTML = horaNow
    ? `<p><strong>${esc(horaNow.lordName)} ${hi ? "होरा" : "Hora"}</strong> · ${fmtHours(horaNow.start)}–${fmtHours(horaNow.end)}${horaNow.good ? (hi ? " · शुभ स्वामी" : " · benefic lord") : ""}</p>${bar(horaNow)}`
    : `<p class="note-text">${isToday ? "—" : (hi ? "वर्तमान होरा देखने के लिए आज की तिथि चुनें।" : "Pick today's date to see the current hora.")} ${hi ? `दिन की पहली होरा: ${esc(t.hora[0].lordName)}, ${fmtHours(t.sunrise)} से।` : `Day's first hora: ${esc(t.hora[0].lordName)} from ${fmtHours(t.sunrise)}.`}</p>`;
  $("dailyChogNow").innerHTML = chogNow
    ? `<p><strong>${esc(chogNow.name)}</strong> · ${fmtHours(chogNow.start)}–${fmtHours(chogNow.end)} · ${chogNow.good ? (hi ? "शुभ" : "favourable") : (hi ? "नए आरंभ के लिए वर्जित" : "avoid for new starts")}</p>${bar(chogNow)}`
    : `<p class="note-text">${isToday ? "—" : (hi ? "वर्तमान चौघड़िया देखने के लिए आज की तिथि चुनें।" : "Pick today's date to see the current choghadiya.")} ${hi ? `दिन ${esc(t.choghadiya[0].name)} से ${fmtHours(t.sunrise)} पर आरंभ होता है।` : `Day starts with ${esc(t.choghadiya[0].name)} at ${fmtHours(t.sunrise)}.`}</p>`;
  const rk = t.trikalam.rahu;
  const inRk = isToday && nowH >= rk.start && nowH < rk.end;
  $("dailyRahuCard").innerHTML = `<p><strong>${fmtHours(rk.start)}–${fmtHours(rk.end)}</strong>${inRk ? ` · <strong>${hi ? "अभी चल रहा है" : "running now"}</strong>` : ""}</p><p class="note-text">${hi ? `परंपरागत रूप से नए कार्यों के आरंभ के लिए वर्जित। यमगण्ड ${fmtHours(t.trikalam.yamaganda.start)}–${fmtHours(t.trikalam.yamaganda.end)} · गुलिक ${fmtHours(t.trikalam.gulika.start)}–${fmtHours(t.trikalam.gulika.end)}` : `Traditionally avoided for starting new ventures. Yamaganda ${fmtHours(t.trikalam.yamaganda.start)}–${fmtHours(t.trikalam.yamaganda.end)} · Gulika ${fmtHours(t.trikalam.gulika.start)}–${fmtHours(t.trikalam.gulika.end)}`}</p>`;
}
setInterval(() => { if (lastDailyCtx) paintNowCards(); }, 60000);

// ---------- Phase B: festival calendar, period rashifal, baby names ----------
const MONTHS_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const MONTHS_HI = ["जनवरी", "फ़रवरी", "मार्च", "अप्रैल", "मई", "जून", "जुलाई", "अगस्त", "सितंबर", "अक्टूबर", "नवंबर", "दिसंबर"];
let festState = { yearOffset: 0, month: null, data: null, placeKey: "" };

async function renderFestivals(place) {
  const year = new Date().getFullYear() + festState.yearOffset;
  const key = `${place.lat},${place.lon},${place.tzOffsetMinutes}|${year}`;
  if (festState.placeKey !== key) {
    festState.placeKey = key;
    festState.data = await ephem.call("COMPUTE_FESTIVALS", { place, year });
    const sel = $("festMonthSel");
    sel.innerHTML = MONTHS_EN.map((m, i) => `<option value="${i}">${lang === "hi" ? MONTHS_HI[i] : m}</option>`).join("");
    if (festState.month == null) festState.month = festState.yearOffset === 0 ? new Date().getMonth() : 0;
    sel.value = String(festState.month);
    $("festMath").innerHTML = lang === "hi"
      ? `<p>हर तिथि इसी साइट के पंचांग इंजन से गिनी गई है: सूर्योदय की तिथि, और हर त्योहार के लिए उसका निर्णय-क्षण (संध्या, मध्याह्न, मध्यरात्रि, अपराह्ण)। अमांत मास-नामकरण: मास उस संक्रांति से नाम पाता है जो उसमें पड़ती है; बिना संक्रांति वाला मास अधिक मास होता है। एकादशी अरोणोदय या सूर्योदय पर देखी जाती है। जहाँ परम्पराएँ भिन्न हैं, अंतर नोट में लिखा है।</p>`
      : `<p>Every date is computed by this site's own panchanga engine: the tithi at sunrise and, for each named festival, at its classical deciding moment (sunset, midday, midnight, afternoon). Amanta month naming: a lunar month takes the name of the solar ingress (sankranti) inside it; a month with no ingress is Adhika Maas. Ekadashi is read at arunodaya (pre-dawn) or sunrise. Where traditions differ, the difference is printed in the entry's note rather than hidden.</p>`;
  }
  paintFestivals();
}

function paintFestivals() {
  const data = festState.data;
  if (!data) return;
  const hi = lang === "hi";
  const month = festState.month ?? 0;
  const prefix = `${data.year}-${String(month + 1).padStart(2, "0")}`;
  const byDay = new Map();
  for (const e of data.entries) {
    if (!e.dateISO.startsWith(prefix)) continue;
    const d = Number(e.dateISO.slice(8, 10));
    if (!byDay.has(d)) byDay.set(d, []);
    byDay.get(d).push(e);
  }
  const firstDow = new Date(Date.UTC(data.year, month, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(data.year, month + 1, 0)).getUTCDate();
  let cells = "";
  for (let i = 0; i < firstDow; i++) cells += `<div class="fest-cell fest-empty"></div>`;
  for (let d = 1; d <= daysInMonth; d++) {
    const es = byDay.get(d) || [];
    const major = es.some((e) => e.kind === "festival");
    cells += `<div class="fest-cell${major ? " fest-major" : ""}${es.length ? " fest-has" : ""}"><span class="fest-day">${d}</span>${es.slice(0, 2).map((e) => `<span class="fest-tag">${esc(e.name)}</span>`).join("")}${es.length > 2 ? `<span class="fest-tag">+${es.length - 2}</span>` : ""}</div>`;
  }
  $("festGrid").innerHTML = cells;
  const list = [...byDay.entries()].sort((a, b) => a[0] - b[0]);
  $("festList").innerHTML = list.length ? list.map(([d, es]) => es.map((e) => `
    <div class="fest-entry">
      <p><strong>${d} ${hi ? MONTHS_HI[month] : MONTHS_EN[month]} ${data.year}</strong> — <strong>${esc(e.name)}</strong>${e.tithiLabel ? ` · ${esc(e.tithiLabel)}` : ""}</p>
      <p class="note-text">${hi ? "नियम" : "Rule"}: ${esc(e.rule)}</p>
      ${e.note ? `<p class="note-text">${esc(e.note)}</p>` : ""}
      ${e.katha ? `<p class="note-text">${esc(e.katha)}</p>` : ""}
    </div>`).join("")).join("") : `<p class="note-text">${hi ? "इस महीने कोई प्रविष्टि नहीं।" : "No entries this month."}</p>`;
}

let rfKind = "daily";
async function renderPeriodRashifal(place) {
  const box = $("rashifalPeriod");
  if (!box || rfKind === "daily") return;
  const { y, mo, d } = lastDailyCtx || (() => { const n = new Date(); return { y: n.getFullYear(), mo: n.getMonth() + 1, d: n.getDate() }; })();
  const hi = lang === "hi";
  box.innerHTML = `<p class="note-text">${hi ? "गोचर गणना हो रही है…" : "Computing transits…"}</p>`;
  const data = await ephem.call("COMPUTE_RASHIFAL", { kind: rfKind, anchor: { y, m: mo, d }, tzOffsetMinutes: place.tzOffsetMinutes });
  const ord = (h) => (hi ? `${h}वाँ भाव` : `${ordinal(h)} house`);
  box.innerHTML = `<p class="note-text"><strong>${esc(data.label)}</strong> · ${data.startISO} – ${data.endISO} · ${hi ? "इस अवधि में प्रवेश" : "ingresses in period"}: ${data.ingressCount}</p><div class="rashifal-grid">` +
    data.rows.map((r) => {
      const f = r.facts;
      const lines = [
        ...f.slow.map((g) => `${hi ? (PLANETS_HI[g.planet] || g.planet) : g.planet}: ${signName(SIGNS.indexOf(g.signName))} — ${ord(g.house)}`),
        `${hi ? "सूर्य" : "Sun"}: ${ord(f.sunHouse)}`,
        ...f.ingresses.map((g) => `${hi ? (PLANETS_HI[g.planet] || g.planet) : g.planet} → ${signName(g.toSign)} (${ord(g.house)}) · ${g.dateISO}`),
        ...(f.moonHouses && f.moonHouses.length ? [`${hi ? "चंद्र भाव" : "Moon houses"}: ${f.moonHouses.join(", ")}`] : []),
        ...(f.moonIngressCount ? [`${hi ? "महीने में चंद्र प्रवेश" : "Moon sign changes this month"}: ${f.moonIngressCount}`] : []),
      ];
      return `<div class="card rashifal-card"><h4>${signName(SIGNS.indexOf(r.sign))}</h4><p class="note-text">${lines.map(esc).join("<br>")}</p><p>${esc(r.text)}</p></div>`;
    }).join("") + `</div>`;
}

const RF_BTNS = { daily: "rfBtnDaily", weekly: "rfBtnWeekly", monthly: "rfBtnMonthly", yearly: "rfBtnYearly" };
for (const [kind, id] of Object.entries(RF_BTNS)) {
  $(id)?.addEventListener("click", () => {
    rfKind = kind;
    for (const [k2, id2] of Object.entries(RF_BTNS)) $(id2)?.setAttribute("aria-pressed", String(k2 === kind));
    $("rashifalGrid").style.display = kind === "daily" ? "" : "none";
    $("rashifalPeriod").style.display = kind === "daily" ? "none" : "";
    if (kind !== "daily" && lastDailyCtx) renderPeriodRashifal(lastDailyCtx.place);
  });
}
$("festYearBtn0")?.addEventListener("click", () => { festState.yearOffset = 0; festState.month = null; festState.placeKey = ""; $("festYearBtn0").setAttribute("aria-pressed", "true"); $("festYearBtn1").setAttribute("aria-pressed", "false"); if (lastDailyCtx) renderFestivals(lastDailyCtx.place); });
$("festYearBtn1")?.addEventListener("click", () => { festState.yearOffset = 1; festState.month = null; festState.placeKey = ""; $("festYearBtn0").setAttribute("aria-pressed", "false"); $("festYearBtn1").setAttribute("aria-pressed", "true"); if (lastDailyCtx) renderFestivals(lastDailyCtx.place); });
$("festMonthSel")?.addEventListener("change", (e) => { festState.month = Number(e.target.value); paintFestivals(); });

function paintNamesControls() {
  const hi = lang === "hi";
  const sylSel = $("nameSylSel");
  const keepSyl = sylSel.value;
  sylSel.innerHTML = `<option value="">${hi ? "सभी अक्षर" : "All syllables"}</option>` + NAKSHATRAS.map((nk, i) =>
    `<optgroup label="${esc(hi ? NAKSHATRAS_HI[i] : nk)}">${PADA_SYLLABLES[i].map((s, p) => `<option value="${esc(s)}">${esc(s)} — ${esc(hi ? NAKSHATRAS_HI[i] : nk)} ${hi ? "पाद" : "pada"} ${p + 1}</option>`).join("")}</optgroup>`).join("");
  sylSel.value = keepSyl;
  const gSel = $("nameGenderSel");
  const keepG = gSel.value;
  gSel.innerHTML = `<option value="">${hi ? "सभी" : "All"}</option><option value="m">${hi ? "लड़का" : "Boy"}</option><option value="f">${hi ? "लड़की" : "Girl"}</option><option value="u">${hi ? "कोई भी" : "Either"}</option>`;
  gSel.value = keepG;
  $("nameSearch").placeholder = hi ? "नाम खोजें…" : "Search a name…";
  $("namesSource").textContent = NAMES_SOURCE_NOTE;
}
function paintNames() {
  const hi = lang === "hi";
  const q = $("nameSearch").value.trim().toLowerCase();
  const syl = $("nameSylSel").value;
  const g = $("nameGenderSel").value;
  const rows = BABY_NAMES.filter((e) => (!q || e.n.toLowerCase().includes(q)) && (!syl || e.syl === syl) && (!g || e.g === g));
  $("namesResults").innerHTML = rows.length
    ? `<p class="note-text">${rows.length} ${hi ? "नाम" : "names"}</p><div class="table-scroll"><table class="kv-table"><thead><tr><th>${hi ? "नाम" : "Name"}</th><th>${hi ? "अर्थ" : "Meaning"}</th><th>${hi ? "मूल" : "Origin"}</th><th>${hi ? "अक्षर" : "Syllable"}</th><th></th></tr></thead><tbody>` +
      rows.map((e) => `<tr><td><strong>${esc(e.n)}</strong></td><td>${esc(e.meaning)}</td><td>${esc(e.lang)}</td><td>${esc(e.syl)}</td><td>${e.g === "m" ? (hi ? "लड़का" : "Boy") : e.g === "f" ? (hi ? "लड़की" : "Girl") : (hi ? "कोई भी" : "Either")}</td></tr>`).join("") +
      `</tbody></table></div>`
    : `<p class="note-text">${hi ? "इस अक्षर के लिए अभी संग्रह में कोई नाम नहीं है — संग्रह सत्यापित नामों से ही बढ़ता है।" : "No name in the starter collection for this selection yet — the collection grows by verified additions only."}</p>`;
}
paintNamesControls();
paintNames();
$("nameSearch")?.addEventListener("input", paintNames);
$("nameSylSel")?.addEventListener("change", paintNames);
$("nameGenderSel")?.addEventListener("change", paintNames);
$("langToggle")?.addEventListener("click", () => {
  paintNamesControls(); paintNames();
  if (festState.data) { festState.placeKey = ""; if (lastDailyCtx) renderFestivals(lastDailyCtx.place); }
  if (rfKind !== "daily" && lastDailyCtx) renderPeriodRashifal(lastDailyCtx.place);
});

function renderDailyPlus(bundle, place, y, mo, d, dp) {
  const hi = lang === "hi";
  lastDailyCtx = { place, y, mo, d };
  const t = bundle.timings;
  const bwHours = bundle.bhadra;
  // "Now" at the selected place, only meaningful for today's date there.
  const nowUtcH = Date.now() / 3600000;
  const nowLocal = new Date((nowUtcH * 3600 + place.tzOffsetMinutes * 60) * 1000);
  const isToday = nowLocal.getUTCFullYear() === y && nowLocal.getUTCMonth() + 1 === mo && nowLocal.getUTCDate() === d;
  const nowH = nowLocal.getUTCHours() + nowLocal.getUTCMinutes() / 60;
  const segAt = (segs, h) => segs.find((s) => h >= s.start && h < s.end) || null;
  paintNowCards();
  fillScanActivities();

  if (t.polar) {
    $("horaTable").innerHTML = ""; $("choghadiyaTable").innerHTML = ""; $("trikalamBlock").innerHTML = "";
    $("shuddhiBlock").innerHTML = `<p class="note-text">${hi ? "मुहूर्त शुद्धि के लिए सूर्योदय-आधारित खंड चाहिए, जो ध्रुवीय दिन/रात वाली तिथि पर नहीं होते।" : "Muhurta Shuddhi needs sunrise-based segments, which do not exist on a polar day/night date."}</p>`;
  } else {
    const horaNow = isToday ? segAt(t.hora, nowH < t.sunrise ? nowH + 24 : nowH) : null;
    const chogNow = isToday ? segAt(t.choghadiya, nowH < t.sunrise ? nowH + 24 : nowH) : null;
    const rk = t.trikalam.rahu;

    let hh = `<thead><tr><th>${hi ? "होरा" : "Hora"}</th><th>${hi ? "स्वामी" : "Lord"}</th><th>${hi ? "आरंभ" : "Start"}</th><th>${hi ? "समाप्ति" : "End"}</th><th></th></tr></thead><tbody>`;
    t.hora.forEach((s, i) => { hh += `<tr${horaNow === s ? ' class="row-now"' : ""}><td>${i + 1}${s.night ? (hi ? " (रात्रि)" : " (night)") : ""}</td><td>${esc(s.lordName)}</td><td class="num">${fmtHours(s.start)}</td><td class="num">${fmtHours(s.end)}</td><td>${s.good ? (hi ? "शुभ" : "benefic") : ""}</td></tr>`; });
    $("horaTable").innerHTML = hh + "</tbody>";
    let ch = `<thead><tr><th>${hi ? "चौघड़िया" : "Choghadiya"}</th><th>${hi ? "प्रकार" : "Type"}</th><th>${hi ? "आरंभ" : "Start"}</th><th>${hi ? "समाप्ति" : "End"}</th><th></th></tr></thead><tbody>`;
    t.choghadiya.forEach((s, i) => { ch += `<tr${chogNow === s ? ' class="row-now"' : ""}><td>${i + 1}${s.night ? (hi ? " (रात्रि)" : " (night)") : ""}</td><td>${esc(s.name)}</td><td class="num">${fmtHours(s.start)}</td><td class="num">${fmtHours(s.end)}</td><td>${s.good ? (hi ? "शुभ" : "favourable") : (hi ? "वर्जित" : "avoid")}</td></tr>`; });
    $("choghadiyaTable").innerHTML = ch + "</tbody>";
    $("trikalamBlock").innerHTML = `<p class="note-text">${hi ? `आज के त्रिकाल — राहु काल <strong>${fmtHours(rk.start)}–${fmtHours(rk.end)}</strong> · यमगण्ड <strong>${fmtHours(t.trikalam.yamaganda.start)}–${fmtHours(t.trikalam.yamaganda.end)}</strong> · गुलिक काल <strong>${fmtHours(t.trikalam.gulika.start)}–${fmtHours(t.trikalam.gulika.end)}</strong>। प्रत्येक दिन की लंबाई का 1/8 होता है।` : `Trikalam today — Rahu Kaal <strong>${fmtHours(rk.start)}–${fmtHours(rk.end)}</strong> · Yamaganda <strong>${fmtHours(t.trikalam.yamaganda.start)}–${fmtHours(t.trikalam.yamaganda.end)}</strong> · Gulika Kaal <strong>${fmtHours(t.trikalam.gulika.start)}–${fmtHours(t.trikalam.gulika.end)}</strong>. Each lasts 1/8 of the day length.`}</p>`;
  }

  // Tara / Chandra Bala from the profile (or manual) birth star + sign.
  const birthNak = parseInt($("tbBirthNak").value || "0", 10);
  const birthSign = parseInt($("tbBirthSign").value || "0", 10);
  const tb = taraBala(birthNak, dp.nakshatra.index);
  $("taraBlock").innerHTML = `<div class="panel-head"><h3>${hi ? "तारा बल" : "Tara Bala"}</h3></div>
    <p>${hi ? `आपके जन्म नक्षत्र <strong>${nakName(birthNak)}</strong> से आज के <strong>${nakName(dp.nakshatra.index)}</strong> तक: गिनती ${tb.count} → <strong>${esc(tb.name)}</strong> (${esc(tb.quality)}) — आज ${tb.good ? "शुभ" : "शुभ नहीं"}।` : `From your birth star <strong>${nakName(birthNak)}</strong> to today's <strong>${nakName(dp.nakshatra.index)}</strong>: count ${tb.count} → <strong>${esc(tb.name)}</strong> (${esc(tb.quality)}) — ${tb.good ? "favourable" : "not favourable"} today.`}</p>`;
  const cb = chandraBala(birthSign, dp.moonSign);
  $("chandraBlock").innerHTML = `<div class="panel-head"><h3>${hi ? "चंद्र बल" : "Chandra Bala"}</h3></div>
    <p>${hi ? `गोचर चंद्र आपकी जन्म चंद्र राशि (${signName(birthSign)}) से <strong>${cb.house}वें</strong> भाव में है — आज ${cb.favourable ? "शुभ (भाव 1, 3, 6, 7, 10, 11)" : "शुभ समूह (1, 3, 6, 7, 10, 11) में नहीं"}।` : `Transit Moon is in the <strong>${cb.house}${["st", "nd", "rd"][cb.house - 1] || "th"}</strong> house from your birth Moon sign (${signName(birthSign)}) — ${cb.favourable ? "favourable (houses 1, 3, 6, 7, 10, 11)" : "not in the favourable set (1, 3, 6, 7, 10, 11)"} today.`}</p>`;

  // Bhadra
  $("bhadraBlock").innerHTML = `<div class="panel-head"><h3>${hi ? "भद्रा (विष्टि करण)" : "Bhadra (Vishti Karana)"}</h3></div>` +
    (bwHours.length
      ? bwHours.map((w) => `<p><strong>${fmtHours(w.start)}</strong> (${esc(w.startDate)}) → <strong>${fmtHours(w.end)}</strong> (${esc(w.endDate)}) — ${hi ? "परंपरागत रूप से शुभ आरंभों के लिए वर्जित।" : "traditionally avoided for auspicious starts."}</p>`).join("")
      : `<p>${hi ? "इस तिथि को कोई भद्रा (विष्टि) अवधि नहीं है।" : "No Bhadra (Vishti) period on this date."}</p>`);

  // Panchaka period
  const pk = bundle.panchaka;
  $("panchakaBlock").innerHTML = `<div class="panel-head"><h3>${hi ? "पंचक" : "Panchaka"}</h3></div>` +
    (pk.active
      ? `<p>${hi ? `<strong>पंचक चल रहा है</strong> (चंद्र कुम्भ–मीन में)। आरंभ ${esc(pk.start.dateISO)} ${fmtHours(pk.start.hours)} · समाप्ति ${esc(pk.end.dateISO)} ${fmtHours(pk.end.hours)}।` : `<strong>Panchaka is running</strong> (Moon in Aquarius–Pisces). Started ${esc(pk.start.dateISO)} ${fmtHours(pk.start.hours)} · ends ${esc(pk.end.dateISO)} ${fmtHours(pk.end.hours)}.`}</p>`
      : `<p>${hi ? `पंचक नहीं चल रहा। अगली अवधि: ${esc(pk.start.dateISO)} ${fmtHours(pk.start.hours)} → ${esc(pk.end.dateISO)} ${fmtHours(pk.end.hours)}।` : `Not in Panchaka. Next period: ${esc(pk.start.dateISO)} ${fmtHours(pk.start.hours)} → ${esc(pk.end.dateISO)} ${fmtHours(pk.end.hours)}.`}</p>`);

  // Panchaka Rahitha windows
  const pr = bundle.rahitha;
  if (pr.polar) {
    $("rahithaBlock").innerHTML = `<div class="panel-head"><h3>${hi ? "पंचक रहित (उदय-राशि अवधियाँ)" : "Panchaka Rahitha (rising-sign windows)"}</h3></div><p class="note-text">${hi ? "सूर्योदय चाहिए — इस ध्रुवीय तिथि पर अपरिभाषित।" : "Needs a sunrise — undefined on this polar date."}</p>`;
  } else {
    let rh = `<div class="panel-head"><h3>${hi ? "पंचक रहित (उदय-राशि अवधियाँ)" : "Panchaka Rahitha (rising-sign windows)"}</h3></div><div class="table-scroll"><table class="kv-table"><thead><tr><th>${hi ? "लग्न" : "Lagna"}</th><th>${hi ? "आरंभ" : "Start"}</th><th>${hi ? "समाप्ति" : "End"}</th><th>${hi ? "शेष" : "Remainder"}</th></tr></thead><tbody>`;
    for (const w of pr.windows) {
      rh += `<tr><td>${signName(w.sign)}</td><td class="num">${fmtHours(w.start)}</td><td class="num">${fmtHours(w.end)}</td><td>${w.bad ? `<strong>${w.remainder} — ${esc(w.bad)} ${hi ? "पंचक" : "Panchaka"}</strong>` : `${w.remainder} — ${hi ? "रहित (स्पष्ट)" : "rahitha (clear)"}`}</td></tr>`;
    }
    $("rahithaBlock").innerHTML = rh + "</tbody></table></div>";
  }

  // Muhurta Shuddhi (Addition: classical filters over today's segments)
  if (!t.polar) {
    const overlaps = (a, b, c, d2) => a < d2 && c < b;
    const clean = (c) => c.good && !overlaps(c.start, c.end, t.trikalam.rahu.start, t.trikalam.rahu.end) && !bwHours.some((w) => overlaps(c.start, c.end, w.start, w.end));
    const daySegs = t.choghadiya.filter((c) => !c.night);
    const winList = (segs) => segs.length ? segs.slice(0, 4).map((c) => `${esc(c.name)} ${fmtHours(c.start)}–${fmtHours(c.end)}`).join(" · ") : (hi ? "आज कोई योग्य अवधि नहीं" : "No qualifying window today");
    const travel = daySegs.filter(clean);
    const business = daySegs.filter((c) => clean(c) && ["Labha", "Amrit", "Shubha"].includes(c.name));
    const griha = daySegs.filter(clean);
    $("shuddhiBlock").innerHTML = hi ? `
      <div class="grid-3">
        <div><h4>यात्रा आरंभ</h4><p class="note-text">फ़िल्टर: शुभ चौघड़िया, राहु काल और भद्रा से बाहर${tb.good ? "; तारा बल शुभ ✓" : "; तारा बल आज शुभ नहीं — अतिरिक्त सावधानी"}${pk.active ? "; पंचक चल रहा है — शास्त्रीय ग्रंथ लंबी यात्राएँ संभव हो तो टालने की सलाह देते हैं" : ""}।</p><p>${winList(travel)}</p></div>
        <div><h4>व्यापार / नया कार्य आरंभ</h4><p class="note-text">फ़िल्टर: लाभ, अमृत या शुभ चौघड़िया, राहु काल और भद्रा से बाहर।</p><p>${winList(business)}</p></div>
        <div><h4>गृह प्रवेश</h4><p class="note-text">फ़िल्टर: शुभ चौघड़िया, राहु काल और भद्रा से बाहर${cb.favourable ? "; चंद्र बल शुभ ✓" : "; चंद्र बल आज शुभ नहीं"}${pk.active ? "; पंचक चल रहा है — परंपरागत रूप से गृह प्रवेश के लिए वर्जित" : ""}।</p><p>${winList(griha)}</p></div>
      </div>` : `
      <div class="grid-3">
        <div><h4>Travel start</h4><p class="note-text">Filter: favourable Choghadiya, outside Rahu Kaal and Bhadra${tb.good ? "; Tara Bala favourable ✓" : "; Tara Bala not favourable today — extra caution"}${pk.active ? "; Panchaka running — classical texts advise postponing long journeys where possible" : ""}.</p><p>${winList(travel)}</p></div>
        <div><h4>Business / venture start</h4><p class="note-text">Filter: Labha, Amrit or Shubha Choghadiya, outside Rahu Kaal and Bhadra.</p><p>${winList(business)}</p></div>
        <div><h4>Griha Pravesh</h4><p class="note-text">Filter: favourable Choghadiya, outside Rahu Kaal and Bhadra${cb.favourable ? "; Chandra Bala favourable ✓" : "; Chandra Bala not favourable today"}${pk.active ? "; Panchaka running — traditionally avoided for house entry" : ""}.</p><p>${winList(griha)}</p></div>
      </div>`;
  }

  renderMonthlySankranti(bundle.monthly, bundle.sankranti, y, mo, bundle);
}

function renderMonthlySankranti(rows, cal, y, mo, eclBundle) {
  const hi = lang === "hi";
  let mt = `<thead><tr><th>${hi ? "दिन" : "Day"}</th><th>${hi ? "सूर्योदय" : "Sunrise"}</th><th>${hi ? "सूर्यास्त" : "Sunset"}</th><th>${hi ? "चंद्रोदय" : "Moonrise"}</th><th>${hi ? "चंद्रास्त" : "Moonset"}</th></tr></thead><tbody>`;
  for (const r of rows) {
    mt += `<tr><td>${r.day}</td><td class="num">${fmtHours(r.sunrise)}</td><td class="num">${fmtHours(r.sunset)}</td><td class="num">${fmtHours(r.moonrise)}</td><td class="num">${fmtHours(r.moonset)}</td></tr>`;
  }
  $("monthTable").innerHTML = mt + "</tbody>";
  $("monthInput").value = `${y}-${pad2(mo)}`;
  $("sankrantiYear").textContent = String(y);
  $("sankrantiHead").hidden = false; // heading only appears once a real year fills it
  let st = `<thead><tr><th>${hi ? "प्रवेश राशि" : "Ingress into"}</th><th>${hi ? "तिथि" : "Date"}</th><th>${hi ? "समय (स्थानीय)" : "Time (local)"}</th></tr></thead><tbody>`;
  for (const c of cal) st += `<tr><td>${signName(c.sign)}</td><td>${esc(c.dateISO)}</td><td class="num">${fmtHours(c.hours)}</td></tr>`;
  $("sankrantiTable").innerHTML = st + "</tbody>";
  renderGrahanPrasna(eclBundle);
}

function renderGrahanPrasna(bundle) {
  // Batch 1: eclipse rows arrive preformatted from the COMPUTE_DAILY
  // job (same local-time strings the page produced before), and the
  // Prasna chart of the moment travels in the same bundle.
  if (!bundle) return;
  const hi = lang === "hi";
  let gt = `<div class="table-scroll"><table class="kv-table"><thead><tr><th></th><th>${hi ? "प्रकार" : "Type"}</th><th>${hi ? "चरम (स्थानीय)" : "Maximum (local)"}</th></tr></thead><tbody>`;
  for (const e of bundle.eclipses) gt += `<tr><td>${e.kind}</td><td>${e.type}${e.kind === "Solar" && e.central ? (hi ? " · केंद्रीय" : " · central") : ""}</td><td class="num">${esc(e.local)}</td></tr>`;
  $("grahanBlock").innerHTML = gt + "</tbody></table></div>";
  const pc = bundle.prasnaChart;
  const now = new Date();
  $("prasnaBlock").innerHTML = (hi
    ? `<p class="note-text"><strong>केवल कुंडली — कोई स्वतः निर्णय नहीं दिया जाता।</strong> प्रश्न (होरेरी) व्याख्या मानव ज्योतिषी के विवेक का विषय है; यह साइट दैनिक स्थान पर उस क्षण की ठीक कुंडली दिखाती है, इससे अधिक कुछ नहीं।</p>`
    : `<p class="note-text"><strong>Chart only — no automatic judgement is given.</strong> Prasna (horary) interpretation is a judgement call for a human astrologer; this site shows the exact chart of the moment at the daily location and nothing more.</p>`)
    + renderChartSvg(state.style, occupantsFor(pc, "D1"))
    + `<p class="muted">${hi ? "लग्न" : "Lagna"} ${signName(pc.lagna.sign)} ${fmtDMS(pc.lagna.degree)} · ${hi ? "चंद्र" : "Moon"} ${signName(pc.grahas[1].sign)} ${fmtDMS(pc.grahas[1].degree)} · ${esc(now.toLocaleString())} ${hi ? "स्थानीय" : "local"}</p>`;
}

$("dailyForm").addEventListener("submit", (e) => { e.preventDefault(); renderDaily(); });

// ---------- Batch 3: 30-day Muhurta scanner ----------
// The scan itself runs in the worker (SCAN_MUHURTA — a loop over the
// daily modules). This panel only sends the Daily form's place/date
// and the ACTIVE chart's birth Moon, and renders the filter windows
// that come back. No chart → no scan: the Moon is never invented.
const SCAN_LABELS_HI = { travel: "यात्रा", business: "व्यापार / नया कार्य", study: "अध्ययन / परीक्षा", marriage: "विवाह" };
function fillScanActivities() {
  const sel = $("scanActivity");
  if (!sel) return;
  const cur = sel.value || "travel";
  sel.innerHTML = MUHURTA_ACTIVITIES.map((a) => `<option value="${a}">${lang === "hi" ? SCAN_LABELS_HI[a] : MUHURTA_PRESETS[a].label}</option>`).join("");
  sel.value = MUHURTA_ACTIVITIES.includes(cur) ? cur : "travel";
  const math = $("scanMathText");
  if (math && !math.dataset.filled) {
    math.dataset.filled = "1";
    math.textContent = "Filter presets (exactly as coded in js/muhurta-scan.js): " +
      MUHURTA_ACTIVITIES.map((a) => `${MUHURTA_PRESETS[a].label} — ${MUHURTA_PRESETS[a].definition}`).join(" ");
  }
}
function renderScanResult(res, moon) {
  const hi = lang === "hi";
  const passing = res.days.filter((r) => r.pass);
  const head = `<p>${hi
    ? `30 दिनों में से <strong>${res.passedCount}</strong> दिन इस फ़िल्टर-समूह से गुज़रे — जन्म चंद्र: ${nakName(moon.nakshatra.index)}, ${signName(moon.sign)} राशि। ये केवल फ़िल्टर अवधियाँ हैं; कोई दिन क्रमबद्ध या “सर्वश्रेष्ठ” नहीं है।`
    : `<strong>${res.passedCount} of 30 days</strong> pass every filter in this preset — for a birth Moon in ${nakName(moon.nakshatra.index)} (${signName(moon.sign)}). These are filter windows only; no day is ranked or called best.`}</p>`;
  if (!passing.length) {
    $("scanBlock").innerHTML = head + `<p class="note-text">${hi ? "इस अवधि में कोई दिन सभी फ़िल्टरों से नहीं गुज़रा।" : "No day in this span passes all the filters."}</p>`;
    return;
  }
  const yn = (b) => b ? "✓" : "✗";
  let th = `<div class="table-scroll"><table class="kv-table"><thead><tr><th>${hi ? "तिथि" : "Date"}</th><th>${hi ? "अवधियाँ (चौघड़िया)" : "Windows (Choghadiya)"}</th><th>${hi ? "फ़िल्टर" : "Filters"}</th></tr></thead><tbody>`;
  for (const r of passing) {
    const wins = r.windows.map((w) => `${esc(w.name)} ${fmtHours(w.start)}–${fmtHours(w.end)}`).join(" · ");
    const filters = `${hi ? "तारा" : "Tara"} ${yn(r.tara.good)} (${esc(r.tara.name)}) · ${hi ? "चंद्र" : "Chandra"} ${yn(r.chandra.favourable)} (${hi ? `${r.chandra.house}वाँ भाव` : `${ordinal(r.chandra.house)} house`}) · ${hi ? "पंचक" : "Panchaka"} ${r.panchakaActive ? (hi ? "चल रहा है" : "running") : (hi ? "नहीं" : "clear")}`;
    th += `<tr><td class="num">${esc(r.dateISO)}</td><td>${wins}</td><td class="note-text">${filters}</td></tr>`;
  }
  $("scanBlock").innerHTML = head + th + "</tbody></table></div>";
}
$("scanForm")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const status = $("scanStatus");
  const hi = lang === "hi";
  if (!lastChart) {
    status.textContent = "";
    $("scanBlock").innerHTML = `<p class="note-text">${hi
      ? "पहले ऊपर कुंडली बनाएँ (या सहेजी हुई प्रोफ़ाइल खोलें) — स्कैन के लिए आपके जन्म चंद्र का नक्षत्र व राशि चाहिए, और यह उन्हें कभी गढ़ता नहीं है।"
      : "Generate a chart above first (or restore a saved profile) — the scan needs your birth Moon's nakshatra and sign, and it never invents them."}</p>`;
    return;
  }
  const moon = lastChart.grahas.find((g) => g.name === "Moon");
  const dv = $("d-date").value;
  const [y, mo, d] = dv ? dv.split("-").map(Number) : (() => { const n = new Date(); return [n.getFullYear(), n.getMonth() + 1, n.getDate()]; })();
  const place = { lat: parseFloat($("d-lat").value), lon: parseFloat($("d-lon").value), tzOffsetMinutes: offsetForForm("d", "d-tz", y, mo, d, 12, 0) };
  status.textContent = hi ? "वर्कर में 30 दिन स्कैन हो रहे हैं…" : "Scanning 30 days in the worker…";
  try {
    const res = await ephem.call("SCAN_MUHURTA", {
      place, year: y, month: mo, day: d, days: 30,
      activity: $("scanActivity").value,
      natalNakIdx: moon.nakshatra.index, natalMoonSign: moon.sign,
    });
    renderScanResult(res, moon);
    status.textContent = "";
  } catch (err) {
    status.textContent = `Scan failed: ${err.message}`;
  }
});
{ const n = new Date(); $("d-date").value = `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}-${String(n.getDate()).padStart(2, "0")}`; }

// ---------- method section (Phase 3) ----------
$("methodDetail").innerHTML = `
  <p>Your birth date, time and place are turned into a Julian Day. Planet positions come from the Swiss Ephemeris — the same ephemeris used by professional astrology software — run entirely inside your browser (the <em>swisseph-wasm</em> build). The ayanamsa (Lahiri by default; Raman, KP and True Chitra can be selected) is subtracted to get sidereal positions. Houses are whole-sign: the sign of the Lagna is the first house. Vimshottari dasha boundaries use the same method as the reference implementation (PyJHora's true-tropical-year Sun-crossing method), so dasha dates match the reference to the day.</p>
`;
$("transparencyDetail").innerHTML = `
  <p>Most kundli sites never tell you which ayanamsa, which node convention, or which engine produced your chart — yet those three choices change the answers. KundliVed prints all of them on the chart itself: the ayanamsa and its exact value, Mean or True node, the house system, and the engine name and version. If another site gives you different degrees, the built-in comparison tool above shows the difference and the likely reason.</p>
`;
$("accuracyDetail").innerHTML = `
  <p>Before this site was published, its output was compared line by line with a reference chart computed by PyJHora 5.0.6 (the "golden chart": 29 May 1996, 16:59 IST, Hisar). All planet positions agreed within 0.01°, and dasha dates matched exactly. The test pack is published with the source code, and the check is re-run on every release. Advanced features (Shadbala, Ashtakavarga, vargas, yogas) are separate mirrors of the same reference and carry their own published test results.</p>
`;
$("sandhiDetail").innerHTML = `
  <p>Signs are 30° blocks. A planet within 1° of a block edge is in <em>Sandhi</em>; the Moon near an edge is the sensitive case, because the Moon sign decides the dasha you are born into. KundliVed flags these cases and shows a sensitivity explorer: how the Lagna and Moon sign move across ±30 minutes around the entered time. A famous example is built into our own test chart: at 16:59 the Moon is at Virgo 29°59′; about a minute later it is in Libra.</p>
`;
$("privacyDetail").innerHTML = `
  <ul>
    <li><strong>Birth-moment vs sunrise Panchanga:</strong> the birth chart shows the Panchanga at the exact birth moment. Classical daily Panchanga uses sunrise; the Daily section uses sunrise, and the Advanced section shows the day's sunrise and sunset.</li>
    <li><strong>Historical timezones:</strong> when you pick a place from the list (or from web suggestions), KundliVed derives the UTC offset for your exact birth date from the place's IANA timezone in the standard tz database — daylight-saving changes and historical rules are included, for example India's wartime UTC+6:30 periods in 1941–45 and the 1942–45 changes elsewhere. Only when you type coordinates and a timezone entirely by hand does the fixed offset you selected apply; for births before modern timezone rules (roughly before 1906), even the database works from local mean time conventions, so very old births carry that much extra uncertainty — the offset used is always printed on the chart.</li>
    <li><strong>Place list:</strong> the built-in list covers major Indian cities and towns plus a few international ones; any other place can be entered by coordinates.</li>
    <li><strong>Interpretation:</strong> this site calculates charts and shows classical significations. It does not predict death or lifespan, and it does not guarantee outcomes in health, legal or money matters. No honest calculator can.</li>
    <li><strong>Visit counting:</strong> this site uses Cloudflare Web Analytics for aggregate visit counts only — no cookies, no personal data, and nothing that identifies a visitor. Your birth details are still never sent to or stored by anyone. / विज़िट गिनती: यह साइट केवल कुल विज़िट संख्या के लिए Cloudflare Web Analytics का उपयोग करती है — कोई कुकी नहीं, कोई व्यक्तिगत डेटा नहीं, और कुछ भी ऐसा नहीं जो किसी विज़िटर की पहचान करे। आपकी जन्म-जानकारी फिर भी कभी किसी को भेजी या रखी नहीं जाती।</li>
  </ul>`;
$("methodDetail").innerHTML += `
  <h3>Classical references</h3>
  <p>The rules on this site are not invented here; each section names its source in its “Show Math &amp; Source” panel. The main texts: <strong>Brihat Parashara Hora Shastra (BPHS)</strong> — chart structure, Shadbala, Ashtakavarga (Ch. 66–69), the dasha systems, Argala (Ch. 31), Sudarshana (Ch. 74), upagrahas and special lagnas (Ch. 5 &amp; 25), Neecha Bhanga (Ch. 33 tradition); <strong>Phaladeepika</strong> — gochara (transit) reading, for which the Moon is the primary reference point; <strong>Muhurta Chintamani</strong> — the Tara rule in matching and the muhurta (Shuddhi) filters; <strong>Tajika Neelakanthi</strong> — the Varshaphal annual system and its Sahams; <strong>Jaimini tradition</strong> — chara karakas, arudha padas and Chara Dasha; <strong>Samudrika Shastra</strong> — the palmistry guide (a guide to reading your own hand, not a calculation). Where a method is modern — Ebertin midpoints, the Khullar extension of KP, Lal Kitab (1939–1952), numerology, and KundliVed's own Life Weather index — the page says so on the section itself.</p>
`;
$("benchmarkDetail").innerHTML = `
  <p id="benchmarkIntro">Loading the benchmark…</p>
  <div id="benchmarkBlock"><p class="muted">Loading the benchmark table…</p></div>`;
$("licencesDetail").innerHTML = `
  <p>KundliVed's own code is open source under AGPL-3.0. The calculation engine is the Swiss Ephemeris, available under GPL-3.0; the site's source (including this engine build) is published with it, as the licence requires. Full notes: <em>docs/LICENCE-NOTES.md</em> in the repository.</p>`;

fetch("data/benchmark-results.json").then((r) => r.json()).then((b) => {
  const n = b.cases.length;
  const passed = b.cases.filter((c) => c.result === "PASS").length;
  const diffs = b.cases.map((c) => c.maxDiffDeg).sort((x, y) => x - y);
  const med = diffs[Math.floor(diffs.length / 2)];
  const max = diffs[diffs.length - 1];
  const pvr = b.cases.filter((c) => (c.source || "").startsWith("PyJHora")).length;
  $("benchmarkIntro").innerHTML =
    `The engine is locked against a benchmark of <strong>${n} golden charts</strong> — KundliVed's own edge-case sets (midnight births, births at the exact sunrise and sunset moments, eclipse dates, polar-latitude births, pre-1970 and DST-transition births, a 45-minute timezone, LMT-era offsets, the Gregorian cutover day, dates from the year 1000 to 2300) plus <strong>${pvr} chart inputs from PyJHora's own published test corpus</strong> (P.V.R. Narasimha Rao's book examples — "JHora-agreement" fixtures). Every case is compared with PyJHora 5.0.6 at a tolerance of 0.02° on the Lagna and all nine grahas, with the Moon's nakshatra and the tithi required to match exactly. <strong>Result: ${passed}/${n} pass — largest difference ${max}°, median ${med}°.</strong> ` +
    `The benchmark caught one real defect before launch — birth <em>seconds</em> were silently dropped from the Julian Day conversion (up to ~0.25° of Lagna) — fixed and re-verified (see the <a href="guides/corrections.html">corrections log</a>). An independent second check runs in CI against Skyfield reading the JPL DE440 ephemeris directly; the method and its error statistics are on the <a href="guides/accuracy.html">accuracy page</a>. Three honest notes: (1) PyJHora shares the Swiss Ephemeris core, so this benchmark proves agreement and catches porting bugs — the Skyfield/DE440 ladder is the independent-evidence rung; (2) Drik Panchang is a secondary reference whose Lagna is known to differ by about +0.17° from the Swiss/PyJHora value — a convention difference, not an error on either side; (3) on five extreme-latitude cases PyJHora's own ascendant routine errors (its Swiss houses call fails); the grahas still matched, and this site computes those Lagnas normally.`;
  $("benchmarkBlock").innerHTML = `<div class="table-scroll"><table class="kv-table"><thead><tr><th>Case</th><th>Category</th><th>Max diff (°)</th><th>Result</th><th>Source</th></tr></thead><tbody>`
    + b.cases.map((c) => `<tr><td>${esc(c.name)}</td><td>${esc(c.category)}</td><td class="num">${c.maxDiffDeg}</td><td>${esc(c.result)}${c.note ? ` — ${esc(c.note)}` : ""}</td><td>${esc((c.source || "").split("—")[0].trim())}</td></tr>`).join("") + "</tbody></table></div>";
}).catch(() => { $("benchmarkBlock").innerHTML = `<p class="muted">The benchmark table could not be loaded here; it is published in the repository at site/data/benchmark-results.json.</p>`; });

// ---------- Hindi toggle (Phase 4) ----------
const enCache = new Map();
function applyLang() {
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.dataset.i18n;
    if (!enCache.has(el)) enCache.set(el, el.innerHTML);
    if (lang === "hi" && HI[key]) el.innerHTML = HI[key];
    else if (lang === "en") el.innerHTML = enCache.get(el);
  });
  $("langToggle").textContent = lang === "hi" ? "English" : "हिंदी";
  document.documentElement.lang = lang === "hi" ? "hi" : "en";
  if (lastChart) {
    // Re-render the WHOLE result in the new language (not just the main
    // chart): every dynamic section — dashas, doshas, KP, Phase A,
    // sensitivity — repaints from the stored computation, so a toggle
    // never leaves a half-English result behind. The reader's place is
    // preserved: same result tab, same scroll position, no auto-scroll.
    const tab = currentRTab, y = window.scrollY;
    pendingResultScroll = false;
    renderAll(lastChart);
    setResultTab(tab);
    if (lastAudit) {
      const n = auditNoteText(lastAudit.result, lastAudit.configured, lang);
      const note = $("auditNote");
      note.textContent = " " + n.text;
      note.style.color = n.state === "delta" ? "var(--sindoor)" : n.state === "matched" ? "var(--emerald)" : "";
    }
    window.scrollTo(0, y);
  }
  if (lastDailyCtx) renderDaily(); // Daily repaints in the new language too
}
let themePaintHook = null;
$("langToggle").addEventListener("click", () => { lang = lang === "hi" ? "en" : "hi"; applyLang(); themePaintHook?.(); });

// ---------- theme toggle: Auto → Paper → Light → Dark (Batch 1) ----------
// Four modes via data-theme on <html>: Auto follows the device, Paper
// is the Parchment & Kumkum brand identity, Light is a clean bright
// slate, Dark is the deep observatory. The choice persists in
// localStorage ("kv-theme"); the head script in index.html applies it
// before first paint (and migrates a pre-Batch-1 stored "light" —
// which meant the parchment look — to "paper", once).
{
  const btn = $("themeToggle");
  const NAMES = { auto: ["Auto", "ऑटो"], paper: ["Paper", "पेपर"], light: ["Light", "लाइट"], dark: ["Dark", "डार्क"] };
  const current = () => { try { return localStorage.getItem("kv-theme") || "auto"; } catch { return "auto"; } };
  const paint = () => { const t = current(); if (btn) btn.textContent = lang === "hi" ? `थीम: ${NAMES[t][1]}` : `Theme: ${NAMES[t][0]}`; };
  themePaintHook = paint;
  btn?.addEventListener("click", () => {
    const next = { auto: "paper", paper: "light", light: "dark", dark: "auto" }[current()];
    try {
      if (next === "auto") { localStorage.removeItem("kv-theme"); delete document.documentElement.dataset.theme; }
      else { localStorage.setItem("kv-theme", next); document.documentElement.dataset.theme = next; }
    } catch { /* private mode: apply for this page only */
      if (next === "auto") delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = next;
    }
    paint();
    // The astrocartography palette is theme-dependent — rebuild it.
    const f = $("acgFilters");
    if (f && f.dataset.built) { delete f.dataset.built; f.innerHTML = ""; }
    if (lastChart) renderAstro();
  });
  paint();
}

// ---------- sample fallback (only if the engine itself fails) ----------
function renderSampleFallback() {
  // v3 reference dataset (29 May 1996, 16:59 IST, Hisar), labelled as sample.
  if (currentView !== "calculator") setView("calculator", { scroll: false });
  setResultTab("overview");
  $("result").hidden = false;
  $("result").classList.add("on");
  $("sourceBadge").textContent = "Sample data";
  $("sourceNote").textContent = "The on-device calculation engine could not be loaded, so this is the built-in SAMPLE reference chart — it is not a live calculation of your birth details.";
  $("folioTitle").textContent = "Birth Chart — Sample";
  $("folioMeta").textContent = "29 May 1996 · 16:59 · Hisar, Haryana, India (29.1492°, 75.7217° · UTC+5:30)";
  $("statLagna").textContent = "Libra 15°29′";
  $("statMoon").innerHTML = 'Virgo 29°59′ <em class="warn-dot" title="Within 1° of sign boundary (Sandhi)">!</em>';
  $("statNakshatra").textContent = "Chitra · Pada 2";
  $("statTithi").textContent = "Shukla Dwadashi · Wednesday";
  $("colAyanamsa").textContent = "Lahiri (Chitrapaksha) · 23°48′25″";
  $("nodeTxt").textContent = "Mean Node";
}

// ---------- PWA (6.10) ----------
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js").catch(() => { /* offline support is best-effort */ });
}

// ---------- view tabs (tabbed UI upgrade) ----------
// The four primary nav links act as views: Calculator (#top hero +
// #result), Matching, Daily, Method. Non-active sections stay in the
// DOM and are only hidden with .tab-hidden, so every existing element
// lookup keeps working. The "#chart=" share hash is NOT a view: it is
// ignored by the router and never overwritten by tab navigation.
const VIEW_HASH = { calculator: "#top", matching: "#matching", daily: "#daily", method: "#method", astro: "#astro" };
const viewSections = {
  calculator: () => [$("top"), $("result")],
  matching: () => [$("matching")],
  daily: () => [$("daily")],
  method: () => [$("method")],
  astro: () => [$("astro")],
};
let currentView = "calculator";
function viewFromHash(h) {
  if (!h || h.startsWith("#chart=")) return null; // share links are not views
  if (h === "#matching") return "matching";
  if (h === "#daily") return "daily";
  if (h === "#method") return "method";
  if (h === "#astro") return "astro";
  if (h === "#top" || h === "#result") return "calculator";
  return null;
}
function setView(view, { scroll = true, updateHash = true } = {}) {
  if (!viewSections[view]) return;
  currentView = view;
  for (const [name, get] of Object.entries(viewSections)) {
    for (const el of get()) if (el) el.classList.toggle("tab-hidden", name !== view);
  }
  document.querySelectorAll("[data-view]").forEach((a) => {
    const on = a.dataset.view === view;
    a.classList.toggle("active", on);
    a.setAttribute("aria-selected", String(on));
  });
  if (updateHash && !location.hash.startsWith("#chart=")) {
    const target = VIEW_HASH[view];
    if (location.hash !== target) history.pushState(null, "", target);
  }
  if (view === "astro") renderAstro();
  if (scroll) document.querySelector("main").scrollIntoView({ behavior: "smooth", block: "start" });
}
document.querySelectorAll("[data-view]").forEach((a) => {
  a.addEventListener("click", (e) => { e.preventDefault(); setView(a.dataset.view); });
});

// ---------- grouped tools menu (Phase L: navigation that holds 100x) ----------
// The five view tabs stay exactly as they are; this menu is the grouped
// index over every surface — Kundli / Daily / Library / Method / More —
// so Phase B/C tools get a home without crowding the tab bar. In-app
// links carry data-goto="view:elementId" (or view:sec-* for Method
// accordion sections); plain links (guides, GitHub) behave normally.
{
  const btn = $("exportBtn"), menu = $("exportMenu");
  if (btn && menu) {
    const close = () => { menu.hidden = true; btn.setAttribute("aria-expanded", "false"); };
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const open = menu.hidden;
      menu.hidden = !open;
      btn.setAttribute("aria-expanded", String(open));
    });
    document.addEventListener("click", (e) => { if (!menu.hidden && !menu.contains(e.target)) close(); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
    menu.querySelectorAll("a").forEach((a) => a.addEventListener("click", () => close()));
    menu.querySelectorAll("[data-goto]").forEach((a) => {
      a.addEventListener("click", (e) => {
        e.preventDefault();
        const [view, target] = a.dataset.goto.split(":");
        if (target?.startsWith("sec-")) {
          if (currentView !== "method") setView("method", { scroll: false, updateHash: false });
          openAccSection(target);
          return;
        }
        if (view && view !== currentView) setView(view, { scroll: false });
        const el = target ? document.getElementById(target) : null;
        requestAnimationFrame(() => {
          if (el && !el.hidden && el.offsetParent !== null) el.scrollIntoView({ behavior: "smooth", block: "start" });
          else document.querySelector("main")?.scrollIntoView({ behavior: "smooth", block: "start" });
        });
      });
    });
  }
}
window.addEventListener("hashchange", () => {
  const v = viewFromHash(location.hash);
  if (v && v !== currentView) setView(v, { updateHash: false });
});

// ---------- result sub-tabs (tabbed UI upgrade) ----------
// Groups of sections inside #result shown one at a time; everything
// stays in the DOM (.result-tab-hidden only). Print CSS force-shows
// every group so the PDF/print folio still contains the full report.
// Item 11 (Astronomical Folio): four result tabs. Mapping of the old six
// groups — overview = old core; dasha = dasha pack + varshaphal + the
// Phase A time/transit engines (old "sky"); yogas = old vargas (advanced:
// vargas, strengths, yogas) + old dosha group + the classical system packs
// (midpoints, life weather, deep, jaimini); audit = sensitivity + compare
// (the transparency strip and Chart Receipt stay pinned in overview).
// "kp" and "more" remain as lens-only groups (Tradition Lens, below).
const RTAB_GROUPS = {
  overview: () => [document.querySelector("#result .panchang-strip"), $("plainSection"), document.querySelector("#result .workspace-grid"), $("planetCardsSection")],
  dasha: () => [$("jumpSection"), $("dashaPackSection"), $("varshaphalSection"), $("phaseASection")],
  yogas: () => [$("advancedSection"), $("doshaSection"), $("sadesatiSection"), $("remediesSection"), $("babySection"), $("midpointsSection"), $("lifeWeatherSection"), $("deepSection"), $("jaiminiSection")],
  audit: () => [$("sensitivitySection"), $("compareSection")],
  kp: () => [$("sensitivitySection"), $("kpSection"), $("compareSection")],
  more: () => [$("bnnSection"), $("lalkitabSection")],
};
let currentRTab = "overview";
// System switcher (wireframe): within the "more" group, sections carry
// a data-system tag; the switcher filters them so systems never mix.
let sysFilter = null; // null | "classical" | "bnn" | "lalkitab"
function setResultTab(name) {
  if (!RTAB_GROUPS[name]) return;
  currentRTab = name;
  // An element may sit in two groups (sensitivity/compare are in both
  // "audit" and the lens-only "kp" group) — decide visibility once.
  const visible = new Set(RTAB_GROUPS[name]());
  for (const get of Object.values(RTAB_GROUPS)) {
    for (const el of get()) {
      if (!el) continue;
      let hide = !visible.has(el);
      if (!hide && name === "more" && sysFilter) hide = el.dataset.system !== sysFilter;
      el.classList.toggle("result-tab-hidden", hide);
    }
  }
  document.querySelectorAll("[data-rtab]").forEach((b) => {
    const on = b.dataset.rtab === name;
    b.classList.toggle("active", on);
    b.setAttribute("aria-selected", String(on));
  });
}
// Item 11.3: ONE "Tradition Lens" dropdown (the old 4-pill switcher is
// gone; the select that mobile already used is now the only control).
function applySystem(sys) {
  const sel = $("systemSelect");
  if (sel && sel.value !== sys) sel.value = sys;
  $("lkBanner").hidden = sys !== "lalkitab";
  if (sys === "kp") { sysFilter = null; setResultTab("kp"); }
  else if (sys === "bnn") { sysFilter = "bnn"; setResultTab("more"); }
  else if (sys === "lalkitab") { sysFilter = "lalkitab"; setResultTab("more"); }
  else { sysFilter = null; setResultTab(["overview", "dasha", "yogas", "audit"].includes(currentRTab) ? currentRTab : "overview"); }
}
$("systemSelect")?.addEventListener("change", () => applySystem($("systemSelect").value));
document.querySelectorAll("[data-rtab]").forEach((b) => {
  b.addEventListener("click", () => setResultTab(b.dataset.rtab));
});
setResultTab("overview");
// Fresh loads without a deep link start at the top: the browser's
// scroll restoration otherwise reopens the page mid-scroll and slides
// the first heading under the sticky header. Deep links (#sec-*,
// #chart=, view hashes) keep the default behaviour — the hash router
// below owns their scroll position.
if ("scrollRestoration" in history) history.scrollRestoration = location.hash ? "auto" : "manual";
if (!location.hash) window.scrollTo(0, 0);
setView(viewFromHash(location.hash) || "calculator", { scroll: false, updateHash: false });

// ---------- init: query params (share links, 6.9) ----------
updatePill();
renderDaily();
// Engine loading state (Gemini-review fix 7): the form is typable from
// the first paint; this line reports the ephemeris download honestly
// instead of leaving a silent wait, and clears when the engine is in.
// Batch 1: readiness now means the worker answered READY (or the
// in-page fallback engine demonstrably computes a probe chart).
ephem.ready.then(async (m) => {
  const es = $("engineStatus");
  if (!es) return;
  if (m === "local") {
    try {
      await ephem.call("COMPUTE_CHART_CORE", { input: { year: 2000, month: 1, day: 1, hour: 12, minute: 0, tzOffsetMinutes: 0, lat: 0, lon: 0 } });
    } catch {
      es.innerHTML = lang === "hi"
        ? "एफेमेरिस लोड नहीं हो सकी — कनेक्शन जांचकर पेज फिर से लोड करें।"
        : "The ephemeris could not be loaded — check the connection and reload the page.";
      return;
    }
  }
  es.hidden = true;
});
let hashPayload = null;
if (location.hash.startsWith("#chart=")) {
  try { hashPayload = JSON.parse(decodeURIComponent(location.hash.slice(7))); } catch { hashPayload = null; }
}
const q = hashPayload
  ? { get: (k) => (hashPayload[k] !== undefined ? String(hashPayload[k]) : null) }
  : new URLSearchParams(location.search);
if (q.get("date") && q.get("time") && q.get("lat") && q.get("lon")) {
  $("dobInput").value = q.get("date");
  $("tobInput").value = q.get("time");
  $("latInput").value = q.get("lat");
  $("lonInput").value = q.get("lon");
  if (q.get("tz")) $("tzSelect").value = q.get("tz");
  if (q.get("place")) $("placeInput").value = q.get("place");
  if (q.get("name")) $("nameInput").value = q.get("name");
  if (q.get("ayanamsa")) { $("ayanamsaSelect").value = q.get("ayanamsa"); }
  if (q.get("node")) {
    state.node = q.get("node");
    document.querySelectorAll("[data-node]").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.node === state.node)));
  }
  updatePill();
  computeFromForm();
} else {
  // No share link: restore the visitor's active on-device profile, if
  // they have one, so their chart is waiting for them (fix 1).
  restoreActiveProfile();
}

// ---------- method accordion (Addition 3) ----------
// The Method/Guides view is an accordion of topic items with search +
// category filters. Deep links: a "#sec-…" hash switches to the Method
// view and opens that item (the router keeps ignoring "#chart=").
const accItems = () => [...document.querySelectorAll(".acc-item")];
function accSet(item, open) {
  item.classList.toggle("open", open);
  item.querySelector(".acc-trigger")?.setAttribute("aria-expanded", String(open));
}
function accVisibleItems() { return accItems().filter((i) => !i.classList.contains("filtered-out")); }
function accPaint() {
  const vis = accVisibleItems().length, total = accItems().length;
  const count = $("accCount");
  if (count) count.textContent = lang === "hi" ? `${total} विषयों में से ${vis} दिख रहे हैं` : `Showing ${vis} of ${total} topics`;
  const search = $("accSearch");
  if (search) search.placeholder = lang === "hi" ? "विषय खोजें…" : "Search topics…";
  accPaintToggle();
}
function accPaintToggle() {
  const btn = $("accToggleAll");
  if (!btn) return;
  const vis = accVisibleItems();
  const allOpen = vis.length > 0 && vis.every((i) => i.classList.contains("open"));
  btn.textContent = allOpen ? (lang === "hi" ? "सभी बंद करें" : "Collapse all") : (lang === "hi" ? "सभी खोलें" : "Expand all");
  btn.dataset.state = allOpen ? "open" : "closed";
}
let accCat = "all";
function accFilter() {
  const q = ($("accSearch")?.value || "").trim().toLowerCase();
  for (const item of accItems()) {
    const matchesCat = accCat === "all" || item.dataset.category === accCat;
    const hay = (item.textContent + " " + (item.dataset.keywords || "")).toLowerCase();
    const visible = matchesCat && (!q || hay.includes(q));
    item.classList.toggle("filtered-out", !visible);
    if (visible && q) accSet(item, true); // search matches auto-open
  }
  const empty = $("accEmpty");
  if (empty) empty.hidden = accVisibleItems().length > 0;
  accPaint();
}
function accResetFilters() {
  const search = $("accSearch");
  if (search) search.value = "";
  accCat = "all";
  document.querySelectorAll("[data-acc-cat]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.accCat === "all")));
  accFilter();
}
function openAccSection(id, scroll = true) {
  const item = document.getElementById(id);
  if (!item || !item.classList.contains("acc-item")) return;
  accResetFilters();
  accSet(item, true);
  accPaintToggle();
  if (scroll) item.scrollIntoView({ behavior: "smooth", block: "start" });
}
function handleSecHash() {
  const h = location.hash;
  if (h.startsWith("#sec-") && document.getElementById(h.slice(1))?.classList.contains("acc-item")) {
    if (currentView !== "method") setView("method", { scroll: false, updateHash: false });
    openAccSection(h.slice(1));
    return true;
  }
  return false;
}
accItems().forEach((item) => {
  item.querySelector(".acc-trigger")?.addEventListener("click", () => {
    accSet(item, !item.classList.contains("open"));
    accPaintToggle();
  });
});
if (accItems().length) accSet(accItems()[0], true); // first item open by default
document.querySelectorAll("[data-acc-target]").forEach((el) =>
  el.addEventListener("click", () => openAccSection(el.dataset.accTarget)));
document.querySelectorAll("[data-acc-cat]").forEach((b) =>
  b.addEventListener("click", () => {
    accCat = b.dataset.accCat;
    document.querySelectorAll("[data-acc-cat]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    accFilter();
  }));
$("accSearch")?.addEventListener("input", accFilter);
$("accReset")?.addEventListener("click", accResetFilters);
$("accToggleAll")?.addEventListener("click", () => {
  const vis = accVisibleItems();
  const allOpen = vis.length > 0 && vis.every((i) => i.classList.contains("open"));
  vis.forEach((i) => accSet(i, !allOpen));
  accPaintToggle();
});
$("langToggle")?.addEventListener("click", () => accPaint()); // runs after applyLang's own listener
window.addEventListener("hashchange", handleSecHash);
accFilter();
handleSecHash();

// ---------- mobile polish ----------
// Item 11: the hamburger drawer is REMOVED — on small screens the five
// modules live in the fixed bottom dock (#mobileDock), and the profile
// card (#profilePill) is permanently in the result flow, never in the
// header. What remains here is the summary-rail placement rule.
{
  const mqMobile = typeof matchMedia !== "undefined" ? matchMedia("(max-width: 62rem)") : null;

  // Phase L: on phones/tablets the summary rail sits below the chart
  // block, so the plain-language reading keeps the first viewport
  // (owner's order); on desktop it returns to its home beside the
  // folio head, where the ≥1240px grid places it in the side column.
  const rail = $("summaryRail");
  const railHome = rail ? { parent: rail.parentElement, next: rail.nextElementSibling } : null;
  const placeRail = () => {
    if (!rail || !railHome || !mqMobile) return;
    if (mqMobile.matches) {
      const chartBlock = $("plainSection")?.nextElementSibling;
      if (chartBlock && chartBlock !== rail && rail.previousElementSibling !== chartBlock) chartBlock.after(rail);
    } else if (rail.parentElement !== railHome.parent || rail.nextElementSibling !== railHome.next) {
      railHome.parent.insertBefore(rail, railHome.next);
    }
  };
  mqMobile?.addEventListener?.("change", placeRail);
  placeRail();
}
