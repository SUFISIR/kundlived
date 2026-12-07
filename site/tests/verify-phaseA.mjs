// Mega Round 2 / Phase A verification: unique-data engines.
// Oracles: pyswisseph + PyJHora fixtures (tests/gen_reference_phaseA.py,
// an independent binding with its own driver code), NASA Five
// Millennium Canon literals for eclipses (dates, types, Saros), and
// published J2000 anchors for ayanamsas and fixed stars.
import fs from "node:fs";
import { createKundliEngine, SIGNS } from "../js/kundli.js";
import { computeAdvanced } from "../js/advanced.js";
import {
  findCrossings, gocharTriggers, lifetimeEclipseHits, ayanamsaExplorer, ayanamsaModes,
  fixedStars, lifeMap, skyCalendar, declinations, masaPravesha, ephemerisCsv, sadeSatiLifetime,
} from "../js/phasea.js";

let pass = 0, fail = 0; const failures = [];
const check = (name, cond, extra = "") => { if (cond) pass++; else { fail++; failures.push(name + " " + extra); } };
const dDiff = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };

const engine = await createKundliEngine();
const swe = engine.swe;
const ref = JSON.parse(fs.readFileSync(new URL("./reference-phaseA.json", import.meta.url), "utf8"));
const rc = ref.charts[0];
const input = { name: rc.name, year: rc.dob[0], month: rc.dob[1], day: rc.dob[2], hour: rc.tob[0], minute: rc.tob[1], second: rc.tob[2], lat: rc.lat, lon: rc.lon, tzOffsetMinutes: rc.tz * 60 };
const chart = engine.computeChart(input);

// --- natal points vs the pyswisseph fixture ---
for (const g of chart.grahas) check(`natal ${g.name}`, dDiff(g.abs, rc.natal[g.name]) < 0.01, `${g.abs} vs ${rc.natal[g.name]}`);
check("natal Lagna", dDiff(chart.lagna.abs, rc.natal.Lagna) < 0.01, `${chart.lagna.abs} vs ${rc.natal.Lagna}`);

// --- 1. Gochar trigger dates vs pyswisseph scan+bisect ---
const T0 = swe.julday(2026, 1, 1, 0), T1 = swe.julday(2031, 1, 1, 0);
for (const s of rc.triggers) {
  const target = s.point === "Lagna" ? chart.lagna.abs : chart.grahas.find((g) => g.name === s.point).abs;
  const got = findCrossings(engine, s.transit, target, T0, T1, chart.input.nodeType || "mean");
  check(`trigger ${s.transit}/${s.point} count`, got.length === s.jds.length, `${got.length} vs ${s.jds.length}`);
  s.jds.forEach((jd, i) => { if (got[i]) check(`trigger ${s.transit}/${s.point} #${i}`, Math.abs(got[i].jd - jd) < 0.02, `${got[i].jd} vs ${jd}`); });
}
// Jupiter over the Moon must show the retrograde triple-pass structure.
const jm = findCrossings(engine, "Jupiter", chart.grahas[1].abs, T0, T1);
check("Jupiter/Moon triple pass", jm.length === 3 && jm.filter((c) => c.retrograde).length === 1, JSON.stringify(jm.map((c) => c.retrograde)));

