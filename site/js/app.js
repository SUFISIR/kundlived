/**
 * app.js — KundliVed page wiring (Phases 1–6 integrated).
 * Everything runs locally by default: the ephemeris is loaded as WASM
 * and every chart is computed on this device. The only outbound path
 * for birth data is the strictly opt-in cloud cross-check (default
 * OFF, see cloudCheckEnabled below); place search sends only the
 * typed place text to the geocoder.
 */
import { SIGNS, SIGN_SHORT, NAKSHATRAS, VIM_ORDER, VIM_YEARS, YOGA_NAMES, TITHI_NAMES, VARA_NAMES, norm360, nakshatraOf, navamsaSign, karanaOf, revjulCalc, validateChartInput } from "./kundli.js";
import { ephem, startEphem } from "./ephemeris-client.js";
import { PLACES, findPlace, registerPlace } from "./places.js";
import { searchGazetteer } from "./gazetteer.js";
import { renderChartSvg } from "./charts.js";
import { PLANET_NAMES, KARAKA_NAMES, VARGA_FACTORS, VARGA_NAMES } from "./advanced.js";
import { gunMilan, deepCompare } from "./matching.js";
import { d9Synastry, sandhiOverlaps, ordinal } from "./matchdeep.js";
import { linesNearPoint } from "./acg-near.js";
import { MUHURTA_ACTIVITIES, MUHURTA_PRESETS } from "./muhurta-scan.js";
import { kp249Lookup } from "./kp249.js";
import { evaluateYogas, factsFromChart } from "./yogas-eval.js";
import { significators, cuspalInterlinks } from "./kpdeep.js";
import { MOON_TRANSIT_THEMES, MOON_TRANSIT_THEMES_BY_LANG } from "./daily.js";
import { taraBala, chandraBala } from "./dailyplus.js";
import { solarUpagrahas, sahams, avasthas } from "./skypack.js";
import { lkPlacements, lkStatus, lkRin, lkCyclePeriods } from "./lalkitab.js";
import { COAST } from "./visuals.js";
import { loShu, LO_SHU_LAYOUT } from "./numerology.js";
import { computeMidpoints, computeBNN, computeSynastry, computeComposite } from "./systems.js";
import { doshaChecks, bhangaChecks, padaSyllable, PADA_SYLLABLES, combustInfo, yuddhaPairs, vargottamaGrahas, dignityOf, KARAKATVA } from "./features.js";
import { tzOffsetMinutesFor, classifyLocalTime, TZDB_SOURCE_LABEL } from "./tz.js";
import { argala } from "./dashas.js";
import { aspectedHouses, aspectOrdinals } from "./aspects.js";
import { findActiveChain, findActivePeriod, localMidnightJd } from "./dasha-tree.js";
import { buildMatrix, MATRIX_FACTORS } from "./varga-matrix.js";
import { compareWithApi, auditNoteText } from "./reconcile.js";
import { loadProfiles, getActiveId, setActiveId, getActiveProfile, upsertProfile, deleteProfile, renameProfile, newProfileId } from "./profiles.js";
import { HI, STRINGS, LANGS, SIGNS_BY_LANG, PLANETS_BY_LANG, NAKSHATRAS_BY_LANG, TITHI_BY_LANG, PAKSHA_BY_LANG, YOGA_BY_LANG, KARANA_BY_LANG, VARA_BY_LANG, MONTHS_BY_LANG, FESTIVAL_BY_LANG } from "./i18n.js";
import { buildReading } from "./plainreading.js";
import { BABY_NAMES, NAMES_SOURCE_NOTE } from "./names-data.js";
import { computeLensFacts, buildLalKitabReading, buildNumerologyReading, buildSangam } from "./threelenses.js";
import dashaNotes from "./dasha-notes-data.js";
import remediesData from "./remedies-data.js";
// Deep panels (~150 KB module graph) load lazily on first chart
// render, not in the initial bundle for every visitor.
let deepPanelsMod = null;
const loadDeepPanels = () => (deepPanelsMod ??= import("./deep-panels.js"));

// --- Live Backend (owner: fill in the Render service URL once it exists;
// see render.yaml + DEPLOY.md). While this is empty, the site runs purely
// on the on-device engine and the audit note says the cloud cross-check
// is not switched on. Spec: docs/live-backend-task.md ---
const KUNDLI_API_URL = "https://kundlived-api.onrender.com";

const $ = (id) => document.getElementById(id);
// Stage 6 design polish (docs/DESIGN-POLISH.md): tiny motion helpers.
// CSS does the animating (css/redesign.css §6); JS only toggles
// classes/visibility, and every helper is a no-op under
// prefers-reduced-motion so content is never left mid-animation.
const kvReducedMotion = () =>
  typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
// JS smooth-scroll must honour reduced-motion too (CSS cannot veto
// an explicit behavior:"smooth").
const kvScrollBehavior = () => (kvReducedMotion() ? "auto" : "smooth");
function kvSkeleton(id, on, busyEl) {
  const el = $(id);
  if (el) el.hidden = !on;
  if (busyEl) busyEl.setAttribute("aria-busy", String(!!on));
}
function kvEnter(el, cls = "kv-view-enter") {
  if (!el || kvReducedMotion()) return;
  el.classList.remove(cls);
  void el.offsetWidth; // restart the animation on re-entry
  el.classList.add(cls);
  const done = (e) => { if (!e || e.target === el) { el.classList.remove(cls); el.removeEventListener("animationend", done); } };
  el.addEventListener("animationend", done);
  setTimeout(() => done(), 950); // belt-and-braces: never stuck
}
const kvReveal = (el) => kvEnter(el, "kv-reveal");
// Segmented-control sliding thumb: one absolutely-positioned pill per
// .seg, moved over the pressed button. Purely decorative
// (aria-hidden, pointer-events:none in CSS); if it never positions
// (hidden view), the pressed button keeps its own background.
function kvSegThumb(seg) {
  let thumb = seg.querySelector(":scope > .kv-seg-thumb");
  if (!thumb) {
    thumb = document.createElement("span");
    thumb.className = "kv-seg-thumb";
    thumb.setAttribute("aria-hidden", "true");
    seg.prepend(thumb);
  }
  const btn = seg.querySelector('button[aria-pressed="true"]');
  if (!btn || !seg.clientWidth) { seg.classList.remove("kv-seg-ready"); return; }
  const sr = seg.getBoundingClientRect(), br = btn.getBoundingClientRect();
  if (!br.width) { seg.classList.remove("kv-seg-ready"); return; }
  thumb.style.width = `${br.width}px`;
  thumb.style.height = `${br.height}px`;
  thumb.style.transform = `translate(${br.left - sr.left - seg.clientLeft}px, ${br.top - sr.top - seg.clientTop}px)`;
  seg.classList.add("kv-seg-ready");
}
function kvSegThumbsAll() {
  requestAnimationFrame(() => document.querySelectorAll(".seg").forEach(kvSegThumb));
}
function kvInitSegThumbs() {
  // No ResizeObserver: during a Daily repaint the seg containers
  // resize repeatedly, and each callback forced a layout read of the
  // whole (large) view. Clicks, aria-pressed changes, view switches,
  // window resize and font load cover every real geometry change.
  document.querySelectorAll(".seg").forEach((seg) => {
    const update = () => requestAnimationFrame(() => kvSegThumb(seg));
    seg.addEventListener("click", () => setTimeout(update, 0));
    new MutationObserver(update).observe(seg, { subtree: true, attributes: true, attributeFilter: ["aria-pressed"] });
    update();
  });
  window.addEventListener("resize", kvSegThumbsAll);
  document.fonts?.ready?.then(kvSegThumbsAll);
}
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
// signName takes a sign INDEX (0-11); a sign NAME is also accepted
// (defensive: several data packs carry names, and passing one through
// used to render the literal text "undefined").
const signName = (i) => {
  const idx = typeof i === "string" ? SIGNS.indexOf(i) : i;
  return (SIGNS_BY_LANG[lang] || SIGNS)[idx] ?? SIGNS[idx] ?? (typeof i === "string" ? i : "—");
};
const planetName = (n) => ((PLANETS_BY_LANG[lang] || {})[n] || n);
const nakName = (i) => ((NAKSHATRAS_BY_LANG[lang] || NAKSHATRAS)[i] ?? NAKSHATRAS[i]);
// Phase D: four-way UI string picker. en stays the canonical authoring
// language; hi/mr/ta come from the curated dictionaries in i18n.js.
const tx = (en, hi, mr, ta) => (lang === "hi" ? hi : lang === "mr" ? mr : lang === "ta" ? ta : en);
const explainLink = (href, en, hi, mr, ta) => `<p class="note-text"><a href="${href}">${tx("Explain this", "इसे समझें", "हे समजून घ्या", "இதைப் புரிந்துகொள்ளுங்கள்")}: ${tx(en, hi, mr, ta)}</a></p>`;
// Dictionary-first panchanga terms (tithi/yoga/karana/vara/paksha names
// come from the per-language term tables, never from sentence MT).
const tithiName = (idx0) => ((TITHI_BY_LANG[lang] || TITHI_NAMES)[idx0] ?? TITHI_NAMES[idx0]);
const pakshaName = (p) => ((PAKSHA_BY_LANG[lang] || {})[p] || p);
const yogaNameAt = (idx0) => ((YOGA_BY_LANG[lang] || YOGA_NAMES)[idx0] ?? YOGA_NAMES[idx0]);
const karanaName = (enName) => ((KARANA_BY_LANG[lang] || {})[enName] || enName);
const varaShort = (idx) => ((VARA_BY_LANG[lang] || [])[idx] ?? VARA_NAMES[idx].split(" ")[0]);

function fmtDMS(deg) {
  let ts = Math.round(deg * 3600);
  const d = Math.floor(ts / 3600), m = Math.floor((ts % 3600) / 60), s = ts % 60;
  const pad = (n) => String(n).padStart(2, "0");
  return `${d}°${pad(m)}′${pad(s)}″`;
}
function fmtDate(iso) {
  if (!iso) return "—";
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} ${(MONTHS_BY_LANG[lang]||MONTHS)[m - 1]} ${y}`;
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
/** Finding 2: warn (never silently shift) on DST-gap / ambiguous times. */
function tzTimeWarning(key,y,mo,d,hh,mm){
  const iana=formIana(key); if(!iana) return "";
  const c=classifyLocalTime(iana,y,mo,d,hh,mm);
  if(c.kind==="nonexistent") return `Warning: ${hh}:${String(mm).padStart(2,"0")} on ${y}-${mo}-${d} did not exist in ${iana} (clock change / skipped day). The chart uses the offset the tz database resolves to — check the recorded birth time.`;
  if(c.kind==="ambiguous") return `Warning: this local time occurred twice in ${iana} (fall-back). The chart uses the first occurrence (offset ${fmtTz(Math.max(...c.offsets))}); if birth was in the second occurrence, the UTC moment differs by the clock shift.`;
  return "";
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
    window.scrollTo({ top: 0, behavior: kvScrollBehavior() });
    $("nameInput")?.focus({ preventScroll: true });
  });
  $("monthBtn")?.addEventListener("click", async () => {
    if (!lastDailyCtx || !lastDaily) return;
    const v = $("monthInput").value;
    if (!v) return;
    const [yy, mm2] = v.split("-").map(Number);
    try {
      const m = await ephem.call("COMPUTE_MONTHLY", { place: lastDailyCtx.place, year: yy, month: mm2, sunMode: dailySunMode() });
      renderMonthlySankranti(m.monthly, m.sankranti, yy, mm2, lastDaily);
    } catch { /* keep the current month on screen */ }
  });
}
$("latInput").addEventListener("input", () => { selectedIanaTz = null; });
$("lonInput").addEventListener("input", () => { selectedIanaTz = null; });
$("tzSelect").addEventListener("change", () => { selectedIanaTz = null; updatePill(); });
$("latInput").addEventListener("change", updatePill);
$("lonInput").addEventListener("change", updatePill);

// v3-style autocomplete dropdown for every place field (main birth
// place, Matching Partner A/B, Daily). One parameterised implementation:
// curated PLACES render instantly, GeoNames gazetteer hits and
// Open-Meteo web geocoding append debounced. (Matching/Daily used to
// rely on a native <datalist> inside #matching — display:none whenever
// another view was active, so Daily got no suggestions at all, and
// neither field ever saw gazetteer/web hits.) The main field's
// behaviour is unchanged: same curated render, same pick flows.
let selectedIanaTz = null;
// tzOffsetMinutesFor is imported from ./tz.js (iterative IANA lookup,
// verified in tests/verify-tz.mjs against documented tzdb rules).
const PLACE_FIELDS = [
  { inputId: "placeInput", listId: "cityList", latId: "latInput", lonId: "lonInput", tzId: "tzSelect", key: "main", dateId: "dobInput", timeId: "tobInput", onPick: () => updatePill() },
  { inputId: "g-place", listId: "g-cityList", latId: "g-lat", lonId: "g-lon", tzId: "g-tz", key: "g", dateId: "g-date", timeId: "g-time", onPick: null },
  { inputId: "b-place", listId: "b-cityList", latId: "b-lat", lonId: "b-lon", tzId: "b-tz", key: "b", dateId: "b-date", timeId: "b-time", onPick: null },
  { inputId: "d-place", listId: "d-cityList", latId: "d-lat", lonId: "d-lon", tzId: "d-tz", key: "d", dateId: "d-date", timeId: null, onPick: null },
];
function syncCombobox(f){
  const items=[...f.list.querySelectorAll("li")];
  items.forEach((li,i)=>{ li.id=f.listId+"-opt-"+i; li.setAttribute("aria-selected", String(i===f.activeIdx)); });
  const open=f.list.classList.contains("open")&&items.length>0;
  f.input.setAttribute("aria-expanded", String(open));
  if(open&&f.activeIdx>=0&&items[f.activeIdx]) f.input.setAttribute("aria-activedescendant", items[f.activeIdx].id);
  else f.input.removeAttribute("aria-activedescendant");
}
for (const f of PLACE_FIELDS) {
  f.activeIdx=-1;
  f.input = $(f.inputId);
  f.list = $(f.listId);
  f.gazTimer = null; f.gazToken = 0;
  f.geoTimer = null; f.geoToken = 0;
  if (!f.input || !f.list) continue;
  // Mobile pick hardening (bug fix, Dec 2026): on touch browsers the
  // tap on a suggestion must register before the field's blur/scroll
  // eats it — a delegated pointerdown fires first and forwards to the
  // item's own click handler. Where pointer events are unavailable
  // the plain click path below still applies.
  f.list.addEventListener("pointerdown", (e) => {
    const li = e.target.closest("li");
    if (li) { e.preventDefault(); li.click(); }
  });
  new MutationObserver(()=>syncCombobox(f)).observe(f.list,{childList:true,attributes:true,attributeFilter:["class"]});
  f.input.addEventListener("keydown",(e)=>{
    const items=[...f.list.querySelectorAll("li")];
    if(e.key==="ArrowDown"||e.key==="ArrowUp"){ e.preventDefault(); if(!items.length)return;
      f.list.classList.add("open");
      f.activeIdx=e.key==="ArrowDown"?Math.min(items.length-1,f.activeIdx+1):Math.max(0,f.activeIdx-1);
      items.forEach((li,i)=>li.classList.toggle("ac-active",i===f.activeIdx)); syncCombobox(f); }
    else if(e.key==="Enter"&&f.activeIdx>=0&&items[f.activeIdx]){ e.preventDefault(); items[f.activeIdx].click(); f.activeIdx=-1; syncCombobox(f); }
    else if(e.key==="Escape"){ f.list.classList.remove("open"); f.activeIdx=-1; syncCombobox(f); }
  });
  f.input.addEventListener("input", (e) => { f.activeIdx=-1;
    // The gazetteer/web lookups go FIRST: the curated branch below
    // returns early when nothing curated matches, and a town that is
    // only in the gazetteer must still be searched. Both lookups are
    // debounced, so their hits append after the curated render.
    fetchGazSuggestions(f, e.target.value);
    fetchGeoSuggestions(f, e.target.value);
    const q = e.target.value.trim().toLowerCase();
    const matches = (q ? PLACES.filter((pl) => `${pl.name}, ${pl.state}`.toLowerCase().includes(q)) : PLACES.slice(0, 6)).slice(0, 8);
    if (!matches.length) { f.list.classList.remove("open"); return; }
    f.list.innerHTML = matches.map((pl) => `<li role="option" data-v="${esc(pl.name)}, ${esc(pl.state)}">${esc(pl.name)}, ${esc(pl.state)}</li>`).join("");
    f.list.classList.add("open");
    f.list.querySelectorAll("li").forEach((li) => li.addEventListener("click", () => {
      f.input.value = li.dataset.v;
      setFormIana(f.key, null);
      f.input.dispatchEvent(new Event("change"));
      f.list.classList.remove("open");
    }));
  });
}
document.addEventListener("click", (e) => {
  if (!e.target.closest(".autocomplete-wrap")) for (const f of PLACE_FIELDS) f.list?.classList.remove("open");
});

$("unsureCheck").addEventListener("change", (e) => { const n = $("unsureNote"); n.hidden = !e.target.checked; n.classList.toggle("on", e.target.checked); });

// Ayanamsa badge (orrery caption) follows the select immediately, not
// only after a chart is generated.
const AYANAMSA_LABELS = { lahiri: "Lahiri (Chitrapaksha)", raman: "Raman", kp: "KP (Krishnamurti)", truechitra: "True Chitra" };
$("ayanamsaSelect").addEventListener("change", (e) => {
  $("orreryCaption").textContent = `Sidereal Geocentric Frame · ${AYANAMSA_LABELS[e.target.value] || e.target.value} Ayanamsa`;
  const tb = $("tbAyanamsa"); if (tb) tb.value = e.target.value;
});

// ---------- GeoNames gazetteer (Phase E) ----------
// The built-in curated list renders instantly above; GeoNames hits
// (66,977 towns/cities, shard-loaded on demand from data/places/)
// are appended under it, debounced, and dropped if the query has
// moved on. Picking a hit registers it in places.js so the ordinary
// change flow (lat/lon, IANA zone, historical offset) applies —
// the same path a curated pick takes. Curated entries always win:
// a gazetteer hit whose label matches a curated place is skipped.
function fetchGazSuggestions(f, q) {
  clearTimeout(f.gazTimer);
  const token = ++f.gazToken;
  f.gazTimer = setTimeout(async () => {
    if (q.trim().length < 2) return;
    let hits = [];
    try { hits = await searchGazetteer(q, 8); } catch { return; }
    if (token !== f.gazToken || f.input.value.trim() !== q.trim()) return;
    for (const h of hits) {
      const label = `${h.name}, ${h.state}`;
      if (PLACES.some((pl) => `${pl.name}, ${pl.state}`.toLowerCase() === label.toLowerCase())) continue;
      if ([...f.list.querySelectorAll("li")].some((li) => li.dataset.v === label)) continue;
      const li = document.createElement("li");
      li.setAttribute("role", "option");
      li.dataset.v = label;
      li.textContent = label + "  · GeoNames";
      li.addEventListener("click", () => {
        registerPlace(h);
        f.input.value = label;
        setFormIana(f.key, null);
        f.input.dispatchEvent(new Event("change"));
        f.list.classList.remove("open");
      });
      f.list.appendChild(li);
    }
    if (hits.length) f.list.classList.add("open");
  }, 250);
}

// ---------- geocoding (Live Backend package) ----------
// Built-in PLACES give instant suggestions; Open-Meteo Geocoding results
// are appended live (300ms debounce, query >= 2 chars). Picking a
// geocoded place stores its IANA timezone; the UTC offset is computed
// for the actual birth date, so DST is handled correctly.
function fetchGeoSuggestions(f, q) {
  clearTimeout(f.geoTimer);
  const token = ++f.geoToken;
  f.geoTimer = setTimeout(async () => {
    if (q.trim().length < 2) return;
    try {
      const res = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6&language=en&format=json`);
      if (!res.ok) return;
      const data = await res.json();
      // Stale-query guard (same discipline as the gazetteer): a slow
      // response for an older query must not append under a newer one.
      if (token !== f.geoToken || f.input.value.trim() !== q.trim()) return;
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
          f.input.value = it.label;
          $(f.latId).value = it.lat;
          $(f.lonId).value = it.lon;
          setFormIana(f.key, it.tz);
          const dv = $(f.dateId)?.value, tv = (f.timeId && $(f.timeId)?.value) || "12:00";
          if (dv) {
            const [yy, mm2, dd] = dv.split("-").map(Number);
            const [hh2, mi2] = tv.split(":").map(Number);
            const off = tzOffsetMinutesFor(it.tz, yy, mm2, dd, hh2, mi2);
            if (off !== null) ensureTzOption($(f.tzId), off, it.tz);
          }
          if (f.onPick) f.onPick();
          f.list.classList.remove("open");
        });
        f.list.appendChild(li);
      }
      f.list.classList.add("open");
    } catch { /* geocoding is an enhancement; built-in list still works */ }
  }, 300);
}

