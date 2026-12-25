// KundliVed — Stage A verification.
// Run: node tests/verify-stageA.mjs  (from site/)
// Oracle: tests/reference-stageA.json (PyJHora 5.0.6, see
// gen_reference_stageA.py). Covers: Prastara Ashtakavarga + Sodhya
// Pinda on 4 charts; Hora / Gauri Choghadiya / Trikalam segment types
// and boundaries on 3 place-days; Tara Bala good-star sets; Chandra
// Bala; Bhadra windows vs PyJHora karana() samples; Panchaka period;
// Panchaka Rahitha remainder codes; monthly rise/set week; Sankranti.
import { readFileSync } from "node:fs";
import { createKundliEngine } from "../js/kundli.js";
import { computeAdvanced } from "../js/advanced.js";
import {
  dayTimings, taraBala, chandraBala, bhadraWindows, panchakaPeriod,
  panchakaRahitha, monthlyRiseSet, sankrantiCalendar,
} from "../js/dailyplus.js";

let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => { if (cond) { pass++; console.log("PASS", name); } else { fail++; console.log("FAIL", name, extra); } };
const REF = JSON.parse(readFileSync(new URL("./reference-stageA.json", import.meta.url), "utf8"));
const engine = await createKundliEngine();
const H = (x) => Math.abs(x); // hours diff helper

/* ---- A3: Prastara + Pinda on the 4 reference charts ---- */
for (const rc of REF.charts) {
  const chart = engine.computeChart(rc.input);
  const adv = computeAdvanced(engine, chart);
  const det = adv.ashtakavargaDetail;
  let prastaraOk = true;
  for (let p = 0; p < 8; p++) for (let op = 0; op < 8; op++) for (let r = 0; r < 12; r++) {
    if (det.prastara[p][op][r] !== rc.prastara[p][op][r]) prastaraOk = false;
  }
  ok(`A3 prastara exact (${rc.label})`, prastaraOk);
  ok(`A3 raasi pindas (${rc.label})`, JSON.stringify(det.raasiPindas) === JSON.stringify(rc.raasiPindas),
    `${JSON.stringify(det.raasiPindas)} vs ${JSON.stringify(rc.raasiPindas)}`);
  ok(`A3 graha pindas (${rc.label})`, JSON.stringify(det.grahaPindas) === JSON.stringify(rc.grahaPindas),
    `${JSON.stringify(det.grahaPindas)} vs ${JSON.stringify(rc.grahaPindas)}`);
  ok(`A3 sodhya pindas (${rc.label})`, JSON.stringify(det.sodhyaPindas) === JSON.stringify(rc.sodhyaPindas),
    `${JSON.stringify(det.sodhyaPindas)} vs ${JSON.stringify(rc.sodhyaPindas)}`);
}