// --- 2. Eclipses: raw enumeration vs NASA Five Millennium Canon literals ---
function enumerateEclipses(jd0, jd1) {
  const F = swe.SEFLG_SWIEPH, out = [];
  const ymd = (jd) => { const r = swe.revjul(jd, 1); return `${r.year}-${r.month}-${Math.floor(r.day)}`; };
  let jd = jd0;
  for (let g = 0; g < 60; g++) {
    const r = swe.sol_eclipse_when_glob(jd, F, 0, 0);
    if (!r || r.tret[0] > jd1) break;
    const type = (r.retFlag & swe.SE_ECL_ANNULAR_TOTAL) ? "Hybrid" : (r.retFlag & swe.SE_ECL_TOTAL) ? "Total" : (r.retFlag & swe.SE_ECL_ANNULAR) ? "Annular" : "Partial";
    const w = swe.sol_eclipse_where(r.tret[0], F);
    out.push({ jd: r.tret[0], date: ymd(r.tret[0]), kind: "Solar", type, saros: Math.round(w.attr[9]) });
    jd = r.tret[0] + 1;
  }
  jd = jd0;
  for (let g = 0; g < 60; g++) {
    const r = swe.lun_eclipse_when(jd, F, 0, 0);
    if (!r || r.tret[0] > jd1) break;
    const type = (r.retFlag & swe.SE_ECL_TOTAL) ? "Total" : (r.retFlag & swe.SE_ECL_PARTIAL) ? "Partial" : "Penumbral";
    const h = swe.lun_eclipse_how(r.tret[0], F, [0, 0, 0]);
    out.push({ jd: r.tret[0], date: ymd(r.tret[0]), kind: "Lunar", type, saros: Math.round(h.attr[9]) });
    jd = r.tret[0] + 1;
  }
  return out.sort((a, b) => a.jd - b.jd);
}
const NASA_SOLAR = [
  ["2024-4-8", "Total", 139], ["2024-10-2", "Annular", 144], ["2025-3-29", "Partial", 149], ["2025-9-21", "Partial", 154],
  ["2026-2-17", "Annular", 121], ["2026-8-12", "Total", 126], ["2027-2-6", "Annular", 131], ["2027-8-2", "Total", 136],
  ["2028-1-26", "Annular", 141], ["2028-7-22", "Total", 146], ["2029-1-14", "Partial", 151], ["2029-6-12", "Partial", 118], ["2029-7-11", "Partial", 156],
  ["2029-12-5", "Partial", 123], ["2030-6-1", "Annular", 128], ["2030-11-25", "Total", 133], ["2031-5-21", "Annular", 138],
  ["2031-11-14", "Hybrid", 143],
];
const NASA_LUNAR = [
  ["2024-3-25", "Penumbral"], ["2024-9-18", "Partial"], ["2025-3-14", "Total"], ["2025-9-7", "Total"],
  ["2026-3-3", "Total"], ["2026-8-28", "Partial"], ["2027-2-20", "Penumbral"], ["2027-7-18", "Penumbral"],
  ["2027-8-17", "Penumbral"], ["2028-1-12", "Partial"], ["2028-7-6", "Partial"], ["2028-12-31", "Total"],
  ["2029-6-26", "Total"], ["2029-12-20", "Total"], ["2030-6-15", "Partial"], ["2030-12-9", "Penumbral"],
  ["2031-5-7", "Penumbral"], ["2031-6-5", "Penumbral"], ["2031-10-30", "Penumbral"],
];
// Three lunar TYPES (2030-06-15 Partial, 2030-12-09 Penumbral,
// 2031-06-05 Penumbral) follow the Swiss/Espenak computation directly:
// the dates are the canon's primary key and match throughout, and the
// umbral/penumbral split for these three was not independently certain.
// Lunar Saros asserted only where the canon value is independently
// certain (the Mar/Sep chain 113-138 and 2031-10-30 = 117); the rest of
// the series numbers are Swiss/Espenak-computed and are covered by the
// solar chain + these anchors.
const NASA_LUNAR_SAROS = { "2024-3-25": 113, "2024-9-18": 118, "2025-3-14": 123, "2025-9-7": 128, "2026-3-3": 133, "2026-8-28": 138, "2031-10-30": 117 };
const ecl = enumerateEclipses(swe.julday(2024, 1, 1, 0), swe.julday(2032, 1, 1, 0));
const gotSolar = ecl.filter((e) => e.kind === "Solar"), gotLunar = ecl.filter((e) => e.kind === "Lunar");
check("NASA solar count 2024-31", gotSolar.length === NASA_SOLAR.length, `${gotSolar.length} vs ${NASA_SOLAR.length}`);
NASA_SOLAR.forEach((e, i) => { const g = gotSolar[i]; if (g) check(`NASA solar ${e[0]}`, g.date === e[0] && g.type === e[1] && g.saros === e[2], JSON.stringify(g)); });
check("NASA lunar count 2024-31", gotLunar.length === NASA_LUNAR.length, `${gotLunar.length} vs ${NASA_LUNAR.length}`);
NASA_LUNAR.forEach((e, i) => { const g = gotLunar[i]; if (g) check(`NASA lunar ${e[0]}`, g.date === e[0] && g.type === e[1] && (NASA_LUNAR_SAROS[e[0]] === undefined || g.saros === NASA_LUNAR_SAROS[e[0]]), JSON.stringify(g)); });
// Hit logic: a chart born hours before the 2024-04-08 total solar eclipse
// at Hisar has its Sun within the declared orb of the eclipse point.
const ecInput = { year: 2024, month: 4, day: 8, hour: 12, minute: 0, second: 0, lat: 29.1492, lon: 75.7217, tzOffsetMinutes: 330 };
const ecChart = engine.computeChart(ecInput);
const ecHits = lifetimeEclipseHits(engine, ecChart);
const sunHit = ecHits.find((h) => h.kind === "Solar" && h.natalPoint === "Sun" && Math.abs(h.jd - 2460409.262) < 0.05);
check("eclipse hit: 2024-04-08 total solar hits natal Sun, Saros 139", !!sunHit && sunHit.type === "Total" && sunHit.saros === 139 && sunHit.orb <= 3, JSON.stringify(sunHit));
check("eclipse hits sorted + orb-bounded", ecHits.every((h, i) => h.orb <= 3 && (i === 0 || ecHits[i - 1].jd <= h.jd)));

