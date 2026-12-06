/**
 * app.js — page wiring for the Kundli site (Phase 1).
 * Everything runs locally: the ephemeris is loaded as WASM and the
 * chart is computed on this device. No data is sent anywhere.
 */
import { createKundliEngine, SIGNS } from "./kundli.js";
import { PLACES, findPlace } from "./places.js";
import { renderNorthChart, renderSouthChart } from "./charts.js";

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

// --- Form setup --------------------------------------------------------
const tzSel = $("f-tz");
for (const [mins, label] of TZ_OPTIONS) {
  const o = document.createElement("option");
  o.value = String(mins);
  o.textContent = label;
  if (mins === 330) o.selected = true;
  tzSel.appendChild(o);
}
const dl = $("places-list");
for (const p of PLACES) {
  const o = document.createElement("option");
  o.value = `${p.name}, ${p.state}`;
  dl.appendChild(o);
}
$("f-place").addEventListener("change", (e) => {
  const p = findPlace(e.target.value);
  if (p) {
    $("f-lat").value = p.lat;
    $("f-lon").value = p.lon;
    $("f-tz").value = String(p.tz);
  }
});

// --- Formatting helpers --------------------------------------------------
function fmtDMS(deg) {
  let ts = Math.round(deg * 3600);
  const d = Math.floor(ts / 3600);
  const m = Math.floor((ts % 3600) / 60);
  const s = ts % 60;
  const pad = (n) => String(n).padStart(2, "0");
  return `${d}°${pad(m)}′${pad(s)}″`;
}
function fmtDate(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

// --- Rendering -----------------------------------------------------------
let enginePromise = null;
let lastChart = null;
let chartStyle = "north";

function renderCharts() {
  if (!lastChart) return;
  const render = chartStyle === "north" ? renderNorthChart : renderSouthChart;
  $("chart-d1").innerHTML = render(lastChart, "d1", "Rasi (D1)");
  $("chart-d9").innerHTML = render(lastChart, "d9", "Navamsa (D9)");
  $("btn-north").classList.toggle("active", chartStyle === "north");
  $("btn-south").classList.toggle("active", chartStyle === "south");
}
$("btn-north").addEventListener("click", () => { chartStyle = "north"; renderCharts(); });
$("btn-south").addEventListener("click", () => { chartStyle = "south"; renderCharts(); });
$("btn-print").addEventListener("click", () => window.print());

function renderResults(chart, meta) {
  lastChart = chart;
  $("results").hidden = false;
  $("r-title").textContent = meta.name ? `Birth Chart — ${meta.name}` : "Birth Chart";
  $("r-subtitle").textContent =
    `Born ${meta.dateStr} at ${meta.timeStr} · ${meta.placeStr} ` +
    `(${meta.lat.toFixed(4)}°, ${meta.lon.toFixed(4)}°)`;
  $("r-transparency").innerHTML =
    `<strong>How this chart was calculated — openly:</strong> ` +
    `Ayanamsa: Lahiri (${chart.ayanamsa.toFixed(4)}°) · Rahu–Ketu: Mean node · ` +
    `Engine: Swiss Ephemeris · Houses: whole-sign`;

  const warn = $("r-boundary");
  if (chart.moonBoundary) {
    const moon = chart.grahas.find((g) => g.name === "Moon");
    warn.hidden = false;
    warn.innerHTML =
      `⚠ <strong>Moon near a sign border:</strong> the Moon is at ${moon.signName} ` +
      `${fmtDMS(moon.degree)}, within a few arc-minutes of the ${moon.signName}–${SIGNS[(moon.sign + 1) % 12]} border. ` +
      `If the recorded birth time is off by even a couple of minutes, the Moon could fall in the neighbouring sign, ` +
      `which changes the Moon sign (Chandra Rashi) and the dasha balance. Please double-check the birth time if you can.`;
  } else {
    warn.hidden = true;
  }

  renderCharts();

  // Planet table (Lagna first).
  const tbody = $("planet-table").querySelector("tbody");
  const rows = [];
  const L = chart.lagna;
  rows.push(
    `<tr><td><strong>Lagna (Ascendant)</strong></td><td>${L.signName}</td><td>${fmtDMS(L.degree)}</td>` +
    `<td>${L.nakshatra.name} ${L.nakshatra.pada}</td><td>1</td><td>${L.d9SignName}</td><td>—</td></tr>`,
  );
  for (const g of chart.grahas) {
    const bMark = g.boundaryDist < 0.05 ? " ⚠" : "";
    rows.push(
      `<tr><td><strong>${g.name}</strong></td><td>${g.signName}${bMark}</td><td>${fmtDMS(g.degree)}</td>` +
      `<td>${g.nakshatra.name} ${g.nakshatra.pada}</td><td>${g.house}</td><td>${g.d9SignName}</td>` +
      `<td>${g.retrograde ? "Retrograde" : "Direct"}</td></tr>`,
    );
  }
  tbody.innerHTML = rows.join("");

  // Panchanga.
  const p = chart.panchanga;
  $("panchanga").innerHTML = [
    ["Tithi", `${p.tithi.paksha} ${p.tithi.name} (${p.tithi.number})`],
    ["Vara (weekday)", p.vara.name],
    ["Nakshatra", `${p.nakshatra.name}, Pada ${p.nakshatra.pada} (lord: ${p.nakshatra.lord})`],
    ["Yoga", `${p.yoga.name} (${p.yoga.number})`],
    ["Karana", p.karana.name],
  ].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("");

  // Dasha.
  const curMd = chart.vimshottari.mahadashas.find((m) => m.isCurrent);
  const curAd = curMd?.antardashas.find((a) => a.isCurrent);
  $("dasha-current").textContent = curMd
    ? `Current period: ${curMd.lord} Mahadasha${curAd ? ` — ${curAd.lord} Antardasha` : ""} (Mahadasha ends ${fmtDate(curMd.endDate)})`
    : "";
  $("dasha-list").innerHTML = chart.vimshottari.mahadashas
    .map((md) => {
      const ads = md.antardashas
        .map((ad) =>
          `<tr${ad.isCurrent ? ' class="current"' : ""}><td>${md.lord} – ${ad.lord}</td>` +
          `<td>${fmtDate(ad.startDate)}</td><td>${fmtDate(ad.endDate)}</td></tr>`)
        .join("");
      return `<details class="${md.isCurrent ? "md-current" : ""}"${md.isCurrent ? " open" : ""}>
        <summary><strong>${md.lord} Mahadasha</strong> · ${fmtDate(md.startDate)} – ${fmtDate(md.endDate)}${md.isCurrent ? " · ● running now" : ""}</summary>
        <div class="ad-wrap"><table class="ad-table"><thead><tr><th>Antardasha</th><th>From</th><th>To</th></tr></thead><tbody>${ads}</tbody></table></div>
      </details>`;
    })
    .join("");

  $("results").scrollIntoView({ behavior: "smooth", block: "start" });
}

// --- Submit ---------------------------------------------------------------
async function computeFromForm() {
  const status = $("form-status");
  const dateVal = $("f-date").value;
  const timeVal = $("f-time").value;
  const lat = parseFloat($("f-lat").value);
  const lon = parseFloat($("f-lon").value);
  if (!dateVal || !timeVal || Number.isNaN(lat) || Number.isNaN(lon)) {
    status.textContent = "Please fill date, time, latitude and longitude.";
    return;
  }
  const [y, mo, d] = dateVal.split("-").map(Number);
  const [hh, mm] = timeVal.split(":").map(Number);
  status.textContent = "Loading the ephemeris and calculating…";
  try {
    enginePromise ??= createKundliEngine();
    const engine = await enginePromise;
    const chart = engine.computeChart({
      year: y, month: mo, day: d, hour: hh, minute: mm,
      tzOffsetMinutes: parseInt($("f-tz").value, 10),
      lat, lon,
    });
    status.textContent = "";
    renderResults(chart, {
      name: $("f-name").value.trim(),
      dateStr: fmtDate(dateVal),
      timeStr: timeVal,
      placeStr: $("f-place").value.trim() || "Manual coordinates",
      lat, lon,
    });
  } catch (err) {
    status.textContent = `Calculation failed: ${err.message}`;
  }
}
$("birth-form").addEventListener("submit", (e) => {
  e.preventDefault();
  computeFromForm();
});

// Auto-run from query parameters (used by tests and shareable examples):
// ?date=1996-05-29&time=16:59&lat=29.1492&lon=75.7217&tz=330&place=Hisar,%20Haryana&name=Test
const q = new URLSearchParams(location.search);
if (q.get("date") && q.get("time") && q.get("lat") && q.get("lon")) {
  $("f-date").value = q.get("date");
  $("f-time").value = q.get("time");
  $("f-lat").value = q.get("lat");
  $("f-lon").value = q.get("lon");
  if (q.get("tz")) $("f-tz").value = q.get("tz");
  if (q.get("place")) $("f-place").value = q.get("place");
  if (q.get("name")) $("f-name").value = q.get("name");
  computeFromForm();
}