/* ---- A1/A2: daily functions on the 3 reference days ---- */
for (const rd of REF.days) {
  const { year, month, day, tzOffsetMinutes, lat, lon } = rd.input;
  const place = { lat, lon, tzOffsetMinutes };
  const t = dayTimings(engine, place, year, month, day);
  ok(`A1 ${rd.label}: not polar`, !t.polar);
  // PyJHora returns segment times as clock strings, so post-midnight
  // night segments wrap to small hours: compare time-of-day modulo 24h.
  const hDiff = (a, b) => { const d = Math.abs((((a - b) % 24) + 24) % 24); return Math.min(d, 24 - d); };
  let chogOk = t.choghadiya.length === 16;
  t.choghadiya.forEach((c, i) => {
    const [type, b, e] = rd.choghadiya[i];
    if (c.type !== type || hDiff(c.start, b) > 2 / 60 || hDiff(c.end, e) > 2 / 60) chogOk = false;
  });
  ok(`A1 ${rd.label}: choghadiya types + boundaries within 2 min`, chogOk,
    JSON.stringify(t.choghadiya.slice(0, 2)) + " vs " + JSON.stringify(rd.choghadiya.slice(0, 2)));
  let horaOk = t.hora.length === 24;
  t.hora.forEach((hh, i) => {
    const [lord, b, e] = rd.hora[i];
    if (hh.lord !== lord || hDiff(hh.start, b) > 2 / 60 || hDiff(hh.end, e) > 2 / 60) horaOk = false;
  });
  ok(`A1 ${rd.label}: hora lords + boundaries within 2 min`, horaOk,
    JSON.stringify(t.hora.slice(0, 2)) + " vs " + JSON.stringify(rd.hora.slice(0, 2)));
  const triMap = [["rahu", "raahu kaalam"], ["gulika", "gulikai"], ["yamaganda", "yamagandam"]];
  let triOk = true;
  for (const [mine, ref] of triMap) {
    const [b, e] = rd.trikalam[ref];
    if (H(t.trikalam[mine].start - b) > 2 / 60 || H(t.trikalam[mine].end - e) > 2 / 60) triOk = false;
  }
  ok(`A1 ${rd.label}: trikalam within 2 min`, triOk, JSON.stringify(t.trikalam));
  // Tara Bala: good birth-star set for the day's nakshatra
  const good = [];
  for (let b = 0; b < 27; b++) if (taraBala(b, rd.todaysNakshatra - 1).good) good.push(b + 1);
  ok(`A2 ${rd.label}: tara bala good-star set matches PyJHora`, JSON.stringify(good) === JSON.stringify(rd.taraGoodBirthStars),
    `${JSON.stringify(good)} vs ${JSON.stringify(rd.taraGoodBirthStars)}`);
  // Bhadra: at every PyJHora karana sample, Vishti-ness must agree.
  // PyJHora karana number n = h+1 where h = floor(elongation/6):
  // Vishti iff h % 7 == 0 and h != 0, i.e. (n-1) % 7 == 0 and n > 1.
  const wins = bhadraWindows(engine, place, year, month, day);
  let bhadraOk = true;
  for (const [hours, kn] of rd.karanaSamples) {
    const pyVishti = kn > 1 && (kn - 1) % 7 === 0;
    const jdSample = engine.swe.julday(year, month, day, 0) - tzOffsetMinutes / 1440 + hours / 24;
    const mine = wins.some((w) => jdSample >= w.startJd && jdSample < w.endJd);
    if (mine !== pyVishti) bhadraOk = false;
  }
  ok(`A2 ${rd.label}: bhadra windows agree with PyJHora karana at 73 samples`, bhadraOk,
    `windows=${JSON.stringify(wins.map((w) => [w.start.hours.toFixed(2), w.end.hours.toFixed(2)]))}`);
  // Panchaka period: compare next start/end vs PyJHora (their entry
  // search precision is 0.1 day in the worst case; allow 90 minutes).
  const pk = panchakaPeriod(engine, place, year, month, day);
  const toJdLocal = (arr) => engine.swe.julday(arr[0], arr[1], arr[2], arr[3]);
  const refStartJdLocal = toJdLocal(rd.panchakaNext.start);
  const refEndJdLocal = toJdLocal(rd.panchakaNext.end);
  const myStartLocal = pk.startJd + tzOffsetMinutes / 1440;
  const myEndLocal = pk.endJd + tzOffsetMinutes / 1440;
  ok(`A2 ${rd.label}: panchaka start within 90 min of PyJHora`, Math.abs(myStartLocal - refStartJdLocal) < 90 / 1440,
    `diff ${(myStartLocal - refStartJdLocal).toFixed(3)} d`);
  ok(`A2 ${rd.label}: panchaka end within 90 min of PyJHora`, Math.abs(myEndLocal - refEndJdLocal) < 90 / 1440,
    `diff ${(myEndLocal - refEndJdLocal).toFixed(3)} d`);
  // Panchaka Rahitha: 12 windows; remainder codes per window vs PyJHora.
  const pr = panchakaRahitha(engine, place, year, month, day);
  ok(`A2 ${rd.label}: panchaka rahitha returns 12 windows`, pr.windows.length === 12, `got ${pr.windows.length}`);
  // Cross-check against PyJHora's RAW components (tithi/nakshatra/
  // vaara probed at each window start): the classical remainder
  // (tithi + nakshatra + vaaraNo + lagnaNo) mod 9 must match ours,
  // using the vedic weekday number of the sequence's date. Note:
  // PyJHora 5.0.6's own panchaka_rahitha output additionally adds +1
  // to the already 1-based tithi and encodes non-bad windows as 0 —
  // documented quirks of that wrapper; the components are the oracle.
  // (PyJHora's vaara at the first window, which starts exactly at
  // sunrise, can read the previous vedic day by a float hair; the
  // date's vedic weekday is the convention, so vaaraRaw is checked
  // only for windows 2..12.)
  let winOk = pr.windows.length === rd.rahitha.length;
  pr.windows.forEach((w, i) => {
    if (Math.abs(w.start - rd.rahitha[i][1]) > 0.02 || Math.abs(w.end - rd.rahitha[i][2]) > 0.02) winOk = false;
  });
  ok(`A2 ${rd.label}: panchaka rahitha windows match PyJHora udhaya lagna muhurtha`, winOk,
    JSON.stringify(pr.windows.map((w) => [w.start.toFixed(2), w.end.toFixed(2)])) + " vs " + JSON.stringify(rd.rahitha.map((r) => [r[1].toFixed(2), r[2].toFixed(2)])));
  const vaaraNo = new Date(Date.UTC(year, month - 1, day)).getUTCDay() + 1;
  let compOk = true, vaaraOk = true;
  pr.windows.forEach((w, i) => {
    const [asc, tRaw, nRaw, vRaw] = rd.rahithaComponents[i];
    if (w.sign !== asc) compOk = false;
    const expected = (tRaw + nRaw + vaaraNo + (asc + 1)) % 9;
    if (w.remainder !== expected) compOk = false;
    if (i > 0 && vRaw + 1 !== vaaraNo) vaaraOk = false;
  });
  ok(`A2 ${rd.label}: rahitha remainders = classical formula on PyJHora raw components`, compOk,
    JSON.stringify(pr.windows.map((w) => w.remainder)) + " vs comps " + JSON.stringify(rd.rahithaComponents));
  ok(`A2 ${rd.label}: PyJHora vaara agrees with the date's vedic weekday (windows 2-12)`, vaaraOk);
}