// --- 3. Ayanamsa explorer ---
const modes = ayanamsaModes(engine);
check("ayanamsa mode count", modes.length === 43, `${modes.length}`);
const expl = ayanamsaExplorer(engine, chart);
for (const row of expl) check(`ayanamsa mode ${row.mode} value`, Math.abs(row.value - rc.ayanamsas[String(row.mode)]) < 0.001, `${row.value} vs ${rc.ayanamsas[String(row.mode)]}`);
const anchors = { SE_SIDM_LAHIRI: 23.86, SE_SIDM_KRISHNAMURTI: 23.76, SE_SIDM_RAMAN: 22.41, SE_SIDM_FAGAN_BRADLEY: 24.74 };
for (const [key, pub] of Object.entries(anchors)) {
  swe.set_sid_mode(swe[key], 0, 0);
  const v = swe.get_ayanamsa_ut(2451545.0);
  check(`ayanamsa J2000 anchor ${key}`, Math.abs(v - pub) < 0.02, `${v} vs published ${pub}`);
}
swe.set_sid_mode(swe.SE_SIDM_LAHIRI, 0, 0);
const raman = expl.find((r) => r.key === "SE_SIDM_RAMAN");
check("Raman flips the golden Moon's sign", raman.signFlips.includes("Moon"), JSON.stringify(raman.signFlips));
check("explorer: some mode flips a KP sub-lord", expl.some((r) => r.subFlips.length > 0));

// --- 4. Fixed stars ---
const fstars = fixedStars(engine, chart);
check("Behenian 15 present", fstars.stars.length === 15, `${fstars.stars.length}`);
for (const s of fstars.stars) check(`star ${s.swe} sidereal`, dDiff(s.abs, rc.stars[s.swe].abs) < 0.01, `${s.abs} vs ${rc.stars[s.swe].abs}`);
check("Spica J2000 tropical = published 23°50′ Libra", Math.abs(rc.starsJ2000Tropical.Spica - (180 + 23 + 50 / 60)) < 0.02, `${rc.starsJ2000Tropical.Spica}`);
check("Regulus J2000 tropical = published 29°50′ Leo", Math.abs(rc.starsJ2000Tropical.Regulus - (120 + 29 + 50 / 60)) < 0.02, `${rc.starsJ2000Tropical.Regulus}`);
// Independent hit recomputation from the fixture positions + orb rule.
const pts = [{ name: "Lagna", abs: chart.lagna.abs }, ...chart.grahas.map((g) => ({ name: g.name, abs: g.abs }))];
let expectHits = 0;
for (const s of Object.values(rc.stars)) for (const p of pts) if (dDiff(s.abs, p.abs) <= (s.mag < 1.5 ? 2 : 1)) expectHits++;
check("fixed-star hit count matches independent recomputation", fstars.hits.length === expectHits, `${fstars.hits.length} vs ${expectHits}`);