// ---------- chart state ----------
const state = { div: "D1", style: "north", node: "mean", ayanamsa: "lahiri", showSav: false, showTransits: false, showAspects: true, selectedAbbr: null };
let lastInput = null, lastChart = null, lastAdv = null, lastKp = null, lastMeta = null;
// 2035 Phase D: minimal read-only hook for the 2D/3D dashboard
// (js/chart-3d.js). Publishes a frozen snapshot of the engine result's
// sidereal longitudes (lagna + grahas, exactly as computed/shifted for
// the selected ayanamsa) and notifies listeners. Calculation code and
// lastChart itself stay private; the snapshot carries no birth input.
function publishChartSnapshot(chart) {
  const point = (g) => Object.freeze({
    name: g.name, abbr: g.abbr, abs: g.abs, sign: g.sign,
    degree: g.degree, retrograde: !!g.retrograde,
  });
  window.__kvChartSnapshot = chart ? Object.freeze({
    lagna: point(chart.lagna),
    grahas: Object.freeze(chart.grahas.map(point)),
    ayanamsaName: chart.settings?.ayanamsaName || "Lahiri",
  }) : null;
  window.dispatchEvent(new CustomEvent("kv:chart", { detail: window.__kvChartSnapshot }));
}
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
      const phase = rel === 11 ? (tx("Sade Sati — first phase (Saturn in the sign before your Moon sign)", "साढ़े साती — पहला चरण (शनि चंद्र राशि से पहले भाव में)", "साडेसाती — पहिला टप्पा (शनि चंद्र राशीच्या आधीच्या भावात)", "ஏழரைச் சனி — முதல் கட்டம் (சனி சந்திர ராசிக்கு முந்தைய பாவத்தில்)"))
        : rel === 0 ? (tx("Sade Sati — second (peak) phase (Saturn over your Moon sign)", "साढ़े साती — दूसरा (चरम) चरण (शनि चंद्र राशि पर)", "साडेसाती — दुसरा (शिखर) टप्पा (शनि चंद्र राशीवर)", "ஏழரைச் சனி — இரண்டாம் (உச்ச) கட்டம் (சனி சந்திர ராசியின் மீது)"))
        : rel === 1 ? (tx("Sade Sati — third phase (Saturn in the sign after your Moon sign)", "साढ़े साती — तीसरा चरण (शनि चंद्र राशि के बाद के भाव में)", "साडेसाती — तिसरा टप्पा (शनि चंद्र राशीनंतरच्या भावात)", "ஏழரைச் சனி — மூன்றாம் கட்டம் (சனி சந்திர ராசிக்கு அடுத்த பாவத்தில்)"))
        : rel === 3 ? (tx("Dhaiya — Saturn 4th from your Moon sign (Kantaka Shani)", "ढैया — शनि चंद्र राशि से चौथे भाव में (कंटक शनि)", "ढैय्या — शनि चंद्र राशीपासून चौथ्या भावात (कंटक शनि)", "டையா — சனி சந்திர ராசியிலிருந்து நான்காம் பாவத்தில் (கண்டக சனி)"))
        : rel === 7 ? (tx("Dhaiya — Saturn 8th from your Moon sign (Ashtama Shani)", "ढैया — शनि चंद्र राशि से आठवें भाव में (अष्टम शनि)", "ढैय्या — शनि चंद्र राशीपासून आठव्या भावात (अष्टम शनि)", "டையா — சனி சந்திர ராசியிலிருந்து எட்டாம் பாவத்தில் (அஷ்டம சனி)"))
        : null;
      badgeEl.hidden = false;
      badgeEl.innerHTML = `<span class="tag tag-transit">${tx("Live transits", "आज के गोचर", "आजचे गोचर", "நேரடி கோசாரம்")} · ${esc(g.dateISO)}</span>` +
        (phase ? ` <span class="tag tag-edge">${esc(phase)}</span>` : ` <span class="note-text">${tx("Saturn is not in a Sade Sati / Dhaiya position today.", "आज शनि साढ़े साती / ढैया स्थिति में नहीं है।", "आज शनि साडेसाती / ढैय्या स्थितीत नाही.", "இன்று சனி ஏழரைச் சனி / டையா நிலையில் இல்லை.")}</span>`);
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
// Navamsa (D9) position from a D1 absolute longitude: the navamsa
// longitude is (abs x 9) mod 360, so sign, degree-in-sign and
// nakshatra-pada all derive from that one value (its sign agrees with
// kundli.js navamsaSign). D9 displays must use this for ALL THREE —
// pairing the D9 sign with the D1 degree/nakshatra was inconsistent.
const navamsaPos = (abs) => {
  const lon = norm360(abs * 9);
  return { sign: Math.floor(lon / 30), degree: lon % 30, nakshatra: nakshatraOf(lon) };
};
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
    name = tx("Lagna (Ascendant)", "लग्न", "लग्न", "லக்னம்");
    const pos = d9 ? navamsaPos(chart.lagna.abs) : chart.lagna;
    sign = pos.sign;
    degree = pos.degree; nak = pos.nakshatra.index; pada = pos.nakshatra.pada; house = 1;
  } else {
    const g = chart.grahas.find((x) => x.abbr === abbr);
    if (!g) return;
    name = planetName(g.name);
    const pos = d9 ? navamsaPos(g.abs) : g;
    sign = pos.sign;
    degree = pos.degree; nak = pos.nakshatra.index; pada = pos.nakshatra.pada;
    house = ((sign - (d9 ? chart.lagna.d9Sign : chart.lagna.sign) + 12) % 12) + 1;
  }
  const gName = abbr === "As" ? null : chart.grahas.find((x) => x.abbr === abbr).name;
  // Batch 2: the graha's Drishti, from the same aspects.js table the
  // chart lines are drawn with; nodes carry the declared convention.
  let aspHtml = "";
  if (gName) {
    const houses = aspectedHouses(gName, house);
    const ords = aspectOrdinals(gName);
    const parts = houses.map((h, i) => tx(`${ordinalEn(ords[i])} → house ${h}`, `${ords[i]}वाँ भाव`, `${ords[i]}वा भाव`, `${ordinalEn(ords[i])} → house ${h}`));
    aspHtml = `<p class="pc-asp"><strong>${tx("Drishti (aspects)", "दृष्टि", "दृष्टी", "பார்வை")}:</strong> ${parts.join(" · ")}</p>` +
      ((gName === "Rahu" || gName === "Ketu")
        ? `<p class="note-text">${tx("Rahu and Ketu are drawn with the 7th aspect only — some traditions also give Rahu the 5th and 9th; the convention used is this one, printed rather than mixed silently.", "राहु–केतु यहाँ केवल 7वीं दृष्टि से दिखाए गए हैं — कुछ परम्पराएँ राहु को 5वीं और 9वीं दृष्टि भी देती हैं; उपयोग किया गया नियम यही है, मिलावट नहीं की गई।", "राहू–केतू इथे फक्त 7व्या दृष्टीने दाखवले आहेत — काही परंपरा राहूला 5वी आणि 9वी दृष्टीही देतात; वापरलेला नियम हाच आहे, गुपचूप न मिसळता छापून दिला आहे.", "ராகுவும் கேதுவும் இங்கே 7ஆம் பார்வையுடன் மட்டுமே வரையப்பட்டுள்ளனர் — சில மரபுகள் ராகுவுக்கு 5ஆம் மற்றும் 9ஆம் பார்வைகளையும் தருகின்றன; பயன்படுத்தப்படும் விதி இதுவே, அமைதியாகக் கலக்காமல் அச்சிடப்பட்டுள்ளது.")}</p>`
        : "");
  }
  let lordHtml = "";
  if (gName && OWN_SIGNS_TAP[gName]) {
    const parts = OWN_SIGNS_TAP[gName].map((s) => `${signName(s)} (${tx("house", "भाव", "भाव", "பாவம்")} ${((s - chart.lagna.sign + 12) % 12) + 1})`);
    lordHtml = `<p class="pc-lord">${tx("Rules for this Lagna", "इस लग्न के लिए स्वामी", "या लग्नासाठी स्वामी", "இந்த லக்னத்திற்கான அதிபதிகள்")}: ${parts.join(tx(" and ", " और ", " आणि ", " மற்றும் "))}</p>`;
  } else if (gName) {
    lordHtml = `<p class="pc-lord">${tx("Rahu and Ketu rule no sign in the classical scheme.", "राहु–केतु शास्त्रीय योजना में किसी राशि के स्वामी नहीं हैं।", "राहू–केतू शास्त्रीय योजनेत कोणत्याही राशीचे स्वामी नाहीत.", "ராகுவும் கேதுவும் சாஸ்திர முறையில் எந்த ராசியையும் ஆள்வதில்லை.")}</p>`;
  }
  el.innerHTML = `<div class="pd-head"><strong>${esc(name)}</strong><button type="button" class="btn-ghost pd-close" aria-label="Close">✕</button></div>` +
    `<p class="pc-pos">${signName(sign)} ${fmtDMS(degree)}${d9 ? " · D9" : ""} · ${tx("House", "भाव", "भाव", "பாவம்")} ${house}</p>` +
    `<p class="pc-nak">${nakName(nak)} · Pada ${pada}</p>` +
    (gName ? `<p class="pc-dig"><strong>${esc(dig[gName].label)}</strong> — ${esc(dig[gName].detail)}</p>` : `<p class="pc-dig">${tx("The rising point — not a graha, so no dignity applies.", "लग्न एक बिंदु है — गरिमा लागू नहीं।", "लग्न हा एक बिंदू आहे — गरिमा लागू नाही.", "லக்னம் ஒரு புள்ளி — கௌரவம் பொருந்தாது.")}</p>`) +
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
  const d9 = state.div === "D9";
  // Headers + caption say which chart the numbers belong to: in D9
  // every value below is navamsa-derived; D1 restores the originals.
  const heads = document.querySelectorAll("#grahaTable thead th");
  if (heads.length >= 5) {
    heads[1].textContent = d9 ? "Rashi (Sign) · D9" : "Rashi (Sign)";
    heads[2].textContent = d9 ? "Longitude · D9" : "Longitude";
    heads[3].textContent = d9 ? "Nakshatra & Pada · D9" : "Nakshatra & Pada";
    heads[4].textContent = d9 ? "Bhava · D9" : "Bhava";
  }
  const cap = $("grahaCaption");
  if (cap) cap.textContent = d9
    ? "Navamsa (D9) planetary longitudes, signs, nakshatras and padas, and house placements counted from the D9 Lagna"
    : "Sidereal planetary longitudes, signs, nakshatras and padas, and house placements";
  const lagPos = d9 ? navamsaPos(L.abs) : L;
  rows.push(`<tr data-house="1"><th scope="row">${tx("Lagna (Ascendant)", "लग्न", "लग्न", "லக்னம்")}</th><td>${signName(lagPos.sign)}</td><td class="num">${fmtDMS(lagPos.degree)}</td><td>${nakName(lagPos.nakshatra.index)} · Pada ${lagPos.nakshatra.pada}</td><td class="num">1</td></tr>`);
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
    const pos = d9 ? navamsaPos(g.abs) : g;
    const house = d9 ? ((pos.sign - chart.lagna.d9Sign + 12) % 12) + 1
      : rotBase !== null ? ((g.sign - rotBase + 12) % 12) + 1 : g.house;
    rows.push(`<tr data-house="${house}"><th scope="row">${planetName(g.name)}${badges.join(" ")}</th><td>${signName(pos.sign)}</td><td class="num">${fmtDMS(pos.degree)}</td><td>${nakName(pos.nakshatra.index)} · Pada ${pos.nakshatra.pada}</td><td class="num">${house}</td></tr>`);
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
      <p class="plain-why"><strong>${tx("Why does it say this?", "यह क्यों कहता है?", "हे का म्हणते?", "இது ஏன் சொல்கிறது?")}</strong> ${esc(b.why)}</p>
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
        return `<td class="${c ? "on" : "off"}"><strong>${n}</strong><span>${c ? `×${c}` : (tx("missing", "ग़ायब", "गहाळ", "இல்லை"))}</span></td>`;
      }).join("")}</tr>`).join("") + `</tbody></table>`;
  const sg = buildSangam(chart, lastAdv, lang, facts);
  $("sangamBlocks").innerHTML = sg.cards.map((c) => `
    <article class="plain-block sangam-card sangam-${c.kind} rc-item">
      <h4><button type="button" class="rc-trigger" aria-expanded="false">${esc(c.title)}</button></h4>
      <div class="rc-body"><div class="rc-body-inner">
      ${c.paras.map((p) => `<p>${esc(p)}</p>`).join("")}
      <div class="plain-why"><strong>${tx("Facts (Show Math):", "तथ्य (Show Math):", "तथ्ये (Show Math):", "உண்மைகள் (Show Math):")}</strong><ul>${c.facts.map((f) => `<li>${esc(f)}</li>`).join("")}</ul></div>
      </div></div>
    </article>`).join("")
    + (sg.fewNote ? `<p class="note-text">${tx("In this kundli the systems mostly say different things — only the convergences that actually computed are shown above.", "इस कुंडली में पद्धतियाँ ज़्यादातर अलग-अलग बातें कहती हैं — ऊपर जितने संगम सच में बने, केवल वही दिखाए गए हैं।", "या कुंडलीत पद्धती बहुतेक वेगवेगळ्या गोष्टी सांगतात — वर फक्त खरोखर गणले गेलेले संगमच दाखवले आहेत.", "இந்த ஜாதகத்தில் முறைகள் பெரும்பாலும் வெவ்வேறு விஷயங்களைச் சொல்கின்றன — உண்மையில் கணக்கிடப்பட்ட ஒத்திசைவுகள் மட்டுமே மேலே காட்டப்பட்டுள்ளன.")}</p>` : "");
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
  slotEl.innerHTML = `<p class="note-text">${tx("Pratyantardasha (third level):", "प्रत्यन्तर्दशा (तीसरा स्तर):", "प्रत्यंतर्दशा (तिसरा स्तर):", "பிரத்யந்தர தசை (மூன்றாம் நிலை):")}</p>` +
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
  el.innerHTML = `<strong>${tx("Today", "आज", "आज", "இன்று")} (${fmtDate(todayIso)}):</strong> ` +
    `${planetName(md.lord)} → ${planetName(ad.lord)}${pd ? ` → ${planetName(pd.lord)}` : ""}` +
    (pd ? ` <span class="note-text">(${tx("Pratyantar ends", "प्रत्यन्तर समाप्ति", "प्रत्यंतर समाप्ती", "பிரத்யந்தரம் முடிகிறது")} ${fmtDate(pd.endDate)})</span>` : "");
}

function renderDasha(chart) {
  const curMd = chart.vimshottari.mahadashas.find((m) => m.isCurrent);
  const curAd = curMd?.antardashas.find((a) => a.isCurrent);
  $("dashaCurrent").textContent = curMd ? (tx(`Running now: ${curMd.lord} – ${curAd ? curAd.lord : ""} (till ${fmtDate(curMd.endDate)})`, `अभी चल रही है: ${planetName(curMd.lord)} – ${curAd ? planetName(curAd.lord) : ""} (${fmtDate(curMd.endDate)} तक)`, `सध्या सुरू आहे: ${planetName(curMd.lord)} – ${curAd ? planetName(curAd.lord) : ""} (${fmtDate(curMd.endDate)} पर्यंत)`, `இப்போது நடக்கிறது: ${planetName(curMd.lord)} – ${curAd ? planetName(curAd.lord) : ""} (${fmtDate(curMd.endDate)} வரை)`)) : "";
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
  if (!v) { res.textContent = tx("Pick a date first.", "पहले तारीख़ चुनें।", "आधी तारीख निवडा.", "முதலில் தேதியைத் தேர்ந்தெடுக்கவும்."); return; }
  const jd = localMidnightJd(v, lastChart.input.tzOffsetMinutes);
  const chain = findActiveChain(lastChart.vimshottari.mahadashas, jd);
  if (!chain) {
    res.textContent = tx("That date is outside the computed Vimshottari span (120 years from the dasha start).", "यह तारीख़ गणना की गई विम्शोत्तरी अवधि (120 वर्ष) से बाहर है।", "ही तारीख गणलेल्या विंशोत्तरी कालावधीच्या (दशा सुरुवातीपासून 120 वर्षे) बाहेर आहे.", "அந்த தேதி கணக்கிடப்பட்ட விம்சோத்தரி காலத்திற்கு (தசை தொடக்கத்திலிருந்து 120 ஆண்டுகள்) வெளியே உள்ளது.");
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
  if (block) block.scrollIntoView({ behavior: kvScrollBehavior(), block: "start" });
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
  const checkedNote = `<p class="note-text">${tx("Checked", "जाँचे गए", "तपासले", "சோதித்தவை")}: ${adv.yogas.checked.map(esc).join(", ")}. ${tx("Only the named classical checks listed here are run — absence of a yoga in this list means it was not found by these checks, not that no text anywhere names one.", "केवल नामित शास्त्रीय जाँचें चलती हैं — किसी योग का न मिलना इन्हीं जाँचों का परिणाम है।", "फक्त इथे नाव दिलेल्या शास्त्रीय तपासण्याच चालतात — एखादा योग न मिळणे म्हणजे तो या तपासण्यांना मिळाला नाही, जगात कोणताही ग्रंथ त्याला नाव देत नाही असे नाही.", "இங்கே பட்டியலிடப்பட்ட பெயரிடப்பட்ட சாஸ்திர சோதனைகள் மட்டுமே இயக்கப்படுகின்றன — ஒரு யோகம் இந்தப் பட்டியலில் இல்லாதது என்றால் அது இந்த சோதனைகளால் கண்டறியப்படவில்லை என்று பொருள், எந்த நூலும் அதற்குப் பெயரிடவில்லை என்று அல்ல.")}</p>`;
  loadYogaRules().then((rules) => {
    if (!rules) { host.innerHTML = legacyOnly(adv.yogas.found) + checkedNote; return; }
    const verdicts = evaluateYogas(rules, factsFromChart(chart, adv, dignityOf(chart)));
    const shown = verdicts.filter((v) => v.state !== "absent");
    const covered = (name) => rules.some((r) => name === r.name) || name.startsWith("Kemadruma");
    const rest = adv.yogas.found.filter((y) => !covered(y.name));
    const L = {
      rule: tx("Rule (from yogas.json)", "नियम (yogas.json से)", "नियम (yogas.json वरून)", "விதி (yogas.json இலிருந்து)"),
      facts: tx("Chart facts", "कुंडली के तथ्य", "कुंडलीतील तथ्ये", "ஜாதக உண்மைகள்"),
      cancel: tx("Cancellation (bhanga)", "भंग (cancellation)", "भंग (रद्दीकरण)", "பங்கம் (ரத்து)"),
      source: tx("Source", "स्रोत", "स्रोत", "மூலம்"),
      stands: tx("Stands", "बनता है", "बनतो", "நிற்கிறது"),
      cancelled: tx("Formed but cancelled", "बना पर भंग", "बनला पण भंग झाला", "உருவானது ஆனால் ரத்தானது"),
      none: tx("No yogas from the checked list were found.", "जाँची गई सूची से कोई योग नहीं मिला।", "तपासलेल्या यादीतून कोणताही योग मिळाला नाही.", "சோதித்த பட்டியலிலிருந்து எந்த யோகமும் கிடைக்கவில்லை."),
      legacyHead: tx("Also found by the extended checks (formulations not in the auditable rule file)", "विस्तारित जाँचों से भी मिले (ये सूत्र नियम-फ़ाइल में नहीं हैं)", "विस्तारित तपासण्यांनीही मिळाले (ही सूत्रे नियम-फाइलमध्ये नाहीत)", "விரிவான சோதனைகளாலும் கிடைத்தவை (இந்த சூத்திரங்கள் தணிக்கை விதி கோப்பில் இல்லை)"),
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
    const head = `<thead><tr><th>Graha</th>${MATRIX_FACTORS.map((f) => `<th>D${f}<span class="mx-sub">${VARGA_NAMES[f]}</span></th>`).join("")}<th>${tx("Flags", "विशेष", "विशेष", "குறிகள்")}</th></tr></thead>`;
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
      return `<tr data-mx="${esc(r.name)}"><th scope="row">${r.name === "Lagna" ? (tx("Lagna", "लग्न", "लग्न", "லக்னம்")) : planetName(r.name)}</th>${cells}<td class="mx-flags">${flags || "—"}</td></tr>`;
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
  for (let p = 0; p < 8; p++) {
    pin += `<tr><td>${planetName(bavNames[p])}</td><td class="num">${det.raasiPindas[p]}</td><td class="num">${det.grahaPindas[p]}</td><td class="num"><strong>${det.sodhyaPindas[p]}</strong></td></tr>`;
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
    ? `<p><strong>${tx("Manglik Dosha: present by placement", "मांगलिक दोष: स्थिति से उपस्थित", "मांगलिक दोष: स्थितीवरून उपस्थित", "செவ்வாய் தோஷம்: நிலையால் உள்ளது")}</strong> (${esc(m.hits.join("; "))}).</p>` +
      (m.cancellations.length
        ? `<p><strong>${tx("Cancellations that apply:", "लागू भंग (रद्दीकरण):", "लागू भंग (रद्दीकरण):", "பொருந்தும் ரத்துகள்:")}</strong></p><ul>${m.cancellations.map((c) => `<li>${esc(c)}</li>`).join("")}</ul><p>${tx("With these classical cancellations, the dosha is read as <strong>cancelled / not effective</strong>.", "इन शास्त्रीय भंगों के साथ दोष <strong>रद्द / अप्रभावी</strong> माना जाता है।", "या शास्त्रीय भंगांसह दोष <strong>रद्द / अप्रभावी</strong> मानला जातो.", "இந்த சாஸ்திர ரத்துகளுடன் தோஷம் <strong>ரத்தானது / பலனற்றது</strong> என்று கொள்ளப்படுகிறது.")}</p>`
        : `<p>${tx("No classical cancellation from the checked list applies.", "जाँची गई सूची से कोई शास्त्रीय भंग लागू नहीं होता।", "तपासलेल्या यादीतील कोणताही शास्त्रीय भंग लागू होत नाही.", "சோதித்த பட்டியலிலிருந்து எந்த சாஸ்திர ரத்தும் பொருந்தவில்லை.")}</p>`) +
      `<p class="note-text">${esc(m.reason)}</p>`
    : `<p><strong>${tx("Manglik Dosha: not present.", "मांगलिक दोष: उपस्थित नहीं।", "मांगलिक दोष: उपस्थित नाही.", "செவ்வாய் தோஷம்: இல்லை.")}</strong></p><p class="note-text">${esc(m.reason)}</p>`;
  const ks = dz.kaalSarp;
  const ksHtml = ks.present
    ? `<p><strong>${tx("Kaal Sarp Dosha: present", "काल सर्प दोष: उपस्थित", "काल सर्प दोष: उपस्थित", "கால சர்ப்ப தோஷம்: உள்ளது")} — ${esc(ks.type)}.</strong></p><p class="note-text">${esc(ks.reason)}</p>`
    : `<p><strong>${tx("Kaal Sarp Dosha: not present.", "काल सर्प दोष: उपस्थित नहीं।", "काल सर्प दोष: उपस्थित नाही.", "கால சர்ப்ப தோஷம்: இல்லை.")}</strong></p><p class="note-text">${esc(ks.reason)}</p>`;
  const pd = dz.pitra;
  const pdHtml = `<p><strong>${tx("Pitra Dosha", "पितृ दोष", "पितृ दोष", "பித்ரு தோஷம்")}: ${pd.present ? (tx("present by the definition below", "नीचे दी परिभाषा से उपस्थित", "खाली दिलेल्या व्याख्येने उपस्थित", "கீழுள்ள வரையறையால் உள்ளது")) : (tx("not present by the definition below", "नीचे दी परिभाषा से उपस्थित नहीं", "खाली दिलेल्या व्याख्येने उपस्थित नाही", "கீழுள்ள வரையறையால் இல்லை"))}.</strong></p>` +
    (pd.reasons.length ? `<ul>${pd.reasons.map((r) => `<li>${esc(r)}</li>`).join("")}</ul>` : "") +
    `<p class="note-text">${esc(pd.definition)}</p>`;
  $("doshaBlock").innerHTML = `<h3>${tx("Manglik (Mangal Dosha)", "मांगलिक (मंगल दोष)", "मांगलिक (मंगळ दोष)", "செவ்வாய் தோஷம் (மங்கள் தோஷம்)")}</h3>${manglikHtml}<h3>${tx("Kaal Sarp", "काल सर्प", "काल सर्प", "கால சர்ப்பம்")}</h3>${ksHtml}<h3>${tx("Pitra Dosha", "पितृ दोष", "पितृ दोष", "பித்ரு தோஷம்")}</h3>${pdHtml}`;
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
const PHASE_NAMES_I18N = {
    hi: {
    "Sade Sati — first phase (Saturn in the sign before your Moon sign)": "साढ़े साती — पहला चरण (शनि आपकी चंद्र राशि से पहले वाली राशि में)",
    "Sade Sati — second (peak) phase (Saturn over your Moon sign)": "साढ़े साती — दूसरा (शिखर) चरण (शनि आपकी चंद्र राशि पर)",
    "Sade Sati — third phase (Saturn in the sign after your Moon sign)": "साढ़े साती — तीसरा चरण (शनि आपकी चंद्र राशि के बाद वाली राशि में)",
    "Dhaiya — Saturn 4th from your Moon sign (Kantaka Shani)": "ढैया — शनि आपकी चंद्र राशि से चौथे भाव में (कंटक शनि)",
    "Dhaiya — Saturn 8th from your Moon sign (Ashtama Shani)": "ढैया — शनि आपकी चंद्र राशि से आठवें भाव में (अष्टम शनि)",
    },
    mr: {
    "Sade Sati — first phase (Saturn in the sign before your Moon sign)": "साडेसाती — पहिला टप्पा (शनि तुमच्या चंद्र राशीच्या आधीच्या राशीत)",
    "Sade Sati — second (peak) phase (Saturn over your Moon sign)": "साडेसाती — दुसरा (शिखर) टप्पा (शनि तुमच्या चंद्र राशीवर)",
    "Sade Sati — third phase (Saturn in the sign after your Moon sign)": "साडेसाती — तिसरा टप्पा (शनि तुमच्या चंद्र राशीनंतरच्या राशीत)",
    "Dhaiya — Saturn 4th from your Moon sign (Kantaka Shani)": "ढैय्या — शनि तुमच्या चंद्र राशीपासून चौथ्या भावात (कंटक शनि)",
    "Dhaiya — Saturn 8th from your Moon sign (Ashtama Shani)": "ढैय्या — शनि तुमच्या चंद्र राशीपासून आठव्या भावात (अष्टम शनि)",
    },
    ta: {
    "Sade Sati — first phase (Saturn in the sign before your Moon sign)": "ஏழரைச் சனி — முதல் கட்டம் (சனி உங்கள் சந்திர ராசிக்கு முந்தைய ராசியில்)",
    "Sade Sati — second (peak) phase (Saturn over your Moon sign)": "ஏழரைச் சனி — இரண்டாம் (உச்ச) கட்டம் (சனி உங்கள் சந்திர ராசியின் மீது)",
    "Sade Sati — third phase (Saturn in the sign after your Moon sign)": "ஏழரைச் சனி — மூன்றாம் கட்டம் (சனி உங்கள் சந்திர ராசிக்கு அடுத்த ராசியில்)",
    "Dhaiya — Saturn 4th from your Moon sign (Kantaka Shani)": "டையா — சனி உங்கள் சந்திர ராசியிலிருந்து நான்காம் பாவத்தில் (கண்டக சனி)",
    "Dhaiya — Saturn 8th from your Moon sign (Ashtama Shani)": "டையா — சனி உங்கள் சந்திர ராசியிலிருந்து எட்டாம் பாவத்தில் (அஷ்டம சனி)",
    },
  };
  const phaseHi = (ph) => (PHASE_NAMES_I18N[lang] || {})[ph] || ph;
  $("sadesatiBlock").innerHTML =
    `<p>${tx("Moon sign", "चंद्र राशि", "चंद्र राशी", "சந்திர ராசி")}: <strong>${signName(moon.sign)}</strong>. ${ss.current ? `${tx("Running now", "अभी चल रही है", "सध्या सुरू आहे", "இப்போது நடக்கிறது")}: <strong>${esc(phaseHi(ss.current.phase))}</strong>, ${fmtDate(ss.current.from)} – ${fmtDate(ss.current.to)}.` : (tx("No Sade Sati or Dhaiya period is running right now for this Moon sign.", "इस चंद्र राशि के लिए अभी कोई साढ़े साती या ढैया अवधि नहीं चल रही।", "या चंद्र राशीसाठी सध्या कोणताही साडेसाती किंवा ढैय्या कालावधी सुरू नाही.", "இந்த சந்திர ராசிக்கு இப்போது எந்த ஏழரைச் சனி அல்லது டையா காலமும் நடக்கவில்லை."))}</p>` +
    (rows.length ? `<table class="kv-table"><thead><tr><th>${tx("Period", "अवधि", "कालावधी", "காலம்")}</th><th>${tx("From", "से", "पासून", "முதல்")}</th><th>${tx("To", "तक", "पर्यंत", "வரை")}</th></tr></thead><tbody>` +
      rows.map((p) => `<tr${p.active ? ' class="current"' : ""}><td>${esc(phaseHi(p.phase))}${p.active ? " ●" : ""}</td><td>${fmtDate(p.from)}</td><td>${fmtDate(p.to)}</td></tr>`).join("") + `</tbody></table>` : "") +
    `<p class="note-text">${tx("Dates are computed from Saturn's actual sign changes (Lahiri) and can shift by a few days around retrograde crossings. Classical texts treat these as periods for patience and steady work — not as predictions of specific events.", "तिथियाँ शनि के वास्तविक राशि परिवर्तनों (लाहिरी) से गणना की गई हैं और वक्री पारगमन के आसपास कुछ दिन इधर-उधर हो सकती हैं। शास्त्रीय ग्रंथ इन्हें धैर्य और स्थिर कार्य की अवधि मानते हैं — किसी विशिष्ट घटना की भविष्यवाणी नहीं।", "तारखा शनिच्या वास्तविक राशी बदलांवरून (लाहिरी) गणल्या आहेत आणि वक्री पारगमनांभोवती काही दिवस इकडे-तिकडे होऊ शकतात. शास्त्रीय ग्रंथ हे धैर्य आणि स्थिर कामाचे कालावधी मानतात — कोणत्याही विशिष्ट घटनेचे भाकीत नाही.", "தேதிகள் சனியின் உண்மையான ராசி மாற்றங்களிலிருந்து (லாஹிரி) கணக்கிடப்படுகின்றன, வக்ர கடப்புகளைச் சுற்றி சில நாட்கள் மாறலாம். சாஸ்திர நூல்கள் இவற்றை பொறுமை மற்றும் நிலையான வேலைக்கான காலங்களாகக் கருதுகின்றன — குறிப்பிட்ட நிகழ்வுகளின் கணிப்புகள் அல்ல.")}</p>`;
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
  if (c.lagna.boundaryDist < 1) warns.push(tx("Lagna is in Sandhi (within 1° of a sign edge)", "लग्न संधि पर है", "लग्न संधीवर आहे", "லக்னம் சந்தியில் உள்ளது (ராசி விளிம்பிலிருந்து 1° க்குள்)"));
  if (moon.boundaryDist < 1) warns.push(tx("Moon is in Sandhi (within 1° of a sign edge)", "चंद्र संधि पर है", "चंद्र संधीवर आहे", "சந்திரன் சந்தியில் உள்ளார் (ராசி விளிம்பிலிருந்து 1° க்குள்)"));
  if (c.lagna.sign !== lastChart.lagna.sign) warns.push(tx("Lagna sign changes at this offset", "लग्न राशि बदल जाती है", "लग्न राशी या ऑफसेटवर बदलते", "இந்த ஆஃப்செட்டில் லக்ன ராசி மாறுகிறது"));
  if (moon.sign !== lastChart.grahas.find((g) => g.name === "Moon").sign) warns.push(tx("Moon sign changes at this offset — the dasha sequence changes", "चंद्र राशि बदल जाती है — दशा बदल जाएगी", "चंद्र राशी बदलते — दशा क्रम बदलेल", "சந்திர ராசி மாறுகிறது — தசை வரிசை மாறும்"));
  $("ovSensWarn").innerHTML = warns.length ? warns.map((w) => `<span class="tag tag-edge">${esc(w)}</span>`).join(" ") : (tx("No Sandhi warning at this offset.", "इस ऑफ़सेट पर कोई संधि चेतावनी नहीं।", "या ऑफसेटवर कोणताही संधी इशारा नाही.", "இந்த ஆஃப்செட்டில் சந்தி எச்சரிக்கை இல்லை."));
  $("ovSensState").textContent = off === 0
    ? (tx("Showing the entered birth time.", "दर्ज किया गया समय दिख रहा है।", "नोंदवलेली जन्मवेळ दिसत आहे.", "உள்ளிட்ட பிறந்த நேரம் காட்டப்படுகிறது."))
    : (tx("Preview only — not applied. The main chart still shows the entered birth time.", "पूर्वावलोकन — लागू नहीं हुआ। मुख्य कुंडली अभी भी दर्ज समय की है।", "फक्त पूर्वावलोकन — लागू झालेले नाही. मुख्य कुंडली अजूनही नोंदवलेल्या वेळेचीच आहे.", "முன்னோட்டம் மட்டுமே — பயன்படுத்தப்படவில்லை. முக்கிய ஜாதகம் இன்னும் உள்ளிட்ட நேரத்தையே காட்டுகிறது."));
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
    `KP (Krishnamurti Paddhati) is a 20th-century system, not classical BPHS. It is a separate system with its own ayanamsa — shown openly: <strong>KP ayanamsa ${kp.ayanamsa.toFixed(4)}°</strong> (Krishnamurti), Placidus cusps. Star and sub lords use the standard Vimshottari-proportional subdivision, verified against PyJHora's KP tables (21/21 points). Node: ${esc(kp.nodeConvention||"Mean node")}. Birth seconds are included.${kp.polarWarning?` <strong>${esc(kp.polarWarning)}</strong>`:""} The kpastro package was not available for cross-checking and is not used.`;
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
// Deep-link guard: the on-load profile restore passes keepView when the
// visitor arrived on a non-Calculator view (/#matching, /#daily,
// /#method, /#astro, /#sec-…), so restoring their chart in the
// background must not yank them to Calculator or rewrite the hash.
// Set at every compute entry, consumed by renderAll (same discipline
// as pendingResultScroll).
let pendingKeepView = false;