/* ---- Chandra Bala vs PyJHora (golden janma = Virgo, sign 6 1-based) ---- */
{
  const favSigns = [];
  for (let s = 0; s < 12; s++) if (chandraBala(5, s).favourable) favSigns.push(s + 1);
  ok("A2 chandra bala favourable signs for Virgo janma match PyJHora (as a set)",
    JSON.stringify(favSigns) === JSON.stringify([...REF.chandraBalaGoldenJanma].sort((a, b) => a - b)),
    `${JSON.stringify(favSigns)} vs ${JSON.stringify(REF.chandraBalaGoldenJanma)}`);
}

/* ---- A4: monthly rise/set week (Hisar Dec 2026, days 1..7) ---- */
{
  const rows = monthlyRiseSet(engine, { lat: 29.1492, lon: 75.7217, tzOffsetMinutes: 330 }, 2026, 12);
  let monthOk = true, worst = 0;
  for (const ref of REF.monthHisarDec2026) {
    const mine = rows[ref.day - 1];
    for (const k of ["sunrise", "sunset", "moonrise", "moonset"]) {
      const diff = Math.abs((((mine[k] - ref[k]) % 24) + 24) % 24);
      const dd = Math.min(diff, 24 - diff);
      worst = Math.max(worst, dd);
      if (dd > 2 / 60) monthOk = false;
    }
  }
  ok("A4 monthly rise/set week within 2 min of PyJHora", monthOk, `worst ${(worst * 60).toFixed(1)} min`);
}

/* ---- A4: Sankranti calendar 2026 ---- */
{
  const cal = sankrantiCalendar(engine, 2026, 330);
  ok("A4 sankranti: 12 ingresses found for 2026", cal.length === 12, `got ${cal.length}`);
  let sankOk = cal.length === 12;
  for (const ref of REF.sankranti) {
    // PyJHora returns the RULE-ATTRIBUTED civil date (Tamil Nadu sunset
    // rule) and an hour that can be negative (entry on the previous
    // day). Normalise to the actual entry moment before comparing.
    let [ry, rm, rd2] = ref.next[0];
    let rh = ref.next[1];
    const rsign = ref.next[2];
    if (rh < 0) { const t = new Date(Date.UTC(ry, rm - 1, rd2) - 86400000); [ry, rm, rd2] = [t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()]; rh += 24; }
    if (rh >= 24) { const t = new Date(Date.UTC(ry, rm - 1, rd2) + 86400000); [ry, rm, rd2] = [t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()]; rh -= 24; }
    const mine = cal.find((c) => c.sign === rsign && c.dateISO === `${ry}-${String(rm).padStart(2, "0")}-${String(rd2).padStart(2, "0")}`);
    if (!mine || Math.abs(mine.hours - rh) > 3 / 60) sankOk = false;
  }
  ok("A4 sankranti entry moments (within 3 min) match PyJHora", sankOk, JSON.stringify(cal.slice(0, 3)));
}

/* ---- Stage 1 regression: Panchaka period is never reversed ----
 * The end search used to run independently from 6 days before the
 * date, so whenever the Moon sat between Aries and Aquarius the
 * "end" (previous Aries entry) preceded the "start" (next Aquarius
 * entry) and the Daily panel printed a backwards period. Sweep 90
 * consecutive days: every period must satisfy end > start with a
 * plausible Aquarius->Aries duration (~4.3-4.5 days). */
{
  const place = { lat: 29.1492, lon: 75.7217, tzOffsetMinutes: 330 };
  let bad = 0, minDur = Infinity, maxDur = 0;
  for (let i = 0; i < 90; i++) {
    const d = new Date(Date.UTC(2026, 0, 1 + i));
    const pk = panchakaPeriod(engine, place, d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
    const dur = pk.endJd - pk.startJd;
    if (!(pk.endJd > pk.startJd)) bad++;
    minDur = Math.min(minDur, dur); maxDur = Math.max(maxDur, dur);
  }
  ok("Stage 1: panchakaPeriod end > start on all 90 swept days", bad === 0, `${bad} reversed`);
  ok("Stage 1: panchaka duration is the Aquarius->Aries passage (4-5 days)",
    minDur > 4 && maxDur < 5, `${minDur.toFixed(2)}..${maxDur.toFixed(2)} d`);
}

console.log(`\n== Stage A verify: ${pass} passed, ${fail} failed ==`);
process.exit(fail ? 1 : 0);