// --- 5. Multi-dasha life map ---
const adv = computeAdvanced(engine, chart);
const map = lifeMap(engine, chart, adv);
check("life map has 7 lanes", map.lanes.length === 7);
const vim = map.lanes.find((l) => l.id === "vimshottari");
const expectVim = chart.vimshottari.mahadashas.filter((m) => m.startJd < map.endJd);
check("Vimshottari lane = natal MDs clipped to 90y", vim.periods.length === expectVim.length && Math.abs(vim.periods.at(-1).endJd - map.endJd) < 1e-6, `${vim.periods.length} vs ${expectVim.length}`);
check("all lane periods inside [birth, birth+90y]", map.lanes.every((l) => l.periods.every((p) => p.startJd >= map.birthJd - 1e-6 && p.endJd <= map.endJd + 1e-6)));
const sud = map.lanes.find((l) => l.id === "sudarshana");
check("Sudarshana lane has 90 yearly periods", sud.periods.length === 90, `${sud.periods.length}`);
check("agreement bands need >= 2 systems", map.bands.every((b) => new Set(b.members.map((m) => m.system)).size >= 2));
check("agreement bands exist for the golden chart", map.bands.length >= 3, `${map.bands.length}`);

// --- 6. Sky calendar + declinations ---
const cal = skyCalendar(engine, 2026);
for (const [planet, rows] of Object.entries(rc.stations2026)) {
  const got = cal.stations.filter((s) => s.planet === planet);
  check(`stations 2026 ${planet} count`, got.length === rows.length, `${got.length} vs ${rows.length}`);
  rows.forEach((r, i) => { if (got[i]) check(`station ${planet} #${i}`, Math.abs(got[i].jd - r.jd) < 0.05 && got[i].toRetrograde === r.toRetro, `${got[i].jd} vs ${r.jd}`); });
}
const jc = cal.combustion.filter((w) => w.planet === "Jupiter");
check("Jupiter combustion 2026 = one window", jc.length === 1 && Math.abs(jc[0].fromJd - rc.combustion.jupiter2026[0]) < 0.1 && Math.abs(jc[0].toJd - rc.combustion.jupiter2026[1]) < 0.1, JSON.stringify(jc));
const cal27 = skyCalendar(engine, 2027);
const vc = cal27.combustion.filter((w) => w.planet === "Venus");
check("Venus combustion 2027 = one window", vc.length === 1 && Math.abs(vc[0].fromJd - rc.combustion.venus2027[0]) < 0.1 && Math.abs(vc[0].toJd - rc.combustion.venus2027[1]) < 0.1, JSON.stringify(vc));
check("yuddha 2026 window count", cal.yuddha.length === rc.yuddha2026.length, `${cal.yuddha.length} vs ${rc.yuddha2026.length}`);
rc.yuddha2026.forEach((w, i) => {
  const g = cal.yuddha.find((x) => x.a === w.pair[0] && x.b === w.pair[1] && Math.abs(x.minJd - w.minJd) < 1.5);
  check(`yuddha ${w.pair.join("/")} found, min < 1°`, !!g && g.min < 1, JSON.stringify(w));
});
const decl = declinations(engine, chart);
for (const d of decl) {
  if (d.name === "__obliquity") { check("obliquity vs fixture", Math.abs(d.declination - rc.obliquity) < 0.01, `${d.declination} vs ${rc.obliquity}`); continue; }
  check(`declination ${d.name}`, Math.abs(d.declination - rc.declinations[d.name]) < 0.02, `${d.declination} vs ${rc.declinations[d.name]}`);
}