async function computeFromForm(fromSample = false, opts = {}) {
  pendingResultScroll = opts.scroll !== false;
  pendingKeepView = !!opts.keepView;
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
  // Swiss Ephemeris 3's built-in ephemeris covers 1200–2400 with no
  // fallback approximation: refuse out-of-range births up front with
  // the reason, instead of failing mid-calculation.
  try { validateChartInput({year:y,month:mo,day:d,hour:hh,minute:mm,tzOffsetMinutes:0,lat,lon}); }
  catch(e){ status.textContent=e.message; return; }
  const tzWarn = tzTimeWarning("main",y,mo,d,hh,mm);
  // Historical offset: if the picked place carries an IANA zone, the
  // offset for THIS birth date comes from the tz database (DST and
  // historical rules included); otherwise the selected fixed offset.
  const tzMins = offsetForForm("main", "tzSelect", y, mo, d, hh, mm);
  const btn = $("submitBtn");
  btn.disabled = true;
  status.textContent = "Calculating on this device…";
  kvSkeleton("chartSkeleton", true, $("kundliForm"));
  try {
    // Switch to the Calculator view synchronously, before the first
    // await — a generate clicked from any other view must land the
    // user here immediately (the chart itself follows when ready).
    // The starting view is remembered so renderAll does not yank the
    // user back if they deliberately navigate elsewhere while the
    // worker jobs are still running.
    viewAtGenerateStart = currentView;
    if (!opts.keepView && currentView !== "calculator") setView("calculator", { scroll: false });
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
    publishChartSnapshot(chart);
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
    const engineStatus = $("engineStatus");
    if (engineStatus) { engineStatus.textContent = "Calculation engine ready · on this device"; engineStatus.dataset.state = "ready"; engineStatus.hidden = true; }
    status.textContent = tzWarn || (fromSample ? "Sample birth data calculated live on this device." : "");
  } catch (err) {
    status.textContent = `Calculation failed: ${err.message}`;
    renderSampleFallback();
  } finally {
    btn.disabled = false;
    kvSkeleton("chartSkeleton", false, $("kundliForm"));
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
  $("charaTable").innerHTML = periodRows(D.chara.map((r) => ({ ...r, label: signName(r.sign) })), "Sign");
  $("kalachakraTable").innerHTML = periodRows(D.kalachakra.map((r) => ({ ...r, label: signName(r.sign) })), "Sign");
  $("sudarshanaTable").innerHTML = `<thead><tr><th>Year from</th><th>Lagna sign</th><th>Moon sign</th><th>Sun sign</th></tr></thead><tbody>` +
    D.sudarshana.map((r) => `<tr><td>${r.startDate}</td><td>${signName(r.lagnaSign)}</td><td>${signName(r.moonSign)}</td><td>${signName(r.sunSign)}</td></tr>`).join("") + "</tbody>";
  $("jaiminiLine").innerHTML = `Karakamsha (Atmakaraka in D9): <strong>${signName(SIGNS_SAFE(adv.karakamsa))}</strong> · Arudha Lagna (AL): <strong>${signName(adv.arudhas[0])}</strong> · Upapada (UL, arudha of the 12th): <strong>${signName(adv.arudhas[11])}</strong>`;
  const pName = (id) => planetName(PLANET_NAMES[id]);
  $("argalaTable").innerHTML = `<thead><tr><th>House</th><th>Sign</th><th>Argala (intervening grahas, from 2/4/5/11)</th><th>Virodhargala (obstructing, from 12/10/9/3)</th></tr></thead><tbody>` +
    argala(chart).map((r) => `<tr><td>${r.house}</td><td>${signName(r.sign)}</td><td>${r.argala.length ? r.argala.map(pName).join(", ") : "—"}</td><td>${r.virodha.length ? r.virodha.map(pName).join(", ") : "—"}</td></tr>`).join("") + "</tbody>";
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
    box.innerHTML = `<p class="note-text">${tx(`No planetary line passes within 300 km of ${where}.`, `${where} के 300 km के भीतर कोई ग्रह-रेखा नहीं है।`, `${where} च्या 300 km च्या आत कोणतीही ग्रह-रेषा नाही.`, `${where} இலிருந்து 300 km க்குள் எந்த கிரகக் கோடும் செல்லவில்லை.`)}</p>`;
    return;
  }
  box.innerHTML = `<p>${tx(`Lines within 300 km of ${where}:`, `${where} के 300 km के भीतर की रेखाएँ:`, `${where} च्या 300 km च्या आतील रेषा:`, `${where} இலிருந்து 300 km க்குள் உள்ள கோடுகள்:`)}</p>` +
    `<div class="table-scroll"><table class="kv-table"><tbody>` +
    rows.map((r) => `<tr><td>${planetName(r.name)} ${r.kind}</td><td class="note-text">${esc(ACG_KIND_GLOSS[r.kind])} · ${tx("traditional theme", "पारंपरिक विषय", "पारंपरिक विषय", "பாரம்பரிய கருப்பொருள்")}: ${esc(ACG_THEMES[r.name])}</td><td class="num">${r.distanceKm} km</td></tr>`).join("") +
    `</tbody></table></div>` +
    `<p class="note-text">${tx("The themes are the tradition's attributions, printed as such — this site makes no claim that any place is lucky or unlucky for anyone.", "ये विषय परंपरा के आरोपण हैं, वैसे ही छपे हैं — यह साइट किसी स्थान को किसी के लिए शुभ या अशुभ नहीं कहती।", "हे विषय परंपरेचे आरोपण आहेत, तसेच छापले आहेत — ही साइट कोणतेही ठिकाण कोणासाठीही शुभ किंवा अशुभ असल्याचा दावा करत नाही.", "இந்தக் கருப்பொருள்கள் மரபின் கூற்றுகள், அப்படியே அச்சிடப்பட்டுள்ளன — எந்த இடமும் யாருக்கும் நல்லது அல்லது கெட்டது என்று இந்த தளம் சொல்லவில்லை.")}</p>`;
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
  const base = `${Math.floor(r.day)} ${(MONTHS_BY_LANG[lang]||MONTHS)[r.month - 1]} ${r.year}`;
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
      <summary>${planetName(t)} — ${rs.length} ${tx("crossings", "पारगमन", "पारगमने", "கடப்புகள்")}</summary>
      <div class="table-scroll"><table class="kv-table"><thead><tr>
        <th>${tx("Date &amp; time (local)", "तिथि व समय (स्थानीय)", "तारीख व वेळ (स्थानिक)", "தேதி & நேரம் (உள்ளூர்)")}</th><th>${tx("Natal point", "जन्म बिंदु", "जन्म बिंदू", "பிறப்புப் புள்ளி")}</th><th>${tx("Natal degree", "जन्म डिग्री", "जन्म अंश", "பிறப்பு பாகை")}</th><th>${tx("Motion", "गति", "गती", "இயக்கம்")}</th>
      </tr></thead><tbody>
      ${rs.map((r) => `<tr><td>${fmtJdLocal(r.jd)}</td><td>${planetName(r.point)}</td><td>${posStr(r.pointAbs)}</td><td>${r.retrograde ? (tx("Retrograde (R)", "वक्री (R)", "वक्री (R)", "வக்ரம் (R)")) : (tx("Direct", "मार्गी", "मार्गी", "நேர்கதி"))}</td></tr>`).join("")}
      </tbody></table></div>
    </details>`).join("");
}

function renderPhaseA(chart) {
  if (!lastPhaseA || !lastInput) return;
  const PA = lastPhaseA;
  renderTriggers();
  // Eclipse hits (lifetime)
  const hits = PA.eclipseHits;
  $("eclipseHitsTable").innerHTML = `<thead><tr><th>${tx("Date", "तिथि", "तारीख", "தேதி")}</th><th>${tx("Kind", "प्रकार", "प्रकार", "வகை")}</th><th>${tx("Type", "रूप", "रूप", "வகை")}</th><th>Saros</th><th>${tx("Natal point", "जन्म बिंदु", "जन्म बिंदू", "பிறப்புப் புள்ளி")}</th><th>${tx("House", "भाव", "भाव", "பாவம்")}</th><th>${tx("Orb", "कोण", "कोण", "கோணம்")}</th></tr></thead><tbody>`
    + (hits.length ? hits.map((h) => `<tr><td>${fmtJdLocal(h.jd, false)}</td><td>${h.kind === "Solar" ? (tx("Solar", "सूर्य", "सौर", "சூரிய")) : (tx("Lunar", "चंद्र", "चंद्र", "சந்திர"))}</td><td>${esc(h.type)}</td><td>${h.saros ?? "—"}${h.member ? ` #${h.member}` : ""}</td><td>${planetName(h.natalPoint)}</td><td>${h.house}</td><td>${h.orb.toFixed(2)}°</td></tr>`).join("")
      : `<tr><td colspan="7">${tx("No eclipse hits within the declared 3° orb.", "घोषित 3° कोण के भीतर कोई ग्रहण हिट नहीं।", "घोषित 3° कोणात कोणतेही ग्रहण हिट नाही.", "அறிவிக்கப்பட்ட 3° கோணத்திற்குள் கிரகண தாக்கம் இல்லை.")}</td></tr>`) + "</tbody>";
  // Ayanamsa explorer
  const expl = PA.ayanamsaExplorer;
  const cell = (row, name) => { const p = row.points.find((x) => x.name === name); return `${signName(p.sign)} ${fmtDMS(p.abs % 30)}`; };
  $("ayanamsaTable").innerHTML = `<thead><tr><th>${tx("Ayanamsa", "अयनांश", "अयनांश", "அயனாம்சம்")}</th><th>${tx("Value", "मान", "मूल्य", "மதிப்பு")}</th><th>${tx("Lagna", "लग्न", "लग्न", "லக்னம்")}</th><th>${tx("Moon", "चंद्र", "चंद्र", "சந்திரன்")}</th><th>${tx("Sun", "सूर्य", "सूर्य", "சூரியன்")}</th><th>${tx("What flips", "क्या बदलता है", "काय बदलते", "என்ன மாறுகிறது")}</th></tr></thead><tbody>`
    + expl.map((r) => `<tr><td>${esc(r.name)}</td><td>${fmtDMS(r.value)}</td><td>${cell(r, "Lagna")}</td><td>${cell(r, "Moon")}</td><td>${cell(r, "Sun")}</td><td>${[r.signFlips.length ? `${tx("sign", "राशि", "राशी", "ராசி")}: ${r.signFlips.map(planetName).join(", ")}` : "", r.nakFlips.length ? `${tx("nakshatra", "नक्षत्र", "नक्षत्र", "நட்சத்திரம்")}: ${r.nakFlips.map(planetName).join(", ")}` : "", r.subFlips.length ? `${tx("KP sub", "KP उप-स्वामी", "KP उप-स्वामी", "KP உப அதிபதி")}: ${r.subFlips.map(planetName).join(", ")}` : ""].filter(Boolean).join("; ") || "—"}</td></tr>`).join("") + "</tbody>";
  $("ayanamsaFlips").innerHTML = expl.filter((r) => r.dashaLordFlip || Math.abs(r.dashaShiftDays) >= 1).map((r) => `<p class="note-text"><strong>${esc(r.name)}:</strong> ${r.dashaLordFlip
    ? (tx(`Vimshottari starts with ${planetName(r.dashaLord)} instead of ${planetName(chart.vimshottari.startLord)}.`, `विम्शोत्तरी ${planetName(r.dashaLord)} से शुरू होती है (${planetName(chart.vimshottari.startLord)} के स्थान पर)।`, `विंशोत्तरी ${planetName(r.dashaLord)} पासून सुरू होते (${planetName(chart.vimshottari.starLord)} ऐवजी)`, `விம்சோத்தரி ${planetName(r.dashaLord)} இலிருந்து தொடங்குகிறது (${planetName(chart.vimshottari.starLord)} க்குப் பதிலாக)`))
    : (tx(`Vimshottari start shifts by ${Math.abs(Math.round(r.dashaShiftDays))} days ${r.dashaShiftDays > 0 ? "later" : "earlier"}.`, `विम्शोत्तरी की शुरुआत ${Math.abs(Math.round(r.dashaShiftDays))} दिन ${r.dashaShiftDays > 0 ? "आगे" : "पीछे"} खिसकती है।`, `विंशोत्तरीची सुरुवात ${Math.abs(Math.round(r.dashaShiftDays))} दिवसांनी ${r.dashaShiftDays > 0 ? "मागे" : "पुढे"} सरकते`, `விம்சோத்தரி தொடக்கம் ${Math.abs(Math.round(r.dashaShiftDays))} நாட்கள் ${r.dashaShiftDays > 0 ? "பின்னால்" : "முன்னால்"} நகர்கிறது`))}</p>`).join("");
  $("ayanamsaFlips").innerHTML += explainLink("/guides/ayanamsa-why-lahiri", "Ayanamsa — why Lahiri? Lahiri, KP and Raman compared", "अयनांश — लाहिड़ी क्यों? लाहिड़ी, KP और रमन की तुलना", "अयनांश — लाहिरी का? लाहिरी, KP आणि रमण यांची तुलना", "அயனாம்சம் — ஏன் லாஹிரி? லாஹிரி, KP மற்றும் ரமணன் ஒப்பீடு")
    + explainLink("/guides/mean-node-vs-true-node", "Mean node vs true node for Rahu and Ketu", "राहु-केतु के लिए माध्य नोड बनाम सत्य नोड", "राहू-केतूसाठी मध्य नोड विरुद्ध सत्य नोड", "ராகு-கேதுவுக்கான சராசரி முனை மற்றும் உண்மை முனை");
  // Fixed stars
  const fstars = PA.fixedStars;
  $("starsBlock").innerHTML = (fstars.hits.length
    ? `<div class="table-scroll"><table class="kv-table"><thead><tr><th>${tx("Star", "तारा", "तारा", "நட்சத்திரம்")}</th><th>${tx("Mag", "परिमाण", "परिमाण", "அளவு")}</th><th>${tx("Natal point", "जन्म बिंदु", "जन्म बिंदू", "பிறப்புப் புள்ளி")}</th><th>${tx("Orb used", "प्रयुक्त कोण", "वापरलेला कोण", "பயன்படுத்திய கோணம்")}</th><th>${tx("Exact separation", "सटीक दूरी", "अचूक अंतर", "சரியான இடைவெளி")}</th></tr></thead><tbody>`
      + fstars.hits.map((h) => `<tr><td>${esc(h.star)}</td><td>${h.mag.toFixed(2)}</td><td>${planetName(h.point)}</td><td>${h.orb}°</td><td>${h.sep.toFixed(2)}°</td></tr>`).join("") + "</tbody></table></div>"
    : `<p class="muted">${tx("No conjunction within the declared orbs.", "घोषित कोणों के भीतर कोई युति नहीं।", "घोषित कोणांत कोणतीही युती नाही.", "அறிவிக்கப்பட்ட கோணங்களுக்குள் எந்த இணைவும் இல்லை.")}</p>`)
    + `<details class="trig-group"><summary>${tx("All 15 star positions", "सभी 15 तारों की स्थितियाँ", "सर्व 15 ताऱ्यांच्या स्थिती", "அனைத்து 15 நட்சத்திரங்களின் நிலைகள்")}</summary><div class="table-scroll"><table class="kv-table"><thead><tr><th>${tx("Star", "तारा", "तारा", "நட்சத்திரம்")}</th><th>${tx("Position (sidereal)", "स्थिति (राशिचक्र)", "स्थिती (राशिचक्र)", "நிலை (ராசிச் சக்கரம்)")}</th><th>${tx("Mag", "परिमाण", "परिमाण", "அளவு")}</th></tr></thead><tbody>`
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
  $("lifeBandsTable").innerHTML = `<thead><tr><th>${tx("Band", "बैंड", "पट्टा", "பட்டை")}</th><th>${tx("Systems changing together", "एक साथ बदलने वाली पद्धतियाँ", "एकत्र बदलणाऱ्या पद्धती", "ஒன்றாக மாறும் முறைகள்")}</th></tr></thead><tbody>`
    + (map.bands.length ? map.bands.map((b) => `<tr><td>${fmtJdLocal(b.fromJd, false)}${b.toJd > b.fromJd ? ` → ${fmtJdLocal(b.toJd, false)}` : ""}</td><td>${b.members.map((m) => `${esc(m.system)} → ${esc(m.label)} (${fmtJdLocal(m.jd, false)})`).join("; ")}</td></tr>`).join("")
      : `<tr><td colspan="2">${tx("No bands within the declared 183-day window.", "घोषित 183-दिन खिड़की में कोई बैंड नहीं।", "घोषित 183-दिवस खिडकीत कोणताही पट्टा नाही.", "அறிவிக்கப்பட்ட 183-நாள் சாளரத்தில் பட்டைகள் இல்லை.")}</td></tr>`) + "</tbody>";
  // Declinations
  const decl = PA.declinations;
  const obl = decl.find((d) => d.name === "__obliquity");
  const fmtDec = (d) => `${d >= 0 ? "+" : "−"}${fmtDMS(Math.abs(d))} ${d >= 0 ? "N" : "S"}`;
  $("declTable").innerHTML = `<thead><tr><th>${tx("Graha", "ग्रह", "ग्रह", "கிரகம்")}</th><th>${tx("Declination", "क्रांति", "क्रांती", "கிராந்தி")}</th><th>${tx("Out of bounds?", "सीमा-बाहर?", "सीमा-बाहेर?", "எல்லைக்கு வெளியே?")}</th></tr></thead><tbody>`
    + decl.filter((d) => d.name !== "__obliquity").map((d) => `<tr><td>${planetName(d.name)}</td><td>${fmtDec(d.declination)}</td><td>${d.outOfBounds ? (tx("Yes", "हाँ", "होय", "ஆம்")) : "—"}</td></tr>`).join("")
    + `</tbody><caption class="note-text">${tx("Obliquity of the date", "इस तिथि की तिर्यकता", "या तारखेची तिर्यकता", "இந்த தேதியின் சாய்வு")}: ${fmtDMS(obl.declination)}</caption>`;
  // Lifetime Sade Sati
  const ss = PA.sadeSatiLifetime;
  const SS_NAME_MAPS = {
    hi: [["Sade Sati · phase 1", "साढ़े साती · चरण 1"], ["Sade Sati · phase 2 (peak)", "साढ़े साती · चरण 2 (चरम)"], ["Sade Sati · phase 3", "साढ़े साती · चरण 3"], ["Kantaka Shani (4th from Moon)", "कंटक शनि (चंद्र से चतुर्थ)"], ["Ashtama Shani (8th from Moon)", "अष्टम शनि (चंद्र से अष्टम)"]],
    mr: [["Sade Sati · phase 1", "साडेसाती · टप्पा 1"], ["Sade Sati · phase 2 (peak)", "साडेसाती · टप्पा 2 (शिखर)"], ["Sade Sati · phase 3", "साडेसाती · टप्पा 3"], ["Kantaka Shani (4th from Moon)", "कंटक शनि (चंद्रापासून चौथा)"], ["Ashtama Shani (8th from Moon)", "अष्टम शनि (चंद्रापासून आठवा)"]],
    ta: [["Sade Sati · phase 1", "ஏழரைச் சனி · கட்டம் 1"], ["Sade Sati · phase 2 (peak)", "ஏழரைச் சனி · கட்டம் 2 (உச்சம்)"], ["Sade Sati · phase 3", "ஏழரைச் சனி · கட்டம் 3"], ["Kantaka Shani (4th from Moon)", "கண்டக சனி (சந்திரனிலிருந்து நான்காம்)"], ["Ashtama Shani (8th from Moon)", "அஷ்டம சனி (சந்திரனிலிருந்து எட்டாம்)"]],
  };
  const ssName = (k) => { let out = k; for (const [a, b] of SS_NAME_MAPS[lang] || []) out = out.split(a).join(b); return out; };
  $("sadeLifeTable").innerHTML = `<thead><tr><th>${tx("Window", "खिड़की", "खिडकी", "சாளரம்")}</th><th>${tx("From", "से", "पासून", "முதல்")}</th><th>${tx("To", "तक", "पर्यंत", "வரை")}</th></tr></thead><tbody>`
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
  $("stationsTable").innerHTML = `<thead><tr><th>${tx("Date &amp; time (UT)", "तिथि व समय (UT)", "तारीख व वेळ (UT)", "தேதி & நேரம் (UT)")}</th><th>${tx("Graha", "ग्रह", "ग्रह", "கிரகம்")}</th><th>${tx("Turns", "मुड़ता है", "वळते", "திரும்புகிறது")}</th></tr></thead><tbody>`
    + (cal.stations.length ? cal.stations.map((s) => `<tr><td>${fmtJdLocal(s.jd - lastInput.tzOffsetMinutes / 1440)}</td><td>${planetName(s.planet)}</td><td>${s.toRetrograde ? (tx("Retrograde", "वक्री", "वक्री", "வக்ரம்")) : (tx("Direct", "मार्गी", "मार्गी", "நேர்கதி"))}</td></tr>`).join("") : `<tr><td colspan="3">—</td></tr>`) + "</tbody>";
  $("combustionTable").innerHTML = `<thead><tr><th>${tx("Graha", "ग्रह", "ग्रह", "கிரகம்")}</th><th>${tx("From", "से", "पासून", "முதல்")}</th><th>${tx("To", "तक", "पर्यंत", "வரை")}</th></tr></thead><tbody>`
    + (cal.combustion.length ? cal.combustion.map((w) => `<tr><td>${planetName(w.planet)}</td><td>${fmtJdLocal(w.fromJd, false)}</td><td>${fmtJdLocal(w.toJd, false)}</td></tr>`).join("") : `<tr><td colspan="3">—</td></tr>`) + "</tbody>";
  $("yuddhaTable").innerHTML = `<thead><tr><th>${tx("Pair", "युग्म", "जोडी", "ஜோடி")}</th><th>${tx("From", "से", "पासून", "முதல்")}</th><th>${tx("To", "तक", "पर्यंत", "வரை")}</th><th>${tx("Closest", "न्यूनतम दूरी", "सर्वात जवळ", "மிக அருகில்")}</th><th>${tx("Winner (northern rule)", "विजेता (उत्तर नियम)", "विजेता (उत्तर नियम)", "வெற்றியாளர் (வடக்கு விதி)")}</th></tr></thead><tbody>`
    + (cal.yuddha.length ? cal.yuddha.map((w) => `<tr><td>${planetName(w.a)} × ${planetName(w.b)}</td><td>${fmtJdLocal(w.fromJd, false)}</td><td>${fmtJdLocal(w.toJd, false)}</td><td>${w.min.toFixed(2)}° (${fmtJdLocal(w.minJd, false)})</td><td>${planetName(w.winner)}</td></tr>`).join("") : `<tr><td colspan="5">${tx("No yuddha window this year.", "इस वर्ष कोई युद्ध खिड़की नहीं।", "या वर्षी कोणतीही युद्ध खिडकी नाही.", "இந்த ஆண்டு யுத்த சாளரம் இல்லை.")}</td></tr>`) + "</tbody>";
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
  $("masaTable").innerHTML = `<thead><tr><th>${tx("Month", "महीना", "महिना", "மாதம்")}</th><th>${tx("Starts (local)", "शुरू (स्थानीय)", "सुरू (स्थानिक)", "தொடங்குகிறது (உள்ளூர்)")}</th><th>${tx("Monthly Lagna", "मास लग्न", "मास लग्न", "மாத லக்னம்")}</th><th>${tx("Muntha", "मुंथा", "मुंथा", "முந்தா")}</th><th>${tx("Masesha (Muntha lord)", "मासेश (मुंथा-स्वामी)", "मासेश (मुंथा-स्वामी)", "மாசேசன் (முந்தா அதிபதி)")}</th></tr></thead><tbody>`
    + lastMasa.map((m) => `<tr><td>${m.month}</td><td>${fmtJdLocal(m.jd)}</td><td>${posStr(m.chart.lagna.abs)}</td><td>${signName(m.munthaSign)}</td><td>${planetName(m.munthaLord)}</td></tr>`).join("") + "</tbody>";
  const sel = $("masaMonth");
  const prev = sel.value;
  sel.innerHTML = lastMasa.map((m) => `<option value="${m.month}">${tx("Month", "महीना", "महिना", "மாதம்")} ${m.month} — ${fmtJdLocal(m.jd, false)}</option>`).join("");
  sel.value = prev && lastMasa.some((m) => String(m.month) === prev) ? prev : "1";
  renderMasaChart();
}
function renderMasaChart() {
  if (!lastMasa) return;
  const m = lastMasa.find((x) => String(x.month) === ($("masaMonth").value || "1")) || lastMasa[0];
  $("masaChartHolder").innerHTML = renderChartSvg(state.style, occupantsFor(m.chart, "D1"));
  $("masaGrahaTable").innerHTML = `<thead><tr><th>${tx("Graha", "ग्रह", "ग्रह", "கிரகம்")}</th><th>${tx("Position", "स्थिति", "स्थिती", "நிலை")}</th></tr></thead><tbody>`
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
  $("varshaReturnLine").innerHTML = `Solar return for the year beginning at age <strong>${C}</strong>: <strong>${res.returnDate}</strong> (local time at the birth place). Varsha Lagna: <strong>${signName(annual.lagna.sign)}</strong>.`;
  $("varshaChartHolder").innerHTML = renderChartSvg(state.style, occupantsFor(annual, "D1"));
  $("varshaTable").innerHTML = `<thead><tr><th>Graha</th><th>Sign</th><th>Degree</th></tr></thead><tbody>` +
    annual.grahas.map((g) => `<tr><td>${planetName(g.name)}</td><td>${signName(g.sign)}</td><td class="num">${fmtDMS(g.degree)}</td></tr>`).join("") + "</tbody>";
  const muntha = (chart.lagna.sign + C) % 12;
  $("munthaLine").innerHTML = `Muntha: <strong>${signName(muntha)}</strong> (birth Lagna ${signName(chart.lagna.sign)} advanced ${C} sign${C === 1 ? "" : "s"}), in house ${((muntha - annual.lagna.sign + 12) % 12) + 1} of the annual chart.`;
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
  // S3 empty state: explanatory copy + Load disabled when there is
  // nothing to load (the note is visible by default in the HTML so
  // the shell fallback also shows it; this hides it once profiles
  // exist).
  const emptyNote = $("profileEmptyNote");
  if (emptyNote) emptyNote.hidden = list.length > 0;
  const loadBtn = $("profileLoadBtn");
  if (loadBtn) loadBtn.disabled = list.length === 0;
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

function profileSay(en, hi, mr, ta) {
  const el = $("profileStatus");
  if (el) el.textContent = tx(en, hi, mr, ta);
}

// Every successful generation becomes the active profile, so a
// returning visitor finds their chart again (restored on load below).
function rememberActiveProfile() {
  if (window.__kvFromShareLink) return; // never silently persist a share-link recipient's chart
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
  profileSay(`Loaded profile: ${p.name}`, `प्रोफ़ाइल लोड हुई: ${p.name}`, `प्रोफ़ाइल लोड झाली: ${p.name}`, `சுயவிவரம் ஏற்றப்பட்டது: ${p.name}`);
  if (generate) computeFromForm();
}

// On a plain visit (no share link), restore the active profile so the
// visitor's chart is simply there again — computed on this device.
function restoreActiveProfile() {
  const p = getActiveProfile(profileStore);
  if (!p) return;
  fillFormFromProfile(p);
  // A deep link wins over the restore: arriving on /#matching (etc.)
  // or a Method section (/#sec-…) keeps that view and hash while the
  // chart regenerates behind it. A plain visit (no hash, #top,
  // #result) still restores straight to Calculator with the chart.
  const v = viewFromHash(location.hash);
  const keepView = (v !== null && v !== "calculator") || location.hash.startsWith("#sec-");
  computeFromForm(false, { scroll: false, keepView });
}

{
  $("profileSaveBtn")?.addEventListener("click", () => {
    const p = readFormProfile($("profileNameInput").value || undefined);
    if (!p) { profileSay("Fill in the date, time and place first.", "पहले तिथि, समय और स्थान भरें।", "आधी तारीख, वेळ आणि ठिकाण भरा.", "முதலில் தேதி, நேரம் மற்றும் இடத்தை நிரப்பவும்."); return; }
    p.id = newProfileId(); // an explicit Save always creates a named entry
    formProfileId = p.id;
    upsertProfile(profileStore, p);
    setActiveId(profileStore, p.id);
    paintProfileSelects();
    const lib = $("profileLibSelect"); if (lib) lib.value = p.id;
    profileSay(`Profile saved on this device: ${p.name}`, `प्रोफ़ाइल इस डिवाइस पर सहेजी गई: ${p.name}`, `प्रोफ़ाइल या डिव्हाइसवर जतन झाली: ${p.name}`, `சுயவிவரம் இந்த சாதனத்தில் சேமிக்கப்பட்டது: ${p.name}`);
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
    if (!id || !name) { profileSay("Pick a profile and type its new name first.", "पहले प्रोफ़ाइल चुनें और नया नाम लिखें।", "आधी प्रोफ़ाइल निवडा आणि तिचे नवीन नाव लिहा.", "முதலில் ஒரு சுயவிவரத்தைத் தேர்ந்தெடுத்து அதன் புதிய பெயரை எழுதவும்."); return; }
    if (renameProfile(profileStore, id, name)) {
      paintProfileSelects();
      profileSay(`Renamed to: ${name}`, `नया नाम: ${name}`, `नवीन नाव: ${name}`, `புதிய பெயர்: ${name}`);
    }
  });
  $("profileDeleteBtn")?.addEventListener("click", () => {
    const id = $("profileLibSelect")?.value;
    if (!id) return;
    const p = loadProfiles(profileStore).find((x) => x.id === id);
    deleteProfile(profileStore, id);
    if (formProfileId === id) formProfileId = null;
    paintProfileSelects();
    profileSay(`Profile deleted from this device: ${p ? p.name : id}`, `प्रोफ़ाइल इस डिवाइस से हटाई गई: ${p ? p.name : id}`, `प्रोफ़ाइल या डिव्हाइसवरून हटवली: ${p ? p.name : id}`, `சுயவிவரம் இந்த சாதனத்திலிருந்து நீக்கப்பட்டது: ${p ? p.name : id}`);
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
    profileSay(`Profile deleted from this device: ${p ? p.name : id}`, `प्रोफ़ाइल इस डिवाइस से हटाई गई: ${p ? p.name : id}`, `प्रोफ़ाइल या डिव्हाइसवरून हटवली: ${p ? p.name : id}`, `சுயவிவரம் இந்த சாதனத்திலிருந்து நீக்கப்பட்டது: ${p ? p.name : id}`);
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
// Swiss Ephemeris 3.02.00 (runtime swe.version(), official swe3wasm
// 3.2.0 build), whose ephemeris for 1200–2400 (JPL DE441 basis) is
// built into the WASM binary; there is no Moshier fallback, so births
// outside 1200–2399 are refused with a stated reason, not approximated.
// Printed on the folio, repeated in the print footer and in Copy Data,
// so the chart can be reproduced in any other software.
const EPH_BASIS = "JPL DE441 — Swiss Ephemeris 3 built-in ephemeris (1200–2400; births whose UTC moment is in 1200–2399, no fallback approximation outside)";
function sweVersion() {
  // Batch 1: the version string travels in the COMPUTE_CHART bundle's
  // receipt meta (read from the engine inside the worker).
  return lastReceiptMeta?.sweVersion || "3.02.00";
}
function receiptLines(chart, meta) {
  const ver = sweVersion();
  let dtSecs = null;
  dtSecs = lastReceiptMeta?.deltatSecs ?? null;
  const iana = typeof selectedIanaTz !== "undefined" ? selectedIanaTz : null;
  return {
    engine: `Swiss Ephemeris ${ver} (swe3wasm 3.2.0), running in your browser`,
    basis: EPH_BASIS,
    ayanamsa: `${chart.settings.ayanamsaName} · ${fmtDMS(chart.ayanamsa)}`,
    nodes: chart.settings.nodeConvention,
    houses: "Whole Sign (Rashi = Bhava)",
    deltaT: `Swiss Ephemeris built-in model (Stephenson / Morrison / Hohenkerk 2016, updated 2020)${dtSecs !== null ? ` · ΔT at this birth: ${dtSecs.toFixed(1)} s` : ""}`,
    tz: iana
      ? `${iana} · applied offset ${fmtTz(meta.tz)} (minute-rounded; pre-1900 local-mean-time offsets had sub-minute seconds, rounded here) · ${TZDB_SOURCE_LABEL}`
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
    `KundliVed · ${meta.name ? meta.name + " · " : ""}${meta.dateStr} ${meta.timeStr} · ${meta.placeStr} · Swiss Ephemeris ${sweVersion()} (DE441) · ${r.ayanamsa} · ${r.nodes} · Whole Sign · JD ${r.jd} · kundlived.pages.dev`;
}

// Summary rail (Phase L, Option A): the whole kundli in a few rows.
function fillRail(chart) {
  const moon = chart.grahas.find((g) => g.name === "Moon");
  $("railLagna").textContent = `${signName(chart.lagna.sign)} ${fmtDMS(chart.lagna.degree)}`;
  $("railMoon").textContent = `${signName(moon.sign)} ${fmtDMS(moon.degree)}`;
  $("railNak").textContent = `${nakName(moon.nakshatra.index)} · Pada ${moon.nakshatra.pada}`;
  $("railTithi").textContent = `${pakshaName(chart.panchanga.tithi.paksha)} ${tithiName(chart.panchanga.tithi.number - 1)} · ${varaShort(chart.panchanga.vara.index)}`;
  $("railYoga").textContent = yogaNameAt(chart.panchanga.yoga.number - 1);
  $("railKarana").textContent = karanaName(chart.panchanga.karana.name);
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
      : (tx("Not running now", "अभी नहीं चल रही", "सध्या सुरू नाही", "இப்போது நடக்கவில்லை"));
  } catch { $("railSade").textContent = "—"; }
}

let viewAtGenerateStart = null;
function renderAll(chart) {
  const keepView = pendingKeepView;
  pendingKeepView = false;
  // Only switch when the user is still where this generate started —
  // a mid-computation navigation is a deliberate choice and wins. A
  // keepView restore (deep link) never switches at all.
  if (!keepView && currentView !== "calculator" && currentView === viewAtGenerateStart) setView("calculator", { scroll: false });
  setResultTab("overview");
  $("result").hidden = false;
  $("result").classList.add("on"); // v3 CSS shows the section via .on
  kvReveal($("result"));
  const meta = lastMeta;
  const hiR = lang === "hi";
  $("folioTitle").textContent = meta.name ? `${tx("Birth Chart", "जन्म कुंडली", "जन्म कुंडली", "பிறப்பு ஜாதகம்")} — ${meta.name}` : (tx("Birth Chart", "जन्म कुंडली", "जन्म कुंडली", "பிறப்பு ஜாதகம்"));
  $("folioMeta").textContent = `${meta.dateStr} · ${meta.timeStr} · ${meta.placeStr} (${meta.lat.toFixed(4)}°, ${meta.lon.toFixed(4)}° · ${fmtTz(meta.tz)})`;
  $("sourceBadge").textContent = tx("On-device engine", "डिवाइस पर ही गणना", "डिव्हाइसवरच गणना", "சாதனத்திலேயே கணக்கீடு");
  $("sourceNote").textContent = tx("This chart was calculated live in your browser by the Swiss Ephemeris engine (swe3wasm).", "यह कुंडली आपके ब्राउज़र में ही Swiss Ephemeris इंजन (swe3wasm) से लाइव गणना की गई।", "ही कुंडली तुमच्या ब्राउझरमध्येच Swiss Ephemeris इंजिनने (swe3wasm) थेट गणली गेली.", "இந்த ஜாதகம் உங்கள் உலாவியிலேயே Swiss Ephemeris எஞ்சினால் (swe3wasm) நேரடியாகக் கணக்கிடப்பட்டது.");
  const moon = chart.grahas.find((g) => g.name === "Moon");
  const lagBd = Math.min(chart.lagna.degree, 30 - chart.lagna.degree);
  $("statLagna").innerHTML = `${signName(chart.lagna.sign)} ${fmtDMS(chart.lagna.degree)}${lagBd < 1 ? ' <em class="warn-dot" title="Lagna within 1° of a sign boundary (Sandhi)">!</em>' : ""}`;
  $("statMoon").innerHTML = `${signName(moon.sign)} ${fmtDMS(moon.degree)}${moon.boundaryDist < 1 ? ' <em class="warn-dot" title="Within 1° of sign boundary (Sandhi)">!</em>' : ""}`;
  $("statNakshatra").textContent = `${nakName(moon.nakshatra.index)} · Pada ${moon.nakshatra.pada}`;
  $("statTithi").textContent = `${pakshaName(chart.panchanga.tithi.paksha)} ${tithiName(chart.panchanga.tithi.number - 1)} · ${varaShort(chart.panchanga.vara.index)}`;
  // F4: share group — the URL carries ONLY the two sign names.
  {
    const shareUrl = `https://kundlived.pages.dev/share/${SIGNS[chart.lagna.sign].toLowerCase()}-${SIGNS[moon.sign].toLowerCase()}/`;
    const shareText = `My KundliVed combination: Lagna ${SIGNS[chart.lagna.sign]} · Moon ${SIGNS[moon.sign]} — ${shareUrl}`;
    const sg = $("shareGroup");
    if (sg) {
      sg.hidden = false;
      $("shareWhats").href = `https://wa.me/?text=${encodeURIComponent(shareText)}`;
      $("shareCopy").onclick = () => { if (navigator.clipboard) navigator.clipboard.writeText(shareUrl); showToast(tx("Link copied — it contains only the two sign names.", "लिंक कॉपी हो गया — इसमें केवल दो राशि नाम हैं।", "दुवा कॉपी झाला — त्यात फक्त दोन राशी नावे आहेत.", "இணைப்பு நகலெடுக்கப்பட்டது — அதில் இரண்டு ராசி பெயர்கள் மட்டுமே உள்ளன.")); };
      const nat = $("shareNative");
      if (navigator.share) { nat.hidden = false; nat.onclick = () => navigator.share({ title: "KundliVed", text: shareText, url: shareUrl }).catch(() => {}); }
      else nat.hidden = true;
    }
  }
  $("colAyanamsa").textContent = `${chart.settings.ayanamsaName} · ${fmtDMS(chart.ayanamsa)}`;
  $("nodeTxt").textContent = chart.settings.nodeConvention;
  $("colHouse").textContent = tx("Whole Sign (Rashi = Bhava)", "पूर्ण राशि (राशि = भाव)", "पूर्ण राशी (राशी = भाव)", "முழு ராசி (ராசி = பாவம்)");
  fillReceipt(chart, meta);
  fillRail(chart);
  $("orreryCaption").textContent = `Sidereal Geocentric Frame · ${chart.settings.ayanamsaName} Ayanamsa`;
  // Boundary alert (grahas AND the Lagna — a Lagna within 1° of an edge
  // is the most time-sensitive point in the chart)
  const sandhi = chart.grahas.filter((g) => g.boundaryDist < 1);
  if (chart.moonBoundary || sandhi.length || lagBd < 1) {
    $("boundaryAlert").hidden = false;
    const parts = sandhi.map((g) => tx(`${g.name} at ${g.signName} ${fmtDMS(g.degree)} (${g.boundaryDist.toFixed(2)}° from the edge)`, `${planetName(g.name)} ${signName(g.sign)} में ${fmtDMS(g.degree)} (किनारे से ${g.boundaryDist.toFixed(2)}°)`, `${planetName(g.name)} ${signName(g.sign)} मध्ये ${fmtDMS(g.degree)} (किनाऱ्यापासून ${g.boundaryDist.toFixed(2)}°)`, `${planetName(g.name)} ${signName(g.sign)} இல் ${fmtDMS(g.degree)} (விளிம்பிலிருந்து ${g.boundaryDist.toFixed(2)}°)`));
    if (lagBd < 1) parts.unshift(tx(`Lagna at ${chart.lagna.signName} ${fmtDMS(chart.lagna.degree)} (${lagBd.toFixed(2)}° from the edge — a few minutes of birth time would change the Lagna sign)`, `लग्न ${signName(chart.lagna.sign)} में ${fmtDMS(chart.lagna.degree)} (किनारे से ${lagBd.toFixed(2)}° — जन्म समय के कुछ ही मिनटों से लग्न राशि बदल जाएगी)`, `लग्न ${signName(chart.lagna.sign)} मध्ये ${fmtDMS(chart.lagna.degree)} (किनाऱ्यापासून ${lagBd.toFixed(2)}° — जन्मवेळेच्या काही मिनिटांनी लग्न राशी बदलेल)`, `லக்னம் ${signName(chart.lagna.sign)} இல் ${fmtDMS(chart.lagna.degree)} (விளிம்பிலிருந்து ${lagBd.toFixed(2)}° — பிறந்த நேரத்தில் சில நிமிடங்கள் லக்ன ராசியை மாற்றும்)`));
    $("boundaryText").textContent = (chart.moonBoundary
      ? (tx("The Moon is within a few arc-minutes of a sign border — a birth time off by a couple of minutes could change the Moon sign and the dasha balance. ", "चंद्र किसी राशि सीमा से कुछ ही कला (arc-minutes) दूर है — जन्म समय में दो-चार मिनट का अंतर चंद्र राशि और दशा शेष बदल सकता है। ", "चंद्र एखाद्या राशी सीमेपासून काही कलाच (arc-minutes) दूर आहे — जन्मवेळेत दोन-चार मिनिटांचा फरक चंद्र राशी आणि दशा शेष बदलू शकतो. ", "சந்திரன் ஒரு ராசி எல்லையிலிருந்து சில கலைகள் (arc-minutes) தூரத்தில் உள்ளார் — பிறந்த நேரத்தில் இரண்டு நிமிட வித்தியாசம் சந்திர ராசியையும் தசை மீதியையும் மாற்றலாம். "))
      : "") + (parts.length ? (tx(`Near a sign edge (Sandhi): ${parts.join("; ")}.`, `राशि किनारे के पास (संधि): ${parts.join("; ")}।`, `राशी किनाऱ्याजवळ (संधी): ${parts.join("; ")}.`, `ராசி விளிம்புக்கு அருகில் (சந்தி): ${parts.join("; ")}.`)) : "");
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
  (async () => { const host0=$("deepPanelsBlock"); if(host0&&!host0.textContent.trim()) host0.innerHTML=`<p class="note-text" role="status">${tx("Loading complete analysis…","पूर्ण विश्लेषण लोड हो रहा है…","संपूर्ण विश्लेषण लोड होत आहे…","முழு பகுப்பாய்வு ஏற்றப்படுகிறது…")}</p>`;
    try {
    const host = $("deepPanelsBlock");
    if (host) {
      if(!lastGochar && lastInput){ try{ lastGochar=await ephem.call("COMPUTE_GOCHAR",{tzOffsetMinutes:lastInput.tzOffsetMinutes,ayanamsaKey:state.ayanamsa}); lastGocharKey=`${lastInput.tzOffsetMinutes}|${state.ayanamsa}`; }catch{} }
      let weakest = 0;
      if (lastAdv?.shadbala?.ratios) for (let p = 1; p < 7; p++) if (lastAdv.shadbala.ratios[p] < lastAdv.shadbala.ratios[weakest]) weakest = p;
      const transitRows = lastGochar ? lastGochar.rows.map((r) => { const abs = ((r.abs + (lastGochar.delta || 0)) % 360 + 360) % 360; return { name: r.name, abs, sign: Math.floor(abs / 30), degree: abs % 30 }; }) : [];
      const { renderDeepPanels, vastuFormHtml, bindVastu } = await loadDeepPanels();
      host.innerHTML = renderDeepPanels(chart, lastAdv, {
        birthYear: lastInput?.year, weakestGraha: PLANET_NAMES[weakest],
        dashaLord: chart.vimshottari?.mahadashas?.find((m) => m.isCurrent)?.lord,
        dashaPeriods: (chart.vimshottari?.mahadashas || []).flatMap((m) => [
          { lord: m.lord, start: m.startDate, end: m.endDate },
          ...(m.antardashas || []).map((a) => ({ lord: a.lord, start: a.startDate, end: a.endDate })),
        ]),
        lang,
        transitRows,
      });
      const vHost = $("vastuBlock");
      if (vHost && vHost.dataset.lang!==lang) { const prev={}; vHost.querySelectorAll("[data-vastu-room]").forEach(sel=>{if(sel.value)prev[sel.dataset.vastuRoom]=sel.value;});
        vHost.innerHTML = vastuFormHtml(lang); bindVastu(vHost,lang); vHost.dataset.bound="1"; vHost.dataset.lang=lang;
        vHost.querySelectorAll("[data-vastu-room]").forEach(sel=>{if(prev[sel.dataset.vastuRoom])sel.value=prev[sel.dataset.vastuRoom];}); }
    }
  } catch (e) { const host=$("deepPanelsBlock"); if(host){ host.innerHTML=`<p class="note-text" role="alert">${tx("Complete analysis failed to load.","पूर्ण विश्लेषण लोड नहीं हुआ।","संपूर्ण विश्लेषण लोड झाले नाही.","முழு பகுப்பாய்வு ஏற்றப்படவில்லை.")} ${esc(e.message)}</p><button type="button" class="btn-outline" id="deepRetryBtn">${tx("Retry","फिर कोशिश करें","पुन्हा प्रयत्न करा","மீண்டும் முயற்சிக்கவும்")}</button>`;
    $("deepRetryBtn")?.addEventListener("click",()=>renderAll(lastChart)); } } })();
  if (pendingResultScroll) $("result").scrollIntoView({ behavior: kvScrollBehavior(), block: "start" });
  pendingResultScroll = true;
}

