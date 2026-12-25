/**
 * ephemeris-jobs.js — the compute jobs behind the ephemeris Web Worker
 * (Batch 1). Environment-agnostic: this module is imported by
 * ephemeris.worker.js (runs off-thread), by ephemeris-client.js for the
 * in-page fallback (same code, main thread), and by
 * tests/verify-worker.mjs for the worker-parity suite. Every job takes
 * plain JSON-shaped input and returns plain JSON-shaped output — the
 * exact objects the renderers in app.js used to compute inline — so a
 * job result can cross postMessage unchanged.
 *
 * Job protocol (owner's pattern): the client posts { id, type, payload }
 * and receives { id, ok: true, result } or { id, ok: false, error }.
 * Types: COMPUTE_CHART (natal bundle: chart + advanced pack + KP +
 * receipt meta), COMPUTE_CHART_CORE (chart only), COMPUTE_PREVIEW
 * (chart at an arbitrary input, ayanamsa-shifted — the sensitivity
 * sliders), COMPUTE_DASHAS, COMPUTE_DEEP, COMPUTE_PHASEA,
 * COMPUTE_TRIGGERS, COMPUTE_SKYCAL, COMPUTE_MASA,
 * COMPUTE_EPHEMERIS_CSV, COMPUTE_VARSHAPHAL, COMPUTE_SENSITIVITY,
 * COMPUTE_BTR, COMPUTE_SADE_SATI, COMPUTE_RULING, COMPUTE_PRATYANTARS,
 * COMPUTE_GOCHAR, COMPUTE_DAILY, COMPUTE_ACG, COMPUTE_LIFEWEATHER,
 * SCAN_MUHURTA (Batch 3: the 30-day muhurta filter scanner — a loop
 * over the same daily modules COMPUTE_DAILY bundles, run in the
 * worker so 30 days of panchanga work never touches the UI thread).
 */
import { SIGNS, YOGA_NAMES, VIM_ORDER, VIM_YEARS, norm360, nakshatraOf, navamsaSign } from "./kundli.js";
import { computeAdvanced } from "./advanced.js";
import { computeKP } from "./kp.js";
import { rulingPlanets } from "./kpdeep.js";
import { ayanamsaValue, pratyantarsOf, timeSensitivity, btrScan } from "./features.js";
import { yoginiDasha, charaDasha, kalachakraDasha, sudarshanaChakra } from "./dashas.js";
import { timeUpagrahas, specialLagnas, nextEclipses } from "./skypack.js";
import { gocharToday, dailyPanchanga, sadeSati, dailyRashifal } from "./daily.js";
import { dayTimings, bhadraWindows, panchakaPeriod, panchakaRahitha, monthlyRiseSet, sankrantiCalendar, sunriseHours, sunsetHours, abhijitMuhurta } from "./dailyplus.js";
import { scanMuhurta } from "./muhurta-scan.js";
import { gocharTriggers, lifetimeEclipseHits, ayanamsaExplorer, fixedStars, lifeMap, skyCalendar, declinations, masaPravesha, ephemerisCsv, sadeSatiLifetime } from "./phasea.js";
import { solarReturnJd, chartAtJd, varshesha, muddaDasha, tithiPraveshaJd } from "./varshaphal.js";
import { acgData, lifeWeather } from "./visuals.js";
import { festivalCalendar } from "./festivals.js";
import { periodRashifal } from "./rashifal-period.js";

export const AYANAMSA_MODES = { raman: "SE_SIDM_RAMAN", kp: "SE_SIDM_KRISHNAMURTI", truechitra: "SE_SIDM_TRUE_CITRA" };
export const AYANAMSA_LABELS_JOB = { raman: "Raman", kp: "KP (Krishnamurti)", truechitra: "True Chitra" };
const pad2 = (n) => String(n).padStart(2, "0");
// Byte-identical copy of app.js's fmtHours — used by the Daily
// bundle's eclipse locFmt to print the local clock time.
function fmtHoursApp(h) {
  if (h === null || h === undefined || !Number.isFinite(h)) return "—";
  const day = Math.floor(h / 24);
  const x = ((h % 24) + 24) % 24;
  const hh = Math.floor(x), mm = Math.floor((x - hh) * 60 + 1e-9);
  return `${pad2(hh)}:${pad2(mm)}${day > 0 ? ` (+${day}d)` : day < 0 ? ` (${day}d)` : ""}`;
}