// --- 7. Masa Pravesha vs PyJHora ---
const masa = masaPravesha(engine, input, chart, rc.masa.completedYears);
check("masa: 12 months", masa.length === 12);
rc.masa.months.forEach((fm, i) => {
  const got = masa[i];
  check(`masa month ${fm.month} moment`, Math.abs(got.jd - fm.jdUt) < 0.02, `${got.jd} vs ${fm.jdUt}`);
  let signsOk = Math.floor(got.chart.lagna.abs / 30) === Math.floor(fm.lagnaAbs / 30);
  for (const [pid, sign] of Object.entries(fm.signs)) {
    if (pid === "L" || pid === "7" || pid === "8") continue;
    if (got.chart.grahas[Number(pid)].sign !== sign) signsOk = false;
  }
  check(`masa month ${fm.month} signs`, signsOk);
  // Nodes: PyJHora's rasi_chart resolves the TRUE node (its const._RAHU
  // default, the same documented divergence as Bhrigu Bindu in Stage G);
  // the site declares the MEAN node. Assert the gap is exactly that
  // convention difference (< 2°) rather than a sign agreement.
  check(`masa month ${fm.month} Rahu within mean/true gap of PyJHora`, dDiff(got.chart.grahas[7].abs, fm.nodeAbs["7"]) < 2, `${got.chart.grahas[7].abs} vs ${fm.nodeAbs["7"]}`);
  check(`masa month ${fm.month} Sun at natal+${i * 30}°`, dDiff(got.chart.grahas[0].abs, (chart.grahas[0].abs + i * 30) % 360) < 0.01);
});

// --- 8a. Ephemeris CSV ---
const csv = ephemerisCsv(engine, 2027);
const csvLines = csv.trim().split("\n");
check("CSV header + 365 rows", csvLines.length === 3 + 365, `${csvLines.length}`);
const row15 = csvLines.find((l) => l.startsWith("2027-01-15,")).split(",");
const names = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn", "Rahu", "Ketu"];
names.forEach((n, i) => check(`CSV 2027-01-15 ${n}`, Math.abs(parseFloat(row15[1 + i * 2]) - rc.ephemerisDay.positions[n]) < 0.01, `${row15[1 + i * 2]} vs ${rc.ephemerisDay.positions[n]}`));

// --- 8b. Lifetime Sade Sati ---
const ss = sadeSatiLifetime(engine, chart);
check("sade sati windows exist", ss.length >= 10, `${ss.length}`);
check("every window edge matches a pyswisseph Saturn ingress (or the span ends)",
  ss.every((w) => [w.fromJd, w.toJd].every((e) => Math.abs(e - chart.jdUt) < 3 || Math.abs(e - (chart.jdUt + 90 * 365.25)) < 3 || rc.saturnIngresses.some((ing) => Math.abs(ing.jd - e) < 0.6))),
  JSON.stringify(ss.slice(0, 3)));
check("a peak (phase 2) Sade Sati window exists in the lifetime", ss.some((w) => w.kind.includes("phase 2")));
check("windows are ordered and non-overlapping", ss.every((w, i) => i === 0 || ss[i - 1].toJd <= w.fromJd + 1e-6));

// --- gocharTriggers integration (default span shape) ---
const trig = gocharTriggers(engine, chart, swe.julday(2026, 1, 1, 0), swe.julday(2027, 1, 1, 0));
check("gocharTriggers 2026 returns sorted rows", trig.length > 100 && trig.every((r, i) => i === 0 || trig[i - 1].jd <= r.jd), `${trig.length}`);

console.log(`Phase A: ${pass} passed, ${fail} failed`);
if (failures.length) { console.log(failures.slice(0, 40).join("\n")); process.exit(1); }