// Cloud cross-check consent (audit round, Dec 2026): strictly OPT-IN.
// The toggle lives in Advanced settings (#cloudCheckToggle) and
// defaults OFF; the choice persists on this device only. While off,
// cloudCrossCheck returns before any fetch — no birth date, time or
// coordinates ever leave the device, and every privacy statement on
// the site is written to be literally true in both modes.
const CLOUD_CHECK_KEY = "kv-cloud-check";
const cloudCheckEnabled = () => { try { return localStorage.getItem(CLOUD_CHECK_KEY) === "1"; } catch { return false; } };
{
  const t = $("cloudCheckToggle");
  if (t) {
    t.checked = cloudCheckEnabled();
    t.addEventListener("change", () => {
      try { localStorage.setItem(CLOUD_CHECK_KEY, t.checked ? "1" : "0"); } catch { /* private mode: session-only choice */ }
      if (lastInput) cloudCrossCheck(lastInput);
    });
  }
}

// Cloud cross-check (async, background; never blocks the on-device result).
// Three audit states per the upgrade spec: matched / unavailable-or-sleeping
// (not an error) / real delta flagged — plus the opt-out state above.
// Tolerance: 0.01 deg (hard number).
let crossCheckCtl = null; // aborts the previous in-flight cloud check
let lastAudit = null; // { result, configured, userOff } — repainted on language toggle
async function cloudCrossCheck(input) {
  const note = $("auditNote");
  if (!cloudCheckEnabled()) {
    if (crossCheckCtl) crossCheckCtl.abort();
    lastAudit = { result: null, configured: true, userOff: true };
    const n = auditNoteText(null, true, lang, true);
    note.textContent = " " + n.text;
    note.style.color = "";
    return;
  }
  if (!KUNDLI_API_URL) {
    lastAudit = { result: null, configured: false };
    const n = auditNoteText(null, false, lang);
    note.textContent = " " + n.text;
    return;
  }
  if (crossCheckCtl) crossCheckCtl.abort();
  const ctl = (crossCheckCtl = new AbortController());
  note.textContent = tx(" Drift alarm: checking against Swiss Ephemeris 3 on the server…", " ड्रिफ्ट अलार्म: जाँच हो रही है…", " ड्रिफ्ट अलार्म: तपासणी सुरू आहे…", " டிரிஃப்ட் அலாரம்: சரிபார்க்கப்படுகிறது…");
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
$("printBtn").addEventListener("click", () => {
  // Print isolation (owner order, Dec 2026): "Print chart" prints ONLY
  // the generated chart + its key results — never the whole page. With
  // no chart yet, it must not dump the page either: ask first.
  if (!lastChart) {
    showToast(tx("Generate your chart first — then Print chart has something to print.",
      "पहले अपनी कुंडली बनाएँ — फिर “कुंडली छापें” के पास छापने को कुछ होगा।",
      "आधी तुमची कुंडली बनवा — मग “कुंडली छापा” कडे छापण्यासारखे काही असेल.",
      "முதலில் உங்கள் ஜாதகத்தை உருவாக்கவும் — பிறகு “ஜாதகத்தை அச்சிடு”வுக்கு அச்சிட ஏதாவது இருக்கும்."));
    return;
  }
  document.body.classList.add("printing-chart");
  const cleanup = () => {
    document.body.classList.remove("printing-chart");
    window.removeEventListener("afterprint", cleanup);
  };
  window.addEventListener("afterprint", cleanup);
  window.print();
});

// ---------- Phase B Pack 2: book-style Janma Patrika report ----------
// Filled on-device from the live chart when the Export menu's "full
// report" item is chosen; while body.printing-report is set, the
// print stylesheet shows ONLY #janmaReport. Nothing new is computed:
// every section reuses the chart / advanced data already on screen,
// and the only prose is the existing Plain Words blocks, as-is.
function buildJanmaReport() {
  const chart = lastChart, meta = lastMeta, adv = lastAdv;
  if (!chart || !meta || !adv) return false;
  const r = receiptLines(chart, meta);
  const p = chart.panchanga;
  const grahaRows = chart.grahas.map((g) => `<tr><td>${planetName(g.name)}</td><td>${signName(SIGNS.indexOf(g.signName))}</td><td class="num">${fmtDMS(g.degree)}</td><td>${nakName(g.nakshatra.index)} · ${g.nakshatra.pada}</td><td class="num">${g.house}</td><td>${g.retrograde ? "R" : ""}</td></tr>`).join("");
  const lagnaRow = `<tr><td><strong>Lagna</strong></td><td>${signName(chart.lagna.sign)}</td><td class="num">${fmtDMS(chart.lagna.degree)}</td><td>${nakName(chart.lagna.nakshatra.index)} · ${chart.lagna.nakshatra.pada}</td><td class="num">1</td><td></td></tr>`;
  const mdRows = chart.vimshottari.mahadashas.map((md) => `<tr${md.isCurrent ? ' class="jr-current"' : ""}><td>${planetName(md.lord)}</td><td>${fmtDate(md.startDate)}</td><td>${fmtDate(md.endDate)}</td></tr>`).join("");
  const curMd = chart.vimshottari.mahadashas.find((m) => m.isCurrent);
  const adRows = curMd ? curMd.antardashas.map((ad) => `<tr${ad.isCurrent ? ' class="jr-current"' : ""}><td>${planetName(curMd.lord)} – ${planetName(ad.lord)}</td><td>${fmtDate(ad.startDate)}</td><td>${fmtDate(ad.endDate)}</td></tr>`).join("") : "";
  const sbRows = PLANET_NAMES.slice(0, 7).map((n, i) => `<tr><td>${planetName(n)}</td><td class="num">${adv.shadbala.rupas[i].toFixed(2)}</td><td class="num">${adv.shadbala.minimums[i]}</td><td class="num">${adv.shadbala.ratios[i].toFixed(2)}</td></tr>`).join("");
  const savRow = adv.ashtakavarga.sav.map((v) => `<td class="num">${v}</td>`).join("");
  const srTxt = lastDeep && lastDeep.srH !== null && lastDeep.srH !== undefined ? fmtHours(lastDeep.srH) : "—";
  const ssTxt = lastDeep && lastDeep.ssH !== null && lastDeep.ssH !== undefined ? fmtHours(lastDeep.ssH) : "—";
  const plain = buildReading(chart, adv, lang).map((b) => `<div class="jr-block"><h3>${esc(b.title)}</h3>${b.paras.map((t) => `<p>${esc(t)}</p>`).join("")}<p class="jr-why"><strong>Why does it say this?</strong> ${esc(b.why)}</p></div>`).join("");
  $("janmaReport").innerHTML = `
  <div class="jr-cover">
    <p class="jr-kicker">KundliVed · kundlived.pages.dev</p>
    <h1>Janma Patrika</h1>
    ${meta.name ? `<p class="jr-name">${esc(meta.name)}</p>` : ""}
    <p class="jr-birth">${esc(meta.dateStr)} · ${esc(meta.timeStr)}<br>${esc(meta.placeStr)}</p>
    <h2>Chart Receipt</h2>
    <table class="kv-table jr-receipt"><tbody>
      <tr><td>Engine</td><td>${esc(r.engine)}</td></tr>
      <tr><td>Ephemeris basis</td><td>${esc(r.basis)}</td></tr>
      <tr><td>Ayanamsa</td><td>${esc(r.ayanamsa)}</td></tr>
      <tr><td>Rahu–Ketu</td><td>${esc(r.nodes)}</td></tr>
      <tr><td>Houses</td><td>${esc(r.houses)}</td></tr>
      <tr><td>ΔT</td><td>${esc(r.deltaT)}</td></tr>
      <tr><td>Timezone</td><td>${esc(r.tz)}</td></tr>
      <tr><td>Place used</td><td>${esc(r.place)}</td></tr>
      <tr><td>Julian Day (UT)</td><td>${esc(r.jd)}</td></tr>
    </tbody></table>
    <p class="jr-note">Computed entirely in your browser. No birth data was sent to or stored on any server.</p>
  </div>
  <div class="jr-page">
    <h2>Rashi chart (D1)</h2>
    ${renderChartSvg(state.style, { ...occupantsFor(chart, "D1"), bindus: null })}
    <h2>Navamsha chart (D9)</h2>
    ${renderChartSvg(state.style, { ...occupantsFor(chart, "D9"), bindus: null })}
  </div>
  <div class="jr-page">
    <h2>Grahas</h2>
    <table class="kv-table"><thead><tr><th>Graha</th><th>Sign</th><th>Degree</th><th>Nakshatra · Pada</th><th>House</th><th></th></tr></thead><tbody>${lagnaRow}${grahaRows}</tbody></table>
    <h2>Panchanga at birth</h2>
    <table class="kv-table"><tbody>
      <tr><td>Tithi</td><td>${esc(pakshaName(p.tithi.paksha))} ${esc(tithiName(p.tithi.number - 1))}</td></tr>
      <tr><td>Vara</td><td>${esc(varaShort(p.vara.index))}</td></tr>
      <tr><td>Yoga</td><td>${esc(yogaNameAt(p.yoga.number - 1))}</td></tr>
      <tr><td>Karana</td><td>${esc(karanaName(p.karana.name))}</td></tr>
      <tr><td>Sunrise / Sunset (birth day, birth place)</td><td>${srTxt} / ${ssTxt}</td></tr>
    </tbody></table>
  </div>
  <div class="jr-page">
    <h2>Vimshottari Dasha</h2>
    <table class="kv-table"><thead><tr><th>Mahadasha</th><th>From</th><th>To</th></tr></thead><tbody>${mdRows}</tbody></table>
    ${curMd ? `<h3>Antardashas of the current Mahadasha (${esc(planetName(curMd.lord))})</h3>
    <table class="kv-table"><thead><tr><th>Period</th><th>From</th><th>To</th></tr></thead><tbody>${adRows}</tbody></table>` : ""}
  </div>
  <div class="jr-page">
    <h2>Shadbala (summary)</h2>
    <table class="kv-table"><thead><tr><th>Graha</th><th>Rupas</th><th>Minimum</th><th>Ratio</th></tr></thead><tbody>${sbRows}</tbody></table>
    <h2>Ashtakavarga — Sarvashtakavarga</h2>
    <table class="kv-table"><thead><tr>${SIGNS.map((_, i) => `<th>${signName(i).slice(0, 3)}</th>`).join("")}</tr></thead><tbody><tr>${savRow}</tr></tbody></table>
    <p class="jr-note">Sarvashtakavarga total: ${adv.ashtakavarga.savTotal} (classical total 337).</p>
  </div>
  <div class="jr-page">
    <h2>Plain Words</h2>
    ${plain}
    <p class="jr-note">For study and guidance only. Every number in this report can be audited on the Method page at kundlived.pages.dev.</p>
  </div>`;
  return true;
}
$("printReportBtn")?.addEventListener("click", () => {
  if (!buildJanmaReport()) {
    showToast(tx("Generate your chart first — the full report is built from it.",
      "पहले अपनी कुंडली बनाएँ — पूरी रिपोर्ट उसी से बनती है।",
      "आधी तुमची कुंडली बनवा — पूर्ण अहवाल त्यावरूनच बनतो.",
      "முதலில் உங்கள் ஜாதகத்தை உருவாக்கவும் — முழு அறிக்கை அதிலிருந்தே உருவாகிறது."));
    return;
  }
  const sec = $("janmaReport");
  sec.hidden = false;
  document.body.classList.add("printing-report");
  const cleanup = () => {
    document.body.classList.remove("printing-report");
    sec.hidden = true;
    window.removeEventListener("afterprint", cleanup);
  };
  window.addEventListener("afterprint", cleanup);
  window.print();
});

// Copy summary (v3 feature) + share link (6.9)
function summaryText() {
  if (!lastChart) return "";
  const c = lastChart, m = lastMeta;
  const lines = [
    `KundliVed — Birth Chart${m.name ? " for " + m.name : ""}`,
    `Born: ${m.dateStr} ${m.timeStr} · ${m.placeStr} (${m.lat.toFixed(4)}, ${m.lon.toFixed(4)} · ${fmtTz(m.tz)})`,
    `Ayanamsa: ${c.settings.ayanamsaName} ${fmtDMS(c.ayanamsa)} · Nodes: ${c.settings.nodeConvention} · Houses: Whole Sign`,
    `Engine: Swiss Ephemeris 3.02.00 (swe3wasm 3.2.0), verified against PyJHora 5.0.8`,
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
    `Tithi: ${pakshaName(c.panchanga.tithi.paksha)} ${tithiName(c.panchanga.tithi.number - 1)} · Yoga: ${yogaNameAt(c.panchanga.yoga.number - 1)} · Karana: ${karanaName(c.panchanga.karana.name)}`,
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
  } catch {
    // Redesign round: no browser prompt() — legacy clipboard fallback,
    // then a long-lived selectable toast carrying the link itself.
    let okCopy = false;
    try {
      const ta = document.createElement("textarea");
      ta.value = url; ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      okCopy = document.execCommand("copy");
      ta.remove();
    } catch { okCopy = false; }
    if (okCopy) {
      $("shareBtnLabel").textContent = "Link copied!";
      setTimeout(() => { $("shareBtnLabel").textContent = "Share Link"; }, 2000);
    } else showToast(url, 12000);
  }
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
  const inp={ year: y, month: mo, day: d, hour: hh, minute: mm, tzOffsetMinutes: offsetForForm(prefix, prefix + "-tz", y, mo, d, hh, mm), lat, lon, nodeType: "mean" };
  try{ validateChartInput(inp); }catch(e){ $("matchStatus").textContent=e.message; return null; }
  const w=tzTimeWarning(prefix,y,mo,d,hh,mm); if(w) $("matchStatus").textContent=w;
  return inp;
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
  kvSkeleton("matchSkeleton", $("matchResultPanel").hidden, $("matching"));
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
    $("matchFlags").innerHTML += explainLink("/guides/what-is-gun-milan", "What is Gun Milan (Ashtakoota)? The 36 points explained", "गुण मिलान (अष्टकूट) क्या है? 36 अंक समझें", "गुण मिलन (अष्टकूट) म्हणजे काय? 36 गुण समजून घ्या", "குண மிலன் (அஷ்டகூடம்) என்றால் என்ன? 36 புள்ளிகள் விளக்கம்");
    try { const dkHost = $("dashakootaBlock"); if (dkHost) { dkHost.innerHTML=`<p class="note-text" role="status">Loading Dashakoota…</p>`; const { dashakootaHtml, dashakoota } = await loadDeepPanels(); dkHost.innerHTML = dashakootaHtml(dashakoota(gMoon.abs, bMoon.abs)); } } catch (e) { const dkHost=$("dashakootaBlock"); if(dkHost) dkHost.innerHTML=`<p class="note-text" role="alert">Dashakoota failed to load: ${esc(e.message)}</p><button type="button" class="btn-outline" onclick="document.getElementById('matchBtn').click()">Retry matching</button>`; }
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
    kvReveal($("matchResultPanel"));
    status.textContent = "";
    $("matchResultPanel").scrollIntoView({ behavior: kvScrollBehavior(), block: "start" });
  } catch (err) {
    status.textContent = `Matching failed: ${err.message}`;
  } finally {
    kvSkeleton("matchSkeleton", false, $("matching"));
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
      : rel === 11 ? (tx("Sade Sati — first phase", "साढ़े साती — पहला चरण", "साडेसाती — पहिला टप्पा", "ஏழரைச் சனி — முதல் கட்டம்"))
      : rel === 0 ? (tx("Sade Sati — second (peak) phase", "साढ़े साती — दूसरा (शिखर) चरण", "साडेसाती — दुसरा (शिखर) टप्पा", "ஏழரைச் சனி — இரண்டாம் (உச்ச) கட்டம்"))
      : rel === 1 ? (tx("Sade Sati — third phase", "साढ़े साती — तीसरा चरण", "साडेसाती — तिसरा टप्पा", "ஏழரைச் சனி — மூன்றாம் கட்டம்"))
      : rel === 3 ? (tx("Dhaiya — Kantaka Shani", "ढैया — कंटक शनि", "ढैय्या — कंटक शनि", "டையா — கண்டக சனி"))
      : rel === 7 ? (tx("Dhaiya — Ashtama Shani", "ढैया — अष्टम शनि", "ढैय्या — अष्टम शनि", "டையா — அஷ்டம சனி"))
      : (tx("No Sade Sati running", "साढ़े साती नहीं चल रही", "साडेसाती सुरू नाही", "ஏழரைச் சனி நடக்கவில்லை"));
    const dashaTxt = cur
      ? `${planetName(cur.lord)} ${tx("Mahadasha", "महादशा", "महादशा", "மகா தசை")}${ad ? ` · ${planetName(ad.lord)} ${tx("Antardasha", "अंतर्दशा", "अंतर्दशा", "அந்தர தசை")}` : ""} (${tx("till", "तक", "पर्यंत", "வரை")} ${fmtDate(cur.endDate)})`
      : "—";
    const panchTxt = dp
      ? `${esc(lang === "en" ? dp.vara : varaShort(VARA_NAMES.indexOf(dp.vara)))} · ${esc(tithiName(dp.tithiNo - 1))} · ${tx("Sunrise", "सूर्योदय", "सूर्योदय", "சூரிய உதயம்")} ${dp.sunrise}`
      : "";
    $("mySkySummary").innerHTML =
      `<p class="mysky-title">${tx("My Sky Today", "मेरा आज का आकाश", "माझे आजचे आकाश", "என் இன்றைய வானம்")}${lastMeta?.name ? ` — ${esc(lastMeta.name)}` : ""}</p>` +
      `<div class="mysky-grid">` +
      `<div><span>${tx("Running dasha", "चल रही दशा", "सुरू असलेली दशा", "நடக்கும் தசை")}</span><strong>${dashaTxt}</strong></div>` +
      `<div><span>${tx("Today's panchanga", "आज का पंचांग", "आजचे पंचांग", "இன்றைய பஞ்சாங்கம்")}</span><strong>${panchTxt}</strong></div>` +
      `<div><span>${tx("Saturn / Sade Sati", "शनि की स्थिति", "शनिची स्थिती", "சனி / ஏழரைச் சனி")}</span><strong>${sadeTxt}</strong></div>` +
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
    return `<tr><td>${planetName(n)}</td><td>${signName(r.sign)}</td><td class="num">${fromMoon(r.sign)}${n === "Moon" && moonHouse === 8 ? tx(" — Chandrashtama (8th from your Moon: classical caution day)", " — चंद्राष्टम (आपके चंद्र से 8वाँ: शास्त्रीय सावधानी का दिन)", " — चंद्राष्टम (तुमच्या चंद्रापासून 8वा: शास्त्रीय सावधानीचा दिवस)", " — சந்திராஷ்டமம் (உங்கள் சந்திரனிலிருந்து 8வது: சாஸ்திர எச்சரிக்கை நாள்)") : ""}</td><td class="num">${fromLagna(r.sign)}</td></tr>`;
  }).join("");
  panel.hidden = false;
  $("dailyPersonalBlock").innerHTML = ({ en: `<p>For the active chart (Moon in <strong>${signName(natalMoon.sign)}</strong>, Lagna <strong>${signName(lastChart.lagna.sign)}</strong>): today's Moon transits <strong>${signName(moonT.sign)}</strong>, the <strong>${ordinalEn(moonHouse)} house from your Moon</strong>. Slow grahas counted from your Moon and Lagna:</p>` +
      `<div class="table-scroll"><table class="kv-table"><thead><tr><th>Graha</th><th>Transiting</th><th>House from your Moon</th><th>House from your Lagna</th></tr></thead><tbody>${focus}</tbody></table></div>` +
      `<p class="note-text">Gochar (transit) houses are counted whole-sign from the natal Moon (Chandra Lagna) and from the Lagna — the two classical reference points (Phaladeepika's gochara chapters use the Moon as the primary one). Positions are today's, from the table beside this strip.</p>`, hi: `<p>सक्रिय कुंडली के लिए (चंद्र <strong>${signName(natalMoon.sign)}</strong> में, लग्न <strong>${signName(lastChart.lagna.sign)}</strong>): आज का चंद्र <strong>${signName(moonT.sign)}</strong> में गोचर कर रहा है — आपके चंद्र से <strong>${moonHouse}वाँ भाव</strong>। मंद ग्रह आपके चंद्र और लग्न से गिने गए हैं:</p>` +
      `<div class="table-scroll"><table class="kv-table"><thead><tr><th>ग्रह</th><th>गोचर राशि</th><th>आपके चंद्र से भाव</th><th>आपके लग्न से भाव</th></tr></thead><tbody>${focus}</tbody></table></div>` +
      `<p class="note-text">गोचर के भाव जन्म चंद्र (चंद्र लग्न) और लग्न से पूर्ण-राशि गिने जाते हैं — यही दो शास्त्रीय संदर्भ बिंदु हैं (फलदीपिका के गोचर अध्याय चंद्र को मुख्य मानते हैं)। स्थितियाँ आज की हैं, इस पट्टी के साथ वाली तालिका से।</p>`, mr: `<p>सक्रिय कुंडलीसाठी (चंद्र <strong>${signName(natalMoon.sign)}</strong> मध्ये, लग्न <strong>${signName(lastChart.lagna.sign)}</strong>): आजचा चंद्र <strong>${signName(moonT.sign)}</strong> मध्ये गोचर करत आहे — तुमच्या चंद्रापासून <strong>${moonHouse}वा भाव</strong>. मंद ग्रह तुमच्या चंद्र आणि लग्नापासून मोजले आहेत:</p>` +
      `<div class="table-scroll"><table class="kv-table"><thead><tr><th>ग्रह</th><th>गोचर राशी</th><th>तुमच्या चंद्रापासून भाव</th><th>तुमच्या लग्नापासून भाव</th></tr></thead><tbody>${focus}</tbody></table></div>` +
      `<p class="note-text">गोचर भाव जन्म चंद्र (चंद्र लग्न) आणि लग्नापासून पूर्ण-राशी मोजले जातात — हीच दोन शास्त्रीय संदर्भ बिंदू आहेत (फलदीपिकेचे गोचर अध्याय चंद्राला मुख्य मानतात). स्थिती आजच्या आहेत, या पट्टीसोबतच्या तक्त्यातून.</p>`, ta: `<p>செயலில் உள்ள ஜாதகத்திற்கு (சந்திரன் <strong>${signName(natalMoon.sign)}</strong> இல், லக்னம் <strong>${signName(lastChart.lagna.sign)}</strong>): இன்றைய சந்திரன் <strong>${signName(moonT.sign)}</strong> இல் கோசாரம் செய்கிறார் — உங்கள் சந்திரனிலிருந்து <strong>${moonHouse}ஆம் பாவம்</strong>. மெதுவான கிரகங்கள் உங்கள் சந்திரன் மற்றும் லக்னத்திலிருந்து எண்ணப்படுகின்றன:</p>` +
      `<div class="table-scroll"><table class="kv-table"><thead><tr><th>கிரகம்</th><th>கோசார ராசி</th><th>உங்கள் சந்திரனிலிருந்து பாவம்</th><th>உங்கள் லக்னத்திலிருந்து பாவம்</th></tr></thead><tbody>${focus}</tbody></table></div>` +
      `<p class="note-text">கோசார பாவங்கள் பிறப்பு சந்திரனிலிருந்து (சந்திர லக்னம்) மற்றும் லக்னத்திலிருந்து முழு-ராசியாக எண்ணப்படுகின்றன — இவையே இரண்டு சாஸ்திர குறிப்புப் புள்ளிகள் (பலதீபிகையின் கோசார அத்தியாயங்கள் சந்திரனை முதன்மையாகக் கொள்கின்றன). நிலைகள் இன்றையவை, இந்தப் பட்டையுடன் உள்ள அட்டவணையிலிருந்து.</p>` })[lang];
}

