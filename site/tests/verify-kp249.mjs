// Item 10 — KP 249 sub-lord table: hard tests.
// (a) EXACTLY 249 rows; (b) contiguous — every row's endDeg equals the next
// row's startDeg and the span totals 360°; (c) the sub-lord (and star/sign
// lord) the table assigns for the golden chart's 12 Placidus cusps + 9
// grahas (KP ayanamsa, via the existing kp.js computeKP) agrees with the
// existing KP module's own starSub for every point.
import { createKundliEngine } from "../js/kundli.js";
import { computeKP, starSub } from "../js/kp.js";
import { buildKP249Table, kp249Lookup, SIGN_LORDS_249 } from "../js/kp249.js";

let pass = 0, fail = 0; const failures = [];
const check = (name, cond, extra = "") => { if (cond) pass++; else { fail++; failures.push(name + " " + extra); } };

const table = buildKP249Table();
check("249 rows exactly", table.length === 249, `got ${table.length}`);
check("first row starts at 0", Math.abs(table[0].startDeg) < 1e-12);
check("last row ends at 360", Math.abs(table[table.length - 1].endDeg - 360) < 1e-9);
let contiguous = true, total = 0;
for (let i = 0; i < table.length; i++) {
  total += table[i].endDeg - table[i].startDeg;
  if (i > 0 && Math.abs(table[i].startDeg - table[i - 1].endDeg) > 1e-9) contiguous = false;
  if (!(table[i].endDeg > table[i].startDeg)) contiguous = false;
}
check("contiguous, no gaps/overlaps", contiguous);
check("total span 360", Math.abs(total - 360) < 1e-6, `${total}`);
check("row indices 1..249", table.every((r, i) => r.index === i + 1));
check("sign lords classical", table.every((r) => r.signLord === SIGN_LORDS_249[r.sign]));
// every row lies inside one sign
check("rows never cross a sign boundary", table.every((r) => Math.floor((r.startDeg + 1e-9) / 30) === Math.floor((r.endDeg - 1e-9) / 30) || Math.abs(r.endDeg % 30) < 1e-9));
// star-lord sequence: each nakshatra's rows all carry the nakshatra's lord
check("star lord per nakshatra", table.every((r) => {
  const lords = ["Ketu", "Venus", "Sun", "Moon", "Mars", "Rahu", "Jupiter", "Saturn", "Mercury"];
  return r.starLord === lords[r.nakshatraIndex % 9];
}));

// --- agreement with the existing KP module on the golden chart ---
const engine = await createKundliEngine();
const input = { name: "Golden", year: 1996, month: 5, day: 29, hour: 16, minute: 59, second: 0, lat: 29.1492, lon: 75.7217, tzOffsetMinutes: 330 };
const kp = computeKP(engine, input);
const pts = [
  ...kp.cusps.map((c) => ({ label: `cusp ${c.house}`, ...c })),
  ...kp.planets.map((p) => ({ label: `graha ${p.name}`, ...p })),
];
check("21 points (12 cusps + 9 grahas)", pts.length === 21, `${pts.length}`);
for (const p of pts) {
  const row = kp249Lookup(p.abs);
  check(`${p.label} sub-lord agrees`, row.subLord === p.subLord, `table=${row.subLord} kp.js=${p.subLord} @${p.abs}`);
  check(`${p.label} star-lord agrees`, row.starLord === p.starLord, `table=${row.starLord} kp.js=${p.starLord}`);
  const direct = starSub(p.abs);
  check(`${p.label} starSub direct agrees`, direct.subLord === row.subLord && direct.starLord === row.starLord);
}
// dense sweep: table lookup vs starSub at 0.01° steps across the whole circle
let sweepBad = 0;
for (let d = 0; d < 360; d += 0.01) {
  const row = kp249Lookup(d + 0.005);
  const ss = starSub(d + 0.005);
  if (row.subLord !== ss.subLord || row.starLord !== ss.starLord) sweepBad++;
}
check("dense sweep 0.01° agrees with starSub everywhere", sweepBad === 0, `${sweepBad} mismatches`);

console.log(`verify-kp249: ${pass} passed, ${fail} failed`);
if (failures.length) { console.log(failures.join("\n")); process.exit(1); }