// Build a vimshottari timeline for an arbitrary Moon longitude (mirrors
// kundli.js, which is itself PyJHora-mirrored) — needed when a
// non-Lahiri ayanamsa shifts the Moon. Moved here from app.js in
// Batch 1 so the worker and the fallback share one implementation.
export function buildVimshottari(engine, moonAbs, jdUt, tzOffsetMinutes) {
  const nak = nakshatraOf(moonAbs);
  const NAK_SPAN = 360 / 27;
  const fracElapsed = nak.within / NAK_SPAN;
  const startLordIdx = VIM_ORDER.indexOf(nak.lord);
  const elapsedYears = fracElapsed * VIM_YEARS[nak.lord];
  const firstStartJd = engine.dashaStartJd(jdUt, elapsedYears);
  const nowJd = Date.now() / 86400000 + 2440587.5;
  const mahadashas = [];
  let mdStart = firstStartJd;
  for (let i = 0; i < 9; i++) {
    const lord = VIM_ORDER[(startLordIdx + i) % 9];
    const years = VIM_YEARS[lord];
    const mdEnd = engine.dashaEndJd(mdStart, years);
    const antardashas = [];
    let adStart = mdStart, remaining = years;
    for (let j = 0; j < 9; j++) {
      const adLord = VIM_ORDER[(VIM_ORDER.indexOf(lord) + j) % 9];
      const adYears = (years * VIM_YEARS[adLord]) / 120;
      let adEnd;
      if (j === 8) adEnd = mdEnd;
      else {
        adEnd = engine.dashaEndJd(adStart, adYears);
        if (!(adStart < adEnd && adEnd < mdEnd)) adEnd = adStart + (mdEnd - adStart) * (adYears / remaining);
      }
      antardashas.push({ lord: adLord, startJd: adStart, endJd: adEnd, nominalYears: adYears,
        startDate: engine.fmtDate(engine.jdToLocalDate(adStart, tzOffsetMinutes)),
        endDate: engine.fmtDate(engine.jdToLocalDate(adEnd, tzOffsetMinutes)),
        isCurrent: nowJd >= adStart && nowJd < adEnd });
      adStart = adEnd; remaining -= adYears;
    }
    mahadashas.push({ lord, years, startJd: mdStart, endJd: mdEnd,
      startDate: engine.fmtDate(engine.jdToLocalDate(mdStart, tzOffsetMinutes)),
      endDate: engine.fmtDate(engine.jdToLocalDate(mdEnd, tzOffsetMinutes)),
      isCurrent: nowJd >= mdStart && nowJd < mdEnd, antardashas });
    mdStart = mdEnd;
  }
  return { startLord: nak.lord, balanceYears: VIM_YEARS[nak.lord] - elapsedYears, mahadashas };
}

// Shift a Lahiri chart into another ayanamsa (exact for positions;
// dasha, nakshatra and yoga rebuilt from the shifted Moon/Sun).
// Moved here from app.js in Batch 1 (single implementation).
export function shiftChart(engine, chart, delta, ayanamsaLabel) {
  const c = JSON.parse(JSON.stringify(chart));
  const shift = (g) => {
    g.abs = norm360(g.abs + delta);
    g.sign = Math.floor(g.abs / 30);
    g.signName = SIGNS[g.sign];
    g.degree = g.abs % 30;
    g.nakshatra = nakshatraOf(g.abs);
    g.d9Sign = navamsaSign(g.abs);
    g.d9SignName = SIGNS[g.d9Sign];
    g.boundaryDist = Math.min(g.degree, 30 - g.degree);
  };
  c.grahas.forEach(shift);
  shift(c.lagna);
  c.lagna.house = 1;
  for (const g of c.grahas) g.house = ((g.sign - c.lagna.sign + 12) % 12) + 1;
  const moon = c.grahas.find((g) => g.name === "Moon");
  const sun = c.grahas.find((g) => g.name === "Sun");
  c.panchanga.nakshatra = moon.nakshatra;
  const yogaIndex = Math.floor(norm360(sun.abs + moon.abs) / (360 / 27));
  c.panchanga.yoga = { number: yogaIndex + 1, name: YOGA_NAMES[yogaIndex] };
  c.vimshottari = buildVimshottari(engine, moon.abs, c.jdUt, c.input.tzOffsetMinutes);
  c.moonBoundary = moon.boundaryDist < 0.05;
  c.ayanamsa = chart.ayanamsa - delta;
  c.settings = { ...chart.settings, ayanamsaName: ayanamsaLabel };
  return c;
}