// ---------- daily (5c + 6.4 + 6.7) ----------
// Phase B Pack 2: the Daily view's convention selectors. "disc" =
// PyJHora's disc-centre sunrise (the default everywhere, and the one
// the birth chart uses); "limb" = the printed-panchanga sunrise
// (upper limb + refraction). The month system names the months in
// the festival calendar (amanta default; purnimanta = month ends at
// Purnima). Both ride the worker payloads and both are printed with
// the panchanga — conventions are never applied silently.
function dailySunMode() { return $("d-sunMode")?.value === "limb" ? "limb" : "disc"; }
function dailyMonthSystem() { return $("d-monthSystem")?.value === "purnimanta" ? "purnimanta" : "amanta"; }
// F5: single/multi-event ICS downloads, generated entirely in the
// browser from values already on screen — no server, no user data
// beyond the event itself.
function icsEscapeKv(s) { return String(s).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,"); }
function downloadIcs(filename, events) {
  const fmt = (dt) => dt.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const now = fmt(new Date());
  const body = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//KundliVed//On-device//EN",
    ...events.map((e, i) => ["BEGIN:VEVENT", `UID:kv-${Date.now()}-${i}@kundlived.pages.dev`, `DTSTAMP:${now}`, `DTSTART:${fmt(e.startUtc)}`, `DTEND:${fmt(e.endUtc)}`, `SUMMARY:${icsEscapeKv(e.title)}`, `DESCRIPTION:${icsEscapeKv(e.desc || "From KundliVed — https://kundlived.pages.dev/")}`, "END:VEVENT"].join("\r\n")),
    "END:VCALENDAR"].join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([body], { type: "text/calendar" }));
  a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
const kvLocalToUtc = (y, mo, d, hoursFloat, tzOffMin) => new Date(Date.UTC(y, mo - 1, d, 0, 0) + hoursFloat * 3600000 - tzOffMin * 60000);

let dailyRenderSeq = 0;
async function renderDaily() {
  const status = $("dailyStatus");
  // Render-sequence guard: two overlapping Daily renders (a control
  // toggled while the previous bundle is still computing) must not
  // let the older render paint over the newer one — its conventions
  // line is read from the CURRENT control values at paint time, so a
  // stale bundle would pair the new line with old numbers.
  const seq = ++dailyRenderSeq;
  const dailyWasBlank = !$("dailyPanchangaBlock").textContent.trim();
  kvSkeleton("dailySkeleton", dailyWasBlank, $("daily"));
  try {
    const dv = $("d-date").value;
    const [y, mo, d] = dv ? dv.split("-").map(Number) : (() => { const n = new Date(); return [n.getFullYear(), n.getMonth() + 1, n.getDate()]; })();
    const place = { lat: parseFloat($("d-lat").value), lon: parseFloat($("d-lon").value), tzOffsetMinutes: offsetForForm("d", "d-tz", y, mo, d, 12, 0) };
    validateChartInput({year:y,month:mo,day:d,hour:12,minute:0,...place});
    // Batch 1: the whole Daily bundle (panchanga, gochar, rashifal,
    // timings, Bala inputs, monthly table, sankranti, eclipses and the
    // Prasna chart) comes from one COMPUTE_DAILY worker job.
    const bundle = await ephem.call("COMPUTE_DAILY", { place, year: y, month: mo, day: d, sunMode: dailySunMode() });
    if (seq !== dailyRenderSeq) return; // a newer render has taken over
    lastDaily = bundle;
    const dp = bundle.dp;
    const hiD = lang === "hi";
    $("dailyPanchangaBlock").innerHTML =
      `<table class="kv-table"><tbody>
      <tr><td>${tx("Weekday (Vara)", "वार (दिन)", "वार (दिवस)", "வாரம் (நாள்)")}</td><td>${esc(lang === "en" ? dp.vara : varaShort(VARA_NAMES.indexOf(dp.vara)))}</td></tr>
      <tr><td>${tx("Sunrise / Sunset", "सूर्योदय / सूर्यास्त", "सूर्योदय / सूर्यास्त", "சூரிய உதயம் / அஸ்தமனம்")}</td><td>${dp.sunrise} / ${dp.sunset}</td></tr>
      <tr><td>${tx("Tithi (at sunrise)", "तिथि (सूर्योदय पर)", "तिथी (सूर्योदयावर)", "திதி (சூரிய உதயத்தில்)")}</td><td>${esc(tithiName(dp.tithiNo - 1))}</td></tr>
      <tr><td>${tx("Nakshatra (Moon, at sunrise)", "नक्षत्र (चंद्र, सूर्योदय पर)", "नक्षत्र (चंद्र, सूर्योदयावर)", "நட்சத்திரம் (சந்திரன், சூரிய உதயத்தில்)")}</td><td>${nakName(dp.nakshatra.index)} · ${tx("Pada", "पाद", "पाद", "பாதம்")} ${dp.nakshatra.pada}</td></tr>
      <tr><td>${tx("Yoga", "योग", "योग", "யோகம்")}</td><td>${esc(yogaNameAt(YOGA_NAMES.indexOf(dp.yoga)))}</td></tr>
      <tr><td>${tx("Karana", "करण", "करण", "கரணம்")}</td><td>${esc(karanaName(dp.karana))}</td></tr>
      <tr><td>${tx("Moon sign", "चंद्र राशि", "चंद्र राशी", "சந்திர ராசி")}</td><td>${signName(SIGNS_SAFE(dp.moonSign))}</td></tr>
      <tr><td>${tx("Rahu Kaal", "राहु काल", "राहू काळ", "ராகு காலம்")}</td><td>${esc(dp.rahuKaal)}</td></tr>
      <tr><td>${tx("Abhijit Muhurta", "अभिजित मुहूर्त", "अभिजित मुहूर्त", "அபிஜித் முகூர்த்தம்")}</td><td>${bundle.abhijit && !bundle.abhijit.polar ? `${fmtHours(bundle.abhijit.start)} – ${fmtHours(bundle.abhijit.end)}` : "—"}</td></tr>
      </tbody></table>
      <p><button type="button" class="btn-outline" id="calRahuBtn">${tx("Add Rahu Kaal to calendar", "राहु काल कैलेंडर में जोड़ें", "राहू काळ कॅलेंडरमध्ये जोडा", "ராகு காலத்தை காலண்டரில் சேர்")}</button></p>
      <p class="note-text">${tx("Panchanga values are taken at sunrise, the classical convention. (The birth chart above shows the Panchanga at the exact birth moment.) Abhijit Muhurta is the 8th of the day's 15 muhurtas — one muhurta = day-length ÷ 15 — so it is centred exactly on local midday.", "पंचांग के मान सूर्योदय पर लिए जाते हैं — यही शास्त्रीय परिपाटी है। (ऊपर की जन्म कुंडली में पंचांग ठीक जन्म क्षण का है।) अभिजित मुहूर्त दिन के 15 मुहूर्तों में से 8वाँ है — एक मुहूर्त = दिन की लंबाई ÷ 15 — इसलिए यह ठीक स्थानीय मध्याह्न पर केंद्रित होता है।", "पंचांगाची मूल्ये सूर्योदयावर घेतली जातात, हीच शास्त्रीय परिपाटी आहे. (वरील जन्म कुंडलीत पंचांग अचूक जन्म क्षणाचे आहे.) अभिजित मुहूर्त दिवसाच्या 15 मुहूर्तांपैकी 8वा आहे — एक मुहूर्त = दिवसाची लांबी ÷ 15 — म्हणून तो अचूक स्थानिक मध्यान्हावर केंद्रित असतो.", "பஞ்சாங்க மதிப்புகள் சூரிய உதயத்தில் எடுக்கப்படுகின்றன, அதுவே சாஸ்திர மரபு. (மேலே உள்ள பிறப்பு ஜாதகத்தில் பஞ்சாங்கம் சரியான பிறந்த தருணத்தினுடையது.) அபிஜித் முகூர்த்தம் நாளின் 15 முகூர்த்தங்களில் 8வது — ஒரு முகூர்த்தம் = நாள் நீளம் ÷ 15 — எனவே அது சரியாக உள்ளூர் நண்பகலில் மையப்படுத்தப்படுகிறது.")}</p>
      <p class="note-text">${tx("Conventions in use", "उपयोग हुई परिपाटियाँ", "वापरलेल्या परंपरा", "பயன்படுத்தப்படும் மரபுகள்")} — ${tx("sunrise", "सूर्योदय", "सूर्योदय", "சூரிய உதயம்")}: ${dailySunMode() === "limb" ? tx("printed panchanga (upper limb, with refraction)", "छपा पंचांग (ऊपरी किनारा, अपवर्तन सहित)", "छापील पंचांग (वरची किनार, अपवर्तनासह)", "அச்சிட்ட பஞ்சாங்கம் (மேல் விளிம்பு, ஒளிவிலகலுடன்)") : tx("PyJHora disc-centre (no refraction)", "PyJHora चक्र-केंद्र (बिना अपवर्तन)", "PyJHora चक्र-केंद्र (अपवर्तनाशिवाय)", "PyJHora வட்ட மையம் (ஒளிவிலகல் இல்லை)")} · ${tx("festival month naming", "त्योहार मास नामकरण", "सण महिना नामकरण", "பண்டிகை மாதப் பெயரிடல்")}: ${dailyMonthSystem() === "purnimanta" ? tx("Purnimanta", "पूर्णिमांत", "पूर्णिमांत", "பூர்ணிமாந்தம்") : tx("Amanta", "अमांत", "अमांत", "அமாந்தம்")}.</p>
      ${explainLink("/guides/what-is-panchang", "What is Panchang? Tithi, Nakshatra, Yoga, Karana, Vara", "पंचांग क्या है? तिथि, नक्षत्र, योग, करण, वार", "पंचांग म्हणजे काय? तिथी, नक्षत्र, योग, करण, वार", "பஞ்சாங்கம் என்றால் என்ன? திதி, நட்சத்திரம், யோகம், கரணம், வாரம்")}
      ${explainLink("/guides/what-is-rahu-kaal", "What is Rahu Kaal and how is it calculated?", "राहु काल क्या है और इसकी गणना कैसे होती है?", "राहू काळ म्हणजे काय आणि तो कसा मोजतात?", "ராகு காலம் என்றால் என்ன, அது எப்படி கணக்கிடப்படுகிறது?")}`;
    const rkBtn=$("calRahuBtn"); if(rkBtn && dp.rahuKaalValid===false){ rkBtn.disabled=true; rkBtn.textContent=tx("Rahu Kaal undefined here — no calendar event","यहाँ राहु काल अपरिभाषित — कोई कैलेंडर घटना नहीं","इथे राहू काळ अपरिभाषित — कॅलेंडर घटना नाही","இங்கு ராகு காலம் வரையறுக்கப்படவில்லை — காலண்டர் நிகழ்வு இல்லை"); }
    $("calRahuBtn")?.addEventListener("click", () => {
      if(dp.rahuKaalValid===false) return;
      const [rkS, rkE] = dp.rahuKaal.split(" – ");
      const toH = (s) => { const [h, m] = s.split(":").map(Number); return h + m / 60; };
      downloadIcs("kundlived-rahu-kaal.ics", [{
        title: tx("Rahu Kaal", "राहु काल", "राहू काळ", "ராகு காலம்"),
        desc: `Rahu Kaal ${dp.rahuKaal} — KundliVed Daily. How it is calculated: https://kundlived.pages.dev/guides/what-is-rahu-kaal`,
        startUtc: kvLocalToUtc(y, mo, d, toH(rkS), place.tzOffsetMinutes),
        endUtc: kvLocalToUtc(y, mo, d, toH(rkE), place.tzOffsetMinutes),
      }]);
    });
    const gc = bundle.gc;
    $("gocharTable").innerHTML = `<thead><tr><th>${tx("Graha", "ग्रह", "ग्रह", "கிரகம்")}</th><th>${tx("Sign", "राशि", "राशी", "ராசி")}</th><th>${tx("Degree", "अंश", "अंश", "பாகை")}</th><th>${tx("Nakshatra", "नक्षत्र", "नक्षत्र", "நட்சத்திரம்")}</th><th>${tx("Motion", "गति", "गती", "இயக்கம்")}</th></tr></thead><tbody>` +
      gc.rows.map((r) => `<tr><td>${planetName(r.name)}</td><td>${signName(r.sign)}</td><td class="num">${fmtDMS(r.degree)}</td><td>${nakName(r.nakshatra.index)} ${r.nakshatra.pada}</td><td>${r.retrograde ? (tx("Retrograde", "वक्री", "वक्री", "வக்ரம்")) : (tx("Direct", "मार्गी", "मार्गी", "நேர்கதி"))}</td></tr>`).join("") + `</tbody>`;
    $("gocharTheme").textContent = (MOON_TRANSIT_THEMES_BY_LANG[lang] || MOON_TRANSIT_THEMES)[gc.moonSign];
    renderDailyPersonal(gc, dp);
    const rf = bundle.rf;
    $("rashifalGrid").innerHTML = rf.rows.map((r) => `<div class="rf-card"><b>${signName(SIGNS_SAFE(r.sign))}</b>${esc(r.text.replace(/^For .*? Moon sign: /, ""))}</div>`).join("");
    renderDailyPlus(bundle, place, y, mo, d, dp);
    renderFestivals(place);
    if (rfKind !== "daily") renderPeriodRashifal(place);
    status.textContent = "";
    // Reveal only on the first fill; re-renders (convention switches)
    // must not re-animate the whole Daily view on every paint.
    if (dailyWasBlank && !$("daily").classList.contains("tab-hidden")) kvReveal($("daily"));
  } catch (err) {
    status.textContent = `Daily section failed: ${err.message}`;
  } finally {
    if (seq === dailyRenderSeq) kvSkeleton("dailySkeleton", false, $("daily"));
  }
}
// ---------- daily plus (Stage A: Hora/Choghadiya/Trikalam, Bala,
// Bhadra, Panchaka, Muhurta Shuddhi, monthly table, Sankranti) ----------
let lastDailyCtx = null;
let lastScanPlace = null;
// F5: muhurta "Add first window" buttons (delegated — the scan table
// is re-rendered per scan; the place comes from the last scan run).
document.addEventListener("click", (e) => {
  const btn = e.target.closest?.(".cal-muh");
  if (!btn || !lastScanPlace) return;
  const [yy, mm2, dd2] = btn.dataset.date.split("-").map(Number);
  downloadIcs("kundlived-muhurta.ics", [{
    title: `Muhurta window — ${btn.dataset.name}`,
    desc: "A muhurta filter window from KundliVed — https://kundlived.pages.dev/",
    startUtc: kvLocalToUtc(yy, mm2, dd2, parseFloat(btn.dataset.start), lastScanPlace.tzOffsetMinutes),
    endUtc: kvLocalToUtc(yy, mm2, dd2, parseFloat(btn.dataset.end), lastScanPlace.tzOffsetMinutes),
  }]);
});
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
    const note = `<p class="note-text">${tx("No sunrise or sunset on this date at this latitude (polar day/night) — Hora, Choghadiya and Rahu Kaal are undefined for this day. Panchanga, transits and the Bala/Bhadra/Panchaka checks below still apply.", "इस तिथि को इस अक्षांश पर न सूर्योदय है न सूर्यास्त (ध्रुवीय दिन/रात) — इस दिन के लिए होरा, चौघड़िया और राहु काल अपरिभाषित हैं। नीचे के पंचांग, गोचर और बल/भद्रा/पंचक जांचें फिर भी लागू हैं।", "या तारखेला या अक्षांशावर ना सूर्योदय ना सूर्यास्त (ध्रुवीय दिवस/रात्र) — या दिवसासाठी होरा, चौघडिया आणि राहू काळ अपरिभाषित आहेत. पंचांग, गोचर आणि खालील बाला/भद्रा/पंचक तपासण्या अजूनही लागू आहेत.", "இந்த தேதியில் இந்த அட்சரேகையில் சூரிய உதயமும் இல்லை அஸ்தமனமும் இல்லை (துருவ பகல்/இரவு) — இந்த நாளுக்கு ஹோரை, சோகடியா மற்றும் ராகு காலம் வரையறுக்கப்படவில்லை. பஞ்சாங்கம், கோசாரம் மற்றும் கீழுள்ள பலம்/பத்ரா/பஞ்சக சோதனைகள் இன்னும் பொருந்தும்.")}</p>`;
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
      `<p class="note-text">${tx(`${leftTxt} left · ends ${fmtHours(seg.end)}`, `${leftTxt} शेष · समाप्ति ${fmtHours(seg.end)}`, `${leftTxt} शिल्लक · समाप्ती ${fmtHours(seg.end)}`, `${leftTxt} மீதம் · முடிகிறது ${fmtHours(seg.end)}`)}</p>`;
  };
  $("dailyHoraNow").innerHTML = horaNow
    ? `<p><strong>${esc(horaNow.lordName)} ${tx("Hora", "होरा", "होरा", "ஹோரை")}</strong> · ${fmtHours(horaNow.start)}–${fmtHours(horaNow.end)}${horaNow.good ? (tx(" · benefic lord", " · शुभ स्वामी", " · शुभ स्वामी", " · சுப அதிபதி")) : ""}</p>${bar(horaNow)}`
    : `<p class="note-text">${isToday ? "—" : (tx("Pick today's date to see the current hora.", "वर्तमान होरा देखने के लिए आज की तिथि चुनें।", "सध्याची होरा पाहण्यासाठी आजची तारीख निवडा.", "தற்போதைய ஹோரையைப் பார்க்க இன்றைய தேதியைத் தேர்ந்தெடுக்கவும்."))} ${tx(`Day's first hora: ${esc(t.hora[0].lordName)} from ${fmtHours(t.sunrise)}.`, `दिन की पहली होरा: ${esc(t.hora[0].lordName)}, ${fmtHours(t.sunrise)} से।`, `दिवसाची पहिली होरा: ${esc(t.hora[0].lordName)}, ${fmtHours(t.sunrise)} पासून.`, `நாளின் முதல் ஹோரை: ${esc(t.hora[0].lordName)}, ${fmtHours(t.sunrise)} முதல்.`)}</p>`;
  $("dailyChogNow").innerHTML = chogNow
    ? `<p><strong>${esc(chogNow.name)}</strong> · ${fmtHours(chogNow.start)}–${fmtHours(chogNow.end)} · ${chogNow.good ? (tx("favourable", "शुभ", "शुभ", "சாதகம்")) : (tx("avoid for new starts", "नए आरंभ के लिए वर्जित", "नवीन सुरुवातीसाठी वर्जित", "புதிய தொடக்கங்களுக்குத் தவிர்க்கவும்"))}</p>${bar(chogNow)}`
    : `<p class="note-text">${isToday ? "—" : (tx("Pick today's date to see the current choghadiya.", "वर्तमान चौघड़िया देखने के लिए आज की तिथि चुनें।", "सध्याचा चौघडिया पाहण्यासाठी आजची तारीख निवडा.", "தற்போதைய சோகடியாவைப் பார்க்க இன்றைய தேதியைத் தேர்ந்தெடுக்கவும்."))} ${tx(`Day starts with ${esc(t.choghadiya[0].name)} at ${fmtHours(t.sunrise)}.`, `दिन ${esc(t.choghadiya[0].name)} से ${fmtHours(t.sunrise)} पर आरंभ होता है।`, `दिवस ${esc(t.choghadiya[0].name)} ने ${fmtHours(t.sunrise)} वाजता सुरू होतो.`, `நாள் ${esc(t.choghadiya[0].name)} உடன் ${fmtHours(t.sunrise)} இல் தொடங்குகிறது.`)}</p>`;
  const rk = t.trikalam.rahu;
  const inRk = isToday && nowH >= rk.start && nowH < rk.end;
  $("dailyRahuCard").innerHTML = `<p><strong>${fmtHours(rk.start)}–${fmtHours(rk.end)}</strong>${inRk ? ` · <strong>${tx("running now", "अभी चल रहा है", "सध्या सुरू आहे", "இப்போது நடக்கிறது")}</strong>` : ""}</p><p class="note-text">${tx(`Traditionally avoided for starting new ventures. Yamaganda ${fmtHours(t.trikalam.yamaganda.start)}–${fmtHours(t.trikalam.yamaganda.end)} · Gulika ${fmtHours(t.trikalam.gulika.start)}–${fmtHours(t.trikalam.gulika.end)}`, `परंपरागत रूप से नए कार्यों के आरंभ के लिए वर्जित। यमगण्ड ${fmtHours(t.trikalam.yamaganda.start)}–${fmtHours(t.trikalam.yamaganda.end)} · गुलिक ${fmtHours(t.trikalam.gulika.start)}–${fmtHours(t.trikalam.gulika.end)}`, `पारंपरिकपणे नवीन कामांच्या सुरुवातीसाठी वर्जित. यमगंड ${fmtHours(t.trikalam.yamaganda.start)}–${fmtHours(t.trikalam.yamaganda.end)} · गुलिका ${fmtHours(t.trikalam.gulika.start)}–${fmtHours(t.trikalam.gulika.end)}`, `பாரம்பரியமாக புதிய முயற்சிகளைத் தொடங்கத் தவிர்க்கப்படுகிறது. யமகண்டம் ${fmtHours(t.trikalam.yamaganda.start)}–${fmtHours(t.trikalam.yamaganda.end)} · குளிகை ${fmtHours(t.trikalam.gulika.start)}–${fmtHours(t.trikalam.gulika.end)}`)}</p>`;
}
setInterval(() => { if (lastDailyCtx) paintNowCards(); }, 60000);

