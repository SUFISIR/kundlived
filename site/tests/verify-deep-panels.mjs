// Deep-panels render verification (audit 2026-12-24 M1/M2 regression):
// renders renderDeepPanels on the golden chart with transit rows and
// dasha periods, and asserts no empty verdict cells, no impossible
// 30.0° display, kakshya computed on transit (not natal) positions,
// and double-transit dasha actually supplied.
import { createKundliEngine } from "../js/kundli.js";
import { computeAdvanced } from "../js/advanced.js";
import { renderDeepPanels } from "../js/deep-panels.js";

let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => { if (cond) { pass++; console.log("PASS", name); } else { fail++; console.log("FAIL", name, extra); } };

const engine = await createKundliEngine();
const chart = engine.computeChart({ year: 1996, month: 5, day: 29, hour: 16, minute: 59, tzOffsetMinutes: 330, lat: 29.1492, lon: 75.7217 });
const adv = computeAdvanced(engine, chart);
// Fixed transit fixture (sign/degree per graha) — distinct from natal
// positions so transit-vs-natal wiring is observable.
const transitRows = [
  { name: "Sun", abs: 255.0, sign: 8, degree: 15.0 },
  { name: "Moon", abs: 45.0, sign: 1, degree: 15.0 },
  { name: "Mars", abs: 285.0, sign: 9, degree: 15.0 },
  { name: "Mercury", abs: 262.5, sign: 8, degree: 22.5 },
  { name: "Jupiter", abs: 105.0, sign: 3, degree: 15.0 },
  { name: "Venus", abs: 232.5, sign: 7, degree: 22.5 },
  { name: "Saturn", abs: 345.0, sign: 11, degree: 15.0 },
  { name: "Rahu", abs: 322.5, sign: 10, degree: 22.5 },
  { name: "Ketu", abs: 142.5, sign: 4, degree: 22.5 },
];
const dashaPeriods = (chart.vimshottari?.mahadashas || []).flatMap((m) => [
  { lord: m.lord, start: m.startDate, end: m.endDate },
  ...(m.antardashas || []).map((a) => ({ lord: a.lord, start: a.startDate, end: a.endDate })),
]);
const html = renderDeepPanels(chart, adv, { birthYear: 1996, weakestGraha: "Moon", dashaLord: "Jupiter", dashaPeriods, transitRows });

ok("deep panels render non-trivial HTML", html.length > 20000, String(html.length));
ok("no undefined/NaN/[object in render", !/undefined|NaN|\[object/.test(html));
ok("no empty table cells", !/<td[^>]*>\s*<\/td>/.test(html),
  (html.match(/<td[^>]*>\s*<\/td>/g) || []).length + " empty");
ok("no impossible 30.0° degree display", !/30\.0°/.test(html));
ok("vedha verdicts populated", /Favourable — obstructed only from|Not favourable/.test(html));
ok("kakshya header says transit position", html.includes("Transit position today"));
ok("kakshya bindu support populated", /Bindu-lit|Not lit|Undetermined/.test(html));
ok("kakshya uses transit sign (Jupiter Cancer), not natal Sagittarius row",
  /Jupiter<\/td><td>Cancer 15\.00°/.test(html));
ok("double-transit dasha supplied (no 'no dasha periods supplied')",
  !html.includes("no dasha periods supplied"));
ok("all 14 panels present", (html.match(/panel-head/g) || []).length >= 14,
  String((html.match(/panel-head/g) || []).length));
const hi = renderDeepPanels(chart, adv, { birthYear: 1996, weakestGraha: "Moon", dashaPeriods, transitRows, lang: "hi" });
ok("Hindi panel titles render", hi.includes("सम्पूर्ण विश्लेषण") && hi.includes("नाड़ी"));

console.log(`\n== Deep-panels verify: ${pass} passed, ${fail} failed ==`);
process.exit(fail ? 1 : 0);
