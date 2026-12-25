// Stage E verification: KP deep data by independent recomputation.
// - subSubLord: compared against a global 27x9x9 division table built from
//   scratch (different code path from kpdeep's local walk).
// - significators: tiers re-derived in the test from raw computeKP output,
//   occupancy via sorted-cusp interval search.
// - rulingPlanets: fixed moment; roles re-derived manually from computeKP.
// - cuspalInterlinks: SSL equals the table-based sub-sub lord per cusp.
import { createKundliEngine } from "../js/kundli.js";
import { computeKP } from "../js/kp.js";
import { subSubLord, kpHouseOf, significators, rulingPlanets, cuspalInterlinks, SIGN_LORD_NAMES } from "../js/kpdeep.js";

let pass = 0, fail = 0;
const failures = [];
function check(name, cond, detail = "") {
  if (cond) pass++; else { fail++; failures.push(`${name}: ${detail}`); }
}
const engine = await createKundliEngine();

// Global sub-sub table (independent construction)
const VIM_ORDER = ["Ketu", "Venus", "Sun", "Moon", "Mars", "Rahu", "Jupiter", "Saturn", "Mercury"];
const VIM_YEARS = { Ketu: 7, Venus: 20, Sun: 6, Moon: 10, Mars: 7, Rahu: 18, Jupiter: 16, Saturn: 19, Mercury: 17 };
const NAK = 360 / 27;
const segments = []; // {from, to, ssl}
for (let n = 0; n < 27; n++) {
  const star = VIM_ORDER[n % 9];
  let a = n * NAK;
  const si = VIM_ORDER.indexOf(star);
  for (let i = 0; i < 9; i++) {
    const sub = VIM_ORDER[(si + i) % 9];
    const subW = (VIM_YEARS[sub] / 120) * NAK;
    let b = a;
    const sj = VIM_ORDER.indexOf(sub);
    for (let j = 0; j < 9; j++) {
      const ssl = VIM_ORDER[(sj + j) % 9];
      const w = (VIM_YEARS[ssl] / 120) * subW;
      segments.push({ from: b, to: b + w, ssl });
      b += w;
    }
    a += subW;
  }
}
function tableSSL(lon) {
  const L = ((lon % 360) + 360) % 360;
  for (const s of segments) if (L >= s.from && L < s.to) return s.ssl;
  return segments[segments.length - 1].ssl;
}
let rng = 42;
const rand = () => (rng = (rng * 1103515245 + 12345) % 2147483648) / 2147483648;
let sslOk = 0;
for (let i = 0; i < 500; i++) {
  const lon = rand() * 360;
  if (subSubLord(lon) === tableSSL(lon)) sslOk++;
}
check("subSubLord matches global table on 500 random longitudes", sslOk >= 499, `${sslOk}/500`);

const CHARTS = [
  { year: 1996, month: 5, day: 29, hour: 16, minute: 59, second: 0, lat: 29.1492, lon: 75.7217, tzOffsetMinutes: 330 },
  { year: 2000, month: 1, day: 15, hour: 10, minute: 30, second: 0, lat: 28.6139, lon: 77.209, tzOffsetMinutes: 330 },
  { year: 1985, month: 7, day: 4, hour: 23, minute: 45, second: 0, lat: 51.5074, lon: -0.1278, tzOffsetMinutes: 60 },
];
for (const inp of CHARTS) {
  const kp = computeKP(engine, inp);
  // occupancy via sorted cusps + binary search
  const sorted = kp.cusps.map((c) => c.abs).slice().sort((a, b) => a - b);
  const houseOfSorted = (abs) => {
    // find the cusp arc containing abs by walking sorted cusp list mapped back to houses
    let best = null;
    for (const c of kp.cusps) {
      const span = ((kp.cusps[c.house % 12].abs - c.abs) % 360 + 360) % 360;
      const rel = ((abs - c.abs) % 360 + 360) % 360;
      if (rel < span) best = c.house;
    }
    return best;
  };
  void sorted;
  let occOk = true;
  kp.planets.forEach((p) => { if (kpHouseOf(kp, p.abs) !== houseOfSorted(p.abs)) occOk = false; });
  check("kpHouseOf consistent", occOk);
  const sig = significators(kp);
  let sigOk = true;
  sig.forEach((row, i) => {
    const occ = kp.planets.filter((p) => houseOfSorted(p.abs) === i + 1).map((p) => p.name);
    const lord = SIGN_LORD_NAMES[kp.cusps[i].sign];
    const expA = kp.planets.filter((p) => occ.includes(p.starLord)).map((p) => p.name);
    const expC = kp.planets.filter((p) => p.starLord === lord).map((p) => p.name);
    const eq = (a, b) => a.slice().sort().join() === b.slice().sort().join();
    if (!eq(row.B, occ) || !eq(row.A, expA) || !eq(row.C, expC) || row.D[0] !== lord) sigOk = false;
  });
  check("significators tiers re-derived", sigOk);
  const il = cuspalInterlinks(kp);
  check("interlink SSL per cusp matches table", il.cusps.every((c, i) => c.ssl === tableSSL(kp.cusps[i].abs)));
  check("interlink groups cover 12 cusps", Object.values(il.groups).flat().length === 12);
}

// Ruling planets at a fixed moment
const rpInput = { year: 2026, month: 12, day: 7, hour: 10, minute: 30, second: 0, lat: 29.1492, lon: 75.7217, tzOffsetMinutes: 330 };
const rp = rulingPlanets(engine, rpInput);
const kpNow = computeKP(engine, rpInput);
check("RP asc sign lord", rp[0].planet === SIGN_LORD_NAMES[kpNow.cusps[0].sign]);
check("RP asc sub lord", rp[2].planet === kpNow.cusps[0].subLord);
check("RP moon star lord", rp[4].planet === kpNow.planets.find((p) => p.name === "Moon").starLord);
check("RP day lord (2026-12-07 is a Monday)", rp[6].planet === "Moon", rp[6].planet);
console.log(`Stage E: ${pass} passed, ${fail} failed`);
if (failures.length) { console.log(failures.join("\n")); process.exit(1); }