// Apply the UI's ayanamsa choice to a freshly computed Lahiri chart
// (Phase 6.1 logic, previously inline in app.js computeFromForm).
export function applyAyanamsa(engine, chart, ayanamsaKey) {
  if (!ayanamsaKey || ayanamsaKey === "lahiri") return chart;
  const other = ayanamsaValue(engine, chart.jdUt, AYANAMSA_MODES[ayanamsaKey]);
  return shiftChart(engine, chart, chart.ayanamsa - other, AYANAMSA_LABELS_JOB[ayanamsaKey]);
}

export function createJobRunner(engine) {
  const { swe } = engine;
  const withDates = (rows, tz) => rows.map((r) => ({
    ...r,
    startDate: engine.fmtDate(engine.jdToLocalDate(r.startJd, tz)),
    endDate: engine.fmtDate(engine.jdToLocalDate(r.endJd, tz)),
  }));

  async function runJob(type, payload = {}) {
    switch (type) {
      case "COMPUTE_CHART": {
        let chart = engine.computeChart(payload.input);
        chart = applyAyanamsa(engine, chart, payload.ayanamsaKey);
        const adv = computeAdvanced(engine, chart);
        const kp = computeKP(engine, payload.input);
        let sweVersion = null, deltatSecs = null;
        try { sweVersion = swe.version(); } catch { /* receipt fallback text covers it */ }
        try { deltatSecs = swe.deltat(chart.jdUt) * 86400; } catch { /* receipt stays complete without it */ }
        return { chart, adv, kp, meta: { sweVersion, deltatSecs } };
      }
      case "COMPUTE_CHART_CORE":
        return { chart: engine.computeChart(payload.input) };
      case "COMPUTE_PREVIEW": {
        let chart = engine.computeChart(payload.input);
        chart = applyAyanamsa(engine, chart, payload.ayanamsaKey);
        return { chart };
      }
      case "COMPUTE_DASHAS": {
        const tz = payload.chart.input.tzOffsetMinutes;
        return {
          yogini: withDates(yoginiDasha(engine, payload.chart), tz),
          chara: withDates(charaDasha(engine, payload.chart), tz),
          kalachakra: withDates(kalachakraDasha(engine, payload.chart), tz),
          sudarshana: sudarshanaChakra(engine, payload.chart).map((r) => ({
            ...r, startDate: engine.fmtDate(engine.jdToLocalDate(r.startJd, tz)),
          })),
        };
      }
      case "COMPUTE_DEEP": {
        const { input, chart } = payload;
        const place = { lat: input.lat, lon: input.lon, tzOffsetMinutes: input.tzOffsetMinutes };
        return {
          tu: timeUpagrahas(engine, input, chart),
          sl: specialLagnas(engine, input, chart),
          srH: sunriseHours(engine, place, input.year, input.month, input.day),
          ssH: sunsetHours(engine, place, input.year, input.month, input.day),
        };
      }
      case "COMPUTE_PHASEA": {
        const { chart, adv } = payload;
        return {
          eclipseHits: lifetimeEclipseHits(engine, chart),
          ayanamsaExplorer: ayanamsaExplorer(engine, chart),
          fixedStars: fixedStars(engine, chart),
          lifeMap: lifeMap(engine, chart, adv),
          declinations: declinations(engine, chart),
          sadeSatiLifetime: sadeSatiLifetime(engine, chart),
        };
      }
      case "COMPUTE_TRIGGERS":
        return { rows: gocharTriggers(engine, payload.chart, payload.fromJd, payload.toJd) };
      case "COMPUTE_SKYCAL":
        return skyCalendar(engine, payload.year);
      case "COMPUTE_MASA":
        return { rows: masaPravesha(engine, payload.input, payload.chart, payload.completedYears) };
      case "COMPUTE_EPHEMERIS_CSV":
        return { csv: ephemerisCsv(engine, payload.year, payload.modeKey) };
      case "COMPUTE_VARSHAPHAL": {
        const { input, chart } = payload;
        let C = payload.completedYears;
        if (C === null || C === undefined || Number.isNaN(C) || C < 0) {
          C = Math.max(0, Math.floor((Date.now() / 86400000 + 2440587.5 - chart.jdUt) / 365.2564));
          while (C > 0 && solarReturnJd(engine, chart, C) > Date.now() / 86400000 + 2440587.5) C--;
        }
        const returnJd = solarReturnJd(engine, chart, C);
        const annual = chartAtJd(engine, input, returnJd);
        const fmtD = (jd) => engine.fmtDate(engine.jdToLocalDate(jd, input.tzOffsetMinutes));
        const tpYear = input.year + C;
        const tpJd = tithiPraveshaJd(engine, chart, tpYear);
        return {
          C, returnJd, returnDate: fmtD(returnJd), annual,
          varshesha: varshesha(engine, input, chart, C),
          mudda: withDates(muddaDasha(engine, chart, C), input.tzOffsetMinutes),
          tpYear, tpJd, tpDate: tpJd ? fmtD(tpJd) : null,
        };
      }
      case "COMPUTE_SENSITIVITY": {
        // Segments for the Method table PLUS every ±30 min preview
        // chart (core Lahiri + the ayanamsa-shifted twin), so both
        // sensitivity sliders can paint synchronously from this cache
        // — byte-identical values, no second engine on the main
        // thread, no per-drag job round-trip.
        const segments = timeSensitivity(engine, payload.input, 30);
        const previews = [];
        const baseTotal = payload.input.hour * 60 + payload.input.minute;
        for (let off = -30; off <= 30; off++) {
          const total = baseTotal + off;
          const inp = { ...payload.input, hour: Math.floor((((total % 1440) + 1440) % 1440) / 60), minute: ((total % 60) + 60) % 60 };
          const core = engine.computeChart(inp);
          const shifted = payload.ayanamsaKey && payload.ayanamsaKey !== "lahiri" ? applyAyanamsa(engine, core, payload.ayanamsaKey) : null;
          previews.push({ offset: off, core, shifted });
        }
        return { segments, previews };
      }
      case "COMPUTE_BTR":
        return { rows: btrScan(engine, payload.input, 30) };
      case "COMPUTE_SADE_SATI":
        return { result: sadeSati(engine, payload.moonSign) };
      case "COMPUTE_RULING":
        return { rows: rulingPlanets(engine, payload.nowInput) };
      case "COMPUTE_PRATYANTARS":
        return { rows: pratyantarsOf(engine, payload.ad, payload.tzOffsetMinutes) };
      case "COMPUTE_GOCHAR": {
        const g = gocharToday(engine, payload.tzOffsetMinutes);
        let delta = 0;
        if (payload.ayanamsaKey && payload.ayanamsaKey !== "lahiri") {
          const now = new Date();
          const jdNow = swe.julday(now.getUTCFullYear(), now.getUTCMonth() + 1, now.getUTCDate(), 12);
          delta = ayanamsaValue(engine, jdNow, "SE_SIDM_LAHIRI") - ayanamsaValue(engine, jdNow, AYANAMSA_MODES[payload.ayanamsaKey]);
        }
        return { rows: g.rows, moonSign: g.moonSign, dateISO: g.dateISO, delta };
      }
      case "COMPUTE_MONTHLY":
        return {
          monthly: monthlyRiseSet(engine, payload.place, payload.year, payload.month, payload.sunMode),
          sankranti: sankrantiCalendar(engine, payload.year, payload.place.tzOffsetMinutes),
        };
      case "COMPUTE_DAILY": {
        const { place, year: y, month: mo, day: d } = payload;
        // Phase B Pack 2: the Daily view's sunrise convention
        // ("disc" PyJHora default | "limb" printed panchanga) rides
        // the payload; absent = disc, so every existing caller and
        // the worker-parity suite see the historical bundle.
        const sunMode = payload.sunMode === "limb" ? "limb" : "disc";
        const dp = dailyPanchanga(engine, place, y, mo, d, sunMode);
        const gc = gocharToday(engine, place.tzOffsetMinutes);
        const rf = dailyRashifal(engine, place.tzOffsetMinutes);
        const timings = dayTimings(engine, place, y, mo, d, sunMode);
        const abhijit = abhijitMuhurta(engine, place, y, mo, d, sunMode);
        const bw = bhadraWindows(engine, place, y, mo, d);
        const jd0Ut = swe.julday(y, mo, d, 0) - place.tzOffsetMinutes / 1440;
        const bhadra = bw.map((w) => ({
          start: (w.startJd - jd0Ut) * 24, end: (w.endJd - jd0Ut) * 24,
          startDate: w.start.dateISO, endDate: w.end.dateISO,
        }));
        const panchaka = panchakaPeriod(engine, place, y, mo, d);
        const rahitha = panchakaRahitha(engine, place, y, mo, d, sunMode);
        const monthly = monthlyRiseSet(engine, place, y, mo, sunMode);
        const sankranti = sankrantiCalendar(engine, y, place.tzOffsetMinutes);
        const now = new Date();
        const jdNow = swe.julday(now.getUTCFullYear(), now.getUTCMonth() + 1, now.getUTCDate(), now.getUTCHours() + now.getUTCMinutes() / 60);
        const ecl = nextEclipses(engine, jdNow, 3);
        const locFmt = (jd) => {
          // jdToLocalDate applies the tz shift itself and returns the
          // local clock hour as hourFloat. (The old call pre-shifted
          // the JD and omitted the tz argument, so the shift was NaN
          // and every eclipse printed as 0-00-00.)
          const loc = engine.jdToLocalDate(jd, place.tzOffsetMinutes);
          return `${String(loc.year).padStart(4, "0")}-${pad2(loc.month)}-${pad2(Math.floor(loc.day))} ${fmtHoursApp(loc.hourFloat)}`;
        };
        const eclipses = [
          ...ecl.solar.map((e) => ({ kind: "Solar", type: e.type, central: !!e.central, local: locFmt(e.jd) })),
          ...ecl.lunar.map((e) => ({ kind: "Lunar", type: e.type, central: false, local: locFmt(e.jd) })),
        ];
        const pInput = {
          name: "Prasna", year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate(),
          hour: now.getHours(), minute: now.getMinutes(), second: now.getSeconds(),
          lat: place.lat, lon: place.lon, tzOffsetMinutes: place.tzOffsetMinutes, placeName: place.name || "",
        };
        const prasnaChart = engine.computeChart(pInput);
        return { dp, gc, rf, timings, abhijit, bhadra, panchaka, rahitha, monthly, sankranti, eclipses, prasnaChart };
      }
      case "COMPUTE_FESTIVALS":
        // Phase B Pack 2: opts { sunMode, monthSystem } — defaults
        // reproduce the historical amanta + disc-centre calendar.
        return festivalCalendar(engine, payload.place, payload.year,
          { sunMode: payload.sunMode, monthSystem: payload.monthSystem });
      case "COMPUTE_RASHIFAL":
        return periodRashifal(engine, payload.kind, payload.anchor, payload.tzOffsetMinutes);
      case "COMPUTE_ACG":
        return { data: acgData(engine, payload.chart) };
      case "COMPUTE_LIFEWEATHER":
        return { rows: lifeWeather(engine, payload.chart, payload.adv, payload.years) };
      case "SCAN_MUHURTA":
        // Batch 3: payload { place, year, month, day, days, activity,
        // natalNakIdx, natalMoonSign } — see js/muhurta-scan.js. The
        // scan is a loop over the daily modules, so its windows agree
        // with the single-day Daily views by construction.
        return scanMuhurta(engine, payload);
      default:
        throw new Error(`Unknown ephemeris job type: ${type}`);
    }
  }
  return runJob;
}