// ---------- Phase B: festival calendar, period rashifal, baby names ----------
const MONTHS_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const MONTHS_L = () => MONTHS_BY_LANG[lang] || MONTHS_EN;
let festState = { yearOffset: 0, month: null, data: null, placeKey: "" };

async function renderFestivals(place) {
  const year = new Date().getFullYear() + festState.yearOffset;
  // Phase B Pack 2: the festival cache key includes both Daily
  // conventions, so switching either re-computes the calendar.
  const key = `${place.lat},${place.lon},${place.tzOffsetMinutes}|${year}|${dailySunMode()}|${dailyMonthSystem()}`;
  if (festState.placeKey !== key) {
    festState.placeKey = key;
    const data = await ephem.call("COMPUTE_FESTIVALS", { place, year, sunMode: dailySunMode(), monthSystem: dailyMonthSystem() });
    if (festState.placeKey !== key) return; // superseded while computing
    festState.data = data;
    const sel = $("festMonthSel");
    sel.innerHTML = MONTHS_EN.map((m, i) => `<option value="${i}">${MONTHS_L()[i]}</option>`).join("");
    if (festState.month == null) festState.month = festState.yearOffset === 0 ? new Date().getMonth() : 0;
    sel.value = String(festState.month);
    $("festMath").innerHTML = tx(
      `<p>Every date is computed by this site's own panchanga engine: the tithi at sunrise and, for each named festival, at its classical deciding moment (sunset, midday, midnight, afternoon). Amanta month naming: a lunar month takes the name of the solar ingress (sankranti) inside it; a month with no ingress is Adhika Maas. Ekadashi is read at arunodaya (pre-dawn) or sunrise. Where traditions differ, the difference is printed in the entry's note rather than hidden.</p>`,
      `<p>हर तिथि इसी साइट के पंचांग इंजन से गिनी गई है: सूर्योदय की तिथि, और हर त्योहार के लिए उसका निर्णय-क्षण (संध्या, मध्याह्न, मध्यरात्रि, अपराह्ण)। अमांत मास-नामकरण: मास उस संक्रांति से नाम पाता है जो उसमें पड़ती है; बिना संक्रांति वाला मास अधिक मास होता है। एकादशी अरोणोदय या सूर्योदय पर देखी जाती है। जहाँ परम्पराएँ भिन्न हैं, अंतर नोट में लिखा है।</p>`,
      `<p>प्रत्येक तारीख या साइटच्याच पंचांग इंजिनने गणली आहे: सूर्योदयाची तिथी, आणि प्रत्येक नामित सणासाठी त्याचा शास्त्रीय निर्णय-क्षण (संध्याकाळ, मध्यान्ह, मध्यरात्र, अपराह्ण). अमांत महिना-नामकरण: चंद्र महिना त्यात पडणाऱ्या सौर प्रवेशाचे (संक्रांतीचे) नाव घेतो; प्रवेश नसलेला महिना अधिक मास असतो. एकादशी अरोणोदय (पहाटेपूर्व) किंवा सूर्योदयावर वाचली जाते. जिथे परंपरा वेगळ्या आहेत, तिथे फरक नोंदीत छापला आहे, लपवलेला नाही.</p>`,
      `<p>ஒவ்வொரு தேதியும் இந்த தளத்தின் சொந்த பஞ்சாங்க எஞ்சினால் கணக்கிடப்படுகிறது: சூரிய உதயத்தில் திதி மற்றும், ஒவ்வொரு பெயரிடப்பட்ட பண்டிகைக்கும், அதன் சாஸ்திர தீர்மான தருணம் (மாலை, நண்பகல், நள்ளிரவு, பிற்பகல்). அமாந்த மாதப் பெயரிடல்: ஒரு சந்திர மாதம் அதற்குள் வரும் சூரிய நுழைவின் (சங்கராந்தி) பெயரை எடுக்கிறது; நுழைவு இல்லாத மாதம் அதிக மாதம். ஏகாதசி அருணோதயத்தில் (விடியற்காலைக்கு முன்) அல்லது சூரிய உதயத்தில் படிக்கப்படுகிறது. மரபுகள் வேறுபடும் இடங்களில், வித்தியாசம் மறைக்கப்படாமல் பதிவில் அச்சிடப்படுகிறது.</p>`)
      + (dailyMonthSystem() === "purnimanta" ? tx(
        `<p><strong>Purnimanta naming is in use above.</strong> Rule: a purnimanta month runs from the day after one Purnima to the next Purnima, so a day in the bright half keeps its amanta month name, and a day in the dark half takes the following month's name. Festival dates do not move — the deciding rules are amanta-based and only the printed month names follow the purnimanta reckoning.</p>`,
        `<p><strong>ऊपर पूर्णिमांत नामकरण उपयोग हुआ है।</strong> नियम: पूर्णिमांत मास एक पूर्णिमा के अगले दिन से अगली पूर्णिमा तक चलता है, इसलिए शुक्ल पक्ष के दिन का नाम अमांत जैसा ही रहता है, और कृष्ण पक्ष के दिन को अगले मास का नाम मिलता है। त्योहारों की तिथियाँ नहीं बदलतीं — निर्णय-नियम अमांत आधारित हैं, केवल छपे मास-नाम पूर्णिमांत पद्धति से हैं।</p>`,
        `<p><strong>वर पूर्णिमांत नामकरण वापरले आहे.</strong> नियम: पूर्णिमांत महिना एका पौर्णिमेच्या दुसऱ्या दिवसापासून पुढच्या पौर्णिमेपर्यंत चालतो, म्हणून शुक्ल पक्षातील दिवसाचे नाव अमांतप्रमाणेच राहते, आणि कृष्ण पक्षातील दिवसाला पुढच्या महिन्याचे नाव मिळते. सणांच्या तारखा बदलत नाहीत — निर्णय-नियम अमांत-आधारित आहेत, फक्त छापलेली महिना-नावे पूर्णिमांत पद्धतीची आहेत.</p>`,
        `<p><strong>மேலே பூர்ணிமாந்தப் பெயரிடல் பயன்படுத்தப்படுகிறது.</strong> விதி: ஒரு பூர்ணிமாந்த மாதம் ஒரு பௌர்ணமியின் மறுநாளிலிருந்து அடுத்த பௌர்ணமி வரை நீடிக்கிறது, எனவே வளர்பிறை நாள் அதன் அமாந்த மாதப் பெயரையே வைத்திருக்கிறது, தேய்பிறை நாள் அடுத்த மாதத்தின் பெயரை எடுக்கிறது. பண்டிகைத் தேதிகள் நகராது — தீர்மான விதிகள் அமாந்த அடிப்படையிலானவை, அச்சிடப்பட்ட மாதப் பெயர்கள் மட்டுமே பூர்ணிமாந்த முறையைப் பின்பற்றுகின்றன.</p>`) : "");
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
      <p><strong>${d} ${MONTHS_L()[month]} ${data.year}</strong> — <strong>${esc((FESTIVAL_BY_LANG[lang] || {})[e.id] || e.name)}</strong>${e.tithiLabel ? ` · ${esc(e.tithiLabel)}` : ""}</p>
      <p class="note-text">${tx("Rule", "नियम", "नियम", "விதி")}: ${esc(e.rule)}</p>
      ${e.note ? `<p class="note-text">${esc(e.note)}</p>` : ""}
      ${e.katha ? `<p class="note-text">${esc(e.katha)}</p>` : ""}
    </div>`).join("")).join("") : `<p class="note-text">${tx("No entries this month.", "इस महीने कोई प्रविष्टि नहीं।", "या महिन्यात कोणतीही नोंद नाही.", "இந்த மாதத்தில் பதிவுகள் இல்லை.")}</p>`;
}

let rfKind = "daily";
async function renderPeriodRashifal(place) {
  const box = $("rashifalPeriod");
  if (!box || rfKind === "daily") return;
  const { y, mo, d } = lastDailyCtx || (() => { const n = new Date(); return { y: n.getFullYear(), mo: n.getMonth() + 1, d: n.getDate() }; })();
  const hi = lang === "hi";
  box.innerHTML = `<p class="note-text">${tx("Computing transits…", "गोचर गणना हो रही है…", "गोचर गणना होत आहे…", "கோசாரம் கணக்கிடப்படுகிறது…")}</p>`;
  const data = await ephem.call("COMPUTE_RASHIFAL", { kind: rfKind, anchor: { y, m: mo, d }, tzOffsetMinutes: place.tzOffsetMinutes });
  const ord = (h) => (tx(`${ordinal(h)} house`, `${h}वाँ भाव`, `${h}वा भाव`, `${ordinal(h)} house`));
  box.innerHTML = `<p class="note-text"><strong>${esc(data.label)}</strong> · ${data.startISO} – ${data.endISO} · ${tx("ingresses in period", "इस अवधि में प्रवेश", "या कालावधीतील प्रवेश", "காலத்தில் நுழைவுகள்")}: ${data.ingressCount}</p><div class="rashifal-grid">` +
    data.rows.map((r) => {
      const f = r.facts;
      const lines = [
        ...f.slow.map((g) => `${(PLANETS_BY_LANG[lang] || PLANET_NAMES)[g.planet] || g.planet}: ${signName(SIGNS.indexOf(g.signName))} — ${ord(g.house)}`),
        `${tx("Sun", "सूर्य", "सूर्य", "சூரியன்")}: ${ord(f.sunHouse)}`,
        ...f.ingresses.map((g) => `${(PLANETS_BY_LANG[lang] || PLANET_NAMES)[g.planet] || g.planet} → ${signName(g.toSign)} (${ord(g.house)}) · ${g.dateISO}`),
        ...(f.moonHouses && f.moonHouses.length ? [`${tx("Moon houses", "चंद्र भाव", "चंद्र भाव", "சந்திர பாவங்கள்")}: ${f.moonHouses.join(", ")}`] : []),
        ...(f.moonIngressCount ? [`${tx("Moon sign changes this month", "महीने में चंद्र प्रवेश", "या महिन्यातील चंद्र प्रवेश", "இந்த மாதத்தில் சந்திர ராசி மாற்றங்கள்")}: ${f.moonIngressCount}`] : []),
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
  sylSel.innerHTML = `<option value="">${tx("All syllables", "सभी अक्षर", "सर्व अक्षरे", "அனைத்து எழுத்துகள்")}</option>` + NAKSHATRAS.map((nk, i) =>
    `<optgroup label="${esc(nakName(i))}">${PADA_SYLLABLES[i].map((s, p) => `<option value="${esc(s)}">${esc(s)} — ${esc(nakName(i))} ${tx("pada", "पाद", "पाद", "பாதம்")} ${p + 1}</option>`).join("")}</optgroup>`).join("");
  sylSel.value = keepSyl;
  const gSel = $("nameGenderSel");
  const keepG = gSel.value;
  gSel.innerHTML = `<option value="">${tx("All", "सभी", "सर्व", "அனைத்தும்")}</option><option value="m">${tx("Boy", "लड़का", "मुलगा", "ஆண் குழந்தை")}</option><option value="f">${tx("Girl", "लड़की", "मुलगी", "பெண் குழந்தை")}</option><option value="u">${tx("Either", "कोई भी", "कोणतेही", "எதுவும்")}</option>`;
  gSel.value = keepG;
  $("nameSearch").placeholder = tx("Search a name…", "नाम खोजें…", "नाव शोधा…", "பெயரைத் தேடவும்…");
  $("namesSource").textContent = NAMES_SOURCE_NOTE;
}
function paintNames() {
  const hi = lang === "hi";
  const q = $("nameSearch").value.trim().toLowerCase();
  const syl = $("nameSylSel").value;
  const g = $("nameGenderSel").value;
  const rows = BABY_NAMES.filter((e) => (!q || e.n.toLowerCase().includes(q)) && (!syl || e.syl === syl) && (!g || e.g === g));
  $("namesResults").innerHTML = rows.length
    ? `<p class="note-text">${rows.length} ${tx("names", "नाम", "नावे", "பெயர்கள்")}</p><div class="table-scroll"><table class="kv-table"><thead><tr><th>${tx("Name", "नाम", "नाव", "பெயர்")}</th><th>${tx("Meaning", "अर्थ", "अर्थ", "பொருள்")}</th><th>${tx("Origin", "मूल", "मूळ", "தோற்றம்")}</th><th>${tx("Syllable", "अक्षर", "अक्षर", "எழுத்து")}</th><th></th></tr></thead><tbody>` +
      rows.map((e) => `<tr><td><strong>${esc(e.n)}</strong></td><td>${esc(e.meaning)}</td><td>${esc(e.lang)}</td><td>${esc(e.syl)}</td><td>${e.g === "m" ? (tx("Boy", "लड़का", "मुलगा", "ஆண் குழந்தை")) : e.g === "f" ? (tx("Girl", "लड़की", "मुलगी", "பெண் குழந்தை")) : (tx("Either", "कोई भी", "कोणतेही", "எதுவும்"))}</td></tr>`).join("") +
      `</tbody></table></div>`
    : `<p class="note-text">${tx("No name in the starter collection for this selection yet — the collection grows by verified additions only.", "इस अक्षर के लिए अभी संग्रह में कोई नाम नहीं है — संग्रह सत्यापित नामों से ही बढ़ता है।", "या निवडीसाठी प्रारंभिक संग्रहात अद्याप कोणतेही नाव नाही — संग्रह फक्त पडताळलेल्या भरांनीच वाढतो.", "இந்தத் தேர்வுக்கு தொடக்கத் தொகுப்பில் இன்னும் பெயர் இல்லை — தொகுப்பு சரிபார்க்கப்பட்ட சேர்க்கைகளால் மட்டுமே வளர்கிறது.")}</p>`;
}
paintNamesControls();
paintNames();
$("nameSearch")?.addEventListener("input", paintNames);
$("nameSylSel")?.addEventListener("change", paintNames);
$("nameGenderSel")?.addEventListener("change", paintNames);
// (The names/festivals/period-rashifal repaint on a language change
// moved into setLang() in Phase D, so menu-driven switches repaint too.)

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
    $("shuddhiBlock").innerHTML = `<p class="note-text">${tx("Muhurta Shuddhi needs sunrise-based segments, which do not exist on a polar day/night date.", "मुहूर्त शुद्धि के लिए सूर्योदय-आधारित खंड चाहिए, जो ध्रुवीय दिन/रात वाली तिथि पर नहीं होते।", "मुहूर्त शुद्धीसाठी सूर्योदय-आधारित खंड लागतात, जे ध्रुवीय दिवस/रात्र तारखेला नसतात.", "முகூர்த்த சுத்திக்கு சூரிய உதயம் அடிப்படையிலான பகுதிகள் தேவை, அவை துருவ பகல்/இரவு தேதியில் இருக்காது.")}</p>`;
  } else {
    const horaNow = isToday ? segAt(t.hora, nowH < t.sunrise ? nowH + 24 : nowH) : null;
    const chogNow = isToday ? segAt(t.choghadiya, nowH < t.sunrise ? nowH + 24 : nowH) : null;
    const rk = t.trikalam.rahu;

    let hh = `<thead><tr><th>${tx("Hora", "होरा", "होरा", "ஹோரை")}</th><th>${tx("Lord", "स्वामी", "स्वामी", "அதிபதி")}</th><th>${tx("Start", "आरंभ", "सुरुवात", "தொடக்கம்")}</th><th>${tx("End", "समाप्ति", "समाप्ती", "முடிவு")}</th><th></th></tr></thead><tbody>`;
    t.hora.forEach((s, i) => { hh += `<tr${horaNow === s ? ' class="row-now"' : ""}><td>${i + 1}${s.night ? (tx(" (night)", " (रात्रि)", " (रात्र)", " (இரவு)")) : ""}</td><td>${esc(s.lordName)}</td><td class="num">${fmtHours(s.start)}</td><td class="num">${fmtHours(s.end)}</td><td>${s.good ? (tx("benefic", "शुभ", "शुभ", "சுபம்")) : ""}</td></tr>`; });
    $("horaTable").innerHTML = hh + "</tbody>";
    let ch = `<thead><tr><th>${tx("Choghadiya", "चौघड़िया", "चौघडिया", "சோகடியா")}</th><th>${tx("Type", "प्रकार", "प्रकार", "வகை")}</th><th>${tx("Start", "आरंभ", "सुरुवात", "தொடக்கம்")}</th><th>${tx("End", "समाप्ति", "समाप्ती", "முடிவு")}</th><th></th></tr></thead><tbody>`;
    t.choghadiya.forEach((s, i) => { ch += `<tr${chogNow === s ? ' class="row-now"' : ""}><td>${i + 1}${s.night ? (tx(" (night)", " (रात्रि)", " (रात्र)", " (இரவு)")) : ""}</td><td>${esc(s.name)}</td><td class="num">${fmtHours(s.start)}</td><td class="num">${fmtHours(s.end)}</td><td>${s.good ? (tx("favourable", "शुभ", "शुभ", "சாதகம்")) : (tx("avoid", "वर्जित", "वर्जित", "தவிர்க்கவும்"))}</td></tr>`; });
    $("choghadiyaTable").innerHTML = ch + "</tbody>";
    document.getElementById("calChogBtn")?.closest("p")?.remove();
    $("choghadiyaTable").insertAdjacentHTML("afterend", `<p><button type="button" class="btn-outline" id="calChogBtn">${tx("Add today's Choghadiya to calendar", "आज की चौघड़िया कैलेंडर में जोड़ें", "आजची चौघडिया कॅलेंडरमध्ये जोडा", "இன்றைய சோகடியாவை காலண்டரில் சேர்")}</button></p>`);
    $("calChogBtn").addEventListener("click", () => {
      downloadIcs("kundlived-choghadiya.ics", t.choghadiya.map((s) => ({
        title: `Choghadiya — ${s.name}`,
        desc: "Choghadiya periods from KundliVed Daily — https://kundlived.pages.dev/guides/what-is-choghadiya",
        startUtc: kvLocalToUtc(y, mo, d, s.start, place.tzOffsetMinutes),
        endUtc: kvLocalToUtc(y, mo, d, s.end, place.tzOffsetMinutes),
      })));
    });
    $("trikalamBlock").innerHTML = `<p class="note-text">${tx(`Trikalam today — Rahu Kaal <strong>${fmtHours(rk.start)}–${fmtHours(rk.end)}</strong> · Yamaganda <strong>${fmtHours(t.trikalam.yamaganda.start)}–${fmtHours(t.trikalam.yamaganda.end)}</strong> · Gulika Kaal <strong>${fmtHours(t.trikalam.gulika.start)}–${fmtHours(t.trikalam.gulika.end)}</strong>. Each lasts 1/8 of the day length.`, `आज के त्रिकाल — राहु काल <strong>${fmtHours(rk.start)}–${fmtHours(rk.end)}</strong> · यमगण्ड <strong>${fmtHours(t.trikalam.yamaganda.start)}–${fmtHours(t.trikalam.yamaganda.end)}</strong> · गुलिक काल <strong>${fmtHours(t.trikalam.gulika.start)}–${fmtHours(t.trikalam.gulika.end)}</strong>। प्रत्येक दिन की लंबाई का 1/8 होता है।`, `आजचे त्रिकाल — राहू काळ <strong>${fmtHours(rk.start)}–${fmtHours(rk.end)}</strong> · यमगंड <strong>${fmtHours(t.trikalam.yamaganda.start)}–${fmtHours(t.trikalam.yamaganda.end)}</strong> · गुलिका काळ <strong>${fmtHours(t.trikalam.gulika.start)}–${fmtHours(t.trikalam.gulika.end)}</strong>. प्रत्येक दिवसाच्या लांबीच्या 1/8 काळ टिकतो.`, `இன்றைய திரிகாலம் — ராகு காலம் <strong>${fmtHours(rk.start)}–${fmtHours(rk.end)}</strong> · யமகண்டம் <strong>${fmtHours(t.trikalam.yamaganda.start)}–${fmtHours(t.trikalam.yamaganda.end)}</strong> · குளிகை காலம் <strong>${fmtHours(t.trikalam.gulika.start)}–${fmtHours(t.trikalam.gulika.end)}</strong>. ஒவ்வொன்றும் நாள் நீளத்தின் 1/8 காலம் நீடிக்கும்.`)}</p>`;
    $("trikalamBlock").innerHTML += explainLink("/guides/what-is-choghadiya", "What is Choghadiya? Gauri vs Shubha Hora explained", "चौघड़िया क्या है? गौरी और शुभ होरा का अंतर", "चौघडिया म्हणजे काय? गौरी आणि शुभ होरा यांतील फरक", "சோகடியா என்றால் என்ன? கௌரி மற்றும் சுப ஹோரை வேறுபாடு");
  }

  // Tara / Chandra Bala from the profile (or manual) birth star + sign.
  const birthNak = parseInt($("tbBirthNak").value || "0", 10);
  const birthSign = parseInt($("tbBirthSign").value || "0", 10);
  const tb = taraBala(birthNak, dp.nakshatra.index);
  $("taraBlock").innerHTML = `<div class="panel-head"><h3>${tx("Tara Bala", "तारा बल", "तारा बल", "தாரா பலம்")}</h3></div>
    <p>${tx(`From your birth star <strong>${nakName(birthNak)}</strong> to today's <strong>${nakName(dp.nakshatra.index)}</strong>: count ${tb.count} → <strong>${esc(tb.name)}</strong> (${esc(tb.quality)}) — ${tb.good ? "favourable" : "not favourable"} today.`, `आपके जन्म नक्षत्र <strong>${nakName(birthNak)}</strong> से आज के <strong>${nakName(dp.nakshatra.index)}</strong> तक: गिनती ${tb.count} → <strong>${esc(tb.name)}</strong> (${esc(tb.quality)}) — आज ${tb.good ? "शुभ" : "शुभ नहीं"}।`, `तुमच्या जन्म नक्षत्र <strong>${nakName(birthNak)}</strong> पासून आजच्या <strong>${nakName(dp.nakshatra.index)}</strong> पर्यंत: मोजणी ${tb.count} → <strong>${esc(tb.name)}</strong> (${esc(tb.quality)}) — आज ${tb.good ? "शुभ" : "शुभ नाही"}.`, `உங்கள் பிறப்பு நட்சத்திரம் <strong>${nakName(birthNak)}</strong> இலிருந்து இன்றைய <strong>${nakName(dp.nakshatra.index)}</strong> வரை: எண்ணிக்கை ${tb.count} → <strong>${esc(tb.name)}</strong> (${esc(tb.quality)}) — இன்று ${tb.good ? "சாதகம்" : "சாதகமல்ல"}.`)}</p>`;
  $("taraBlock").innerHTML += explainLink("/guides/tara-bala-chandra-bala", "Tara Bala and Chandra Bala explained simply", "तारा बल और चंद्र बल सरल भाषा में", "तारा बल आणि चंद्र बल सोप्या भाषेत", "தாரா பலம் மற்றும் சந்திர பலம் எளிய விளக்கம்");
  const cb = chandraBala(birthSign, SIGNS_SAFE(dp.moonSign)); // dp.moonSign is a sign NAME (daily.js); chandraBala expects an index
  $("chandraBlock").innerHTML = `<div class="panel-head"><h3>${tx("Chandra Bala", "चंद्र बल", "चंद्र बल", "சந்திர பலம்")}</h3></div>
    <p>${tx(`Transit Moon is in the <strong>${cb.house}${["st", "nd", "rd"][cb.house - 1] || "th"}</strong> house from your birth Moon sign (${signName(birthSign)}) — ${cb.favourable ? "favourable (houses 1, 3, 6, 7, 10, 11)" : "not in the favourable set (1, 3, 6, 7, 10, 11)"} today.`, `गोचर चंद्र आपकी जन्म चंद्र राशि (${signName(birthSign)}) से <strong>${cb.house}वें</strong> भाव में है — आज ${cb.favourable ? "शुभ (भाव 1, 3, 6, 7, 10, 11)" : "शुभ समूह (1, 3, 6, 7, 10, 11) में नहीं"}।`, `गोचर चंद्र तुमच्या जन्म चंद्र राशी (${signName(birthSign)}) पासून <strong>${cb.house}व्या</strong> भावात आहे — आज ${cb.favourable ? "शुभ (भाव 1, 3, 6, 7, 10, 11)" : "शुभ संचात नाही (1, 3, 6, 7, 10, 11)"}.`, `கோசார சந்திரன் உங்கள் பிறப்பு சந்திர ராசியிலிருந்து (${signName(birthSign)}) <strong>${cb.house}</strong> ஆம் பாவத்தில் உள்ளார் — இன்று ${cb.favourable ? "சாதகம் (பாவங்கள் 1, 3, 6, 7, 10, 11)" : "சாதக தொகுப்பில் இல்லை (1, 3, 6, 7, 10, 11)"}.`)}</p>`;

  // Bhadra
  $("bhadraBlock").innerHTML = `<div class="panel-head"><h3>${tx("Bhadra (Vishti Karana)", "भद्रा (विष्टि करण)", "भद्रा (विष्टी करण)", "பத்ரா (விஷ்டி கரணம்)")}</h3></div>` +
    (bwHours.length
      ? bwHours.map((w) => `<p><strong>${fmtHours(w.start)}</strong> (${esc(w.startDate)}) → <strong>${fmtHours(w.end)}</strong> (${esc(w.endDate)}) — ${tx("traditionally avoided for auspicious starts.", "परंपरागत रूप से शुभ आरंभों के लिए वर्जित।", "पारंपरिकपणे शुभ सुरुवातींसाठी वर्जित.", "பாரம்பரியமாக சுப தொடக்கங்களுக்குத் தவிர்க்கப்படுகிறது.")}</p>`).join("")
      : `<p>${tx("No Bhadra (Vishti) period on this date.", "इस तिथि को कोई भद्रा (विष्टि) अवधि नहीं है।", "या तारखेला कोणताही भद्रा (विष्टी) कालावधी नाही.", "இந்த தேதியில் பத்ரா (விஷ்டி) காலம் இல்லை.")}</p>`);

  // Panchaka period
  const pk = bundle.panchaka;
  $("panchakaBlock").innerHTML = `<div class="panel-head"><h3>${tx("Panchaka", "पंचक", "पंचक", "பஞ்சகம்")}</h3></div>` +
    (pk.active
      ? `<p>${tx(`<strong>Panchaka is running</strong> (Moon in Aquarius–Pisces). Started ${esc(pk.start.dateISO)} ${fmtHours(pk.start.hours)} · ends ${esc(pk.end.dateISO)} ${fmtHours(pk.end.hours)}.`, `<strong>पंचक चल रहा है</strong> (चंद्र कुम्भ–मीन में)। आरंभ ${esc(pk.start.dateISO)} ${fmtHours(pk.start.hours)} · समाप्ति ${esc(pk.end.dateISO)} ${fmtHours(pk.end.hours)}।`, `<strong>पंचक सुरू आहे</strong> (चंद्र कुंभ–मीन मध्ये). सुरुवात ${esc(pk.start.dateISO)} ${fmtHours(pk.start.hours)} · समाप्ती ${esc(pk.end.dateISO)} ${fmtHours(pk.end.hours)}.`, `<strong>பஞ்சகம் நடக்கிறது</strong> (சந்திரன் கும்பம்–மீனத்தில்). தொடங்கியது ${esc(pk.start.dateISO)} ${fmtHours(pk.start.hours)} · முடிகிறது ${esc(pk.end.dateISO)} ${fmtHours(pk.end.hours)}.`)}</p>`
      : `<p>${tx(`Not in Panchaka. Next period: ${esc(pk.start.dateISO)} ${fmtHours(pk.start.hours)} → ${esc(pk.end.dateISO)} ${fmtHours(pk.end.hours)}.`, `पंचक नहीं चल रहा। अगली अवधि: ${esc(pk.start.dateISO)} ${fmtHours(pk.start.hours)} → ${esc(pk.end.dateISO)} ${fmtHours(pk.end.hours)}।`, `पंचक सुरू नाही. पुढील कालावधी: ${esc(pk.start.dateISO)} ${fmtHours(pk.start.hours)} → ${esc(pk.end.dateISO)} ${fmtHours(pk.end.hours)}.`, `பஞ்சகத்தில் இல்லை. அடுத்த காலம்: ${esc(pk.start.dateISO)} ${fmtHours(pk.start.hours)} → ${esc(pk.end.dateISO)} ${fmtHours(pk.end.hours)}.`)}</p>`);

  // Panchaka Rahitha windows
  const pr = bundle.rahitha;
  if (pr.polar) {
    $("rahithaBlock").innerHTML = `<div class="panel-head"><h3>${tx("Panchaka Rahitha (rising-sign windows)", "पंचक रहित (उदय-राशि अवधियाँ)", "पंचक रहित (उदय-राशी खिडक्या)", "பஞ்சக ரஹிதம் (உதய-ராசி சாளரங்கள்)")}</h3></div><p class="note-text">${tx("Needs a sunrise — undefined on this polar date.", "सूर्योदय चाहिए — इस ध्रुवीय तिथि पर अपरिभाषित।", "सूर्योदय लागतो — या ध्रुवीय तारखेला अपरिभाषित.", "சூரிய உதயம் தேவை — இந்த துருவ தேதியில் வரையறுக்கப்படவில்லை.")}</p>`;
  } else {
    let rh = `<div class="panel-head"><h3>${tx("Panchaka Rahitha (rising-sign windows)", "पंचक रहित (उदय-राशि अवधियाँ)", "पंचक रहित (उदय-राशी खिडक्या)", "பஞ்சக ரஹிதம் (உதய-ராசி சாளரங்கள்)")}</h3></div><div class="table-scroll"><table class="kv-table"><thead><tr><th>${tx("Lagna", "लग्न", "लग्न", "லக்னம்")}</th><th>${tx("Start", "आरंभ", "सुरुवात", "தொடக்கம்")}</th><th>${tx("End", "समाप्ति", "समाप्ती", "முடிவு")}</th><th>${tx("Remainder", "शेष", "शेष", "மீதம்")}</th></tr></thead><tbody>`;
    for (const w of pr.windows) {
      rh += `<tr><td>${signName(w.sign)}</td><td class="num">${fmtHours(w.start)}</td><td class="num">${fmtHours(w.end)}</td><td>${w.bad ? `<strong>${w.remainder} — ${esc(w.bad)} ${tx("Panchaka", "पंचक", "पंचक", "பஞ்சகம்")}</strong>` : `${w.remainder} — ${tx("rahitha (clear)", "रहित (स्पष्ट)", "रहित (स्पष्ट)", "ரஹிதம் (தெளிவு)")}`}</td></tr>`;
    }
    $("rahithaBlock").innerHTML = rh + "</tbody></table></div>";
  }

  // Muhurta Shuddhi (Addition: classical filters over today's segments)
  if (!t.polar) {
    const overlaps = (a, b, c, d2) => a < d2 && c < b;
    const clean = (c) => c.good && !overlaps(c.start, c.end, t.trikalam.rahu.start, t.trikalam.rahu.end) && !bwHours.some((w) => overlaps(c.start, c.end, w.start, w.end));
    const daySegs = t.choghadiya.filter((c) => !c.night);
    const winList = (segs) => segs.length ? segs.slice(0, 4).map((c) => `${esc(c.name)} ${fmtHours(c.start)}–${fmtHours(c.end)}`).join(" · ") : (tx("No qualifying window today", "आज कोई योग्य अवधि नहीं", "आज कोणताही पात्र कालावधी नाही", "இன்று தகுதியான சாளரம் இல்லை"));
    const travel = daySegs.filter(clean);
    const business = daySegs.filter((c) => clean(c) && ["Labha", "Amrit", "Shubha"].includes(c.name));
    const griha = daySegs.filter(clean);
    $("shuddhiBlock").innerHTML = ({ en: `
      <div class="grid-3">
        <div><h4>Travel start</h4><p class="note-text">Filter: favourable Choghadiya, outside Rahu Kaal and Bhadra${tb.good ? "; Tara Bala favourable ✓" : "; Tara Bala not favourable today — extra caution"}${pk.active ? "; Panchaka running — classical texts advise postponing long journeys where possible" : ""}.</p><p>${winList(travel)}</p></div>
        <div><h4>Business / venture start</h4><p class="note-text">Filter: Labha, Amrit or Shubha Choghadiya, outside Rahu Kaal and Bhadra.</p><p>${winList(business)}</p></div>
        <div><h4>Griha Pravesh</h4><p class="note-text">Filter: favourable Choghadiya, outside Rahu Kaal and Bhadra${cb.favourable ? "; Chandra Bala favourable ✓" : "; Chandra Bala not favourable today"}${pk.active ? "; Panchaka running — traditionally avoided for house entry" : ""}.</p><p>${winList(griha)}</p></div>
      </div>`, hi: `
      <div class="grid-3">
        <div><h4>यात्रा आरंभ</h4><p class="note-text">फ़िल्टर: शुभ चौघड़िया, राहु काल और भद्रा से बाहर${tb.good ? "; तारा बल शुभ ✓" : "; तारा बल आज शुभ नहीं — अतिरिक्त सावधानी"}${pk.active ? "; पंचक चल रहा है — शास्त्रीय ग्रंथ लंबी यात्राएँ संभव हो तो टालने की सलाह देते हैं" : ""}।</p><p>${winList(travel)}</p></div>
        <div><h4>व्यापार / नया कार्य आरंभ</h4><p class="note-text">फ़िल्टर: लाभ, अमृत या शुभ चौघड़िया, राहु काल और भद्रा से बाहर।</p><p>${winList(business)}</p></div>
        <div><h4>गृह प्रवेश</h4><p class="note-text">फ़िल्टर: शुभ चौघड़िया, राहु काल और भद्रा से बाहर${cb.favourable ? "; चंद्र बल शुभ ✓" : "; चंद्र बल आज शुभ नहीं"}${pk.active ? "; पंचक चल रहा है — परंपरागत रूप से गृह प्रवेश के लिए वर्जित" : ""}।</p><p>${winList(griha)}</p></div>
      </div>`, mr: `
      <div class="grid-3">
        <div><h4>प्रवास आरंभ</h4><p class="note-text">गाळण: शुभ चौघडिया, राहू काळ आणि भद्रेच्या बाहेर${tb.good ? "; तारा बल शुभ ✓" : "; तारा बल आज शुभ नाही — अतिरिक्त सावधानी"}${pk.active ? "; पंचक सुरू आहे — शास्त्रीय ग्रंथ लांब प्रवास शक्य असल्यास टाळण्याचा सल्ला देतात" : ""}.</p><p>${winList(travel)}</p></div>
        <div><h4>व्यवसाय / नवीन कामाचा आरंभ</h4><p class="note-text">गाळण: लाभ, अमृत किंवा शुभ चौघडिया, राहू काळ आणि भद्रेच्या बाहेर.</p><p>${winList(business)}</p></div>
        <div><h4>गृह प्रवेश</h4><p class="note-text">गाळण: शुभ चौघडिया, राहू काळ आणि भद्रेच्या बाहेर${cb.favourable ? "; चंद्र बल शुभ ✓" : "; चंद्र बल आज शुभ नाही"}${pk.active ? "; पंचक सुरू आहे — पारंपरिकपणे गृह प्रवेशासाठी वर्जित" : ""}.</p><p>${winList(griha)}</p></div>
      </div>`, ta: `
      <div class="grid-3">
        <div><h4>பயணத் தொடக்கம்</h4><p class="note-text">வடிகட்டி: சாதகமான சோகடியா, ராகு காலம் மற்றும் பத்ராவுக்கு வெளியே${tb.good ? "; தாரா பலம் சாதகம் ✓" : "; தாரா பலம் இன்று சாதகமல்ல — கூடுதல் எச்சரிக்கை"}${pk.active ? "; பஞ்சகம் நடக்கிறது — சாஸ்திர நூல்கள் முடிந்தால் நீண்ட பயணங்களை ஒத்திவைக்க அறிவுறுத்துகின்றன" : ""}.</p><p>${winList(travel)}</p></div>
        <div><h4>வணிகம் / புதிய முயற்சி தொடக்கம்</h4><p class="note-text">வடிகட்டி: லாபம், அமிர்தம் அல்லது சுப சோகடியா, ராகு காலம் மற்றும் பத்ராவுக்கு வெளியே.</p><p>${winList(business)}</p></div>
        <div><h4>கிரகப் பிரவேசம்</h4><p class="note-text">வடிகட்டி: சாதகமான சோகடியா, ராகு காலம் மற்றும் பத்ராவுக்கு வெளியே${cb.favourable ? "; சந்திர பலம் சாதகம் ✓" : "; சந்திர பலம் இன்று சாதகமல்ல"}${pk.active ? "; பஞ்சகம் நடக்கிறது — பாரம்பரியமாக வீட்டு நுழைவுக்குத் தவிர்க்கப்படுகிறது" : ""}.</p><p>${winList(griha)}</p></div>
      </div>` })[lang];
  }

  renderMonthlySankranti(bundle.monthly, bundle.sankranti, y, mo, bundle);
}

function renderMonthlySankranti(rows, cal, y, mo, eclBundle) {
  const hi = lang === "hi";
  let mt = `<thead><tr><th>${tx("Day", "दिन", "दिवस", "நாள்")}</th><th>${tx("Sunrise", "सूर्योदय", "सूर्योदय", "சூரிய உதயம்")}</th><th>${tx("Sunset", "सूर्यास्त", "सूर्यास्त", "சூரிய அஸ்தமனம்")}</th><th>${tx("Moonrise", "चंद्रोदय", "चंद्रोदय", "சந்திர உதயம்")}</th><th>${tx("Moonset", "चंद्रास्त", "चंद्रास्त", "சந்திர அஸ்தமனம்")}</th></tr></thead><tbody>`;
  for (const r of rows) {
    mt += `<tr><td>${r.day}</td><td class="num">${fmtHours(r.sunrise)}</td><td class="num">${fmtHours(r.sunset)}</td><td class="num">${fmtHours(r.moonrise)}</td><td class="num">${fmtHours(r.moonset)}</td></tr>`;
  }
  $("monthTable").innerHTML = mt + "</tbody>";
  $("monthInput").value = `${y}-${pad2(mo)}`;
  $("sankrantiYear").textContent = String(y);
  $("sankrantiHead").hidden = false; // heading only appears once a real year fills it
  let st = `<thead><tr><th>${tx("Ingress into", "प्रवेश राशि", "प्रवेश राशी", "நுழையும் ராசி")}</th><th>${tx("Date", "तिथि", "तारीख", "தேதி")}</th><th>${tx("Time (local)", "समय (स्थानीय)", "वेळ (स्थानिक)", "நேரம் (உள்ளூர்)")}</th></tr></thead><tbody>`;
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
  let gt = `<div class="table-scroll"><table class="kv-table"><thead><tr><th></th><th>${tx("Type", "प्रकार", "प्रकार", "வகை")}</th><th>${tx("Maximum (local)", "चरम (स्थानीय)", "शिखर (स्थानिक)", "உச்சம் (உள்ளூர்)")}</th></tr></thead><tbody>`;
  for (const e of bundle.eclipses) gt += `<tr><td>${e.kind}</td><td>${e.type}${e.kind === "Solar" && e.central ? (tx(" · central", " · केंद्रीय", " · मध्यवर्ती", " · மையம்")) : ""}</td><td class="num">${esc(e.local)}</td></tr>`;
  $("grahanBlock").innerHTML = gt + "</tbody></table></div>";
  const pc = bundle.prasnaChart;
  const now = new Date();
  $("prasnaBlock").innerHTML = tx(
    `<p class="note-text"><strong>Chart only — no automatic judgement is given.</strong> Prasna (horary) interpretation is a judgement call for a human astrologer; this site shows the exact chart of the moment at the daily location and nothing more.</p>`,
    `<p class="note-text"><strong>केवल कुंडली — कोई स्वतः निर्णय नहीं दिया जाता।</strong> प्रश्न (होरेरी) व्याख्या मानव ज्योतिषी के विवेक का विषय है; यह साइट दैनिक स्थान पर उस क्षण की ठीक कुंडली दिखाती है, इससे अधिक कुछ नहीं।</p>`,
    `<p class="note-text"><strong>फक्त कुंडली — कोणताही आपोआप निर्णय दिला जात नाही.</strong> प्रश्न (होरेरी) व्याख्या मानवी ज्योतिषाच्या विवेकाचा विषय आहे; ही साइट दैनिक ठिकाणी त्या क्षणाची अचूक कुंडली दाखवते, यापेक्षा अधिक काही नाही.</p>`,
    `<p class="note-text"><strong>ஜாதகம் மட்டுமே — தானியங்கு தீர்ப்பு எதுவும் தரப்படவில்லை.</strong> பிரசன்ன (ஹோரரி) விளக்கம் மனித ஜோதிடரின் முடிவுக்குரியது; இந்த தளம் தினசரி இடத்தில் அந்தத் தருணத்தின் சரியான ஜாதகத்தைக் காட்டுகிறது, அதற்கு மேல் எதுவும் இல்லை.</p>`)
    + renderChartSvg(state.style, occupantsFor(pc, "D1"))
    + `<p class="muted">${tx("Lagna", "लग्न", "लग्न", "லக்னம்")} ${signName(pc.lagna.sign)} ${fmtDMS(pc.lagna.degree)} · ${tx("Moon", "चंद्र", "चंद्र", "சந்திரன்")} ${signName(pc.grahas[1].sign)} ${fmtDMS(pc.grahas[1].degree)} · ${esc(now.toLocaleString())} ${tx("local", "स्थानीय", "स्थानिक", "உள்ளூர்")}</p>`;
}

$("dailyForm").addEventListener("submit", (e) => { e.preventDefault(); renderDaily(); });
// Phase B Pack 2: changing either convention re-renders the Daily
// view at once, so the printed convention line always matches the
// numbers on screen.
$("d-sunMode")?.addEventListener("change", () => renderDaily());
$("d-monthSystem")?.addEventListener("change", () => renderDaily());

// ---------- Batch 3: 30-day Muhurta scanner ----------
// The scan itself runs in the worker (SCAN_MUHURTA — a loop over the
// daily modules). This panel only sends the Daily form's place/date
// and the ACTIVE chart's birth Moon, and renders the filter windows
// that come back. No chart → no scan: the Moon is never invented.
const SCAN_LABELS_HI = { travel: "यात्रा", business: "व्यापार / नया कार्य", study: "अध्ययन / परीक्षा", marriage: "विवाह" };
const SCAN_LABELS_BY_LANG = { hi: SCAN_LABELS_HI, mr: { travel: "प्रवास", business: "व्यवसाय / नवीन काम", study: "अभ्यास / परीक्षा", marriage: "विवाह" }, ta: { travel: "பயணம்", business: "வணிகம் / புதிய முயற்சி", study: "படிப்பு / தேர்வு", marriage: "திருமணம்" } };
function fillScanActivities() {
  const sel = $("scanActivity");
  if (!sel) return;
  // Phase B Pack 2: the static per-event muhurta pages deep-link
  // here as /?muhurta=<activity>#daily — the first fill applies the
  // requested preset (subsequent language re-renders keep the
  // user's current choice).
  if (pendingMuhurtaPreset) {
    sel.dataset.pending = pendingMuhurtaPreset;
    pendingMuhurtaPreset = null;
  }
  const cur = sel.dataset.pending || sel.value || "travel";
  sel.innerHTML = MUHURTA_ACTIVITIES.map((a) => `<option value="${a}">${(SCAN_LABELS_BY_LANG[lang] || {})[a] || MUHURTA_PRESETS[a].label}</option>`).join("");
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
  const head = `<p>${tx(
    `<strong>${res.passedCount} of 30 days</strong> pass every filter in this preset — for a birth Moon in ${nakName(moon.nakshatra.index)} (${signName(moon.sign)}). These are filter windows only; no day is ranked or called best.`,
    `30 दिनों में से <strong>${res.passedCount}</strong> दिन इस फ़िल्टर-समूह से गुज़रे — जन्म चंद्र: ${nakName(moon.nakshatra.index)}, ${signName(moon.sign)} राशि। ये केवल फ़िल्टर अवधियाँ हैं; कोई दिन क्रमबद्ध या “सर्वश्रेष्ठ” नहीं है।`,
    `30 दिवसांपैकी <strong>${res.passedCount}</strong> दिवस या गाळण-समूहातून उत्तीर्ण झाले — जन्म चंद्र: ${nakName(moon.nakshatra.index)}, ${signName(moon.sign)} राशी. हे फक्त गाळण कालावधी आहेत; कोणताही दिवस क्रमबद्ध किंवा "सर्वश्रेष्ठ" नाही.`,
    `30 நாட்களில் <strong>${res.passedCount}</strong> நாட்கள் இந்த வடிகட்டி தொகுப்பைக் கடந்தன — பிறப்பு சந்திரன்: ${nakName(moon.nakshatra.index)}, ${signName(moon.sign)} ராசி. இவை வடிகட்டி சாளரங்கள் மட்டுமே; எந்த நாளும் தரவரிசைப்படுத்தப்படவோ "சிறந்தது" என்று சொல்லப்படவோ இல்லை.`)}</p>`;
  if (!passing.length) {
    $("scanBlock").innerHTML = head + `<p class="note-text">${tx("No day in this span passes all the filters.", "इस अवधि में कोई दिन सभी फ़िल्टरों से नहीं गुज़रा।", "या कालावधीत कोणताही दिवस सर्व गाळणांतून उत्तीर्ण झाला नाही.", "இந்த காலத்தில் எந்த நாளும் அனைத்து வடிகட்டிகளையும் கடக்கவில்லை.")}</p>`;
    return;
  }
  const yn = (b) => b ? "✓" : "✗";
  let th = `<div class="table-scroll"><table class="kv-table"><thead><tr><th>${tx("Date", "तिथि", "तारीख", "தேதி")}</th><th>${tx("Windows (Choghadiya)", "अवधियाँ (चौघड़िया)", "कालावधी (चौघडिया)", "சாளரங்கள் (சோகடியா)")}</th><th>${tx("Filters", "फ़िल्टर", "गाळण", "வடிகட்டிகள்")}</th><th></th></tr></thead><tbody>`;
  for (const r of passing) {
    const wins = r.windows.map((w) => `${esc(w.name)} ${fmtHours(w.start)}–${fmtHours(w.end)}`).join(" · ");
    const filters = `${tx("Tara", "तारा", "तारा", "தாரா")} ${yn(r.tara.good)} (${esc(r.tara.name)}) · ${tx("Chandra", "चंद्र", "चंद्र", "சந்திரன்")} ${yn(r.chandra.favourable)} (${tx(`${ordinal(r.chandra.house)} house`, `${r.chandra.house}वाँ भाव`, `${r.chandra.house}वा भाव`, `${ordinal(r.chandra.house)} house`)}) · ${tx("Panchaka", "पंचक", "पंचक", "பஞ்சகம்")} ${r.panchakaActive ? (tx("running", "चल रहा है", "सुरू आहे", "நடக்கிறது")) : (tx("clear", "नहीं", "नाही", "தெளிவு"))}`;
    th += `<tr><td class="num">${esc(r.dateISO)}</td><td>${wins}</td><td class="note-text">${filters}</td><td>${r.windows.length ? `<button type="button" class="btn-outline cal-muh" data-date="${esc(r.dateISO)}" data-start="${r.windows[0].start}" data-end="${r.windows[0].end}" data-name="${esc(r.windows[0].name)}">${tx("Add first window", "पहली अवधि जोड़ें", "पहिली कालावधी जोडा", "முதல் சாளரத்தைச் சேர்")}</button>` : ""}</td></tr>`;
  }
  $("scanBlock").innerHTML = head + th + "</tbody></table></div>";
}
$("scanForm")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const status = $("scanStatus");
  const hi = lang === "hi";
  if (!lastChart) {
    status.textContent = "";
    $("scanBlock").innerHTML = `<p class="note-text">${tx("Generate a chart above first (or restore a saved profile) — the scan needs your birth Moon's nakshatra and sign, and it never invents them.", "पहले ऊपर कुंडली बनाएँ (या सहेजी हुई प्रोफ़ाइल खोलें) — स्कैन के लिए आपके जन्म चंद्र का नक्षत्र व राशि चाहिए, और यह उन्हें कभी गढ़ता नहीं है।", "आधी वर कुंडली बनवा (किंवा जतन केलेली प्रोफ़ाइल उघडा) — स्कॅनला तुमच्या जन्म चंद्राचे नक्षत्र व राशी लागते, आणि ते ती कधीही गढत नाही.", "முதலில் மேலே ஒரு ஜாதகத்தை உருவாக்கவும் (அல்லது சேமித்த சுயவிவரத்தை மீட்கவும்) — ஸ்கேனுக்கு உங்கள் பிறப்பு சந்திரனின் நட்சத்திரமும் ராசியும் தேவை, அது அவற்றை ஒருபோதும் கற்பனை செய்வதில்லை.")}</p>`;
    return;
  }
  const moon = lastChart.grahas.find((g) => g.name === "Moon");
  const dv = $("d-date").value;
  const [y, mo, d] = dv ? dv.split("-").map(Number) : (() => { const n = new Date(); return [n.getFullYear(), n.getMonth() + 1, n.getDate()]; })();
  const place = { lat: parseFloat($("d-lat").value), lon: parseFloat($("d-lon").value), tzOffsetMinutes: offsetForForm("d", "d-tz", y, mo, d, 12, 0) };
  status.textContent = tx("Scanning 30 days in the worker…", "वर्कर में 30 दिन स्कैन हो रहे हैं…", "वर्करमध्ये 30 दिवस स्कॅन होत आहेत…", "வேர்க்கரில் 30 நாட்கள் ஸ்கேன் செய்யப்படுகின்றன…");
  try {
    const res = await ephem.call("SCAN_MUHURTA", {
      place, year: y, month: mo, day: d, days: 30,
      activity: $("scanActivity").value,
      natalNakIdx: moon.nakshatra.index, natalMoonSign: moon.sign,
      sunMode: dailySunMode(),
    });
    lastScanPlace = place;
    renderScanResult(res, moon);
    status.textContent = "";
  } catch (err) {
    status.textContent = `Scan failed: ${err.message}`;
  }
});
{ const n = new Date(); $("d-date").value = `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}-${String(n.getDate()).padStart(2, "0")}`; }

// ---------- method section (Phase 3) ----------
$("methodDetail").innerHTML = `
  <p>Your birth date, time and place are turned into a Julian Day. Planet positions come from the Swiss Ephemeris — the same ephemeris used by professional astrology software — run entirely inside your browser (the official <em>swe3wasm</em> build of Swiss Ephemeris 3.02.00, JPL DE441 basis, built-in ephemeris for 1200–2400 — births whose UTC moment falls in 1200–2399 are computed; outside that range the site says so instead of approximating, and dasha boundaries beyond 2399 use the mean tropical year). The ayanamsa (Lahiri by default; Raman, KP and True Chitra can be selected) is subtracted to get sidereal positions. Houses are whole-sign: the sign of the Lagna is the first house. Vimshottari dasha boundaries use the same method as the reference implementation (PyJHora's true-tropical-year Sun-crossing method), so dasha dates match the reference to the day.</p>
`;
$("transparencyDetail").innerHTML = `
  <p>Most kundli sites never tell you which ayanamsa, which node convention, or which engine produced your chart — yet those three choices change the answers. KundliVed prints all of them on the chart itself: the ayanamsa and its exact value, Mean or True node, the house system, and the engine name and version. If another site gives you different degrees, the built-in comparison tool above shows the difference and the likely reason.</p>
`;
$("accuracyDetail").innerHTML = `
  <p>Before this site was published, its output was compared line by line with a reference chart computed by PyJHora 5.0.8 (the "golden chart": 29 May 1996, 16:59 IST, Hisar). All planet positions agreed within 0.01°, and dasha dates matched exactly. The test pack is published with the source code, and the check is re-run on every release. Advanced features (Shadbala, Ashtakavarga, vargas, yogas) are separate mirrors of the same reference and carry their own published test results.</p>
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
    <li><strong>Visit counting:</strong> this site counts visits with Cloudflare Web Analytics (cookieless, aggregate counts only) and Google Analytics (which uses cookies) for aggregate usage statistics — nothing that identifies a visitor, and never anything about your chart. Your birth details are never stored by anyone, and they are sent nowhere unless you switch on the optional cloud cross-check in Advanced settings (off by default). / विज़िट गिनती: यह साइट Cloudflare Web Analytics (बिना कुकी, केवल कुल गिनती) और Google Analytics (जो कुकी का उपयोग करता है) से कुल उपयोग-आँकड़े गिनती है — कुछ भी ऐसा नहीं जो किसी विज़िटर की पहचान करे, और आपकी कुंडली के बारे में कभी कुछ नहीं। आपकी जन्म-जानकारी कभी किसी के पास रखी नहीं जाती, और कहीं भेजी भी नहीं जाती — जब तक आप उन्नत सेटिंग में वैकल्पिक क्लाउड क्रॉस-चेक चालू न करें (डिफ़ॉल्ट रूप से बंद)।</li>
  </ul>`;
$("methodDetail").innerHTML += `
  <h3>Classical references</h3>
  <p>The rules on this site are not invented here; each section names its source in its “Show Math &amp; Source” panel. The main texts: <strong>Brihat Parashara Hora Shastra (BPHS)</strong> — chart structure, Shadbala, Ashtakavarga (Ch. 66–69), the dasha systems, Argala (Ch. 31), Sudarshana (Ch. 74), upagrahas and special lagnas (Ch. 5 &amp; 25), Neecha Bhanga (Ch. 33 tradition); <strong>Phaladeepika</strong> — gochara (transit) reading, for which the Moon is the primary reference point; <strong>Muhurta Chintamani</strong> — the Tara rule in matching and the muhurta (Shuddhi) filters; <strong>Tajika Neelakanthi</strong> — the Varshaphal annual system and its Sahams; <strong>Jaimini tradition</strong> — chara karakas, arudha padas and Chara Dasha; <strong>Samudrika Shastra</strong> — the palmistry guide (a guide to reading your own hand, not a calculation). Where a method is modern — Ebertin midpoints, the Khullar extension of KP, Lal Kitab (1939–1952), numerology, and KundliVed's own Life Weather index — the page says so on the section itself.</p>
`;
$("benchmarkDetail").innerHTML = `
  <p id="benchmarkIntro">Loading the benchmark…</p>
  <div id="benchmarkBlock"><p class="muted">Loading the benchmark table…</p></div>`;
$("licencesDetail").innerHTML = `
  <p>KundliVed's own code is open source under <strong>AGPL-3.0</strong>. The calculation engine is <strong>Swiss Ephemeris 3.02.00</strong> (© Astrodienst AG) through the official <em>swe3wasm</em> 3.2.0 WebAssembly build, used under <strong>AGPL-3.0-or-later</strong> — the alternative is a paid Swiss Ephemeris Professional Licence from Astrodienst for closed-source use. The engine and this site are provided <strong>without warranty</strong>. The complete corresponding source is published: <a href="https://github.com/SUFISIR/kundlived" target="_blank" rel="noopener">Source code</a>. Upstream: <a href="https://github.com/aloistr/swe3wasm" target="_blank" rel="noopener">aloistr/swe3wasm</a> and <a href="https://github.com/aloistr/swisseph3" target="_blank" rel="noopener">aloistr/swisseph3</a> (tag v3.02.00). The shipped files are byte-identical to the pristine npm package; see <a href="https://github.com/SUFISIR/kundlived/blob/main/site/lib/swe3-3.2.0/NOTICE.md" target="_blank" rel="noopener">the bundled NOTICE.md</a> and the <a href="https://github.com/SUFISIR/kundlived/blob/main/docs/LICENCE-NOTES.md" target="_blank" rel="noopener">full licence notes</a>.</p>
  <p>Place-search data: <strong>GeoNames</strong> (<a href="https://www.geonames.org/" target="_blank" rel="noopener">geonames.org</a>), available under <strong>CC BY 4.0</strong>. The built-in gazetteer is derived from the GeoNames database dump; see the <a href="https://github.com/SUFISIR/kundlived/tree/main/tools/gen-gazetteer" target="_blank" rel="noopener">gazetteer generator and its documentation</a>. The hand-checked places in the form's own list are KundliVed's and take precedence wherever the two disagree.</p>`;

fetch("data/benchmark-results.json").then((r) => r.json()).then((b) => {
  const n = b.cases.length;
  const passed = b.cases.filter((c) => c.result === "PASS").length;
  const skipped = b.cases.filter((c) => c.result === "SKIP").length;
  const diffs = b.cases.map((c) => c.maxDiffDeg).filter((x) => x !== null).sort((x, y) => x - y);
  const med = diffs[Math.floor(diffs.length / 2)];
  const max = diffs[diffs.length - 1];
  const pvr = b.cases.filter((c) => (c.source || "").startsWith("PyJHora")).length;
  $("benchmarkIntro").innerHTML =
    `The engine is locked against a benchmark of <strong>${n} golden charts</strong> — KundliVed's own edge-case sets (midnight births, births at the exact sunrise and sunset moments, eclipse dates, polar-latitude births, pre-1970 and DST-transition births, a 45-minute timezone, LMT-era offsets, the Gregorian cutover day, dates from the year 1200 to 2300, plus one year-1000 case now listed as skipped — see below) plus <strong>${pvr} chart inputs from PyJHora's own published test corpus</strong> (P.V.R. Narasimha Rao's book examples — "JHora-agreement" fixtures). Every case is compared with PyJHora 5.0.8 at a tolerance of 0.02° on the Lagna and all nine grahas, with the Moon's nakshatra and the tithi required to match exactly. <strong>Result: ${passed} of ${n - skipped} computed cases pass (${skipped} skipped, outside the ephemeris range) — largest difference ${max}°, median ${med}°.</strong> The largest difference is the year-1200 case, where Swiss Ephemeris 3's updated ΔT model (Stephenson/Morrison/Hohenkerk 2016+2020) moves the Moon by about 0.016° against the older reference — inside the 0.02° tolerance, and the new value is the one the current ephemeris gives. ` +
    `The benchmark caught one real defect before launch — birth <em>seconds</em> were silently dropped from the Julian Day conversion (up to ~0.25° of Lagna) — fixed and re-verified (see the <a href="guides/corrections">corrections log</a>). An independent second check runs in CI against Skyfield reading the JPL DE440 ephemeris directly; the method and its error statistics are on the <a href="guides/accuracy">accuracy page</a>. Three honest notes: (1) PyJHora shares the Swiss Ephemeris core, so this benchmark proves agreement and catches porting bugs — the Skyfield/DE440 ladder is the independent-evidence rung; (2) Drik Panchang is a secondary reference whose Lagna is known to differ by about +0.17° from the Swiss/PyJHora value — a convention difference, not an error on either side; (3) on five extreme-latitude cases PyJHora's own ascendant routine errors (its Swiss houses call fails); the grahas still matched, and this site computes those Lagnas normally.`;
  $("benchmarkBlock").innerHTML = `<div class="table-scroll"><table class="kv-table"><thead><tr><th>Case</th><th>Category</th><th>Max diff (°)</th><th>Result</th><th>Source</th></tr></thead><tbody>`
    + b.cases.map((c) => `<tr><td>${esc(c.name)}</td><td>${esc(c.category)}</td><td class="num">${c.maxDiffDeg}</td><td>${esc(c.result)}${c.note ? ` — ${esc(c.note)}` : ""}</td><td>${esc((c.source || "").split("—")[0].trim())}</td></tr>`).join("") + "</tbody></table></div>";
}).catch(() => { $("benchmarkBlock").innerHTML = `<p class="muted">The benchmark table could not be loaded here; it is published in the repository at site/data/benchmark-results.json.</p>`; });

// ---------- Language system (Phase 4 Hindi; Phase D adds Marathi + Tamil) ----------
// One registry (LANGS/STRINGS in i18n.js) drives every language. The
// header button stays a quick English <-> Hindi toggle; the Export menu
// carries the full four-language menu. The choice persists on-device
// only ("kv-lang" in localStorage — nothing is sent anywhere).
const enCache = new Map();
function applyLang() {
  const dict = STRINGS[lang];
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.dataset.i18n;
    if (!enCache.has(el)) enCache.set(el, el.innerHTML);
    if (dict && dict[key]) el.innerHTML = dict[key];
    else el.innerHTML = enCache.get(el);
  });
  $("langToggle").textContent = lang === "en" ? "हिंदी" : "English";
  document.documentElement.lang = (LANGS[lang] || LANGS.en).html;
  document.querySelectorAll(".lang-choice").forEach((b) => b.setAttribute("aria-pressed", b.dataset.lang === lang ? "true" : "false"));
  // Finding 51: placeholders + aria-labels follow the language too.
  const PH={nameInput:tx("e.g., Aarav Sharma","उदा., आरव शर्मा","उदा., आरव शर्मा","எ.கா., ஆரவ் சர்மா"),
    placeInput:tx("Search your birth place (e.g., Hisar, Jaipur, Mumbai, Calgary)...","अपना जन्म स्थान खोजें (उदा., हिसार, जयपुर, मुंबई)...","तुमचे जन्मस्थान शोधा (उदा., हिसार, जयपूर, मुंबई)...","உங்கள் பிறந்த இடத்தைத் தேடுங்கள் (எ.கா., ஹிசார், ஜெய்ப்பூர்)..."),
    accSearch:tx("Search topics…","विषय खोजें…","विषय शोधा…","தலைப்புகளைத் தேடவும்…"),
    nameSearch:tx("Search a name…","नाम खोजें…","नाव शोधा…","பெயரைத் தேடவும்…")};
  for(const [id,v] of Object.entries(PH)){const el=$(id); if(el)el.placeholder=v;}
  const AR={drawerBtn:tx("Open menu","मेनू खोलें","मेनू उघडा","மெனுவைத் திறக்கவும்"),
    drawerCloseBtn:tx("Close menu","मेनू बंद करें","मेनू बंद करा","மெனுவை மூடவும்"),
    langToggle:tx("Switch language","भाषा बदलें","भाषा बदला","மொழியை மாற்றவும்"),
    nameSearch:tx("Search names","नाम खोजें","नावे शोधा","பெயர்களைத் தேடவும்")};
  for(const [id,v] of Object.entries(AR)){const el=$(id); if(el)el.setAttribute("aria-label",v);}
  document.querySelectorAll(".ac-list").forEach(el=>el.setAttribute("aria-label",tx("Suggested cities","सुझाए गए शहर","सुचवलेली शहरे","பரிந்துரைக்கப்பட்ட நகரங்கள்")));
  const note = $("langNote");
  if (note) {
    if (lang !== "en" && dict && dict.langNote) { note.textContent = dict.langNote; note.hidden = false; }
    else note.hidden = true;
  }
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
      const n = auditNoteText(lastAudit.result, lastAudit.configured, lang, !!lastAudit.userOff);
      const note = $("auditNote");
      note.textContent = " " + n.text;
      note.style.color = n.state === "delta" ? "var(--sindoor)" : n.state === "matched" ? "var(--emerald)" : "";
    }
    window.scrollTo(0, y);
  }
  if (lastDailyCtx) renderDaily(); // Daily repaints in the new language too
}
let themePaintHook = null;
function repaintLangSurfaces() {
  paintNamesControls(); paintNames();
  if (festState.data) { festState.placeKey = ""; if (lastDailyCtx) renderFestivals(lastDailyCtx.place); }
  if (typeof rfKind !== "undefined" && rfKind !== "daily" && lastDailyCtx) renderPeriodRashifal(lastDailyCtx.place);
}
function setLang(l) {
  if (!LANGS[l]) return;
  lang = l;
  try { localStorage.setItem("kv-lang", l); } catch { /* private mode */ }
  applyLang();
  repaintLangSurfaces();
  themePaintHook?.();
}
$("langToggle").addEventListener("click", () => setLang(lang === "en" ? "hi" : "en"));
document.querySelectorAll(".lang-choice").forEach((b) => b.addEventListener("click", () => setLang(b.dataset.lang)));
try {
  const qLang = new URLSearchParams(location.search).get("lang");
  if (qLang && LANGS[qLang]) { lang=qLang; localStorage.setItem("kv-lang",qLang); applyLang(); }
  const saved = localStorage.getItem("kv-lang");
  if (saved && LANGS[saved] && saved !== "en") { lang = saved; applyLang(); }
} catch { /* private mode */ }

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
  const NAMES_MR = { auto: "ऑटो", paper: "पेपर", light: "लाइट", dark: "डार्क" };
  const NAMES_TA = { auto: "தானியங்கு", paper: "காகிதம்", light: "வெளிச்சம்", dark: "இருள்" };
  const current = () => { try { return localStorage.getItem("kv-theme") || "auto"; } catch { return "auto"; } };
  const paint = () => { const t = current(); if (btn) btn.textContent = tx(`Theme: ${NAMES[t][0]}`, `थीम: ${NAMES[t][1]}`, `थीम: ${NAMES_MR[t]}`, `தீம்: ${NAMES_TA[t]}`);
    // 2035 terminal: mirror the effective light/dark choice to the
    // "kundlived-theme" key (kv-theme above stays the source of truth).
    try { localStorage.setItem("kundlived-theme", t === "dark" ? "dark" : (t === "paper" || t === "light") ? "light" : (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")); } catch { /* private mode */ } };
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
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", paint);
}

// ---------- sample fallback (only if the engine itself fails) ----------
function renderSampleFallback() {
  publishChartSnapshot(null); // sample data is not an engine result for this visitor
  // v3 reference dataset (29 May 1996, 16:59 IST, Hisar), labelled as sample.
  if (!pendingKeepView && currentView !== "calculator") setView("calculator", { scroll: false });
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
  const viewChanged = view !== currentView;
  currentView = view;
  for (const [name, get] of Object.entries(viewSections)) {
    for (const el of get()) if (el) el.classList.toggle("tab-hidden", name !== view);
  }
  document.querySelectorAll("[data-view]").forEach((a) => {
    const on = a.dataset.view === view;
    a.classList.toggle("active", on);
    // aria-selected is only valid on role=tab (the view tabs); plain
    // data-view links (hero CTA, bottom nav, drawer) get aria-current.
    if (a.getAttribute("role") === "tab") a.setAttribute("aria-selected", String(on));
    else if (on) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
  if (updateHash && !location.hash.startsWith("#chart=")) {
    const target = VIEW_HASH[view];
    if (location.hash !== target) history.pushState(null, "", target);
  }
  if (viewChanged) { kvEnter(viewSections[view]()[0]); kvSegThumbsAll(); }
  if (view === "astro") renderAstro();
  if (scroll) document.querySelector("main").scrollIntoView({ behavior: kvScrollBehavior(), block: "start" });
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
    // NOTE (audit round): the [data-goto] deep-link binding used to sit
    // here, querying this export menu — but the 11 data-goto links live
    // in the drawer's .tools-index, NOT in #exportMenu, so it matched
    // zero elements and the deep links were dead (hash changed, drawer
    // stayed open, no scroll/section). The binding now lives in the
    // drawer block below, where closeDrawer exists.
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
  yogas: () => [$("advancedSection"), $("doshaSection"), $("sadesatiSection"), $("remediesSection"), $("babySection"), $("midpointsSection"), $("lifeWeatherSection"), $("deepSection"), $("jaiminiSection"), $("completeSection")],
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
  const tabChanged = name !== currentRTab;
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
    b.tabIndex = on ? 0 : -1;
    if(!b.id) b.id="rtab-"+b.dataset.rtab;
    b.setAttribute("aria-controls","result");
  });
  const res=$("result"); if(res){res.setAttribute("role","tabpanel"); const act=document.querySelector(`[data-rtab="${name}"]`); if(act)res.setAttribute("aria-labelledby",act.id);}
  if (tabChanged) for (const el of visible) if (el && !el.classList.contains("result-tab-hidden")) kvEnter(el, "kv-tab-enter");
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
  b.addEventListener("keydown",(e)=>{ const tabs=[...document.querySelectorAll("[data-rtab]")]; const i=tabs.indexOf(b);
    let j=null; if(e.key==="ArrowRight")j=(i+1)%tabs.length; else if(e.key==="ArrowLeft")j=(i-1+tabs.length)%tabs.length;
    else if(e.key==="Home")j=0; else if(e.key==="End")j=tabs.length-1;
    if(j!==null){e.preventDefault(); setResultTab(tabs[j].dataset.rtab); tabs[j].focus();} });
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
kvInitSegThumbs();

// ---------- init: query params (share links, 6.9) ----------
updatePill();
// Lazy ephemeris (SEO foundation / CWV; completed in the Combined
// round): the Swiss Ephemeris 3 WASM (~5.5 MB, ~4.6 MB compressed) and the worker
// now load ONLY when the visitor first interacts — a tap, a key
// press, focus entering the form — or when an explicit action calls
// ephem.call() (Generate, a share link, a profile restore), which
// starts the engine immediately. A passive page load downloads no
// engine at all, so LCP is the HTML/CSS shell only. The
// #engineStatus line ("Loading calculation engine…") is visible
// from first paint until the engine reports ready. Behaviour after
// boot is identical to the eager boot this replaced — the e2e suite
// proves the same daily render, worker mode and golden chart.
let initDailyDone = false;
function initDaily() {
  if (initDailyDone) return;
  initDailyDone = true;
  startEphem();
  renderDaily();
}
for (const ev of ["pointerdown", "keydown", "focusin"]) {
  window.addEventListener(ev, initDaily, { once: true, capture: true });
}
// Deep-link exception: arriving ON a tool view (/#daily, /#matching,
// /#method, /#astro — the links the static city and guide pages
// publish) is itself the first tool use, so the engine boots on load
// for those arrivals instead of leaving the linked view empty until
// a stray tap. Plain arrivals at / stay lazy.
const bootView = viewFromHash(location.hash);
if (bootView && bootView !== "calculator") initDaily();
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
      es.innerHTML = tx("The ephemeris could not be loaded — check the connection and reload the page.", "एफेमेरिस लोड नहीं हो सकी — कनेक्शन जांचकर पेज फिर से लोड करें।", "एफेमेरिस लोड होऊ शकले नाही — कनेक्शन तपासून पेज पुन्हा लोड करा.", "எபிமெரிஸை ஏற்ற முடியவில்லை — இணைப்பைச் சரிபார்த்து பக்கத்தை மீண்டும் ஏற்றவும்.");
      return;
    }
  }
  es.textContent = "Calculation engine ready · on this device";
  es.dataset.state = "ready";
  es.hidden = true;
});
let hashPayload = null;
if (location.hash.startsWith("#chart=")) {
  try { hashPayload = JSON.parse(decodeURIComponent(location.hash.slice(7))); } catch { hashPayload = null; }
}
// Phase B Pack 2: /?muhurta=<activity> deep links from the static
// per-event muhurta pages — validated against the declared presets
// and applied by the first fillScanActivities() call.
let pendingMuhurtaPreset = null;
{
  const m = new URLSearchParams(location.search).get("muhurta");
  if (m && MUHURTA_ACTIVITIES.includes(m)) pendingMuhurtaPreset = m;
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
  // Finding 1/41: validate share-link values; legacy query-param links
  // are migrated to the hash form and stripped from the address bar so
  // birth data does not stay in the URL query (logs/history).
  try{
    const [yy,mo2,dd]=q.get("date").split("-").map(Number); const [hh2,mm2]=q.get("time").split(":").map(Number);
    validateChartInput({year:yy,month:mo2,day:dd,hour:hh2,minute:mm2,tzOffsetMinutes:Number(q.get("tz")||330),lat:Number(q.get("lat")),lon:Number(q.get("lon"))});
    if(location.search){ const payload={}; for(const k of ["date","time","lat","lon","tz","place","name","ayanamsa","node"]) if(q.get(k)) payload[k]=q.get(k);
      history.replaceState(null,"",location.pathname+"#chart="+encodeURIComponent(JSON.stringify(payload))); }
    window.__kvFromShareLink=true;
    computeFromForm();
  }catch(e){ $("formStatus").textContent="This share link is invalid: "+e.message; }
} else {
  // No share link: restore the visitor's active on-device profile, if
  // they have one, so their chart is waiting for them (fix 1).
  restoreActiveProfile();
  // Standalone ?ayanamsa= preset (SEO foundation): the ayanamsa
  // comparison page links here with the chosen system; preset the
  // form control so the visitor's first generation uses it. The
  // change event keeps the orrery caption and badge in sync.
  const presetA = q.get("ayanamsa");
  if (presetA && [...$("ayanamsaSelect").options].some((o) => o.value === presetA)
      && $("ayanamsaSelect").value !== presetA) {
    $("ayanamsaSelect").value = presetA;
    $("ayanamsaSelect").dispatchEvent(new Event("change"));
  }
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
  if (count) count.textContent = tx(`Showing ${vis} of ${total} topics`, `${total} विषयों में से ${vis} दिख रहे हैं`, `${total} विषयांपैकी ${vis} दिसत आहेत`, `${total} தலைப்புகளில் ${vis} தெரிகின்றன`);
  const search = $("accSearch");
  if (search) search.placeholder = tx("Search topics…", "विषय खोजें…", "विषय शोधा…", "தலைப்புகளைத் தேடவும்…");
  accPaintToggle();
}
function accPaintToggle() {
  const btn = $("accToggleAll");
  if (!btn) return;
  const vis = accVisibleItems();
  const allOpen = vis.length > 0 && vis.every((i) => i.classList.contains("open"));
  btn.textContent = allOpen ? (tx("Collapse all", "सभी बंद करें", "सर्व बंद करा", "அனைத்தையும் மடிக்கவும்")) : (tx("Expand all", "सभी खोलें", "सर्व उघडा", "அனைத்தையும் விரிக்கவும்"));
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
  if (scroll) item.scrollIntoView({ behavior: kvScrollBehavior(), block: "start" });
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

// ---------- Redesign round: drawer, Saved Profiles modal, toasts ----------
// Presentation wiring only — no calculation paths touched. The drawer
// replaces the removed mobile bottom dock; the ONE Saved Profiles
// modal hosts the existing library controls (same ids, same
// js/profiles.js storage format); toasts replace browser dialogs for
// user feedback (the profile library's status line is mirrored into a
// toast, and the share-link prompt() fallback is gone — see the
// shareLinkBtn handler above).
function showToast(msg, ms = 2600) {
  const wrap = $("toastWrap");
  if (!wrap || !msg) return;
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = msg;
  wrap.appendChild(el);
  setTimeout(() => { el.remove(); }, ms);
}
{
  // Shell fallback stand-down flag: index.html carries a classic-script
  // fallback for the drawer/modal in case this module ever fails to
  // load; setting this tells it the real wiring is live.
  window.__kvShellLive = true;
  const drawer = $("siteDrawer"), backdrop = $("drawerBackdrop");
  const openDrawer = () => {
    if (!drawer) return;
    drawer.hidden = false;
    if (backdrop) backdrop.hidden = false;
    $("drawerBtn")?.setAttribute("aria-expanded", "true");
    $("drawerCloseBtn")?.focus();
  };
  const closeDrawer = () => {
    if (!drawer) return;
    drawer.hidden = true;
    if (backdrop) backdrop.hidden = true;
    $("drawerBtn")?.setAttribute("aria-expanded", "false");
    if(drawer.contains(document.activeElement)) $("drawerBtn")?.focus();
    const menu = $("exportMenu");
    if (menu && !menu.hidden) { menu.hidden = true; $("exportBtn")?.setAttribute("aria-expanded", "false"); }
  };
  $("drawerBtn")?.addEventListener("click", () => (drawer && drawer.hidden ? openDrawer() : closeDrawer()));
  $("drawerCloseBtn")?.addEventListener("click", closeDrawer);
  backdrop?.addEventListener("click", closeDrawer);
  drawer?.querySelectorAll("[data-view]").forEach((a) => a.addEventListener("click", closeDrawer));
  // Tools-index deep links (audit round): bind [data-goto] where the
  // links actually live — inside #siteDrawer — and close the drawer
  // before switching views / opening a Method section / scrolling.
  drawer?.querySelectorAll("[data-goto]").forEach((a) => {
    a.addEventListener("click", (e) => {
      e.preventDefault();
      closeDrawer();
      const [view, target] = a.dataset.goto.split(":");
      if (target?.startsWith("sec-")) {
        if (currentView !== "method") setView("method", { scroll: false, updateHash: false });
        openAccSection(target);
        return;
      }
      if (view && view !== currentView) setView(view, { scroll: false });
      const el = target ? document.getElementById(target) : null;
      // Phase 7: panel targets that live inside a Method accordion
      // item (palmGuide → #sec-palmistry, numerologyGuide →
      // #sec-numerology) used to land scroll-only on a collapsed
      // section. Open the containing item first — the treatment
      // openAccSection gives sec-* targets — then scroll as before.
      const host = el?.closest(".acc-item");
      if (host && !host.classList.contains("open")) openAccSection(host.id, false);
      requestAnimationFrame(() => {
        if (el && !el.hidden && el.offsetParent !== null) el.scrollIntoView({ behavior: kvScrollBehavior(), block: "start" });
        else document.querySelector("main")?.scrollIntoView({ behavior: kvScrollBehavior(), block: "start" });
      });
    });
  });

  const modal = $("profilesModal");
  // Phase 7 (accessibility): opening the modal moves keyboard focus
  // to its close button; closing returns focus to the control that
  // opened it. The drawer item sits inside the drawer that has
  // already closed by then, so that path returns focus to the
  // drawer button — the visible control that stands for the drawer.
  let profilesReturnTo = null;
  const openProfiles = (returnTo) => {
    if (!modal) return;
    profilesReturnTo = returnTo || null;
    modal.hidden = false;
    $("profilesModalClose")?.focus();
  };
  const closeProfiles = () => {
    if (!modal) return;
    modal.hidden = true;
    const back = profilesReturnTo;
    profilesReturnTo = null;
    if (back && back.getClientRects().length) back.focus();
  };
  $("savedPillBtn")?.addEventListener("click", () => openProfiles($("savedPillBtn")));
  $("drawerSavedBtn")?.addEventListener("click", () => { closeDrawer(); openProfiles($("drawerBtn")); });
  $("profilesModalClose")?.addEventListener("click", closeProfiles);
  modal?.addEventListener("click", (e) => { if (e.target === modal) closeProfiles(); });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Tab") { const host=(modal&&!modal.hidden)?modal:(drawer&&!drawer.hidden)?drawer:null;
      if(host){ const f=[...host.querySelectorAll("a[href],button:not([disabled]),input,select,textarea,[tabindex]:not([tabindex='-1'])")].filter(el=>el.offsetParent!==null);
        if(f.length){ const first=f[0],last=f[f.length-1];
          if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}
          else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();} } }
      return; }
    if (e.key !== "Escape") return;
    if (modal && !modal.hidden) closeProfiles();
    else if (drawer && !drawer.hidden) closeDrawer();
  });

  // Toast mirror of the profile library's own status line (save /
  // load / rename / delete feedback) — the line itself still renders
  // inside the modal, unchanged.
  const status = $("profileStatus");
  if (status) {
    new MutationObserver(() => {
      const t = status.textContent.trim();
      if (t) showToast(t);
    }).observe(status, { childList: true, characterData: true, subtree: true });
  }

  // "Advanced settings (Lahiri)": the toggle summary names the
  // ayanamsa currently in force.
  const advNames = { lahiri: "Lahiri", raman: "Raman", kp: "KP", truechitra: "True Chitra" };
  const syncAdv = () => {
    const el = $("advCurrent"), sel = $("ayanamsaSelect");
    if (el && sel) el.textContent = `(${advNames[sel.value] || sel.value})`;
  };
  $("ayanamsaSelect")?.addEventListener("change", syncAdv);
  syncAdv();
}
