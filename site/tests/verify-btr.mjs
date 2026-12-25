// BTR helper verification: the transition list is compared against an
// independent per-minute recomputation in this test (chart engine +
// starSub called directly), plus behavioural assertions on the golden
// chart (D9 changes occur; the Moon's nakshatra does NOT change at the
// Virgo→Libra sign flip, because Chitra spans the boundary).
import { createKundliEngine } from "../js/kundli.js";
import { btrScan } from "../js/features.js";
import { starSub } from "../js/kp.js";
import { SIGNS } from "../js/kundli.js";
let pass = 0, fail = 0; const failures = [];
const check = (name, cond, extra = "") => { if (cond) pass++; else { fail++; failures.push(name + " " + extra); } };
const engine = await createKundliEngine(new URL("../lib/swisseph-1.1.0/wasm/swisseph.wasm", import.meta.url).pathname);
const input = { year: 1996, month: 5, day: 29, hour: 16, minute: 59, second: 0, lat: 29.1492, lon: 75.7217, tzOffsetMinutes: 330 };
const got = btrScan(engine, input, 30);
// independent recomputation
const exp = [];
let prev = null;
for (let off = -30; off <= 30; off++) {
  const totalMin = input.hour * 60 + input.minute + off;
  const inp = { ...input, hour: Math.floor(((totalMin % 1440) + 1440) % 1440 / 60), minute: ((totalMin % 60) + 60) % 60, second: 0 };
  const c = engine.computeChart(inp);
  const moon = c.grahas.find((g) => g.name === "Moon");
  const cur = { d1: SIGNS[c.lagna.sign], d9: SIGNS[c.lagna.d9Sign], nak: moon.nakshatra.index, nakName: moon.nakshatra.name, sub: starSub(c.lagna.abs).sub };
  if (prev) {
    if (cur.d1 !== prev.d1) exp.push({ offset: off, kind: "D1 Lagna sign", from: prev.d1, to: cur.d1 });
    if (cur.d9 !== prev.d9) exp.push({ offset: off, kind: "D9 Lagna sign", from: prev.d9, to: cur.d9 });
    if (cur.nak !== prev.nak) exp.push({ offset: off, kind: "Moon nakshatra (Vimshottari seed changes)", from: prev.nakName, to: cur.nakName });
    if (cur.sub !== prev.sub) exp.push({ offset: off, kind: "KP Ascendant sub-lord", from: prev.sub, to: cur.sub });
  }
  prev = cur;
}
check("transitions match independent scan", JSON.stringify(got) === JSON.stringify(exp), `${got.length} vs ${exp.length}`);
check("golden has D9 transitions in ±30m", got.some((t) => t.kind === "D9 Lagna sign"));
check("no nakshatra transition at the sign flip (Chitra spans it)", !got.some((t) => t.kind.startsWith("Moon nakshatra")));
check("transitions sorted by offset", got.every((t, i) => i === 0 || t.offset >= got[i - 1].offset));
console.log(`BTR: ${pass} passed, ${fail} failed`);
if (failures.length) { console.log(failures.join("\n")); process.exit(1); }
